/**
 * SKETCH'S DRAWINGS ON A FILM — what Fill sends Sketch for, and what the
 * film makes of what comes back (doc 22, row 9c).
 *
 * A DRAWN SHOT IS A GHOST UNTIL SKETCH HAS DRAWN IT. The canvas's rule
 * (Studio.dc.html, `DRAWN`): "every other drawing or card starts as a ghost:
 * described, not made." A plan can say a drawing is there, but the drawing
 * is a row in `film_drawings` or it is not anywhere — so for a sketch or a
 * card, what the plan's status says is replaced by what exists.
 *
 * DERIVED, LIKE FINDS AND TAKES. Nothing is written into the plan or the
 * person's rules. Each shot's newest finished drawing becomes a picture rule
 * ("drafted": back, waiting for your eye) placed among the person's rules by
 * time, so Keep after it holds, Draw another after it holds, and a newer
 * drawing after that holds again.
 *
 * NOTHING FAILS QUIETLY (invariant 7). A row exists from the moment Fill
 * sends Sketch, so a shot being drawn is a fact; it ends 'done' or 'failed'
 * with a sentence. A row still 'drawing' after `STALE_MS` belongs to a job
 * that died without saying so, and it is read as failed and said that way.
 */

import { ulid } from "./id.ts";
import type { ComputedFilm, FilmPlan, SectionRule } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";
import { cardDrawing, parseDrawing, type Drawing } from "./sketch.ts";
import { chooseDrawing, type ShotBrief } from "./sketch-draw.ts";
import type { Env } from "./env.ts";

export type DrawState = "drawing" | "done" | "failed";

export interface FilmDrawing {
  id: string;
  ref: BlockRef;
  state: DrawState;
  drawing: Drawing | null;
  why: string | null;
  at: number;
}

/** Longer than Sketch ever takes for one Fill. Past it, a row nobody finished is a failure. */
export const STALE_MS = 15 * 60 * 1000;

/** A drawn kind: what Sketch makes, and what is a ghost until he has. */
export const isDrawnKind = (kind: string): boolean => kind === "sketch" || kind === "card";

const key = (r: BlockRef) => `${r.section}:${r.i}`;

/** Every drawing of every shot, oldest first. */
export async function filmDrawings(db: D1Database, projectId: string): Promise<FilmDrawing[]> {
  const { results } = await db
    .prepare("SELECT id, section, block, state, drawing, why, created_at FROM film_drawings WHERE project_id = ? ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ id: string; section: string; block: number; state: string; drawing: string | null; why: string | null; created_at: number }>();
  return (results ?? []).map((r) => {
    let drawing: Drawing | null = null;
    try {
      drawing = r.drawing ? parseDrawing(JSON.parse(r.drawing)) : null;
    } catch {
      /* A stored drawing that no longer parses is read as not there, and its
         row as failed, rather than drawn wrong. */
    }
    const state: DrawState = r.state === "done" && drawing ? "done" : r.state === "drawing" ? "drawing" : "failed";
    const why = state === "failed" ? (r.why ?? "Sketch's drawing couldn't be read back.") : null;
    return { id: r.id, ref: { section: r.section, i: r.block }, state, drawing: state === "done" ? drawing : null, why, at: r.created_at };
  });
}

/** Write a 'drawing' row for each shot, before the job is sent. Returns the ids, in order. */
export async function startDrawings(db: D1Database, projectId: string, refs: BlockRef[], now = Date.now()): Promise<string[]> {
  const ids = refs.map((_, k) => ulid(now + k));
  for (const [k, r] of refs.entries()) {
    await db
      .prepare("INSERT INTO film_drawings (id, project_id, section, block, state, created_at) VALUES (?, ?, ?, ?, 'drawing', ?)")
      .bind(ids[k], projectId, r.section, r.i, now + k)
      .run();
  }
  return ids;
}

/** The newest row for each shot. */
function newestPerShot(drawings: FilmDrawing[]): Map<string, FilmDrawing> {
  const m = new Map<string, FilmDrawing>();
  for (const d of drawings) m.set(key(d.ref), d);
  return m;
}

/** A row still 'drawing' past its time is a job that died: read as failed. */
const settled = (d: FilmDrawing, now: number): FilmDrawing =>
  d.state === "drawing" && now - d.at > STALE_MS ? { ...d, state: "failed", why: "Sketch stopped before he finished this one." } : d;

/** The shots Sketch is drawing right now. */
export function drawingNow(drawings: FilmDrawing[], now = Date.now()): Set<string> {
  return new Set([...newestPerShot(drawings).values()].filter((d) => settled(d, now).state === "drawing").map((d) => key(d.ref)));
}

/** The shots whose newest drawing failed, with why — what the film page says. */
export function drawFailures(drawings: FilmDrawing[], now = Date.now()): Array<{ ref: BlockRef; why: string }> {
  return [...newestPerShot(drawings).values()].map((d) => settled(d, now)).filter((d) => d.state === "failed").map((d) => ({ ref: d.ref, why: d.why ?? "" }));
}

/** The drawing in use on a shot: its newest finished one. */
export function drawingOf(drawings: FilmDrawing[], ref: BlockRef): FilmDrawing | null {
  let out: FilmDrawing | null = null;
  for (const d of drawings) if (d.state === "done" && d.ref.section === ref.section && d.ref.i === ref.i) out = d;
  return out;
}

/**
 * What the drawings make true, as rules. Every drawn shot is a ghost until it
 * has a drawing; each finished drawing puts its shot back, waiting for your
 * eye, at the time it was made. Order them among the person's rules by `at`
 * (src/film-crew.ts, `withFinds`).
 */
export function drawingRules(plan: FilmPlan, drawings: FilmDrawing[]): SectionRule[] {
  const out: SectionRule[] = [];
  for (const s of plan.sections) {
    s.blocks.forEach((b, i) => {
      if (!isDrawnKind(b.picture.kind)) return;
      out.push({ id: `ghost:${s.id}:${i}`, on: true, kind: "picture", section: s.id, block: i, status: "ghost", at: 0 });
    });
  }
  for (const d of drawings) {
    if (d.state !== "done") continue;
    out.push({ id: `drawn:${d.id}`, on: true, kind: "picture", section: d.ref.section, block: d.ref.i, status: "drafted", at: d.at });
  }
  return out;
}

/** What Sketch is told about one shot, read off the film as it stands. */
export function briefFor(film: ComputedFilm, ref: BlockRef, drawings: FilmDrawing[]): ShotBrief | null {
  const s = film.sections.find((x) => x.id === ref.section);
  const b = s?.blocks[ref.i];
  if (!s || !b) return null;
  const tried = drawings.filter((d) => d.state === "done" && d.drawing && key(d.ref) === key(ref)).map((d) => d.drawing!);
  return { what: b.picture.what, line: b.sound.mode === "vo" || b.sound.mode === "sync" ? b.sound.text : "", scene: s.title, ...(tried.length ? { tried } : {}) };
}

/** `choose` is the model call, passed in so a test can stand in for it. */
export type Choose = (env: Env, s: ShotBrief) => Promise<{ drawing: Drawing; model: string } | { why: string; model: string }>;

/**
 * THE JOB: draw every shot whose row is waiting, one at a time, and leave
 * each row 'done' or 'failed'. A card's words are its own and need no model.
 * One shot failing — a refusal, a provider that is down — is that shot's
 * failure, said on its row; the others are still drawn.
 */
export async function runFilmDraw(
  env: Pick<Env, "DB"> & Partial<Env>,
  userId: string,
  projectId: string,
  ids: string[],
  film: ComputedFilm,
  choose: Choose = chooseDrawing,
): Promise<{ drawn: number; failed: number }> {
  const owned = await env.DB.prepare("SELECT id FROM v2_projects WHERE id = ? AND user_id = ? AND deleted_at IS NULL").bind(projectId, userId).first();
  if (!owned) throw new Error("that film isn't here any more");
  const all = await filmDrawings(env.DB, projectId);
  let drawn = 0, failed = 0;
  for (const id of ids) {
    const row = all.find((d) => d.id === id);
    if (!row || row.state !== "drawing") continue;
    const b = film.sections.find((s) => s.id === row.ref.section)?.blocks[row.ref.i];
    let out: { drawing: Drawing; model: string } | { why: string; model: string };
    if (!b || !isDrawnKind(b.picture.kind)) out = { why: "That shot isn't a drawing any more.", model: "" };
    else if (b.picture.kind === "card") out = { drawing: cardDrawing(b.picture.what), model: "" };
    else {
      const brief = briefFor(film, row.ref, all)!;
      try {
        out = await choose(env as Env, brief);
      } catch (e) {
        out = { why: `Sketch couldn't be reached: ${e instanceof Error ? e.message : String(e)}`, model: "" };
      }
    }
    if ("drawing" in out) {
      await env.DB.prepare("UPDATE film_drawings SET state = 'done', drawing = ?, model = ? WHERE id = ?").bind(JSON.stringify(out.drawing), out.model || null, id).run();
      drawn += 1;
    } else {
      await env.DB.prepare("UPDATE film_drawings SET state = 'failed', why = ?, model = ? WHERE id = ?").bind(out.why, out.model || null, id).run();
      failed += 1;
    }
  }
  return { drawn, failed };
}
