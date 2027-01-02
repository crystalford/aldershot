/**
 * YOU, IN THE CORNER OF YOUR SCREEN (decision 273).
 *
 * WHY. Somebody showing how a thing works wants to be seen doing it, and a
 * screen recorded here had only their voice. The corner was there already, for
 * a line filmed by itself (src/film-takes.ts, TAKE_LAYOUTS).
 *
 * TWO FILES, NOT ONE PICTURE. The camera is recorded beside the screen and
 * kept as a file of its own, tied to it. Drawn into the screen as it was
 * recorded, it could never be moved, made larger or taken off, and the zoom
 * (src/screen-zoom.ts) would go in on somebody's moving face. Each shot says
 * how the person is in it, and that can be changed for ever after.
 *
 * IT ISN'T A VIDEO ON FOOTAGE. It is part of the screen it was filmed with: it
 * isn't listed, isn't read (the words are the screen's), and goes to the trash
 * and comes back when the screen does.
 */

import type { Source } from "./sources.ts";

/** What a camera recorded beside a screen is marked as (`sources.recorded`). */
export const BESIDE = "beside";
/** The most one can have started after the other. Longer than this and they weren't one recording. */
const LATE_MOST_MS = 10_000;

/** The camera file there is for a clip's screen, as a film keeps it: where it is, how long after the screen it began, and how long it is. */
export interface MeFile { key: string; late: number; dur: number | null }
/** As the query gives it: only once its copy is made, since a browser's own file can't be gone into at a time. */
export const ME_SQL = "(SELECT json_object('key', m.proxy_r2_key, 'late', s.me_late, 'dur', m.duration_s) FROM sources s JOIN sources m ON m.id = s.me_id WHERE s.id = c.source_id AND m.proxy_r2_key IS NOT NULL)";
export function readMe(raw: string | null | undefined): MeFile | undefined {
  try {
    const o = JSON.parse(raw ?? "null") as MeFile | null;
    return o && typeof o.key === "string" && o.key ? { key: o.key, late: Number(o.late) || 0, dur: Number(o.dur) > 0 ? Number(o.dur) : null } : undefined;
  } catch { return undefined; }
}

/** The camera tied to the screen it was filmed with. False where it isn't theirs, isn't one, or is another screen's. */
export async function tieMe(db: D1Database, userId: string, screenId: string, meId: string, lateMs: number): Promise<boolean> {
  const late = Number.isFinite(lateMs) ? Math.round(Math.max(-LATE_MOST_MS, Math.min(LATE_MOST_MS, lateMs))) : 0;
  const r = await db.prepare("UPDATE sources SET me_id = ?1, me_late = ?2 WHERE id = ?3 AND user_id = ?4 AND recorded = 'screen' AND EXISTS (SELECT 1 FROM sources WHERE id = ?1 AND user_id = ?4 AND recorded = 'beside' AND deleted_at IS NULL) AND NOT EXISTS (SELECT 1 FROM sources WHERE me_id = ?1 AND id <> ?3)").bind(meId, late, screenId, userId).run();
  return Number(r.meta?.changes ?? 0) > 0;
}
/** The camera tied to a screen, for its copy to be made again if it never came. */
export const meOf = (db: D1Database, userId: string, screenId: string): Promise<Source | null> => db.prepare("SELECT m.* FROM sources s JOIN sources m ON m.id = s.me_id WHERE s.id = ? AND s.user_id = ? AND m.user_id = s.user_id AND m.deleted_at IS NULL").bind(screenId, userId).first<Source>();
/** A camera file goes where its screen goes; and one whose screen never came, because the page was closed between the two, goes after a day. */
export async function followScreens(db: D1Database, userId: string, now = Date.now()): Promise<void> {
  await db.batch([
    db.prepare("UPDATE sources SET deleted_at = (SELECT s.deleted_at FROM sources s WHERE s.me_id = sources.id) WHERE user_id = ? AND recorded = 'beside' AND EXISTS (SELECT 1 FROM sources s WHERE s.me_id = sources.id AND s.deleted_at IS NOT sources.deleted_at)").bind(userId),
    db.prepare("UPDATE sources SET deleted_at = ? WHERE user_id = ? AND recorded = 'beside' AND deleted_at IS NULL AND created_at < ? AND NOT EXISTS (SELECT 1 FROM sources s WHERE s.me_id = sources.id)").bind(now, userId, now - 86_400_000),
  ]);
}

/** How the person is in a shot of their screen. In the corner unless it says. */
export type MeIs = "full" | "off";
/** As a script says each. */
export const ME_SAID: Record<MeIs, string> = { full: "just me", off: "without me" };
