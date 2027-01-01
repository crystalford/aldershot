/**
 * ONE SHORT, MADE (src/film-shorts.ts, decision 175).
 *
 * Twice through the encoder. First its shots as the film has them, from the
 * film's own plan and nothing else's (src/film-parts.ts, `planOf`), so a
 * freeze, a cross-out, a bleep or a hold in the film is in the short. Then
 * that one file stood up (container/tall.mjs), with its words under it. The
 * film's captions and its chapter titles are left out of the first: small
 * type made for a wide screen, under words made for a phone.
 *
 * It is a row in `renders` like every other finished file, of a kind of its
 * own, so it is never taken for the film.
 */
import { advance, beatJob, failJob, finishJob, startJob } from "./jobs.ts";
import { Cancelled, encode, encoderFor, type EncodeStatus } from "./encode.ts";
import type { Env } from "./env.ts";
import { picturesIn, planOf, withPictures } from "./film-parts.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { pictureUri, planByPlace, signedPlan, signerFor, type FilmRenderPlan } from "./film-render.ts";
import { forShort, saidOn, SHORT_KIND, stretchAt, tallCues, tallShots } from "./film-shorts.ts";
import { shotsNow, type PlayShot } from "./film-player.ts";
import { plainWhy } from "./plain-why.ts";
import { putFromResponse } from "./r2stream.ts";
import { meter } from "./usage.ts";

export const SHORT_FAILED = "Couldn’t make that short. Try again; if it happens twice, it’s ours to fix.";
export const SHORT_GONE = "That part of the video has changed since. Pick it again from the video as it is now.";
/** The longest one a person may pick for themselves, and how long the whole of it may take: under the queue's fifteen minutes, with room to collect the file. */
export const SHORT_PICK_S = 90, SHORT_DEADLINE_MS = 13 * 60_000;

/** Which stretch it is, and what it opens on, kept so that it can be read when the film has moved on. */
export interface Span { from: string; till: string; line: string; title: string }
export const spanOf = (shots: readonly PlayShot[], a: number, b: number): Span => {
  const s = shots.slice(a, b), at = (x: PlayShot): string => `${x.section}:${x.shot - 1}`;
  return { from: at(s[0]), till: at(s.at(-1)!), line: (s.map((x) => saidOn(x)?.text).find(Boolean) ?? "").slice(0, 160), title: s[0].sceneTitle.slice(0, 120) };
};
export interface MadeShort extends Span { id: string; state: "queued" | "running" | "ready" | "failed"; key: string | null; secs: number | null; error: string | null; at: number; /** When it was last heard from. */ aliveAt: number; stage: string | null; pct: number }
/** Every one asked for in a film, newest first. */
export async function madeShorts(db: D1Database, projectId: string): Promise<MadeShort[]> {
  const { results } = await db.prepare(`SELECT r.id, r.state, r.r2_key, r.duration_s, r.error, r.created_at, r.span, j.stage_label, j.pct, j.beat_at FROM renders r LEFT JOIN jobs j ON j.ref_id = r.id WHERE r.project_id = ? AND r.kind = '${SHORT_KIND}' AND r.span IS NOT NULL ORDER BY r.created_at DESC, r.id DESC LIMIT 100`).bind(projectId)
    .all<{ id: string; state: MadeShort["state"]; r2_key: string | null; duration_s: number | null; error: string | null; created_at: number; span: string; stage_label: string | null; pct: number | null; beat_at: number | null }>();
  return (results ?? []).map((r) => ({ ...(JSON.parse(r.span) as Span), id: r.id, state: r.state, key: r.r2_key, secs: r.duration_s, error: r.error, at: r.created_at, aliveAt: Math.max(r.created_at, r.beat_at ?? 0), stage: r.stage_label, pct: r.pct ?? 0 }));
}

/** What the first time through is sent: those shots and nothing of the rest, without the words that are for a wide screen, or a voice from the shot before it. */
export function shortPlan(plan: FilmRenderPlan, a: number, b: number): FilmRenderPlan {
  const { captions: _c, captionStyle: _s, loop: _l, ...p } = planOf(plan, a, b);
  const { carries, ...rest } = p, mine = (carries ?? []).filter((c) => c.cut >= 0 && c.cut < b - a);
  return { ...rest, ...(mine.length ? { carries: mine } : {}), ...(p.house ? { house: { ...p.house, chapters: [] } } : {}) } as FilmRenderPlan;
}
/** And the second: that one file, how each shot of it is framed, and its words. */
export const tallPlan = (shots: readonly PlayShot[], now: Pick<FilmNow, "names">, key: string, url: string, secs: number) => ({
  cuts: [{ key, url, start_s: 0, end_s: secs }], format: "mp4_1080", aspect: "9:16", durationS: secs,
  captions: tallCues(shots, now.names?.names ?? []), captionStyle: "Short", tall: { shots: tallShots(shots) },
});

export async function runFilmShort(env: Env, opts: { userId: string; projectId: string; renderId: string; jobId: string }): Promise<void> {
  const { jobId, renderId } = opts, t0 = Date.now(), wide = `u/${opts.userId}/shorts/${renderId}.wide.mp4`;
  const spent = (outcome: "found" | "failed", bytes = 0) => meter(env.DB, { user_id: opts.userId, job_id: jobId, job_type: "shorts", cpu_ms: Date.now() - t0, outcome, ...(bytes ? { bytes_stored: bytes } : {}) }).catch(() => undefined);
  const fail = async (message: string): Promise<void> => {
    await env.DB.prepare("UPDATE renders SET state='failed', error=? WHERE id=?").bind(message, renderId).run();
    await spent("failed");
    await failJob(env.DB, jobId, message);
  };
  const cancelled = async (): Promise<boolean> => {
    await beatJob(env.DB, jobId);
    const row = await env.DB.prepare("SELECT state FROM jobs WHERE id=?").bind(jobId).first<{ state: string }>();
    return !row || row.state === "failed";
  };
  const waiting = (from: number, till: number) => ({ deadlineMs: SHORT_DEADLINE_MS, since: t0, cancelled, onProgress: (st: EncodeStatus) => advance(env.DB, jobId, from + Math.round((st.pct / 100) * (till - from)), st.stage) });
  try {
    await startJob(env.DB, jobId, "drawing the shots");
    const row = await env.DB.prepare("SELECT span FROM renders WHERE id=? AND user_id=? AND project_id=?").bind(renderId, opts.userId, opts.projectId).first<{ span: string | null }>();
    const owned = await env.DB.prepare("SELECT id FROM v2_projects WHERE id=? AND user_id=? AND deleted_at IS NULL").bind(opts.projectId, opts.userId).first();
    const film = owned && row?.span ? await getFilmPlan(env.DB, opts.projectId) : null;
    if (!film) return void (await fail("That video isn’t there any more."));
    await env.DB.prepare("UPDATE renders SET state='running' WHERE id=?").bind(renderId).run();
    const now = await filmNow(env.DB, opts.projectId, film), all = shotsNow(now), on = stretchAt(all, JSON.parse(row!.span!) as Span);
    if (!on) return void (await fail(SHORT_GONE));
    const shots = all.slice(on.a, on.b), text = JSON.stringify(shortPlan(await planByPlace(env, opts.projectId, now, forShort(all)), on.a, on.b)), by = new Map<string, string>();
    for (const p of picturesIn(text)) { const uri = await pictureUri(env, p); if (!uri) return void (await fail("Couldn’t read one of the video’s pictures.")); by.set(p, uri); }
    const first = JSON.parse(withPictures(text, by)) as FilmRenderPlan, signed = await signedPlan(env, first);
    if ("problem" in signed) return void (await fail(signed.problem));
    const encoder = encoderFor(env, `render-${renderId}`);
    if (!encoder) return void (await fail("Rendering isn’t available yet — the encoder isn’t running."));
    await advance(env.DB, jobId, 5, "putting it together");
    await putFromResponse(env.MEDIA, wide, await encode(encoder, signed.plan, waiting(5, 55)), { contentType: "video/mp4" });

    await advance(env.DB, jobId, 56, "standing it up");
    const url = await signerFor(env)(wide);
    if (!url) return void (await fail(SHORT_FAILED));
    const res = await encode(encoder, tallPlan(shots, now, wide, url, first.durationS), waiting(56, 90)), key = `u/${opts.userId}/shorts/${renderId}.mp4`;
    await advance(env.DB, jobId, 92, "saving it");
    const size = await putFromResponse(env.MEDIA, key, res, { contentType: "video/mp4" }), secs = Math.round(Number(res.headers.get("x-duration-s")) || first.durationS);
    await env.DB.prepare("UPDATE renders SET state='ready', r2_key=?, bytes=?, duration_s=?, promised_s=? WHERE id=?").bind(key, size, secs, Math.round(first.durationS), renderId).run();
    await spent("found", size);
    await finishJob(env.DB, jobId);
  } catch (err) {
    if (err instanceof Cancelled) return;
    await fail(plainWhy(err, SHORT_FAILED, `video short ${renderId}`));
  } finally {
    /* The wide one was only on the way to it. */
    await env.MEDIA.delete(wide).catch(() => undefined);
  }
}
