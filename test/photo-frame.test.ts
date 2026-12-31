/**
 * THE PART OF A PHOTO THAT FILLS THE FRAME (src/photo-frame.ts,
 * container/frame.mjs, decision 200), with a stand-in for the machine.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
// @ts-expect-error The encoder's own file, plain JavaScript.
import { framed, FRAME } from "../container/frame.mjs";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip, clipSrc, wholeSrc } from "../src/film-clips.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { askFrames, FRAMES_FROM, keepFrame, photosToFrame, readFrame, runFrames, type FrameBox, type FramePhoto } from "../src/photo-frame.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

type Four = [number, number, number, number];
const shape = (w: number, h: number, b: Four): number => ((b[2] - b[0]) * w) / ((b[3] - b[1]) * h);

test("the part chosen is the film's shape, inside the photo, with the face and the top of the head in it", () => {
  /* A standing portrait, 800 by 1200, the face near the top: shown by its middle, it was cut off. */
  const face: Four = [0.4, 0.1, 0.6, 0.24], b = framed(800, 1200, [face]) as Four;
  assert.ok(Math.abs(shape(800, 1200, b) - FRAME) < 0.01);
  assert.ok(b[1] <= face[1] - 0.04 && b[3] >= face[3] && b[1] >= 0, "the head is in");
  const middle = (1 - 800 / FRAME / 1200) / 2; assert.ok(middle > face[1], "and the middle of the photo would have cut it");
  /* Low down in it. */
  const low = framed(800, 1200, [[0.4, 0.8, 0.6, 0.92]]) as Four; assert.ok(low[3] === 1 || low[3] >= 0.92); assert.ok(low[1] < 0.8 && low[3] <= 1);
  /* A face as big as the frame is shown by its middle. */
  const big = framed(800, 1200, [[0.1, 0.2, 0.9, 0.8]]) as Four; assert.ok(Math.abs((big[1] + big[3]) / 2 - 0.5) < 0.01);
});

test("everybody is kept when they fit; otherwise the largest is; somebody far behind doesn't count", () => {
  const two = framed(1000, 1000, [[0.1, 0.3, 0.25, 0.45], [0.7, 0.45, 0.85, 0.6]]) as Four; assert.ok(two[1] <= 0.3 && two[3] >= 0.6);
  const apart = framed(800, 1200, [[0.3, 0.05, 0.6, 0.25], [0.3, 0.8, 0.5, 0.93]]) as Four; assert.ok(apart[1] <= 0.05 && apart[3] < 0.8);
  const behind = framed(800, 1200, [[0.3, 0.6, 0.7, 0.85], [0.1, 0.1, 0.13, 0.12]]) as Four; assert.ok(behind[1] > 0.3);
  const near: Four = [0.3, 0.5, 0.7, 0.62]; assert.deepEqual(framed(800, 1200, [near, [0.1, 0.35, 0.13, 0.37]]), framed(800, 1200, [near]));
  const wide = framed(3000, 1000, [[0.8, 0.3, 0.9, 0.6]]) as Four; assert.ok(wide[0] > 0.3 && wide[2] >= 0.9 && wide[1] === 0 && wide[3] === 1);
});

test("with nobody in it a tall photo is shown from above its middle, and one of the film's shape is left alone", () => {
  const b = framed(800, 1200, []) as Four; assert.ok(b[1] > 0 && b[1] < (1 - (b[3] - b[1])) / 2);
  assert.equal(framed(1920, 1080, []), null); assert.equal(framed(1600, 880, [[0, 0, 0.1, 0.1]]), null); assert.equal(framed(0, 10, []), null);
  assert.equal(readFrame(["0", "0.1", "1", "0.5"])?.join(), "0,0.1,1,0.5"); assert.equal(readFrame([0, 0.5, 1, 0.4]), null); assert.equal(readFrame([0, 0, 2, 1]), null); assert.equal(readFrame(["", "x", "1"]), null);
});

const SCRIPT = `# One

He stood at the door.
[photo: Him at the door | https://example.org/a | Somebody | free]

She was at the window.
[photo: Her at the window | https://example.org/b | Somebody | free]`;
async function world() {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES ('ann', 'ann@example.invalid', 'studio', 0, 1)").run();
  const r = await connectServer(db, "ann", "grant", "https://aldershot.io", null, null, undefined, async () => {}).call("start_film", { title: "F", script: SCRIPT } as never), id = /\/p\/([^/]+)\/film/.exec((r.content as Array<{ text: string }>)[0].text)![1];
  const files = new Map<string, unknown>(), env = { DB: db, MEDIA: { put: async (k: string, b: unknown) => void files.set(k, b) } } as never, now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const put = async (i: number, name: string, at: number) => addFilmClip(db, { projectId: id, ref: { section: (await now()).film.sections[0].id, i }, key: `u/ann/films/${id}/${name}.jpg`, mime: "image/jpeg", durMs: null }, at);
  const box: FrameBox = [0, 0.05, 1, 0.425], asked: string[] = [], ask: FramePhoto = async (k) => { asked.push(k); if (k.includes("bad")) throw new Error("no"); return k.includes("flat") ? null : { box, bytes: new Uint8Array([1]) }; };
  return { raw, db, id, env, files, now, put, asked, box, ask, run: (key?: string) => runFrames(env, "ann", id, { ask, key }) };
}

test("a photo is looked at once, and what plays is the part chosen; the photo itself is kept", async () => {
  const w = await world(); await w.put(0, "tall", FRAMES_FROM + 1); await w.put(1, "flat", FRAMES_FROM + 2);
  assert.equal((await w.run()).done, 2); assert.equal((await w.run()).done, 0, "once each"); assert.equal(w.asked.length, 2);
  const n = await w.now(), tall = n.clips.find((c) => c.key.includes("tall"))!, flat = n.clips.find((c) => c.key.includes("flat"))!;
  assert.match(clipSrc(tall), /\/framed-\w+\.jpg$/); assert.match(wholeSrc(tall), /tall\.jpg$/); assert.deepEqual(tall.framed?.box, w.box); assert.match(clipSrc(flat), /flat\.jpg$/);
  const shots = shotsNow(n); assert.equal(shots.find((s) => s.image?.includes("framed-"))?.image, clipSrc(tall), "the player shows it"); assert.ok(w.files.has(clipSrc(tall).slice(7)));
});

test("one put on before this is left until it is asked for, and so is one something is aimed at", async () => {
  const w = await world(); await w.put(0, "old", FRAMES_FROM - 1);
  assert.equal((await w.run()).done, 0); const key = (await w.now()).clips[0].key;
  assert.equal((await w.run(key)).done, 1); assert.match(clipSrc((await w.now()).clips[0]), /framed-/);
  const x = await world(); await x.put(0, "tall", FRAMES_FROM + 1); const n = await x.now();
  assert.equal(photosToFrame(n.film, n.clips, n.finds).length, 1);
  const aimed = structuredClone(n.film); aimed.sections[0].blocks[0].camera = { move: "punch", focus: { x: 0.5, y: 0.2 } } as never;
  assert.equal(photosToFrame(aimed, n.clips, n.finds).length, 0);
});

test("where somebody put it stands, and one that can't be read doesn't stop the rest", async () => {
  const w = await world(); await w.put(0, "bad", FRAMES_FROM + 1); await w.put(1, "tall", FRAMES_FROM + 2);
  const first = await w.run(); assert.deepEqual(first, { done: 1, left: 1 }); await assert.rejects(w.run(), /no/, "and says so when nothing could be");
  const tall = (await w.now()).clips.find((c) => c.key.includes("tall"))!;
  await keepFrame(w.db, w.id, tall.key, { copy: "u/ann/mine.jpg", box: [0, 0.5, 1, 0.875], hand: true });
  await w.run().catch(() => {}); const after = (await w.now()).clips.find((c) => c.key.includes("tall"))!; assert.equal(after.framed?.copy, "u/ann/mine.jpg"); assert.equal(after.framed?.hand, true);
  const sent: unknown[] = [], ask = async (only?: string) => askFrames(w.db, async (m) => void sent.push(m), "ann", w.id, await w.now(), only);
  assert.equal(await ask(), true); assert.equal(await ask(), false, "not while one is going"); assert.equal(sent.length, 1);
});
