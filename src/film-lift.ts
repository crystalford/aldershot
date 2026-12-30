/**
 * YOUR VOICE FROM ONE VIDEO, OVER THE PICTURES OF OTHERS (decision 192).
 *
 * The owner, 30 Dec 2026, from cutting a film out of his vlogs: "I say
 * something in vlog A. I want to hear only that sentence, while the picture
 * shows vlog B, C and D." A line of the narrator's needed a new take, and a
 * clip in its own sound brings its own picture. So a line can say which of
 * the person's videos it was said in, and when:
 *
 *   "Well I'm trying to cut to infinite life."
 *   [voice: me, Aug 19 | https://aldershot.io/sources/<id> | 3:18-3:24]
 *   [clip: Driving into the sun | … ]
 *
 * WHAT IT BECOMES IS A TAKE (src/film-takes.ts), so everything a recorded line
 * does it does: the shot is as long as it, pictures cut where its phrases
 * start, captions follow its words, the music goes under it. Two steps get it
 * there, on our own machine, and nothing is asked of a model:
 *
 *   1. The stretch somebody gave, with a little either side, is taken out of
 *      the video and the words are looked for in it (src/clip-words.ts).
 *   2. It is taken again, from the first word to the last, cleaned up and set
 *      to one level, so three lines from three cars are as loud as each other.
 *
 * Only that much of the video is read, so it can be hours long and in the
 * person's own storage: no editing copy is made for this.
 *
 * WORDS THAT AREN'T THERE ARE SAID TO BE MISSING, and the line stays silent.
 * The wrong sentence played under somebody's own name would be worse than none.
 */
import { alignQuotes } from "./align-source.ts";
import { cutFor, quoteWords, type QuoteHeard } from "./clip-words.ts";
import { presignSource } from "./connections.ts";
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import type { BlockRef } from "./film-needs.ts";
import { voiceTime, type OverVoice } from "./film-over.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { addFilmTake } from "./film-takes.ts";
import { ownFootage } from "./home-fetch.ts";
import { ulid } from "./id.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";

/** What of the video is taken either side of the times given, to look for the words in; and the least a voice is. */
export const LIFT_ROOM_S = 2.5;
/** How soft its ends are. It is cut in the quiet beside the words, which can be a few hundredths, and a longer fade would take the start of the first of them. */
export const LIFT_FADE = { in: 0.03, out: 0.08 } as const;

export interface ToLift { ref: BlockRef; text: string; voice: OverVoice; key: string }

/** What a lifted line is of: the words, and where they were said. Any other words or times are looked for again. */
export function liftKey(text: string, v: OverVoice): string {
  const s = `${quoteWords(text).join(" ")}|${ownFootage(v.url) ?? v.url}|${v.atS}|${v.tillS}|${v.exact ? "exact" : ""}`;
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return ((b >>> 0).toString(36) + (a >>> 0).toString(36)).padStart(12, "0");
}
const fileOf = (userId: string, projectId: string, key: string): string => `u/${userId}/films/${projectId}/lift-${key}.m4a`;

/** Every line that says which video it was said in. */
export const lifted = (film: ComputedFilm): ToLift[] =>
  film.sections.flatMap((s) => s.blocks.flatMap((b, i) => { const v = b.own?.over?.voice; return v && b.sound.mode === "vo" ? [{ ref: { section: s.id, i }, text: b.sound.text, voice: v, key: liftKey(b.sound.text, v) }] : []; }));

/** What went wrong with one, as its shot and the check say it. */
export interface LiftWrong { ref: BlockRef; why: string }
interface Kept { key: string; r2_key: string | null; dur_ms: number | null; words: string | null; why: string | null; at: number }
const keptFor = async (db: D1Database, projectId: string): Promise<Map<string, Kept>> => new Map(((await db.prepare("SELECT key, r2_key, dur_ms, words, why, at FROM film_lifts WHERE project_id = ?").bind(projectId).all<Kept>()).results ?? []).map((r) => [r.key, r]));

/** The lines of a film whose voice couldn't be had, and why. */
export async function liftsWrong(db: D1Database, projectId: string, film: ComputedFilm): Promise<LiftWrong[]> {
  const all = lifted(film);
  if (!all.length) return [];
  const kept = await keptFor(db, projectId);
  return all.flatMap((l) => { const why = kept.get(l.key)?.why; return why ? [{ ref: l.ref, why }] : []; });
}

/** What a shot's page says of the voice its line has. */
export const liftOn = (v: OverVoice | undefined, why: string | undefined): { href: string; says: string; why?: string } | undefined => (v ? { href: `/sources/${ownFootage(v.url) ?? ""}`, says: `${v.what ? `${v.what}, ` : ""}${voiceTime(v.atS)} to ${voiceTime(v.tillS)}`, ...(why ? { why } : {}) } : undefined);

/** The lines still to be lifted. One that is on its line, or that somebody has recorded over since, is done; one that failed is not tried again until it is changed. */
function left(all: ToLift[], now: Pick<FilmNow, "takes">, kept: Map<string, Kept>): ToLift[] {
  return all.filter((l) => !now.takes.some((t) => t.ref.section === l.ref.section && t.ref.i === l.ref.i && t.r2Key.includes(`/lift-${l.key}.`)) && !kept.get(l.key)?.why);
}

const AGAIN_MS = 3 * 60_000, STUCK_MS = 25 * 60_000;
/** Ask for the voices a film is waiting for. One lifted before is put on its line there and then; for the rest, one job at a time. Answers whether the film changed, or will. */
export async function askLifts(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: Pick<FilmNow, "film" | "takes">, at = Date.now()): Promise<{ put: number; sent: boolean }> {
  const all = lifted(now.film);
  if (!all.length) return { put: 0, sent: false };
  const kept = await keptFor(db, projectId), todo = left(all, now, kept);
  let put = 0;
  for (const l of todo) { const k = kept.get(l.key); if (k?.r2_key) { await onLine(db, projectId, l, k, at + put); put++; } }
  if (!todo.some((l) => !kept.get(l.key)?.r2_key)) return { put, sent: false };
  const last = await latestJobFor(db, projectId, userId, ["lift"]);
  if (last && ((last.state === "failed" && at - (last.finished_at ?? last.created_at) < AGAIN_MS) || ((last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS))) return { put, sent: false };
  const job = await createJob(db, { user_id: userId, type: "lift", ref_id: projectId });
  await send({ type: "film-lift", jobId: job.id, userId, projectId });
  return { put, sent: true };
}

/** On its line as a take that has been measured: which it has, word by word. */
async function onLine(db: D1Database, projectId: string, l: ToLift, k: Pick<Kept, "r2_key" | "dur_ms" | "words">, at: number): Promise<void> {
  const id = await addFilmTake(db, { projectId, ref: l.ref, r2Key: k.r2_key!, durMs: k.dur_ms, mime: "audio/mp4", heard: { in: 0, out: k.dur_ms! } }, at);
  await db.prepare("UPDATE film_takes SET verdict = 'matches', measured_ms = ?, words = ? WHERE id = ?").bind(k.dur_ms, k.words, id).run();
}

/** The machine's two answers, passed in so a test can stand in for it. */
export interface LiftMachine {
  /** A stretch of a file, cleaned and level. */
  cut: (url: string, at: { from: number; to: number; fade?: { in: number; out: number } }) => Promise<Uint8Array>;
  /** Where the words are in a file already here. */
  find: (key: string, words: string[], endMs: number) => Promise<QuoteHeard | null>;
}
export function liftMachine(env: Env, userId: string): LiftMachine {
  /* The one a person's recordings are lined up on, which has the model loaded (src/align-source.ts, alignTake). */
  const on = `takes-${userId}`;
  return {
    cut: async (url, at) => {
      const encoder = encoderFor(env, `align-${on}`);
      if (!encoder) throw new Error("no machine to take the voice out with");
      const res = await encoder.fetch("http://container/voice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, ...at }), signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`the voice wasn't taken out (${res.status}): ${(await res.text().catch(() => "")).slice(-300)}`);
      return new Uint8Array(await res.arrayBuffer());
    },
    find: async (key, words, endMs) => (await alignQuotes(env, key, on, [{ startMs: 0, endMs, words }]))[0],
  };
}

export const LIFT_WHY = {
  gone: "The video this line’s voice is from isn’t on your Footage any more.",
  away: "The storage this line’s voice is in can’t be reached. Check its connection in Settings.",
  past: "The times given for this line’s voice are past the end of its video.",
} as const;
export const notFound = (v: OverVoice, title: string): string => `These words weren’t heard in “${title}” from ${voiceTime(v.atS)} to ${voiceTime(v.tillS)}, so the line has no voice yet. Check the words and the times, or add “exact” to use the times as they are.`;

/** Lift what a film is waiting for. Each is kept as it is made, so one that stops part-way goes on from there. */
export async function runLifts(env: Pick<Env, "DB" | "MEDIA"> & Partial<Env>, userId: string, projectId: string, machine: LiftMachine = liftMachine(env as Env, userId), say: (done: number, of: number) => Promise<unknown> = async () => undefined, clock = Date.now): Promise<number> {
  const db = env.DB, own = await db.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(db, projectId) : null;
  if (!plan) return 0;
  const now = await filmNow(db, projectId, plan), kept = await keptFor(db, projectId), todo = left(lifted(now.film), now, kept);
  let done = 0, stopped: unknown = null;
  for (const l of todo) {
    let k: Kept | null = kept.get(l.key) ?? null;
    try {
      k ??= await lift(env as Env, userId, projectId, l, machine, clock());
      kept.set(l.key, k);
      if (k.r2_key) await onLine(db, projectId, l, k, clock());
      done++;
    } catch (e) {
      stopped = e;
    }
    await say(done, todo.length);
  }
  /* The rest are on their lines; this one is asked for again (`askLifts`). */
  if (stopped) throw stopped;
  return done;
}

async function lift(env: Env, userId: string, projectId: string, l: ToLift, machine: LiftMachine, at: number): Promise<Kept> {
  const db = env.DB, id = ownFootage(l.voice.url), v = l.voice;
  const keep = async (k: Omit<Kept, "key" | "at">): Promise<Kept> => {
    await db.prepare("INSERT INTO film_lifts (id, project_id, key, r2_key, dur_ms, words, why, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(project_id, key) DO UPDATE SET r2_key = excluded.r2_key, dur_ms = excluded.dur_ms, words = excluded.words, why = excluded.why, at = excluded.at").bind(ulid(at), projectId, l.key, k.r2_key, k.dur_ms, k.words, k.why, at).run();
    return { key: l.key, at, ...k };
  };
  const wrong = (why: string): Promise<Kept> => keep({ r2_key: null, dur_ms: null, words: null, why });
  const src = id ? await db.prepare("SELECT title, r2_key, connection_id, duration_s FROM sources WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(id, userId).first<{ title: string; r2_key: string; connection_id: string | null; duration_s: number | null }>() : null;
  if (!src) return wrong(LIFT_WHY.gone);
  if (src.duration_s && v.atS >= src.duration_s) return wrong(LIFT_WHY.past);
  const url = src.connection_id ? await presignSource(env, userId, src) : (await presignGet(env, src.r2_key, 1800)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${src.r2_key}` : null);
  if (!url) return wrong(LIFT_WHY.away);

  const file = fileOf(userId, projectId, l.key), from = Math.max(0, v.atS - LIFT_ROOM_S), to = Math.min(v.tillS + LIFT_ROOM_S, src.duration_s ?? Infinity), words = quoteWords(l.text);
  await env.MEDIA.put(file, await machine.cut(url, { from, to }), { httpMetadata: { contentType: "audio/mp4" } });
  const heard = await machine.find(file, words, Math.round((to - from) * 1000)), told = { in: v.atS - from, out: v.tillS - from };
  const cut = v.exact ? { in: told.in, out: told.out } : heard && cutFor(heard, words, told);
  /* Both ends, or it isn't the sentence that was asked for. */
  if (!cut || cut.in === null || cut.out === null) { await env.MEDIA.delete(file); return wrong(notFound(v, src.title)); }
  await env.MEDIA.put(file, await machine.cut(url, { from: from + cut.in, to: from + cut.out, fade: LIFT_FADE }), { httpMetadata: { contentType: "audio/mp4" } });
  const secs = cut.out - cut.in, r = (n: number): number => Math.round(n * 1000) / 1000, start = cut.in;
  const placed = (heard?.words ?? []).flatMap((w, i) => (w && w[0] >= start - 0.05 && w[1] <= start + secs + 0.05 ? [{ w: words[i], s: r(Math.max(0, w[0] - start)), e: r(Math.min(secs, w[1] - start)) }] : []));
  return keep({ r2_key: file, dur_ms: Math.round(secs * 1000), words: placed.length ? JSON.stringify(placed) : null, why: null });
}
