/**
 * WHAT CLAUDE CHANGED, AS ONE SET, UNTIL SOMEBODY ANSWERS IT (decision 212).
 *
 * The first change a connected chat makes to a film keeps the film as it was
 * just before. Everything after that is in the same set, however many calls
 * it takes and however long, until the person keeps it or puts it back. The
 * film's page says so at the top of the list, with what is different.
 *
 * WHY IT IS KEPT HERE AND NOT BY THE PAGE. What was different since a page
 * was last open was remembered by that one browser, and said for twenty
 * seconds (src/ui/pages/film-watch.ts). Changes made while he was out, or
 * looked at from another machine, were never shown as changes at all.
 *
 * WORKED OUT FROM THE FILM (src/film-watch.ts, filmChanges) and never from
 * what a chat says it did. A call that changed nothing starts no set, and a
 * set there is nothing left of settles itself: otherwise the person's own
 * next edit would be said to be Claude's.
 */
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { filmChanges, watchFilm, type WatchFilm } from "./film-watch.ts";
import { doWatch } from "./film-watch-store.ts";
import { editShots, quoted } from "./film-edit.ts";
import { ulid } from "./id.ts";
import { setAnswered } from "./taste.ts";

export interface OpenSet { id: string; at: number; film: WatchFilm }
export interface SetNow { id: string; at: number; /** How many things are different. */ n: number; /** The first few, in words, each with the line it is on. */ says: string[]; /** The film they were worked out from: an answer about another one isn't taken. */ mark: string }
export const SET_SAYS_MOST = 4;

const filmAs = async (db: D1Database, projectId: string): Promise<WatchFilm | null> => {
  const plan = await getFilmPlan(db, projectId);
  return plan ? watchFilm(await filmNow(db, projectId, plan)) : null;
};

export async function openSet(db: D1Database, projectId: string): Promise<OpenSet | null> {
  const r = await db.prepare("SELECT id, film, opened_at FROM film_sets WHERE project_id = ? AND settled_at IS NULL ORDER BY opened_at DESC, rowid DESC LIMIT 1").bind(projectId).first<{ id: string; film: string; opened_at: number }>();
  return r ? { id: r.id, at: r.opened_at, film: JSON.parse(r.film) as WatchFilm } : null;
}

/** Do something to a film, and where it changed it and no set is open, open one on the film as it was before. */
export async function inSet<T>(db: D1Database, projectId: string, work: () => Promise<T>, at = Date.now()): Promise<T> {
  const was = (await openSet(db, projectId)) ? null : await filmAs(db, projectId), out = await work();
  if (was && (await filmAs(db, projectId))?.mark !== was.mark)
    await db.prepare("INSERT INTO film_sets (id, project_id, film, opened_at) SELECT ?1, ?2, ?3, ?4 WHERE NOT EXISTS (SELECT 1 FROM film_sets WHERE project_id = ?2 AND settled_at IS NULL)").bind(ulid(at), projectId, JSON.stringify(was), at).run();
  return out;
}

const settle = (db: D1Database, id: string, how: "kept" | "back" | "none", at: number): Promise<unknown> =>
  db.prepare("UPDATE film_sets SET settled_at = ?, how = ? WHERE id = ? AND settled_at IS NULL").bind(at, how, id).run();

/** The open set as it stands against the film, or null where there is none. */
export async function setNow(db: D1Database, projectId: string, now: FilmNow, at = Date.now()): Promise<SetNow | null> {
  const set = await openSet(db, projectId);
  if (!set) return null;
  const film = watchFilm(now), { steps } = filmChanges(set.film, film, Infinity), shots = new Map(editShots(film).map((s) => [s.k, s.words]));
  if (!steps.length) { await settle(db, set.id, "none", at); return null; }
  return { id: set.id, at: set.at, n: steps.length, says: steps.slice(0, SET_SAYS_MOST).map((s) => { const w = s.did === "changed" ? shots.get(s.now ?? "") : ""; return w ? `${s.says}: ${quoted(w)}` : s.says; }), mark: film.mark! };
}

/** Kept, or all of it put back. `moved`: the film isn't the one the answer was about, or the set isn't the open one, and nothing is done. */
export async function answerSet(db: D1Database, project: { id: string; title: string | null }, id: string, mark: string, how: "keep" | "back", at = Date.now(), /** Whose answer it is, for what they like to be learned from it. */ userId?: string): Promise<"done" | "moved" | "gone"> {
  const set = await openSet(db, project.id);
  if (!set || set.id !== id) return "moved";
  if (how === "keep") {
    const now = await filmAs(db, project.id);
    if (now?.mark !== mark) return "moved";
    await settle(db, id, "kept", at);
    if (userId) await setAnswered(db, userId, project.id, set.film, now, true, at);
    return "done";
  }
  const now = await filmAs(db, project.id), did = await doWatch(db, project, { all: set.film, mark });
  if (did === "done") { await settle(db, id, "back", at); if (userId && now) await setAnswered(db, userId, project.id, set.film, now, false, at); }
  return did;
}
