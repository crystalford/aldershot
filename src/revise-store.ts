/**
 * A REVISION, KEPT AND TAKEN — the loop's second turn.
 *
 * `src/revise.ts` lets what Scout found propose a different claim. Until
 * now that was the end of it: the proposal was shown and nothing could take
 * it, so the plan never changed its mind and Scout never looked again
 * (12-DEFERRED, "The loop's second turn"). This keeps a proposal when it is
 * made, and carries out taking it.
 *
 * TAKING A REVISION DOES FOUR THINGS, and deletes nothing:
 *
 *   1. A NEW PLAN, with the new claim and the beats the claim keeps, each
 *      with the footage it had found. The plan it replaces stays as it was
 *      (invariant 6); the newest plan of a project is its plan.
 *   2. THE CUT follows: the moments only the dropped beats found leave the
 *      plan's keep rule, the cut is re-produced from the rules (invariant
 *      1), and the pass records the rules as they were so it can be undone.
 *      If the person has since replaced that rule, the cut is theirs and is
 *      left alone.
 *   3. THE PROJECT'S SENTENCE becomes the new claim: it is what the video
 *      argues now, and what Scout is briefed with.
 *   4. SCOUT IS SENT AGAIN with it — by the route, which is the thing that
 *      can queue a job. A run here is a run like any other: the same
 *      budget, the same board.
 *
 * WHAT STOPS THE LOOP is not here. One turn can now follow another, each
 * asked for by the person; the research's stopping rule ("two rounds with
 * no change", PASS-4 Q6, Experiment 6) is for a loop that runs by itself,
 * and nothing does.
 *
 * A proposal is taken once. Proposing again makes a new one; an old one
 * that was never taken stays in the table and is simply not the latest.
 */

import { ulid } from "./id.ts";
import { getPlan } from "./plan-store.ts";
import type { Rule } from "./rules.ts";
import { SCOUT_CEILING } from "./scout-stop.ts";

/** The plan's keep rule, as POST /api/plans/:id/cut writes it. */
export const PLAN_KEEP_RULE = "r-keep-plan";

export interface Proposal {
  id: string;
  projectId: string;
  planId: string;
  claim: string;
  why: string;
  /** The plan beats (their ids) the new claim keeps. */
  keeps: string[];
  acceptedAt: number | null;
}

export async function saveProposal(db: D1Database, p: { projectId: string; planId: string; claim: string; why: string; keeps: string[] }, now = Date.now()): Promise<string> {
  const id = ulid(now);
  await db
    .prepare("INSERT INTO revisions (id, project_id, plan_id, claim, why, keeps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, p.projectId, p.planId, p.claim, p.why, JSON.stringify(p.keeps), now)
    .run();
  return id;
}

export async function getProposal(db: D1Database, projectId: string, id: string): Promise<Proposal | null> {
  const r = await db
    .prepare("SELECT id, project_id, plan_id, claim, why, keeps, accepted_at FROM revisions WHERE id = ? AND project_id = ?")
    .bind(id, projectId)
    .first<{ id: string; project_id: string; plan_id: string; claim: string; why: string; keeps: string; accepted_at: number | null }>();
  if (!r) return null;
  let keeps: string[] = [];
  try {
    const k = JSON.parse(r.keeps) as unknown;
    if (Array.isArray(k)) keeps = k.filter((x): x is string => typeof x === "string");
  } catch {
    /* Unreadable keeps are no keeps: nothing carries over, and the cost said so before anybody pressed. */
  }
  return { id: r.id, projectId: r.project_id, planId: r.plan_id, claim: r.claim, why: r.why, keeps, acceptedAt: r.accepted_at };
}

/** A project's plan: the newest one. A revision taken makes a newer one, and the older stay. */
export async function planOf(db: D1Database, projectId: string, userId: string): Promise<{ id: string; claim: string | null } | null> {
  return db.prepare("SELECT id, claim FROM plans WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC, id DESC LIMIT 1").bind(projectId, userId).first<{ id: string; claim: string | null }>();
}

/**
 * The cut's rules after a revision: the plan's keep rule without the moments
 * that only dropped beats found. A moment a kept beat also found stays. Null
 * when there is no such rule (the person replaced it) or nothing leaves it.
 */
export function rulesAfter(rules: Rule[], beats: Array<{ id: string; found: string[] }>, keeps: ReadonlySet<string>): Rule[] | null {
  const rule = rules.find((r) => String(r.id) === PLAN_KEEP_RULE && r.kind === "keep" && Array.isArray(r.cids));
  if (!rule) return null;
  const stays = new Set(beats.filter((b) => keeps.has(b.id)).flatMap((b) => b.found));
  const goes = new Set(beats.filter((b) => !keeps.has(b.id)).flatMap((b) => b.found).filter((id) => !stays.has(id)));
  const cids = (rule.cids ?? []).filter((id) => !goes.has(String(id)));
  if (cids.length === (rule.cids ?? []).length) return null;
  return rules.map((r) => (r === rule ? { ...r, cids } : r));
}

export type Taken =
  | { ok: true; planId: string; claim: string; kept: number; dropped: number; rules: Rule[] | null }
  | { ok: false; why: "gone" | "taken" | "stale" };

/**
 * Steps 1 and 3: the new plan and the project's sentence. Returns the rules
 * the cut should now have (step 2 is the caller's, which holds the engine),
 * or null when the cut is not to be touched.
 *
 * "stale" when the plan the proposal was made against is no longer the
 * project's plan: something else changed it first, and a proposal about a
 * plan that has moved on is not taken blind.
 */
export async function takeProposal(db: D1Database, userId: string, projectId: string, id: string, rules: Rule[], now = Date.now()): Promise<Taken> {
  const p = await getProposal(db, projectId, id);
  if (!p) return { ok: false, why: "gone" };
  if (p.acceptedAt) return { ok: false, why: "taken" };
  const current = await planOf(db, projectId, userId);
  if (!current || current.id !== p.planId) return { ok: false, why: "stale" };
  const plan = await getPlan(db, p.planId, userId);
  if (!plan) return { ok: false, why: "gone" };

  /* Claimed before anything is written, so two presses make one plan. */
  const claimed = await db.prepare("UPDATE revisions SET accepted_at = ? WHERE id = ? AND project_id = ? AND accepted_at IS NULL").bind(now, id, projectId).run();
  if (!(claimed.meta?.changes ?? 0)) return { ok: false, why: "taken" };

  const keeps = new Set(p.keeps);
  const kept = plan.beats.filter((b) => keeps.has(b.id));
  const planId = ulid(now);
  await db.prepare("INSERT INTO plans (id, user_id, topic, claim, state, project_id, created_at) VALUES (?, ?, ?, ?, 'cut', ?, ?)").bind(planId, userId, plan.topic, p.claim, projectId, now).run();
  for (const [i, b] of kept.entries()) {
    await db
      .prepare("INSERT INTO plan_beats (id, plan_id, idx, role, name, need, kept, found) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(ulid(now + i + 1), planId, i, b.role, b.name, b.need, b.kept ? 1 : 0, JSON.stringify(b.found))
      .run();
  }
  await db.prepare("UPDATE revisions SET new_plan_id = ? WHERE id = ?").bind(planId, id).run();
  await db.prepare("UPDATE v2_projects SET brief = ?, updated_at = ? WHERE id = ? AND user_id = ?").bind(p.claim, now, projectId, userId).run();
  return { ok: true, planId, claim: p.claim, kept: kept.length, dropped: plan.beats.length - kept.length, rules: rulesAfter(rules, plan.beats, keeps) };
}

/** Which run looked again for a revision, once the route has started one. */
export async function setRevisionRun(db: D1Database, id: string, runId: string): Promise<void> {
  await db.prepare("UPDATE revisions SET run_id = ? WHERE id = ?").bind(runId, id).run();
}

/** What a person is told when a proposal can't be taken. */
/** The proposal's button. Taking a claim sends Scout, so it says the most that run may spend before the press. */
export const TAKE_AND_SEND = `Take this claim and send Scout again · up to ${SCOUT_CEILING}`;

export const NOT_TAKEN = {
  gone: "That proposal isn't here any more. Ask again what the finds argue.",
  taken: "That one has already been taken.",
  stale: "The plan has changed since that was proposed. Ask again what the finds argue.",
} as const;

/** What the board says after a proposal is taken, or isn't, by the word the route came back with. */
export const TOOK_SAYS: Record<string, string> = {
  changed: "The claim is changed, the cut follows it, and Scout is looking again. Undo in the cut puts the moments back.",
  kept: "The claim is changed and Scout is looking again. The cut is as it was.",
  empty: "The claim is changed and Scout is looking again. The cut was left alone: taking those moments out would have left nothing in it.",
  ...NOT_TAKEN,
};
export const tookSays = (word: string | undefined): string | null => (word && Object.hasOwn(TOOK_SAYS, word) ? TOOK_SAYS[word] : null);
