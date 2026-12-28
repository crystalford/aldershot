/**
 * FACE LOCK (decision 114): where the eyes go, which clips can't, and that
 * the saved film is framed as the player frames it.
 */
import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error — the container's own file, plain JavaScript
import { holdFilter } from "../container/hold.mjs";
import { faceSays, holdAt, lockRun, looked, readFace, readTrack, type FaceHold, type FaceTrack, type LockCut } from "../src/face-lock.ts";

const FPS = 15;
/** Somebody whose eyes are at (x, y) in a picture w by h, moving by `move` of its width and back over the clip. */
const face = (o: Partial<FaceTrack> & { cx: number; cy: number; move?: number; secs?: number }): FaceTrack => {
  const n = Math.round((o.secs ?? 6) * FPS), m = o.move ?? 0;
  return { w: o.w ?? 1280, h: o.h ?? 720, fps: FPS, from: o.from ?? 0, held: o.held ?? 1, turned: 8, tall: o.tall ?? 0.4, sure: o.sure ?? "1".repeat(n), cuts: o.cuts ?? [], x: Array.from({ length: n }, (_, i) => o.cx + m * Math.sin((i / n) * Math.PI * 2)), y: Array.from({ length: n }, () => o.cy) };
};
const cut = (t: FaceTrack | null, from = 1, len = 3, box: LockCut["box"] = [0, 0, 1, 1]): LockCut => ({ face: { from: 0, till: 6, at: 1, track: t }, box, from, len });
const isHold = (h: unknown): h is FaceHold => typeof h === "object";
/** Where the eyes are on the screen, and how tall the face is there, `s` seconds into the file. */
const seen = (h: FaceHold, t: FaceTrack, s: number): { x: number; y: number; tall: number } => {
  const [l, top, r, b] = holdAt(h, s), i = Math.round((s - t.from) * FPS);
  return { x: (t.x[i] - l) / (r - l), y: (t.y[i] - top) / (b - top), tall: t.tall / (b - top) };
};

test("three people shot differently have their eyes on one point at one size, all the way through", () => {
  const ts = [face({ cx: 0.35, cy: 0.35, move: 0.03 }), face({ cx: 0.6, cy: 0.4, tall: 0.36, w: 640, h: 480 }), face({ cx: 0.5, cy: 0.33, tall: 0.45, move: -0.02, w: 1920, h: 1080 })];
  const got = lockRun(ts.map((t) => cut(t)));
  assert.ok(got.every(isHold), JSON.stringify(got.filter((g) => !isHold(g))));
  const all = got.flatMap((h, k) => [1, 1.6, 2.2, 3, 3.8].map((s) => seen(h as FaceHold, ts[k], s)));
  for (const p of all) {
    assert.ok(Math.abs(p.x - all[0].x) < 0.004 && Math.abs(p.y - all[0].y) < 0.004, `${JSON.stringify(p)} is not where ${JSON.stringify(all[0])} is`);
    assert.ok(Math.abs(p.tall / all[0].tall - 1) < 0.01, "and they are one size");
  }
  assert.ok(all[0].x > 0.3 && all[0].x < 0.7 && all[0].y > 0.28 && all[0].y < 0.5, "somewhere a face is usually framed");
  for (const h of got as FaceHold[]) for (let i = 0; i < h.at.length; i += 2) assert.ok(h.at[i] >= -1e-4 && h.at[i] + h.w <= 1.0001 && h.at[i + 1] >= -1e-4 && h.at[i + 1] + h.h <= 1.0001, "and no edge of the picture is on the screen");
});

test("what is shown has the shape of the screen, whatever the file's is", () => {
  for (const [w, h] of [[640, 480], [1920, 1080], [720, 1280]]) {
    const [k] = lockRun([cut(face({ cx: 0.5, cy: 0.4, tall: 0.3, w, h }))]);
    assert.ok(isHold(k));
    assert.ok(Math.abs((k.w * w) / (k.h * h) - 16 / 9) < 0.001, `${w}x${h}`);
  }
});

test("a face too small to match is left as it was shot, and doesn't spoil the others", () => {
  const big = [face({ cx: 0.5, cy: 0.4 }), face({ cx: 0.45, cy: 0.38 }), face({ cx: 0.55, cy: 0.42 })], tiny = face({ cx: 0.1, cy: 0.85, tall: 0.09 });
  const got = lockRun([cut(big[0]), cut(tiny), cut(big[1]), cut(big[2])]), without = lockRun(big.map((t) => cut(t)));
  assert.equal(got[1], "small");
  assert.deepEqual([got[0], got[2], got[3]], without, "the rest are framed as if it weren't there");
});

test("a very sharp picture may be enlarged further than an old film", () => {
  const at = { cx: 0.5, cy: 0.4 }, others = face({ ...at, tall: 0.42, w: 3840, h: 2160 });
  assert.equal(lockRun([cut(others), cut(others), cut(face({ ...at, tall: 0.13, w: 640, h: 360 }))])[2], "small");
  assert.ok(isHold(lockRun([cut(others), cut(others), cut(face({ ...at, tall: 0.13, w: 3840, h: 2160 }))])[2]), "at four times the detail it isn't soft");
});

test("no face, a face mostly guessed at, and one not looked for yet each say so", () => {
  const ok = face({ cx: 0.5, cy: 0.4 });
  assert.deepEqual(lockRun([cut(null), cut(face({ cx: 0.5, cy: 0.4, sure: "10".repeat(45) })), { ...cut(ok), face: undefined }, { ...cut(ok), len: 5.5 }]), ["none", "unsure", "waiting", "waiting"]);
  assert.match(faceSays(["none"]), /no face was found/);
  assert.match(faceSays(["on", "small"]), /Clip 2 would go soft/);
  assert.doesNotMatch(faceSays(["on", "small", "none", "unsure", "waiting"].map((x) => x as "on")), /%|score/);
});

test("a clip that cuts to something else while it is on is left alone; one that cuts just outside it isn't", () => {
  const at = (cuts: number[], sure?: string) => lockRun([cut(face({ cx: 0.5, cy: 0.4, cuts, ...(sure ? { sure } : {}) }), 1, 3)])[0];
  assert.equal(at([2.5]), "cut");
  assert.ok(isHold(at([0.7, 1.05, 3.95, 4.5])));
  /* Unsure outside what plays doesn't count; a second of it in one go inside does, though most of it is sure. */
  assert.ok(isHold(at([], "0".repeat(14) + "1".repeat(48) + "0".repeat(28))));
  assert.equal(at([], "1".repeat(30) + "0".repeat(13) + "1".repeat(47)), "unsure");
});

test("the black round an old film's picture is never on the screen", () => {
  const t = face({ cx: 0.5, cy: 0.4, tall: 0.35, w: 1280, h: 720 }), box: LockCut["box"] = [0.125, 0, 0.875, 1], [h] = lockRun([cut(t, 1, 3, box)]);
  assert.ok(isHold(h));
  for (let i = 0; i < h.at.length; i += 2) assert.ok(h.at[i] >= 0.1249 && h.at[i] + h.w <= 0.8751);
});

test("a head that swings away for a moment doesn't set the size for all of it", () => {
  const still = face({ cx: 0.5, cy: 0.4 }), swing = face({ cx: 0.5, cy: 0.4 });
  swing.x[30] = 0.93;
  const [a] = lockRun([cut(still)]) as FaceHold[], [b] = lockRun([cut(swing)]) as FaceHold[];
  assert.ok(Math.abs(a.w - b.w) < 0.02);
  assert.ok(Math.max(...b.at.filter((_, i) => i % 2 === 0)) + b.w <= 1.0001);
});

test("between two readings it is drawn between them, and past either end it stays", () => {
  const k = { w: 0.5, h: 0.5, fps: 10, from: 2, at: [0.1, 0.2, 0.2, 0.2, 0.2, 0.4] };
  const near = (a: readonly number[], b: readonly number[]) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-9, `${a} against ${b}`));
  near(holdAt(k, 2.05), [0.15, 0.2, 0.65, 0.7]);
  near(holdAt(k, 0), [0.1, 0.2, 0.6, 0.7]);
  near(holdAt(k, 9), [0.2, 0.4, 0.7, 0.9]);
});

test("the machine's answer is read closely, and anything else is nothing", () => {
  const t = face({ cx: 0.5, cy: 0.4 });
  assert.deepEqual(readTrack(JSON.parse(JSON.stringify(t))), t);
  for (const bad of [null, {}, { ...t, x: [] }, { ...t, y: t.y.slice(1) }, { ...t, x: t.x.map(() => "0.5") }, { ...t, w: 0 }, { ...t, tall: 0 }, { ...t, x: t.x.map(() => 40) }]) assert.equal(readTrack(bad), null);
  const kept = readFace(JSON.stringify({ from: 1, till: 5, at: 9, track: t }));
  assert.ok(looked(kept, 1.2, 3.5) && !looked(kept, 0.5, 2) && !looked(kept, 3, 4) && !looked(undefined, 1, 1));
  assert.equal(readFace("{"), undefined);
});

/** What `perspective` is told a corner is at a frame, worked out as ffmpeg would: its first frame is 1. */
const told = (then: string, corner: string, on: number): number => new Function("on", "W", "H", "max", `return ${new RegExp(`${corner}='([^']+)'`).exec(then)![1]}`)(on + 1, 0, 0, Math.max) as number;

test("the encoder shows the same part of the picture as the page, on every frame, to a quarter of a pixel", () => {
  const t = face({ cx: 0.42, cy: 0.37, move: 0.05, w: 1280, h: 720 }), [k] = lockRun([cut(t, 1, 3)]) as FaceHold[];
  for (const rate of [1, 0.5]) {
    const start = 1.13, f = holdFilter(k, { w: 1280, h: 720 }, { w: 1920, h: 1080, start, secs: 3, rate })!;
    const [cw, ch, cx, cy, W, H] = /crop=(\d+):(\d+):(\d+):(\d+),scale=(\d+):(\d+)/.exec(f.first)!.slice(1).map(Number);
    for (let on = 0; on <= 90; on += 7) {
      const [l, top] = holdAt(k, start + (on / 30) * rate), x = ((l * 1280 - cx) * W) / cw, y = ((top * 720 - cy) * H) / ch;
      assert.ok(Math.abs(told(f.then, "x0", on) - x) < 0.25, `frame ${on}: ${told(f.then, "x0", on)} for ${x}`);
      assert.ok(Math.abs(told(f.then, "y0", on) - y) < 0.25);
    }
    assert.ok(Math.abs(W / cw - 1920 / (k.w * 1280)) < 0.01, "at the size the page shows it");
  }
  assert.equal(holdFilter({ ...k, at: ["x", 1] }, { w: 1280, h: 720 }, { w: 1920, h: 1080, start: 0, secs: 1 }), null);
  assert.equal(holdFilter(k, undefined, { w: 1920, h: 1080, start: 0, secs: 1 }), null);
});
