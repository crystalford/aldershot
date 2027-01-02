/**
 * ONE THING UNDONE, OR DONE AGAIN, AND THE REST KEPT (decision 141): the
 * film's script with that one thing in it or out of it, put in as any changed
 * script is (src/film-swap-store.ts), so the script before can be put back.
 *
 * And what was on the shot comes back with it. A shot whose clip was changed
 * left its file behind, and one whose line was rewritten left its recording;
 * both are still there under where the shot was, and are put on it again
 * rather than fetched or read out a second time.
 */
import { wantedOf } from "./home-fetch.ts";
import { asksIn, FINISH_DEFAULT, setFinish } from "./film-finish.ts";
import { getWide, isWideRule, setCount, setRoom, setWide } from "./film-wide.ts";
import { isLook, setLook } from "./picture-look.ts";
import { setStyle } from "./film-style.ts";
import { ulid } from "./id.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";
import { swapIn } from "./film-swap-store.ts";
import { ScriptError } from "./film-script.ts";
import { watchFilm, watchScript, type WatchFilm } from "./film-watch.ts";
import { partsOf, redone, type Redo } from "./film-write.ts";

type Project = { id: string; title: string | null };
/** A part put in, and where it was before the change, to look for what it had. */
type Back = { text: string; was: string; rec?: boolean };

/** One thing. False where the shot it is about isn't in the film any more. */
export async function undoOne(db: D1Database, project: Project, r: Redo, was?: { k: string; rec?: boolean }, at = Date.now()): Promise<boolean> {
  const plan = await getFilmPlan(db, project.id), now = plan && (await filmNow(db, project.id, plan)), script = now && redone(now, r);
  return Boolean(script) && (await swapped(db, project, script!, at)) && (await given(db, project.id, was && (r.do === "put" || r.do === "in") ? [{ text: r.text, was: was.k, rec: was.rec }] : [], at + 2), true);
}

/** Why the newest change was made, where an editor going over the film made it. */
export async function becauseNow(db: D1Database, projectId: string): Promise<Record<string, string> | null> {
  const row = await db.prepare("SELECT because FROM film_scripts WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(projectId).first<{ because: string | null }>();
  return row?.because ? (JSON.parse(row.because) as Record<string, string>) : null;
}

/** All of it: the film as a page last had it. */
export async function undoAll(db: D1Database, project: Project, was: WatchFilm, at = Date.now()): Promise<boolean> {
  const had = asksIn(was.asks.join("\n")), w = await getWide(db, project.id);
  if (!(await swapped(db, project, watchScript(was), at))) return false;
  /* A script says a finish and never that there is none (src/film-wide.ts, keepAsks): one the change put on is taken off here. */
  if (!had.finish) await setFinish(db, project.id, FINISH_DEFAULT, w.finish ?? FINISH_DEFAULT, at + 1);
  if (!had.room && w.room) await setRoom(db, project.id, "usual", at + 1);
  if (!had.match && w.match) await setWide(db, project.id, "match", false, at + 1);
  if (!had.loop && w.loop) await setWide(db, project.id, "loop", false, at + 1);
  if (!had.count && w.count) await setCount(db, project.id, "", at + 1);
  if (!had.dates && w.dates) await setWide(db, project.id, "dates", false, at + 1);
  /* And what a script can't say, each as it stood (decision 212). After the rest, since a finish brings the house look back with it. */
  for (const [k, v] of was.set ?? []) {
    if (isWideRule(k) && typeof v === "boolean") await setWide(db, project.id, k, v, at + 2);
    else if (k === "look" && isLook(v)) await setLook(db, project.id, v, at + 2);
    else if (k === "words" && typeof v === "string") await setStyle(db, project.id, v, at + 2);
  }
  return (await given(db, project.id, was.shots.map((s) => ({ text: s.t, was: s.k, rec: Boolean(s.r) })), at + 2), true);
}

async function swapped(db: D1Database, project: Project, script: string, at: number): Promise<boolean> {
  try { return Boolean(await swapIn(db, project.id, script, project.title || "Untitled", at, true)); }
  catch (e) { if (e instanceof ScriptError) return false; throw e; }
}

/** The files and the recordings those shots had, on them again, where nothing of theirs is on them now. */
async function given(db: D1Database, projectId: string, back: Back[], at: number): Promise<void> {
  const from = new Map<string, Back[]>();
  for (const b of back) if (/^[\w-]+:\d+$/.test(b.was)) from.set(b.text, [...(from.get(b.text) ?? []), b]);
  if (!from.size) return;
  const now = await filmNow(db, projectId, (await getFilmPlan(db, projectId))!), wants = wantedOf(now.film, now.finds, now.clips), out: D1PreparedStatement[] = [];
  for (const p of partsOf(now)) {
    const b = from.get(p.text)?.shift(), was = b?.was.split(":");
    if (!b || !was) continue;
    for (const w of wants)
      if (w.ref.section === p.section && w.ref.i === p.i)
        out.push(db
          .prepare(
            `INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, source_id, start_ms, note, own_sound, credit, from_url, licence, reel_id, cut, crop, look, quiet, word_cut, face, light)
             SELECT ?, project_id, ?, ?, r2_key, mime, dur_ms, 0, ?, source_id, start_ms, note, own_sound, credit, from_url, licence, reel_id, cut, crop, look, quiet, word_cut, face, light
             FROM film_clips WHERE project_id = ? AND section = ? AND block = ? AND from_url = ? AND cut IS ? ORDER BY created_at DESC, rowid DESC LIMIT 1`,
          )
          .bind(ulid(at), p.section, p.i, at, projectId, was[0], Number(was[1]), w.find.url, w.cut ?? null));
    if (b.rec && !now.takes.some((t) => t.ref.section === p.section && t.ref.i === p.i))
      out.push(db
        .prepare(
          `INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, verdict, reason, words, measured_ms, mime, layout, voice, in_ms, out_ms, trim, turned)
           SELECT ?, project_id, ?, ?, r2_key, dur_ms, ?, verdict, reason, words, measured_ms, mime, layout, voice, in_ms, out_ms, trim, turned
           FROM film_takes WHERE project_id = ? AND section = ? AND block = ? ORDER BY created_at DESC, rowid DESC LIMIT 1`,
        )
        .bind(ulid(at), p.section, p.i, at, projectId, was[0], Number(was[1])));
  }
  if (out.length) await db.batch(out);
}

/** What a page may ask, read closely: it is the film's own script that is changed by it. */
export type WatchAsk = { one: Redo; was?: { k: string; rec?: boolean } } | { all: WatchFilm; mark: string };
export function watchAsk(j: unknown): WatchAsk | null {
  const o = (j ?? {}) as Record<string, unknown>, str = (v: unknown, most = 20_000): v is string => typeof v === "string" && v.length <= most;
  if (o.do === "all") {
    const f = o.film as WatchFilm | undefined;
    if (!f || !Array.isArray(f.asks) || !Array.isArray(f.shots) || !f.shots.length || !str(o.mark, 40) || !f.asks.every((x) => str(x, 200)) || (f.set !== undefined && !(Array.isArray(f.set) && f.set.length <= 40 && f.set.every((x) => Array.isArray(x) && str(x[0], 40) && (typeof x[1] === "boolean" || str(x[1], 1000))))) || !f.shots.every((s) => s && str(s.k, 80) && str(s.t) && (s.h === undefined || str(s.h, 1000)))) return null;
    return { all: f, mark: o.mark };
  }
  const was = str(o.was, 80) ? { was: { k: o.was, rec: o.rec === true } } : {}, at = str(o.at, 80) ? { at: o.at } : {}, after = o.after === null || str(o.after) ? (o.after as string | null) : undefined;
  if (o.do === "put" && str(o.find) && str(o.text)) return { one: { do: "put", find: o.find, text: o.text, ...at }, ...was };
  if (o.do === "out" && str(o.find)) return { one: { do: "out", find: o.find, ...at } };
  if (o.do === "in" && str(o.text) && after !== undefined) return { one: { do: "in", text: o.text, after }, ...was };
  if (o.do === "move" && str(o.find) && after !== undefined) return { one: { do: "move", find: o.find, after, ...at } };
  return null;
}

/** The ask, done. `moved`: the film isn't the one the page has any more, so all of it isn't put back over what somebody else did since. */
export async function doWatch(db: D1Database, project: Project, ask: WatchAsk): Promise<"done" | "gone" | "moved"> {
  if ("one" in ask) return (await undoOne(db, project, ask.one, ask.was)) ? "done" : "gone";
  const plan = await getFilmPlan(db, project.id);
  if (!plan || watchFilm(await filmNow(db, project.id, plan)).mark !== ask.mark) return "moved";
  return (await undoAll(db, project, ask.all)) ? "done" : "gone";
}
