/**
 * CLIPS ON THEIR WAY (decision 96): what the home downloader is doing for a
 * film, said where the film is.
 *
 * The owner, 26 Dec 2026, with forty-odd clips coming down one at a time:
 * "i have no idea what is happening. in terms of the home downloader, the
 * clips being loaded in… it all seems quite obtuse." The list knew what was
 * being fetched, what was next and what had failed; the film's page showed
 * none of it, and wasn't told when one arrived.
 *
 * Two things it also does before anything is fetched, since the quickest
 * download is the one not made:
 *
 *   - A STRETCH ALREADY HERE IS USED. A clip that runs on under the next line
 *     is the same video from where the last one stopped, and that was fetched
 *     with room after it. Its file is put on the new shot from the right
 *     second, and nothing is asked of the computer.
 *   - WHAT NO SHOT WANTS ANY MORE IS TAKEN OFF THE LIST. A script changed
 *     twice left the clips of the first two on it, in front of the third's.
 */
import type { Find } from "./film-crew.ts";
import type { FilmClip } from "./film-clips.ts";
import { attachFetched, FETCHED_TERMS, online, waitingSays, type FetchJob, type Wanted } from "./home-fetch.ts";
import { isMaterialJob } from "./material.ts";

const at = (ref: { section: string; i: number }): string => `${ref.section}:${ref.i}`;
const startOf = (f: Pick<Find, "startS">): number => Math.max(0, f.startS);
const fits = (j: FetchJob, w: Wanted): boolean => j.section === w.ref.section && j.block === w.ref.i && j.url === w.find.url && j.at_s === startOf(w.find);

const filmJobs = async (db: D1Database, projectId: string): Promise<FetchJob[]> =>
  ((await db.prepare("SELECT * FROM home_fetch_jobs WHERE project_id = ? AND mission_id IS NULL AND ledger_id IS NULL ORDER BY created_at, rowid").bind(projectId).all<FetchJob>()).results ?? []).filter((j) => !isMaterialJob(j.section));

/** Whether a fetched file has the whole of what a shot wants in it. */
export function holds(j: Pick<FetchJob, "status" | "r2_key" | "url" | "from_s" | "to_s" | "seconds">, w: Wanted): boolean {
  if (j.status !== "done" || !j.r2_key || j.url !== w.find.url || j.seconds === null) return false;
  const from = j.from_s ?? 0, start = startOf(w.find);
  /* The file is as long as it says, which is what was asked for or less. */
  return start >= from && start + w.shotS <= from + j.seconds + 0.25;
}

/**
 * The list, put right for the film as it now is: a stretch already here goes
 * straight on its shot, and one no shot wants is off the list (kept as a row,
 * so it comes back if the shot does). Returns how many went on a shot, for
 * the page to read the film again.
 */
export async function tidyList(db: D1Database, projectId: string, wanted: Wanted[], clips: FilmClip[], endSaid: (ref: Wanted["ref"]) => boolean, now = Date.now()): Promise<number> {
  const jobs = await filmJobs(db, projectId);
  /* A shot that plays part of a video and has asked for more of it (askLonger) still wants it, though it has a clip. */
  const more = (j: FetchJob) => clips.some((c) => at(c.ref) === `${j.section}:${j.block}` && c.stock?.licence === FETCHED_TERMS && c.stock.url === j.url);
  const gone = jobs.filter((j) => j.status === "queued" && !more(j) && !wanted.some((w) => fits(j, w))), back = jobs.filter((j) => j.status === "dropped" && wanted.some((w) => fits(j, w)));
  const ids = (l: FetchJob[]) => JSON.stringify(l.map((j) => j.id));
  if (gone.length) await db.prepare("UPDATE home_fetch_jobs SET status = 'dropped' WHERE status = 'queued' AND id IN (SELECT value FROM json_each(?))").bind(ids(gone)).run();
  if (back.length) await db.prepare("UPDATE home_fetch_jobs SET status = 'queued', tries = 0, error = NULL WHERE status = 'dropped' AND id IN (SELECT value FROM json_each(?))").bind(ids(back)).run();
  if (!wanted.length || !jobs.some((j) => j.status === "done")) return 0;
  /* A clip somebody took off a shot stays off: its own file isn't put back. */
  const off = new Set(((await db.prepare("SELECT section, block, from_url FROM film_clips WHERE project_id = ? AND off = 1 AND from_url IS NOT NULL").bind(projectId).all<{ section: string; block: number; from_url: string }>()).results ?? []).map((r) => `${r.section}:${r.block} ${r.from_url}`));
  let n = 0;
  for (const w of wanted) {
    /* One being fetched for the shot now is left to arrive. */
    if (jobs.some((j) => fits(j, w) && j.status === "claimed") || off.has(`${at(w.ref)} ${w.find.url}`)) continue;
    /* Somebody speaking, with no end given, is fetched with room for the whole thought: a file cut for another shot may stop short of it. */
    if (w.spoken && !endSaid(w.ref)) continue;
    const have = jobs.find((j) => holds(j, w));
    if (!have) continue;
    const put = await attachFetched(db, { ...have, section: w.ref.section, block: w.ref.i, at_s: startOf(w.find) }, { find: w.find, kind: "wanted", hasClip: false, sync: w.spoken, ...(w.cut !== undefined ? { cut: w.cut } : {}) }, now);
    if (!put.onShot) continue;
    n++;
    /* Of several clips under one line, only its own: the others are still wanted. */
    const only = w.cut === undefined ? "" : " AND url = ? AND at_s = ?";
    await db.prepare(`UPDATE home_fetch_jobs SET status = 'dropped' WHERE project_id = ? AND section = ? AND block = ? AND status IN ('queued', 'failed')${only}`).bind(projectId, w.ref.section, w.ref.i, ...(only ? [w.find.url, startOf(w.find)] : [])).run();
  }
  return n;
}

export type ArriveState = "now" | "next" | "later" | "failed";
export interface OnItsWay {
  state: ArriveState;
  /** How many are in front of it. */
  ahead: number;
  says: string;
}
export interface Arriving {
  /** Clips the script or the person chose for this film: how many are in, and how many there are. */
  in: number;
  of: number;
  waiting: number;
  failed: number;
  /** The one being fetched, by what its shot shows, and since when. */
  now: { what: string; from: string | null; since: number; sending: boolean } | null;
  /** With none of this film's being fetched: how many for something else come first. */
  first: number;
  /** "about 6 minutes left", from how long the last ones took; null with nothing to go on. */
  left: string | null;
  /** The computer isn't asking for work: what is being waited for. */
  stalled: string | null;
  firstFailed: string | null;
  shots: Map<string, OnItsWay>;
}

/** A clip's file is asked for within the minute, so each one waits about this long for its turn. */
const TURN_S = 20;

/** "about 6 minutes left". */
export const leftSays = (secs: number): string => (secs < 90 ? "about a minute left" : secs < 90 * 60 ? `about ${Math.round(secs / 60)} minutes left` : `about ${Math.round(secs / 3600)} hours left`);

/** Where every clip that isn't in yet is, or null when none is on its way. */
export async function arriving(db: D1Database, userId: string, projectId: string, wanted: Wanted[], clips: FilmClip[], seenAt: number | null, what: (w: Wanted) => string, now = Date.now()): Promise<Arriving | null> {
  if (!wanted.length) return null;
  const jobs = (await filmJobs(db, projectId)).filter((j) => wanted.some((w) => fits(j, w)));
  if (!jobs.length) return null;
  /* The computer takes them in the order they were asked for, whichever film they are for. */
  const line = ((await db.prepare("SELECT id FROM home_fetch_jobs WHERE user_id = ? AND status = 'queued' AND (not_before IS NULL OR not_before <= ?) ORDER BY created_at, rowid").bind(userId, now).all<{ id: string }>()).results ?? []).map((r) => r.id);
  const other = Number((await db.prepare("SELECT COUNT(*) AS n FROM home_fetch_jobs WHERE user_id = ? AND status = 'claimed' AND project_id != ?").bind(userId, projectId).first<{ n: number }>())?.n ?? 0);
  const pace = await db
    .prepare("SELECT AVG(took) AS s, COUNT(*) AS n FROM (SELECT (done_at - claimed_at) / 1000.0 AS took FROM home_fetch_jobs WHERE user_id = ? AND status = 'done' AND done_at IS NOT NULL AND claimed_at IS NOT NULL AND done_at > claimed_at ORDER BY done_at DESC LIMIT 12)")
    .bind(userId)
    .first<{ s: number | null; n: number }>();
  const on = online(seenAt, now), shots = new Map<string, OnItsWay>();
  let doing: Arriving["now"] = null, waiting = 0, failed = 0, firstFailed: string | null = null, last = -1, next = -1;
  for (const w of wanted) {
    const j = jobs.filter((x) => fits(x, w)).at(-1), key = at(w.ref), had = shots.get(key);
    /* Of several under one line, the card says the one coming now, or else the first of them. */
    if (had && (!j || (j.status !== "claimed" && had.state !== "failed"))) { if (j?.status === "queued") { waiting++; last = Math.max(last, line.indexOf(j.id)); } else if (j?.status === "failed") { failed++; firstFailed ??= key; } continue; }
    if (!j) continue;
    if (j.status === "claimed") {
      /* The upload is begun once the file is on their computer. */
      const sending = Boolean(j.upload_id);
      doing = { what: what(w), from: j.channel, since: j.claimed_at ?? now, sending };
      shots.set(key, { state: "now", ahead: 0, says: sending ? "Downloaded, coming in now" : "Downloading now" });
      waiting++;
    } else if (j.status === "failed") {
      failed++;
      firstFailed ??= key;
      shots.set(key, { state: "failed", ahead: 0, says: `Your computer couldn’t get this one: ${(j.error || "it gave no reason").replace(/[.\s]+$/, "")}.` });
    } else if (j.status === "queued") {
      waiting++;
      if (j.not_before && j.not_before > now) { shots.set(key, { state: "later", ahead: 0, says: "Waiting until it’s out" }); continue; }
      const k = line.indexOf(j.id);
      last = Math.max(last, k);
      next = next < 0 ? k : Math.min(next, k);
      shots.set(key, { state: "next", ahead: Math.max(0, k), says: !on ? "Waiting for your computer" : k <= 0 ? "Downloads next" : `In line to download, ${k} ahead of it` });
    }
  }
  if (!waiting && !failed) return null;
  const isIn = clips.filter((c) => c.stock?.licence === FETCHED_TERMS), inOn = new Set(isIn.map((c) => `${at(c.ref)}${c.cut === undefined ? "" : `+${c.cut}`}`));
  const each = pace?.n && pace.n >= 3 && pace.s ? pace.s + TURN_S : null, togo = (doing ? 1 : 0) + (last + 1);
  return {
    in: inOn.size,
    of: inOn.size + waiting + failed,
    waiting,
    failed,
    now: doing,
    first: doing || next < 0 ? 0 : next + other,
    left: on && each && togo ? leftSays(togo * each) : null,
    stalled: waiting && !on ? waitingSays(seenAt, now) : null,
    firstFailed,
    shots,
  };
}

/** What changes when anything about them does, for the open page to notice (src/film-live.ts). */
export const arrivingStamp = (a: Arriving | null): string => (a ? [a.in, a.waiting, a.failed, a.stalled ? 1 : 0, a.first, ...[...a.shots].filter(([, s]) => s.state === "now" || s.state === "failed").map(([k, s]) => `${k}${s.says}`)].join(".") : "");

/** Every one of the film's that didn't come, asked for again. */
export async function againAll(db: D1Database, userId: string, projectId: string): Promise<number> {
  const r = await db
    .prepare("UPDATE home_fetch_jobs SET status = 'queued', tries = 0, error = NULL, not_before = NULL, claimed_at = NULL WHERE user_id = ? AND project_id = ? AND status = 'failed' AND mission_id IS NULL AND ledger_id IS NULL AND section NOT LIKE 'material-%'")
    .bind(userId, projectId)
    .run();
  return r.meta?.changes ?? 0;
}

/** One shot's, for its own page: it loads again when the download starts and when it lands, not each time the line moves up. */
export const shotStamp = (w: OnItsWay | undefined): { stamp: string; waiting: boolean } => ({ stamp: w?.state === "later" ? "next" : (w?.state ?? "in"), waiting: Boolean(w && w.state !== "failed") });
