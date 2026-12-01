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
 * WHAT IS NOT: the film as a video. Nothing here renders it yet, and the
 * page says so in its first line; nor the canvas's timeline files (edit.xml,
 * the EDLs), which describe media files a film made of drawings and links
 * does not have to hand over.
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

import type { ComputedFilm } from "./film-plan.ts";
import { pictureNeed, type BlockRef } from "./film-needs.ts";
import { claimStat, receiptSays, type Claim } from "./film-claims.ts";
import type { PlayShot } from "./film-player.ts";
import type { Wide } from "./film-wide.ts";
import { scriptLine } from "./film-todo.ts";
import { fmt } from "./rules.ts";

// ── captions ─────────────────────────────────────────────────────────────

export interface Cue { a: number; b: number; text: string }

/** One line as captions between `a` and `b` seconds: split at sentence ends, then at 42 characters, timed by share of the characters. */
export function cues(text: string, a: number, b: number): Cue[] {
  const sents = String(text).replace(/\s+/g, " ").trim().split(/(?<=[.?!…])\s+/), chunks: string[] = [];
  for (const s of sents) {
    let cur = "";
    for (const x of s.split(" ")) {
      if (`${cur} ${x}`.trim().length > 42 && cur) { chunks.push(cur.trim()); cur = x; }
      else cur = `${cur} ${x}`.trim();
    }
    if (cur) chunks.push(cur);
  }
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1;
  let t = a;
  return chunks.map((c) => { const d = ((b - a) * c.length) / total, cue = { a: t, b: t + d, text: c }; t += d; return cue; });
}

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
  return film.sections.flatMap((s) => s.blocks.flatMap((b) => (b.sound.mode === "vo" ? cues(b.sound.text, b.startS, b.endS) : [])));
}

// ── before it goes out ───────────────────────────────────────────────────

export interface Check {
  name: string;
  state: "ok" | "look" | "stop";
  line: string;
  /** The fix that matters first: what to press, and which shot it is about. */
  fix: { label: string; to: "shot" | "booth" | "claim" | "rules"; ref?: BlockRef } | null;
}

export interface ExportParts {
  claims: Claim[];
  wide: Wide;
  /** The player's shots with credits on the picture, whatever the rule says: who each found shot is credited to. */
  shots: PlayShot[];
}

const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);

export function filmChecks(film: ComputedFilm, p: ExportParts): Check[] {
  const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i } })));
  const ghosts = all.filter((x) => pictureNeed(x.b) !== "done");
  const vo = all.filter((x) => x.b.sound.mode === "vo");
  const unrec = vo.filter((x) => x.b.sound.status !== "rec");
  const unsrc = p.claims.filter((c) => !c.receipt);
  const found = p.shots.filter((s) => s.credit);
  const out: Check[] = [
    {
      name: "Pictures",
      state: ghosts.length ? "look" : "ok",
      line: ghosts.length ? `${ghosts.length} of ${all.length} shots are still placeholders. They go out labelled, so nobody mistakes them for the finished film.` : "Every shot has its picture.",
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
      ? `${found.length} ${found.length === 1 ? "shot is" : "shots are"} someone else’s — ${p.wide.credits ? "each credited on screen" : "credited together at the end"}. They’re linked, never downloaded.`
      : "Nothing in it is someone else’s.",
    fix: found.length ? { label: p.wide.credits ? "Credit them at the end instead" : "Credit each on screen", to: "rules" } : null,
  });
  out.push({ name: "Captions", state: "ok", line: "A subtitle file goes with it, timed to your lines.", fix: null });
  return out;
}

// ── the package ──────────────────────────────────────────────────────────

export interface PackageFile { name: string; what: string; data: string }

export function filmPackage(title: string, claim: string, film: ComputedFilm, p: ExportParts, made: Date): PackageFile[] {
  const list = filmCues(film);
  const credited = p.shots.filter((s) => s.credit);
  const creditOf = new Map(credited.map((s) => [`${s.section}:${s.shot - 1}`, s.credit!.replace(/^Credit: /, "")]));
  const claimOf = new Map(p.claims.map((c) => [`${c.ref.section}:${c.ref.i}`, c]));
  let lastAct = -1;
  const script = `# ${title}\n\n${claim && claim !== title ? `${claim}\n\n` : ""}${film.sections
    .map((s) => {
      const head = s.act !== lastAct;
      lastAct = s.act;
      return `${head ? `## Act ${s.act + 1}: ${film.acts[s.act]?.name ?? ""}\n\n` : ""}### ${s.n}. ${s.title}\n\n${s.blocks.map((b) => `${fmt(Math.floor(b.startS))}  ${scriptLine(b)}`).join("\n\n")}\n`;
    })
    .join("\n")}`;
  const files: PackageFile[] = [
    { name: "script.md", what: `The whole film as words: ${film.sections.length} ${film.sections.length === 1 ? "scene" : "scenes"}, every line with its time.`, data: script },
    { name: "captions.srt", what: `${list.length} captions, timed to the lines.`, data: srt(list) },
    {
      name: "credits.md",
      what: credited.length ? `${credited.length} ${credited.length === 1 ? "credit" : "credits"} for other people’s footage, in order.` : "Nothing from outside to credit.",
      data: `# Credits — ${title}\n\n${credited.length ? credited.map((s) => `- ${fmt(Math.floor(s.startS))} — ${s.credit!.replace(/^Credit: /, "")}  \n  ${s.what}${s.find ? `  \n  ${s.find.url}` : ""}`).join("\n") : "Nothing in this film is someone else’s."}\n`,
    },
  ];
  if (p.wide.facts) {
    files.push({
      name: "receipts.md",
      what: `${p.claims.length} ${p.claims.length === 1 ? "claim" : "claims"}, each with what backs it — or that nothing does.`,
      data: `# Receipts — ${title}\n\nWhat each claim in the film stands on. ${claimStat(p.claims)}.\n\n${p.claims
        .map((c, i) => `## ${i + 1}. ${c.line}\n\n${fmt(Math.floor(c.startS))}, “${c.scene}”\n\n${c.receipt ? `“${c.receipt.says}”  \n${c.receipt.from ? `${c.receipt.from}  \n` : ""}${c.receipt.url}  \n${receiptSays(c.receipt)}` : "Nothing backs this."}\n`)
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
              claim: c ? (c.receipt ? { backed: true, says: c.receipt.says, from: c.receipt.from, url: c.receipt.url, checkedBy: c.receipt.find ? "Scout" : "nobody here" } : { backed: false }) : null,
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
    data: `${title} — the package\n\n${files.map((f) => `${f.name}  —  ${f.what}`).join("\n")}\n\nThe film itself is not in here: it isn't rendered yet. These are the words and the records that go with it.\n`,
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
