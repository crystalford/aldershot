/**
 * PODCASTS AS A SOURCE YOU ADD.
 *
 * The canvas's Add footage (Editor.dc.html): "A podcast — A show's feed —
 * every episode becomes searchable by what was said. Lands under
 * Highlights → External." And 12-DEFERRED's fifth direct integration:
 * "Podcast RSS — public audio by design; transcribe where no transcript
 * ships (~$0.03/hr); short excerpts with credit."
 *
 * WHAT IT READS. The feed (src/scout-podcast.ts parses it) and, for its
 * newest EPISODES_READ episodes, the transcript the publisher ships beside
 * the audio (`<podcast:transcript>`, VTT or SRT). Those words, at their
 * times, become lines the person can search under Highlights → External. An
 * episode with no transcript is counted and said, not transcribed: that
 * costs money per hour of audio, and nothing here has asked to spend it.
 *
 * WHAT IT DOESN'T DO. Download the audio. A line links to the episode's
 * audio at its second; attached to a cut, it becomes one of Scout's finds —
 * a verified moment with its credit (adoptLines) — and rides in as a ghost,
 * as anything found outside your footage does.
 */

import { parseFeed, feedUrlOf, type Episode } from "./scout-podcast.ts";
import { text as tagText } from "./xml.ts";
import { parseVtt, type Cue } from "./vtt.ts";
import { ulid } from "./id.ts";
import { traceRun } from "./scout-trace.ts";

/** The newest episodes read when a feed is added. */
export const EPISODES_READ = 5;
/** A line is a sentence, or this long at most. */
export const LINE_MAX_S = 15;
/** A transcript bigger than this is not a transcript. */
const TRANSCRIPT_MAX = 3_000_000;
const FETCH_MS = 10_000;

/**
 * Cues into lines a person would quote: up to the end of a sentence, or
 * LINE_MAX_S, whichever comes first. A cue is usually half a sentence, and a
 * half sentence is not a moment.
 */
export function linesOf(cues: Cue[]): Array<{ startS: number; endS: number; text: string }> {
  const out: Array<{ startS: number; endS: number; text: string }> = [];
  let cur: { startMs: number; endMs: number; words: string[] } | null = null;
  const close = () => {
    if (cur && cur.words.length) out.push({ startS: cur.startMs / 1000, endS: cur.endMs / 1000, text: cur.words.join(" ") });
    cur = null;
  };
  for (const c of cues) {
    if (cur && c.startMs - cur.startMs > LINE_MAX_S * 1000) close();
    if (!cur) cur = { startMs: c.startMs, endMs: c.endMs, words: [] };
    cur.words.push(c.text);
    cur.endMs = c.endMs;
    if (/[.?!]["”’)]?$/.test(c.text)) close();
  }
  close();
  return out;
}

export interface Added {
  feedId: string;
  title: string;
  /** Episodes read, and lines they made. */
  read: number;
  lines: number;
  /** Of the newest, how many publish no transcript. */
  noTranscript: number;
}

export type AddProblem = "link" | "unreachable" | "not-a-feed";
export const ADD_SAYS: Record<AddProblem, string> = {
  link: "That isn’t a link. Paste the show’s feed — the address that ends in .xml or /rss, usually.",
  unreachable: "That feed didn’t answer. Check the address, or try again in a minute.",
  "not-a-feed": "That address answered, but not with a podcast feed. Paste the show’s RSS feed.",
};

/** What adding a feed did, said once. */
export function addedSays(a: Added): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (!a.read) {
    return `Added “${a.title}”. None of its newest episodes publish a transcript, so there is nothing to search yet.`;
  }
  return (
    `Added “${a.title}” — ${n(a.read, "episode", "episodes")} read, searchable by what was said. They’re under Highlights → External.` +
    (a.noTranscript === 1
      ? " 1 episode publishes no transcript and wasn’t read."
      : a.noTranscript
      ? ` ${a.noTranscript} episodes publish no transcript and weren’t read.`
      : "")
  );
}

/**
 * Reads a feed and its newest episodes' transcripts, and keeps the lines.
 * Added twice, it is read again: new episodes are added, ones already read
 * are left as they are.
 */
export async function addFeed(
  db: D1Database,
  userId: string,
  raw: string,
  get: typeof fetch = fetch,
  now = Date.now(),
): Promise<Added | { problem: AddProblem }> {
  const url = feedUrlOf(raw);
  if (!url) return { problem: "link" };
  let xml: string;
  try {
    const res = await get(url, { signal: AbortSignal.timeout(FETCH_MS) });
    if (!res.ok) return { problem: "unreachable" };
    xml = await res.text();
  } catch {
    return { problem: "unreachable" };
  }
  const episodes = parseFeed(xml, url);
  if (!episodes.length) return { problem: "not-a-feed" };
  const title = tagText(xml, "title") || episodes[0].channel || url;

  await db
    .prepare("INSERT INTO podcast_feeds (id, user_id, feed_url, title, added_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, feed_url) DO UPDATE SET title = excluded.title")
    .bind(ulid(now), userId, url, title, now)
    .run();
  const feed = (await db.prepare("SELECT id FROM podcast_feeds WHERE user_id = ? AND feed_url = ?").bind(userId, url).first<{ id: string }>())!;

  const newest = [...episodes].sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0)).slice(0, EPISODES_READ);
  let read = 0;
  let lines = 0;
  let noTranscript = 0;
  for (const e of newest) {
    if (!e.transcriptUrl) {
      noTranscript += 1;
      continue;
    }
    const had = await db.prepare("SELECT id FROM podcast_episodes WHERE feed_id = ? AND guid = ?").bind(feed.id, e.externalId).first<{ id: string }>();
    if (had) {
      read += 1;
      continue;
    }
    const got = await transcriptLines(e, get);
    if (!got.length) continue;
    const episodeId = ulid(now);
    await db.batch([
      db
        .prepare(
          "INSERT INTO podcast_episodes (id, feed_id, user_id, guid, title, channel, page_url, audio_url, transcript_url, published_at, duration_s, read_at) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(episodeId, feed.id, userId, e.externalId, e.title, e.channel ?? title, e.url, e.audioUrl ?? null, e.transcriptUrl, e.publishedAt ?? null, e.durationS ?? null, now),
      ...got.map((l, i) =>
        db
          .prepare("INSERT INTO podcast_lines (id, episode_id, user_id, t_start_s, t_end_s, text) VALUES (?, ?, ?, ?, ?, ?)")
          .bind(`${episodeId}-${i}`, episodeId, userId, l.startS, l.endS, l.text),
      ),
    ]);
    read += 1;
    lines += got.length;
  }
  await db.prepare("UPDATE podcast_feeds SET read_at = ?, skipped = ? WHERE id = ?").bind(now, noTranscript, feed.id).run();
  return { feedId: feed.id, title, read, lines, noTranscript };
}

async function transcriptLines(e: Episode, get: typeof fetch) {
  try {
    const res = await get(e.transcriptUrl!, { signal: AbortSignal.timeout(FETCH_MS) });
    if (!res.ok) return [];
    const text = await res.text();
    if (text.length > TRANSCRIPT_MAX) return [];
    return linesOf(parseVtt(text));
  } catch {
    return [];
  }
}

/** A line, shaped as an outside moment. Its id is `pod-` and the line's own. */
export interface PodcastLine {
  id: string;
  quote: string;
  title: string;
  /** The audio at the line's second, where the feed gives the audio; the episode's page otherwise. */
  url: string;
  tStartS: number;
}

export const POD = "pod-";

/** Lines with every word asked for, the newest episodes first. */
export async function searchLines(db: D1Database, userId: string, terms: string[], limit = 20): Promise<PodcastLine[]> {
  const words = terms.map((t) => t.toLowerCase()).filter((t) => t.length > 1).slice(0, 8);
  if (!words.length) return [];
  const { results } = await db
    .prepare(
      "SELECT l.id, l.text, l.t_start_s, e.title, e.audio_url, e.page_url FROM podcast_lines l JOIN podcast_episodes e ON e.id = l.episode_id " +
        `WHERE l.user_id = ? ${words.map(() => "AND LOWER(l.text) LIKE ?").join(" ")} ORDER BY e.published_at DESC, l.t_start_s LIMIT ?`,
    )
    .bind(userId, ...words.map((w) => `%${w.replace(/[%_]/g, "")}%`), limit)
    .all<{ id: string; text: string; t_start_s: number; title: string; audio_url: string | null; page_url: string }>();
  return (results ?? []).map((r) => ({
    id: `${POD}${r.id}`,
    quote: r.text,
    title: r.title,
    url: r.audio_url ? `${r.audio_url}#t=${Math.floor(r.t_start_s)}` : r.page_url,
    tStartS: Number(r.t_start_s),
  }));
}

/** The person's shows, newest first, with how much of each was read. */
export interface FeedRow {
  id: string;
  title: string;
  episodes: number;
  lines: number;
  skipped: number;
}
export async function listFeeds(db: D1Database, userId: string): Promise<FeedRow[]> {
  const { results } = await db
    .prepare(
      "SELECT f.id, f.title, f.skipped, COUNT(DISTINCT e.id) AS episodes, COUNT(l.id) AS lines FROM podcast_feeds f " +
        "LEFT JOIN podcast_episodes e ON e.feed_id = f.id LEFT JOIN podcast_lines l ON l.episode_id = e.id " +
        "WHERE f.user_id = ? GROUP BY f.id ORDER BY f.added_at DESC",
    )
    .bind(userId)
    .all<{ id: string; title: string; skipped: number; episodes: number; lines: number }>();
  return (results ?? []).map((r) => ({ id: r.id, title: r.title, episodes: Number(r.episodes), lines: Number(r.lines), skipped: Number(r.skipped) }));
}

/**
 * Attaching lines to a cut: each becomes one of Scout's verified finds on it,
 * so it is a ghost, carries its credit (written by src/scout-trace.ts) and
 * shows on the board, as any find does. Returns the ledger ids. Only the
 * person's own lines; any other id is not there.
 *
 * VERIFIED, because the words are the publisher's own transcript at those
 * times — the thing the verifier checks a quote against. Nothing was
 * paraphrased on the way.
 */
export async function adoptLines(db: D1Database, userId: string, projectId: string, ids: string[], now = Date.now()): Promise<string[]> {
  const lineIds = ids.filter((x) => x.startsWith(POD)).map((x) => x.slice(POD.length)).slice(0, 50);
  if (!lineIds.length) return [];
  const { results } = await db
    .prepare(
      "SELECT l.id, l.text, l.t_start_s, l.t_end_s, e.id AS episode_id, e.guid, e.title, e.channel, e.page_url, e.audio_url, e.transcript_url, e.published_at, e.duration_s " +
        `FROM podcast_lines l JOIN podcast_episodes e ON e.id = l.episode_id WHERE l.user_id = ? AND l.id IN (${lineIds.map(() => "?").join(",")})`,
    )
    .bind(userId, ...lineIds)
    .all<Record<string, unknown>>();
  if (!results?.length) return [];

  /* One run a cut for what was brought in from podcasts, made the first time. */
  let run = await db.prepare("SELECT id FROM scout_runs WHERE project_id = ? AND trigger = 'podcast'").bind(projectId).first<{ id: string }>();
  if (!run) {
    run = { id: ulid(now) };
    await db
      .prepare("INSERT INTO scout_runs (id, project_id, trigger, status, created_at, finished_at) VALUES (?, ?, 'podcast', 'done', ?, ?)")
      .bind(run.id, projectId, now, now)
      .run();
  }

  const out: string[] = [];
  for (const r of results) {
    await db
      .prepare(
        "INSERT OR IGNORE INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, published_at, duration_s, kind, transcript, transcript_url, scanned, fetched_at) " +
          "VALUES (?, ?, 'podcast', ?, ?, ?, ?, ?, ?, 'podcast', 'native', ?, 1, ?)",
      )
      .bind(ulid(now), run.id, r.guid, r.page_url, r.title, r.channel, r.published_at, r.duration_s, r.transcript_url, now)
      .run();
    const source = (await db
      .prepare("SELECT id FROM scout_sources WHERE run_id = ? AND adapter = 'podcast' AND external_id = ?")
      .bind(run.id, r.guid)
      .first<{ id: string }>())!;
    const ledgerId = `${run.id}-${String(r.id)}`;
    const text = String(r.text);
    await db
      .prepare(
        "INSERT OR IGNORE INTO scout_ledger (id, run_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, match_score, verified_at, created_at) " +
          "VALUES (?, ?, 'subject', ?, ?, ?, '{}', ?, ?, 'verified', 1, ?, ?)",
      )
      .bind(ledgerId, run.id, source.id, text, text.toLowerCase(), r.t_start_s, r.t_end_s, now, now)
      .run();
    out.push(ledgerId);
  }
  /* Their credits, and the shared index's pointers to where they were said. */
  await traceRun(db, run.id);
  return out;
}
