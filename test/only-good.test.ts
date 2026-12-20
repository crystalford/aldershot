/**
 * "KEEP ONLY THE GOOD BITS" (decision 55): the strong moments and no others,
 * as a rule you can switch off. It narrows like the subject rule does, and a
 * cut with both keeps what both allow.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRule, compute, effectLine, ruleKey, type Moment, type Rule } from "../src/rules.ts";
import { ONLY_GOOD, ONLY_GOOD_TEXT, parseRules } from "../src/rule-parse.ts";
import { readFileSync } from "node:fs";

const CLIPS: Moment[] = [
  { id: "a", src: "A", ts: "0:10", dur: 10, tags: ["core", "strong"], text: "About the kettle." },
  { id: "b", src: "A", ts: "1:00", dur: 10, tags: ["core", "strong"], text: "About the van." },
  { id: "c", src: "A", ts: "2:00", dur: 10, tags: ["core"], text: "The kettle again." },
  { id: "d", src: "A", ts: "3:00", dur: 10, tags: ["core"], text: "And the van." },
];
const set = { CLIPS, STRANDS: [] as string[] };
const KEEP: Rule = { id: "r-keep-core", kind: "keep", tag: "core", on: true };
const ORDER: Rule = { id: "r-order", kind: "order", order: "time", on: true };
const GOOD: Rule = { id: "r-about-strong", kind: "about", tag: "strong", on: true, text: ONLY_GOOD_TEXT };
const ABOUT: Rule = { id: "r-about", kind: "about", on: true, cids: ["a", "c"], text: "Only what’s about “the kettle”." };
const inCut = (rules: Rule[]) => compute(rules, { set }).rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id));

test("the sentence is the rule, by the words a person uses for it", () => {
  for (const s of ["keep only the good bits and cut everything else", "Just the best parts", "only the strongest moments please"]) {
    assert.deepEqual(parseRules(s).rules.filter((r) => r.kind === "about"), [{ kind: "about", tag: "strong", on: true, text: "Keep only the strong moments." }], s);
  }
  for (const s of ["the good bits of the trip", "only the van", "keep the strong ones", "only the best coffee in town"]) assert.ok(!ONLY_GOOD.test(s), s);
  assert.equal(ruleKey(GOOD), "r-about-strong", "its own name, beside a cut's subject rule");
  assert.equal(applyRule([ABOUT], GOOD).length, 2);
});

test("it keeps only the strong moments, says how many and how many it takes out, switches off, and narrows with the subject", () => {
  assert.deepEqual(inCut([KEEP, ORDER]), ["a", "b", "c", "d"]);
  assert.deepEqual(inCut([KEEP, ORDER, GOOD]), ["a", "b"]);
  assert.equal(compute([KEEP, ORDER, GOOD], { set }).st.find((m) => m.id === "c")!.dropId, "r-about-strong");
  assert.equal(effectLine([KEEP, ORDER, GOOD], GOOD, { set }), "2 moments are strong, and 2 others are out");
  assert.deepEqual(inCut([KEEP, ORDER, { ...GOOD, on: false }]), ["a", "b", "c", "d"]);
  /* Both: about the kettle, and good. Every one of them narrows, not only the first. */
  assert.deepEqual(inCut([KEEP, ORDER, ABOUT, GOOD]), ["a"]);
  assert.deepEqual(inCut([KEEP, ORDER, GOOD, ABOUT]), ["a"]);
  assert.match(readFileSync("src/ui/client.ts", "utf8"), /press\(findGood, "keep only the good bits and cut everything else"\)/, "the button says the sentence the rule is read from");
});

test("saying it again replaces it; a new subject replaces the subject and leaves it", () => {
  assert.deepEqual(applyRule([ABOUT, GOOD], { ...GOOD, text: "again" }).map((r) => [r.id, r.text]), [["r-about", ABOUT.text], ["r-about-strong", "again"]]);
  assert.deepEqual(applyRule([ABOUT, GOOD], { ...ABOUT, cids: ["b"] }).map((r) => r.id), ["r-about-strong", "r-about"]);
});
