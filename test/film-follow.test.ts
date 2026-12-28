import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { followed, readPoint, spotOf, type PointAsked, type PointTrack } from "../src/film-follow.ts";
import { markSvg, type DrawnMark } from "../src/film-mark.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { askFaces, runFilmFaces } from "../src/film-faces.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { partsOf } from "../src/film-write.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmScript } from "../src/film-write.ts";
import type { JobMessage } from "../src/queue.ts";

const url = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`;
/** The machine: a thing that goes right a twentieth of the picture a second and grows, seen for `seen` seconds. */
const machine = (seen = 99, asked: PointAsked[] = [], w = 1920) => async (_k: string, _on: string, asks: PointAsked[]): Promise<Array<PointTrack | null>> => asks.map((a) => {
  asked.push(a);
  if (seen === 0) return null;
  const n = Math.round((a.len + 1.2) * 15), t = Array.from({ length: n }, (_, i) => i / 15), last = Math.min(n - 1, Math.round(seen * 15) - 1), at = (i: number) => t[Math.min(i, last)];
  return { w, h: 1080, fps: 15, from: a.from, sure: "1".repeat(last + 1) + "0".repeat(n - last - 1), x: t.map((_, i) => a.at[0] + 0.05 * at(i)), y: t.map(() => a.at[1]), z: t.map((_, i) => 1 + 0.1 * at(i)) };
});
async function film(under: string, look = "") {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, script = `# One\n\nHe walked in at nine and nobody said a word to him about it.\n[clip: Him | ${url("him")} | 0:05-0:15 | A | free${look}]\n${under}`.trim(), id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: "free", note: "" }, ...(w.find.look ? { look: w.find.look } : {}) } as never);
  const sent: JobMessage[] = [], shot = async () => shotsNow(await now()).filter((s) => s.section)[0];
  return { raw, db, id, now, shot, sent, ask: async () => askFaces(db, async (m) => { sent.push(m); }, "u1", id, await now(), Date.now() + sent.length * 9e6), find: (m = machine()) => runFilmFaces({ DB: db }, "u1", id, async () => { throw new Error("no face is asked for"); }, undefined, undefined, m) };
}
const at = (m: DrawnMark, t: number): number[] => m.path.slice(Math.min(m.path.length / 3 - 1, Math.round((t - m.at) * m.fps)) * 3).slice(0, 3);
const near = (a: number, b: number, by: number, why: string) => assert.ok(Math.abs(a - b) <= by, `${why}: ${a} and ${b}`);

test("ACCEPTANCE: a ring on a thing is looked for from when it comes up, stays where it was put until then, and goes where the thing goes", async () => {
  const f = await film('[circle: 40 30 10 | "That" | on "nobody"]'), before = (await f.shot()).marks![0], asked: PointAsked[] = [];
  near(at(before, before.at)[0], 384, 12, "where it was put, at first");
  assert.equal(await f.ask(), true);
  assert.deepEqual(await f.find(machine(99, asked)), { done: 1, left: 0 });
  assert.equal(asked.length, 1);
  near(asked[0].from, 5 + before.at, 0.02, "from the word, in the file's own seconds");
  assert.deepEqual([asked[0].at.map((n) => Math.round(n * 1000) / 1000), asked[0].box, Math.round(asked[0].frame * 100) / 100], [[0.4, 0.3, 0.1, 0.178], [0, 0, 1, 1], 1.78]);
  const s = await f.shot(), m = s.marks![0], view = s.clip!.view!, t = m.at + 2, p = 1 + view.push * (t / s.dur);
  assert.equal(s.seek, undefined, "and it isn't looked for again");
  near(at(m, t)[0], (0.5 + (0.4 + 0.05 * 2 - 0.5) * p) * 960, 2, "two seconds on it has gone a tenth of the picture");
  near(at(m, t)[2] / at(m, m.at)[2], (1.2 * p) / (1 + view.push * (m.at / s.dur)), 0.01, "and is as much larger as the thing is");
  assert.equal(m.till, s.dur);
  assert.match(markSvg([m], t, "x"), /<path/);
  assert.equal(await f.ask(), false);
});

test("when the thing goes out of sight the ring goes; followed for too little to go by, or not at all, it is where it was put", async () => {
  const f = await film("[arrow: 40 30]");
  await f.find(machine(2));
  let m = (await f.shot()).marks![0];
  near(m.till, 2, 0.1, "gone when it goes");
  for (const seen of [0.2, 0]) {
    const g = await film("[arrow: 40 30]");
    await g.find(machine(seen));
    const s = await g.shot(); m = s.marks![0];
    assert.deepEqual([m.till, s.seek], [s.dur, undefined], String(seen));
    near(at(m, 3)[0], at(m, 0)[0], 15, "where it was put");
  }
});

test("one that stays isn't looked for, and one with no word comes up when it says, on what is there then", async () => {
  const f = await film("[circle: 40 30 10 | stays]");
  assert.equal(await f.ask(), false);
  assert.match(partsOf(await f.now())[0].text, /\[circle: 40 30 10 \| stays\]/);
  const g = await film("[circle: 40 30 10 | after 1.5 seconds]"), asked: PointAsked[] = [];
  assert.equal((await g.shot()).marks![0].at, 1.5);
  await g.find(machine(99, asked));
  assert.equal(asked[0].from, 6.5);
  /* What the script says is what the film says back, and that changes nothing. */
  const n = await g.now(), said = filmScript(n);
  assert.match(said, /\[circle: 40 30 10 \| after 1.5 seconds\]/);
  await swapIn(g.db, g.id, said, "One", Date.now() + 50, true);
  assert.equal((await g.shot()).seek, undefined, "put in again, it is the same thing in the same file and is known");
});

test("a bar told to follow goes with what it covers, and stays over where that was last seen; until it is found it is where it was put", async () => {
  const f = await film("", " | cover 40 30 50 40 | follow"), before = await f.shot(), asked: PointAsked[] = [];
  assert.match(before.over ?? "", /77777C/);
  assert.equal(before.marks, undefined);
  assert.equal(await f.ask(), true);
  await f.find(machine(2, asked));
  assert.deepEqual(asked[0].at.map((n) => Math.round(n * 100) / 100), [0.45, 0.35, 0.1, 0.1]);
  const s = await f.shot(), m = s.marks![0];
  assert.deepEqual([m.shape, s.over, m.till], ["cover", undefined, s.dur]);
  near(at(m, 1)[0], (0.45 + 0.05) * 960, 2, "gone with it");
  near(at(m, s.dur - 0.1)[0], at(m, 2.2)[0], 1, "left where it was last");
  const w = (t: number) => Number(/width="([\d.]+)" height="[\d.]+" fill="#77777C"/.exec(markSvg([m], t, "x"))![1]);
  near(w(0), 960 * 0.1 * 1.1, 1, "a tenth over what it covers"); near(w(1.5) / w(0), 1.15, 0.02, "and larger as it is");
  assert.match(partsOf(await f.now())[0].text, /cover 40 30 50 40 \| follow/);
  /* One that can't be followed is where it was put, and not gone. */
  const g = await film("", " | cover 40 30 50 40 | follow");
  await g.find(machine(0));
  assert.match((await g.shot()).over ?? "", /77777C/);
  await assert.rejects(film("", " | follow"), /nothing covered/);
});

test("in a picture cropped to fit, where it goes is where that is on the screen", async () => {
  const f = await film("[circle: 50 40 10]");
  /* A file as tall as it is wide: its sides fill the screen, and more is cut from its foot. */
  const n = 200;
  await f.find(async (_k, _o, asks) => asks.map((a) => ({ w: 1080, h: 1080, fps: 15, from: a.from, sure: "1".repeat(n), x: Array(n).fill(0.5), y: Array.from({ length: n }, (_, i) => 0.4 + i * 0.001), z: Array(n).fill(1) })));
  const m = (await f.shot()).marks![0], top = (1 - 9 / 16) * 0.4;
  near(at(m, 0)[1], ((0.4 - top) / (9 / 16)) * 540, 1, "down the screen");
  /* And one that is cropped by the script is as large as it was put, and not larger by the crop. */
  const g = await film("", " | crop 0 0 50 50 | cover 40 30 60 50 | follow");
  await g.find();
  const c = (await g.shot()).marks![0];
  near(at(c, 0)[2], 1, 0.001, "its own size, to begin with"); near(c.rx * 2, 960 * 0.2 * 1.1, 1, "across");
});

test("what the machine says is read whole or not at all, and a place is known by its file, its moment and how it was framed", () => {
  const t: PointTrack = { w: 100, h: 100, fps: 15, from: 1, sure: "1".repeat(30), x: Array(30).fill(0.5), y: Array(30).fill(0.5), z: Array(30).fill(1) };
  assert.deepEqual(readPoint(t), t);
  for (const bad of [{ ...t, sure: "1".repeat(10) + "0" + "1".repeat(19) }, { ...t, x: [0.5] }, { ...t, z: Array(30).fill(0) }, { ...t, fps: 0 }, { ...t, sure: "11" }, null]) assert.equal(readPoint(bad), null);
  const p = { at: [0.4, 0.3, 0.1, 0.1] as [number, number, number, number], box: [0, 0, 1, 1] as [number, number, number, number], frame: 1.778 }, spot = spotOf(1, p), kept = [{ spot, from: 1, till: 3.2, track: t }];
  assert.ok(typeof followed(kept, "k", 1, 2, p) === "object" && "track" in (followed(kept, "k", 1, 2, p) as object));
  assert.ok("ask" in (followed(kept, "k", 1, 5, p) as object), "a longer stretch is looked at again");
  assert.ok("ask" in (followed(kept, "k", 1, 2, { ...p, box: [0.1, 0, 1, 1] }) as object), "and so is another crop");
});
