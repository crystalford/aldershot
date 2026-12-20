/**
 * "CUT WHERE I ASKED": a moment that holds a spoken instruction to cut is a
 * take the speaker threw away out loud, and the rule takes it out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { momentTags, REDO } from "../src/moment-tags.ts";
import { CUT_WHERE_ASKED, parseRules } from "../src/rule-parse.ts";
import { compute, type Rule } from "../src/rules.ts";

test("the spoken instructions are found, and ordinary speech isn't taken for one", () => {
  for (const s of ["no wait, strike that", "Can we cut that? I lost it", "ugh, let's do that again", "let me say that again properly", "scratch that", "edit that out please", "cut this bit out"]) {
    assert.ok(momentTags({ quote: s }).includes("redo"), s);
  }
  for (const s of ["I cut the cable that day", "we did that again in March", "she struck that deal", "cut the onions"]) assert.ok(!REDO.test(s), s);
});

test("the chip's sentence is the rule, and the rule takes those moments out and switches off", () => {
  const page = readFileSync("src/ui/pages/cut.ts", "utf8");
  const says = /ask\("Cut where I asked", "([^"]+)"\)/.exec(page)![1];
  assert.deepEqual(parseRules(says).rules, [{ kind: "drop", tag: "redo", on: true, text: "Cut where I said to cut it." }]);
  for (const s of ["cut where I asked", "lose the retakes"]) assert.ok(CUT_WHERE_ASKED.test(s), s);
  assert.ok(!CUT_WHERE_ASKED.test("a cut about where I grew up"));
  const set = { CLIPS: [
    { id: "a", src: "A", ts: "0:10", dur: 10, tags: momentTags({ quote: "The kettle was in the books box, no, strike that" }), text: "x" },
    { id: "b", src: "A", ts: "0:30", dur: 10, tags: momentTags({ quote: "The kettle was in the box marked books." }), text: "y" },
  ], STRANDS: [] as string[] };
  const keep: Rule = { id: "k", kind: "keep", tag: "core", on: true };
  const redo: Rule = { id: "r-drop-redo", kind: "drop", tag: "redo", on: true };
  const ids = (rules: Rule[]) => compute(rules, { set }).rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id));
  assert.deepEqual(ids([keep]), ["a", "b"]);
  assert.deepEqual(ids([keep, redo]), ["b"]);
  assert.deepEqual(ids([keep, { ...redo, on: false }]), ["a", "b"]);
});
