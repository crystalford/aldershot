/**
 * WHAT IS LINKED IN AN OPEN LIBRARY, BROUGHT IN BY US (src/open-places.ts,
 * decision 281): a photograph as it is, and a video as the one stretch of it
 * a shot wants, cut out where it lies so a film of a gigabyte is a few
 * seconds' work. It goes on its shot the way a clip from the person's own
 * computer does, in the same list, with whose it is and its terms.
 *
 * WHEN IT CAN'T BE: a library that doesn't answer is asked again later, three
 * times; a video that doesn't say it is free is left to the person's
 * computer, which is where it would have gone; a photograph that can't be had
 * says why on its shot.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { PHOTO_MAX_BYTES } from "./film-clips.ts";
import { putOnShot } from "./home-arriving.ts";
import { MAX_TRIES, type FetchedFile, type FetchJob } from "./home-fetch.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import { openPlace, openVideo, PLACE_NAMES, type OpenPlace } from "./open-places.ts";
import type { JobMessage } from "./queue.ts";
import { putFromResponse } from "./r2stream.ts";
import { commonsFetch, commonsRow } from "./stock-commons.ts";

/** One that has been going this long was lost with the machine doing it. */
export const OPEN_LOST_MS = 8 * 60_000;
/** How long before a library that didn't answer is asked again. */
export const OPEN_AGAIN_MS = [60_000, 10 * 60_000];
/** So many in one go: the rest are asked for by the next. */
export const OPEN_AT_ONCE = 10;
const DUE = "ours = 1 AND project_id = ?1 AND ((status = 'queued' AND (again_at IS NULL OR again_at <= ?2)) OR (status = 'claimed' AND claimed_at < ?3))";

/** Anything of a film's that is ours to get, asked for. One from before there was this, which the computer had and couldn't get or hasn't got to, is ours now. Returns how many there are. */
export async function askOpen(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now = Date.now()): Promise<number> {
  const old = ((await db.prepare("SELECT id, url FROM home_fetch_jobs WHERE project_id = ? AND user_id = ? AND ours IS NULL AND status IN ('queued', 'failed') AND mission_id IS NULL AND ledger_id IS NULL AND section NOT LIKE 'material-%' AND section NOT LIKE 'rhythm-%'").bind(projectId, userId).all<{ id: string; url: string }>()).results ?? []).filter((r) => openPlace(r.url));
  if (old.length) await db.prepare("UPDATE home_fetch_jobs SET ours = 1, status = 'queued', tries = 0, error = NULL, again_at = NULL, claimed_at = NULL WHERE id IN (SELECT value FROM json_each(?)) AND status IN ('queued', 'failed')").bind(JSON.stringify(old.map((r) => r.id))).run();
  const n = Number((await db.prepare(`SELECT COUNT(*) AS n FROM home_fetch_jobs WHERE ${DUE}`).bind(projectId, now, now - OPEN_LOST_MS).first<{ n: number }>())?.n ?? 0);
  if (!n) return 0;
  const j = await latestJobFor(db, projectId, userId, ["open"]);
  if (j && (j.state === "queued" || j.state === "running") && now - j.created_at < OPEN_LOST_MS) return n;
  const job = await createJob(db, { user_id: userId, type: "open", ref_id: projectId });
  await send({ type: "film-open", jobId: job.id, userId, projectId });
  return n;
}

/** What the job does outside the database, for a test to stand in for. */
export interface OpenHands {
  get: (url: string, init?: RequestInit) => Promise<Response>;
  /** That stretch of a video, as an MP4. */
  cut(from: string, startS: number, endS: number): Promise<Response>;
}
export const openHands = (env: Env, userId: string): OpenHands => ({
  get: (u, init) => fetch(u, init),
  async cut(url, from, to) {
    const machine = encoderFor(env, `film-open-${userId}`);
    if (!machine) throw new Error("There is no machine to cut it with");
    return await machine.fetch("http://container/part", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, from, to }), signal: AbortSignal.timeout(5 * 60_000) });
  },
});

type Got = { file: FetchedFile; key: string; bytes: number; seconds: number | null } | { again: string } | { no: string } | { theirs: true };
async function bring(env: Pick<Env, "MEDIA">, j: FetchJob, p: OpenPlace, hands: OpenHands, now: number): Promise<Got> {
  const where = PLACE_NAMES[p.at], base = `u/${j.user_id}/films/${j.project_id}/clips/${j.section}-${j.block}-${now}`;
  if (p.at === "commons" && p.photo) {
    const got = await commonsFetch(hands.get as typeof fetch, p.name, PHOTO_MAX_BYTES);
    if ("problem" in got) return got.problem === "caway" ? { again: `${where} didn’t answer` } : { no: `${where} has no photo there that is free to use and that this can show. Save it and add it by hand, or pick another` };
    const key = `${base}.${got.mime === "image/png" ? "png" : "jpg"}`, row = commonsRow(got.picture);
    await env.MEDIA.put(key, got.bytes, { httpMetadata: { contentType: got.mime } });
    return { file: { mime: got.mime, photo: true, credit: row.credit, licence: row.licence, note: row.note }, key, bytes: got.bytes.byteLength, seconds: null };
  }
  const v = await openVideo(hands.get, p, now);
  if (v === "theirs") return { theirs: true };
  if (v === "away") return { again: `${where} didn’t answer` };
  if (v === "gone") return { no: `There is no video at that page on ${where}` };
  const from = j.from_s ?? 0, res = await hands.cut(v.from, from, j.to_s ?? from + 15);
  if (!res.ok || !res.body) {
    const why = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `the machine answered ${res.status}`;
    return res.status === 422 ? { no: why } : { again: why };
  }
  const key = `${base}.mp4`, bytes = await putFromResponse(env.MEDIA, key, res, { contentType: "video/mp4" });
  return { file: { mime: "video/mp4", photo: false, credit: v.credit, licence: v.licence, note: v.note }, key, bytes, seconds: Number(res.headers.get("x-seconds")) || null };
}

/** Each that is due, one after another. One that can't be had holds nobody else up. */
export async function runOpen(env: Pick<Env, "DB" | "MEDIA">, o: { userId: string; projectId: string }, hands: OpenHands, clock = Date.now): Promise<{ put: number; failed: number; left: number }> {
  const db = env.DB, due = async () => ((await db.prepare(`SELECT * FROM home_fetch_jobs WHERE ${DUE} ORDER BY created_at, rowid LIMIT ${OPEN_AT_ONCE + 1}`).bind(o.projectId, clock(), clock() - OPEN_LOST_MS).all<FetchJob>()).results ?? []).filter((j) => j.user_id === o.userId);
  let put = 0, failed = 0;
  const all = await due();
  for (const j of all.slice(0, OPEN_AT_ONCE)) {
    const t = clock(), took = await db.prepare("UPDATE home_fetch_jobs SET status = 'claimed', claimed_at = ? WHERE id = ? AND ours = 1 AND (status = 'queued' OR (status = 'claimed' AND claimed_at < ?))").bind(t, j.id, t - OPEN_LOST_MS).run();
    if (!took.meta.changes) continue;
    const p = openPlace(j.url), set = (sql: string, ...v: unknown[]) => db.prepare(`UPDATE home_fetch_jobs SET claimed_at = NULL, ${sql} WHERE id = ? AND status = 'claimed'`).bind(...v, j.id).run();
    const got: Got = p ? await bring(env, j, p, hands, t).catch((e): Got => { console.error(`[open] ${j.id}`, e); return { again: (e instanceof Error ? e.message : String(e)).slice(0, 200) }; }) : { theirs: true };
    if ("theirs" in got) { await set("status = 'queued', ours = 0"); continue; }
    if ("no" in got || ("again" in got && j.tries + 1 >= MAX_TRIES)) { failed++; await set("status = 'failed', tries = tries + 1, error = ?", "no" in got ? got.no : got.again); continue; }
    if ("again" in got) { await set("status = 'queued', tries = tries + 1, error = ?, again_at = ?", got.again, clock() + OPEN_AGAIN_MS[Math.min(j.tries, OPEN_AGAIN_MS.length - 1)]!); continue; }
    await db.prepare("UPDATE home_fetch_jobs SET status = 'done', r2_key = ?, bytes = ?, seconds = ?, done_at = ?, error = NULL WHERE id = ?").bind(got.key, got.bytes, got.seconds, clock(), j.id).run();
    const on = await putOnShot(db, { ...j, status: "done", r2_key: got.key, bytes: got.bytes, seconds: got.seconds }, got.file);
    if (on.put.onShot) put++;
  }
  return { put, failed, left: Math.max(0, all.length - OPEN_AT_ONCE) };
}
