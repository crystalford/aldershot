/**
 * FOLLOW THE SPEAKER (container/follow.mjs, container/faces.py, a short's
 * Reframe): which face the crop follows, how it pans, and the crop
 * expression the encoder is given.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
// @ts-expect-error — the encoder's own module, plain JavaScript
import { cropX, DEAD, pan, SPEED, track } from "../container/follow.mjs";
import { REFRAME_SAYS, REFRAMES, reframeOf } from "../src/render-job.ts";

const face = (cx: number, size = 0.1) => [cx, 0.5, size, size * 1.6, 0.99];
const frames = (...fs: number[][][]) => fs.map((faces, i) => ({ file: `f-${i}.jpg`, faces }));

test("it follows the largest face, keeps to the one it had when another of a size appears, and holds through frames with none", () => {
  assert.deepEqual(track(frames([face(0.3)], [face(0.3, 0.05), face(0.7, 0.2)])), [0.3, 0.7], "the larger one, when it is clearly larger");
  assert.deepEqual(track(frames([face(0.3)], [face(0.32, 0.1), face(0.7, 0.12)])), [0.3, 0.32], "two of a size: the one it was on");
  assert.deepEqual(track(frames([], [face(0.4)], [])), [null, 0.4, null]);
  assert.deepEqual(track(frames([[Number.NaN, 0, 0, 0, 1]], [["x"] as never])), [null, null], "a broken box is no face");
});

test("the crop starts on the face, waits while it stays near the middle, pans no faster than a camera would, and never leaves the picture", () => {
  const crop = 0.32;
  /* Gaps before the first face take the first face; none at all is the middle. */
  assert.deepEqual(pan([null, null, 0.4, 0.4], 0.5, crop), [0.4, 0.4, 0.4, 0.4]);
  assert.deepEqual(pan([null, null], 0.5, crop), [0.5, 0.5]);
  /* Inside the dead zone nothing moves. */
  const small = 0.4 + DEAD * crop * 0.9;
  assert.deepEqual(pan([0.4, 0.4, small, small, small, small], 0.5, crop), [0.4, 0.4, 0.4, 0.4, 0.4, 0.4]);
  /* A jump across the picture is a pan: each step at most SPEED a second, ending with the face back inside the dead zone. */
  const xs = [0.2, 0.2, 0.2, ...Array(20).fill(0.8)];
  const p = pan(xs, 0.5, crop);
  for (let i = 1; i < p.length; i++) assert.ok(Math.abs(p[i] - p[i - 1]) <= SPEED * 0.5 + 1e-4, `step ${i}`);
  assert.ok(Math.abs(p.at(-1) - 0.8) <= DEAD * crop + 1e-4, "it gets there");
  /* One stray box is ignored by the median. */
  assert.deepEqual(pan([0.3, 0.3, 0.3, 0.9, 0.3, 0.3, 0.3], 0.5, crop), Array(7).fill(0.3));
  /* Never past the edge. */
  assert.ok(pan([0.01, 0.01, 0.01], 0.5, crop).every((x: number) => x >= crop / 2 - 1e-9));
  assert.ok(pan([0.99, 0.99, 0.99], 0.5, crop).every((x: number) => x <= 1 - crop / 2 + 1e-9));
  /* A crop as wide as the picture has nowhere to go. */
  assert.deepEqual(pan([0.1, 0.9], 0.5, 1), [0.5, 0.5]);
});

test("the crop's left edge is one ffmpeg expression of time: lines between the keys, a still face one number, held after the last, and kept inside the picture", () => {
  assert.equal(cropX([], 0.5), "(iw-ow)/2");
  assert.equal(cropX([0.4, 0.4, 0.4], 0.5), "clip(iw*0.4-ow/2,0,iw-ow)");
  const e = cropX([0.3, 0.3, 0.4, 0.5, 0.5], 0.5);
  assert.match(e, /^clip\(if\(lt\(t,/);
  assert.equal(e, "clip(if(lt(t,0.500),iw*0.3-ow/2,if(lt(t,1.500),iw*(0.3+(0.2000)*(t-0.500)/1.000)-ow/2,iw*0.5-ow/2)),0,iw-ow)", "a straight run is one line, and it holds after the last bend");
  /* The expression is the crop ffmpeg actually draws: evaluated where ffmpeg is here. */
  const ff = spawnSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=gray:s=640x360:d=2", "-vf", `crop=200:360:x='${e}':y=0`, "-f", "null", "-"], { encoding: "utf8" });
  if (!ff.error) assert.equal(ff.status, 0, ff.stderr);
});

test("Reframe on a short: the canvas's two choices, following by default, and the encoder told which", () => {
  assert.deepEqual([...REFRAMES], ["Follow the speaker", "Whole frame"]);
  assert.deepEqual([reframeOf("Whole frame"), reframeOf("whole"), reframeOf("Follow the speaker"), reframeOf(undefined), reframeOf("<x>")], ["whole", "whole", "follow", "follow", "follow"]);
  assert.match(REFRAME_SAYS, /where it finds no face it keeps the middle/);
  const page = readFileSync("src/ui/pages/cut.ts", "utf8");
  assert.match(page, /\$\{chips\("Reframe", "short-reframe", REFRAMES, "Follow the speaker"\)\}/);
  const client = readFileSync("src/ui/client.ts", "utf8");
  assert.match(client, /pickOne\("short-reframe"\);/);
  assert.match(client, /reframe: chosen\("short-reframe", "Follow the speaker"\),/);
  const index = readFileSync("src/index.ts", "utf8");
  assert.equal((index.match(/reframe: reframeOf\(b\.reframe\)/g) || []).length, 2, "both ways of making a short");
  const job = readFileSync("src/short-render.ts", "utf8");
  assert.match(job, /\.\.\.\(render\.reframe \? \{ reframe: reframeOf\(render\.reframe\) \} : \{\}\),/);
  const enc = readFileSync("container/render.mjs", "utf8");
  assert.match(enc, /if \(plan\.reframe === "whole"\) return PAD;/);
  assert.match(enc, /if \(plan\.reframe !== "follow" \|\| base !== CROP \|\| !shape\) return base;/);
  assert.match(enc, /const vf = await frameFor\(cut, i\);/);
  const docker = readFileSync("container/Dockerfile", "utf8");
  assert.match(docker, /sha256sum -c -\n[\s\S]*COPY faces\.py \.\n[\s\S]*COPY follow\.mjs \./);
  assert.match(docker, /34cd7e60aeff28744c657de7a3dc64e872d506741de66987f3426f2b79f88017  \/opt\/faces\/rfb320\.onnx/);
});
