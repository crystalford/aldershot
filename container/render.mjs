// ffmpeg helper, running inside the Cloudflare Container. Two jobs, both
// driven by the Worker:
//
//   POST /align          { url, windows } -> { results }  (forced alignment; see align.mjs)
//   POST /depth          { picture } -> a grey PNG       (how deep a generated still is; see depth.py)
//   POST /look           { tiles }   -> image/jpeg  (one frame of each, on one sheet, with its label)
//   POST /sound          { url } -> { seconds, loud, pitch, print }  (the sound of a video; see sound.mjs)
//   GET  /moves?id=      where things happened on a screen recording, measured from the copy /proxy made
//   GET  /sound?id=      the sound /proxy measured from the copy it made
//   POST /tempo          { url } -> { bpm, first, seconds }  (the beat of a music track; see tempo.mjs)
//   POST /extract-full   { url }       -> audio/mpeg (the whole track, 32kbps mono 16kHz)
//   POST /proxy          { url }       -> video/mp4  (480p editing copy, + x-width/x-height)
//   POST /render         { plan }      -> { id }     (starts a cut, per the EDL)
//   GET  /render/status  ?id=          -> { stage, pct, done, total, error, ready }
//   GET  /render/result  ?id=          -> video/mp4
//
// A render answers immediately with an id and is polled, rather than holding
// one fetch open for the whole encode. That is what lets the export bar report
// parts actually finished — it used to sit on 30% from the first frame to the
// last, because 30% was the moment before this was called.
//
// The Worker cannot run ffmpeg, and a long source cannot be pulled into a
// Worker at all — a ten-hour video is tens of gigabytes. So the container does
// the two things that need a real filesystem and a real encoder, and nothing
// else. Everything about WHAT to cut is decided in src/edl.ts and arrives here
// as data.
//
// Why MP3 rather than WAV for the audio: the Worker chunks long audio by
// parsing MP3 frame headers (src/mp3.ts), which gives exact cut points and
// exact start times. It also keeps ten hours at ~137MB instead of ~1.2GB of
// WAV. Measured against the real Whisper endpoint — see
// docs/decisions/transcription.md.
import { sum } from "./sum.mjs";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { leaveWhenAsked } from "./leave.mjs";
import { createServer } from "node:http";
import { appendFileSync, createReadStream, existsSync, mkdirSync, statSync, unlinkSync, writeFileSync, mkdtempSync } from "node:fs";
import { readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { alignHandler } from "./align.mjs";
import { loudnessOf, studioVoice } from "./studio.mjs";
import { namesHandler } from "./names.mjs";
import { soundMeter, RATE as SOUND_RATE } from "./sound.mjs";
import { tempoMeter, RATE as TEMPO_RATE } from "./tempo.mjs";
import { shotMeter, FPS as SHOT_FPS, W as SHOT_W, H as SHOT_H } from "./shots.mjs";
import { pageWords } from "./page.mjs";
import { framed } from "./frame.mjs";
import { enhanceArgs, gainFor, loudnessIn, VOICE_CLEAN, VOICE_PLAIN, voiceAsk, voiceFilter, voiceMeasure, whyFailed } from "./voice.mjs";
import { karaoke } from "./captions.mjs";
import { levelGains, partLufs } from "./levels.mjs";
import { endIn, HEARD_HZ, heardIn, startIn } from "./heard.mjs";
import { cropX, pan, track } from "./follow.mjs";
import { atCuts, fillOf, readTall, tallGraph, WORDS_UP } from "./tall.mjs";
import { holdFilter } from "./hold.mjs";
import { screenMoves } from "./moves.mjs";
import { pieceAsk, pieceOut } from "./pieces.mjs";
import { watchAsk, watchPicture } from "./watch.mjs";
import { joined, TRIM_RATE, trimAsk, wavOf } from "./trim.mjs";
import { houseSound, laySounds } from "./mix.mjs";
import { softAsk, softCommands } from "./soft.mjs";
import { fpsOf, smoothed } from "./slow.mjs";
import { joinParts, pictures } from "./parts.mjs";
import { evenChain } from "./even.mjs";
import { ON_CLOCK, onClock, stands, ticks } from "./clock.mjs";

/**
 * The most a finished film may take a second, at its size. Moving grain is the
 * dearest thing there is to keep: the Old print's came to 48 Mbps, four
 * gigabytes for twelve minutes. 16 at 1080 is twice what a video site keeps.
 */
const held = (w, h) => { const k = `${Math.round((16000 * Number(w) * Number(h)) / (1920 * 1080))}k`; return ["-maxrate", k, "-bufsize", k]; };

/**
 * Captions, burned in.
 *
 * A short is watched on mute, so captions are not a nicety — they are the
 * whole reason it lands. They are burned into the pixels rather than shipped
 * as a track because no social platform reads a sidecar file.
 *
 * The cues arrive already in OUTPUT time (see buildSrt in src/edl.ts), so this
 * only has to draw them. Two styles, per the design: Bold and Clean.
 */
function writeAssFile(dir, cues, style, w, h) {
  const assTime = (ms) => {
    const t = Math.max(0, Math.round(ms));
    const h2 = Math.floor(t / 3600000);
    const m = Math.floor((t % 3600000) / 60000);
    const sec = Math.floor((t % 60000) / 1000);
    const cs = Math.floor((t % 1000) / 10);
    const p = (n, w2 = 2) => String(n).padStart(w2, "0");
    return `${h2}:${p(m)}:${p(sec)}.${p(cs)}`;
  };

  // Sized against the video height so captions look the same at 720 and 4K.
  const fontSize = Math.round(h * (style === "Bold" ? 0.055 : 0.042));
  const marginV = Math.round(h * 0.12);
  // Side margins scale with WIDTH, not height. A fixed 60px is fine at 1080
  // wide and far too tight once the font scales up — the first render
  // overflowed both edges of a 9:16 short.
  const marginH = Math.round(w * 0.08);
  /*
   * "Word by word": a few words at a time, big, each lighting as it is said. The
   * cue carries each word's own time (src/captions.ts, wordCues) and the
   * lighting is ASS's karaoke tag, \\k, in hundredths of a second: the text
   * shows in the style's SECOND colour until its turn and in the first from
   * then on. So the second colour here is a dimmed white and the first is
   * white, where the other two styles set both the same.
   */
  const byWord = style === "Word by word";
  const wordSize = Math.round(h * 0.066);
  /* A film's are as the player shows them (src/ui/pages/film-player.ts, now-caps): 3.1% of its width, which is 3.8% here because this format counts a letter's whole line. */
  const quiet = style === "Film quiet", film = style === "Film" || quiet, filmSize = Math.round(w * (quiet ? 0.0245 : 0.038));
  /* A short made out of a film (container/tall.mjs): two lines at most of it under the picture, clear of what an app lies over the bottom, and whose a clip is under them. */
  const short = style === "Short", shortSize = Math.round(w * 0.064), bySize = Math.round(w * 0.03);
  const styleLine = short
    ? [`Style: Cap,Instrument Sans,${shortSize},&H00FFFFFF,&H00FFFFFF,&H00101013,&H78000000,-1,0,0,0,100,100,0,0,1,${Math.round(shortSize * 0.09)},${Math.round(shortSize * 0.05)},2,${marginH},${marginH},${Math.round(h * WORDS_UP)},1`,
       `Style: By,Instrument Sans,${bySize},&H2EFFFFFF,&H2EFFFFFF,&H64101013,&H96000000,0,0,0,0,100,100,0,0,1,${Math.max(1, Math.round(bySize * 0.08))},0,2,${marginH},${marginH},${Math.round(h * (WORDS_UP - 0.035))},1`].join("\n")
    : quiet
    /* Small and low, with nothing behind them but a soft edge (src/film-captions.ts, CAPS_AT). */
    ? `Style: Cap,Instrument Sans,${filmSize},&H1EFFFFFF,&H1EFFFFFF,&H78000000,&H8C000000,0,0,0,0,100,100,0,0,1,${Math.max(1, Math.round(filmSize * 0.05))},${Math.max(1, Math.round(filmSize * 0.05))},2,${marginH},${marginH},${Math.round(h * 0.055)},1`
    : film
    ? `Style: Cap,Instrument Sans,${filmSize},&H00FFFFFF,&H00FFFFFF,&H5A000000,&H5A000000,-1,0,0,0,100,100,0,0,3,${Math.round(filmSize * 0.16)},0,2,${marginH},${marginH},${Math.round(h * 0.09)},1`
    : byWord
    ? `Style: Cap,Instrument Sans,${wordSize},&H00FFFFFF,&H00A8A8A8,&H00101013,&H96000000,-1,0,0,0,100,100,0,0,1,${Math.round(wordSize * 0.1)},${Math.round(wordSize * 0.04)},2,${marginH},${marginH},${Math.round(h * 0.16)},1`
    : style === "Bold"
      ? `Style: Cap,Instrument Sans,${fontSize},&H00FFFFFF,&H00FFFFFF,&H00101013,&H96000000,-1,0,0,0,100,100,0,0,3,${Math.round(fontSize * 0.14)},0,2,${marginH},${marginH},${marginV},1`
      : `Style: Cap,Instrument Sans,${fontSize},&H00FFFFFF,&H00FFFFFF,&H00101013,&H64000000,0,0,0,0,100,100,0,0,1,${Math.round(fontSize * 0.08)},0,2,${marginH},${marginH},${marginV},1`;

  const header = [
    "[Script Info]", "ScriptType: v4.00+", `PlayResX: ${w}`, `PlayResY: ${h}`,
    // 0 is smart wrapping. 2 means "never wrap, only break on \\N", which is
    // what made the first captioned render run straight off both edges.
    "WrapStyle: 0", "",
    "[V4+ Styles]",
    "Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding",
    styleLine, "",
    "[Events]",
    "Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text",
  ].join("\n");

  const events = cues
    .filter((c) => c.text && c.text.trim())
    .map((c) => {
      // A newline would end the event, so it becomes a space. A comma is left
      // alone: Text is the LAST field of an event, so a comma in it separates
      // nothing, and libass draws an escaped one as a backslash and a comma.
      // Every caption with a comma in it went out reading "kitchen\, and"
      // until a frame of one was looked at (10 Dec 2026). Braces go, because
      // in ASS they open an override tag and these are somebody's words.
      const clean = (t) => String(t).replace(/\r?\n/g, " ").replace(/[{}]/g, "").trim();
      const text = byWord && Array.isArray(c.words) && c.words.length ? karaoke(c, clean) : clean(c.text);
      /* Above a section's title while that is up: 0 is the style's own margin. */
      return `Dialogue: 0,${assTime(c.start_ms)},${assTime(c.end_ms)},${short && c.by ? "By" : "Cap"},,0,0,${film && c.up ? Math.round(h * 0.26) : 0},,${text}`;
    })
    .join("\n");

  const path = `${dir}/captions.ass`;
  writeFileSync(path, `${header}\n${events}\n`);
  return path;
}

/**
 * How many parts encode at once, and how many threads each gets.
 *
 * The container has four vCPUs (wrangler.jsonc pins instance_type to
 * standard-4). libx264 left alone counts the HOST's cores and spawns that
 * many threads, which inside a cgroup that does not have them is pure context
 * switching — so the thread count is stated rather than detected. Two parts
 * of two threads each fills the box and keeps one part's process teardown
 * from being dead time. Both are environment-tunable because the right
 * numbers follow the instance type, and that is config rather than code.
 */
const LANES = Math.max(1, Number(process.env.ENCODE_LANES) || 2);
const FF_THREADS = Math.max(1, Number(process.env.FF_THREADS) || 2);

/**
 * How much of the container's disk a downloaded source may use.
 *
 * standard-4 has 20 GB. The parts and the finished file need room too, and
 * two renders can share an instance if their names collide, so this claims
 * a little over half of it. Anything larger falls back to reading over HTTP
 * per cut — slow, but it is the path that has always worked and it has no
 * disk floor.
 */
const DISK_BUDGET = Number(process.env.SOURCE_DISK_BUDGET) || 12 * 1024 * 1024 * 1024;

/**
 * Every render in flight, by id.
 *
 * The Worker used to hold ONE fetch open for the whole encode and had nothing
 * to show meanwhile: `runRender` advanced the job to 30%, called this, and
 * advanced to 80% when it answered. The owner's first export sat on 30% until
 * he gave up. So a render is a job here too — started, polled, collected —
 * and the percentage the user watches is parts actually finished.
 */
/*
 * The denoiser needs its model, which the Dockerfile downloads at build time.
 *
 * If that download ever fails the image still builds, and without this every
 * enhanced export would die on "Failed to open model file" — a whole feature
 * lost to one missing asset. Everything else in the chain is built into
 * ffmpeg, so dropping just the denoise leaves a pass that is still worth
 * having: de-click, presence, compression and broadcast loudness.
 */
const RNNOISE_MODEL = "/app/std.rnnn";
const HAS_RNNOISE = existsSync(RNNOISE_MODEL);
if (!HAS_RNNOISE) console.log("enhance: no " + RNNOISE_MODEL + " — denoise is off, the rest of the chain still runs");

/** What cleans a sound up a moment at a time, knowing nothing of the rest of it: the slow half, and what a section of a long film has done to it by itself. */
const CLEAN_FILTERS = [
  "highpass=f=80",
  "adeclick",
  "adeclip",
  HAS_RNNOISE ? "arnndn=m=" + RNNOISE_MODEL + ":mix=0.8" : "",
  "equalizer=f=3000:t=q:w=1:g=2",
  "acompressor=threshold=-18dB:ratio=3:attack=5:release=50",
]
  .filter((f) => f)
  .join(",");
/** And what brings all of it to one level. */
const LEVEL_FILTERS = [
  /*
   * -14 LUFS, which is what doc 09 asks for. It said -16 with no comment
   * saying why — two LU quieter than the handoff, and quiet enough that
   * every platform would turn it up on the way in.
   *
   * TP aims at -1.5 while the SPEC says peaks under -1, and that is not a
   * disagreement: the AAC encode runs after this filter and adds true peak
   * to a signal that measured compliant going in. Aiming at the ceiling
   * lands above it. src/loudness.ts holds both numbers and says so at
   * length; scripts/check-loudness.cjs measures the encoded file to prove
   * it, because measuring the wav would be measuring a file nobody gets.
   */
  "loudnorm=I=-14:TP=-1.5:LRA=11",
  "alimiter=limit=-1.5dB",
]
  .join(",");
const ENHANCE_FILTERS = `${CLEAN_FILTERS},${LEVEL_FILTERS}`;

const RENDERS = new Map();

/* A finished render waits this long to be collected before its files go. The
   Worker collects within seconds; this is only so a crashed collector cannot
   fill the disk. */
const COLLECT_WINDOW_MS = 30 * 60 * 1000;

/**
 * Pulls a source to local disk, ONCE.
 *
 * This is the whole reason an export could take hours. Every cut ran its own
 * ffmpeg against the presigned R2 URL, and the comment above that loop claimed
 * `-ss` before `-i` "seeks fast, and works over http by range request".
 * Measured against a 418 MB file on a byte-counting server, a single 3.2
 * second cut pulled **627 MB** — ffmpeg reads the file through while probing
 * and then again from the seek point to the end, about 1.5x the whole thing,
 * every time. Twenty cuts moved 15.4 GB.
 *
 * An edit is one cut per transcript line, so a twenty-line cut of a 2 GB
 * drone video was asking for sixty gigabytes over the wire. Batching the cuts
 * into one ffmpeg invocation was measured too and changed nothing (25.7s
 * against 27.3s, identical bytes) because it still opens the URL per input.
 * The only fix is to stop re-reading the source, and a local file also makes
 * every seek free.
 *
 * Returns null when the file will not fit, and the caller keeps the URL.
 */
async function fetchOnce(url, dest, budget) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`couldn't read the source (${res.status})`);

  /*
   * The budget is what is LEFT, not what one file may be.
   *
   * This compared each file against the whole allowance on its own, which was
   * right while an edit came from one video: there was only ever one master.
   * A cut assembled from the library is ten different videos, and ten 2 GB
   * masters each passed a 12 GB test and together filled the disk. The caller
   * spends the allowance down as it goes; anything that no longer fits keeps
   * its URL and is read over the network instead, which is slower and always
   * works.
   */
  const declared = Number(res.headers.get("content-length")) || 0;
  if (declared > (typeof budget === "number" ? budget : DISK_BUDGET)) {
    await res.body.cancel().catch(() => {});
    return null;
  }

  const { Readable } = await import("node:stream");
  const { pipeline } = await import("node:stream/promises");
  const { createWriteStream } = await import("node:fs");
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
  return dest;
}

/** How long a file runs, in seconds. 0 when it cannot be read. */
function probeDuration(url) {
  return new Promise((resolve) => {
    const pr = spawn("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", url,
    ]);
    let out = "";
    pr.stdout.on("data", (d) => { out += d; });
    pr.on("close", () => resolve(Number(out.trim()) || 0));
    pr.on("error", () => resolve(0));
  });
}

/**
 * THE FILM STARTS ON YOUR FIRST WORD (src/film-takes.ts, takeSpan). Only the
 * part of a take the voice is in is heard: from where it starts to where it
 * stops, with ends soft enough not to click. Cut from the sound itself and not
 * by seeking: a browser's recording has no index to seek by. The start of a
 * filter chain, or nothing for a take nobody has measured.
 */
function voiceIn(cut) {
  const v = cut.voiceIn, from = Number(v && v.from), to = Number(v && v.to);
  if (!v || !Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to - from < 0.1) return "";
  return `atrim=start=${from.toFixed(3)}:end=${to.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.02,afade=t=out:st=${(to - from - 0.05).toFixed(3)}:d=0.05,`;
}

/**
 * A FILM'S SOUND, JOINED TO THE SAMPLE.
 *
 * Each part's sound is AAC, which ends on a whole frame and starts with one of
 * its own: about a fortieth of a second more than its picture. The parts are
 * joined by their pictures' lengths, so those ends lie over each other, and a
 * filter reads them one after the other all the same: every cut put the sound
 * that much later. Eight cuts in, a line was a fifth of a second late, and a
 * film of seventy ended nearly two seconds behind its picture (27 Dec 2026,
 * found by asking the finished file where a first word was).
 *
 * So the sound is taken out of the parts, each from where its picture starts
 * and for exactly as long as its shot, and written end to end. The end of each
 * is worked out from the film's own clock, so rounding doesn't add up either.
 */
/** What a shot's sound is turned up or down by, in dB, so every voice in the film sits at one level (src/film-studio.ts). A loud moment in one turned up is held, never cut off. */
const dbOf = (x) => (Number.isFinite(Number(x)) ? Math.max(-24, Math.min(18, Number(x))) : 0);
const levelOf = (c) => (c && c.even && Number.isFinite(c.even.gain) && Number.isFinite(c.even.lift) ? `,${evenChain({ gain: dbOf(c.even.gain), lift: dbOf(c.even.lift) })}` : c && dbOf(c.level) ? `,volume=${dbOf(c.level)}dB${dbOf(c.level) > 0 ? ",alimiter=limit=0.9:level=false:attack=3:release=120" : ""}` : "");
async function filmSound(parts, cuts, dir, runFfmpeg) {
  const RATE = 48000, BYTES = 4, raw = `${dir}/sound.raw`;
  writeFileSync(raw, "");
  let clock = 0, wrote = 0, first = 0;
  for (let i = 0; i < parts.length; i++) {
    clock += Math.max(0.1, cuts[i].end_s - cuts[i].start_s);
    const want = Math.round(clock * RATE) - wrote, late = Math.max(0, (await startOf(parts[i], "v:0")) - (await startOf(parts[i], "a:0")));
    if (!i) first = late;
    const piece = `${dir}/sound-${i}.raw`;
    await runFfmpeg(["-hide_banner", "-loglevel", "error", "-i", parts[i], "-map", "0:a:0", "-af", `aformat=sample_fmts=s16:sample_rates=${RATE}:channel_layouts=stereo${levelOf(cuts[i])},atrim=start_sample=${Math.round(late * RATE)},asetpts=PTS-STARTPTS,apad,atrim=end_sample=${want}`, "-f", "s16le", "-y", piece]);
    const got = await readFile(piece);
    if (got.length !== want * BYTES) throw new Error(`a shot's sound came out ${got.length / BYTES} samples long and not ${want}`);
    appendFileSync(raw, got);
    await rm(piece, { force: true }).catch(() => {});
    wrote += want;
  }
  /* Half a second of nothing after it: the passes that follow end where the shorter of the two does, and that has to be the picture. */
  appendFileSync(raw, Buffer.alloc(RATE * BYTES / 2));
  /* How ffmpeg is told to read it, and how far into the joined parts the first picture is: they are read from that much sooner, so the film's first frame and its sound start together at nothing. */
  return { args: ["-f", "s16le", "-ar", String(RATE), "-ac", "2", "-i", raw], first };
}

/**
 * A film's own sound, made exactly as long as its picture, to mix something
 * under. The clean-up lets go of the last few hundredths of a second it is
 * given, and laying music under what was left cut the picture off with it.
 */
async function wholeSound(file) {
  /* The file's own length, which is the longer of the two: a last picture held says less than it is on for. */
  const len = Math.max(await probeDuration(file), (await startOf(file, "v:0")) + (await streamNumber(file, "v:0", "duration")));
  return len > 0 ? `[0:a]apad,atrim=0:${len.toFixed(3)}[film];` : "[0:a]anull[film];";
}

/** When a stream of a file starts, in seconds. */
const startOf = (file, which) => streamNumber(file, which, "start_time");
function streamNumber(file, which, what) {
  return new Promise((resolve) => {
    const pr = spawn("ffprobe", ["-v", "error", "-select_streams", which, "-show_entries", `stream=${what}`, "-of", "default=nk=1:nw=1", file]);
    let out = "";
    pr.stdout.on("data", (d) => (out += d));
    pr.on("close", () => resolve(Number(out.trim()) || 0));
    pr.on("error", () => resolve(0));
  });
}

/** Whether a file has sound in it at all. A clip asked to be heard that has none is silence, not a failed film. */
function probeHasAudio(url) {
  return new Promise((resolve) => {
    const pr = spawn("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "stream=index", "-of", "csv=p=0", url]);
    let out = "";
    pr.stdout.on("data", (d) => { out += d; });
    pr.on("close", () => resolve(out.trim().length > 0));
    pr.on("error", () => resolve(false));
  });
}

/**
 * The shape of a file's picture, for deciding whether to crop or letterbox.
 *
 * Null when it cannot be read — a voiceover take has no video stream, and an
 * unreadable source falls back to letterboxing, which is never wrong, only
 * ugly.
 */
function probeShape(url) {
  return new Promise((resolve) => {
    const pr = spawn("ffprobe", [
      "-v", "error", "-select_streams", "v:0",
      "-show_entries", "stream=width,height,avg_frame_rate",
      "-of", "csv=p=0:s=x", url,
    ]);
    let out = "";
    pr.stdout.on("data", (d) => { out += d; });
    pr.on("close", () => {
      const m = /^(\d+)x(\d+)(?:x(\d+\/\d+))?/.exec(out.trim()), fps = m ? fpsOf(m[3]) : undefined;
      resolve(m && Number(m[2]) ? { w: Number(m[1]), h: Number(m[2]), ...(fps ? { fps } : {}) } : null);
    });
    pr.on("error", () => resolve(null));
  });
}

/** Runs `work` over `items`, `lanes` at a time, calling `onDone` as each lands. */
async function pool(items, lanes, work, onDone) {
  let next = 0;
  const lane = async () => {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      await work(items[i], i);
      onDone?.();
    }
  };
  await Promise.all(Array.from({ length: Math.min(lanes, items.length) }, lane));
}

/**
 * POST /render — starts one, and answers with its id.
 *
 * Body: { cuts: [{ url, start_s, end_s }], format, aspect }
 *
 * Cuts each range to its own file and concatenates them. The obvious
 * alternative — one giant filter_complex with trim/concat — is faster on
 * paper but fails opaquely on long inputs and is far harder to reason about
 * when a single range is wrong. This way each range is an independent step:
 * one bad range fails visibly instead of corrupting the whole output.
 *
 * The ranges are re-encoded (not stream-copied) because a copy can only cut on
 * keyframes, which would shift every cut point by up to several seconds — the
 * user struck a word, so the cut has to land on that word.
 */
function render(plan, res) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const dir = `/tmp/render-${id}`;
  const cuts = Array.isArray(plan?.cuts) ? [...plan.cuts] : [];
  /* A long film from its sections, which are finished files already (parts.mjs). */
  const joining = Boolean(plan?.join && Array.isArray(plan.join.parts) && plan.join.parts.length);
  if (!cuts.length && !joining) return jsonError(res, 400, { error: "nothing to render" });
  /* The same work asked for again while it is being made, by a job that was cut off and has begun again: it is told about the one that is going. */
  const going = plan.key ? [...RENDERS].find(([, j]) => j.key === plan.key && !j.error && !j.stopped) : null;
  if (going) {
    res.writeHead(202, { "content-type": "application/json" });
    return void res.end(JSON.stringify({ id: going[0] }));
  }

  /*
   * Size and shape are independent, and were not.
   *
   * Every non-landscape aspect hardcoded 1080 on its long edge, so "4K +
   * vertical" rendered at 1080 wide — while the Worker charged the Studio plan
   * for a 4K the user never received. The export panel presents Size and Shape
   * as two separate choices, so they have to be two separate choices.
   *
   * The long edge comes from the format; the short edge from the aspect. Both
   * are forced even, because h264 will not encode an odd dimension.
   */
  const LONG = { mp4_360: 640, mp4_720: 1280, mp4_1080: 1920, mp4_4k: 3840 };
  const RATIO = { "9:16": 9 / 16, "1:1": 1, "4:5": 4 / 5, "16:9": 16 / 9 };
  const even = (n) => Math.max(2, Math.round(n / 2) * 2);

  const long = LONG[plan.format] || LONG.mp4_1080;
  const ratio = RATIO[plan.aspect] ?? RATIO["16:9"];
  /* Landscape keeps the long edge horizontal; anything taller than it is wide
     puts the format's long edge on the HEIGHT, so 4K vertical is 2160x3840
     rather than a 1080 letterbox of it. */
  const [w, h] = ratio >= 1
    ? [even(long), even(long / ratio)]
    : [even(long * ratio), even(long)];

  mkdirSync(dir, { recursive: true });

  const job = {
    stage: "fetching your footage",
    done: 0,
    total: cuts.length,
    pct: 0,
    error: null,
    outPath: null,
    durationS: 0,
    bytes: 0,
    dir,
    at: Date.now(),
    stopped: false,
    running: new Set(),
    /* What it is being made from, to know it again (`going`, above). */
    key: typeof plan.key === "string" ? plan.key : null,
  };
  RENDERS.set(id, job);

  /* Held so a stop can kill them. A part that is already encoding would
     otherwise run to completion after the user gave up on it. */
  /* `on`: told how many seconds of the file are done, as it goes. */
  const runFfmpeg = (args, on) =>
    new Promise((resolve, reject) => {
      const ff = spawn("ffmpeg", on ? ["-progress", "pipe:1", "-nostats", ...args] : args);
      if (on) ff.stdout.on("data", (d) => { const t = [...String(d).matchAll(/out_time_us=(\d+)/g)].pop(); if (t) on(Number(t[1]) / 1e6); });
      job.running.add(ff);
      let err = "";
      ff.stderr.on("data", (d) => (err += d));
      ff.on("error", (e) => { job.running.delete(ff); reject(e); });
      ff.on("close", (code, signal) => {
        job.running.delete(ff);
        if (job.stopped) return reject(new Error("stopped"));
        if (code === 0) return resolve();
        /*
         * ALWAYS SAY SOMETHING.
         *
         * This rejected with new Error(err.slice(-800)), and ffmpeg killed by
         * a signal writes nothing to stderr — so the message was the empty
         * string, String(e.message || e) collapsed to "Error", and the export
         * panel showed the user {"error":"Error"}. An error that names neither
         * the cause nor the step is worse than no error, because there is
         * nothing to act on and nothing to report.
         */
        const why = err.trim().slice(-800)
          || (signal ? "ffmpeg was killed (" + signal + ") — most likely out of memory" : "ffmpeg exited " + code + " with no output");
        reject(new Error(why));
      });
    });

  (async () => {
    const t0 = Date.now();
    try {
      if (joining) {
        const { outPath, said, voice, secs, loudness } = await joinParts({ plan, job, dir, run: runFfmpeg, threads: String(FF_THREADS * LANES), level: enhanceArgs(LEVEL_FILTERS, plan.steady, true), heardIn, encode: ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", ...held(w, h), "-pix_fmt", "yuv420p"] });
        return await closeOut({ id, job, outPath, said, ends: [], t0, what: `${plan.join.parts.length} sections`, voice, secs, measured: { loudness } });
      }
      /*
       * ONE download per distinct source, before any cutting.
       *
       * Voiceover takes are counted too: they are small, and a take reused
       * across several beats would otherwise be pulled once per beat.
       */
      /* A montage's videos are sources too (src/film-render.ts, montageClips). */
      const montageUrls = (c) => (c.montageClips && Array.isArray(c.montageClips.pieces) ? c.montageClips.pieces.map((p) => p && p.url).filter(Boolean) : []);
      /* And a take laid over its shot (inset), which is usually the voice's own file under a second signature. */
      const wanted = [...new Set(cuts.flatMap((c) => [c.url, c.voiceUrl, c.inset && c.inset.url, c.mix && c.mix.url, c.cutout && c.cutout.url, ...(c.stills || []).map((s) => s.url), ...montageUrls(c)]).filter(Boolean))];
      const local = new Map();
      let fetched = 0;
      /* Spent down as each source lands, so ten videos share one disk rather
         than each being measured against the whole of it. */
      /* One shot made to be looked at reads the seconds it uses out of a long video where it is, and fetches only what is small (src/film-looks.ts, askShot). */
      let left = plan.fetchUnderMb > 0 ? Math.min(DISK_BUDGET, Number(plan.fetchUnderMb) * 1e6) : DISK_BUDGET;
      for (const url of wanted) {
        const ext = (String(url).split("?")[0].match(/\.[a-z0-9]{2,4}$/i) || [".mp4"])[0];
        const dest = `${dir}/source-${local.size}${ext}`;
        const got = await fetchOnce(url, dest, left).catch(() => null);
        if (got) {
          local.set(url, got);
          try { left -= statSync(got).size; } catch { /* unreadable size: assume it took its share */ }
        }
        fetched++;
        job.pct = Math.round((fetched / wanted.length) * 15);
      }
      /* Anything too big for the disk keeps its URL and takes the old path. */
      const at = (url) => (url ? local.get(url) || url : url);

      /*
       * WHAT SHAPE EACH SOURCE IS, so a cut can be filled rather than boxed.
       *
       * One ffprobe per distinct video, not per cut — a forty-cut edit from
       * one video asks once. Voice takes are skipped: they have no picture.
       */
      const shapes = new Map();
      for (const url of new Set(cuts.flatMap((c) => [c.url, c.mix && c.mix.url, ...montageUrls(c)]).filter(Boolean))) {
        shapes.set(url, await probeShape(at(url)));
      }
      /* One with somebody cut out of it is a picture above and where they are below: its shape is the shape of one of them. */
      for (const c of cuts) if (c.cutout && c.cutout.url && Number(c.cutout.w) > 0 && Number(c.cutout.h) > 0) shapes.set(c.cutout.url, { w: Number(c.cutout.w), h: Number(c.cutout.h) });

      job.stage = "cutting";
      const parts = new Array(cuts.length);

      /*
       * FILL THE FRAME, OR BOX IT — and which one depends on the source.
       *
       * Every cut used to be scaled down until it fit inside the frame and the
       * remainder filled with black. For the thing this product exists to make
       * that is close to a bug: a 16:9 source in a 9:16 short came out 1080x608
       * in a 1080x1920 box, so the picture was about a THIRD of the frame and
       * the rest was bars. OpusClip's whole visual signature is that it fills.
       *
       * CROP when the source is WIDER than the frame: the sides go and the
       * middle stays, and the middle is where a person talking to a camera is.
       *
       * PAD when the source is TALLER: cropping a vertical source into a
       * landscape frame takes a band across the middle and removes the
       * speaker's head. Pillarboxing looks boxed; that one looks broken.
       *
       * Either way the output is exactly w x h, which everything downstream
       * depends on — the concat below is a stream copy and will not join parts
       * that differ, the voice branch appends tpad to this same string, and the
       * caption geometry is measured off w and h.
       */
      const CROP = `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`;
      const PAD = `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1`;
      const fillFor = (url) => {
        const shape = shapes.get(url);
        if (!shape) return PAD;
        /* Equal shapes make both a no-op; the tolerance keeps a 1919x1080
           master from being treated as taller than 16:9 and boxed. */
        /* A film's page fills the screen with anything that isn't upright, and the file did it only where the picture was being pushed in on: half the old film in one cut had black down its sides (src/film-frame.ts, FILLS_FROM). */
        return shape.w / shape.h >= Math.min(Number(plan.fillsFrom) > 0 ? Number(plan.fillsFrom) : Infinity, w / h - 0.005) ? CROP : PAD;
      };

      /* An SVG frame as a PNG the size of the film: rsvg-convert, and nothing
         drawn here — "graphics are code, never pixels". */
      const rasterise = async (svg, i) => {
        const svgPath = `${dir}/card-${String(i).padStart(4, "0")}.svg`;
        const pngPath = `${dir}/card-${String(i).padStart(4, "0")}.png`;
        writeFileSync(svgPath, svg);
        const rs = spawn("rsvg-convert", ["-w", String(w), "-h", String(h), "-o", pngPath, svgPath]);
        await new Promise((resolve, reject) => {
          let err = "";
          rs.stderr.on("data", (d) => { err += d; });
          rs.on("error", reject);
          rs.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`rsvg-convert: ${err}`))));
        });
        if (!existsSync(pngPath) || statSync(pngPath).size === 0) {
          throw new Error("rsvg-convert produced nothing — the picture would be a blank frame");
        }
        return pngPath;
      };

      /*
       * THE DRAWING ENGINE, as the page is sent it (src/sketch.ts,
       * `drawingMotion`): src/film-render.ts sends its source once, and a
       * moving drawing is drawn here, moment by moment, by the same code that
       * draws it in the player. It closes over nothing; the bundler's
       * `__name` wrapper is the one name it needs, a pass-through. If it will
       * not load, every drawing is still sent as a still and goes out still.
       */
      let engine = null;
      if (typeof plan.engine === "string" && plan.engine) {
        try {
          engine = new Function("__name", "return (" + plan.engine + ")()")((f) => f);
          if (typeof engine?.marks !== "function") engine = null;
        } catch (e) {
          console.log("[render] the drawing engine would not load, so drawings go out still: " + (e && e.message));
          engine = null;
        }
      }
      const FPS = Math.max(1, Math.min(30, Number(plan.fps) || 12));

      /*
       * THE CAMERA ON A STILL (src/film-render.ts, pushSource), sent as its
       * own source the same way: given a pushed cut and a moment, the text
       * that goes between its frame's two halves — how far in the picture is
       * drawn, by the function the player moves it with. If it will not
       * load, or does not answer a trial cut with text, the picture goes out
       * held still.
       */
      let pushFn = null;
      if (typeof plan.push === "string" && plan.push) {
        try {
          pushFn = new Function("__name", "return (" + plan.push + ")")((f) => f);
          const trial = typeof pushFn === "function" ? pushFn({ dur: 6 }, 1) : null;
          if (typeof trial !== "string" || !trial) pushFn = null;
        } catch (e) {
          console.log("[render] the camera move would not load, so generated pictures go out still: " + (e && e.message));
          pushFn = null;
        }
      }
      const PUSH_FPS = Math.max(1, Math.min(30, Number(plan.pushFps) || 30));

      /*
       * A PICTURE WRAPPED ON A BALL (src/globe.ts), its engine sent as its
       * own source like the two above: given the picture's pixels, a frame's
       * size and a moment, it answers with that frame's pixels — the code the
       * player draws the globe with. If it will not load, a globe goes out
       * as its held frame, which says what it shows in words.
       */
      let globe = null;
      if (typeof plan.globe === "string" && plan.globe) {
        try {
          globe = new Function("__name", "return (" + plan.globe + ")()")((f) => f);
          if (typeof globe?.frame !== "function") globe = null;
        } catch (e) {
          console.log("[render] the globe engine would not load, so globes go out as their held frames: " + (e && e.message));
          globe = null;
        }
      }
      const GLOBE_FPS = Math.max(1, Math.min(30, Number(plan.globeFps) || 30));

      /*
       * A STILL WITH DEPTH (src/depth-move.ts): the same again. Given the
       * still's pixels, the grey picture of how deep it is, a frame's size,
       * a moment and the move, it answers with that frame's pixels. If it
       * will not load, the shot goes out as its held frame.
       */
      let deep = null;
      if (typeof plan.deep === "string" && plan.deep) {
        try {
          deep = new Function("__name", "return (" + plan.deep + ")()")((f) => f);
          if (typeof deep?.frame !== "function") deep = null;
        } catch (e) {
          console.log("[render] the depth engine would not load, so stills with depth go out as their held frames: " + (e && e.message));
          deep = null;
        }
      }
      const DEEP_FPS = Math.max(1, Math.min(30, Number(plan.deepFps) || 30));

      /*
       * A PHOTO ON A TABLE (src/photo-table.ts): the same again. Given the
       * photo's pixels, a frame's size, a moment and the point it is lit at,
       * it answers with that frame's pixels. If it will not load, the shot
       * goes out as its held frame.
       */
      let table = null;
      if (typeof plan.table === "string" && plan.table) {
        try {
          table = new Function("__name", "return (" + plan.table + ")()")((f) => f);
          if (typeof table?.frame !== "function") table = null;
        } catch (e) {
          console.log("[render] the photo engine would not load, so photos on a table go out as their held frames: " + (e && e.message));
          table = null;
        }
      }
      const TABLE_FPS = Math.max(1, Math.min(30, Number(plan.tableFps) || 30));

      /*
       * A SECTION TOLD AS ONE SCENE (src/scene.ts): the same again, on a
       * canvas. The engine draws a moment of a scene on a canvas it is
       * given; here that is @napi-rs/canvas, which draws what the page's
       * canvas draws, in the faces the page uses.
       *
       * IF IT WILL NOT LOAD THE RENDER STOPS. A scene is a whole section:
       * there is no held frame that would stand in for one, and a film that
       * went out black where its best minute should be is worse than one
       * that says it couldn't be made.
       */
      const stages = new Map();
      let sceneDraw = null, sceneCanvas = null, stageCanvas = null;
      if (plan.scenes && typeof plan.scene === "string" && Object.keys(plan.scenes).length) {
        const { createCanvas, loadImage, GlobalFonts } = await import("@napi-rs/canvas");
        for (const d of [process.env.FONTS_DIR, "/usr/local/share/fonts/aldershot"]) if (d && existsSync(d)) GlobalFonts.loadFontsFromDir(d);
        if (!table) throw new Error("a scene needs the photo engine, and it didn't load");
        sceneDraw = new Function("__name", "return (" + plan.scene + ")()")((f) => f);
        sceneCanvas = createCanvas(w, h);
        stageCanvas = createCanvas;
        for (const [key, s] of Object.entries(plan.scenes)) {
          const images = new Map(), pixels = new Map();
          for (const [name, uri] of Object.entries(s.pictures || {})) {
            const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(uri || ""));
            if (!m) throw new Error("the scene's picture " + name + " isn't a picture");
            images.set(name, await loadImage(Buffer.from(m[2], "base64")));
          }
          /* The frame of each line's clip that is on at this moment, put here before it is asked for (`clipReel`). */
          const now = new Map();
          stages.set(key, {
            scene: s.scene, clips: Object.entries(s.clips || {}), now,
            kit: {
              clip: (line) => now.get(line) || null,
              canvas: createCanvas, table, faces: plan.sceneFaces || { say: "sans-serif", quote: "serif", count: "monospace" },
              image: (name) => images.get(name) || null,
              pixels: (name) => {
                const have = pixels.get(name), im = images.get(name);
                if (have || !im) return have || null;
                const c = createCanvas(im.width, im.height), x = c.getContext("2d");
                x.drawImage(im, 0, 0);
                const got = { w: im.width, h: im.height, data: x.getImageData(0, 0, im.width, im.height).data };
                pixels.set(name, got);
                return got;
              },
            },
          });
        }
      }
      const SCENE_FPS = Math.max(1, Math.min(30, Number(plan.sceneFps) || 30));

      /* ffmpeg, fed frames on its stdin: `feed` writes them, a frame at a time, and waits when the pipe is full. */
      const runFfmpegFed = (args, feed) =>
        new Promise((resolve, reject) => {
          const ff = spawn("ffmpeg", args, { stdio: ["pipe", "ignore", "pipe"] });
          job.running.add(ff);
          let err = "", gone = false;
          ff.stderr.on("data", (d) => (err += d));
          ff.stdin.on("error", () => { gone = true; });
          ff.on("error", (e) => { job.running.delete(ff); reject(e); });
          ff.on("close", (code, signal) => {
            job.running.delete(ff);
            if (job.stopped) return reject(new Error("stopped"));
            if (code === 0) return resolve();
            reject(new Error(err.slice(-800) || `ffmpeg exited ${code === null ? "on " + signal : "with " + code} while being fed frames`));
          });
          const write = (buf) =>
            new Promise((ok) => {
              if (gone || job.stopped) return ok(false);
              if (ff.stdin.write(buf)) return ok(true);
              ff.stdin.once("drain", () => ok(true));
            });
          feed(write).then(() => { try { ff.stdin.end(); } catch {} }, (e) => { try { ff.stdin.end(); } catch {} reject(e); });
        });

      /* A picture's pixels, RGBA, by way of ffmpeg: whatever it is (PNG, JPEG, WebP), at its own size. */
      const pixelsOf = (file) =>
        new Promise((resolve, reject) => {
          const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { stdio: ["ignore", "pipe", "pipe"] });
          const parts = [];
          let err = "";
          ff.stdout.on("data", (d) => parts.push(d));
          ff.stderr.on("data", (d) => (err += d));
          ff.on("error", reject);
          ff.on("close", (code) => (code === 0 ? resolve(Buffer.concat(parts)) : reject(new Error("couldn't read a picture: " + err.slice(-300)))));
        });

      /* A picture sent as a data URI, as its pixels: written down, measured, read, and the file removed. `what` names it in an error. */
      const pictureOf = async (uri, name, what) => {
        const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(uri || ""));
        if (!m) throw new Error(what + " isn't a picture");
        const file = `${dir}/${name}.${m[1] === "jpeg" ? "jpg" : m[1]}`;
        writeFileSync(file, Buffer.from(m[2], "base64"));
        try {
          const shape = await probeShape(file);
          if (!shape) throw new Error(what + " couldn't be measured");
          const raw = await pixelsOf(file);
          if (raw.length !== shape.w * shape.h * 4) throw new Error(what + " came out the wrong size");
          return { w: shape.w, h: shape.h, data: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) };
        } finally {
          await rm(file, { force: true }).catch(() => {});
        }
      };

      /*
       * A SHOT DRAWN FRAME BY FRAME IN CODE: `draw(lt, buf)` fills `buf`
       * with the frame `lt` seconds in, `fw` by `fh`, and every frame is fed
       * to ffmpeg as raw video — scaled to the film's size when it was drawn
       * smaller. What sits on top of the picture (its label, a credit,
       * words) is the shot's own overlay, drawn once as SVG with nothing
       * behind it at the film's size, and laid over every frame. Held for
       * the shot, with the take under it or silence, as every film shot is.
       */
      const drawnShot = async (cut, i, out, over, fw, fh, fps, draw) => {
        const holdS = Math.max(0.1, cut.end_s - cut.start_s);
        const overPath = await rasterise(over, i);
        const n = Math.max(1, Math.ceil(holdS * fps));
        const buf = new Uint8ClampedArray(fw * fh * 4);
        /* The clip's own sound, from where it comes in, when that is the shot's sound. */
        const own = cut.scene && cut.clip && cut.clip.sound === true && cut.url && (await probeHasAudio(at(cut.url)));
        const heard = own ? [...(Number(cut.clip.from) > 0 ? ["-ss", Number(cut.clip.from).toFixed(3)] : []), "-i", at(cut.url)] : cut.voiceUrl ? ["-i", at(cut.voiceUrl)] : null;
        const pic = fw === w && fh === h ? "[0:v]" : `[0:v]scale=${w}:${h}:flags=bicubic[p];[p]`;
        await runFfmpegFed([
          "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
          "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${fw}x${fh}`, "-framerate", String(fps), "-i", "pipe:0",
          "-i", overPath,
          ...(heard
            ? [...heard, "-filter_complex", pic + "[1:v]overlay=format=auto,format=yuv420p[v];[2:a]" + (own ? "" : voiceIn(cut)) + "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:" + holdS.toFixed(3) + "[a]", "-map", "[v]", "-map", "[a]"]
            : ["-f", "lavfi", "-t", holdS.toFixed(3), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000", "-filter_complex", pic + "[1:v]overlay=format=auto,format=yuv420p[v]", "-map", "[v]", "-map", "2:a"]),
          "-r", "30",
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
          "-t", holdS.toFixed(3), "-avoid_negative_ts", "make_zero", "-y", out,
        ], async (write) => {
          for (let k = 0; k < n; k++) {
            await draw(k / fps, buf);
            /* Drawing holds this process, and a pipe that is never full never lets go of it: whoever asks how far along the render is has to be answered between frames, or it looks dead and is given up on. */
            await new Promise((next) => setImmediate(next));
            /* A copy: the engine fills the same buffer for the next frame. */
            if (!(await write(Buffer.from(buf)))) break;
          }
        });
      };

      /*
       * A CLIP IN A SCENE'S WINDOW (src/film-staged.ts, StageClip): the file
       * read forward as raw frames, at the rate the scene is drawn, only for
       * the stretch this cut draws. Asked for a moment, it reads on to that
       * frame; before the clip's own shot that is its first frame and after
       * it its last, so the window can open and close on it. A file that
       * gives no picture stops the render: the window is there to show it.
       */
      const clipReel = (line, c, from, holdS) => {
        const url = cuts[c.cut] && cuts[c.cut].url, shape = shapes.get(url);
        if (!url || !shape || !shape.w) throw new Error("the clip in the scene couldn't be read");
        const k = Math.min(1, w / shape.w, h / shape.h) || 1, fw = Math.max(2, Math.round((shape.w * k) / 2) * 2), fh = Math.max(2, Math.round((shape.h * k) / 2) * 2), size = fw * fh * 4;
        const clamp = (t) => Math.max(0, Math.min(c.dur, t - c.at));
        const a = clamp(from), len = clamp(from + holdS) - a + 2 / SCENE_FPS;
        const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-ss", (Number(c.from) + a).toFixed(3), "-i", at(url), "-t", len.toFixed(3), "-an", "-vf", `fps=${SCENE_FPS},scale=${fw}:${fh},setsar=1`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { stdio: ["ignore", "pipe", "ignore"] });
        job.running.add(ff);
        ff.on("close", () => job.running.delete(ff));
        ff.on("error", () => job.running.delete(ff));
        const chunks = ff.stdout[Symbol.asyncIterator]();
        let have = [], held = 0, got = -1, over = false, canvas = null;
        const next = async () => {
          while (held < size && !over) { const x = await chunks.next(); if (x.done) over = true; else { have.push(x.value); held += x.value.length; } }
          if (held < size) return null;
          const all = Buffer.concat(have); have = [all.subarray(size)]; held -= size;
          return all.subarray(0, size);
        };
        return {
          line,
          async frame(t) {
            const want = Math.max(0, Math.round((clamp(t) - a) * SCENE_FPS));
            let data = null;
            while (got < want) { const f = await next(); if (!f) break; data = f; got++; }
            if (data) {
              canvas = canvas || stageCanvas(fw, fh);
              const x = canvas.getContext("2d"), im = x.createImageData(fw, fh);
              im.data.set(data); x.putImageData(im, 0, 0);
            }
            if (!canvas) throw new Error("the clip in the scene gave no picture");
            return { image: canvas, width: fw, height: fh };
          },
          close() { ff.kill("SIGKILL"); },
        };
      };

      /*
       * REFRAME (a short's "Follow the speaker" and "Whole frame"). Whole frame
       * boxes the picture whatever its shape. Follow the speaker crops a wide
       * picture where the face is rather than from the middle: two frames a
       * second are read for faces (faces.py), the pan is solved over them
       * (follow.mjs), and the crop moves along it. A part with no face in it,
       * or that can't be read, is cropped from the middle as before, and the
       * count of parts followed goes back to the Worker as x-reframe.
       */
      const STEP = 0.5;
      const facesOver = async (cut, i) => {
        const fdir = `${dir}/follow-${String(i).padStart(4, "0")}`;
        mkdirSync(fdir, { recursive: true });
        await runFfmpeg([
          "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
          "-ss", String(cut.start_s), "-to", String(cut.end_s), "-i", at(cut.url),
          "-vf", `fps=${1 / STEP},scale=320:-2`, "-q:v", "4", "-y", `${fdir}/f-%05d.jpg`,
        ]);
        const said = await new Promise((resolve) => {
          const py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [process.env.FACES_SCRIPT || "/app/faces.py", fdir], { stdio: ["ignore", "pipe", "pipe"] });
          let so = "";
          const timer = setTimeout(() => { try { py.kill("SIGKILL"); } catch {} }, 300000);
          py.stdout.on("data", (d) => (so += d));
          py.on("error", () => { clearTimeout(timer); resolve(null); });
          py.on("close", () => {
            clearTimeout(timer);
            try { resolve(JSON.parse(so.trim().split("\n").pop() || "")); } catch { resolve(null); }
          });
        });
        await rm(fdir, { recursive: true, force: true }).catch(() => {});
        if (!said || said.ok !== true || !Array.isArray(said.frames)) return null;
        return said.frames;
      };
      const followCentres = async (cut, i) => {
        const frames = await facesOver(cut, i), xs = frames && track(frames);
        return xs && xs.some((x) => x !== null) ? xs : null;
      };
      job.reframe = { followed: 0, of: 0 };
      /*
       * A SHOT OF AN OLD FILM FILLS THE FRAME (src/film-player.ts, reelView).
       * The plan's own function says which part of the file the shot opens
       * on; that part is cropped out and brought to the film's size. A file
       * whose shape couldn't be read, or a plan without the function, is
       * fitted as any clip is.
       */
      let markSvg = null;
      if (typeof plan.markSvg === "string") {
        try { markSvg = new Function("__name", "return (" + plan.markSvg + ")")((f) => f); } catch { markSvg = null; }
      }
      const EMPTY_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540"></svg>';
      let reelView = null;
      if (typeof plan.reelView === "string") {
        try {
          reelView = new Function("__name", "return (" + plan.reelView + ")")((f) => f);
          const trial = reelView([0, 0, 1, 1], 4 / 3, 16 / 9, 0, 0);
          if (!Array.isArray(trial) || trial.length !== 4 || !trial.every(Number.isFinite)) reelView = null;
        } catch {
          reelView = null;
        }
      }
      /* A face held on one point is framed afresh every frame (hold.mjs): this is the half before the frames are laid, and `driftFor` has the other. */
      const heldFor = (url, view, start, holdS, w0 = w, h0 = h) => (view && view.hold && !view.place ? holdFilter(view.hold, shapes.get(url), { w: w0, h: h0, start: Number(start) || 0, secs: holdS, rate: Number(view.rate) >= 0.25 && Number(view.rate) < 1 ? Number(view.rate) : 1 }) : null);
      // Its light and colour brought to the rest of the film's (src/film-light.ts): the same three numbers the page gives CSS, said to ffmpeg (src/film-finish.ts, eqFor).
      const toneOf = (view) => {
        const t = view && view.tone, g = Number(t && t.gain), c = Number(t && t.contrast), k = Number(t && t.colour);
        return g >= 0.5 && g <= 2 && c >= 0.5 && c <= 2 && k >= 0 && k <= 3 ? `eq=contrast=${(g * c).toFixed(3)}:brightness=${(0.5 * c * (g - 1)).toFixed(3)}:saturation=${(k * g * c).toFixed(3)},lutyuv=u=val+1:v=val+1,` : "";
      };
      const viewFor = (url, view, start, holdS, w0 = w, h0 = h) => {
        const seen = viewOf(url, view, start, holdS, w0, h0);
        /* First, on the clip alone: after it is placed, the black round it would be changed too. */
        return seen ? toneOf(view) + seen : seen;
      };
      /* The pictures between the ones a slowed clip has (slow.mjs). Not where somebody is cut out of it: their cut-out has the clip's own pictures and no others. */
      const between = (view, url) => { const m = view.asIs ? "" : smoothed(Number(view.rate), shapes.get(url)?.fps); return m ? `${m},` : ""; };
      const viewOf = (url, view, start, holdS, w0, h0) => {
        const held = heldFor(url, view, start, holdS, w0, h0);
        if (held) return `${Number(view.rate) >= 0.25 && Number(view.rate) < 1 ? `setpts=(PTS-STARTPTS)/${Number(view.rate).toFixed(3)},${between(view, url)}` : ""}${held.first}`;
        const shape = shapes.get(url), b = view && view.box;
        if (!reelView || !shape || !Array.isArray(b) || b.length !== 4 || !b.every((k) => Number.isFinite(k) && k >= 0 && k <= 1)) return null;
        const even = (n) => Math.max(2, Math.floor(n / 2) * 2);
        // In one part of a black screen (src/film-plan.ts, ClipLook): brought to that part's size and set there.
        // At its own shape with all of it seen (src/film-frame.ts, fitPlace: the same sum).
        const own = ((b[2] - b[0]) * shape.w) / ((b[3] - b[1]) * shape.h) / (w / h), fw = Math.min(1, own), fh = Math.min(1, 1 / own);
        const pl = view.fit === true ? (Math.abs(own - 1) < 0.005 ? null : [(1 - fw) / 2, (1 - fh) / 2, (1 + fw) / 2, (1 + fh) / 2]) : Array.isArray(view.place) && view.place.length === 4 && view.place.every((k) => Number.isFinite(k) && k >= 0 && k <= 1) && view.place[0] < view.place[2] && view.place[1] < view.place[3] ? view.place : null;
        const pw = pl ? even((pl[2] - pl[0]) * w) : w0, ph = pl ? even((pl[3] - pl[1]) * h) : h0;
        // Slowed: every frame stands for longer, before the frames are laid at thirty a second.
        const rate = Number(view.rate) >= 0.25 && Number(view.rate) < 1 ? Number(view.rate) : 1;
        const r = reelView(b, shape.w / shape.h, pw / ph, 0, 0);
        const cw = even((r[2] - r[0]) * shape.w), ch = even((r[3] - r[1]) * shape.h);
        const cx = Math.max(0, Math.min(shape.w - cw, Math.round(r[0] * shape.w))), cy = Math.max(0, Math.min(shape.h - ch, Math.round(r[1] * shape.h)));
        return `${rate < 1 ? `setpts=(PTS-STARTPTS)/${rate.toFixed(3)},` : ""}crop=${cw}:${ch}:${cx}:${cy},scale=${pw}:${ph}:flags=lanczos,${between(view, url)}setsar=1${pl ? `,pad=${w}:${h}:${Math.min(w - pw, even(pl[0] * w + 1))}:${Math.min(h - ph, even(pl[1] * h + 1))}:black` : ""}`;
      };
      /*
       * AND DRIFTS: pushed in on its centre, evenly, to `push` closer by the
       * shot's end. Drawn between pixels, every frame, so a move this slow
       * doesn't step. After the last frame is held, so a shot that outlasts
       * its footage is still moving.
       */
      // A clip that is stopped has the colour go out of it as it is pushed in (src/film-player.ts, DRAIN_S), as the player does it: the same ease, down to an eighth of its colour and four fifths of its light.
      const drainFor = (view, holdS) => {
        const d = Number(view && view.drain);
        if (!(d > 0) || d > 1) return "";
        const u = `min(1,t/${(d * holdS).toFixed(3)})`, e = `(${u}*${u}*(3-2*${u}))`;
        return `,eq=eval=frame:saturation='1-0.88*${e}':contrast='1-0.2*${e}':brightness='-0.1*${e}'`;
      };
      const driftFor = (view, holdS, url, start, w0 = w, h0 = h) => {
        const held = heldFor(url, view, start, holdS, w0, h0);
        const asked = Number(view && view.push), p = asked > 0 && asked <= 0.5 && !held ? asked : 0;
        // Closer on a word (src/film-over.ts, CLOSER_BY): a step in at each, on the frame the player steps on.
        const steps = (Array.isArray(view && view.closer) ? view.closer : []).map(Number).filter((c) => c >= 0 && c < 1).slice(0, 6).map((c) => Math.ceil(c * holdS * 30 - 0.01) + 1);
        if (!p && !steps.length) return held ? held.then : drainFor(view, holdS);
        const n = Math.max(1, Math.round(holdS * 30));
        const by = `(1+${p.toFixed(4)}*min(1,on/${n}))`, m = `(0.5-0.5/${by})`;
        if (!steps.length) return `${held ? held.then : ""},perspective=x0='W*${m}':y0='H*${m}':x1='W-W*${m}':y1='H*${m}':x2='W*${m}':y2='H-H*${m}':x3='W-W*${m}':y3='H-H*${m}':sense=source:eval=frame:interpolation=cubic${drainFor(view, holdS)}`;
        // The jumps are about a point a quarter of the way down (src/film-player.ts, reelView).
        const j = `pow(1.18,${steps.map((f) => `gte(on,${f})`).join("+")})`, x = `(0.5-0.5/(${by}*${j}))`, y = `(${m}+0.25*(1-1/${j})/${by})`, e = `(${y}+1/(${by}*${j}))`;
        return `${held ? held.then : ""},perspective=x0='W*${x}':y0='H*${y}':x1='W-W*${x}':y1='H*${y}':x2='W*${x}':y2='H*${e}':x3='W-W*${x}':y3='H*${e}':sense=source:eval=frame:interpolation=cubic${drainFor(view, holdS)}`;
      };

      /* A stretch of a film, stood up (container/tall.mjs): each of its shots framed for itself, in the one pass. */
      const tall = readTall(plan.tall, cuts.length === 1 ? cuts[0].end_s - cuts[0].start_s : 0);
      const tallFor = async (cut) => {
        const shape = shapes.get(cut.url), crop = shape ? w / (shape.w * (h / shape.h)) : 1, shots = [], wanted = crop < 0.98 && tall.some((s) => s.fill);
        /* Every cut in it, to the frame: a clip has cuts of its own, and following somebody across one is a picture of nobody. */
        const cutsIn = !wanted ? [] : await new Promise((resolve) => {
          const ff = spawn("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS), "-i", at(cut.url), "-an", "-vf", "scale=320:-2,select='gt(scene,0.28)',metadata=print:file=-", "-f", "null", "-"], { stdio: ["ignore", "pipe", "ignore"] });
          let so = ""; const timer = setTimeout(() => { try { ff.kill("SIGKILL"); } catch {} }, 180000);
          ff.stdout.on("data", (d) => (so += d)); ff.on("error", () => { clearTimeout(timer); resolve([]); });
          ff.on("close", () => { clearTimeout(timer); resolve([...so.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]) - cut.start_s)); });
        });
        let k = 0;
        for (const s of tall) {
          const pieces = wanted && s.fill ? atCuts(s.from, s.till, cutsIn) : [];
          if (pieces.length) job.reframe.of++;
          const seen = [];
          for (const p of pieces) {
            const frames = await facesOver({ url: cut.url, start_s: cut.start_s + p.from, end_s: cut.start_s + p.till }, 9000 + k++).catch(() => null);
            if (!frames) break;
            seen.push(frames);
          }
          const fill = pieces.length && seen.length === pieces.length ? fillOf(seen, STEP, crop, w / (shape.w * (w / shape.h))) : null;
          if (fill) { job.reframe.followed++; shots.push(...pieces.map((p, n) => ({ ...p, xs: fill.xs[n], square: fill.square }))); } else shots.push({ from: s.from, till: s.till, xs: null });
        }
        return tallGraph(w, h, shots, STEP);
      };
      const frameFor = async (cut, i) => {
        if (tall && cut.url && !cut.clip) return tallFor(cut);
        const base = fillFor(cut.url);
        if (!cut.url || cut.clip) return base;
        if (plan.reframe === "whole") return PAD;
        const shape = shapes.get(cut.url);
        if (plan.reframe !== "follow" || base !== CROP || !shape) return base;
        /* How much of the scaled picture's width the frame keeps. */
        const crop = w / (shape.w * (h / shape.h));
        if (crop >= 0.98) return base;
        job.reframe.of++;
        const xs = await followCentres(cut, i).catch(() => null);
        if (!xs) return base;
        job.reframe.followed++;
        return `scale=-2:${h},crop=${w}:${h}:x='${cropX(pan(xs, STEP, crop), STEP)}':y=0,setsar=1`;
      };

      const encode = async (cut, i) => {
        const out = `${dir}/part-${String(i).padStart(4, "0")}.mp4`;
        const vf = await frameFor(cut, i);

        if (cut.clip && cut.url && !cut.scene) {
          // A CLIP OF THE PERSON'S OWN ON A FILM'S SHOT (src/film-clips.ts).
          //
          // Real footage as the shot's picture. It plays from its start for
          // the shot's length: tpad holds its last frame when it is shorter,
          // and -t ends it where the shot ends when it is longer, so the
          // part is the shot's length whatever the file's is. The Worker's
          // number for how long the clip runs is the browser's and is never
          // used here.
          //
          // Its own sound is heard when the shot says so (clip.sound, "Use its
          // own sound") and the file has any: from where the clip comes in,
          // padded with silence to the shot's end when the clip is shorter.
          // Otherwise the take is heard under it, or silence, as under every
          // other film shot. What sits on top (words that move, a credit) is
          // the shot's overlay, laid over every frame.
          const holdS = Math.max(0.1, cut.end_s - cut.start_s);
          const overPath = await rasterise(cut.clip.over, i);
          const own = cut.clip.sound === true && (await probeHasAudio(at(cut.url)));
          const filled = viewFor(cut.url, cut.clip.view, cut.clip.from, holdS);
          /*
           * WHOEVER IS IN IT, CUT OUT OF IT (src/film-cutout.ts, decision 149):
           * the clip itself, framed as ever, taken in two. Under, what is
           * round them: grey where it is asked for, and the words that stand
           * behind them. Over that, them, by where the cut-out video says they
           * are, framed the same way at the same moment. The film's own
           * picture is what is seen, at its own size; only the edge is theirs.
           */
          const co = cut.cutout && cut.cutout.url && Number(cut.cutout.from) >= 0 ? cut.cutout : null, cwords = co ? (Array.isArray(co.words) ? co.words : []).filter((x) => x && typeof x.svg === "string" && x.svg.startsWith("<svg") && Number(x.at) >= 0 && Number(x.till) > Number(x.at)).slice(0, 6) : [];
          const third = own ? 2 : 3, cpngs = [];
          for (let k = 0; k < cwords.length; k++) cpngs.push(await rasterise(cwords[k].svg, 60000 + i * 10 + k));
          const lay = (from, tag, plain) => {
            const { tone: _t, ...untoned } = cut.clip.view || {}, v = plain ? (cut.clip.view ? untoned : null) : cut.clip.view, url = plain ? co.url : cut.url, f = v ? viewFor(url, { ...v, asIs: true }, cut.clip.from, holdS) : null;
            const { drain: _d, ...undrained } = v || {};
            return `${from}${plain ? "crop=iw:ih/2:0:ih/2," : ""}${f || (plain ? fillFor(co.url) : vf)},fps=30,tpad=stop_mode=clone:stop_duration=${holdS.toFixed(3)}${f ? driftFor(plain ? undrained : v, holdS, url, cut.clip.from) : ""}[${tag}]`;
          };
          /*
           * PICKED OUT OF THE PICTURE (src/film-cutout.ts, PICKED, decision
           * 155), by the numbers it is sent. What is round them goes down as
           * it comes; then the line, which is where their softened edge
           * crosses a level, let through from the bottom of the frame up; or
           * they themselves, a little larger, over their own shadow.
           */
          const th = co && co.them && (co.them.as === "outline" || co.them.as === "lift" || co.them.as === "stretch") ? co.them : null, nz = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);
          const tAt = th ? nz(th.at, 0, 3600, 0) : 0, tIn = th ? nz(th.comes, 0.1, th.as === "stretch" ? 120 : 3, 0.7) : 0.7, came = `(1-pow(1-clip((t-${tAt.toFixed(3)})/${tIn.toFixed(3)},0,1),3))`, line = th && th.as === "outline", lifted = th && th.as === "lift", room = th && th.as === "stretch";
          const dim = th ? nz(th.dim, 0, 1, 0.6) : 1, grey = lifted ? nz(th.colour, 0, 1, 0.4) : 1;
          /*
           * THE ROOM PULLED AWAY (decision 267): both are brought closer, from
           * the foot of the frame on the line up the middle of them, and the
           * room goes back to where it was while they don't.
           */
          const mid = room ? nz(th.x, 0, 1, 0.5) : 0.5, near = room ? nz(th.close, 1, 2, 1.34) : 1, closerBy = (s) => `perspective=x0='W*${mid.toFixed(4)}*(1-1/(${s}))':y0='H-H/(${s})':x1='W*${mid.toFixed(4)}*(1-1/(${s}))+W/(${s})':y1='H-H/(${s})':x2='W*${mid.toFixed(4)}*(1-1/(${s}))':y2=H:x3='W*${mid.toFixed(4)}*(1-1/(${s}))+W/(${s})':y3=H:interpolation=cubic:sense=source`;
          const gone = `clip((on/30-${tAt.toFixed(3)})/${tIn.toFixed(3)},0,1)`, back = `${near.toFixed(4)}-${(near - 1).toFixed(4)}*pow(${gone},2)*(3-2*${gone})`;
          const down = room
            ? `[g${cwords.length}]${closerBy(back)}:eval=frame[gz];`
            : th
            ? `[g${cwords.length}]split[b0][b1];[b1]${lifted ? `gblur=sigma=${(w * nz(th.soft, 0, 0.05, 0.009)).toFixed(2)},` : ""}lutyuv=y='16+(val-16)*${dim.toFixed(3)}':u='128+(val-128)*${(dim * grey).toFixed(3)}':v='128+(val-128)*${(dim * grey).toFixed(3)}',format=yuva420p,fade=t=in:st=${tAt.toFixed(3)}:d=${tIn.toFixed(3)}:alpha=1[b2];[b0][b2]overlay=format=auto:eof_action=repeat[gz];`
            : "";
          /* The line's softened edge is worked out where they are a grey picture of themselves; what isn't through yet is under a black sheet going up. And they are brought forward from the foot of the frame, a part of a pixel at a time. */
          const lv = 255 * nz(th && th.level, 0.02, 0.9, 0.17), hv = 255 * nz(th && th.half, 0.01, 0.4, 0.055), z = `(1+${nz(th && th.by, 0, 0.3, 0.07)}*(1-pow(1-clip((on/30-${tAt.toFixed(3)})/${tIn.toFixed(3)},0,1),3)))`;
          const over = room
            ? `[who]${closerBy(near.toFixed(4))}[w1];[gz][w1]overlay=format=auto:eof_action=repeat[p];`
            : line
            ? `[m2]gblur=sigma=${(w * nz(th.soft, 0.001, 0.05, 0.0125)).toFixed(2)},lut=c0='255*clip((${(hv * 1.35).toFixed(2)}-abs(val-${lv.toFixed(2)}))/${(hv * 0.7).toFixed(2)},0,1)'[ln];color=c=black:s=${w}x${h}:r=30:d=${(holdS + 0.1).toFixed(3)},format=gray[bk];` +
              `[ln][bk]overlay=x=0:y='-${h}*${came}':eval=frame:eof_action=repeat,format=gray[la];color=c=white:s=${w}x${h}:r=30:d=${(holdS + 0.1).toFixed(3)},format=yuv444p[wl];[wl][la]alphamerge[lines];` +
              `[gz][who]overlay=format=auto:eof_action=repeat[p0];[p0][lines]overlay=format=auto:shortest=0:eof_action=repeat[p];`
            : lifted
            ? `[who]perspective=x0='W/2-W/(2*${z})':y0='H-H/${z}':x1='W/2+W/(2*${z})':y1='H-H/${z}':x2='W/2-W/(2*${z})':y2=H:x3='W/2+W/(2*${z})':y3=H:interpolation=cubic:sense=source:eval=frame,split[w1][w2];` +
              `[w2]alphaextract,gblur=sigma=${(w * nz(th.shadowSoft, 0, 0.05, 0.014)).toFixed(2)},lut=c0='val*${nz(th.shadow, 0, 1, 0.55)}'[sa];color=c=black:s=${w}x${h}:r=30:d=${(holdS + 0.1).toFixed(3)},format=yuv444p[sb];[sb][sa]alphamerge,fade=t=in:st=${tAt.toFixed(3)}:d=${tIn.toFixed(3)}:alpha=1[sh];` +
              `[gz][sh]overlay=x=0:y=${Math.round(w * nz(th.down, 0, 0.05, 0.007))}:format=auto:eof_action=repeat[p0];[p0][w1]overlay=format=auto:eof_action=repeat[p];`
            : co ? `[g${cwords.length}][who]overlay=format=auto:eof_action=repeat[p];` : "";
          const pic = co
            ? `${lay("[0:v]", "q", false)};[q]split[q1][q2];[q1]${co.colour ? "hue=s=0," : ""}format=yuv420p[g0];${lay(`[${third}:v]`, "m", true)};[m]format=gray${line ? ",split[m1][m2]" : lifted || room ? `,lut=c0='255*clip((val/255-${nz(th.edge, 0, 0.9, 0.42)})/${(0.94 - nz(th.edge, 0, 0.9, 0.42)).toFixed(3)},0,1)'[m1]` : "[m1]"};[q2]format=yuva444p[q3];[q3][m1]alphamerge[who];` +
              cwords.map((x, k) => `[g${k}][${third + 1 + k}:v]overlay=format=auto:eof_action=repeat:enable='gte(t,${(Number(x.at) - 0.001).toFixed(3)})*lt(t,${(Number(x.till) - 0.001).toFixed(3)})'[g${k + 1}];`).join("") +
              down + over + `[p][1:v]overlay=format=auto,format=yuv420p[v]`
            : "[0:v]" + (filled || vf) + ",fps=30,tpad=stop_mode=clone:stop_duration=" + holdS.toFixed(3) + (filled ? driftFor(cut.clip.view, holdS, cut.url, cut.clip.from) : "") + "[p];[p][1:v]overlay=format=auto,format=yuv420p[v]";
          const cin = co ? ["-ss", Number(co.from).toFixed(3), ...stopAt(cut.clip), "-i", at(co.url), ...cpngs.flatMap((p) => ["-i", p])] : [];
          // Its own sound from its first word to its last (src/film-joins.ts):
          // faded in and out inside the shot, and silent either side.
          const hd = cut.clip.heard, num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
          const come = hd ? Math.max(0, num(hd.come, 0)) : 0, go = hd ? Math.max(0, num(hd.go, 0)) : 0;
          const gate = (come > 0 ? `afade=t=in:st=${Math.max(0, num(hd.from, 0)).toFixed(3)}:d=${come.toFixed(3)},` : "") + (go > 0 ? `afade=t=out:st=${Math.max(0, num(hd.to, holdS)).toFixed(3)}:d=${go.toFixed(3)},` : "");
          // A word bleeped (src/film-plan.ts, ClipLook): the clip silent for that moment and a tone in its place.
          const words = (own && Array.isArray(cut.clip.bleep) ? cut.clip.bleep : []).filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[0] >= 0 && x[1] > x[0]);
          const when = sum(words.map((x) => `between(t,${x[0].toFixed(3)},${x[1].toFixed(3)})`));
          const bleep = words.length ? `volume=0:enable='${when}',` : "";
          const heardAs = words.length
            ? ";[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo," + gate + bleep + "apad,atrim=0:" + holdS.toFixed(3) + `[said];aevalsrc=exprs='0.12*sin(2*PI*1000*t)*min(1,${when})':s=48000:d=${holdS.toFixed(3)},aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[tone];[said][tone]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[a]`
            : ";[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo," + gate + "apad,atrim=0:" + holdS.toFixed(3) + "[a]";
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            // Where it comes in: before -i, so it is a seek and the part starts on that moment.
            ...(Number(cut.clip.from) > 0 ? ["-ss", Number(cut.clip.from).toFixed(3)] : []),
            // A shot of an old film stops where that shot does (src/film-reels.ts): the file goes on into the next one, and the last frame holds instead.
            ...stopAt(cut.clip),
            "-i", at(cut.url),
            "-i", overPath,
            ...(own
              ? [...cin, "-filter_complex", pic + heardAs, "-map", "[v]", "-map", "[a]"]
              : cut.voiceUrl
              ? ["-i", at(cut.voiceUrl), ...cin, "-filter_complex", pic + ";[2:a]" + voiceIn(cut) + "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:" + holdS.toFixed(3) + "[a]", "-map", "[v]", "-map", "[a]"]
              : ["-f", "lavfi", "-t", holdS.toFixed(3), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000", ...cin, "-filter_complex", pic, "-map", "[v]", "-map", "2:a"]),
            "-r", "30",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-t", holdS.toFixed(3), "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
        } else if (cut.globe && globe) {
          // A GLOBE: the picture is its surface, and every frame of the shot
          // is drawn here by the engine the player draws it with — the
          // picture's pixels in, the frame's pixels out (`drawnShot`).
          const g = cut.globe;
          const tex = await pictureOf(g.tex, `globe-${String(i).padStart(4, "0")}`, "the globe's picture");
          await drawnShot(cut, i, out, g.over, w, h, GLOBE_FPS, (lt, buf) => globe.frame(tex, w, h, lt, g.dur, buf));
        } else if (cut.deep && deep) {
          // A STILL WITH DEPTH: parallax or a rack focus, every frame drawn
          // by the engine the player draws it with, from the still and the
          // grey picture of how deep it is.
          //
          // DRAWN NO LARGER THAN 1280 ACROSS and scaled to the film's size.
          // A generated still is about a thousand pixels wide, so a frame
          // drawn at 1920 holds nothing a frame at 1280 doesn't, and takes
          // more than twice as long: a six-second shot is 180 frames.
          const g = cut.deep;
          const name = String(i).padStart(4, "0");
          const tex = await pictureOf(g.tex, `deep-${name}`, "the still");
          const dep = await pictureOf(g.depth, `depth-${name}`, "the still's depth");
          const fw = Math.min(w, 1280), fh = Math.max(2, Math.round((fw * h) / w / 2) * 2);
          const cam = { move: String(g.move), x: Number(g.x), y: Number(g.y) };
          await drawnShot(cut, i, out, g.over, fw, fh, DEEP_FPS, (lt, buf) => deep.frame(tex, dep, fw, fh, lt, g.dur, cam, buf));
        } else if (cut.scene) {
          // A STRETCH OF A SCENE: this cut starts `at` seconds into its
          // section's scene, so the scene runs on across the cuts.
          const st = stages.get(String(cut.scene.key));
          if (!st) throw new Error("a cut names a scene the plan doesn't have");
          const from = Number(cut.scene.at) || 0;
          const holdS = Math.max(0.1, cut.end_s - cut.start_s);
          const reels = st.clips.filter(([, c]) => c.shown[1] > from && c.shown[0] < from + holdS).map(([line, c]) => clipReel(line, c, from, holdS));
          try { await drawnShot(cut, i, out, cut.svg, w, h, SCENE_FPS, async (lt, buf) => {
            /* All read first, then put in place and drawn in one go: another cut of the same scene may be drawing between waits. */
            const at = []; for (const r of reels) at.push([r.line, await r.frame(from + lt)]);
            for (const [line, f] of at) st.now.set(line, f);
            sceneDraw.draw(sceneCanvas, st.scene, from + lt, st.kit);
            buf.set(sceneCanvas.getContext("2d").getImageData(0, 0, w, h).data);
          }); } finally { for (const r of reels) r.close(); }
        } else if (cut.table && table) {
          // A PHOTO ON A TABLE, every frame drawn by the engine the player
          // draws it with. At the film's own size: a photograph has the
          // detail for it, which a generated still doesn't.
          const g = cut.table;
          const tex = await pictureOf(g.tex, `table-${String(i).padStart(4, "0")}`, "the photo");
          const on = { x: Number(g.x), y: Number(g.y) };
          await drawnShot(cut, i, out, g.over, w, h, TABLE_FPS, (lt, buf) => table.frame(tex, w, h, lt, g.dur, on, buf));
        } else if (cut.push && pushFn && cut.montageClips && Array.isArray(cut.montageClips.pieces)) {
          // A MONTAGE WITH VIDEO IN IT (src/film-montage.ts). Underneath, each
          // cut's own picture for its share of the shot: a video from where it
          // comes in, filling the frame as a clip does and holding its last
          // frame if it runs out; black under a still, which the marks draw
          // themselves. On top, the montage's marks at every frame, drawn as
          // they are for any montage and clear over a video cut. The take
          // under it, or silence; the videos' own sound isn't used.
          const m = cut.push;
          const holdS = Math.max(0.1, cut.end_s - cut.start_s);
          const pieces = cut.montageClips.pieces;
          const starts = (Array.isArray(cut.montageClips.starts) ? cut.montageClips.starts : []).map(Number);
          // Side by side (src/film-montage.ts, tilesFor): every piece is on for all of it, brought to its own size and set in its place on black.
          const together = cut.montageClips.together === true;
          const lens = pieces.map((_, k) => {
            if (together) return holdS;
            const a = Math.max(0, Number(starts[k]) || 0);
            const b = k + 1 < pieces.length && Number.isFinite(starts[k + 1]) ? Number(starts[k + 1]) : holdS;
            return Math.max(0.05, Math.min(holdS, b) - a);
          });
          const frames = `${dir}/moves-${String(i).padStart(4, "0")}`;
          mkdirSync(frames, { recursive: true });
          const n = Math.max(1, Math.ceil(holdS * PUSH_FPS));
          for (let k = 0; k < n; k++) writeFileSync(`${frames}/f${String(k).padStart(5, "0")}.svg`, m.prefix + String(pushFn(m, k / PUSH_FPS)) + m.suffix);
          const inputs = [];
          const chains = [];
          const at2 = (n, most) => Math.max(0, Math.min(most, Math.round((Number(n) || 0) * most / 2) * 2));
          const tiles = together ? pieces.map((p) => { const t = p && p.view && Array.isArray(p.view.place) ? p.view.place : [0, 0, 1, 1], x = at2(t[0], w), y = at2(t[1], h); return { x, y, w: Math.max(2, at2(t[2], w) - x), h: Math.max(2, at2(t[3], h) - y) }; }) : null;
          pieces.forEach((p, k) => {
            const len = lens[k].toFixed(3);
            if (tiles && !(p && p.url)) return;
            if (tiles) {
              const { place: _in, ...view } = p.view || { box: [0, 0, 1, 1], push: 0 }, t = tiles[k];
              inputs.push(...(Number(p.from) > 0 ? ["-ss", Number(p.from).toFixed(3)] : []), "-t", stopAt(p)[1] ? Math.min(Number(len), Number(stopAt(p)[1])).toFixed(3) : len, "-i", at(p.url));
              const seen = viewFor(p.url, view, p.from, lens[k], t.w, t.h);
              chains.push(`[${inputs.filter((x) => x === "-i").length - 1}:v]${seen || `scale=${t.w}:${t.h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${t.w}:${t.h},setsar=1`},fps=30,tpad=stop_mode=clone:stop_duration=${len}${seen ? driftFor(view, lens[k], p.url, p.from, t.w, t.h) : ""},trim=duration=${len},setpts=PTS-STARTPTS${Number(p.wait) > 0 ? `+${Number(p.wait).toFixed(3)}/TB` : ""},format=yuv420p,setsar=1[c${k}]`);
            } else if (p && p.url) {
              inputs.push(...(Number(p.from) > 0 ? ["-ss", Number(p.from).toFixed(3)] : []), "-t", stopAt(p)[1] ? Math.min(Number(len), Number(stopAt(p)[1])).toFixed(3) : len, "-i", at(p.url));
              chains.push(`[${inputs.filter((x) => x === "-i").length - 1}:v]${viewFor(p.url, p.view, p.from, lens[k]) || fillFor(p.url)},fps=30,tpad=stop_mode=clone:stop_duration=${len}${viewFor(p.url, p.view, p.from, lens[k]) ? driftFor(p.view, lens[k], p.url, p.from) : ""},trim=duration=${len},setpts=PTS-STARTPTS[c${k}]`);
            } else {
              inputs.push("-f", "lavfi", "-t", len, "-i", `color=c=black:s=${w}x${h}:r=30`);
              chains.push(`[${inputs.filter((x) => x === "-i").length - 1}:v]setsar=1,format=yuv420p[c${k}]`);
            }
          });
          const over = inputs.filter((x) => x === "-i").length;
          inputs.push("-framerate", String(PUSH_FPS), "-width", String(w), "-height", String(h), "-i", `${frames}/f%05d.svg`);
          const sound = over + 1;
          // When each is on, of clips on together (src/film-montage.ts, swingFor), on the frame the page changes on.
          const turns = (p) => { const s = (Array.isArray(p.shown) ? p.shown : []).filter((x) => Array.isArray(x) && Number.isFinite(Number(x[0])) && Number(x[1]) > Number(x[0])).slice(0, 80); return s.length ? `:enable='${sum(s.map((x) => `gte(t,${(Number(x[0]) - 0.001).toFixed(3)})*lt(t,${(Number(x[1]) - 0.001).toFixed(3)})`))}'` : ""; };
          const set = tiles ? pieces.flatMap((p, k) => (p && p.url ? [k] : [])) : [];
          const graph =
            chains.join(";") + ";" +
            (tiles
              ? `color=c=black:s=${w}x${h}:r=30:d=${holdS.toFixed(3)},format=yuv420p,setsar=1[t0];` + set.map((k, n) => `[t${n}][c${k}]overlay=x=${tiles[k].x}:y=${tiles[k].y}:eof_action=repeat${turns(pieces[k])}${n === set.length - 1 ? "[base];" : `[t${n + 1}];`}`).join("")
              : pieces.map((_, k) => `[c${k}]format=yuv420p,setsar=1`  + `[d${k}]`).join(";") + ";" +
                pieces.map((_, k) => `[d${k}]`).join("") + `concat=n=${pieces.length}:v=1:a=0[base];`) +
            `[base][${over}:v]overlay=format=auto:shortest=0:eof_action=repeat,format=yuv420p[v]`;
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            ...inputs,
            ...(cut.voiceUrl
              ? ["-i", at(cut.voiceUrl), "-filter_complex", graph + `;[${sound}:a]` + voiceIn(cut) + `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:` + holdS.toFixed(3) + "[a]", "-map", "[v]", "-map", "[a]"]
              : ["-f", "lavfi", "-t", holdS.toFixed(3), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000", "-filter_complex", graph, "-map", "[v]", "-map", `${sound}:a`]),
            "-r", "30",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-t", holdS.toFixed(3), "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
          await rm(frames, { recursive: true, force: true }).catch(() => {});
        } else if ((cut.motion && engine) || (cut.push && pushFn)) {
          // A SHOT THAT MOVES: every moment of it drawn as SVG, `lt` seconds
          // in, as the player draws it — the frame's two halves around what
          // moves — and ffmpeg's own rasteriser reads them as a sequence at
          // the film's size. Held for the shot, with the take under it or
          // silence, exactly as a held frame is.
          //
          // A drawing's marks come from the engine (cut.motion). A generated
          // picture's one moving part is how far in the camera is (cut.push):
          // text from pushFn, at every frame of the file rather than twelve
          // a second, because an even, slow move shows its steps.
          const drawn = cut.motion && engine ? cut.motion : null;
          const m = drawn || cut.push;
          const fps = drawn ? FPS : PUSH_FPS;
          const between = drawn
            ? (lt) => engine.marks(m.design, m.words, lt, m.dur, plan.font || "sans-serif")
            : (lt) => String(pushFn(m, lt));
          const holdS = Math.max(0.1, cut.end_s - cut.start_s);
          const frames = `${dir}/moves-${String(i).padStart(4, "0")}`;
          mkdirSync(frames, { recursive: true });
          const n = Math.max(1, Math.ceil(holdS * fps));
          for (let k = 0; k < n; k++) {
            writeFileSync(`${frames}/f${String(k).padStart(5, "0")}.svg`, m.prefix + between(k / fps) + m.suffix);
          }
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-framerate", String(fps), "-width", String(w), "-height", String(h), "-i", `${frames}/f%05d.svg`,
            ...(cut.voiceUrl
              ? ["-i", at(cut.voiceUrl), "-filter_complex", "[1:a]" + voiceIn(cut) + "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:" + holdS.toFixed(3) + "[a]", "-map", "0:v", "-map", "[a]"]
              : ["-f", "lavfi", "-t", holdS.toFixed(3), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000", "-map", "0:v", "-map", "1:a"]),
            "-r", "30",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-t", holdS.toFixed(3), "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
          await rm(frames, { recursive: true, force: true }).catch(() => {});
        } else if (cut.svg && cut.voiceUrl) {
          // A FILM'S SHOT WITH YOUR VOICE UNDER IT (src/film-render.ts): one
          // frame held for the shot, and the take from the shot's start.
          //
          // THE SHOT DECIDES THE LENGTH here, unlike the cut's voice branch
          // below, because a film's times are the solver's and everything
          // else — the captions, the timeline, the next shot — is placed by
          // them. A measured take already sizes its shot to fit (the film's
          // `fitSecs`), so a take that runs over is one not measured yet. It
          // is padded with silence when it is short and ends with the shot.
          const pngPath = await rasterise(cut.svg, i);
          const holdS = Math.max(0.1, cut.end_s - cut.start_s);
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-loop", "1", "-framerate", "30", "-t", holdS.toFixed(3), "-i", pngPath,
            "-i", at(cut.voiceUrl),
            "-filter_complex",
            "[1:a]" + voiceIn(cut) + "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad,atrim=0:" + holdS.toFixed(3) + "[a]",
            "-map", "0:v", "-map", "[a]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-t", holdS.toFixed(3), "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
        } else if (cut.voiceUrl) {
          // The user talking over the clip. Their voice is the point, so the
          // clip's own audio ducks under it rather than competing — sidechain
          // compression, keyed off the voice, which is how this is done for
          // real rather than just lowering a fader.
          //
          // THE VOICE DECIDES THE LENGTH.
          //
          // This mixed with duration=first, so the CLIP decided and a take
          // that ran a second longer than the b-roll was cut off mid-word.
          // That is the wrong way round: chopping what somebody said is worse
          // than holding a frame. tpad clones the last frame for as long as
          // the voice keeps going, and duration=longest lets it.
          /*
           * How much longer the take runs than the shot, measured rather than
           * guessed. -shortest does NOT reliably clamp a filtergraph — tried,
           * and every output came back the length of the tpad window — so the
           * pad is computed exactly and the video ends where it should.
           */
          const clipLen = Math.max(0, cut.end_s - cut.start_s);
          const voiceLen = await probeDuration(at(cut.voiceUrl));
          const pad = Math.max(0, voiceLen - clipLen);
          const held = pad > 0.05 ? vf + ",tpad=stop_mode=clone:stop_duration=" + pad.toFixed(3) : vf;

          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-ss", String(cut.start_s), "-to", String(cut.end_s), "-i", at(cut.url),
            "-i", at(cut.voiceUrl),
            "-filter_complex",
            "[0:v]" + held + "[v];" +
              "[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[base];" +
              // DUCK BY WORD TIMINGS WHERE WE HAVE THEM.
              //
              // The take is force-aligned, so the Worker knows where every
              // word is and sends one volume expression (src/ducking.ts).
              // The bed then drops where the SPEECH is rather than where
              // the signal is loud — so it does not duck for a cough, it
              // does duck for a quiet word, and it does not pump in the
              // half-second between sentences.
              //
              // Computed in the Worker rather than here because this
              // process cannot import src/, and the same anti-pump rule
              // written twice is one rule that drifts.
              //
              // The sidechain stays as the fallback, for a take whose
              // alignment failed: "we do not know where the speech is" is
              // a different answer from "there is no speech", and a bed at
              // full level under somebody talking is worse than a
              // compressor. threshold/ratio chosen so speech pulls the bed
              // well down but does not gate it out — the clip should still
              // be audible underneath, just clearly behind.
              (cut.duckExpr
                ? "[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[voice];" +
                  "[base]volume=volume='" + cut.duckExpr + "':eval=frame[ducked];"
                : "[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asplit=2[voice][key];" +
                  "[base][key]sidechaincompress=threshold=0.03:ratio=12:attack=15:release=350[ducked];") +
              "[ducked][voice]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0[a]",
            "-map", "[v]", "-map", "[a]",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
        } else if (cut.svg) {
          // A GENERATED PICTURE: words set as type, no file.
          //
          // "Graphics are code, never pixels" (invariant 8), so the Worker
          // sends an SVG that src/graphics.ts drew from the design tokens and
          // rsvg-convert turns it into one frame. No diffusion model draws a
          // word or a number, which is why this tier is a rasteriser and not
          // an image API.
          //
          // THE BEAT USED TO VANISH. src/edl.ts dropped any non-footage block
          // with no mediaKey, so a card somebody inserted held its place in
          // the editor and the runtime and was simply absent from the export,
          // with nothing said about it.
          //
          // Encoded to match every other part — same size, same codec, same
          // audio format — because the concat below is a stream copy and will
          // not join parts that differ. Silent, because a card has no
          // recording: anullsrc rather than no audio stream at all, for the
          // same reason.
          const pngPath = await rasterise(cut.svg, i);

          const holdS = Math.max(0.1, cut.end_s - cut.start_s);
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-loop", "1", "-framerate", "30", "-t", holdS.toFixed(3), "-i", pngPath,
            "-f", "lavfi", "-t", holdS.toFixed(3), "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-shortest", "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
        } else if (cut.audioOnly) {
          // A VOICEOVER: sound, no picture.
          //
          // Every other branch runs a scale filter and an h264 encode, which
          // needs a video stream to work on — a .webm of somebody talking has
          // none, so ffmpeg failed and took the whole export down with it. An
          // edit containing any recorded voiceover simply could not be
          // exported, which is the one thing Build exists to produce.
          //
          // It gets a picture: a flat card in the app's own canvas colour,
          // encoded to match every other part — same size, same codec, same
          // audio format — because the concat below is a stream copy and will
          // not join parts that differ.
          //
          // The RECORDING decides the length, not the metadata.
          //
          // dur_ms is whatever the browser reported when the take was saved,
          // and a cut built from it would be wrong the moment that number is
          // missing or stale — with -shortest, a zero would truncate a real
          // take to nothing. So the background is an endless colour source and
          // -shortest ends the part when the audio ends. The number in the
          // database is then only ever an estimate for the interface, and can
          // never damage the video.
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-f", "lavfi", "-i", `color=c=0x0B0B0E:s=${w}x${h}:r=30`,
            "-i", at(cut.url),
            "-map", "0:v", "-map", "1:a",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-shortest", "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
        } else {
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            // -ss before -i seeks rather than decoding up to the mark. On the
            // local copy above that is a file offset; over http it is not, and
            // that is what fetchOnce exists to avoid.
            "-ss", String(cut.start_s), "-to", String(cut.end_s), "-i", at(cut.url),
            "-vf", vf,
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-avoid_negative_ts", "make_zero", "-y", out,
          ]);
        }
        /*
         * WHAT A STORY OR A SUPERCUT PUTS ON SCREEN (src/cut-marks.ts): the
         * day, lower left, for its first seconds; "3 of 14", top right, all
         * through. Drawn as SVG and rasterised, as every graphic here is, in
         * the film's type with a dark edge so it reads over any picture. Its
         * own pass over the part; the sound is copied.
         */
        if ((cut.band && cut.band.text) || cut.count) {
          const fs = Math.round(h * 0.046), m = Math.round(Math.min(w, h) * 0.05);
          const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
          const text = (t, x, y, anchor) =>
            `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Instrument Sans, sans-serif" font-size="${fs}" font-weight="600" fill="#FFFFFF" stroke="rgba(0,0,0,0.6)" stroke-width="${Math.round(fs * 0.14)}" stroke-linejoin="round" paint-order="stroke">${esc(t)}</text>`;
          const svgOf = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
          const layers = [];
          if (cut.count) layers.push({ png: await rasterise(svgOf(text(cut.count, w - m, m + fs, "end")), 20000 + i * 2), until: null });
          if (cut.band && cut.band.text) layers.push({ png: await rasterise(svgOf(text(cut.band.text, m, h - m, "start")), 20001 + i * 2), until: Math.max(0.1, Number(cut.band.secs) || 2.5) });
          const marked = out.replace(/\.mp4$/, "-marks.mp4");
          const graph = layers
            .map((l, k) => `[${k === 0 ? "0:v" : "m" + (k - 1)}][${k + 1}:v]overlay=0:0:format=auto${l.until ? `:enable='lt(t,${l.until.toFixed(3)})'` : ""}${k === layers.length - 1 ? ",format=yuv420p[v]" : "[m" + k + "]"}`)
            .join(";");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out,
            ...layers.flatMap((l) => ["-loop", "1", "-i", l.png]),
            "-filter_complex", graph,
            "-map", "[v]", "-map", "0:a", "-shortest",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", marked,
          ]);
          await rename(marked, out);
        }
        /*
         * PICTURES ON CUE (src/cut-pictures.ts): each over the part for as
         * long as it is up, whole, on a soft copy of itself where its shape
         * leaves room at the sides. The person goes on talking underneath, so
         * the sound is copied and the length doesn't change.
         */
        if (Array.isArray(cut.stills) && cut.stills.length) {
          const len = Math.max(0.1, cut.end_s - cut.start_s), over = cut.stills.filter((s) => s && s.url && Number(s.to) > Number(s.from));
          const graph = over.map((s, k) =>
            `[${k + 1}:v]fps=30,setsar=1,split[a${k}][b${k}];[a${k}]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},gblur=sigma=${Math.round(h / 24)},eq=brightness=-0.18[g${k}];` +
            `[b${k}]scale=${w}:${h}:force_original_aspect_ratio=decrease[p${k}];[g${k}][p${k}]overlay=(W-w)/2:(H-h)/2,format=yuv420p[s${k}];` +
            `[${k ? "v" + (k - 1) : "0:v"}][s${k}]overlay=0:0:enable='gte(t,${Number(s.from).toFixed(3)})*lt(t,${Number(s.to).toFixed(3)})'[v${k}]`).join(";");
          const shown = out.replace(/\.mp4$/, "-pics.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out,
            ...over.flatMap((s) => ["-loop", "1", "-t", len.toFixed(3), "-i", at(s.url)]),
            "-filter_complex", graph + `;[v${over.length - 1}]format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a", "-t", len.toFixed(3),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", shown,
          ]);
          await rename(shown, out);
        }
        /*
         * A TAKE READ TO CAMERA OVER THE SHOT (src/film-takes.ts, TAKE_LAYOUTS;
         * the canvas's camBox): the part as made, then the take laid over it
         * from its start. In the corner it is boxed at the top right, 30% of
         * the width at 4:3 — the canvas's own box — and holds its last frame if
         * the shot outlasts it; side by side, the picture's middle half is the
         * left and the take fills the right. Its sound is already the part's
         * voice, so the sound is copied and the length doesn't change.
         */
        if (cut.inset && cut.inset.url && (["corner", "side", "full"].includes(cut.inset.layout))) {
          const len = Math.max(0.1, cut.end_s - cut.start_s);
          const ev = (n) => 2 * Math.round(n / 2);
          const bw = ev(w * 0.3), bh = ev((bw * 3) / 4), m = ev(w * 0.022), hw = ev(w / 2);
          const take = `[1:v]fps=30,setsar=1,tpad=stop_mode=clone:stop_duration=600`;
          const graph = cut.inset.layout === "full"
            ? `${take},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},format=yuv420p[v]`
            : cut.inset.layout === "corner"
            ? `${take},scale=${bw}:${bh}:force_original_aspect_ratio=increase,crop=${bw}:${bh},pad=${bw + 4}:${bh + 4}:2:2:color=0x3A3A42[p];[0:v][p]overlay=x=${w - bw - 4 - m}:y=${m}:eof_action=repeat:format=auto,format=yuv420p[v]`
            : `[0:v]crop=${hw}:${h}:${ev((w - hw) / 2)}:0[l];${take},scale=${w - hw}:${h}:force_original_aspect_ratio=increase,crop=${w - hw}:${h}[r];[l][r]hstack=inputs=2,format=yuv420p[v]`;
          const laid = out.replace(/\.mp4$/, "-you.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out,
            // From the moment the voice starts, as its sound is.
            ...(Number(cut.inset.from) > 0 ? ["-ss", Number(cut.inset.from).toFixed(3)] : []),
            "-i", at(cut.inset.url),
            "-filter_complex", graph,
            "-map", "[v]", "-map", "0:a", "-t", len.toFixed(3),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", laid,
          ]);
          await rename(laid, out);
        }
        /*
         * WHAT WAS DRAWN FOR IT FROM SCRATCH (src/film-pieces.ts, decision 274),
         * in order, over whatever is there. One that is seen through has its
         * picture in the top half of its file, and how much of it is there in
         * the bottom half; the page puts the two together the same way.
         */
        for (const [k, p] of (Array.isArray(cut.pieces) ? cut.pieces : []).filter((x) => x && x.url).entries()) {
          const len = Math.max(0.1, cut.end_s - cut.start_s), on = out.replace(/\.mp4$/, `-drawn${k}.mp4`), held = "fps=30,setsar=1,tpad=stop_mode=clone:stop_duration=600";
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out, ...(p.till !== undefined && p.from > 0 ? ["-ss", Number(p.from).toFixed(3)] : []), "-i", at(p.url),
            "-filter_complex", p.till !== undefined
              /* The way from one shot to the next: on for its part of this one and no more. */
              ? `[1:v]fps=30,setsar=1,scale=${w}:${h},setpts=PTS-STARTPTS+${Number(p.at).toFixed(3)}/TB[c];[0:v][c]overlay=0:0:eof_action=repeat:enable='gte(t,${(Number(p.at) - 0.005).toFixed(3)})*lt(t,${(Number(p.till) - 0.005).toFixed(3)})',format=yuv420p[v]`
              : p.through
              ? `[1:v]${held},split[a][b];[a]crop=iw:ih/2:0:0,scale=${w}:${h},format=gbrp[c];[b]crop=iw:ih/2:0:ih/2,scale=${w}:${h},format=gray[d];[c][d]alphamerge[e];[0:v][e]overlay=0:0:alpha=premultiplied:format=auto,format=yuv420p[v]`
              : `[1:v]${held},scale=${w}:${h},format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a", "-t", len.toFixed(3),
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", on,
          ]);
          await rename(on, out);
        }
        /*
         * THE SHOT BEFORE DISSOLVES INTO IT (src/film-title.ts): that shot's
         * clip, going on from where it had got to, laid over this one's
         * first moments and fading on the player's ease. Its own pass, as
         * the section's dissolve below is; the sound is copied. One that
         * holds (src/film-joins.ts, HANDOFF) stays whole and then is gone.
         */
        const mix = cut.mix;
        if (mix && mix.url && Number(mix.dur) > 0) {
          const ms = Math.min(Number(mix.dur), Math.max(0.1, cut.end_s - cut.start_s)).toFixed(3);
          const mixed = out.replace(/\.mp4$/, "-mix.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out,
            "-ss", Math.max(0, Number(mix.from) || 0).toFixed(3), "-t", ms, "-i", at(mix.url),
            "-filter_complex",
            `[1:v]${viewFor(mix.url, mix.view, mix.from, mix.dur) || fillFor(mix.url)},fps=30${mix.view && mix.view.hold ? driftFor(mix.view, mix.dur, mix.url, mix.from) : ""},format=yuva420p,${mix.hold === true ? "" : `fade=t=out:st=0:d=${ms}:alpha=1,`}setpts=PTS-STARTPTS[was];[0:v][was]overlay=eof_action=pass:format=auto,format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", mixed,
          ]);
          await rename(mixed, out);
        }
        /*
         * A SECTION'S FIRST SHOT DISSOLVES IN, as the film's player does it
         * (src/ui/pages/film-player.ts): black over the picture, `depth` dark,
         * clearing on the player's ease — (1 − t/seconds)³ — and gone after.
         * Its own pass over the part, so every branch above stays as it was;
         * the sound is copied, and the length doesn't change.
         */
        const dis = cut.dissolve;
        if (dis && Number(dis.seconds) > 0 && Number(dis.depth) > 0) {
          const ds = Math.min(Number(dis.seconds), Math.max(0.1, cut.end_s - cut.start_s));
          const depth = Math.min(1, Number(dis.depth));
          const lit = out.replace(/\.mp4$/, "-in.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out,
            "-f", "lavfi", "-i", `color=c=black:s=${w}x${h}:r=30:d=${ds.toFixed(3)}`,
            "-filter_complex",
            `[1:v]format=rgba,geq=r=0:g=0:b=0:a='255*${depth}*pow(max(0,1-T/${ds.toFixed(3)}),3)'[k];[0:v][k]overlay=eof_action=pass:format=auto,format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", lit,
          ]);
          await rename(lit, out);
        }
        /*
         * THE PICTURE RUNS BACK (src/film-player.ts, runBack, decision 123):
         * the last half second of the part is what it has just shown, the
         * other way, a few frames of it, as the player shows it. Thinned
         * before it is turned round, since a turned stretch is held whole.
         */
        const rw = cut.rewind;
        if (rw && cut.url && cut.clip && Number(rw.from) > Number(rw.to) && Number(rw.to) >= 0 && Number(rw.from) - Number(rw.to) <= 12 && Number(rw.at) > 0) {
          const span = Number(rw.from) - Number(rw.to), at0 = Number(rw.at), { closer: _c, ...plainly } = cut.clip.view || {}, back = out.replace(/\.mp4$/, "-back.mp4"), seen = cut.clip.view ? viewFor(cut.url, plainly, rw.to, span) : null;
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out, "-ss", Number(rw.to).toFixed(3), "-t", span.toFixed(3), "-i", at(cut.url),
            "-filter_complex",
            `[1:v]fps=${(14 / span).toFixed(4)},${plainly.hold ? fillFor(cut.url) : seen || fillFor(cut.url)},reverse,setpts=N/(30*TB)+${at0.toFixed(3)}/TB,format=yuv420p,setsar=1[was];[0:v][was]overlay=eof_action=repeat:enable='gte(t,${(at0 - 0.001).toFixed(3)})',format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", back,
          ]);
          await rename(back, out);
        }
        /*
         * A STUTTER (src/film-stutter.ts, decision 139): the part's first
         * frames over again before it goes on, as the player shows them. The
         * part stays as long as it was, so what is lost is its last frames,
         * and nothing else in the film moves. Its sound isn't touched.
         */
        const st = cut.stutter;
        if (st && cut.clip && Number(st.frames) >= 2 && Number(st.frames) <= 30 && Number(st.plays) >= 2 && Number(st.plays) <= 6) {
          const caught = out.replace(/\.mp4$/, "-stutter.mp4"), frames = Math.max(1, Math.round((cut.end_s - cut.start_s) * 30));
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS), "-i", out,
            "-filter_complex", `[0:v]fps=30,loop=loop=${Number(st.plays) - 1}:size=${Number(st.frames)}:start=0,setpts=N/(30*TB),trim=end_frame=${frames},format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", caught,
          ]);
          await rename(caught, out);
        }
        /*
         * BLACK AND WHITE, OR UNTIL THE COLOUR COMES IN (src/film-tone.ts,
         * decision 204): the same sum as the player's, frame by frame. Before
         * what is pointed at and written over it, which keep their own colour.
         */
        const tn = cut.tone;
        if (tn && typeof tn === "object") {
          const a = Number(tn.from), b = Number(tn.till), comes = tn.from !== undefined && Number.isFinite(a) && Number.isFinite(b) && b > a;
          const d = `clip((t-${a.toFixed(3)})/${Math.max(0.01, b - a).toFixed(3)},0,1)`, toned = out.replace(/\.mp4$/, "-tone.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS), "-i", out,
            "-filter_complex", `[0:v]hue=s='${comes ? `${d}*${d}*(3-2*${d})` : "0"}',format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", toned,
          ]);
          await rename(toned, out);
        }
        /* INTO FOCUS, AND OUT OF IT (src/film-soft.ts, decision 231): how soft, told to one blur again for each frame. Only the stretch that is soft goes through it. */
        const sf = softAsk(cut.soft);
        if (sf) {
          const told = `${out}.soft.txt`, turned = out.replace(/\.mp4$/, "-soft.mp4"), c = softCommands(sf, 30, Number(w), sf.wide);
          await writeFile(told, c.text);
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS), "-i", out,
            "-filter_complex", `[0:v]sendcmd=f=${told},gblur=sigma=${c.first}:sigmaV=${c.first}:steps=2:enable='${sf.way === "in" ? `lt(t,${sf.till.toFixed(3)})` : `gte(t,${sf.from.toFixed(3)})`}',format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", turned,
          ]);
          await rename(turned, out);
        }
        /* TO WHITE OR TO BLACK (src/film-fade.ts, decision 223): after its own colour, and before what is written over it, which stays to be read. In RGB: how dark black is in YUV has changed between versions of ffmpeg, and it is the same colour here in all of them. */
        const fd = cut.fade;
        if (fd && typeof fd === "object" && (fd.to === "white" || fd.to === "black") && Number(fd.from) >= 0 && Number(fd.till) > Number(fd.from)) {
          const gone = out.replace(/\.mp4$/, "-gone.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS), "-i", out,
            "-filter_complex", `[0:v]format=gbrp,fade=t=out:st=${Number(fd.from).toFixed(3)}:d=${(Number(fd.till) - Number(fd.from)).toFixed(3)}:color=${fd.to},format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", gone,
          ]);
          await rename(gone, out);
        }
        /*
         * A RING OR AN ARROW (src/film-mark.ts, decision 127): drawn a frame
         * at a time by the Worker's own function, the one the page calls, so
         * it is where the page has it. Frames that come out the same are one
         * picture held, and the pictures are laid over in one pass.
         */
        /* Every bar there is: one left off is a name left on the screen. */
        const drawn = markSvg && Array.isArray(cut.marks) ? cut.marks : [], marks = [...drawn.filter((m) => m && m.shape === "cover"), ...drawn.filter((m) => m && m.shape !== "cover").slice(0, 12)];
        if (marks.length) {
          const total = Math.max(1, Math.round((cut.end_s - cut.start_s) * 30)), runs = [];
          for (let f = 0; f < total; f++) { const svg = String(markSvg(marks, f / 30, plan.markFont || "Inter")) || EMPTY_SVG; if (runs.length && runs[runs.length - 1].svg === svg) runs[runs.length - 1].n++; else runs.push({ svg, n: 1 }); }
          if (runs.length > 1 || runs[0].svg !== EMPTY_SVG) {
            const pngs = [];
            for (let k = 0; k < runs.length; k += 4) pngs.push(...(await Promise.all(runs.slice(k, k + 4).map((r, j) => rasterise(r.svg, 100000 + i * 3000 + k + j)))));
            const list = out.replace(/\.mp4$/, "-marks.txt"), marked = out.replace(/\.mp4$/, "-marked.mp4");
            writeFileSync(list, "ffconcat version 1.0\n" + runs.map((r, k) => `file '${pngs[k]}'\nduration ${(r.n / 30).toFixed(5)}`).join("\n") + `\nfile '${pngs[pngs.length - 1]}'\n`);
            await runFfmpeg([
              "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS), "-i", out, "-f", "concat", "-safe", "0", "-i", list,
              "-filter_complex", "[1:v]fps=30,format=rgba[m];[0:v][m]overlay=format=auto:eof_action=repeat,format=yuv420p[v]",
              "-map", "[v]", "-map", "0:a", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", marked,
            ]);
            await rename(marked, out);
            for (const p of pngs) { try { unlinkSync(p); unlinkSync(p.replace(/png$/, "svg")); } catch {} }
          }
        }
        /*
         * WORDS ON THE SCREEN (src/film-over.ts, decision 120): each laid over
         * the finished part from its moment to the next one's, drawn by the
         * Worker as the player draws it. Its own pass; the sound is copied.
         */
        const notes = (Array.isArray(cut.notes) ? cut.notes : []).filter((x) => x && typeof x.svg === "string" && x.svg.startsWith("<svg") && Number(x.at) >= 0 && Number(x.till) > Number(x.at)).slice(0, 9);
        if (notes.length) {
          const pngs = [];
          for (let k = 0; k < notes.length; k++) pngs.push(await rasterise(notes[k].svg, 30000 + i * 10 + k));
          const noted = out.replace(/\.mp4$/, "-said.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", out, ...pngs.flatMap((p) => ["-i", p]),
            "-filter_complex",
            notes.map((x, k) => `[${k ? `n${k - 1}` : "0:v"}][${k + 1}:v]overlay=format=auto:eof_action=repeat:enable='gte(t,${(Number(x.at) - 0.001).toFixed(3)})*lt(t,${(Number(x.till) - 0.001).toFixed(3)})'[n${k}]`).join(";") + `;[n${notes.length - 1}]format=yuv420p[v]`,
            "-map", "[v]", "-map", "0:a",
            "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
            "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", noted,
          ]);
          await rename(noted, out);
        }
        parts[i] = out;
      };

      /* Parts land out of order and are placed by index, so the concat list
         below is still exactly the order the EDL asked for. */
      await pool(cuts, LANES, encode, () => {
        job.done++;
        job.pct = 15 + Math.round((job.done / cuts.length) * 70);
      });

      /*
       * A CUT GOT ACROSS BY MOVING THE PICTURE (src/film-cross.ts, decision
       * 162): a whip pan, or in through an eye. After every part is made,
       * since what is inside the eye is the start of the next one. The frames
       * and where each goes are the page's own numbers (crosses.py). One that
       * fails is a plain cut, and is said: a film isn't lost for it.
       */
      const crossing = parts.map((p, i) => i).filter((i) => cuts[i].cross && Array.isArray(cuts[i].cross.frames) && cuts[i].cross.frames.length && cuts[i].cross.frames.length <= 120);
      if (crossing.length) {
        job.stage = "moving across the cuts";
        const starts = [...parts], made = new Map();
        await pool(crossing, LANES, async (i) => {
          const out = parts[i].replace(/\.mp4$/, "-cross.mp4"), ask = `${dir}/cross-${i}.json`;
          writeFileSync(ask, JSON.stringify({ part: starts[i], out, w: Number(w), h: Number(h), frames: cuts[i].cross.frames, ...(cuts[i].cross.next && starts[i + 1] ? { next: starts[i + 1] } : {}) }));
          const why = await new Promise((resolve) => {
            const py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [process.env.CROSS_SCRIPT || "/app/crosses.py", ask], { stdio: ["ignore", "pipe", "pipe"] });
            job.running.add(py);
            let said = "", err = "";
            py.stdout.on("data", (d) => { said += d; });
            py.stderr.on("data", (d) => { err = (err + d).slice(-400); });
            py.on("error", (e) => { job.running.delete(py); resolve(String(e.message || e)); });
            py.on("close", (code) => { job.running.delete(py); resolve(code === 0 ? "" : said.trim().slice(-300) || err || `it stopped with ${code}`); });
          });
          if (why) console.log(`render ${id}: the way across cut ${i} is a plain cut: ${why}`);
          else made.set(i, out);
        });
        for (const [i, out] of made) await rename(out, parts[i]);
      }
      /* The start of the shot after this part of the film, sent to be seen inside an eye: it isn't in the part. */
      if (cuts.length && cuts[cuts.length - 1].peek) { cuts.pop(); parts.pop(); }

      /*
       * LEVELS MATCHED ACROSS SOURCES (levels.mjs). A cut from two or more
       * videos: each part cut from footage is measured, the parts of each
       * video are taken together, and every part of a video gets that
       * video's one gain, so the joins between videos don't jump and nothing
       * inside a video pumps. A part with a recording mixed over it, a card
       * or a held frame is left out and left alone. The programme pass after
       * the join still sets the platform's level.
       */
      if (plan.matchLevels) {
        job.stage = "matching the levels";
        const plain = (c) => c && !c.svg && !c.card && !c.audioOnly && !c.voiceUrl && (c.key || c.url);
        const measured = [];
        await pool(parts.map((p, i) => i).filter((i) => plain(cuts[i])), LANES, async (i) => {
          const err = await new Promise((resolve) => {
            const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-i", parts[i], "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"]);
            job.running.add(ff);
            let e = "";
            ff.stderr.on("data", (d) => { e += d; });
            ff.on("close", () => { job.running.delete(ff); resolve(e); });
            ff.on("error", () => { job.running.delete(ff); resolve(""); });
          });
          measured[i] = { source: cuts[i].key || cuts[i].url, lufs: partLufs(err), secs: Math.max(0, cuts[i].end_s - cuts[i].start_s) };
        });
        const gains = levelGains(measured.filter(Boolean));
        job.levels = JSON.stringify({ sources: gains.size, gains: [...gains.values()] });
        await pool(parts.map((p, i) => i).filter((i) => measured[i] && gains.get(measured[i].source)), LANES, async (i) => {
          const leveled = parts[i].replace(/\.mp4$/, "-level.mp4");
          await runFfmpeg([
            "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS),
            "-i", parts[i],
            "-af", `volume=${gains.get(measured[i].source)}dB`,
            "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
            "-avoid_negative_ts", "make_zero", "-y", leveled,
          ]);
          await rename(leveled, parts[i]);
        });
        console.log(`render ${id}: levels ${job.levels}`);
      }

      job.stage = "joining it up";
      job.pct = 88;

      /* Every part of a film is a held length, and its sound is joined apart from its pictures (filmSound). */
      const film = cuts.length > 0 && parts.length === cuts.length && cuts.every((c) => c && c.svg);
      /* One on a clock of its own is put on the one they are all on, before it is joined as it is (clock.mjs). */
      const putOnClock = async (file) => {
        const was = await ticks(file).catch(() => null);
        if (onClock(was)) return;
        const to = file.replace(/\.mp4$/, "-clock.mp4");
        await runFfmpeg(["-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS), "-i", file, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", ...held(w, h), "-pix_fmt", "yuv420p", ...ON_CLOCK, "-c:a", "copy", "-avoid_negative_ts", "make_zero", "-y", to]);
        await rename(to, file);
        console.log(`render ${id}: put on the clock, ${was ? `${was.pictures} pictures in ${was.secs.toFixed(2)}s, ${was.per} to the second` : "it couldn't be read"}`);
      };
      if (film) await pool(parts, LANES, putOnClock);

      // The concat demuxer takes a file list; quotes are escaped because a
      // path is data, not shell.
      const listPath = `${dir}/list.txt`;
      /*
       * A FRAME HELD FOR A SHOT SAYS HOW LONG IT IS. Each part's audio ends on
       * an AAC frame, about 21ms past the picture, and the demuxer starts the
       * next part where the longer stream ends — so a film of 49 held frames
       * came out a second long and every caption after the first minute was
       * early. A held frame's length is known exactly, so it is said, and the
       * next part starts where the shot does. A cut from footage is left as
       * it was.
       */
      writeFileSync(listPath, parts.map((p, i) => {
        const line = `file '${p.replace(/'/g, "'\\''")}'`;
        const c = cuts[i];
        return c && c.svg ? `${line}\nduration ${Math.max(0.1, c.end_s - c.start_s).toFixed(3)}` : line;
      }).join("\n"));

      /*
       * THE JOINS (src/film-joins.ts): a clip's own sound heard across a cut,
       * coming in before its picture or running on after it. Each is read
       * from the clip's own file, the stretch just outside the shot, faded
       * in to full at the cut or out from full after it, so it meets the
       * shot's own sound at the level the shot has; laid at its moment in
       * the film and mixed in. Done on the parts joined as they are, before
       * captions, the clean-up and the loudness pass, which then treat it
       * as the film's own sound: mixed in after them, it came in 10 dB under
       * the clip it carries on from (measured on the encoder, 21 Dec). The
       * picture is a stream copy, and the list below becomes the one file.
       */
      const carries = (Array.isArray(plan.carries) ? plan.carries : [])
        .map((x) => ({ cut: Number(x && x.cut), from: Number(x && x.from), at: Number(x && x.at), dur: Number(x && x.dur), fade: x && x.fade === "out" ? "out" : "in", gain: Number(x && x.gain) > 0 && Number(x.gain) < 1 ? Number(x.gain) : 1, level: dbOf(x && x.level), even: x && x.even }))
        /* The clip it is the sound of is on a shot of this film, or, in one section of a long one, on a shot the other side of its edge. */
        .map((x, k) => ({ ...x, url: at((cuts[x.cut] && cuts[x.cut].url) || plan.carries[k].url) }))
        .filter((x) => x.url && x.from >= 0 && x.at >= 0 && x.dur > 0 && x.dur <= 5)
        .slice(0, 200);
      if (carries.length || film) {
        job.stage = "carrying the sound across the cuts";
        const sound = film ? await filmSound(parts, cuts, dir, runFfmpeg) : null;
        const args = ["-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS * LANES), ...(sound && sound.first ? ["-itsoffset", (-sound.first).toFixed(6)] : []), "-f", "concat", "-safe", "0", "-i", listPath];
        carries.forEach((x) => args.push("-ss", x.from.toFixed(3), "-t", x.dur.toFixed(3), "-i", x.url));
        const g = carries.map((x, k) => {
          const ms = Math.round(x.at * 1000);
          return `[${k + 1}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,afade=t=${x.fade}:st=0:d=${x.dur.toFixed(3)}${x.gain < 1 ? `,volume=${x.gain.toFixed(3)}` : ""}${levelOf(x)},adelay=${ms}|${ms}[c${k}]`;
        });
        if (sound) args.push(...sound.args);
        const main = sound ? `[${carries.length + 1}:a]` : "[0:a]";
        if (!carries.length) g.push(`${main}anull[a]`);
        else g.push(main + "aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[main];[main]" + carries.map((_, k) => `[c${k}]`).join("") + `amix=inputs=${carries.length + 1}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.84:level=false[a]`);
        /* Left as plain samples for the clean-up to read: an AAC file starts with a frame of its own, and read again it put the picture that much behind the sound. */
        const plain = Boolean(sound && (plan.enhance || plan.part));
        const joined = `${dir}/joined.${plain ? "mov" : "mp4"}`;
        await runFfmpeg([
          ...args,
          "-filter_complex", g.join(";"),
          "-map", "0:v", "-map", "[a]",
          "-c:v", "copy", ...(plain ? ["-c:a", "pcm_s16le"] : ["-c:a", "aac", "-b:a", "160k"]), "-ar", "48000", "-ac", "2",
          "-movflags", "+faststart", "-y", joined,
        ]);
        writeFileSync(listPath, `file '${joined.replace(/'/g, "'\\''")}'`);
        /* A section of a long film: its sound goes by itself, whole, to be done with the rest of the film's (parts.mjs). */
        if (plan.part) {
          job.soundPath = `${dir}/sound.flac`;
          await runFfmpeg(["-hide_banner", "-loglevel", "error", "-i", joined, "-filter_complex", `[0:a]asplit=2[a][b];[b]${CLEAN_FILTERS},aresample=48000,aformat=channel_layouts=stereo,apad[c];[a]aformat=channel_layouts=stereo[w];[w][c]amerge=inputs=2[o]`, "-map", "[o]", "-c:a", "flac", "-sample_fmt", "s16", "-y", job.soundPath]);
        }
      }

      const outPath = `${dir}/out.mp4`;
      const cues = [...(Array.isArray(plan.captions) ? plan.captions : []), ...(tall || []).filter((s) => s.by).map((s) => ({ start_ms: s.from * 1000, end_ms: s.till * 1000, text: s.by, by: true }))];
      const wantCaptions = cues.length > 0 && plan.captionStyle && plan.captionStyle !== "None";

      /* In a section of a long film they go on with the look, in the one pass: there is no sound to be cleaned up in this one, and a pass is a good part of what a section takes. */
      const burned = wantCaptions && plan.part && plan.house && typeof plan.house.finish === "string" && plan.house.finish.startsWith("<svg") ? `subtitles=${writeAssFile(dir, cues, plan.captionStyle, Number(w), Number(h)).replace(/'/g, "")}` : "";
      if (wantCaptions && !burned) {
        // Burning captions means re-encoding video, so the copy shortcut is
        // not available here — the pixels themselves change.
        job.stage = "burning captions";
        const assPath = writeAssFile(dir, cues, plan.captionStyle, Number(w), Number(h));
        /*
         * AND THE SOUND CLEANED UP IN THE SAME PASS, when it was asked for.
         *
         * This branch and the enhance one below were an else-if, so an export
         * that asked for captions AND for the sound to be cleaned up got the
         * captions and silently kept the sound as it was. A film renders with
         * both whenever its captions rule is on.
         */
        await runFfmpeg([
          "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS * LANES),
          "-f", "concat", "-safe", "0", "-i", listPath,
          "-vf", `subtitles=${assPath.replace(/'/g, "")}`,
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", ...(film ? ON_CLOCK : []),
          ...(plan.enhance
            ? [...enhanceArgs(ENHANCE_FILTERS, plan.steady), "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", "-shortest"]
            : plan.part ? ["-an"] : ["-c:a", "copy"]),
          "-movflags", "+faststart", "-y", outPath,
        ]);
      } else if (plan.enhance) {
        /*
         * ENHANCE THE AUDIO, once, over the finished timeline.
         *
         * The chain below has been in this file since it was written and
         * nothing ever ran it: /enhance-audio took a whole file and no Worker
         * code ever called it. Applied HERE it costs almost nothing — the
         * video is still a stream copy, only the audio is re-encoded — and it
         * is the only place loudnorm can do its job, because normalising each
         * part separately makes the whole thing pump between shots.
         */
        job.stage = "cleaning up the sound";
        await runFfmpeg([
          "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS * LANES),
          "-f", "concat", "-safe", "0", "-i", listPath,
          ...enhanceArgs(ENHANCE_FILTERS, plan.steady),
          "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2",
          /* The chain's loudnorm hands back its tail padded — 0.4s on a
             24-second film — so the file ran past its last picture. The
             picture is the length; the sound ends with it. */
          "-shortest",
          "-movflags", "+faststart", "-y", outPath,
        ]);
      } else {
        await runFfmpeg([
          "-hide_banner", "-loglevel", "error",
          "-f", "concat", "-safe", "0", "-i", listPath,
          // Every part was encoded identically above, so a stream copy here is
          // exact and costs nothing.
          "-c", "copy", ...(plan.part ? ["-an"] : []), "-movflags", "+faststart", "-y", outPath,
        ]);
      }

      /* How loud the words are, before anything is laid under them, for a copy made to be checked (src/film-check.ts). One that can't be measured is said as not measured. */
      const said = plan.hear && !plan.part ? await heardIn(outPath).catch(() => null) : null, ends = [], starts = [];
      if (plan.hear) for (let k = 0; k < cuts.length; k += 4) await Promise.all(cuts.slice(k, k + 4).map(async (c, j) => {
        /* The person's own recording, at both ends of what is heard of it. */
        const v = c.voiceIn, a = Number(v && v.from), z = Math.min(Number(v && v.to), a + c.end_s - c.start_s);
        if (c.voiceUrl && v && z - a > 0.3) {
          const [s, e] = await Promise.all([startIn(at(c.voiceUrl), a, z), endIn(at(c.voiceUrl), a, z, true)]).catch(() => [null, null]);
          if (s && e) { starts.push({ cut: k + j, ...s }); ends.push({ cut: k + j, ...e }); }
          return;
        }
        if (!c.clip || !c.clip.sound || !c.url) return;
        const from = Math.max(0, Number(c.clip.from) || 0), stops = Math.max(0.1, c.end_s - c.start_s), to = c.clip.heard && Number(c.clip.heard.to) > 0 ? Math.min(stops, Number(c.clip.heard.to)) : stops;
        const e = await endIn(at(c.url), from, Math.min(from + to, Number(c.clip.till) > from ? Number(c.clip.till) : Infinity)).catch(() => null);
        if (e) ends.push({ cut: k + j, ...e });
      }));

      /* The film's music, the scenes' own, and a montage's beeps, one after another under the finished timeline (mix.mjs). */
      await laySounds({ plan, dir, file: outPath, run: runFfmpeg, threads: String(FF_THREADS * LANES), whole: wholeSound, say: (t) => { job.stage = t; }, picture: true });

      /*
       * THE HOUSE LOOK (src/house.ts), over the finished film: the finish
       * (a cool light, a fainter one, the edges down) laid over every frame,
       * each section's chapter mark faded in and out where the section
       * starts, the grade and the grain; and under it, a rush of air into each
       * section and, where the film has no music, a quiet low bed that ducks
       * under the voice. The pictures are the Worker's SVG, rasterised here as
       * every frame is; the sounds are noise and sine waves, made here.
       * Absent when the film's rule is off.
       */
      const house = plan.house && typeof plan.house === "object" ? plan.house : null;
      if (house && typeof house.finish === "string" && house.finish.startsWith("<svg")) {
        job.stage = "finishing the look";
        const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v))) : d);
        const finishPng = await rasterise(house.finish, 9000);
        const chapters = (Array.isArray(house.chapters) ? house.chapters : [])
          .filter((c) => c && typeof c.svg === "string" && c.svg.startsWith("<svg") && Number.isFinite(Number(c.start)) && Number(c.start) >= 0)
          .slice(0, 60);
        const chapterPngs = [];
        for (let k = 0; k < chapters.length; k++) chapterPngs.push(await rasterise(chapters[k].svg, 9001 + k));
        const chS = clamp(house.chapterS, 1, 8, 3.2);
        const fade = clamp(house.fadeS, 0.1, chS / 2, 0.45);
        /* The grade is the Worker's filter list: letters, numbers and the few marks a filter is written with, nothing else. */
        const grade = typeof house.grade === "string" && /^[a-z0-9=:.,_ /-]+$/i.test(house.grade) ? house.grade : "null";

        const args = ["-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS * LANES), "-i", outPath, "-i", finishPng];
        for (const png of chapterPngs) args.push("-loop", "1", "-t", chS.toFixed(3), "-i", png);
        const under = plan.part ? null : houseSound(house, 2 + chapterPngs.length);
        if (under) args.push(...under.inputs);

        /* Read once and laid over every frame: read again for each, it was a third of the time this took (measured 29 Dec 2026). */
        const g = [`${burned ? `[0:v]${burned}[s0];[s0]` : "[0:v]"}[1:v]overlay=eof_action=repeat:format=auto[f0]`];
        let last = "f0";
        chapters.forEach((c, k) => {
          const at = Number(c.start).toFixed(3);
          g.push(`[${2 + k}:v]format=rgba,fade=t=in:st=0:d=${fade.toFixed(3)}:alpha=1,fade=t=out:st=${(chS - fade).toFixed(3)}:d=${fade.toFixed(3)}:alpha=1,setpts=PTS-STARTPTS+${at}/TB[c${k}]`);
          g.push(`[${last}][c${k}]overlay=eof_action=pass:format=auto[f${k + 1}]`);
          last = `f${k + 1}`;
        });
        /*
         * The shadows' blue (src/house.ts, HOUSE_SHADOWS): the frame tinted in
         * its colour-difference planes, laid over itself through a mask that
         * is strong in black and gone from 255/below up, so the highlights
         * stay neutral. In YUV throughout: colorbalance turned every pixel
         * into RGB and back and was most of a long film's finishing time.
         * Then the grain, on brightness only. Absent from an older plan,
         * whose grade carries its own.
         */
        const sh = house.shadows && typeof house.shadows === "object" ? house.shadows : null;
        const tintU = sh ? clamp(sh.u, -20, 20, 0) : 0, tintV = sh ? clamp(sh.v, -20, 20, 0) : 0, below = sh ? clamp(sh.below, 1, 10, 2.2) : 2.2;
        const grainS = clamp(house.grain, 0, 30, 0);
        // The glow (src/film-finish.ts): a blurred, brighter copy laid over the graded frame, blurred at a quarter of its size.
        const gl = house.glow && Number(house.glow.over) > 0 ? { over: clamp(house.glow.over, 0, 0.8, 0), light: clamp(house.glow.light, 0.8, 1.5, 1.12) } : null;
        // eq and blend both round down, so each takes one off the two colour planes and a grey comes out faintly green: given back, once, after them. No colour asked for is none.
        const even = (by) => (/saturation=0(?![.\d])/.test(grade) ? "lutyuv=u=128:v=128" : by ? `lutyuv=u=val+${by}:v=val+${by}` : "null"), took = grade.includes("eq=") ? 1 : 0;
        let graded = `${grade},${even(took)}`;
        if (gl) {
          g.push(
            `[${last}]${grade},format=yuv420p,split[gl0][gl1]`,
            `[gl1]scale=${Math.round(w / 8) * 2}:${Math.round(h / 8) * 2},gblur=sigma=${(w * 0.004).toFixed(2)},eq=contrast=${gl.light.toFixed(3)}:brightness=${(0.5 * (gl.light - 1)).toFixed(3)}:saturation=${gl.light.toFixed(3)},scale=${w}:${h}:flags=bilinear,format=yuv420p[gl2]`,
            `[gl2][gl0]blend=all_mode=normal:all_opacity=${gl.over.toFixed(3)}[glowed]`,
          );
          last = "glowed";
          graded = even(took + 1);
        }
        if (sh && (tintU || tintV)) {
          g.push(
            `[${last}]${graded},format=yuv444p,split=3[ga][gb][gc]`,
            `[gb]lutyuv=u=val+${tintU}:v=val+${tintV}[gt]`,
            `[gc]lutyuv=y='clip(255-val*${below},0,255)':u=128:v=128,extractplanes=y,format=gray,split=3[m1][m2][m3]`,
            "[m1][m2][m3]mergeplanes=0x001020:yuv444p[gm]",
            `[ga][gt][gm]maskedmerge${grainS ? `,noise=c0s=${grainS}:c0f=t+u` : ""},format=yuv420p[v]`,
          );
        } else {
          g.push(`[${last}]${graded}${grainS ? `,noise=c0s=${grainS}:c0f=t+u` : ""},format=yuv420p[v]`);
        }

        if (under) g.push(...under.graph);

        /* It goes over every frame of the film, which on a five-minute one is minutes: said as it goes, where it sat at one number and looked stopped. */
        const wholeS = Math.max(1, cuts.reduce((n, c) => n + Math.max(0, (Number(c.end_s) || 0) - (Number(c.start_s) || 0)), 0)), fromPct = job.pct;
        const finished = `${dir}/out-house.mp4`;
        await runFfmpeg([
          ...args,
          "-filter_complex", g.join(";"),
          "-map", "[v]", ...(under ? ["-map", "[a]"] : ["-an"]),
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", ...held(w, h), "-pix_fmt", "yuv420p", ...(film ? ON_CLOCK : []),
          ...(under ? ["-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2"] : []),
          "-movflags", "+faststart", "-y", finished,
        ], (s) => { job.pct = Math.max(job.pct, fromPct + Math.round(Math.min(1, s / wholeS) * (99 - fromPct))); });
        await unlink(outPath).catch(() => {});
        await rename(finished, outPath);
      }

      /*
       * THE END RUNS BACK INTO THE START (plan.loop; src/film-wide.ts, the
       * loop rule). The last thing done to the file, so the frame it turns
       * into is the file's own first frame with everything on it: the look,
       * the grade, a caption if one is up. The last frame is held for `hold`
       * seconds, then the first frame comes up over it for `turn`, and is
       * whole a few frames before the end so the file stops on exactly the
       * frame it starts on. The first frame is made to outlast the file by a
       * second: cut to the turn's own length it ended one frame before the
       * held picture did, and the file's very last frame was the film's last
       * (measured on a real render, 25 Dec 2026). The sound is padded with silence: the film's own
       * sound has already ended. A file with no sound stays without one.
       */
      const loop = plan.loop;
      if (loop && Number(loop.turn) > 0 && Number(loop.hold) >= 0) {
        job.stage = "running the end back into the start";
        const hold = Math.min(5, Number(loop.hold)), turn = Math.min(3, Number(loop.turn)), tail = hold + turn;
        const probe = (args) => new Promise((resolve) => {
          const p = spawn("ffprobe", ["-v", "error", ...args, outPath]);
          let so = "";
          p.stdout.on("data", (d) => { so += d; });
          p.on("close", () => resolve(so.trim()));
          p.on("error", () => resolve(""));
        });
        const filmLen = parseFloat(await probe(["-select_streams", "v:0", "-show_entries", "stream=duration", "-of", "default=noprint_wrappers=1:nokey=1"]));
        const sounds = (await probe(["-select_streams", "a:0", "-show_entries", "stream=codec_type", "-of", "default=noprint_wrappers=1:nokey=1"])) === "audio";
        if (!(filmLen > 0)) throw new Error("the file's length could not be read, so its end could not be run back into its start");
        const looped = `${dir}/looped.mp4`;
        const whole = Math.max(0.1, turn - 0.1);
        await runFfmpeg([
          "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS * LANES),
          "-i", outPath,
          "-filter_complex",
          `[0:v]split[a][b];[a]tpad=stop_mode=clone:stop_duration=${tail.toFixed(3)}[held];` +
          `[b]trim=end_frame=1,loop=loop=-1:size=1:start=0,trim=duration=${(turn + 1).toFixed(3)},setpts=PTS-STARTPTS,format=rgba,fade=t=in:st=0:d=${whole.toFixed(3)}:alpha=1,setpts=PTS+${(filmLen + hold).toFixed(3)}/TB[first];` +
          `[held][first]overlay=eof_action=pass:format=auto,format=yuv420p[v]` + (sounds ? `;[0:a]apad=pad_dur=${tail.toFixed(3)}[au]` : ""),
          "-map", "[v]", ...(sounds ? ["-map", "[au]", "-c:a", "aac", "-b:a", "192k"] : []),
          "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", ...held(w, h),
          "-movflags", "+faststart", "-y", looped,
        ]);
        await unlink(outPath).catch(() => {});
        await rename(looped, outPath);
      }

      /* The source copies and the parts are dead weight now, and the disk is
         shared with whatever else this instance is asked to do. */
      await Promise.all(
        [...local.values(), ...parts].map((p) => unlink(p).catch(() => {})),
      );
      if (film) {
        if (plan.part) await putOnClock(outPath);
        const wrong = stands(await ticks(outPath));
        if (wrong) throw new Error(wrong);
      }
      /* A section has its sound beside it: there is nothing in the file to measure. */
      if (plan.part) {
        job.heard = plan.hear ? { ends, starts, ...(await changesIn(outPath, job)) } : null;
        job.pictures = await pictures(outPath);
        job.bytes = (await stat(outPath)).size;
        job.durationS = await probeDuration(outPath);
        console.log(`render ${id}: a section of ${cuts.length} cuts, ${job.bytes} bytes, ${job.durationS}s, ${Date.now() - t0}ms`);
        job.outPath = outPath; job.stage = "ready"; job.pct = 100; job.at = Date.now();
        return;
      }
      await closeOut({ id, job, outPath, said, ends, starts, t0, what: `${cuts.length} cuts` });
    } catch (e) {
      console.error("render failed:", e);
      job.error = String(e?.message || e) || "the encoder failed without saying why";
      job.stage = "failed";
      job.at = Date.now();
      await rm(dir, { recursive: true, force: true }).catch(() => {});
    }
  })();

  res.writeHead(202, { "content-type": "application/json" });
  res.end(JSON.stringify({ id }));
}

/** When a file's picture changes all at once, in seconds into it, and how each stretch between is filmed: how much it is thrown about, how light it is and how much contrast is in it (shots.mjs). Nothing where it couldn't be read. */
async function changesIn(file, job) {
  const meter = shotMeter();
  const went = await new Promise((resolve) => {
    const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-threads", String(FF_THREADS), "-i", file, "-map", "0:v:0", "-vf", `fps=${SHOT_FPS},scale=${SHOT_W}:${SHOT_H}:flags=area,format=gray`, "-f", "rawvideo", "pipe:1"], { stdio: ["ignore", "pipe", "ignore"] });
    job.running.add(ff);
    ff.stdout.on("data", (d) => meter.push(d)); ff.on("error", () => resolve(false)); ff.on("close", (code) => { job.running.delete(ff); resolve(code === 0); });
  });
  if (!went) return {};
  const { shots: all, stood } = meter.done();
  return { stood, cuts: all.filter((s, k) => k && s.how === "cut").map((s) => s.from), filmed: all.map((s) => [s.from, s.to, s.jolt, s.light, s.contrast]) };
}

/** The last of a render: how loud the file is, how long, and that it is ready. For one made in one go, and for one joined from its sections. */
async function closeOut({ id, job, outPath, said, ends, starts = [], t0, what, /** For one joined from its sections, which goes a slice at a time: its sound, which is what is measured, and how long it is. */ voice, secs, /** And how loud, where that is known already. */ measured: known }) {
  /* And how loud all of it is together. */
  if (said) job.heard = await heardIn(voice || outPath).then((all) => ({ hz: HEARD_HZ, said, all, ends, starts })).catch(() => null);
  /* And when the picture changes all at once, the film's own cuts among them: the ones that aren't are inside a clip that somebody had edited already. */
  if (job.heard && !voice) Object.assign(job.heard, await changesIn(outPath, job));

  const st = voice ? { size: job.bytes } : await stat(outPath);

  /*
   * How long the file ACTUALLY is, measured from the file.
   *
   * The Worker was recording the EDL's intended duration, which is what
   * the cut adds up to — not what came out. They differ whenever a source
   * is shorter than its transcript claims (a truncated upload, a file that
   * failed to finish copying), and the row would then advertise a runtime
   * the video does not have. ffprobe already knows; nobody was asking it.
   */
  const measured = secs || await new Promise((resolve) => {
    const pr = spawn("ffprobe", [
      "-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", outPath,
    ]);
    let out = "";
    pr.stdout.on("data", (d) => { out += d; });
    pr.on("close", () => resolve(Number(out.trim()) || 0));
    pr.on("error", () => resolve(0));
  });

  /*
   * HOW LOUD IT CAME OUT, measured on every export.
   *
   * Doc 09's Sound and captions row is "checked on every export, not
   * offered as a fix" — so this runs whether or not the export asked to
   * be cleaned up. An export that was not enhanced is not normalised and
   * will usually be off target; the point is that it SAYS so rather than
   * the product being silent about the one thing every platform will
   * change on upload.
   *
   * On the finished mp4, after the encode, because true peak moves there.
   * A measurement that fails leaves nulls and the Worker reports "not
   * measured", which is not the same as "fine" — see loudnessVerdict.
   */
  const loudness = known ? known.loudness : await new Promise((resolve) => {
    const ff = spawn("ffmpeg", [
      /* Its sound alone: with the picture left in, every frame of the film was read again to measure what is heard. */
      "-hide_banner", "-nostdin", "-i", voice || outPath, "-vn",
      "-af", "loudnorm=print_format=json", "-f", "null", "-",
    ]);
    let err = "";
    /* The JSON goes to stderr, with everything else ffmpeg says. */
    ff.stderr.on("data", (d) => { err += d; });
    ff.on("close", () => {
      /*
       * FOUND AND FORWARDED, NOT PARSED.
       *
       * The Worker reads this with parseLoudnorm in src/loudness.ts,
       * which has tests. Nothing in this file does, because nothing in
       * this file can be run without a docker daemon — so the less of
       * the thinking that happens here the better. All this does is
       * locate ffmpeg's block and flatten it onto one line, because a
       * header cannot contain a newline.
       */
      const block = err.match(/\{[^{}]*"input_i"[\s\S]*?\}/);
      resolve(block ? block[0].replace(/\s+/g, " ") : null);
    });
    ff.on("error", () => resolve(null));
  });

  console.log(
    `render ${id}: ${what}, ${st.size} bytes, ${measured}s, ` +
      `${loudness ?? "loudness not measured"}, ${Date.now() - t0}ms`,
  );
  job.outPath = outPath;
  job.bytes = st.size;
  job.durationS = measured;
  job.loudness = loudness;
  job.stage = "ready";
  job.pct = 100;
  job.at = Date.now();
}

/**
 * One slice of a film being joined from its sections (parts.mjs), or word that
 * it is in storage. It is let go only on that word: a line that dropped partway
 * is asked for again. The render itself is let go when the Worker says it has
 * all of it and knows it (`done`), and not when the last slice is taken: that
 * can be before anybody has been told how many there were.
 */
function renderSlice(id, res, n, took, done) {
  const job = RENDERS.get(id);
  if (!job || !job.slices) return jsonError(res, 404, { error: "no such render" });
  if (took) {
    job.slices.took(n);
    if (done) { RENDERS.delete(id); rm(job.dir, { recursive: true, force: true }).catch(() => {}); }
    res.writeHead(200, { "content-type": "application/json" });
    return void res.end("{}");
  }
  const at = job.slices.at(n);
  if (!at) return jsonError(res, 409, { error: "that slice isn't there to be taken" });
  res.writeHead(200, { "content-type": "application/octet-stream", "content-length": String(at.size) });
  createReadStream(`${job.dir}/out.mp4`, { start: at.from, end: at.from + at.size - 1 }).pipe(res);
}

/** Where a render has got to. The percentage is parts finished, not a timer. */
function renderStatus(id, res) {
  const job = RENDERS.get(id);
  if (!job) return jsonError(res, 404, { error: "no such render" });
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({
    stage: job.stage,
    pct: job.pct,
    done: job.done,
    total: job.total,
    error: job.error,
    ready: Boolean(job.outPath),
    ...(job.outPath && job.heard ? { heard: job.heard } : {}),
    /* Joined from its sections: the slices of it there are to take, how many there will be once it is all written, and what is known of the whole of it when it is done. */
    ...(job.slices ? { slices: job.slices.ready(), ...(job.outPath ? { of: job.slices.whole(), secs: job.durationS, bytes: job.bytes, loudness: job.loudness } : {}) } : {}),
    ...(job.outPath && job.soundPath ? { part: { pictures: job.pictures, secs: job.durationS } } : {}),
  }));
}

/**
 * Drops a render nobody wants any more.
 *
 * A container grinding on an export the user stopped is the expensive half of
 * a stopped export — the rows say failed instantly, but four vCPUs would keep
 * encoding until they were done. ffmpeg is killed, the files go, and the poll
 * that would have collected the result gets a 404 it already knows how to
 * read as "this one is gone".
 */
function renderStop(id, res) {
  /*
   * With no id, everything here.
   *
   * The Worker does not know the id this container gave the render — that
   * lives in the queue consumer that started it, which is exactly the thing
   * that may be wedged. It does know the instance: a container is addressed
   * as render-<renderId>, one per render, so stopping the lot of them stops
   * that render and nothing else.
   */
  const targets = id ? [id].filter((k) => RENDERS.has(k)) : [...RENDERS.keys()];
  for (const key of targets) {
    const job = RENDERS.get(key);
    job.stopped = true;
    for (const ff of job.running) { try { ff.kill("SIGKILL"); } catch { /* already gone */ } }
    RENDERS.delete(key);
    rm(job.dir, { recursive: true, force: true }).catch(() => {});
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ ok: true, stopped: targets.length }));
}

/** Hands the finished file over, then forgets it. */
function renderResult(id, res, which = "") {
  const job = RENDERS.get(id);
  if (!job) return jsonError(res, 404, { error: "no such render" });
  if (job.error) return jsonError(res, 500, { error: job.error });
  if (!job.outPath) return jsonError(res, 409, { error: "not finished" });
  /* A section's sound, which is asked for first: the pictures are what lets the machine forget it. */
  if (which === "sound") {
    if (!job.soundPath) return jsonError(res, 404, { error: "it has no sound beside it" });
    res.writeHead(200, { "content-type": "audio/flac", "content-length": String(statSync(job.soundPath).size) });
    return void createReadStream(job.soundPath).pipe(res);
  }

  res.writeHead(200, {
    "content-type": "video/mp4",
    "content-length": String(job.bytes),
    "x-duration-s": String(job.durationS),
    /* Absent rather than empty when it could not be measured: the Worker
       reads a missing header as "not measured", which is its own answer and
       not a pass. */
    ...(job.loudness ? { "x-loudness": job.loudness } : {}),
    ...(job.levels ? { "x-levels": job.levels } : {}),
    ...(job.reframe && job.reframe.of ? { "x-reframe": `${job.reframe.followed}/${job.reframe.of}` } : {}),
  });
  createReadStream(job.outPath).pipe(res).on("close", () => {
    RENDERS.delete(id);
    rm(job.dir, { recursive: true, force: true }).catch(() => {});
  });
}

/*
 * Nothing here outlives its usefulness.
 *
 * A collector that crashes between "ready" and fetching the file would
 * otherwise leave a finished export on the disk for as long as the instance
 * lives, and the instance is shared.
 */
setInterval(() => {
  const cutoff = Date.now() - COLLECT_WINDOW_MS;
  for (const [id, job] of RENDERS) {
    if ((job.outPath || job.error) && job.at < cutoff) {
      RENDERS.delete(id);
      rm(job.dir, { recursive: true, force: true }).catch(() => {});
    }
  }
}, 60_000).unref?.();
/**
 * The EDITING COPY.
 *
 * The editor plays and scrubs the ORIGINAL — a 45-to-180-minute file that is
 * routinely gigabytes. Every seek is a range request into it, the editor opens
 * it twice (the visible player and the thumbnail decoder), and clicking a
 * transcript line to hear it is meant to be instant. It is the heaviest thing
 * in the product and the one the design never accounted for.
 *
 * The design's answer was Cloudflare Stream. Stream bills per minute stored
 * REGARDLESS OF FILE SIZE, so a small copy costs exactly what the 4K master
 * costs, and this product promises permanence — that is rent, for ever, on
 * every minute anybody ever uploads. 05-INFRA-AND-COSTS.md calls it "the
 * single easiest way to make this product unprofitable" and it is right.
 *
 * The same copy as an mp4 in R2 is about 4.5 MB a minute and has no egress
 * charge at all — roughly seventy times cheaper for the same job.
 *
 * `-g 48` is the point of the whole thing. A keyframe every two seconds is
 * what makes scrubbing land immediately; a camera's own keyframe interval is
 * whatever it felt like, often ten seconds or more, and every seek in between
 * decodes forward from the last one.
 *
 * The dimensions come back in the headers because NOTHING IN THIS PRODUCT HAS
 * EVER KNOWN THEM. sources.width and sources.height are declared, written as
 * null, and never updated anywhere — which is why vertical footage is drawn
 * into a landscape box and stretched.
 */
/**
 * THE SOUND OF A VIDEO (sound.mjs has the why): its loudness a second, its
 * pitch a tenth of a second, and its audio fingerprint, from one pass over
 * the audio. `input` is a file here or a url.
 *
 * One ffmpeg, two outputs: the audio as 8 kHz mono down a pipe, which the
 * meter is poured from as it arrives, and Chromaprint's fingerprint into a
 * file. The fingerprint is ffmpeg's own muxer, in every Debian build; raw
 * means the 32-bit values themselves, about eight a second, which is what
 * two videos are compared by (src/sound.ts).
 *
 * A video with no audio fails here, and that is its answer: it has no sound
 * to measure.
 */
function measureSound(input) {
  const fp = `/tmp/print-${randomUUID()}.fp`;
  return new Promise((resolve, reject) => {
    const ff = spawn("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-nostdin", "-threads", String(FF_THREADS),
      "-i", input,
      "-map", "0:a:0", "-vn", "-ac", "1", "-ar", String(SOUND_RATE), "-f", "s16le", "pipe:1",
      "-map", "0:a:0", "-vn", "-f", "chromaprint", "-fp_format", "raw", "-y", fp,
    ], { stdio: ["ignore", "pipe", "pipe"] });
    const meter = soundMeter();
    /* A sample is two bytes and a chunk can end on the first of them. */
    let odd = null, err = "";
    ff.stdout.on("data", (chunk) => {
      const buf = odd ? Buffer.concat([odd, chunk]) : chunk;
      const n = buf.length >> 1;
      odd = buf.length & 1 ? buf.subarray(buf.length - 1) : null;
      /* Copied out, so the samples sit on a two-byte boundary whatever the chunk's offset was. */
      const samples = new Int16Array(n);
      for (let i = 0; i < n; i++) samples[i] = buf.readInt16LE(i * 2);
      meter.push(samples);
    });
    ff.stderr.on("data", (d) => (err += d));
    ff.on("error", (e) => reject(e));
    ff.on("close", async (code) => {
      try {
        if (code !== 0) throw new Error(err.slice(-400) || "ffmpeg could not read the audio");
        const print = await readFile(fp);
        const m = meter.done();
        resolve({
          v: 1,
          seconds: Math.round(m.seconds * 1000) / 1000,
          loud: Buffer.from(m.loud).toString("base64"),
          pitch: Buffer.from(m.pitch).toString("base64"),
          /* Whole 32-bit values only: a file cut short mid-value loses the half. */
          print: print.subarray(0, print.length - (print.length % 4)).toString("base64"),
        });
      } catch (e) {
        reject(e);
      } finally {
        await unlink(fp).catch(() => {});
      }
    });
  });
}

/**
 * POST /tempo { url } — the beat of a music track (tempo.mjs): its audio read
 * as 8 kHz mono and poured through the meter. Answers { bpm, first, seconds },
 * with bpm and first null when no steady beat was found, which is an answer
 * and not a failure. A file with no audio in it is a failure, said in words.
 */
function tempo(url, res) {
  const t0 = Date.now();
  const ff = spawn("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-nostdin", "-threads", String(FF_THREADS),
    "-i", url, "-map", "0:a:0", "-vn", "-ac", "1", "-ar", String(TEMPO_RATE), "-f", "s16le", "pipe:1",
  ], { stdio: ["ignore", "pipe", "pipe"] });
  const meter = tempoMeter();
  /* A sample is two bytes and a chunk can end on the first of them. */
  let odd = null, err = "", answered = false;
  const fail = (why) => {
    if (answered) return;
    answered = true;
    jsonError(res, 500, { error: "couldn't find the beat: " + String(why).slice(0, 400) });
  };
  ff.stdout.on("data", (chunk) => {
    const buf = odd ? Buffer.concat([odd, chunk]) : chunk;
    const n = buf.length >> 1;
    odd = buf.length & 1 ? buf.subarray(buf.length - 1) : null;
    const samples = new Int16Array(n);
    for (let i = 0; i < n; i++) samples[i] = buf.readInt16LE(i * 2);
    meter.push(samples);
  });
  ff.stderr.on("data", (d) => (err += d));
  ff.on("error", (e) => fail((e && e.message) || e));
  ff.on("close", (code) => {
    if (code !== 0) return fail(err.slice(-400) || "ffmpeg could not read the audio");
    const m = meter.done();
    if (!(m.seconds > 0)) return fail("the file has no sound in it");
    console.log(`tempo: ${m.seconds}s of audio in ${Date.now() - t0}ms → ${m.bpm === null ? "no steady beat" : m.bpm + " a minute, first beat at " + m.first + "s"}`);
    if (answered) return;
    answered = true;
    json(res, 200, { v: 1, ...m });
  });
}

/** POST /sound { url } — the sound of a video that already has its editing copy: measured from that copy, answered as JSON. */
async function sound(url, res) {
  const t0 = Date.now();
  try {
    const m = await measureSound(url);
    console.log(`sound: ${m.seconds}s of audio in ${Date.now() - t0}ms`);
    json(res, 200, m);
  } catch (e) {
    jsonError(res, 500, { error: "couldn't measure the sound: " + String((e && e.message) || e).slice(0, 400) });
  }
}

function proxy(url, res, /** "camera" or "screen", for what was recorded here (src/ui/pages/record-page.ts). */ recorded = null) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const outPath = `/tmp/proxy-${id}.mp4`;
  const posterPath = `/tmp/poster-${id}.jpg`;
  const soundPath = `/tmp/sound-${id}.json`;
  const movesPath = `/tmp/moves-${id}.json`;

  const probe = () =>
    new Promise((resolve) => {
      const pr = spawn("ffprobe", [
        "-v", "error", "-select_streams", "v:0",
        "-show_entries", "stream=width,height:format=duration",
        "-of", "default=noprint_wrappers=1", url,
      ]);
      let out = "";
      pr.stdout.on("data", (d) => { out += d; });
      pr.on("close", () => {
        const read = (k) => Number((new RegExp(k + "=([0-9.]+)").exec(out) || [])[1]) || 0;
        resolve({ width: read("width"), height: read("height"), duration: read("duration") });
      });
      pr.on("error", () => resolve({ width: 0, height: 0, duration: 0 }));
    });

  (async () => {
    const t0 = Date.now();
    /*
     * Probed BEFORE the encode, from the source, because the proxy is scaled
     * and would report the copy's shape rather than the video's. -2 keeps the
     * aspect ratio, so a vertical source comes out vertical.
     */
    const shape = await probe();

    const args = [
      "-hide_banner", "-loglevel", "error", "-threads", String(FF_THREADS * LANES),
      "-i", url,
      /* A browser's own recording has no index and no steady rate, and nothing can start part way into one. So its copy is the recording from here on: its own size, up to 1440 lines, and close enough to it that nobody could say which was which. */
      ...(recorded ? ["-vf", "scale=-2:'2*trunc(min(1440,ih)/2)',fps=30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-g", "60"] : ["-vf", "scale=-2:480", "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-g", "48"]),
      "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "96k", "-ac", "2",
      "-movflags", "+faststart", "-y", outPath,
      /*
       * A POSTER, OUT OF THE DECODE WE ARE ALREADY PAYING FOR.
       *
       * Six of nine videos had none, because the only thing that ever made one
       * was the browser at upload time — miss that path once and the video is
       * a black rectangle on Home and in Footage for ever, with no way back.
       *
       * A second output on the same invocation: one decode, two encodes. The
       * container is already open, the frames are already going past, and
       * writing one of them out costs a JPEG.
       *
       * `thumbnail` rather than the first frame, because videos routinely open
       * on black, a fade or a slate — it scores 300 frames and picks the most
       * representative one, which is the difference between a poster and a
       * black rectangle with extra steps.
       */
      "-vf", "thumbnail=300,scale=-2:480", "-frames:v", "1", "-q:v", "4", "-y", posterPath,
    ];
    const ff = spawn("ffmpeg", args);
    let err = "";
    ff.stderr.on("data", (d) => (err += d));
    ff.on("error", (e) => jsonError(res, 500, { error: String(e) }));
    ff.on("close", async (code) => {
      if (code !== 0) {
        await unlink(outPath).catch(() => {});
        return jsonError(res, 500, { error: err.slice(-1500) || "ffmpeg failed" });
      }
      /*
       * AND ITS SOUND, FROM THE COPY JUST MADE. A second pass, over a file
       * on this machine's own disk, of the audio only: a few seconds for an
       * hour of video, on a machine that is already awake. From the copy and
       * not the source, so every video's fingerprint is taken from the same
       * kind of audio — including the ones measured later from their copies.
       *
       * Its failure is not the copy's: a video with no audio has no sound to
       * measure and still has a copy. Collected like the poster, on this
       * instance, by the header's id.
       */
      let heard = false;
      try {
        await writeFile(soundPath, JSON.stringify(await measureSound(outPath)));
        heard = true;
      } catch (e) {
        console.log("proxy: no sound measured: " + String((e && e.message) || e).slice(0, 200));
      }
      /* Where things happened on a screen, for the zoom (moves.mjs). Not having it is a recording shown whole, never a failed copy. */
      let moved = false;
      if (recorded === "screen") {
        try {
          await writeFile(movesPath, JSON.stringify({ w: shape.width, h: shape.height, ...(await screenMoves(outPath)) }));
          moved = true;
        } catch (e) {
          console.log("proxy: no moves measured: " + String((e && e.message) || e).slice(0, 200));
        }
      }
      try {
        const st = await stat(outPath);
        console.log(`proxy: ${st.size} bytes, ${shape.width}x${shape.height}, ${Date.now() - t0}ms`);
        res.writeHead(200, {
          "content-type": "video/mp4",
          "content-length": String(st.size),
          "x-width": String(shape.width),
          "x-height": String(shape.height),
          "x-duration-s": String(Math.round(shape.duration)),
          /* Collected separately: this response is already the mp4, and a
             JPEG will not fit in a header. The caller fetches /poster on THIS
             instance, which is still awake, so it costs no new container. */
          ...(await stat(posterPath).then(() => ({ "x-poster": id })).catch(() => ({}))),
          ...(heard ? { "x-sound": id } : {}),
          ...(moved ? { "x-moves": id } : {}),
        });
        const rs = createReadStream(outPath);
        rs.pipe(res);
        rs.on("close", () => { unlink(outPath).catch(() => {}); });
        rs.on("error", () => { unlink(outPath).catch(() => {}); });
      } catch (e) {
        jsonError(res, 500, { error: String(e) });
      }
    });
  })();
}

function readJson(req) {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => { try { resolve(JSON.parse(body || "{}")); } catch { resolve({}); } });
  });
}

/** The other half of jsonError: a body that is not an error. */
function json(res, code, obj) {
  if (res.headersSent) { res.destroy(); return; }
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

/**
 * A SHEET OF FRAMES, for a chat to look at (src/film-see.ts): each a moment
 * of a file, in the framing it is shown in, with its label under it. One that
 * can't be read is left dark with its label, so the numbers still say which.
 */
const LOOK = { w: 384, h: 216, bar: 26, cols: 3, most: 24 };
async function lookAt(body, res) {
  const tiles = (Array.isArray(body.tiles) ? body.tiles : []).slice(0, LOOK.most);
  if (!tiles.length) return jsonError(res, 400, { error: "nothing to look at" });
  const id = randomUUID(), { w, h, bar, cols } = LOOK, rows = Math.ceil(tiles.length / cols), W = w * Math.min(cols, tiles.length), H = (h + bar) * rows, made = [];
  const run = (bin, args) => new Promise((ok) => {
    const p = spawn(bin, args, { stdio: "ignore" }), timer = setTimeout(() => { try { p.kill("SIGKILL"); } catch {} }, 30000);
    p.on("error", () => { clearTimeout(timer); ok(false); });
    p.on("close", (code) => { clearTimeout(timer); ok(code === 0); });
  });
  try {
    const got = [];
    /* Four at a time: each is its own read of its own file. */
    for (let k = 0; k < tiles.length; k += 4) got.push(...(await Promise.all(tiles.slice(k, k + 4).map(async (t, j) => {
      const out = `/tmp/look-${id}-${k + j}.jpg`, b = Array.isArray(t.box) && t.box.length === 4 && t.box.every((n) => Number.isFinite(n) && n >= 0 && n <= 1) && t.box[0] < t.box[2] && t.box[1] < t.box[3] ? t.box : null, at = Number(t.at);
      if (typeof t.url !== "string" || !/^https?:\/\//.test(t.url)) return null;
      made.push(out);
      const vf = `${b ? `crop=iw*${(b[2] - b[0]).toFixed(4)}:ih*${(b[3] - b[1]).toFixed(4)}:iw*${b[0].toFixed(4)}:ih*${b[1].toFixed(4)},` : ""}scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:-1:-1:black,setsar=1`;
      return (await run("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", ...(at > 0 ? ["-ss", at.toFixed(3)] : []), "-i", t.url, "-frames:v", "1", "-vf", vf, "-q:v", "4", "-update", "1", "-y", out])) && existsSync(out) ? out : null;
    }))));
    const text = (t) => String(t || "").slice(0, 40).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    const svg = `/tmp/look-${id}.svg`, png = `/tmp/look-${id}.png`, sheet = `/tmp/look-${id}.jpg`;
    made.push(svg, png, sheet);
    writeFileSync(svg, `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#101014"/>${tiles.map((t, k) => { const x = (k % cols) * w, y = Math.floor(k / cols) * (h + bar); return `${got[k] ? "" : `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" fill="#24242b"/><text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#9a9aa5">no picture to show</text>`}<text x="${x + 10}" y="${y + h + 18}" font-family="sans-serif" font-size="15" fill="#ECECF1">${text(t.label)}</text>`; }).join("")}</svg>`);
    if (!(await run("rsvg-convert", ["-o", png, svg]))) throw new Error("the sheet couldn't be drawn");
    const real = got.map((g, k) => [g, k]).filter(([g]) => g);
    const lay = real.map(([, k], n) => `[${n ? `s${n}` : "0:v"}][${n + 1}:v]overlay=${(k % cols) * w}:${Math.floor(k / cols) * (h + bar)}[s${n + 1}]`).join(";");
    if (!(await run("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", "-i", png, ...real.flatMap(([g]) => ["-i", g]), ...(real.length ? ["-filter_complex", lay, "-map", `[s${real.length}]`] : []), "-frames:v", "1", "-q:v", "5", "-update", "1", "-y", sheet]))) throw new Error("the frames couldn't be put on one sheet");
    const jpg = await readFile(sheet);
    res.writeHead(200, { "content-type": "image/jpeg", "content-length": String(jpg.length), "x-look-seen": String(real.length) });
    res.end(jpg);
  } catch (e) {
    jsonError(res, 500, { error: String((e && e.message) || e).slice(0, 300) });
  } finally {
    await Promise.all(made.map((f) => unlink(f).catch(() => {})));
  }
}

function jsonError(res, code, obj) {
  if (obj && !String(obj.error || "").trim()) obj = { ...obj, error: "the encoder failed without saying why" };
  if (res.headersSent) { res.destroy(); return; }
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

function extractFull(url, res) {
  const outPath = `/tmp/full-${Date.now()}-${Math.random().toString(36).slice(2)}.mp3`;
  const args = [
    "-hide_banner", "-loglevel", "error",
    "-i", url, "-vn", "-ac", "1", "-ar", "16000",
    // 32kbps mono is plenty for speech recognition and keeps the file small
    // enough that the Worker can chunk it by byte range. CBR so that frame
    // headers stay uniform and the frame index stays cheap to build.
    "-codec:a", "libmp3lame", "-b:a", "32k", "-write_xing", "0",
    "-f", "mp3", "-y", outPath,
  ];
  console.log("extract-full: starting ffmpeg for", url.slice(0, 120));
  const t0 = Date.now();
  const ff = spawn("ffmpeg", args);
  let err = "";
  ff.stderr.on("data", (d) => (err += d));
  ff.on("error", (e) => { console.error("extract-full: spawn error", e); jsonError(res, 500, { error: String(e) }); });
  ff.on("close", async (code) => {
    console.log(`extract-full: ffmpeg exited code=${code} after ${Date.now() - t0}ms`);
    if (code !== 0) return jsonError(res, 500, { error: err.slice(-1500) || "ffmpeg failed" });
    try {
      const st = await stat(outPath);
      console.log(`extract-full: wrote ${st.size} bytes, streaming response`);
      res.writeHead(200, { "content-type": "audio/mpeg", "content-length": String(st.size) });
      const rs = createReadStream(outPath);
      rs.pipe(res);
      rs.on("close", () => { unlink(outPath).catch(() => {}); });
      rs.on("error", (e) => { console.error("extract-full: read stream error", e); unlink(outPath).catch(() => {}); });
    } catch (e) {
      console.error("extract-full: post-ffmpeg error", e);
      jsonError(res, 500, { error: String(e) });
    }
  });
}

/*
 * HOW DEEP A PICTURE IS — POST /depth { picture: "data:image/…;base64,…" }
 * answers with a grey PNG the picture's shape, white where it is nearest
 * (container/depth.py, which has the why).
 *
 * The picture arrives in the request and the answer leaves in the response:
 * nothing is fetched and nothing is kept. Every way it can fail is said as
 * JSON with a status that isn't 200, so the Worker never mistakes an error
 * for a picture.
 */
async function depthOf(body, res) {
  const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(body.picture || ""));
  if (!m) return jsonError(res, 400, { error: "no picture to read" });
  const id = randomUUID();
  const src = `/tmp/depth-${id}.${m[1] === "jpeg" ? "jpg" : m[1]}`, out = `/tmp/depth-${id}.png`;
  try {
    writeFileSync(src, Buffer.from(m[2], "base64"));
    const bin = process.env.DEPTH_PYTHON || "/opt/venv/bin/python";
    const script = process.env.DEPTH_SCRIPT || "/app/depth.py";
    const said = await new Promise((resolve) => {
      const py = spawn(bin, [script, src, out], { stdio: ["ignore", "pipe", "pipe"] });
      let so = "", se = "";
      /* A reader that hangs is stopped: two seconds is usual, and a request held open for ever is a silent failure. */
      const timer = setTimeout(() => { try { py.kill("SIGKILL"); } catch {} }, 120000);
      py.stdout.on("data", (d) => (so += d));
      py.stderr.on("data", (d) => (se += d));
      py.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, error: "the depth reader could not start: " + e.message }); });
      py.on("close", (code, signal) => {
        clearTimeout(timer);
        try {
          const line = so.trim().split("\n").pop() || "";
          resolve(JSON.parse(line));
        } catch {
          resolve({ ok: false, error: `the depth reader stopped (code ${code}, signal ${signal}): ${se.slice(-300)}` });
        }
      });
    });
    if (!said || said.ok !== true || !existsSync(out)) return jsonError(res, 500, { error: String((said && said.error) || "the depth reader made nothing") });
    const st = await stat(out);
    res.writeHead(200, { "content-type": "image/png", "content-length": String(st.size), "x-depth-size": `${said.w}x${said.h}` });
    await new Promise((done) => {
      const rs = createReadStream(out);
      rs.pipe(res);
      rs.on("close", done);
      rs.on("error", done);
    });
  } catch (e) {
    if (!res.headersSent) jsonError(res, 500, { error: "the depth could not be read: " + (e && e.message) });
  } finally {
    await rm(src, { force: true }).catch(() => {});
    await rm(out, { force: true }).catch(() => {});
  }
}

/** Where the face is in each of some stretches of a clip (facemap.py), for Face Lock; or, with `points`, where a thing somebody pointed at is (pointmap.py), for a ring, an arrow or a bar to stay on. The machine reads the clip from storage; nothing is written here. */
async function facesOf(body, res, points = false) {
  const all = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite), script = process.env.FACES_SCRIPT || "/app/facemap.py";
  const url = String(body.url || ""), spans = (Array.isArray(body.spans) ? body.spans : []).filter((s) => s && Number(s.from) >= 0 && Number(s.for) > 0 && Number(s.for) <= 60).map((s) => ({ from: Number(s.from), for: Number(s.for), ...(all(s.use, 2) ? { use: s.use } : {}), ...(s.best === true && !points ? { best: true } : {}), ...(s.eye === true && !points ? { eye: true } : {}), ...(points && all(s.at, 4) && all(s.box, 4) && Number(s.frame) > 0 ? { at: s.at, box: s.box, frame: Number(s.frame) } : {}) })).filter((s) => !points || s.at);
  if (!/^https?:\/\//.test(url) || !spans.length || spans.length !== body.spans.length || spans.length > 20) return jsonError(res, 400, { error: "no clip to find a face in" });
  const said = await new Promise((resolve) => {
    const py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [points ? script.replace(/[^/]+$/, "pointmap.py") : script, JSON.stringify({ url, spans })], { stdio: ["ignore", "pipe", "pipe"] });
    let so = "", se = "";
    const timer = setTimeout(() => { try { py.kill("SIGKILL"); } catch {} }, 9.5 * 60000);
    py.stdout.on("data", (d) => (so += d));
    py.stderr.on("data", (d) => (se = (se + d).slice(-2000)));
    py.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, error: "finding faces could not start: " + e.message }); });
    py.on("close", (code, signal) => {
      clearTimeout(timer);
      try { resolve(JSON.parse(so.trim().split("\n").pop() || "")); } catch { resolve({ ok: false, error: `finding faces stopped (code ${code}, signal ${signal}): ${se.slice(-300)}` }); }
    });
  });
  if (!said || said.ok !== true) return jsonError(res, 500, { error: String((said && said.error) || "finding faces said nothing") });
  const out = JSON.stringify(said);
  res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(out)) });
  res.end(out);
}

/** Whoever is in a stretch of a clip, cut out of it (cutout.py): a video of it with the picture above and how much of each pixel is a person below. What was found is said in a header, since the video is the answer. */
async function cutoutOf(body, res) {
  const url = String(body.url || ""), from = Number(body.from), len = Number(body.for), out = `/tmp/cutout-${randomUUID()}.mp4`;
  if (!/^https?:\/\//.test(url) || !(from >= 0) || !(len > 0) || len > 31) return jsonError(res, 400, { error: "no clip to cut anybody out of" });
  try {
    const said = await new Promise((resolve) => {
      const py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [process.env.CUTOUT_SCRIPT || "/app/cutout.py", JSON.stringify({ url, from, for: len, out })], { stdio: ["ignore", "pipe", "pipe"] });
      let so = "", se = "";
      const timer = setTimeout(() => { try { py.kill("SIGKILL"); } catch {} }, 9.5 * 60000);
      py.stdout.on("data", (d) => (so += d));
      py.stderr.on("data", (d) => (se = (se + d).slice(-2000)));
      py.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, error: "cutting people out could not start: " + e.message }); });
      py.on("close", (code, signal) => {
        clearTimeout(timer);
        try { resolve(JSON.parse(so.trim().split("\n").pop() || "")); } catch { resolve({ ok: false, error: `cutting people out stopped (code ${code}, signal ${signal}): ${se.slice(-300)}` }); }
      });
    });
    if (!said || said.ok !== true || !existsSync(out)) return jsonError(res, 500, { error: String((said && said.error) || "nothing was cut out") });
    const st = await stat(out);
    res.writeHead(200, { "content-type": "video/mp4", "content-length": String(st.size), "x-cutout": JSON.stringify({ w: said.w, h: said.h, there: said.there, grid: said.grid, mid: said.mid, twice: said.twice }) });
    await new Promise((done) => { const rs = createReadStream(out); rs.pipe(res); rs.on("close", done); rs.on("error", done); });
  } catch (e) {
    if (!res.headersSent) jsonError(res, 500, { error: "nobody could be cut out: " + (e && e.message) });
  } finally {
    await rm(out, { force: true }).catch(() => {});
  }
}

/**
 * THE LIGHT IN SOME STRETCHES OF A FILE (src/film-light.ts): how bright, how
 * dark its darks and bright its brights, and how much colour, averaged over a
 * few frames of each. ffmpeg's own measurements, on a small copy.
 */
async function lightOf(body, res) {
  const spans = (Array.isArray(body.spans) ? body.spans : []).slice(0, 40).map((s) => ({ from: Math.max(0, Number(s && s.from) || 0), for: Math.max(0.2, Math.min(30, Number(s && s.for) || 1)) }));
  if (!body.url || !spans.length) return jsonError(res, 400, { error: "nothing to measure" });
  const one = (s) => new Promise((resolve) => {
    let out = "";
    const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", "-ss", s.from.toFixed(3), "-t", s.for.toFixed(3), "-i", body.url, "-an", "-vf", `fps=${Math.min(4, 8 / s.for).toFixed(3)},scale=320:-2,format=yuv444p,signalstats,metadata=mode=print:file=-`, "-f", "null", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    const stop = setTimeout(() => { try { ff.kill("SIGKILL"); } catch {} }, 60000);
    ff.stdout.on("data", (d) => (out += d));
    ff.on("error", () => { clearTimeout(stop); resolve(null); });
    ff.on("close", () => {
      clearTimeout(stop);
      const all = (k) => [...out.matchAll(new RegExp(`signalstats\\.${k}=([\\d.]+)`, "g"))].map((m) => Number(m[1])), mean = (k) => { const xs = all(k); return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null; };
      const mid = mean("YAVG"), low = mean("YLOW"), high = mean("YHIGH"), colour = mean("SATAVG");
      resolve([mid, low, high, colour].some((n) => n === null) ? null : { mid, low, high, colour });
    });
  });
  const got = [];
  for (const s of spans) got.push(await one(s));
  const out = JSON.stringify({ ok: true, spans: got });
  res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(out)) });
  res.end(out);
}

/**
 * WHAT SOME STRETCHES OF A FILE LOOK LIKE (src/film-place.ts): a frame
 * from the middle of each, small, all of them to one run of place.py.
 */
const PLACE_SIDE = 224;
async function placeOf(body, res) {
  const spans = (Array.isArray(body.spans) ? body.spans : []).slice(0, 40).map((s) => ({ from: Math.max(0, Number(s && s.from) || 0), for: Math.max(0.2, Math.min(30, Number(s && s.for) || 1)) }));
  if (!body.url || !spans.length) return jsonError(res, 400, { error: "nothing to look at" });
  const one = (at) => new Promise((resolve) => {
    const parts = [], ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", ...(at === null ? [] : ["-ss", at.toFixed(3)]), "-i", body.url, "-an", "-frames:v", "1", "-vf", `scale=${PLACE_SIDE}:${PLACE_SIDE}:flags=area,format=rgb24`, "-f", "rawvideo", "pipe:1"], { stdio: ["ignore", "pipe", "ignore"] });
    const stop = setTimeout(() => { try { ff.kill("SIGKILL"); } catch {} }, 60000);
    ff.stdout.on("data", (d) => parts.push(d));
    ff.on("error", () => { clearTimeout(stop); resolve(null); });
    ff.on("close", () => { clearTimeout(stop); const b = Buffer.concat(parts); resolve(b.length === PLACE_SIDE * PLACE_SIDE * 3 ? b : null); });
  });
  const got = [];
  for (const s of spans) got.push(await one(body.still === true ? null : s.from + s.for / 2) ?? (body.still === true ? null : await one(s.from)));
  const seen = got.filter(Boolean);
  if (!seen.length) return jsonError(res, 422, { error: "none of it could be read" });
  const said = await new Promise((resolve) => {
    let out = "";
    const py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [process.env.PLACE_SCRIPT || "/app/place.py"], { stdio: ["pipe", "pipe", "ignore"] });
    const stop = setTimeout(() => { try { py.kill("SIGKILL"); } catch {} }, 180000);
    py.stdout.on("data", (d) => (out += d));
    py.stdin.on("error", () => {});
    py.on("error", () => { clearTimeout(stop); resolve(null); });
    py.on("close", () => { clearTimeout(stop); try { resolve(JSON.parse(out)); } catch { resolve(null); } });
    py.stdin.end(Buffer.concat(seen));
  });
  if (!said || !said.ok || !Array.isArray(said.looks) || said.looks.length !== seen.length) return jsonError(res, 500, { error: (said && said.error) || "it couldn't be looked at" });
  let k = 0;
  const out = JSON.stringify({ ok: true, looks: got.map((b) => (b ? said.looks[k++] : null)) });
  res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(out)) });
  res.end(out);
}

/**
 * HOW SOMEBODY IS SITTING OR STANDING through a stretch of a clip, a few times
 * a second (src/film-same-pose.ts, decision 258): its frames, in their own
 * shape and small, down the pipe to one run of pose.py.
 */
async function posesOf(body, res) {
  const from = Math.max(0, Number(body.from) || 0), long = Math.max(0.4, Math.min(30, Number(body.for) || 1)), fps = Math.max(1, Math.min(10, Number(body.fps) || 5));
  if (!body.url) return jsonError(res, 400, { error: "nothing to look at" });
  const [w0, h0] = await new Promise((resolve) => {
    const p = spawn("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", body.url]);
    let so = "";
    p.stdout.on("data", (d) => (so += d));
    p.on("error", () => resolve([0, 0]));
    p.on("close", () => resolve(so.trim().split(/[,\n]/).slice(0, 2).map(Number)));
  });
  if (!(w0 > 0 && h0 > 0)) return jsonError(res, 422, { error: "none of it could be read" });
  const k = 384 / Math.max(w0, h0), w = Math.max(64, Math.round((w0 * k) / 2) * 2), h = Math.max(64, Math.round((h0 * k) / 2) * 2);
  const said = await new Promise((resolve) => {
    let out = "";
    const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", "-ss", from.toFixed(3), "-t", long.toFixed(3), "-i", body.url, "-an", "-vf", `fps=${fps},scale=${w}:${h}`, "-pix_fmt", "rgb24", "-f", "rawvideo", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    const py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [process.env.POSE_SCRIPT || "/app/pose.py", String(w), String(h)], { stdio: ["pipe", "pipe", "ignore"] });
    const stop = setTimeout(() => { for (const x of [ff, py]) try { x.kill("SIGKILL"); } catch {} }, 180000);
    ff.on("error", () => { try { py.stdin.end(); } catch {} });
    ff.stdout.pipe(py.stdin);
    py.stdin.on("error", () => {});
    py.stdout.on("data", (d) => (out += d));
    py.on("error", () => { clearTimeout(stop); resolve(null); });
    py.on("close", () => { clearTimeout(stop); try { ff.kill("SIGKILL"); } catch {} try { resolve(JSON.parse(out)); } catch { resolve(null); } });
  });
  if (!said || !said.ok || !Array.isArray(said.poses)) return jsonError(res, 500, { error: (said && said.error) || "it couldn't be looked at" });
  if (!said.poses.length) return jsonError(res, 422, { error: "none of it could be read" });
  const out = JSON.stringify({ ok: true, poses: said.poses, cuts: said.cuts || [], wide: Math.abs(w0 / h0 - 16 / 9) < 0.05 });
  res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(out)) });
  res.end(out);
}

/** What somebody says in a clip, made into the music that carries on from it (src/film-rant.ts, decision 259): the file, and its tempo in a header. */
/*
 * WHAT IS IN SOME CLIPS, FRAME BY FRAME (seen.py, src/seen.ts): each file's
 * frames, so many seconds apart, small and square, to disk; then one program
 * goes through all of them. One that can't be read has none, and says so.
 */
const SEEN_SCRIPT = process.env.SEEN_SCRIPT || "/app/seen.py", SEEN_BYTES = 224 * 224 * 3;
const seenRun = (args, send) => new Promise((resolve) => {
  const out = [], py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [SEEN_SCRIPT, ...args], { stdio: ["pipe", "pipe", "ignore"] }), stop = setTimeout(() => { try { py.kill("SIGKILL"); } catch {} }, 420000);
  py.stdin.on("error", () => {});
  py.stdout.on("data", (d) => out.push(d));
  py.on("error", () => { clearTimeout(stop); resolve(null); });
  py.on("close", () => { clearTimeout(stop); try { resolve(JSON.parse(Buffer.concat(out).toString())); } catch { resolve(null); } });
  py.stdin.end(send || "");
});
const seenSay = (res, said) => { const out = JSON.stringify(said); res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(out)) }); res.end(out); };
async function seenOf(body, res) {
  const files = (Array.isArray(body.files) ? body.files : []).slice(0, 12).filter((f) => f && typeof f.url === "string");
  if (!files.length) return jsonError(res, 400, { error: "nothing to look at" });
  const dir = mkdtempSync("/tmp/seen-"), read = [];
  try {
    for (const [k, f] of files.entries()) {
      const every = Math.max(0.5, Math.min(60, Number(f.every) || 2)), to = `${dir}/${k}.rgb`;
      await new Promise((resolve) => {
        const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", ...(f.still === true ? [] : ["-skip_frame", "noref"]), "-i", f.url, "-an", "-vf", `${f.still === true ? "" : `fps=1/${every}:start_time=0,`}scale=224:224:flags=area`, "-frames:v", f.still === true ? "1" : "1200", "-pix_fmt", "rgb24", "-f", "rawvideo", "-y", to], { stdio: "ignore" });
        const stop = setTimeout(() => { try { ff.kill("SIGKILL"); } catch {} }, 240000);
        ff.on("error", () => { clearTimeout(stop); resolve(); });
        ff.on("close", () => { clearTimeout(stop); resolve(); });
      });
      read.push(existsSync(to) && statSync(to).size >= SEEN_BYTES);
      if (!read[k]) writeFileSync(to, Buffer.alloc(0));
    }
    const said = await seenRun(["frames", dir]);
    if (!said || !said.ok || !Array.isArray(said.files) || said.files.length !== files.length) return jsonError(res, 500, { error: (said && said.error) || "they couldn't be looked at" });
    return seenSay(res, { ok: true, files: said.files.map((f, k) => (read[k] ? f : null)) });
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
async function seenWords(body, res) {
  const words = (Array.isArray(body.words) ? body.words : []).slice(0, 8).filter((w) => typeof w === "string" && w.trim()).map((w) => w.slice(0, 120));
  if (!words.length) return jsonError(res, 400, { error: "nothing to look for" });
  const said = await seenRun(["words"], JSON.stringify(words));
  return said && said.ok ? seenSay(res, said) : jsonError(res, 500, { error: (said && said.error) || "the words couldn't be read" });
}
async function rantOf(body, res) {
  const n = (x, lo, hi) => Math.max(lo, Math.min(hi, Number(x) || 0)), long = n(body.long, 1, 120), dir = mkdtempSync("/tmp/rant-");
  if (!body.url) { await rm(dir, { recursive: true, force: true }); return jsonError(res, 400, { error: "nothing to listen to" }); }
  const ask = { clip: body.url, from: n(body.from, 0, 1e6), to: n(body.to, 0, 1e6), long, starts: n(body.starts, 0, long), ends: n(body.ends, 0, long), talk: (Array.isArray(body.talk) ? body.talk : []).slice(0, 400).map((t) => [n(t && t[0], 0, long), n(t && t[1], 0, long)]), seed: n(body.seed, 0, 1e9) };
  const run = (bin, args) => new Promise((resolve) => {
    let out = "";
    const p = spawn(bin, args, { stdio: ["ignore", "pipe", "ignore"] }), stop = setTimeout(() => { try { p.kill("SIGKILL"); } catch {} }, 150000);
    p.stdout.on("data", (d) => (out += d));
    p.on("error", () => { clearTimeout(stop); resolve({ code: 1, out }); });
    p.on("close", (code) => { clearTimeout(stop); resolve({ code, out }); });
  });
  try {
    writeFileSync(`${dir}/ask.json`, JSON.stringify(ask));
    const made = await run(process.env.FACES_PYTHON || "/opt/venv/bin/python", [process.env.RANT_SCRIPT || "/app/rant.py", `${dir}/ask.json`, `${dir}/out.f32`]);
    let said = null;
    try { said = JSON.parse(made.out); } catch {}
    if (!said || !said.ok) return jsonError(res, 422, { error: (said && said.error) || "it couldn't be made" });
    if ((await run("ffmpeg", ["-hide_banner", "-nostdin", "-loglevel", "error", "-f", "f32le", "-ar", "48000", "-ac", "2", "-i", `${dir}/out.f32`, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-y", `${dir}/out.m4a`])).code !== 0) return jsonError(res, 500, { error: "it couldn't be written" });
    const file = await readFile(`${dir}/out.m4a`);
    res.writeHead(200, { "content-type": "audio/mp4", "content-length": String(file.length), "x-bpm": String(said.bpm) });
    res.end(file);
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

/** How much of a file to read, when what is wanted of it stops before the file does: input options, or none. */
function stopAt(c) {
  const long = Number(c && c.till) - (Number(c && c.from) || 0);
  return long > 0.04 ? ["-t", long.toFixed(3)] : [];
}

/**
 * THE SHOTS IN A FILM (shots.mjs), found in one pass over it: small grey
 * frames down the pipe to be measured, and twice a second a small colour
 * picture to disk, so each shot has its still without the film being opened
 * once a shot.
 */
const SHOTS_MOST_S = 90 * 60;
/** One line out of a recording, cleaned, set to one level and faded over its own quiet (voice.mjs). Cut once to PCM, so what is measured is what is moved. */
/** Where some words are on a photo of a page (page.mjs). No lines when they aren't on it. */
async function readPage(body, res) {
  const url = String(body.url || ""), say = String(body.say || "").slice(0, 400);
  if (!/^https?:\/\//.test(url) || !say.trim()) return jsonError(res, 400, { error: "no page, or no words to find on it" });
  const dir = `/tmp/page-${randomUUID()}`;
  try {
    mkdirSync(dir, { recursive: true });
    const got = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!got.ok) return jsonError(res, 502, { error: `the page could not be read (${got.status})` });
    await writeFile(`${dir}/photo`, Buffer.from(await got.arrayBuffer()));
    const out = JSON.stringify(await pageWords(`${dir}/photo`, say, dir));
    res.writeHead(200, { "content-type": "application/json", "content-length": String(Buffer.byteLength(out)) });
    res.end(out);
  } catch (e) {
    if (!res.headersSent) jsonError(res, 500, { error: "the page could not be read: " + (e && e.message) });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** The part of a photo the film shows (frame.mjs): the faces found, the part chosen, and that part as a JPEG with where it is in a header. 204 for a photo that is the film's shape already. */
async function framePhoto(body, res) {
  const url = String(body.url || "");
  if (!/^https?:\/\//.test(url)) return jsonError(res, 400, { error: "no photo to look at" });
  const src = `/tmp/photo-${randomUUID()}`, out = `${src}.jpg`, script = (process.env.FACES_SCRIPT || "/app/facemap.py").replace(/[^/]+$/, "frame.py");
  const ask = (args) => new Promise((resolve) => {
    const py = spawn(process.env.FACES_PYTHON || "/opt/venv/bin/python", [script, ...args], { stdio: ["ignore", "pipe", "pipe"] });
    let so = "", se = "";
    const timer = setTimeout(() => { try { py.kill("SIGKILL"); } catch {} }, 60000);
    py.stdout.on("data", (d) => (so += d));
    py.stderr.on("data", (d) => (se = (se + d).slice(-2000)));
    py.on("error", (e) => { clearTimeout(timer); resolve({ ok: false, error: "looking at the photo could not start: " + e.message }); });
    py.on("close", (code) => { clearTimeout(timer); try { resolve(JSON.parse(so.trim().split("\n").pop() || "")); } catch { resolve({ ok: false, error: `looking at the photo stopped (code ${code}): ${se.slice(-300)}` }); } });
  });
  try {
    const got = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!got.ok) return jsonError(res, 502, { error: `the photo could not be read (${got.status})` });
    await writeFile(src, Buffer.from(await got.arrayBuffer()));
    const seen = await ask(["faces", src]);
    if (!seen.ok) return jsonError(res, 500, { error: String(seen.error) });
    const box = framed(seen.w, seen.h, seen.faces);
    if (!box) return void res.writeHead(204).end();
    const cut = await ask(["cut", src, out, ...box.map(String)]);
    if (!cut.ok) return jsonError(res, 500, { error: String(cut.error) });
    const bytes = await readFile(out);
    res.writeHead(200, { "content-type": "image/jpeg", "content-length": String(bytes.length), "x-frame": JSON.stringify(box) });
    res.end(bytes);
  } catch (e) {
    if (!res.headersSent) jsonError(res, 500, { error: "the photo could not be looked at: " + (e && e.message) });
  } finally {
    await unlink(src).catch(() => {});
    await unlink(out).catch(() => {});
  }
}

async function voiceLine(body, res) {
  const ask = voiceAsk(body);
  if (!ask) return jsonError(res, 400, { error: "that isn't a stretch of a recording" });
  const raw = `/tmp/voice-${randomUUID()}.wav`, out = raw.replace(/wav$/, "m4a");
  const run = (args) => new Promise((resolve, reject) => {
    let log = "";
    const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-threads", String(FF_THREADS), ...args], { stdio: ["ignore", "ignore", "pipe"] });
    ff.stderr.on("data", (d) => (log = (log + d).slice(-6000)));
    ff.on("error", reject);
    ff.on("close", (code) => (code === 0 ? resolve(log) : reject(new Error(whyFailed(log)))));
  });
  try {
    await run(["-ss", ask.from.toFixed(3), "-t", ask.seconds.toFixed(3), "-i", body.url, "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", raw]);
    /* Each step with the whole clean-up first, and with the plain one if this ffmpeg refuses that (voice.mjs, VOICE_PLAIN). A line that can't be measured is left at the level it has. */
    let clean = VOICE_CLEAN, lufs = null;
    const notes = [];
    const measured = async () => loudnessIn(await run(["-i", raw, "-af", voiceMeasure(clean), "-f", "null", "-"]));
    try {
      lufs = await measured();
    } catch (e) {
      notes.push(`measuring: ${e.message}`);
      clean = VOICE_PLAIN;
      lufs = await measured().catch((e2) => (notes.push(`measuring plainly: ${e2.message}`), null));
    }
    const made = () => run(["-i", raw, "-af", voiceFilter(gainFor(lufs), ask.seconds, clean, ask.fade), "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]);
    try {
      await made();
    } catch (e) {
      if (clean === VOICE_PLAIN) throw e;
      notes.push(`cleaning: ${e.message}`);
      clean = VOICE_PLAIN;
      await made();
    }
    const bytes = await readFile(out);
    if (notes.length) console.log(`voice: cut with ${clean === VOICE_PLAIN ? "the plain clean-up" : "the whole clean-up"} after ${notes.join("; ")}`);
    res.writeHead(200, { "content-type": "audio/mp4", "content-length": String(bytes.length), ...(notes.length ? { "x-voice-note": encodeURIComponent(notes.join("; ").slice(0, 600)) } : {}) });
    res.end(bytes);
  } catch (e) {
    /* The end of what ffmpeg said: its reason is its last line. */
    jsonError(res, 500, { error: `couldn't cut that line: ${String(e?.message ?? e).slice(-400)}` });
  } finally {
    await unlink(raw).catch(() => {});
    await unlink(out).catch(() => {});
  }
}

/** A stretch of a video as one picture, with its sound drawn under it (watch.mjs). */
async function watchIt(body, res) {
  const ask = watchAsk(body);
  if (!ask) return jsonError(res, 400, { error: "that isn't a stretch of a video" });
  try {
    const canvas = await import("@napi-rs/canvas");
    for (const d of [process.env.FONTS_DIR, "/usr/local/share/fonts/aldershot"]) if (d && existsSync(d)) canvas.GlobalFonts.loadFontsFromDir(d);
    const { jpg, moves } = await watchPicture(ask, canvas);
    res.writeHead(200, { "content-type": "image/jpeg", "content-length": String(jpg.length), "x-moves": JSON.stringify(moves) });
    res.end(jpg);
  } catch (e) {
    jsonError(res, 500, { error: `it couldn't be drawn: ${String(e?.message ?? e).replace(/https?:\/\/\S+/g, "the video").slice(-300)}` });
  }
}

/** One line out of a recording of the whole script (pieces.mjs). */
async function pieceLine(body, res) {
  const ask = pieceAsk(body);
  if (!ask) return jsonError(res, 400, { error: "that isn't a piece of a recording" });
  try {
    const bytes = await pieceOut(ask);
    res.writeHead(200, { "content-type": "audio/wav", "content-length": String(bytes.length) });
    res.end(bytes);
  } catch (e) {
    jsonError(res, 500, { error: `couldn't cut the recording: ${String(e?.message ?? e).replace(/https?:\/\/\S+/g, "the recording").slice(-400)}` });
  }
}

/**
 * ONE STRETCH OF A VIDEO IN AN OPEN LIBRARY (src/open-fetch.ts), cut out where
 * it lies: ffmpeg goes to the second and reads only what it needs, so a film
 * of a gigabyte is a few seconds' work. Made the way the person's own
 * computer makes one (src/home-one-agent.ts). No taller than a film is.
 */
const PART_MOST_S = 200;
async function partOf(body, res) {
  const from = Math.max(0, Number(body.from) || 0), long = Math.min(PART_MOST_S, (Number(body.to) || 0) - from);
  if (!/^https:\/\//.test(String(body.url)) || !(long > 0)) return jsonError(res, 400, { error: "that isn't a part of a video" });
  const out = `/tmp/part-${randomUUID()}.mp4`;
  try {
    await new Promise((resolve, reject) => {
      let log = "";
      const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", "-threads", String(FF_THREADS), "-user_agent", "Aldershot/1.0 (https://aldershot.io; a video editor)", "-ss", from.toFixed(3), "-i", body.url, "-t", long.toFixed(3), "-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale=-2:'min(1080,trunc(ih/2)*2)',setsar=1", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ac", "2", "-movflags", "+faststart", out], { stdio: ["ignore", "ignore", "pipe"] });
      const stop = setTimeout(() => { try { ff.kill("SIGKILL"); } catch {} }, 240000);
      ff.stderr.on("data", (d) => (log = (log + d).slice(-6000)));
      ff.on("error", (e) => { clearTimeout(stop); reject(e); });
      ff.on("close", (code) => { clearTimeout(stop); if (code === 0) resolve(); else reject(new Error(whyFailed(log))); });
    });
    const secs = await new Promise((resolve) => {
      let said = "";
      const pr = spawn("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]);
      pr.stdout.on("data", (d) => (said += d)); pr.on("error", () => resolve(0)); pr.on("close", () => resolve(Number(said) || 0));
    });
    if (!(secs > 0.1)) return jsonError(res, 422, { error: "The video ends before that" });
    const { size } = await stat(out);
    res.writeHead(200, { "content-type": "video/mp4", "content-length": String(size), "x-seconds": secs.toFixed(3) });
    await new Promise((resolve, reject) => { const r = createReadStream(out); r.on("error", reject); res.on("close", resolve); r.pipe(res); });
  } catch (e) {
    if (!res.headersSent) jsonError(res, 500, { error: `it couldn't be cut: ${String(e?.message ?? e).replace(/https?:\/\/\S+/g, "the video").slice(-300)}` });
  } finally {
    await unlink(out).catch(() => {});
  }
}

/** Words out of a recorded line, and its long pauses shortened (trim.mjs). Opened once to PCM; the joining is done here and not by ffmpeg. */
async function trimLine(body, res) {
  const parts = trimAsk(body);
  if (!parts) return jsonError(res, 400, { error: "those aren't parts of a recording" });
  const raw = `/tmp/trim-${randomUUID()}.raw`;
  try {
    await new Promise((resolve, reject) => {
      let log = "";
      const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-threads", String(FF_THREADS), "-i", body.url, "-t", "900", "-vn", "-ac", "1", "-ar", String(TRIM_RATE), "-f", "s16le", "-c:a", "pcm_s16le", raw], { stdio: ["ignore", "ignore", "pipe"] });
      ff.stderr.on("data", (d) => (log = (log + d).slice(-6000)));
      ff.on("error", reject);
      ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(whyFailed(log)))));
    });
    const b = await readFile(raw), got = joined(new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.byteLength & ~1))), parts);
    const bytes = wavOf(got.sound);
    res.writeHead(200, { "content-type": "audio/wav", "content-length": String(bytes.length), "x-parts": JSON.stringify(got.parts.map((p) => p.map((n) => Math.round(n * 1e5) / 1e5))) });
    res.end(bytes);
  } catch (e) {
    jsonError(res, 500, { error: `couldn't trim that line: ${String(e?.message ?? e).replace(/https?:\/\/\S+/g, "the recording").slice(-400)}` });
  } finally {
    await unlink(raw).catch(() => {});
  }
}

/**
 * HOW A VIDEO IS CUT (src/film-rhythm.ts): when each cut is, by the same
 * meter as an old film's shots, and when nobody is making a sound. Times and
 * nothing else come back: no picture of it is kept.
 */
const RHYTHM_MOST_S = 10 * 60;
async function rhythmIn(url, res) {
  const t0 = Date.now(), meter = shotMeter(), run = (args, out) => new Promise((resolve, reject) => {
    let log = "";
    const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-threads", String(FF_THREADS), "-t", String(RHYTHM_MOST_S), "-i", url, ...args], { stdio: ["ignore", out ? "pipe" : "ignore", "pipe"] });
    if (out) ff.stdout.on("data", out);
    ff.stderr.on("data", (d) => (log = (log + d).slice(-400_000)));
    ff.on("error", reject);
    ff.on("close", (code) => (code === 0 ? resolve(log) : reject(new Error(whyFailed(log)))));
  });
  try {
    await run(["-map", "0:v:0", "-vf", `fps=${SHOT_FPS},scale=${SHOT_W}:${SHOT_H}:flags=area,format=gray`, "-f", "rawvideo", "pipe:1"], (d) => meter.push(d));
    const m = meter.done();
    if (!m.seconds) return jsonError(res, 500, { error: "the video has no picture in it" });
    /* A video with no sound at all is one with no pauses to hear, and not a failure. */
    const heard = await run(["-map", "0:a:0", "-af", "silencedetect=n=-34dB:d=0.14", "-f", "null", "-"]).catch(() => null);
    const pauses = heard === null ? null : [...heard.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map((x) => [Math.round((Number(x[1]) - Number(x[2])) * 100) / 100, Number(Number(x[1]).toFixed(2))]);
    console.log(`rhythm: ${m.seconds}s in ${Date.now() - t0}ms → ${m.shots.length} shots, ${pauses ? pauses.length : "no"} pauses`);
    json(res, 200, { v: 1, seconds: m.seconds, shots: m.shots.map((s) => [s.from, s.to]), pauses });
  } catch (e) {
    jsonError(res, 500, { error: "couldn't go through the video: " + String((e && e.message) || e).slice(-400) });
  }
}

async function shotsIn(url, res) {
  const t0 = Date.now(), dir = `/tmp/shots-${randomUUID()}`;
  try {
    mkdirSync(dir, { recursive: true });
    const meter = shotMeter();
    await new Promise((resolve, reject) => {
      let err = "";
      const ff = spawn("ffmpeg", [
        "-hide_banner", "-loglevel", "error", "-nostdin", "-threads", String(FF_THREADS), "-t", String(SHOTS_MOST_S), "-i", url,
        "-filter_complex", `[0:v:0]split=2[a][b];[a]fps=${SHOT_FPS},scale=${SHOT_W}:${SHOT_H}:flags=area,format=gray[g];[b]fps=2,scale=320:-2[s]`,
        "-map", "[g]", "-f", "rawvideo", "pipe:1", "-map", "[s]", "-c:v", "mjpeg", "-q:v", "6", `${dir}/%06d.jpg`,
      ], { stdio: ["ignore", "pipe", "pipe"] });
      ff.stdout.on("data", (d) => meter.push(d));
      ff.stderr.on("data", (d) => (err = (err + d).slice(-600)));
      ff.on("error", reject);
      ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error(err || "ffmpeg could not read the film"))));
    });
    const m = meter.done();
    if (!m.seconds) return jsonError(res, 500, { error: "the film has no picture in it" });
    const parts = [];
    let at = 0;
    for (const s of m.shots) {
      /* The middle of its best stretch, kept inside the shot. */
      const t = Math.min(s.to - 0.3, s.best + Math.min(1.5, (s.to - s.best) / 2));
      const b = await readFile(`${dir}/${String(Math.max(1, Math.round(t * 2) + 1)).padStart(6, "0")}.jpg`).catch(() => null);
      s.still = b ? [at, b.length] : null;
      if (b) { parts.push(b); at += b.length; }
    }
    console.log(`shots: ${m.seconds}s of film in ${Date.now() - t0}ms → ${m.shots.length} shots`);
    json(res, 200, { v: 1, seconds: m.seconds, cut: m.seconds >= SHOTS_MOST_S - 1, box: m.box, shots: m.shots, stills: Buffer.concat(parts).toString("base64") });
  } catch (e) {
    jsonError(res, 500, { error: "couldn't go through the film: " + String((e && e.message) || e).slice(0, 400) });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", "http://container");
  const path = url.pathname;

  /*
   * A render is polled now, so this is no longer a POST-only server.
   *
   * The Worker starts one, asks where it has got to, and collects the file —
   * three calls rather than one held-open fetch, which is what lets the
   * export bar show real parts instead of sitting on 30%.
   */
  if (req.method === "GET") {
    const id = url.searchParams.get("id") || "";
    if (path === "/render/status") return renderStatus(id, res);
    if (path === "/render/slice") return renderSlice(id, res, Number(url.searchParams.get("n")), url.searchParams.get("took") === "1", url.searchParams.get("done") === "1");
    if (path === "/render/result") return renderResult(id, res, url.searchParams.get("which") || "");
    /*
     * The poster the proxy pass just made, collected on the same instance.
     *
     * A GET, so it belongs HERE — it was written into the POST section first,
     * where a GET can never reach it, and the gate did not notice because it
     * asserted a 404 and got one from the catch-all below. The error body is
     * what makes the two distinguishable now.
     *
     * Deleted on the way out whether or not the read succeeds: a container is
     * ephemeral, but this runs once per upload and a temp file nobody collects
     * is still a temp file nobody collects.
     */
    if (path === "/poster") {
      const posterPath = `/tmp/poster-${id.replace(/[^a-z0-9.-]/gi, "")}.jpg`;
      try {
        const st = await stat(posterPath);
        res.writeHead(200, { "content-type": "image/jpeg", "content-length": String(st.size) });
        const rs = createReadStream(posterPath);
        rs.pipe(res);
        rs.on("close", () => { unlink(posterPath).catch(() => {}); });
        rs.on("error", () => { unlink(posterPath).catch(() => {}); });
      } catch {
        jsonError(res, 404, { error: "no poster for that id" });
      }
      return;
    }
    /* The sound the proxy pass measured, collected on the same instance and removed on the way out, like the poster. */
    if (path === "/sound" || path === "/moves") {
      const soundPath = `/tmp/${path.slice(1)}-${id.replace(/[^a-z0-9.-]/gi, "")}.json`;
      try {
        const body = await readFile(soundPath);
        res.writeHead(200, { "content-type": "application/json", "content-length": String(body.length) });
        res.end(body);
      } catch {
        jsonError(res, 404, { error: path === "/moves" ? "no moves for that id" : "no sound for that id" });
      } finally {
        await unlink(soundPath).catch(() => {});
      }
      return;
    }
    res.writeHead(404).end();
    return;
  }

  if (req.method === "DELETE") {
    return renderStop(url.searchParams.get("id") || "", res);
  }

  if (req.method !== "POST") { res.writeHead(405).end(); return; }
  const body = await readJson(req);
  console.log(`container: ${req.method} ${path}`, body.url ? `url=${String(body.url).slice(0, 100)}` : path === "/depth" ? "a picture" : `cuts=${body.cuts?.length ?? 0}`);

  // /render takes a plan rather than a single url, so the url check only
  // applies to the endpoints that do take one.
  if (path === "/render") return render(body, res);

  /*
   * /align takes a url AND windows, so it sits above the url-only check for
   * the same reason /render does: it answers "no windows to align" itself,
   * which is a more useful 400 than "missing url".
   */
  if (path === "/studio") return studioVoice(body, res, jsonError);
  if (path === "/loudness") return loudnessOf(body, res, json, jsonError);
  if (path === "/align") return alignHandler(body, res, json, jsonError);

  /* /look takes many urls: a sheet of frames for a chat to see (src/film-see.ts). */
  if (path === "/look") return lookAt(body, res);

  /* /depth takes a picture, not a url: how deep a generated still is (depth.py). */
  if (path === "/depth") return depthOf(body, res);
  /* Where the faces are in some stretches of a clip, for Face Lock (facemap.py). */
  if (path === "/faces") return facesOf(body, res);
  /* Where a thing pointed at is, for what is on it to stay on it (pointmap.py). */
  if (path === "/points") return facesOf(body, res, true);
  /* Every place a name is said or shown in a clip, for a person to say yes to (names.mjs). */
  if (path === "/names") return namesHandler(body, res, json, jsonError);
  /* Whoever is in it, cut out of it, for words to stand behind them (cutout.py). */
  if (path === "/cutout") return cutoutOf(body, res);
  if (path === "/light") return lightOf(body, res);
  if (path === "/place") return placeOf(body, res);
  if (path === "/poses") return posesOf(body, res);
  if (path === "/rant") return rantOf(body, res);
  if (path === "/seen") return seenOf(body, res);
  if (path === "/seen/words") return seenWords(body, res);

  if (!body.url) return jsonError(res, 400, { error: "missing url" });
  if (path === "/extract-full") return extractFull(body.url, res);
  if (path === "/proxy") return proxy(body.url, res, body.recorded === "screen" || body.recorded === "camera" ? body.recorded : null);
  if (path === "/sound") return sound(body.url, res);
  if (path === "/tempo") return tempo(body.url, res);
  if (path === "/shots") return shotsIn(body.url, res);
  if (path === "/rhythm") return rhythmIn(body.url, res);
  if (path === "/page") return readPage(body, res);
  if (path === "/frame") return framePhoto(body, res);
  if (path === "/voice") return voiceLine(body, res);
  if (path === "/trim") return trimLine(body, res);
  if (path === "/piece") return pieceLine(body, res);
  if (path === "/part") return partOf(body, res);
  if (path === "/watch") return watchIt(body, res);

  res.writeHead(404).end();
/* 8080 is what the Container binding expects (defaultPort in src/render.ts).
   PORT is only for scripts/bench-render.cjs, which runs this file directly. */
});
/* One that failed has nothing left to be taken. */
leaveWhenAsked(server, () => [...RENDERS.values()].filter((job) => !job.error).length);
server.listen(Number(process.env.PORT) || 8080);
