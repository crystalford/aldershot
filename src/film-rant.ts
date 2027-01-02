/**
 * THE RANT BECOMES THE MUSIC (decision 259). On the owner's list, 1 Jan 2027:
 * his words, his breaths and his hand on the desk turn into a beat while he is
 * still going, it carries on under what is said about him, and it stops dead.
 *
 * MADE OUT OF THE CLIP AND NOTHING ELSE (container/rant.py): the heaviest
 * thump in it is the low knock, the sharpest T or K the crack, its S the
 * ticks, a word or two comes back where nobody is talking, and one held vowel
 * is the chord. The tempo is the one they were talking at, on their own
 * stresses. It is arithmetic on our own machine: no model, and no money.
 *
 * WHERE IT IS HEARD is worked out from the film (invariant 1): from partway
 * through the clip to the end of its section, or to whatever says something
 * else of the music first. Everything else the film plays is out meanwhile.
 * How loud it is at each moment is in the file, low under anybody talking, so
 * a page and an export play the same thing.
 *
 * MADE AGAIN WHEN THE TIMES CHANGE: a line recorded, a shot moved. It is known
 * by what it was made from, and takes seconds.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import type { PlayShot } from "./film-player.ts";
import { markOf } from "./film-rev.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";

/** Raised when how it is made changes: each is made again. */
export const RANT_MADE = 1;
/** The least of somebody there has to be, and the longest it goes on for. */
export const RANT_LEAST_S = 3, RANT_MOST_S = 90;
export const RANT_TRIES = 3, RANT_AGAIN_MS = 5 * 60_000;

/** What one is made from. Seconds: `from` and `to` in the clip's file, the rest from where the clip starts in the film. */
export interface RantAsk { key: string; from: number; to: number; long: number; /** It starts to be heard, and they finish. */ starts: number; ends: number; talk: Array<[number, number]> }
export interface RantOn { /** Where in the film it starts, and for how long. */ at: number; dur: number; mark: string; ask: RantAsk; /** Its file, once it is made. */ src: string | null }

const r2 = (n: number): number => Math.round(n * 100) / 100;
/** When somebody is talking in a shot, from its start: none where nobody is. */
function talkIn(s: PlayShot): [number, number] | null {
  if (s.clip?.sound) return [s.heard?.from ?? 0, s.heard?.to ?? s.dur];
  if (s.sound.take) return [0, Math.min(s.dur, s.sound.to !== undefined ? s.sound.to - (s.sound.from ?? 0) : s.dur - (s.breath ?? 0))];
  return s.sound.mode === "vo" && s.sound.text ? [0, s.dur - (s.breath ?? 0)] : null;
}

/** The film's shots with each rant's music on the shot it starts in, and everything else that plays out of its way. */
export function withRants(shots: PlayShot[], made: ReadonlyMap<string, string> = new Map()): PlayShot[] {
  if (!shots.some((s) => s.clip?.rant)) return shots;
  const out = shots.map((s) => ({ ...s }));
  let till = -1;
  out.forEach((s, k) => {
    if (k <= till || !s.clip?.rant || !s.clip.sound || !s.section) return;
    const ends = Math.min(s.dur, s.heard?.to ?? s.dur);
    if (ends < RANT_LEAST_S) return;
    let e = k;
    while (e + 1 < out.length && out[e + 1]!.section === s.section && !out[e + 1]!.clip?.rant && out[e + 1]!.look !== "credits" && !["out", "hold", "film", "up"].includes(out[e + 1]!.music ?? "") && out[e + 1]!.startS + out[e + 1]!.dur - s.startS <= RANT_MOST_S) e++;
    const last = out[e]!, long = r2(last.startS + (last.dead ?? last.dur) - s.startS);
    /* Somebody who talks for a while is well into it before it comes up; a short one, just before they stop. */
    const starts = r2(ends >= 6 ? ends * 0.45 : Math.max(0.4, ends - 2.5));
    const ask: RantAsk = { key: s.clip.src.replace(/^\/media\//, "").split("#")[0]!, from: r2(s.clip.fromS), to: r2(s.clip.fromS + ends), long, starts, ends: r2(ends), talk: out.slice(k, e + 1).flatMap((x) => { const t = talkIn(x); return t ? [[r2(x.startS - s.startS + t[0]), r2(Math.min(long, x.startS - s.startS + t[1]))] as [number, number]] : []; }) };
    const mark = markOf(JSON.stringify([RANT_MADE, ask]));
    s.rant = { at: s.startS, dur: long, mark, ask, src: made.has(mark) ? `/media/${made.get(mark)}` : null };
    for (let i = k; i <= e; i++) out[i]!.music = "none";
    till = e;
  });
  return out;
}
/** What an export lays: each that is made, where it goes. */
export const rantsIn = (shots: readonly PlayShot[]): Array<{ key: string; at: number; dur: number }> => shots.flatMap((s) => (s.rant?.src ? [{ key: s.rant.src.replace(/^\/media\//, ""), at: s.rant.at, dur: s.rant.dur }] : []));

// ── made ─────────────────────────────────────────────────────────────────

export interface Rants { /** The file each was made into, by its mark. */ made: ReadonlyMap<string, string>; failed: ReadonlyMap<string, { tries: number; at: number }> }
export async function rantsOf(db: D1Database, projectId: string): Promise<Rants> {
  const { results } = await db.prepare("SELECT mark, r2_key, tries, created_at FROM film_rants WHERE project_id = ?").bind(projectId).all<{ mark: string; r2_key: string | null; tries: number; created_at: number }>();
  return { made: new Map((results ?? []).flatMap((x) => (x.r2_key ? [[x.mark, x.r2_key] as const] : []))), failed: new Map((results ?? []).flatMap((x) => (x.r2_key ? [] : [[x.mark, { tries: x.tries, at: x.created_at }] as const]))) };
}
/** The ones not made yet, and worth trying now. */
export const rantsLeft = (shots: readonly PlayShot[], r: Rants, at = Date.now()): RantOn[] =>
  shots.flatMap((s) => { const f = s.rant ? r.failed.get(s.rant.mark) : undefined; return s.rant && !s.rant.src && !(f && (f.tries >= RANT_TRIES || at - f.at < RANT_AGAIN_MS)) ? [s.rant] : []; });

const STUCK_MS = 10 * 60_000;
/** Asked for, where there is one to make and nobody is at it. It costs nothing. */
export async function askRants(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, left: readonly RantOn[], at = Date.now()): Promise<number> {
  if (!left.length) return 0;
  const j = await latestJobFor(db, projectId, userId, ["rant"]);
  if (j && (j.state === "queued" || j.state === "running") && at - j.created_at < STUCK_MS) return left.length;
  const job = await createJob(db, { user_id: userId, type: "rant", ref_id: projectId });
  await send({ type: "film-rant", jobId: job.id, userId, projectId });
  return left.length;
}

export type MakeRant = (ask: RantAsk, seed: number) => Promise<ArrayBuffer>;
export const rantOn = (env: Env, userId: string): MakeRant => async ({ key, ...ask }, seed) => {
  const machine = encoderFor(env, `film-rant-${userId}`);
  if (!machine) throw new Error("there is no machine for it here");
  const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const res = await machine.fetch("http://container/rant", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, ...ask, seed }), signal: AbortSignal.timeout(4 * 60_000) });
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? `the machine answered ${res.status}`);
  return await res.arrayBuffer();
};

/** Each that is left, made and kept. One that fails is kept as failed and holds nothing else up. */
export async function runRants(env: Pick<Env, "DB" | "MEDIA">, o: { userId: string; projectId: string }, shotsOf: () => Promise<PlayShot[] | null>, make: MakeRant, now = Date.now): Promise<{ made: number; failed: number }> {
  const shots = await shotsOf();
  let made = 0, failed = 0;
  for (const x of shots ? rantsLeft(shots, await rantsOf(env.DB, o.projectId), now()) : []) {
    const key = `u/${o.userId}/films/${o.projectId}/rants/${x.mark}.m4a`, keep = (file: string | null, why: string | null): Promise<unknown> =>
      env.DB.prepare("INSERT INTO film_rants (project_id, mark, r2_key, why, tries, created_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT(project_id, mark) DO UPDATE SET r2_key = excluded.r2_key, why = excluded.why, tries = tries + 1, created_at = excluded.created_at").bind(o.projectId, x.mark, file, why, now()).run();
    try {
      const file = await make(x.ask, parseInt(x.mark.slice(0, 6), 36) || 1);
      if (file.byteLength < 1000) throw new Error("nothing came back");
      await env.MEDIA.put(key, file, { httpMetadata: { contentType: "audio/mp4" } });
      await keep(key, null);
      made++;
    } catch (e) {
      await keep(null, (e instanceof Error ? e.message : String(e)).slice(0, 200));
      failed++;
    }
  }
  return { made, failed };
}
