/**
 * A KEPT COPY OF THE FILM EACH WEEK.
 *
 * A film made over months is a film its maker stops rendering: there is
 * always one more shot to fill first. "The film so far" (src/film-render.ts,
 * filmRenders) lists every render there is, and it is only as good as how
 * often Render was pressed. With this switch on, the hourly sweep renders
 * the film once a week by itself, and the list fills in.
 *
 * OFF UNLESS TURNED ON, AND SMALL. An encoder run costs real money and this
 * codebase has already paid for a sweep that transcoded for an account
 * nobody was using (see the proxy backfill in src/index.ts). So:
 *   - a film is kept only when its maker switched this on for that film;
 *   - only when it has CHANGED since its last render — a rule, a clip, a
 *     take, a drawing or its music is newer than that render. A film nobody
 *     touched is not rendered again, however many weeks pass;
 *   - at most once in `KEEP_EVERY_MS`, counted from its last render of any
 *     kind, finished or not: one that failed isn't tried again every hour;
 *   - at most `KEEP_PER_SWEEP` films an hour, the longest-waiting first.
 * The switch is a row, moved with the person's say and never deleted.
 */

export const KEEP_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
export const KEEP_PER_SWEEP = 1;

/** Whether this film is kept each week. */
export async function keepsWeekly(db: D1Database, projectId: string): Promise<boolean> {
  const r = await db.prepare("SELECT keep FROM film_keep WHERE project_id = ?").bind(projectId).first<{ keep: number }>();
  return Boolean(r?.keep);
}

export async function setKeepWeekly(db: D1Database, projectId: string, on: boolean, now = Date.now()): Promise<void> {
  await db
    .prepare("INSERT INTO film_keep (project_id, keep, at) VALUES (?, ?, ?) ON CONFLICT(project_id) DO UPDATE SET keep = excluded.keep, at = excluded.at")
    .bind(projectId, on ? 1 : 0, now)
    .run();
}

/** The films due a kept copy now: switched on, not rendered in the last week, and changed since their last render. */
export async function filmsToKeep(db: D1Database, now = Date.now(), limit = KEEP_PER_SWEEP): Promise<Array<{ projectId: string; userId: string }>> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.user_id,
              COALESCE((SELECT MAX(r.created_at) FROM renders r WHERE r.project_id = p.id AND r.kind = 'film'), 0) AS last
         FROM film_keep k JOIN v2_projects p ON p.id = k.project_id
        WHERE k.keep = 1 AND p.deleted_at IS NULL
          AND EXISTS (SELECT 1 FROM film_plans f WHERE f.project_id = p.id)
        ORDER BY last ASC, p.id ASC LIMIT 50`,
    )
    .all<{ id: string; user_id: string; last: number }>();
  const out: Array<{ projectId: string; userId: string }> = [];
  for (const f of results ?? []) {
    if (out.length >= limit) break;
    const last = Number(f.last);
    if (last && now - last < KEEP_EVERY_MS) continue;
    if (last) {
      const c = await db
        .prepare(
          `SELECT MAX(t) AS t FROM (
             SELECT MAX(created_at) AS t FROM film_rules WHERE project_id = ?1
             UNION ALL SELECT MAX(created_at) FROM film_clips WHERE project_id = ?1
             UNION ALL SELECT MAX(created_at) FROM film_takes WHERE project_id = ?1
             UNION ALL SELECT MAX(created_at) FROM film_drawings WHERE project_id = ?1
             UNION ALL SELECT MAX(created_at) FROM film_music WHERE project_id = ?1
             UNION ALL SELECT updated_at FROM film_plans WHERE project_id = ?1)`,
        )
        .bind(f.id)
        .first<{ t: number | null }>();
      if (!(Number(c?.t ?? 0) > last)) continue;
    }
    out.push({ projectId: f.id, userId: f.user_id });
  }
  return out;
}
