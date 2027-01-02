/**
 * A LONG FILM, JOINED FROM ITS SECTIONS (src/film-long.ts, decision 163).
 *
 * Every section is a finished file already: its look, its captions, its marks.
 * Here they are put end to end as they are, with nothing encoded again, and the
 * sound is done once over all of them: brought to its level, and the music laid
 * under it. Done section by section, the level would jump at every join and the
 * music would start over. What can be done to a section without knowing the rest
 * of the film, which is most of the cleaning up, came done.
 *
 * THE FILM IS NEVER ALL ON THIS MACHINE. It has 20 GB of disk, and two hours at
 * the most a film may take a second is 14 ("even beyond 2 hours … should be
 * standard", the owner, 29 Dec 2026). So the sections are read from storage as
 * they are joined, and the finished file goes back to it a slice at a time
 * while it is still being written (`slices`): a slice that has been taken is
 * given back to the disk, and the joining waits when too many haven't been.
 *
 * AND NOTHING MISSING GOES UNSAID. A section whose reading broke off would be a
 * film with a hole in it that still plays, so the pictures in the finished file
 * are counted against the pictures in the sections.
 */
import { ON_CLOCK, stands, ticks } from "./clock.mjs";
import { spawn, spawnSync } from "node:child_process";
import { createWriteStream, statSync, writeFileSync } from "node:fs";
import { rename, stat, unlink } from "node:fs/promises";
import { houseSound, laySounds } from "./mix.mjs";

/* Four channels: a section's sound as it was, and beside it the same cleaned up (render.mjs, CLEAN_FILTERS). */
const RATE = 48000, BYTES = 8;

const quote = (f) => `'${String(f).replace(/'/g, "'\\''")}'`;
/** How ffmpeg reads a file from storage when the line drops, or goes quiet for this long without dropping, which it would otherwise wait on for ever: it goes on from where it was. */
export const QUIET_S = 30;
export const AGAIN = ["reconnect 1", "reconnect_streamed 1", "reconnect_on_network_error 1", "reconnect_delay_max 30", `rw_timeout ${QUIET_S * 1_000_000}`];

const ask = (args) => new Promise((resolve) => {
  const p = spawn("ffprobe", ["-v", "error", ...args]);
  let out = "";
  p.stdout.on("data", (d) => { out += d; });
  p.on("close", () => resolve(out.trim()));
  p.on("error", () => resolve(""));
});
/** How many pictures are in a file. */
export const pictures = async (file) => Number(await ask(["-select_streams", "v:0", "-count_packets", "-show_entries", "stream=nb_read_packets", "-of", "default=nk=1:nw=1", file])) || 0;

/** Every section's sound, end to end, each for exactly as long as the section is. The end of each is worked out from the film's own clock, so rounding doesn't add up. */
async function endToEnd(parts, dir, job) {
  const raw = `${dir}/sound.raw`, to = createWriteStream(raw), put = (b) => new Promise((ok, no) => to.write(b, (e) => (e ? no(e) : ok())));
  let clock = 0, wrote = 0;
  for (const p of parts) {
    clock += p.secs;
    const want = Math.round(clock * RATE) - wrote;
    let got = 0;
    await new Promise((resolve, reject) => {
      const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-i", p.sound, "-map", "0:a:0", "-af", `aresample=${RATE},apad,atrim=end_sample=${want}`, "-ac", "4", "-f", "s16le", "-"], { stdio: ["ignore", "pipe", "pipe"] });
      job.running.add(ff);
      let err = "";
      ff.stderr.on("data", (d) => { err = (err + d).slice(-400); });
      ff.stdout.on("data", (d) => { got += d.length; if (!to.write(d)) { ff.stdout.pause(); to.once("drain", () => ff.stdout.resume()); } });
      ff.on("error", (e) => { job.running.delete(ff); reject(e); });
      ff.on("close", (code) => { job.running.delete(ff); return code === 0 ? resolve() : reject(new Error(err || "a section's sound couldn't be read")); });
    });
    if (got !== want * BYTES) throw new Error(`a section's sound came out ${got / BYTES} samples long and not ${want}`);
    wrote += want;
  }
  /* Half a second of nothing after it: what follows lets go of the last few hundredths of a second it is given. */
  await put(Buffer.alloc(RATE * BYTES / 2));
  await new Promise((ok) => to.end(ok));
  return raw;
}

/** The last picture held, and the first one coming up over it (src/film-wide.ts, the loop rule), as a piece to go on the end. */
async function runBack(parts, loop, dir, run, threads, encode) {
  const hold = Math.min(5, Number(loop.hold)), turn = Math.min(3, Number(loop.turn)), secs = hold + turn, first = `${dir}/first.png`, last = `${dir}/last.png`, to = `${dir}/tail.mp4`;
  await run(["-hide_banner", "-loglevel", "error", "-i", parts[0].url, "-frames:v", "1", "-y", first]);
  await run(["-hide_banner", "-loglevel", "error", "-sseof", "-0.5", "-i", parts[parts.length - 1].url, "-update", "1", "-y", last]);
  await run([
    "-hide_banner", "-loglevel", "error", "-threads", threads, "-framerate", "30", "-loop", "1", "-t", secs.toFixed(3), "-i", last, "-framerate", "30", "-loop", "1", "-t", (secs + 1).toFixed(3), "-i", first,
    "-filter_complex", `[1:v]format=rgba,fade=t=in:st=${hold.toFixed(3)}:d=${Math.max(0.1, turn - 0.1).toFixed(3)}:alpha=1[f];[0:v][f]overlay=shortest=1:format=auto,scale=out_range=tv,format=yuv420p[v]`,
    "-map", "[v]", "-an", ...encode, ...ON_CLOCK, "-y", to,
  ]);
  return { file: to, secs };
}

/**
 * The film, from `plan.join.parts`: each section's file, its sound, how long it
 * is and how many pictures are in it. Answers what the encoder needs to close
 * the render out: where the file is, and how loud its words were on their own.
 */
export async function joinParts({ plan, job, dir, run, threads, level, heardIn, encode }) {
  const parts = plan.join.parts.map((p) => ({ url: String(p.url), sound: String(p.sound), secs: Number(p.secs), pictures: Number(p.pictures) || 0 }));
  if (!parts.length || parts.some((p) => !(p.secs > 0) || !p.url || !p.sound)) throw new Error("one of the film's sections isn't there");
  const secs = parts.reduce((n, p) => n + p.secs, 0), say = (stage, pct) => { job.stage = stage; if (pct) job.pct = pct; };

  say("putting the sound together", 5);
  const raw = await endToEnd(parts, dir, job), file = `${dir}/sound.mov`;
  say("bringing the sound to its level", 15);
  const plain = ["-c:a", "pcm_s16le", "-ar", "48000", "-ac", "2"];
  await run(["-hide_banner", "-loglevel", "error", "-threads", threads, "-f", "s16le", "-ar", String(RATE), "-ac", "4", "-i", raw, ...(plan.enhance ? level : ["-af", "pan=stereo|c0=c0|c1=c1"]), ...plain, "-y", file]);
  await unlink(raw).catch(() => {});
  const said = plan.hear ? await heardIn(file).catch(() => null) : null;

  job.pct = 40;
  /* Made as long as the film is, which the clean-up may have fallen a little short of. */
  const whole = async () => `[0:a]apad,atrim=0:${secs.toFixed(3)}[film];`;
  await laySounds({ plan, dir, file, run, threads, whole, say, picture: false });
  if (plan.house) {
    const h = houseSound(plan.house, 1);
    if (!h.plain) {
      say("laying the sound of the look", 60);
      const to = `${dir}/sound-house.mov`;
      await run(["-hide_banner", "-loglevel", "error", "-threads", threads, "-i", file, ...h.inputs, "-filter_complex", h.graph.join(";"), "-map", "[a]", ...plain, "-y", to]);
      await rename(to, file);
    }
  }

  say("joining the sections", 70);
  const tail = plan.loop && Number(plan.loop.turn) > 0 && Number(plan.loop.hold) >= 0 ? await runBack(parts, plan.loop, dir, run, threads, encode) : null, all = secs + (tail ? tail.secs : 0);
  /* The finished sound, as it goes into the file, and measured there: the file itself is never here whole to be asked. */
  const voice = `${dir}/sound.m4a`;
  await run(["-hide_banner", "-loglevel", "error", "-threads", threads, "-i", file, "-af", `apad,atrim=0:${all.toFixed(3)}`, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-y", voice]);
  await unlink(file).catch(() => {});
  /* Measured while the pictures are joined: over two hours it is minutes of its own. */
  const loud = loudOf(voice);
  const list = `${dir}/parts.txt`, outPath = `${dir}/out.mp4`;
  writeFileSync(list, "ffconcat version 1.0\n" + [...parts.map((p) => [`file ${quote(p.url)}`, ...(/^https?:/.test(p.url) ? AGAIN.map((o) => `option ${o}`) : []), `duration ${p.secs.toFixed(6)}`].join("\n")), ...(tail ? [`file ${quote(tail.file)}\nduration ${tail.secs.toFixed(6)}`] : [])].join("\n") + "\n");
  const want = parts.reduce((n, p) => n + p.pictures, 0) + (tail ? await pictures(tail.file) : 0);
  job.slices = slices(outPath);
  await new Promise((resolve, reject) => {
    const ff = spawn("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-nostdin", "-progress", "pipe:1", "-stats_period", "2", "-protocol_whitelist", "file,http,https,tcp,tls,crypto", "-f", "concat", "-safe", "0", "-i", list, "-i", voice,
      "-map", "0:v", "-map", "1:a", "-c", "copy", "-movflags", "-faststart", "-y", outPath,
    ], { stdio: ["ignore", "pipe", "pipe"] });
    job.running.add(ff);
    let err = "";
    ff.stderr.on("data", (d) => { err = (err + d).slice(-800); });
    ff.stdout.on("data", (d) => { for (const m of String(d).matchAll(/out_time_us=(\d+)/g)) job.pct = 70 + Math.round(Math.min(1, Number(m[1]) / 1e6 / all) * 25); });
    /* Too much of it waiting to be taken: the joining is held where it is until there is room. */
    const watch = setInterval(() => { try { ff.kill(job.slices.waiting() > WAITING_MOST ? "SIGSTOP" : "SIGCONT"); } catch {} }, 500);
    ff.on("error", (e) => { clearInterval(watch); job.running.delete(ff); reject(e); });
    ff.on("close", (code) => { clearInterval(watch); job.running.delete(ff); return code === 0 ? resolve() : reject(new Error(err || "the sections couldn't be joined")); });
  });
  /* A section that broke off leaves a film with a hole in it that still plays. The file says at its end how many pictures it has, and that is still here. */
  const got = Number(await ask(["-select_streams", "v:0", "-show_entries", "stream=nb_frames", "-of", "default=nk=1:nw=1", outPath])) || 0;
  if (got !== want) throw new Error(`the sections couldn't be joined: ${got} of ${want} pictures came through`);
  /* All of them can be there and still be stamped with one moment: the picture stands still while the sound goes on, and nothing else says so. */
  const wrong = stands(await ticks(outPath));
  if (wrong) throw new Error(wrong);
  job.slices.end();
  job.bytes = (await stat(outPath)).size;
  console.log(`joined ${parts.length} sections, ${all.toFixed(1)}s, ${job.bytes} bytes`);
  return { outPath, said, voice, secs: all, loudness: await loud };
}

/** How loud a sound is, as the encoder says it for any other film (closeOut), and three times as quick: the two agree to a tenth. Null where it couldn't be measured. */
const loudOf = (file) => new Promise((resolve) => {
  const ff = spawn("ffmpeg", ["-hide_banner", "-nostdin", "-i", file, "-af", "ebur128=peak=true:framelog=quiet", "-f", "null", "-"]);
  let err = "";
  ff.stderr.on("data", (d) => { err = (err + d).slice(-4000); });
  ff.on("error", () => resolve(null));
  ff.on("close", () => {
    const end = err.slice(err.lastIndexOf("Summary:")), n = (re) => (re.exec(end) ?? [])[1], i = n(/I:\s+(-?[\d.]+) LUFS/), t = n(/Integrated loudness:[\s\S]*?Threshold:\s+(-?[\d.]+)/), r = n(/LRA:\s+(-?[\d.]+) LU/), p = n(/Peak:\s+(-?[\d.]+) dBFS/);
    resolve(i && p ? JSON.stringify({ input_i: i, input_tp: p, input_lra: r ?? "0", input_thresh: t ?? i }) : null);
  });
});

/** How big a slice of the finished file is, and how much of it may be waiting to be taken before the joining is held. Every slice but the last has to be the same size, for storage to put them together. */
export const SLICE = 128 * 1024 * 1024, WAITING_MOST = 24;

/**
 * THE FINISHED FILE, A SLICE AT A TIME. An mp4 is written from front to back,
 * with two exceptions: what it is, at the very end, and how long its middle is,
 * put back into the first few bytes once that is known. So the second slice on
 * can go as soon as the writing is past it, and the first goes last. (Some
 * builds of ffmpeg put the end at the front unless they are told not to, by
 * writing the whole file again after it is done: it is told not to.) A slice
 * that has been taken is punched out of the file, which gives its disk back and
 * leaves every other byte where it was.
 */
export function slices(path) {
  const taken = new Set();
  let done = false;
  const size = () => { try { return statSync(path).size; } catch { return 0; } };
  const all = () => Math.max(1, Math.ceil(size() / SLICE));
  /* Not the one being written, nor the one before it: what is written out last may still be on its way there. */
  const ready = () => { const n = done ? all() : Math.max(0, Math.floor(size() / SLICE) - 1); return Array.from({ length: n }, (_, k) => k + 1).filter((k) => !taken.has(k) && (done || k > 1)); };
  return {
    end: () => { done = true; },
    ready, waiting: () => ready().length,
    whole: () => (done ? all() : 0),
    /** One slice, from 1, as where it is in the file; null where it isn't there to be taken. */
    at: (k) => (ready().includes(k) ? { from: (k - 1) * SLICE, size: Math.min(SLICE, size() - (k - 1) * SLICE) } : null),
    /** It is in storage now. Taken twice, by a job that was handed on, it is still taken. */
    took: (k) => { if (taken.has(k)) return; taken.add(k); spawnSync("fallocate", ["--punch-hole", "--offset", String((k - 1) * SLICE), "--length", String(SLICE), path]); },
  };
}
