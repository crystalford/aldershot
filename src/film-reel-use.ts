/**
 * WHAT WAS PICKED OUT OF AN OLD FILM, PUT ON THE SHOTS IT WAS PICKED FOR.
 *
 * Each pick had a press of its own. The first film made this way, 30 Dec 2026,
 * had thirty-three of them; and a line with three was left showing the last,
 * when they had been picked to be cut through in the order of its words: a
 * tractor, a plow, wheat, under "so farmers cut the grass and planted wheat".
 *
 * So there is one press for a line, and one for the whole film. A line with
 * two or more cuts through them. Nothing on a shot already is taken off or
 * covered: a shot that has a clip is left as it is when the whole film is
 * done, and a pick that is on a shot is not put on it again.
 */
import { addFilmClip, CLIP_KINDS, type FilmClip } from "./film-clips.ts";
import type { BlockRef } from "./film-needs.ts";
import type { FilmPlan } from "./film-plan.ts";
import { linesOf, picksFor, readSeen } from "./film-reel-see.ts";
import { judgeShots, reelStart, type Reel } from "./film-reels.ts";
import { editShot, getFilmPlan, type FilmNow } from "./film-store.ts";
import { namedByStock, STOCK_KINDS, stockEdit } from "./stock-nasa.ts";

const onIt = (clips: readonly FilmClip[], ref: BlockRef): FilmClip[] => clips.filter((x) => x.ref.section === ref.section && x.ref.i === ref.i);

export interface ToUse { at: string; ref: BlockRef; from: number[] }

/** The lines something was picked for that isn't on them yet: one line, or every line whose shot has nothing on it. */
export function toUse(now: Pick<FilmNow, "film" | "clips">, reel: Pick<Reel, "shots" | "key" | "sees">, only: string | null): ToUse[] {
  const sees = readSeen(reel.sees ?? null), shots = new Map(judgeShots(reel.shots ?? []).map((s) => [s.from, s]));
  return linesOf(now.film).flatMap((l) => {
    if (only && l.at !== only) return [];
    const k = l.at.lastIndexOf(":"), ref = { section: l.at.slice(0, k), i: Number(l.at.slice(k + 1)) }, on = onIt(now.clips, ref), b = now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
    if (!b || !STOCK_KINDS.includes(b.picture.kind) || (!only && on.length)) return [];
    const from = (picksFor(sees, l.at, l.said) ?? []).flatMap((p) => { const s = shots.get(p.from); return s && !on.some((x) => x.key === reel.key && x.tillMs === Math.round(s.to * 1000)) ? [p.from] : []; });
    return from.length ? [{ at: l.at, ref, from }] : [];
  });
}

/** Put them on. Answers how many shots of the film have something new. */
export async function usePicks(db: D1Database, projectId: string, plan: FilmPlan, now: Pick<FilmNow, "film" | "clips">, reel: Reel, only: string | null, at = Date.now()): Promise<number> {
  if (!reel.key) return 0;
  const todo = toUse(now, reel, only), shots = new Map(judgeShots(reel.shots ?? []).map((s) => [s.from, s]));
  let t = at;
  for (const { ref, from } of todo) {
    const b = now.film.sections.find((s) => s.id === ref.section)!.blocks[ref.i], on = onIt(now.clips, ref);
    if (!CLIP_KINDS.includes(b.picture.kind) || namedByStock(b.picture.what, on.map((x) => x.note))) await editShot(db, projectId, plan, ref, stockEdit({ id: reel.itemId, title: reel.title, year: null, credit: reel.credit, thumb: "", page: reel.url }), t++);
    for (const f of from) {
      const s = shots.get(f)!;
      await addFilmClip(db, { projectId, ref, key: reel.key, mime: "video/mp4", durMs: Math.round(s.to * 1000), startMs: Math.round(reelStart(s, b.dur / Math.max(1, from.length)) * 1000), reelId: reel.id, stock: { credit: reel.credit, url: reel.url, licence: reel.licence, note: `Internet Archive · ${reel.title}` } }, t++);
    }
    /* As the film is now, with them on it. */
    if (on.length + from.length > 1 && b.device !== "montage") await editShot(db, projectId, (await getFilmPlan(db, projectId)) ?? plan, ref, { device: "montage" }, t++);
  }
  return todo.length;
}
