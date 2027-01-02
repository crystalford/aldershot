/**
 * WHAT THE FILM NEEDS, DERIVED — never kept by hand.
 *
 * Doc 21's phase 4 ("one task at a time: the queue is derived from block
 * statuses, never hand-kept"), drawn the way the canvas settled it
 * (design/canvas, changelog 32; doc 22 row 9):
 *
 *   - A SECTION says one thing it needs, with one action for it. Not a
 *     five-step checklist: the owner's verdict on that was that a person
 *     ends up running a pipeline instead of making a film.
 *   - FILL THE FILM plans every empty shot at once — who would fill each —
 *     so the person approves one plan instead of choosing a way per shot.
 *   - THE WALK-THROUGH is every picture that came back, in film order, so the
 *     person reacts to results one at a time: keep it, another, or skip.
 *
 * All three are functions of the computed film and nothing else. A status
 * changes and the need changes with it; there is no queue to fall out of
 * step, which is the failure a hand-kept task list has the first time a
 * take is recorded somewhere other than the task card.
 *
 * PURE. No model, no clock, no storage. What the buttons DO (send Scout,
 * draw, generate) is the jobs' business; this file only says what there is
 * to do and who would do it.
 */

import { isTitleCard } from "./film-title.ts";
import type { ComputedBlock, ComputedFilm, ComputedSection } from "./film-plan.ts";

/** Where a block's picture stands, from the person's side. */
export type PictureNeed = "empty" | "waiting" | "coming" | "done";

/**
 * Empty: nothing is there yet. Waiting: something came back and nobody has
 * looked (Scout's find, a drawing from figures, a draft). Coming: a clip the
 * person chose themselves, by its link, whose footage isn't here yet; nobody
 * asks them to check what they picked (decision 94). Done: it's in.
 */
export function pictureNeed(b: Pick<ComputedBlock, "picture"> & Partial<Pick<ComputedBlock, "sound">>): PictureNeed {
  /* A title card with the screen to itself is its words. What was linked to the shot before it was one is still on its books as a clip on its way, and nothing is coming (decision 280). One described and never written is still to do. */
  if ((b.picture.status === "found" || b.picture.status === "wanted") && b.sound && isTitleCard({ picture: b.picture, sound: b.sound })) return "done";
  const s = b.picture.status;
  if (s === "found" && b.picture.yours) return "coming";
  /* Status first: a "wanted" ghost that Scout has since found is waiting, and
     one the person then kept is in, though its kind still says wanted. */
  if (s === "found" || s === "figures" || s === "drafted") return "waiting";
  if (s === "approved") return "done";
  /* A shot asked of Scout that has a file on it is in: only a file makes one "have" (src/film-clips.ts, clipRules). It used to read as empty for good, so To do went on asking Scout for a shot whose picture was playing. */
  if (b.picture.kind === "wanted" && s === "have") return "done";
  if (s === "wanted" || s === "ghost" || b.picture.kind === "wanted") return "empty";
  return "done";
}

/**
 * WHETHER A SHOT HAS A PICTURE, for every place that counts them (decision
 * 194). Something back and waiting for a yes is one: it is there, it plays,
 * and it goes out in the file. What it still needs is an eye, which is
 * counted by itself. Fill said "Every shot has its picture" of a film the
 * page beside it said had two shots with none.
 */
export const hasPicture = (b: Pick<ComputedBlock, "picture"> & Partial<Pick<ComputedBlock, "sound">>): boolean => ["done", "waiting"].includes(pictureNeed(b));

/** Who would fill an empty picture. */
export type Filler = "scout" | "sketch" | "mood" | "you" | "gen";

/**
 * The real thing is Scout's (found, wanted, archive); a shot of the person
 * is theirs and nobody else can make it; a drawing under silence or a
 * breath is a mood, which can be drawn or generated; a shot the person has
 * chosen to generate is a picture maker's, at a price; everything else is
 * Sketch's, in code.
 */
export function whoFills(b: Pick<ComputedBlock, "picture" | "sound">): Filler {
  const k = b.picture.kind;
  if (k === "you") return "you";
  if (k === "found" || k === "wanted" || k === "archive") return "scout";
  if (k === "gen") return "gen";
  /* Only a drawing can be a mood, as in the canvas: a title card under a
     breath is still a card, and Sketch sets its words. */
  if (k === "sketch" && (b.sound.mode === "breathe" || b.sound.mode === "silence")) return "mood";
  return "sketch";
}

/** A block, by where it is: what the actions and the walk-through point at. */
export interface BlockRef {
  section: string;
  /** Its index in the section. */
  i: number;
}

const refs = (film: ComputedFilm, sectionId?: string | null) =>
  film.sections
    .filter((s) => !sectionId || s.id === sectionId)
    .flatMap((s) => s.blocks.map((b, i) => ({ s, b, ref: { section: s.id, i } as BlockRef })));

/** No shots with the crew. */
const NONE: ReadonlySet<string> = new Set();

/** A line of the person's own narration not yet recorded. */
const unrecorded = (b: ComputedBlock) => b.sound.mode === "vo" && b.sound.status !== "rec";

// ── a section's one need ───────────────────────────────────────────────

export type NeedKind = "crew" | "look" | "fill" | "record" | "claims" | "done";

export interface SectionNeed {
  kind: NeedKind;
  count: number;
  /** One sentence, as the card shows it. */
  says: string;
  /** The one button, or null when there is nothing to press. */
  action: string | null;
}

const n1 = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/**
 * In this order, because each step makes the next one worth doing: what
 * came back is looked at before more is sent for, and pictures are settled
 * before the voice is fitted to them. A shot only the person can film is
 * not a crew job, so it never makes a section ask to be filled; it is said
 * on its own once the crew has nothing left to do.
 */
export function sectionNeed(s: ComputedSection, busy: ReadonlySet<string> = NONE, unbacked: ReadonlySet<string> = NONE): SectionNeed {
  /* The crew out looking comes first: nothing to press, and nothing to send
     again until it's back (src/film-crew.ts). In the canvas's words. */
  const out = s.blocks.filter((b, i) => busy.has(`${s.id}:${i}`) && pictureNeed(b) === "empty").length;
  if (out) return { kind: "crew", count: out, says: out === 1 ? "The crew is on one shot." : `The crew is on ${out} shots.`, action: null };
  const waiting = s.blocks.filter((b) => pictureNeed(b) === "waiting").length;
  if (waiting) {
    return { kind: "look", count: waiting, says: `${n1(waiting, "One new picture is", "new pictures are")} waiting for you to check.`, action: waiting === 1 ? "Check 1 picture" : `Check ${waiting} pictures` };
  }
  const crew = s.blocks.filter((b) => pictureNeed(b) === "empty" && whoFills(b) !== "you").length;
  if (crew) {
    return { kind: "fill", count: crew, says: `${n1(crew, "One shot has", "shots have")} no picture yet.`, action: crew === 1 ? "Find 1 picture" : `Find ${crew} pictures` };
  }
  const yours = s.blocks.filter((b) => pictureNeed(b) === "empty" && whoFills(b) === "you").length;
  const lines = s.blocks.filter(unrecorded).length;
  if (lines) {
    return { kind: "record", count: lines, says: `${n1(lines, "One line needs", "lines need")} your voice.${yours ? ` ${n1(yours, "One shot is", "shots are")} yours to film.` : ""}`, action: "Record the next line" };
  }
  if (yours) return { kind: "record", count: yours, says: `${n1(yours, "One shot is", "shots are")} yours to film.`, action: null };
  const coming = s.blocks.filter((b) => pictureNeed(b) === "coming").length;
  if (coming) return { kind: "crew", count: coming, says: `${n1(coming, "One clip you chose isn’t", "clips you chose aren’t")} here yet.`, action: null };
  /* While the film checks its facts, a scene isn't done until its claims are
     backed (src/film-claims.ts): everything else in, this is what is left. */
  const claims = s.blocks.filter((_, i) => unbacked.has(`${s.id}:${i}`)).length;
  if (claims) return { kind: "claims", count: claims, says: claims === 1 ? "One claim has nothing behind it." : `${claims} claims have nothing behind them.`, action: claims === 1 ? "Back it" : "Back them" };
  /* The canvas's button for it: the film page's player plays the scene from its start. */
  return { kind: "done", count: 0, says: "Play it once, start to finish.", action: "Watch it" };
}

// ── fill the film ──────────────────────────────────────────────────────

export interface FillPlan {
  /** Real things for Scout to look for. */
  scout: BlockRef[];
  /** Drawings for Sketch, in code. */
  draw: BlockRef[];
  /** Moments made to be felt: drawn for free, or generated at a price. */
  moods: BlockRef[];
  /** Shots the person chose to generate: one still each, made by a picture maker. */
  gen: BlockRef[];
  /** Only the person can film these. Listed, never sent anywhere. */
  yours: BlockRef[];
  /** Already back. They go first in the walk-through. */
  waiting: BlockRef[];
}

/** One plan for every empty shot in the film, or in one section of it. */
export function planFill(film: ComputedFilm, sectionId?: string | null, busy: ReadonlySet<string> = NONE): FillPlan {
  const p: FillPlan = { scout: [], draw: [], moods: [], gen: [], yours: [], waiting: [] };
  for (const { b, ref } of refs(film, sectionId)) {
    const need = pictureNeed(b);
    if (need === "waiting") p.waiting.push(ref);
    /* A shot the crew is already out for isn't planned twice. */
    if (need !== "empty" || busy.has(`${ref.section}:${ref.i}`)) continue;
    const who = whoFills(b);
    (who === "scout" ? p.scout : who === "you" ? p.yours : who === "mood" ? p.moods : who === "gen" ? p.gen : p.draw).push(ref);
  }
  return p;
}

// ── the walk-through ───────────────────────────────────────────────────

/** Everything that came back, in the order the film plays it. */
export function reviewOrder(film: ComputedFilm, sectionId?: string | null): BlockRef[] {
  /* A clip the person chose is in the walk for whoever wants to keep it as a link; nothing counts it as something to check. */
  return refs(film, sectionId).filter((x) => ["waiting", "coming"].includes(pictureNeed(x.b))).map((x) => x.ref);
}
