/**
 * THE FILM AS VOICE AND PAUSES, BEFORE ANYTHING IS SEEN (decision 193).
 *
 * The owner, 30 Dec 2026, after four rounds on a film of his own: "Play the
 * whole film as voice and pauses only, before any picture. Cut and reorder
 * lines there. We kept finding out a line didn't belong after a 30-minute
 * render." Every big change he had asked for was about the words.
 *
 * What is heard here is what the film will say, in the voices it has, with the
 * pauses it leaves: the same shots the player is given. Moving a line or
 * taking it out is a change to the script and nothing else (invariant 1), so
 * each line that stays keeps its picture, its clips and its recording, and the
 * film before is kept, to be put back (src/film-swap-store.ts).
 */
import { asksWritten } from "./film-finish.ts";
import { partsOf } from "./film-write.ts";
import type { PlayShot } from "./film-player.ts";
import type { FilmNow } from "./film-store.ts";

export interface HearLine {
  /** "section:block", or "#section" for a heading. */
  k: string;
  text: string;
  /** Nothing is said on it: what is seen, and it can be moved and taken out like the rest. */
  quiet?: true;
  /** Somebody else's words, in their own clip. */
  theirs?: true;
  /** The sound of it, and the part to play. None while the line isn't recorded. */
  src?: string;
  from?: number;
  to?: number;
  /** How long it is on for, in all, and so the pause after what is said. */
  secs: number;
}
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** Every heading and line, in the film's order. */
export function hearLines(now: Pick<FilmNow, "film">, shots: readonly PlayShot[]): HearLine[] {
  const by = new Map(shots.filter((s) => s.section).map((s) => [`${s.section}:${s.shot - 1}`, s]));
  return now.film.sections.filter((s) => s.blocks.length).flatMap((s) => [
    { k: `#${s.id}`, text: s.title, secs: 0 },
    ...s.blocks.map((b, i): HearLine => {
      const k = `${s.id}:${i}`, p = by.get(k), secs = r2(p?.dur ?? b.dur), mode = b.sound.mode;
      if (mode === "sync") {
        const c = p?.clip, heard = c ? { src: c.src, from: r2(c.fromS), to: r2(Math.min(c.fromS + secs, c.tillS ?? Infinity)) } : {};
        return { k, text: b.sound.said ?? b.sound.under ?? b.sound.text, theirs: true, secs, ...heard };
      }
      if (mode !== "vo") return { k, text: mode === "words" ? b.sound.text : b.picture.what, quiet: true, secs };
      return { k, text: b.sound.text, secs, ...(p?.sound.take ? { src: p.sound.take, from: r2(p.sound.from ?? 0), ...(p.sound.to !== undefined ? { to: r2(p.sound.to) } : {}) } : {}) };
    }),
  ]);
}

export const HEAR_PROBLEMS = {
  stale: "The video was changed somewhere else while this was open, so nothing was saved. Here it is as it is now.",
  empty: "That takes out every line, so nothing was saved. A video needs at least one.",
  odd: "That order couldn’t be read, so nothing was saved. Try it again from here.",
} as const;
export type HearProblem = keyof typeof HEAR_PROBLEMS;

/**
 * The script with its lines in this order, those not named left out, and a
 * heading with nothing left under it gone. Null when the order names
 * something the film doesn't have, or one thing twice.
 */
export function inOrder(now: Pick<FilmNow, "film" | "rules" | "wide">, order: readonly string[]): string | HearProblem {
  const parts = partsOf(now), text = new Map(parts.map((p) => [`${p.section}:${p.i}`, p.text])), heads = new Map(parts.filter((p) => p.i === 0).map((p) => [`#${p.section}`, p.head]));
  if (new Set(order).size !== order.length || order.some((k) => !text.has(k) && !heads.has(k))) return "odd";
  if (!order.some((k) => text.has(k))) return "empty";
  const out: string[] = [];
  order.forEach((k, i) => {
    if (text.has(k)) { out.push(text.get(k)!); return; }
    /* Lines put above the first heading go under it: a film starts with one. */
    const mine = order.slice(i + 1).findIndex((x) => heads.has(x)), under = order.slice(i + 1, mine < 0 ? undefined : i + 1 + mine);
    if (under.length) out.push(heads.get(k)!);
  });
  return [...(now.wide ? asksWritten(now.wide) : []), ...out].join("\n\n");
}
