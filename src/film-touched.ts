/**
 * WHEN A FILM WAS LAST WORKED ON: the newest row in what is kept on it, or its
 * script. A look-up a table and never a UNION of them: D1 joins five selects
 * in a statement at most, and a film is kept in more tables than that.
 */
export const lastWorked = (tables: readonly string[], id: string): string =>
  `MAX(COALESCE((SELECT updated_at FROM film_plans WHERE project_id = ${id}), 0), ${tables.map((t) => `COALESCE((SELECT MAX(created_at) FROM ${t} WHERE project_id = ${id}), 0)`).join(", ")})`;

/**
 * When each of a person's films was. A project's own `updated_at` moves only
 * with a cut's blocks, so a film worked on all day stayed "2 days ago" and
 * sank under everything newer (the owner, 25 Dec 2026, of "The moon child":
 * "i cant find it in the projects").
 */
export async function filmsTouched(db: D1Database, userId: string): Promise<Map<string, number>> {
  const tables = ["film_rules", "film_wide_rules", "film_clips", "film_takes", "film_drawings", "film_music", "film_layers", "film_scenes", "film_talk", "film_pieces"];
  const { results } = await db.prepare(`SELECT p.id AS id, ${lastWorked(tables, "p.id")} AS t FROM v2_projects p WHERE p.user_id = ? AND EXISTS (SELECT 1 FROM film_plans f WHERE f.project_id = p.id)`).bind(userId).all<{ id: string; t: number | null }>();
  return new Map((results ?? []).map((r) => [r.id, Number(r.t ?? 0)]));
}

/**
 * One film's, as something to compare: it changes when anything is done to
 * the film, a rule switched off or a clip taken away among them, which leave
 * no newer row behind. Cheap enough to ask every few seconds.
 */
export async function filmPulse(db: D1Database, projectId: string): Promise<string> {
  const tables = ["film_rules", "film_wide_rules", "film_clips", "film_takes", "film_drawings", "film_music", "film_layers", "film_scenes", "film_talk", "photo_frames", "page_words"];
  const r = await db
    .prepare(`SELECT ${lastWorked(tables, "?1")} AS t, (SELECT COUNT(*) || '-' || COALESCE(SUM(active), 0) FROM film_rules WHERE project_id = ?1) AS r, (SELECT COUNT(*) || '-' || COALESCE(SUM(off), 0) || '-' || COALESCE(SUM(json_extract(word_cut, '$.at') % 100000007), 0) || '-' || COALESCE(SUM(json_extract(face, '$.at') % 100000007), 0) FROM film_clips WHERE project_id = ?1) AS c, (SELECT COUNT(*) || '-' || COALESCE(SUM(status = 'queued'), 0) FROM home_fetch_jobs WHERE project_id = ?1) AS h`)
    .bind(projectId)
    .first<{ t: number | null; r: string; c: string; h: string }>();
  return [r?.t ?? 0, r?.r, r?.c, r?.h].join(".");
}

/** When each of a person's films was last open (src/film-away.ts). */
export async function filmVisits(db: D1Database, userId: string): Promise<Map<string, number>> {
  const { results } = await db.prepare("SELECT v.project_id AS id, v.seen_at AS t FROM film_visits v JOIN v2_projects p ON p.id = v.project_id WHERE p.user_id = ?").bind(userId).all<{ id: string; t: number }>();
  return new Map((results ?? []).map((r) => [r.id, Number(r.t)]));
}

/** Every project of a person's, to give each its colour among them (src/project-tint.ts). */
export async function projectIds(db: D1Database, userId: string): Promise<string[]> {
  return ((await db.prepare("SELECT id FROM v2_projects WHERE user_id = ? AND deleted_at IS NULL AND archived_at IS NULL").bind(userId).all<{ id: string }>()).results ?? []).map((r) => r.id);
}
