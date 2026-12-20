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
import { BRIEF_ROUTE_VERSION, canonical, CUT_ROUTE_SCHEMA, CUT_ROUTE_VERSION, cutRouteSystem, routeCut, LENGTHS, lengthLabel, ORDERS, readChoices, rulesFrom, TAGS, type Choice } from "../src/cut-route.ts";
import { parseRules } from "../src/rule-parse.ts";
import { CAPABILITIES, resolveFor } from "../src/models.ts";
import { targetFromBrief } from "../src/assemble.ts";
import { DatabaseSync } from "node:sqlite";
import { fakeD1 } from "./helpers/fake-d1.ts";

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
  assert.match(index, /const own = parseRules\(instruction\);[\s\S]{0,900}const read = \[\.\.\.own\.rules, \.\.\.halved, \.\.\.editShapes\(instruction, \[\.\.\.own\.rules, \.\.\.halved\]\)\];\s*const parsed = \{ rules: read, unparsed: read\.length \? \[\] : own\.unparsed \};\s*const editing = parsed\.rules\.length \? parsed : \{ rules: await routeCut\(c\.env, user\.id, instruction\), unparsed: \[instruction\] \};/);
  /* What a Story or a Supercut puts on screen is added after the editing is decided, so it never stops the model being asked (src/cut-marks.ts). */
  assert.match(index, /const shows = showsSaid\(instruction\);\s*const asked = shows\.length \? \{ rules: \[\.\.\.editing\.rules, \.\.\.shows\], unparsed: \[\] \} : editing;/);
  const src = readFileSync("src/cut-route.ts", "utf8");
  const call = src.slice(src.indexOf("export async function routeCut("));
  assert.match(call, /try \{[\s\S]*return rulesFrom\(readChoices\(out\.raw\) \?\? \[\]\);\s*\} catch \{\s*return \[\];\s*\}/);
  assert.match(call, /resolveFor\("rules", env\)/);
  assert.match(call, /callRouted\(\s*env,\s*"rules",/);
  assert.match(call, /promptVersion: CUT_ROUTE_VERSION/, "kept in the call cache under the sentence");
});

test("the home screen's sentence: its own set, much of it subject only, and none the patterns or the length reader already answer", () => {
  const rows = readFileSync("eval/brief-route.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { said: string; rules: Choice[] });
  assert.ok(rows.length >= 30);
  for (const r of rows) {
    assert.deepEqual(parseRules(r.said).rules, [], `the patterns already answer “${r.said}”`);
    assert.equal(targetFromBrief(r.said).said, false, `“${r.said}” states a length, which is read exactly and never asked`);
    const read = readChoices(wrap({ rules: r.rules.map((c) => ({ kind: c.kind, tag: c.tag ?? null, order: c.order ?? null, length: c.seconds ? lengthLabel(c.seconds) : null })) }));
    assert.deepEqual(read, r.rules, `“${r.said}” has an answer the reader would drop`);
  }
  const subjectOnly = rows.filter((r) => !r.rules.length);
  assert.ok(subjectOnly.length * 5 >= rows.length * 2, "at least two in five name a subject and ask nothing: most of what is typed here does");
  /* And a rule's own word inside a subject, which is the trap. */
  const words = /rambl|goodbye|hello|best|strong|core|thread|opening|long|timeline|intro|uncertain/i;
  assert.ok(subjectOnly.filter((r) => words.test(r.said)).length >= 8);
});

test("the brief's prompt says the subject is never a rule, and is kept apart in the cache", () => {
  const brief = cutRouteSystem("brief"), edit = cutRouteSystem("edit");
  assert.match(brief, /never a rule/);
  assert.doesNotMatch(edit, /never a rule/);
  assert.notEqual(BRIEF_ROUTE_VERSION, CUT_ROUTE_VERSION);
  for (const t of [...TAGS, ...ORDERS]) assert.ok(brief.includes(t), t);
  const src = readFileSync("src/cut-route.ts", "utf8");
  assert.match(src, /said === "brief" \? \{ promptVersion: BRIEF_ROUTE_VERSION, where: "brief-route" \} : \{ promptVersion: CUT_ROUTE_VERSION, where: "cut-route" \}/);
});

test("the assembly asks only when the patterns found nothing, a length in figures beats a named one, and no default is reversed by a model", () => {
  const src = readFileSync("src/assemble.ts", "utf8");
  const fn = src.slice(src.indexOf("export async function assembleFromLibrary("));
  assert.match(fn, /const parsed = parseRules\(opts\.brief\);\s*const asked = parsed\.rules\.length\s*\? parsed\.rules\s*: \(await routeCut\(env, opts\.userId, opts\.brief, "brief"\)\)\.filter\(/);
  const filter = fn.slice(fn.indexOf("const asked ="), fn.indexOf("let rules: Rule[]"));
  assert.match(filter, /!\(target\.said && r\.kind === "cap"\) &&/, "a length in figures beats a named one");
  /* A model adds to the defaults and never reverses one: measured, a cat came back as keep the hellos. */
  assert.match(filter, /!seed\.some\(\(d\) => d\.tag && d\.tag === r\.tag && d\.kind !== r\.kind\)/);
  assert.ok(fn.indexOf("const seed:") < fn.indexOf("const asked ="), "the defaults are known before what was asked is read");
  assert.ok(fn.indexOf("const target = targetFromBrief(opts.brief);") < fn.indexOf("const asked ="), "the length is read first");
  assert.match(fn, /asked\.forEach\(\(r\) =>/, "what the model read is folded in like what the patterns read");
  assert.match(fn, /readBack\(took, !asked\.length \? \(how === "recent" \? honestReply\(parsed\.unparsed\) \?\? "" : SUBJECT_ONLY\) : ""\)/, "the honest reply only when nothing was read");
});

test("the call itself: the brief's prompt goes out for a brief, what comes back is rules, and a failure is none", async () => {
  const SQL = readFileSync("migrations/schema.sql", "utf8");
  const db = () => {
    const d = new DatabaseSync(":memory:");
    for (const t of ["pool_health", "call_cache", "usage_events"]) {
      const ddl = SQL.split(";").find((x) => new RegExp(`create table if not exists ${t}\\s*\\(`, "i").test(x));
      if (ddl) d.exec(ddl + ";");
    }
    return fakeD1(d);
  };
  const sent: string[] = [];
  const answer = { rules: [{ kind: "keep", tag: "strong", order: null, length: null }] };
  const env = (run: () => unknown) => ({ DB: db(), AI: { run: async (_m: string, input: { messages?: Array<{ role: string; content: string }> }) => (sent.push(input.messages?.[0]?.content ?? ""), run()) } }) as never;
  const got = await routeCut(env(() => ({ response: answer })), "u1", "the highlights from my Lisbon trip", "brief");
  assert.deepEqual(got.map((r) => [r.kind, r.tag]), [["keep", "strong"]]);
  assert.match(sent.at(-1)!, /never a rule/, "the brief's own prompt");
  await routeCut(env(() => ({ response: answer })), "u1", "keep the highlights", "edit");
  assert.doesNotMatch(sent.at(-1)!, /never a rule/, "and the cut's, in the cut");
  assert.deepEqual(await routeCut(env(() => { throw new Error("down"); }), "u1", "the best bits", "brief"), []);
  assert.deepEqual(await routeCut(env(() => ({ response: { intent: "keep" } })), "u1", "the best bits", "brief"), []);
});
