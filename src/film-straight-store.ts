/** A recording of the whole script, kept, listened to and put on its lines (src/film-straight.ts says how the lines are found). */
import { audioKeyFor, extractAudio } from "./audio.ts";
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { pieceOf, sortReading, type HeardWord } from "./film-straight.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";
import { askTakes } from "./film-take-run.ts";
import { addFilmTake, filmTakes, linesOf } from "./film-takes.ts";
import type { BlockRef } from "./film-needs.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";
import { transcribeObject } from "./transcribe.ts";
import { meter } from "./usage.ts";

/** What a recording may be: what phones, recorders and browsers make. A video is listened to and its picture left alone. */
export const STRAIGHT_MIMES: Readonly<Record<string, string>> = {
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/m4a": "m4a", "audio/aac": "aac", "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/webm": "webm", "audio/ogg": "ogg", "audio/flac": "flac", "audio/x-flac": "flac", "audio/amr": "amr", "audio/3gpp": "3gp",
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/3gpp": "3gp",
};
/** The same by its name, for a phone that doesn't say what a file is. */
export const straightExt = (mime: string, name: string): string | null => STRAIGHT_MIMES[mime.split(";")[0].trim().toLowerCase()] ?? (Object.values(STRAIGHT_MIMES).includes((/\.([a-z0-9]{2,4})$/i.exec(name)?.[1] ?? "").toLowerCase()) ? /\.([a-z0-9]{2,4})$/i.exec(name)![1].toLowerCase() : null);
/** As much as one request carries. */
export const STRAIGHT_MOST_BYTES = 95 * 1024 * 1024;

/** What came of one: each line it was read for with its takes, what wasn't found, and what was said that isn't in the script. `text` is the line as it was then. */
export interface StraightDone { secs: number; lines: Array<{ ref: BlockRef; text: string; keys: string[] }>; missed: Array<{ ref: BlockRef; text: string }>; asides: Array<{ text: string; key: string; after: string | null }> }
export interface Straight { id: string; at: number; done: StraightDone | null }

export async function keepStraight(db: D1Database, r: { id: string; userId: string; projectId: string; key: string }, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_straights (id, user_id, project_id, r2_key, created_at) VALUES (?, ?, ?, ?, ?)").bind(r.id, r.userId, r.projectId, r.key, now).run();
}
/** The newest of a video's. */
export async function latestStraight(db: D1Database, userId: string, projectId: string): Promise<Straight | null> {
  const r = await db.prepare("SELECT id, done, created_at FROM film_straights WHERE user_id = ? AND project_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(userId, projectId).first<{ id: string; done: string | null; created_at: number }>();
  return r ? { id: r.id, at: r.created_at, done: r.done ? (JSON.parse(r.done) as StraightDone) : null } : null;
}
const STUCK_MS = 40 * 60_000;
export async function straightGoing(db: D1Database, userId: string, projectId: string, at = Date.now()): Promise<{ state: string; going: boolean; pct: number; says: string | null; error: string | null } | null> {
  const j = await latestJobFor(db, projectId, userId, ["straight"]);
  return j ? { state: j.state, going: (j.state === "queued" || j.state === "running") && at - j.created_at < STUCK_MS, pct: j.pct, says: j.stage_label ?? null, error: j.state === "failed" ? j.error : null } : null;
}
/** Changes when there is something new to see on the page. */
export const straightStamp = (job: Awaited<ReturnType<typeof straightGoing>>, last: Straight | null): string => [job?.state ?? "", Math.round(job?.pct ?? 0), last?.id ?? "", last?.done ? 1 : 0].join("-");
export async function askStraight(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, straightId: string): Promise<void> {
  const job = await createJob(db, { user_id: userId, type: "straight", ref_id: projectId });
  await send({ type: "film-straight", jobId: job.id, userId, projectId, straightId });
}

/** What listens and what cuts, passed in so a test can stand in for both. */
export interface Ears { listen(key: string): Promise<{ words: HeardWord[]; secs: number }>; cut(key: string, from: number, to: number): Promise<ArrayBuffer> }
export function earsOn(env: Env, userId: string, jobId: string): Ears {
  return {
    async listen(key) {
      const small = await extractAudio(env, key), got = await transcribeObject(env, env.MEDIA, small.key);
      await meter(env.DB, { user_id: userId, job_id: jobId, job_type: "straight", source_minutes: got.duration / 60, outcome: "found" }).catch(() => undefined);
      await env.MEDIA.delete(audioKeyFor(key)).catch(() => undefined);
      return { words: got.segments.flatMap((s) => (s.words ?? []).map((w) => ({ w: w.word, s: w.start, e: w.end }))), secs: got.duration };
    },
    async cut(key, from, to) {
      const url = (await presignGet(env, key, 1800)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null), machine = encoderFor(env, `align-takes-${userId}`);
      if (!url || !machine) throw new Error("no machine to cut the recording with");
      const res = await machine.fetch("http://container/piece", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, name: key, from, to }), signal: AbortSignal.timeout(180_000) });
      if (!res.ok) throw new Error(`a line wasn't cut out of the recording (${res.status}): ${(await res.text().catch(() => "")).slice(-300)}`);
      return await res.arrayBuffer();
    },
  };
}

/** So many things said that aren't in the script are kept to be heard. */
const ASIDES_MOST = 12;

/** Listen to it, find the lines, and put each reading on its line as a take, the last one newest. Every one is kept. */
export async function runStraight(env: Pick<Env, "DB" | "MEDIA">, userId: string, projectId: string, straightId: string, ears: Ears, send: (m: JobMessage) => Promise<unknown>, say: (pct: number, what: string) => Promise<unknown> = async () => undefined, clock = Date.now): Promise<StraightDone> {
  const db = env.DB, row = await db.prepare("SELECT s.r2_key FROM film_straights s JOIN v2_projects p ON p.id = s.project_id WHERE s.id = ? AND s.user_id = ? AND s.project_id = ? AND p.user_id = s.user_id AND p.deleted_at IS NULL").bind(straightId, userId, projectId).first<{ r2_key: string }>();
  if (!row) throw new Error("that recording isn't here any more");
  await say(8, "listening to it");
  const { words, secs } = await ears.listen(row.r2_key);
  const plan = await getFilmPlan(db, projectId);
  if (!plan) throw new Error("that video isn't here any more");
  const lines = linesOf((await filmNow(db, projectId, plan)).film).filter((l) => l.block.sound.text.trim()), texts = lines.map((l) => l.block.sound.text), got = sortReading(texts, words);
  if (!got.readings.length) throw new StraightNothing(words.some((w) => w.w.trim()) ? "Nothing in that recording sounds like a line of this script. Is it the right recording, and the right video?" : "Nobody could be heard in that recording.");
  const base = `u/${userId}/films/${projectId}/straight-${straightId.toLowerCase()}`, done: StraightDone = { secs, lines: [], missed: got.missed.map((k) => ({ ref: lines[k].ref, text: texts[k] })), asides: [] }, by = new Map<number, StraightDone["lines"][number]>();
  const asides = got.asides.slice(0, ASIDES_MOST), all = got.readings.length + asides.length;
  /* One that was cut off and has begun again doesn't put a line on twice. */
  const had = new Set((await filmTakes(db, projectId)).map((t) => t.r2Key));
  for (const [n, r] of got.readings.entries()) {
    const p = pieceOf(r, words, secs), key = `${base}-${n}.wav`, ref = lines[r.line].ref;
    if (!had.has(key)) {
      const bytes = await ears.cut(row.r2_key, p.from, p.to);
      await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: "audio/wav" } });
      await addFilmTake(db, { projectId, ref, r2Key: key, durMs: Math.round((p.to - p.from) * 1000), mime: "audio/wav", heard: { in: Math.round(p.in * 1000), out: Math.round(p.out * 1000) } }, clock() + n);
    }
    const mine = by.get(r.line) ?? { ref, text: texts[r.line], keys: [] };
    mine.keys.push(key);
    by.set(r.line, mine);
    await say(45 + ((n + 1) / all) * 50, `put ${by.size} of ${lines.length} lines in`);
  }
  for (const [n, a] of asides.entries()) {
    const key = `${base}-said-${n}.wav`;
    await env.MEDIA.put(key, await ears.cut(row.r2_key, Math.max(0, a.s - 0.3), Math.min(secs, a.e + 0.4)), { httpMetadata: { contentType: "audio/wav" } });
    done.asides.push({ text: a.text, key, after: a.after === null ? null : texts[a.after] });
  }
  done.lines = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l);
  await db.prepare("UPDATE film_straights SET done = ? WHERE id = ?").bind(JSON.stringify(done), straightId).run();
  /* Each is lined up with its words as any recording is, and its shot takes its length. */
  await askTakes(db, send, userId, (await filmNow(db, projectId, plan)).takes);
  return done;
}
/** Why nothing came of it, said to the person as it is. */
export class StraightNothing extends Error {}
