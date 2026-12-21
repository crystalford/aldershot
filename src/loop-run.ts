/**
 * A STEP OF THE LOOP, AS A JOB (src/loop.ts). Starting the loop prices four
 * angles and a round prices them again and asks a model for a new reading;
 * on the real models that took minutes, which is no length for a press to
 * hold a page. So the press queues this, and the plan page says a round is
 * running until it is done.
 */
import type { Env } from "./env.ts";
import { draftAngles, OWN_TAKE, priceAngles, type Angle } from "./angles.ts";
import { candidatesFor } from "./beat-find.ts";
import { getPlan } from "./plan-store.ts";
import { LIVE, loopOf, norm, runRound, saveLoop } from "./loop.ts";
import { countOf, jobNow, quiet, type JobNow, type Say } from "./job-steps.ts";

/** The steps a round says as it goes, in order. */
export const LOOP_STEPS = {
  reading: "Reading the subject again for other angles.",
  checking: (done: number, total: number) => `Looking for each beat in your footage: ${countOf(done, total)}.`,
  writing: "Writing down what the round found.",
};

export async function loopStep(env: Env, userId: string, planId: string, say: Say = quiet): Promise<"started" | "round" | "nothing"> {
  const plan = await getPlan(env.DB, planId, userId);
  if (!plan) throw new Error("That plan isn't here any more.");
  const has = async (need: string) => (await candidatesFor(env, userId, need)).length > 0;
  /* Reading takes the first stretch of the bar, looking for beats the most, writing the end. */
  const price = (angles: Array<{ claim: string; take: string; beats: Angle["beats"] }>) => priceAngles(angles, has, (done, total) => say(LOOP_STEPS.checking(done, total), done, total));
  const readAgain = async (text: string) => {
    await say(LOOP_STEPS.reading);
    return (await draftAngles(env, { text, source: null, speaker: null })).angles;
  };
  const was = await loopOf(env.DB, plan.id);
  if (!was) {
    const mine = plan.beats.filter((b) => b.kept).map((b) => ({ role: b.role, name: b.name, need: b.need }));
    if (!mine.length) return "nothing";
    const rivals = (await readAgain(plan.topic)).filter((a) => norm(a.claim) !== norm(plan.claim)).slice(0, LIVE - 1);
    const [own, ...priced] = await price([{ claim: plan.claim || plan.topic, take: OWN_TAKE, beats: mine }, ...rivals]);
    await say(LOOP_STEPS.writing);
    await saveLoop(env.DB, plan.id, { round: 0, quiet: 0, stopped: false, left: [], challenger: null }, [{ ...own, lead: true }, ...priced.map((a) => ({ ...a, lead: false }))]);
    return "started";
  }
  const out = await runRound({ ...was.state, stopped: false, quiet: was.state.stopped ? 0 : was.state.quiet }, was.live, { price, readAgain });
  await say(LOOP_STEPS.writing);
  await saveLoop(env.DB, plan.id, out.state, out.live);
  return "round";
}

/** The newest loop job for a plan: whether a round is running, the step it is on, and whether the last one failed and why. */
export const loopJob = (db: D1Database, planId: string): Promise<JobNow> => jobNow(db, "loop", planId, "The round stopped before it finished.");
