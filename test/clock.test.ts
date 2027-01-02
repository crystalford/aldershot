/** Every piece of a video on one clock (decision 254): container/clock.mjs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error the encoder's own file, which has no types
import { ON_CLOCK, onClock, stands, ticks } from "../container/clock.mjs";

const box = (kind: string, ...inside: Buffer[]): Buffer => {
  const body = Buffer.concat(inside), b = Buffer.alloc(8);
  b.writeUInt32BE(body.length + 8, 0); b.write(kind, 4, "latin1");
  return Buffer.concat([b, body]);
};
const words = (...n: number[]): Buffer => { const b = Buffer.alloc(n.length * 4); n.forEach((x, i) => b.writeUInt32BE(x, i * 4)); return b; };
const track = (kind: string, per: number, rows: number[][]): Buffer =>
  box("trak", box("mdia", box("mdhd", words(0, 0, 0, per, 0, 0)), box("hdlr", words(0, 0), Buffer.from(kind, "latin1"), words(0, 0, 0)), box("minf", box("stbl", box("stts", words(0, rows.length, ...rows.flat()))))));
const dir = mkdtempSync(join(tmpdir(), "clock-"));
let n = 0;
/** A file with the sound first, so the pictures have to be found, and the index at the end, as a joined one has it. */
const file = (per: number, rows: number[][]): string => {
  const to = join(dir, `${++n}.mp4`);
  writeFileSync(to, Buffer.concat([box("ftyp", Buffer.alloc(24)), box("mdat", Buffer.alloc(5000)), box("moov", track("soun", 48000, [[9, 48000]]), track("vide", per, rows))]));
  return to;
};

test("a piece at thirty on the shared clock is joined as it is, and one on its own clock is not", async () => {
  const good = await ticks(file(15360, [[2371, 512]]));
  assert.equal(good.pictures, 2371);
  assert.ok(Math.abs(good.secs - 79.033) < 0.01);
  assert.equal(onClock(good), true);
  /* The very numbers of the section that stood still: 29.83 a second, 11456 to the second. */
  assert.equal(onClock(await ticks(file(11456, [[2658, 384]]))), false);
  /* The right rate and the wrong clock, which is joined just as badly. */
  assert.equal(onClock(await ticks(file(90000, [[2400, 3000]]))), false);
  /* The right clock and the wrong rate. */
  assert.equal(onClock(await ticks(file(15360, [[2400, 640]]))), false);
  assert.equal(onClock(null), false);
});

test("a finished file whose picture stops is refused, and says from when and for how long", async () => {
  const as = async (rows: number[][]): Promise<string | null> => stands(await ticks(file(15360, rows)));
  assert.equal(await as([[1000, 512], [2, 1], [1, 320], [1000, 512]]), null);
  /* What the joined file had in it: all there, and all at one moment. */
  assert.equal(await as([[10077, 512], [2658, 1], [1, 88.75 * 15360], [13517, 512]]), "the picture would stand still for 89 seconds from 5:36");
  assert.match(String(await as([[300, 512], [1, 15360]])), /stand still for 1 second from 0:10/);
  assert.match(String(stands(null)), /couldn't be read back/);
});

test("the encoder says the rate wherever a section's pictures are made again, and asks before and after joining", () => {
  assert.deepEqual(ON_CLOCK, ["-r", "30", "-video_track_timescale", "15360"]);
  const render = readFileSync("container/render.mjs", "utf8"), parts = readFileSync("container/parts.mjs", "utf8");
  const house = render.slice(render.indexOf("out-house.mp4"), render.indexOf("rename(finished, outPath)"));
  assert.ok(house.includes("film ? ON_CLOCK"));
  const burn = render.slice(render.indexOf('"burning captions"'), render.indexOf('"cleaning up the sound"'));
  assert.ok(burn.includes("film ? ON_CLOCK"));
  const before = render.indexOf("pool(parts, LANES, putOnClock)");
  assert.ok(before > 0 && before < render.indexOf("writeFileSync(listPath, parts.map"));
  assert.ok(render.includes("if (plan.part) await putOnClock(outPath)"));
  assert.ok(parts.indexOf("stands(await ticks(outPath))") > parts.indexOf("pictures came through"));
  assert.ok(readFileSync("container/Dockerfile", "utf8").includes("COPY clock.mjs ."));
});
