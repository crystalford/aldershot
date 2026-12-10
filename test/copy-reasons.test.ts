/**
 * A COPY SAYS WHY IT IS OUT, AND A CUT THAT GAINS COPIES OFFERS THE RULE.
 *
 * In the person's terms: the clip's moment reads "“The stream” has 9:50
 * more before this." on its Footage row, so the rule's choice can be checked
 * against the two videos; and when a video attached later brings copies
 * into a cut that has no rule about them, the conversation's column says how
 * many and offers the rule as a sentence it types.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COPY_TAG, copyOfferSays, copyReasons, copySays, lesserCopies, ONE_COPY_ASK, ONE_COPY_RULE, type SharedStretch, type Spanned } from "../src/copies.ts";
import { parseRules } from "../src/rule-parse.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";

const m = (id: string, source_id: string, startS: number, endS: number): Spanned => ({ id, source_id, start_ms: startS * 1000, end_ms: endS * 1000 });
const stream = [m("s1", "stream", 560, 598), m("s2", "stream", 598, 622), m("s3", "stream", 622, 645)];
const clip = [m("c0", "clip", 0, 9), m("c1", "clip", 12, 30), m("c2", "clip", 30, 49)];
const PAIR: SharedStretch = { a_source: "clip", b_source: "stream", a_ms: 10_000, b_ms: 600_000, dur_ms: 40_000 };

test("each lesser copy names the fuller video and how much more it has before the shared sound", () => {
  const why = copyReasons([...stream, ...clip], [PAIR]);
  assert.deepEqual([...why.keys()], ["c1", "c2"]);
  assert.deepEqual(why.get("c1"), { source: "stream", moreMs: 590_000 });
  /* The reasons and the tags are one answer. */
  assert.deepEqual([...lesserCopies([...stream, ...clip], [PAIR])], [...why.keys()]);
});

test("a moment in three videos names the one with the most lead-in", () => {
  const vod = [m("v1", "vod", 1190, 1240)];
  const why = copyReasons(
    [...stream, ...clip, ...vod],
    [PAIR, { a_source: "clip", b_source: "vod", a_ms: 10_000, b_ms: 1_200_000, dur_ms: 40_000 }, { a_source: "stream", b_source: "vod", a_ms: 600_000, b_ms: 1_200_000, dur_ms: 40_000 }],
  );
  assert.deepEqual(why.get("c1"), { source: "vod", moreMs: 1_190_000 });
  /* Listed the other way round, the same video is named. */
  const back = copyReasons(
    [...stream, ...clip, ...vod],
    [{ a_source: "clip", b_source: "vod", a_ms: 10_000, b_ms: 1_200_000, dur_ms: 40_000 }, PAIR, { a_source: "stream", b_source: "vod", a_ms: 600_000, b_ms: 1_200_000, dur_ms: 40_000 }],
  );
  assert.deepEqual(back.get("c1"), { source: "vod", moreMs: 1_190_000 });
});

test("the sentence: seconds under a minute, minutes over it, and a tie says the earlier upload won", () => {
  assert.equal(copySays("The stream", 14_000), "“The stream” has 14 seconds more before this.");
  assert.equal(copySays("The stream", 1_000), "“The stream” has 1 second more before this.");
  assert.equal(copySays("The stream", 590_000), "“The stream” has 9:50 more before this.");
  assert.equal(copySays("The stream", 65_000), "“The stream” has 1:05 more before this.");
  assert.equal(copySays("The stream", 400), "“The stream” has the same moment and was uploaded first.");
  assert.equal(copySays("The stream", -600), "“The stream” has the same moment and was uploaded first.");
  assert.equal(copySays("  ", 14_000), "Another video here has 14 seconds more before this.");
});

test("the offer's sentence is read as the copy rule, and nothing else", () => {
  const got = parseRules(ONE_COPY_ASK);
  assert.deepEqual(got.rules, [{ ...ONE_COPY_RULE }]);
  assert.equal(got.rules[0].tag, COPY_TAG);
  assert.equal(copyOfferSays(1), "1 moment here is also in another of this cut’s videos.");
  assert.equal(copyOfferSays(3), "3 moments here are also in another of this cut’s videos.");
});

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;

test("the offer is on the page when there are copies nobody ruled on, and absent when there are none", () => {
  const html = renderCut({ ...base, copyOffer: 3 });
  assert.match(html, /class="copy-offer"[\s\S]*3 moments here are also in another of this cut’s videos\.[\s\S]*class="verb-ask" type="button" data-ask="Use one copy of each moment"/);
  assert.doesNotMatch(renderCut({ ...base, copyOffer: 0 }), /class="copy-offer"/);
  assert.doesNotMatch(renderCut(base), /class="copy-offer"/);
  /* On the Rules lens too: the column is where it is offered, whichever lens is open. */
  assert.match(renderCut({ ...base, view: "rules", copyOffer: 1 }), /class="copy-offer"/);
});

test("a Footage row that is out as a copy carries its reason under the words; another row does not", () => {
  const row = (copy: string) => ({ id: "m1", quote: "What was said.", source_title: "Clip", in: false, contest: null, byRule: null, dropRule: "r4", note: "out · rule 04 · click to keep", copy });
  const html = renderCut({ ...base, view: "footage", rules: [{ id: "r4", kind: "drop", on: true, text: ONE_COPY_RULE.text }], moments: [row("“The stream” has 14 seconds more before this.")] } as unknown as CutData);
  assert.match(html, /What was said\.<\/span><span class="moment-copy"[^>]*>“The stream” has 14 seconds more before this\.<\/span>/);
  assert.match(html, /out · rule 04 · click to keep/);
  const plain = renderCut({ ...base, view: "footage", rules: [{ id: "r4", kind: "drop", on: true, text: "x" }], moments: [row("")] } as unknown as CutData);
  assert.doesNotMatch(plain, /moment-copy/);
});

test("the cut's page asks for the reasons and the offer where it computes the cut", () => {
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  /* Only the copy rule's own drops carry the sentence. */
  assert.match(src, /w && !m\.in && m\.dropId !== null && copyRules\.has\(String\(m\.dropId\)\) \? copySays\(/);
  /* A copy rule that exists, on or off, is an answer: no offer. */
  assert.match(src, /copyOffer: copyRules\.size \? 0 : copies\.why\.size,/);
  assert.match(src, /const copyRules = new Set\(stored\.filter\(\(r\) => r\.tag === COPY_TAG\)/);
});

test("wherever the conversation box is capped it scrolls, so its turns cannot run out over the offer above it", () => {
  const css = readFileSync(join(import.meta.dirname, "..", "src", "ui", "shell.ts"), "utf8");
  const capped = [...css.matchAll(/\.asst-talk\{([^}]*max-height[^}]*)\}/g)].map((h) => h[1]);
  assert.equal(capped.length, 2);
  for (const rule of capped) {
    assert.match(rule, /overflow-y:auto/, rule);
    /* From the top: a box that scrolls from its end cannot reach its first turn. */
    assert.match(rule, /justify-content:flex-start/, rule);
  }
});
