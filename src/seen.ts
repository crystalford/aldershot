/**
 * FIND IT BY WHAT'S SEEN (decision 262). On the owner's list, 1 Jan 2027:
 * search his footage for "laughing" or "holding up cards", and not only for
 * what is said.
 *
 * HOW. A frame every couple of seconds of everything of his that is here is
 * gone through once on our own machine (container/seen.py), and what each one
 * shows is kept as numbers that can be held against a sentence. Looking is
 * then a sum in this Worker. No model is paid for, and nothing leaves us.
 *
 * "NOTHING LOOKS LIKE THAT" HAS TO BE AN ANSWER (invariant 4). The likeness of
 * a frame and a sentence means nothing by itself: on a shelf of old films "an
 * elephant", with none in them, came out more alike than "crying", with two.
 * So each frame is kept with the ten ordinary things it is most like, out of
 * a hundred and seventy, and what was asked for is found only where it is
 * nearer than nearly all of them. By that the elephant isn't there, and the
 * two who are crying are first. What is shown is words: Strong, Worth a look,
 * Long shot (invariant 3).
 *
 * WHAT IS HERE: the clips in his projects, his photos, and his own videos. A
 * video known only by its link has no file here, so it can't be looked in, and
 * the page says so.
 */
import type { FilmVideo } from "./film-footage.ts";
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";
import { playableKey } from "./sources.ts";

/** Raised when what is kept of a frame changes: each file is gone through again. */
export const SEEN_MADE = 1;
const SIZE = 512, NEAR = 10;
/** How much nearer what was asked has to be than the third of the ordinary things, for each word said of it. */
export const STRONG = 0.012, WORTH = 0.004, LONG = 0;
export const FOUND_MOST = 60, ASK_MOST = 120, TRIES = 3, AGAIN_MS = 10 * 60_000;
/** Two moments of one file nearer than this are one find. */
export const APART_S = 8;

// ── what is known of a frame ────────────────────────────────────────

export interface Seen { /** When each kept frame is, in seconds into the file. */ at: number[]; /** Each one's 512, a byte each, one after another. */ v: Uint8Array; /** And the ten ordinary things it is nearest: which, and how near. */ b: Uint8Array }
export const bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function base64(u: Uint8Array): string { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }
/** What a byte stands for: written by its square root (container/seen.py, `small`). */
const WORTH_OF = Float32Array.from({ length: 256 }, (_, i) => { const n = i > 127 ? i - 256 : i; return (Math.sign(n) * n * n) / 16129; });
/** A sentence's 512, as a length of one. */
export function unitOf(v: Uint8Array): Float32Array {
  const out = Float32Array.from(v, (x) => WORTH_OF[x]!), long = Math.hypot(...out) || 1;
  return out.map((x) => x / long);
}
export type Word = "strong" | "worth" | "long";
export const wordOf = (m: number): Word | null => (m >= STRONG ? "strong" : m >= WORTH ? "worth" : m >= LONG ? "long" : null);
/** How much nearer each frame is to what was asked than to the third nearest of the ordinary things that don't mean the same. */
export function marginsIn(s: Seen, ask: Float32Array, same: ReadonlySet<number>): number[] {
  return s.at.map((_, i) => {
    let dot = 0, sq = 0;
    for (let k = 0, o = i * SIZE; k < SIZE; k++) { const x = WORTH_OF[s.v[o + k]!]!; dot += x * ask[k]!; sq += x * x; }
    const o = i * NEAR * 3, near: number[] = [];
    for (let k = 0; k < NEAR && near.length < 3; k++) if (!same.has(s.b[o + k]!)) near.push((s.b[o + NEAR + k * 2]! + s.b[o + NEAR + k * 2 + 1]! * 256) / 10_000);
    return dot / (Math.sqrt(sq) || 1) - (near.at(-1) ?? 0);
  });
}

// ── what there is to look in ─────────────────────────────────────────

export interface SeenFile { key: string; still: boolean; /** How long it is, when that is known. */ secs: number | null }
/** Every file of theirs there is: a clip once, however many projects it is in. */
export async function filesOf(db: D1Database, userId: string): Promise<SeenFile[]> {
  const [clips, own] = await Promise.all([
    db.prepare("SELECT c.r2_key AS key, MAX(c.mime) AS mime, MAX(c.dur_ms) AS ms, MAX(c.created_at) AS at FROM film_clips c JOIN v2_projects p ON p.id = c.project_id WHERE p.user_id = ? AND p.deleted_at IS NULL AND c.off = 0 AND c.source_id IS NULL GROUP BY c.r2_key ORDER BY at DESC LIMIT 5000").bind(userId).all<{ key: string; mime: string; ms: number | null }>(),
    db.prepare("SELECT r2_key, proxy_r2_key, duration_s FROM sources WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 2000").bind(userId).all<{ r2_key: string; proxy_r2_key: string | null; duration_s: number | null }>(),
  ]);
  return [
    ...(clips.results ?? []).filter((c) => /^(?:video|image)\//.test(c.mime) && c.mime !== "image/svg+xml").map((c) => ({ key: c.key, still: c.mime.startsWith("image/"), secs: c.ms ? c.ms / 1000 : null })),
    ...(own.results ?? []).map((s) => ({ key: playableKey(s), still: false, secs: s.duration_s })),
  ];
}
/** How many seconds apart its frames are: two, and further in something long, so no file is more than a thousand. */
export const everyOf = (secs: number | null): number => Math.max(2, Math.ceil((secs ?? 0) / 1000));

interface Kept { done: Set<string>; spent: Set<string> }
async function keptOf(db: D1Database, userId: string, at: number): Promise<Kept> {
  const { results } = await db.prepare("SELECT r2_key, frames IS NOT NULL AS ok, tries, made, created_at FROM seen_files WHERE user_id = ?").bind(userId).all<{ r2_key: string; ok: number; tries: number; made: number; created_at: number }>(), now = (results ?? []).filter((r) => r.made === SEEN_MADE);
  return { done: new Set(now.filter((r) => r.ok).map((r) => r.r2_key)), spent: new Set(now.filter((r) => !r.ok && (r.tries >= TRIES || at - r.created_at < AGAIN_MS)).map((r) => r.r2_key)) };
}
export async function seenLeft(db: D1Database, userId: string, at = Date.now()): Promise<{ left: SeenFile[]; done: number; of: number }> {
  const [files, kept] = await Promise.all([filesOf(db, userId), keptOf(db, userId, at)]);
  return { left: files.filter((f) => !kept.done.has(f.key) && !kept.spent.has(f.key)), done: files.filter((f) => kept.done.has(f.key)).length, of: files.length };
}

// ── gone through ───────────────────────────────────────────────────

export interface FrameSaid { n: number; v: string; b: string }
export interface Eyes { frames(files: ReadonlyArray<SeenFile & { every: number }>): Promise<Array<FrameSaid[] | null>>; words(ask: string): Promise<{ v: string; same: number[] }> }
const frameOk = (f: unknown): f is FrameSaid => { const x = f as FrameSaid | null; return Boolean(x) && Number.isInteger(x!.n) && typeof x!.v === "string" && typeof x!.b === "string" && bytes(x!.v).length === SIZE && bytes(x!.b).length === NEAR * 3; };
export const eyesOn = (env: Env, userId: string): Eyes => {
  const ask = async (path: string, body: unknown, ms: number): Promise<Record<string, unknown>> => {
    const machine = encoderFor(env, `seen-${userId}`);
    if (!machine) throw new Error("there is no machine for it here");
    const res = await machine.fetch(`http://container${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(ms) });
    const b = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok || !b?.ok) throw new Error((typeof b?.error === "string" ? b.error : "") || `the machine answered ${res.status}`);
    return b;
  };
  return {
    async frames(files) {
      const urls = await Promise.all(files.map(async (f) => (await presignGet(env, f.key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${f.key}` : null)));
      if (urls.some((u) => !u)) throw new Error("they can't be read from storage");
      const got = (await ask("/seen", { files: files.map((f, k) => ({ url: urls[k], every: f.every, still: f.still })) }, 12 * 60_000)).files;
      if (!Array.isArray(got) || got.length !== files.length) throw new Error("it answered for something else");
      return got.map((f) => (Array.isArray(f) && f.every(frameOk) ? (f as FrameSaid[]) : null));
    },
    async words(what) {
      const got = (await ask("/seen/words", { words: [what] }, 90_000)).words as Array<{ v: string; same: number[] }> | undefined, w = got?.[0];
      if (!w || typeof w.v !== "string" || bytes(w.v).length !== SIZE || !Array.isArray(w.same)) throw new Error("the words couldn't be read");
      return { v: w.v, same: w.same.filter((n) => Number.isInteger(n)) };
    },
  };
};

const WORK_MS = 10 * 60_000, AT_ONCE = 10, SECS_AT_ONCE = 1800;
/** Until nothing is left, or it has been at it long enough, when another takes it on. Each file is kept as it is done; one that can't be read is kept as that. */
export async function runSeen(env: Pick<Env, "DB">, userId: string, eyes: Eyes, beat: (done: number, of: number) => Promise<unknown> = async () => undefined, now = Date.now): Promise<{ more: boolean; done: number; failed: number }> {
  const t0 = now(), had = new Set<string>();
  let done = 0, failed = 0;
  for (;;) {
    const all = await seenLeft(env.DB, userId, now()), left = all.left.filter((f) => !had.has(f.key));
    if (!left.length) return { more: false, done, failed };
    if (now() - t0 > WORK_MS) return { more: true, done, failed };
    const some: SeenFile[] = [];
    for (const f of left) { if (some.length && (some.length >= AT_ONCE || some.reduce((n, x) => n + (x.secs ?? 30), 0) + (f.secs ?? 30) > SECS_AT_ONCE)) break; some.push(f); }
    for (const f of some) had.add(f.key);
    let why = "none of it could be read";
    const got = await eyes.frames(some.map((f) => ({ ...f, every: everyOf(f.secs) }))).catch((e) => { why = e instanceof Error ? e.message : String(e); return some.map(() => null); });
    for (const [k, f] of some.entries()) {
      const fr = got[k] ?? null;
      if (fr) done++; else failed++;
      await env.DB.prepare("INSERT INTO seen_files (user_id, r2_key, frames, v, b, why, tries, made, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1, ?7, ?8) ON CONFLICT(user_id, r2_key) DO UPDATE SET frames = excluded.frames, v = excluded.v, b = excluded.b, why = excluded.why, tries = CASE WHEN seen_files.made = excluded.made THEN seen_files.tries + 1 ELSE 1 END, made = excluded.made, created_at = excluded.created_at")
        .bind(userId, f.key, fr ? JSON.stringify(fr.map((x) => (f.still ? 0 : x.n * everyOf(f.secs)))) : null, fr ? joined(fr.map((x) => x.v)) : null, fr ? joined(fr.map((x) => x.b)) : null, fr ? null : why.slice(0, 200), SEEN_MADE, now()).run();
    }
    await beat(all.done + done, all.of);
  }
}
const joined = (xs: readonly string[]): string => { const all = xs.map(bytes), out = new Uint8Array(all.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of all) { out.set(x, o); o += x.length; } return base64(out); };

export async function seenGoing(db: D1Database, userId: string, at = Date.now()): Promise<{ id: string; pct: number } | null> {
  const j = await latestJobFor(db, userId, userId, ["seen"]);
  return j && (j.state === "queued" || j.state === "running") && at - j.created_at < 30 * 60_000 ? { id: j.id, pct: j.pct ?? 0 } : null;
}
export async function askSeen(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string): Promise<void> {
  if (await seenGoing(db, userId)) return;
  const job = await createJob(db, { user_id: userId, type: "seen", ref_id: userId });
  await send({ type: "seen", jobId: job.id, userId });
}

// ── looked for ──────────────────────────────────────────────────────

export const plainAsk = (t: string): string => t.replace(/\s+/g, " ").trim().toLowerCase().slice(0, ASK_MOST);
export interface Find { key: string; atS: number; word: Word; near: number }
/** Where it is seen, the nearest first: one find for each stretch of a file. */
export async function findSeen(db: D1Database, userId: string, what: string, eyes: Pick<Eyes, "words">, now = Date.now(), /** Only in these files. */ only?: ReadonlySet<string>): Promise<Find[]> {
  const ask = plainAsk(what);
  if (ask.length < 2) return [];
  const had = await db.prepare("SELECT v, same FROM seen_words WHERE user_id = ? AND words = ? AND made = ?").bind(userId, ask, SEEN_MADE).first<{ v: string; same: string }>(), w = had ? { v: had.v, same: JSON.parse(had.same) as number[] } : await eyes.words(ask);
  if (!had) await db.prepare("INSERT OR REPLACE INTO seen_words (user_id, words, v, same, made, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(userId, ask, w.v, JSON.stringify(w.same), SEEN_MADE, now).run();
  const want = unitOf(bytes(w.v)), same = new Set(w.same), live = only ?? new Set((await filesOf(db, userId)).map((f) => f.key)), out: Find[] = [];
  /* A few files at a time: hours of footage are never all held at once. */
  for (let after = ""; ; ) {
    const { results } = await db.prepare("SELECT r2_key, frames, v, b FROM seen_files WHERE user_id = ? AND made = ? AND frames IS NOT NULL AND r2_key > ? ORDER BY r2_key LIMIT 40").bind(userId, SEEN_MADE, after).all<{ r2_key: string; frames: string; v: string; b: string }>();
    for (const r of results ?? []) {
      if (!live.has(r.r2_key)) continue;
      const s: Seen = { at: JSON.parse(r.frames) as number[], v: bytes(r.v), b: bytes(r.b) }, near = marginsIn(s, want, same), mine: Find[] = [];
      for (const i of near.map((_, k) => k).sort((a, b) => near[b]! - near[a]!)) {
        const word = wordOf(near[i]!);
        if (!word || mine.length >= 6) break;
        if (!mine.some((m) => Math.abs(m.atS - s.at[i]!) < APART_S)) mine.push({ key: r.r2_key, atS: s.at[i]!, word, near: near[i]! });
      }
      out.push(...mine);
    }
    if ((results ?? []).length < 40) break;
    after = results!.at(-1)!.r2_key;
  }
  return out.sort((a, b) => b.near - a.near).slice(0, FOUND_MOST);
}

/** A find, with where it is from: its video, the moment in the whole of it where that is known, and where it is used. */
export interface Placed extends Find { title: string; who: string | null; url: string | null; /** Seconds into the whole video, for one that came from somewhere. */ wholeS: number | null; still: boolean; /** Where more of it is. */ href: string; used: Array<{ projectId: string; film: string; at: string }>; source: string | null }
export async function placed(db: D1Database, userId: string, finds: readonly Find[], videos: readonly FilmVideo[]): Promise<Placed[]> {
  const [own, jobs] = await Promise.all([
    db.prepare("SELECT id, title, r2_key, proxy_r2_key FROM sources WHERE user_id = ? AND deleted_at IS NULL").bind(userId).all<{ id: string; title: string; r2_key: string; proxy_r2_key: string | null }>(),
    db.prepare("SELECT r2_key, from_s FROM home_fetch_jobs WHERE user_id = ? AND r2_key IS NOT NULL").bind(userId).all<{ r2_key: string; from_s: number | null }>(),
  ]);
  const mine = new Map((own.results ?? []).map((s) => [playableKey(s), s])), starts = new Map((jobs.results ?? []).map((j) => [j.r2_key, j.from_s])), by = new Map<string, { v: FilmVideo; used: Placed["used"]; note: string }>();
  for (const v of videos) for (const f of v.films) for (const u of f.used) { const had = by.get(u.key); if (had) had.used.push({ projectId: f.projectId, film: f.film, at: u.at }); else by.set(u.key, { v, note: u.note, used: [{ projectId: f.projectId, film: f.film, at: u.at }] }); }
  return finds.flatMap((f): Placed[] => {
    const s = mine.get(f.key), c = by.get(f.key);
    if (s) return [{ ...f, title: s.title, who: null, url: null, wholeS: f.atS, still: false, href: `/sources/${s.id}?t=${Math.floor(f.atS)}`, used: [], source: s.id }];
    if (!c) return [];
    const from = starts.get(f.key);
    return [{ ...f, title: c.v.title, who: c.v.who, url: c.v.url, wholeS: from === null || from === undefined ? null : from + f.atS, still: c.v.photo, href: `/footage/used?v=${encodeURIComponent(c.v.id)}`, used: c.used, source: null }];
  });
}
