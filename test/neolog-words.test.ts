/**
 * NEOLOG'S WORD TABLE, AS SEGMENTS.
 *
 * `transcript_words` is a word table already, which is why bringing it
 * across costs nothing and a transcription costs the footage-hour meter.
 * But Aldershot stores SEGMENTS — utterances with text and a word list,
 * because every moment is a span of them and the editor strikes words inside
 * them — and nothing in the archive says where one utterance ends.
 *
 * So the boundaries are inferred, and every one of them has to be something
 * the words themselves say rather than a guess.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { segmentsFromWords, GAP_MS, MAX_SEGMENT_MS, type NeologWord } from "../src/neolog.ts";

let n = 0;
const w = (word: string, start: number, end: number, speaker: string | null = null): NeologWord => ({
  word, start_time: start, end_time: end, word_index: n++, speaker,
});
const reset = () => { n = 0; };

test("ACCEPTANCE: a sentence ending closes the utterance", () => {
  reset();
  const out = segmentsFromWords([
    w("He", 0, 0.3), w("said", 0.3, 0.6), w("so.", 0.6, 1.0),
    w("Then", 1.1, 1.4), w("he", 1.4, 1.6), w("left.", 1.6, 2.0),
  ]);
  assert.equal(out.length, 2);
  assert.equal(out[0].text, "He said so.");
  assert.equal(out[1].text, "Then he left.");
});

test("ACCEPTANCE: a change of speaker is never one utterance", () => {
  reset();
  const out = segmentsFromWords([
    w("Really", 0, 0.4, "A"), w("though", 0.4, 0.8, "A"),
    w("yes", 0.9, 1.2, "B"), w("really", 1.2, 1.6, "B"),
  ]);
  assert.equal(out.length, 2, "two people ended up in one utterance");
  assert.equal(out[0].text, "Really though");
  assert.equal(out[1].text, "yes really");
});

test("ACCEPTANCE: a pause exactly at the threshold is a boundary", () => {
  /*
   * WRITTEN AT THE BOUNDARY ON PURPOSE, AND IT FOUND A REAL BUG.
   *
   * The comparison was in seconds, and (0.6 + 0.8) - 0.6 is
   * 0.7999999999999999 — so a gap of precisely the threshold was below it.
   * Word timings come out of a speech model as floats, so this would have
   * split the same utterance one way today and another tomorrow. It
   * compares integer milliseconds now, like the rest of the codebase.
   */
  reset();
  const gapS = GAP_MS / 1000;
  const out = segmentsFromWords([
    w("and", 0, 0.3), w("then", 0.3, 0.6),
    w("anyway", 0.6 + gapS, 1.0 + gapS),
  ]);
  assert.equal(out.length, 2, "a gap of exactly the threshold did not break");
});

test("breathing is not a boundary", () => {
  reset();
  const out = segmentsFromWords([
    w("and", 0, 0.3), w("then", 0.3 + GAP_MS / 2000, 0.6 + GAP_MS / 2000),
  ]);
  assert.equal(out.length, 1, "a pause shorter than the gap split an utterance");
});

test("ACCEPTANCE: an hour with no punctuation is not one segment", () => {
  /*
   * The ceiling. A transcript with no full stops and one speaker would
   * otherwise be a single segment an hour long, which breaks striking,
   * captions, and every moment built on top of them.
   */
  reset();
  const words = Array.from({ length: 200 }, (_, i) => w("word", i * 0.3, i * 0.3 + 0.25));
  const out = segmentsFromWords(words);
  assert.ok(out.length > 1, "it never broke");
  for (const s of out) {
    assert.ok(
      s.end - s.start <= MAX_SEGMENT_MS / 1000 + 1,
      `a ${(s.end - s.start).toFixed(1)}s segment ran past the ceiling`,
    );
  }
});

test("ACCEPTANCE: the archive's own order wins, not the order rows arrive in", () => {
  /*
   * word_index is the only thing that says what was said when. A database
   * returning rows unordered would otherwise produce a transcript in the
   * wrong order, which reads as a hallucination and is ours.
   */
  const rows: NeologWord[] = [
    { word: "third.", start_time: 0.8, end_time: 1.2, word_index: 2, speaker: null },
    { word: "First", start_time: 0, end_time: 0.4, word_index: 0, speaker: null },
    { word: "second", start_time: 0.4, end_time: 0.8, word_index: 1, speaker: null },
  ];
  assert.equal(segmentsFromWords(rows)[0].text, "First second third.");
});

test("a word nobody said is not in the transcript", () => {
  /* The same two conditions saidAloud applies, upstream of it: empty text,
     and a span that does not move forward. */
  reset();
  const out = segmentsFromWords([
    w("Real", 0, 0.4), w("   ", 0.4, 0.8), w("zero", 1.0, 1.0), w("words.", 0.8, 1.2),
  ]);
  assert.equal(out[0].text, "Real words.");
});

test("every segment carries its words, with their own times", () => {
  /* Moments are word-id spans (invariant 2), so a segment without its words
     is a segment nothing can be cut out of. */
  reset();
  const out = segmentsFromWords([w("He", 0, 0.3), w("said.", 0.3, 0.9)]);
  assert.deepEqual(out[0].words, [
    { word: "He", start: 0, end: 0.3 },
    { word: "said.", start: 0.3, end: 0.9 },
  ]);
  assert.equal(out[0].start, 0);
  assert.equal(out[0].end, 0.9);
});

test("an empty word table is no segments rather than a throw", () => {
  assert.deepEqual(segmentsFromWords([]), []);
  assert.deepEqual(segmentsFromWords([{ word: null, start_time: null, end_time: null, word_index: null, speaker: null }]), []);
});
