/**
 * A FILM'S PLAN, STORED AND READ BACK (doc 22, row 9b).
 *
 * One row per project. What goes in is a plan; what comes out is a plan that
 * has been through `parseFilmPlan` again, so a row that was edited by hand or
 * written by an older shape fails visibly on the way out instead of drawing a
 * film from half a plan. Nothing derived is stored: the page computes the
 * film from this every time.
 */

import { computeFilm, parseFilmPlan, parseSectionRule, sectionFromRows, type ComputedFilm, type FilmPlan, type SectionRule } from "./film-plan.ts";
import { busyShots, crewFinds, fillRuns, lastRunFailed, missedShots, withFinds, type Find, type FillRun } from "./film-crew.ts";
import type { BlockRef } from "./film-needs.ts";
import { filmTakes, takeRules, type FilmTake } from "./film-takes.ts";
import { drawFailures, drawingNow, drawingRules, filmDrawings, type FilmDrawing } from "./film-drawings.ts";
import { ulid } from "./id.ts";
import { scriptToPlan, type ScriptIn } from "./film-script.ts";
import { getWide, type Wide } from "./film-wide.ts";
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
 * A film from the person's own script (src/film-script.ts): a new project,
 * and the plan laid out from their words. Throws ScriptError, with nothing
 * written, when the script can't be laid out — the plan is made before the
 * project is.
 */
export async function createFilmFromScript(db: D1Database, userId: string, input: ScriptIn): Promise<string> {
  const plan = scriptToPlan(input);
  const project: Project = await createProject(db, { user_id: userId, title: input.title.trim(), kind: "essay", brief: plan.claim });
  await saveFilmPlan(db, project.id, plan);
  return project.id;
}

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
export async function listFilms(db: D1Database, userId: string): Promise<Array<{ id: string; title: string; sample: boolean }>> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.title, f.sample FROM v2_projects p JOIN film_plans f ON f.project_id = p.id
       WHERE p.user_id = ? AND p.deleted_at IS NULL ORDER BY p.updated_at DESC`,
    )
    .bind(userId)
    .all<{ id: string; title: string; sample: number }>();
  /* `sample` says which is the person's copy of the sample film, now that a film can be their own. */
  return (results ?? []).map((r) => ({ id: r.id, title: r.title, sample: r.sample === 1 }));
}

// ── the film's rules ─────────────────────────────────────────────────────

/** What a rule is, without the two things storage keeps beside it. */
export type RuleBody = Omit<SectionRule, "id" | "on">;

/** A new rule, on. Checked through the closed schema first, so a rule that wouldn't read back is never written. */
export async function addFilmRule(db: D1Database, projectId: string, rule: RuleBody, actCount: number, now = Date.now()): Promise<string> {
  const id = ulid(now);
  const clean = parseSectionRule(rule, id, true, actCount);
  const { id: _id, on: _on, ...body } = clean;
  await db
    .prepare("INSERT INTO film_rules (id, project_id, rule, active, created_at) VALUES (?, ?, ?, 1, ?)")
    .bind(id, projectId, JSON.stringify(body), now)
    .run();
  return id;
}

/** Every rule the film has had, in the order they were said, on and off. */
export async function getFilmRules(db: D1Database, projectId: string, actCount: number): Promise<SectionRule[]> {
  const { results } = await db
    .prepare("SELECT id, rule, active, created_at FROM film_rules WHERE project_id = ? ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ id: string; rule: string; active: number; created_at: number }>();
  return (results ?? []).map((r) => ({ ...parseSectionRule(JSON.parse(r.rule), r.id, r.active === 1, actCount), at: r.created_at }));
}

/** Switch a rule off or back on. Never a delete (invariant 6). False when there's no such rule on this film. */
export async function setFilmRule(db: D1Database, projectId: string, ruleId: string, on: boolean): Promise<boolean> {
  const r = await db
    .prepare("UPDATE film_rules SET active = ? WHERE id = ? AND project_id = ?")
    .bind(on ? 1 : 0, ruleId, projectId)
    .run();
  return (r.meta?.changes ?? 0) > 0;
}

// ── the film as it stands: plan, rules and the crew's work ─────────────────


export interface FilmNow {
  film: ComputedFilm;
  rules: SectionRule[];
  finds: Find[];
  /** Fill's Scout runs, newest first — what a direction reads its progress off. */
  runs: FillRun[];
  /** Shots a run still working is out for, as "section:index". */
  busy: Set<string>;
  /** The newest fill run failed. */
  failed: boolean;
  /** Shots the newest finished run came back without. */
  missed: BlockRef[];
  /** Every take of every line, oldest first. */
  takes: FilmTake[];
  /** Every drawing Sketch has made or is making, oldest first. */
  drawings: FilmDrawing[];
  /** Shots whose newest drawing failed, and why. */
  drawFailed: Array<{ ref: BlockRef; why: string }>;
  /** Where the film-wide rules stand: credits, dissolves, captions. */
  wide: Wide;
}

/**
 * The film, from its plan and everything stored against it — THE one
 * composition, used by filmNow and by the film page, so the two can't put
 * things in a different order. Sketch's ghosts first, then the drawings, the
 * person's rules, the takes and the crew's finds, by time.
 */
export function filmFrom(plan: FilmPlan, parts: { rules?: SectionRule[]; finds?: Find[]; takes?: FilmTake[]; drawings?: FilmDrawing[] } = {}): ComputedFilm {
  return computeFilm(plan, withFinds([...drawingRules(plan, parts.drawings ?? []), ...(parts.rules ?? []), ...takeRules(parts.takes ?? [], plan)], parts.finds ?? []));
}

/** Everything a film page draws from, worked out from what is stored. One place, so the three pages can't disagree. */
export async function filmNow(db: D1Database, projectId: string, plan: FilmPlan): Promise<FilmNow> {
  const [rules, finds, runs, takes, drawings, wide] = await Promise.all([
    getFilmRules(db, projectId, plan.acts.length),
    crewFinds(db, projectId),
    fillRuns(db, projectId),
    filmTakes(db, projectId),
    filmDrawings(db, projectId),
    getWide(db, projectId),
  ]);
  /* The person's rules, the crew's finds, the takes and Sketch's drawings, in
     the order they happened. */
  const film = filmFrom(plan, { rules, finds, takes, drawings });
  const busy = new Set([...busyShots(runs), ...drawingNow(drawings)]);
  return { film, rules, finds, runs, busy, failed: lastRunFailed(runs), missed: missedShots(runs, film, finds), takes, drawings, drawFailed: drawFailures(drawings), wide };
}
