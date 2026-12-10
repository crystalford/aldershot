/**
 * THE EVIDENCE CHANGING THE PLAN'S MIND.
 *
 * PASS-4-BRIEF: "Scout fills a plan's gaps; it cannot change the plan's
 * mind." These pin the half that makes it able to — and, more importantly,
 * the refusals, because every way this goes wrong is a confident sentence.
 *
 * A revision is a model telling somebody their video is about something
 * else. It has to be right about WHY, honest about what it costs, and
 * incapable of citing a quote nobody said.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { costLine, parseRevision, priceRevision, takesByPlanBeat, unplacedLine, type Evidence } from "../src/revise.ts";
import { join } from "node:path";

const CURRENT = "the account came first and the engineering was fitted to it";

const ev: Evidence[] = [
  { ref: "r1", quote: "we wrote the mission before we could fly it", source: "a hearing" },
  { ref: "r2", quote: "the artist's impression came first", source: "a memo" },
];

const reply = (o: Record<string, unknown>) => ({ response: JSON.stringify(o) });

const ok = (over: Record<string, unknown> = {}) =>
  reply({
    changes: true,
    claim: "the pictures set the engineering, not the other way round",
    why: "both moments describe the image preceding the capability",
    drivenBy: ["r1", "r2"],
    ...over,
  });

/* ── Proposing ────────────────────────────────────────────────────────── */

test("a revision carries its claim, its reason and what drove it", () => {
  const r = parseRevision(ok(), ev, CURRENT);
  assert.ok(r);
  assert.equal(r.claim, "the pictures set the engineering, not the other way round");
  assert.match(r.why, /image preceding the capability/);
  assert.deepEqual(r.drivenBy, ["r1", "r2"]);
});

test("changes: false is no, whatever else came back", () => {
  /* A model that says no and fills the other fields anyway must not have
     its filled fields treated as a proposal. */
  assert.equal(parseRevision(ok({ changes: false }), ev, CURRENT), null);
  assert.equal(parseRevision(ok({ changes: "true" }), ev, CURRENT), null);
});

test("IT CANNOT CITE EVIDENCE THAT DOES NOT EXIST", () => {
  /*
   * The rule src/scout-reduce.ts enforces, here: the model gets short ids
   * and returns short ids, so a reference it invented resolves to nothing
   * our side and is dropped. A revision pointing at r9 when two rows were
   * sent is a revision citing a find nobody made.
   */
  const r = parseRevision(ok({ drivenBy: ["r1", "r9", "r404"] }), ev, CURRENT);
  assert.ok(r);
  assert.deepEqual(r.drivenBy, ["r1"], "invented refs must not survive");

  /* And one driven ONLY by invented refs is not a revision at all. */
  assert.equal(parseRevision(ok({ drivenBy: ["r9"] }), ev, CURRENT), null);
});

test("a revision driven by nothing is an opinion, not a revision", () => {
  assert.equal(parseRevision(ok({ drivenBy: [] }), ev, CURRENT), null);
});

test("the same claim back is not a change of mind", () => {
  /* Including when it has been re-typed with different spacing and a full
     stop, which is what a model does when it has nothing to say. */
  assert.equal(parseRevision(ok({ claim: CURRENT }), ev, CURRENT), null);
  assert.equal(parseRevision(ok({ claim: `  ${CURRENT.toUpperCase()}.  ` }), ev, CURRENT), null);
});

test("a claim or a reason missing is not a proposal", () => {
  assert.equal(parseRevision(ok({ claim: "" }), ev, CURRENT), null);
  assert.equal(parseRevision(ok({ why: "   " }), ev, CURRENT), null);
});

test("an answer that is not JSON is no revision, not a crash", () => {
  assert.equal(parseRevision({ response: "I think it still holds, really" }, ev, CURRENT), null);
  assert.equal(parseRevision({}, ev, CURRENT), null);
});

test("the quotes go out and never come back", () => {
  /*
   * A revision is allowed to say WHICH moment changed its mind and not to
   * repeat what the moment said: the quote in the UI is read from our own
   * verified row, so there is no field here a fabricated quote could
   * arrive in. The schema is the enforcement, so the schema is what this
   * reads.
   */
  const src = readFileSync("src/revise.ts", "utf8");
  const schema = src.slice(src.indexOf("const SCHEMA"), src.indexOf("function systemPrompt"));
  for (const forbidden of ["quote", "t_start", "time", "timecode"]) {
    assert.ok(!schema.includes(forbidden), `the model can return a ${forbidden}`);
  }
});

/* ── What it would cost ───────────────────────────────────────────────── */

const beats = [
  { id: "b1", need: "the claim as made" },
  { id: "b2", need: "somebody answering it" },
  { id: "b3", need: "the aside about budgets" },
];

test("a revision that keeps everything costs nothing", () => {
  const cost = priceRevision(beats, () => true, () => 3);
  assert.equal(cost.kept, 3);
  assert.equal(cost.dropped, 0);
  assert.equal(cost.orphanedTakes, 0);
  assert.match(cost.says, /Every beat you have survives this/);
});

test("THE TAKES ARE COUNTED, BECAUSE THE TAKES ARE THE COST", () => {
  /*
   * The expensive question PASS-4 calls the sharpest in the brief: when the
   * thesis changes, what happens to work already done? A cut re-produces, a
   * beat re-produces from the claim, narration is written last and
   * regenerates. A RECORDED TAKE does not — invariant 6 calls a performance
   * "the one thing in this product you cannot re-make by pressing
   * something". So that is the number a person has to be given.
   */
  const takes: Record<string, number> = { b1: 0, b2: 2, b3: 1 };
  const cost = priceRevision(beats, (need) => need === "the claim as made", (id) => takes[id] ?? 0);

  assert.equal(cost.kept, 1);
  assert.equal(cost.dropped, 2);
  assert.equal(cost.orphanedTakes, 3, "both dropped beats' takes must be counted");
  assert.match(cost.says, /^3 takes you recorded/, "the takes have to lead the sentence");
});

test("dropped beats with no recordings say so plainly", () => {
  const cost = priceRevision(beats, (need) => need !== "the aside about budgets", () => 0);
  assert.equal(cost.dropped, 1);
  assert.match(cost.says, /Nothing you have recorded is affected/);
});

test("the sentence says the takes are KEPT, because nothing is deleted", () => {
  /*
   * Invariant 6. A take whose beat is gone is still a take you can hear —
   * what it stops being is part of THIS video, which is the true and much
   * smaller claim. "Lost" or "deleted" here would be the product lying
   * about its own strongest promise.
   */
  const says = costLine(1, 2, 3);
  assert.match(says, /kept and still playable/);
  for (const word of ["lost", "deleted", "destroyed", "gone forever"]) {
    assert.ok(!says.toLowerCase().includes(word), `the cost line said "${word}"`);
  }
});

test("one take reads as one take", () => {
  const says = costLine(2, 1, 1);
  assert.match(says, /1 take you recorded is for/);
  assert.match(says, /It is kept/);
  assert.ok(!says.includes("1 takes"));
});

test("pricing makes no model call", () => {
  const src = readFileSync("src/revise.ts", "utf8");
  const body = src.slice(src.indexOf("export function priceRevision"));
  const fn = body.slice(0, body.indexOf("\n}\n"));
  for (const forbidden of ["runRead", "resolveFor", "env.AI", "await"]) {
    assert.ok(!fn.includes(forbidden), `priceRevision reached for ${forbidden}`);
  }
});

test("no score reaches the person (invariant 3)", () => {
  for (const [k, d, t] of [[3, 0, 0], [1, 2, 3], [2, 1, 0], [0, 3, 1]]) {
    const says = costLine(k, d, t);
    assert.ok(!/%|\bscore\b|\bconfiden|\brating\b/i.test(says), `a score leaked: ${says}`);
    assert.ok(says.length > 20, "a cost with no sentence is a number on its own");
  }
});

/* ── Which beats survive ──────────────────────────────────────────────── */

const planBeats = [
  { ref: "b1", name: "the claim as made", need: "the line itself" },
  { ref: "b2", name: "the answer", need: "somebody answering it" },
];

test("the beats it keeps come back, and invented ones do not", () => {
  const r = parseRevision(ok({ keeps: ["b1", "b7"] }), ev, CURRENT, planBeats);
  assert.ok(r);
  assert.deepEqual(r.keeps, ["b1"], "a beat that does not exist cannot be kept");
});

test("A BEAT IT FORGOT IS DROPPED, WHICH OVER-REPORTS THE COST", () => {
  /*
   * The safe direction, deliberately. A model that forgets to list a beat
   * makes the revision look MORE expensive than it is, so the person is
   * warned about takes that were never really at risk. The opposite default
   * — assume kept unless named — would hide the one cost that cannot be
   * undone, which is the whole thing this module is careful about.
   */
  const r = parseRevision(ok({ keeps: [] }), ev, CURRENT, planBeats);
  assert.ok(r);
  assert.deepEqual(r.keeps, []);

  const cost = priceRevision(
    planBeats.map((b) => ({ id: b.ref, need: b.need })),
    (need) => r.keeps.includes(planBeats.find((b) => b.need === need)?.ref ?? ""),
    () => 1,
  );
  assert.equal(cost.dropped, 2);
  assert.equal(cost.orphanedTakes, 2);
});

/* ── which takes a change of claim would strand ──────────────────────── */

test("a take belongs to the plan beat that found the moment it is on; a line of your own goes with the moment before it", () => {
  const plan = [{ ref: "b1", found: ["k1", "k2"] }, { ref: "b2", found: ["k3", "k2"] }, { ref: "b3", found: [] }];
  const cut = [
    { id: "x0", idx: 0, clip_id: null },   // a line before any moment
    { id: "x1", idx: 1, clip_id: "k1" },
    { id: "x2", idx: 2, clip_id: null },   // said about k1
    { id: "x3", idx: 3, clip_id: "k3" },
    { id: "x4", idx: 4, clip_id: "k2" },   // found by b1 and b2: the first
    { id: "x5", idx: 5, clip_id: "hand" }, // put in by hand
    { id: "x6", idx: 6, clip_id: null },   // said about that
  ];
  const takes = new Map([["x0", 1], ["x1", 2], ["x2", 1], ["x3", 1], ["x4", 1], ["x5", 1], ["x6", 3], ["gone", 9]]);
  const { by, unplaced } = takesByPlanBeat(plan, cut, takes);
  assert.deepEqual([...by.entries()].sort(), [["b1", 4], ["b2", 1]]);
  assert.equal(unplaced, 5, "the line before any moment, the moment put in by hand, and what was said about it");
  /* The cut's order is what counts, however the rows came. */
  assert.deepEqual([...takesByPlanBeat(plan, [...cut].reverse(), takes).by.entries()].sort(), [["b1", 4], ["b2", 1]]);
  assert.deepEqual(takesByPlanBeat(plan, cut, new Map()), { by: new Map(), unplaced: 0 });
});

test("the price of a revision counts the takes on the beats it drops, and only those", () => {
  const plan = [{ ref: "b1", found: ["k1"] }, { ref: "b2", found: ["k2"] }];
  const cut = [{ id: "x1", idx: 0, clip_id: "k1" }, { id: "x2", idx: 1, clip_id: "k2" }, { id: "x3", idx: 2, clip_id: null }];
  const { by } = takesByPlanBeat(plan, cut, new Map([["x1", 2], ["x2", 1], ["x3", 2]]));
  const price = (keeps: string[]) => priceRevision([{ id: "b1", need: "one" }, { id: "b2", need: "two" }], (need) => keeps.includes(need), (ref) => by.get(ref) ?? 0);
  assert.equal(price(["one"]).orphanedTakes, 3);
  assert.match(price(["one"]).says, /^3 takes you recorded are for 1 beat this drops\. They are kept and still playable/);
  assert.equal(price(["two"]).orphanedTakes, 2);
  assert.equal(price(["one", "two"]).orphanedTakes, 0);
  assert.equal(price(["one", "two"]).says, "Every beat you have survives this — nothing you have recorded is affected.");
});

test("takes a change of claim doesn't decide are said as that, and not at all when there are none", () => {
  assert.equal(unplacedLine(0), "");
  assert.equal(unplacedLine(1), "1 other take in this cut is on lines the plan didn’t ask for, so a change of claim doesn’t decide it.");
  assert.equal(unplacedLine(4), "4 other takes in this cut are on lines the plan didn’t ask for, so a change of claim doesn’t decide them.");
  /* The route passes the real number, and the page no longer says it can't tell. */
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = src.slice(src.indexOf('app.post("/api/projects/:id/revise"'), src.indexOf('app.get("/p/:id/scout", scoutBoard)'));
  assert.match(route, /\(ref\) => placed\.by\.get\(ref\) \?\? 0,/);
  assert.doesNotMatch(route, /\(\) => 0,/);
  assert.match(route, /unplaced: unplacedLine\(placed\.unplaced\)/);
  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  assert.ok(!client.includes("is not tracked yet"));
  assert.ok(client.includes('cost.textContent = body.unplaced ? body.cost + " " + body.unplaced : body.cost;'));
});
