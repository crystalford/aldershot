/**
 * CLIPS MATCHED TO EACH OTHER (decision 126): the light and the colour of
 * footage from ten places brought to about the same, before any finish goes
 * over it.
 *
 * MEASURED, ONCE, on the render machine (container/render.mjs, lightOf): how
 * bright the part of the clip that plays is on average, how dark its darks
 * and bright its brights are, and how much colour it has. What is done with
 * that is worked out here each time from the clips the film has now, so one
 * taken out changes what the rest are matched to (invariant 1).
 *
 * TO THE FILM'S OWN MIDDLE. Nothing here says how bright a film should be: the
 * clips are brought toward the one in the middle of them, part of the way and
 * never far. A night stays a night; it stops being a night beside a sheet of
 * paper. And a clip in black and white is left without colour.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { clipOf, cutsOn, isPhoto, type FilmClip } from "./film-clips.ts";
import type { Tone } from "./film-finish.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import type { Find } from "./film-crew.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";

/** What one stretch of a file is like, each from 0 to 255: its middle, its darks and its brights, and how much colour. `null` where it couldn't be measured. */
export interface Light { mid: number; low: number; high: number; colour: number }
export interface KeptLight { from: number; till: number; at: number; light: Light | null }

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 255;
export const readLight = (v: unknown): Light | null => { const o = v as Light | null; return o && typeof o === "object" && num(o.mid) && num(o.low) && num(o.high) && num(o.colour) && o.high >= o.low ? { mid: o.mid, low: o.low, high: o.high, colour: o.colour } : null; };
export function readKeptLight(raw: string | null | undefined): KeptLight | undefined {
  try {
    const o = JSON.parse(raw ?? "null") as KeptLight | null;
    return o && typeof o.from === "number" && typeof o.till === "number" && typeof o.at === "number" ? { from: o.from, till: o.till, at: o.at, light: readLight(o.light) } : undefined;
  } catch {
    return undefined;
  }
}

/** How much of the way each is brought, and the furthest it is taken: how much more or less light, how far everything is moved up or down, and how much colour. Moved up a little only, or a night's blacks go grey. */
const WAY = 0.75, LIGHT = [0.7, 1.6] as const, MOVED = [-40, 12] as const, COLOUR = [0.7, 1.45] as const;
/** Under this there is no colour in it to match, and none in it is to be added to. */
const NO_COLOUR = 6;
/** Fewer than this many clips have no middle to be brought to. */
export const MATCH_LEAST = 3;
const middle = (xs: number[]): number => { const s = [...xs].sort((a, b) => a - b), k = Math.floor(s.length / 2); return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2; };
const within = (n: number, [lo, hi]: readonly [number, number]): number => Math.max(lo, Math.min(hi, n)), r3 = (n: number): number => Math.round(n * 1000) / 1000;

/**
 * THE MIDDLE, TO THE NEAREST STEP. Put a clip in or take one out and the middle
 * of a hundred moves by a fraction nobody can see; every clip was brought to
 * that fraction, so every part of a long film was a different part, and each
 * small edit made all of it again (1 Jan 2027: thirty copies of one film in a
 * day, ten parts every time). Within a step the film's middle is where it was.
 */
const MID_STEP = 6, SPAN_STEP = 12, COLOUR_STEP = 4;
const step = (n: number, by: number): number => Math.round(n / by) * by;

/** What to do to each clip, by its id. One already where the rest are isn't here. */
export function matched(all: ReadonlyArray<{ id: string; light: Light | null | undefined }>): Map<string, Tone> {
  const have = all.flatMap((c) => (c.light ? [{ id: c.id, l: c.light, span: Math.max(20, c.light.high - c.light.low) }] : [])), out = new Map<string, Tone>();
  if (have.length < MATCH_LEAST) return out;
  const mid = step(middle(have.map((c) => c.l.mid)), MID_STEP), span = step(middle(have.map((c) => c.span)), SPAN_STEP), coloured = have.filter((c) => c.l.colour > NO_COLOUR), colour = coloured.length ? Math.max(COLOUR_STEP, step(middle(coloured.map((c) => c.l.colour)), COLOUR_STEP)) : 0;
  for (const c of have) {
    /* Its brights and darks brought as far apart as the rest's, then its middle to where theirs is; whatever moving it up or down can't do, its light does. */
    const want = c.l.mid + (mid - c.l.mid) * WAY, by = within(1 + (span / c.span - 1) * WAY, LIGHT), moved = within(want - by * c.l.mid, MOVED), light = within((want - moved) / Math.max(12, c.l.mid), LIGHT);
    /* The same said as CSS says it: light first, then contrast about the middle grey. */
    const contrast = 1 - moved / 128, gain = light / contrast, sat = c.l.colour > NO_COLOUR && colour ? within(1 + (colour / (c.l.colour * light) - 1) * WAY, COLOUR) : 1;
    const t = { gain: r3(gain), contrast: r3(contrast), colour: r3(sat) };
    if (Math.abs(t.gain - 1) > 0.03 || Math.abs(t.contrast - 1) > 0.03 || Math.abs(t.colour - 1) > 0.05) out.set(c.id, t);
  }
  return out;
}

export interface LightToFind { clip: FilmClip; from: number; till: number }
/** The clips in the film whose light hasn't been looked at where they now play. */
export function lightToFind(film: ComputedFilm, clips: FilmClip[], finds: Find[]): LightToFind[] {
  const seen = new Set<string>();
  return film.sections.flatMap((s) => s.blocks.flatMap((b, i) => {
    const ref = { section: s.id, i }, last = clipOf(clips, ref), on = cutsOn(clips, ref, finds.filter((f) => f.ref.section === s.id && f.ref.i === i).at(-1)) ?? (last ? [last] : []);
    return on.flatMap((c) => {
      const from = c.fromMs / 1000, till = Math.min(from + Math.max(1, Math.min(20, b.dur)), c.durMs ? c.durMs / 1000 : Infinity);
      if (isPhoto(c) || till - from < 0.2 || seen.has(c.id) || (c.light && c.light.from <= from + 1 && c.light.till >= Math.min(till, from + 3) - 1)) return [];
      seen.add(c.id);
      return [{ clip: c, from, till }];
    });
  }));
}

export const LIGHTS_AT_ONCE = 16;
const AGAIN_MS = 5 * 60_000, STUCK_MS = 25 * 60_000;
/** Ask for what is left, while the film's clips are to be matched. */
export async function askLight(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: Pick<FilmNow, "film" | "clips" | "finds" | "wide">, at = Date.now()): Promise<boolean> {
  if (!now.wide.match || !lightToFind(now.film, now.clips, now.finds).length) return false;
  const last = await latestJobFor(db, projectId, userId, ["light"]);
  if (last && ((last.state === "failed" && at - (last.finished_at ?? last.created_at) < AGAIN_MS) || ((last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS))) return false;
  const job = await createJob(db, { user_id: userId, type: "light", ref_id: projectId });
  await send({ type: "film-light", jobId: job.id, userId, projectId });
  return true;
}

export type AskLight = (key: string, on: string, spans: Array<{ from: number; for: number }>) => Promise<Array<Light | null>>;
/** The machine, asked about some stretches of one file. */
export const lightOn = (env: Env): AskLight => async (key, on, spans) => {
  const encoder = encoderFor(env, on);
  if (!encoder) throw new Error("the machine that measures light isn't running");
  const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const res = await encoder.fetch("http://container/light", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, spans }), signal: AbortSignal.timeout(5 * 60 * 1000) });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; spans?: unknown[]; error?: string } | null;
  if (!res.ok || !body?.ok || !Array.isArray(body.spans) || body.spans.length !== spans.length) throw new Error((body?.error ?? "").slice(0, 200) || `measuring its light failed (${res.status})`);
  return body.spans.map((s) => (s === null ? null : readLight(s)));
};

/** Measure the next few, and say how many are left. */
export async function runFilmLight(env: Pick<Env, "DB">, userId: string, projectId: string, ask: AskLight = lightOn(env as Env), now = Date.now, onProgress: (done: number, of: number) => Promise<unknown> = async () => undefined): Promise<{ done: number; left: number }> {
  const own = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(env.DB, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const film = await filmNow(env.DB, projectId, plan), all = lightToFind(film.film, film.clips, film.finds), mine = all.slice(0, LIGHTS_AT_ONCE), files = new Map<string, LightToFind[]>();
  for (const t of mine) files.set(t.clip.key, [...(files.get(t.clip.key) ?? []), t]);
  let done = 0, why: unknown = null;
  for (const [key, ts] of files) {
    try {
      const got = await ask(key, `film-${projectId}`, ts.map((t) => ({ from: t.from, for: t.till - t.from })));
      for (const [k, t] of ts.entries()) {
        await env.DB.prepare("UPDATE film_clips SET light = ? WHERE id = ? AND project_id = ?").bind(JSON.stringify({ from: t.from, till: t.till, at: now(), light: got[k] ?? null } satisfies KeptLight), t.clip.id, projectId).run();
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
