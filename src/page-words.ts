/**
 * THE WORDS ON A REAL PAGE, FOUND (decision 203; drawn by src/film-page.ts).
 *
 * Which photo they are to be found on, and which words, comes from the script
 * (`read "can not be used up"` in the photo's cue) or from the shot's page.
 * Where they are is read off the page by our own machine (container/page.mjs),
 * once, and kept by the photo's file and the words, so a script changed round
 * it keeps it. Words that aren't on the page are said not to be, and the photo
 * is shown as any photo is: nothing points at a place nobody found.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { clipOf, cutsOn, isPhoto, toldLook, type FilmClip } from "./film-clips.ts";
import type { Find } from "./film-crew.ts";
import type { PageLine } from "./film-page.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";

export const PAGE_SAY_MOST = 240, PAGES_AT_ONCE = 10;
/** What was asked of one photo, and what came of it. `hand` was typed on the shot's page. */
export interface PageKept { say: string; hand: boolean; w: number; h: number; lines: PageLine[]; done: boolean }
export const tidySay = (t: string): string => t.replace(/\s+/g, " ").trim().replace(/^["“”']+|["“”']+$/g, "").trim().slice(0, PAGE_SAY_MOST);

/** Kept rows, out of the one string they are read as. */
export function readPages(v: string | null | undefined): PageKept[] {
  try {
    const all = JSON.parse(v ?? "[]") as Array<{ say: string; hand: number; w: number | null; h: number | null; lines: string | null }>;
    return all.map((r) => ({ say: r.say, hand: !!r.hand, w: r.w ?? 0, h: r.h ?? 0, lines: r.lines ? (JSON.parse(r.lines) as PageLine[]) : [], done: r.lines !== null }));
  } catch { return []; }
}
/** The words to be found on a photo: the script's where it says, else what was typed on its shot. */
export const sayOn = (c: FilmClip, find: Find | null | undefined): string | null => (isPhoto(c) ? toldLook(c, find)?.read ?? c.pages?.filter((p) => p.hand).at(-1)?.say ?? null : null);
/** What came of looking for them: null while nobody has. */
export const pageOn = (c: FilmClip, find: Find | null | undefined): PageKept | null => { const say = sayOn(c, find); return say === null ? null : c.pages?.filter((p) => p.say === say && p.done).at(-1) ?? null; };

export function pagesToFind(film: ComputedFilm, clips: FilmClip[], finds: Find[]): Array<{ key: string; say: string }> {
  const seen = new Set<string>();
  return film.sections.flatMap((s) => s.blocks.flatMap((_, i) => {
    const ref = { section: s.id, i }, last = clipOf(clips, ref), find = finds.filter((f) => f.ref.section === s.id && f.ref.i === i).at(-1), on = cutsOn(clips, ref, find) ?? (last ? [last] : []);
    return on.flatMap((c) => { const say = sayOn(c, find), k = `${c.key} ${say}`; if (say === null || pageOn(c, find) || seen.has(k)) return []; seen.add(k); return [{ key: c.key, say }]; });
  }));
}

/** Ask for words on a photo, from its shot's page; none is to stop. */
export async function setPageSay(db: D1Database, projectId: string, key: string, say: string, now = Date.now()): Promise<void> {
  const t = tidySay(say);
  await db.prepare("DELETE FROM page_words WHERE project_id = ? AND r2_key = ? AND hand = 1 AND say <> ?").bind(projectId, key, t).run();
  if (t) await db.prepare("INSERT INTO page_words (project_id, r2_key, say, hand, created_at) VALUES (?, ?, ?, 1, ?) ON CONFLICT(project_id, r2_key, say) DO UPDATE SET hand = 1, created_at = excluded.created_at, lines = CASE WHEN lines = '[]' THEN NULL ELSE lines END").bind(projectId, key, t, now).run();
}

/** The machine: how big the page is, and the lines the words are on; no lines when they aren't on it. */
export type ReadPage = (key: string, say: string, on: string) => Promise<{ w: number; h: number; lines: PageLine[] }>;
export const readOn = (env: Env): ReadPage => async (key, say, on) => {
  const encoder = encoderFor(env, on), url = (await presignGet(env, key, 1800)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!encoder || !url) throw new Error("the machine that reads pages isn't running");
  const res = await encoder.fetch("http://container/page", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, say }), signal: AbortSignal.timeout(240_000) });
  const b = (await res.json().catch(() => null)) as { w?: unknown; h?: unknown; lines?: unknown; error?: string } | null, box = (l: unknown): l is PageLine => Array.isArray(l) && l.length === 4 && l.every((n) => typeof n === "number" && n >= 0 && n <= 1) && l[0] < l[2] && l[1] < l[3];
  if (!res.ok || typeof b?.w !== "number" || typeof b.h !== "number" || !(b.w > 0 && b.h > 0) || !Array.isArray(b.lines) || !b.lines.every(box)) throw new Error((b?.error ?? "").slice(0, 200) || `the page wasn't read (${res.status})`);
  return { w: b.w, h: b.h, lines: b.lines };
};

const AGAIN_MS = 5 * 60_000, STUCK_MS = 25 * 60_000;
export async function askPages(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: Pick<FilmNow, "film" | "clips" | "finds">, pressed = false, at = Date.now()): Promise<boolean> {
  if (!pagesToFind(now.film, now.clips, now.finds).length) return false;
  const last = await latestJobFor(db, projectId, userId, ["page"]);
  if (last && ((!pressed && last.state === "failed" && at - (last.finished_at ?? last.created_at) < AGAIN_MS) || ((last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS))) return false;
  const job = await createJob(db, { user_id: userId, type: "page", ref_id: projectId });
  await send({ type: "film-page", jobId: job.id, userId, projectId });
  return true;
}
/** Read the next few, and say how many are left. */
export async function runPages(env: Pick<Env, "DB"> & Partial<Env>, userId: string, projectId: string, o: { read?: ReadPage; onProgress?: (done: number, of: number) => Promise<unknown> } = {}): Promise<{ done: number; left: number }> {
  const db = env.DB, own = await db.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(db, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const now = await filmNow(db, projectId, plan), all = pagesToFind(now.film, now.clips, now.finds), mine = all.slice(0, PAGES_AT_ONCE);
  let done = 0, why: unknown = null;
  for (const p of mine) {
    try {
      const got = await (o.read ?? readOn(env as Env))(p.key, p.say, `film-${projectId}`);
      await db.prepare("INSERT INTO page_words (project_id, r2_key, say, hand, w, h, lines, created_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?) ON CONFLICT(project_id, r2_key, say) DO UPDATE SET w = excluded.w, h = excluded.h, lines = excluded.lines, created_at = excluded.created_at").bind(projectId, p.key, p.say, got.w, got.h, JSON.stringify(got.lines), Date.now()).run();
      done++;
    } catch (e) { why = e; }
    await o.onProgress?.(done, mine.length);
  }
  if (!done && why) throw why;
  return { done, left: all.length - done };
}
