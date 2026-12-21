/**
 * TAKING A REVISION — the loop's second turn.
 *
 * Acceptance in the person's terms: Scout's finds argue for a different
 * claim; the proposal has "Take this claim and send Scout again". Pressing
 * it makes the claim the video's, takes the moments only the dropped beats
 * found out of the cut (undo puts them back), and starts a Scout run with
 * the new claim. The plan they had is still there. Pressed twice, it
 * happens once.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getPlan } from "../src/plan-store.ts";
import { getProposal, NOT_TAKEN, PLAN_KEEP_RULE, planOf, rulesAfter, saveProposal, setRevisionRun, takeProposal, tookSays, TOOK_SAYS } from "../src/revise-store.ts";
import type { Rule } from "../src/rules.ts";
import { renderBoard } from "../src/ui/pages/board.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const RULES: Rule[] = [
  { id: PLAN_KEEP_RULE, kind: "keep", cids: ["k1", "k2", "k3", "k4"], on: true, text: "Keep what the plan found." },
  { id: "r-order", kind: "order", order: "given", on: true, text: "Run them as given." },
];
const BEATS = [{ id: "pb1", found: ["k1", "k2"] }, { id: "pb2", found: ["k2", "k3"] }, { id: "pb3", found: ["k4"] }];

test("the cut's rule after a revision: the moments only dropped beats found leave it; a moment a kept beat also found stays", () => {
  const next = rulesAfter(RULES, BEATS, new Set(["pb1"]))!;
  assert.deepEqual(next[0].cids, ["k1", "k2"], "k2 was found by a kept beat too");
  assert.deepEqual(next[1], RULES[1]);
  assert.deepEqual(RULES[0].cids, ["k1", "k2", "k3", "k4"], "the rules handed in are not changed");
  assert.deepEqual(rulesAfter(RULES, BEATS, new Set(["pb1", "pb3"]))![0].cids, ["k1", "k2", "k4"]);
  assert.deepEqual(rulesAfter(RULES, BEATS, new Set())![0].cids, []);
  /* Nothing leaves: nothing to do. And a cut whose plan rule the person replaced is theirs. */
  assert.equal(rulesAfter(RULES, BEATS, new Set(["pb1", "pb2", "pb3"])), null);
  assert.equal(rulesAfter([RULES[1]], BEATS, new Set(["pb1"])), null);
  assert.equal(rulesAfter([{ ...RULES[0], kind: "drop" }], BEATS, new Set(["pb1"])), null);
  assert.equal(rulesAfter([{ id: PLAN_KEEP_RULE, kind: "keep", tag: "core", on: true }], BEATS, new Set(["pb1"])), null);
});

function world() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, brief, created_at, updated_at) VALUES ('p1', 'u1', 't', 'essay', 'The old claim.', 1, 1)").run();
  raw.prepare("INSERT INTO plans (id, user_id, topic, claim, state, project_id, created_at) VALUES ('plan1', 'u1', 'the topic', 'The old claim.', 'cut', 'p1', 10)").run();
  const beat = (id: string, idx: number, found: string[], kept = 1) => raw.prepare("INSERT INTO plan_beats (id, plan_id, idx, role, name, need, kept, found) VALUES (?, 'plan1', ?, 'subject', ?, ?, ?, ?)").run(id, idx, `Beat ${id}`, `need ${id}`, kept, JSON.stringify(found));
  beat("pb1", 0, ["k1", "k2"]);
  beat("pb2", 1, ["k2", "k3"]);
  beat("pb3", 2, ["k4"], 0);
  return { raw, db };
}

test("taking a proposal: a new plan with the claim and the kept beats, the old plan untouched, the project's sentence changed, and the rules the cut should have", async () => {
  const { raw, db } = world();
  const id = await saveProposal(db, { projectId: "p1", planId: "plan1", claim: "The new claim.", why: "Three finds say so.", keeps: ["pb1", "pb3"] }, 100);
  assert.deepEqual(await getProposal(db, "p1", id), { id, projectId: "p1", planId: "plan1", claim: "The new claim.", why: "Three finds say so.", keeps: ["pb1", "pb3"], acceptedAt: null });
  assert.equal(await getProposal(db, "other", id), null, "another project's proposal is not here");

  const out = await takeProposal(db, "u1", "p1", id, RULES, 200);
  assert.ok(out.ok);
  if (!out.ok) return;
  assert.deepEqual([out.claim, out.kept, out.dropped], ["The new claim.", 2, 1]);
  assert.deepEqual(out.rules![0].cids, ["k1", "k2", "k4"]);
  /* The new plan is the project's plan now; the old one is as it was. */
  assert.deepEqual({ ...(await planOf(db, "p1", "u1")) }, { id: out.planId, claim: "The new claim." });
  const fresh = (await getPlan(db, out.planId, "u1"))!;
  assert.deepEqual([fresh.topic, fresh.claim, fresh.state, fresh.projectId], ["the topic", "The new claim.", "cut", "p1"]);
  assert.deepEqual(fresh.beats.map((b) => [b.idx, b.name, b.need, b.kept, b.found]), [[0, "Beat pb1", "need pb1", true, ["k1", "k2"]], [1, "Beat pb3", "need pb3", false, ["k4"]]], "a beat that was set aside comes over set aside");
  const old = (await getPlan(db, "plan1", "u1"))!;
  assert.deepEqual([old.claim, old.beats.length], ["The old claim.", 3]);
  assert.equal((raw.prepare("SELECT brief FROM v2_projects WHERE id = 'p1'").get() as { brief: string }).brief, "The new claim.");
  /* What it made is on the proposal, and the run that looked again once there is one. */
  await setRevisionRun(db, id, "run9");
  assert.deepEqual({ ...(raw.prepare("SELECT accepted_at, new_plan_id, run_id FROM revisions WHERE id = ?").get(id) as object) }, { accepted_at: 200, new_plan_id: out.planId, run_id: "run9" });

  /* Once. A second press, a proposal that isn't there, and one about a plan that has moved on. */
  assert.deepEqual(await takeProposal(db, "u1", "p1", id, RULES, 300), { ok: false, why: "taken" });
  assert.deepEqual(await takeProposal(db, "u1", "p1", "nope", RULES), { ok: false, why: "gone" });
  const late = await saveProposal(db, { projectId: "p1", planId: "plan1", claim: "A third claim.", why: "w", keeps: ["pb1"] }, 400);
  assert.deepEqual(await takeProposal(db, "u1", "p1", late, RULES, 500), { ok: false, why: "stale" }, "made against the plan that was replaced");
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM plans").get() as { n: number }).n, 2, "nothing refused made a plan");
  /* Somebody else can't take it. */
  const mine = await saveProposal(db, { projectId: "p1", planId: out.planId, claim: "Theirs?", why: "w", keeps: [] }, 600);
  assert.equal((await takeProposal(db, "u2", "p1", mine, RULES, 700)).ok, false);
  assert.equal((raw.prepare("SELECT brief FROM v2_projects WHERE id = 'p1'").get() as { brief: string }).brief, "The new claim.");
});

test("two presses at once make one plan; and a proposal whose keeps can't be read keeps nothing", async () => {
  const { raw, db } = world();
  const id = await saveProposal(db, { projectId: "p1", planId: "plan1", claim: "The new claim.", why: "w", keeps: ["pb2"] }, 100);
  const both = await Promise.all([takeProposal(db, "u1", "p1", id, RULES, 200), takeProposal(db, "u1", "p1", id, RULES, 200)]);
  assert.equal(both.filter((b) => b.ok).length, 1);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM plans").get() as { n: number }).n, 2);
  const w2 = world();
  const bad = await saveProposal(w2.db, { projectId: "p1", planId: "plan1", claim: "c", why: "w", keeps: [] }, 100);
  w2.raw.prepare("UPDATE revisions SET keeps = 'not json' WHERE id = ?").run(bad);
  assert.deepEqual((await getProposal(w2.db, "p1", bad))!.keeps, []);
});

test("what the board says afterwards, by the word the route came back with; and the route does the four things in order", () => {
  assert.equal(tookSays("changed"), "The claim is changed, the cut follows it, and Scout is looking again. Undo in the cut puts the moments back.");
  assert.equal(tookSays("kept"), "The claim is changed and Scout is looking again. The cut is as it was.");
  assert.match(tookSays("empty")!, /The cut was left alone/);
  assert.deepEqual([tookSays("gone"), tookSays("taken"), tookSays("stale")], [NOT_TAKEN.gone, NOT_TAKEN.taken, NOT_TAKEN.stale]);
  assert.deepEqual([tookSays(undefined), tookSays(""), tookSays("toString"), tookSays("nonsense")], [null, null, null, null]);
  assert.equal(Object.keys(TOOK_SAYS).length, 6);
  const board = (took: string | null) => renderBoard({ projectId: "p1", brief: "b", beats: [], rows: [], missions: [], verifiedMoments: 0, crowdRows: 0, took } as never);
  assert.match(board(TOOK_SAYS.changed), /class="board-took" data-content role="status"[^>]*>The claim is changed, the cut follows it/);
  assert.ok(!board(null).includes("board-took"));
  /* Said on a board with beats as on one with none: both of the page's two ways out carry it. */
  assert.equal(readFileSync(join(import.meta.dirname, "..", "src", "ui", "pages", "board.ts"), "utf8").match(/header \+ working \+ night \+ readSaid \+ took \+/g)!.length, 2);
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = src.slice(src.indexOf('app.post("/api/projects/:id/revise/:rid/accept"'), src.indexOf('app.get("/p/:id/scout", scoutBoard)'));
  const at = (s: string) => { const i = route.indexOf(s); assert.ok(i > 0, s); return i; };
  assert.ok(at("getProject(c.env.DB") < at("takeProposal(") && at("takeProposal(") < at("recomputeFromRules(") && at("recomputeFromRules(") < at("saveRules(") && at("saveRules(") < at('createRun(c.env.DB, { projectId: project.id, trigger: "revision", brief: taken.claim })'));
  assert.match(route, /if \(!taken\.ok\) return c\.redirect\(`\$\{board\}\?took=\$\{taken\.why\}`, 303\);/, "nothing is cut and nobody is sent when it wasn't taken");
  assert.match(route, /undo: \{ cuts: null, order: null, rules: JSON\.stringify\(before\) \}/, "the pass can be undone to the rules as they were");
  assert.match(route, /if \(out\) \{[\s\S]*\} else cut = "empty";/, "a cut that would be left with nothing is not made");
  /* The proposal is kept when it is made, with the plan's own beat ids; and every lookup of a project's plan takes the newest. */
  const propose = src.slice(src.indexOf('app.post("/api/projects/:id/revise", '), src.indexOf('app.post("/api/projects/:id/revise/:rid/accept"'));
  assert.match(propose, /keeps: beatRefs\.filter\(\(b\) => keeps\.has\(b\.ref\)\)\.map\(\(b\) => b\.id\),/);
  assert.match(propose, /ORDER BY created_at DESC, id DESC LIMIT 1/);
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  assert.ok(client.includes('take.action = "/api/projects/" + btn.getAttribute("data-project") + "/revise/" + body.revision.id + "/accept";'));
  assert.ok(client.includes("go.textContent = body.revision.take;"));
});
