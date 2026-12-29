/**
 * THE EDGES OF A SHOT, PULLED BY HAND ON THE TIMELINE (decision 147; the
 * fourth of the improvements the owner agreed to, 28 Dec 2026: "grab the edges
 * on the timeline by hand").
 *
 * The timeline was to look at: nothing was placed on it by hand. What a person
 * pulls here is still never a place on a line of time. Each edge is something
 * the film's script already says, and pulling it says it differently:
 *
 *   the end     of a card or a clip nobody talks over: how long it is on, or
 *               where in its video it stops. Of somebody heard: their last
 *               word, and past it, how long the film stays on them. Of a line
 *               of the narrator's: how long its picture stays after it, since
 *               a line takes as long as it takes to say;
 *   the start   of a clip: where in its video it comes in. Of somebody heard
 *               on their words: which word they start on;
 *   a join      between two clips under one line: which word it is cut to on;
 *   the clip    itself, slid: another part of the video for the same time.
 *
 * So the film is made again from its script, as it is after any other edit
 * (invariant 1), a length is the person's and never a model's (invariant 2),
 * and one press puts it back. What an edge can't do, it stops at, and why is
 * said (`stop`).
 *
 * PURE. `gripsOf` is what can be pulled on each shot, for the page; `pulled`
 * is a shot's part of the script with one of them pulled.
 */
import { LINGER_LEAST_S, LINGER_MOST_S } from "./film-plan.ts";
import { tenths } from "./film-cues.ts";
import { ANY, quoteWords } from "./clip-words.ts";
import { placeOf, whenSaid } from "./film-over.ts";
import type { PlayShot } from "./film-player.ts";

/** The least room a second gets on the strip: a longer film scrolls sideways rather than squeeze. */
export const PX_PER_S = 6;
/** The least a shot is on for once it is pulled in. */
export const EDGE_LEAST_S = 0.5;
/** The longest a card is pulled out to. */
export const CARD_MOST_S = 60;

/** A word of a line: when it is said, in seconds into the shot, and the words that tell it from any other in the line. */
export type WordAt = [at: number, phrase: string];
export interface Grip {
  /** The shot, as "section:i", when it starts, and how long it is on for. */
  at: string; s: number; d: number;
  /** Its end: from `least` to `most` seconds long. `by` is what pulling it changes. `len` is how long the shot is before any quiet after it. */
  end?: { by: "secs" | "part" | "words"; len: number; least: number; most: number; /** Past `len`, the film stays on it. */ holds?: true };
  /** Its start: this many seconds earlier, and later. Where it is on somebody's words it comes in on one of them. */
  start?: { by: "part" | "words"; back: number; on: number };
  /** The file it plays, and where in it, for the page to show the frame an edge is on. */
  file?: { src: string; from: number };
  /** The words it can start or stop on. */
  words?: WordAt[];
  /** When each clip under the line comes in, from the second. */
  joins?: number[];
  /** Each clip that can be slid: which it is, where in its file it plays from, and how much of the file there is either side. */
  slides?: Array<{ k: number; src: string; from: number; back: number; on: number }>;
}

const r1 = (n: number): number => Math.round(n * 10) / 10, r2 = (n: number): number => Math.round(n * 100) / 100;
const head = (line: string): string => /^\[\s*([a-z ]+?)\s*[:\]]/i.exec(line)?.[1].toLowerCase() ?? "";
const TIME = /^(\d{1,3}(?::\d{1,2}){1,2}(?:\.\d{1,2})?)(?:-(\d{1,3}(?::\d{1,2}){1,2}(?:\.\d{1,2})?))?$/, SECS = /^(\d{1,3}) seconds?$/, HOLD = /^hold(?: [\d.]+)?$/i, ON = /^on "[^"]*"$/i;
const clock = (t: string): number => t.split(":").reduce((n, p) => n * 60 + Number(p), 0);
/** A cue's pieces, between its bars. */
export const pieces = (line: string): string[] => line.replace(/^\[[^:]*:\s*/, "").replace(/\s*\]$/, "").split(/\s*\|\s*/);
export const cue = (line: string, of: string[]): string => `${/^\[[^:]*:/.exec(line)![0]} ${of.join(" | ")}]`;
/** The lines of a shot's part that are its clips, in the order they play. */
const clipsIn = (L: string[]): number[] => L.flatMap((l, i) => (/^(?:clip|quiet|photo|video|then)$/.test(head(l)) && /\bhttps?:\/\//.test(l) ? [i] : []));
export const partOf = (line: string): { from: number; till: number | null } | null => { const t = pieces(line).map((p) => TIME.exec(p)).find(Boolean); return t ? { from: clock(t[1]), till: t[2] ? clock(t[2]) : null } : null; };
/** The cue with its clip playing another part of its video. */
const withPart = (line: string, from: number, till: number | null): string => {
  const P = pieces(line), i = P.findIndex((p) => TIME.test(p)), t = `${tenths(r2(Math.max(0, from)))}${till === null ? "" : `-${tenths(r2(till))}`}`;
  if (i >= 0) P[i] = t; else P.splice(P.findIndex((p) => /^https?:/.test(p)) + 1, 0, t);
  return cue(line, P);
};
/** What somebody in a clip says, or the narrator does: the part's first line that isn't a cue. */
const saidIn = (L: string[]): string => L.find((l) => l.trim() && !l.startsWith("[")) ?? "";
const bare = (t: string): string => t.replace(/^["“”]+|["“”]+$/g, "");

/** The words of a line that can be named: each with as many after it as tell it from the same word earlier in the line, and which of the line's words it is. */
export function wordsOf(line: string): Array<{ i: number; phrase: string }> {
  const W = bare(line).split(/\s+/).filter(Boolean), out: Array<{ i: number; phrase: string }> = [];
  let n = 0;
  W.forEach((w, i) => {
    const here = n, mine = quoteWords(w);
    n += mine.length;
    if (!mine.length || mine[0] === ANY || !/^[\p{L}\p{N}]/u.test(w)) return;
    for (let k = 1; k <= 6 && i + k <= W.length; k++) {
      const phrase = W.slice(i, i + k).join(" ").replace(/["“”[\]|]/g, "").replace(/[.,;:!?…—–-]+$/, "");
      if (placeOf(line, phrase) === here) { out.push({ i, phrase }); return; }
    }
  });
  return out;
}

/** What the page has of a shot: its part of the script, and how it plays. */
export interface EdgeShot { part: string; play: PlayShot; /** How long it is without the quiet after it. */ dur: number; /** The file each of its clips plays from, in the order they play: where in it the part the script gives starts, how much later than that it comes in (on a word), and how long the file is. Null for one that isn't in. */ files: Array<{ src: string; from: number; lead?: number; durS: number | null } | null>; /** When each word of what somebody in it says is heard, in seconds into the shot, where that is known (src/clip-words.ts). */ heard?: ReadonlyArray<number | null> | null; /** The same for a line that is recorded (src/film-takes.ts, sayAt). */ sayAt?: ((share: number) => number) | null }

/** What can be pulled on a shot. Null when nothing can. */
export function gripOf(x: EdgeShot): Grip | null {
  const { part, play: p } = x, L = part.split("\n"), mode = p.sound.mode, at = `${p.section}:${p.shot - 1}`, clips = clipsIn(L), said = saidIn(L), d = r2(p.dur);
  /* A clip that borrows from the one before it, or answers it, is timed to the words there. */
  if (L.some((l) => /^(?:freeze|run it back|cut in|post)$/.test(head(l))) || p.scene || p.look === "credits") return null;
  const g: Grip = { at, s: r2(p.startS), d }, one = clips.length === 1 && p.clip && p.look === "clip" ? x.files[0] ?? null : null, told = clips.length ? partOf(L[clips[0]]) : null, room = one?.durS ? Math.max(0, one.durS - one.from) : null;
  const holds = { by: "words" as const, len: r2(Math.min(x.dur, d)), least: r2(Math.min(x.dur, d)), most: r2(Math.min(x.dur, d) + LINGER_MOST_S), holds: true as const };
  if (mode === "sync") {
    if (!one || !told) return null;
    const line = quoteWords(said), words = x.heard && x.heard.length === line.length ? wordsOf(said).flatMap((w): WordAt[] => { const i = placeOf(said, w.phrase), t = i === null ? null : x.heard![i]; return t === null ? [] : [[r2(Math.max(0, t)), w.phrase]]; }) : [];
    if (words.length > 1) { g.words = words; g.end = { ...holds, least: words[1][0] }; g.start = { by: "words", back: 0, on: words.at(-1)![0] }; }
    else if (told.till !== null) { const len = told.till - told.from; g.end = { by: "part", len: r2(len), least: EDGE_LEAST_S, most: r2(room ?? len) }; g.start = { by: "part", back: r2(Math.min(told.from, one.from)), on: r2(len - EDGE_LEAST_S) }; }
  } else if (said) {
    if (clips.length && (one || p.montage)) g.end = holds;
    const cuts = p.montage?.cuts ?? [];
    if (clips.length > 1 && cuts.length === clips.length && !p.montage!.together && mode === "vo") {
      g.joins = p.montage!.edges ?? cuts.map((_, k) => r2((k * d) / cuts.length));
      const secs = Math.min(x.dur, d);
      g.words = wordsOf(said).flatMap((w): WordAt[] => { const t = whenSaid(said, w.phrase, secs, null, x.sayAt); return t === null ? [] : [[r2(t), w.phrase]]; });
    }
  } else {
    const secs = L.some((l) => pieces(l).some((q) => SECS.test(q)));
    if (one && told && told.till !== null && !secs) { const len = told.till - told.from; g.end = { by: "part", len: r2(len), least: EDGE_LEAST_S, most: r2(Math.max(len, room ?? len)) }; g.start = { by: "part", back: r2(Math.min(told.from, one.from)), on: r2(len - EDGE_LEAST_S) }; }
    else if (!clips.length || one) g.end = { by: "secs", len: Math.round(x.dur), least: 1, most: one && room !== null ? Math.max(Math.round(x.dur), Math.min(CARD_MOST_S, Math.floor(room))) : CARD_MOST_S };
  }
  if (mode !== "sync") {
    /* How long each is on, so what is left of its file after it is known. */
    const starts = one || !p.montage || p.montage.together ? null : p.montage.edges ?? clips.map((_, k) => (k * d) / clips.length);
    const slides = clips.flatMap((l, k) => {
      const c = x.files[k], t = partOf(L[l]), len = starts ? (starts[k + 1] ?? d) - starts[k] : d;
      return c && c.src && t && c.durS && (one || p.montage) ? [{ k, src: c.src, from: r2(c.from), back: r2(Math.min(t.from, c.from)), on: r2(Math.max(0, c.durS - c.from - len)) }] : [];
    }).filter((s) => s.back + s.on >= 0.2);
    if (slides.length) g.slides = slides;
  }
  /* One that starts on the best of a face is put there by that: pulled by hand it would go straight back. */
  if (/\|\s*best (?:face|frame|moment)\b/i.test(x.part)) { delete g.start; delete g.slides; }
  if (one?.src && told) g.file = { src: one.src, from: r2(one.from) };
  return g.end || g.start || g.joins || g.slides ? g : null;
}

/** One edge, pulled: the end to so many seconds long, the start by so many seconds later (or earlier, below nothing), a join to a word (or to nowhere: where a phrase starts), a clip by so many seconds of its video. */
export type Pull = { edge: "end"; to: number } | { edge: "start"; by: number } | { edge: "join"; k: number; on: string | null } | { edge: "slide"; k: number; by: number };
export function readPull(v: unknown): Pull | null {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>, n = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 7200, k = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < 8;
  if (o.edge === "end" && n(o.to)) return { edge: "end", to: o.to };
  if (o.edge === "start" && n(o.by)) return { edge: "start", by: o.by };
  if (o.edge === "join" && k(o.k) && o.k > 0 && (o.on === null || (typeof o.on === "string" && o.on.length <= 80))) return { edge: "join", k: o.k, on: o.on };
  if (o.edge === "slide" && k(o.k) && n(o.by)) return { edge: "slide", k: o.k, by: o.by };
  return null;
}

const near = (words: WordAt[], t: number): number => words.reduce((best, w, i) => (Math.abs(w[0] - t) < Math.abs(words[best][0] - t) ? i : best), 0);
const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));
/** With what lands on a word that is no longer said taken off with it, as a line put another way has it (src/film-edit.ts). */
const still = (L: string[], line: string): string[] => L.filter((l) => { const on = head(l) === "closer" ? pieces(l)[0] : /^(?:on screen|circle|arrow)$/.test(head(l)) ? /\bon "([^"]+)"/.exec(l)?.[1] : undefined; return on === undefined || placeOf(line, bare(on)) !== null; });

/** A shot's part of the script with that edge pulled, or null when that is where it was, or it can't be. */
export function pulled(x: EdgeShot, pull: Pull): string | null {
  const g = gripOf(x), L = x.part.split("\n"), clips = clipsIn(L);
  if (!g) return null;
  const put = (): string | null => { const out = L.join("\n"); return out === x.part ? null : out; };
  if (pull.edge === "join") {
    const l = clips[pull.k];
    if (!g.joins || l === undefined || (pull.on !== null && placeOf(saidIn(L), pull.on) === null)) return null;
    L[l] = cue(L[l], [...pieces(L[l]).filter((p) => !ON.test(p)), ...(pull.on === null ? [] : [`on "${pull.on}"`])]);
    return put();
  }
  if (pull.edge === "slide") {
    const s = g.slides?.find((c) => c.k === pull.k), l = clips[pull.k], t = l === undefined ? null : partOf(L[l]), by = s ? r1(clamp(pull.by, -s.back, s.on)) : 0;
    if (!t || !by) return null;
    L[l] = withPart(L[l], t.from + by, t.till === null ? null : t.till + by);
    return put();
  }
  /* Somebody heard, on their words: what is kept of what they say. */
  const trim = (from: number, to: number): string | null => {
    const line = saidIn(L), W = bare(line).split(/\s+/).filter(Boolean), i = L.indexOf(line), at = wordsOf(line), a = from === 0 ? 0 : at.find((w) => w.phrase === g.words![from][1])!.i, b = to >= g.words!.length ? W.length : at.find((w) => w.phrase === g.words![to][1])!.i;
    if (b <= a || (a === 0 && b === W.length)) return null;
    const kept = W.slice(a, b).join(" "), l = clips[0], t = partOf(L[l])!;
    L[i] = `"${kept}"`;
    /* The stretch goes with them, so nothing else is heard while the words are being found again. */
    const on = t.from + (x.files[0]!.lead ?? 0), start = a ? on + g.words![from][0] - 0.05 : t.from;
    L[l] = withPart(L[l], start, b === W.length ? t.till : on + g.words![to][0]);
    return still(L, kept).join("\n");
  };
  if (pull.edge === "start") {
    if (!g.start) return null;
    if (g.start.by === "words") return trim(near(g.words!, pull.by), Infinity);
    const by = r1(clamp(pull.by, -g.start.back, g.start.on)), t = partOf(L[clips[0]])!;
    if (!by) return null;
    L[clips[0]] = withPart(L[clips[0]], t.from + by, t.till);
    return put();
  }
  if (!g.end) return null;
  const to = clamp(pull.to, g.end.least, g.end.most);
  if (g.end.by === "secs") {
    const i = L.findIndex((l) => /^(?:quiet|title|card|draw|clip|photo)$/.test(head(l))), n = Math.round(to);
    if (i < 0 || n === g.end.len) return null;
    L[i] = cue(L[i], [...pieces(L[i]).filter((p) => !SECS.test(p)), `${n} second${n === 1 ? "" : "s"}`]);
    return put();
  }
  if (g.end.by === "part") {
    const t = partOf(L[clips[0]])!, till = r1(to) === r1(g.end.len) ? t.till! : t.from + r1(to);
    L[clips[0]] = withPart(L[clips[0]], t.from, till);
    return put();
  }
  /* A line, or somebody on their words. Short of the last one, words go; past it, the film stays. */
  if (g.words && x.play.sound.mode === "sync" && to < g.end.len - 0.15) { const k = near(g.words, to); if (k > 0) return trim(0, k); }
  const l = clips[0], extra = r1(to - g.end.len), rest = pieces(L[l]).filter((p) => !HOLD.test(p));
  L[l] = cue(L[l], [...rest, ...(extra >= LINGER_LEAST_S ? [`hold ${extra}`] : [])]);
  return put();
}
