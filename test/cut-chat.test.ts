/**
 * THE CUT'S CONVERSATION, ANSWERED IN WORDS (src/cut-chat.ts).
 *
 * What asks for a change still runs as a pass; what asks to talk it over is
 * answered in words, streamed, and kept beside the passes. These pin which is
 * which, read in code before any model; the reply being told the cut and
 * hearing the conversation, passes included; a quote that isn't in the cut
 * being said not to be; the history drawn in the order it was said; and the
 * page's box going to the conversation first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { addCutExchange, CUT_CAN_SAY, cutChatSystem, cutTalk, cutTurns, notFoundSays, quotesNotFound, talkOrChange, TRANSCRIPT_CHARS } from "../src/cut-chat.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";

test("a change runs as a pass; a question, an opinion or a remark is talked over", () => {
  for (const t of [
    "cut the sponsor read",
    "Cut the intro?",
    "can you cut the bit about the van",
    "please make it shorter",
    "lead with the best line",
    "make it half as long",
    "I say the same thing twice, keep the best telling",
    "Start with the kettle",
    "let's lose the outro",
  ])
    assert.equal(talkOrChange(t), "change", t);
  for (const t of [
    "what do you think of the opening?",
    "should I cut the intro?",
    "why did you cut the part about my mum",
    "is this too long",
    "honestly I'm not sure the ending works",
    "the opening feels slow",
    "thanks, that's better",
    "tell me what the strongest line is",
  ])
    assert.equal(talkOrChange(t), "talk", t);
  /* What the cut's patterns read as a rule stays a change, however it reads as a sentence. */
  assert.equal(talkOrChange("calmest first", true), "change");
  assert.equal(talkOrChange("as it happened", true), "change");
  assert.equal(talkOrChange("calmest first"), "talk", "the patterns are what make it one");
});

test("the sentences the cut's patterns read as rules are the ones the presses type", async () => {
  const { parseRules } = await import("../src/rule-parse.ts");
  for (const t of ["as it happened", "calmest first"]) assert.ok(parseRules(t).rules.length > 0, t);
});

test("the reply is told the cut as it stands and the words that change it, and a long cut is cut short", () => {
  const s = cutChatSystem({ title: "Moving day", brief: "a two minute story", rules: ["Keep the kettle", "Order by time"], kept: ["The kettle was in the wrong box.", "We left at six."], struck: 3, runtimeS: 125 });
  assert.match(s, /“Moving day”\. What they asked for: a two minute story\./);
  assert.match(s, /It runs 2:05, 2 lines kept and 3 cut\. Its rules: Keep the kettle; Order by time\./);
  assert.match(s, /The kettle was in the wrong box\.\nWe left at six\./);
  for (const c of CUT_CAN_SAY) assert.ok(s.includes(c));
  assert.match(s, /can't change the cut/);
  assert.match(s, /only words that are in the transcript/);
  const long = cutChatSystem({ title: "t", brief: null, rules: [], kept: Array.from({ length: 900 }, (_, i) => `Line ${i} of a long transcript that goes on.`), struck: 0, runtimeS: 0 });
  assert.ok(long.length < TRANSCRIPT_CHARS + 3000, `${long.length}`);
  assert.match(long, /… and \d+ more lines\./);
});

test("it hears the conversation so far, passes included, in time order, alternating and starting with theirs", () => {
  const turns = cutTurns(
    [
      { who: "story", text: "Ran pass 1: kept 8 moments.", at: 11 },
      { who: "you", text: "keep only the good bits", at: 10 },
      { who: "you", text: "what do you think?", at: 20 },
      { who: "story", text: "It flows.", at: 21 },
      { who: "story", text: "", at: 22 },
    ],
    "and the ending?",
  );
  assert.deepEqual(turns, [
    { role: "user", content: "keep only the good bits" },
    { role: "assistant", content: "Ran pass 1: kept 8 moments." },
    { role: "user", content: "what do you think?" },
    { role: "assistant", content: "It flows." },
    { role: "user", content: "and the ending?" },
  ]);
});

test("a quote the cut doesn't have, word for word, is said not to be; one it has passes", () => {
  const transcript = ["So the kettle was in the wrong box, obviously.", "We left at six in the morning."];
  assert.deepEqual(quotesNotFound("You open with “the kettle was in the wrong box” and that works.", transcript), [], "punctuation and case aside, it's there");
  assert.deepEqual(quotesNotFound("Your line \"we left at six in the morning\" is strong.", transcript), []);
  assert.deepEqual(quotesNotFound("When you say “we packed the van by midnight” it lands.", transcript), ["we packed the van by midnight"]);
  assert.deepEqual(quotesNotFound("“a red door” works as a picture.", transcript), [], "under four words, too short to count as a quote");
  assert.match(notFoundSays(["we packed the van by midnight"]), /couldn’t find “we packed the van by midnight” word for word in this cut, so don’t take it as a quote/);
});

test("what was said and the reply are kept, and read back oldest first", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  await addCutExchange(db, "p1", "is it too long?", "A little. Try “Make it half as long”.", 100);
  await addCutExchange(db, "p2", "other", "other", 50);
  assert.deepEqual(await cutTalk(db, "p1"), [
    { who: "you", text: "is it too long?", at: 100 },
    { who: "story", text: "A little. Try “Make it half as long”.", at: 101 },
  ]);
});

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 1000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;

test("the cut page draws passes and words as one history, in the order they were said", () => {
  const html = renderCut({
    ...base,
    passes: [{ id: "x1", n: 1, instruction: "keep only the good bits", result: "Kept 8 moments.", undoable: false, first_change: null, created_at: 10 }],
    talk: [
      { who: "you", text: "what do you think of it?", at: 20 },
      { who: "story", text: "The opening is quiet.", at: 21 },
      { who: "you", text: "before anything", at: 5 },
      { who: "story", text: "Hello.", at: 6 },
    ],
  } as unknown as CutData);
  const order = ["before anything", "Hello.", "keep only the good bits", "Kept 8 moments.", "what do you think of it?", "The opening is quiet."].map((t) => html.indexOf(t));
  assert.ok(order.every((n) => n > 0), String(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(html, /class="turn-reply" data-content[^>]*>The opening is quiet\.</);
  assert.doesNotMatch(renderCut({ ...base } as CutData), /turn-reply/);
});

test("the box goes to the conversation first; a change comes back to run as a pass", () => {
  const client = readFileSync("src/ui/client.ts", "utf8");
  assert.match(client, /void talkOver\(instruction, form\.querySelector\("button\[type=submit\]"\)\);/);
  assert.match(client, /"\/api\/projects\/" \+ projectId \+ "\/chat"/);
  assert.match(client, /if \(out\.change\) return runPass\(text, btn\);/);
  assert.match(client, /res\.body\.getReader\(\)/);
  const idx = readFileSync("src/index.ts", "utf8");
  assert.match(idx, /const understood = parseRules\(text\)\.rules\.length > 0 \|\| HALF_AS_LONG\.test\(text\) \|\| editShapes\(text, \[\]\)\.length > 0 \|\| showsSaid\(text\)\.length > 0;/);
  assert.match(idx, /if \(talkOrChange\(text, understood\) === "change"\) return c\.json\(\{ change: true \}\);/);
  assert.match(idx, /const missing = quotesNotFound\(said, blocks\.map\(\(b\) => b\.text\)\);/);
  /* Proved on real rows by test/erase.test.ts; this is that the conversation is on the list it works from. */
  assert.match(readFileSync("src/erase.ts", "utf8"), /const OF_A_PROJECT = \[[^\]]*"cut_talk"/, "closing an account takes the conversation with it");
});
