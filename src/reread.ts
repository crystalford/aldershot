/**
 * READING A VIDEO AGAIN, WHEN THE FIRST READ WAS WRONG.
 *
 * Until now there was no such thing. `setTranscriptState` is only ever called
 * with `failed`, `running` or `pending`, so nothing in the product sets a
 * source back from `ready` — and `reReadRefusedBecause` answers "already
 * read" to every attempt. A bad transcription was permanent. Not hard to
 * recover from: impossible.
 *
 * THE GUARD WAS RIGHT AND TOO ABSOLUTE. Invariant 5 is that footage is read
 * and charged once, and that rule exists so nobody is billed twice for a
 * button they pressed twice. It is a reason to CONFIRM, not a reason to
 * refuse: "this will be read again and charged again" is a sentence somebody
 * can agree to, and "no" is not an answer to "the transcript is wrong".
 *
 * WHAT A RE-READ HAS TO DO ABOUT WHAT THE FIRST ONE MADE. The transcript
 * itself is easy — saveSegments already deletes a source's segments before
 * writing, so the words are replaced cleanly. The moments are the question,
 * and they split in two:
 *
 *   - Moments the READ made (src/moments.ts, origin "read", no score): these
 *     are machine-made spans carrying no human judgement, and they were cut
 *     out of words that turned out to be wrong. They go, and are re-derived.
 *
 *   - Moments a pass scored, or a person kept: somebody's work. Invariant 6 —
 *     nothing is deleted — so the rows stay. But their QUOTE came from the
 *     old read, and a hallucinated quote is the whole reason somebody is
 *     here, so the words are refreshed from the new transcript over the same
 *     range. The range is in milliseconds and milliseconds are absolute in
 *     the video, so it still points at the same footage.
 */

import { getSegments, type Source } from "./sources.ts";

export interface RereadReport {
  /** Read-made moments cleared, to be derived again from the new words. */
  cleared: number;
  /** Kept or scored moments whose quote was brought up to date. */
  refreshed: number;
}

/**
 * Put the library back in step with a transcript that has just been replaced.
 *
 * Call AFTER the new segments are saved and BEFORE fillLibrary, which then
 * lays the new spans down over the cleared ones.
 */
export async function afterReread(db: D1Database, src: Source): Promise<RereadReport> {
  const segments = await getSegments(db, src.id);
  const now = Date.now();

  /*
   * The read's own moments, soft-deleted rather than removed — invariant 6
   * holds even for rows nobody chose, and the bin is how a mistake here is
   * undone. Only the unscored ones: a score means a pass had an opinion
   * about this stretch, which makes it somebody's work rather than scaffolding.
   */
  const { meta } = await db
    .prepare(
      `UPDATE v2_clips SET deleted_at=?
        WHERE source_id=? AND user_id=? AND origin='read' AND score IS NULL AND deleted_at IS NULL`,
    )
    .bind(now, src.id, src.user_id)
    .run();
  const cleared = Number(meta?.changes ?? 0);

  /*
   * And the words under everything that survived.
   *
   * Rebuilt from the segments the same way groundClips does it — every
   * segment the range touches, joined — because the quote and the range have
   * to be the same thing. A moment whose new range covers no words at all is
   * left exactly as it was: the new read heard nothing there, and replacing a
   * sentence with an empty string would lose the only record of what the
   * moment was for.
   */
  const { results: survivors } = await db
    .prepare(
      `SELECT id, start_ms, end_ms, quote FROM v2_clips
        WHERE source_id=? AND user_id=? AND deleted_at IS NULL`,
    )
    .bind(src.id, src.user_id)
    .all<{ id: string; start_ms: number; end_ms: number; quote: string }>();

  const updates: Array<{ id: string; quote: string }> = [];
  for (const m of survivors ?? []) {
    const covered = segments.filter((s) => s.end_ms > m.start_ms && s.start_ms < m.end_ms);
    const quote = covered.map((s) => s.text.trim()).filter(Boolean).join(" ").trim();
    if (quote && quote !== m.quote) updates.push({ id: m.id, quote });
  }
  if (updates.length) {
    const up = db.prepare(`UPDATE v2_clips SET quote=? WHERE id=? AND user_id=?`);
    await db.batch(updates.map((u) => up.bind(u.quote, u.id, src.user_id)));
  }

  return { cleared, refreshed: updates.length };
}
