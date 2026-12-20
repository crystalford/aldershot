/**
 * THE CLOSER — the person chooses the moment a cut ends on.
 *
 * In the person's terms: the Footage tab asks which moment the cut ends
 * on. Choose one and it goes last, whatever order the rest run in; the
 * Rules tab has it as a sentence; "Let the order decide" gives it back. A
 * closer that a rule has since taken out is said to be gone, and the cut
 * does not end on something else pretending.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CLOSER_ASKS, CLOSER_WHY, closerQuote, closerRule, closerView } from "../src/closer.ts";
import { applyRule, CLOSER_PLACE, compute, effectLine, ruleKey, type Moment, type Rule } from "../src/rules.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";

const CLIPS: Moment[] = [
  { id: "a", src: "A", ts: "0:10", dur: 10, tags: ["core"], text: "First on the clock." },
  { id: "b", src: "A", ts: "1:00", dur: 10, tags: ["core", "strong"], text: "Second, and the strong one." },
  { id: "c", src: "A", ts: "2:00", dur: 10, tags: ["core"], text: "Third on the clock." },
  { id: "d", src: "A", ts: "3:00", dur: 10, tags: ["aside"], text: "An aside nothing keeps." },
];
const set = { CLIPS, STRANDS: [] as string[] };
const KEEP: Rule = { id: "r-keep-core", kind: "keep", tag: "core", on: true };
const order = (o: string): Rule => ({ id: "r-order", kind: "order", order: o as never, on: true });
const seq = (rules: Rule[]) => compute(rules, { set }).rows.filter((r) => r.kind === "clip").map((r) => String(r.moment!.id));
const close = (id: string, on = true): Rule => ({ ...closerRule({ id, quote: CLIPS.find((m) => m.id === id)!.text }), on });

test("the chosen moment goes last, whatever the order makes of the rest; the rest keep their order", () => {
  assert.deepEqual(seq([KEEP, order("time")]), ["a", "b", "c"]);
  assert.deepEqual(seq([KEEP, order("time"), close("a")]), ["b", "c", "a"]);
  assert.deepEqual(seq([KEEP, order("time"), close("b")]), ["a", "c", "b"]);
  assert.deepEqual(seq([KEEP, order("time"), close("c")]), ["a", "b", "c"]);
  /* "Start on the sharpest line" leads with b; chosen as the closer, b ends it instead. */
  assert.deepEqual(seq([KEEP, order("open")]), ["b", "a", "c"]);
  assert.deepEqual(seq([KEEP, order("open"), close("a")]), ["b", "c", "a"]);
  assert.deepEqual(seq([KEEP, order("open"), close("b")]), ["a", "c", "b"]);
  /* And the row says why it is where it is. */
  const st = compute([KEEP, order("time"), close("a")], { set }).st;
  assert.equal(st.find((m) => m.id === "a")!.place, CLOSER_PLACE);
  assert.equal(CLOSER_PLACE, "The closer: you chose it to end on.");
  assert.equal(st.find((m) => m.id === "b")!.place, undefined);
});

test("it moves and never keeps: off, or naming a moment that isn't in the cut, it does nothing, and says so", () => {
  assert.deepEqual(seq([KEEP, order("time"), close("a", false)]), ["a", "b", "c"]);
  assert.deepEqual(seq([KEEP, order("time"), close("d")]), ["a", "b", "c"], "the aside is not kept by being chosen");
  const rules = [KEEP, order("time"), close("a")];
  assert.equal(effectLine(rules, rules[2]!, { set }), "the cut ends on it");
  const gone = [KEEP, order("time"), close("d")];
  assert.equal(effectLine(gone, gone[2]!, { set }), "does nothing: the moment it names isn’t in the cut");
  const off = [KEEP, order("time"), close("a", false)];
  assert.equal(effectLine(off, off[2]!, { set }), "off — footage as shot");
});

test("the rule is one sentence, one a cut: a second choice replaces the first", () => {
  const r = closerRule({ id: "a", quote: "First on the clock." });
  assert.deepEqual(r, { id: "r-close", kind: "close", on: true, cid: "a", text: "End on “First on the clock.”." });
  assert.equal(ruleKey(r), "r-close");
  const twice = applyRule(applyRule([KEEP, order("time")], close("a")), close("c"));
  assert.deepEqual(twice.filter((x) => x.kind === "close").map((x) => x.cid), ["c"]);
  assert.equal(twice.length, 3);
  assert.equal(closerQuote("  A  long   line that goes on and on past sixty characters of talking, and then some more  "), "A long line that goes on and on past sixty characters of…");
  assert.equal(closerQuote("Short."), "Short.");
  assert.equal(closerQuote("x".repeat(70)), `${"x".repeat(60)}…`);
});

const CUT = [{ id: "a", quote: "First on the clock." }, { id: "b", quote: "Second, and the strong one." }, { id: "c", quote: "Third on the clock." }];
const quoteOf = (id: string) => (id === "d" ? "An aside nothing keeps." : CUT.find((m) => m.id === id)?.quote);

test("what the cut asks and says: nothing chosen, chosen, and chosen but gone", () => {
  assert.deepEqual(closerView([KEEP], CUT, quoteOf), { state: "none", says: CLOSER_ASKS, choices: CUT });
  assert.equal(CLOSER_ASKS, "Choose the moment it ends on.");
  assert.equal(closerView([KEEP], CUT.slice(0, 1), quoteOf), null, "one moment ends the cut whatever anybody chooses");
  assert.equal(closerView([KEEP], [], quoteOf), null);
  const chosen = closerView([KEEP, close("a")], [CUT[1]!, CUT[2]!, CUT[0]!], quoteOf)!;
  assert.equal(chosen.state, "chosen");
  assert.equal(chosen.says, "It ends on “First on the clock.”.");
  assert.deepEqual(chosen.choices.map((c) => c.id), ["b", "c"], "the others can still be chosen instead");
  const gone = closerView([KEEP, close("d")], CUT, quoteOf)!;
  assert.equal(gone.state, "gone");
  assert.equal(gone.says, "You chose “An aside nothing keeps.” to end on, and it isn’t in the cut now. Keep it, or choose another.");
  assert.deepEqual(gone.choices.map((c) => c.id), ["a", "b", "c"]);
  /* A closer switched off is no closer. A chosen one still shows in a cut of one. */
  assert.equal(closerView([KEEP, close("a", false)], CUT, quoteOf)!.state, "none");
  assert.equal(closerView([KEEP, close("a")], CUT.slice(0, 1), quoteOf)!.state, "chosen");
});

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [{ id: "a", quote: "q", source_title: "v", in: true, note: "", byRule: null, dropRule: null }], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;
const page = (closer: unknown) => renderCut({ ...base, view: "footage", closer } as unknown as CutData);

test("on the Footage tab: a list to choose from and one button; chosen, the way back; nothing when there is nothing to choose", () => {
  const none = page(closerView([KEEP], [...CUT, { id: "e", quote: "A <b> & c" }], quoteOf));
  const block = none.slice(none.indexOf('id="closer"')).split("</div>\n  </div>")[0]!;
  assert.match(none, /<div id="closer" class="closer-block" data-state="none"/);
  assert.match(block, />Choose the moment it ends on\.<\/div>/);
  assert.ok(block.includes(CLOSER_WHY));
  assert.match(block, /<form method="post" action="\/p\/p1\/cut\/close"[^>]*>\s*<select name="moment"[^>]*><option data-content value="a">First on the clock\.<\/option><option data-content value="b">Second, and the strong one\.<\/option><option data-content value="c">Third on the clock\.<\/option><option data-content value="e">A &lt;b&gt; &amp; c<\/option><\/select>\s*<button type="submit"[^>]*>End on it<\/button>/);
  assert.doesNotMatch(block, /data-closer-off/);
  const chosen = page(closerView([KEEP, close("a")], [CUT[1]!, CUT[2]!, CUT[0]!], quoteOf));
  assert.match(chosen, /data-state="chosen"[\s\S]*>It ends on “First on the clock\.”\.<\/div>/);
  assert.match(chosen, />End on this instead<\/button>/);
  assert.match(chosen, /<input type="hidden" name="off" value="1"><button type="submit" data-closer-off[^>]*>Let the order decide<\/button>/);
  assert.ok(!chosen.slice(chosen.indexOf('id="closer"')).split("data-closer-off")[0]!.includes(CLOSER_WHY));
  assert.match(page(closerView([KEEP, close("d")], CUT, quoteOf)), /data-state="gone"[\s\S]*data-closer-off/);
  assert.doesNotMatch(page(null), /id="closer"/);
  assert.doesNotMatch(page(undefined), /id="closer"/);
});

test("the route: the person's own cut, a moment of its footage, a rule that re-produces the cut and can be undone", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = index.slice(index.indexOf('app.post("/p/:id/cut/close"'), index.indexOf('app.post("/api/renders"'));
  for (const line of [
    'const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);',
    'const m = (await cutPool(c.env.DB, user.id, scopeOf(project), namedBy(rules))).find((x) => String(x.id) === id);',
    "if (!m) return back;",
    'next = rules.map((r) => (r.kind === "close" ? { ...r, on: false } : r));',
    "next = applyRule(rules, rule);",
    "const out = await recomputeFromRules(c.env, { userId: user.id, projectId: project.id, rules: next, scope: scopeOf(project) });",
    "await saveRules(c.env.DB, project.id, next);",
    "undo: { cuts: null, order: null, rules: JSON.stringify(rules) },",
  ]) assert.ok(route.includes(line), line);
  assert.ok(route.indexOf("if (!out) return back;") > 0 && route.indexOf("if (!out) return back;") < route.indexOf("await saveRules("), "nothing is saved for a cut that could not be made");
  /* The cut's own moments, as it runs: the choices, and what the proposals are made from (src/closer.ts). */
  assert.ok(index.includes("const cutMoments = computed.rows.filter((r) => r.kind === \"clip\" && r.moment && !r.isInsert).map((r) => r.moment!);"));
  assert.ok(index.includes("cutMoments.map((m) => ({ id: String(m.id), quote: m.text })),"));
});
