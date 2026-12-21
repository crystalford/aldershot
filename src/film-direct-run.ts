/**
 * DIRECTING A FILM, AS A JOB (src/film-director.ts): the film as it stands,
 * whether it may have generated pictures, every untouched shot decided, each
 * decision written as the shot's page writes it, and one line in the film's
 * conversation saying what was done. Queued, because on the models a
 * forty-shot part takes most of a minute.
 */

import type { Env } from "./env.ts";
import { editShot, filmNow, getFilmPlan } from "./film-store.ts";
import { directFilm, shotEdit, stageAsk, stageSays, type StageAsk } from "./film-director.ts";
import { pictureOffer } from "./film-drawings.ts";
import { getBudget } from "./film-budget.ts";
import { getUserById } from "./user.ts";
import { ulid } from "./id.ts";

/** Whether a film is being directed, and why the last time stopped, if it did. */
export async function stageJob(db: D1Database, projectId: string): Promise<{ running: boolean; failed: string | null }> {
  const j = await db.prepare("SELECT state, error FROM jobs WHERE ref_id = ? AND type = 'stage' ORDER BY created_at DESC LIMIT 1").bind(projectId).first<{ state: string; error: string | null }>();
  if (!j) return { running: false, failed: null };
  return { running: j.state === "queued" || j.state === "running", failed: j.state === "failed" ? j.error || "Directing stopped before it finished." : null };
}

export async function runStage(env: Env, userId: string, projectId: string, now = Date.now(), ask: StageAsk = stageAsk(env)): Promise<string> {
  const plan = await getFilmPlan(env.DB, projectId);
  if (!plan) return "That film isn't there any more.";
  const stands = await filmNow(env.DB, projectId, plan);
  const user = await getUserById(env.DB, userId);
  /* A depiction only where the film may have one: a maker to make it, a budget that allows spending, and a film that isn't Strict. */
  const depict = !stands.wide.strict && (await getBudget(env.DB, projectId)) !== "free" && (await pictureOffer(env, userId, user?.plan)).can;
  let n = 0;
  const { done, dropped } = await directFilm(ask, stands.film, { depict }, async (d) => {
    n += await editShot(env.DB, projectId, plan, d.ref, shotEdit(d), now + n);
  });
  const says = stageSays(done, dropped);
  await env.DB.prepare("INSERT INTO film_talk (id, project_id, who, text, scene, offer, created_at) VALUES (?, ?, 'story', ?, NULL, NULL, ?)").bind(ulid(now + n + 1), projectId, says, now + n + 1).run();
  return says;
}
