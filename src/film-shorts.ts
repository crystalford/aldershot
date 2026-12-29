/**
 * SHORTS OUT OF A LONG FILM (decision 175).
 *
 * The owner, 29 Dec 2026: "Shorts out of a long film: suggest the strongest
 * exchanges, and make vertical versions of the ones I pick".
 *
 * WHAT IS SUGGESTED. An exchange: somebody in a clip says something, and it is
 * answered, or a line sets them up and they say it. Every run of shots in a
 * section that has one, is between a quarter of a minute and a minute, opens
 * on words that need nothing before them and ends where a sentence does, is
 * looked at, and the best of those that don't overlap are offered. The words
 * are judged by the rules a cut's shorts already are (src/shorts.ts): Strong,
 * Worth a look or Long shot, and the reason. No score is shown and nobody
 * claims to know what will travel.
 *
 * WHAT A VERTICAL ONE IS. The film's own shots as they are in the film, made
 * by the same encoder from the same plan (src/film-render.ts), and then stood
 * up (container/tall.mjs): somebody in a clip fills the frame, followed; and
 * everything with words, a drawing or a mark on it is whole, on its own
 * picture out of focus, because the sides of those are the point of them. The
 * words are under it, where neither end of a phone's screen covers them.
 *
 * NOTHING IN THE FILM CHANGES, and a short is made again from the film as it
 * is then.
 */
import { withoutNames, type KeptOut } from "./film-names.ts";
import type { PlayShot } from "./film-player.ts";
import { cues } from "./film-captions.ts";
import { grade, type Grade } from "./shorts.ts";

/** Seconds a short is between, the length one is best near, and how many are offered. */
export const SHORT_LEAST_S = 15, SHORT_MOST_S = 60, SHORT_NEAR_S = 32, SHORTS_SHOWN = 8;
export const SHORT_KIND = "film-short";

export interface SaidHere { /** Somebody in a clip, or the narrator. */ theirs: boolean; text: string; /** Whose clip it is, as the film credits it. */ who?: string }
export interface ShortPick {
  /** Its first shot and its last, as "section:i", which is what it is known by when the film has changed. */
  from: string; till: string;
  /** Which of the film's shots: from, up to and not with. */
  a: number; b: number;
  secs: number; title: string; startS: number;
  grade: Grade; reason: string;
  said: SaidHere[];
  /** How many of its clips are only links so far, and would be a card with a credit. */
  missing: number;
}
const at = (s: Pick<PlayShot, "section" | "shot">): string => `${s.section}:${s.shot - 1}`;
const bare = (t: string): string => { const x = t.trim(), all = /^["“]([^"“”]*)["”]$/.exec(x); return (all ? all[1] : x).trim(); };
/** A line as it is said, ended: a quotation is written down without its full stop as often as with one. One that stops at a comma was cut off there, and is left saying so. */
const ended = (t: string): string => (/[.!?…]["'”’)\]]*$/.test(t) || !t ? t : t.replace(/(["'”’)\]]*)$/, ".$1"));
/** What is said on a shot: a clip heard, the narrator, or a line of theirs told in words on the picture. Nothing on a card, a quiet shot or a silence. */
export function saidOn(s: PlayShot): SaidHere | null {
  const text = bare(s.sound.text || (s.sound.mode === "sync" ? s.sound.under ?? "" : ""));
  if (!text || !(s.sound.mode === "vo" || s.sound.mode === "sync" || s.sound.mode === "words")) return null;
  const theirs = s.sound.mode === "sync";
  return { theirs, text: theirs && !/[,;:–—-]$/.test(text) ? ended(text) : text, ...(theirs && s.by ? { who: s.by } : {}) };
}
/** How often it goes from the one to the other. */
const turns = (said: readonly SaidHere[]): number => said.slice(1).filter((x, k) => x.theirs !== said[k].theirs).length;

const RANK: Record<Grade, number> = { strong: 2, worth: 1, long: 0 };
/** One stretch, read. Null when nobody in a clip is heard in it, or only them. */
export function shortOf(shots: readonly PlayShot[], a: number, b: number): ShortPick | null {
  const some = shots.slice(a, b), said = some.flatMap((s) => saidOn(s) ?? []);
  if (!some.length || !said.some((x) => x.theirs) || !turns(said)) return null;
  const secs = Math.round(some.reduce((n, s) => n + s.dur, 0) * 10) / 10, words = said.map((x) => x.text).join(" "), g = grade({ text: words.replace(/^(\w+)['’](?:re|s|ve|ll|d)\b/, "$1"), durationMs: secs * 1000 }), heard = said.find((x, k) => x.theirs && k > 0) ?? said.find((x) => x.theirs)!, n = turns(said);
  const short = heard.text.length > 90 ? `${heard.text.slice(0, 88).replace(/\s+\S*$/, "")}…` : heard.text.replace(/\.$/, "");
  return {
    from: at(some[0]), till: at(some.at(-1)!), a, b, secs, title: some[0].sceneTitle, startS: some[0].startS, grade: g.grade, said, missing: some.filter((s) => s.find && !s.clip && !s.image).length,
    reason: g.grade === "strong" ? `It starts on a line that needs nothing before it, and ${said.at(-1)!.theirs ? `ends on “${short}”` : `“${short}” is answered${n > 2 ? `, and it goes back and forth ${n} times` : ""}`}.` : `${g.reason[0].toUpperCase()}${g.reason.slice(1)}.`,
  };
}
/** The best few that don't overlap, in the film's order. */
export function suggestShorts(shots: readonly PlayShot[], most = SHORTS_SHOWN): ShortPick[] {
  const all: Array<{ p: ShortPick; w: number }> = [];
  for (let a = 0; a < shots.length; a++) {
    if (!saidOn(shots[a])) continue;
    let secs = 0;
    for (let b = a + 1; b <= shots.length && shots[b - 1].section === shots[a].section; b++) {
      secs += shots[b - 1].dur;
      if (secs > SHORT_MOST_S) break;
      if (secs < SHORT_LEAST_S || !saidOn(shots[b - 1])) continue;
      const p = shortOf(shots, a, b);
      /* The words first, then how much of an exchange it is, then how near to a length people stay for. */
      if (p) all.push({ p, w: RANK[p.grade] * 10 + Math.min(4, turns(p.said)) * 1.5 - Math.abs(p.secs - SHORT_NEAR_S) / 10 });
    }
  }
  const out: ShortPick[] = [];
  for (const { p } of all.sort((x, y) => y.w - x.w || x.p.a - y.p.a)) { if (out.length >= most) break; if (!out.some((o) => p.a < o.b && o.a < p.b)) out.push(p); }
  return out.sort((x, y) => x.a - y.a);
}
/** Where a stretch is in the film as it is now, or null when an end of it has gone or they have changed places. */
export function stretchAt(shots: readonly PlayShot[], ends: { from: string; till: string }): { a: number; b: number } | null {
  const a = shots.findIndex((s) => at(s) === ends.from), b = shots.findIndex((s) => at(s) === ends.till);
  return a < 0 || b < a ? null : { a, b: b + 1 };
}

// ── stood up ────────────────────────────────────────────────────────────

/** How one shot of it is framed. `fill` is only asked for: with no face found in it, it is whole (container/tall.mjs, fillOf). `by` is who is talking and whose clip it is, small, under the words. */
export interface TallShot { from: number; till: number; how: "fill" | "whole"; by?: string }
/** A clip of somebody with nothing written, drawn or pointed at on it. */
const plain = (s: PlayShot): boolean => s.look === "clip" && Boolean(s.clip) && !s.title && !s.scene && !s.inset && !s.montage && !s.notes?.length && !s.marks?.length && !s.cutout && !s.post && !s.drawing && !s.kinetic && !s.over && !s.count?.length && !(s.clip!.view && s.clip!.view.box[2] - s.clip!.view.box[0] < 0.5);
const named = (s: PlayShot): string => [s.speaker ? [s.speaker.name, s.speaker.sub].filter(Boolean).join(", ") : "", s.credit ?? ""].filter(Boolean).join(". ");
/** The shots as the wide one is drawn: what is written low on a clip that may be cut to the frame is left off it, and written under the words instead. */
export const forShort = (shots: readonly PlayShot[]): PlayShot[] => shots.map((s) => { if (!plain(s)) return s; const { speaker: _s, ...rest } = s; return { ...rest, credit: null }; });
export function tallShots(shots: readonly PlayShot[]): TallShot[] {
  let t = 0;
  return shots.map((s) => { const from = t; t = Math.round((t + s.dur) * 1000) / 1000; return { from, till: t, how: plain(s) ? "fill" : "whole", ...(plain(s) && named(s) ? { by: named(s) } : {}) }; });
}
/** Every word said in it, a few at a time, in its own time. A short is watched with the sound off, so they are there whether the film has captions or not. A name kept out of the film is kept out of these. */
export function tallCues(shots: readonly PlayShot[], names: readonly KeptOut[] = []): Array<{ start_ms: number; end_ms: number; text: string }> {
  let t = 0;
  return shots.flatMap((s) => {
    const from = t, said = saidOn(s);
    t += s.dur;
    /* Words that are the picture already aren't written under it as well. */
    if (!said || s.kinetic || s.title || s.bare) return [];
    const till = s.dur - Math.max(0, s.breath ?? 0), text = names.length ? withoutNames(said.text, names) : said.text;
    return cues(text, 0, Math.max(0.5, till)).map((c) => ({ start_ms: Math.round((from + c.a) * 1000), end_ms: Math.round((from + c.b) * 1000), text: c.text }));
  });
}
