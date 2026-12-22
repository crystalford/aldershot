/**
 * A PHOTO ON A TABLE (src/photo-table.ts): a real picture filmed the way a
 * documentary films one, in every film, from a rule that can be switched off.
 *
 * In the person's terms: put a photo on a shot and it is lit, tilted and
 * drifted over, sharp where you pointed; the edge of the photo never shows;
 * what you preview is what is rendered; choose any other camera and that is
 * what it does; switch the rule off and every photo pushes in as it did.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { TABLE, TABLE_PAGE, tableEngine, type TablePicture } from "../src/photo-table.ts";
import { editShot, filmNow, getFilmPlan, openSampleFilm, switchWide } from "../src/film-store.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { PUSH_FPS, filmRenderPlan } from "../src/film-render.ts";
import { shotsNow } from "../src/film-player.ts";
import { playerScript } from "../src/ui/pages/film-player.ts";
import { wideAsk } from "../src/film-wide.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/** A picture painted by a function of where each point is, 0 to 1 across and down. */
const paint = (w: number, h: number, f: (x: number, y: number) => [number, number, number]): TablePicture => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const [r, g, b] = f((x + 0.5) / w, (y + 0.5) / h);
    data[o] = r; data[o + 1] = g; data[o + 2] = b; data[o + 3] = 255;
  }
  return { w, h, data };
};
const at = (px: Uint8ClampedArray, W: number, H: number, fx: number, fy: number) => { const o = (Math.round(fy * (H - 1)) * W + Math.round(fx * (W - 1))) * 4; return [px[o], px[o + 1], px[o + 2]]; };

test("the photo's edge never shows: every corner of the frame is on the picture, for any shape of photo, any point and every moment", () => {
  for (const asp of [0.4, 0.66, 1, 1.33, 1.78, 3.2]) for (const [x, y] of [[0.5, 0.5], [0, 0], [1, 1], [0.02, 0.9], [0.95, 0.1]]) for (const lt of [0, 0.5, 2, 4.4, 8, 20]) {
    const { m, far } = TABLE.placeAt(asp, 16 / 9, lt, 8, x, y);
    for (const cx of [-1, 1]) for (const cy of [-9 / 16, 9 / 16]) {
      const z = far[0] * cx + far[1] * cy + far[2];
      const u = (m[0] * cx + m[1] * cy + m[2]) / z, v = (m[3] * cx + m[4] * cy + m[5]) / z;
      assert.ok(z > 0.5 && u >= 0 && u <= 1 && v >= 0 && v <= 1, `${asp} at ${x},${y}, ${lt}s: ${u.toFixed(3)},${v.toFixed(3)}`);
    }
  }
});

test("it is the photo the right way round, tilted rather than flat, and it moves the whole time", () => {
  /* Red grows across, green grows down, on an even blue. */
  const tex = paint(640, 480, (x, y) => [255 * x, 255 * y, 128]);
  const f = (lt: number) => TABLE.frame(tex, 160, 90, lt, 8, { x: 0.5, y: 0.5 });
  const a = f(4);
  const [l, r, t, b] = [at(a, 160, 90, 0.1, 0.5), at(a, 160, 90, 0.9, 0.5), at(a, 160, 90, 0.5, 0.1), at(a, 160, 90, 0.5, 0.9)];
  assert.ok(r[0] / r[2] > l[0] / l[2] + 0.5, "left is left");
  assert.ok(b[1] / b[2] > t[1] / t[2] + 0.5, "up is up");
  /* Tilted: the frame takes in more of the picture along one edge than the other. */
  const { m, far } = TABLE.placeAt(4 / 3, 16 / 9, 0, 8, 0.5, 0.5);
  const u = (cx: number, cy: number) => (m[0] * cx + m[1] * cy + m[2]) / (far[0] * cx + far[1] * cy + far[2]);
  const top = u(1, 0.5) - u(-1, 0.5), low = u(1, -0.5) - u(-1, -0.5);
  assert.ok(Math.abs(top - low) / low > 0.05, `${top} across the top, ${low} across the bottom`);
  for (let lt = 0; lt < 8; lt += 1) assert.notDeepEqual(f(lt), f(lt + 1), `still at ${lt}s`);
  /* The same moment twice is the same frame, to the last speck of dust (invariant 1). */
  assert.deepEqual(f(3.21), f(3.21));
});

test("lit and sharp where it is aimed, darker and softer away from it", () => {
  const grey = paint(960, 640, () => [180, 180, 180]);
  const lum = (px: Uint8ClampedArray, fx: number) => at(px, 320, 180, fx, 0.5)[2];
  const left = TABLE.frame(grey, 320, 180, 0, 8, { x: 0.1, y: 0.5 }), right = TABLE.frame(grey, 320, 180, 0, 8, { x: 0.9, y: 0.5 });
  assert.ok(lum(left, 0.05) > lum(left, 0.95) + 20, "lit on the left");
  assert.ok(lum(right, 0.95) > lum(right, 0.05) + 20, "lit on the right");
  /* Fine stripes: how much one point differs from the next says how sharp it is there, against how bright. */
  const stripes = paint(960, 640, (x) => { const v = Math.floor(x * 320) % 2 ? 210 : 60; return [v, v, v]; });
  const edge = (px: Uint8ClampedArray, from: number, to: number) => {
    let d = 0, s = 0;
    for (let y = 60; y < 120; y++) for (let x = Math.round(from * 960); x < to * 960; x++) { const o = (y * 960 + x) * 4; d += Math.abs(px[o + 2] - px[o + 6]); s += px[o + 2]; }
    return d / s;
  };
  const px = TABLE.frame(stripes, 960, 180, 2, 8, { x: 0.05, y: 0.5 });
  assert.ok(edge(px, 0.02, 0.2) > edge(px, 0.8, 0.98) * 1.3, `${edge(px, 0.02, 0.2)} where it is aimed, ${edge(px, 0.8, 0.98)} away from it`);
});

test("the same softness on the screen however close the camera is, whichever it was drawn at first", () => {
  const stripes = paint(500, 282, (x) => { const v = Math.floor(x * 125) % 2 ? 210 : 60; return [v, v, v]; });
  const near = { close: 0.2, pitch: -0.5, light: 0, dust: 0 };
  const fresh = TABLE.frame(paint(500, 282, (x) => { const v = Math.floor(x * 125) % 2 ? 210 : 60; return [v, v, v]; }), 320, 180, 3, 8, { x: 0.5, y: 0.5 }, undefined, near);
  TABLE.frame(stripes, 320, 180, 3, 8, { x: 0.5, y: 0.5 }, undefined, { ...near, close: 0.9 });
  assert.deepEqual(TABLE.frame(stripes, 320, 180, 3, 8, { x: 0.5, y: 0.5 }, undefined, near), fresh);
});

test("a large photograph is brought down before it is drawn, so its detail doesn't crawl", () => {
  /* One-pixel black and white: brought down it is an even grey, and drawn from full size it is noise. */
  const fine = paint(2048, 1024, (x, y) => { const v = (Math.floor(x * 2048) + Math.floor(y * 1024)) % 2 ? 255 : 0; return [v, v, v]; });
  const small = TABLE.sized(fine, 320);
  assert.deepEqual([small.w, small.h], [512, 256]);
  assert.ok(small.data.every((v, i) => i % 4 === 3 || (v >= 126 && v <= 129)));
  assert.equal(TABLE.sized(fine, 320), small, "once");
  const own = paint(400, 300, () => [1, 2, 3]);
  assert.equal(TABLE.sized(own, 320), own, "a picture near the size asked for is used as it is");
});

test("the engine closes over nothing: its own source, on its own, draws the same frame", () => {
  const again = new Function("__name", `return (${tableEngine.toString()})()`)((f: unknown) => f) as typeof TABLE;
  const tex = paint(300, 200, (x, y) => [255 * x, 90, 255 * y]);
  assert.deepEqual(again.frame(tex, 96, 54, 1.5, 6, { x: 0.3, y: 0.6 }), TABLE.frame(tex, 96, 54, 1.5, 6, { x: 0.3, y: 0.6 }));
});

const KEY = "u/u1/films/f/clips/desk.jpg", SRC = `/media/${KEY}`, URI = "data:image/jpeg;base64,AAAA";
const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = async () => (await getFilmPlan(db, id))!;
  const now = async () => filmNow(db, id, await plan());
  const all = (await now()).film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i } })));
  const { b, ref } = all.find((x) => x.b.picture.kind === "you" && pictureNeed(x.b) === "empty")!;
  await addFilmClip(db, { projectId: id, ref, key: KEY, mime: "image/jpeg", durMs: null }, Date.now() - 60_000);
  const shot = async () => shotsNow(await now()).find((x) => x.section === ref.section && x.shot === ref.i + 1)!;
  const set = async (o: Record<string, unknown>, moveWas = "table") => editShot(db, id, await plan(), ref, { kind: "you", what: b.picture.what, still: true, moveWas, ...o } as never);
  return { db, id, ref, shot, set };
};

test("ACCEPTANCE: a photo is filmed on a table by the film's rule; any camera chosen holds, the slow push too; the rule off, it pushes in as it did", async () => {
  const w = await open();
  assert.equal((await w.shot()).camera!.move, "table");
  /* Saving the page as it stands writes nothing. */
  assert.equal(await w.set({ move: "table", focus: { x: 0.5, y: 0.5 } }), 0);
  /* The slow push is a choice, and is written: it was the one move that couldn't be chosen for a photo. */
  assert.equal(await w.set({ move: "in" }), 1);
  assert.equal((await w.shot()).camera!.move, "in");
  /* Aimed: lit and sharp at the point clicked. */
  assert.equal(await w.set({ move: "table", focus: { x: 0.2, y: 0.7 } }), 1);
  assert.deepEqual((await w.shot()).camera, { move: "table", x: 0.2, y: 0.7 });
  const other = await open();
  await switchWide(other.db, other.id, "photos", false);
  assert.equal((await other.shot()).camera!.move, "in");
  await switchWide(other.db, other.id, "photos", true);
  assert.equal((await other.shot()).camera!.move, "table");
});

test("the render is sent the player's engine and the photo, with nothing else to move it; words that move hold it still", async () => {
  const w = await open();
  const sh = await w.shot();
  let plan = filmRenderPlan([sh], { [SRC]: URI });
  const cut = plan.cuts[0];
  assert.deepEqual({ ...cut.table, over: undefined }, { tex: URI, over: undefined, dur: sh.dur, x: 0.5, y: 0.5 });
  assert.ok(!cut.table!.over.includes("<image"), "the photo isn't in what is laid over it");
  assert.ok(cut.svg.includes("<image"), "and its held frame is still the photo, for an encoder that can't load the engine");
  assert.deepEqual([cut.push, cut.deep, plan.push], [undefined, undefined, undefined]);
  assert.deepEqual([plan.table, plan.tableFps], [tableEngine.toString(), PUSH_FPS]);
  plan = filmRenderPlan([{ ...sh, kinetic: true }], { [SRC]: URI });
  assert.deepEqual([plan.cuts[0].table, plan.cuts[0].push, plan.table], [undefined, undefined, undefined]);
  /* The page draws it with the same engine, on the canvas over the picture. */
  const script = playerScript();
  assert.ok(script.includes("TB.frame(laid, TABLE_W, TABLE_H, lt, sh.dur, c, im.data);") && script.includes(tableEngine.toString()));
  assert.deepEqual({ ...TABLE_PAGE }, { w: 640, h: 360 });
});

test("said in the conversation, both ways", () => {
  assert.deepEqual(wideAsk("film my photos like a documentary"), { rule: "photos", on: true });
  assert.deepEqual(wideAsk("keep the photos flat"), { rule: "photos", on: false });
  assert.deepEqual(wideAsk("stop putting the photos on a table"), { rule: "photos", on: false });
  assert.deepEqual(wideAsk("don't show the photos flat"), { rule: "photos", on: true });
  assert.equal(wideAsk("the lot was flat"), null);
});
