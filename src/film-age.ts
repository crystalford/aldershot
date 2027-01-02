/**
 * OLD CLIPS LOOK THEIR AGE (decision 263). On the owner's list, 1 Jan 2027: a
 * clip from 2011 in a small square and one from now across the whole screen,
 * so a viewer feels the years without being told them.
 *
 * WHAT IS TRUE OF THE YEAR is how a video was watched. Until the end of 2008
 * the site's player was four by three and about a third of a screen; then it
 * was wide, and grew. So a clip sits on black at about the size it was seen
 * at, by the day its video went up (src/video-about.ts), and nothing is done to
 * the picture itself: no scratches, no colour it never had.
 *
 * LEFT ALONE: a clip whose day isn't known; one the person gave a look or a
 * place to themselves; and one that is stopped somewhere in the film, or has a
 * ring or a closer look on it, where it would change size halfway through being
 * looked at.
 */
import type { ComputedFilm } from "./film-plan.ts";
import { type FilmClip, isPhoto } from "./film-clips.ts";
import type { Box } from "./film-plan.ts";
import { videoKey, type Abouts } from "./video-about.ts";

/** How tall it is, as a part of the screen, and whether it was square, by the year before which that was so. */
const SIZES: ReadonlyArray<{ before: string; tall: number; square?: true }> = [{ before: "2008-11-25", tall: 0.6, square: true }, { before: "2012", tall: 0.66 }, { before: "2016", tall: 0.82 }];
/** Where a clip from that day is on the screen. Null for the whole of it. */
export function placeFor(day: string | null | undefined): Box | null {
  const s = day && /^\d{4}/.test(day) ? SIZES.find((x) => day < x.before) : undefined;
  if (!s) return null;
  const wide = s.square ? (s.tall * (4 / 3)) / (16 / 9) : s.tall, r = (n: number): number => Math.round(n * 1000) / 1000;
  return [r((1 - wide) / 2), r((1 - s.tall) / 2), r((1 + wide) / 2), r((1 + s.tall) / 2)];
}
export function aged(film: Pick<ComputedFilm, "sections">, clips: readonly FilmClip[], abouts: Abouts | undefined): FilmClip[] {
  const key = (c: FilmClip): string | null => (c.stock ? videoKey(c.stock.url) : null), marked = new Set(film.sections.flatMap((s) => s.blocks.flatMap((b, i) => (Object.keys(b.own?.over ?? {}).some((k) => k !== "words" && k !== "keep") ? [`${s.id}:${i}`] : [])))), at = (c: FilmClip): string => `${c.ref.section}:${c.ref.i}`;
  const whole = new Set(clips.filter((c) => c.look?.freeze || marked.has(at(c))).flatMap((c) => key(c) ?? []));
  return clips.map((c) => {
    const k = key(c), set = c.look && (c.look.place || c.look.freeze || c.look.cover || c.look.face || c.look.corner || c.look.beside || c.look.whole || c.look.cutin || c.look.best);
    const place = k && !set && !isPhoto(c) && !whole.has(k) ? placeFor(abouts?.get(k)?.up) : null;
    return place ? { ...c, look: { ...c.look, place } } : c;
  });
}
