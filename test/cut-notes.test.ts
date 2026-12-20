/**
 * TWO THINGS THE ENGINE KNEW AND THE SCREEN DID NOT SAY.
 *
 * `contest` has been written by src/rules.ts on every moment a keep rule and a
 * drop rule both matched since the engine was ported, and nothing in src/ui/
 * read it. A cut built from rules that contradict each other looked exactly
 * like one built from rules that agree — which is the single thing a pane of
 * visible rules exists to prevent.
 *
 * And the notes beside the cut's own numbers were not there at all: what is
 * still to record (counted since voice beats landed, shown only as a phrase at
 * the end of a line), what the sound pass did, and how many moments two rules
 * disagreed about.
 *
 * ABSENT RATHER THAN ZERO is half of what these pin. "0 judgement calls" sends
 * somebody looking for something that is not there.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LENGTH_LEAST_S, lengthSays, renderCut, type CutData } from "../src/ui/pages/cut.ts";
import { capText, parseRules } from "../src/rule-parse.ts";
import { ruleKey } from "../src/rules.ts";
import { ACCENT } from "../src/ui/tokens.ts";
import type { Block } from "../src/blocks.ts";

const block = (id: string, over: Partial<Block> = {}): Block =>
  ({
    id,
    origin: "footage" as const,
    start_ms: 0,
    end_ms: 6_000,
    text: "a line of it",
    words: [],
    struck: false,
    score: null,
    why: null,
    label: null,
    mediaKey: null,
    previewKey: null,
    voiceKey: null,
    posterKey: null,
    ...over,
  }) satisfies Block;

const moment = (id: string, over: Partial<CutData["moments"][number]> = {}): CutData["moments"][number] => ({
  id,
  quote: "a line of it",
  source_title: "Tuesday",
  in: true,
  note: "in · rule 01",
  ...over,
});

const RULES: CutData["rules"] = [
  { id: "r1", text: "Keep the parts where you are working something out.", on: true, effect: "keeps 8 blocks", hand: false },
  { id: "r2", text: "Take out the hellos and the mic checks.", on: true, effect: "takes out 3 moments", hand: false },
];

const base: CutData = {
  projectId: "p1",
  title: "whether to leave",
  sourceId: "sA",
  sourceTitle: "Tuesday",
  sourceKey: null,
  posterKey: null,
  blocks: [block("b:1")],
  beats: [],
  cuts: [],
  view: "blocks",
  windowSize: 60,
  keptCount: 1,
  runtimeMs: 6_000,
  cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } },
  renders: [],
  job: null,
  passes: [],
  rules: RULES,
  moments: [moment("m1")],
  addable: [],
  blockRule: {},
  cutLine: "0:06 · 1 block · Tuesday",
  projects: [],
} as unknown as CutData;

const cut = (d: Partial<CutData> = {}) => renderCut({ ...base, ...d });

const contested = (n: number) =>
  Array.from({ length: n }, (_, i) => moment(`m${i}`, { in: false, contest: { k: "01", d: "02", kId: "r1" } }));

/* ── The disagreement ───────────────────────────────────────────────────── */

test("when two rules disagree, the pane says so and names both", () => {
  const html = cut({ moments: contested(3) });
  assert.match(html, /Rules 01 and 02 disagree on 3 moments\./);
  assert.match(
    html,
    /Rule 02 wins, because taking out beats keeping unless you say otherwise\. Those moments are out\./,
    "the default is stated, not assumed — a user who cannot see which way it went cannot tell a decision from a bug",
  );
  assert.match(html, /Let 01 win/);
  assert.match(html, /Show which moments/);
});

test("one moment is one moment, not 1 moments", () => {
  assert.match(cut({ moments: contested(1) }), /disagree on 1 moment\./);
});

test("rules that agree raise no panel at all, and no note either", () => {
  const html = cut();
  assert.doesNotMatch(html, /disagree on/, "absent, not a zero");
  assert.doesNotMatch(html, /Let 0. win/);
  /*
   * AND THE NOTE IS ABSENT TOO, which is the half the panel assertion above
   * does not cover. "0 judgement calls — marked in the blocks" is a sentence
   * that sends somebody looking through the cut for marks that are not
   * there. Caught by breaking the `if (contested)` guard to `if (true)` and
   * watching every test stay green.
   */
  assert.doesNotMatch(html, /judgement call/, "a note with nothing to say is not rendered");
});

test("one conflict is shown, not a list of them", () => {
  /*
   * The prototype slices to one — `Object.keys(pairs).slice(0, 1)` — and it
   * is right: a list of disagreements is a form to work through, one
   * disagreement is a decision to make. The others are still counted in the
   * note and still marked on their blocks.
   */
  const html = cut({
    moments: [
      moment("m1", { in: false, contest: { k: "01", d: "02", kId: "r1" } }),
      moment("m2", { in: false, contest: { k: "02", d: "01", kId: "r2" } }),
    ],
  });
  assert.equal((html.match(/disagree on/g) || []).length, 1);
});

test("a conflict naming a rule that is not in the pane is not shown", () => {
  /* Archived, or made by hand. A conflict nobody can act on is noise. */
  const html = cut({
    rules: [RULES[0]],
    moments: contested(2),
  });
  assert.doesNotMatch(html, /disagree on/);
});

/* ── The note, and the mark it promises ─────────────────────────────────── */

test("the judgement calls are counted beside the cut, and marked on the blocks", () => {
  const html = cut({
    moments: contested(2),
    blocks: [block("b:1"), block("b:2")],
    blockContested: { "b:2": true },
  } as Partial<CutData>);
  assert.match(html, /2 judgement calls — 1 marked in the blocks, the rest taken out and in Footage/, "only what is marked is said to be");
  assert.match(cut({ moments: contested(2), blocks: [block("b:1"), block("b:2")], blockContested: { "b:1": true, "b:2": true } } as Partial<CutData>), /2 judgement calls — marked in the blocks/);
  /* A mark on a line that is struck, or on no line in the cut, is no mark a person can find. */
  assert.match(cut({ moments: contested(2), blocks: [block("b:1"), block("b:2", { struck: true })], blockContested: { "b:2": true, "b:9": true } } as Partial<CutData>), /2 judgement calls, taken out — they’re in Footage/);

  /* And the promise is kept: the block it names carries the gold edge. */
  const row = html.slice(html.indexOf('data-block="b:2"'));
  assert.match(row.slice(0, row.indexOf(">")), new RegExp(`inset 2px 0 0 0 ${ACCENT.gold}`));

  /* The one nobody disagreed about does not. */
  const plain = html.slice(html.indexOf('data-block="b:1"'));
  assert.doesNotMatch(plain.slice(0, plain.indexOf(">")), new RegExp(`inset 2px 0 0 0 ${ACCENT.gold}`));
});

test("one call reads singular; a call that took the moment out says where it went (decision 53)", () => {
  assert.match(cut({ moments: contested(1) }), /1 judgement call, taken out — it’s in Footage/);
  assert.match(cut({ moments: contested(1), blocks: [block("b:1")], blockContested: { "b:1": true } } as Partial<CutData>), /1 judgement call — marked in the blocks/);
});

/* ── What is still to record ────────────────────────────────────────────── */

const voiceBeat = (over: Record<string, unknown> = {}) => ({
  kind: "vo",
  media_r2_key: null,
  clip_id: null,
  text: "What why-leave adds up to — twelve seconds, you, to camera",
  ...over,
});

test("the recording note says how many are left AND which one is next", () => {
  /*
   * "2 of 4 recorded" on its own is a number nobody can act on. The
   * prototype names the line you still owe.
   */
  const html = cut({ view: "script", beats: [voiceBeat({ media_r2_key: "r2/a.webm" }), voiceBeat()] } as Partial<CutData>);
  assert.match(html, /1 of 2 recorded — next: What why-leave adds up to/);
  /* On the Cut lens the band under the line says it instead (test/record-band.test.ts). */
  assert.doesNotMatch(cut({ beats: [voiceBeat({ media_r2_key: "r2/a.webm" }), voiceBeat()] } as Partial<CutData>), /recorded — next/);
});

test("all recorded says so instead, in green", () => {
  const html = cut({ beats: [voiceBeat({ media_r2_key: "r2/a.webm" })] } as Partial<CutData>);
  assert.match(html, /All 1 recorded — ready to render/);
  assert.doesNotMatch(html, /recorded — next/);
});

test("a struck voice beat is not work you still owe", () => {
  /* You decided against it. Counting it said "3 voiceovers to go" about a
     cut where one of the three had already been cut. */
  const html = cut({ beats: [voiceBeat({ struck: 1 })] } as Partial<CutData>);
  assert.doesNotMatch(html, /recorded/);
});

test("a cut with no voice beats says nothing about recording", () => {
  assert.doesNotMatch(cut(), /recorded/);
});

/* ── The sound line: the prototype's, now that the render backs it ──────── */

test("a multi-source cut says its levels are matched across its sources, which the render does", () => {
  /*
   * The prototype's line, restored 19 Dec: a cut from two or more videos is
   * rendered with one gain per video (container/levels.mjs; test/levels.test.ts
   * holds the arithmetic, and buildRenderPlan asks for it below). Until then the
   * line said "Loudness set for the platform", because no per-source pass existed.
   */
  const html = cut({
    blocks: [block("b:1", { mediaKey: "a.mp4" }), block("b:2", { mediaKey: "b.mp4" })],
  });
  assert.match(html, /Levels matched across 2 sources/);
  assert.doesNotMatch(html, /Loudness set for the platform/);
});

test("a single-source cut says nothing about sound at all", () => {
  assert.doesNotMatch(cut(), /Loudness set|Levels matched/);
});

/* ── The join that only worked for assembled cuts ───────────────────────── */

/**
 * THE MARK HAS TO LAND ON A CUT OF ONE VIDEO, which is most of them.
 *
 * `blockContested` and `blockRule` were both built by walking BEATS, because
 * a beat carries the moment's id in `clip_id`. A cut with a source of its own
 * has no beats at all — its blocks come straight from the transcript's
 * segments and are identified `s:<idx>`. So on the commonest shape of cut in
 * the product, neither the rule chip nor the gold judgement mark could ever
 * appear, while the cut's own note went on promising "marked in the blocks".
 *
 * Found the first time a fixture had rules that disagreed AND a single
 * source: the note rendered and the mark did not.
 *
 * Pinned here on the RENDERER's contract — given a contested block id, the
 * mark is drawn — and the route's half is pinned by scripts/seed-fixture.cjs,
 * which fails if the page does not carry `data-contested` after seeding two
 * rules that argue.
 */
test("a segment block can carry the mark, not only a beat block", () => {
  const html = cut({
    moments: contested(2),
    /* `s:` — a segment of this project's own source, the shape a cut of one
       video is made of. The beat shape is `b:<id>`. */
    blocks: [block("s:0"), block("s:1")],
    blockContested: { "s:1": true },
  } as Partial<CutData>);

  const marked = html.slice(html.indexOf('data-block="s:1"'));
  assert.match(marked.slice(0, marked.indexOf(">")), new RegExp(`inset 2px 0 0 0 ${ACCENT.gold}`));

  const plain = html.slice(html.indexOf('data-block="s:0"'));
  assert.doesNotMatch(plain.slice(0, plain.indexOf(">")), new RegExp(`inset 2px 0 0 0 ${ACCENT.gold}`));
});

/* ── How long: one control from 15 seconds to full length ─────────────────── */

test("the Rules tab has one length control from 15 seconds to the cut's full length, saying what it is", () => {
  const rules = (length?: CutData["length"]) => cut({ view: "rules", length } as Partial<CutData>);
  assert.doesNotMatch(rules(), /class="cut-length"/, "only on a cut made by rules");
  assert.doesNotMatch(rules({ fullSecs: 12, capSecs: null, nowSecs: 12 }), /class="cut-length"/, "nothing to shorten under 15 seconds");
  const full = rules({ fullSecs: 360, capSecs: null, nowSecs: 360 });
  assert.match(full, /<div class="cut-length" data-project="p1" data-full="360"/);
  assert.match(full, /<input id="cut-length-range" class="cut-length-range" type="range" min="15" max="360" step="5" value="360"/);
  assert.match(full, /<label for="cut-length-range"[^>]*>How long<\/label>/);
  assert.match(full, /class="cut-length-says" data-content[^>]*>Full length, 6:00</);
  assert.ok(full.indexOf('class="cut-length"') < full.indexOf('class="rule-card"'), "above the rules");
  const capped = rules({ fullSecs: 360, capSecs: 120, nowSecs: 107 });
  assert.match(capped, /value="120"/);
  assert.match(capped, />Under 2:00, runs 1:47</);
  assert.equal(lengthSays({ fullSecs: 360, capSecs: 15, nowSecs: 14 }), "Under 0:15, runs 0:14");
  assert.equal(LENGTH_LEAST_S, 15);
});

test("letting go of it sets the length rule the sentence makes, and the end switches it off", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const route = index.slice(index.indexOf('app.post("/api/projects/:id/length"'), index.indexOf('app.post("/api/projects/:id/rules/:ruleId"'));
  assert.match(route, /if \(secs !== null && !\(Number\.isFinite\(secs\) && secs >= LENGTH_LEAST_S\)\) return c\.json/);
  /* The page: the last step of the slider is the full length, whatever the full length is. */
  assert.ok(readFileSync("src/ui/client.ts", "utf8").includes("const atEnd = () => Number(range.value) + Number(range.step || 5) > full;"));
  assert.match(route, /rules\.map\(\(r\) => \(r\.kind === "cap" \? \{ \.\.\.r, on: false \} : r\)\)/, "full length is the rule off, not deleted");
  assert.match(route, /const cap = \{ kind: "cap" as const, secs: Math\.round\(secs\), on: true, text: capText\(Math\.round\(secs\) \* 1000\) \};\s*return \{ \.\.\.cap, id: ruleKey\(cap\) \};/);
  assert.match(route, /const done = await recomputeFromRules\([\s\S]*?\);\s*if \(!done\)[\s\S]*?await saveRules\(c\.env\.DB, project\.id, next\);/, "made again before it is kept");
  /* The same rule a sentence makes: its words and its name. */
  const said = parseRules("keep it under 2 minutes").rules.find((r) => r.kind === "cap")!;
  assert.equal(said.text, capText(120_000));
  assert.equal(ruleKey(said), ruleKey({ kind: "cap", secs: 120, on: true, text: capText(120_000) }));
});
