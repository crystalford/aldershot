/**
 * WHICH OF A PERSON'S VIDEOS SHARE SOUND — found when a video is read, kept
 * as rows, said on the Footage page.
 *
 * When a video's sound is kept (src/proxy.ts → `keepSound`), it is compared
 * with every other video of the same person's that has its sound
 * (src/same-sound.ts), and each shared stretch is a row: which two videos,
 * where in each, how long. Rows are measurements of the footage, like a
 * transcript; what a cut does about a copy is a rule's business and is not
 * decided here.
 *
 * A PAIR IS WRITTEN ONE WAY ROUND, the two videos in id order, so reading
 * a video again replaces what was known about it and never doubles it.
 *
 * WHAT IT COSTS. One small file fetched per other video, and a comparison
 * that takes about twenty thousandths of a second for two hour-long videos.
 * Nothing wakes a machine. It is capped at the 300 newest other videos,
 * which is where one run would start to press on how many fetches a single
 * job may make; a library past that needs an index of the fingerprints
 * instead of a walk through them, and doesn't have one (12-DEFERRED).
 *
 * Footage read before 4 Dec has no sound kept, so it matches nothing until
 * it is measured (`measureSound`, which nothing calls yet).
 */

import type { Env } from "./env.ts";
import { getSound } from "./sound.ts";
import { sameSound } from "./same-sound.ts";

/** How many other videos one read is compared with, newest first. */
export const SAME_SOUND_CAP = 300;

export interface Shared {
  /** The other video. */
  other: string;
  title: string;
  /** Where the shared sound starts in this video, and in the other, in seconds. */
  hereS: number;
  thereS: number;
  seconds: number;
}

/**
 * Compare one video with the rest of its owner's library and write what it
 * shares. Returns how many videos it was compared with and how many shared
 * stretches were found; a video with no sound kept is compared with nothing.
 */
export async function matchLibrary(env: Pick<Env, "DB" | "MEDIA">, sourceId: string, now = Date.now()): Promise<{ compared: number; found: number }> {
  const me = await env.DB.prepare("SELECT id, user_id, sound_r2_key FROM sources WHERE id = ? AND deleted_at IS NULL").bind(sourceId).first<{ id: string; user_id: string; sound_r2_key: string | null }>();
  const mine = me ? await getSound(env, me.sound_r2_key) : null;
  if (!me || !mine) return { compared: 0, found: 0 };
  const { results } = await env.DB
    .prepare("SELECT id, sound_r2_key FROM sources WHERE user_id = ? AND id != ? AND deleted_at IS NULL AND sound_r2_key IS NOT NULL ORDER BY created_at DESC, id LIMIT ?")
    .bind(me.user_id, me.id, SAME_SOUND_CAP)
    .all<{ id: string; sound_r2_key: string }>();
  const rows: Array<[string, string, number, number, number]> = [];
  let compared = 0;
  for (const o of results ?? []) {
    const theirs = await getSound(env, o.sound_r2_key);
    if (!theirs) continue;
    compared++;
    const first = me.id < o.id;
    for (const s of first ? sameSound(mine.print, theirs.print) : sameSound(theirs.print, mine.print)) {
      rows.push([first ? me.id : o.id, first ? o.id : me.id, Math.round(s.aS * 1000), Math.round(s.bS * 1000), Math.round(s.seconds * 1000)]);
    }
  }
  /* What was known about this video is replaced by what is true of it now. */
  await env.DB.prepare("DELETE FROM same_sound WHERE a_source = ? OR b_source = ?").bind(me.id, me.id).run();
  for (const r of rows) {
    await env.DB.prepare("INSERT OR REPLACE INTO same_sound (a_source, b_source, a_ms, b_ms, dur_ms, user_id, found_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(...r, me.user_id, now).run();
  }
  return { compared, found: rows.length };
}

/**
 * What each of a person's videos shares with their others: by video, the
 * longest shared stretch first. A video that has been deleted is not
 * something another video is said to share with.
 */
export async function sharedSound(db: D1Database, userId: string): Promise<Map<string, Shared[]>> {
  const { results } = await db
    .prepare(
      `SELECT s.a_source, s.b_source, s.a_ms, s.b_ms, s.dur_ms, a.title AS a_title, b.title AS b_title
         FROM same_sound s JOIN sources a ON a.id = s.a_source JOIN sources b ON b.id = s.b_source
        WHERE s.user_id = ? AND a.deleted_at IS NULL AND b.deleted_at IS NULL
        ORDER BY s.dur_ms DESC, s.a_source, s.b_source, s.a_ms`,
    )
    .bind(userId)
    .all<{ a_source: string; b_source: string; a_ms: number; b_ms: number; dur_ms: number; a_title: string; b_title: string }>();
  const out = new Map<string, Shared[]>();
  const put = (id: string, s: Shared) => out.set(id, [...(out.get(id) ?? []), s]);
  for (const r of results ?? []) {
    put(r.a_source, { other: r.b_source, title: r.b_title, hereS: r.a_ms / 1000, thereS: r.b_ms / 1000, seconds: r.dur_ms / 1000 });
    put(r.b_source, { other: r.a_source, title: r.a_title, hereS: r.b_ms / 1000, thereS: r.a_ms / 1000, seconds: r.dur_ms / 1000 });
  }
  return out;
}

/**
 * What a video's card says: the most of it that is in another video, which
 * video, where it starts there, and how many other videos share some of it
 * too. Null when it shares nothing.
 */
export function sharedCard(shared: Shared[] | undefined): { other: string; length: string; title: string; from: string; more: number } | null {
  if (!shared?.length) return null;
  const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;
  const top = shared[0];
  return { other: top.other, length: clock(top.seconds), title: top.title, from: clock(top.thereS), more: new Set(shared.map((s) => s.other)).size - 1 };
}
