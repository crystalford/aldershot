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

export async function loopStep(env: Env, userId: string, planId: string): Promise<"started" | "round" | "nothing"> {
  const plan = await getPlan(env.DB, planId, userId);
  if (!plan) throw new Error("That plan isn't here any more.");
  const has = async (need: string) => (await candidatesFor(env, userId, need)).length > 0;
  const price = (angles: Array<{ claim: string; take: string; beats: Angle["beats"] }>) => priceAngles(angles, has);
  const readAgain = async (text: string) => (await draftAngles(env, { text, source: null, speaker: null })).angles;
  const was = await loopOf(env.DB, plan.id);
  if (!was) {
    const mine = plan.beats.filter((b) => b.kept).map((b) => ({ role: b.role, name: b.name, need: b.need }));
    if (!mine.length) return "nothing";
    const rivals = (await readAgain(plan.topic)).filter((a) => norm(a.claim) !== norm(plan.claim)).slice(0, LIVE - 1);
    const [own, ...priced] = await price([{ claim: plan.claim || plan.topic, take: OWN_TAKE, beats: mine }, ...rivals]);
    await saveLoop(env.DB, plan.id, { round: 0, quiet: 0, stopped: false, left: [], challenger: null }, [{ ...own, lead: true }, ...priced.map((a) => ({ ...a, lead: false }))]);
    return "started";
  }
  const out = await runRound({ ...was.state, stopped: false, quiet: was.state.stopped ? 0 : was.state.quiet }, was.live, { price, readAgain });
  await saveLoop(env.DB, plan.id, out.state, out.live);
  return "round";
}

/** The newest loop job for a plan: whether a round is running, and whether the last one failed and why. */
export async function loopJob(db: D1Database, planId: string): Promise<{ running: boolean; failed: string | null }> {
  const j = await db.prepare("SELECT state, error FROM jobs WHERE ref_id = ? AND type = 'loop' ORDER BY created_at DESC LIMIT 1").bind(planId).first<{ state: string; error: string | null }>();
  if (!j) return { running: false, failed: null };
  return { running: j.state === "queued" || j.state === "running", failed: j.state === "failed" ? j.error || "The round stopped before it finished." : null };
}
