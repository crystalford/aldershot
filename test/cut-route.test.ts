/**
 * WHAT A SENTENCE ASKS OF THE CUT, when the patterns don't say
 * (src/cut-route.ts). Held here: the answer is closed — a choice outside its
 * kind is dropped, a length outside the window is dropped, an answer that
 * isn't the shape is nothing; every choice becomes the rule its canonical
 * words have always made; a contradiction is dropped rather than half
 * applied; the model is asked only when the patterns change nothing; and the
 * eval set holds only sentences the patterns miss.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonical, CUT_ROUTE_SCHEMA, cutRouteSystem, LENGTHS, lengthLabel, ORDERS, readChoices, rulesFrom, TAGS, type Choice } from "../src/cut-route.ts";
import { parseRules } from "../src/rule-parse.ts";
import { CAPABILITIES, resolveFor } from "../src/models.ts";

const wrap = (o: unknown) => ({ response: o });

test("the reader is closed: what fits its kind is kept, anything else is dropped, a wrong shape is nothing", () => {
  assert.deepEqual(readChoices(wrap({ rules: [{ kind: "drop", tag: "hedge", order: null, length: null }] })), [{ kind: "drop", tag: "hedge" }]);
  assert.deepEqual(readChoices(JSON.stringify({ rules: [{ kind: "cap", tag: null, order: null, length: "90 seconds" }] })), [{ kind: "cap", seconds: 90 }], "as text, too");
  assert.deepEqual(
    readChoices(wrap({ rules: [
      { kind: "drop", tag: "politics" },
      { kind: "keep", tag: null },
      { kind: "order", order: "random" },
      { kind: "cap", length: "7 minutes" },
      { kind: "cap", seconds: 90 },
      { kind: "cap", length: 90 },
      { kind: "move", tag: "hedge" },
      { kind: "order", order: "strand" },
    ] })),
    [{ kind: "order", order: "strand" }],
  );
  assert.deepEqual(readChoices(wrap({ rules: [] })), []);
  assert.equal(readChoices(wrap({ intent: "drop" })), null);
  assert.equal(readChoices("not json"), null);
  /* Never more than four, whatever comes back. */
  assert.equal(readChoices(wrap({ rules: Array(9).fill({ kind: "order", order: "time" }) }))!.length, 4);
});

test("every choice becomes the rule its words have always made", () => {
  const all: Choice[] = [
    ...TAGS.flatMap((tag) => [{ kind: "keep" as const, tag }, { kind: "drop" as const, tag }]),
    ...ORDERS.map((order) => ({ kind: "order" as const, order })),
    { kind: "cap", seconds: 90 },
    { kind: "cap", seconds: 120 },
  ];
  for (const c of all) {
    const made = parseRules(canonical(c)).rules;
    assert.equal(made.length, 1, canonical(c));
    const r = made[0];
    assert.equal(r.kind, c.kind, canonical(c));
    if (c.tag) assert.equal(r.tag, c.tag);
    if (c.order) assert.equal(r.order, c.order);
    if (c.seconds) assert.equal(r.secs, c.seconds);
  }
  assert.equal(rulesFrom([{ kind: "cap", seconds: 120 }])[0].text, "Keep it under 2 minutes.", "the rules pane's own words");
});

test("a contradiction is dropped, and there is one order and one length", () => {
  assert.deepEqual(rulesFrom([{ kind: "drop", tag: "hedge" }, { kind: "keep", tag: "hedge" }, { kind: "drop", tag: "housekeeping" }]).map((r) => [r.kind, r.tag]), [["drop", "housekeeping"]]);
  assert.deepEqual(rulesFrom([{ kind: "order", order: "time" }, { kind: "order", order: "open" }]).map((r) => r.order), ["time"]);
  assert.deepEqual(rulesFrom([{ kind: "cap", seconds: 60 }, { kind: "cap", seconds: 90 }]).map((r) => r.secs), [60]);
  assert.equal(rulesFrom([{ kind: "drop", tag: "hedge" }, { kind: "drop", tag: "hedge" }]).length, 1);
});

test("the schema and the prompt name the same four tags and three orders the reader accepts", () => {
  const items = CUT_ROUTE_SCHEMA.schema.properties.rules.items.properties;
  assert.deepEqual(items.tag.enum.filter(Boolean), [...TAGS]);
  assert.deepEqual(items.order.enum.filter(Boolean), [...ORDERS]);
  assert.deepEqual(items.length.enum.filter(Boolean), LENGTHS.map(([l]) => l), "a length by name; no field takes a number");
  assert.ok(!JSON.stringify(CUT_ROUTE_SCHEMA).includes('"integer"') && !JSON.stringify(CUT_ROUTE_SCHEMA).includes('"number"'));
  for (const t of [...TAGS, ...ORDERS]) assert.ok(cutRouteSystem().includes(t), t);
  /* The same sentence, the same rule: temperature zero, which also lets the call cache keep the answer. */
  assert.equal(CAPABILITIES.rules.temperature, 0);
  /* The model that measured no wrong rule, and not the film's router. */
  assert.equal(resolveFor("rules", {}).id, "@cf/zai-org/glm-5.3");
  assert.equal(resolveFor("rules", {}).effort, "low");
});

test("the eval set: sentences the patterns miss, each with an answer the reader accepts", () => {
  const rows = readFileSync("eval/cut-route.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { said: string; rules: Choice[] });
  assert.ok(rows.length >= 30);
  for (const r of rows) {
    assert.deepEqual(parseRules(r.said).rules, [], `the patterns already answer “${r.said}”, so it measures nothing here`);
    const read = readChoices(wrap({ rules: r.rules.map((c) => ({ kind: c.kind, tag: c.tag ?? null, order: c.order ?? null, length: c.seconds ? lengthLabel(c.seconds) : null })) }));
    assert.deepEqual(read, r.rules, `“${r.said}” has an answer the reader would drop`);
    assert.equal(rulesFrom(r.rules).length, r.rules.length);
  }
  assert.ok(rows.filter((r) => !r.rules.length).length >= 8, "and enough that ask for nothing: a rule nobody asked for is the worse mistake");
});

test("asked only when the patterns change nothing, and a failure is no rule", () => {
  const index = readFileSync("src/index.ts", "utf8");
  assert.match(index, /const parsed = parseRules\(instruction\);\s*const asked = parsed\.rules\.length \? parsed : \{ rules: await routeCut\(c\.env, user\.id, instruction\), unparsed: \[instruction\] \};/);
  const src = readFileSync("src/cut-route.ts", "utf8");
  const call = src.slice(src.indexOf("export async function routeCut("));
  assert.match(call, /try \{[\s\S]*return rulesFrom\(readChoices\(out\.raw\) \?\? \[\]\);\s*\} catch \{\s*return \[\];\s*\}/);
  assert.match(call, /resolveFor\("rules", env\)/);
  assert.match(call, /callRouted\(\s*env,\s*"rules",/);
  assert.match(call, /promptVersion: CUT_ROUTE_VERSION/, "kept in the call cache under the sentence");
});
