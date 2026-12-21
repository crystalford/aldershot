/**
 * THE SHORTS DOOR, AFTER THE READ (src/door.ts).
 *
 * A video dropped in the room's box with nothing typed is marked on its
 * source (`door = 'shorts'`). When it has been read, a cut is opened from it
 * (src/begin.ts, as opening a video always is) and the mark becomes
 * `shorts:<project>`. The next time the video's page is opened (the room's
 * upload chip links there) it goes once to that cut's Shorts, at the best
 * ten, and the mark becomes `shown` so the video's own page is the video's
 * own page again after that.
 *
 * Nothing is rendered here: the shorts are ranked and waiting, and "Make
 * these" is the press that renders them (src/short-render.ts: on demand,
 * never automatic).
 */

/** How many the door opens on: the shorts lens's largest "best" count. */
export const DOOR_SHORTS = 10;

export const shortsHref = (projectId: string) => `/p/${projectId}/shorts?count=${DOOR_SHORTS}`;

/** Marks a source as come in through the shorts door. */
export async function markShortsDoor(db: D1Database, sourceId: string): Promise<void> {
  await db.prepare("UPDATE sources SET door = 'shorts' WHERE id = ?").bind(sourceId).run();
}

/** After a read: opens the cut a shorts-door video goes to, and remembers it. Nothing for any other video. */
export async function openShortsDoor(db: D1Database, sourceId: string, open: () => Promise<string | null>): Promise<string | null> {
  const row = await db.prepare("SELECT door FROM sources WHERE id = ?").bind(sourceId).first<{ door: string | null }>();
  if (row?.door !== "shorts") return null;
  const projectId = await open();
  if (!projectId) return null;
  await db.prepare("UPDATE sources SET door = ? WHERE id = ? AND door = 'shorts'").bind(`shorts:${projectId}`, sourceId).run();
  return projectId;
}

/** Where the video's page sends a shorts-door video, once, when it has been read and its cut is open. */
export async function shortsDoorOnce(db: D1Database, sourceId: string): Promise<string | null> {
  const row = await db.prepare("SELECT door, transcript_state FROM sources WHERE id = ?").bind(sourceId).first<{ door: string | null; transcript_state: string }>();
  const pid = row?.door?.startsWith("shorts:") ? row.door.slice("shorts:".length) : null;
  if (!pid || row?.transcript_state !== "ready") return null;
  const done = await db.prepare("UPDATE sources SET door = 'shown' WHERE id = ? AND door = ?").bind(sourceId, row!.door).run();
  return done.meta.changes ? shortsHref(pid) : null;
}
