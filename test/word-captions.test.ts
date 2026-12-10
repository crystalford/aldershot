/**
 * CAPTIONS A WORD AT A TIME (src/captions.ts wordCues, container/captions.mjs).
 *
 * In the person's terms: a short can be captioned a few words at a time,
 * each word lighting as it is said; the words on screen never run across a
 * sentence's end or a pause; and a comma in a caption is a comma.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { wordCues, WORD_CUE_WORDS, WORD_PAUSE_MS, type TimedWord } from "../src/captions.ts";
import { captionCues } from "../src/edl.ts";
import { CAPTION_STYLES } from "../src/render-job.ts";
// @ts-expect-error a plain module of the container's, with no types of its own
import { karaoke } from "../container/captions.mjs";

const w = (word: string, startMs: number, endMs: number): TimedWord => ({ w: word, startMs, endMs });
/** Words said one after another, `each` ms long, from `at`. */
const said = (text: string, at = 0, each = 300): TimedWord[] => text.split(" ").map((x, i) => w(x, at + i * each, at + (i + 1) * each));

test("ACCEPTANCE: a few words at a time, never across a sentence's end or a pause, each word with its own time", () => {
  assert.deepEqual([WORD_CUE_WORDS, WORD_PAUSE_MS], [4, 500]);
  const cues = wordCues(said("Eleven days in one kitchen, and one box left to pack. Then the van came."));
  assert.deepEqual(cues.map((c) => c.text), ["Eleven days in one", "kitchen, and one box", "left to pack.", "Then the van came."]);
  for (const c of cues) {
    assert.ok(c.words && c.words.length <= WORD_CUE_WORDS);
    assert.equal(c.start_ms, c.words![0].start_ms);
    assert.equal(c.end_ms, c.words!.at(-1)!.end_ms);
    assert.equal(c.words!.map((x) => x.w).join(" "), c.text);
  }
  /* Every word is in exactly one cue, in order, at its own time. */
  assert.deepEqual(cues.flatMap((c) => c.words!.map((x) => [x.w, x.start_ms])), said("Eleven days in one kitchen, and one box left to pack. Then the van came.").map((x) => [x.w, x.startMs]));
  /* A pause clears the screen: the words either side of it are never up together. */
  const paused = wordCues([w("So", 0, 200), w("anyway", 200, 600), w("we", 600 + WORD_PAUSE_MS, 1300), w("left", 1300, 1600)]);
  assert.deepEqual(paused.map((c) => c.text), ["So anyway", "we left"]);
  assert.deepEqual(wordCues([w("So", 0, 200), w("anyway", 200, 600), w("we", 600 + WORD_PAUSE_MS - 1, 1300), w("left", 1300, 1600)]).map((c) => c.text), ["So anyway we left"]);
  /* A closing quote after the stop still ends the sentence; a word with no length, or nothing in it, is not a word. */
  assert.deepEqual(wordCues(said("He said “no.” And left")).map((c) => c.text), ["He said “no.”", "And left"]);
  assert.deepEqual(wordCues([w("One", 0, 100), w(" ", 100, 200), w("two", 200, 200), w("three", 300, 400)]).map((c) => c.text), ["One three"]);
  assert.deepEqual(wordCues([]), []);
});

test("the cue maker gives words when asked and lines otherwise; a cut with no word timings is a line either way", () => {
  const words = [{ w: "Eleven", s: 10.0, e: 10.3 }, { w: "days", s: 10.3, e: 10.6 }, { w: "in", s: 10.6, e: 10.8 }, { w: "one", s: 10.8, e: 11.0 }, { w: "kitchen.", s: 11.0, e: 11.5 }];
  const cuts = [{ start_ms: 10_000, end_ms: 12_000, text: "Eleven days in one kitchen.", words }, { start_ms: 30_000, end_ms: 32_000, text: "No timings here." }];
  const lines = captionCues({ cuts });
  assert.equal(lines.length, 2);
  assert.equal(lines[0].words, undefined);
  const byWord = captionCues({ cuts }, "words");
  assert.deepEqual(byWord.map((c) => c.text), ["Eleven days in one", "kitchen.", "No timings here."]);
  /* On the short's clock: the first word is said at the start, whatever second of the video it was. */
  assert.deepEqual(byWord[0].words!.map((x) => [x.w, x.start_ms]), [["Eleven", 0], ["days", 300], ["in", 600], ["one", 800]]);
  assert.equal(byWord[1].words![0].start_ms, 1000);
  /* The second cut starts where the first ended on the output, and has no words to light. */
  assert.equal(byWord[2].start_ms, 2000);
  assert.equal(byWord[2].words, undefined);
  /* A cue held longer for reading keeps its words and their times. */
  assert.ok(byWord[1].end_ms >= 1500);
  assert.deepEqual(byWord[1].words, [{ w: "kitchen.", start_ms: 1000, end_ms: 1500 }]);
});

test("the lighting: each word waits for its own time, in hundredths of a second, and stays lit", () => {
  const cue = { start_ms: 1000, end_ms: 3000, words: [{ w: "Eleven", start_ms: 1200, end_ms: 1500 }, { w: "days,", start_ms: 1500, end_ms: 1900 }, { w: "one", start_ms: 2100, end_ms: 2300 }] };
  /* 0.2s before the first word; "Eleven" until "days," starts; "days," until "one" starts (its own 0.4s and the 0.2s after); "one" for its own length. */
  assert.equal(karaoke(cue), "{\\k20}{\\k30}Eleven {\\k60}days, {\\k20}one");
  /* No wait when the first word starts the cue; never a zero or a negative time. */
  assert.equal(karaoke({ start_ms: 0, end_ms: 500, words: [{ w: "Go", start_ms: 0, end_ms: 4 }] }), "{\\k1}Go");
  assert.equal(karaoke({ start_ms: 500, end_ms: 900, words: [{ w: "a", start_ms: 400, end_ms: 600 }, { w: "b", start_ms: 550, end_ms: 700 }] }), "{\\k15}a {\\k15}b");
  /* What the caller strips is stripped from each word, and a word with nothing left isn't given a time. */
  const clean = (t: string) => String(t).replace(/[{}]/g, "").trim();
  assert.equal(karaoke({ start_ms: 0, end_ms: 900, words: [{ w: "{\\b1}loud", start_ms: 0, end_ms: 300 }, { w: "{}", start_ms: 300, end_ms: 400 }, { w: "end", start_ms: 400, end_ms: 900 }] }, clean), "{\\k40}\\b1loud {\\k50}end");
});

test("the style is offered, the short is given its words, and the encoder draws them; a comma is a comma and braces can't open a tag", () => {
  assert.deepEqual([...CAPTION_STYLES], ["Bold", "Clean", "Word by word", "None"]);
  const short = readFileSync("src/short-render.ts", "utf8");
  assert.match(short, /const byWord = render\.caption_style === "Word by word";/);
  assert.match(short, /const words = byWord \? parseWords\(sg\.words\)\.filter\(\(x\) => wordStartMs\(x\) >= start_ms && wordEndMs\(x\) <= end_ms\) : \[\];/);
  assert.match(short, /\}, byWord \? "words" : "lines"\);/);
  assert.match(readFileSync("src/edl.ts", "utf8"), /captions: captionCues\(edl, captionStyle === "Word by word" \? "words" : "lines"\), captionStyle: captionStyle as string/);
  const enc = readFileSync("container/render.mjs", "utf8");
  assert.match(enc, /import \{ karaoke \} from "\.\/captions\.mjs";/);
  assert.match(enc, /const byWord = style === "Word by word";/);
  /* The second colour is dimmer than the first only for this style: that is what a word not yet said looks like. */
  assert.match(enc, /\? `Style: Cap,Instrument Sans,\$\{wordSize\},&H00FFFFFF,&H00A8A8A8,/);
  assert.match(enc, /const text = byWord && Array\.isArray\(c\.words\) && c\.words\.length \? karaoke\(c, clean\) : clean\(c\.text\);/);
  const clean = /const clean = \(t\) => ([^\n]+);/.exec(enc)![1];
  assert.equal(clean, 'String(t).replace(/\\r?\\n/g, " ").replace(/[{}]/g, "").trim()');
  assert.doesNotMatch(clean, /replace\(\/,\/g/, "an escaped comma is drawn as a backslash and a comma");
  /* The container is built with the module the encoder imports. */
  assert.match(readFileSync("container/Dockerfile", "utf8"), /COPY captions\.mjs \.\n/);
});
