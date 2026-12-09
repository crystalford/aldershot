/**
 * KEEP OR SKIP, REMEMBERED. On the Shorts lens a person goes down the
 * shortlist deciding which lines to post; "Skip it" used to change the card
 * in the browser and nothing else, so a reload, or coming back tomorrow, put
 * every skipped line back as if nobody had looked.
 *
 * A skip is a decision about the shortlist, not about the cut: the line is
 * still in the cut and still in the list, marked skipped, last, and out of
 * the count of what there is to post. Taking it back flips the flag; the row
 * stays (invariant 6).
 *
 * Keyed by the line's block id within a cut. A line that leaves the cut and
 * comes back under the same id is still skipped, which is what someone who
 * skipped it would expect.
 */

/** The lines of a cut that are skipped as shorts. */
export async function shortSkips(db: D1Database, projectId: string): Promise<Set<string>> {
  const { results } = await db.prepare("SELECT block_id FROM short_skips WHERE project_id = ? AND skipped = 1").bind(projectId).all<{ block_id: string }>();
  return new Set(results.map((r) => r.block_id));
}

/** Skip a line as a short, or take the skip back. */
export async function setShortSkip(db: D1Database, projectId: string, blockId: string, skipped: boolean, now = Date.now()): Promise<void> {
  await db
    .prepare(
      `INSERT INTO short_skips (project_id, block_id, skipped, at) VALUES (?, ?, ?, ?)
       ON CONFLICT(project_id, block_id) DO UPDATE SET skipped = excluded.skipped, at = excluded.at`,
    )
    .bind(projectId, blockId, skipped ? 1 : 0, now)
    .run();
}
