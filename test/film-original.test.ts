/** The same moment in their own video (src/film-original.ts, decision 173). Everything said here is made up. */
import test from "node:test";
import assert from "node:assert/strict";
import type { Line } from "../src/film-hunt.ts";
import { asksFor, better, channelKey, enoughSaid, heardIn, relinked, sameWords, spoken, sure } from "../src/film-original.ts";

/** Words as captions: seven to a line, each word `pace` seconds, from `at`. */
const lines = (text: string, at = 0, pace = 0.4): Line[] => { const w = text.split(/\s+/).filter(Boolean), out: Line[] = []; for (let i = 0; i < w.length; i += 7) { const some = w.slice(i, i + 7); out.push({ s: at + i * pace, e: at + (i + some.length) * pace, t: some.join(" ") }); } return out; };
/** Talk that is different every time it is asked for, and the same for the same seed. */
const NOUNS = "boat kettle garden window ladder engine paper river candle basket hammer teacher market bridge pocket winter orange button carpet doctor".split(" "), VERBS = "carried painted dropped mended borrowed noticed counted folded lifted washed".split(" ");
const talk = (n: number, seed: number): string => { let x = seed * 7919 + 13; const next = (k: number): number => (x = (x * 1103515245 + 12345) % 2147483648) % k; return Array.from({ length: n }, () => `she ${VERBS[next(10)]} the ${NOUNS[next(20)]} by the ${NOUNS[next(20)]}`).join(" "); };
const MOMENT = "so the harbour master told me nobody had signed for the crates and I said that is not my handwriting on the receipt at all",
  MIDDLE = "now to be fair I did pick up two of them on the Tuesday because my brother asked me to and I forgot to write it down",
  AFTER = "and that is why I walked out of the meeting before anybody could ask me about the money";
const near = (a: number, b: number, d = 1.1): void => assert.ok(Math.abs(a - b) <= d, `${a} isn't near ${b}`);
const long = (text: string): number => text.split(/\s+/).length * 0.4;

const before = talk(300, 1), start = long(before);
const original = spoken(lines(`${before} ${MOMENT} ${MIDDLE} ${AFTER} ${talk(300, 2)}`));
const clipOf = (text: string, at = 60): { words: ReturnType<typeof heardIn>; from: number; till: number } => { const l = lines(text, at); return { words: heardIn(l), from: at, till: at + long(text) }; };

test("a clip is found where it is said, to the second", () => {
  const c = clipOf(`${MOMENT} ${MIDDLE}`), s = sameWords(c.words, c.from, c.till, original)!;
  near(s.from, start); near(s.till, start + long(`${MOMENT} ${MIDDLE}`));
  assert.ok(sure(s)); assert.deepEqual(s.left, []);
  assert.match(s.words, /^so the harbour master/);
});

test("words the captions got wrong, and one left out, don't lose it", () => {
  const c = clipOf(MOMENT.replace("harbour", "harper").replace("crates", "grates").replace(" at all", "").replace("is not", "isn't")), s = sameWords(c.words, c.from, c.till, original)!;
  near(s.from, start); assert.ok(s.steady);
});

test("what the copy leaves out of the middle is said, with how long it was and its words", () => {
  const c = clipOf(`${MOMENT} ${AFTER}`), s = sameWords(c.words, c.from, c.till, original)!;
  near(s.from, start); near(s.till, start + long(`${MOMENT} ${MIDDLE} ${AFTER}`));
  assert.equal(s.left.length, 1); near(s.left[0].secs, long(MIDDLE)); near(s.left[0].atS, start + long(MOMENT));
  assert.match(s.left[0].words, /^now to be fair .* write it down$/);
});

test("three minutes left out is still one clip, a pause shortened is nothing left out, and a stray phrase further on isn't the end of it", () => {
  const far = talk(60, 4), v = spoken(lines(`${before} ${MOMENT} ${far} ${AFTER} ${talk(60, 2)}`)), c = clipOf(`${MOMENT} ${AFTER}`), s = sameWords(c.words, c.from, c.till, v)!;
  assert.equal(s.left.length, 1); near(s.left[0].secs, long(far), 2);
  const paused = spoken([...lines(`${before} ${MOMENT}`), ...lines(AFTER, start + long(MOMENT) + 6)]);
  assert.deepEqual(sameWords(c.words, c.from, c.till, paused)!.left, []);
  const stray = clipOf(`${MOMENT} yes I know that is what he said she counted`), later = spoken(lines(`${before} ${MOMENT} ${talk(20, 8)} yes I ${talk(60, 6)}`)), t = sameWords(stray.words, stray.from, stray.till, later)!;
  near(t.till, start + long(`${MOMENT} yes I know that is what he said she counted`));
});

test("words that are said all through a video don't lead away from where the clip is", () => {
  const c = clipOf(`${MOMENT} ${talk(2, 33)}`), s = sameWords(c.words, c.from, c.till, original)!;
  near(s.from, start); assert.deepEqual(s.left, []);
});

test("a clip that is mostly somebody else talking isn't found by the little that is shared", () => {
  const c = clipOf(`${MOMENT.split(" ").slice(0, 9).join(" ")} hold on let me stop this right there because everybody watching has already seen what happened last month when somebody else tried explaining these numbers`);
  assert.equal(sameWords(c.words, c.from, c.till, original), null);
});

test("somebody else talking over the middle of the copy isn't something left out", () => {
  const c = clipOf(`${MOMENT} hold on did everybody hear that he just admitted it right there ${MIDDLE} ${AFTER}`), s = sameWords(c.words, c.from, c.till, original)!;
  near(s.from, start); assert.deepEqual(s.left, []);
});

test("the same words at another pace are another time of saying them", () => {
  const slow = spoken([...lines(before), ...lines(`${MOMENT} ${MIDDLE}`, start, 0.62)]), c = clipOf(`${MOMENT} ${MIDDLE}`), s = sameWords(c.words, c.from, c.till, slow)!;
  assert.equal(s.steady, false); assert.equal(sure(s), false);
  assert.ok(better({ steady: true, share: 0.6 }, s) < 0, "the same recording comes first, with fewer of its words");
});

test("somewhere it isn't said finds nothing, however alike the talk is", () => {
  const c = clipOf(MOMENT);
  assert.equal(sameWords(c.words, c.from, c.till, spoken(lines(talk(2000, 5)))), null);
  const small = clipOf("you know and it was in the of the and I do not that is what it is");
  assert.equal(enoughSaid(small.words), false); assert.equal(sameWords(small.words, small.from, small.till, original), null);
});

test("a phrase said all through a long video doesn't hide the one place it is all said", () => {
  const often = Array.from({ length: 120 }, (_, k) => `nobody had signed for the ${NOUNS[k % 20]}`).join(" "), v = spoken(lines(`${often} ${MOMENT} ${often}`)), c = clipOf(MOMENT), s = sameWords(c.words, c.from, c.till, v)!;
  near(s.from, long(often));
});

test("only the words in the clip's own part are looked for, and music and ums aren't words", () => {
  const all = lines(`${AFTER} ${MOMENT}`, 10), h = heardIn(all, 10 + long(AFTER), 200);
  assert.equal(h[0].w, "so");
  assert.deepEqual(heardIn([{ s: 0, e: 2, t: "[Music] um hello >> there" }]).map((x) => x.w), ["hello", "there"]);
});

test("three hours of talk is gone through in well under a second", () => {
  /* The quickest of three: one go on a machine busy with something else says how busy it was, and stopped a release (2 Jan 2027). */
  const v = spoken(lines(talk(4500, 9))), c = clipOf(talk(40, 9));
  assert.ok(v.words.length > 30_000);
  const took = Math.min(...[0, 1, 2].map(() => { const t = performance.now(); sameWords(c.words, c.from, c.till, v); return performance.now() - t; }));
  assert.ok(took < 900, `${took} ms`);
});

test("a channel is known by its address or its name, and nothing else is one", () => {
  assert.equal(channelKey("https://www.youtube.com/@some.body/videos"), "@some.body");
  assert.equal(channelKey("youtube.com/channel/UCaaaaaaaaaaaaaaaaaaaaaa"), "channel/UCaaaaaaaaaaaaaaaaaaaaaa");
  assert.equal(channelKey("@somebody"), "@somebody");
  for (const no of ["", "somebody", "https://www.youtube.com/watch?v=aaaaaaaaaaa", "https://evil.example/@somebody", "@some body", "@a\" --exec x"]) assert.equal(channelKey(no), null, no);
});

test("what is looked for on it is the copy's title, and the words that say the most, without whose it is", () => {
  const asks = asksFor("Somebody LOSES IT over the crates!! (Harbour reply)", clipOf(MOMENT).words, ["Somebody Else"]);
  assert.equal(asks.length, 2);
  assert.doesNotMatch(asks[0], /somebody/i); assert.match(asks[0], /crates/); assert.match(asks[1], /handwriting/); assert.match(asks[1], /harbour.*receipt/);
  assert.deepEqual(asksFor(null, [], []), []);
});

const V = "https://www.youtube.com/watch?v=aaaaaaaaaaa", O = "https://www.youtube.com/watch?v=bbbbbbbbbbb";
test("the clip in the script is the original's: its link, its time and whose it is", () => {
  const part = `He says it isn't his.\n[clip: Him at the desk | ${V} | 1:02-1:20 | A Reply Channel | fair dealing | crop 0 0 70 80 | zoom]\n[on screen: Not mine]\n[arrow: 62 40 | "here"]\n[then: The receipt | https://www.youtube.com/watch?v=ccccccccccc | 0:10-0:14]`;
  assert.equal(relinked(part, { url: V, from: 62, who: "A Reply Channel", crop: [0, 0, 0.7, 0.8] }, { url: O, from: 723.4, till: 741.9, who: "Somebody" }),
    `He says it isn't his.\n[clip: Him at the desk | ${O} | 12:03.4-12:21.9 | Somebody | fair dealing | zoom]\n[on screen: Not mine]\n[then: The receipt | https://www.youtube.com/watch?v=ccccccccccc | 0:10-0:14]`);
  assert.equal(relinked(part, { url: V, from: 90 }, { url: O, from: 1, till: 2, who: null }), null, "another part of the same video is another clip");
  assert.equal(relinked(`[quiet: The harbour | ${V} | 1:02 | 5 seconds]`, { url: "https://youtu.be/aaaaaaaaaaa", from: 62 }, { url: O, from: 5, till: 10, who: "Somebody" }), `[quiet: The harbour | ${O} | 0:05 | Somebody | 5 seconds]`);
});
