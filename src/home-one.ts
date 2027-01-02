/**
 * ONE DOWNLOADER FOR BOTH SITES (decision 174; the owner, 29 Dec 2026: "I want
 * one downloader for both apps, so there's only one program to look after").
 *
 * Aldershot and Canopticon each had a program on the same computer, sharing
 * one internet connection, and each kept its own count of what it had asked
 * YouTube for. YouTube counts the connection. So there is one program now
 * (src/home-one-agent.ts), and these are the questions it asks this site. The
 * other site answers the same ones in the same words, for itself.
 *
 *   work    what is waiting here, and nothing is handed over
 *   claim   everything due for one video, handed over
 *   back    not now: on the list again, and no try used
 *   alive   still working on these
 *
 * WHY LOOKING AND TAKING ARE TWO QUESTIONS. The program has two lists in front
 * of it, takes turns between them, and opens each video once for everything
 * both want of it. It can't do that with a job already in its hand.
 *
 * WHO KEEPS THE PACE. The program does, for both. What it is going by comes
 * with every question and is kept here for the pages to show, and to be handed
 * back to a program that has lost its own copy or has just been installed.
 *
 * WHILE BOTH PROGRAMS ARE THERE the older one is given nothing (`oneRuns`), so
 * the two never ask at once; and if this one stops, the older one is given
 * work again by itself ten minutes later.
 */
import { youtubeId } from "./find-embed.ts";
import { inTurn, CLAIM_TIMEOUT_MIN, MAX_TRIES, ON_YOUTUBE, QUIET_MIN, TOGETHER_MOST, type FetchJob } from "./home-fetch.ts";
import { LOOK_CLAIM_MS, LOOK_TRIES, lookForAgent, type Look } from "./home-look.ts";
import { paceIn, type PaceRow, type Told } from "./home-pace.ts";
import { HUNT } from "./film-hunt.ts";
import { partOf } from "./see-video.ts";

/** The program's version: it fetches a newer one itself. 3: what is refused is known by its step (decision 183). 4: what it runs is run from its own folder (decision 251). */
export const ONE_VERSION = "4";

/**
 * HOW FAST IT MAY GO, IN THOUSANDS OF BYTES A SECOND, EACH WAY (decision 179;
 * the owner, 29 Dec: "i have been getting network issues as well and it is a
 * shared network so we need to make sure it's not causing issues"). It had no
 * limit at all, and sending is what a home connection has least of: filled,
 * everything on it waits. So the gentle one is what it starts on.
 */
export interface Rules { down: number; up: number; paused: boolean }
export const SPEEDS = { gentle: { down: 1000, up: 250 }, medium: { down: 3000, up: 750 }, full: { down: 0, up: 0 } } as const;
export type Speed = keyof typeof SPEEDS;
export const GENTLE = SPEEDS.gentle;
export const isSpeed = (v: unknown): v is Speed => typeof v === "string" && Object.hasOwn(SPEEDS, v);
export const rulesOf = (row: { speed?: string | null; paused?: number | null } | null | undefined): Rules => ({ ...SPEEDS[isSpeed(row?.speed) ? row.speed : "gentle"], paused: Boolean(row?.paused) });

/** What it says it is doing (src/home-one-agent.ts, Doing-Json), read as what a stranger sent. */
export interface Doing { what: "getting" | "sending" | "working" | "nothing" | "paused"; for: "aldershot" | "canopticon" | ""; id: string; bytes: number; of: number; rate: number; day: string; down: number; up: number }
export function doingOf(v: unknown): Doing | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, n = (k: string): number => (typeof o[k] === "number" && Number.isFinite(o[k]) && (o[k] as number) >= 0 ? Math.round(o[k] as number) : 0);
  const what = (["getting", "sending", "working", "nothing", "paused"] as const).find((w) => w === o.what);
  return what ? { what, for: o.for === "aldershot" || o.for === "canopticon" ? o.for : "", id: typeof o.id === "string" && hex.test(o.id) ? o.id : "", bytes: n("bytes"), of: n("of"), rate: n("rate"), day: typeof o.day === "string" && /^\d{4}-\d\d-\d\d$/.test(o.day) ? o.day : "", down: n("down"), up: n("up") } : null;
}
/** Kept, and what it may do told back. */
export async function heard(db: D1Database, userId: string, now: unknown, at = Date.now()): Promise<Rules> {
  const d = doingOf(now);
  if (d) await db.prepare("UPDATE home_fetchers SET doing = ?, doing_at = ? WHERE user_id = ?").bind(JSON.stringify(d), at, userId).run();
  return rulesOf(await db.prepare("SELECT speed, paused FROM home_fetchers WHERE user_id = ?").bind(userId).first<{ speed: string | null; paused: number }>());
}
export const setRules = async (db: D1Database, userId: string, r: { speed?: Speed; paused?: boolean }): Promise<void> => {
  if (r.speed) await db.prepare("UPDATE home_fetchers SET speed = ? WHERE user_id = ?").bind(r.speed, userId).run();
  if (r.paused !== undefined) await db.prepare("UPDATE home_fetchers SET paused = ? WHERE user_id = ?").bind(r.paused ? 1 : 0, userId).run();
};
/** This long without a word from it, and the older program is given work again. */
export const ONE_QUIET_MS = 10 * 60_000;
/** The most of the list sent at once, and the most ids in one question. */
const SHOWN = 20, IDS_MOST = 200;
/** Said in a job's row, and in the version, of whatever this program has. */
export const ONE = "one";

export interface OnePace { pause_until: number; asked: number[]; told: Told[] }
/** One thing wanted, as the program is told of it. Nothing else of the person's leaves here. */
export interface OneJob {
  id: string; url: string;
  /** A whole video, a part of one, what is said in it, its small pictures, or a search. */
  mode: "video" | "section" | "words" | "frames" | "search";
  from?: number; to?: number; frames?: number;
  /** The most results of a search that would go on. */
  most?: number;
}

const hex = /^[a-f0-9]{16}$/;
export const idsIn = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && hex.test(x)))].slice(0, IDS_MOST) : []);

const ofJob = (j: Pick<FetchJob, "id" | "url" | "from_s" | "to_s">): OneJob => ({ id: j.id, url: j.url, ...(j.from_s !== null && j.to_s !== null ? { mode: "section" as const, from: j.from_s, to: j.to_s } : { mode: "video" as const }) });
function ofLook(l: Pick<Look, "id" | "kind" | "ask">): OneJob {
  const a = lookForAgent(l, HUNT.results) as { ask: string; from?: number; to?: number; frames?: number; most?: number };
  return { id: l.id, url: a.ask, mode: l.kind, ...(a.from === undefined ? {} : { from: a.from }), ...(a.to === undefined ? {} : { to: a.to }), ...(a.frames === undefined ? {} : { frames: a.frames }), ...(a.most === undefined ? {} : { most: a.most }) };
}

/** Whether the one program is running for this person: then the older one is left alone. */
export const oneRuns = async (db: D1Database, userId: string, now = Date.now()): Promise<boolean> =>
  ((await db.prepare("SELECT one_seen_at AS at FROM home_fetchers WHERE user_id = ?").bind(userId).first<{ at: number | null }>())?.at ?? 0) > now - ONE_QUIET_MS;

const DUE = "COALESCE(ours, 0) != 1 AND status = 'queued' AND (not_before IS NULL OR not_before <= ?2) AND (again_at IS NULL OR again_at <= ?2)";
const FREE = "claimed_at = NULL, beat_at = NULL, upload_id = NULL, parts = NULL, taken_by = NULL";

/** What is waiting, and the pace this site last heard. Nothing is claimed by asking. */
export async function workFor(db: D1Database, userId: string, ask: { program: string; started: boolean; youtube: boolean; pace: OnePace | null; off?: boolean; not?: ReadonlyArray<"words" | "frames"> }, now = Date.now()): Promise<{ jobs: OneJob[]; pace: OnePace | null }> {
  const had = await db.prepare("SELECT pause_until, asked, told FROM home_fetchers WHERE user_id = ?").bind(userId).first<PaceRow>();
  await db.batch([
    db.prepare("UPDATE home_fetchers SET seen_at = ?1, one_seen_at = ?1, version = ?2, one_alone = ?3 WHERE user_id = ?4").bind(now, `${ONE}-${ask.program}`.slice(0, 20), ask.off ? 1 : 0, userId),
    ...(ask.pace ? [db.prepare("UPDATE home_fetchers SET pause_until = ?, asked = ?, told = ? WHERE user_id = ?").bind(ask.pace.pause_until || null, JSON.stringify(ask.pace.asked), JSON.stringify(ask.pace.told), userId)] : []),
    /* Just started: whatever it had in hand is nobody's now, and that isn't the clip's fault. */
    ...(ask.started ? ["home_fetch_jobs", "home_looks"].map((t) => db.prepare(`UPDATE ${t} SET status = 'queued', ${t === "home_looks" ? "claimed_at = NULL, taken_by = NULL" : FREE} WHERE user_id = ? AND status = 'claimed' AND taken_by = '${ONE}'`).bind(userId)) : []),
    db.prepare(`UPDATE home_fetch_jobs SET status = CASE WHEN tries + 1 >= ?1 THEN 'failed' ELSE 'queued' END, tries = tries + 1, error = 'The download stopped partway', ${FREE} WHERE user_id = ?2 AND status = 'claimed' AND ((beat_at IS NULL AND claimed_at < ?3) OR beat_at < ?4)`).bind(MAX_TRIES, userId, now - CLAIM_TIMEOUT_MIN * 60_000, now - QUIET_MIN * 60_000),
    db.prepare("UPDATE home_looks SET status = CASE WHEN tries + 1 >= ?1 THEN 'failed' ELSE 'queued' END, tries = tries + 1, error = 'Your computer stopped partway', taken_by = NULL, done_at = CASE WHEN tries + 1 >= ?1 THEN ?2 END WHERE user_id = ?3 AND status = 'claimed' AND claimed_at < ?4").bind(LOOK_TRIES, now, userId, now - LOOK_CLAIM_MS),
  ]);
  const [looks, jobs] = await db.batch([
    /* Every look is at YouTube: with that resting there are none. */
    db.prepare(`SELECT * FROM home_looks WHERE user_id = ?1 AND ?3 AND status = 'queued' AND kind NOT IN (SELECT value FROM json_each(?4)) AND (not_before IS NULL OR not_before <= ?2) ORDER BY hunt_id LIKE 'said:%', created_at, rowid LIMIT ${SHOWN}`).bind(userId, now, ask.youtube ? 1 : 0, JSON.stringify(ask.not ?? [])),
    db.prepare(`SELECT * FROM home_fetch_jobs WHERE user_id = ?1 AND ${DUE} AND (?3 OR NOT ${ON_YOUTUBE}) ORDER BY ${inTurn()} LIMIT ${SHOWN}`).bind(userId, now, ask.youtube ? 1 : 0),
  ]);
  const seen = (looks.results ?? []) as unknown as Look[], first = seen.filter((l) => !l.hunt_id.startsWith("said:")), pile = seen.filter((l) => l.hunt_id.startsWith("said:"));
  /* What somebody is watching for, then clips, then a whole pile of captions. */
  return { jobs: [...first.map(ofLook), ...((jobs.results ?? []) as unknown as FetchJob[]).map(ofJob), ...pile.map(ofLook)].slice(0, SHOWN), pace: had && (had.pause_until || had.asked || had.told) ? paceIn(had) : null };
}

/**
 * Everything due for one video, handed over: a clip or a look of ours by its
 * id with whatever else is due of the same video, or a video the other site
 * wants, by its address. Usually nothing is wanted of that one here.
 */
export async function claimFor(db: D1Database, userId: string, ask: { id?: string; url?: string; not?: ReadonlyArray<"words" | "frames"> }, now = Date.now()): Promise<OneJob[]> {
  let url = ask.url ?? null, own: Look | null = null;
  if (ask.id) {
    own = await db.prepare("SELECT * FROM home_looks WHERE id = ? AND user_id = ? AND status = 'queued'").bind(ask.id, userId).first<Look>();
    url = own ? null : (await db.prepare("SELECT url FROM home_fetch_jobs WHERE id = ? AND user_id = ? AND status = 'queued'").bind(ask.id, userId).first<{ url: string }>())?.url ?? null;
    if (!own && !url) return [];
  }
  const video = own ? (own.kind === "search" ? null : own.kind === "frames" ? partOf(own.ask).video : own.ask) : url ? youtubeId(url) : null;
  const looks = own?.kind === "search" ? [own] : video
    ? ((await db.prepare("SELECT * FROM home_looks WHERE user_id = ?1 AND status = 'queued' AND kind != 'search' AND kind NOT IN (SELECT value FROM json_each(?5)) AND (not_before IS NULL OR not_before <= ?2 OR id = ?4) AND (ask = ?3 OR substr(ask, 1, 12) = ?3 || ' ') ORDER BY created_at, rowid LIMIT 20").bind(userId, now, video, ask.id ?? "", JSON.stringify(ask.not ?? [])).all<Look>()).results ?? [])
    : [];
  const jobs = own?.kind === "search" ? [] : ((await db.prepare(`SELECT * FROM home_fetch_jobs WHERE user_id = ?1 AND ${DUE} AND ${video ? "instr(url, ?3) > 0" : "url = ?3"} ORDER BY id = ?4 DESC, from_s, to_s DESC, created_at, rowid`).bind(userId, now, video ?? url, ask.id ?? "").all<FetchJob>()).results ?? []).filter((j) => !video || youtubeId(j.url) === video);
  /* Two that start at the same second wait for each other: a stretch is known by where it starts, and the second may not be needed once the first is in (src/home-arriving.ts, tidyList). */
  const starts = new Set<number | null>(), some = jobs.filter((j) => !starts.has(j.from_s) && Boolean(starts.add(j.from_s))).slice(0, TOGETHER_MOST);
  if (!looks.length && !some.length) return [];
  await db.batch([
    db.prepare(`UPDATE home_looks SET status = 'claimed', claimed_at = ?1, taken_by = '${ONE}' WHERE user_id = ?2 AND status = 'queued' AND id IN (SELECT value FROM json_each(?3))`).bind(now, userId, JSON.stringify(looks.map((l) => l.id))),
    db.prepare(`UPDATE home_fetch_jobs SET status = 'claimed', claimed_at = ?1, beat_at = ?1, upload_id = NULL, parts = NULL, taken_by = '${ONE}' WHERE user_id = ?2 AND status = 'queued' AND id IN (SELECT value FROM json_each(?3))`).bind(now, userId, JSON.stringify(some.map((j) => j.id))),
  ]);
  return [...looks.map(ofLook), ...some.map(ofJob)];
}

/** Not now: on the list again as they were. Waiting for a turn is not a failure. */
export async function backFor(db: D1Database, userId: string, ids: readonly string[]): Promise<void> {
  await db.batch(["home_fetch_jobs", "home_looks"].map((t) => db.prepare(`UPDATE ${t} SET status = 'queued', ${t === "home_looks" ? "claimed_at = NULL, taken_by = NULL" : FREE} WHERE user_id = ? AND status = 'claimed' AND taken_by = '${ONE}' AND id IN (SELECT value FROM json_each(?))`).bind(userId, JSON.stringify(ids))));
}
/** Still there, and still at these. */
export async function aliveFor(db: D1Database, userId: string, ids: readonly string[], now = Date.now()): Promise<void> {
  const all = JSON.stringify(ids);
  await db.batch([
    db.prepare("UPDATE home_fetchers SET seen_at = ?1, one_seen_at = ?1 WHERE user_id = ?2").bind(now, userId),
    db.prepare(`UPDATE home_fetch_jobs SET beat_at = ? WHERE user_id = ? AND status = 'claimed' AND taken_by = '${ONE}' AND id IN (SELECT value FROM json_each(?))`).bind(now, userId, all),
    db.prepare(`UPDATE home_looks SET claimed_at = ? WHERE user_id = ? AND status = 'claimed' AND taken_by = '${ONE}' AND id IN (SELECT value FROM json_each(?))`).bind(now, userId, all),
  ]);
}
