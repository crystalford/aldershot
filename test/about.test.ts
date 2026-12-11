/**
 * WHAT A CUT IS ABOUT — the subject of its sentence, as a rule.
 *
 * In the person's terms: say "the kettle" and the cut is the moments about
 * the kettle. Press anything afterwards (an order, a moment, the closer)
 * and it is still about the kettle, in the same order. The Rules tab says
 * "Only what's about “the kettle”." and how many moments that leaves out;
 * switch it off and the cut is all of its footage through the other rules.
 *
 * What was wrong: the first cut was what the sentence's search found, and
 * nothing kept that, so the first press of anything re-made the cut from
 * all of its footage, about everything, in another order.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { aboutRule, aboutWords, namedBy } from "../src/about.ts";
import { assembleFromLibrary, cutPool, previewFromRules, SUBJECT_ONLY } from "../src/assemble.ts";
import type { Env } from "../src/env.ts";
import { carryRules } from "../src/recipe.ts";
import { loadRules } from "../src/rule-store.ts";
import { applyRule, compute, effectLine, ruleKey, type Moment, type Rule } from "../src/rules.ts";
import { getBeats } from "../src/projects.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const F = (ids: string[]) => ids.map((id) => ({ id }));

test("the rule: the sentence, and the moments its search found; none when the search narrowed nothing or was no search", () => {
  const r = aboutRule("the kettle", F(["a", "b", "c"]), F(["b", "a"]), "words")!;
  assert.deepEqual(r, { id: "r-about", kind: "about", on: true, cids: ["b", "a"], text: "Only what’s about “the kettle”." });
  assert.equal(ruleKey(r), "r-about");
  assert.equal(aboutRule("the kettle", F(["a", "b"]), F(["b", "a"]), "meaning"), null, "it found all of the footage: a rule about nothing");
  assert.equal(aboutRule("the kettle", F(["a", "b", "c"]), F(["a"]), "recent"), null, "nothing matched, and the most recent stood in");
  assert.equal(aboutRule("the kettle", F(["a", "b", "c"]), [], "words"), null);
  assert.ok(aboutRule("the kettle", F(["a", "b", "c"]), F(["a"]), "meaning"));
  assert.equal(aboutWords("  the   kettle "), "the kettle");
  assert.equal(aboutWords("a cut about “the kettle” and \"the van\""), "a cut about the kettle and the van", "its own quote marks would close the rule's");
  assert.equal(aboutWords("everything I said about moving house and the eleven days it took to find the kettle in the end"), "everything I said about moving house and the eleven days it…");
  /* One a cut, and it doesn't travel to other footage: it names moments. */
  const twice = applyRule(applyRule([], r), { ...r, cids: ["c"] });
  assert.deepEqual(twice.map((x) => x.cids), [["c"]]);
  assert.deepEqual(carryRules([r, { id: "k", kind: "keep", tag: "core", on: true }]).map((x) => x.kind), ["keep"]);
});

test("every moment a cut's rules name, on or off", () => {
  assert.deepEqual(namedBy([{ id: 1, kind: "about", on: true, cids: ["a", "b"] }, { id: 2, kind: "keep", on: false, hand: true, cid: "c" }, { id: 3, kind: "keep", on: true, tag: "core" }, { id: 4, kind: "close", on: true, cid: "a" }]), ["a", "b", "c"]);
  assert.deepEqual(namedBy([]), []);
});

const CLIPS: Moment[] = [
  { id: "a", src: "A", ts: "0:10", dur: 10, tags: ["core"], text: "About the kettle." },
  { id: "b", src: "A", ts: "1:00", dur: 10, tags: ["core"], text: "About the van." },
  { id: "c", src: "A", ts: "2:00", dur: 10, tags: ["core"], text: "The kettle again." },
  { id: "d", src: "A", ts: "3:00", dur: 10, tags: ["housekeeping"], text: "Hello, kettle fans." },
];
const set = { CLIPS, STRANDS: [] as string[] };
const KEEP: Rule = { id: "r-keep-core", kind: "keep", tag: "core", on: true };
const ORDER: Rule = { id: "r-order", kind: "order", order: "time", on: true };
const ABOUT: Rule = { id: "r-about", kind: "about", on: true, cids: ["a", "c", "d"], text: "Only what’s about “the kettle”." };
const inCut = (rules: Rule[]) => compute(rules, { set }).rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id));

test("in the engine: it only narrows what the other rules kept, says so on each moment it took out, and a hand decision overrides it", () => {
  assert.deepEqual(inCut([KEEP, ORDER]), ["a", "b", "c"]);
  assert.deepEqual(inCut([ABOUT, KEEP, ORDER]), ["a", "c"], "the van is out; the hello it names is not kept by being named");
  const st = compute([ABOUT, KEEP, ORDER], { set }).st;
  assert.equal(st.find((m) => m.id === "b")!.dropId, "r-about");
  assert.equal(st.find((m) => m.id === "d")!.dropId, null, "nothing kept it, so nothing took it out");
  assert.deepEqual(inCut([{ ...ABOUT, on: false }, KEEP, ORDER]), ["a", "b", "c"], "switched off, the cut is its footage through the other rules");
  const hand: Rule = { id: "h", kind: "keep", cid: "b", hand: true, on: true };
  assert.deepEqual(inCut([ABOUT, KEEP, ORDER, hand]), ["a", "b", "c"]);
  /* A length is cut from the subject's moments, not from everything: 25 seconds of a 20-second subject drops nothing. */
  const cap: Rule = { id: "cap", kind: "cap", secs: 25, on: true };
  assert.deepEqual(inCut([ABOUT, KEEP, ORDER, cap]), ["a", "c"]);
  assert.equal(compute([ABOUT, KEEP, ORDER, cap], { set }).st.find((m) => m.id === "b")!.dropId, "r-about");
  /* What the rules pane says of it. */
  const rules = [ABOUT, KEEP, ORDER];
  assert.equal(effectLine(rules, ABOUT, { set }), "3 moments are about it, and 1 other is out");
  const all: Rule = { ...ABOUT, cids: ["a", "b", "c"] };
  assert.equal(effectLine([all, KEEP, ORDER], all, { set }), "3 moments are about it");
  const one: Rule = { ...ABOUT, cids: ["a"] };
  assert.equal(effectLine([one, KEEP, ORDER], one, { set }), "1 moment is about it, and 2 others are out");
});

function library() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  raw.exec("CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, key TEXT NOT NULL, idx INTEGER NOT NULL, kind TEXT NOT NULL, on_ INTEGER NOT NULL, text TEXT, tag TEXT, clip_ids TEXT, ord TEXT, secs REAL, params TEXT, hand INTEGER, wins INTEGER, created_at INTEGER)");
  raw.exec("CREATE TABLE IF NOT EXISTS takes (id TEXT PRIMARY KEY, beat_id TEXT NOT NULL, r2_key TEXT NOT NULL, created_at INTEGER NOT NULL)");
  const source = (id: string, user = "u1") => raw.prepare("INSERT INTO sources (id, user_id, title, origin, r2_key, transcript_state, created_at) VALUES (?, ?, ?, 'upload', ?, 'ready', 1)").run(id, user, id, `${id}.mp4`);
  const moment = (id: string, src: string, at: number, quote: string, user = "u1") =>
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, frame_r2_key, kept, origin, created_at) VALUES (?, ?, ?, ?, ?, ?, 'f', 1, 'scan', ?)").run(id, user, src, at * 1000, at * 1000 + 8000, quote, at);
  return { raw, source, moment, db: fakeD1(raw) as unknown as D1Database, env: { DB: fakeD1(raw) } as unknown as Env };
}
/* Lines the rules keep: each is someone working something out. */
const KETTLE = (n: number) => `I think the kettle was in box ${n}, because I was working out where it went.`;
const OTHER = (n: number) => `I think the stairs were the problem on day ${n}, because I was working it out.`;

test("ACCEPTANCE: a cut about a subject is the same cut when it is re-made, in the same order, attached footage or the whole library", async () => {
  for (const scope of [["kitchen", "van"], null]) {
    const { source, moment, env, db } = library();
    source("kitchen");
    source("van");
    moment("k1", "kitchen", 10, KETTLE(1));
    moment("k2", "kitchen", 20, OTHER(2));
    moment("k3", "kitchen", 30, KETTLE(3));
    moment("v1", "van", 40, OTHER(4));
    moment("v2", "van", 50, KETTLE(5));
    const made = await assembleFromLibrary(env, { userId: "u1", brief: "the kettle", scope });
    assert.ok("projectId" in made, JSON.stringify(made));
    const rules = await loadRules(db, made.projectId);
    assert.equal(rules[0]!.kind, "about");
    assert.equal(rules[0]!.text, "Only what’s about “the kettle”.");
    assert.deepEqual([...(rules[0]!.cids ?? [])].map(String).sort(), ["k1", "k3", "v2"]);
    const first = (await getBeats(db, made.projectId)).map((b) => b.clip_id);
    assert.deepEqual([...first].sort(), ["k1", "k3", "v2"], "the first cut is what the sentence is about");
    /* Re-made from its rules, as any press does. */
    const again = await previewFromRules(env, { userId: "u1", rules, scope });
    assert.deepEqual(again!.moments.map((m) => m.id), first, "and the re-made cut is the same moments in the same order");
    /* An order away and back. */
    const flip = (o: "time" | "strand") => rules.map((r) => (r.kind === "order" ? { ...r, order: o } : r));
    const away = await previewFromRules(env, { userId: "u1", rules: flip("time"), scope });
    assert.deepEqual([...away!.moments.map((m) => m.id)].sort(), ["k1", "k3", "v2"], "still only the kettle, whatever the order");
    assert.deepEqual((await previewFromRules(env, { userId: "u1", rules: flip("strand"), scope }))!.moments.map((m) => m.id), first);
    /* Switched off, it is the footage through the other rules. */
    const off = await previewFromRules(env, { userId: "u1", rules: rules.map((r) => (r.kind === "about" ? { ...r, on: false } : r)), scope });
    assert.equal(off!.kept, 5);
  }
});

test("a cut of the whole library about something old stays about it after sixty newer moments are read", async () => {
  const { source, moment, env, db } = library();
  source("old");
  moment("o1", "old", 10, KETTLE(1));
  moment("o2", "old", 20, KETTLE(2));
  moment("o3", "old", 30, OTHER(3));
  const made = await assembleFromLibrary(env, { userId: "u1", brief: "the kettle" });
  assert.ok("projectId" in made, JSON.stringify(made));
  const rules = await loadRules(db, made.projectId);
  const first = (await getBeats(db, made.projectId)).map((b) => b.clip_id);
  assert.deepEqual([...first].sort(), ["o1", "o2"]);
  source("new");
  for (let i = 0; i < 70; i++) moment(`n${i}`, "new", 1000 + i, OTHER(i));
  const pool = await cutPool(db, "u1", null, namedBy(rules));
  assert.equal(pool.length, 62, "the newest sixty, and the two the rule names");
  assert.deepEqual(pool.slice(-2).map((m) => m.id), ["o2", "o1"]);
  const again = await previewFromRules(env, { userId: "u1", rules, scope: null });
  assert.deepEqual([...again!.moments.map((m) => m.id)].sort(), ["o1", "o2"], "the new footage is out by the rule, not in by default");
});

test("the moments a rule names are only ever the person's own, and only from the attached videos when videos are attached", async () => {
  const { source, moment, db } = library();
  source("mine");
  source("other");
  source("theirs", "u2");
  moment("m1", "mine", 10, "x");
  moment("x1", "other", 20, "x");
  moment("t1", "theirs", 30, "x", "u2");
  assert.deepEqual((await cutPool(db, "u1", ["mine"], ["x1", "t1", "m1", "nope"])).map((m) => m.id), ["m1"]);
  assert.deepEqual((await cutPool(db, "u1", null, ["t1", "nope"])).map((m) => m.id), ["x1", "m1"]);
});

test("no rule when the sentence's search found all of the footage: the cut is made as it was, and re-made the same", async () => {
  const { source, moment, env, db } = library();
  source("kitchen");
  moment("k1", "kitchen", 10, KETTLE(1));
  moment("k2", "kitchen", 20, KETTLE(2));
  const made = await assembleFromLibrary(env, { userId: "u1", brief: "the kettle", scope: ["kitchen"] });
  assert.ok("projectId" in made, JSON.stringify(made));
  const rules = await loadRules(db, made.projectId);
  assert.ok(!rules.some((r) => r.kind === "about"));
  const first = (await getBeats(db, made.projectId)).map((b) => b.clip_id);
  assert.deepEqual((await previewFromRules(env, { userId: "u1", rules, scope: ["kitchen"] }))!.moments.map((m) => m.id), first);
});

test("what the first sentence is told: what it was read as about, or that it was read as a subject; only a sentence that found nothing is told it changed nothing", async () => {
  const said = async (brief: string, lines: string[]) => {
    const { raw, source, moment, env } = library();
    source("kitchen");
    lines.forEach((q, i) => moment(`k${i}`, "kitchen", 10 + i * 10, q));
    const made = await assembleFromLibrary(env, { userId: "u1", brief, scope: ["kitchen"] });
    assert.ok("projectId" in made, JSON.stringify(made));
    return String((raw.prepare("SELECT result FROM passes WHERE project_id = ?").get(made.projectId) as { result: string }).result);
  };
  const narrowed = await said("the kettle", [KETTLE(1), OTHER(2)]);
  assert.ok(narrowed.endsWith(" — From what you typed: Only what’s about “the kettle”."), narrowed);
  const all = await said("the kettle", [KETTLE(1), KETTLE(2)]);
  assert.ok(all.endsWith(` — ${SUBJECT_ONLY}`), all);
  assert.equal(SUBJECT_ONLY, "Read as what it’s about. Nothing in it says how to cut it, so the usual rules made it.");
  assert.ok(!all.includes("Nothing in that changes the cut"));
  const none = await said("zebras", [KETTLE(1), KETTLE(2)]);
  assert.ok(none.includes(" · your most recent — Nothing in that changes the cut. What does: "), none);
});
