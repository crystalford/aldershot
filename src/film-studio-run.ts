/** What does the cleaning and the measuring (src/film-studio.ts), a film's worth at a time. */
import { curveIn, DELIVERY_MADE } from "./film-delivery.ts";
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";
import { shotsNow } from "./film-player.ts";
import { loudIn } from "./film-redo.ts";
import { CLIP_LUFS, type Even, keepSound, LOUD, HOW, nothingLeft, OLD_MACHINE, soundsLeft, spanKey, studioKey, type ToDo } from "./film-studio.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";

/** Lines done at once, each on a machine of its own, and stretches measured in one ask. */
export const LANES = 3, SPANS_AT_ONCE = 30;
/** As long as one job takes new work on, well inside what the queue allows, and as long as one that says nothing is taken to be going. */
const WORK_MS = 9 * 60_000, STUCK_MS = 20 * 60_000;

/** The machine that answered is from before it knew how: a new version reaches them a few at a time. Nothing was tried, so nothing is counted against the line; it is asked for again. */
export class NotYet extends Error {}

export interface Studio {
  voice(key: string, lane: number): Promise<{ bytes: ArrayBuffer; lufs: number }>;
  loud(spans: ToDo["spans"]): Promise<Array<{ lufs: number | null; usual?: number | null; even?: Even } | { why: string }>>;
}

export function studioOn(env: Env, userId: string): Studio {
  const ask = async (name: string, path: string, body: unknown, ms: number): Promise<Response> => {
    const machine = encoderFor(env, name);
    if (!machine) throw new Error("there is no machine for it here");
    const res = await machine.fetch(`http://container${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    if (!res.ok) {
      const why = (await res.json().catch(() => null) as { error?: string } | null)?.error ?? `the machine answered ${res.status}`;
      throw OLD_MACHINE.test(why) ? new NotYet(why) : new Error(why);
    }
    return res;
  };
  return {
    async voice(key, lane) {
      const res = await ask(`align-studio-${userId}-${lane}`, "/studio", { url: await presignGet(env, key, 3600) }, 8 * 60_000);
      return { bytes: await res.arrayBuffer(), lufs: Number(res.headers.get("x-lufs")) };
    },
    async loud(spans) {
      const urls = new Map(await Promise.all([...new Set(spans.map((s) => s.key))].map(async (k) => [k, await presignGet(env, k, 3600)] as const)));
      const res = await ask(`align-studio-${userId}-0`, "/loudness", { target: CLIP_LUFS, spans: spans.map((s) => ({ url: urls.get(s.key), from: s.from / 1000, seconds: (s.to - s.from) / 1000 })) }, 8 * 60_000);
      const got = ((await res.json()) as { spans: Array<{ lufs: number | null; usual?: number | null; even?: Even } | { why: string }> }).spans;
      /* One from before it measured what is usual says only the average. */
      if (got.some((x) => "lufs" in x && x.lufs !== null && x.usual === undefined)) throw new NotYet("missing url");
      return got;
    },
  };
}

/** Asked for, where there is something to do and nobody is at it. How many things there are. */
export async function askSounds(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, left: ToDo, at = Date.now()): Promise<number> {
  const n = left.voices.length + left.spans.length + left.louds.length + left.hows.length;
  if (!n) return 0;
  const j = await latestJobFor(db, projectId, userId, ["studio"]);
  if (j && (j.state === "queued" || j.state === "running") && at - Math.max(j.created_at, (j as { beat_at?: number | null }).beat_at ?? 0) < STUCK_MS) return n;
  const job = await createJob(db, { user_id: userId, type: "studio", ref_id: projectId });
  await send({ type: "film-sound", jobId: job.id, userId, projectId });
  return n;
}
/** The same, for a film nobody has read yet: after a line is recorded. */
export async function askSoundsOf(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string): Promise<number> {
  const plan = await getFilmPlan(db, projectId), now = plan ? await filmNow(db, projectId, plan) : null;
  return now ? askSounds(db, send, userId, projectId, soundsLeft(now, shotsNow(now))) : 0;
}

/** The largest recording read whole to be looked at: five minutes of one line. */
const LOUD_BYTES = 30_000_000;

/**
 * Until nothing is left, or this job has been at it long enough, when it says
 * there is more and another takes it on. Each thing is kept as it is done, and
 * one that fails is kept as failed and holds nothing else up.
 */
export async function runSounds(env: Pick<Env, "DB" | "MEDIA">, o: { userId: string; projectId: string }, studio: Studio, beat: (left: number) => Promise<unknown> = async () => undefined, ms: () => number = Date.now): Promise<{ more: boolean; done: number; failed: number }> {
  const t0 = ms(), why = (e: unknown): string => (e instanceof Error ? e.message : String(e));
  /* Nothing is done twice by one job, whatever is said to be left: something done and not seen to be would go round for ever. */
  const had = new Set<string>();
  let done = 0, failed = 0, early = false;
  for (;;) {
    const owned = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(o.projectId, o.userId).first(), plan = owned ? await getFilmPlan(env.DB, o.projectId) : null;
    if (!plan) return { more: false, done, failed };
    const now = await filmNow(env.DB, o.projectId, plan), all = soundsLeft(now, shotsNow(now), ms()), left = { voices: all.voices.filter((k) => !had.has(k)), spans: all.spans.filter((s) => !had.has(spanKey(s))) };
    /* Read here: it is arithmetic on a file this has already. */
    for (const k of [...new Set([...all.louds, ...all.hows])].filter((x) => !had.has(`${x}#`))) {
      had.add(`${k}#`);
      const file = await env.MEDIA.get(k), all_ = file && file.size <= LOUD_BYTES ? await file.arrayBuffer() : null;
      if (all.louds.includes(k)) await keepSound(env.DB, o.projectId, { key: k, part: LOUD, lufs: all_ ? loudIn(all_) : null }, ms());
      if (all.hows.includes(k)) await keepSound(env.DB, o.projectId, { key: k, part: HOW, lufs: DELIVERY_MADE, even: all_ ? curveIn(all_) : null }, ms());
    }
    if (nothingLeft(left)) return { more: false, done, failed };
    if (ms() - t0 > WORK_MS) return { more: true, done, failed };
    await beat(left.voices.length + left.spans.length);
    /* The quick half first: it is a second or two a clip. */
    if (left.spans.length) {
      const some = left.spans.slice(0, SPANS_AT_ONCE), got = await studio.loud(some).catch((e) => { early ||= e instanceof NotYet; return some.map(() => ({ why: why(e) })); });
      if (early) return { more: false, done, failed };
      for (const [k, s] of some.entries()) {
        had.add(spanKey(s));
        const g = got[k] ?? { why: "it wasn't answered" }, part = spanKey(s).slice(s.key.length + 1);
        if ("why" in g) failed++; else done++;
        await keepSound(env.DB, o.projectId, { key: s.key, part, ...("why" in g ? { why: g.why } : { lufs: g.lufs, even: g.even ?? null }) }, ms());
      }
    }
    const next = left.voices.slice(0, LANES * 2);
    for (const k of next) had.add(k);
    await Promise.all(Array.from({ length: LANES }, async (_, lane) => {
      for (let key = next.shift(); key !== undefined && !early; key = next.shift()) {
        try {
          const got = await studio.voice(key, lane), to = studioKey(key);
          if (got.bytes.byteLength < 1000) throw new Error("nothing came back");
          await env.MEDIA.put(to, got.bytes, { httpMetadata: { contentType: "audio/flac" } });
          await keepSound(env.DB, o.projectId, { key, studio: to, lufs: got.lufs }, ms());
          done++;
        } catch (e) {
          if (e instanceof NotYet) { early = true; return; }
          failed++;
          await keepSound(env.DB, o.projectId, { key, why: why(e) }, ms());
        }
      }
    }));
    if (early) return { more: false, done, failed };
  }
}
