/**
 * THE HOME DOWNLOADER: a find becomes a clip, fetched by your own computer.
 *
 * In the person's terms: Scout finds a moment on YouTube and puts it on a
 * shot, and until now the shot was a placeholder with a link. With the home
 * downloader on, a small program on your Windows computer fetches that
 * stretch of the video on your own connection and sends it here, and the
 * shot plays it like any clip: credited to the channel, with its link.
 *
 * WHY A HOME COMPUTER. YouTube refuses downloads from cloud servers ("Sign in
 * to confirm you're not a bot") and an ordinary home connection is let
 * through. Canopticon has run this way since 11 Dec 2026
 * (crystalford/canopticon, packages/api/src/clips/homefetch.ts); this is that
 * design, ported and changed in three places:
 *
 *   1. IT FETCHES THE STRETCH, NOT THE VIDEO. A find knows where its words
 *      start and a shot knows how long it is, so the program is asked for
 *      that window and a few seconds either side (`windowOf`), with yt-dlp's
 *      `--download-sections`. A minute's clip is a few megabytes where a
 *      broadcast was hundreds.
 *   2. THE KEY IS KEPT AS A HASH. Canopticon seals the token so it can show
 *      it again; here it is shown once, on the press that makes it, and only
 *      its SHA-256 is stored. A copy of the database can't run the program.
 *   3. THE FILE LANDS ON THE SHOT IT WAS FOR, or on nothing. When it comes
 *      back, the shot is asked again whether that find is still its find. A
 *      shot whose find changed while the computer was working doesn't get
 *      the old one's footage.
 *
 * THE CUT ROOM'S MISSIONS TOO (since 17 Dec). A ghost in a cut is a mission:
 * the person was asked to go and get the file. With the downloader on, the
 * computer gets it. The stretch is fetched the same way, and it arrives as
 * footage in the person's library (`fetchedSource`), read like any upload.
 * Then the match-back that was always there (src/scout-match.ts) finds the
 * mission's words in it, allowing for where the stretch starts in the
 * video (`sources.starts_at_s`), and only then is the ghost in hand. The
 * computer saying it fetched something is never taken for the footage
 * having the words in it.
 *
 * INVARIANT 9, AS REWORDED WITH THIS FILE. The servers never download from a
 * platform that forbids it; a person's own computer may fetch, for their own
 * use. That line is the lawyer's to read before anyone but the owner has it,
 * so every door here checks `is_owner` (`mayFetch`), and the routes that the
 * program calls are open only to the key.
 */

import { openPlace } from "./open-places.ts";
import { ownFootage } from "./own-footage-link.ts";
import { sha256 } from "./auth.ts";
import { noteAsked, resting, restFromYouTube, restSays, restShown, type PaceRow, type Rest } from "./home-pace.ts";
import { addFilmClip, CLIP_KINDS, clipOf, type FilmClip } from "./film-clips.ts";
import { clipsOfFind, type Find } from "./film-crew.ts";
import { MIN_BLOCK_S, type ComputedFilm } from "./film-plan.ts";

/** The program's version: one that asks with an older one is sent the new one. */
export const AGENT_VERSION = "8";
/** Bytes in each uploaded part but the last: R2 wants equal parts of at least 5 MB. */
export const PART_BYTES = 20 * 1024 * 1024;
/** A claimed job not finished in this long goes back on the list. */
export const CLAIM_TIMEOUT_MIN = 90;
/**
 * The program says it is still at a clip every half minute while it is
 * (version 4). One it hasn't been heard about for this long goes back sooner.
 */
export const QUIET_MIN = 10;
/** After a clip fails, how long before it is asked for again: once, then twice. Others go first meanwhile. */
export const AGAIN_MS = [60_000, 10 * 60_000];
/** YouTube asking the computer to slow down, or to prove a person is there. It is about the computer and not about the clip. */
export const ASKED_TO_STOP = /\b429\b|too many requests|not a (?:ro)?bot\b|rate-limited by youtube|content isn['’]t available, try again later/i;
/** A job failing this many times is given up, with the last reason. */
export const MAX_TRIES = 3;
/** The program is online when it asked for work this recently. */
export const ONLINE_MS = 5 * 60_000;
/** Seconds fetched before a find's words begin: a breath, and room to move the start back. */
export const LEAD_S = 3;
/** And after the shot's length, for the same reason the other way. */
export const TAIL_S = 4;
/** The least a stretch is, so a two-second shot still has footage around it. */
export const LEAST_S = 15;
/** The most, whatever the shot: a shot is not a broadcast. */
export const MOST_S = 180;
/**
 * And past where the words start, when the shot is someone speaking. A clip
 * of somebody talking is a thought, and the shot was planned before anybody
 * knew how long the thought was: asked for only the shot's length, McLuhan
 * was cut off seven seconds before "cheap science fiction" (22 Dec).
 */
export const SPOKEN_S = 60;
/** What a fetched clip's row says its terms are. Not a licence: what was done, and for whom. */
export const FETCHED_TERMS = "Fetched by your computer from its page, for your own use. Not cleared for publishing.";
/** A job's id: 16 hex. */
export const JOB_ID = /^[a-f0-9]{16}$/;

/** "dropped": nothing wants it any more (src/home-arriving.ts, tidyList); kept, and back on the list if a shot does again. */
export type FetchState = "queued" | "claimed" | "done" | "failed" | "dropped";

export interface FetchJob {
  /** 1 while it is ours to get from an open library (src/open-fetch.ts), and not the computer's. */
  ours?: number | null;
  id: string;
  user_id: string;
  project_id: string;
  section: string;
  block: number;
  url: string;
  from_s: number | null;
  to_s: number | null;
  /** Where the find's words start, in the source: the clip starts playing there. */
  at_s: number;
  /** A cut's mission this is for (scout_missions.id), or null for a film's shot. */
  mission_id: string | null;
  /** A find Scout couldn't read, fetched so it can be (`queueRead`, decision 54): its ledger row. */
  ledger_id?: string | null;
  channel: string | null;
  title: string | null;
  status: FetchState;
  r2_key: string | null;
  upload_id: string | null;
  parts: string | null;
  bytes: number | null;
  seconds: number | null;
  error: string | null;
  tries: number;
  not_before: number | null;
  /** "one" while the one program for both sites has it (src/home-one.ts). */
  taken_by?: string | null;
  /** When the program last said it was at it, and when one that failed may be tried again. */
  beat_at?: number | null;
  again_at?: number | null;
  created_at: number;
  claimed_at: number | null;
  done_at: number | null;
}

const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Who may have it: the owner, until the lawyer has read the line it rests on. */
export const mayFetch = (user: { is_owner?: number | boolean | null } | null | undefined): boolean => !!user?.is_owner;

// ── the key ──────────────────────────────────────────────────────────────

/** Make (or replace) a person's key. Returned once; only its hash is kept. A new key turns the old one off, and what the old one's program last said is forgotten: Settings says nothing has asked until the new one does. */
export async function newFetcherKey(db: D1Database, userId: string, now = Date.now()): Promise<string> {
  const key = hex(24);
  await db
    .prepare(
      `INSERT INTO home_fetchers (user_id, token_hash, tail, made_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET token_hash = excluded.token_hash, tail = excluded.tail, made_at = excluded.made_at, seen_at = NULL, version = NULL`,
    )
    .bind(userId, await sha256(key), key.slice(-4), now)
    .run();
  return key;
}

/** Whose key this is (Bearer, or the bare key the installer carries), or null. Looked up by its hash, so nothing is compared by hand. */
export async function fetcherUser(db: D1Database, given: string | null | undefined): Promise<string | null> {
  const key = (given ?? "").replace(/^Bearer\s+/i, "").trim();
  /* A wrong key of any shape, an empty one included, is refused by its hash finding nobody. */
  const row = await db.prepare("SELECT user_id FROM home_fetchers WHERE token_hash = ?").bind(await sha256(key)).first<{ user_id: string }>();
  return row?.user_id ?? null;
}

/** Take the key away: the program's next question is refused, and nothing waits for it. */
export async function dropFetcher(db: D1Database, userId: string): Promise<void> {
  await db.batch([
    db.prepare("DELETE FROM home_fetchers WHERE user_id = ?").bind(userId),
    db.prepare("UPDATE home_fetch_jobs SET status = 'failed', error = 'The home downloader was removed' WHERE user_id = ? AND status IN ('queued', 'claimed')").bind(userId),
  ]);
}

// ── what goes on the list ────────────────────────────────────────────────

/**
 * The stretch to fetch for a find on a shot: from a breath before its words
 * to a few seconds past the shot's length, at least LEAST_S and at most
 * MOST_S. Seconds into the source, to a tenth.
 */
export function windowOf(atS: number, shotS: number, spoken = false): { from: number; to: number } {
  const at = Math.max(0, Number.isFinite(atS) ? atS : 0);
  const from = Math.max(0, at - LEAD_S);
  const want = Math.max(spoken ? SPOKEN_S + LEAD_S : LEAST_S, (Number.isFinite(shotS) ? shotS : 0) + LEAD_S + TAIL_S);
  const to = from + Math.min(MOST_S, want);
  return { from: Math.round(from * 10) / 10, to: Math.round(to * 10) / 10 };
}

/** Addresses the program is given: a web page over http(s), on a named host, with nothing odd in it. */
export function fetchable(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password && /\./.test(u.hostname) && !/^[\d.]+$/.test(u.hostname) && url.length <= 600;
  } catch {
    return false;
  }
}

/** The video on Footage a link is to (src/film-own-footage.ts): the page of one, here. Never fetched: it is here already. */
export { ownFootage } from "./own-footage-link.ts";

/** A shot that is waiting for a find's footage: one Scout found or a link pasted, on a shot a clip can be the picture of, with no file yet. */
export interface Wanted {
  ref: { section: string; i: number };
  find: Find;
  shotS: number;
  /** The shot is somebody speaking. */
  spoken: boolean;
  /** Which of the clips under its line this is, where it has several (decision 99). */
  cut?: number;
  /** What the shot says it shows: a pasted link has no title of its own to be listed by. */
  what?: string;
}

/** Every shot of a film that is a find with no footage: what the home downloader is for. */
/** A clip that is stopped is one frame of it, however long it is on screen. */
const FREEZE_WANT_S = 0.5;
export function wantedOf(film: ComputedFilm, finds: Find[], clips: FilmClip[], /** Only the ones that are a video of the person's own. */ own = false): Wanted[] {
  const takes = (url: string): boolean => (own ? ownFootage(url) !== null : fetchable(url) && ownFootage(url) === null);
  const out: Wanted[] = [];
  for (const s of film.sections) {
    s.blocks.forEach((b, i) => {
      const ref = { section: s.id, i };
      if (!CLIP_KINDS.includes(b.picture.kind) || b.picture.kind === "you") return;
      const on = clipOf(clips, ref);
      /* The newest find on the shot is the one it shows. */
      let find: Find | undefined;
      for (const f of finds) if (f.ref.section === s.id && f.ref.i === i && (!find || f.at >= find.at)) find = f;
      /* Several clips under one line: each that isn't in yet, for its share of the line. A file put on the shot since is its picture, and nothing more is fetched for it. */
      if (find?.then) {
        if (on && on.cut === undefined && on.at > find.at) return;
        const all = clipsOfFind(find);
        all.forEach((f, cut) => {
          if (!takes(f.url) || clips.some((c) => c.ref.section === s.id && c.ref.i === i && c.cut === cut && c.stock?.url === f.url)) return;
          out.push({ ref, find: f, shotS: f.look?.freeze ? FREEZE_WANT_S : f.look?.for ? f.look.for : all.every((n) => n.look?.beside) ? b.dur : b.dur / all.length, spoken: false, cut, what: b.picture.what });
        });
        return;
      }
      if (on) return;
      /* A pasted link its check found gone has nothing to fetch. */
      if (!find || !takes(find.url) || find.check?.state === "gone") return;
      out.push({ ref, find, shotS: find.look?.freeze ? FREEZE_WANT_S : b.dur, spoken: b.sound.mode === "sync", what: b.picture.what });
    });
  }
  return out;
}

/** Parts of one video this near each other are fetched as one, and no more of it at a time than this. */
export const NEAR_S = 30, TOGETHER_S = 300;
/**
 * ONE VIDEO, ONCE (decision 112). A film about one person comes back to the
 * same video again and again: "Customer Syde Phil" had 131 clips from 22 of
 * them, and each was a download of its own that started by asking the site
 * for the whole video's details. Parts that are near each other are given
 * one stretch that holds them all; the first to arrive goes on every shot it
 * holds, and the rest come off the list (src/home-arriving.ts, tidyList).
 * From one file, too, a clip can be stopped where the last one ended
 * (decision 108) and run on without a seam.
 */
export function windowsOf(wanted: Wanted[]): Array<{ from: number; to: number }> {
  const own = wanted.map((w) => windowOf(w.find.startS, w.shotS, w.spoken)), out = own.map((x) => ({ ...x }));
  const byUrl = new Map<string, number[]>();
  wanted.forEach((w, k) => byUrl.set(w.find.url, [...(byUrl.get(w.find.url) ?? []), k]));
  for (const ks of byUrl.values()) {
    let run: number[] = [], from = 0, to = 0;
    const close = (): void => { for (const k of run) out[k] = { from, to }; };
    for (const k of [...ks].sort((a, b) => own[a].from - own[b].from || own[a].to - own[b].to)) {
      if (run.length && own[k].from - to <= NEAR_S && Math.max(to, own[k].to) - from <= TOGETHER_S) { run.push(k); to = Math.max(to, own[k].to); continue; }
      close();
      run = [k]; ({ from, to } = own[k]);
    }
    close();
  }
  return out;
}

/** Put each on the list, once: a find already asked for (done, failed or waiting) is not asked for again. Returns how many are new. */
export async function queueWanted(db: D1Database, userId: string, projectId: string, wanted: Wanted[], now = Date.now()): Promise<number> {
  if (!wanted.length) return 0;
  const ins = db.prepare(
    `INSERT OR IGNORE INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, channel, title, created_at, ours)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const wins = windowsOf(wanted);
  const res = await db.batch(
    wanted.map((w, k) => {
      const win = wins[k];
      /* Whose and what: Scout's own words for his finds, and what checking a pasted link found for a link. */
      return ins.bind(hex(8), userId, projectId, w.ref.section, w.ref.i, w.find.url, win.from, win.to, Math.max(0, w.find.startS), w.find.channel ?? w.find.check?.who ?? null, w.find.title || w.find.check?.title || w.what?.trim() || null, now, openPlace(w.find.url) ? 1 : 0);
    }),
  );
  return res.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
}

/** A cut's mission the downloader can get: one still open, and its source's page. */
export interface MissionWanted {
  id: string;
  url: string;
  inS: number;
  outS: number;
  channel: string | null;
  title: string | null;
}

/** The cut's missions still waiting for a file: not dropped, not matched, with a page to fetch from. */
export async function missionsWanted(db: D1Database, projectId: string): Promise<MissionWanted[]> {
  const { results } = await db
    .prepare(
      `SELECT m.id AS id, s.url AS url, m.in_s AS in_s, m.out_s AS out_s, s.channel AS channel, s.title AS title
         FROM scout_missions m
         JOIN scout_ledger l ON l.id = m.ledger_id
         JOIN scout_sources s ON s.id = l.source_id
        WHERE m.project_id = ? AND m.state NOT IN ('dropped', 'matched')
        ORDER BY m.created_at, m.id`,
    )
    .bind(projectId)
    .all<{ id: string; url: string | null; in_s: number; out_s: number; channel: string | null; title: string | null }>();
  return (results ?? [])
    .filter((r) => r.url && fetchable(r.url))
    .map((r) => ({ id: r.id, url: r.url as string, inS: Number(r.in_s), outS: Number(r.out_s), channel: r.channel, title: r.title }));
}

/** A cut's missions on the list, once each. The stretch covers the mission's in to out, with the same margins as a shot. */
export async function queueMissions(db: D1Database, userId: string, projectId: string, missions: MissionWanted[], now = Date.now()): Promise<number> {
  if (!missions.length) return 0;
  const ins = db.prepare(
    `INSERT OR IGNORE INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, channel, title, mission_id, created_at)
     VALUES (?, ?, ?, 'mission', 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const res = await db.batch(
    missions.map((m) => {
      const win = windowOf(m.inS, Math.max(0, m.outS - m.inS));
      return ins.bind(hex(8), userId, projectId, m.url, win.from, win.to, Math.max(0, m.inS), m.channel, m.title, m.id, now);
    }),
  );
  return res.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
}

/**
 * A CLIP OF SOMEBODY SPEAKING THAT WAS CUT OFF, asked for again with room for
 * the whole thought. Only one this program fetched, still on its shot, heard,
 * whose file ran right up to the end of the stretch it was asked for: one
 * that ended sooner is all there was. Each is asked for again once, since the
 * longer stretch isn't shorter than itself. Returns how many.
 */
export async function askLonger(db: D1Database, userId: string, projectId: string, film: ComputedFilm, clips: FilmClip[], jobs?: FetchJob[]): Promise<number> {
  let n = 0;
  /* Every clip's job read at once: one at a time was forty trips to the database on a film of forty, each time its page was opened. */
  let list = jobs;
  for (const s of film.sections)
    for (const [i, b] of s.blocks.entries()) {
      const c = b.sound.mode === "sync" ? clipOf(clips, { section: s.id, i }) : null;
      if (!c?.ownSound || c.stock?.licence !== FETCHED_TERMS) continue;
      list ??= (await db.prepare("SELECT * FROM home_fetch_jobs WHERE project_id = ? ORDER BY created_at, rowid").bind(projectId).all<FetchJob>()).results ?? [];
      const j = list.filter((x) => x.section === s.id && x.block === i).at(-1);
      if (!j || j.user_id !== userId || j.status !== "done" || j.r2_key !== c.key || j.to_s === null) continue;
      const win = windowOf(j.at_s, b.dur, true);
      if (endedEarly(j) || win.to <= j.to_s) continue;
      const r = await db
        .prepare("UPDATE home_fetch_jobs SET status = 'queued', to_s = ?, tries = 0, error = NULL, again_at = NULL, not_before = NULL, claimed_at = NULL, upload_id = NULL, parts = NULL WHERE id = ? AND status = 'done'")
        .bind(win.to, j.id)
        .run();
      n += r.meta?.changes ?? 0;
    }
  return n;
}
/** The video was over before the stretch asked for was: what came is all of it from there. */
export const endedEarly = (j: Pick<FetchJob, "from_s" | "to_s" | "seconds">): boolean => j.seconds !== null && j.to_s !== null && j.seconds < j.to_s - (j.from_s ?? 0) - 1;

/**
 * How long a shot has to be to play the whole of a clip somebody speaks in:
 * from where the words start to the end of the video, in whole seconds, when
 * all of it came and it is short enough to be one shot. Otherwise null, and
 * the shot keeps the length it was planned with.
 */
export function wholeClipS(j: FetchJob): number | null {
  if (!endedEarly(j) || j.seconds === null) return null;
  const s = Math.ceil(j.seconds - Math.max(0, j.at_s - (j.from_s ?? 0)) - 0.25);
  return s >= MIN_BLOCK_S && s <= SPOKEN_S ? s : null;
}

/**
 * "MAKE IT A MISSION" ON A ROW SCOUT HASN'T READ (decision 54): read it
 * first. A row nobody could read has no checked words, so nothing can be a
 * mission yet; the person's own computer fetches the stretch the crowd points
 * at, it is read like an upload, and `verifyReads` checks the find's words
 * against what was said. Found, the row is verified and Attach puts it in the
 * cut, where it is a mission like any other; not found, the row says so.
 */
export async function queueRead(
  db: D1Database,
  userId: string,
  projectId: string,
  r: { ledgerId: string; url: string; atS: number; channel: string | null; title: string | null },
  now = Date.now(),
): Promise<boolean> {
  if (!fetchable(r.url)) return false;
  const win = windowOf(Math.max(0, r.atS), READ_SPAN_S);
  const res = await db
    .prepare(
      `INSERT OR IGNORE INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, channel, title, ledger_id, created_at)
       VALUES (?, ?, ?, 'read', 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(hex(8), userId, projectId, r.url, win.from, win.to, Math.max(0, r.atS), r.channel, r.title, r.ledgerId, now)
    .run();
  if ((res.meta?.changes ?? 0) > 0) return true;
  /* Asked again after it failed: the same job goes back on the list with its tries cleared, as a shot's Try again does. */
  const again = await db
    .prepare("UPDATE home_fetch_jobs SET status = 'queued', tries = 0, error = NULL, again_at = NULL, not_before = NULL, claimed_at = NULL WHERE user_id = ? AND project_id = ? AND ledger_id = ? AND status = 'failed'")
    .bind(userId, projectId, r.ledgerId)
    .run();
  return (again.meta?.changes ?? 0) > 0;
}
/** How much of the video is fetched around the moment the crowd points at, for a read: room for the words either side. */
export const READ_SPAN_S = 30;

/** Where the downloader is with each read a cut asked for, by the find's ledger id: the newest job for each. */
export async function jobsForReads(db: D1Database, projectId: string): Promise<Map<string, FetchJob>> {
  const { results } = await db
    .prepare("SELECT * FROM home_fetch_jobs WHERE project_id = ? AND ledger_id IS NOT NULL ORDER BY created_at")
    .bind(projectId)
    .all<FetchJob>();
  const out = new Map<string, FetchJob>();
  for (const j of results ?? []) out.set(String(j.ledger_id), j);
  return out;
}

/**
 * A fetched stretch, read: every find it was fetched to read is checked
 * against its words, which are shifted to where the stretch starts in the
 * video so the find's place is the video's. Written as Scout's own verdict
 * on the row (setVerification), the same check the verify phase makes.
 * Matched by the file, not the address: two reads of one video are two
 * stretches, and each is checked only against its own.
 */
export async function verifyReads(
  db: D1Database,
  opts: { userId: string; sourceId: string },
  check: (quote: string, words: Array<{ index: number; text: string; startMs: number; endMs: number }>, hint: number | null) => { verify: string; matchScore: number | null; span: unknown; tStartS: number | null; tEndS: number | null },
  write: (ledgerId: string, v: ReturnType<typeof check>) => Promise<void>,
  words: Array<{ index: number; text: string; startMs: number; endMs: number }>,
): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT j.ledger_id AS ledger_id, l.quote_exact AS quote, s.starts_at_s AS starts
         FROM home_fetch_jobs j
         JOIN sources s ON s.id = ? AND s.user_id = j.user_id AND s.r2_key = j.r2_key
         JOIN scout_ledger l ON l.id = j.ledger_id
        WHERE j.user_id = ? AND j.ledger_id IS NOT NULL AND j.status = 'done' AND l.verified_at IS NULL`,
    )
    .bind(opts.sourceId, opts.userId)
    .all<{ ledger_id: string; quote: string; starts: number | null }>();
  let n = 0;
  for (const r of results ?? []) {
    const shift = Math.round((Number(r.starts) || 0) * 1000);
    const v = check(r.quote, words.map((w) => ({ ...w, startMs: w.startMs + shift, endMs: w.endMs + shift })), null);
    await write(r.ledger_id, v);
    n++;
  }
  return n;
}

/** Where the downloader is with each of a cut's missions, by the find's ledger id (what the cut's rows are keyed by): the newest job for each. */
export async function jobsForMissions(db: D1Database, projectId: string): Promise<Map<string, FetchJob>> {
  const { results } = await db
    .prepare(
      `SELECT j.*, m.ledger_id AS of_ledger FROM home_fetch_jobs j JOIN scout_missions m ON m.id = j.mission_id
        WHERE j.project_id = ? ORDER BY j.created_at`,
    )
    .bind(projectId)
    .all<FetchJob & { of_ledger: string }>();
  /* Named apart from the job's own ledger_id (a read's), which j.* already carries: two columns of one name is whichever the driver keeps. */
  const out = new Map<string, FetchJob>();
  for (const j of results ?? []) out.set(j.of_ledger, j);
  return out;
}

/** Ask again for a cut's mission whose fetch failed, by the find's ledger id. */
export async function retryMission(db: D1Database, userId: string, projectId: string, ledgerId: string): Promise<boolean> {
  const r = await db
    .prepare(
      `UPDATE home_fetch_jobs SET status = 'queued', tries = 0, error = NULL, again_at = NULL, not_before = NULL, claimed_at = NULL
        WHERE user_id = ? AND project_id = ? AND status = 'failed'
          AND mission_id IN (SELECT id FROM scout_missions WHERE project_id = ? AND ledger_id = ?)`,
    )
    .bind(userId, projectId, projectId, ledgerId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

/**
 * What a cut's find row says of its fetch. A done fetch is footage being
 * read, and stays said until the match-back marks the mission in hand (the
 * row's own sentence then takes over) or doesn't: words not found in it are
 * said too, so a fetch that brought the wrong minute isn't silent.
 */
export function missionSays(j: FetchJob | null, seenAt: number | null, now = Date.now()): { line: string; failed: boolean } | null {
  if (j?.status === "done") return { line: "Your computer brought this. It is being read, and the ghost is in hand once its words are found in it.", failed: false };
  return shotSays(j, seenAt, now);
}

/**
 * A fetched file for a mission, as footage in the person's library: a source
 * that says where in the video it starts, so the match-back can tell the
 * right minute from the wrong one. Returns its id; the caller starts its
 * read the way a finished upload does.
 */
export async function fetchedSource(db: D1Database, job: FetchJob, now = Date.now()): Promise<string | null> {
  const id = /^u\/[^/]+\/sources\/([0-9a-f-]{36})\/original\.mp4$/.exec(job.r2_key ?? "")?.[1];
  if (!id || !(job.mission_id || job.ledger_id)) return null;
  const title = [job.channel, job.title].filter(Boolean).join(" · ") || (() => {
    try {
      return new URL(job.url).hostname.replace(/^www\./, "");
    } catch {
      return "Fetched by your computer";
    }
  })();
  await db
    .prepare(
      `INSERT OR IGNORE INTO sources (id, user_id, title, filename, origin, r2_key, duration_s, transcript_state, bytes, starts_at_s, fetched_from, created_at)
       VALUES (?, ?, ?, 'original.mp4', 'fetched', ?, ?, 'pending', ?, ?, ?, ?)`,
    )
    .bind(id, job.user_id, title.slice(0, 200), job.r2_key, job.seconds ? Math.round(job.seconds) : null, job.bytes, job.from_s ?? 0, job.url, now)
    .run();
  return id;
}

/** Ask again for a shot whose fetch failed: its failed job goes back on the list with its tries cleared. */
export async function retryShot(db: D1Database, userId: string, projectId: string, ref: { section: string; i: number }): Promise<boolean> {
  const r = await db
    .prepare("UPDATE home_fetch_jobs SET status = 'queued', tries = 0, error = NULL, again_at = NULL, not_before = NULL, claimed_at = NULL WHERE user_id = ? AND project_id = ? AND section = ? AND block = ? AND status = 'failed'")
    .bind(userId, projectId, ref.section, ref.i)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

/** The newest job for a shot, for its page to say where it is. */
export async function jobForShot(db: D1Database, projectId: string, ref: { section: string; i: number }): Promise<FetchJob | null> {
  return db
    .prepare("SELECT * FROM home_fetch_jobs WHERE project_id = ? AND section = ? AND block = ? ORDER BY created_at DESC LIMIT 1")
    .bind(projectId, ref.section, ref.i)
    .first<FetchJob>();
}

// ── the program's side ──────────────────────────────────────────────────

/**
 * WHAT COMES NEXT (decision 221): what was asked for last, since that is what
 * somebody is waiting to see; of things asked for together, the video the most
 * shots are waiting on, since a video is one ask however much of it is wanted;
 * and then from the top of the video being made. One that has failed goes
 * behind. Every page that says what is next goes by this too.
 */
export const inTurn = (t = ""): string => `${t}section LIKE 'rhythm-%' DESC, ${t}tries, ${t}created_at DESC, COUNT(*) OVER (PARTITION BY ${t}url) DESC, ${t}rowid`;
/** The most stretches of one video fetched in one go: it can take a few minutes for each, and nothing arrives until the last. */
export const TOGETHER_MOST = 12;
/** What the program is sent for a job: where, which stretch, and whatever else is wanted of the same video. Nothing else of the person's leaves here. */
export const jobForAgent = (j: Claimed) => ({ id: j.id, url: j.url, from: j.from_s, to: j.to_s, ...(j.more?.length ? { more: j.more.map((x) => ({ id: x.id, from: x.from_s, to: x.to_s })) } : {}) });
/** One in the program's hands, with the others it fetches of the same video while it is there. */
export type Claimed = FetchJob & { more?: FetchJob[] };

/**
 * The next job for this person's computer, claimed, or null. Notes that it
 * asked (and with which version), and first puts back what nobody is at any
 * more: a program that has just started has nothing in hand (`fresh`), so
 * whatever was is free again and isn't held against the clip; one not heard
 * about for QUIET_MIN, or from an older program for CLAIM_TIMEOUT_MIN, is a
 * failed try. A clip that failed goes behind the ones that haven't, so one
 * bad video never holds up the rest.
 *
 * EVERYTHING WANTED OF ONE VIDEO IS ONE ASK (decision 164). "A film with 254
 * clips from 83 videos makes 254 runs. Get every stretch wanted from one video
 * in a single run, and count it as one" (the owner, 29 Dec 2026). What a site
 * minds is being asked about a video: its page, and where its files are. That
 * is asked once for a run of yt-dlp however many stretches it is given. So
 * whatever else is due of the same video goes with it, from any of the
 * person's films. Each is still a job of its own, and one that fails fails
 * alone.
 */
export async function claimNext(db: D1Database, userId: string, version: string, now = Date.now(), busy = false, fresh = false): Promise<Claimed | null> {
  await db.batch([
    db.prepare("UPDATE home_fetchers SET seen_at = ?, version = ? WHERE user_id = ?").bind(now, version.slice(0, 20), userId),
    ...(fresh ? [db.prepare("UPDATE home_fetch_jobs SET status = 'queued', claimed_at = NULL, beat_at = NULL, upload_id = NULL, parts = NULL WHERE user_id = ? AND status = 'claimed' AND COALESCE(ours, 0) != 1 AND COALESCE(beat_at, claimed_at) < ?").bind(userId, now - 60_000)] : []),
    db
      .prepare(
        `UPDATE home_fetch_jobs SET status = CASE WHEN tries + 1 >= ? THEN 'failed' ELSE 'queued' END,
           tries = tries + 1, error = 'The download stopped partway', claimed_at = NULL, beat_at = NULL, upload_id = NULL, parts = NULL
         WHERE user_id = ? AND status = 'claimed' AND ((beat_at IS NULL AND claimed_at < ?) OR beat_at < ?)`,
      )
      .bind(MAX_TRIES, userId, now - CLAIM_TIMEOUT_MIN * 60_000, now - QUIET_MIN * 60_000),
  ]);
  /* It has something to look up first: noted that it asked, and given no download. */
  if (busy) return null;
  const rest = (await resting(db, userId, now)) !== null;
  const next = await db
    .prepare(`SELECT * FROM home_fetch_jobs WHERE user_id = ? AND status = 'queued' AND (not_before IS NULL OR not_before <= ?) AND (again_at IS NULL OR again_at <= ?) AND ${NOT_OURS}${rest ? ` AND NOT ${ON_YOUTUBE}` : ""} ORDER BY ${inTurn()} LIMIT 1`)
    .bind(userId, now, now)
    .first<FetchJob>();
  if (!next) return null;
  const took = await db
    .prepare("UPDATE home_fetch_jobs SET status = 'claimed', claimed_at = ?, beat_at = NULL, upload_id = NULL, parts = NULL WHERE id = ? AND status = 'queued'")
    .bind(now, next.id)
    .run();
  if (!(took.meta?.changes ?? 0)) return null;
  if (/youtube\.com\/|youtu\.be\//.test(next.url)) await noteAsked(db, userId, now);
  return { ...next, status: "claimed", claimed_at: now, more: await sameVideo(db, userId, next, now) };
}

/** The rest that is due of a video, claimed with the one it was claimed for. Two that start at the same second wait for each other: a stretch is known by where it starts, and the second may not be needed once the first is in (src/home-arriving.ts, tidyList). */
async function sameVideo(db: D1Database, userId: string, first: FetchJob, now: number): Promise<FetchJob[]> {
  if (first.from_s === null || first.to_s === null) return [];
  const { results } = await db
    .prepare(`SELECT * FROM home_fetch_jobs WHERE user_id = ? AND status = 'queued' AND url = ? AND id != ? AND from_s IS NOT NULL AND to_s IS NOT NULL AND (not_before IS NULL OR not_before <= ?) AND (again_at IS NULL OR again_at <= ?) AND ${NOT_OURS} ORDER BY project_id != ?, from_s, to_s DESC, created_at, rowid`)
    .bind(userId, first.url, first.id, now, now, first.project_id)
    .all<FetchJob>();
  const seen = new Set<number | null>([first.from_s]), more = (results ?? []).filter((j) => !seen.has(j.from_s) && seen.add(j.from_s)).slice(0, TOGETHER_MOST - 1);
  if (!more.length) return [];
  await db.prepare("UPDATE home_fetch_jobs SET status = 'claimed', claimed_at = ?, beat_at = NULL, upload_id = NULL, parts = NULL WHERE status = 'queued' AND user_id = ? AND id IN (SELECT value FROM json_each(?))").bind(now, userId, JSON.stringify(more.map((j) => j.id))).run();
  return more.map((j) => ({ ...j, status: "claimed", claimed_at: now }));
}

/** What the person's computer may be given: not what our own server is getting from an open library (src/open-fetch.ts). */
export const NOT_OURS = "COALESCE(ours, 0) != 1";
export const ON_YOUTUBE = "(url LIKE '%youtube.com/%' OR url LIKE '%youtu.be/%')";

/** The program saying it is still there, and still at the clip it names, and whatever else it is fetching of the same video. */
export async function stillThere(db: D1Database, userId: string, id: string | null, now = Date.now()): Promise<boolean> {
  const steps = [db.prepare("UPDATE home_fetchers SET seen_at = ? WHERE user_id = ?").bind(now, userId)];
  if (id) steps.push(db.prepare("UPDATE home_fetch_jobs SET beat_at = ? WHERE user_id = ? AND status = 'claimed' AND url = (SELECT url FROM home_fetch_jobs WHERE id = ? AND user_id = ?)").bind(now, userId, id, userId));
  const done = await db.batch(steps);
  return !id || (done[1]?.meta?.changes ?? 0) > 0;
}

const mine = (db: D1Database, userId: string, id: string) =>
  db.prepare("SELECT * FROM home_fetch_jobs WHERE id = ? AND user_id = ?").bind(id, userId).first<FetchJob>();

/* A film's shot keeps its file with the film's clips, named with where the stretch ends so a longer one never replaces the file a player has already kept; a mission's is a source in the library, kept where uploads are. */
const keyOf = (j: Pick<FetchJob, "user_id" | "project_id" | "section" | "block" | "id" | "to_s" | "mission_id" | "ledger_id">) =>
  j.mission_id || j.ledger_id ? `u/${j.user_id}/sources/${crypto.randomUUID()}/original.mp4` : `u/${j.user_id}/films/${j.project_id}/clips/${j.section}-${j.block}-home-${j.id}-${Math.round(j.to_s ?? 0)}.mp4`;

type Bucket = Pick<R2Bucket, "createMultipartUpload" | "resumeMultipartUpload">;

/** Start the upload of a fetched file. */
/** What one of this person's jobs is to fetch. */
export const urlOfJob = async (db: D1Database, userId: string, id: string): Promise<string | null> => (await mine(db, userId, id))?.url ?? null;

export async function beginUpload(db: D1Database, bucket: Bucket, userId: string, id: string): Promise<{ ok: boolean; line: string }> {
  const j = await mine(db, userId, id);
  if (!j || j.status !== "claimed") return { ok: false, line: "No such job waiting." };
  const key = keyOf(j);
  const up = await bucket.createMultipartUpload(key, { httpMetadata: { contentType: "video/mp4" } });
  await db.prepare("UPDATE home_fetch_jobs SET upload_id = ?, parts = '[]', r2_key = ? WHERE id = ?").bind(up.uploadId, key, id).run();
  return { ok: true, line: "Started." };
}

type Part = { partNumber: number; etag: string };

/** One part, numbered from 1. A part sent twice replaces itself. */
export async function putPart(db: D1Database, bucket: Bucket, userId: string, id: string, n: number, body: ReadableStream | ArrayBuffer): Promise<{ ok: boolean; line: string }> {
  const j = await mine(db, userId, id);
  if (!j || j.status !== "claimed" || !j.upload_id || !j.r2_key) return { ok: false, line: "Begin the upload first." };
  if (!Number.isInteger(n) || n < 1 || n > 10_000) return { ok: false, line: "Bad part number." };
  const part = await bucket.resumeMultipartUpload(j.r2_key, j.upload_id).uploadPart(n, body);
  /* Read again just before writing, so two parts arriving together don't each drop the other. */
  const now = await mine(db, userId, id);
  const parts = (JSON.parse(now?.parts || "[]") as Part[]).filter((p) => p.partNumber !== n);
  parts.push({ partNumber: part.partNumber, etag: part.etag });
  await db.prepare("UPDATE home_fetch_jobs SET parts = ? WHERE id = ?").bind(JSON.stringify(parts), id).run();
  await stillThere(db, userId, id);
  return { ok: true, line: `Part ${n} kept.` };
}

/** What finishing found, and where the file went. */
export type Finished = { ok: true; line: string; onShot: boolean; job: FetchJob; size: number } | { ok: false; line: string };

/**
 * The upload is whole: finish it, and the job is done. Whether it goes on
 * its shot is the caller's (`attachFetched`), which has the film.
 */
export async function finishUpload(db: D1Database, bucket: Bucket, userId: string, id: string, info: { seconds?: number; parts?: number }, now = Date.now()): Promise<Finished> {
  const j = await mine(db, userId, id);
  if (!j || j.status !== "claimed" || !j.upload_id || !j.r2_key) return { ok: false, line: "Begin the upload first." };
  const parts = (JSON.parse(j.parts || "[]") as Part[]).sort((a, b) => a.partNumber - b.partNumber);
  const said = Number(info.parts);
  if (!parts.length || !Number.isInteger(said) || parts.length !== said || parts.some((p, k) => p.partNumber !== k + 1)) return { ok: false, line: `Only ${parts.length} of ${Number.isFinite(said) ? said : "?"} parts arrived.` };
  const obj = await bucket.resumeMultipartUpload(j.r2_key, j.upload_id).complete(parts);
  const secs = Number(info.seconds);
  await db
    .prepare("UPDATE home_fetch_jobs SET status = 'done', bytes = ?, seconds = ?, done_at = ?, error = NULL WHERE id = ?")
    .bind(obj.size, Number.isFinite(secs) && secs > 0 ? secs : null, now, id)
    .run();
  return { ok: true, line: `Kept ${(obj.size / 1048576).toFixed(1)} MB.`, onShot: false, job: { ...j, status: "done", seconds: Number.isFinite(secs) && secs > 0 ? secs : null, bytes: obj.size }, size: obj.size };
}

/** A file our own server brought from an open library: whose it is and on what terms are known, and it may be a photograph. */
export interface FetchedFile { mime: string; photo: boolean; credit: string; licence: string; note: string }

/**
 * The fetched file on its shot, if the shot is still waiting for that find.
 * It plays from where the find's words start (the stretch began LEAD_S
 * before), with its own sound when the shot is someone speaking, and is
 * credited to the channel with its page and FETCHED_TERMS beside it.
 */
export async function attachFetched(
  db: D1Database,
  job: FetchJob,
  shot: { /** What came, where it isn't a stretch of video the person's computer made. */ file?: FetchedFile; find: Find | null; kind: string; hasClip: boolean; sync: boolean; /** Which of the clips under its line it is. */ cut?: number },
  now = Date.now(),
): Promise<{ onShot: boolean; why: string }> {
  if (!job.r2_key) return { onShot: false, why: "There is no file." };
  if (shot.hasClip) return { onShot: false, why: "The shot has footage of its own now." };
  if (!CLIP_KINDS.includes(shot.kind) || shot.kind === "you") return { onShot: false, why: "The shot isn't one that plays found footage now." };
  if (!shot.find || shot.find.url !== job.url || (Math.max(0, shot.find.startS) !== job.at_s && !(shot.find.look?.carry && shot.find.startS >= (job.from_s ?? 0) && shot.find.startS < (job.from_s ?? 0) + (job.seconds ?? 0)))) return { onShot: false, why: "The shot has another find now." };
  const host = (() => {
    try {
      return new URL(job.url).hostname.replace(/^www\./, "");
    } catch {
      return "its page";
    }
  })();
  /* Whose it is, as the shot's own link says now: the file may have been fetched when it said something else. */
  const channel = shot.find.channel || job.channel, credit = channel || job.title || host;
  const clipId = await addFilmClip(
    db,
    {
      projectId: job.project_id,
      ref: { section: job.section, i: job.block },
      key: job.r2_key,
      mime: shot.file?.mime ?? "video/mp4",
      durMs: job.seconds ? Math.round(job.seconds * 1000) : null,
      stock: shot.file ? { credit: shot.find.channel || shot.file.credit, url: job.url, licence: shot.file.licence, note: shot.file.note } : { credit, url: job.url, licence: FETCHED_TERMS, note: [channel, job.title].filter(Boolean).join(" · ") || host },
      startMs: shot.file?.photo ? 0 : Math.max(0, (job.at_s - (job.from_s ?? 0)) * 1000),
      ...(shot.cut !== undefined ? { cut: shot.cut } : {}),
      ...(shot.find.crop ? { crop: shot.find.crop } : {}),
      ...(shot.find.look ? { look: shot.find.look } : {}),
    },
    now,
  );
  if (shot.sync) await db.prepare("UPDATE film_clips SET own_sound = 1 WHERE id = ?").bind(clipId).run();
  return { onShot: true, why: "On the shot." };
}

/**
 * How long to wait when the platform says the video isn't out yet ("This
 * live event will begin in 3 days", "Premieres in 27 hours"), in seconds,
 * else null. An hour and a half on top, for the recording to be kept.
 */
export function upcomingWait(error: string): number | null {
  /* Still going out: two hours, for it to end and be kept (the one program sets these aside itself, src/home-one-agent.ts). */
  if (/!is_live|is live now|currently live/i.test(error)) return 2 * 3600;
  if (!/live event will begin|premieres in|premiere will begin/i.test(error)) return null;
  const m = /in (\d+) (minute|hour|day)s?/i.exec(error);
  const unit = { minute: 60, hour: 3600, day: 86400 } as const;
  const until = m ? Number(m[1]) * unit[(m[2] ?? "hour").toLowerCase() as keyof typeof unit] : 3600;
  return until + 90 * 60;
}

/**
 * The program couldn't fetch it: wait for a premiere, leave YouTube alone for
 * a while when it asked for that (the clip loses no try: it wasn't about the
 * clip), try again in a bit, or give up with its reason.
 */
export async function failFetch(db: D1Database, userId: string, id: string, error: string, now = Date.now()): Promise<boolean> {
  const why = (error || "The download failed and said nothing").replace(/\s+/g, " ").trim().slice(0, 400);
  const wait = upcomingWait(why), free = "claimed_at = NULL, beat_at = NULL, upload_id = NULL, parts = NULL, taken_by = NULL";
  const j = await mine(db, userId, id);
  if (!j || j.status !== "claimed") return false;
  /* YouTube said it to the one program, which has started the rest itself and tells this site of it with its next question: written down here too it would count twice (src/home-one.ts). */
  if (j.taken_by === "one" && ASKED_TO_STOP.test(why)) return ((await db.prepare(`UPDATE home_fetch_jobs SET status = 'queued', ${free}, error = ? WHERE id = ? AND user_id = ? AND status = 'claimed'`).bind(why, id, userId).run()).meta?.changes ?? 0) > 0;
  const r = wait !== null
    ? await db.prepare(`UPDATE home_fetch_jobs SET status = 'queued', ${free}, error = ?, not_before = ? WHERE id = ? AND user_id = ? AND status = 'claimed'`).bind(`Waiting: ${why}`, now + wait * 1000, id, userId).run()
    : ASKED_TO_STOP.test(why)
      ? await db.prepare(`UPDATE home_fetch_jobs SET status = 'queued', ${free}, error = ?, again_at = ? WHERE id = ? AND user_id = ? AND status = 'claimed'`).bind(why, await restFromYouTube(db, userId, now), id, userId).run()
      : await db
          .prepare(`UPDATE home_fetch_jobs SET tries = tries + 1, error = ?, ${free}, again_at = ?, status = CASE WHEN tries + 1 >= ? THEN 'failed' ELSE 'queued' END WHERE id = ? AND user_id = ? AND status = 'claimed'`)
          .bind(why, now + AGAIN_MS[Math.min(AGAIN_MS.length - 1, j.tries)], MAX_TRIES, id, userId)
          .run();
  return (r.meta?.changes ?? 0) > 0;
}

/** Why one didn't come, as a person would say it. What the program sent back is written for programmers, with links to its manual. */
const PLAIN: ReadonlyArray<readonly [RegExp, string]> = [
  [/only works when logged-in|account credentials|login required/i, "That site only gives it to somebody signed in. Another copy of it is needed"],
  [/unsupported url/i, "There is no video at that link"],
  [ASKED_TO_STOP, "YouTube asked your computer to slow down"],
  [/confirm your age|age.restricted|inappropriate for some users/i, "YouTube shows this video only to people signed in who are old enough"],
  [/private video|video is private/i, "The video is private"],
  [/members.only|join this channel|available to this channel's members/i, "The video is for the channel’s paying members"],
  [/in your country|geo.?restrict|not available from your location/i, "The video can’t be watched from your country"],
  [/video unavailable|has been removed|been terminated|no longer available|does not exist/i, "The video isn’t there any more"],
  [/ffmpeg exited|timed out|connection|getaddrinfo|failed to resolve|remote end closed|10054|incompleteread|unable to connect/i, "The connection dropped while it was downloading"],
  [/requested format is not available|no video formats/i, "YouTube offered no video it could download"],
];
export function whyOf(error: string | null | undefined): string {
  const e = (error ?? "").replace(/^Waiting: /, "").trim();
  if (!e) return "it gave no reason";
  const plain = PLAIN.find(([re]) => re.test(e));
  return plain ? plain[1] : e.replace(/^ERROR:\s*/i, "").replace(/^\[[\w:+-]+\]\s*(?:[\w-]+:\s*)?/, "").replace(/\s*(?:Also see|See|Use --|Confirm you are on)\s.*$/, "").replace(/\s*https?:\/\/\S+/g, "").replace(/[.\s]+$/, "") || "it gave no reason";
}

// ── what the pages say ──────────────────────────────────────────────────

export interface FetcherStatus {
  /** A key has been made and not taken away. */
  on: boolean;
  tail: string | null;
  seenAt: number | null;
  version: string | null;
  /** YouTube is being left alone until then, and why. */
  rest?: Rest | null;
  /** What its pace is worked out from (src/home-pace.ts). */
  pace?: PaceRow | null;
  /** It is the one program for both sites (src/home-one.ts), and whether the two older ones are turned off. */
  one?: { alone: boolean } | null;
  /** It went quiet with a clip in hand. */
  partway?: boolean;
  waiting: number;
  done: number;
  failed: number;
  recent: Array<Pick<FetchJob, "project_id" | "section" | "block" | "url" | "status" | "error" | "created_at" | "title" | "channel">>;
}

export async function fetcherStatus(db: D1Database, userId: string, now = Date.now()): Promise<FetcherStatus> {
  const a = await db.prepare("SELECT tail, seen_at, version, pause_until, asked, told, trouble, one_alone FROM home_fetchers WHERE user_id = ?").bind(userId).first<{ tail: string; seen_at: number | null; version: string | null; one_alone: number } & PaceRow>();
  const { results: counts } = await db
    .prepare("SELECT status, COUNT(*) AS n FROM home_fetch_jobs WHERE user_id = ? AND created_at >= ? GROUP BY status")
    .bind(userId, now - 7 * 86_400_000)
    .all<{ status: string; n: number }>();
  const n = (s: string) => (counts ?? []).filter((c) => c.status === s).reduce((t, c) => t + c.n, 0);
  const { results: recent } = await db
    .prepare("SELECT project_id, section, block, url, status, error, created_at, title, channel FROM home_fetch_jobs WHERE user_id = ? AND status != 'dropped' AND project_id IN (SELECT id FROM v2_projects WHERE deleted_at IS NULL) ORDER BY created_at DESC LIMIT 8")
    .bind(userId)
    .all<FetcherStatus["recent"][number]>();
  return { on: !!a, tail: a?.tail ?? null, seenAt: a?.seen_at ?? null, version: a?.version ?? null, one: a?.version?.startsWith("one-") ? { alone: Boolean(a.one_alone) } : null, rest: restShown(a, now), pace: a, partway: n("claimed") > 0 && !online(a?.seen_at ?? null, now), waiting: n("queued") + n("claimed"), done: n("done"), failed: n("failed"), recent: recent ?? [] };
}

export const online = (seenAt: number | null, now = Date.now()): boolean => seenAt !== null && now - seenAt < ONLINE_MS;

/** "2 minutes ago". */
export function agoWords(at: number | null, now = Date.now()): string {
  if (at === null) return "never";
  const m = Math.round((now - at) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? "" : "s"} ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Quiet for this long, the program has most likely stopped, whatever the computer is doing. */
export const STOPPED_MS = 2 * 3_600_000;
/**
 * Who is being waited for, and what starts it again when it has been quiet too
 * long. It starts with Windows (src/home-fetch-agent.ts), so signing in again
 * is what starts it. Gone quiet with a clip in hand (`partway`) is a program
 * that was stopped, or a computer that went to sleep: said straight away.
 */
export const waitingSays = (seenAt: number | null, now = Date.now(), partway = false): string =>
  seenAt === null
    ? "Waiting for your computer, which hasn’t checked in yet."
    : partway
      ? `The downloader stopped partway through a clip, and was last heard from ${agoWords(seenAt, now)}. If your computer is asleep, it carries on when it wakes. If it’s on, sign out of Windows and back in to start it.`
      : `Waiting for your computer, which last checked in ${agoWords(seenAt, now)}.${now - seenAt > STOPPED_MS ? " If it’s on, the downloader on it has stopped: sign out of Windows and back in to start it." : ""}`;

/** The same for a connected chat, which has to tell the person and can carry on without it. */
export const awaySays = (seenAt: number | null, now = Date.now(), partway = false): string =>
  `${seenAt === null ? "Their computer has never checked in" : partway ? `Their downloader stopped partway through a clip and was last heard from ${agoWords(seenAt, now)}` : `Their computer last checked in ${agoWords(seenAt, now)}`}, so ${partway ? "the computer is asleep, or the program on it has stopped: if it is on, signing out of Windows and back in starts it" : "it is off, asleep or offline"}. This waits for it and carries on by itself when it is back. Tell the person now, and go on with what doesn't need it: the script, the drawings, and the clips that are here already.`;
/** The computer is on and YouTube has asked it to wait, for a connected chat. */
export const awayOr = (st: Pick<FetcherStatus, "seenAt" | "rest" | "partway">, now = Date.now()): string =>
  !online(st.seenAt, now) ? awaySays(st.seenAt, now, st.partway) : st.rest ? `${restSays(st.rest, now).replace("your computer", "their computer").replace("Your computer", "Their computer")} Tell the person, and go on with what doesn't need it.` : "";

/** What a shot's page says of its fetch, in a sentence, or null when there is none. */
export function shotSays(j: FetchJob | null, seenAt: number | null, now = Date.now()): { line: string; failed: boolean } | null {
  if (!j) return null;
  if (j.status === "done" || j.status === "dropped") return null;
  /* Ours to bring in, from an open library (src/open-fetch.ts): their computer has nothing to do with it. */
  if (j.ours === 1) return j.status === "failed" ? { line: `This couldn't be brought in: ${whyOf(j.error)}`, failed: true } : { line: j.tries ? `${j.error ?? "It didn't come"}. It is asked again in a few minutes.` : "This is coming in now, in a minute or so.", failed: false };
  if (j.status === "failed") return { line: `Your computer couldn't get this: ${whyOf(j.error)}`, failed: true };
  if (j.status === "claimed") return { line: "Your computer is getting this now.", failed: false };
  if (j.not_before && j.not_before > now) return { line: `Waiting until it's out: ${(j.error || "").replace(/^Waiting: /, "")}`, failed: false };
  if (!online(seenAt, now)) return { line: waitingSays(seenAt, now), failed: false };
  return { line: j.tries ? `Your computer will try again (${j.tries} of ${MAX_TRIES} tries so far): ${whyOf(j.error)}` : "Your computer will get this in the next minute.", failed: false };
}
