/**
 * WHERE A FILM STANDS — how finished it is, how strong it is and why, and
 * the one next move that does the most (decision 69).
 *
 * WHY. The owner: "progress and indicators, indications that the film is a
 * certain percentage complete, and exactly what to do to help get it over
 * those percentages, and maybe even a quality meter… original footage, they
 * would have to have a lot of original footage… little things that are
 * indicators and progress meters and what's up next". The film page showed
 * the work and left a person to work out those three for themselves.
 *
 * EVERYTHING HERE IS COUNTED. Nothing asks a model, and the same film
 * always stands in the same place.
 *
 *   HOW FINISHED is counted and said as counts: so many of its shots
 *   have a picture, so many of its lines are recorded, with a bar. Never a
 *   percentage: the owner asked for one, was reminded of invariant 3 ("no
 *   percentage reaches a user"), and said "if it breaks a rule, then okay,
 *   fine, let's not… it doesn't have to be percentages. I don't care what
 *   it is", as long as where things stand is shown.
 *
 *   HOW STRONG is a level with its reason, and never a number, because that
 *   one is a judgement: Rough, Watchable, Strong. The rules are written
 *   below and are the whole of it. Real footage (your own, or copied from a
 *   library) is what separates Strong from Watchable: "how infinitely better
 *   the videos were when we had footage to work with… this has to be
 *   fundamental".
 *
 *   THE NEXT MOVE is whichever of the things left to do would leave the
 *   film strongest once done, said with what it would change.
 */
import type { Abouts } from "./video-about.ts";
import type { ComputedBlock, ComputedFilm } from "./film-plan.ts";
import type { PlayShot } from "./film-player.ts";
import { pictureLints, type PictureFinding } from "./film-picture-lints.ts";
import { hasPicture, pictureNeed } from "./film-needs.ts";

export const LEVELS = ["Rough", "Watchable", "Strong"] as const;
export type Level = (typeof LEVELS)[number];
/** A film is Strong when at least this share of its shots is real footage. */
export const REAL_SHARE = 1 / 3;

export interface Counts {
  shots: number;
  /** Shots with a picture, those waiting for a yes among them. */
  pictured: number;
  /** Shots back from Scout or Sketch that nobody has looked at. */
  waiting: number;
  /** Lines that are the person's to say, and how many are recorded. */
  lines: number;
  recorded: number;
  /** Shots that are real footage: the person's own, and those copied from a library. */
  own: number;
  library: number;
  /** Shots with no picture that are a clip somebody speaks in: only the person can bring those. */
  clips?: number;
  /** Clips the person chose by their link whose footage isn't here yet: no picture, and nothing to look for. */
  coming?: number;
  /** Things about how it looks that are worth a look (src/film-picture-lints.ts): how many kinds, not how many shots. */
  findings?: number;
}

const isLine = (b: ComputedBlock) => b.sound.mode === "vo";
const unvoiced = (b: ComputedBlock) => isLine(b) && b.sound.status !== "rec";

/** The shots that are a text card, as "section:i" (src/film-picture-lints.ts leaves them out of one check). */
const cardsOf = (film: ComputedFilm): Set<string> => new Set(film.sections.flatMap((s) => s.blocks.flatMap((b, i) => (b.picture.kind === "card" ? [`${s.id}:${i}`] : []))));

export function countsOf(film: ComputedFilm, shots: ReadonlyArray<PlayShot>, abouts?: Abouts): Counts {
  const blocks = film.sections.flatMap((s) => s.blocks);
  const real = shots.filter((s) => s.look !== "credits" && !s.title && (Boolean(s.clip) || Boolean(s.photo) || Boolean(s.stock)));
  const library = real.filter((s) => Boolean(s.stock)).length;
  return {
    shots: blocks.length,
    pictured: blocks.filter(hasPicture).length,
    waiting: blocks.filter((b) => pictureNeed(b) === "waiting").length,
    coming: blocks.filter((b) => pictureNeed(b) === "coming").length,
    lines: blocks.filter(isLine).length,
    recorded: blocks.filter((b) => isLine(b) && !unvoiced(b)).length,
    own: real.length - library,
    library,
    clips: blocks.filter((b) => pictureNeed(b) === "empty" && b.sound.mode === "sync").length,
    findings: pictureLints(shots, cardsOf(film), abouts).length,
  };
}

/** How many real shots a film of this many needs to be Strong. */
export const realNeeded = (shots: number): number => Math.ceil(shots * REAL_SHARE);

/**
 * THE LEVEL, WHOLE:
 *   Rough      under half its shots have a picture, or under half its lines are recorded.
 *   Strong     every shot has a picture and none is waiting for a yes, every line is recorded, a third of its shots are real footage,
 *              and nothing about how it looks is worth a look (src/film-picture-lints.ts, decision 81).
 *   Watchable  anything between.
 */
export function levelOf(c: Counts): Level {
  if (!c.shots) return "Rough";
  if (c.pictured * 2 < c.shots || c.recorded * 2 < c.lines) return "Rough";
  if (c.pictured === c.shots && c.recorded === c.lines && c.own + c.library >= realNeeded(c.shots) && !c.waiting && !c.findings) return "Strong";
  return "Watchable";
}

const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;

/** Why it is at that level: the thing holding it there, counted. */
export function whyOf(c: Counts): string {
  const level = levelOf(c), noPic = c.shots - c.pictured, unrec = c.lines - c.recorded, real = c.own + c.library;
  if (!c.shots) return "There is nothing in it yet.";
  if (level === "Rough") return c.pictured * 2 < c.shots ? `${noPic} of its ${n(c.shots, "shot", "shots")} ${noPic === 1 ? "has" : "have"} no picture yet.` : `${unrec} of its ${n(c.lines, "line", "lines")} ${unrec === 1 ? "isn’t" : "aren’t"} recorded yet.`;
  if (level === "Strong") return `Every shot has a picture${c.lines ? ", every line is recorded" : ""}, and ${real} of its ${n(c.shots, "shot", "shots")} ${real === 1 ? "is" : "are"} real footage.`;
  if (noPic) return `${n(noPic, "shot still has", "shots still have")} no picture.`;
  if (unrec) return `${n(unrec, "line isn’t", "lines aren’t")} recorded yet.`;
  if (c.waiting) return `Every shot has a picture${c.lines ? " and every line is recorded" : ""}. ${n(c.waiting, "new picture is", "new pictures are")} waiting for you to check.`;
  if (c.findings && real >= realNeeded(c.shots)) return `Every shot has a picture${c.lines ? " and every line is recorded" : ""}. ${n(c.findings, "thing", "things")} about how it looks ${c.findings === 1 ? "is" : "are"} worth a look first.`;
  return real ? `Only ${real} of its ${n(c.shots, "shot", "shots")} ${real === 1 ? "is" : "are"} real footage. The rest are drawn.` : "None of its shots is real footage. All of it is drawn.";
}

export type MoveKind = "look" | "record" | "fill" | "clip" | "footage";
export interface Move { kind: MoveKind; says: string; worth: string; label: string }

/**
 * THE NEXT MOVE: each thing left to do, the film as it would stand with
 * that done, and the one that leaves it strongest. Level first; between
 * moves that reach the same level, the one a person can finish soonest:
 * looking at what came back, then recording, then filling (or the clip
 * only the person can bring), then footage.
 */
export function movesOf(c: Counts): Move[] {
  const now = levelOf(c), noPic = c.shots - c.pictured - (c.coming ?? 0), unrec = c.lines - c.recorded, short = realNeeded(c.shots) - c.own - c.library;
  const tries: Array<{ kind: MoveKind; after: Counts; says: string; label: string }> = [];
  if (c.waiting) tries.push({ kind: "look", after: { ...c, waiting: 0 }, says: `Check the ${n(c.waiting, "new picture", "new pictures")} that came back.`, label: "Check the pictures" });
  if (unrec) tries.push({ kind: "record", after: { ...c, recorded: c.lines }, says: `Record ${unrec === c.lines ? `your ${n(unrec, "line", "lines")}` : `the ${n(unrec, "line", "lines")} left`}.`, label: c.recorded ? "Record the rest" : "Record the script" });
  /* Every shot still without a picture is a clip somebody speaks in: nothing can be found or drawn for those, and the move is the person's. */
  if (noPic > 0 && (c.clips ?? 0) >= noPic) tries.push({ kind: "clip", after: { ...c, pictured: c.pictured + noPic }, says: noPic === 1 ? "Add the clip the video is missing." : `Add the ${noPic} clips the video is missing.`, label: noPic === 1 ? "Add the clip" : "Add the clips" });
  else if (noPic > 0) tries.push({ kind: "fill", after: { ...c, pictured: c.pictured + noPic }, says: `Find pictures for the ${n(noPic, "shot", "shots")} that ${noPic === 1 ? "has" : "have"} none.`, label: "Find pictures" });
  if (short > 0) tries.push({ kind: "footage", after: { ...c, own: c.own + short }, says: `Put footage of your own on ${n(short, "more shot", "more shots")}.`, label: "Add footage" });
  const rank = (l: Level) => LEVELS.indexOf(l);
  return tries
    .map((t, i) => ({ t, i, to: levelOf(t.after) }))
    .sort((a, b) => rank(b.to) - rank(a.to) || a.i - b.i)
    .map(({ t, to }) => ({ kind: t.kind, says: t.says, label: t.label, worth: to !== now ? `That takes it from ${now} to ${to}.` : t.kind === "footage" ? "Real footage is what makes a video Strong." : `It stays ${now} until the rest is done too.` }));
}

export interface Standing { counts: Counts; level: Level; why: string; moves: Move[]; /** What the picture's own checks found, each a sentence with its shots. */ findings: PictureFinding[] }

export function standing(film: ComputedFilm, shots: ReadonlyArray<PlayShot>, abouts?: Abouts, /** What was looked at and left (src/turn-store.ts). */ left?: Parameters<typeof pictureLints>[3]): Standing {
  const counts = countsOf(film, shots, abouts);
  return { counts, level: levelOf(counts), why: whyOf(counts), moves: movesOf(counts), findings: pictureLints(shots, cardsOf(film), abouts, left) };
}

/** "17 of 125 shots have a picture · 0 of 45 lines recorded · 3 shots are real footage", as its parts. */
export function countsSay(c: Counts): string[] {
  const real = c.own + c.library;
  return [
    `${c.pictured} of ${n(c.shots, "shot has", "shots have")} a picture`,
    c.lines ? `${c.recorded} of ${n(c.lines, "line", "lines")} recorded` : "",
    real ? `${n(real, "shot is", "shots are")} real footage${c.own && c.library ? `, ${c.own} of them your own` : c.own ? ", your own" : ", from a library"}` : "",
  ].filter(Boolean);
}
