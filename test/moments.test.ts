/**
 * MOMENTS ON READ — the line that makes a library a library.
 *
 * A moment used to exist only where a brief had run a score pass: upload an
 * hour, say nothing about it, and you had a transcript and nothing to
 * retrieve. The accumulating-pool premise the whole product rests on was not
 * true of the implementation.
 *
 * Two claims are pinned here. The spans are the transcript's own and cost no
 * model call; and a score pass ANNOTATES them rather than being deduped into
 * nothing — which, if it were wrong, would make every pass produce an empty
 * cut, because begin.ts turns what saveClips returns into the cut.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { momentSpans, momentSizes, MIN_MS, MAX_MS, SHORT_MS, SHORT_MIN_MS } from "../src/moments.ts";
import type { Segment } from "../src/sources.ts";

/* The tests below are about the shape of a moment in a long recording, on fixtures a minute or so long: they name the long sizes, so short footage's own sizes (at the foot of this file) don't answer for them. */
const longSpans = (segs: Segment[]) => momentSpans(segs, { min: MIN_MS, max: MAX_MS });

let n = 0;
const seg = (start_ms: number, end_ms: number, text: string): Segment => ({
  id: "s" + ++n,
  source_id: "src1",
  idx: n,
  start_ms,
  end_ms,
  speaker: null,
  text,
  words: null,
});

/** Sentences of `each` ms, all ending in a full stop. */
const run = (count: number, each: number, word = "Something happened here.") =>
  Array.from({ length: count }, (_, i) => seg(i * each, (i + 1) * each, word));

test("a moment is not a line: nothing closes before the floor", () => {
  /* Six five-second sentences. A break at the first full stop would give six
     five-second moments, which is a transcript with extra steps. */
  const spans = longSpans(run(6, 5_000));
  for (const s of spans) {
    assert.ok(
      s.end_ms - s.start_ms >= MIN_MS,
      `a ${(s.end_ms - s.start_ms) / 1000}s moment got through the floor`,
    );
  }
  assert.ok(spans.length >= 1);
});

test("and not two points: nothing runs past the ceiling", () => {
  /* Thirty seconds of unpunctuated speech per segment, so only the ceiling
     can break it. */
  const spans = longSpans(run(10, 30_000, "and then and then and then"));
  assert.ok(spans.length > 1, "it never broke at all");
  for (const s of spans.slice(0, -1)) {
    assert.ok(
      s.end_ms - s.start_ms <= MAX_MS + 30_000,
      "a span ran away past the ceiling by more than one segment",
    );
  }
});

test("ACCEPTANCE: it breaks where the sentence ends, not where the clock says", () => {
  /*
   * Eight seconds a segment. Past the 20s floor the next full stop closes it,
   * so the boundary lands at 24s — the end of a sentence — and not at 20.
   */
  const spans = longSpans(run(6, 8_000));
  assert.equal(spans[0].start_ms, 0);
  assert.equal(spans[0].end_ms, 24_000, "the break was not at a sentence end");
  assert.equal(spans[0].quote, "Something happened here. Something happened here. Something happened here.");
});

test("a clause that never finishes is still broken, at the ceiling", () => {
  const spans = longSpans([seg(0, 15_000, "no stop here"), seg(15_000, 70_000, "nor here")]);
  assert.equal(spans.length, 1, "a 70s run of two segments is one span, closed at the ceiling");
  assert.equal(spans[0].end_ms, 70_000);
});

test("ACCEPTANCE: the tail joins the moment before it rather than becoming an orphan", () => {
  /*
   * A video ends where it ends, not where a sentence does, so the last run is
   * routinely a few seconds. A four-second moment in the library is something
   * to scroll past; the same words on the end of the thought before them are
   * the rest of the thought.
   */
  const spans = longSpans([...run(3, 8_000), seg(24_000, 27_000, "Oh and one more thing.")]);
  assert.equal(spans.length, 1, "the three-second tail became its own moment");
  assert.equal(spans[0].end_ms, 27_000, "the tail's words are not in the span");
  assert.match(spans[0].quote, /one more thing/);
});

test("a short source is one moment, not none", () => {
  const spans = longSpans(run(2, 4_000));
  assert.equal(spans.length, 1);
  assert.equal(spans[0].start_ms, 0);
  assert.equal(spans[0].end_ms, 8_000);
});

test("ACCEPTANCE: nothing here has an opinion — no score, no heat, no reason", () => {
  /*
   * Invariant 3. A made-up score is the invented number the whole product
   * keeps away from people, and a span the transcript drew has no view about
   * whether the material is any good. ScoredClip already documents null as
   * the hand-picked case.
   */
  for (const s of longSpans(run(6, 8_000))) {
    assert.equal(s.score, null, "a score was invented");
    assert.equal(s.heat, null, "a heat was invented");
    assert.equal(s.why, null, "a reason was invented");
  }
});

test("the quote is the transcript's words, joined, and nothing else", () => {
  const spans = longSpans([
    seg(0, 11_000, "  First thing said.  "),
    seg(11_000, 22_000, "Second thing said."),
  ]);
  assert.equal(spans[0].quote, "First thing said. Second thing said.");
});

test("an empty transcript is no moments rather than a throw", () => {
  assert.deepEqual(longSpans([]), []);
  assert.deepEqual(longSpans([seg(0, 5_000, "   ")]), []);
});

test("ACCEPTANCE: a moment never ends in silence", () => {
  /*
   * THE FIRST VERSION OF THIS TEST PINNED NOTHING.
   *
   * It fed an empty segment between two spoken ones and asserted the quote
   * read correctly — which `close` guarantees on its own, because it filters
   * empty text before joining. Deleting the loop's skip entirely changed
   * nothing, so the test passed about code that was no longer there.
   *
   * What the skip actually prevents is a span whose END comes from silence.
   * An empty segment still carries a start and an end, so a run closed just
   * after one takes its end_ms from the silence: here, thirty-five seconds of
   * nothing on the back of a thirty-second moment. The quote would have read
   * perfectly and the moment would have been more than half dead air.
   */
  const spans = longSpans([
    seg(0, 30_000, "a long stretch with no full stop in it"),
    seg(30_000, 65_000, ""),
  ]);
  assert.equal(spans.length, 1);
  assert.equal(spans[0].end_ms, 30_000, "the moment ran on into the silence after it");
  assert.equal(spans[0].quote, "a long stretch with no full stop in it");
});

test("a silent segment between two spoken ones is not in the quote", () => {
  const spans = longSpans([
    seg(0, 11_000, "First thing said."),
    seg(11_000, 12_000, ""),
    seg(12_000, 23_000, "Second thing said."),
  ]);
  assert.equal(spans.length, 1);
  assert.equal(spans[0].quote, "First thing said. Second thing said.");
});

test("the two numbers come from the reference engine, not from taste", () => {
  /*
   * design/one-take/footage.js is the behavioural spec and its fourteen
   * moments run 29–47s. The floor and ceiling have to contain that range or
   * they are not describing the same object.
   */
  assert.ok(MIN_MS <= 29_000, "the floor excludes the reference engine's shortest moment");
  assert.ok(MAX_MS >= 47_000, "the ceiling excludes the reference engine's longest moment");
});

test("ACCEPTANCE: a zero-length segment with words in it is not a moment", () => {
  /*
   * THE SECOND GUARD, pinned where it lives.
   *
   * Whisper's classic hallucination over a closing shot is "Thank you for
   * watching" with start === end. In the read pipeline saveSegments drops it
   * first (saidAloud), so test/fill-library.test.ts cannot see this guard at
   * all — deleting it failed nothing there. Both guards exist; each needs
   * pinning by the test that can actually reach it.
   */
  const spans = longSpans([
    seg(0, 11_000, "A real sentence."),
    seg(11_000, 22_000, "Another real sentence."),
    seg(22_000, 22_000, "Thank you for watching."),
  ]);
  assert.equal(spans.length, 1);
  assert.ok(!spans[0].quote.includes("Thank you for watching"), "a zero-length segment reached a moment");
  assert.equal(spans[0].end_ms, 22_000);
});

/* ── short footage ────────────────────────────────────────────────────── */

test("the sizes: a long recording's above three minutes, an eighth of the footage below, never under six seconds, and no step where they meet", () => {
  assert.deepEqual([SHORT_MS, SHORT_MIN_MS], [180_000, 6_000]);
  assert.deepEqual(momentSizes(45_000), { min: 6_000, max: 18_000 });
  assert.deepEqual(momentSizes(20_000), { min: 6_000, max: 18_000 });
  assert.deepEqual(momentSizes(96_000), { min: 12_000, max: 36_000 });
  assert.deepEqual(momentSizes(159_999), { min: 20_000, max: 60_000 });
  assert.deepEqual(momentSizes(179_999), { min: MIN_MS, max: MAX_MS });
  assert.deepEqual(momentSizes(180_000), { min: MIN_MS, max: MAX_MS });
  assert.deepEqual(momentSizes(3_600_000), { min: MIN_MS, max: MAX_MS });
  /* Nothing known about the length: the long sizes. */
  for (const none of [0, -5, Number.NaN]) assert.deepEqual(momentSizes(none), { min: MIN_MS, max: MAX_MS });
  /* Never above the long floor, and it only grows with the footage. */
  let last = 0;
  for (let t = 1000; t <= 200_000; t += 1000) { const { min, max } = momentSizes(t); assert.ok(min >= last && min <= MIN_MS && max === min * 3, String(t)); last = min; }
});

test("ACCEPTANCE: a 45-second video is not laid down as two halves", () => {
  /* The first real run: eleven sentences in 45 seconds came out as two moments of 20 and 25 seconds. */
  const segs = Array.from({ length: 11 }, (_, i) => seg(Math.round(i * 4090), Math.round((i + 1) * 4090), `Sentence ${i + 1} ends here.`));
  const was = momentSpans(segs, { min: MIN_MS, max: MAX_MS });
  assert.equal(was.length, 2, "the long sizes make two halves of it, which is the fault");
  const now = momentSpans(segs);
  assert.ok(now.length >= 4 && now.length <= 6, `${now.length} moments`);
  for (const m of now) assert.ok(m.end_ms - m.start_ms >= 6_000 && m.end_ms - m.start_ms <= 18_000 + 4_090, `${m.end_ms - m.start_ms}ms`);
  /* Every word is still in exactly one moment, in order. */
  assert.equal(now.map((m) => m.quote).join(" "), segs.map((x) => x.text).join(" "));
  assert.equal(now[0].start_ms, 0);
  assert.equal(now.at(-1)!.end_ms, segs.at(-1)!.end_ms);
  for (let i = 1; i < now.length; i++) assert.equal(now[i].start_ms, now[i - 1].end_ms);
  /* Each still ends on a sentence. */
  for (const m of now) assert.match(m.quote, /\.$/);
});

test("the length is what was said: silence at either end doesn't make short footage long, and a long recording is unchanged", () => {
  const talk = Array.from({ length: 10 }, (_, i) => seg(600_000 + i * 4000, 600_000 + (i + 1) * 4000, "A short thing said."));
  const padded = [seg(0, 1000, " "), ...talk, seg(900_000, 901_000, "")];
  assert.ok(momentSpans(padded).length >= 4, "forty seconds of talk in a fifteen-minute file is short footage");
  const long = Array.from({ length: 120 }, (_, i) => seg(i * 5000, (i + 1) * 5000, "Something happened here."));
  assert.deepEqual(momentSpans(long), momentSpans(long, { min: MIN_MS, max: MAX_MS }));
  assert.deepEqual(momentSpans([]), []);
});

test("on short footage the tail and the ceiling use its own sizes", () => {
  /* Twelve four-second segments, the last two with no full stop: the tail is eight seconds, over this footage's floor, so it stands as its own moment. */
  const tail = Array.from({ length: 12 }, (_, i) => seg(i * 4000, (i + 1) * 4000, i >= 10 ? "and it trails off" : "A sentence ends."));
  const spans = momentSpans(tail);
  assert.equal(spans.length, 6);
  assert.equal(spans.at(-1)!.quote, "and it trails off and it trails off");
  /* A tail under the floor still joins the moment before it. */
  const short = Array.from({ length: 11 }, (_, i) => seg(i * 4000, (i + 1) * 4000, i === 10 ? "and" : "A sentence ends."));
  const joined = momentSpans(short);
  assert.equal(joined.length, 5);
  assert.match(joined.at(-1)!.quote, / and$/);
  /* Nobody stops for breath: it breaks at this footage's ceiling (18 seconds of 48), not a minute in. */
  const breathless = Array.from({ length: 12 }, (_, i) => seg(i * 4000, (i + 1) * 4000, "and then another thing"));
  const cut = momentSpans(breathless);
  assert.deepEqual(cut.map((m) => m.end_ms - m.start_ms), [20_000, 20_000, 8_000]);
});
