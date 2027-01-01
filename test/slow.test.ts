/** SLOWED, AND STILL SMOOTH (decision 236): pictures are made between only where a slowed clip hasn't enough of its own. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
// @ts-expect-error plain JavaScript, with no types of its own
import { fpsOf, smoothed } from "../container/slow.mjs";

test("sixty at half speed has enough, thirty hasn't; at its own speed, or with nothing known of it, it is left alone", () => {
  assert.equal(smoothed(0.5, 60), "");
  assert.equal(smoothed(0.5, 59.94), "");
  assert.match(smoothed(0.5, 30), /^minterpolate=fps=30:mi_mode=mci/);
  assert.match(smoothed(0.75, 24000 / 1001), /^minterpolate/);
  for (const [r, f] of [[1, 24], [0.5, undefined], [0, 30], [NaN, 30], [0.5, 0]]) assert.equal(smoothed(r, f), "");
});
test("what ffprobe says of a file is read, and nonsense is nothing", () => {
  assert.ok(Math.abs(fpsOf("24000/1001") - 23.976) < 0.001);
  assert.equal(fpsOf("60/1"), 60);
  for (const s of ["0/0", "", "N/A", undefined, "90000/1"]) assert.equal(fpsOf(s), undefined);
});
test("the encoder leaves a clip with somebody cut out of it as it is, and lays the rest after the clip is its size", () => {
  const enc = readFileSync("container/render.mjs", "utf8");
  assert.ok(enc.includes("viewFor(url, { ...v, asIs: true },") && enc.includes("flags=lanczos,${between(view, url)}setsar=1"));
  assert.ok(readFileSync("container/Dockerfile", "utf8").includes("COPY slow.mjs ."));
});
