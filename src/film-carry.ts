/**
 * A CLIP THAT CARRIES ON (decision 172; the owner, 29 Dec 2026: "one clip
 * that carries on between sections, picking up where it last stopped").
 *
 * A long phone call, a drive, a hearing: one video that a film comes back to
 * again and again, going on each time from where it was left. Its first use
 * says where in the video it starts, and every one after says "carry on".
 *
 * NOBODY WORKS OUT A TIME. Where it was left is added up from the film as it
 * is now, each time it is read (invariant 1): how long the last shot of it is
 * on for, once its line is recorded and its breath is on. So a line recorded
 * again, or a section moved, never leaves a gap in the call or plays a bit of
 * it twice.
 *
 * THE FILE FOLLOWS. What the person's computer fetched is a stretch of the
 * video, and where that stretch starts is known (src/home-fetch.ts). While
 * the new place is in it, it is played from there; when it has moved past the
 * end, the shot wants another stretch, and asks for it as any shot does.
 */
import type { FilmClip } from "./film-clips.ts";
import { clipsOfFind, type Find } from "./film-crew.ts";
import { onScreenS } from "./film-pace.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { isTitleCard } from "./film-title.ts";
import { videoKey } from "./video-about.ts";

export const CARRY = /^(?:it )?(?:carr(?:y|ies) on|continues?|picks? up where it (?:last )?(?:stopped|left off))$/i;
export const CARRY_SAID = "carry on";
const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** Whether anything in the film does. Most films have nothing that does, and are left as they are. */
export const carries = (finds: readonly Find[]): boolean => finds.some((f) => f.look?.carry);
/** The files of the ones that do, whose start in their video has to be known. */
export const carriedKeys = (finds: readonly Find[], clips: readonly FilmClip[]): string[] =>
  [...new Set(clips.filter((c) => c.stock && finds.some((f) => f.look?.carry && f.ref.section === c.ref.section && f.ref.i === c.ref.i && f.url === c.stock!.url)).map((c) => c.key))];
/** Which second of its video each fetched file starts at. */
export async function filesStart(db: D1Database, keys: readonly string[]): Promise<Map<string, number>> {
  if (!keys.length) return new Map();
  const { results } = await db.prepare("SELECT r2_key, from_s FROM home_fetch_jobs WHERE r2_key IN (SELECT value FROM json_each(?))").bind(JSON.stringify(keys)).all<{ r2_key: string; from_s: number | null }>();
  return new Map((results ?? []).map((r) => [r.r2_key, r.from_s ?? 0]));
}

/** Whether a shot's one clip could go on from an earlier use of its video, or does already. Null where it couldn't: nothing before it, several clips, or somebody heard in words that are written down. */
export function mayCarry(now: { film: ComputedFilm; finds: readonly Find[] }, ref: { section: string; i: number }): { on: boolean } | null {
  const been = new Set<string>();
  for (const s of now.film.sections) for (let i = 0; i < s.blocks.length; i++) {
    const f = now.finds.filter((x) => x.ref.section === s.id && x.ref.i === i).at(-1);
    if (s.id === ref.section && i === ref.i) { if (f?.look?.carry) return { on: true }; return f?.yours && !f.then && !f.look?.freeze && !f.look?.cutin && !f.look?.again && s.blocks[i].sound.mode !== "sync" && been.has(videoKey(f.url)) ? { on: false } : null; }
    if (f) for (const x of clipsOfFind(f)) been.add(videoKey(x.url));
  }
  return null;
}

/** Each clip that carries on, from where its video was last left. */
export function carried(film: ComputedFilm, finds: readonly Find[], clips: readonly FilmClip[], starts: ReadonlyMap<string, number>): { finds: Find[]; clips: FilmClip[] } {
  const left = new Map<string, number>(), from = new Map<Find, number>(), long = new Map<Find, number>();
  for (const s of film.sections) s.blocks.forEach((b, i) => {
    const find = finds.filter((f) => f.ref.section === s.id && f.ref.i === i).reduce<Find | undefined>((a, f) => (!a || f.at >= a.at ? f : a), undefined);
    if (!find) return;
    const all = clipsOfFind(find), on = onScreenS(b) / all.length;
    /* A title just before it is set over the clip's own seconds (src/film-title.ts, shareWith), so those are the next of the video and the shot goes on from them. */
    const before = s.blocks[i - 1], under = before && isTitleCard(before) && !b.own?.over && !find.look?.place && !find.look?.rate ? onScreenS(before) : 0;
    for (const f of all) {
      const k = videoKey(f.url), at = f.look?.carry ? (left.has(k) ? left.get(k)! + under : f.startS) : f.startS, secs = (f.look?.stop ?? on) * (f.look?.rate ?? 1);
      if (f.look?.carry) { from.set(find, r3(at)); long.set(find, secs); }
      /* One that is stopped is a frame of it, and the video hasn't gone on. */
      if (!f.look?.freeze) left.set(k, at + secs);
    }
  });
  if (!from.size) return { finds: [...finds], clips: [...clips] };
  return {
    finds: finds.map((f) => (from.has(f) ? { ...f, startS: from.get(f)! } : f)),
    clips: clips.flatMap((c) => {
      const f = c.stock ? [...from.keys()].find((x) => x.ref.section === c.ref.section && x.ref.i === c.ref.i && x.url === c.stock!.url) : undefined, starting = starts.get(c.key);
      /* A file they put on themselves has nothing to say where in the video it is from: it plays as it is. */
      if (!f || starting === undefined) return [c];
      const at = from.get(f)! - starting, end = c.durMs === null ? Infinity : c.durMs / 1000;
      return at >= -0.05 && at + long.get(f)! <= end + 0.35 ? [{ ...c, fromMs: Math.max(0, Math.round(at * 1000)) }] : [];
    }),
  };
}
