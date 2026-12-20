/**
 * WHAT THE CONVERSATION SAYS IT UNDERSTANDS, IT UNDERSTANDS — and saying a
 * rule again never costs a cut its rules.
 *
 * In the person's terms: when a sentence changes nothing, the conversation
 * lists phrases that would. Type any of them and the cut changes. Say a
 * rule you had switched off and it comes back on. Whatever you type, the
 * cut's rules are never lost.
 *
 * What was wrong (11 Dec 2026, found by saying every phrase on that list
 * to a cut): "hooks in 2s", "no politics", "we need 8" and "end on where
 * you land it" were on the list and were answered with the list. And
 * switching "Take out the hellos" off, then typing "take out the hellos",
 * answered 500 and left the cut with no rules at all: the same rule was
 * added a second time under the same name, and the save deleted the old
 * rules before finding it could not write the new ones.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { editShapes } from "../src/brief.ts";
import { loadRules, saveRules } from "../src/rule-store.ts";
import { parseRules, WHAT_PARSES } from "../src/rule-parse.ts";
import { applyRule, ruleKey, type Rule } from "../src/rules.ts";
import { fakeD1 } from "./helpers/fake-d1.ts";

const read = (text: string) => {
  const own = parseRules(text).rules;
  return [...own, ...editShapes(text, own)];
};
const shape = (text: string) => read(text).map((r) => [r.kind, r.tag ?? r.words?.join("+") ?? r.n ?? r.order ?? r.secs ?? ""]);

test("every phrase the conversation offers is one it reads", () => {
  const offered = WHAT_PARSES.flatMap((line) => [...line.matchAll(/“([^”]+)”/g)].map((m) => m[1]!));
  assert.ok(offered.length >= 16, "the phrases are where this test looks for them");
  for (const phrase of offered) assert.ok(read(phrase).length > 0, `“${phrase}” is offered and makes no rule`);
  assert.ok(!offered.includes("end on where you land it"));
});

test("the shorts shapes, said in the conversation", () => {
  assert.deepEqual(read("hooks in 2s"), [{ kind: "hook", secs: 2, on: true, text: "Hooks in 2s." }]);
  assert.deepEqual(read("we need 8"), [{ kind: "count", n: 8, on: true, text: "We need 8." }]);
  assert.deepEqual(read("give me five"), [{ kind: "count", n: 5, on: true, text: "Give me five." }]);
  assert.deepEqual(read("no politics"), [{ kind: "drop", words: ["politics"], on: true, text: "No politics." }]);
  assert.deepEqual(shape("no politics, no work stuff"), [["drop", "politics"], ["drop", "work+stuff"]]);
  assert.deepEqual(shape("nothing about the landlord"), [["drop", "landlord"]]);
  /* Beside the conversation's own patterns, in one sentence. */
  assert.deepEqual(shape("no politics and keep it under 90 seconds"), [["cap", 90], ["drop", "politics"]]);
  /* A subject that names a kind of moment is that kind's rule, once. */
  assert.deepEqual(read("no hellos"), [{ kind: "drop", tag: "housekeeping", on: true, text: "No hellos." }]);
  assert.deepEqual(shape("take out the hellos, no hellos"), [["drop", "housekeeping"]]);
  /* Nothing for a hook or a count of none. */
  assert.deepEqual(read("hooks in 0s"), []);
  assert.deepEqual(read("we need 0"), []);
});

test("talk is not a rule: a number that is a length, the no of conversation, a no in the middle of a thought", () => {
  assert.deepEqual(shape("about 90 seconds"), [["cap", 90]], "a length, and no count of ninety");
  assert.deepEqual(shape("keep it to about 90 seconds"), [["cap", 90]]);
  assert.deepEqual(shape("I want 3 minutes of it"), [["cap", 180]]);
  assert.deepEqual(shape("no more than two minutes"), [["cap", 120]]);
  assert.deepEqual(shape("no more hedging"), [["drop", "hedge"]]);
  for (const talk of ["no idea, try again", "no idea what to do", "no", "no way", "no thanks", "there is no way that works", "I have no kettle left to give", "no one thing stands out"]) assert.deepEqual(read(talk), [], talk);
  /* A subject is a few words and then the clause ends: a sentence that merely opens on "no" is not one. */
  assert.deepEqual(read("no kettle left to give anyone"), []);
  /* And "no" in the middle of a statement is a statement: only a clause that opens on it asks for something. */
  assert.deepEqual(read("there is no kettle"), []);
  assert.deepEqual(shape("keep the hard lines, no kettle"), [["keep", "strong"], ["drop", "kettle"]]);
  /* "20–40s" is still read as it always was here: a length for the cut. */
  assert.deepEqual(shape("20–40s"), [["cap", 40]]);
});

test("a rule's name tells subjects apart, and saying a rule again is that rule, switched back on where it was", () => {
  assert.equal(ruleKey({ kind: "drop", words: ["politics"], on: true }), "r-drop-w-politics");
  assert.equal(ruleKey({ kind: "drop", words: ["Work", "stuff"], on: true }), "r-drop-w-work-stuff");
  assert.notEqual(ruleKey({ kind: "drop", words: ["politics"], on: true }), ruleKey({ kind: "drop", words: ["kettle"], on: true }));
  assert.equal(ruleKey({ kind: "drop", tag: "housekeeping", on: true }), "r-drop-housekeeping", "a rule about a kind of moment is named as it was");
  const board: Rule[] = [
    { id: "r-keep-core", kind: "keep", tag: "core", on: true },
    { id: "r-drop-housekeeping", kind: "drop", tag: "housekeeping", on: false, retired: true, text: "Take out the hellos and the mic checks." },
    { id: "r-order", kind: "order", order: "strand", on: true },
  ];
  const said = { kind: "drop" as const, tag: "housekeeping", on: true, text: "take out the hellos" };
  const next = applyRule(board, { ...said, id: ruleKey(said) });
  assert.deepEqual(next.map((r) => r.id), ["r-keep-core", "r-drop-housekeeping", "r-order"], "no second rule, and it has not moved");
  assert.deepEqual(next[1], { id: "r-drop-housekeeping", kind: "drop", tag: "housekeeping", on: true, text: "take out the hellos" });
  assert.equal(board[1]!.on, false, "the list handed in is not changed");
  /* Two subjects are two rules; the same subject twice is one. */
  let rules = board;
  for (const r of read("no politics, no work stuff")) rules = applyRule(rules, { ...r, id: ruleKey(r) });
  for (const r of read("no politics")) rules = applyRule(rules, { ...r, id: ruleKey(r) });
  assert.deepEqual(rules.map((r) => r.id), ["r-keep-core", "r-drop-housekeeping", "r-order", "r-drop-w-politics", "r-drop-w-work-stuff"]);
});

function store() {
  const raw = new DatabaseSync(":memory:");
  /* The table as src/schema.ts has it, with the constraint that refused the save. */
  raw.exec("CREATE TABLE IF NOT EXISTS rules (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, key TEXT NOT NULL, idx INTEGER NOT NULL, kind TEXT NOT NULL, on_ INTEGER NOT NULL, text TEXT, tag TEXT, clip_ids TEXT, ord TEXT, secs REAL, params TEXT, hand INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, UNIQUE(project_id, idx), UNIQUE(project_id, key))");
  return { raw, db: fakeD1(raw) as unknown as D1Database };
}
const BOARD: Rule[] = [
  { id: "r-keep-core", kind: "keep", tag: "core", on: true, text: "Keep the parts where you're working something out." },
  { id: "r-drop-housekeeping", kind: "drop", tag: "housekeeping", on: false, text: "Take out the hellos and the mic checks." },
];

test("ACCEPTANCE: a save that can't be made leaves the rules that were there", async () => {
  const { raw, db } = store();
  await saveRules(db, "p1", BOARD);
  const twice: Rule[] = [...BOARD, { id: "r-drop-housekeeping", kind: "drop", tag: "housekeeping", on: true, text: "take out the hellos" }];
  await assert.rejects(() => saveRules(db, "p1", twice), /two rules are named "r-drop-housekeeping"/);
  assert.deepEqual((await loadRules(db, "p1")).map((r) => r.id), ["r-keep-core", "r-drop-housekeeping"], "refused before anything was deleted");
  /* And a save the table itself refuses, part-way, is undone whole: the delete and the inserts are one batch. */
  raw.exec("CREATE TRIGGER no_caps BEFORE INSERT ON rules WHEN NEW.kind = 'cap' BEGIN SELECT RAISE(ABORT, 'refused'); END");
  await assert.rejects(() => saveRules(db, "p1", [BOARD[0]!, { id: "r-cap", kind: "cap", secs: 60, on: true }]));
  assert.deepEqual((await loadRules(db, "p1")).map((r) => r.id), ["r-keep-core", "r-drop-housekeeping"], "the old rules are still there");
  raw.exec("DROP TRIGGER no_caps");
  /* An honest save still replaces the list, and an empty one clears it. */
  await saveRules(db, "p1", [BOARD[0]!]);
  assert.deepEqual((await loadRules(db, "p1")).map((r) => r.id), ["r-keep-core"]);
  await saveRules(db, "p1", []);
  assert.deepEqual(await loadRules(db, "p1"), []);
});

test("ACCEPTANCE: switch a rule off, say it again, and the cut has the same rules with that one back on", async () => {
  const { db } = store();
  await saveRules(db, "p1", BOARD);
  let next = await loadRules(db, "p1");
  for (const r of read("take out the hellos")) next = applyRule(next, { ...r, id: ruleKey(r) });
  await saveRules(db, "p1", next);
  const after = await loadRules(db, "p1");
  assert.deepEqual(after.map((r) => [r.id, r.on]), [["r-keep-core", true], ["r-drop-housekeeping", true]]);
  /* And two subjects kept out, said in one sentence, are both saved. */
  for (const r of read("no politics, no work stuff")) next = applyRule(next, { ...r, id: ruleKey(r) });
  await saveRules(db, "p1", next);
  assert.deepEqual((await loadRules(db, "p1")).map((r) => r.words?.join("+")).filter(Boolean), ["politics", "work+stuff"]);
});
