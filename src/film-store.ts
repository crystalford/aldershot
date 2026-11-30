/**
 * A FILM'S PLAN, STORED AND READ BACK (doc 22, row 9b).
 *
 * One row per project. What goes in is a plan; what comes out is a plan that
 * has been through `parseFilmPlan` again, so a row that was edited by hand or
 * written by an older shape fails visibly on the way out instead of drawing a
 * film from half a plan. Nothing derived is stored: the page computes the
 * film from this every time.
 */

import { parseFilmPlan, sectionFromRows, type FilmPlan } from "./film-plan.ts";
import { createProject, type Project } from "./projects.ts";
import { ACTS, SEQ } from "../design/next/film.js";

export async function saveFilmPlan(db: D1Database, projectId: string, plan: FilmPlan, opts: { sample?: boolean } = {}): Promise<void> {
  /* Parsed on the way in too: a plan that wouldn't read back is never written. */
  const clean = parseFilmPlan(plan);
  await db
    .prepare(
      `INSERT INTO film_plans (project_id, plan, sample, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(project_id) DO UPDATE SET plan = excluded.plan, updated_at = excluded.updated_at`,
    )
    .bind(projectId, JSON.stringify(clean), opts.sample ? 1 : 0, Date.now())
    .run();
}

/** The project's plan, or null when it has none. Throws PlanShapeError when the row is not a plan. */
export async function getFilmPlan(db: D1Database, projectId: string): Promise<FilmPlan | null> {
  const row = await db.prepare("SELECT plan FROM film_plans WHERE project_id = ?").bind(projectId).first<{ plan: string }>();
  return row ? parseFilmPlan(JSON.parse(row.plan)) : null;
}

/**
 * "ACT 1 · THE PROMISE" → "The promise". The prototype writes its act labels
 * as eyebrows; the plan keeps the name, and the page decides how to set it.
 */
export const actName = (label: string): string => {
  const bare = label.replace(/^ACT\s+\d+\s*·\s*/i, "").trim().toLowerCase();
  return bare.charAt(0).toUpperCase() + bare.slice(1);
};

/** The film the app opens with: design/next/film.js, the prototype's own. */
export function sampleFilmPlan(): FilmPlan {
  return parseFilmPlan({
    claim: "NASA is a medium",
    targetS: 1200,
    acts: ACTS.map((a) => actName(a.label)),
    sections: SEQ.map((s) => sectionFromRows(s, ACTS.length)),
  });
}

export const SAMPLE_TITLE = "NASA as a medium";

/**
 * The person's copy of the sample film: the one they already have, or a new
 * one. Pressing for it twice opens the same project, so the projects list
 * doesn't fill with copies of the same film.
 */
export async function openSampleFilm(db: D1Database, userId: string): Promise<string> {
  const have = await db
    .prepare(
      `SELECT p.id FROM v2_projects p JOIN film_plans f ON f.project_id = p.id
       WHERE p.user_id = ? AND f.sample = 1 AND p.deleted_at IS NULL
       ORDER BY p.created_at DESC LIMIT 1`,
    )
    .bind(userId)
    .first<{ id: string }>();
  if (have) return have.id;
  const plan = sampleFilmPlan();
  const project: Project = await createProject(db, { user_id: userId, title: SAMPLE_TITLE, kind: "essay", brief: plan.claim });
  await saveFilmPlan(db, project.id, plan, { sample: true });
  return project.id;
}

/**
 * The person's films, newest first. A page the product cannot list is a page
 * nothing can find — scripts/surfaces.cjs reaches /p/:id/film through this,
 * the way it reaches a plan through /api/plans.
 */
export async function listFilms(db: D1Database, userId: string): Promise<Array<{ id: string; title: string }>> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.title FROM v2_projects p JOIN film_plans f ON f.project_id = p.id
       WHERE p.user_id = ? AND p.deleted_at IS NULL ORDER BY p.updated_at DESC`,
    )
    .bind(userId)
    .all<{ id: string; title: string }>();
  return results ?? [];
}
