/**
 * SENDING THE CREW, from wherever it is sent: Fill's press and a
 * direction's Go (src/index.ts), the night's look (src/scout-night.ts), and
 * a film that fills itself once it has been directed (the queue's "stage"
 * job, `thenFill`; src/film-direct-run.ts). One function, so none of them can
 * send it differently.
 */
import type { Env } from "./env.ts";
import type { ComputedFilm, FilmPlan } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";
import { planFill } from "./film-needs.ts";
import { startDrawings } from "./film-drawings.ts";
import { createJob } from "./jobs.ts";
import { dispatch } from "./queue.ts";
import { createRun, writeBeats } from "./scout-store.ts";
import { fillBeats } from "./film-crew.ts";
import { filmNow, getFilmPlan } from "./film-store.ts";

/**
 * SEND THE CREW: one drawing job for the shots that are Sketch's, its rows
 * written first so the shots read as being drawn before the job has started
 * (src/film-drawings.ts), and one Scout run for the real things, with the
 * shots written as his beats so he looks for exactly those
 * (src/film-crew.ts). Fill's press and a direction's Go both send the crew
 * through here, so the two can't send it differently.
 */
export async function sendCrew(
  env: Env,
  ctx: ExecutionContext,
  userId: string,
  projectId: string,
  plan: FilmPlan,
  film: ComputedFilm,
  scoutRefs: BlockRef[],
  drawRefs: BlockRef[],
  /* "fill" when a person pressed Fill or Go; "standing" for the night's look (src/scout-night.ts). */
  trigger: "fill" | "standing" = "fill",
): Promise<{ runId: string | null; drawingIds: string[] }> {
  let drawingIds: string[] = [];
  if (drawRefs.length) {
    drawingIds = await startDrawings(env.DB, projectId, drawRefs);
    const job = await createJob(env.DB, { user_id: userId, type: "draw", ref_id: projectId });
    await dispatch(env, ctx, { type: "film-draw", jobId: job.id, userId, projectId, ids: drawingIds });
  }
  let runId: string | null = null;
  if (scoutRefs.length) {
    const brief = plan.claim;
    runId = await createRun(env.DB, { projectId, trigger, brief });
    await writeBeats(env.DB, { runId, projectId, beats: fillBeats(film, scoutRefs) });
    const job = await createJob(env.DB, { user_id: userId, type: "scout", ref_id: runId });
    await dispatch(env, ctx, {
      type: "scout",
      jobId: job.id,
      userId,
      runId,
      projectId,
      /* Who it's about, which the crowd and seed families hang off: the
         film's own sentence, as the plan route does with a brief. */
      subject: brief.split(/\s+/).slice(0, 4).join(" "),
      brief,
    });
  }
  return { runId, drawingIds };
}

/**
 * FILL, ONCE DIRECTED: what Fill's press sends with nothing chosen on its
 * sheet, sent when the director has decided what every shot shows. Drawings
 * for what is Sketch's and for the moments made to be felt (the free
 * default), Scout for the real things; no generated picture, which is only
 * ever made on a person's own press (src/ui/pages/fill.ts).
 */
export async function fillOnceDirected(env: Env, ctx: { waitUntil(p: Promise<unknown>): void }, userId: string, projectId: string): Promise<{ runId: string | null; drawingIds: string[] } | null> {
  const plan = await getFilmPlan(env.DB, projectId);
  if (!plan) return null;
  const now = await filmNow(env.DB, projectId, plan);
  const fill = planFill(now.film, null, now.busy);
  return sendCrew(env, ctx as ExecutionContext, userId, projectId, plan, now.film, fill.scout, [...fill.draw, ...fill.moods]);
}
