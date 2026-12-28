/**
 * THE SAME VIDEO, ANOTHER PART OF IT, IS THE SAME FILE (decision 147). A clip
 * whose start or end is moved in the script is another picture to the film
 * (src/film-store.ts, stillTrue), and the file that was on the shot was left
 * behind: it was fetched all over again to play a second later. A file has
 * room either side of the part that was asked for (src/home-fetch.ts, LEAD_S),
 * so where the new part is inside the file that is here, that file is put on
 * the shot, starting where the script now says.
 *
 * The list of what is to be fetched does the same by its own record of what it
 * fetched (src/home-arriving.ts, tidyList), when a page is next opened. This is
 * for an edge pulled on the timeline (src/film-edge-store.ts): whoever has hold
 * of it is looking at it, and the file can be one nobody fetched.
 *
 * Where it isn't in the file, or nobody knows how long the file is, nothing is
 * put on, and it is fetched as it always was.
 */
import { clipsOfFind, type Find } from "./film-crew.ts";
import { isPhoto, type FilmClip } from "./film-clips.ts";
import { wantedOf } from "./home-fetch.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { ulid } from "./id.ts";

interface Film { film: ComputedFilm; finds: Find[]; clips: FilmClip[] }
type Ref = { section: string; i: number };
const at = (r: Ref): string => `${r.section}:${r.i}`;
const newest = (finds: Find[], r: Ref): Find | undefined => { let out: Find | undefined; for (const f of finds) if (at(f.ref) === at(r) && (!out || f.at >= out.at)) out = f; return out; };
/** How far short of its part a file can be: its last frame is held for as long. */
const SHORT_MS = 300;

/** For each clip the film as it is now would send for, the file that was on the shot before and where in it the new part starts, in milliseconds. */
export function sameFiles(was: Film, now: Film, from: ReadonlyMap<string, string>): Array<{ clip: string; to: Ref; cut: number | null; startMs: number; heard: boolean; look: Find["look"] | null; crop: Find["crop"] | null }> {
  return wantedOf(now.film, now.finds, now.clips).flatMap((w) => {
    const k = from.get(at(w.ref));
    if (!k) return [];
    const had = was.clips.filter((c) => at(c.ref) === k && c.stock?.url === w.find.url && !isPhoto(c)), old = newest(was.finds, { section: k.slice(0, k.lastIndexOf(":")), i: Number(k.slice(k.lastIndexOf(":") + 1)) });
    const c = had.filter((x) => (x.cut ?? 0) === (w.cut ?? 0)).at(-1) ?? had.at(-1), part = c && old && clipsOfFind(old)[c.cut ?? 0];
    if (!c || !part || part.url !== w.find.url || !c.durMs) return [];
    /* Counted from where the file was playing from, which is not always where the script said: somebody can have moved it since. */
    const startMs = Math.round((c.words?.toldMs ?? c.fromMs) + (w.find.startS - part.startS) * 1000), long = (w.find.tillS !== undefined ? w.find.tillS - w.find.startS : w.shotS) * 1000 * (w.find.look?.rate ?? 1);
    return startMs < 0 || startMs + long > c.durMs + SHORT_MS ? [] : [{ clip: c.id, to: w.ref, cut: w.cut ?? null, startMs, heard: w.spoken, look: w.find.look ?? null, crop: w.find.crop ?? null }];
  });
}

/** Those files, on their shots. */
export async function keepFiles(db: D1Database, projectId: string, was: Film, now: Film, from: ReadonlyMap<string, string>, when: number): Promise<number> {
  const kept = sameFiles(was, now, from);
  if (kept.length)
    await db.batch(kept.map((k) => db
      .prepare(
        `INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, source_id, start_ms, note, own_sound, credit, from_url, licence, reel_id, cut, crop, look, quiet, word_cut, face, light)
         SELECT ?, project_id, ?, ?, r2_key, mime, dur_ms, 0, ?, source_id, ?, note, ?, credit, from_url, licence, reel_id, ?, ?, ?, quiet, word_cut, face, light
         FROM film_clips WHERE id = ? AND project_id = ?`,
      )
      .bind(ulid(when), k.to.section, k.to.i, when, k.startMs, k.heard ? 1 : 0, k.cut, k.crop ? JSON.stringify(k.crop) : null, k.look ? JSON.stringify(k.look) : null, k.clip, projectId)));
  return kept.length;
}
