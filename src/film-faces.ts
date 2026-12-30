/**
 * THE FACES IN A FILM'S CLIPS, FOUND (decision 114).
 *
 * Which clips are marked for Face Lock, and finding the face in the part of
 * each the film uses. What is then done with it is src/face-lock.ts. As with
 * a clip's words (src/film-words.ts), nothing that marks a clip has to
 * remember to ask: the film's page asks for whatever is left, and so does a
 * clip arriving from the person's own computer.
 *
 * On our own machine, with no model paid for, so nobody is charged.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { bestMoments, readSaid, type FaceSaid } from "./face-best.ts";
import { FACE_AFTER_S, FACE_BEFORE_S, FACE_MOST_S, looked, readTrack, trackPart, type FaceTrack, type KeptFace } from "./face-lock.ts";
import { allBeside, bestAsked, clipOf, cutsOn, faceMarked, isPhoto, setClipFaceTrack, toldStartMs, type FilmClip } from "./film-clips.ts";
import type { Find } from "./film-crew.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";
import { cutouts, CUTOUTS_AT_ONCE, cutoutsToMake, keepCutout, type MakeCutout } from "./film-cutouts.ts";
import { keepPoint, pointsToFind, pointTracks, type AskPoints } from "./film-points.ts";

export interface FaceToFind { clip: FilmClip; /** Seconds into its file to look from, and to. */ from: number; till: number; /** The part of that it plays: where it starts, and for how long. */ use: [number, number]; /** Which of its best moments it is to start on, where that is asked for. */ best?: number; /** Where its eyes are too, for a cut that goes in through one (src/film-cross.ts). */ eye?: true }

/** The clips marked for it whose face hasn't been looked for where they now play, in the film's order. */
export function facesToFind(film: ComputedFilm, clips: FilmClip[], finds: Find[]): FaceToFind[] {
  /* The shot a cut goes in through the eye of is the one before the shot that asks for it, whichever section that is in. */
  const every = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, key: `${s.id}:${i}` }))), eyed = new Set(every.flatMap(({ b }, k) => (k && b.own?.over?.cross === "eye" ? [every[k - 1].key] : [])));
  return film.sections.flatMap((s) => { /** The clip on last, and where in its file it had got to: a stopped one is stopped there (src/film-player.ts, frozen). */ let was: { key: string; at: number } | null = null; return s.blocks.flatMap((b, i) => {
    const ref = { section: s.id, i }, find = finds.filter((f) => f.ref.section === s.id && f.ref.i === i).at(-1), last = clipOf(clips, ref);
    const on = cutsOn(clips, ref, find) ?? (last ? [last] : []);
    const stopped = on[0]?.look?.freeze && was?.key === on[0].key ? was.at : null, end0 = on.at(-1);
    was = !end0 ? was : stopped !== null && on.length === 1 ? was : { key: end0.key, at: end0.fromMs / 1000 + (on.length > 1 ? b.dur / on.length : b.dur) * (end0.look?.rate ?? 1) };
    return on.flatMap((c, k) => {
      const eye = k === on.length - 1 && eyed.has(`${s.id}:${i}`), also = eye ? { eye: true as const } : {};
      /* For Face Lock, and for a ring that goes round one (src/film-mark.ts). */
      /* The best of what there is of them: the whole of the file is looked through, or as much either side as is read at once. */
      const best = bestAsked(c, find);
      if (best) {
        const long = Math.max(0.1, (on.length > 1 && !allBeside(on, find) ? b.dur / on.length : b.dur) * (c.look?.rate ?? 1)), told = toldStartMs(c) / 1000, k = c.face;
        if (k?.picks && (!eye || k.eye) && k.n === best && Math.abs((k.len ?? 0) - long) <= Math.max(0.12, long * 0.3)) return [];
        const a = Math.max(0, told - FACE_MOST_S / 2);
        return [{ clip: c, from: a, till: Math.min(c.durMs ? c.durMs / 1000 : told + FACE_MOST_S / 2, a + FACE_MOST_S), use: [told, long], best, ...also }];
      }
      if (isPhoto(c) || !(eye || faceMarked(c, find) || b.own?.over?.marks?.some((m) => m.at === "face"))) return [];
      if (c.look?.freeze) {
        const at = Math.max(0, Math.min(k === 0 && stopped !== null ? stopped : c.fromMs / 1000, c.durMs ? c.durMs / 1000 - 0.1 : Infinity));
        return looked(c.face, at, 0.1) && (!eye || c.face.eye) ? [] : [{ clip: c, from: Math.max(0, at - 1), till: at + 0.6, use: [at, 0.1], ...also }];
      }
      /* The cuts of a line aren't all as long as each other: they come in where its phrases start. */
      const rate = c.look?.rate ?? 1, len = (on.length > 1 && !allBeside(on, find) ? Math.min(b.dur, (b.dur / on.length) * 1.6) : b.dur) * rate, from = c.fromMs / 1000, end = Math.min(c.durMs ? c.durMs / 1000 : Infinity, c.tillMs ? c.tillMs / 1000 : Infinity);
      if (looked(c.face, from, Math.min(len, end - from, FACE_MOST_S - FACE_BEFORE_S - FACE_AFTER_S)) && (!eye || c.face.eye)) return [];
      const a = Math.max(0, from - FACE_BEFORE_S);
      return [{ clip: c, from: a, till: Math.min(end, a + FACE_MOST_S, from + len + FACE_AFTER_S), use: [from, len], ...also }];
    });
  }); });
}

const strip = (t: (FaceTrack & { said?: FaceSaid }) | null | undefined): FaceTrack | null => { if (!t) return null; const { said: _said, ...rest } = t; return rest; };
/** What is kept of a face looked through for its best moment: the moments, and where the face is round the one that is used. With none to be had it starts where it was told to. */
export function bestKept(t: FaceToFind, got: (FaceTrack & { said?: FaceSaid }) | null, at: number): KeptFace {
  const len = t.use[1], picks = got?.said ? bestMoments({ fps: got.fps, from: got.from, said: got.said, cuts: got.cuts }, Math.min(len, t.till - t.from)) : [], track = strip(got);
  const s = picks.length ? picks[Math.min(t.best ?? 1, picks.length) - 1].s : t.use[0], from = Math.max(t.from, s - FACE_BEFORE_S), till = Math.min(t.till, s + len * 1.6 + FACE_AFTER_S);
  return { from, till: till >= t.till - 0.01 ? t.till + 0.5 : till, at, track: track && trackPart(track, from, till), picks, n: t.best ?? 1, len, ...(t.eye ? { eye: true as const } : {}) };
}

/** How many one job looks at before it hands on to another. */
export const FACES_AT_ONCE = 8;
const AGAIN_MS = 5 * 60_000, STUCK_MS = 25 * 60_000;

/** Ask for whatever is left to find in a film: one job at a time, and none while the machine is refusing. */
export async function askFaces(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: FilmNow, at = Date.now()): Promise<boolean> {
  if (!facesToFind(now.film, now.clips, now.finds).length && !pointsToFind(now).length && !cutoutsToMake(now).length) return false;
  const last = await latestJobFor(db, projectId, userId, ["faces"]);
  if (last && ((last.state === "failed" && at - (last.finished_at ?? last.created_at) < AGAIN_MS) || ((last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS))) return false;
  const job = await createJob(db, { user_id: userId, type: "faces", ref_id: projectId });
  await send({ type: "film-faces", jobId: job.id, userId, projectId });
  return true;
}

export type AskFace = (key: string, on: string, spans: Array<{ from: number; for: number; use: [number, number]; best?: true; eye?: true }>) => Promise<Array<(FaceTrack & { said?: FaceSaid }) | null>>;
/** The machine, asked about some stretches of one file. */
export const faceTracks = (env: Env): AskFace => async (key, on, spans) => {
  const encoder = encoderFor(env, on);
  if (!encoder) throw new Error("the machine that finds faces isn't running");
  const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const res = await encoder.fetch("http://container/faces", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, spans }), signal: AbortSignal.timeout(10 * 60 * 1000) });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; spans?: unknown[]; error?: string } | null;
  if (!res.ok || !body?.ok || !Array.isArray(body.spans) || body.spans.length !== spans.length) throw new Error((body?.error ?? "").slice(0, 200) || `finding faces failed (${res.status})`);
  return body.spans.map((s) => { if (s === null) return null; const t = readTrack(s); if (!t) throw new Error("the machine's answer about a face couldn't be read"); const said = readSaid((s as { said?: unknown }).said, t.x.length); return said ? { ...t, said } : t; });
};

/** Find the next few, and say how many are left. `ask` is the machine, passed in so a test can stand in for it. */
export async function runFilmFaces(env: Pick<Env, "DB">, userId: string, projectId: string, ask: AskFace = faceTracks(env as Env), now = Date.now, onProgress: (done: number, of: number) => Promise<unknown> = async () => undefined, /** And about the places its rings, arrows and bars are on (src/film-points.ts). */ askPoints: AskPoints = pointTracks(env as Env), /** And for whoever is to be cut out of a clip (src/film-cutouts.ts). */ makeCutout: MakeCutout = cutouts(env as Env)): Promise<{ done: number; left: number }> {
  const own = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first();
  const plan = own ? await getFilmPlan(env.DB, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const film = await filmNow(env.DB, projectId, plan), all = facesToFind(film.film, film.clips, film.finds), mine = all.slice(0, FACES_AT_ONCE), places = pointsToFind(film), these = places.slice(0, FACES_AT_ONCE - mine.length), people = cutoutsToMake(film), some = people.slice(0, CUTOUTS_AT_ONCE), of = mine.length + these.length + some.length;
  const files = new Map<string, FaceToFind[]>();
  for (const t of mine) files.set(t.clip.key, [...(files.get(t.clip.key) ?? []), t]);
  let done = 0, why: unknown = null;
  for (const [key, ts] of files) {
    try {
      const got = await ask(key, `film-${projectId}`, ts.map((t) => ({ from: t.from, for: t.till - t.from, use: t.use, ...(t.best ? { best: true as const } : {}), ...(t.eye ? { eye: true as const } : {}) })));
      for (const [k, t] of ts.entries()) {
        /* Kept as having looked as far as was asked, wherever the file turned out to end: it isn't looked for again. */
        await setClipFaceTrack(env.DB, projectId, t.clip.id, t.best ? bestKept(t, got[k] ?? null, now()) : ({ from: t.from, till: t.till + 0.5, at: now(), track: strip(got[k]), ...(t.eye ? { eye: true as const } : {}) } satisfies KeptFace));
        done++;
      }
    } catch (e) {
      why = e;
    }
    await onProgress(done, of);
  }
  for (const key of new Set(these.map((p) => p.key))) {
    const asks = these.filter((p) => p.key === key);
    try {
      const got = await askPoints(key, `film-${projectId}`, asks);
      for (const [k, a] of asks.entries()) { await keepPoint(env.DB, projectId, a, got[k] ?? null, now()); done++; }
    } catch (e) {
      why = e;
    }
    await onProgress(done, of);
  }
  for (const a of some) {
    try {
      await keepCutout(env as Env, projectId, a, await makeCutout(userId, projectId, a), now());
      done++;
    } catch (e) {
      why = e;
    }
    await onProgress(done, of);
  }
  if (!done && why) throw why;
  return { done, left: all.length + places.length + people.length - done };
}
