/**
 * A PAGE FROM BEFORE THE CHANGE (decision 105). The owner, 27 Dec 2026, with
 * a connected chat changing the film he had open: "it could cause problem too
 * if i save it, when it is on the previous save, and lets say claude has made
 * a change, and i save."
 *
 * A change of script gives a section that gained or lost a line a new number
 * (src/film-swap.ts), so what a page opened before it calls "s4:2" is no shot
 * at all afterwards. A save from there did nothing and said nothing, and a
 * recording was refused. What each change moved is kept with it now, and a
 * shot is looked for where it went: through every change since, and back
 * through one that was put back.
 *
 * And who changed it last, for the pages that have to say so.
 */
import type { Move } from "./film-swap.ts";

/** What a change moved, as it is kept: only what isn't where it was. */
export const movesKept = (moves: readonly Move[]): string => JSON.stringify(moves.filter((m) => m.from !== m.to).map((m) => [m.from, m.to]));
/** The same change, put back. */
export const movesBack = (kept: string | null | undefined): string => JSON.stringify(pairs(kept).map(([from, to]) => [to, from]));
const pairs = (v: string | null | undefined): Array<[string, string]> => {
  try {
    return (JSON.parse(v || "[]") as unknown[]).filter((x): x is [string, string] => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === "string"));
  } catch {
    return [];
  }
};

/**
 * Where a shot is now: `at` itself while its section is in the film, or where
 * the changes since took it. Null when its line is out of the film. One this
 * knows nothing about is given back as it came, for whoever asked to refuse.
 */
export async function whereNow(db: D1Database, projectId: string, at: string): Promise<string | null> {
  const m = /^([^:]+):(\d+)$/.exec(at);
  if (!m) return at;
  const live = async (section: string) => Boolean(await db.prepare("SELECT 1 AS n FROM film_plans p, json_each(p.plan, '$.sections') s WHERE p.project_id = ? AND json_extract(s.value, '$.id') = ? LIMIT 1").bind(projectId, section).first());
  if (await live(m[1])) return at;
  const { results } = await db.prepare("SELECT moves, was_plan FROM film_scripts WHERE project_id = ? ORDER BY created_at, rowid").bind(projectId).all<{ moves: string | null; was_plan: string }>();
  const changes = results ?? [];
  /* The change that took it: the last one made while the film still had it. */
  const had = (plan: string) => (JSON.parse(plan) as { sections?: Array<{ id: string }> }).sections?.some((s) => s.id === m[1]) ?? false;
  let first = -1;
  changes.forEach((c, k) => { if (had(c.was_plan)) first = k; });
  if (first < 0) return at;
  let on = at;
  for (const c of changes.slice(first)) on = pairs(c.moves).find(([from]) => from === on)?.[1] ?? on;
  return (await live(on.split(":")[0])) ? on : null;
}

export interface LastChange { says: string; at: number }
/** The last thing a connected chat did to the film, if it was lately. */
export async function changedByChat(db: D1Database, userId: string, projectId: string, since: number): Promise<LastChange | null> {
  return (await db.prepare("SELECT says, at FROM connect_log WHERE user_id = ? AND project_id = ? AND at >= ? ORDER BY at DESC, rowid DESC LIMIT 1").bind(userId, projectId, since).first<LastChange>()) ?? null;
}
