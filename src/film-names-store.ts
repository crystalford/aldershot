/**
 * THE NAMES A FILM KEEPS OUT, STORED AND LOOKED FOR (src/film-names.ts says what is done with
 * them, decision 166). A clip is gone through once for a name and the stretch
 * of it that plays, so a clip put on a shot tomorrow is gone through tomorrow,
 * and nothing that puts one there has to remember to ask: the film's page and
 * a clip arriving do, as they do for its words.
 */
import { encoderFor } from "./encode.ts";
import type { Env } from "./env.ts";
import { clipsPlaying, NAMES_MOST, readName, saidHits, seenHits, type FoundHit, type KeptOut, type NameHit, type NamesHeard } from "./film-names.ts";
import { shotsNow } from "./film-player.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { ulid } from "./id.ts";
import { createJob, latestJobFor } from "./jobs.ts";
import type { JobMessage } from "./queue.ts";
import { presignGet } from "./r2sign.ts";

export interface NamesOut { names: KeptOut[]; hits: NameHit[]; /** What has been gone through, for which name. */ looks: Array<{ name: string; key: string; from: number; till: number; heard: boolean; error: string | null }> }

/** Everything about a film's names in one go. Most films have none, and that is one question asked. */
export async function namesOut(db: D1Database, projectId: string): Promise<NamesOut> {
  const names = ((await db.prepare("SELECT name, ways FROM film_names WHERE project_id = ? AND off_at IS NULL ORDER BY created_at, rowid").bind(projectId).all<{ name: string; ways: string }>()).results ?? []).map((r) => ({ name: r.name, ways: JSON.parse(r.ways) as string[] }));
  if (!names.length) return { names, hits: [], looks: [] };
  const [h, l] = await db.batch([
    db.prepare("SELECT id, name, r2_key, kind, from_s, till_s, unsure, places, tall, text, answer FROM film_name_hits WHERE project_id = ? ORDER BY r2_key, from_s, rowid").bind(projectId),
    db.prepare("SELECT name, r2_key, from_s, till_s, heard, error FROM film_name_looks WHERE project_id = ?").bind(projectId),
  ]);
  const on = new Set(names.map((n) => n.name));
  return {
    names,
    hits: (h.results as Array<{ id: string; name: string; r2_key: string; kind: "said" | "seen"; from_s: number; till_s: number; unsure: number; places: string | null; tall: number | null; text: string | null; answer: "yes" | "no" | null }>).filter((r) => on.has(r.name)).map((r) => ({ id: r.id, name: r.name, key: r.r2_key, kind: r.kind, from: r.from_s, till: r.till_s, unsure: Boolean(r.unsure), ...(r.places ? { at: JSON.parse(r.places) as NameHit["at"] } : {}), ...(r.tall ? { tall: r.tall } : {}), ...(r.text ? { text: r.text } : {}), answer: r.answer })),
    looks: (l.results as Array<{ name: string; r2_key: string; from_s: number; till_s: number; heard: number; error: string | null }>).filter((r) => on.has(r.name)).map((r) => ({ name: r.name, key: r.r2_key, from: r.from_s, till: r.till_s, heard: Boolean(r.heard), error: r.error })),
  };
}

/** Keep a name out. The same one again, however it is written now, is that one: what is new about it is looked for. */
export async function addName(db: D1Database, projectId: string, said: string, now = Date.now()): Promise<{ name: string } | { problem: "none" | "many" }> {
  const n = readName(said);
  if (!n) return { problem: "none" };
  const has = ((await db.prepare("SELECT name, ways FROM film_names WHERE project_id = ? AND off_at IS NULL").bind(projectId).all<{ name: string; ways: string }>()).results ?? []);
  const was = has.find((x) => x.name.toLowerCase() === n.name.toLowerCase());
  if (!was && has.length >= NAMES_MOST) return { problem: "many" };
  const name = was?.name ?? n.name, ways = JSON.stringify([name, ...n.ways.slice(1)]);
  await db.batch([
    db.prepare("INSERT INTO film_names (project_id, name, ways, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(project_id, name) DO UPDATE SET ways = excluded.ways, off_at = NULL").bind(projectId, name, ways, now),
    /* Written another way, it is looked for again. What was answered stays answered. */
    ...(was && was.ways !== ways ? [db.prepare("DELETE FROM film_name_looks WHERE project_id = ? AND name = ?").bind(projectId, name)] : []),
  ]);
  return { name };
}
/** Let a name be heard again. What was found and answered is kept for if it is put back. */
export async function dropName(db: D1Database, projectId: string, name: string, now = Date.now()): Promise<void> {
  await db.prepare("UPDATE film_names SET off_at = ? WHERE project_id = ? AND name = ?").bind(now, projectId, name).run();
}
/** Yes, no, or not said yet, for some of what was found. */
export async function answerNames(db: D1Database, projectId: string, ids: readonly string[], answer: "yes" | "no" | null): Promise<number> {
  return Number((await db.prepare("UPDATE film_name_hits SET answer = ? WHERE project_id = ? AND id IN (SELECT value FROM json_each(?))").bind(answer, projectId, JSON.stringify(ids)).run()).meta?.changes ?? 0);
}

/** Gone through a little past what plays, so a shot made a little longer doesn't need it again; and the longest stretch asked for at once. */
const ROUND_S = 1.5, STRETCH_MOST_S = 240;
export interface ToLook { key: string; from: number; till: number; listen: boolean; names: KeptOut[] }
/** What hasn't been gone through: each file once, for the stretches of it that play and the names not looked for there. */
export function namesToLook(now: FilmNow, out: Pick<NamesOut, "names" | "looks">): ToLook[] {
  if (!out.names.length) return [];
  const by = new Map<string, Array<{ from: number; till: number; listen: boolean }>>();
  for (const s of shotsNow(now)) for (const p of clipsPlaying(s)) {
    const from = Math.max(0, p.o.from - (s.lead ?? 0) - ROUND_S), till = Math.min(p.ends, p.o.from + (p.o.still ? 0.5 : p.o.dur * p.o.rate) + (s.tail ?? 0) + ROUND_S), listen = Boolean(s.clip?.sound);
    if (till - from > 0.2) by.set(p.key, [...(by.get(p.key) ?? []), { from, till, listen }]);
  }
  const r = (n: number): number => Math.round(n * 100) / 100, asks: ToLook[] = [];
  for (const [key, all] of by) {
    const one: typeof all = [];
    for (const x of [...all].sort((a, b) => a.from - b.from)) { const was = one.at(-1); if (was && x.from <= was.till && Math.max(was.till, x.till) - was.from <= STRETCH_MOST_S) { was.till = Math.max(was.till, x.till); was.listen ||= x.listen; } else one.push({ ...x }); }
    for (const x of one) {
      /* Less the room that was added round it: near enough gone through already. */
      const names = out.names.filter((n) => !out.looks.some((l) => l.name === n.name && l.key === key && (l.heard || !x.listen) && l.from <= x.from + ROUND_S * 0.7 && l.till >= x.till - ROUND_S * 0.7));
      if (names.length) asks.push({ key, from: r(x.from), till: r(x.till), listen: x.listen, names });
    }
  }
  return asks;
}

/** How many clips one job goes through before it hands on to another, and how many machines it asks at once. */
export const NAMES_AT_ONCE = 9, NAMES_LANES = 3;
/** The job that goes through the next few. */
export type NamesAsk = Extract<JobMessage, { type: "film-names" }>;
const AGAIN_MS = 5 * 60_000, STUCK_MS = 25 * 60_000;
export async function askNames(db: D1Database, send: (m: JobMessage) => Promise<unknown>, userId: string, projectId: string, now: FilmNow, at = Date.now()): Promise<boolean> {
  if (!now.names?.names.length || !namesToLook(now, now.names).length) return false;
  const last = await latestJobFor(db, projectId, userId, ["names"]);
  if (last && ((last.state === "failed" && at - (last.finished_at ?? last.created_at) < AGAIN_MS) || ((last.state === "queued" || last.state === "running") && at - last.created_at < STUCK_MS))) return false;
  const job = await createJob(db, { user_id: userId, type: "names", ref_id: projectId });
  await send({ type: "film-names", jobId: job.id, userId, projectId });
  return true;
}

const num = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
/** The machine's answer, or null for one that isn't an answer. */
export function readHeard(v: unknown): NamesHeard | null {
  const h = v as NamesHeard | null;
  if (!h || typeof h !== "object" || !num(h.frames) || !num(h.tall) || h.tall <= 0 || !num(h.fps) || h.fps <= 0 || !Array.isArray(h.seen) || !Array.isArray(h.said)) return null;
  const seen = h.seen.every((s) => num(s?.at) && Number.isInteger(s.n) && num(s.sure) && typeof s.text === "string" && Array.isArray(s.box) && s.box.length === 4 && s.box.every((x) => num(x) && x >= -0.01 && x <= 1.01));
  return seen && h.said.every((s) => Number.isInteger(s?.n) && num(s.from) && num(s.till) && num(s.cost)) ? h : null;
}
export type AskNamesOf = (key: string, on: string, ask: { from: number; till: number; listen: boolean; names: string[] }) => Promise<NamesHeard>;
export const namesHeard = (env: Env): AskNamesOf => async (key, on, ask) => {
  const machine = encoderFor(env, `align-${on}`);
  if (!machine) throw new Error("the machine that listens for names isn't running");
  const url = (await presignGet(env, key, 3600)) ?? (env.MEDIA_PUBLIC_BASE ? `${env.MEDIA_PUBLIC_BASE}/media/${key}` : null);
  if (!url) throw new Error("the clip can't be read from storage");
  const res = await machine.fetch("http://container/names", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, names: ask.names, spans: [{ from: ask.from, till: ask.till, listen: ask.listen }] }), signal: AbortSignal.timeout(12 * 60 * 1000) });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; spans?: unknown[]; error?: string } | null, got = body?.ok && Array.isArray(body.spans) ? readHeard(body.spans[0]) : null;
  if (!res.ok || !got) throw new Error((body?.error ?? "").slice(0, 200) || `going through a clip for names failed (${res.status})`);
  return got;
};

/** What was found in a stretch of a clip, kept. Something found there before, about then, keeps the answer it was given. */
async function keep(db: D1Database, projectId: string, t: ToLook, found: FoundHit[], had: readonly NameHit[], error: string | null, at: number): Promise<void> {
  const names = new Set(t.names.map((n) => n.name)), was = had.filter((h) => h.key === t.key && names.has(h.name) && h.from < t.till && h.till > t.from), answer = (f: FoundHit): NameHit["answer"] => was.find((h) => h.name === f.name && h.kind === f.kind && h.from < f.till && h.till > f.from && h.answer)?.answer ?? null;
  await db.batch([
    ...(error ? [] : [db.prepare("DELETE FROM film_name_hits WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(was.map((h) => h.id)))]),
    ...found.map((f) => db.prepare("INSERT INTO film_name_hits (id, project_id, name, r2_key, kind, from_s, till_s, unsure, places, tall, text, answer, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(ulid(at), projectId, f.name, t.key, f.kind, f.from, f.till, f.unsure ? 1 : 0, f.at ? JSON.stringify(f.at) : null, f.tall ?? null, f.text ?? null, answer(f), at)),
    ...t.names.map((n) => db.prepare("INSERT INTO film_name_looks (project_id, name, r2_key, from_s, till_s, heard, error, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(projectId, n.name, t.key, t.from, t.till, t.listen ? 1 : 0, error, at)),
  ]);
}

/** Go through the next few, some at a time, and say how many are left. `ask` is the machine, passed in so a test can stand in for it. */
export async function runFilmNames(env: Pick<Env, "DB">, userId: string, projectId: string, ask: AskNamesOf = namesHeard(env as Env), now = Date.now, onProgress: (done: number, of: number) => Promise<unknown> = async () => undefined): Promise<{ done: number; left: number }> {
  const own = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first(), plan = own ? await getFilmPlan(env.DB, projectId) : null;
  if (!plan) return { done: 0, left: 0 };
  const film = await filmNow(env.DB, projectId, plan), all = film.names ? namesToLook(film, film.names) : [], mine = all.slice(0, NAMES_AT_ONCE);
  let next = 0, done = 0, failed = 0, said = 0, why: unknown = null, last: Promise<unknown> = Promise.resolve();
  /* One is written down after another, whichever machine answered first. */
  const put = (t: ToLook, found: FoundHit[], error: string | null): Promise<void> => { const p = last.catch(() => 0).then(() => keep(env.DB, projectId, t, found, film.names!.hits, error, now())); last = p; return p; };
  await Promise.all(Array.from({ length: Math.min(NAMES_LANES, mine.length) }, async (_, lane) => {
    while (next < mine.length) {
      const t = mine[next++], asked = t.names.flatMap((n) => n.ways.map((way) => ({ name: n.name, way })));
      try {
        const h = await ask(t.key, `names-${projectId}-${lane}`, { from: t.from, till: t.till, listen: t.listen, names: asked.map((a) => a.way) });
        await put(t, [...saidHits(h.said, asked), ...seenHits(h, asked, t.from, t.till)], null);
        done++;
      } catch (e) {
        why = e;
        failed++;
        /* One that can't be read while others were is said on the page, and not asked for for ever. */
        if (done) { await put(t, [], String(e instanceof Error ? e.message : e).slice(0, 200)); said++; }
      }
      await onProgress(done + failed, mine.length);
    }
  }));
  if (!done && why) throw why;
  return { done, left: all.length - done - said };
}

/** What a film's page about its names shows: each place that is in the part of a clip that plays, in the film's order, once for each shot it is on. */
export function nameRows(now: FilmNow): Array<{ hit: NameHit; ref: string; n: number; at: number; line: string }> {
  const hits = now.names?.hits ?? [];
  return shotsNow(now).flatMap((s, k) => {
    const seen = new Set<string>();
    return clipsPlaying(s).flatMap((p) => hits.filter((h) => {
      const till = p.o.from + (p.o.still ? 0.04 : p.o.dur * p.o.rate);
      return h.key === p.key && h.from < till && h.till > p.o.from && (h.kind === "seen" || Boolean(s.clip?.sound)) && !seen.has(h.id) && Boolean(seen.add(h.id));
    }).map((hit) => ({ hit, ref: `${s.section}:${s.shot - 1}`, n: k + 1, at: s.startS + p.from + Math.max(0, (hit.from - p.o.from) / (p.o.rate || 1)), line: s.sound.text || s.what || s.by || s.sceneTitle })));
  }).sort((a, b) => a.at - b.at);
}
/** Places nobody has answered yet, leaving out the ones that are less likely. */
export const namesWaiting = (now: FilmNow): number => new Set(nameRows(now).filter((r) => !r.hit.answer && !r.hit.unsure).map((r) => r.hit.id)).size;
/** Look again in the clips that couldn't be gone through. */
export async function namesAgain(db: D1Database, projectId: string): Promise<void> {
  await db.prepare("DELETE FROM film_name_looks WHERE project_id = ? AND error IS NOT NULL").bind(projectId).run();
}
