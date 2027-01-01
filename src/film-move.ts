/**
 * A BLOCK PICKED UP AND PUT DOWN SOMEWHERE ELSE (decision 218). The film is
 * its script, so moving one is the script with its parts in another order
 * (src/film-hear.ts, `inOrder`): its clip, its recording and everything done
 * to it go with it, and the order before is kept and one press away.
 */
import { inOrder, type HearProblem } from "./film-hear.ts";
import type { FilmNow } from "./film-store.ts";

/** Where it goes: in front of a block, or at the end of a part. */
export type To = { before: string } | { end: string };

/** The film's order with one block moved, as `inOrder` has it; or null where that is where it is already, or there is no such block. */
export function movedOrder(film: Pick<FilmNow, "film">["film"], at: string, to: To): string[] | null {
  const order = film.sections.filter((s) => s.blocks.length).flatMap((s) => [`#${s.id}`, ...s.blocks.map((_, i) => `${s.id}:${i}`)]);
  if (!order.includes(at) || at.startsWith("#")) return null;
  const left = order.filter((k) => k !== at);
  let put: number;
  if ("before" in to) put = to.before.startsWith("#") ? -1 : left.indexOf(to.before);
  else {
    const head = left.indexOf(`#${to.end}`), next = left.findIndex((k, i) => i > head && k.startsWith("#"));
    put = head < 0 ? -1 : next < 0 ? left.length : next;
  }
  if (put < 0) return null;
  const out = [...left.slice(0, put), at, ...left.slice(put)];
  return out.join() === order.join() ? null : out;
}
export const moveScript = (now: Pick<FilmNow, "film" | "rules" | "wide">, at: string, to: To): string | HearProblem | null => { const o = movedOrder(now.film, at, to); return o && inOrder(now, o); };
