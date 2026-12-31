/**
 * THE PART OF A PHOTO THAT FILLS THE FRAME (decision 200).
 *
 * The owner, 30 Dec 2026, of the first film made the way a customer makes
 * one: photos of people came out cut at the chin. A film is wide and a photo
 * of a person is mostly tall, and one was shown by its middle.
 *
 * Now a photo that isn't the film's shape has its part chosen: where the
 * faces are, by our own machine (container/frame.mjs), or where the person
 * put it, by dragging it on the shot's page. What is shown is a COPY of that
 * part, kept beside the photo, which is never changed (invariant 6). So the
 * player, the check and the export show one picture and can't disagree, and
 * nothing that draws a photo has to know about any of this.
 *
 * Kept by the photo's file and not by the shot, so a script changed under it
 * keeps it. A photo put on before this, or that something is already aimed at
 * or drawn on, is left as it was until somebody asks.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { cutsOn, clipOf, isPhoto, type FilmClip } from "./film-clips.ts";
import type { Find } from "./film-crew.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { ulid } from "./id.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { sayOn } from "./page-words.ts";
import { presignGet } from "./r2sign.ts";

export type FrameBox = [number, number, number, number];
/** Photos put on from here on are framed without being asked for: a film already finished isn't changed under anybody. */
export const FRAMES_FROM = Date.UTC(2026, 11, 31);
export const FRAMES_AT_ONCE = 12;

/** A part of a photo, as four numbers: inside it, and not a sliver. */
export function readFrame(v: unknown): FrameBox | null {
  const b = Array.isArray(v) ? v.map(Number) : [];
  return b.length === 4 && b.every((n) => Number.isFinite(n) && n >= -0.001 && n <= 1.001) && b[2] - b[0] >= 0.05 && b[3] - b[1] >= 0.05 ? (b.map((n) => Math.round(Math.max(0, Math.min(1, n)) * 10000) / 10000) as FrameBox) : null;
}

/** The photos in the film nobody has looked at yet. */
export function photosToFrame(film: ComputedFilm, clips: FilmClip[], finds: Find[], from = FRAMES_FROM): FilmClip[] {
  const seen = new Set<string>();
  return film.sections.flatMap((s) => s.blocks.flatMap((b, i) => {
    if (b.camera?.focus || b.own?.over?.marks?.length) return [];
    const ref = { section: s.id, i }, last = clipOf(clips, ref), on = cutsOn(clips, ref, finds.filter((f) => f.ref.section === s.id && f.ref.i === i).at(-1)) ?? (last ? [last] : []);
    const find = finds.filter((f) => f.ref.section === s.id && f.ref.i === i).at(-1);
    return on.filter((c) => isPhoto(c) && !c.framed && sayOn(c, find) === null && c.at >= from && !seen.has(c.key) && Boolean(seen.add(c.key)));
  }));
}

/** Keep which part of a photo is shown. No box is the photo as it is. */
export async function keepFrame(db: D1Database, projectId: string, key: string, f: { copy: string | null; box: FrameBox | null; hand: boolean }, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO photo_frames (project_id, r2_key, copy_key, box, hand, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(project_id, r2_key) DO UPDATE SET copy_key = excluded.copy_key, box = excluded.box, hand = excluded.hand, created_at = excluded.created_at").bind(projectId, key, f.copy, f.box && JSON.stringify(f.box), f.hand ? 1 : 0, now).run();
}
export const copyKey = (userId: string, projectId: string): string => `u/${userId}/films/${projectId}/framed-${ulid().toLowerCase()}.jpg`;

/** The machine: the part to show of a photo and that part, or null for one that is the film's shape already. */
export type FramePhoto = (key: string, on: string) => Promise<{ box: FrameBox; bytes: Uint8Array } | null>;
export const frameOn = (env: Env): FramePhoto => async (key, on) => {
  const encoder = encoderFor(env, on), url = (await presignGet(env, key, 1800)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!encoder || !url) throw new Error("the machine that looks at photos isn't running");
  const res = await encoder.fetch("http://container/frame", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }), signal: AbortSignal.timeout(120_000) });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(`the photo wasn't looked at (${res.status}): ${(await res.text().catch(() => "")).slice(0, 200)}`);
  const box = readFrame(JSON.parse(res.headers.get("x-frame") ?? "null")), bytes = new Uint8Array(await res.arrayBuffer());
  if (!box || !bytes.byteLength) throw new Error("the machine didn't say which part of the photo it took");
  return { box, bytes };
};
/** One photo, looked at and kept. */
export async function frameOne(env: Pick<Env, "DB" | "MEDIA">, userId: string, projectId: string, key: string, ask: FramePhoto): Promise<void> {
  const got = await ask(key, `film-${projectId}`), copy = got ? copyKey(userId, projectId) : null;
  if (got) await env.MEDIA.put(copy!, got.bytes, { httpMetadata: { contentType: "image/jpeg" } });
  await keepFrame(env.DB, projectId, key, { copy, box: got?.box ?? null, hand: false });
}

const AGAIN_MS = 5 * 60_000, STUCK_MS = 25 * 60_000;
/** Ask for what is left, or for one photo somebody pressed for. */
export async function askFrames(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: Pick<FilmNow, "film" | "clips" | "finds">, only?: string, at = Date.now()): Promise<boolean> {
  if (!only && !photosToFrame(now.film, now.clips, now.finds).length) return false;
  const last = await latestJobFor(db, projectId, userId, ["frame"]);
  if (last && ((!only && last.state === "failed" && at - (last.finished_at ?? last.created_at) < AGAIN_MS) || ((last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS))) return false;
  const job = await createJob(db, { user_id: userId, type: "frame", ref_id: projectId });
  await send({ type: "film-frame", jobId: job.id, userId, projectId, ...(only ? { key: only } : {}) });
  return true;
}

/** Look at the next few, and say how many are left. One that can't be read is kept as it is, so it isn't asked about for ever. */
export async function runFrames(env: Pick<Env, "DB" | "MEDIA"> & Partial<Env>, userId: string, projectId: string, o: { key?: string; ask?: FramePhoto; onProgress?: (done: number, of: number) => Promise<unknown> } = {}): Promise<{ done: number; left: number }> {
  const db = env.DB, own = await db.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(db, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const now = await filmNow(db, projectId, plan), all = o.key ? now.clips.filter((c) => c.key === o.key && isPhoto(c)).slice(0, 1) : photosToFrame(now.film, now.clips, now.finds), mine = all.slice(0, FRAMES_AT_ONCE);
  let done = 0, why: unknown = null;
  for (const c of mine) {
    try { await frameOne(env, userId, projectId, c.key, o.ask ?? frameOn(env as Env)); done++; } catch (e) { why = e; }
    await o.onProgress?.(done, mine.length);
  }
  if (!done && why) throw why;
  return { done, left: all.length - done };
}
