/**
 * THE VIDEO A FILM IS TO BE CUT LIKE (src/film-rhythm.ts, decision 146):
 * where its file comes from, going through it once, and what of it is put on
 * the film.
 *
 * THREE WAYS IN. A file the person has; a film on the Internet Archive, which
 * lets anyone copy it; or a YouTube link, which only the person's own
 * computer fetches (invariant 9), where they have one that does.
 *
 * THE FILE GOES as soon as it is measured. What is kept is a handful of
 * numbers, and nothing that could be played.
 */
import type { Env } from "./env.ts";
import { applyEdits, becauseOf } from "./film-edit.ts";
import { encoderFor } from "./encode.ts";
import { ulid } from "./id.ts";
import { presignGet } from "./r2sign.ts";
import { meter } from "./usage.ts";
import { archiveOpen, type Fetcher } from "./stock-archive.ts";
import { fetchable, type FetchJob } from "./home-fetch.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";
import { swapIn } from "./film-swap-store.ts";
import { setRoom } from "./film-wide.ts";
import { watchFilm } from "./film-watch.ts";
import { stepper } from "./job-steps.ts";
import { keepError } from "./site-errors.ts";
import { rhythmSection } from "./film-rhythm-job.ts";
import { readHeard, rhythmOf, takeOn, type Rhythm } from "./film-rhythm.ts";

export const RHYTHM_MAX_BYTES = 300 * 1024 * 1024;
/** How much of a link the person's computer is asked for: enough to hear how it goes, and quick to send. */
export const RHYTHM_FETCH_S = 6 * 60;
const LOOK_MS = 10 * 60 * 1000, STALE_MS = 40 * 60 * 1000;

export interface RhythmRow { id: string; name: string; url: string | null; key: string | null; rhythm: Rhythm | null; why: string | null; askedAt: number }
type Row = { id: string; name: string; url: string | null; r2_key: string | null; rhythm: string | null; why: string | null; asked_at: number };
const COLS = "id, name, url, r2_key, rhythm, why, asked_at";
const rowOf = (r: Row): RhythmRow => ({ id: r.id, name: r.name, url: r.url, key: r.r2_key, rhythm: r.rhythm ? (JSON.parse(r.rhythm) as Rhythm) : null, why: r.why, askedAt: r.asked_at });
/** The last few this film was held against, newest first. */
export const rhythmsOf = async (db: D1Database, projectId: string): Promise<RhythmRow[]> =>
  ((await db.prepare(`SELECT ${COLS} FROM film_rhythms WHERE project_id = ? ORDER BY created_at DESC, id DESC LIMIT 6`).bind(projectId).all<Row>()).results ?? []).map(rowOf);


const ARCHIVE = /^https?:\/\/(?:www\.)?archive\.org\/(?:details|embed)\/([\w.-]+)/i;
export const archiveId = (url: string): string | null => ARCHIVE.exec(url.trim())?.[1] ?? null;

export type Asked = { id: string; /** It can be gone through now; otherwise it waits for the person's computer. */ go: boolean } | { problem: "link" | "computer" };
/** One asked for by its link. `fetcher`: the person has a computer that fetches. */
export async function askRhythm(db: D1Database, userId: string, projectId: string, url: string, fetcher: boolean, now = Date.now()): Promise<Asked> {
  const link = url.trim(), item = archiveId(link);
  if (!item && !(fetchable(link) && /(?:youtube\.com|youtu\.be)/i.test(link))) return { problem: "link" };
  if (!item && !fetcher) return { problem: "computer" };
  const id = ulid(now), name = item ? item.replace(/[-_]+/g, " ") : "The video you linked";
  const steps = [db.prepare("INSERT INTO film_rhythms (id, user_id, project_id, name, url, asked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, userId, projectId, name, link, now, now)];
  if (!item) {
    const job = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
    steps.push(db.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, created_at) VALUES (?, ?, ?, ?, 0, ?, 0, ?, 0, ?)").bind(job, userId, projectId, rhythmSection(id), link, RHYTHM_FETCH_S, now));
  }
  await db.batch(steps);
  return { id, go: Boolean(item) };
}
/** One given as a file, already kept. */
export async function keepRhythmFile(db: D1Database, userId: string, projectId: string, id: string, name: string, key: string, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_rhythms (id, user_id, project_id, name, r2_key, asked_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, userId, projectId, name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/\s+/g, " ").trim().slice(0, 80) || "Your video", key, now, now).run();
}
/** The person's computer has sent it. Null when there is nothing waiting for it. */
export async function rhythmArrived(db: D1Database, j: Pick<FetchJob, "section" | "r2_key" | "project_id" | "title">, now = Date.now()): Promise<string | null> {
  const id = j.section.slice("rhythm-".length);
  const r = await db.prepare("UPDATE film_rhythms SET r2_key = ?, why = NULL, asked_at = ? WHERE id = ? AND project_id = ? AND rhythm IS NULL").bind(j.r2_key, now, id, j.project_id).run();
  return (r.meta?.changes ?? 0) > 0 ? id : null;
}

export const RHYTHM_PROBLEMS = {
  copy: "The video couldn’t be copied from the Internet Archive. Try again in a minute.",
  machine: "The render machine couldn’t be reached, so it wasn’t gone through. Try again in a minute.",
  updating: "The render machine is being updated. Try again in half an hour.",
  read: "The video came in and couldn’t be read. Try another copy of it.",
  uncut: "It is hardly cut at all, so there is no rhythm in it to take.",
  stopped: "It stopped before it finished. Try it again.",
} as const;

export type RhythmState = "waiting" | "working" | "ready" | "failed";
export function rhythmNow(r: RhythmRow, job: Pick<FetchJob, "status" | "error"> | null, now = Date.now()): { state: RhythmState; why: string | null } {
  if (r.rhythm) return { state: "ready", why: null };
  if (r.why) return { state: "failed", why: r.why };
  if (!r.key && job) return job.status === "failed" ? { state: "failed", why: `Your computer couldn’t fetch it. ${job.error ?? ""}`.trim() } : { state: "waiting", why: null };
  return now - r.askedAt > STALE_MS ? { state: "failed", why: RHYTHM_PROBLEMS.stopped } : { state: "working", why: null };
}

/** The call to the render machine, passed in so a test can stand in for it. */
export type GoThrough = (env: Env, name: string, key: string) => Promise<unknown>;
class NoMachine extends Error {}
class OldMachine extends Error {}
const THROUGH: GoThrough = async (env, name, key) => {
  const encoder = encoderFor(env, name);
  if (!encoder) throw new NoMachine("no render machine");
  try {
    const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
    if (!url) throw new Error("couldn't give the machine a way to read the file");
    const res = await encoder.fetch("http://container/rhythm", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }), signal: AbortSignal.timeout(LOOK_MS) });
    if (res.status === 404) throw new OldMachine("the render machine is still the version from before the last update");
    if (!res.ok) throw new Error(`the render machine answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
    return await res.json();
  } finally {
    await encoder.release?.().catch(() => undefined);
  }
};

/** Gone through once. Every way it can not happen leaves a sentence on the row, and the file is gone whichever way it went. */
export async function runRhythm(env: Pick<Env, "DB" | "MEDIA"> & Partial<Env>, msg: { userId: string; projectId: string; id: string; jobId: string }, through: GoThrough = THROUGH, get: Fetcher = (u, init) => fetch(u, init)): Promise<boolean> {
  const db = env.DB, step = stepper(db, msg.jobId);
  const row = await db.prepare(`SELECT ${COLS.split(", ").map((c) => `r.${c}`).join(", ")} FROM film_rhythms r JOIN v2_projects p ON p.id = r.project_id WHERE r.id = ? AND r.project_id = ? AND p.user_id = ? AND p.deleted_at IS NULL`).bind(msg.id, msg.projectId, msg.userId).first<Row>();
  if (!row) throw new Error("that video isn't here any more");
  if (row.rhythm) return true;
  const fail = async (why: string, because: string | null): Promise<boolean> => {
    if (because) {
      console.log(`[film-rhythm] ${msg.id}: ${because}`);
      await keepError(db, { where: "job film-rhythm", message: because.replace(/https?:\/\/\S+/g, "<address>"), userId: msg.userId });
    }
    await db.prepare("UPDATE film_rhythms SET why = ? WHERE id = ?").bind(why, msg.id).run();
    return false;
  };
  let key = row.r2_key;
  if (!key) {
    const item = row.url ? archiveId(row.url) : null;
    if (!item) return fail(RHYTHM_PROBLEMS.stopped, "nothing to go through: no file and no Archive item");
    await step("copying it in", 0, 10);
    const got = await archiveOpen(get, item, RHYTHM_MAX_BYTES);
    if ("problem" in got) return fail(RHYTHM_PROBLEMS.copy, `the Archive said ${got.problem}`);
    key = `u/${msg.userId}/films/${msg.projectId}/rhythm/${msg.id}.mp4`;
    try {
      const exact = new FixedLengthStream(got.size), piped = got.body.pipeTo(exact.writable);
      await Promise.all([env.MEDIA.put(key, exact.readable, { httpMetadata: { contentType: "video/mp4" } }), piped]);
    } catch (e) {
      return fail(RHYTHM_PROBLEMS.copy, `the copy stopped, ${e instanceof Error ? e.message : String(e)}`);
    }
    await db.prepare("UPDATE film_rhythms SET r2_key = ?, name = ? WHERE id = ?").bind(key, got.item.title.slice(0, 80), msg.id).run();
  }
  await step("watching how it is cut", 4, 10);
  const started = Date.now();
  let said: unknown;
  try {
    said = await through(env as Env, `rhythm-${msg.id}`, key);
  } catch (e) {
    if (!(e instanceof NoMachine)) await meter(db, { user_id: msg.userId, job_type: "rhythm", cpu_ms: Date.now() - started, outcome: "failed" }).catch(() => undefined);
    const old = e instanceof OldMachine || e instanceof NoMachine;
    /* The machine not being there is no fault of the file's: it is kept for another try. */
    if (!old) await env.MEDIA.delete(key).catch(() => undefined);
    return fail(e instanceof NoMachine ? RHYTHM_PROBLEMS.machine : e instanceof OldMachine ? RHYTHM_PROBLEMS.updating : RHYTHM_PROBLEMS.read, e instanceof Error ? e.message : String(e));
  }
  await meter(db, { user_id: msg.userId, job_type: "rhythm", cpu_ms: Date.now() - started, outcome: "found" }).catch(() => undefined);
  await env.MEDIA.delete(key).catch(() => undefined);
  const heard = readHeard(said), rhythm = heard && rhythmOf(heard);
  if (!heard) return fail(RHYTHM_PROBLEMS.read, `the machine answered something that isn't how a video is cut: ${JSON.stringify(said).slice(0, 200)}`);
  if (!rhythm) return fail(RHYTHM_PROBLEMS.uncut, null);
  await db.prepare("UPDATE film_rhythms SET rhythm = ?, why = NULL, r2_key = NULL WHERE id = ?").bind(JSON.stringify(rhythm), msg.id).run();
  return true;
}
/** One that failed, asked for again: true when there is something to go through now. */
export async function rhythmAgain(db: D1Database, projectId: string, id: string, now = Date.now()): Promise<"go" | "waits" | null> {
  const r = await db.prepare(`SELECT ${COLS} FROM film_rhythms WHERE id = ? AND project_id = ? AND rhythm IS NULL`).bind(id, projectId).first<Row>();
  if (!r) return null;
  await db.prepare("UPDATE film_rhythms SET why = NULL, asked_at = ? WHERE id = ?").bind(now, id).run();
  if (r.r2_key || (r.url && archiveId(r.url))) return "go";
  await db.prepare("UPDATE home_fetch_jobs SET status = 'queued', tries = 0, error = NULL, again_at = NULL, not_before = NULL WHERE project_id = ? AND section = ? AND status = 'failed'").bind(projectId, rhythmSection(id)).run();
  return "waits";
}

/** What of it this film takes on, put on it: one change of script, each with why, and the room as the film's rule. True when something is different. */
export async function putRhythm(db: D1Database, project: { id: string; title: string | null }, id: string, at = Date.now()): Promise<boolean> {
  const r = (await db.prepare(`SELECT ${COLS} FROM film_rhythms WHERE id = ? AND project_id = ? AND rhythm IS NOT NULL`).bind(id, project.id).first<Row>()) ?? null, plan = r && (await getFilmPlan(db, project.id));
  if (!r || !plan) return false;
  const now = await filmNow(db, project.id, plan), film = watchFilm(now), taken = takeOn(film, rowOf(r).rhythm!, now.wide?.room ?? "usual");
  let did = false;
  if (taken.edits.length) {
    const done = applyEdits(film, taken.edits, project.title || "Untitled");
    if (done.did.length && (await swapIn(db, project.id, done.script, project.title || "Untitled", at, true))) {
      await db.prepare("UPDATE film_scripts SET because = ? WHERE id = (SELECT id FROM film_scripts WHERE project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1)").bind(JSON.stringify(becauseOf(film, done.did)), project.id).run();
      did = true;
    }
  }
  if (taken.room) did = (await setRoom(db, project.id, taken.room, at + 1)) || did;
  return did;
}
