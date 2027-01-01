/**
 * DIRECTING A FILM, AS A JOB (src/film-director.ts): the film as it stands,
 * whether it may have generated pictures, every untouched shot decided, each
 * decision written as the shot's page writes it, and one line in the film's
 * conversation saying what was done. Queued, because on the models a
 * forty-shot part takes most of a minute.
 */

import { countOf, jobNow, quiet, type JobNow, type Say } from "./job-steps.ts";
import type { Env } from "./env.ts";
import { editShot, filmNow, getFilmPlan } from "./film-store.ts";
import { directFilm, shotEdit, stageAsk, stageSays, type StageAsk } from "./film-director.ts";
import { pictureOffer } from "./film-drawings.ts";
import { getBudget } from "./film-budget.ts";
import { getUserById } from "./user.ts";
import { ulid } from "./id.ts";

/** Whether a film is being directed, and why the last time stopped, if it did. */
export const stageJob = (db: D1Database, projectId: string): Promise<JobNow> => jobNow(db, "stage", projectId, "Directing stopped before it finished.");

/** The steps directing says as it goes. */
export const STAGE_STEPS = {
  reading: (done: number, total: number) => (done ? `Choosing what each shot shows: ${countOf(done, total)} shots chosen.` : `Reading the script to choose what each of ${total} shots shows.`),
  placing: (done: number, total: number) => `Putting the choices into the video: ${countOf(done, total)}.`,
};

export async function runStage(env: Env, userId: string, projectId: string, now = Date.now(), ask: StageAsk = stageAsk(env), say: Say = quiet): Promise<string> {
  const plan = await getFilmPlan(env.DB, projectId);
  if (!plan) return "That video isn't there any more.";
  const stands = await filmNow(env.DB, projectId, plan);
  const user = await getUserById(env.DB, userId);
  /* A depiction only where the film may have one: a maker to make it, a budget that allows spending, and a film that isn't Strict. */
  const depict = !stands.wide.strict && (await getBudget(env.DB, projectId)) !== "free" && (await pictureOffer(env, userId, user?.plan)).can;
  let n = 0;
  const { done, dropped } = await directFilm(
    ask,
    stands.film,
    { depict },
    async (d) => {
      n += await editShot(env.DB, projectId, plan, d.ref, shotEdit(d), now + n);
    },
    /* Reading is most of the time; placing is the last stretch of the bar. */
    (step, k, total) =>
      step === "reading" ? say(STAGE_STEPS.reading(k, total), Math.round((85 * k) / total), 100) : say(STAGE_STEPS.placing(k, total), 85 + Math.round((15 * k) / total), 100),
  );
  const says = stageSays(done, dropped);
  await env.DB.prepare("INSERT INTO film_talk (id, project_id, who, text, scene, offer, created_at) VALUES (?, ?, 'story', ?, NULL, NULL, ?)").bind(ulid(now + n + 1), projectId, says, now + n + 1).run();
  return says;
}
