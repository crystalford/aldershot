/**
 * THE WAYS OF CUTTING IT, EACH OF THEM PLAYED (decision 245). The owner's
 * list, 1 Jan 2027: three versions of a scene, tap one on the phone.
 *
 * A question whose choices change the video is a question about something to
 * be watched, and a name for a version isn't one. So the page plays the same
 * stretch of the video as it is now and as each choice would leave it, with
 * nothing put in: every one is laid out by what lays out the real thing
 * (src/film-swap-store.ts, asIfIn), so what is watched is what comes of the
 * press.
 *
 * THE STRETCH is from the shot before the first one any of the choices touches
 * to the shot after the last, so every version comes in and goes out on the
 * same pictures. Where that is longer than somebody would sit through three
 * times, the choices are words, as they were.
 */
import { shotsNow, type PlayShot } from "./film-player.ts";
import { clipOf } from "./film-clips.ts";
import type { FilmNow } from "./film-store.ts";
import { asIfIn } from "./film-swap-store.ts";
import { partsOf } from "./film-write.ts";
import type { TurnOption } from "./turn.ts";
import { withChanges } from "./turn-store.ts";

/** The longest stretch played three times over, in seconds. */
export const WAY_MOST_S = 150;
export interface Way { shots: PlayShot[]; secs: number; /** Clips it asks for that aren't in Aldershot yet. They come when it is chosen. */ coming: number }
export interface Ways { /** The stretch as the video has it. */ now: Way; /** By option: null for one that changes nothing that can be played. */ options: Array<Way | null> }

/** What no version touches, at the start and at the end: [shots from the top, shots from the bottom]. */
export function sameEnds(now: readonly string[], others: ReadonlyArray<readonly string[]>): [number, number] {
  let head = now.length, tail = now.length;
  for (const o of others) {
    let k = 0;
    while (k < Math.min(head, o.length) && now[k] === o[k]) k++;
    head = k;
  }
  for (const o of others) {
    let k = 0;
    while (k < Math.min(tail, now.length - head, o.length - head) && now[now.length - 1 - k] === o[o.length - 1 - k]) k++;
    tail = k;
  }
  return [head, Math.min(tail, now.length - head)];
}

function wayOf(f: FilmNow, from: number, till: number): Way {
  const at = new Set(partsOf(f).slice(from, till).map((p) => `${p.section}:${p.i}`)), all = shotsNow(f).filter((s) => s.look !== "credits" && at.has(`${s.section}:${s.shot - 1}`)), t0 = all[0]?.startS ?? 0;
  const shots = all.map((s) => ({ ...s, startS: s.startS - t0 }));
  const coming = new Set(f.finds.filter((x) => x.yours && at.has(`${x.ref.section}:${x.ref.i}`) && !clipOf(f.clips, x.ref)).map((x) => x.url)).size;
  return { shots, secs: shots.reduce((n, s) => Math.max(n, s.startS + s.dur), 0), coming };
}

/** The stretch, every way it is offered, or null where there is nothing to play. */
export async function waysOf(db: D1Database, project: { id: string; title: string | null }, now: FilmNow, options: readonly TurnOption[]): Promise<Ways | null> {
  if (!options.some((o) => o.changes?.length)) return null;
  const then = await asIfIn(db, project.id, options.map((o) => (o.changes?.length ? withChanges(now, o.changes) : null)), project.title || "Untitled");
  const texts = (f: FilmNow): string[] => partsOf(f).map((p) => `${p.head ?? ""}\n${p.text}`), mine = texts(now), there = then.filter((f): f is FilmNow => f !== null), theirs = there.map(texts);
  if (!there.length) return null;
  const [head, tail] = sameEnds(mine, theirs), from = Math.max(0, head - 1), way = (f: FilmNow): Way => wayOf(f, from, partsOf(f).length - Math.max(0, tail - 1));
  const out: Ways = { now: way(now), options: then.map((f) => (f ? way(f) : null)) };
  for (const w of out.options) if (w) w.coming = Math.max(0, w.coming - out.now.coming);
  out.now.coming = 0;
  return [out.now, ...out.options].some((w) => w && w.secs > WAY_MOST_S) || !out.options.some((w) => w?.shots.length) ? null : out;
}
