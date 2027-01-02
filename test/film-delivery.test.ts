/**
 * HOW EACH LINE WAS READ (src/film-delivery.ts, decision 261). In the person's
 * terms: I recorded a video, and it tells me which lines I rushed, which I read
 * flat, and how take 2 differs from take 1, against how I usually read and not
 * against anybody else; and it says nothing until it has heard enough of me.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { againstOf, beats, curveIn, deliveryOf, ENOUGH, notesOn, pcmIn, tellAll, usualOf } from "../src/film-delivery.ts";
import { loudIn } from "../src/film-redo.ts";
import type { FilmTake } from "../src/film-takes.ts";
import { renderDelivery } from "../src/ui/pages/film-delivery.ts";

const HZ = 48_000;
interface Read { /** Seconds a word. */ word?: number; /** The voice in hertz, and how far it swings in semitones. */ hz?: number; swing?: number; /** How much quieter the last words are, in decibels. */ tail?: number; stopAfter?: number }
/** A made-up reading: a buzz with a voice's overtones on each word, and nothing between them. */
function read(line: string, r: Read = {}): { file: ArrayBuffer; words: NonNullable<FilmTake["words"]> } {
  const said = line.split(" "), w = r.word ?? 0.3, words: NonNullable<FilmTake["words"]> = [];
  let t = 0.4;
  for (const [i, x] of said.entries()) { words.push({ w: x, s: t, e: t + w }); t += w + 0.05 + (r.stopAfter === i ? 1.2 : 0); }
  const n = Math.ceil((t + 0.5) * HZ), x = new Int16Array(n);
  let turn = 0;
  for (const [i, q] of words.entries()) {
    const hz = (r.hz ?? 120) * 2 ** ((Math.sin(i * 2.1) * (r.swing ?? 4)) / 12), loud = i >= said.length * 0.8 ? 10 ** (-(r.tail ?? 0) / 20) : 1;
    for (let k = Math.round(q.s * HZ); k < q.e * HZ; k++) { turn += (2 * Math.PI * hz) / HZ; let v = 0; for (let h = 1; h < 9; h++) v += Math.sin(turn * h) / h; x[k] = Math.round(v * 6000 * loud); }
  }
  const b = new ArrayBuffer(44 + n * 2), d = new DataView(b), s = (o: number, v: string): void => [...v].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, "RIFF"); d.setUint32(4, 36 + n * 2, true); s(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, HZ, true); d.setUint32(28, HZ * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, "data"); d.setUint32(40, n * 2, true);
  new Int16Array(b, 44).set(x);
  return { file: b, words };
}
const LINE = "He said it would take a week and nobody ever came back to look", of = (r: Read = {}, line = LINE) => { const x = read(line, r); return deliveryOf({ words: x.words }, line, curveIn(x.file))!; };
const USUAL = usualOf(Array.from({ length: 7 }, (_, i) => of({ word: 0.3 + i * 0.003 })))!, says = (r: Read, line = LINE) => notesOn(of(r, line), USUAL).map((n) => n.says);

test("how high a voice is, is heard right, not an octave under; and silence has none", () => {
  for (const hz of [90, 120, 210]) assert.ok(Math.abs(of({ hz, swing: 0 }).high - 12 * Math.log2(hz / 55)) < 0.6, `${hz}: ${of({ hz, swing: 0 }).high}`);
  const c = curveIn(read(LINE).file)!;
  assert.ok(c.st.slice(0, 6).every((x) => x === 0) && c.st.filter((x) => x > 0).length > 40);
});

test("ACCEPTANCE: a rushed line, a flat one, one that trails off and one with a stop in it each say so, in words; the way I usually read says nothing", () => {
  assert.deepEqual(says({}), []);
  assert.match(says({ word: 0.2 })[0]!, /^Rushed: about \d\d% faster than you usually read/);
  assert.match(says({ word: 0.45 })[0]!, /^Slow: /);
  assert.deepEqual(says({ swing: 0.5 }), ["Flat: your voice hardly goes up or down, and it usually does."]);
  assert.match(says({ tail: 12 }).join(), /trails off/);
  assert.match(says({ hz: 160 }).join(), /^Higher than you usually sound/);
  assert.match(says({ hz: 90 }).join(), /^Lower than you usually sound/);
  assert.match(says({ stopAfter: 4 }).join(), /^A stop of 1\.\d seconds after “take”/);
  assert.ok(says({ word: 0.18, swing: 0.3, tail: 14, hz: 200 }).length === 2, "two at most");
});

test("a stop at a comma is the line's own, and a line too short or with no words placed says nothing", () => {
  const line = "He said it would take, a week and nobody ever came back to look";
  assert.deepEqual(says({ stopAfter: 4 }, line), []);
  assert.equal(deliveryOf({ words: read("He left").words }, "He left", curveIn(read("He left").file)), null);
  assert.equal(deliveryOf({}, LINE, curveIn(read(LINE).file)), null);
  assert.equal(curveIn(new ArrayBuffer(100)), null);
  assert.ok(beats("responsibility") > beats("week") && beats("2014") > 1);
});

test("take 2 is said against take 1, and nothing when they are alike", () => {
  assert.equal(againstOf(of(), of({ word: 0.4, hz: 100, swing: 1 })), "slower, lower and flatter");
  assert.equal(againstOf(of(), of()), null);
});

test("nothing is said until there are six of mine; then the page has the ones that stand out, and the takes", () => {
  const curves = new Map<string, NonNullable<ReturnType<typeof curveIn>>>(), take = (id: string, r: Read = {}): FilmTake => { const x = read(LINE, r); curves.set(id, curveIn(x.file)!); return { id, ref: { section: "s1", i: 0 }, r2Key: id, durMs: 1, at: 1, verdict: "matches", reason: null, measuredMs: 1, words: x.words }; };
  const lines = Array.from({ length: ENOUGH }, (_, i) => ({ at: `s1:${i}`, line: LINE, takes: [take(`k${i}`)] }));
  assert.deepEqual([tellAll(lines.slice(1), curves).enough, tellAll(lines, curves).enough], [false, true]);
  lines[2]!.takes = [take("a"), take("b", { word: 0.19 })];
  const { told } = tellAll(lines, curves);
  assert.deepEqual(told.filter((t) => t.notes.length).map((t) => t.at), ["s1:2"]);
  assert.deepEqual(told[2]!.takes.map((t) => [t.n, t.says]), [[1, ""], [2, "Faster than take 1."]]);
  const html = renderDelivery({ projectId: "p", enough: true, left: 0, told: told.map((t) => ({ at: t.at, n: 1, line: "<i>x", where: "0:01", src: "/media/k", from: 0, to: 2, notes: t.notes, takes: t.takes.map((x) => ({ n: x.n, src: "/media/k", from: 0, to: 2, says: x.says })) })) });
  assert.ok(html.includes("Rushed") && html.includes("Faster than take 1.") && !html.includes("<i>x"));
});

test("whether it is distorted is still counted off the same file", () => {
  const x = read(LINE).file, v = new DataView(x);
  assert.equal(loudIn(x), 0);
  for (let i = 0; i < 30; i++) v.setInt16(44 + 50_000 + i * 2, 32767, true);
  assert.equal(loudIn(x), 30);
  assert.equal(pcmIn(x)!.hz, HZ);
});
