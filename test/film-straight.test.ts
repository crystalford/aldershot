/** A whole script read in one go, sorted onto its lines (src/film-straight.ts, decision 241). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mayDiffer, pieceOf, readingsOf, sortReading, type HeardWord } from "../src/film-straight.ts";

/** Words said one after another, a third of a second each, with a longer quiet at "|". */
const say = (text: string): HeardWord[] => { let t = 1; const out: HeardWord[] = []; for (const w of text.split(/\s+/)) { if (w === "|") { t += 1.5; continue; } out.push({ w, s: t, e: t + 0.3 }); t += 0.35; } return out; };
const LINES = ["The wind came over the grass in the spring of that year.", "Nobody thought about what it was carrying.", "Then the rain stopped.", "Four men rode out to the county line to look at it.", "They came back with nothing."];
const read = (r: ReturnType<typeof sortReading>, h: HeardWord[]) => r.readings.map((x) => [x.line, h.slice(x.from, x.to).map((w) => w.w).join(" ")]);

test("read once from start to end, every line is its own words and nothing else", () => {
  const h = say(LINES.join(" | ")), r = sortReading(LINES, h);
  assert.deepEqual(read(r, h), LINES.map((l, k) => [k, l]));
  assert.deepEqual([r.missed, r.asides], [[], []]);
});

test("ACCEPTANCE: tripped over, said again, left out, and with something said that isn't written: the last whole reading is last, the false start is in none, what is missing is said, and so is what is new", () => {
  const h = say(`okay so | The wind came over the | sorry | The wind came over the grass in the spring of that year. | Nobody thought about what it was carrying. | Nobody thought about what it was carrying. | and my grandmother told me she could taste it for a week after | Four men rode out to the county line to look at it. | They came back with nothing.`);
  const r = sortReading(LINES, h);
  assert.deepEqual(r.readings.map((x) => x.line), [0, 1, 1, 3, 4]);
  assert.equal(read(r, h)[0][1], LINES[0], "the false start isn't part of it");
  assert.deepEqual(r.missed, [2]);
  assert.deepEqual(r.asides.map((a) => [a.text, a.after]), [["and my grandmother told me she could taste it for a week after", 1]]);
});

test("heard a little wrong, or said a little differently, it is still that line; something else isn't", () => {
  const h = say("the wind came over the grass in spring of that year | nobody thought much about what it was carrying | four men road out to the county line to look at it");
  assert.deepEqual(sortReading(LINES, h).readings.map((x) => x.line), [0, 1, 3]);
  assert.deepEqual(sortReading(LINES, say("the wind is a thing people in the city don't think of at all in the spring")).readings, []);
  assert.deepEqual([1, 2, 3, 4, 10, 30].map(mayDiffer), [0, 0, 1, 1, 3, 10]);
});

test("a line written twice, and a very short one, go where they belong between the lines round them", () => {
  const lines = ["It started in the kitchen with a letter nobody opened.", "No.", "She read it to him over the phone that same night.", "No.", "And by the morning all of them knew what it said."];
  const h = say(lines.join(" | "));
  assert.deepEqual(sortReading(lines, h).readings.map((x) => x.line), [0, 1, 2, 3, 4]);
  /* Only the second of them was read. */
  const some = say([lines[0], lines[2], lines[3], lines[4]].join(" | ")), r = sortReading(lines, some);
  assert.deepEqual([r.readings.map((x) => x.line), r.missed], [[0, 2, 3, 4], [1]]);
  /* And "no" in the middle of something else isn't the line. */
  assert.ok(!sortReading(lines, say(`${lines[0]} | ${lines[2]} | no wait | ${lines[4]}`)).readings.some((x) => x.line === 1));
});

test("the same words said four times are four readings, in order", () => {
  const l = ["nobody", "came", "back", "from", "there"];
  assert.deepEqual(readingsOf(l, [...l, ...l, "no", ...l, ...l]).map((r) => [r.from, r.to]), [[0, 5], [5, 10], [11, 16], [16, 21]]);
});

test("a piece has room round it, and never the word next door", () => {
  const h: HeardWord[] = [{ w: "a", s: 1, e: 1.3 }, { w: "b", s: 1.5, e: 1.8 }, { w: "c", s: 5, e: 5.3 }];
  assert.deepEqual(pieceOf({ from: 1, to: 2 }, h, 10), { from: 1.4, to: 2.4, in: 0.1, out: 0.4 });
  assert.deepEqual(pieceOf({ from: 0, to: 1 }, h, 10), { from: 0.6, to: 1.4, in: 0.4, out: 0.7 });
  assert.deepEqual(pieceOf({ from: 2, to: 3 }, h, 5.4).to, 5.35);
});
