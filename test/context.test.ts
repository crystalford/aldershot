/**
 * WHERE A MOMENT STARTS.
 *
 * In the person's terms: in a cut where you confirm every clip, each clip
 * still to confirm says how it starts. A clip that opens part-way through
 * a sentence says so, and shows the words of that sentence it leaves out.
 * A clip that opens a sentence shows the sentence that came just before.
 * Where the transcript can't tell, nothing is said about that clip.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { CONTEXT_AHEAD_MS, CONTEXT_BACK_MS, CONTEXT_SHOWS, midSays, STOP_EVERY, startSays, startsHow, startsOf } from "../src/context.ts";
import type { StoredWord } from "../src/cuts.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/** Words half a second each from `at` seconds. */
const W = (text: string, at = 0): StoredWord[] => text.split(" ").map((w, i) => ({ w, s: at + i * 0.5, e: at + i * 0.5 + 0.4 }));
const TALK = "He had the van a week. So when I asked him, he said it was fine. Nobody checked.";
/* index: He0 had1 the2 van3 a4 week.5 So6 when7 I8 asked9 him,10 he11 said12 it13 was14 fine.15 Nobody16 checked.17 */
const at = (i: number) => i * 500;

test("a moment that opens a sentence is clean, with the sentence before it; one that opens mid-sentence says what it leaves out", () => {
  const words = W(TALK);
  assert.deepEqual(startsHow(words, at(6)), { clean: true, lead: "", before: "He had the van a week." });
  assert.deepEqual(startsHow(words, at(11)), { clean: false, lead: "So when I asked him,", before: "He had the van a week." });
  assert.deepEqual(startsHow(words, at(16)), { clean: true, lead: "", before: "So when I asked him, he said it was fine." });
  /* The video's own first word opens a sentence, and nothing came before it. */
  assert.deepEqual(startsHow(words, 0), { clean: true, lead: "", before: "" });
  assert.deepEqual(startsHow(words, at(3)), { clean: false, lead: "He had the", before: "" });
  /* A start that falls inside a word belongs to that word; one in the gap after it, to the next. */
  assert.equal(startsHow(words, at(6) + 200)!.clean, true);
  assert.equal(startsHow(words, at(5) + 450)!.clean, true);
  assert.equal(startsHow(words, at(7) + 100)!.lead, "So");
  /* A closing quote or bracket after the stop still ends the sentence. */
  assert.equal(startsHow(W("He said “no.” Then left. Now this."), at(3))!.clean, true);
  assert.equal(startsHow(W("Is it fine? (It was!) Now this."), at(5))!.clean, true);
});

test("where the transcript can't tell, it says nothing: no word at the start, or no sentence mark in reach", () => {
  assert.equal(startsHow([], 0), null);
  assert.equal(startsHow(W(TALK), 60_000), null);
  /* Far into a video, the words in reach begin mid-sentence and have no stop before the moment. */
  const far = W("and then the van came and nobody said a thing about it. Yes.", 100);
  assert.equal(startsHow(far, 103_000), null);
  /* The same words at the top of a video: its first word opens the sentence. */
  assert.deepEqual(startsHow(W("and then the van came. Fine."), 1000), { clean: false, lead: "and then", before: "" });
  /* A transcript with hardly a stop in it can't say where sentences start: one stop in twenty-five words is the least that counts. */
  assert.equal(startsHow(W("and then the van came"), 1000), null);
  const sparse = (n: number) => W(`One stop. ${Array.from({ length: n - 2 }, (_, i) => `w${i}`).join(" ")}`);
  assert.equal(STOP_EVERY, 25);
  assert.notEqual(startsHow(sparse(25), at(4)), null);
  assert.equal(startsHow(sparse(26), at(4)), null);
  /* A stop in reach, but the sentence before it runs off the front: the start can be told, the sentence before can't. */
  const cut = W("came late. Now this happened.", 100);
  assert.deepEqual(startsHow(cut, 101_000), { clean: true, lead: "", before: "" });
  assert.equal(CONTEXT_BACK_MS, 30_000);
});

test("what is shown is the end nearest the moment, at most 140 characters, from a whole word", () => {
  assert.equal(CONTEXT_SHOWS, 140);
  const long = `${Array.from({ length: 40 }, (_, i) => `word${i}`).join(" ")} end. Now this.`;
  const how = startsHow(W(long), at(41))!;
  assert.ok(how.before.startsWith("…word") && how.before.endsWith("word39 end."), how.before);
  assert.ok(how.before.length <= CONTEXT_SHOWS + 1);
});

test("the sentences", () => {
  assert.equal(startSays({ clean: false, lead: "So when I asked him,", before: "x." }), "It starts part-way through a sentence. Left out before it: “So when I asked him,”");
  assert.equal(startSays({ clean: true, lead: "", before: "He had the van a week." }), "Just before it: “He had the van a week.”");
  assert.equal(startSays({ clean: true, lead: "", before: "" }), "");
  assert.equal(midSays(0), "");
  assert.equal(midSays(1), "1 starts part-way through a sentence. Look at what was left out before confirming.");
  assert.equal(midSays(3), "3 start part-way through a sentence. Look at what was left out before confirming.");
});

test("read from the video's own segments, reaching back thirty seconds and no further, each moment from its own video", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const seg = (id: string, source: string, idx: number, text: string, atS: number) => {
    const words = W(text, atS);
    raw.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, speaker, text, words) VALUES (?,?,?,?,?,NULL,?,?)").run(id, source, idx, atS * 1000, Math.round(words.at(-1)!.e * 1000), text, JSON.stringify(words));
  };
  seg("a1", "A", 0, "He had the van a week.", 0);
  seg("a2", "A", 1, "So when I asked him, he said it was fine.", 3);
  seg("b1", "B", 0, "Different video entirely. It was late.", 0);
  seg("c0", "C", 0, "Long ago this ended.", 10);
  seg("c1", "C", 1, "and it went on and on. Yes. No.", 100);
  /* One long stretch of talk: its only stop is thirty-eight seconds before the moment. */
  seg("d1", "D", 0, `It ended. ${Array.from({ length: 78 }, (_, i) => `w${i}`).join(" ")}`, 100);
  seg("d2", "D", 1, "Yes. No. Yes. No. Yes. No.", 140);
  /* A video whose only stops are more than thirty seconds past the moment: not punctuated where it matters. */
  seg("e1", "E", 0, `One stop. ${Array.from({ length: 70 }, (_, i) => `w${i}`).join(" ")} Yes. No. Yes. No.`, 0);
  const db = fakeD1(raw) as unknown as D1Database;
  const got = await startsOf(db, [
    { id: "m1", source_id: "A", start_ms: 3000 },
    { id: "m2", source_id: "A", start_ms: 5500 },
    { id: "m3", source_id: "B", start_ms: 1500 },
    { id: "m4", source_id: "C", start_ms: 101_000 },
    { id: "m5", source_id: "Z", start_ms: 0 },
  ]);
  assert.deepEqual(got.get("m1"), { clean: true, lead: "", before: "He had the van a week." });
  assert.deepEqual(got.get("m2"), { clean: false, lead: "So when I asked him,", before: "He had the van a week." });
  assert.deepEqual(got.get("m3"), { clean: true, lead: "", before: "Different video entirely." });
  /* The stop that would settle it is ninety seconds back: out of reach, so nothing is said. */
  assert.equal(got.has("m4"), false);
  assert.equal(got.has("m5"), false);
  assert.equal((await startsOf(db, [{ id: "m6", source_id: "D", start_ms: 139_000 }])).has("m6"), false, "a stop further back than thirty seconds is out of reach, even inside the same stretch");
  assert.deepEqual((await startsOf(db, [{ id: "m7", source_id: "D", start_ms: 141_000 }])).get("m7"), { clean: true, lead: "", before: "No." });
  assert.equal(CONTEXT_AHEAD_MS, 30_000);
  assert.equal((await startsOf(db, [{ id: "m8", source_id: "E", start_ms: 2000 }])).has("m8"), false);
  assert.deepEqual([...(await startsOf(db, []))], []);
});

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;
const RULES = [{ id: "r1", n: "01", text: "Before this goes out, I confirm every clip in the cut.", on: true, hand: false, effect: "", kind: "confirm", cid: null }];
const row = (id: string, extra: object) => ({ id, quote: `quote ${id}`, source_title: "A video", in: true, note: "", byRule: null, dropRule: null, confirm: "no", ...extra });

test("on the confirm list: each clip still to confirm says how it starts, the mid-sentence ones loudly and counted; a confirmed one says nothing", () => {
  const html = renderCut({ ...base, view: "footage", rules: RULES, moments: [
    row("a", { starts: "It starts part-way through a sentence. Left out before it: “So when I asked him,”", startsMid: true }),
    row("b", { starts: "Just before it: “He had the <van> a week.”", startsMid: false }),
    row("c", {}),
    row("d", { confirm: "yes", starts: "Just before it: “x.”", startsMid: false }),
  ] } as unknown as CutData);
  const block = html.slice(html.indexOf('id="confirm"'));
  assert.match(block, /<div data-mid-count[^>]*>1 starts part-way through a sentence\. Look at what was left out before confirming\.<\/div>/);
  assert.match(block, /<span data-starts data-mid data-content[^>]*>It starts part-way through a sentence\. Left out before it: “So when I asked him,”<\/span>/);
  assert.match(block, /<span data-starts data-content[^>]*>Just before it: “He had the &lt;van&gt; a week\.”<\/span>/);
  assert.equal([...block.matchAll(/data-starts/g)].length, 2, "nothing for the one that couldn't be told, nor for the confirmed one");
  const calm = renderCut({ ...base, view: "footage", rules: RULES, moments: [row("b", { starts: "Just before it: “x.”", startsMid: false })] } as unknown as CutData);
  assert.doesNotMatch(calm, /data-mid-count/);
});

test("the cut page asks only about the clips still to confirm, and only where the rule is on", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.ok(index.includes("const starts = confirmLeft.size ? await startsOf(c.env.DB, pool.filter((p) => confirmLeft.has(String(p.id))).map((p) => ({ id: String(p.id), source_id: p.source_id, start_ms: p.start_ms }))) : new Map<string, StartsHow>();"));
  assert.ok(index.includes("...(starts.has(String(m.id)) ? { starts: startSays(starts.get(String(m.id))!), startsMid: !starts.get(String(m.id))!.clean } : {}),"));
});
