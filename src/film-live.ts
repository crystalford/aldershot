/**
 * THE FILM PAGE, LIVE — it changes by itself when the crew comes back (doc
 * 22, "What is left", 4). The canvas's jobs finish in front of you because
 * they are timers in the page; here they are real jobs somewhere else, and
 * until now the page showed them only when it was loaded again.
 *
 * HOW. The page carries a STAMP of the film as it was drawn: a short hash of
 * everything on it that work elsewhere can change — who is out, what has come
 * back, what was measured, what the conversation says, how far a direction
 * has got, where the rules stand. While something is under way the page asks
 * for the stamp every few seconds; when it differs, the page loads again.
 * Nothing is patched in place: the page that comes back is the one the server
 * draws, so there is no second renderer to drift from the first.
 *
 * WHILE SOMETHING IS UNDER WAY (`waiting`): a shot the crew is out for, a
 * direction still working, a take recorded in the last ten minutes and not
 * yet measured. A film at rest was never asked about, until a connected chat
 * could change one with its page open: the page sat there as it was, with
 * fourteen clips coming down for it (27 Dec, decision 104). So the film's own
 * page asks at rest too, every few seconds, whether anything has been done to
 * it at all (`filmPulse`, src/film-touched.ts), and for this when it has.
 *
 * READING THE STAMP WRITES NOTHING. A direction that has finished is said to
 * be done by the film page itself, when it loads (settleDirections); the
 * stamp only notices that it could be.
 *
 * PURE. The route in src/index.ts reads the film and calls this.
 */

import type { FilmNow } from "./film-store.ts";
import type { TalkLine } from "./film-talk-store.ts";
import type { DirectionProgress } from "./film-direction-store.ts";

/** A take not measured this long after it was recorded isn't going to be; it stops counting as under way. */
export const TAKE_WAIT_MS = 10 * 60_000;

export interface LiveParts {
  now: Pick<FilmNow, "busy" | "finds" | "takes" | "drawings" | "rules" | "wide" | "failed" | "missed" | "drawFailed">;
  talk: Pick<TalkLine, "id" | "done">[];
  directions: Array<{ id: string; done: boolean; cleared: boolean; progress: Pick<DirectionProgress, "done" | "steps"> }>;
  /** What the film says, line by line (`saidOf`): a script changed from a connected chat is a change to the page too. */
  said?: string;
  /** The film's newest render (src/film-render.ts): where it is up to, so the export page follows it. */
  render?: { id: string; state: string; pct: number; createdAt: number; /** When its job was last heard from. */ aliveAt?: number } | null;
  /** One section of it by itself, exported or checked: the newest of each. */
  apart?: Array<{ id: string; state: string; pct: number; createdAt: number; aliveAt?: number }>;
  /** And its small copy being made to be checked (src/film-check.ts). */
  check?: { id: string; state: string; pct: number } | null;
}

/** A render that hasn't finished in this long isn't going to; it stops counting as under way. */
export const RENDER_WAIT_MS = 40 * 60_000;

/** FNV-1a, as eight hex characters: short, stable, and nothing a person reads. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** The film's sections and their words, as one string to compare by. A clip that comes in to be heard takes its line's place in the film (src/film-clips.ts, withClipSound), and says the same as before. */
export const saidOf = (film: { sections: ReadonlyArray<{ id: string; title: string; blocks: ReadonlyArray<{ sound: { text: string; under?: string } }> }> }): string => hash(JSON.stringify(film.sections.map((s) => [s.id, s.title, s.blocks.map((b) => b.sound.under ?? b.sound.text)])));

/** The film as it stands, as a stamp: the same film gives the same stamp, and anything the page shows changing changes it. */
export function filmStamp(p: LiveParts): string {
  const n = p.now;
  return hash(
    JSON.stringify([
      [...n.busy].sort(),
      n.finds.map((f) => f.ledgerId).sort(),
      n.takes.map((t) => [t.id, t.verdict, t.measuredMs]),
      n.drawings.map((d) => [d.id, d.state]),
      n.rules.map((r) => [r.id, r.on]),
      n.wide,
      n.failed,
      n.missed.map((r) => `${r.section}:${r.i}`),
      n.drawFailed.map((x) => `${x.ref.section}:${x.ref.i}`),
      p.talk.map((m) => [m.id, m.done]),
      p.directions.map((d) => [d.id, d.done, d.cleared, d.progress.done, d.progress.steps.map((s) => s.finished)]),
      p.render ? [p.render.id, p.render.state, p.render.pct] : null,
      (p.apart ?? []).map((r) => [r.id, r.state, r.pct]),
      p.said ?? null,
      p.check ? [p.check.id, p.check.state, p.check.pct] : null,
    ]),
  );
}

/** Something is under way that will change the page by itself. */
export function filmWaiting(p: LiveParts, at = Date.now()): boolean {
  if (p.now.busy.size) return true;
  /* A direction whose steps have all finished and that hasn't been said done yet changes the page on its next load. */
  if (p.directions.some((d) => !d.done)) return true;
  if (p.render && (p.render.state === "queued" || p.render.state === "running") && at - (p.render.aliveAt ?? p.render.createdAt) < RENDER_WAIT_MS) return true;
  if ((p.apart ?? []).some((r) => (r.state === "queued" || r.state === "running") && at - (r.aliveAt ?? r.createdAt) < RENDER_WAIT_MS)) return true;
  if (p.check?.state === "making") return true;
  return p.now.takes.some((t) => t.verdict === null && at - t.at < TAKE_WAIT_MS);
}
