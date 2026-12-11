/**
 * CONFIRM EVERY CLIP BEFORE IT GOES OUT.
 *
 * In the person's terms: for a cut about a real person, say "I confirm
 * every clip before it goes out". From then the Footage tab lists each
 * moment in the cut with "I’ve watched it", says how many are left, and
 * the cut can't be rendered or exported until none are. A moment whose
 * start or end changes afterwards has to be confirmed again.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { CONFIRM_RULE, CONFIRM_WHY, confirmedIn, confirmMoment, confirmRefusal, confirmSays, unconfirmed, unconfirmMoment } from "../src/confirm.ts";
import { compute, effectLine, toFootageSet, type Rule } from "../src/rules.ts";
import { parseRules } from "../src/rule-parse.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", "src", ...p), "utf8");
const M = (id: string, start_ms: number, end_ms: number) => ({ id, start_ms, end_ms });

test("the rule is asked for in words, says clips because that is what it holds to, and the engine walks past it", () => {
  assert.deepEqual(CONFIRM_RULE, { kind: "confirm", on: true, text: "Before this goes out, I confirm every clip in the cut." });
  for (const said of ["I confirm every clip before it goes out", "let me confirm each moment", "nothing goes out unchecked", "check every clip myself", "this is about a real person"]) {
    assert.deepEqual(parseRules(said).rules, [{ ...CONFIRM_RULE }], said);
  }
  assert.ok(!parseRules("confirm the order").rules.some((r) => r.kind === "confirm"));
  /* It changes nothing about which moments are in or where: the same cut with and without it. */
  const pool = [{ id: "a", source_id: "v", start_ms: 0, end_ms: 5000, quote: "one" }, { id: "b", source_id: "v", start_ms: 9000, end_ms: 14000, quote: "two" }];
  const set = () => toFootageSet(pool, () => ["all"]);
  const keep: Rule = { id: 1, kind: "keep", tag: "all", on: true, text: "Keep everything." };
  const rule: Rule = { id: 2, ...CONFIRM_RULE };
  const key = (r: Rule[]) => compute(r, { set: set() }).rows.map((x) => x.key);
  assert.deepEqual(key([keep, rule]), key([keep]));
  assert.equal(effectLine([keep, rule], rule, { set: set() }), "nothing goes out until each moment in the cut is confirmed");
  assert.equal(effectLine([keep, { ...rule, on: false }], { ...rule, on: false }, { set: set() }), "off — footage as shot");
});

test("a confirmation is of a span: a moment whose start or end has changed is unconfirmed again", () => {
  const kept = [M("a", 0, 5000), M("b", 9000, 14000), M("c", 20000, 26000), M("d", 30000, 31000)];
  const confirmed = new Map([["a", { start_ms: 0, end_ms: 5000 }], ["b", { start_ms: 9000, end_ms: 15000 }], ["c", { start_ms: 19000, end_ms: 26000 }], ["z", { start_ms: 1, end_ms: 2 }]]);
  assert.deepEqual(unconfirmed(kept, confirmed).map((m) => m.id), ["b", "c", "d"]);
  assert.deepEqual(unconfirmed(kept, new Map()).map((m) => m.id), ["a", "b", "c", "d"]);
  assert.deepEqual(unconfirmed([], confirmed), []);
});

test("what stops the cut, and how far along it is, counted", () => {
  assert.equal(confirmRefusal(0, 7), null);
  assert.equal(confirmRefusal(0, 0), null);
  assert.equal(confirmRefusal(3, 7), "3 of the 7 moments in this cut aren’t confirmed. It can’t go out until they are.");
  assert.equal(confirmRefusal(1, 7), "1 of the 7 moments in this cut isn’t confirmed. It can’t go out until it is.");
  assert.equal(confirmRefusal(7, 7), "None of the 7 moments in this cut are confirmed. It can’t go out until they are.");
  assert.equal(confirmRefusal(1, 1), "The 1 moment in this cut isn’t confirmed. It can’t go out until it is.");
  assert.equal(confirmSays(3, 7), "4 of 7 confirmed. 3 moments to go before it can go out.");
  assert.equal(confirmSays(1, 7), "6 of 7 confirmed. 1 moment to go before it can go out.");
  assert.equal(confirmSays(0, 7), "All 7 moments in the cut confirmed. It can go out.");
  assert.equal(confirmSays(0, 1), "All 1 moment in the cut confirmed. It can go out.");
  assert.equal(confirmSays(0, 0), "Nothing is in the cut to confirm.");
});

test("kept: confirmed against the span, again replaces, taken back is gone, and one cut's are not another's", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  await confirmMoment(db, "p1", M("a", 0, 5000), 10);
  await confirmMoment(db, "p1", M("b", 9000, 14000), 11);
  await confirmMoment(db, "p2", M("a", 0, 5000), 12);
  assert.deepEqual([...(await confirmedIn(db, "p1"))].sort(), [["a", { start_ms: 0, end_ms: 5000 }], ["b", { start_ms: 9000, end_ms: 14000 }]]);
  await confirmMoment(db, "p1", M("a", 500, 5000), 13);
  assert.deepEqual((await confirmedIn(db, "p1")).get("a"), { start_ms: 500, end_ms: 5000 });
  await unconfirmMoment(db, "p1", "a");
  assert.deepEqual([...(await confirmedIn(db, "p1")).keys()], ["b"]);
  assert.deepEqual([...(await confirmedIn(db, "p2")).keys()], ["a"]);
});

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;
const row = (id: string, o: object) => ({ id, quote: `What ${id} said.`, source_title: "Clip", in: true, contest: null, byRule: "r1", dropRule: null, note: "in · rule 01 · click to cut", ...o });
const RULES = [{ id: "r1", kind: "keep", on: true, text: "x" }, { id: "r2", kind: "confirm", on: true, text: CONFIRM_RULE.text }];

test("the Footage tab: how far along, each one left with its press, the confirmed ones with the way back; nothing of it without the rule", () => {
  const moments = [row("a", { confirm: "no" }), row("b", { confirm: "yes" }), row("c", { confirm: "no" }), row("d", { in: false, note: "out · rule 02 · click to keep" })];
  const html = renderCut({ ...base, view: "footage", rules: RULES, moments } as unknown as CutData);
  const block = html.slice(html.indexOf('id="confirm"'), html.indexOf('class="moment-list"'));
  assert.match(block, />1 of 3 confirmed\. 2 moments to go before it can go out\.<\/div>/);
  assert.ok(block.includes(CONFIRM_WHY));
  const left = block.slice(block.indexOf("data-left"), block.indexOf("data-done"));
  assert.deepEqual([...left.matchAll(/name="moment" value="(\w+)">/g)].map((m) => m[1]), ["a", "c"]);
  assert.doesNotMatch(left, /name="undo"/);
  assert.match(left, /<form method="post" action="\/p\/p1\/cut\/confirm"[\s\S]*?<button type="submit"[^>]*>I’ve watched it<\/button>/);
  const done = block.slice(block.indexOf("data-done"));
  assert.match(done, /Confirmed · 1/);
  assert.match(done, /name="moment" value="b"><input type="hidden" name="undo" value="1">[\s\S]*?>Take it back<\/button>/);
  /* A moment that is out of the cut is not asked about. */
  assert.doesNotMatch(block, /value="d"/);
  /* All done: said in green words, nothing left to press but the way back. */
  const all = renderCut({ ...base, view: "footage", rules: RULES, moments: [row("a", { confirm: "yes" })] } as unknown as CutData);
  assert.match(all, />All 1 moment in the cut confirmed\. It can go out\.<\/div>/);
  assert.doesNotMatch(all.slice(all.indexOf('id="confirm"')), /data-left/);
  /* The rule on and nothing in the cut: it says so. */
  assert.match(renderCut({ ...base, view: "footage", rules: RULES, moments: [row("d", { in: false })] } as unknown as CutData), />Nothing is in the cut to confirm\.<\/div>/);
  /* No rule, or the rule off: none of it. */
  assert.doesNotMatch(renderCut({ ...base, view: "footage", rules: [RULES[0]], moments: [row("a", {})] } as unknown as CutData), /id="confirm"/);
  assert.doesNotMatch(renderCut({ ...base, view: "footage", rules: [RULES[0], { ...RULES[1], on: false }], moments: [row("a", {})] } as unknown as CutData), /id="confirm"/);
});

test("every way out of the cut asks, after the ghost check: the render, the .otio and the XML; and only when the rule is on", () => {
  const index = src("index.ts");
  assert.equal((index.match(/const unread = await confirmStop\(c, user\.id, project\);/g) ?? []).length, 3);
  assert.equal((index.match(/await ghostStop\(c, project\.id\);/g) ?? []).length, 3);
  for (const m of index.matchAll(/const ghost = await ghostStop\(c, project\.id\);\n\s+if \(ghost\) return[^\n]*\n\s+const unread = await confirmStop/g)) assert.ok(m);
  assert.equal((index.match(/const ghost = await ghostStop\(c, project\.id\);\n\s+if \(ghost\) return[^\n]*\n\s+const unread = await confirmStop/g) ?? []).length, 3);
  assert.ok(index.includes('if (!rules.some((r) => r.on && r.kind === "confirm")) return { on: false, kept: [], left: new Set() };'));
  assert.ok(index.includes("const says = now.on ? confirmRefusal(now.left.size, now.kept.length) : null;\n  return says ? c.json({ error: says }, 409) : null;"));
  /* The moments asked about are the ones the engine keeps, from the one footage set. */
  assert.ok(index.includes("const kept = compute(rules, { set: (await footageSetFor(env, userId, pool)).set })\n    .st.filter((m) => m.in)"));
});

test("the route confirms only a moment of this cut's own footage, for this person's cut, and goes back to the list", () => {
  const index = src("index.ts");
  const route = index.slice(index.indexOf('app.post("/p/:id/cut/confirm"'), index.indexOf('app.post("/api/renders"'));
  assert.match(route, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\n  if \(!project\) return c\.notFound\(\);/);
  assert.ok(route.includes("const m = (await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(await loadRules(c.env.DB, project.id)))).find((x) => String(x.id) === id);\n  if (!m) return back;"));
  assert.ok(route.includes('if (f.undo === "1") await unconfirmMoment(c.env.DB, project.id, m.id);\n  else await confirmMoment(c.env.DB, project.id, m);'));
  assert.ok(route.includes("/cut?view=footage#confirm"));
  /* And the page marks only moments that are in the cut, while the rule is on. */
  assert.ok(index.includes('...(confirmOn && m.in ? { confirm: confirmLeft.has(String(m.id)) ? ("no" as const) : ("yes" as const) } : {}),'));
});
