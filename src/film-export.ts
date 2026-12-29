/**
 * THE FILM, TAKEN AWAY — the check before it goes out, and the package that
 * goes with it (the canvas's export sheet for a film, design/canvas
 * Studio.dc.html, `XP` and the checks above it; doc 22 "What is left", 7).
 *
 * WHAT IS HERE: everything about the film that is words and records — the
 * script, a caption file timed to the lines, the credits, what each claim
 * stands on, and the provenance record of every shot — each computed from
 * the same film the room shows, and one .zip of all of it.
 *
 * AND THE TIMELINE FOR AN EDITOR: the canvas's edit.xml, markers.edl and
 * edit-list.edl (src/film-timeline.ts), so the film can always be taken to
 * Premiere or Resolve — every shot a clip, offline until relinked, with a
 * marker saying where it came from and what backs any claim over it.
 *
 * WHAT IS NOT: the film as a video. Nothing here renders it yet, and the
 * page says so in its first line.
 *
 * THE CHECK is the canvas's, line for line where the thing is built: each a
 * sentence, with the fix that matters first. A claim with nothing behind it
 * stops; a placeholder or an unrecorded line is worth a look and says what
 * it will go out as. Nothing is scored (invariant 3).
 *
 * CAPTIONS are the canvas's (`cues`): a line split at sentence ends, then at
 * 42 characters, each caption timed by its share of the characters. Times
 * come from the computed film, never from a model (invariant 2).
 *
 * PURE. The routes in src/index.ts hand the files over.
 */

import { heldSays } from "./film-review.ts";
import { loudnessVerdict } from "./loudness.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { pictureNeed, type BlockRef } from "./film-needs.ts";
import { cues, type Cue } from "./film-captions.ts";
import { onScreenS } from "./film-pace.ts";
import { claimStat, receiptSays, STANDING_SAYS, type Claim } from "./film-claims.ts";
import { isGenerated, type PlayShot } from "./film-player.ts";
import { DEPTH_MODEL_NAME } from "./film-depth.ts";
import { DEPICTION_LABEL } from "./pictures.ts";
import { MAKERS, MAKER_TEXT, type Maker } from "./picture-makers.ts";
import type { Wide } from "./film-wide.ts";
import { scriptLine } from "./film-todo.ts";
import { fmt } from "./rules.ts";
import { filmTimeline } from "./film-timeline.ts";

// ── captions ─────────────────────────────────────────────────────────────

export { cues, type Cue };

const p2 = (n: number) => String(Math.floor(n)).padStart(2, "0");
/** 3723.5 → "01:02:03,500" */
export function srtTime(s: number): string {
  const ms = Math.round((s % 1) * 1000);
  const whole = Math.floor(s) + (ms === 1000 ? 1 : 0);
  return `${p2(whole / 3600)}:${p2((whole % 3600) / 60)}:${p2(whole % 60)},${String(ms === 1000 ? 0 : ms).padStart(3, "0")}`;
}
export const srt = (list: Cue[]): string => list.map((c, i) => `${i + 1}\n${srtTime(c.a)} --> ${srtTime(c.b)}\n${c.text}\n`).join("\n");

/**
 * Every line of yours as captions, in order. Only yours: where someone else
 * speaks, the plan holds a description of what they say ("McLuhan: the line,
 * in his words"), not their words, and a description captioned as speech
 * would put words in their mouth. A breath and a silence have none.
 */
export function filmCues(film: ComputedFilm): Cue[] {
  return film.sections.flatMap((s) => s.blocks.flatMap((b) => (b.sound.mode === "vo" ? cues(b.sound.text, b.startS, b.startS + Math.min(b.dur, onScreenS(b))) : [])));
}

// ── before it goes out ───────────────────────────────────────────────────

export interface Check {
  name: string;
  state: "ok" | "look" | "stop";
  line: string;
  /** The fix that matters first: what to press, and which shot it is about. */
  fix: { label: string; to: "shot" | "booth" | "claim" | "rules" | "receipts" | "read" | "names"; ref?: BlockRef } | null;
}

export interface ExportParts {
  claims: Claim[];
  wide: Wide;
  /** The player's shots as the film plays them: `by` is who each found shot is credited to, `credit` whether that is on its picture. */
  shots: PlayShot[];
  /** The take in the film for each recorded line, by "section:i" (for the timeline's voice track). */
  voice?: Map<string, { n: number; secs: number; ext: string }>;
  /** How loud the newest finished render came out (src/film-render.ts); null before there is one. */
  sound?: { lufs: number | null; truePeak: number | null } | null;
  /** The film's music, when it has one (src/film-music.ts): what the file was called and how long it is. */
  music?: { name: string; durMs: number | null } | null;
  /** What goes under it on YouTube (src/film-youtube.ts), where that has been worked out. */
  youtube?: string;
  /** With "read every line that names someone" on: how many such lines are still to read (src/film-review.ts). */
  unread?: number;
  /** Where it keeps a name out (src/film-names.ts): places nobody has said yes or no to, clips not gone through yet, and ones that couldn't be. */
  names?: { waiting: number; left: number; failed: number };
}

const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);

export function filmChecks(film: ComputedFilm, p: ExportParts): Check[] {
  const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i } })));
  const ghosts = all.filter((x) => pictureNeed(x.b) !== "done");
  const vo = all.filter((x) => x.b.sound.mode === "vo");
  const unrec = vo.filter((x) => x.b.sound.status !== "rec");
  const unsrc = p.claims.filter((c) => !c.receipt);
  const found = p.shots.filter((s) => s.by);
  /* On its own picture, or in the roll at the end: the rule decides, unless a shot chose for itself. */
  const onScreen = found.filter((s) => s.credit).length;
  const unread = p.wide.read ? (p.unread ?? 0) : 0;
  const out: Check[] = [
    /* First, because it is the one that stops the film: with the rule on, nothing goes out unread. */
    ...(p.wide.read
      ? [
          {
            name: "Read through",
            state: unread ? ("stop" as const) : ("ok" as const),
            line: unread ? heldSays(unread) : "Every line that names someone is read as it now stands.",
            fix: unread ? { label: unread === 1 ? "Read it" : "Read them", to: "read" as const } : null,
          },
        ]
      : []),
    {
      name: "Pictures",
      state: ghosts.length ? "look" : "ok",
      line: ghosts.length ? `${ghosts.length} of ${all.length} shots have no picture yet. Until they do, the words you say there fill the screen.` : "Every shot has its picture.",
      fix: ghosts.length ? { label: "Show me the first", to: "shot", ref: ghosts[0].ref } : null,
    },
    {
      name: "Your voice",
      state: unrec.length ? "look" : "ok",
      line: unrec.length ? `${unrec.length} of ${vo.length} lines aren’t in your voice yet. They’d play as words on screen, without a voice.` : "Every line is in your voice.",
      fix: unrec.length ? { label: "Record the next one", to: "booth", ref: unrec[0].ref } : null,
    },
  ];
  /* Sources only matter when the film checks its facts, as in the canvas. */
  if (p.wide.facts) {
    out.push({
      name: "Claims",
      state: unsrc.length ? "stop" : "ok",
      line: unsrc.length
        ? `${unsrc.length === 1 ? "1 claim has" : `${unsrc.length} claims have`} nothing behind ${unsrc.length === 1 ? "it" : "them"} — “${clip(unsrc[0].line, 70)}”. The receipts file says so.`
        : p.claims.length ? "Every claim has a source." : "No line is marked as a claim.",
      fix: unsrc.length ? { label: "Back it", to: "claim", ref: unsrc[0].ref } : null,
    });
  }
  out.push({
    name: "Other people’s footage",
    state: "ok",
    line: found.length
      ? `${found.length} ${found.length === 1 ? "shot is" : "shots are"} someone else’s — ${onScreen === found.length ? "each credited on screen" : onScreen === 0 ? "credited together at the end" : `${onScreen} credited on screen, ${found.length - onScreen} at the end`}.${found.some((s) => s.clip || s.photo || s.montage) ? "" : " They’re linked, never downloaded."}`
      : "Nothing in it is someone else’s.",
    fix: found.length ? { label: p.wide.credits ? "Credit them at the end instead" : "Credit each on screen", to: "rules" } : null,
  });
  /* The canvas's line for them, as far as it can be checked here: that each
     is labelled is this code's doing; that none looks like a photograph is
     what every maker is asked for (src/picture-makers.ts, PICTURE_LOOK) and
     nothing here can see, so it isn't claimed. */
  const gen = p.shots.filter(isGenerated);
  const dep = gen.filter((s) => s.label === DEPICTION_LABEL).length;
  out.push({
    name: "Generated pictures",
    state: "ok",
    line: gen.length
      ? `${gen.length} generated, each labelled on screen and in the cue sheet.${dep ? ` ${dep} ${dep === 1 ? "sits" : "sit"} over a claim, labelled “Depiction”. A depiction backs nothing: the claim still stands on its own receipt.` : ""}${p.wide.strict ? " The film is set to Strict, so none sits over a claim." : ""}`
      : `Nothing generated, so nothing to label.${p.wide.strict ? " The film is set to Strict: nothing generated goes over a claim." : ""}`,
    fix: null,
  });
  if (p.names) {
    const { waiting, left, failed } = p.names, of = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
    const says = [left ? `${of(left, "clip hasn’t", "clips haven’t")} been gone through yet.` : "", waiting ? `${of(waiting, "place", "places")} where it was found ${waiting === 1 ? "is" : "are"} waiting for a yes or a no.` : "", failed ? `${of(failed, "clip", "clips")} couldn’t be gone through.` : ""].filter(Boolean);
    out.push({ name: "Names kept out", state: says.length ? "look" : "ok", line: says.join(" ") || "Every place one was found has been answered.", fix: { label: says.length ? "Go through them" : "See them", to: "names" } });
  }
  out.push({ name: "Captions", state: "ok", line: "A subtitle file goes with it, timed to your lines.", fix: null });
  /* The canvas's Sound line, "measured on the render itself" — so it says so only once there is one. */
  if (p.sound) {
    const v = loudnessVerdict({ ...p.sound, lra: null });
    out.push({ name: "Sound", state: v.ok ? "ok" : "look", line: `${v.ok ? v.summary : v.problems[0]} Measured on the render itself.`, fix: null });
  } else {
    out.push({ name: "Sound", state: "ok", line: "Brought to −14 LUFS with peaks under −1 dB, and measured on the render itself once the film is rendered.", fix: null });
  }
  /* The canvas's last line, and the page it promises (src/film-receipts.ts), one press from here. */
  const n = p.wide.facts ? p.claims.length : 0;
  out.push({
    name: "Receipts",
    state: "ok",
    line: n > 1 ? `Every source, and what backs each of the ${n} claims, goes in the manifest and on a receipts page viewers can open.` : n === 1 ? "Every source, and what backs the one claim, goes in the manifest and on a receipts page viewers can open." : "Every source goes in the manifest and on a receipts page viewers can open.",
    fix: { label: "Receipts for viewers", to: "receipts" },
  });
  return out;
}

// ── the package ──────────────────────────────────────────────────────────

/**
 * The take in the film for each line, as the timeline names it: its number
 * among the line's takes by when each was recorded, its length, and its
 * file's extension. `takes` is in the order `picked` leaves them, so the last
 * of a line's is the one in the film.
 */
export function voiceInFilm(takes: Array<{ id: string; ref: BlockRef; at: number; r2Key: string; durMs?: number | null; measuredMs?: number | null }>): Map<string, { n: number; secs: number; ext: string }> {
  const by = new Map<string, typeof takes>();
  for (const t of takes) {
    const k = `${t.ref.section}:${t.ref.i}`;
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  const out = new Map<string, { n: number; secs: number; ext: string }>();
  for (const [k, list] of by) {
    const inFilm = list.at(-1)!;
    const n = [...list].sort((a, b) => a.at - b.at).indexOf(inFilm) + 1;
    out.set(k, { n, secs: (inFilm.measuredMs ?? inFilm.durMs ?? 0) / 1000, ext: /\.([a-z0-9]{2,5})$/i.exec(inFilm.r2Key)?.[1] ?? "wav" });
  }
  return out;
}

export interface PackageFile { name: string; what: string; data: string }

/** One row of a .csv: a cell with a comma, a quote or a line break is quoted, and its quotes doubled. */
const csvRow = (cells: string[]): string => cells.map((c) => (/[",\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",");

/** Who made a generated picture, as the cue sheet says it: the maker's model by name, or what was stored. */
const madeWith = (m: { maker: string; model: string } | null, s: Pick<PlayShot, "look" | "depth">): string => {
  /* A globe is one still too: the picture is its surface, and the turning is code. */
  const what = s.look === "globe" ? "still image wrapped on a globe" : "still image";
  const by = m && (MAKERS as readonly string[]).includes(m.maker) ? `${what}, ${MAKER_TEXT[m.maker as Maker].modelName}` : `${what}${m?.model ? `, ${m.model}` : ""}`;
  /* A still moved with its depth had a second model look at it: named, because a form that asks what AI touched a film is asking about this too. The moving itself is code. */
  return s.depth ? `${by}, moved in code with its depth read by ${DEPTH_MODEL_NAME}` : by;
};

export function filmPackage(title: string, claim: string, film: ComputedFilm, p: ExportParts, made: Date): PackageFile[] {
  const list = filmCues(film);
  const credited = p.shots.filter((s) => s.by);
  /* And whose recordings are heard in it (src/film-voices.ts): each once, where it is first heard, with its page and its terms. */
  const voices = p.shots.filter((s, k) => s.voice && p.shots.findIndex((x) => x.voice?.url === s.voice!.url) === k);
  const creditOf = new Map(credited.map((s) => [`${s.section}:${s.shot - 1}`, s.by!.replace(/^Credit: /, "")]));
  const claimOf = new Map(p.claims.map((c) => [`${c.ref.section}:${c.ref.i}`, c]));
  const stockOf = new Map(p.shots.filter((s) => s.stock).map((s) => [`${s.section}:${s.shot - 1}`, s.stock!]));
  /* A montage's pictures (src/film-montage.ts): each one copied from a stock library is listed, in the order it is cut to. */
  const montageOf = new Map(p.shots.filter((s) => s.montage?.cuts.some((c) => c.stock)).map((s) => [`${s.section}:${s.shot - 1}`, s.montage!.cuts]));
  const cutsCredit = (cuts: NonNullable<PlayShot["montage"]>["cuts"]) => cuts.filter((c) => c.stock).map((c) => `  \n  ${c.stock!.credit}: ${c.stock!.url}  \n  ${c.stock!.licence}`).join("");
  let lastAct = -1;
  const script = `# ${title}\n\n${claim && claim !== title ? `${claim}\n\n` : ""}${film.sections
    .map((s) => {
      const head = s.act !== lastAct;
      lastAct = s.act;
      return `${head ? `## Act ${s.act + 1}: ${film.acts[s.act]?.name ?? ""}\n\n` : ""}### ${s.n}. ${s.title}\n\n${s.blocks.map((b) => `${fmt(Math.floor(b.startS))}  ${scriptLine(b)}`).join("\n\n")}\n`;
    })
    .join("\n")}`;
  const tl = filmTimeline(title, film, { claims: p.wide.facts ? p.claims : [], credits: creditOf, voice: p.voice ?? new Map() });
  const voiced = film.sections.flatMap((s) => s.blocks).filter((b) => b.sound.mode === "vo" && b.sound.status === "rec").length;
  /* The generated pictures as the film plays them: the canvas's cue sheet, column for column. */
  const gen = p.shots.filter(isGenerated);
  const genOf = new Map(gen.map((s) => [`${s.section}:${s.shot - 1}`, s]));
  const files: PackageFile[] = [
    { name: "script.md", what: `The whole film as words: ${film.sections.length} ${film.sections.length === 1 ? "scene" : "scenes"}, every line with its time.`, data: script },
    /* The canvas's three, in its words (design/canvas/Studio.dc.html, the package). */
    { name: "edit.xml", what: `The edit for Premiere or Resolve: ${tl.shots} shots on the timeline, ${voiced ? "your voice under them" : "with no recorded voice under them yet"}, and ${tl.markerCount} markers carrying each shot’s source, label and line${p.wide.facts && p.claims.length ? ", and each claim’s receipt" : ""}.`, data: tl.xml },
    { name: "markers.edl", what: "The same markers for Resolve, which reads them from here: Timeline › Import › Timeline Markers from EDL.", data: tl.markers },
    { name: "edit-list.edl", what: "Every shot in order with its length and what it shows — opens in Resolve or Premiere.", data: tl.edl },
    { name: "captions.srt", what: `${list.length} captions, timed to the lines.`, data: srt(list) },
    {
      name: "credits.md",
      what: credited.length || voices.length ? `${[credited.length ? `${credited.length} ${credited.length === 1 ? "credit" : "credits"} for other people’s footage, in order` : "", voices.length ? `${voices.length} for ${voices.length === 1 ? "a recording" : "recordings"} heard in it` : ""].filter(Boolean).join(", and ")}.` : "Nothing from outside to credit.",
      data: `# Credits — ${title}\n\n${credited.length ? credited.map((s) => `- ${fmt(Math.floor(s.startS))} — ${s.by!.replace(/^Credit: /, "")}  \n  ${s.what}${s.montage ? cutsCredit(s.montage.cuts) : s.stock ? `  \n  ${s.stock.url}  \n  ${s.stock.licence}` : s.find ? `  \n  ${s.find.url}` : ""}`).join("\n") : voices.length ? "" : "Nothing in this film is someone else’s."}${voices.map((s) => `\n- ${fmt(Math.floor(s.startS))} — ${s.voice!.credit.replace(/^Credit: /, "")}  \n  ${s.voice!.url}  \n  ${s.voice!.licence}`).join("")}\n`,
    },
  ];
  if (p.youtube) files.push({ name: "youtube.txt", what: "For the description on YouTube: the chapters, and every source in the order it appears.", data: `${p.youtube}\n` });
  files.push({
    name: "cue-sheet.csv",
    what: gen.length ? `${gen.length} generated ${gen.length === 1 ? "picture" : "pictures"}: what, how and when.` : "Generated pictures — none in this film.",
    data: `${[["at", "length", "what", "made with", "label on screen"], ...gen.map((s) => [fmt(Math.floor(s.startS)), `${Number(s.dur.toFixed(1))}s`, s.what, madeWith(s.made, s), s.label])].map(csvRow).join("\n")}\n`,
  });
  if (p.wide.facts) {
    files.push({
      name: "receipts.md",
      what: `${p.claims.length} ${p.claims.length === 1 ? "claim" : "claims"}, each with what backs it — or that nothing does.`,
      data: `# Receipts — ${title}\n\nWhat each claim in the film stands on. ${claimStat(p.claims)}.\n\n${p.claims
        .map((c, i) => `## ${i + 1}. ${c.line}\n\n${fmt(Math.floor(c.startS))}, “${c.scene}”\n\n${c.receipt ? `“${c.receipt.says}”  \n${c.receipt.from ? `${c.receipt.from}  \n` : ""}${c.receipt.url ? `${c.receipt.url}  \n` : ""}${c.receipt.standing ? `${STANDING_SAYS[c.receipt.standing]}. ` : ""}${receiptSays(c.receipt)}` : "Nothing backs this."}\n`)
        .join("\n")}`,
    });
  }
  files.push({
    name: "manifest.json",
    what: "The provenance record: every shot, source, status and claim.",
    data: JSON.stringify(
      {
        title,
        length: fmt(Math.floor(film.totalS)),
        made: made.toISOString(),
        rendered: false,
        /* The track under the film, by the name of the file the person brought: whoever clears the film's rights has to know there is one. */
        ...(p.music ? { music: { file: p.music.name || "a track with no name", ...(p.music.durMs ? { length: fmt(Math.floor(p.music.durMs / 1000)) } : {}), from: "uploaded by the maker" } } : {}),
        shots: film.sections.flatMap((s) =>
          s.blocks.map((b, i) => {
            const k = `${s.id}:${i}`, c = claimOf.get(k);
            return {
              at: fmt(Math.floor(b.startS)),
              seconds: b.dur,
              section: s.title,
              picture: b.picture.what,
              kind: b.picture.kind,
              status: b.picture.status,
              sound: b.sound.mode,
              line: b.sound.text,
              voice: b.sound.mode === "vo" ? (b.sound.status === "rec" ? "recorded" : "not recorded") : null,
              credit: creditOf.get(k) ?? null,
              /* A still copied from a stock library: where it came from and the terms it is used under, for whoever clears the film. */
              ...(montageOf.get(k) ? { copiedFrom: montageOf.get(k)!.filter((c) => c.stock).map((c) => ({ credit: c.stock!.credit, page: c.stock!.url, terms: c.stock!.licence })) } : stockOf.get(k) ? { copiedFrom: { page: stockOf.get(k)!.url, terms: stockOf.get(k)!.licence } } : {}),
              /* A generated picture: that it is one, what made it, and the label it plays under. */
              generated: genOf.has(k) ? { madeWith: madeWith(genOf.get(k)!.made, genOf.get(k)!), label: genOf.get(k)!.label } : null,
              claim: c ? (c.receipt ? { backed: true, says: c.receipt.says, from: c.receipt.from, url: c.receipt.url || null, standing: c.receipt.standing ?? null, checkedBy: c.receipt.find ? "Scout" : "nobody here" } : { backed: false }) : null,
            };
          }),
        ),
      },
      null,
      2,
    ),
  });
  files.push({
    name: "README.txt",
    what: "What each file is.",
    data: `${title} — the package\n\n${files.map((f) => `${f.name}  —  ${f.what}`).join("\n")}\n\nOpening it in your editor\n\nPremiere Pro: File › Import, and choose edit.xml. The markers come with it.\nDaVinci Resolve: File › Import › Timeline, and choose edit.xml. Then Timeline › Import › Timeline Markers from EDL, and choose markers.edl.\n\nThe shots arrive offline. Each is named for its place in the film and what it shows, in a folder for its kind (yours, found, drawn), so you can relink them as they’re made. The marker on each shot says where it came from and what it needs. Someone else’s footage is linked, never downloaded: its marker says where it is.\n\nThe film itself is not in here: it renders on its own, from the export page, and downloads from there. These are the words, the records and the timeline that go with it.\n`,
  });
  return files;
}

// ── one .zip ─────────────────────────────────────────────────────────────

let CRC: Uint32Array | null = null;
export function crc32(b: Uint8Array): number {
  if (!CRC) {
    CRC = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** A stored (uncompressed) zip, as the canvas makes it: small, dependable, opens everywhere. */
export function zip(files: Array<{ name: string; data: string }>): Uint8Array {
  const enc = new TextEncoder();
  const u16 = (n: number) => [n & 255, (n >>> 8) & 255], u32 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
  const parts: number[][] = [], central: number[][] = [];
  let off = 0;
  for (const f of files) {
    const name = [...enc.encode(f.name)], data = enc.encode(f.data), crc = crc32(data);
    /* 0x0800: the name is UTF-8. */
    const local = [0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...name];
    central.push([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off), ...name]);
    parts.push(local, [...data]);
    off += local.length + data.length;
  }
  const cd = central.flat();
  const end = [0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(cd.length), ...u32(off), ...u16(0)];
  return Uint8Array.from([...parts.flat(), ...cd, ...end]);
}

/** "NASA as a medium" → "nasa-as-a-medium" */
export const slug = (t: string): string => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "film";
