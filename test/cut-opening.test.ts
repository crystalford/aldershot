/**
 * HOW THE CONVERSATION OPENS (src/cut-opening.ts) — the canvas's first three
 * messages: what the footage is about, what was read and what the rules made
 * of it, and one thing it would change. Held here: every number is counted
 * from what the page has, a number that can't be counted honestly is left
 * out with its clause, and the one proposal is a moment that is out because
 * nothing kept it — never one a rule or a hand took out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cutOpening, lengthChange, pickProposal, scoutProposal, type OpeningFacts, type OpeningMoment } from "../src/cut-opening.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";

const m = (id: string, src: string, thread: string | null, inCut: boolean, extra: Partial<OpeningMoment> = {}): OpeningMoment => ({ id, quote: `quote ${id}`, source_title: `Video ${src}`, in: inCut, thread, sourceId: src, startMs: 0, durMs: 10000, ...extra });

/* The canvas's sample in shape: three vlogs, fourteen moments, five threads, eight kept, four rules, four spaces. */
const THREADS = ["why leave", "why leave", "why leave", "what it costs", "what it costs", "the house", "the house", "mum", "mum", "the decision", "the decision", "why leave", "the house", "what it costs"];
const SAMPLE: OpeningFacts = {
  sources: [{ id: "A", duration_s: 2460 }, { id: "B", duration_s: 3300 }, { id: "C", duration_s: 3340 }],
  ownSource: null,
  moments: THREADS.map((t, i) => m(String(i), "ABC"[i % 3], t, i < 8)),
  rules: [{ on: true, hand: false, kind: "keep" }, { on: true, hand: false, kind: "drop" }, { on: true, hand: false, kind: "order", order: "strand" }, { on: true, hand: false, kind: "gap" }, { on: true, hand: true, kind: "keep" }, { on: false, hand: false, kind: "cap" }],
  runtimeMs: 359000,
  voice: 4,
};

test("nothing read, nothing said", () => {
  assert.equal(cutOpening({ ...SAMPLE, moments: [] }), null);
});

test("what the footage is about: the archive's sentence over this cut's moments, counted by the videos they come from", () => {
  const o = cutOpening(SAMPLE)!;
  assert.equal(o.about, "5 threads run through 3 videos — why leave, what it costs, the house, mum and the decision. The one you come back to most is why leave, in 4 moments.");
  /* Moments from a video the project doesn't list still count as read. */
  assert.match(cutOpening({ ...SAMPLE, sources: [SAMPLE.sources[0]] })!.about, /through 3 videos/);
  /* No thread: no paragraph, because the next message already says the count. */
  assert.equal(cutOpening({ ...SAMPLE, moments: SAMPLE.moments.map((x) => ({ ...x, thread: null })) })!.about, "");
});

test("what was read and what the rules made of it", () => {
  assert.equal(cutOpening(SAMPLE)!.read, "I read all 3 once — 2:31:40, 14 moments, 5 threads. Your 4 rules make a 5:59 cut from 8 of them, one thread at a time, with 4 spaces to camera.");
  /* One length unknown: no length, rather than part of a sum. */
  assert.equal(cutOpening({ ...SAMPLE, sources: [...SAMPLE.sources.slice(0, 2), { id: "C", duration_s: null }] })!.read.split(" — ")[1].split(".")[0], "14 moments, 5 threads");
  /* A cut of one video isn't made "from k of" the moments, and its order rule doesn't reorder it. */
  const one = cutOpening({ ...SAMPLE, ownSource: "A", moments: SAMPLE.moments.filter((x) => x.sourceId === "A") })!;
  assert.equal(one.read.split(". ").slice(-1)[0], "Your 4 rules make a 5:59 cut, with 4 spaces to camera.");
  assert.match(one.read, /^I read it once — 41:00, /);
  /* One rule, no spaces, no order. */
  assert.match(cutOpening({ ...SAMPLE, voice: 0, rules: [{ on: true, hand: false, kind: "keep" }] })!.read, /Your rule makes a 5:59 cut from 8 of them\.$/);
  /* Nothing kept. */
  assert.match(cutOpening({ ...SAMPLE, moments: SAMPLE.moments.map((x) => ({ ...x, in: false })) })!.read, /Your 4 rules keep none of them yet\.$/);
  assert.match(cutOpening({ ...SAMPLE, rules: [], moments: SAMPLE.moments.map((x) => ({ ...x, in: false })) })!.read, /No rule is on yet, so nothing is kept\.$/);
  assert.match(cutOpening({ ...SAMPLE, rules: [{ on: true, hand: true }] })!.read, /Kept by hand, they make a 5:59 cut from 8 of them, with 4 spaces to camera\.$/);
  assert.match(cutOpening({ ...SAMPLE, moments: SAMPLE.moments.slice(0, 2), sources: [SAMPLE.sources[0], SAMPLE.sources[1]] })!.read, /^I read both once/);
});

test("one thing it would change: out because nothing kept it, strong, and the longest of those", () => {
  const ms = [
    m("in", "A", "t", true, { strong: true, free: false, durMs: 90000 }),
    m("taken", "A", "t", false, { strong: true, free: false, durMs: 80000 }),
    m("weak", "B", "t", false, { strong: false, free: true, durMs: 70000 }),
    m("short", "B", "t", false, { strong: true, free: true, durMs: 20000 }),
    m("land", "C", "t", false, { strong: true, free: true, durMs: 40000, startMs: 2642000, quote: "So I’m going. Not because it’s better there, but because I keep coming back to it." }),
  ];
  const o = cutOpening({ ...SAMPLE, moments: ms })!;
  assert.equal(o.propose!.momentId, "land");
  assert.equal(o.propose!.text, "One thing I’d change. Video C at 44:02 — “So I’m going. Not because it’s better there, but…” — isn’t in the cut. No rule keeps it, and it’s one of the strong ones.");
  assert.equal(cutOpening({ ...SAMPLE, moments: ms.slice(0, 3) })!.propose, null, "in, taken out by a rule, or not strong: nothing to propose");
  assert.match(cutOpening({ ...SAMPLE, moments: [m("x", "A", "t", false, { strong: true, free: true, startMs: 3_845_000, quote: "short one" })] })!.propose!.text, /Video A at 1:04:05 — “short one” —/);
  assert.equal(pickProposal(ms, null)!.id, "land", "the server measures the same one the page proposes");
});

test("what the yes would do, said before it is pressed — and never a moment the cut's own video already has", () => {
  const one = (extra: Partial<OpeningMoment>) => [m("x", "A", "t", false, { strong: true, free: true, ...extra })];
  assert.equal(cutOpening({ ...SAMPLE, moments: one({ wouldMs: 79_000 }) })!.propose!.would, "Would be 1:19");
  assert.equal(cutOpening({ ...SAMPLE, moments: one({ wouldMs: 3_725_000 }) })!.propose!.would, "Would be 1:02:05");
  /* Not measured: says nothing, rather than a guess. */
  assert.equal(cutOpening({ ...SAMPLE, moments: one({}) })!.propose!.would, "");
  /* A cut of one video already has every moment of it as a block: keeping one by hand would change nothing you could see. */
  assert.equal(cutOpening({ ...SAMPLE, ownSource: "A", moments: one({ wouldMs: 79_000 }) })!.propose, null);
  /* One from another video attached to the same cut is drawn as its own block, so it can be. */
  const other = [...one({ durMs: 90_000 }), m("y", "B", "t", false, { strong: true, free: true, durMs: 20_000 })];
  assert.equal(cutOpening({ ...SAMPLE, ownSource: "A", moments: other })!.propose!.momentId, "y");
  assert.equal(pickProposal(other, "A")!.id, "y");
});

test("the length a change makes: what came in, less what went out, or nothing when a length is unknown", () => {
  const dur = (id: string) => ({ a: 10_000, b: 4_000, c: 7_000 } as Record<string, number>)[id];
  const before = [{ id: "a", in: true }, { id: "b", in: true }, { id: "c", in: false }];
  assert.equal(lengthChange(before, before, dur), 0);
  assert.equal(lengthChange(before, [{ id: "a", in: true }, { id: "b", in: true }, { id: "c", in: true }], dur), 7_000);
  /* Kept by hand, and a length rule takes another out to make room. */
  assert.equal(lengthChange(before, [{ id: "a", in: false }, { id: "b", in: true }, { id: "c", in: true }], dur), -3_000);
  assert.equal(lengthChange(before, [{ id: "a", in: true }, { id: "b", in: true }, { id: "z", in: true }], dur), null);
});

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;

test("on the page: before the first turn, with the proposal's yes recommended", () => {
  const moments = [
    { id: "1", quote: "a kept line", source_title: "V", in: true, note: "", thread: "why leave", sourceId: "A" },
    { id: "2", quote: "the line where it lands", source_title: "V", in: false, note: "", thread: "why leave", sourceId: "A", strong: true, free: true, startMs: 1000, durMs: 9000 },
  ];
  const passes = [{ id: "x", n: 1, instruction: "cut the hedging", result: "2 cut", undoable: true, first_change: null }];
  const html = renderCut({ ...base, moments, passes } as unknown as CutData);
  const at = html.indexOf('class="opening"');
  assert.ok(at > 0 && at < html.indexOf('class="turn"'), "the opening comes first");
  assert.match(html.slice(at), /^[^]*?I read it once — 1 moment|^[^]*?I read it once — 2 moments/);
  assert.match(html, /class="open-yes" data-moment="2"[^>]*>Put it in \(Recommended\)</);
  assert.match(html, /class="open-no" data-moment="2"[^>]*>Not now</);
  assert.doesNotMatch(html, /open-would/, "not measured, not said");
  const measured = renderCut({ ...base, moments: [moments[0], { ...moments[1], wouldMs: 368_000 }], passes } as unknown as CutData);
  assert.match(measured, /Not now<\/button>\s*<span style="flex:1"><\/span><span class="open-would"[^>]*>Would be 6:08</);
  const none = renderCut({ ...base, moments: [moments[0]], passes } as unknown as CutData);
  assert.ok(none.includes('class="opening"') && !none.includes("open-yes"));
  assert.ok(!renderCut({ ...base, moments: [], passes } as unknown as CutData).includes('class="opening"'));
});

test("the server sends what the proposal is chosen from, and the client's yes is a hand decision, its no decides nothing", () => {
  const index = readFileSync("src/index.ts", "utf8");
  assert.match(index, /strong: m\.tags\.includes\("strong"\),\s*free: !m\.in && m\.dropId === null,/);
  /* What it would be: the page's own pick, the very rule the yes writes, the same footage set; and on a cut of one video, none from that video unless its rules make it (decision 53), when its moments are the cut. */
  const w = index.slice(index.indexOf("const wouldBe = "), index.indexOf("return {\n            blockContested"));
  assert.match(w, /pickProposal\(list, byRules \? null : \(project\.source_id \?\? null\)\)/);
  assert.match(w, /ruleKey\(\{ kind: "keep", cid: pick\.id, hand: true, on: true \}\)/);
  assert.match(w, /compute\(\[\.\.\.stored, hand\], \{ set \}\)\.st/);
  assert.match(w, /runtimeMs\(blocks, cuts\) \+ change/);
  assert.match(index, /moments: wouldBe\(judged\.map\(/);
  const route = index.slice(index.indexOf('app.post("/api/projects/:id/moments/:momentId"'));
  assert.match(route, /ruleKey\(\{ kind: keep \? "keep" : "drop", cid: momentId, hand: true, on: true \}\)/, "the route writes the rule that was measured");
  const client = readFileSync("src/ui/client.ts", "utf8");
  const at = client.indexOf('document.querySelectorAll(".open-prop")');
  const h = client.slice(at, client.indexOf('document.querySelectorAll(".judge-hand")'));
  assert.ok(at > 0);
  assert.match(h, /"\/api\/projects\/" \+ project\.getAttribute\("data-project"\) \+ "\/moments\/" \+ yes\.getAttribute\("data-moment"\)/);
  assert.match(h, /JSON\.stringify\(\{ keep: true \}\)/);
  const no = h.slice(h.indexOf('querySelector(".open-no")'), h.indexOf('querySelector(".open-yes")'));
  assert.match(no, /localStorage\.setItem\(key, "1"\)/);
  assert.doesNotMatch(no, /fetch\(/, "Not now posts nothing");
  assert.match(h, /if \(key && localStorage\.getItem\(key\)\) box\.hidden = true;/, "and isn't asked again in this browser");
});

/* ── Scout's proposal, the canvas's second ─────────────────────────────── */

test("Scout's proposal: the first find not in the cut, said as what yes would make it", () => {
  const find = (id: string, state: string, extra: Record<string, string> = {}) => ({ id, quote: "Nobody tells you the rent is the cheap part.", where: "The Backseat Show, Mar 2024", state, ...extra });
  assert.equal(scoutProposal([]), null);
  assert.equal(scoutProposal([find("a", "ghost"), find("b", "in hand")]), null, "nothing left out: nothing to propose");
  const p = scoutProposal([find("a", "ghost"), find("b", "linked", { about: "what it costs" }), find("c", "linked")])!;
  assert.equal(p.findId, "b");
  assert.equal(p.text, "Scout found someone else making the same point, on “what it costs”: The Backseat Show, Mar 2024 — “Nobody tells you the rent is the cheap part.” It’s found, not cleared, so in the cut it would be a ghost until you bring the file.");
  assert.match(scoutProposal([find("c", "linked")])!.text, /^Scout found someone else making the same point: The Backseat Show/);
  assert.match(scoutProposal([find("c", "linked", { quote: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen" })])!.text, /“one two three four five six seven eight nine ten eleven twelve thirteen fourteen…”/);
});

test("on the page: hidden while the first waits, shown when there is no first; yes is Footage's form, back to the cut", () => {
  const finds = [{ id: "led-1", quote: "q.", where: "W", inS: 1, url: null, state: "linked" as const }];
  const moments = [
    { id: "1", quote: "a kept line", source_title: "V", in: true, note: "", thread: "t", sourceId: "A" },
    { id: "2", quote: "the line", source_title: "V", in: false, note: "", thread: "t", sourceId: "A", strong: true, free: true, durMs: 9000 },
  ];
  const passes: unknown[] = [];
  const both = renderCut({ ...base, moments, passes, finds } as unknown as CutData);
  assert.match(both, /<div class="scout-prop" data-find="led-1" hidden/);
  assert.ok(both.indexOf("scout-prop") > both.indexOf("open-prop"), "after the first");
  assert.match(both, /action="\/p\/p1\/footage\/finds\/led-1\/in\?back=cut"[^>]*><button type="submit"[^>]*>Put it in \(Recommended\)</);
  assert.match(both, /class="scout-no"[^>]*>Not now</);
  const alone = renderCut({ ...base, moments: [moments[0]], passes, finds } as unknown as CutData);
  assert.match(alone, /<div class="scout-prop" data-find="led-1" style=/, "no first proposal: shown");
  /* With no moments at all there is no opening — but a find is still proposed. */
  assert.match(renderCut({ ...base, moments: [], passes, finds } as unknown as CutData), /class="opening"[\s\S]*class="scout-prop"/);
  assert.doesNotMatch(renderCut({ ...base, moments, passes, finds: [{ ...finds[0], state: "ghost" as const }] } as unknown as CutData), /scout-prop/);
});

test("the client shows it once the first is put away, and remembers its own Not now per find", () => {
  const client = readFileSync("src/ui/client.ts", "utf8");
  const h = client.slice(client.indexOf('document.querySelectorAll(".scout-prop")'), client.indexOf('document.querySelectorAll(".judge-hand")'));
  assert.ok(client.indexOf('document.querySelectorAll(".scout-prop")') > client.indexOf('document.querySelectorAll(".open-prop")'), "after the first has hidden itself");
  assert.match(h, /"aldershot:scout-no:" \+ project\.getAttribute\("data-project"\) \+ ":" \+ box\.getAttribute\("data-find"\)/);
  assert.match(h, /else if \(!first \|\| first\.hidden\) show\(\);/);
  assert.match(h, /firstNo\.addEventListener\("click", show\)/);
  const no = h.slice(h.indexOf('querySelector(".scout-no")'));
  assert.match(no, /localStorage\.setItem\(key, "1"\)/);
  assert.doesNotMatch(no, /fetch\(/, "Not now posts nothing");
});
