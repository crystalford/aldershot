/**
 * THE WALK-THROUGH, AS STATE IN A LINK (doc 22, row 9c).
 *
 * Everything that came back, one shot at a time: keep it, ask for another,
 * or skip it for now. The canvas holds this in component state; here it is
 * the page's address, so a reload, a back button or a phone picking the
 * walk-through up halfway all land on the same shot, and there is no client
 * code to break (the client is one String.raw template).
 *
 * WHAT IS KEPT WHERE. A keep or an another is a rule — a decision about the
 * film, stored, that switches off (src/film-plan.ts, kind "picture"). A skip
 * is not a decision about anything: it lives in the link and is forgotten
 * when the walk-through ends, so a skipped shot is still waiting next time.
 * The queue itself is never stored. It is `reviewOrder` minus what was
 * skipped, computed again on every step, so a shot kept somewhere else drops
 * out of it with nothing to update.
 */

import type { ComputedFilm } from "./film-plan.ts";
import { planFill, reviewOrder, type BlockRef } from "./film-needs.ts";

export interface LookState {
  /** Only this scene's shots, or the whole film's. */
  scene: string | null;
  /** Shots skipped this time round, as "section:index". */
  skip: string[];
  kept: number;
  again: number;
  /** The last decision's rule, so it can be undone from the next shot. */
  last: string | null;
}

const key = (r: BlockRef) => `${r.section}:${r.i}`;
const count = (v: string | null | undefined) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n < 10_000 ? n : 0;
};
const SAFE = /^[A-Za-z0-9_:.-]{1,80}$/;

/** The state from a page's query or a form's fields. Anything malformed reads as nothing. */
export function readLook(q: Record<string, string | undefined>): LookState {
  return {
    scene: q.scene && SAFE.test(q.scene) ? q.scene : null,
    skip: (q.skip ?? "").split(",").filter((s) => SAFE.test(s)).slice(0, 500),
    kept: count(q.kept),
    again: count(q.again),
    last: q.last && SAFE.test(q.last) ? q.last : null,
  };
}

/** The state as a query string, for the next link. */
export function lookQuery(s: LookState): string {
  const p = new URLSearchParams();
  if (s.scene) p.set("scene", s.scene);
  if (s.skip.length) p.set("skip", s.skip.join(","));
  if (s.kept) p.set("kept", String(s.kept));
  if (s.again) p.set("again", String(s.again));
  if (s.last) p.set("last", s.last);
  const out = p.toString();
  return out ? `?${out}` : "";
}

/** What's left to look at, in film order. */
export function lookQueue(film: ComputedFilm, s: LookState): BlockRef[] {
  const skipped = new Set(s.skip);
  return reviewOrder(film, s.scene).filter((r) => !skipped.has(key(r)));
}

/** Where the person is: "2 of 7". */
export function lookPosition(film: ComputedFilm, s: LookState): { at: number; of: number } {
  const done = s.kept + s.again + s.skip.length;
  return { at: done + 1, of: done + lookQueue(film, s).length };
}

/** Is this shot one the walk-through would show? A stale form can't act on anything else. */
export function isWaiting(film: ComputedFilm, s: LookState, ref: BlockRef): boolean {
  return lookQueue(film, s).some((r) => r.section === ref.section && r.i === ref.i);
}

export const skipKey = key;

/**
 * The line at the end, in the canvas's words. "Another" isn't named: it puts
 * the shot back among the empty ones, and the count of those says so.
 */
export function lookSummary(film: ComputedFilm, s: LookState): string {
  const parts = [s.kept ? `kept ${s.kept}` : "", s.skip.length ? `${s.skip.length} skipped for now` : ""].filter(Boolean);
  const f = planFill(film);
  const left = f.scout.length + f.draw.length + f.moods.length + f.gen.length;
  const said = [
    /* "You kept 3, 2 skipped for now." — and with nothing kept, just the skips:
       the canvas's "You 2 skipped for now" isn't a sentence. */
    parts.length ? `${s.kept ? "You " : ""}${parts.join(", ")}.` : "",
    left ? `${left}${left === 1 ? " shot is" : " shots are"} still a sketch.` : "",
  ].filter(Boolean);
  return said.length ? said.join(" ") : "Nothing is waiting for your eye right now.";
}
