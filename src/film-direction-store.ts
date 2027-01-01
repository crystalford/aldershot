/**
 * A DIRECTION UNDER WAY — what Go started, how far it has got, and the line
 * the conversation says when it's done (the canvas's `runDirection` and
 * `directionDone`; the Manual: "carry on with anything else while the crew
 * works through it, with the list beside the conversation showing where it's
 * up to").
 *
 * WHERE IT'S UP TO IS DERIVED, never counted by hand. A direction keeps the
 * ids of what it started — its Scout run and its drawing rows — and its
 * progress is read off those every time: a drawing row that is 'done' or
 * 'failed' is finished, a shot Scout has a find for since the run began is
 * finished, and every shot of a run that has stopped is finished. Nothing is
 * ticked, so nothing can fall out of step with the jobs.
 *
 * DONE IS SAID ONCE. When every step is finished, the next read of the film
 * marks the direction done and adds the canvas's "Done with …" to the
 * conversation, with the walk-through offered if anything came back — and
 * what couldn't be found or drawn counted in it, never left out (invariant 7).
 * Marking and saying are one guarded update, so two reads at once say it once.
 *
 * NOTHING IS DELETED. Clearing the list only hides it.
 */

import { tellEdit } from "./film-pitch.ts";
import { editShot, getFilmPlan } from "./film-store.ts";
import { ulid } from "./id.ts";
import type { BlockRef } from "./film-needs.ts";
import type { Find, FillRun } from "./film-crew.ts";
import { STALE_MS, type FilmDrawing } from "./film-drawings.ts";
import { stillToDo, type DirectionPlan, type StepKind } from "./film-direction.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { TalkOffer } from "./film-talk.ts";
import { settleOffer } from "./film-talk-store.ts";
import { getWide, type WideRule } from "./film-wide.ts";
import { switchWide } from "./film-store.ts";
import { getLook, setLook, type Look } from "./picture-look.ts";
import { getBudget, setBudget, type Budget } from "./film-budget.ts";

export interface StartedStep {
  kind: StepKind;
  label: string;
  refs: BlockRef[];
  /** Scout's run, for a Scout step. */
  runId?: string;
  /** The drawing rows, in the order of `refs`, for a Sketch step. */
  drawingIds?: string[];
  /** The film-wide rule a rule step switched. Switched when Go was pressed, so it is finished from the start. */
  rule?: { rule: WideRule; on: boolean };
  /** The look a rule step set for the film, or a generated step gave its own shots. */
  look?: Look;
  /** What a rule step said the film's pictures may cost. */
  budget?: Budget;
}

export interface FilmDirection {
  id: string;
  text: string;
  where: string;
  steps: StartedStep[];
  cleared: boolean;
  doneAt: number | null;
  at: number;
}

export interface StepProgress {
  label: string;
  kind: StepKind;
  finished: number;
  of: number;
  state: "working" | "done";
}

export interface DirectionProgress {
  steps: StepProgress[];
  done: boolean;
  /** Back and waiting for your eye. */
  drawn: number;
  found: number;
  /** Couldn't be drawn, or Scout came back without. */
  failedDraw: number;
  missed: number;
  /** Rules it switched. */
  rules: number;
}

const FINISHED = new Set(["done", "stopped", "failed"]);
const sameRef = (a: BlockRef, b: BlockRef) => a.section === b.section && a.i === b.i;

/** How far a direction has got, read off its run and its drawing rows. */
export function directionProgress(d: FilmDirection, runs: FillRun[], finds: Find[], drawings: FilmDrawing[], now = Date.now()): DirectionProgress {
  let drawn = 0, found = 0, failedDraw = 0, missed = 0, rules = 0;
  const steps = d.steps.map((s): StepProgress => {
    let finished = 0;
    if (s.kind === "rule") {
      rules += 1;
      return { label: s.label, kind: s.kind, finished: 1, of: 1, state: "done" };
    }
    if (s.kind === "scout") {
      const run = runs.find((r) => r.id === s.runId);
      const stopped = !run || FINISHED.has(run.status);
      for (const ref of s.refs) {
        const hit = finds.some((f) => sameRef(f.ref, ref) && f.at >= (run?.createdAt ?? d.at));
        if (hit) found += 1;
        else if (stopped) missed += 1;
        if (hit || stopped) finished += 1;
      }
    } else {
      for (const id of s.drawingIds ?? []) {
        const row = drawings.find((x) => x.id === id);
        /* A row past its time reads as failed, as the film page reads it. */
        const state = !row ? "failed" : row.state === "drawing" && now - row.at > STALE_MS ? "failed" : row.state;
        if (state === "done") drawn += 1;
        if (state === "failed") failedDraw += 1;
        if (state !== "drawing") finished += 1;
      }
    }
    const of = s.kind === "scout" ? s.refs.length : (s.drawingIds ?? []).length;
    return { label: s.label, kind: s.kind, finished, of, state: finished >= of ? "done" : "working" };
  });
  return { steps, done: steps.every((s) => s.state === "done"), drawn, found, failedDraw, missed, rules };
}

/**
 * The shots a direction brought back — a find where Scout was sent, a
 * drawing or a generated picture that finished — as "section:index". What
 * the reel plays. A shot Scout missed or Sketch couldn't draw is as it was,
 * so it isn't in it.
 */
export function directionReel(d: FilmDirection, runs: FillRun[], finds: Find[], drawings: FilmDrawing[]): string[] {
  const out: string[] = [];
  const add = (ref: BlockRef) => {
    const k = `${ref.section}:${ref.i}`;
    if (!out.includes(k)) out.push(k);
  };
  for (const s of d.steps) {
    if (s.kind === "scout") {
      const run = runs.find((r) => r.id === s.runId);
      for (const ref of s.refs) if (finds.some((f) => sameRef(f.ref, ref) && f.at >= (run?.createdAt ?? d.at))) add(ref);
    } else if (s.kind !== "rule") {
      (s.drawingIds ?? []).forEach((id, n) => {
        if (drawings.find((x) => x.id === id)?.state === "done" && s.refs[n]) add(s.refs[n]);
      });
    }
  }
  return out;
}

/** The canvas's line when a direction is done, and the walk-through offered if anything came back. */
export function doneSays(d: FilmDirection, p: DirectionProgress): { text: string; offer: TalkOffer | null } {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const short = d.text.length > 60 ? `${d.text.slice(0, 60)}…` : d.text;
  const got = [p.rules ? n(p.rules, "change to the rules", "changes to the rules") : "", p.drawn ? `${n(p.drawn, "picture", "pictures")} to approve` : "", p.found ? `${n(p.found, "find", "finds")} to check` : ""].filter(Boolean).join(", ");
  const lost = [
    p.missed ? `${n(p.missed, "shot", "shots")} couldn’t be found — the board says what Scout tried` : "",
    p.failedDraw ? `${n(p.failedDraw, "shot", "shots")} couldn’t be drawn — the video page says why` : "",
  ].filter(Boolean);
  const text = `Done with “${short}”.${got ? ` ${got.charAt(0).toUpperCase()}${got.slice(1)}.` : ""}${lost.length ? ` ${lost.join("; ")}.` : ""}`;
  const ready = p.drawn + p.found;
  return {
    text,
    offer: ready ? { kind: "look", scene: null, head: "Look through them now, one at a time.", yes: "Walk me through (Recommended)", no: "Later", diff: n(ready, "shot", "shots") } : null,
  };
}

type Row = { id: string; text: string; where_name: string; steps: string; cleared: number; done_at: number | null; created_at: number };
const toDirection = (r: Row): FilmDirection => {
  let steps: StartedStep[] = [];
  try {
    steps = JSON.parse(r.steps) as StartedStep[];
  } catch {
    /* Unreadable steps are no steps: the direction reads as done with nothing back. */
  }
  return { id: r.id, text: r.text, where: r.where_name, steps, cleared: !!r.cleared, doneAt: r.done_at, at: r.created_at };
};

/** This film's directions, newest first. */
export async function filmDirections(db: D1Database, projectId: string): Promise<FilmDirection[]> {
  const { results } = await db
    .prepare("SELECT id, text, where_name, steps, cleared, done_at, created_at FROM film_directions WHERE project_id = ? ORDER BY created_at DESC, rowid DESC")
    .bind(projectId)
    .all<Row>();
  return (results ?? []).map(toDirection);
}

/** Keep a direction Go has started, with the ids of everything it sent. */
export async function saveDirection(db: D1Database, projectId: string, talkId: string, plan: DirectionPlan, steps: StartedStep[], now = Date.now()): Promise<string> {
  const id = ulid(now);
  await db
    .prepare("INSERT INTO film_directions (id, project_id, talk_id, text, where_name, steps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, projectId, talkId, plan.text, plan.where, JSON.stringify(steps), now)
    .run();
  return id;
}

/**
 * Say "Done" for every direction whose steps have all finished and that
 * hasn't been said yet. The update is the guard: only the read that marks it
 * done adds the line.
 */
export async function settleDirections(
  db: D1Database,
  projectId: string,
  parts: { runs: FillRun[]; finds: Find[]; drawings: FilmDrawing[] },
  now = Date.now(),
): Promise<number> {
  let said = 0;
  for (const d of await filmDirections(db, projectId)) {
    if (d.doneAt) continue;
    const p = directionProgress(d, parts.runs, parts.finds, parts.drawings, now);
    if (!p.done) continue;
    const r = await db.prepare("UPDATE film_directions SET done_at = ? WHERE id = ? AND project_id = ? AND done_at IS NULL").bind(now, d.id, projectId).run();
    if (!(r.meta?.changes ?? 0)) continue;
    const { text, offer } = doneSays(d, p);
    /* With the walk-through goes the reel: the same shots, to watch in the film before approving any. */
    const reel = offer ? directionReel(d, parts.runs, parts.finds, parts.drawings) : [];
    await db
      .prepare("INSERT INTO film_talk (id, project_id, who, text, scene, offer, created_at) VALUES (?, ?, 'story', ?, NULL, ?, ?)")
      .bind(ulid(now), projectId, text, offer ? JSON.stringify(reel.length ? { ...offer, reel } : offer) : null, now)
      .run();
    said += 1;
  }
  return said;
}

/** Hide a direction's list. It keeps working; nothing is deleted. */
export async function clearDirection(db: D1Database, projectId: string, id: string): Promise<boolean> {
  const r = await db.prepare("UPDATE film_directions SET cleared = 1 WHERE id = ? AND project_id = ?").bind(id, projectId).run();
  return (r.meta?.changes ?? 0) > 0;
}

/**
 * Sending the crew: the worker's job (src/index.ts, sendCrew), passed in so
 * a test can stand in for it. `gen` is the shots a direction asked to have
 * generated: the worker makes each a generated shot by its own rule, then
 * sends them with the drawings. The ids come back in the order sent — the
 * drawings', then the generated shots'.
 */
export type SendCrew = (scout: BlockRef[], draw: BlockRef[], gen: BlockRef[], genLook?: Look) => Promise<{ runId: string | null; drawingIds: string[] }>;

/**
 * GO. Send the crew for what in the plan is still waiting, keep the
 * direction with the ids of what it sent, and settle the offer to the
 * canvas's line. If nothing in the plan is still waiting, nothing is sent
 * and the offer says so. Returns the direction's id, or null.
 */
export async function goDirection(
  db: D1Database,
  projectId: string,
  talkId: string,
  plan: DirectionPlan,
  film: ComputedFilm,
  busy: ReadonlySet<string>,
  send: SendCrew,
  now = Date.now(),
): Promise<string | null> {
  const steps = stillToDo(plan, film, busy, await getWide(db, projectId), await getLook(db, projectId), await getBudget(db, projectId));
  if (!steps.length) {
    await settleOffer(db, projectId, talkId, "Nothing in that plan is still waiting — it’s been done since.");
    return null;
  }
  /* Rules are switched here and now; the crew is sent only when a step has shots for it. */
  for (const x of steps) {
    if (x.kind === "rule" && x.rule) await switchWide(db, projectId, x.rule.rule, x.rule.on, now);
    /* The film's look, before anything is sent: what this Go generates is made in it. */
    if (x.kind === "rule" && x.look) await setLook(db, projectId, x.look, now);
    if (x.kind === "rule" && x.budget) await setBudget(db, projectId, x.budget, now);
    /* Scenes told another way: each shot's own rule, the one its page writes (src/film-pitch.ts). */
    if (x.kind === "rule" && x.tell?.length) {
      const fp = await getFilmPlan(db, projectId);
      let k = 0;
      for (const t of fp ? x.tell : []) {
        const b = film.sections.find((sec) => sec.id === t.ref.section)?.blocks[t.ref.i];
        if (b) await editShot(db, projectId, fp!, t.ref, tellEdit(t.way, true, b.camera?.focus, b), now + 10 * ++k);
      }
    }
  }
  const scout = steps.find((x) => x.kind === "scout")?.refs ?? [], sketch = steps.find((x) => x.kind === "sketch")?.refs ?? [], genStep = steps.find((x) => x.kind === "gen"), gen = genStep?.refs ?? [];
  const sent = scout.length || sketch.length || gen.length ? await send(scout, sketch, gen, genStep?.look) : { runId: null, drawingIds: [] };
  /* The rows come back in the order sent: Sketch's first, then the generated shots'. Each step follows its own. */
  const started: StartedStep[] = steps.map((x) =>
    x.kind === "rule" ? x : x.kind === "scout" ? { ...x, runId: sent.runId ?? undefined } : x.kind === "sketch" ? { ...x, drawingIds: sent.drawingIds.slice(0, sketch.length) } : { ...x, drawingIds: sent.drawingIds.slice(sketch.length) },
  );
  const id = await saveDirection(db, projectId, talkId, plan, started, now);
  await settleOffer(db, projectId, talkId, "Going. You can keep working — the list below shows where it’s up to.");
  return id;
}
