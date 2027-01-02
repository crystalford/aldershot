/**
 * THE SHOTS IN A FILM (container/shots.mjs).
 *
 * In the person's terms: they ask for a film's shots and get each one, whole
 * and once. Here are films whose shots are known, made of pictures drawn with
 * arithmetic, and the things an old print does that aren't cuts: black down
 * both sides, brightness that flickers, a flash, a scratch.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error a plain module the render machine runs, with no types of its own
import * as box from "../container/shots.mjs";

type Shot = { from: number; to: number; best: number; how: string; light: number; sharp: number; move: number; panX: number; panY: number; jolt: number };
const { shotMeter, W, H, FPS } = box as { shotMeter: () => { push(x: Uint8Array): void; done(): { seconds: number; box: number[]; shots: Shot[]; stood: number[][] } }; W: number; H: number; FPS: number };

const SIDE = 20;
/** A picture nobody would take for another: waves of its own size and slant, and a dark block somewhere, slid `dx` across. */
const scene = (k: number, dx = 0) => (x: number, y: number) => {
  const u = x + dx;
  return 120 + 60 * Math.sin(u * (0.05 + 0.031 * k) + k * 2.1) * Math.cos(y * (0.07 + 0.023 * k) + k) + (Math.floor(u / 23 + k) % 3 === 0 && Math.floor(y / 19 + k * 2) % 2 === 0 ? -45 : 15);
};
type Pic = (x: number, y: number) => number;
/** A frame of it, inside the black sides an old film has. */
const frame = (p: Pic, light = 1): Uint8Array => {
  const f = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = SIDE; x < W - SIDE; x++) f[y * W + x] = Math.max(0, Math.min(255, p(x, y) * light));
  return f;
};
const film = (frames: Uint8Array[], piece = 9973) => {
  const all = new Uint8Array(frames.length * W * H);
  frames.forEach((f, i) => all.set(f, i * W * H));
  const m = shotMeter();
  for (let i = 0; i < all.length; i += piece) m.push(all.subarray(i, i + piece));
  return m.done();
};
const hold = (k: number, s: number): Uint8Array[] => Array.from({ length: Math.round(s * FPS) }, () => frame(scene(k)));
const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a}, wanted ${b}`);

test("each shot once, where it starts and ends, inside black sides that never change", () => {
  const { seconds, box: at, shots } = film([...hold(1, 3), ...hold(2, 2), ...hold(3, 4)]);
  assert.deepEqual(at, [0.125, 0, 0.875, 1], "where the picture is, inside the black");
  assert.equal(seconds, 9);
  assert.equal(shots.length, 3, JSON.stringify(shots));
  [[0, 3], [3, 5], [5, 9]].forEach(([a, b], i) => {
    near(shots[i].from, a, 0.17, "starts");
    near(shots[i].to, b, 0.17, "ends");
    assert.ok(shots[i].best >= shots[i].from && shots[i].best < shots[i].to);
  });
});

test("a print that flickers, a flash and a scratch are not cuts", () => {
  const frames = hold(1, 6).map((_, i) => frame(scene(1), 0.8 + 0.25 * Math.abs(Math.sin(i * 1.7))));
  frames[30] = frame(() => 250);
  frames[50] = frame((x, y) => (x > 60 && x < 66 ? 250 : scene(1)(x, y)));
  assert.equal(film(frames).shots.length, 1);
});

test("a dissolve is one join, and neither shot includes the part where both are on", () => {
  const mix = Array.from({ length: FPS }, (_, i) => {
    const t = (i + 1) / (FPS + 1), a = scene(1), b = scene(2);
    return frame((x, y) => a(x, y) * (1 - t) + b(x, y) * t);
  });
  const { shots } = film([...hold(1, 4), ...mix, ...hold(2, 4)]);
  assert.equal(shots.length, 2, JSON.stringify(shots));
  assert.equal(shots[1].how, "dissolve");
  assert.ok(shots[0].to <= 4.3 && shots[1].from >= 4.7, `${shots[0].to} and ${shots[1].from}`);
});

test("a view that moves is one shot, and which way it goes is said by its sign", () => {
  const pan = (by: number) => film(Array.from({ length: 4 * FPS }, (_, i) => frame(scene(1, i * by)))).shots;
  const right = pan(0.5), left = pan(-0.5), still = film(hold(1, 4)).shots;
  assert.deepEqual([right.length, left.length, still.length], [1, 1, 1]);
  /* The view going right is the picture sliding left. */
  assert.ok(right[0].panX > 2 && left[0].panX < -2, `${right[0].panX} and ${left[0].panX}`);
  assert.equal(still[0].panX, 0);
  assert.equal(still[0].move, 0);
});

test("nothing, black and a film shorter than a shot don't throw", () => {
  assert.deepEqual(film([]), { seconds: 0, box: [0, 0, 1, 1], shots: [], stood: [] });
  assert.equal(film(Array.from({ length: 24 }, () => new Uint8Array(W * H))).shots.every((s) => s.light === 0), true);
  assert.deepEqual(film(hold(1, 0.3)).shots, []);
});

test("a picture that stops is found, from where it stopped to where it goes on, through the noise a finish puts on it; somebody sitting still isn't", () => {
  /* One picture with a small thing moving in it, as a face does, and grain over all of it. */
  let seed = 7;
  const grain = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 5;
  const live = (i: number, moves: boolean) => frame((x, y) => scene(1)(x, y) + (moves && x > 70 && x < 84 && y > 30 && y < 44 ? 40 * Math.sin(i * 0.9 + x * 0.4) : 0) + grain());
  const frames = Array.from({ length: 10 * FPS }, (_, i) => live(i, i < 3 * FPS || i >= 7 * FPS));
  const { stood } = film(frames);
  assert.equal(stood.length, 1, JSON.stringify(stood));
  near(stood[0]![0]!, 3, 0.2, "from");
  near(stood[0]![1]!, 7, 0.2, "to");
  assert.deepEqual(film(Array.from({ length: 6 * FPS }, (_, i) => live(i, true))).stood, []);
  assert.deepEqual(film([...hold(1, 1), ...hold(2, 1), ...hold(3, 1)]).stood, [], "three short stills cut together never stop for long enough");
});
