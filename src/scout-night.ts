/**
 * THE NIGHT SHIFT: a cut's search, run again every night, and what it found
 * said in the morning (12-DEFERRED.md, "Standing queries and the night
 * shift").
 *
 * Switched on per cut from its Scout board. Once a night, in the hourly sweep
 * that falls at NIGHT_HOUR_UTC (src/index.ts, `scheduled`), each cut that is
 * watched and has a sentence gets a run of its own — trigger "standing" — at
 * most NIGHT_PER_USER cuts a person a night, the ones that waited longest
 * first. A run only finds and links (invariant 9), and each adapter's own
 * daily budget still holds (src/scout-adapters.ts, QuotaLedger).
 *
 * THE MORNING. The board opens with what last night's look found that no
 * earlier run of this cut had: a source it hadn't seen. "Nothing new" is an
 * answer and is said, not left to the reader to infer from an unchanged
 * board. A night run that found nothing doesn't take the board over: the
 * board keeps showing the last run that found something (`boardRunId`).
 */

/** The hour, in UTC, the night's looks start: three or four in the morning in the east of North America. */
export const NIGHT_HOUR_UTC = 8;
/** The most cuts one person's night looks at. */
export const NIGHT_PER_USER = 3;
/** A cut looked at less than this long ago waits for the next night. */
export const NIGHT_GAP_MS = 20 * 3600_000;

/* The table is scout_watch, in src/schema.ts: one row a cut, whether it is watched, since when, and its last look. */

export async function watching(db: D1Database, projectId: string): Promise<boolean> {
  const r = await db.prepare("SELECT on_ FROM scout_watch WHERE project_id = ?").bind(projectId).first<{ on_: number }>();
  return !!r?.on_;
}

export async function setWatch(db: D1Database, userId: string, projectId: string, on: boolean, now = Date.now()): Promise<void> {
  await db
    .prepare(
      `INSERT INTO scout_watch (project_id, user_id, on_, since) VALUES (?, ?, ?, ?)
       ON CONFLICT(project_id) DO UPDATE SET on_ = excluded.on_, since = CASE WHEN excluded.on_ = 1 AND scout_watch.on_ = 0 THEN excluded.since ELSE scout_watch.since END`,
    )
    .bind(projectId, userId, on ? 1 : 0, now)
    .run();
}

export interface NightLook {
  userId: string;
  projectId: string;
  brief: string;
}

/** Tonight's looks: watched cuts with a sentence, not looked at in the last twenty hours, a few a person, longest waiting first. */
export async function tonight(db: D1Database, now = Date.now()): Promise<NightLook[]> {
  const { results } = await db
    .prepare(
      `SELECT w.user_id AS user_id, w.project_id AS project_id, p.brief AS brief
         FROM scout_watch w JOIN v2_projects p ON p.id = w.project_id AND p.user_id = w.user_id
        WHERE w.on_ = 1 AND p.deleted_at IS NULL AND p.archived_at IS NULL
          AND p.brief IS NOT NULL AND TRIM(p.brief) != ''
          AND (w.last_at IS NULL OR w.last_at < ?)
        ORDER BY COALESCE(w.last_at, 0), w.since`,
    )
    .bind(now - NIGHT_GAP_MS)
    .all<{ user_id: string; project_id: string; brief: string }>();
  const per = new Map<string, number>();
  const out: NightLook[] = [];
  for (const r of results ?? []) {
    const n = per.get(r.user_id) ?? 0;
    if (n >= NIGHT_PER_USER) continue;
    per.set(r.user_id, n + 1);
    out.push({ userId: r.user_id, projectId: r.project_id, brief: r.brief.trim() });
  }
  return out;
}

export async function markLooked(db: D1Database, projectId: string, runId: string, now = Date.now()): Promise<void> {
  await db.prepare("UPDATE scout_watch SET last_at = ?, last_run_id = ? WHERE project_id = ?").bind(now, runId, projectId).run();
}

/**
 * The run the board shows: the newest, unless it is a night's look that has
 * found nothing (yet, or at all) — then the newest before it. A night that
 * found nothing new must not empty a board that had finds on it.
 */
export async function boardRunId(db: D1Database, projectId: string): Promise<string | null> {
  const r = await db
    .prepare(
      `SELECT r.id AS id FROM scout_runs r
        WHERE r.project_id = ?
          AND NOT (r.trigger = 'standing' AND NOT EXISTS (SELECT 1 FROM scout_ledger l WHERE l.run_id = r.id))
        ORDER BY r.created_at DESC LIMIT 1`,
    )
    .bind(projectId)
    .first<{ id: string }>();
  return r?.id ?? null;
}

export interface Morning {
  /** When the look started. */
  at: number;
  /** Still running. */
  looking: boolean;
  /** Sources it found that no earlier run of this cut had. */
  fresh: number;
}

/** What the newest night's look found that earlier runs of this cut had not, or null when there has been none. */
export async function morning(db: D1Database, projectId: string): Promise<Morning | null> {
  const run = await db
    .prepare("SELECT id, created_at, finished_at FROM scout_runs WHERE project_id = ? AND trigger = 'standing' ORDER BY created_at DESC LIMIT 1")
    .bind(projectId)
    .first<{ id: string; created_at: number; finished_at: number | null }>();
  if (!run) return null;
  const r = await db
    .prepare(
      `SELECT COUNT(DISTINCT s.adapter || ':' || s.external_id) AS n
         FROM scout_ledger l JOIN scout_sources s ON s.id = l.source_id
        WHERE l.run_id = ?
          AND NOT EXISTS (
            SELECT 1 FROM scout_sources o JOIN scout_runs ro ON ro.id = o.run_id
             WHERE ro.project_id = ? AND ro.created_at < ? AND o.adapter = s.adapter AND o.external_id = s.external_id)`,
    )
    .bind(run.id, projectId, run.created_at)
    .first<{ n: number }>();
  return { at: Number(run.created_at), looking: run.finished_at === null, fresh: Number(r?.n ?? 0) };
}

const DAY = 24 * 3600_000;
const dayOf = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** The board's morning line. */
export function morningSays(m: Morning | null, now = Date.now()): string | null {
  if (!m) return null;
  if (m.looking) return "Scout is looking again now, as he does every night. What he finds will be here.";
  const when = now - m.at < DAY ? "Last night" : `On ${dayOf(m.at)}`;
  if (!m.fresh) return `${when} Scout looked again and found nothing new.`;
  return `${when} Scout looked again and found ${m.fresh === 1 ? "one source" : `${m.fresh} sources`} he hadn't seen before. ${m.fresh === 1 ? "It's" : "They're"} below.`;
}

/** The switch on the board, and what it does. */
export const NIGHT_ON = "Look again every night";
export const NIGHT_OFF = "Stop looking every night";
export const NIGHT_SAYS = "Scout runs this cut's sentence again each night and says here in the morning what's new.";
export const NIGHT_SAYS_FILM = "Scout looks again each night for the shots still waiting for a find, and says here in the morning what's new.";
