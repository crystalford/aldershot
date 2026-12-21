/**
 * THE LOOP (src/loop.ts): rivals kept alive, the weakest rewritten each
 * round, a new lead proposed and never applied, a stop after two quiet
 * rounds, no flipping back, and what a switch would cost.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { challenger, changed, FLIP_ROUNDS, freshReading, leadCost, leadCostSays, loopOf, loopSays, outranks, QUIET_STOP, runRound, saveLoop, weakest, type LiveAngle, type LoopState } from "../src/loop.ts";
import { verdict, type PricedAngle } from "../src/angles.ts";
import { renderPlan } from "../src/ui/pages/plan.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const beats = (n: number, p = "b") => Array.from({ length: n }, (_, i) => ({ role: "subject" as const, name: `${p}${i}`, need: `${p} need ${i}` }));
const angle = (id: string, claim: string, backed: number, total: number, lead = false): LiveAngle => ({ id, claim, take: "t", beats: beats(total, id), backed, missing: total - backed, ...verdict(backed, total), lead });
const START: LoopState = { round: 0, quiet: 0, stopped: false, left: [], challenger: null };

test("ranking, the challenger and the weakest", () => {
  assert.ok(outranks(angle("a", "A", 3, 4), angle("b", "B", 2, 4)));
  assert.ok(outranks(angle("a", "A", 2, 4), angle("b", "B", 3, 6)), "same share, fewer to find");
  const live = [angle("l", "Lead", 2, 4, true), angle("x", "X", 3, 4), angle("y", "Y", 4, 4), angle("z", "Z", 0, 4)];
  assert.equal(challenger(live)!.id, "y", "the best of those that outrank the lead");
  assert.equal(challenger(live, ["y"])!.id, "x", "not one the plan left recently");
  assert.equal(weakest(live)!.id, "z");
  assert.equal(weakest([angle("l", "Lead", 0, 4, true), angle("x", "X", 2, 4), angle("y", "Y", 3, 4)])!.id, "x", "never the lead, however weak");
  assert.equal(challenger([angle("l", "Lead", 4, 4, true), angle("x", "X", 3, 4)]), null);
  assert.deepEqual(freshReading([{ claim: "x!" }, { claim: "New one" }], live), { claim: "New one" }, "a reading already live, however it is punctuated, isn't new");
  assert.equal(changed([{ id: "a", backed: 1, band: "worth" }], [{ id: "a", backed: 1, band: "worth" }], null, null), false);
  assert.equal(changed([{ id: "a", backed: 1, band: "worth" }], [{ id: "a", backed: 2, band: "worth" }], null, null), true);
  assert.equal(changed([], [], null, "x"), true);
});

test("a round prices every angle again, rewrites the weakest, proposes and never applies, and stops after two quiet rounds", async () => {
  let footage = 2;
  const price = async (as: Array<Pick<PricedAngle, "claim" | "take" | "beats">>): Promise<PricedAngle[]> =>
    as.map((a) => {
      const backed = a.claim === "Rival" ? Math.min(footage, a.beats.length) : a.claim.startsWith("New") || a.claim === "Weak" ? 0 : 2;
      return { ...a, backed, missing: a.beats.length - backed, ...verdict(backed, a.beats.length) };
    });
  let n = 0;
  const readAgain = async () => [{ claim: "Lead", take: "t", beats: beats(4) }, { claim: `New ${++n}`, take: "t", beats: beats(4) }];
  const live = [angle("l", "Lead", 2, 4, true), angle("r", "Rival", 2, 4), angle("w", "Weak", 0, 4)];
  const one = await runRound(START, live, { price, readAgain });
  assert.equal(one.revised!.from, "Weak");
  assert.equal(one.revised!.to, "New 1", "the first new reading not already live");
  assert.equal(one.live.find((a) => a.lead)!.claim, "Lead", "the lead is never changed by a round");
  assert.equal(one.proposed, null);
  assert.equal(one.state.quiet, 1, "rewriting the weakest alone is a quiet round");
  const two = await runRound(one.state, one.live as LiveAngle[], { price, readAgain });
  assert.equal(two.state.quiet, 2);
  assert.equal(two.state.stopped, true, `stops after ${QUIET_STOP}`);
  footage = 4;
  const three = await runRound(two.state, two.live as LiveAngle[], { price, readAgain });
  assert.equal(three.proposed!.claim, "Rival", "more of it in the footage now");
  assert.equal(three.live.find((a) => a.lead)!.claim, "Lead", "proposed, not applied");
  assert.equal(three.state.quiet, 0);
  assert.equal(three.state.stopped, false);
  /* The plan left "Rival" a round ago: it is not proposed back; the loop waits. */
  const back = await runRound({ ...three.state, left: [{ claim: "Rival", round: three.state.round }] }, three.live as LiveAngle[], { price, readAgain });
  assert.equal(back.proposed, null);
  assert.equal(back.waiting, true);
  assert.ok(back.state.left.length === 1 && FLIP_ROUNDS >= 1);
});

test("what switching would cost: kept beats, asked again, your own now arguing the old claim, recorded takes", () => {
  const plan = [
    { id: "p1", need: "the kettle in the books box", byUser: false, kept: true },
    { id: "p2", need: "moving house took eleven days", byUser: false, kept: true },
    { id: "p3", need: "my grandmother on patience", byUser: true, kept: true },
    { id: "p4", need: "the van that broke down", byUser: false, kept: true },
    { id: "p5", need: "a dropped beat", byUser: false, kept: false },
    { id: "p6", need: "a line I wrote and recorded", byUser: true, kept: true },
  ];
  const next = [{ need: "the kettle packed in the books box" }, { need: "what eleven days of moving house cost" }];
  const c = leadCost(plan, next, (id) => (id === "p4" ? 2 : id === "p6" ? 1 : 0));
  assert.deepEqual(c, { keeps: 2, of: 5, rewrites: 0, pinned: 1, stranded: 3 }, "a beat you wrote and recorded is stranded: the take is the cost");
  assert.equal(leadCostSays(c), "Switching keeps 2 of your 5 beats. 1 you wrote yourself would argue the old claim. 3 recorded takes would need recording again.");
  assert.equal(leadCostSays({ keeps: 3, of: 3, rewrites: 0, pinned: 0, stranded: 0 }), "Switching keeps 3 of your 3 beats. Nothing you made is lost.");
  assert.equal(leadCostSays({ keeps: 1, of: 3, rewrites: 2, pinned: 0, stranded: 0 }), "Switching keeps 1 of your 3 beats. It asks 2 again.");
});

test("kept: live angles in order with the lead first; a rewritten one is retired, not deleted", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const saved = await saveLoop(db, "p1", START, [angle("l", "Lead", 2, 4, true), angle("r", "Rival", 3, 4)].map(({ id: _id, ...a }) => a), 1000);
  const got = await loopOf(db, "p1");
  assert.deepEqual(got!.live.map((a) => [a.claim, a.lead, a.backed]), [["Lead", true, 2], ["Rival", false, 3]]);
  await saveLoop(db, "p1", { ...START, round: 1 }, [saved[0], { ...angle("x", "New", 1, 4), id: undefined }], 2000);
  assert.deepEqual((await loopOf(db, "p1"))!.live.map((a) => a.claim), ["Lead", "New"]);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM plan_angles WHERE plan_id = 'p1'").get() as { n: number }).n, 3, "Rival is still there, retired");
  assert.equal((await loopOf(db, "p1"))!.state.round, 1);
  assert.equal(await loopOf(db, "nope"), null);
});

test("the page: one button before, then where it is, the angles with yours marked, and a proposal with its cost and its press", () => {
  const base = { id: "p1", topic: "t", claim: "c", state: "beats", projectId: null, beats: [{ id: "b", role: "subject", name: "n", need: "x", kept: true, found: 0, backed: null, gap: null, byUser: false, advice: null }] };
  const before = renderPlan({ ...base, loop: null } as never);
  assert.match(before, /<form method="post" action="\/plan\/p1\/loop"[^>]*><button[^>]*>Keep looking for a better angle</);
  const after = renderPlan({ ...base, loop: { says: loopSays(2, 1, false, false), live: [{ claim: "Mine", take: "", why: "w1", band: "worth", lead: true }, { claim: "Other", take: "", why: "w2", band: "strong", lead: false }], proposal: { claim: "Other", why: "4 of 4 beats", cost: "Switching keeps 1 of your 1 beat. Nothing you made is lost." }, stopped: false } } as never);
  assert.match(after, /Round 2, 1 in a row with no change\./);
  assert.match(after, /Yours · <\/span>Mine/);
  assert.match(after, /“Other”[\s\S]*?4 of 4 beats\. Switching keeps 1 of your 1 beat\.[\s\S]*?action="\/plan\/p1\/loop\/lead"[\s\S]*?Switch to this angle/);
  assert.match(after, /action="\/plan\/p1\/loop"[^>]*><button[^>]*>Run a round</);
  assert.equal(loopSays(4, 2, true, false), "Stopped after round 4: two rounds in a row changed nothing. Run another round if your footage has changed.");
  const index = readFileSync("src/index.ts", "utf8");
  const lead = index.slice(index.indexOf('app.post("/plan/:id/loop/lead"'), index.indexOf('app.post("/api/plans"'));
  assert.match(lead, /const planId = await createPlan\(/, "a new plan; the one you were on stays");
  assert.match(lead, /left: \[\.\.\.was\.state\.left, \{ claim: old\.claim, round: was\.state\.round \}\]/, "the lead it left is remembered, so it isn't proposed straight back");
});

test("a step is a job: the press queues one (never two at once), the queue runs it and says when it failed, and the page says a round is running", async () => {
  const { readFileSync } = await import("node:fs");
  const index = readFileSync("src/index.ts", "utf8");
  const route = index.slice(index.indexOf('app.post("/plan/:id/loop", async'), index.indexOf("/** Take the angle the loop proposes"));
  assert.match(route, /if \(!\(await loopJob\(c\.env\.DB, plan\.id\)\)\.running\) \{\s*const job = await createJob\(c\.env\.DB, \{ user_id: user\.id, type: "loop", ref_id: plan\.id \}\);\s*await dispatch\(c\.env, c\.executionCtx, \{ type: "loop", jobId: job\.id, userId: user\.id, planId: plan\.id \}\);/);
  assert.doesNotMatch(route, /runRound|draftAngles/, "nothing slow in the press");
  const queue = readFileSync("src/queue.ts", "utf8");
  assert.match(queue, /case "loop": \{[\s\S]{0,400}await loopStep\(env, msg\.userId, msg\.planId, stepper\(env\.DB, msg\.jobId, 5, 95\)\);[\s\S]{0,300}failJob\(env\.DB, msg\.jobId, "The round stopped before it finished\. Run it again\."\)/);
  const base = { id: "p1", topic: "t", claim: "c", state: "beats", projectId: null, beats: [{ id: "b", role: "subject", name: "n", need: "x", kept: true, found: 0, backed: null, gap: null, byUser: false, advice: null }] };
  const on = { running: true, step: "Looking for each beat in your footage: 3 of 12.", pct: 30, failed: null, since: 1000 };
  const starting = renderPlan({ ...base, loop: null, loopRun: on, now: 41000 } as never);
  assert.match(starting, /Starting the loop\.<\/span> Looking for each beat in your footage: 3 of 12\./, "the step it is on, said");
  assert.match(starting, /\(for 40 seconds\)/);
  assert.match(starting, /width:30%/, "a counted step has its bar");
  assert.doesNotMatch(starting, /Keep looking for a better angle</, "no second press while it starts");
  const live = { says: "Round 1.", live: [{ claim: "Mine", take: "", why: "w", band: "worth", lead: true }], proposal: null, stopped: false };
  assert.match(renderPlan({ ...base, loop: live, loopRun: on } as never), /A round is running\.<\/span> Looking for each beat/);
  assert.doesNotMatch(renderPlan({ ...base, loop: live, loopRun: on } as never), />Run a round</);
  assert.match(renderPlan({ ...base, loop: live, loopRun: { running: false, failed: "The round stopped before it finished. Run it again." } } as never), /The round stopped before it finished\. Run it again\.[\s\S]*>Run a round</);
});

test("the job's state, read back: running while queued or running, the error when it failed", async () => {
  const { loopJob } = await import("../src/loop-run.ts");
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const off = { running: false, step: null, pct: 0, failed: null, since: null };
  assert.deepEqual(await loopJob(db, "p1"), off);
  raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, created_at) VALUES ('j1', 'u', 'loop', 'p1', 'failed', 1)").run();
  assert.deepEqual(await loopJob(db, "p1"), { ...off, failed: "The round stopped before it finished." });
  raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, created_at) VALUES ('j2', 'u', 'loop', 'p1', 'queued', 2)").run();
  assert.deepEqual(await loopJob(db, "p1"), { running: true, step: "Waiting to start.", pct: 0, failed: null, since: 2 }, "the newest");
  raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, created_at) VALUES ('j3', 'u', 'score', 'p1', 'failed', 3)").run();
  assert.equal((await loopJob(db, "p1")).running, true, "only the loop's own");
});
