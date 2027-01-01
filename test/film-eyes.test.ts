/** What a chat is told and shown of a stretch of the finished video (src/film-eyes.ts, container/watch.mjs, decision 242). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { movesSay, runsOver, watchOf } from "../src/film-eyes.ts";
import type { Heard } from "../src/film-check.ts";
import type { PlayShot } from "../src/film-player.ts";
// @ts-expect-error the container's own code has no types
import { movesOf, SHEET, watchAsk, watchPicture } from "../container/watch.mjs";

const shot = (n: number, startS: number, dur: number, o: object = {}): PlayShot => ({ section: "s1", shot: n, startS, dur, look: "picture", captions: false, sound: { mode: "vo", text: `Line ${n} is said here.`, take: null }, ...o }) as never;
const SHOTS = [shot(1, 0, 6), shot(2, 6, 4), shot(3, 10, 14)], nOf = (s: PlayShot): number => s.shot;
/** Loud between these seconds, for the voice and for everything. */
const heard = (voice: number[][], rest: number[][] = []): Heard => { const hz = 20, lv = (l: number[][]): number[] => Array.from({ length: 24 * hz }, (_, k) => (l.some(([a, b]) => k / hz >= a && k / hz < b) ? -18 : -90)); const said = lv(voice); return { hz, said, all: lv([...voice, ...rest]), ends: [] } as never; };

test("ACCEPTANCE: it says in seconds where the voice sits between the cuts, the quiet inside a shot, music by itself, and where there is nothing at all", () => {
  const w = watchOf(SHOTS, heard([[0.5, 2], [3.5, 5], [5.8, 9], [12, 14]], [[14, 17]]), nOf, 0, false);
  assert.deepEqual(w.lines.slice(0, 3), [
    "Shot 1, 0:00 to 0:06, 6 s, the voice starts 0.5 s in, the voice goes on over the cut after it, quiet inside it: 1.5 s at 0:02, 0.8 s at 0:05.",
    "Shot 2, 0:06 to 0:10, 4 s, a voice is already going when it starts, and stops 1 s before the cut.",
    "Shot 3, 0:10 to 0:24, 14 s, the voice starts 2 s in, and stops 10 s before the cut.",
  ]);
  assert.equal(w.lines[3], "Music or other sound with nobody talking: 0:14 to 0:17.");
  assert.equal(w.lines[4], "Nothing to hear at all: 0:00 to 0:00.5, 0:02 to 0:03.5, 0:05 to 0:05.8, 0:09 to 0:12, 0:17 to 0:20.");
  assert.deepEqual([w.long, w.every, w.cuts, w.said.length], [20, 0.5, [{ at: 0, n: 1 }, { at: 6, n: 2 }, { at: 10, n: 3 }], 400]);
});

test("close, it is five seconds at eight a second; the end is as far as it goes; the cuts under one line are there; and with no sound measured it says so", () => {
  const w = watchOf(SHOTS, null, nOf, 5, true);
  assert.deepEqual([w.from, w.long, w.every, w.cuts.map((c) => c.n)], [5, 5, 0.125, [2]]);
  assert.match(w.lines.at(-1)!, /couldn't be measured/);
  assert.ok(!/voice/.test(w.lines[0]));
  const end = watchOf(SHOTS, null, nOf, 500, false);
  assert.deepEqual([end.from, end.long], [23, 1]);
  const m = watchOf([shot(1, 0, 9, { montage: { cuts: [{}, {}, {}], edges: [0, 2, 5] } })], null, nOf, 0, false);
  assert.deepEqual(m.cuts, [{ at: 0, n: 1 }, { at: 2, n: 0 }, { at: 5, n: 0 }]);
  assert.ok(w.cues.every((c) => c.b > 0 && c.a < 5) && w.cues.length > 0);
});

test("a breath isn't a silence, and a click isn't a voice", () => {
  const l = [1, 1, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0];
  assert.deepEqual(runsOver(l, 10, 1, 0.15), [[0, 0.5]]);
});

test("what moves is told from what is cut: a cut isn't movement", () => {
  const still = Array(40).fill(0.1);
  assert.match(movesSay(still, 60, [])!, /standing still: 1:00 to 1:04/);
  /* A tenth either side of it, as a file squeezes it. */
  const cut = [...still]; cut[19] = cut[20] = cut[21] = 40;
  assert.ok(!/A lot is moving/.test(movesSay(cut, 0, [2])!));
  assert.match(movesSay([...Array(20).fill(2), ...Array(20).fill(12)], 0, [])!, /A lot is moving: 0:02 to 0:04/);
});

test("the picture: each frame at its time, the voice and the cuts where they are", async () => {
  assert.equal(watchAsk({ url: "x", from: 0, long: 400, every: 0.5 }), null);
  assert.deepEqual(movesOf(new Uint8Array([0, 0, 255, 255, 255, 255]), 2), [100, 0]);
  const canvas = await import("@napi-rs/canvas"), f = `${mkdtempSync(`${tmpdir()}/w-`)}/a.mp4`;
  /* Red for five seconds, then blue. */
  const made = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=red:s=320x180:d=5:r=30", "-f", "lavfi", "-i", "color=blue:s=320x180:d=5:r=30", "-filter_complex", "concat=n=2", "-pix_fmt", "yuv420p", "-y", f]);
  if (made.status !== 0) return;
  const hz = 20, said = Array.from({ length: 200 }, (_, k) => (k >= 40 && k < 80 ? -10 : -90));
  const { jpg, moves } = await watchPicture(watchAsk({ url: f, from: 0, long: 10, every: 0.5, hz, said, all: said, cuts: [{ at: 5, n: 2 }], cues: [] }), canvas), img = await canvas.loadImage(jpg), c = canvas.createCanvas(img.width, img.height), g = c.getContext("2d");
  g.drawImage(img, 0, 0);
  const at = (x: number, y: number): number[] => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)], row = SHEET.h + SHEET.sound + SHEET.moves + SHEET.words + SHEET.gap;
  assert.deepEqual([img.width, img.height], [SHEET.w * 10, row * 2]);
  for (let k = 0; k < 10; k++) { const [r, , b] = at(k * SHEET.w + 90, 50); assert.ok(r > 180 && b < 80, `frame ${k} is red`); }
  { const [r, , b] = at(90, row + 50); assert.ok(b > 180 && r < 80, "and the second row is blue"); }
  /* The voice is from two seconds to four: a fifth to two fifths… of a five-second row. */
  const sound = SHEET.h + SHEET.sound - 8, blue = (x: number): boolean => { const [r, , b] = at(x, sound); return b > 180 && r < 190 && r > 90; };
  assert.deepEqual([1.5, 2.5, 3.5, 4.5].map((s) => blue(Math.round((s / 5) * SHEET.w * 10))), [false, true, true, false]);
  assert.ok(moves.indexOf(Math.max(...moves)) >= 48 && moves.indexOf(Math.max(...moves)) <= 50, "the cut is where it changes");
});
