/**
 * THE STANDOUTS A CUT MISSED — the research's check on the selector
 * (docs/research/raw/pass-4-choosing-and-composing.md, Question 1, step 7):
 *
 *   "Code builds a library-wide standouts list: the five most-duplicated
 *    moments (clipped by the most channels), the five highest on intensity,
 *    and the five furthest from every thread. Any standout missing from the
 *    cut is reported."
 *
 * Its reason: "A competent cut that misses the best moments. The standouts
 * list is how the product notices."
 *
 * Two of the three are here. Most-clipped is counted from the sound videos
 * share (src/copies.ts, `sharedWith`); most heated is the calm-to-heated
 * rank (src/intensity.ts) taken across the cut's footage. The third,
 * furthest from every thread, needs each moment's place among the others by
 * meaning, which nothing here keeps yet.
 *
 * ACROSS THE CUT'S FOOTAGE, not the whole library: the videos this cut
 * draws on are the ones it could have used.
 *
 * A lesser copy is never a standout and never missed: the same moment is
 * in the list as its fullest copy, which is the one a cut would use.
 */

import { heatAmong, type MomentSound } from "./intensity.ts";

/** The research's five of each. */
export const STANDOUT_MOST = 5;
/** A moment has to be measurably among the most heated: with fewer moments measured than this, "the five most heated" is most of them. */
export const HEATED_NEEDS = 12;

export type StandoutWhy = "clipped" | "heated";
export interface Standout {
  id: string;
  why: StandoutWhy;
  /** For a clipped one: how many other videos it is also in. */
  others?: number;
}

export interface StandoutPool {
  id: string;
  sound?: MomentSound | null;
}

/**
 * The standouts of a cut's footage. A moment that is both is listed once,
 * as clipped: that people chose to clip it is the stronger sign, and the
 * one the research's sentence reports.
 */
export function standouts(pool: StandoutPool[], shared: ReadonlyMap<string, number>, lesser: ReadonlySet<string>): Standout[] {
  const mine = pool.filter((m) => !lesser.has(m.id));
  const order = new Map(mine.map((m, i) => [m.id, i]));
  const clipped = mine
    .filter((m) => (shared.get(m.id) ?? 0) > 0)
    .sort((a, b) => shared.get(b.id)! - shared.get(a.id)! || order.get(a.id)! - order.get(b.id)!)
    .slice(0, STANDOUT_MOST)
    .map((m): Standout => ({ id: m.id, why: "clipped", others: shared.get(m.id)! }));
  const heat = heatAmong(mine);
  const heated =
    heat.size < HEATED_NEEDS
      ? []
      : mine
          .filter((m) => heat.has(m.id))
          .sort((a, b) => heat.get(b.id)! - heat.get(a.id)! || order.get(a.id)! - order.get(b.id)!)
          .slice(0, STANDOUT_MOST)
          .map((m): Standout => ({ id: m.id, why: "heated" }));
  const seen = new Set(clipped.map((s) => s.id));
  return [...clipped, ...heated.filter((s) => !seen.has(s.id))];
}

/** What a standout is, on its row. Things counted; never a score. */
export function standoutSays(s: Standout): string {
  if (s.why === "clipped") return s.others === 1 ? "Also in 1 other video here." : `Also in ${s.others} other videos here.`;
  return "Among the most heated moments in this footage: louder, faster or higher-ranging than most.";
}

/** The line over the ones a cut left out — the research's "Three moments clipped by four or more channels are not in this cut.", for both kinds. */
export function missedSays(n: number): string {
  return n === 1 ? "1 standout moment is not in this cut." : `${n} standout moments are not in this cut.`;
}

/** Under that line: what a standout is, and that leaving one out can be right. */
export const STANDOUTS_WHY = "A standout is a moment that is in several of these videos, or is among the most heated in them. Leaving one out can be right; this is so it isn’t by accident.";
