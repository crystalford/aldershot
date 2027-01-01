/**
 * PROGRESS YOU CAN WATCH (the upgrade list's seventh swing).
 *
 * A slow job says what it is doing as it does it, in a sentence a person
 * would say, with the count of what is done when there is one ("Drawing: 3 of
 * 9 shots done"). The count is always measured work, never time passed: the
 * rule src/jobs.ts gives `advance`.
 *
 * Two halves. `stepper` is what a job's code calls as it works. `jobNow` is
 * what a page reads to say where a job is, and its stamp is what the page's
 * live script compares (src/ui/pages/film-live.ts), so a page that is open
 * moves on with each step instead of holding a sentence that says "a few
 * minutes".
 */
import { advance } from "./jobs.ts";

/** What a job's code says as it goes: a step, and how much of it is done when that is counted. */
export type Say = (step: string, done?: number, total?: number) => Promise<void>;

/** Says nothing: for code run outside a job (tests, a direct call). */
export const quiet: Say = async () => {};

/** A count as words: "3 of 9". */
export const countOf = (done: number, total: number) => `${done} of ${total}`;

/**
 * A job's own step reporter. A step with a count is written with the count in
 * it and a percentage from the same count, spread over [from, to] so a job
 * with several stages can give each its stretch of the bar.
 */
export function stepper(db: D1Database, jobId: string, from = 0, to = 95): Say {
  return async (step, done, total) => {
    const counted = total !== undefined && done !== undefined && total > 0;
    const pct = counted ? from + ((to - from) * Math.min(done, total)) / total : from;
    await advance(db, jobId, pct, step).catch(() => undefined);
  };
}

export interface JobNow {
  running: boolean;
  /** The step it is on, as the job last said it. */
  step: string | null;
  pct: number;
  /** Why the last one failed, when it did. */
  failed: string | null;
  /** When it started, for "for 40 seconds" — never used to make up progress. */
  since: number | null;
}

const NONE: JobNow = { running: false, step: null, pct: 0, failed: null, since: null };

/** The newest job of a kind filed under a ref: whether it is running, its step, and why it failed if it did. */
export async function jobNow(db: D1Database, type: string, ref: string, failedSays = "It stopped before it finished."): Promise<JobNow> {
  const j = await db
    .prepare("SELECT state, pct, stage_label, error, started_at, created_at FROM jobs WHERE ref_id = ? AND type = ? ORDER BY created_at DESC LIMIT 1")
    .bind(ref, type)
    .first<{ state: string; pct: number | null; stage_label: string | null; error: string | null; started_at: number | null; created_at: number }>();
  if (!j) return NONE;
  const running = j.state === "queued" || j.state === "running";
  return {
    running,
    step: running ? (j.state === "queued" ? "Waiting to start." : j.stage_label) : null,
    pct: running ? (j.pct ?? 0) : 0,
    failed: j.state === "failed" ? j.error || failedSays : null,
    since: running ? (j.started_at ?? j.created_at) : null,
  };
}

/** What a page compares to know a job has moved on: its state, step and count. */
export const stampOf = (j: JobNow): string => (j.running ? `r:${j.pct}:${j.step ?? ""}` : j.failed ? `f:${j.failed}` : "-");

/** Who is at work on a film, and the step each is on: Scout on the newest run, Sketch drawing, the director. */
export const FILM_LEADS = { scout: "Scout is out.", draw: "Sketch is at work.", stage: "The video is being directed.", scene: "A scene is being made." } as const;

export async function filmAtWork(db: D1Database, projectId: string): Promise<Array<{ lead: string; job: JobNow }>> {
  const run = await db.prepare("SELECT id FROM scout_runs WHERE project_id = ? ORDER BY created_at DESC LIMIT 1").bind(projectId).first<{ id: string }>();
  const [scout, draw, stage, scene] = await Promise.all([run ? jobNow(db, "scout", run.id) : Promise.resolve(NONE), jobNow(db, "draw", projectId), jobNow(db, "stage", projectId), jobNow(db, "scene", projectId)]);
  return [
    { lead: FILM_LEADS.scout, job: scout },
    { lead: FILM_LEADS.draw, job: draw },
    { lead: FILM_LEADS.stage, job: stage },
    { lead: FILM_LEADS.scene, job: scene },
  ].filter((w) => w.job.running);
}
