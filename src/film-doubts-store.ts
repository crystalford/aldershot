/**
 * Where a film's doubts are kept (src/film-doubts.ts). One row a doubt;
 * changing one rewrites its row, and setting it aside switches it off.
 */

import { ulid } from "./id.ts";
import { standsOf, type Doubt } from "./film-doubts.ts";
import { sampleDoubts } from "./sample-doubts.ts";

interface Row {
  id: string;
  text: string;
  stands: string;
  claims: string;
  on_: number;
  created_at: number;
}

function claimsOf(json: string): string[] {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

/** Every doubt the film has, on or set aside, oldest first. */
export async function listDoubts(db: D1Database, projectId: string): Promise<Doubt[]> {
  const { results } = await db.prepare("SELECT id, text, stands, claims, on_, created_at FROM film_doubts WHERE project_id = ? ORDER BY created_at, id").bind(projectId).all<Row>();
  return (results ?? []).map((r) => ({ id: r.id, text: r.text, stands: standsOf(r.stands) ?? "open", claims: claimsOf(r.claims), on: r.on_ === 1, at: r.created_at }));
}

/** A new doubt, or a change to one of this film's. Returns its id, or null when the id is not this film's. */
export async function saveDoubt(db: D1Database, projectId: string, d: Pick<Doubt, "text" | "stands" | "claims">, id: string | null, now = Date.now()): Promise<string | null> {
  if (id) {
    const done = await db.prepare("UPDATE film_doubts SET text = ?, stands = ?, claims = ?, updated_at = ? WHERE id = ? AND project_id = ?").bind(d.text, d.stands, JSON.stringify(d.claims), now, id, projectId).run();
    return done.meta.changes ? id : null;
  }
  const made = ulid();
  await db.prepare("INSERT INTO film_doubts (id, project_id, text, stands, claims, on_, created_at, updated_at) VALUES (?,?,?,?,?,1,?,?)").bind(made, projectId, d.text, d.stands, JSON.stringify(d.claims), now, now).run();
  return made;
}

/** Set a doubt aside, or bring it back. Nothing is deleted. */
export async function setDoubtOn(db: D1Database, projectId: string, id: string, on: boolean, now = Date.now()): Promise<boolean> {
  const done = await db.prepare("UPDATE film_doubts SET on_ = ?, updated_at = ? WHERE id = ? AND project_id = ?").bind(on ? 1 : 0, now, id, projectId).run();
  return !!done.meta.changes;
}

/**
 * The canvas's eight, on a sample film that has never had a doubt.
 *
 * WHEN: the first time the sample's Argument is opened (src/index.ts), not
 * when its claims are seeded. The claims went out a day before the doubts
 * did, so a sample that already checks its facts would never have been
 * given them; and the Argument is the only place a doubt is seen. One
 * small read each time it is opened, and a write once.
 *
 * A doubt names shots. On a sample whose claims were changed since, some
 * of those shots have no claim now, and the row says so.
 */
export async function seedSampleDoubts(db: D1Database, projectId: string, now = Date.now()): Promise<number> {
  const film = await db.prepare("SELECT sample FROM film_plans WHERE project_id = ?").bind(projectId).first<{ sample: number }>();
  if (!film?.sample) return 0;
  const any = await db.prepare("SELECT 1 AS x FROM film_doubts WHERE project_id = ? LIMIT 1").bind(projectId).first<{ x: number }>();
  if (any) return 0;
  let k = 0;
  for (const d of sampleDoubts()) await saveDoubt(db, projectId, d, null, now + k++);
  return k;
}
