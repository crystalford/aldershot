/**
 * "SAY IT ONCE" (src/retold.ts): each thing said more than once, in its best
 * telling, as a rule that switches off.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEAST, meaningWords, RETOLD_TAG, retellings, SAY_IT_ONCE } from "../src/retold.ts";
import { parseRules } from "../src/rule-parse.ts";
import { compute, ruleKey, toFootageSet, type Rule } from "../src/rules.ts";

const m = (id: string, quote: string, heat: number | null = 1, start = 0, len = 10_000) => ({ id, source_id: "v", quote, heat, start_ms: start, end_ms: start + len });

test("a moment that says most of what a better one says is a retelling; the hottest telling stays, then the longer, then the earlier", () => {
  const pool = [
    m("a", "The kettle was in a box marked books, which nobody would ever look in.", 1, 0),
    m("b", "Honestly the kettle was in the box marked books and nobody would look in it.", 3, 60_000),
    m("c", "Label the boxes by room and not by what you think is inside.", 2, 120_000),
    m("d", "So the kettle, in a box marked books.", 1, 180_000),
  ];
  assert.deepEqual([...retellings(pool)].sort(), ["a", "d"], "b is the hottest telling; c says something else");
  /* A tie on heat goes to the longer, then the earlier. */
  assert.deepEqual([...retellings([m("x", "kettle box marked books nobody looked", 1, 0, 5000), m("y", "kettle box marked books nobody looked", 1, 9000, 8000)])], ["x"]);
  assert.deepEqual([...retellings([m("x", "kettle box marked books nobody looked", 1, 9000), m("y", "kettle box marked books nobody looked", 1, 0)])], ["x"]);
  /* Some words in common is not the same thing said: under most of them, two moments. */
  assert.deepEqual([...retellings([m("s", "The kettle went missing for eleven days after moving"), m("t", "Moving house took eleven days and the boxes were everywhere")])], []);
  /* A shared phrase is not a retelling: too few words that carry meaning. */
  assert.equal(meaningWords("So I think the kettle, really").size < LEAST, true);
  assert.deepEqual([...retellings([m("p", "the kettle, really"), m("q", "the kettle, really")])], []);
});

test("the rule takes the retellings out and switches off; the sentence and the button read as it; the footage set carries the tag", () => {
  const pool = [m("a", "The kettle was in a box marked books, which nobody would ever look in.", 1, 0), m("b", "Honestly the kettle was in the box marked books and nobody would look in it.", 3, 60_000)];
  const retold = retellings(pool);
  const set = toFootageSet(pool, (x) => (retold.has(x.id) ? ["core", RETOLD_TAG] : ["core"]));
  const keep: Rule = { id: "k", kind: "keep", tag: "core", on: true };
  const once: Rule = { ...SAY_IT_ONCE, id: ruleKey(SAY_IT_ONCE) };
  const ids = (rules: Rule[]) => compute(rules, { set }).rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id));
  assert.deepEqual(ids([keep]), ["a", "b"]);
  assert.deepEqual(ids([keep, once]), ["b"]);
  assert.deepEqual(ids([keep, { ...once, on: false }]), ["a", "b"]);
  for (const s of ["I say the same thing more than once — keep the best telling and cut the rest", "say it once", "keep one telling of each"]) {
    assert.deepEqual(parseRules(s).rules.filter((r) => r.tag === RETOLD_TAG), [SAY_IT_ONCE], s);
  }
  assert.equal(parseRules("once upon a time").rules.some((r) => r.tag === RETOLD_TAG), false);
  assert.match(readFileSync("src/ui/pages/cut.ts", "utf8"), /ask\("Say it once", "I say the same thing more than once — keep the best telling and cut the rest"\)/);
  const fs = readFileSync("src/footage-set.ts", "utf8");
  assert.match(fs, /const retold = retellings\(pool\);/);
  assert.match(fs, /toFootageSet\(pool, tags,/);
});
