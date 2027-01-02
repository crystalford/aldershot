/**
 * WHICH FILM A PAGE WAS DRAWN FROM.
 *
 * A short mark of everything a film's pages draw from (src/film-store.ts,
 * filmNow): the film as its rules compute it, and what is on its shots
 * (finds, takes, drawings, clips, scenes, the music's beat). Two pages with the same
 * mark were drawn from the same film; a different mark means one of them is
 * behind.
 *
 * WHY. A shot opens beside the film (decision 72), in a panel that is the
 * shot's own page. What is done in the panel changes the film, and the film
 * beside it has to follow. The panel can't tell the page what changed, and
 * the page shouldn't guess: both say which film they were drawn from, and
 * when the panel's is not the page's, the page is made again (invariant 1:
 * what is shown is re-produced from the rules, never patched).
 *
 * It is a mark, not a version: nothing is stored, and nothing is compared
 * but equal or not.
 */
import type { FilmNow } from "./film-store.ts";

export function filmRev(now: Pick<FilmNow, "film" | "rules" | "finds" | "takes" | "drawings" | "clips" | "wide" | "scenes" | "beat"> & { rants?: ReadonlyMap<string, string> }): string {
  return markOf(JSON.stringify([now.film, now.rules, now.finds, now.takes, now.drawings, now.clips, now.wide, now.scenes, now.beat ?? null, ...(now.rants ? [[...now.rants.keys()]] : [])]));
}

/** The mark of any words. */
export function markOf(s: string): string {
  /* FNV-1a, 32 bits, twice over (forwards and from a second seed), as hex: a mark that two different films share by accident about once in 2^64. */
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x85ebca6b) + i;
  }
  return (a >>> 0).toString(16).padStart(8, "0") + (b >>> 0).toString(16).padStart(8, "0");
}
