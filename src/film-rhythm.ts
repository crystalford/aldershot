/**
 * CUT IT LIKE THIS ONE (decision 146): how another video is cut, measured, and
 * what of that this film can take on.
 *
 * WHAT IS MEASURED. When each cut is, and when nobody is making a sound
 * (container/render.mjs, /rhythm). Two things come of it: how long a picture
 * stays, and how long the quiet is between one thing said and the next. Its
 * pictures aren't kept, and nothing here knows what it is about.
 *
 * WHAT IS TAKEN ON, all of it moves the film already has:
 *
 *   the room   how long the picture stays after a line (src/film-pace.ts):
 *              tight, usual or loose, a rule of the film's;
 *   a quiet    shot that is on far longer than theirs are, brought down to
 *   shot       the longest theirs usually are;
 *   a long     line over one clip jumps in on a word where a phrase starts,
 *   line       and no two of those come close together.
 *
 * WHAT ISN'T, AND IS SAID: a cut needs something to cut to. A line that is
 * still one picture for far longer than theirs is named, for another clip.
 *
 * Seconds are said, since they are what somebody would count. No likeness is
 * scored (invariant 3), and every length is worked out here (invariant 2).
 */
import { editShots, quoted, type Edit } from "./film-edit.ts";
import type { WatchFilm } from "./film-watch.ts";
import { CLOSER_APART_S } from "./film-picture-lints.ts";
import { ROOM_SAYS, type Room } from "./film-pace.ts";

/** What the machine answers, read closed. */
export interface Heard { seconds: number; shots: Array<[number, number]>; pauses: Array<[number, number]> | null }
export function readHeard(raw: unknown): Heard | null {
  const o = raw as { v?: unknown; seconds?: unknown; shots?: unknown; pauses?: unknown } | null, num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
  const spans = (v: unknown): Array<[number, number]> | null => (Array.isArray(v) && v.every((x) => Array.isArray(x) && x.length === 2 && num(x[0]) && num(x[1]) && x[1] >= x[0]) ? (v as Array<[number, number]>) : null);
  const shots = spans(o?.shots);
  if (o?.v !== 1 || !num(o.seconds) || !shots) return null;
  return { seconds: o.seconds, shots, pauses: o.pauses === null ? null : spans(o.pauses) };
}

/** A video's rhythm: what is kept of it. */
export interface Rhythm { /** How much of it was gone through. */ seconds: number; shots: number; /** How long a picture stays: the usual, and the short and long ends of the usual. */ shotS: number; shortS: number; longS: number; /** The same for its first half minute, where there were enough to say. */ openS: number | null; /** How long the quiet after something is said usually is. Null when there is sound all the way through it. */ quietS: number | null; /** Its first minute, a length for each picture, to be drawn beside this film's. */ first: number[] }

const r1 = (n: number): number => Math.round(n * 10) / 10;
const at = (sorted: number[], share: number): number => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(share * (sorted.length - 1))))];
const up = (a: number[]): number[] => [...a].sort((x, y) => x - y);
/** Cuts to say anything from; the first half minute, and the fewest in it; pauses to a minute under which there is a bed of sound over them. */
export const SHOTS_LEAST = 6, OPEN_S = 30, OPEN_LEAST = 5, PAUSES_A_MIN = 3;

/** The first minute of them, the last cut where the minute is. */
export const DRAWN_S = 60;
export function minute(lens: number[]): number[] {
  const out: number[] = [];
  let left = DRAWN_S;
  for (const s of lens) { if (left <= 0.05) break; out.push(r1(Math.min(s, left))); left -= s; }
  return out;
}

/** Null when it is hardly cut at all: one picture for ten minutes has no rhythm to take. */
export function rhythmOf(h: Heard): Rhythm | null {
  if (h.shots.length < SHOTS_LEAST) return null;
  const lens = up(h.shots.map(([a, b]) => b - a)), open = up(h.shots.filter(([a]) => a < OPEN_S).map(([a, b]) => b - a));
  /* A long silence is a stop and not the gap between two sentences. */
  const gaps = up((h.pauses ?? []).map(([a, b]) => b - a).filter((s) => s <= 2.5)), few = !h.pauses || gaps.length < (h.seconds / 60) * PAUSES_A_MIN;
  return { seconds: Math.round(h.seconds), shots: h.shots.length, shotS: r1(at(lens, 0.5)), shortS: r1(at(lens, 0.2)), longS: r1(at(lens, 0.8)), openS: open.length >= OPEN_LEAST ? r1(at(open, 0.5)) : null, quietS: few ? null : Math.round(at(gaps, 0.5) * 100) / 100, first: minute(h.shots.map(([a, b]) => b - a)) };
}

/** How long each picture of a film is on: a line over several clips is several, one with a jump in is two. */
function pictures(film: WatchFilm): Array<{ n: number; each: number; pics: number }> {
  return editShots(film).map((s) => {
    const beside = s.cues.some((c) => /\bside by side\b/i.test(c)), pics = (beside ? 1 : Math.max(1, s.clips)) + s.cues.filter((c) => /^\[\s*closer\b/i.test(c)).length;
    return { n: s.n, each: s.secs / pics, pics };
  });
}
/** This film's own, to say beside theirs. */
export function ownRhythm(film: WatchFilm): { shotS: number; openS: number | null; pictures: number; first: number[] } {
  const all = pictures(film).flatMap((p) => Array.from({ length: p.pics }, () => p.each));
  let t = 0;
  const open = all.filter((s) => { const on = t < OPEN_S; t += s; return on; });
  return { shotS: all.length ? r1(at(up(all), 0.5)) : 0, openS: open.length >= OPEN_LEAST ? r1(at(up(open), 0.5)) : null, pictures: all.length, first: minute(all) };
}

/** The usual room this film leaves after a line, in seconds, to hold theirs against. */
const USUAL_QUIET_S = 0.4;
export function roomFor(r: Rhythm): Room | null {
  if (r.quietS === null) return null;
  return r.quietS < USUAL_QUIET_S * 0.65 ? "tight" : r.quietS > USUAL_QUIET_S * 1.75 ? "loose" : "usual";
}

/** A picture is on for far longer than theirs from here. */
export const farOver = (r: Rhythm): number => Math.max(3.5, r.longS * 1.35);
const TURN = /^(?:but|and|so|because|while|when|where|until|unless|then|or|if|as|for|with|from)$/i;
/** Words nobody leans on. */
const SMALL = /^(?:the|this|that|these|those|him|her|his|hers|its|they|them|their|she|you|your|our|had|has|have|was|were|been|being|are|did|does|not|could|would|should|will|into|onto|over|than|about|very|just|too|also|who|whom|which|what)$/i;
/** The word a long line jumps in on: where a phrase starts, nearest the middle, and one that is in the line once. */
export function phraseWord(line: string): string | null {
  const ws = line.replace(/["“”]/g, "").split(/\s+/).filter(Boolean), bare = (w: string): string => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""), low = ws.map((w) => bare(w).toLowerCase());
  let best: { w: string; cost: number } | null = null;
  for (let i = 2; i < ws.length - 1; i++) {
    const w = bare(ws[i]);
    /* The word after a small one that turns the sentence, which is the one that is heard. */
    const starts = /[,.;:!?…—–]["”’')]*$/.test(ws[i - 1]) ? 0 : TURN.test(low[i - 1]) ? 0.1 : 0.45;
    if (w.length < 3 || TURN.test(w) || SMALL.test(w) || low.filter((x) => x === low[i]).length > 1) continue;
    const cost = Math.abs((i + 0.5) / ws.length - 0.5) + starts;
    if (!best || cost < best.cost) best = { w, cost };
  }
  return best?.w ?? null;
}

export interface Taken { /** The room after a line, where theirs is different from this film's. */ room: Room | null; edits: Edit[]; /** Still one picture for far longer than theirs, with nothing here to cut to. */ stays: Array<{ n: number; words: string; secs: number }> }
/** What this film would take on. */
export function takeOn(film: WatchFilm, r: Rhythm, now: Room = "usual"): Taken {
  const shots = editShots(film), pics = pictures(film), over = farOver(r), room = roomFor(r), edits: Edit[] = [], stays: Taken["stays"] = [];
  let t = 0, last = -Infinity;
  for (const [i, s] of shots.entries()) {
    const p = pics[i], startS = t, effect = s.cues.some((c) => /^\[\s*(?:closer|freeze|circle|arrow|stutter|on screen|run it back)\b/i.test(c)) || s.cues.some((c) => /\|\s*(?:freeze|hold|side by side)\b/i.test(c));
    t += s.secs;
    if (s.cues.some((c) => /^\[\s*closer\b/i.test(c))) last = startS;
    if (p.each <= over) continue;
    const because = `On for ${Math.round(p.each)} seconds. A picture in theirs is usually on for ${r.shotS}.`;
    if (!s.words) {
      if (s.cues.some((c) => /^\[\s*title\b/i.test(c))) continue;
      edits.push({ shot: s.n, do: "shorter", text: String(Math.max(1, Math.round(r.longS))), because });
      continue;
    }
    const word = s.clips === 1 && !effect && startS - last >= CLOSER_APART_S ? phraseWord(s.words) : null;
    if (word) { edits.push({ shot: s.n, do: "closer", on: word, because }); last = startS; }
    /* Cut in two by the jump, or left as it is: still far over is still named. */
    if ((word ? p.each / 2 : p.each) > over) stays.push({ n: s.n, words: s.words, secs: Math.round(s.secs) });
  }
  return { room: room && room !== now ? room : null, edits, stays };
}

const sec = (n: number): string => `${n} second${n === 1 ? "" : "s"}`;
/** Theirs beside this film's, a line each. */
export function besides(r: Rhythm, film: WatchFilm): Array<{ what: string; theirs: string; yours: string }> {
  const mine = ownRhythm(film);
  return [
    { what: "A picture is usually on for", theirs: sec(r.shotS), yours: sec(mine.shotS) },
    ...(r.openS !== null && mine.openS !== null ? [{ what: "In the first half minute", theirs: sec(r.openS), yours: sec(mine.openS) }] : []),
  ];
}
/** What pressing it would do, in sentences. */
export function takenSays(t: Taken): string[] {
  const short = t.edits.filter((e) => e.do === "shorter").length, close = t.edits.filter((e) => e.do === "closer").length, n = (k: number, one: string, many: string): string => `${k} ${k === 1 ? one : many}`;
  return [
    ...(t.room ? [`${ROOM_SAYS[t.room]}, across the video.`] : []),
    ...(close ? [`${n(close, "long line jumps", "long lines jump")} in on a word part of the way through.`] : []),
    ...(short ? [`${n(short, "quiet shot is", "quiet shots are")} cut shorter.`] : []),
  ];
}
export const staysSays = (s: { words: string; secs: number }): string => `${quoted(s.words)} is one picture for ${s.secs} seconds.`;
