/**
 * THE THREAD MAP (docs/research/raw/pass-4-choosing-and-composing.md): the
 * library's threads, each with three moments typical of it and one that
 * stands apart, so a person can see what a thread is by playing four things
 * rather than reading every card. The threads are the ones the read made
 * (v2_threads); which moments are typical is src/kinds.ts, `typicalOf`.
 * Read on the room's archive card, the biggest threads first.
 */
import { typicalOf } from "./kinds.ts";

export interface MapMoment {
  id: string;
  quote: string;
  sourceId: string;
  atS: number;
}

export interface MapThread {
  name: string;
  moments: number;
  typical: MapMoment[];
  outlier: MapMoment | null;
}

/** How many threads the card maps. */
export const MAP_THREADS = 5;

export async function threadMap(db: D1Database, userId: string, most = MAP_THREADS): Promise<MapThread[]> {
  const { results: threads } = await db
    .prepare("SELECT id, name, clip_count FROM v2_threads WHERE user_id = ? AND clip_count > 0 ORDER BY clip_count DESC, name LIMIT ?")
    .bind(userId, most)
    .all<{ id: string; name: string; clip_count: number }>();
  const out: MapThread[] = [];
  for (const t of threads ?? []) {
    const { results } = await db
      .prepare(
        `SELECT c.id AS id, c.quote AS quote, c.source_id AS source_id, c.start_ms AS start_ms
           FROM v2_clip_threads ct JOIN v2_clips c ON c.id = ct.clip_id
          WHERE ct.thread_id = ? AND c.user_id = ? AND c.deleted_at IS NULL
          ORDER BY c.created_at LIMIT 200`,
      )
      .bind(t.id, userId)
      .all<{ id: string; quote: string; source_id: string; start_ms: number }>();
    const ms = (results ?? []).map((r) => ({ id: String(r.id), quote: r.quote ?? "", sourceId: r.source_id, atS: Math.max(0, Math.floor(Number(r.start_ms) / 1000)) }));
    if (!ms.length) continue;
    const { typical, outlier } = typicalOf(ms);
    const byId = new Map(ms.map((m) => [m.id, m]));
    out.push({ name: t.name, moments: ms.length, typical: typical.map((id) => byId.get(id)!).filter(Boolean), outlier: outlier ? (byId.get(outlier) ?? null) : null });
  }
  return out;
}
