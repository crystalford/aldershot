/**
 * A STILL WITH DEPTH — parallax and rack focus on a generated picture
 * (decision 47; src/depth-move.ts, src/film-depth.ts, container/depth.py).
 *
 * In the person's terms: on a generated shot's page, Camera has two more
 * moves, Parallax and Rack focus. Choosing one sends the picture to have its
 * depth read, once; the page says it is being read, and if it couldn't be,
 * says why and offers to read it again. Until it has been read the shot
 * plays as the slow push in. Once it has, the camera slides and near things
 * move more than far ones, or the focus pulls to the point they clicked —
 * in the player and in the rendered file alike.
 *
 * Underneath: the engine is one function sent to the page and the encoder;
 * a slide never folds the picture over itself; the depth is kept beside the
 * picture, named on its row, and never read twice; what the render machine
 * says when it fails never reaches the row.
 *
 * What these can't check is whether the machine reads a real picture's
 * depth: scripts/check-depth.cjs does, against the built image, in CI.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEPTH, DEPTH_MOVES, DEPTH_PAGE, depthEngine, needsDepth, type DepthPicture } from "../src/depth-move.ts";
import { askDepth, depthKey, depthNow, depthSrc, DEPTH_MODEL_NAME, DEPTH_STALE_MS, DEPTH_STOPPED, greyPngSize, NO_MACHINE, NOT_READ, runDepth, type ReadDepth } from "../src/film-depth.ts";
import { aimed, applyShotRules, MOVES, parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { depthWaiting, editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, MOVE_SAYS, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { depthOfShot, depthToRead, filmDrawings, madeOf, pictureKey, runFilmDraw, startDrawings, type FilmDrawing, type GenDeps } from "../src/film-drawings.ts";
import { playerShots, shotsNow, stillMove, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan, PUSH_FPS } from "../src/film-render.ts";
import { DEPTH_LINE, DEPTH_UNTIL, MOVE_TEXT, renderShot } from "../src/ui/pages/film-shot.ts";
import { playerScript, renderNow } from "../src/ui/pages/film-player.ts";
import { MADE_LABEL } from "../src/film-player.ts";
import type { PictureMade } from "../src/picture-makers.ts";
import { filmPackage } from "../src/film-export.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { RUNS_ON } from "../src/usage.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

// ── the engine ─────────────────────────────────────────────────────────

/** A picture made in code: `at(x, y)` answers [r, g, b]. */
function pic(w: number, h: number, at: (x: number, y: number) => [number, number, number]): DepthPicture {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = at(x, y); data.set([r, g, b, 255], (y * w + x) * 4); }
  return { w, h, data };
}
/** A depth picture: `at` answers how near, 0 to 255. */
const depth = (w: number, h: number, at: (x: number, y: number) => number): DepthPicture => pic(w, h, (x, y) => { const v = at(x, y); return [v, v, v]; });

const W = 400, H = 225, D = 6;
const FLAT = depth(W, H, () => 128);
/* A grey field with a white line far away on the left, and a square of near things on the right with a green line down its middle. */
const SCENE = pic(W, H, (x, y) => (x === 80 || x === 81 ? [255, 255, 255] : x >= 240 && x < 320 && y >= 60 && y < 165 && (x === 280 || x === 281) ? [0, 255, 0] : [60, 60, 60]));
const NEAR_SQUARE = depth(W, H, (x, y) => (x >= 240 && x < 320 && y >= 60 && y < 165 ? 255 : 0));
const PARALLAX = { move: "parallax", x: 0.5, y: 0.5 }, RACK = (x: number, y = 0.5) => ({ move: "rack", x, y });

/** Where along a row a colour is strongest: the middle of the brightest run, in frame pixels. `ch` is the channel that marks it, measured against red's neighbour so white and green tell apart. */
function lineAt(f: Uint8ClampedArray, row: number, from: number, to: number, score: (r: number, g: number, b: number) => number): number {
  let sum = 0, wsum = 0;
  for (let x = from; x < to; x++) {
    const o = (row * W + x) * 4, s = Math.max(0, score(f[o], f[o + 1], f[o + 2]));
    sum += s * x; wsum += s;
  }
  assert.ok(wsum > 0, "the line is in the frame");
  return sum / wsum;
}
const white = (r: number, g: number, b: number) => Math.min(r, g, b) - 60;
const green = (r: number, g: number, b: number) => g - Math.max(r, b);

test("the two moves, and what they are called", () => {
  assert.deepEqual([...DEPTH_MOVES], ["parallax", "rack"]);
  for (const m of MOVES) assert.equal(needsDepth(m), m === "parallax" || m === "rack", m);
  assert.equal(needsDepth("spin"), false);
  assert.deepEqual([MOVE_TEXT.parallax, MOVE_TEXT.rack], ["Parallax", "Rack focus"]);
  assert.deepEqual([MOVE_SAYS.parallax, MOVE_SAYS.rack], ["slides past, near things moving more than far ones", "pulls focus"]);
  /* A rack focus is aimed at a point, as a punch is; parallax isn't. */
  assert.deepEqual(MOVES.filter(aimed), ["punch", "rack"]);
});

test("ACCEPTANCE: parallax — what is near crosses one way and what is far the other, and half way through both are where a plain push has them", () => {
  const row = 112;
  const where = (dep: DepthPicture, lt: number) => {
    const f = DEPTH.frame(SCENE, dep, W, H, lt, D, PARALLAX);
    return { far: lineAt(f, row, 0, 200, white), near: lineAt(f, row, 200, W, green) };
  };
  /* With no depth in the picture nothing slides: that is the push alone, and what the slide is measured against. */
  const push = [0, D / 2, D].map((lt) => where(FLAT, lt));
  const deep = [0, D / 2, D].map((lt) => where(NEAR_SQUARE, lt));
  const near = deep.map((p, i) => p.near - push[i].near), far = deep.map((p, i) => p.far - push[i].far);
  /* Near: left of the push at the start, right of it at the end. Far: the other way. */
  assert.ok(near[0] < -6 && near[2] > 6, `near ${near.map((v) => v.toFixed(1))}`);
  assert.ok(far[0] > 6 && far[2] < -6, `far ${far.map((v) => v.toFixed(1))}`);
  /* Half way, nothing has slid. */
  assert.ok(Math.abs(near[1]) < 0.75 && Math.abs(far[1]) < 0.75, `half way: near ${near[1].toFixed(2)}, far ${far[1].toFixed(2)}`);
  /* How far: each a little over two hundredths of the frame's width from where the push has it, so between them a little over four from end to end. */
  for (const v of [near[0], near[2], far[0], far[2]]) assert.ok(Math.abs(v) > 0.018 * W && Math.abs(v) < 0.028 * W, v.toFixed(2));
  /* At an even pace: a quarter of the way through, half of the way there. */
  const q = where(NEAR_SQUARE, D / 4).near - where(FLAT, D / 4).near;
  assert.ok(Math.abs(q - near[0] / 2) < 1, `a quarter through: ${q.toFixed(2)} against ${(near[0] / 2).toFixed(2)}`);
  /* And it is closer than the still throughout, which is the room the slide needs: the far line is left of where it was drawn. */
  assert.ok(push[0].far < 80 && push[2].far < push[0].far);
});

test("a near thing moves as one piece: its edges go as far as its middle, so it keeps its shape as it crosses", () => {
  /* A blue block on grey, and the block is what is near. Its left edge, its right edge and a white line down its middle. */
  const block = pic(W, H, (x, y) => (x >= 160 && x < 240 && y >= 50 && y < 175 ? (x === 200 || x === 201 ? [255, 255, 255] : [20, 40, 230]) : [60, 60, 60]));
  const dep = depth(W, H, (x, y) => (x >= 160 && x < 240 && y >= 50 && y < 175 ? 255 : 0));
  const row = 112;
  /* Where blue begins and ends along the row, to a fraction of a pixel, and where the white line is. */
  const edges = (f: Uint8ClampedArray) => {
    const blue = (x: number) => { const o = (row * W + x) * 4; return Math.max(0, Math.min(1, (f[o + 2] - 60) / 170)); };
    let l = 0, r = 0;
    for (let x = 0; x < 200; x++) l += 1 - blue(x);
    for (let x = 200; x < W; x++) r += blue(x);
    return { left: l, right: 200 + r, mid: lineAt(f, row, 100, 300, (rr, g, b) => Math.min(rr, g, b) - 100) };
  };
  for (const lt of [0, D]) {
    const moved = edges(DEPTH.frame(block, dep, W, H, lt, D, PARALLAX)), still = edges(DEPTH.frame(block, FLAT, W, H, lt, D, PARALLAX));
    const by = { left: moved.left - still.left, mid: moved.mid - still.mid, right: moved.right - still.right };
    assert.ok(Math.abs(by.mid) > 6, `it moved: ${by.mid.toFixed(2)}`);
    assert.ok(Math.abs(by.left - by.mid) < 0.75 && Math.abs(by.right - by.mid) < 0.75, `at ${lt}s its left went ${by.left.toFixed(2)}, its middle ${by.mid.toFixed(2)}, its right ${by.right.toFixed(2)}`);
  }
});

test("ACCEPTANCE: a slide never folds the picture over itself — across every row, left to right in the frame is left to right in the picture", () => {
  /* Red rises from left to right, so a place where it falls is a strip of the picture shown twice: the second outline beside a near thing. */
  const ramp = pic(W, H, (x) => [Math.round((x / (W - 1)) * 255), 0, 0]);
  /* The hardest case: a near thing with a hard edge against the farthest background, and a thin one. */
  const hard = depth(W, H, (x, y) => ((x >= 150 && x < 250 && y >= 40 && y < 180) || (x >= 300 && x < 306) ? 255 : 0));
  for (const lt of [0, 1, D / 2, D - 1, D]) {
    const f = DEPTH.frame(ramp, hard, W, H, lt, D, PARALLAX);
    for (let y = 0; y < H; y += 3) {
      for (let x = 1; x < W; x++) {
        const a = f[(y * W + x - 1) * 4], b = f[(y * W + x) * 4];
        assert.ok(b >= a - 1, `at ${lt}s, row ${y}: red falls from ${a} to ${b} at ${x}`);
      }
    }
  }
});

/** How sharp a region of a frame is: the mean step between neighbours along its rows. */
function sharpness(f: Uint8ClampedArray, x0: number, x1: number): number {
  let s = 0, n = 0;
  for (let y = 60; y < 165; y += 5) for (let x = x0; x < x1; x++) { s += Math.abs(f[(y * W + x + 1) * 4] - f[(y * W + x) * 4]); n++; }
  return s / n;
}

test("ACCEPTANCE: rack focus — it opens sharp on the other end of the picture's depth, pulls to the point, and holds there", () => {
  /* Stripes four pixels wide everywhere; the left half far, the right half near. */
  const stripes = pic(W, H, (x) => (Math.floor(x / 4) % 2 ? [220, 220, 220] : [30, 30, 30]));
  const halves = depth(W, H, (x) => (x < W / 2 ? 0 : 255));
  const L = (f: Uint8ClampedArray) => sharpness(f, 30, 150), R = (f: Uint8ClampedArray) => sharpness(f, 250, 370);
  const at = (lt: number, cam: { move: string; x: number; y: number }) => DEPTH.frame(stripes, halves, W, H, lt, D, cam);

  /* Aimed at the near half: the far half is sharp first, the near half at the end. */
  let a = at(0, RACK(0.8)), z = at(D, RACK(0.8));
  assert.ok(L(a) > 3 * R(a), `opens on the far half: ${L(a).toFixed(1)} against ${R(a).toFixed(1)}`);
  assert.ok(R(z) > 3 * L(z), `ends on the near half: ${R(z).toFixed(1)} against ${L(z).toFixed(1)}`);
  /* Aimed at the far half: the other way round. */
  a = at(0, RACK(0.2)); z = at(D, RACK(0.2));
  assert.ok(R(a) > 3 * L(a) && L(z) > 3 * R(z));
  /* The same picture, the same depth, a different point: a different shot. Where it is aimed is what decides. */
  assert.equal(DEPTH.nearAt(halves, 0.8, 0.5) > 0.9, true);
  assert.equal(DEPTH.nearAt(halves, 0.2, 0.5) < 0.1, true);

  /* The pull: nothing for the first fifth, all the way by two thirds, held to the end. */
  assert.equal(DEPTH.pullAt(0, D), 0);
  assert.ok(DEPTH.pullAt(0.2 * D, D) < 1e-9);
  assert.ok(DEPTH.pullAt(0.4 * D, D) > 0.3 && DEPTH.pullAt(0.4 * D, D) < 0.7);
  assert.equal(DEPTH.pullAt(0.66 * D, D), 1);
  assert.equal(DEPTH.pullAt(D, D), 1);
  assert.deepEqual([DEPTH.focusAt(halves, RACK(0.8), 0, D), DEPTH.focusAt(halves, RACK(0.8), D, D) > 0.9], [0, true]);
  assert.deepEqual([DEPTH.focusAt(halves, RACK(0.2), 0, D), DEPTH.focusAt(halves, RACK(0.2), D, D) < 0.1], [1, true]);
  /* Held: the last third of the shot is one focus. */
  const held = R(at(D, RACK(0.8)));
  assert.ok(Math.abs(R(at(0.7 * D, RACK(0.8))) - held) < 0.15 * held);

  /* A picture with no depth in it comes into focus all at once: soft, then sharp. */
  const flatA = DEPTH.frame(stripes, FLAT, W, H, 0, D, RACK(0.5)), flatZ = DEPTH.frame(stripes, FLAT, W, H, D, D, RACK(0.5));
  assert.ok(L(flatZ) > 3 * L(flatA) && R(flatZ) > 3 * R(flatA));
  /* Parallax softens nothing. */
  const p = DEPTH.frame(stripes, halves, W, H, D / 2, D, PARALLAX);
  assert.ok(L(p) > 0.8 * L(at(D, RACK(0.2))) && R(p) > 0.8 * R(at(D, RACK(0.8))));
});

test("the picture fills the frame whatever its shape, every pixel drawn; and a buffer handed in is the one filled", () => {
  const red = (w: number, h: number) => pic(w, h, () => [200, 10, 10]);
  for (const [tw, th] of [[300, 300], [500, 200], [120, 400], [1024, 576]]) {
    for (const cam of [PARALLAX, RACK(0.5)]) {
      for (const lt of [0, 3, 6]) {
        const f = DEPTH.frame(red(tw, th), depth(64, 36, (x) => (x < 32 ? 0 : 255)), 160, 90, lt, D, cam);
        assert.equal(f.length, 160 * 90 * 4);
        for (let i = 0; i < f.length; i += 4) assert.ok(f[i] > 190 && f[i + 1] < 20 && f[i + 3] === 255, `${tw}x${th} ${cam.move} at ${lt}: pixel ${i / 4} is ${[...f.slice(i, i + 4)]}`);
      }
    }
  }
  const buf = new Uint8ClampedArray(160 * 90 * 4);
  assert.equal(DEPTH.frame(red(64, 36), FLAT, 160, 90, 1, D, PARALLAX, buf), buf);
  /* A buffer the wrong size is left alone and a new one made. */
  const wrong = new Uint8ClampedArray(8);
  assert.notEqual(DEPTH.frame(red(64, 36), FLAT, 160, 90, 1, D, PARALLAX, wrong), wrong);
  assert.deepEqual([...wrong], [0, 0, 0, 0, 0, 0, 0, 0]);
  /* The page draws at a size that divides the film's. */
  assert.deepEqual(DEPTH_PAGE, { w: 640, h: 360 });
});

test("one engine, everywhere: its own source, with nothing in scope, draws what the server draws", () => {
  const E = new Function("__name", `return (${depthEngine.toString()})()`)((f: unknown) => f) as typeof DEPTH;
  for (const cam of [PARALLAX, RACK(0.8)]) {
    for (const lt of [0, 2.5, 6]) {
      assert.deepEqual([...E.frame(SCENE, NEAR_SQUARE, 80, 45, lt, D, cam)], [...DEPTH.frame(SCENE, NEAR_SQUARE, 80, 45, lt, D, cam)], `${cam.move} at ${lt}`);
    }
  }
  /* The page and the encoder are sent exactly that source. */
  assert.ok(playerScript().includes(`const D = (${depthEngine.toString()})();`));
  const shot: PlayShot = { ...PIC, camera: { move: "parallax", x: 0.5, y: 0.5 }, depth: "/media/d.png" };
  assert.equal(filmRenderPlan([shot], { [PIC.image!]: URI, "/media/d.png": URI }).deep, depthEngine.toString());
});

// ── where a depth stands ───────────────────────────────────────────────

test("where a picture's depth stands: never asked for, being read, read, or not read and why — and a reading nobody finished is a failure", () => {
  const t = 1_000_000;
  assert.deepEqual(depthNow({ depth: null, depthWhy: null, depthAt: null }, t), { state: "none" });
  assert.deepEqual(depthNow({ depth: null, depthWhy: null, depthAt: t - 1000 }, t), { state: "reading" });
  assert.deepEqual(depthNow({ depth: "k.depth.png", depthWhy: null, depthAt: t - 1000 }, t), { state: "read", key: "k.depth.png" });
  assert.deepEqual(depthNow({ depth: null, depthWhy: "No.", depthAt: t - 1000 }, t), { state: "failed", why: "No." });
  /* Read wins over an old failure; a failure over the clock. */
  assert.deepEqual(depthNow({ depth: "k", depthWhy: "No.", depthAt: 0 }, t), { state: "read", key: "k" });
  assert.deepEqual(depthNow({ depth: null, depthWhy: null, depthAt: t - DEPTH_STALE_MS }, t), { state: "reading" });
  assert.deepEqual(depthNow({ depth: null, depthWhy: null, depthAt: t - DEPTH_STALE_MS - 1 }, t), { state: "failed", why: DEPTH_STOPPED });
  /* Kept beside its picture, under the same prefix, so whoever may read one may read the other. */
  assert.equal(depthKey("u/u1/films/p1/pictures/abc.jpg"), "u/u1/films/p1/pictures/abc.depth.png");
  assert.equal(depthKey("u/u1/films/p1/pictures/abc.webp"), "u/u1/films/p1/pictures/abc.depth.png");
  assert.equal(depthSrc("u/u1/x.depth.png"), "/media/u/u1/x.depth.png");
});

/** An 8-bit grey PNG by its first 33 bytes, which is all the Worker reads of one. */
function greyPng(w: number, h: number, bits = 8, colour = 0): Uint8Array {
  const b = new Uint8Array(40);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  b[24] = bits; b[25] = colour;
  return b;
}

test("what the render machine sends back is kept only if it is a grey picture", () => {
  assert.deepEqual(greyPngSize(greyPng(924, 518)), { w: 924, h: 518 });
  assert.equal(greyPngSize(greyPng(924, 518, 8, 2)), null, "a colour picture");
  assert.equal(greyPngSize(greyPng(924, 518, 16)), null, "sixteen bits");
  assert.equal(greyPngSize(greyPng(4, 4)), null, "too small to be one");
  assert.equal(greyPngSize(greyPng(9000, 518)), null);
  assert.equal(greyPngSize(new TextEncoder().encode('{"error":"the depth reader stopped"}                ')), null, "an error isn't a picture");
  assert.equal(greyPngSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(40).fill(0)])), null, "a JPEG");
  assert.equal(greyPngSize(new Uint8Array(8)), null);
});

// ── a film with a generated picture ────────────────────────────────────

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const S31 = { section: "s3", i: 1 };

function media() {
  const objects = new Map<string, { bytes: Uint8Array; type: string }>();
  return {
    objects,
    async put(key: string, bytes: Uint8Array, o?: { httpMetadata?: { contentType?: string } }) { objects.set(key, { bytes, type: o?.httpMetadata?.contentType ?? "" }); },
    async get(key: string) {
      const o = objects.get(key);
      return o ? { httpMetadata: { contentType: o.type }, arrayBuffer: async () => o.bytes.buffer.slice(o.bytes.byteOffset, o.bytes.byteOffset + o.bytes.byteLength) } : null;
    },
  };
}

const MADE: PictureMade = { bytes: JPEG, mime: "image/jpeg", maker: "cloudflare", model: "@cf/black-forest-labs/flux-2-dev", paidBy: "us", costUsd: 0.02 };

/** A film whose s3:1 is a generated shot with its picture made — and, when `move` is given, that camera on it before the picture was made. */
async function film(move?: string) {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan) VALUES ('u1', 'a@example.com', 'creator')").run();
  const id = await openSampleFilm(db, "u1");
  await editShot(db, id, (await getFilmPlan(db, id))!, S31, { kind: "gen", what: "A lighthouse at dusk", ...(move ? { move } : {}) }, 1000);
  const M = media();
  const env = { DB: db, MEDIA: M } as unknown as Pick<Env, "DB"> & Partial<Env>;
  const state = async () => {
    const plan = (await getFilmPlan(db, id))!;
    return { plan, now: await filmNow(db, id, plan) };
  };
  const depthAsked: string[] = [];
  const make = async (deps: Partial<GenDeps> = {}) => {
    const { now } = await state();
    const ids = await startDrawings(db, id, [S31], Date.now());
    await runFilmDraw(env, "u1", id, ids, now.film, async () => { throw new Error("Sketch is never asked"); }, {
      makerFor: async () => ({ maker: "cloudflare", says: "x" }),
      make: async () => MADE,
      depth: async (_e, _u, _p, rowId) => { depthAsked.push(rowId); return true; },
      ...deps,
    });
    return ids[0];
  };
  const row = (rowId: string) => ({ ...(raw.prepare("SELECT depth, depth_why, depth_at FROM film_drawings WHERE id = ?").get(rowId) as { depth: string | null; depth_why: string | null; depth_at: number | null }) });
  return { raw, db, id, env, M, state, make, row, depthAsked };
}

const reads = (png: Uint8Array | Error): { read: ReadDepth; calls: Array<{ name: string; mime: string; bytes: number }> } => {
  const calls: Array<{ name: string; mime: string; bytes: number }> = [];
  return { calls, read: async (_e, name, p) => { calls.push({ name, mime: p.mime, bytes: p.bytes.length }); if (png instanceof Error) throw png; return png; } };
};

test("ACCEPTANCE: a reading is asked for on the row first, read once, kept beside the picture, and never read twice", async () => {
  const f = await film();
  const rowId = await f.make();
  assert.deepEqual(f.row(rowId), { depth: null, depth_why: null, depth_at: null }, "a picture is made without its depth: most stills never need it");
  assert.deepEqual(f.depthAsked, [], "and the job that made it didn't ask, because the camera doesn't need it");

  /* Asked: the row says so before any job runs. */
  assert.equal(await askDepth(f.db, rowId, 5000), true);
  assert.deepEqual(f.row(rowId), { depth: null, depth_why: null, depth_at: 5000 });
  assert.equal(await askDepth(f.db, rowId, 6000), false, "asked again while it is being read: nothing");
  assert.equal(f.row(rowId).depth_at, 5000);

  /* Read: the picture goes to the machine as what it is, and what comes back is kept as a PNG beside it. */
  const ok = reads(greyPng(924, 518));
  assert.equal(await runDepth(f.env, "u1", f.id, rowId, ok.read), true);
  assert.deepEqual(ok.calls, [{ name: `depth-${rowId}`, mime: "image/jpeg", bytes: JPEG.length }]);
  const key = depthKey(pictureKey("u1", f.id, rowId, "image/jpeg"));
  assert.equal(f.row(rowId).depth, key);
  assert.equal(f.M.objects.get(key)!.type, "image/png");
  assert.ok(key.startsWith("u/u1/"), "under the person's own prefix");
  /* It is on the film's drawings as read. */
  const { now } = await f.state();
  assert.deepEqual(depthOfShot(now.drawings, S31), { state: "read", key });
  assert.equal(madeOf(now.drawings, S31)!.id, rowId);

  /* Delivered twice, or asked again: the machine isn't. */
  assert.equal(await runDepth(f.env, "u1", f.id, rowId, ok.read), true);
  assert.equal(await askDepth(f.db, rowId, 9000), false);
  assert.equal(ok.calls.length, 1);

  /* Counted as the machine's time, on the machine that has the model. */
  const used = f.raw.prepare("SELECT job_type, outcome FROM usage_events WHERE job_type = 'depth'").all() as Array<{ job_type: string; outcome: string }>;
  assert.deepEqual(used.map((u) => u.outcome), ["found"]);
  assert.equal(RUNS_ON.depth, "standard-4");

  /* Only a finished picture has a depth to ask for. */
  const [waiting] = await startDrawings(f.db, f.id, [S31], Date.now());
  assert.equal(await askDepth(f.db, waiting, 9000), false);
  assert.equal(await askDepth(f.db, "nope", 9000), false);
});

test("ACCEPTANCE: a reading that fails says why on the row, in our words and never the machine's, and can be asked for again", async () => {
  const f = await film();
  const rowId = await f.make();
  const fails = async (read: ReadDepth) => { await askDepth(f.db, rowId, Date.now()); assert.equal(await runDepth(f.env, "u1", f.id, rowId, read), false); return f.row(rowId); };

  /* The machine answered with an error: said plainly, and its words stay in the log. */
  let r = await fails(reads(new Error("the render machine answered 500: Traceback … /opt/depth/model.onnx sk-secret")).read);
  assert.deepEqual([r.depth, r.depth_why], [null, NOT_READ]);
  assert.ok(!JSON.stringify(r).includes("Traceback") && !JSON.stringify(r).includes("sk-secret"));
  /* On the film it is not read, with why; and asking again clears the why and starts over. */
  assert.deepEqual(depthOfShot((await f.state()).now.drawings, S31), { state: "failed", why: NOT_READ });
  assert.equal(await askDepth(f.db, rowId, 7777), true);
  assert.deepEqual(f.row(rowId), { depth: null, depth_why: null, depth_at: 7777 });

  /* What came back isn't a grey picture — an error page, a colour picture: not kept. */
  r = await fails(reads(new TextEncoder().encode('{"error":"the depth reader made nothing"}        ')).read);
  assert.deepEqual([r.depth, r.depth_why], [null, NOT_READ]);
  r = await fails(reads(greyPng(924, 518, 8, 2)).read);
  assert.equal(r.depth, null);
  assert.ok(![...f.M.objects.keys()].some((k) => k.endsWith(".depth.png")), "nothing that isn't a depth picture is stored as one");

  /* There is no render machine here at all: the real call, on an environment without one. */
  await askDepth(f.db, rowId, Date.now());
  assert.equal(await runDepth(f.env, "u1", f.id, rowId), false);
  assert.equal(f.row(rowId).depth_why, NO_MACHINE);

  /* The picture has gone from storage. */
  f.M.objects.clear();
  r = await fails(reads(greyPng(924, 518)).read);
  assert.equal(r.depth_why, "The picture isn’t in storage any more. Generate another.");

  /* Every try that reached a machine is counted, as failed. */
  const used = f.raw.prepare("SELECT outcome FROM usage_events WHERE job_type = 'depth'").all() as Array<{ outcome: string }>;
  assert.ok(used.length >= 3 && used.every((u) => u.outcome === "failed"));

  /* Somebody else's film isn't read at all. */
  await assert.rejects(runDepth(f.env, "u2", f.id, rowId, reads(greyPng(924, 518)).read), /isn't here any more/);
});

// ── on a shot ──────────────────────────────────────────────────────────

const rule = (o: Record<string, unknown>) => parseSectionRule({ kind: "shot", section: "s3", block: 1, text: "t", ...o }, "r", true, 3);

test("the rule: parallax and rack focus are camera moves, and a point belongs to a punch or a rack focus", () => {
  assert.deepEqual(rule({ camera: { move: "parallax" } }).camera, { move: "parallax" });
  assert.deepEqual(rule({ camera: { move: "rack" } }).camera, { move: "rack" }, "a rack focus with no point lands on the middle");
  assert.deepEqual(rule({ camera: { move: "rack", focus: { x: 0.3, y: 0.6 } } }).camera, { move: "rack", focus: { x: 0.3, y: 0.6 } });
  assert.throws(() => rule({ camera: { move: "parallax", focus: { x: 0.5, y: 0.5 } } }), PlanShapeError);
  assert.throws(() => rule({ camera: { move: "rack", focus: { x: 1.5, y: 0.5 } } }), PlanShapeError);
});

test("ACCEPTANCE: chosen on the shot's page it is a rule like any move; a rack focus carries the point clicked, and only a change is written", async () => {
  const f = await film();
  let t = 2000;
  const set = async (to: Parameters<typeof editShot>[4]) => editShot(f.db, f.id, (await f.state()).plan, S31, to, (t += 10));
  assert.equal(await set({ move: "parallax" }), 1);
  assert.equal(await set({ move: "parallax" }), 0, "the same again writes nothing");
  assert.equal((await getFilmRules(f.db, f.id, 3)).at(-1)!.text, "“What he meant”, shot 2: the camera slides past, near things moving more than far ones.");
  assert.equal(await set({ move: "rack", focus: { x: 0.25, y: 0.7 } }), 1);
  const last = (await getFilmRules(f.db, f.id, 3)).at(-1)!;
  assert.deepEqual([last.camera, last.text], [{ move: "rack", focus: { x: 0.25, y: 0.7 } }, "“What he meant”, shot 2: the camera pulls focus."]);
  /* The same move aimed somewhere else is a change. */
  assert.equal(await set({ move: "rack", focus: { x: 0.25, y: 0.7 } }), 0);
  assert.equal(await set({ move: "rack", focus: { x: 0.8, y: 0.2 } }), 1);
  /* Parallax has no point: one posted with it is dropped. */
  assert.equal(await set({ move: "parallax", focus: { x: 0.1, y: 0.1 } }), 1);
  assert.deepEqual((await getFilmRules(f.db, f.id, 3)).at(-1)!.camera, { move: "parallax" });
});

test("ACCEPTANCE: which picture a shot is waiting on — only one whose camera needs depth, whose picture is made, and whose depth isn't read or being read", async () => {
  const f = await film();
  const rowId = await f.make();
  const waiting = async (now = Date.now()) => { const s = await f.state(); return depthToRead(s.now.film, s.now.drawings, S31, now); };
  let t = 3000;
  const move = async (m: string) => editShot(f.db, f.id, (await f.state()).plan, S31, { move: m }, (t += 10));

  assert.equal(await waiting(), null, "the slow push needs nothing read");
  for (const m of ["left", "punch", "still"]) { await move(m); assert.equal(await waiting(), null, m); }
  await move("parallax");
  assert.equal(await waiting(), rowId);
  /* Asked for: not again while it is being read; again once that has taken too long. */
  await askDepth(f.db, rowId, 10_000);
  assert.equal(await waiting(10_000 + 60_000), null);
  assert.equal(await waiting(10_000 + DEPTH_STALE_MS + 1), rowId);
  /* Failed: again. Read: never again. */
  await runDepth(f.env, "u1", f.id, rowId, reads(new Error("down")).read);
  assert.equal(await waiting(), rowId);
  await askDepth(f.db, rowId, Date.now());
  await runDepth(f.env, "u1", f.id, rowId, reads(greyPng(924, 518)).read);
  assert.equal(await waiting(), null);
  await move("rack");
  assert.equal(await waiting(), null, "one reading serves both moves");

  /* A shot with no picture yet, a globe, a drawing, a shot that isn't there: nothing to read. */
  const g = await film("parallax");
  const s = await g.state();
  assert.equal(depthToRead(s.now.film, s.now.drawings, S31), null, "no picture made yet");
  assert.equal(depthToRead(s.now.film, s.now.drawings, { section: "s3", i: 0 }), null);
  assert.equal(depthToRead(s.now.film, s.now.drawings, { section: "nope", i: 0 }), null);
  const gid = await g.make({ depth: async () => false });
  await editShot(g.db, g.id, (await g.state()).plan, S31, { shape: "globe" }, 5000);
  const round = await g.state();
  assert.equal(depthToRead(round.now.film, round.now.drawings, S31), null, "a globe turns by itself");
  assert.ok(gid);
});

test("ACCEPTANCE: the press that chooses the move is the press that asks — the shot is waiting the moment the move is saved, from a plan read before it", async () => {
  /* Found by driving it in a browser: the page's handler reads the plan, saves the edit, and then asks what the shot is waiting on. Asked of the plan it read first, a shot that had just been given a rack focus wasn't waiting on anything. */
  const f = await film();
  const rowId = await f.make();
  const before = (await f.state()).plan;
  assert.equal(await depthWaiting(f.db, f.id, S31), null);
  assert.equal(await editShot(f.db, f.id, before, S31, { kind: "gen", what: "A lighthouse at dusk", shape: "flat", move: "rack" }, 3000), 1);
  assert.equal(await depthWaiting(f.db, f.id, S31), rowId);
  /* And a film that isn't there waits on nothing. */
  assert.equal(await depthWaiting(f.db, "nope", S31), null);
});

test("ACCEPTANCE: a picture made for a shot whose camera already needs depth has it read in the same job; one that doesn't isn't", async () => {
  const f = await film("rack");
  const rowId = await f.make();
  assert.deepEqual(f.depthAsked, [rowId]);
  /* Generate another: a new picture, and its own depth. */
  const again = await f.make();
  assert.deepEqual(f.depthAsked, [rowId, again]);
  /* A reading that throws isn't the picture's failure: the picture is made. */
  const third = await f.make({ depth: async () => { throw new Error("the machine fell over"); } });
  assert.equal((f.raw.prepare("SELECT state FROM film_drawings WHERE id = ?").get(third) as { state: string }).state, "done");

  /* The slow push, a drift: made without. */
  const plain = await film();
  await plain.make();
  await editShot(plain.db, plain.id, (await plain.state()).plan, S31, { move: "left" }, 4000);
  await plain.make();
  assert.deepEqual(plain.depthAsked, []);
  /* A picture that couldn't be made has no depth to read. */
  const none = await film("parallax");
  await none.make({ makerFor: async () => ({ maker: null, says: "Nobody makes them." }) });
  assert.deepEqual(none.depthAsked, []);
});

// ── playing and rendering ──────────────────────────────────────────────

const URI = "data:image/jpeg;base64,/9j/4AAQ";
const PIC: PlayShot = {
  section: "s3", sceneTitle: "One", sceneN: 3, shot: 2, shots: 3, startS: 20, dur: 6, look: "picture", what: "A lighthouse at dusk", label: MADE_LABEL, faint: false, drawing: null,
  image: "/media/u/u1/films/p/pictures/x.jpg", made: { maker: "cloudflare", model: "m" }, camera: { move: "in", x: 0.5, y: 0.5 }, depth: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false,
  sound: { mode: "vo", says: "Your voice, not recorded yet", text: "A line.", take: null },
};

test("ACCEPTANCE: until its depth is read a shot that asks for parallax plays as the slow push in; once read, it plays the move with its depth", async () => {
  const f = await film();
  const rowId = await f.make();
  await editShot(f.db, f.id, (await f.state()).plan, S31, { move: "rack", focus: { x: 0.3, y: 0.6 } }, 3000);
  const shot = async () => shotsNow((await f.state()).now).find((s) => s.section === "s3" && s.shot === 2)!;

  /* Never asked for, being read, failed: the slow push, and no depth to draw from. */
  let sh = await shot();
  assert.deepEqual([sh.look, sh.camera, sh.depth], ["picture", { move: "in", x: 0.5, y: 0.5 }, null]);
  await askDepth(f.db, rowId, Date.now());
  sh = await shot();
  assert.deepEqual([sh.camera, sh.depth], [{ move: "in", x: 0.5, y: 0.5 }, null]);
  await runDepth(f.env, "u1", f.id, rowId, reads(new Error("down")).read);
  assert.deepEqual([(await shot()).camera?.move, (await shot()).depth], ["in", null]);
  /* Which is what the render is sent too: a pushed still. */
  let plan = filmRenderPlan([await shot()], { [sh.image!]: URI });
  assert.deepEqual([plan.cuts[0].push?.move, plan.cuts[0].deep, plan.deep], ["in", undefined, undefined]);

  /* Read: the move, the point, and where its depth is. */
  await askDepth(f.db, rowId, Date.now());
  await runDepth(f.env, "u1", f.id, rowId, reads(greyPng(924, 518)).read);
  sh = await shot();
  const dsrc = depthSrc(depthKey(pictureKey("u1", f.id, rowId, "image/jpeg")));
  assert.deepEqual([sh.camera, sh.depth], [{ move: "rack", x: 0.3, y: 0.6 }, dsrc]);

  /* The render: both pictures, the move and the point, what sits on top, and no push. */
  plan = filmRenderPlan([sh], { [sh.image!]: URI, [dsrc]: "data:image/png;base64,AAAA" });
  const cut = plan.cuts[0];
  assert.deepEqual({ ...cut.deep, over: undefined }, { tex: URI, depth: "data:image/png;base64,AAAA", over: undefined, dur: sh.dur, move: "rack", x: 0.3, y: 0.6 });
  assert.ok(cut.deep!.over.includes(">Made with AI</text>") && !cut.deep!.over.includes("<image"), "its label is laid over every frame, and the picture isn't in the overlay");
  assert.equal(cut.push, undefined);
  assert.deepEqual([plan.deep, plan.deepFps, plan.push], [depthEngine.toString(), PUSH_FPS, undefined]);
  /* Its held frame is still the picture, for an encoder that can't load the engine. */
  assert.ok(cut.svg.includes("<image"));
  /* If the depth picture didn't reach the plan, it goes out as the push it would otherwise play as. */
  plan = filmRenderPlan([sh], { [sh.image!]: URI });
  assert.deepEqual([plan.cuts[0].deep, plan.cuts[0].push?.move, plan.deep], [undefined, "in", undefined]);
  /* Words that move hold a picture still, with depth or without. */
  plan = filmRenderPlan([{ ...sh, kinetic: true }], { [sh.image!]: URI, [dsrc]: URI });
  assert.deepEqual([plan.cuts[0].deep, plan.cuts[0].push], [undefined, undefined]);

  /* A new picture is a different picture: its depth isn't read yet, and the shot is back to the push. */
  await f.make({ depth: async () => false });
  assert.deepEqual([(await shot()).camera?.move, (await shot()).depth], ["in", null]);

  /* A drift on a picture whose depth happens to be read carries none. */
  assert.equal(playerShots(filmFrom(sampleFilmPlan(), {}), {}).some((s) => s.depth), false);
});

test("the cue sheet names the model that read a still's depth, and only for a still that plays with it", () => {
  const f = filmFrom(sampleFilmPlan());
  const sheet = (shot: PlayShot) => filmPackage("T", "c", f, { claims: [], wide: WIDE_DEFAULT, shots: [{ ...shot, startS: 0, made: { maker: "cloudflare", model: "@cf/black-forest-labs/flux-2-dev" } }] }, new Date(0)).find((x) => x.name === "cue-sheet.csv")!.data;
  const head = "at,length,what,made with,label on screen\n";
  assert.equal(sheet({ ...PIC, camera: { move: "rack", x: 0.3, y: 0.6 }, depth: "/media/x.depth.png" }), `${head}0:00,6s,A lighthouse at dusk,"still image, FLUX.2 [dev], moved in code with its depth read by Depth Anything V2",Made with AI\n`);
  /* A push, or a move whose depth isn't read and so plays as a push: one model made it and none read it. */
  assert.equal(sheet(PIC), `${head}0:00,6s,A lighthouse at dusk,"still image, FLUX.2 [dev]",Made with AI\n`);
  assert.equal(DEPTH_MODEL_NAME, "Depth Anything V2");
  /* The name the sheet gives is the model the reader runs. */
  const reader = readFileSync(join(import.meta.dirname, "..", "container", "depth.py"), "utf8");
  assert.ok(reader.includes("THE MODEL is Depth Anything V2, the small one"));
  assert.ok(readFileSync(join(import.meta.dirname, "..", "container", "Dockerfile"), "utf8").includes("huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model.onnx"));
});

test("the render job reads each still's depth from storage as loudly as its picture, and the encoder draws every frame with the engine", () => {
  const job = readFileSync(join(import.meta.dirname, "..", "src", "film-render.ts"), "utf8");
  assert.ok(job.includes("for (const path of new Set(shots.map((s) => (s.scene ? null : s.depth)).filter((p): p is string => Boolean(p)))) {"));
  assert.ok(job.includes(`if (!uri) return { problem: "Couldn't read the depth of one of the video's generated pictures." };`));
  const enc = readFileSync(join(import.meta.dirname, "..", "container", "render.mjs"), "utf8");
  assert.ok(enc.includes('deep = new Function("__name", "return (" + plan.deep + ")()")((f) => f);'));
  assert.ok(enc.includes("} else if (cut.deep && deep) {"));
  assert.ok(enc.includes("await drawnShot(cut, i, out, g.over, fw, fh, DEEP_FPS, (lt, buf) => deep.frame(tex, dep, fw, fh, lt, g.dur, cam, buf));"));
  /* Drawn no wider than 1280, at the film's shape, and scaled up under the overlay. */
  assert.ok(enc.includes("const fw = Math.min(w, 1280), fh = Math.max(2, Math.round((fw * h) / w / 2) * 2);"));
  assert.ok(enc.includes("`[0:v]scale=${w}:${h}:flags=bicubic[p];[p]`"));
  /* And it reads depth: a picture in, a grey PNG out, an error never a 200. */
  assert.ok(enc.includes('if (path === "/depth") return depthOf(body, res);'));
  assert.ok(enc.includes('if (!said || said.ok !== true || !existsSync(out)) return jsonError(res, 500,'));
});

// ── the pages ──────────────────────────────────────────────────────────

const GEN: SectionRule = { id: "g", on: true, kind: "shot", section: "s3", block: 1, at: 1000, picture: { kind: "gen", what: "A lighthouse at dusk" } };

test("ACCEPTANCE: the shot's page — the two moves among the others; reading says so; a failure says why and offers to read it again; read says nothing", () => {
  const T = 50_000_000;
  const page = (camera: SectionRule["camera"] | undefined, d: FilmDrawing["depth"] | "no picture") => {
    const rules: SectionRule[] = [GEN, ...(camera ? [{ id: "c", on: true, kind: "shot" as const, section: "s3", block: 1, at: 1100, camera }] : [])];
    const drawings: FilmDrawing[] = d === "no picture" ? [] : [{ id: "d1", ref: S31, state: "done", drawing: null, picture: { key: "u/u1/films/p1/pictures/d1.jpg", mime: "image/jpeg", maker: "cloudflare", model: "m" }, why: null, at: 2000, ...(d ? { depth: d } : {}) }];
    const film = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings });
    return renderShot({ projectId: "p1", film, section: film.sections.find((s) => s.id === "s3")!, i: 1, drawings, edited: true, oldTake: false, now: T });
  };
  const NONE = { depth: null, depthWhy: null, depthAt: null };
  const moves = (html: string) => [...html.matchAll(/<input type="radio" name="move" value="(\w+)"( checked)?/g)].filter((m) => m[2]).map((m) => m[1]);

  /* The moves, and the one line that says what the two need. */
  let html = page(undefined, NONE);
  assert.ok(html.includes(">Parallax</label>") && html.includes(">Rack focus</label>"));
  assert.ok(html.includes(DEPTH_LINE));
  assert.equal(DEPTH_LINE, "Parallax and rack focus read how deep the picture is first. That takes a few seconds, once.");
  /* A camera that doesn't need depth says nothing about it. */
  assert.ok(!html.includes('id="depth-reading"') && !html.includes('id="depth-not"'));
  assert.ok(!page({ move: "left" }, { depth: null, depthWhy: "No.", depthAt: 1 }).includes("depth-not"));

  /* Being read. */
  html = page({ move: "parallax" }, { depth: null, depthWhy: null, depthAt: T - 5000 });
  assert.deepEqual(moves(html), ["parallax"]);
  assert.ok(html.includes(`<div id="depth-reading" role="status"`) && html.includes(`Reading how deep the picture is. ${DEPTH_UNTIL}`));
  assert.equal(DEPTH_UNTIL, "Until then the camera pushes in slowly.");
  assert.ok(!html.includes("/film/shot/depth"), "nothing to press while it is being read");
  /* And the page asks again by itself while it is, unless something was typed. */
  assert.ok(html.includes('if (!document.getElementById("depth-reading")) return;') && html.includes("setTimeout(function () { if (!touched) location.reload(); }, 4000);"));

  /* Not read, and why, with the way to ask again — posted from inside the shot's form, without its fields having to be valid. */
  html = page({ move: "rack", focus: { x: 0.3, y: 0.6 } }, { depth: null, depthWhy: NOT_READ, depthAt: T - 5000 });
  assert.ok(html.includes(`${NOT_READ} ${DEPTH_UNTIL}`));
  assert.match(html, /<button type="submit" formaction="\/p\/p1\/film\/shot\/depth" formnovalidate [^>]*>Read it again<\/button>/);
  const form = /<form method="post" action="\/p\/p1\/film\/shot" [\s\S]*?<\/form>/.exec(html)![0];
  assert.ok(form.includes('formaction="/p/p1/film/shot/depth"') && form.includes('<input type="hidden" name="at" value="s3:1">'));
  /* A reading nobody finished is said the same way. */
  html = page({ move: "parallax" }, { depth: null, depthWhy: null, depthAt: T - DEPTH_STALE_MS - 1 });
  assert.ok(html.includes(`${DEPTH_STOPPED} ${DEPTH_UNTIL}`) && html.includes(">Read it again</button>"));
  /* Never asked for (a shot from before the move could ask): said, with the way to ask. */
  html = page({ move: "parallax" }, NONE);
  assert.ok(html.includes(`The picture’s depth hasn’t been read. ${DEPTH_UNTIL}`) && html.includes(">Read its depth</button>"));

  /* Read: the move is checked and nothing more is said. */
  html = page({ move: "rack", focus: { x: 0.3, y: 0.6 } }, { depth: "u/u1/films/p1/pictures/d1.depth.png", depthWhy: null, depthAt: T - 5000 });
  assert.deepEqual(moves(html), ["rack"]);
  assert.ok(!html.includes('id="depth-reading"') && !html.includes('id="depth-not"'));
  /* A rack focus shows where it is aimed, and a click keeps it a rack focus. */
  assert.match(html, /<div id="shot-dot" style="position:absolute;left:30\.0%;top:60\.0%/);
  assert.ok(html.includes("if (!(table && table.checked) && !(rack && rack.checked) && !(read && read.checked) && !(reveal && reveal.checked) && punch) punch.checked = true;"));
  assert.ok(html.includes("Click the picture where the punch-in should land. <span>A rack focus ends up sharp there too.</span>"));
  /* Parallax has no point to show. */
  assert.match(page({ move: "parallax" }, NONE), /<div id="shot-dot" hidden/);

  /* No picture yet: the move can be chosen, and there is nothing to say about a depth. */
  html = page({ move: "parallax" }, "no picture");
  assert.deepEqual(moves(html), ["parallax"]);
  assert.ok(html.includes(DEPTH_LINE) && !html.includes("depth-not") && !html.includes("depth-reading"));
});

test("the press: choosing a move that needs depth sends the reading, and Read it again sends it by hand — the row written before the job", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const a = index.indexOf("async function sendDepth(");
  const send = index.slice(a, index.indexOf("\n}", a));
  assert.ok(send.includes("const id = await depthWaiting(env.DB, projectId, ref);"));
  assert.ok(send.includes("if (!id || !(await askDepth(env.DB, id))) return false;"));
  assert.ok(send.indexOf("askDepth(") < send.indexOf('dispatch(env, ctx, { type: "film-depth", jobId: job.id, userId, projectId, id });'));
  const b = index.indexOf('app.post("/p/:id/film/shot", async');
  const press = index.slice(b, index.indexOf("\n});", b));
  assert.ok(press.includes("if (n) await sendDepth(c.env, c.executionCtx, user.id, project.id, ref);"));
  const c = index.indexOf('app.post("/p/:id/film/shot/depth", async');
  assert.ok(c > 0);
  const again = index.slice(c, index.indexOf("\n});", c));
  assert.ok(again.includes("const project = await getProject(c.env.DB, c.req.param(\"id\") ?? \"\", user.id);") && again.includes("await sendDepth(c.env, c.executionCtx, user.id, project.id, ref);"));
  /* The queue runs it and finishes the job whether or not it could be read: a failure is on the row. */
  const queue = readFileSync(join(import.meta.dirname, "..", "src", "queue.ts"), "utf8");
  const q = queue.indexOf('case "film-depth": {');
  assert.ok(queue.slice(q, queue.indexOf("return;", q)).includes("await runDepth(env, msg.userId, msg.projectId, msg.id);"));
});

test("the player: a still with depth is drawn into its own canvas by the engine, and pushes in until its two pictures have arrived", () => {
  const shot: PlayShot = { ...PIC, camera: { move: "parallax", x: 0.5, y: 0.5 }, depth: "/media/u/u1/films/p/pictures/x.depth.png" };
  const now = renderNow("p1", [shot], 6);
  assert.match(now, /<canvas class="now-deep" width="640" height="360" hidden/);
  assert.ok(now.includes('"depth":"/media/u/u1/films/p/pictures/x.depth.png"'), "the page is told where the depth is");
  const script = playerScript();
  assert.ok(script.includes("const tex = sh.depth && sh.image && !sh.kinetic ? surface(sh.image, () => render()) : null;"));
  assert.ok(script.includes("const dep = tex ? surface(sh.depth, () => render()) : null;"));
  assert.ok(script.includes("D.frame(tex, dep, DEEP_W, DEEP_H, lt, sh.dur, c, im.data);"));
  assert.ok(script.includes("el.deep.hidden = !(tex && dep) && !laid;") && script.includes("el.img.hidden = Boolean(tex && dep) || Boolean(laid) || Boolean(sh.montage) || Boolean(sh.page);"));
  /* Under it, the still's own camera doesn't know these two moves, and gives the slow push. */
  assert.deepEqual(stillMove("parallax", 0.5, 0.5, 3, 6), stillMove("in", 0.5, 0.5, 3, 6));
  assert.deepEqual(stillMove("rack", 0.2, 0.9, 3, 6), stillMove("in", 0.5, 0.5, 3, 6));
});

test("every drawing row carries its depth only when it is a finished picture", async () => {
  const f = await film();
  const rowId = await f.make();
  const [waiting] = await startDrawings(f.db, f.id, [{ section: "s4", i: 0 }], Date.now());
  const all = await filmDrawings(f.db, f.id);
  assert.deepEqual(all.find((d) => d.id === rowId)!.depth, { depth: null, depthWhy: null, depthAt: null });
  assert.equal(all.find((d) => d.id === waiting)!.depth, undefined);
  assert.deepEqual(depthOfShot(all, { section: "s4", i: 0 }), { state: "none" });
});
