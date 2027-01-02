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
import { clipsOfFind, saysWhereItEnds, type Find } from "./film-crew.ts";
import { clipOf, dropFilmClip, type FilmClip } from "./film-clips.ts";
import { filmNow, getFilmPlan, type FilmNow } from "./film-store.ts";
import { askLonger, attachFetched, FETCHED_TERMS, inTurn, mayFetch, online, queueWanted, waitingSays, wantedOf, whyOf, wholeClipS, type FetchedFile, type FetchJob, type Wanted } from "./home-fetch.ts";
import { paceNow, PACES, restSays, restShown, waitsS, type PaceRow } from "./home-pace.ts";
import { isMaterialJob } from "./material.ts";
import { isRhythmJob } from "./film-rhythm-job.ts";
import { fromShelf } from "./shelf.ts";
import { openPlace, PLACE_NAMES } from "./open-places.ts";
import { addFilmRule } from "./film-store.ts";
import type { FilmPlan } from "./film-plan.ts";

const at = (ref: { section: string; i: number }): string => `${ref.section}:${ref.i}`;
const startOf = (f: Pick<Find, "startS">): number => Math.max(0, f.startS);
const fits = (j: FetchJob, w: Wanted): boolean => j.section === w.ref.section && j.block === w.ref.i && j.url === w.find.url && j.at_s === startOf(w.find);

const filmJobs = async (db: D1Database, projectId: string): Promise<FetchJob[]> =>
  ((await db.prepare("SELECT * FROM home_fetch_jobs WHERE project_id = ? AND mission_id IS NULL AND ledger_id IS NULL ORDER BY created_at, rowid").bind(projectId).all<FetchJob>()).results ?? []).filter((j) => !isMaterialJob(j.section) && !isRhythmJob(j.section));

/** Whether a fetched file has the whole of what a shot wants in it. */
export function holds(j: Pick<FetchJob, "status" | "r2_key" | "url" | "from_s" | "to_s" | "seconds">, w: Wanted): boolean {
  if (j.status !== "done" || !j.r2_key || j.url !== w.find.url || j.seconds === null) return false;
  const from = j.from_s ?? 0, start = startOf(w.find);
  /* The file is as long as it says, which is what was asked for or less. */
  return start >= from && start + w.shotS <= from + j.seconds + 0.25;
}

/** What the same person's other films have of the videos this one wants (decision 221). The file is played from where it is, as a copy of a film plays the film's own (src/erase.ts, sharedFiles). One whose film has been deleted for good isn't there to play. */
const elsewhere = async (db: D1Database, projectId: string, wanted: Wanted[]): Promise<FetchJob[]> =>
  ((await db
    .prepare("SELECT j.* FROM home_fetch_jobs j JOIN v2_projects p ON p.id = j.project_id WHERE j.user_id = (SELECT user_id FROM v2_projects WHERE id = ?1) AND p.user_id = j.user_id AND j.project_id != ?1 AND j.status = 'done' AND j.r2_key IS NOT NULL AND j.mission_id IS NULL AND j.ledger_id IS NULL AND j.url IN (SELECT value FROM json_each(?2)) ORDER BY j.done_at DESC")
    .bind(projectId, JSON.stringify([...new Set(wanted.map((w) => w.find.url))]))
    .all<FetchJob>()).results ?? []).filter((j) => !isMaterialJob(j.section) && !isRhythmJob(j.section));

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
  if (!wanted.length) return 0;
  const had = [...jobs, ...(await elsewhere(db, projectId, wanted))];
  if (!had.some((j) => j.status === "done")) return 0;
  /* A clip somebody took off a shot stays off: its own file isn't put back. */
  const off = await takenOff(db, projectId);
  let n = 0;
  for (const w of wanted) {
    /* One being fetched for the shot now is left to arrive. */
    if (jobs.some((j) => fits(j, w) && j.status === "claimed") || off.has(`${at(w.ref)} ${w.find.url}`)) continue;
    /* Somebody speaking, with no end given, is fetched with room for the whole thought: a file cut for another shot may stop short of it. */
    if (w.spoken && !endSaid(w.ref)) continue;
    const have = had.find((j) => holds(j, w));
    if (!have) continue;
    const put = await attachFetched(db, { ...have, project_id: projectId, section: w.ref.section, block: w.ref.i, at_s: startOf(w.find) }, { find: w.find, kind: "wanted", hasClip: false, sync: w.spoken, ...(w.cut !== undefined ? { cut: w.cut } : {}) }, now);
    if (!put.onShot) continue;
    n++;
    /* Of several clips under one line, only its own: the others are still wanted. */
    const only = w.cut === undefined ? "" : " AND url = ? AND at_s = ?";
    await db.prepare(`UPDATE home_fetch_jobs SET status = 'dropped' WHERE project_id = ? AND section = ? AND block = ? AND status IN ('queued', 'failed')${only}`).bind(projectId, w.ref.section, w.ref.i, ...(only ? [w.find.url, startOf(w.find)] : [])).run();
  }
  return n;
}

/** A fetched file, on the shot it was for, if that shot is still waiting for that find. From the person's computer or from our own server (src/open-fetch.ts), it goes on the same way. */
export async function putOnShot(db: D1Database, j: FetchJob, file?: FetchedFile): Promise<{ put: { onShot: boolean; why: string }; plan: FilmPlan | null }> {
  const as = file ? { file } : {};
  const plan = await getFilmPlan(db, j.project_id);
  const now = plan ? await filmNow(db, j.project_id, plan) : null;
  const b = now?.film.sections.find((s) => s.id === j.section)?.blocks[j.block];
  let find = null;
  for (const f of now?.finds ?? []) if (f.ref.section === j.section && f.ref.i === j.block && (!find || f.at >= find.at)) find = f;
  const ref = { section: j.section, i: j.block }, on = now ? clipOf(now.clips, ref) : null;
  /* The shorter stretch of the same video, fetched before this one, gives way to it; anything else on the shot is the person's and stays. */
  const longer = Boolean(on && on.stock?.licence === FETCHED_TERMS && on.stock.url === j.url);
  /* One of several clips under a line goes on beside the others (decision 99). */
  const cuts = find?.then ? clipsOfFind(find) : null, cut = cuts ? cuts.findIndex((f) => f.url === j.url && Math.max(0, f.startS) === j.at_s) : -1;
  const put = b && now && plan && cuts
    ? await attachFetched(db, j, { ...as, find: cuts[cut] ?? null, kind: b.picture.kind, hasClip: now.clips.some((x) => x.ref.section === ref.section && x.ref.i === ref.i && x.cut === cut && x.stock?.url === j.url), sync: false, cut })
    : b && now && plan
    ? await attachFetched(db, j, { ...as, find, kind: b.picture.kind, hasClip: Boolean(on) && !longer, sync: b.sound.mode === "sync" })
    : { onShot: false, why: "The video isn't there any more." };
  if (put.onShot && on && !cuts) await dropFilmClip(db, j.project_id, ref, on.id);
  /* Somebody speaking, and all of it is here: the shot is as long as they speak for, as a rule that can be switched off. A length set by hand is left, and so is one the script gave: a clip with its own in and out plays from the one to the other (decision 95). */
  const whole = put.onShot && !cuts && b?.sound.mode === "sync" && !saysWhereItEnds(now!.rules, ref) ? wholeClipS(j) : null;
  if (whole && now && plan && whole !== b!.dur && !now.rules.some((r) => r.on && r.kind === "shot" && r.section === ref.section && r.block === ref.i && r.secs)) {
    await addFilmRule(db, j.project_id, { kind: "shot", section: ref.section, block: ref.i, secs: whole, text: `“${now.film.sections.find((s) => s.id === ref.section)!.title}”, shot ${ref.i + 1}: as long as its clip, ${whole} seconds.` }, plan.acts.length);
  }
  return { put, plan };
}

export type ArriveState = "now" | "next" | "later" | "failed";
export interface OnItsWay {
  state: ArriveState;
  /** How many are in front of it. */
  ahead: number;
  says: string;
  /** It is a clip the home downloader has to get, so the card's picture is where it is with it (decision 104). */
  clip?: ClipOnItsWay;
}
export interface ClipOnItsWay {
  /** Two or three words, large, and what is under them. */
  head: string;
  under: string;
  /** Being fetched now: since when, and how long one usually takes, for the page to count by. */
  since?: number;
  each?: number;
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
  /** The computer is on, and waiting on purpose: `stalled` says why. */
  resting?: boolean;
  firstFailed: string | null;
  /** Each that didn't come: its shot, what it was to show, and why (decision 283). */
  missing: Array<{ key: string; what: string; why: string; n?: number }>;
  shots: Map<string, OnItsWay>;
}

/** From one clip to the next: it waits 10 to 20 seconds, and asks. */
const TURN_S = 16;
/** With nothing being fetched, it asks once a minute: half of that, on average, before it starts. */
const START_S = 30;
/** How long a clip has to have been going before a silent computer is taken to have gone: it doesn't ask for work while it is working. */
export const WORKING_MS = 15 * 60_000;

/** How long one video takes this person's computer, in seconds, with whatever is wanted of it, from the last dozen; null with too few to go by. */
export async function paceOf(db: D1Database, userId: string): Promise<number | null> {
  const p = await db
    .prepare("SELECT AVG(took) AS s, SUM(clips) AS n FROM (SELECT (MAX(done_at) - claimed_at) / 1000.0 AS took, COUNT(*) AS clips FROM home_fetch_jobs WHERE user_id = ? AND status = 'done' AND done_at IS NOT NULL AND claimed_at IS NOT NULL AND done_at > claimed_at GROUP BY claimed_at ORDER BY claimed_at DESC LIMIT 12)")
    .bind(userId)
    .first<{ s: number | null; n: number }>();
  return p?.n && p.n >= 3 && p.s ? p.s : null;
}

/** Seconds until the clip with `ahead` waiting in front of it is in. One going longer than most is given a little more, never none. How fast YouTube is asked is counted in (src/home-pace.ts). */
export const tillIn = (each: number, since: number | null, ahead: number, now: number, at: { most: number; used: number } = { most: PACES[0], used: 0 }): number =>
  (since === null ? START_S : Math.max(each * 0.15, each - (now - since) / 1000)) + (ahead + 1) * each + waitsS(at, ahead + 1, TURN_S, each);

/** "about 40 seconds", "about 6 minutes". */
export const aboutSays = (secs: number): string => (secs < 55 ? `about ${Math.max(10, Math.round(secs / 10) * 10)} seconds` : secs < 90 ? "about a minute" : secs < 90 * 60 ? `about ${Math.round(secs / 60)} minutes` : `about ${Math.round(secs / 3600)} hours`);

/** "about 6 minutes left". */
export const leftSays = (secs: number): string => `${aboutSays(Math.max(55, secs))} left`;

const PLACES = ["Next", "2nd", "3rd"];
/** "Next in line", "4th in line". */
export const placeSays = (ahead: number): string => `${PLACES[ahead] ?? `${ahead + 1}${/(^|[^1])[123]$/.test(String(ahead + 1)) ? ["st", "nd", "rd"][Number(String(ahead + 1).slice(-1)) - 1] : "th"}`} in line`;

/** What it is on, whichever film that is for. */
const goingOf = (db: D1Database, userId: string): Promise<{ project_id: string; claimed_at: number | null; beat_at: number | null } | null> =>
  db.prepare("SELECT project_id, claimed_at, beat_at FROM home_fetch_jobs WHERE user_id = ? AND status = 'claimed' ORDER BY claimed_at DESC LIMIT 1").bind(userId).first();
/** When their computer last asked for work; no row is no program. */
const fetcherSeen = (db: D1Database, userId: string): Promise<({ seen_at: number | null } & PaceRow) | null> => db.prepare("SELECT seen_at, pause_until, asked, told FROM home_fetchers WHERE user_id = ?").bind(userId).first();
const takenOff = async (db: D1Database, projectId: string): Promise<Set<string>> =>
  new Set(((await db.prepare("SELECT section, block, from_url FROM film_clips WHERE project_id = ? AND off = 1 AND from_url IS NOT NULL").bind(projectId).all<{ section: string; block: number; from_url: string }>()).results ?? []).map((r) => `${r.section}:${r.block} ${r.from_url}`));

/** What a page about a film will ask about its clips on the way, to ask for ahead (src/read-ahead.ts). */
export const arrivingReads = (db: D1Database, user: { id: string; is_owner?: number }, projectId: string): Array<() => Promise<unknown>> =>
  mayFetch(user) ? [() => fetcherSeen(db, user.id), () => filmJobs(db, projectId), () => takenOff(db, projectId), () => goingOf(db, user.id), () => paceOf(db, user.id)] : [];

/** Where every clip that isn't in yet is, or null when none is on its way. */
export async function arriving(db: D1Database, userId: string, projectId: string, wanted: Wanted[], clips: FilmClip[], seenAt: number | null, what: (w: Wanted) => string, now = Date.now(), /** What its pace is worked out from. */ row: PaceRow | null = null): Promise<Arriving | null> {
  if (!wanted.length) return null;
  const jobs = (await filmJobs(db, projectId)).filter((j) => wanted.some((w) => fits(j, w)));
  if (!jobs.length) return null;
  /* The computer takes them in turn, whichever film they are for (src/home-fetch.ts, inTurn). */
  const [queued, going, each] = await Promise.all([
    db.prepare(`SELECT id, url FROM home_fetch_jobs WHERE user_id = ? AND status = 'queued' AND COALESCE(ours, 0) != 1 AND (not_before IS NULL OR not_before <= ?) ORDER BY ${inTurn()}`).bind(userId, now).all<{ id: string; url: string }>(),
    goingOf(db, userId),
    paceOf(db, userId),
  ]);
  /* Its place in line is its video's: everything wanted of one video comes with the first of it. */
  const urls = [...new Set((queued.results ?? []).map((r) => r.url))], place = new Map((queued.results ?? []).map((r) => [r.id, urls.indexOf(r.url)])), line = { indexOf: (id: string): number => place.get(id) ?? -1 };
  const other = going && going.project_id !== projectId ? 1 : 0, since = going ? going.claimed_at ?? now : null;
  const on = online(seenAt, now) || (since !== null && !going!.beat_at && now - since < WORKING_MS), rest = on && !going ? restShown(row, now) : null, pace = paceNow(row, now), shots = new Map<string, OnItsWay>();
  let doing: Arriving["now"] = null, waiting = 0, here = 0, failed = 0, firstFailed: string | null = null, last = -1, next = -1;
  const missing: Arriving["missing"] = [];
  for (const w of wanted) {
    const j = jobs.filter((x) => fits(x, w)).at(-1), key = at(w.ref), had = shots.get(key);
    /* Of several under one line, the card says the one coming now, or else the first of them. */
    if (had && (!j || (j.status !== "claimed" && had.state !== "failed"))) { if (j?.status === "queued") { waiting++; last = Math.max(last, line.indexOf(j.id)); } else if (j?.status === "failed") { failed++; firstFailed ??= key; missing.push({ key, what: what(w), why: whyOf(j.error) }); } continue; }
    if (!j) continue;
    /* One we bring in ourselves, from an open library: nothing to do with their computer, and it doesn't wait for it. */
    if (j.ours === 1 && (j.status === "queued" || j.status === "claimed")) {
      const p = openPlace(j.url), where = p ? PLACE_NAMES[p.at] : "its library", later = j.status === "queued" && (j.again_at ?? 0) > now;
      waiting++; here++;
      shots.set(key, { state: "now", ahead: 0, says: later ? `${where[0]!.toUpperCase()}${where.slice(1)} didn’t answer, and is asked again in a few minutes` : `Coming in from ${where}`, clip: { head: "Coming in", under: later ? "Asking again in a few minutes" : `From ${where}` } });
      continue;
    }
    if (j.status === "claimed") {
      /* The upload is begun once the file is on their computer. */
      const sending = Boolean(j.upload_id);
      doing = { what: what(w), from: j.channel, since: j.claimed_at ?? now, sending };
      const under = sending ? "On your computer, coming in now" : each ? `${aboutSays(tillIn(each, j.claimed_at ?? now, -1, now, pace))} left` : "It can take a minute or two";
      shots.set(key, { state: "now", ahead: 0, says: sending ? "Downloaded, coming in now" : "Downloading now", clip: { head: sending ? "Almost here" : "Downloading", under, since: j.claimed_at ?? now, ...(each && !sending ? { each } : {}) } });
      waiting++;
    } else if (j.status === "failed") {
      failed++;
      firstFailed ??= key;
      const why = whyOf(j.error), ours = j.ours === 1;
      missing.push({ key, what: what(w), why });
      shots.set(key, { state: "failed", ahead: 0, says: ours ? `This one couldn’t be brought in: ${why}.` : `Your computer couldn’t get this one: ${why}.`, clip: { head: "This clip didn’t come", under: `${why}.` } });
    } else if (j.status === "queued") {
      waiting++;
      if (j.not_before && j.not_before > now) { shots.set(key, { state: "later", ahead: 0, says: "Waiting until it’s out", clip: { head: "Not out yet", under: "Your computer tries again when it is" } }); continue; }
      const k = line.indexOf(j.id);
      last = Math.max(last, k);
      next = next < 0 ? k : Math.min(next, k);
      const till = each ? aboutSays(tillIn(each, since, Math.max(0, k), now, pace)) : "";
      shots.set(key, rest ? { state: "next", ahead: Math.max(0, k), says: rest.why === "asked" ? "Waiting because YouTube asked your computer to slow down" : "Waiting so YouTube isn’t asked for too much at once", clip: { head: placeSays(Math.max(0, k)), under: rest.why === "asked" ? "YouTube asked it to slow down" : "Going slowly on purpose" } } : on
        ? { state: "next", ahead: Math.max(0, k), says: `${placeSays(Math.max(0, k))} to download${till ? `, ${till}` : ""}`, clip: { head: placeSays(Math.max(0, k)), under: till || "Waiting to download" } }
        : { state: "next", ahead: Math.max(0, k), says: "Waiting for your computer", clip: { head: "Waiting for your computer", under: "It downloads when it’s on" } });
    }
  }
  if (!waiting && !failed) return null;
  const isIn = clips.filter((c) => c.stock && (c.stock.licence === FETCHED_TERMS || openPlace(c.stock.url))), inOn = new Set(isIn.map((c) => `${at(c.ref)}${c.cut === undefined ? "" : `+${c.cut}`}`));
  const till = each && waiting ? (last < 0 ? tillIn(each, since, -1, now, pace) : tillIn(each, since, last, now, pace)) : null;
  return {
    in: inOn.size,
    of: inOn.size + waiting + failed,
    waiting,
    failed,
    now: doing,
    first: doing || next < 0 ? 0 : next + other,
    left: on && !rest && till ? leftSays(till) : null,
    stalled: waiting === here ? null : !on ? waitingSays(seenAt, now, Boolean(going)) : rest ? restSays(rest, now) : null,
    ...(rest ? { resting: true } : {}),
    firstFailed,
    missing,
    shots,
  };
}

/** What changes when anything about them does, for the open page to notice (src/film-live.ts). */
export const arrivingStamp = (a: Arriving | null): string => (a ? [a.in, a.waiting, a.failed, a.stalled ? 1 : 0, a.first, ...[...a.shots].filter(([, s]) => s.state === "now" || s.state === "failed").map(([k, s]) => `${k}${s.says}`)].join(".") : "");

/** Every one of the film's that didn't come, asked for again. */
export async function againAll(db: D1Database, userId: string, projectId: string): Promise<number> {
  const r = await db
    .prepare("UPDATE home_fetch_jobs SET status = 'queued', tries = 0, error = NULL, again_at = NULL, not_before = NULL, claimed_at = NULL WHERE user_id = ? AND project_id = ? AND status = 'failed' AND mission_id IS NULL AND ledger_id IS NULL AND section NOT LIKE 'material-%'")
    .bind(userId, projectId)
    .run();
  return r.meta?.changes ?? 0;
}

/** One shot's, for its own page: it loads again when the download starts and when it lands, not each time the line moves up. */
export const shotStamp = (w: OnItsWay | undefined): { stamp: string; waiting: boolean } => ({ stamp: w?.state === "later" ? "next" : (w?.state ?? "in"), waiting: Boolean(w && w.state !== "failed") });

/**
 * A film's finds on the home downloader's list, for a person who has it on.
 * Returns when their computer last asked for work, or null when they don't
 * have it (not the owner, or no key made). Idempotent: a find already
 * asked for isn't asked for again, so a page can call it on every load.
 */
export async function queueFinds(db: D1Database, user: { id: string; is_owner?: number }, projectId: string, now: FilmNow): Promise<{ seenAt: number | null; put: number } | null> {
  if (!mayFetch(user)) return null;
  const st = await fetcherSeen(db, user.id);
  if (!st) return null;
  /* What is already here goes on its shot, and what no shot wants comes off the list, before anything new is asked for. */
  const wanted = wantedOf(now.film, now.finds, now.clips);
  const put = await tidyList(db, projectId, wanted, now.clips, (ref) => saysWhereItEnds(now.rules, ref));
  const still = put ? wantedOf(now.film, now.finds, (await filmNow(db, projectId, (await getFilmPlan(db, projectId))!)).clips) : wanted, jobs = await filmJobs(db, projectId);
  /* Only what isn't on it: nothing is written, and nothing read again, on a page opened when nothing is new. */
  await queueWanted(db, user.id, projectId, still.filter((w) => !jobs.some((j) => fits(j, w))));
  await askLonger(db, user.id, projectId, now.film, now.clips, jobs);
  return { seenAt: st.seen_at, put };
}

/** Where the film's clips are, for a person with the home downloader on; null when none is on its way. Reads, and writes nothing. */
export async function clipsArriving(db: D1Database, user: { id: string; is_owner?: number }, projectId: string, now: FilmNow): Promise<Arriving | null> {
  if (!mayFetch(user)) return null;
  const f = await fetcherSeen(db, user.id);
  if (!f) return null;
  const words = (w: { ref: { section: string; i: number }; find: { title?: string | null } }) => now.film.sections.find((s) => s.id === w.ref.section)?.blocks[w.ref.i]?.picture.what.trim() || w.find.title || "a clip";
  const a = await arriving(db, user.id, projectId, wantedOf(now.film, now.finds, now.clips), now.clips, f.seen_at, words, Date.now(), f);
  /* By the number a shot has on the page and in every tool. */
  const nth = new Map(now.film.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`)).map((k, i) => [k, i + 1]));
  for (const m of a?.missing ?? []) m.n = nth.get(m.key);
  return a;
}

/** The film changed somewhere other than its page: its clips are asked for now, and where they are is said in a line. "" for a person without the downloader, or a film with nothing to fetch. */
export async function askForClips(db: D1Database, user: { id: string; is_owner?: number } | null, projectId: string): Promise<string> {
  const plan = user ? await getFilmPlan(db, projectId) : null;
  if (!user || !plan) return "";
  await fromShelf(db, user.id, projectId, await filmNow(db, projectId, plan));
  if (!mayFetch(user)) return "";
  if (!(await queueFinds(db, user, projectId, await filmNow(db, projectId, plan)))) return "";
  return clipsSay(await clipsArriving(db, user, projectId, await filmNow(db, projectId, plan)));
}

/** How many of the clips that didn't come are named. */
const MISSING_MOST = 12;
/** Where a film's clips are, in a sentence or two: what a connected chat is told, so it needn't ask the person whether they are in. */
export function clipsSay(a: Arriving | null): string {
  if (!a) return "";
  const n = (k: number) => `${k} clip${k === 1 ? "" : "s"}`;
  return [
    a.resting ? `Tell the person: their computer is on and going slowly on purpose. ${a.in} of ${a.of} clips of this video are here, and the rest come by themselves.` : a.stalled ? `Tell the person: their computer is off, asleep or offline, and ${n(a.of - a.in)} of this video can’t come in until it is back. ${a.in} of ${a.of} are here.` : `Their computer is fetching this video’s clips: ${a.in} of ${a.of} are in${a.left ? `, ${a.left}` : ""}.`,
    a.stalled ?? (a.now ? `Now: ${a.now.what}.` : a.first ? `It has ${n(a.first)} for something else to get first.` : ""),
    a.failed ? `${n(a.failed)} didn’t come:${a.missing.slice(0, MISSING_MOST).map((m) => `\n- ${m.n ? `Shot ${m.n}, ` : ""}${m.what.slice(0, 120)}: ${m.why}.`).join("")}${a.missing.length > MISSING_MOST ? `\n- and ${a.missing.length - MISSING_MOST} more.` : ""}\nA clip that can’t be had needs another in its place: search_archives looks in the free libraries, and change_shot puts one on.` : "",
  ].filter(Boolean).join(" ");
}
