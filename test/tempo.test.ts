/**
 * THE BEAT OF A TRACK (container/tempo.mjs).
 *
 * In the person's terms: they put music under a film and a montage can cut
 * on its bars, without anyone counting beats. This is the counting: tracks
 * whose tempo and first beat are known go in, and the same has to come out;
 * and a track with no steady beat has to come out as having none, because a
 * film cut to a beat that isn't there is cut to nothing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error a plain module the render machine runs, with no types of its own
import * as box from "../container/tempo.mjs";

const { tempoMeter, tempoOf, RATE, HOPS, BPM_MIN, BPM_MAX, LISTEN_S, LEAST_S, SURE } = box as {
  tempoMeter: () => { push(x: Int16Array): void; done(): { bpm: number | null; first: number | null; seconds: number } };
  tempoOf: (onset: number[]) => { bpm: number | null; first: number | null };
  RATE: number; HOPS: number; BPM_MIN: number; BPM_MAX: number; LISTEN_S: number; LEAST_S: number; SURE: number;
};

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5);
const hit = (x: Int16Array, t: number) => {
  const a = Math.round(t * RATE);
  for (let i = 0; i < 400 && a + i < x.length; i++) x[a + i] += Math.round(12000 * Math.exp(-i / 80) * Math.sin(i * 0.9));
};
/** A click every beat from `first`, over noise `noise` times a quiet floor, each hit up to `astray` seconds off. */
function track(bpm: number, first: number, secs: number, noise = 0, astray = 0): Int16Array {
  const x = new Int16Array(RATE * secs);
  for (let i = 0; i < x.length; i++) x[i] = noise * rnd() * 2000;
  if (bpm) for (let t = first; t < secs; t += 60 / bpm) hit(x, t + astray * rnd() * 2);
  return x;
}
const measure = (x: Int16Array, piece = 4096) => {
  const m = tempoMeter();
  for (let i = 0; i < x.length; i += piece) m.push(x.subarray(i, i + piece));
  return m.done();
};
/* A first beat is the same beat one whole beat later. */
const sameBeat = (got: number, want: number, bpm: number) => {
  const beat = 60 / bpm, d = (((got - want) % beat) + beat) % beat;
  return Math.min(d, beat - d);
};

test("a track's tempo and first beat come out as they went in, through noise and loose playing", () => {
  for (const [bpm, first, noise, astray] of [[120, 0.2, 0, 0], [96, 0.05, 0.3, 0], [128.5, 0.31, 0.3, 0], [75, 0.4, 0.5, 0], [140, 0, 1, 0], [61, 0.5, 0.1, 0], [120, 0.2, 4, 0], [100, 0.1, 1, 0.015]] as const) {
    const got = measure(track(bpm, first, 40, noise, astray));
    assert.ok(got.bpm !== null && Math.abs(got.bpm - bpm) < 0.15, `${bpm} a minute came out ${got.bpm}`);
    assert.ok(sameBeat(got.first!, first, bpm) < 0.02, `${bpm}: first beat ${first} came out ${got.first}`);
    assert.equal(got.seconds, 40);
  }
  /* Over a whole film the beat stays put: at 120 a minute, off by under a tenth of a second after three minutes. */
  const got = measure(track(120, 0.2, 60));
  assert.ok(Math.abs(180 * (got.bpm! / 120 - 1)) < 0.1, String(got.bpm));
});

test("a track with no steady beat has none: noise, silence, scattered hits, speech-like bursts, and one too short to tell", () => {
  const none = { bpm: null, first: null };
  const only = (x: Int16Array) => { const { seconds: _s, ...rest } = measure(x); return rest; };
  assert.deepEqual(only(track(0, 0, 30, 1)), none);
  assert.deepEqual(only(track(0, 0, 60, 3)), none);
  assert.deepEqual(only(track(0, 0, 30, 0)), none);
  const scattered = track(0, 0, 40, 0.5);
  for (let k = 0; k < 70; k++) hit(scattered, (rnd() + 0.5) * 39);
  assert.deepEqual(only(scattered), none);
  const speech = new Int16Array(RATE * 40);
  for (let t = 0; t < 40; ) {
    const len = 0.08 + (rnd() + 0.5) * 0.25, a = Math.floor(t * RATE);
    for (let i = 0; i < len * RATE && a + i < speech.length; i++) speech[a + i] = rnd() * 9000;
    t += len + 0.03 + (rnd() + 0.5) * 0.3;
  }
  assert.deepEqual(only(speech), none);
  /* A few seconds is not enough to call a beat. */
  assert.deepEqual(only(track(120, 0, LEAST_S - 1)), none);
  assert.notEqual(measure(track(120, 0, LEAST_S + 4)).bpm, null);
  assert.deepEqual(tempoOf([]), none);
  assert.ok(SURE >= 2.2 && SURE <= 5, "between what noise scores and what a beat does");
});

test("twice or half a tempo fit the same hits: the one nearer 120 a minute is the answer; and only the first two minutes are listened to", () => {
  assert.deepEqual([BPM_MIN, BPM_MAX, HOPS, RATE, LISTEN_S], [60, 180, 100, 8000, 120]);
  const fast = measure(track(174, 0.1, 40, 0.2));
  assert.ok(Math.abs(fast.bpm! - 87) < 0.15, String(fast.bpm));
  const slow = measure(track(64, 0.1, 40, 0.2));
  assert.ok(Math.abs(slow.bpm! - 128) < 0.25 || Math.abs(slow.bpm! - 64) < 0.15, String(slow.bpm));
  /* A track that speeds up after two minutes is measured as what it was before. */
  const long = new Int16Array(RATE * 330);
  long.set(track(100, 0.1, 120));
  long.set(track(150, 0.1, 210), RATE * 120);
  const got = measure(long);
  assert.ok(Math.abs(got.bpm! - 100) < 0.15, String(got.bpm));
  assert.equal(got.seconds, 330, "its whole length is still its length");
  /* The pieces it arrives in don't matter. */
  const x = track(96, 0.05, 30, 0.3);
  assert.deepEqual(measure(x, 333), measure(x, 100000));
});
