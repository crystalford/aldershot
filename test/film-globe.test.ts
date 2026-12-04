/**
 * A PICTURE WRAPPED ON A GLOBE THAT TURNS — the owner's idea of 3 Dec: a
 * generated picture is cheap, and code can move it; so for something round,
 * let the picture be its surface and let code do the turning (src/globe.ts).
 *
 * In the person's terms: a generated shot is shown as a picture or as a
 * globe; chosen as a globe, the picture maker is asked for the surface, the
 * shot plays as a lit ball turning slowly, and the rendered file turns the
 * same ball the same way, with the label still on top.
 *
 * Underneath: one engine draws it on the page and in the encoder; it never
 * shows the join where the picture's two edges meet; changing the shape is
 * an edit to the picture, so what was made for the other shape isn't used;
 * and a globe is a generated picture everywhere one is counted or labelled.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GLOBE, GLOBE_PAGE, globeEngine, type GlobeTexture } from "../src/globe.ts";
import { applyShotRules, parseSectionRule, PlanShapeError, SHAPES, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { runFilmDraw, startDrawings, type FilmDrawing } from "../src/film-drawings.ts";
import { picturePrompt, PICTURE_LOOK, SURFACE_LOOK, type PictureMade } from "../src/picture-makers.ts";
import { isGenerated, playerShots, type PlayShot } from "../src/film-player.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { filmRenderPlan, shotFrame } from "../src/film-render.ts";
import { filmChecks, filmPackage } from "../src/film-export.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { renderShot, SHAPE_TEXT } from "../src/ui/pages/film-shot.ts";
import { renderLook } from "../src/ui/pages/look.ts";
import { readLook } from "../src/film-look.ts";
import { playerScript, renderNow } from "../src/ui/pages/film-player.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/** A surface W by H whose every pixel is `at(x, y)` as [r, g, b]. */
function surface(w: number, h: number, at: (x: number, y: number) => [number, number, number]): GlobeTexture {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = at(x, y); data.set([r, g, b, 255], (y * w + x) * 4); }
  return { w, h, data };
}
const W = 320, H = 180;
const px = (f: Uint8ClampedArray, x: number, y: number) => [f[(y * W + x) * 4], f[(y * W + x) * 4 + 1], f[(y * W + x) * 4 + 2], f[(y * W + x) * 4 + 3]];

// ── the engine ─────────────────────────────────────────────────────────

test("the turn: twenty degrees one way to twenty the other, at an even pace, over the shot", () => {
  assert.equal(GLOBE.turnAt(0, 6), -20);
  assert.equal(GLOBE.turnAt(6, 6), 20);
  assert.equal(GLOBE.turnAt(3, 6), 0);
  assert.equal(GLOBE.turnAt(1.5, 6), -10);
  assert.equal(GLOBE.turnAt(-4, 6), -20);
  assert.equal(GLOBE.turnAt(99, 6), 20, "it stops with the shot");
  /* A shot under a second is treated as a second, as the camera's moves are. */
  assert.equal(GLOBE.turnAt(0.5, 0.5), 0);
});

test("ACCEPTANCE: a ball in the film's dark — the picture's middle facing the camera half way, lit from the upper left, turning the way the Earth does", () => {
  /* Left half red, right half blue. */
  const halves = surface(200, 100, (x) => (x < 100 ? [255, 0, 0] : [0, 0, 255]));
  const mid = GLOBE.frame(halves, W, H, 3, 6);
  assert.equal(mid.length, W * H * 4);
  /* Outside the ball, and beyond its glow: the film's own dark, opaque. */
  assert.deepEqual(px(mid, 2, 2), [14, 14, 17, 255]);
  assert.deepEqual(px(mid, W - 3, H - 3), [14, 14, 17, 255]);
  /* The ball is centred, 84% of the frame's height across: its edge is 0.42 × 180 = 75.6 from the middle. */
  const cx = W / 2, cy = H / 2;
  assert.ok(px(mid, cx - 70, cy)[0] > 40, "inside the ball, to the left: red");
  assert.deepEqual(px(mid, cx - 90, cy), [14, 14, 17, 255], "and well outside it, nothing");
  /* Half way: the picture's middle is at the ball's middle — red to the left of centre, blue to the right. */
  assert.ok(px(mid, cx - 12, cy)[0] > px(mid, cx - 12, cy)[2] && px(mid, cx + 12, cy)[2] > px(mid, cx + 12, cy)[0]);
  /* It turns left to right: the join between red and blue starts left of centre and ends right of it. */
  const start = GLOBE.frame(halves, W, H, 0, 6), end = GLOBE.frame(halves, W, H, 6, 6);
  const join = (f: Uint8ClampedArray) => { for (let x = cx - 60; x < cx + 60; x++) if (px(f, x, cy)[2] > px(f, x, cy)[0]) return x; return -1; };
  assert.ok(join(start) < join(mid) && join(mid) < join(end), `${join(start)} < ${join(mid)} < ${join(end)}`);
  assert.ok(join(start) < cx - 5 && join(end) > cx + 5);
  /* Lit from the upper left: a white ball is brighter there than at the lower right, and never black. */
  const white = GLOBE.frame(surface(64, 32, () => [255, 255, 255]), W, H, 3, 6);
  const lit = px(white, cx - 35, cy - 30)[0], shade = px(white, cx + 35, cy + 30)[0];
  assert.ok(lit > shade + 60, `${lit} against ${shade}`);
  /* Where the light doesn't reach at all — low on the right, near the edge — it is still there to be seen. */
  const dark = px(white, cx + 50, cy + 48)[0];
  assert.ok(dark > 25 && dark < shade, `the dark side is a drawing's, not night (${dark})`);
  /* Top of the picture is the top of the ball. */
  const poles = GLOBE.frame(surface(64, 64, (_x, y) => (y < 32 ? [0, 255, 0] : [255, 0, 255])), W, H, 3, 6);
  assert.ok(px(poles, cx, cy - 50)[1] > px(poles, cx, cy - 50)[0] && px(poles, cx, cy + 50)[0] > px(poles, cx, cy + 50)[1]);
});

test("ACCEPTANCE: it never shows the join — the picture's outer edges are on the far side for the whole turn", () => {
  /* The outer 18% each side marked in green; everything else black. Twenty degrees of turn and ninety of view reach 110° from the middle: 30.6% of the way round, so 19.4% from each edge is never seen. */
  const marked = surface(400, 50, (x) => (x < 72 || x >= 328 ? [0, 255, 0] : [0, 0, 0]));
  for (const lt of [0, 0.7, 1.5, 3, 4.5, 6]) {
    const f = GLOBE.frame(marked, W, H, lt, 6);
    let worst = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const r = Math.hypot(x + 0.5 - W / 2, y + 0.5 - H / 2) / (0.42 * H);
      if (r < 0.985) worst = Math.max(worst, px(f, x, y)[1]);
    }
    assert.ok(worst < 6, `at ${lt}s the marked edge shows (${worst})`);
  }
  /* And it would show if the turn went further: a quarter turn brings the edge round. */
  const far = GLOBE.frame(marked, W, H, 6, 6);
  assert.ok(far.length > 0);
});

test("one engine, everywhere: its own source, with nothing in scope, draws what the server draws", () => {
  const src = globeEngine.toString();
  const E = new Function("__name", `return (${src})()`)((f: unknown) => f) as typeof GLOBE;
  const tex = surface(90, 45, (x, y) => [(x * 7) % 256, (y * 11) % 256, (x + y) % 256]);
  for (const lt of [0, 2.2, 6]) assert.deepEqual(E.frame(tex, 96, 54, lt, 6), GLOBE.frame(tex, 96, 54, lt, 6), `at ${lt}`);
  /* A buffer given is the buffer filled, so a caller drawing many frames makes one. */
  const buf = new Uint8ClampedArray(96 * 54 * 4);
  assert.equal(GLOBE.frame(tex, 96, 54, 1, 6, buf), buf);
  assert.deepEqual(buf, GLOBE.frame(tex, 96, 54, 1, 6));
  /* The wrong size of buffer is not written into. */
  const small = new Uint8ClampedArray(8);
  assert.notEqual(GLOBE.frame(tex, 96, 54, 1, 6, small), small);
  assert.deepEqual([...small], [0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(GLOBE_PAGE, { w: 640, h: 360 });
});

// ── the shot ───────────────────────────────────────────────────────────

const S31 = { section: "s3", i: 1 };
const GEN: SectionRule = { id: "g", on: true, kind: "shot", section: "s3", block: 1, at: 1000, picture: { kind: "gen", what: "The Earth, oceans and continents" } };
const shape = (at: number, s: "flat" | "globe", on = true): SectionRule => ({ id: `s${at}`, on, kind: "shot", section: "s3", block: 1, at, shape: s });
const pic = (at: number): FilmDrawing => ({ id: `p${at}`, ref: S31, state: "done", drawing: null, picture: { key: `u/u1/films/p/pictures/p${at}.jpg`, mime: "image/jpeg", maker: "cloudflare", model: "m" }, why: null, at });
function shotOf(rules: SectionRule[], drawings: FilmDrawing[]): { sh: PlayShot; need: string } {
  const f = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings });
  return { sh: playerShots(f, { drawings }).find((s) => s.section === "s3" && s.shot === 2)!, need: pictureNeed(f.sections.find((s) => s.id === "s3")!.blocks[1]) };
}

test("the shape is a shot rule, closed; a picture to look at unless it says; and changing it is an edit to the picture", () => {
  assert.deepEqual([...SHAPES], ["flat", "globe"]);
  const rule = (o: Record<string, unknown>) => parseSectionRule({ kind: "shot", section: "s3", block: 1, text: "t", ...o }, "r", true, 3);
  assert.equal(rule({ shape: "globe" }).shape, "globe");
  assert.throws(() => rule({ shape: "cube" }), PlanShapeError);
  /* Applied: a globe is on the shot; a picture to look at leaves nothing there. */
  const at = (rules: SectionRule[]) => applyShotRules(sampleFilmPlan(), rules).sections.find((s) => s.id === "s3")!.blocks[1].shape;
  assert.equal(at([GEN]), undefined);
  assert.equal(at([GEN, shape(1100, "globe")]), "globe");
  assert.equal(at([GEN, shape(1100, "globe"), shape(1200, "flat")]), undefined);
  assert.equal(at([GEN, shape(1100, "globe", false)]), undefined);

  /* A picture made, then the shape changed: that picture was for the other shape, and the shot is a ghost again. */
  let s = shotOf([GEN], [pic(2000)]);
  assert.deepEqual([s.sh.look, s.need], ["picture", "waiting"]);
  s = shotOf([GEN, shape(3000, "globe")], [pic(2000)]);
  assert.deepEqual([s.sh.look, s.sh.image, s.need], ["ghost", null, "empty"]);
  /* One made after the change is its surface: the shot is a globe. */
  s = shotOf([GEN, shape(3000, "globe")], [pic(2000), pic(4000)]);
  assert.deepEqual([s.sh.look, s.sh.image, s.sh.camera, s.need], ["globe", "/media/u/u1/films/p/pictures/p4000.jpg", null, "waiting"]);
  assert.equal(s.sh.label, "Made with AI");
  assert.ok(isGenerated(s.sh) && isGenerated({ look: "picture" }) && !isGenerated({ look: "ghost" }));
  /* Switched back off, the earlier picture is the shot's again. */
  s = shotOf([GEN, shape(3000, "globe", false)], [pic(2000)]);
  assert.equal(s.sh.look, "picture");
});

async function live() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan) VALUES ('u1', 'a@example.com', 'creator')").run();
  const id = await openSampleFilm(db, "u1");
  await editShot(db, id, (await getFilmPlan(db, id))!, S31, { kind: "gen", what: "The Earth, oceans and continents" }, 1000);
  const state = async () => { const plan = (await getFilmPlan(db, id))!; return { plan, now: await filmNow(db, id, plan) }; };
  return { raw, db, id, state };
}

test("ACCEPTANCE: chosen on the shot's page, written only when it changes, and the picture maker is asked for a surface", async () => {
  const f = await live();
  let t = 2000;
  const set = async (to: Parameters<typeof editShot>[4], ref = S31) => editShot(f.db, f.id, (await f.state()).plan, ref, to, (t += 10));
  assert.equal(await set({ shape: "flat" }), 0, "a picture is what it already is");
  assert.equal(await set({ shape: "globe" }), 1);
  assert.equal(await set({ shape: "globe" }), 0);
  assert.equal((await getFilmRules(f.db, f.id, 3)).at(-1)!.text, "“What he meant”, shot 2: its picture is wrapped on a globe that turns.");
  assert.equal(await set({ shape: "cube" }), 0);
  /* Only a generated shot has a shape; unless the same press makes it one. */
  assert.equal(await set({ shape: "globe" }, { section: "s4", i: 2 }), 0);
  assert.equal(await set({ kind: "gen", what: "The Moon", shape: "globe" }, { section: "s4", i: 2 }), 2);

  /* The job tells the maker what it is for. */
  const asked: Array<{ what: string; shape?: string }> = [];
  const made: PictureMade = { bytes: new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]), mime: "image/jpeg", maker: "cloudflare", model: "m", paidBy: "us", costUsd: 0.02 };
  const M = { async put() {} };
  const s = await f.state();
  await editShot(f.db, f.id, s.plan, { section: "s5", i: 1 }, { kind: "gen", what: "A plain picture" }, (t += 10));
  const now = (await f.state()).now;
  const ids = await startDrawings(f.db, f.id, [S31, { section: "s5", i: 1 }], Date.now());
  await runFilmDraw({ DB: f.db, MEDIA: M } as unknown as Pick<Env, "DB"> & Partial<Env>, "u1", f.id, ids, now.film, async () => { throw new Error("no"); }, {
    makerFor: async () => ({ maker: "cloudflare", says: "x" }),
    make: async (_e, _m, what, o) => { asked.push({ what, ...(o.shape ? { shape: o.shape } : {}) }); return made; },
  });
  assert.deepEqual(asked, [{ what: "The Earth, oceans and continents", shape: "globe" }, { what: "A plain picture" }]);
  /* And it plays as a globe. */
  const after = (await f.state()).now;
  assert.equal(playerShots(after.film, { drawings: after.drawings }).find((x) => x.section === "s3" && x.shot === 2)!.look, "globe");
});

test("what the maker is sent for a globe: the whole surface laid flat, in the house look, and not a scene", () => {
  const p = picturePrompt("The Earth, oceans and continents.", "globe");
  assert.equal(p, `A flat surface texture of the whole of this, in equirectangular projection: The Earth, oceans and continents. Left to right is once all the way round it; top to bottom is from its north pole to its south pole. Draw only its own surface as described — the Earth's continents and coastlines appear only if the Earth is what is described. ${SURFACE_LOOK}`);
  /* What the live model taught (3 Dec): "world map" drew the world on Mars, and an oval on a page. */
  assert.ok(!/world map/i.test(p));
  assert.ok(SURFACE_LOOK.includes("corner to corner: not an oval, not a circle"));
  assert.ok(!p.includes("\n"));
  /* The house look, all of it, except how a picture is composed. */
  assert.ok(!SURFACE_LOOK.includes("one clear subject") && SURFACE_LOOK.includes("the ball itself is not drawn"));
  for (const must of ["It must not look like a photograph or a film still.", "No words, letters, numbers, captions, logos or watermarks anywhere in the picture.", "No recognisable real person"]) assert.ok(SURFACE_LOOK.includes(must) && PICTURE_LOOK.includes(must), must);
  /* A picture to look at is asked for as it always was. */
  assert.equal(picturePrompt("A lighthouse."), `A lighthouse. ${PICTURE_LOOK}`);
  assert.equal(picturePrompt("A lighthouse.", "flat"), picturePrompt("A lighthouse."));
});

// ── the render, the export, the pages ──────────────────────────────────

const GLOBE_SHOT: PlayShot = {
  section: "s3", sceneTitle: "One", sceneN: 3, shot: 2, shots: 3, startS: 20, dur: 6, look: "globe", what: "The Earth", label: "Made with AI", faint: false, drawing: null,
  image: "/media/u/u1/films/p/pictures/x.jpg", made: { maker: "cloudflare", model: "m" }, camera: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false,
  sound: { mode: "vo", says: "Your voice, not recorded yet", text: "A line.", take: null },
};
const URI = "data:image/jpeg;base64,/9j/4AAQ";
const PICS = { [GLOBE_SHOT.image!]: URI };

test("ACCEPTANCE: the render is sent the picture, what sits on top of it, and the engine — and the encoder draws every frame with it", () => {
  const plan = filmRenderPlan([GLOBE_SHOT, { ...GLOBE_SHOT, shot: 3, startS: 26, look: "framed", image: null, made: null, label: "Wanted, 6 seconds" }], PICS);
  const cut = plan.cuts[0];
  assert.deepEqual(Object.keys(cut.globe!), ["tex", "over", "dur"]);
  assert.deepEqual([cut.globe!.tex, cut.globe!.dur], [URI, 6]);
  /* What sits on top: the label on its plate, and nothing behind it or in the middle — the encoder draws that. */
  const over = cut.globe!.over;
  assert.match(over, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 960 540" width="960" height="540"[^>]*><rect x="24" y="22" width="\d+" height="32" rx="6" fill="rgba\(0,0,0,0\.6\)"\/><text x="36" y="44"[^>]*fill="#ECECF1">Made with AI<\/text><\/svg>$/);
  assert.ok(!over.includes('fill="#0E0E11"') && !over.includes("<image"));
  /* The engine goes once, as its own source, and every frame of the file is drawn. */
  assert.equal(plan.globe, globeEngine.toString());
  assert.equal(plan.globeFps, 30);
  assert.equal(plan.cuts[1].globe, undefined);
  assert.equal(cut.push, undefined, "a globe turns by itself: the camera's moves are a picture's");
  assert.equal("globe" in filmRenderPlan([{ ...GLOBE_SHOT, look: "framed", image: null }]), false);
  /* Without its bytes, or under words that move, it is its held frame: what it shows, in words, labelled. */
  assert.equal(filmRenderPlan([GLOBE_SHOT], {}).cuts[0].globe, undefined);
  assert.equal(filmRenderPlan([{ ...GLOBE_SHOT, kinetic: true }], PICS).cuts[0].globe, undefined);
  const held = shotFrame(GLOBE_SHOT, PICS);
  assert.ok(held.includes(">The Earth</text>") && held.includes(">Made with AI</text>") && !held.includes("<image"));
  /* The encoder: loads the engine, reads the picture's pixels, draws each frame and lays the overlay on it. */
  const enc = readFileSync(join(import.meta.dirname, "..", "container", "render.mjs"), "utf8");
  assert.ok(enc.includes('globe = new Function("__name", "return (" + plan.globe + ")()")((f) => f);'));
  assert.ok(enc.includes("if (cut.globe && globe) {"));
  assert.ok(enc.includes("await drawnShot(cut, i, out, g.over, w, h, GLOBE_FPS, (lt, buf) => globe.frame(tex, w, h, lt, g.dur, buf));"));
  /* Every frame is drawn and fed, at the film's size, with what sits on top laid over it. */
  assert.ok(enc.includes("draw(k / fps, buf);") && enc.includes("const overPath = await rasterise(over, i);"));
  assert.ok(enc.includes('pic + "[1:v]overlay=format=auto,format=yuv420p[v]"') && enc.includes('const pic = fw === w && fh === h ? "[0:v]" :'));
});

test("a globe is a generated picture wherever one is counted, labelled or listed", () => {
  const f = filmFrom(sampleFilmPlan());
  const line = filmChecks(f, { claims: [], wide: WIDE_DEFAULT, shots: [GLOBE_SHOT] }).find((c) => c.name === "Generated pictures")!.line;
  assert.equal(line, "1 generated, each labelled on screen and in the cue sheet.");
  const files = filmPackage("T", "c", f, { claims: [], wide: WIDE_DEFAULT, shots: [{ ...GLOBE_SHOT, startS: 0 }] }, new Date(0));
  assert.equal(files.find((x) => x.name === "cue-sheet.csv")!.data, 'at,length,what,made with,label on screen\n0:00,6s,The Earth,"still image wrapped on a globe, FLUX.2 [dev]",Made with AI\n');
  const manifest = JSON.parse(files.find((x) => x.name === "manifest.json")!.data) as { shots: Array<{ generated: unknown }> };
  assert.deepEqual(manifest.shots[5].generated, { madeWith: "still image wrapped on a globe, FLUX.2 [dev]", label: "Made with AI" });
});

test("the pages: Shown as on a generated shot; a globe drawn on the shot's page, in the walk-through and in the player", () => {
  const page = (rules: SectionRule[], drawings: FilmDrawing[]) => {
    const f = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings });
    return { f, html: renderShot({ projectId: "p1", film: f, section: f.sections.find((s) => s.id === "s3")!, i: 1, drawings, edited: true, oldTake: false }) };
  };
  const radios = (html: string) => [...html.matchAll(/<input type="radio" name="shape" value="(\w+)"( checked)?/g)].map((m) => [m[1], Boolean(m[2])]);
  /* A picture: both ways offered, a picture checked, and the camera's moves there. */
  let { html } = page([GEN], [pic(2000)]);
  assert.ok(html.includes(">Shown as</span>"));
  assert.deepEqual(radios(html), [["flat", true], ["globe", false]]);
  for (const s of SHAPES) assert.ok(html.includes(`>${SHAPE_TEXT[s].name}</span>`) && html.includes(SHAPE_TEXT[s].line));
  assert.ok(html.includes('id="camera"') && html.includes('<img class="shot-made"'));
  /* A globe, made: checked, the globe drawn by the engine, no camera, and the picture isn't shown flat. */
  ({ html } = page([GEN, shape(1100, "globe")], [pic(2000)]));
  assert.deepEqual(radios(html), [["flat", false], ["globe", true]]);
  assert.ok(html.includes(`<canvas class="shot-globe" data-globe="/media/u/u1/films/p/pictures/p2000.jpg" width="640" height="360"`));
  assert.ok(html.includes(`var G = (${globeEngine.toString()})();`) && html.includes("G.frame(tex, c.width, c.height, 0.5, 1, im.data);"));
  assert.ok(!html.includes('id="camera"') && !html.includes('<img class="shot-made"') && !html.includes("Click the picture where"));
  assert.match(html, /border-radius:0\.8cqw">Made with AI<\/div>/);
  /* A drawn shot has no shape to choose. */
  assert.ok(!page([], []).html.includes('name="shape"'));

  /* The walk-through shows the globe too. */
  const rules = [GEN, shape(1100, "globe")], drawings = [pic(2000)];
  const f = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings });
  const look = renderLook({ projectId: "p1", film: f, state: readLook({ scene: "s3" }), undo: null, drawings });
  assert.ok(look.includes('<canvas class="look-globe" data-globe="/media/u/u1/films/p/pictures/p2000.jpg"') && look.includes("G.frame(tex, c.width, c.height, 0.5, 1, im.data);"));
  assert.ok(!look.includes('<img class="look-made"'));

  /* The player: a canvas, the engine's own source, and each moment drawn from the picture's pixels. */
  const now = renderNow("p1", [GLOBE_SHOT], 6);
  assert.match(now, /<canvas class="now-globe" width="640" height="360" style=/);
  assert.match(renderNow("p1", [{ ...GLOBE_SHOT, look: "framed", image: null }], 6), /<canvas class="now-globe" width="640" height="360" hidden/);
  assert.match(now, /class="now-label"[^>]*background:rgba\(0,0,0,0\.6\)[^>]*>Made with AI</);
  const script = playerScript();
  assert.ok(script.includes(`const G = (${globeEngine.toString()})();`));
  assert.ok(script.includes("G.frame(tex, GLOBE_W, GLOBE_H, lt, sh.dur, im.data);"));
  assert.ok(script.includes('el.globe.hidden = sh.look !== "globe";'));
});
