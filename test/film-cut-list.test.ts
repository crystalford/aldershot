/**
 * A LENGTH FOR EACH CUT (decision 286).
 *
 * Acceptance in the person's terms: Claude writes that the first shot is on
 * for 48 frames, the next for 36 and the next for 24, and that is what plays
 * and what is exported, however many there are.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { forSaid } from "../src/film-cues.ts";
import { fixedStarts, montageCuts } from "../src/film-montage.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const link = (n: number) => `https://www.youtube.com/watch?v=${`v${n}`.padEnd(11, "0")}`;
const list = (frames: number[]): string => frames.map((f, i) => `[${i ? "then" : "quiet"}: Fire ${i + 1} | ${link(i)} | 0:10-0:20 | A | free | for ${f} frames]`).join("\n");
const script = (frames: number[]): string => `# Fire\n\nThey worked at night.\n\n${list(frames)}\n\nThen it stopped.`;
function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  const make = async (s: string) => { const id = await createFilmFromScript(db, "u1", { title: "T", script: s }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!); return { id, now }; };
  const fill = async (f: { id: string; now: () => ReturnType<typeof filmNow> }) => { const n = await f.now(); for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: f.id, ref: w.ref, key: `k${w.cut ?? 0}.mp4`, mime: "video/mp4", durMs: 20_000, startMs: 2000, stock: { credit: "A", url: w.find.url, licence: "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) }); };
  return { raw, db, make, fill };
}
const cutsOf = async (f: { now: () => ReturnType<typeof filmNow> }) => { const s = shotsNow(await f.now()).find((x) => x.montage)!; return { s, starts: montageCuts(s.dur, s.montage!.cuts.length, s.montage!.edges) }; };
const frames = (starts: number[], dur: number): number[] => starts.map((t, k) => Math.round(((starts[k + 1] ?? dur) - t) * 30));

test("ACCEPTANCE: each clip is on for exactly the frames it was given, and the shot is as long as they add up to", async () => {
  const w = world(), want = [48, 36, 24, 18, 12, 9, 6, 5, 4, 4, 3, 2], f = await w.make(script(want));
  await w.fill(f);
  const { s, starts } = await cutsOf(f);
  assert.equal(starts.length, 12, "more than eight");
  assert.deepEqual(frames(starts, s.startS + s.dur - s.startS).slice(0, -1), want.slice(0, -1));
  assert.ok(Math.abs(s.dur - want.reduce((a, b) => a + b, 0) / 30) < 0.02, `${s.dur} seconds`);
});

test("written out again it says the same, and a length changed in the script changes that cut and keeps every clip", async () => {
  const w = world(), f = await w.make(script([48, 36, 45])), out = filmScript(await f.now());
  assert.match(out, /for 1\.6 seconds\]\n\[then:[^\n]*for 1\.2 seconds\]\n\[then:[^\n]*for 1\.5 seconds\]/);
  await w.fill(f);
  const had = (await f.now()).clips.map((c) => c.id);
  assert.deepEqual((await seeSwap(w.db, f.id, script([30, 36, 45]), "T"))!.sections[0]!.lines.map((l) => l.has.clip === null), [true, false, true], "the clips stay on it");
  assert.ok(await swapIn(w.db, f.id, script([30, 36, 45]), "T"));
  const { s, starts } = await cutsOf(f);
  assert.deepEqual(frames(starts, s.dur), [30, 36, 45]);
  assert.deepEqual((await f.now()).clips.map((c) => c.id), had);
  assert.deepEqual([forSaid(1.5), forSaid(48 / 30), forSaid(36 / 30), forSaid(7 / 30), forSaid(2)], ["for 1.5 seconds", "for 1.6 seconds", "for 1.2 seconds", "for 7 frames", "for 2 seconds"]);
});

test("as much of each video is asked for as it is on for, and not an equal share", async () => {
  const w = world(), n = await (await w.make(script([90, 6]))).now();
  assert.deepEqual(wantedOf(n.film, n.finds, n.clips).map((x) => x.shotS), [3, 0.2]);
});

test("over words it says to use a word instead, and what can't be is said", async () => {
  const w = world(), no = (s: string, why: RegExp) => assert.rejects(w.make(`# X\n\n${s}`), why);
  const c = (i: number, more: string, name = "then") => `[${name}: Fire ${i} | ${link(i)} | 0:10-0:20 | A | free${more}]`;
  await no(`Somebody talks here.\n${c(0, "", "clip")}\n${c(1, " | for 48 frames")}`, /Say which word it comes in on instead/);
  await no(`Somebody talks here.\n${c(0, " | for 48 frames", "clip")}`, /words are said over it/);
  await no(c(0, " | for 1 frame", "quiet"), /from 2 frames to 60 seconds/);
  await no(c(0, " | for 90 seconds", "quiet"), /from 2 frames to 60 seconds/);
  await no(`${c(0, " | for 48 frames", "quiet")}\n${Array.from({ length: 60 }, (_, i) => c(i + 1, " | for 4 frames")).join("\n")}`, /more than 60 clips/);
  await no(`${c(0, "", "quiet")}\n${Array.from({ length: 8 }, (_, i) => c(i + 1, "")).join("\n")}\n[side by side]`, /8 is the most that can be on at once/);
});

test("one that doesn't say shares what is left, and a list longer than its shot shows what fits", () => {
  assert.deepEqual(fixedStarts([1, null, 1, null], 6), [0, 1, 3, 4]);
  assert.deepEqual(fixedStarts([2, 2, 2], 3), [0, 2]);
  assert.equal(fixedStarts([null, null], 4), null);
});
