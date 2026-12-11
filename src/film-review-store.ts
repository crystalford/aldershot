/**
 * Where a film's read-through is kept (src/film-review.ts). One row each
 * time a line is said to be read, or taken back, with the words that were
 * on the page; the newest row for a line is how it stands. Nothing is
 * rewritten and nothing deleted (invariant 6).
 */

import { ulid } from "./id.ts";
import { claimsOf } from "./film-claims.ts";
import type { BlockRef } from "./film-needs.ts";
import { reviewQueue, unreadNames } from "./film-review.ts";
import type { FilmNow } from "./film-store.ts";

/** A line is never longer than a script; this only stops a forged form filling the table. */
export const READ_MAX = 4000;

/**
 * What was last read of each line, by "section:shot". A line taken back is absent.
 * Two marks in one millisecond stand in the order they were written (rowid): an id is random within a millisecond.
 */
export async function readsOf(db: D1Database, projectId: string): Promise<Map<string, string>> {
  const { results } = await db.prepare("SELECT section, i, said, read FROM film_reads WHERE project_id = ? ORDER BY created_at, rowid").bind(projectId).all<{ section: string; i: number; said: string; read: number }>();
  const out = new Map<string, string>();
  for (const r of results ?? []) {
    if (r.read === 1) out.set(`${r.section}:${r.i}`, r.said);
    else out.delete(`${r.section}:${r.i}`);
  }
  return out;
}

/** The person read these words of this line, or takes that back. */
export async function markRead(db: D1Database, projectId: string, ref: BlockRef, said: string, read: boolean, now = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO film_reads (id, project_id, section, i, said, read, created_at) VALUES (?,?,?,?,?,?,?)").bind(ulid(), projectId, ref.section, ref.i, said.slice(0, READ_MAX), read ? 1 : 0, now).run();
}

/**
 * How many lines hold this film back: 0 unless "read every line that names
 * someone" is on (src/film-wide.ts), and then the ones still to read. Asked
 * by everything that sends a film out: the render, the package, the weekly copy.
 */
export async function heldBy(db: D1Database, projectId: string, now: Pick<FilmNow, "film" | "rules" | "wide">): Promise<number> {
  if (!now.wide.read) return 0;
  return unreadNames(reviewQueue(now.film, now.wide.facts ? claimsOf(now.film, now.rules) : [], now.rules, await readsOf(db, projectId)));
}
