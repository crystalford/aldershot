/**
 * A PREVIEW THAT CAN BE TRUSTED (decision 187).
 *
 * The owner, 30 Dec 2026: "for fast cuts, several clips at once or speed
 * changes, make a small finished copy of that shot and play that; tell me if
 * I'm seeing the finished look or a rough one."
 *
 * The player on the page plays a film out of its files: one browser, opening
 * and seeking several videos to a clock. Most shots it plays exactly. On a few
 * it can't: three clips started together aren't together, a cut every second
 * lands late, a speed is as near as the browser gets. Those are the shots
 * named in src/film-rough.ts, by what is on them.
 *
 * Each of those has a finished copy: that one shot, cut out of the plan the
 * whole film is exported from (src/film-parts.ts, planOf), so it is the export
 * and not a second opinion of it. The page plays the copy over its own
 * drawing, and keeps its own sound, which was never the trouble.
 *
 * A COPY IS KNOWN BY WHAT IT IS MADE FROM, as a long film's parts are. Moving
 * the shot, or changing another one, leaves its copy good; changing it means
 * there isn't one yet, and the page says it is a rough look until there is. An
 * old copy is never shown for a new shot.
 *
 * ONLY WHEN IT IS PRESSED FOR, and one at a time for a film: each is a
 * machine's time, and watching shouldn't cost anything by itself.
 */
import { Cancelled, encode, encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { shotsNow } from "./film-player.ts";
import { picturesIn, planOf, withPictures } from "./film-parts.ts";
import { pictureUri, planByPlace, signedPlan, type FilmRenderPlan } from "./film-render.ts";
import { whyRough } from "./film-rough.ts";
import type { FilmNow } from "./film-store.ts";
import { beatJob, createJob, failJob, finishJob, startJob } from "./jobs.ts";
import { plainWhy } from "./plain-why.ts";
import { putFromResponse } from "./r2stream.ts";
import { meter } from "./usage.ts";

/** Changed when a copy is made another way, so the ones from before aren't shown. */
export const LOOK_V = 1;
/** How many one person can have made in a day. Each is under a minute of a machine. */
export const LOOKS_A_DAY = 400;
/** A copy that hasn't been heard of in this long isn't coming. */
export const LOOK_LOST_MS = 6 * 60_000;
/** And one nobody has played for this long is let go: it can be made again. */
export const LOOK_KEPT_MS = 14 * 86_400_000;

/** One shot out of the film's plan, to be seen and not heard. */
export function lookPlan(plan: FilmRenderPlan, k: number): FilmRenderPlan {
  const { music: _m, scores: _s, scoreEngine: _e, layers: _ls, beeps: _b, steady: _t, loop: _l, carries: _c, house, ...seen } = planOf(plan, k, k + 1);
  return {
    ...seen,
    cuts: seen.cuts.map(({ voiceKey: _v, voiceIn: _i, ...c }) => (c.clip ? { ...c, clip: { ...c.clip, sound: false } } : c)),
    ...(house ? { house: { ...house, bed: null, whooshes: [] } } : {}),
    format: "mp4_720", enhance: false,
  };
}
const lookName = async (p: FilmRenderPlan): Promise<string> => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([LOOK_V, p]))))].slice(0, 16).map((x) => x.toString(16).padStart(2, "0")).join("");

export interface Look { /** The shot, as "section:i". */ at: string; state: "none" | "making" | "ready" | "failed"; src?: string }
interface Row { name: string; state: "making" | "ready" | "failed"; at: number }
interface Who { userId: string; projectId: string }
const keyOf = (w: Who, name: string): string => `u/${w.userId}/films/${w.projectId}/looks/${name}.mp4`;

/** Every shot of the film as it is now that has something the page plays roughly, with the plan its copy is made from. */
async function wantsOf(db: D1Database, projectId: string, now: FilmNow): Promise<Array<{ at: string; plan: FilmRenderPlan; name: string }>> {
  const shots = shotsNow(now), some = shots.flatMap((s, k) => (whyRough(s) ? [{ at: `${s.section}:${s.shot - 1}`, k }] : []));
  if (!some.length) return [];
  const whole = await planByPlace({ DB: db }, projectId, now, shots);
  return await Promise.all(some.map(async ({ at, k }) => { const plan = lookPlan(whole, k); return { at, plan, name: await lookName(plan) }; }));
}
const rowsOf = async (db: D1Database, projectId: string): Promise<Map<string, Row>> => new Map(((await db.prepare("SELECT name, state, at FROM film_looks WHERE project_id = ?").bind(projectId).all<Row>()).results ?? []).map((r) => [r.name, r]));
const stateOf = (r: Row | undefined, now: number): Look["state"] => (!r ? "none" : r.state === "making" && now - r.at > LOOK_LOST_MS ? "failed" : r.state);

/** Which of the film's shots have a finished copy of what they are now. */
export async function looksOf(db: D1Database, w: Who, film: FilmNow, now = Date.now()): Promise<Look[]> {
  const wants = await wantsOf(db, w.projectId, film), rows = wants.length ? await rowsOf(db, w.projectId) : new Map<string, Row>();
  return wants.map((x) => { const state = stateOf(rows.get(x.name), now); return { at: x.at, state, ...(state === "ready" ? { src: `/media/${keyOf(w, x.name)}` } : {}) }; });
}

export interface LookAsk { type: "film-look"; jobId: string; userId: string; projectId: string; name: string }
/** A finished copy of one shot asked for: made if there isn't one and nothing else of the film's is being made. "busy" where something is, and the page asks again. */
export async function askFinished(env: Pick<Env, "DB" | "MEDIA">, w: Who, film: FilmNow, at: string, send: (m: LookAsk) => Promise<void>, o: { again?: boolean; now?: number } = {}): Promise<Look["state"] | "busy" | "many"> {
  const now = o.now ?? Date.now(), want = (await wantsOf(env.DB, w.projectId, film)).find((x) => x.at === at);
  if (!want) return "none";
  return makeIt(env, w, want, send, { ...o, now });
}

/**
 * ONE SHOT FOR A CONNECTED CHAT TO SEE, WHATEVER IS ON IT (decision 289). A
 * chat that changed one shot had the whole video copied to look at it, which
 * took between two and five minutes. This is the same single shot, a quarter
 * the size, and is here in seconds. It is known by what it is made from, so a
 * shot changed back to what it was is there at once.
 */
export async function askShot(env: Pick<Env, "DB" | "MEDIA">, w: Who, film: FilmNow, at: string, send: (m: LookAsk) => Promise<void>, now = Date.now()): Promise<{ state: Look["state"] | "many"; name: string; key: string } | null> {
  const shots = shotsNow(film), k = shots.findIndex((s) => `${s.section}:${s.shot - 1}` === at);
  if (k < 0) return null;
  const plan: FilmRenderPlan = { ...lookPlan(await planByPlace({ DB: env.DB }, w.projectId, film, shots), k), format: "mp4_360", fetchUnderMb: 30 }, name = await lookName(plan);
  const state = await makeIt(env, w, { plan, name }, send, { again: true, now, several: true });
  return { state: state === "busy" ? "making" : state, name, key: keyOf(w, name) };
}
/** Where one asked for has got to. */
export const shotState = async (db: D1Database, projectId: string, name: string, now = Date.now()): Promise<Look["state"]> => stateOf((await db.prepare("SELECT name, state, at FROM film_looks WHERE project_id = ? AND name = ?").bind(projectId, name).first<Row>()) ?? undefined, now);

async function makeIt(env: Pick<Env, "DB" | "MEDIA">, w: Who, want: { plan: FilmRenderPlan; name: string }, send: (m: LookAsk) => Promise<void>, o: { again?: boolean; now: number; /** Others of the film's may be being made. */ several?: boolean }): Promise<Look["state"] | "busy" | "many"> {
  const now = o.now, rows = await rowsOf(env.DB, w.projectId), state = stateOf(rows.get(want.name), now);
  if (state === "ready") { await env.DB.prepare("UPDATE film_looks SET used_at = ? WHERE project_id = ? AND name = ?").bind(now, w.projectId, want.name).run(); return state; }
  if (state === "making" || (state === "failed" && !o.again)) return state;
  if (!o.several && [...rows.values()].some((r) => stateOf(r, now) === "making")) return "busy";
  const today = await env.DB.prepare("SELECT COUNT(*) AS n FROM film_looks WHERE user_id = ? AND at > ?").bind(w.userId, now - 86_400_000).first<{ n: number }>();
  if (Number(today?.n ?? 0) >= LOOKS_A_DAY) return "many";
  await env.MEDIA.put(keyOf(w, want.name).replace(/mp4$/, "json"), JSON.stringify(want.plan));
  /* Two presses at once make one: the second finds it being made. */
  const mine = await env.DB.prepare("INSERT INTO film_looks (project_id, name, user_id, state, at, used_at) VALUES (?, ?, ?, 'making', ?, ?) ON CONFLICT(project_id, name) DO UPDATE SET state = 'making', at = excluded.at, used_at = excluded.used_at WHERE film_looks.state = 'failed' OR film_looks.at < ?")
    .bind(w.projectId, want.name, w.userId, now, now, now - LOOK_LOST_MS).run();
  if (!mine.meta?.changes) return "making";
  const job = await createJob(env.DB, { user_id: w.userId, type: "film-look", ref_id: want.name });
  await send({ type: "film-look", jobId: job.id, ...w, name: want.name });
  return "making";
}

/** The job: one shot, made the way the export makes it. */
export async function runFilmLook(env: Env, m: LookAsk): Promise<void> {
  const t0 = Date.now(), key = keyOf(m, m.name), told = key.replace(/mp4$/, "json");
  const set = (state: "ready" | "failed") => env.DB.prepare("UPDATE film_looks SET state = ? WHERE project_id = ? AND name = ?").bind(state, m.projectId, m.name).run();
  const fail = async (why: string): Promise<void> => {
    await set("failed");
    await failJob(env.DB, m.jobId, why);
    await meter(env.DB, { user_id: m.userId, job_id: m.jobId, job_type: "film-look", cpu_ms: Date.now() - t0, outcome: "failed" }).catch(() => undefined);
  };
  try {
    const encoder = encoderFor(env, `look-${m.projectId}`), file = await env.MEDIA.get(told);
    if (!encoder) return await fail("The machine that makes it isn't running.");
    if (!file) return await fail("What it was to be made from isn't there any more.");
    await startJob(env.DB, m.jobId, "drawing the shot");
    const text = await file.text(), by = new Map<string, string>();
    for (const p of picturesIn(text)) { const uri = await pictureUri(env, p); if (!uri) return await fail("Couldn't read one of the shot's pictures."); by.set(p, uri); }
    const signed = await signedPlan(env, JSON.parse(withPictures(text, by)) as FilmRenderPlan);
    if ("problem" in signed) return await fail(signed.problem);
    const res = await encode(encoder, signed.plan, { deadlineMs: LOOK_LOST_MS - 30_000, soon: 20_000, cancelled: async () => { await beatJob(env.DB, m.jobId); return false; } });
    const size = await putFromResponse(env.MEDIA, key, res, { contentType: "video/mp4" });
    await set("ready");
    await env.MEDIA.delete(told).catch(() => undefined);
    await meter(env.DB, { user_id: m.userId, job_id: m.jobId, job_type: "film-look", cpu_ms: Date.now() - t0, bytes_stored: size, outcome: "found" }).catch(() => undefined);
    await finishJob(env.DB, m.jobId);
  } catch (e) {
    if (e instanceof Cancelled) return;
    await fail(plainWhy(e, "It stopped before it finished.", `film look ${m.name}`));
  }
}

/** Copies nobody has played for two weeks, let go with their files. Run by the hourly sweep, a few at a time. */
export async function letGoLooks(env: Pick<Env, "DB" | "MEDIA">, now = Date.now(), most = 40): Promise<number> {
  const { results } = await env.DB.prepare("SELECT project_id, user_id, name FROM film_looks WHERE used_at < ? ORDER BY used_at LIMIT ?").bind(now - LOOK_KEPT_MS, most).all<{ project_id: string; user_id: string; name: string }>();
  for (const r of results ?? []) {
    const key = keyOf({ userId: r.user_id, projectId: r.project_id }, r.name);
    for (const k of [key, key.replace(/mp4$/, "json")]) await env.MEDIA.delete(k).catch(() => undefined);
    await env.DB.prepare("DELETE FROM film_looks WHERE project_id = ? AND name = ?").bind(r.project_id, r.name).run();
  }
  return (results ?? []).length;
}
