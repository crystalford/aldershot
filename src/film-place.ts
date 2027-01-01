/**
 * THE PLACES IN A VIDEO (decision 235): which of its clips were filmed in the
 * same spot. Four things on the owner's list of 30 Dec 2026 needed this first:
 * "same-place warning: compare how shots look across different files", "footage
 * by place", "place limit: use three places and stay there", and "dissolve only
 * when the place changes".
 *
 * ONE LOOK A CLIP, on our own machine (container/place.py), kept by the file
 * and where in it: a copy of a video, or another one using the same clip, asks
 * for nothing. No model of anybody's is paid for it.
 *
 * WHAT COUNTS AS THE SAME was set on real films and not guessed. In The Plow
 * That Broke the Plains it puts together the three shots of a rider, the two of
 * a man at a plow, the three of the plow itself and the two of a house, out of
 * sixty-four; and in a cut of ours, two shots by one barn out of thirty.
 * Nothing under the line was one place filmed twice that a person would call so
 * at a glance. It is how a place LOOKS: the far side of the same room is another
 * place to it, and the page says "look like" for that reason.
 *
 * Nothing changes by itself. It is a page to look at, and what it offers to do
 * is a press.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { clipOf, cutsOn, isPhoto, type FilmClip } from "./film-clips.ts";
import type { BlockRef } from "./film-needs.ts";
import { editShot, filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { ulid } from "./id.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";

/** This alike is the same place, this alike on average to join ones already together, and this alike is as good as the same picture. */
export const SAME_PLACE = 0.74, JOINS = 0.68, SAME_PICTURE = 0.82;
/** How many clips are looked at in one go, and how long a stretch of each. */
export const PLACES_AT_ONCE = 24, LOOK_S = 6;

export interface OnShot { clip: FilmClip; ref: BlockRef; fromS: number }
/** Every clip and photo that plays, in the film's order, and where in its file it starts. */
export function clipsPlayed(now: Pick<FilmNow, "film" | "clips" | "finds">): OnShot[] {
  return now.film.sections.flatMap((s) => s.blocks.flatMap((_, i) => {
    const ref = { section: s.id, i }, last = clipOf(now.clips, ref), on = cutsOn(now.clips, ref, now.finds.filter((f) => f.ref.section === s.id && f.ref.i === i).at(-1)) ?? (last ? [last] : []);
    return on.map((clip) => ({ clip, ref, fromS: isPhoto(clip) ? 0 : Math.floor(clip.fromMs / 1000) }));
  }));
}
export type Looks = ReadonlyMap<string, Int8Array | null>;
export const lookKey = (x: Pick<OnShot, "clip" | "fromS">): string => `${x.clip.key}@${x.fromS}`;
const bytes = (b64: string): Int8Array | null => { try { const s = atob(b64), a = new Int8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = (s.charCodeAt(i) << 24) >> 24; return a.length === 768 ? a : null; } catch { return null; } };

/** What is kept of each of these. One looked at with nothing to see in it is there as null; one not looked at isn't there. */
export async function placeLooks(db: D1Database, userId: string, on: readonly OnShot[]): Promise<Looks> {
  const keys = [...new Set(on.map((x) => x.clip.key))], out = new Map<string, Int8Array | null>();
  for (let i = 0; i < keys.length; i += 80) {
    const some = keys.slice(i, i + 80);
    const { results } = await db.prepare(`SELECT r2_key, from_s, look FROM clip_places WHERE user_id = ? AND r2_key IN (${some.map(() => "?").join(",")})`).bind(userId, ...some).all<{ r2_key: string; from_s: number; look: string }>();
    for (const r of results ?? []) out.set(`${r.r2_key}@${r.from_s}`, r.look ? bytes(r.look) : null);
  }
  return out;
}

/** How alike two looks are, to 1. */
export function alike(a: Int8Array, b: Int8Array): number {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? d / Math.sqrt(x * y) : 0;
}

export interface Place { /** By their place in the list they came from, in the film's order. */ at: number[] }
/** The clips put together by place, the most used first. Two that are alike start one, and another joins where it is like them on the whole and not only like one of them, so a chain of near things doesn't become one place. */
export function places(looks: ReadonlyArray<Int8Array | null | undefined>): Place[] {
  const have = looks.flatMap((l, i) => (l ? [i] : [])), n = looks.length, sim = new Float32Array(n * n), pairs: Array<[number, number, number]> = [];
  for (let a = 0; a < have.length; a++) for (let b = a + 1; b < have.length; b++) {
    const i = have[a], j = have[b], s = alike(looks[i]!, looks[j]!);
    sim[i * n + j] = sim[j * n + i] = s;
    if (s >= SAME_PLACE) pairs.push([s, i, j]);
  }
  pairs.sort((p, q) => q[0] - p[0] || p[1] - q[1] || p[2] - q[2]);
  const of = new Map<number, number[]>(have.map((i) => [i, [i]]));
  for (const [, i, j] of pairs) {
    const a = of.get(i)!, b = of.get(j)!;
    if (a === b) continue;
    let t = 0;
    for (const x of a) for (const y of b) t += sim[x * n + y];
    if (t / (a.length * b.length) < JOINS) continue;
    a.push(...b);
    for (const y of b) of.set(y, a);
  }
  return [...new Set(of.values())].map((at) => ({ at: at.sort((x, y) => x - y) })).sort((p, q) => q.at.length - p.at.length || p.at[0] - q.at[0]);
}

/** Shots with others between them that are as good as the same picture, out of different files: nobody noticed it was used already. Three of one are one thing to say and not three. */
export function twice(on: readonly OnShot[], looks: ReadonlyArray<Int8Array | null | undefined>, shotAt: (ref: BlockRef) => number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
    const a = looks[i], b = looks[j];
    if (a && b && on[i].clip.key !== on[j].clip.key && shotAt(on[j].ref) - shotAt(on[i].ref) > 1 && alike(a, b) >= SAME_PICTURE) {
      const into = out.find((g) => g.includes(i) || g.includes(j));
      if (into) { for (const k of [i, j]) if (!into.includes(k)) into.push(k); } else out.push([i, j]);
    }
  }
  return out.map((g) => g.sort((x, y) => x - y));
}

/** The sections that open where the one before them ended: a dissolve there says somewhere else, and it isn't. */
export function sameStart(now: Pick<FilmNow, "film" | "wide">, on: readonly OnShot[], all: readonly Place[]): BlockRef[] {
  const of = new Map<number, Place>(all.flatMap((p) => p.at.map((i) => [i, p] as const)));
  return now.film.sections.flatMap((s, k) => {
    const was = now.film.sections[k - 1], b = s.blocks[0];
    if (!was || !b || (b.own?.tin ?? (now.wide.dissolve ? "dissolve" : "cut")) !== "dissolve") return [];
    const first = on.findIndex((x) => x.ref.section === s.id && x.ref.i === 0), last = on.reduce((n, x, i) => (x.ref.section === was.id && x.ref.i === was.blocks.length - 1 ? i : n), -1);
    return first >= 0 && last >= 0 && of.has(first) && of.get(first) === of.get(last) ? [{ section: s.id, i: 0 }] : [];
  });
}
/** Those cut instead, each a rule on its own shot that the shot's page takes off. */
export async function cutThere(db: D1Database, projectId: string, refs: readonly BlockRef[], now = Date.now()): Promise<number> {
  const plan = await getFilmPlan(db, projectId);
  let n = 0;
  for (const [k, r] of refs.entries()) if (plan) n += (await editShot(db, projectId, plan, r, { own: { tin: { to: "cut", was: "dissolve" } } }, now + k)) ? 1 : 0;
  return n;
}

// ── looked at ───────────────────────────────────────────────────────────

export const toLook = (on: readonly OnShot[], have: Looks): OnShot[] => { const seen = new Set<string>(); return on.filter((x) => { const k = lookKey(x); return !have.has(k) && !seen.has(k) && seen.add(k); }); };
const STUCK_MS = 25 * 60_000;
export async function placesGoing(db: D1Database, userId: string, projectId: string, at = Date.now()): Promise<{ id: string; state: string; going: boolean } | null> {
  const j = await latestJobFor(db, projectId, userId, ["places"]);
  return j ? { id: j.id, state: j.state, going: (j.state === "queued" || j.state === "running") && at - j.created_at < STUCK_MS } : null;
}
/** Asked for by a press, and never by itself. */
export async function askPlaces(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string): Promise<boolean> {
  if ((await placesGoing(db, userId, projectId))?.going) return false;
  const job = await createJob(db, { user_id: userId, type: "places", ref_id: projectId });
  await send({ type: "film-places", jobId: job.id, userId, projectId });
  return true;
}

export type AskPlace = (key: string, on: string, spans: Array<{ from: number; for: number }>, still: boolean) => Promise<Array<string | null>>;
/** The machine, asked what some stretches of one file look like. */
export const placeOn = (env: Env): AskPlace => async (key, on, spans, still) => {
  const encoder = encoderFor(env, on);
  if (!encoder) throw new Error("the machine that looks at clips isn't running");
  const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const res = await encoder.fetch("http://container/place", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, spans, still }), signal: AbortSignal.timeout(5 * 60 * 1000) });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; looks?: unknown[]; error?: string } | null;
  if (!res.ok || !body?.ok || !Array.isArray(body.looks) || body.looks.length !== spans.length) throw new Error((body?.error ?? "").slice(0, 200) || `looking at it failed (${res.status})`);
  return body.looks.map((s) => (typeof s === "string" && bytes(s) ? s : null));
};

/** Look at the next few, and say how many are left. */
export async function runPlaces(env: Pick<Env, "DB">, userId: string, projectId: string, ask: AskPlace = placeOn(env as Env), now = Date.now, onProgress: (done: number, of: number) => Promise<unknown> = async () => undefined): Promise<{ done: number; left: number }> {
  const db = env.DB, own = await db.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(db, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const on = clipsPlayed(await filmNow(db, projectId, plan)), all = toLook(on, await placeLooks(db, userId, on)), mine = all.slice(0, PLACES_AT_ONCE), files = new Map<string, OnShot[]>();
  for (const x of mine) files.set(x.clip.key, [...(files.get(x.clip.key) ?? []), x]);
  let done = 0, why: unknown = null;
  for (const [key, xs] of files) {
    try {
      const got = await ask(key, `film-${projectId}`, xs.map((x) => ({ from: x.fromS, for: Math.max(0.5, Math.min(LOOK_S, x.clip.durMs ? x.clip.durMs / 1000 - x.fromS : LOOK_S)) })), isPhoto(xs[0].clip));
      for (const [k, x] of xs.entries()) {
        await db.prepare("INSERT OR REPLACE INTO clip_places (id, user_id, project_id, r2_key, from_s, look, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(ulid(now()), userId, projectId, key, x.fromS, got[k] ?? "", now()).run();
        done++;
      }
    } catch (e) {
      why = e;
    }
    await onProgress(done, mine.length);
  }
  if (!done && why) throw why;
  return { done, left: all.length - done };
}
