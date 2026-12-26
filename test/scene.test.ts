/**
 * A SECTION TOLD AS ONE SCENE (src/scene.ts, src/scene-read.ts,
 * src/film-staged.ts).
 *
 * In the person's terms: a section can be one continuous picture that its
 * lines are told over, where every change lands on a word. Say the line
 * slower and the picture waits for it. Change the word and it says it can't
 * find it, rather than playing something else. What plays is what renders.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import { cueAt, LAG_S, lineOf, readScene, SceneError } from "../src/scene-read.ts";
import { sceneEngine, type SceneKit, type TimedScene } from "../src/scene.ts";
import { tableEngine, TABLE, type TablePicture } from "../src/photo-table.ts";
import { linesOf, linesWithClips, SCENE_FACES, SPEAK_IN, withScenes } from "../src/film-staged.ts";
import { LOOK_SAMPLE, SAMPLE_PICTURE_AT, SAMPLE_SCENE, sampleScenePlan } from "../src/sample-scene.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { OPENING_PICTURE_AT, OPENING_SCENE } from "../src/sample-scene2.ts";
import { addFilmRule, addToFilm, editShot, pasteLink, filmFrom, filmNow, filmScenes, getFilmPlan, openSampleScene, saveFilmScene } from "../src/film-store.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan, pictureUri } from "../src/film-render.ts";
import { filmScores } from "../src/scene-score.ts";
import { JOB, renderShot } from "../src/ui/pages/film-shot.ts";
import { applyShotRules } from "../src/film-plan.ts";
import type { FilmClip } from "../src/film-clips.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { housePlan } from "../src/house.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { roughShots } from "../src/film-scenes.ts";
import { playerScript, renderNow } from "../src/ui/pages/film-player.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const root = join(import.meta.dirname, "..");
/* The app's own faces, not whatever this machine has: the first run on another machine had none of them. */
for (const [file, name] of [["inter-display-400-latin", "Inter Display"], ["inter-display-500-latin", "Inter Display"], ["crimson-text-400-latin", "Crimson Text"], ["ibm-plex-mono-500-latin", "IBM Plex Mono"]]) {
  assert.ok(GlobalFonts.registerFromPath(join(root, "src/ui/fonts", `${file}.woff2`), name), file);
}
const LINES = [lineOf("The kettle was in a box marked books.", 1, 5), lineOf("The box said the kettle’s name, and nobody read it.", 6, 10)];
const read = (raw: unknown, images: string[] = ["a", "b"], lines = LINES, dur = 12) => readScene(raw, lines, dur, new Set(images));
const says = (f: () => unknown, re: RegExp) => assert.throws(f, (e: unknown) => e instanceof SceneError && re.test(e.message), String(re));
const one = (layer: Record<string, unknown>) => ({ views: [{ from: "start", view: { layers: [layer] } }] });

// ── when ───────────────────────────────────────────────────────────────

test("a cue is a word of a line, and says when that word is said", () => {
  const at = (c: string) => cueAt(c, LINES, 12);
  assert.deepEqual([at("start"), at("end"), at("l1"), at("l1.end"), at("l2.end-0.5")], [0, 12, 1, 5, 9.5]);
  const said = (i: number, s: string) => LINES[i].words.find((w) => w.s.startsWith(s))!.t;
  assert.equal(at("l1.marked"), said(0, "marked"));
  assert.equal(at("l1.books+0.25"), said(0, "books") + 0.25, "a full stop isn't part of the word");
  assert.equal(at("l2.kettle's"), said(1, "kettle"), "either apostrophe");
  assert.ok(at("l2.the#2") > at("l2.the"), "the second time it is said");
  says(() => at("l1.toaster"), /line 1 doesn’t say “toaster”/);
  says(() => at("l2.the#3"), /doesn’t say “the” 3 times/);
  says(() => at("l3"), /there is no line 3/);
  for (const c of ["4.2", "12s", "l1.", "", "l1.marked 0.2"]) says(() => at(c), /isn’t a cue|doesn’t say/);
  says(() => at(`l1.marked+${LAG_S + 0.1}`), /seconds from what it names/);
  assert.throws(() => cueAt(4.2, LINES, 12), SceneError, "a time is never taken");
});

test("ACCEPTANCE: said slower, everything waits for its word", () => {
  const raw = { views: [{ from: "start", view: { layers: [{ kind: "glow", x: 0, y: 0, rx: 9, ry: 9, tint: "cool", a: [["l1.marked", 0], ["l2.nobody+0.2", 1]] }] } }, { from: "l2.box", view: { layers: [{ kind: "stars" }] } }] };
  const slow = [lineOf(LINES[0].text, 1, 9), lineOf(LINES[1].text, 12, 24)];
  const [a, b] = [read(raw), read(raw, [], slow, 30)];
  const word = (l: typeof LINES, i: number, s: string) => l[i].words.find((w) => w.s.startsWith(s))!.t;
  for (const [s, l] of [[a, LINES], [b, slow]] as const) {
    const g = (s.views[0].view as { layers: Array<{ a: number[][] }> }).layers[0];
    assert.deepEqual(g.a.map((k) => k[0]), [word(l, 0, "marked"), word(l, 1, "nobody") + 0.2]);
    assert.equal(s.views[1].from, word(l, 1, "box"));
  }
});

// ── closed ─────────────────────────────────────────────────────────────

test("nothing it doesn't know is let past, and what is wrong is said in a sentence", () => {
  says(() => read(one({ kind: "sparkle" })), /“sparkle” isn’t one of/);
  says(() => read(one({ kind: "stars", sparkle: 1 })), /“sparkle” isn’t something it has/);
  says(() => read({ ...one({ kind: "stars" }), music: 1 }), /“music” isn’t something it has/);
  says(() => read(one({ kind: "sun", x: 1, y: 1 })), /\(sun\), a: it needs one/);
  says(() => read(one({ kind: "body", img: "c", x: 1, y: 1, w: 1 })), /there is no picture “c”/);
  says(() => read(one({ kind: "glow", x: "left", y: 0, rx: 1, ry: 1, tint: "cool", a: 1 })), /expected a list/);
  says(() => read(one({ kind: "glow", x: [[2.5, 1]], y: 0, rx: 1, ry: 1, tint: "cool", a: 1 })), /“2.5” isn’t a cue/);
  says(() => read(one({ kind: "glow", x: [["l1.books", 1], ["l1.box", 2]], y: 0, rx: 1, ry: 1, tint: "cool", a: 1 })), /key 2 .* comes before/);
  says(() => read({ views: [{ from: "l2", view: { layers: [{ kind: "stars" }] } }, { from: "l1", view: { layers: [{ kind: "stars" }] } }] }), /view 2 comes before/);
  const deep = (n: number): unknown => ({ layers: [{ kind: "window", x: 0, y: 0, w: 9, h: 9, round: 0, ...(n ? { view: deep(n - 1) } : {}) }] });
  read({ views: [{ from: "start", view: deep(2) }] });
  says(() => read({ views: [{ from: "start", view: deep(3) }] }), /as deep as it goes/);
});

// ── drawn ──────────────────────────────────────────────────────────────

const paint = (w: number, h: number, rgb: number[]): TablePicture => ({ w, h, data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4 === 3 ? 255 : rgb[i % 4])) });
const kitOf = (pics: Record<string, TablePicture>, table: SceneKit["table"] = TABLE): SceneKit => {
  const cs = new Map(Object.entries(pics).map(([k, p]) => { const c = createCanvas(p.w, p.h), x = c.getContext("2d"), d = x.createImageData(p.w, p.h); d.data.set(p.data); x.putImageData(d, 0, 0); return [k, c]; }));
  return { canvas: (w, h) => createCanvas(Math.round(w), Math.round(h)) as never, table, faces: SCENE_FACES, image: (id) => cs.get(id) ?? null, pixels: (id) => pics[id] ?? null };
};
const drawn = (s: TimedScene, t: number, kit: SceneKit, play = true, engine = sceneEngine()) => {
  const c = createCanvas(480, 270);
  engine.draw(c as never, s, t, kit, play);
  return c.getContext("2d").getImageData(0, 0, 480, 270).data;
};
const at = (d: Uint8ClampedArray, x: number, y: number) => { const o = (Math.round((y / 1080) * 269) * 480 + Math.round((x / 1920) * 479)) * 4; return [d[o], d[o + 1], d[o + 2]]; };
const bright = (d: Uint8ClampedArray, x0: number, y0: number, x1: number, y1: number) => { let n = 0; for (let y = Math.round(y0 / 4); y < y1 / 4; y++) for (let x = Math.round(x0 / 4); x < x1 / 4; x++) if (d[(y * 480 + x) * 4 + 1] > 90) n++; return n; };

test("a window is a point, then a frame, then the whole screen, with the same picture inside it all the way", () => {
  const kit = kitOf({ a: paint(64, 36, [30, 200, 40]) });
  const key = (a: number, b: number, c: number) => [["start", a], ["l1.kettle", a], ["l1.books", b, "hold"], ["l2.end", b, "hold"], ["end", c]];
  const s = read({ told: ["l1", "l2"], views: [{ from: "start", view: { layers: [{ kind: "window", x: 960, y: 540, w: key(10, 960, 2000), h: key(10, 540, 1130), round: 0, edge: 0, view: { photo: "a", at: [0.5, 0.5], close: 1, pitch: 0, yaw: 0, light: 0, dust: 0 } }] } }] });
  const green = (t: number, x: number, y: number) => { const p = at(drawn(s, t, kit), x, y); return p[1] > 120 && p[1] > p[0] * 2; };
  assert.deepEqual([green(0.5, 960, 540), green(0.5, 700, 540)], [false, false], "a point of light, and nothing of the picture");
  assert.deepEqual([green(7, 960, 540), green(7, 520, 540), green(7, 200, 540)], [true, true, false], "a frame");
  assert.deepEqual([green(12, 300, 300), green(12, 960, 540)], [true, true], "the screen");
});

test("a window shows nothing outside itself, whatever its shape", () => {
  const kit = kitOf({ a: paint(64, 36, [30, 200, 40]) });
  const s = read({ told: ["l1", "l2"], views: [{ from: "start", view: { layers: [{ kind: "window", x: 960, y: 540, w: 400, h: 900, round: 1, edge: 0, view: { photo: "a", at: [0.5, 0.5], close: 1, pitch: 0, yaw: 0, light: 0, dust: 0 } }] } }] });
  const d = drawn(s, 3, kit), green = (x: number, y: number) => { const p = at(d, x, y); return p[1] > 90 && p[1] > p[0] * 2; };
  assert.deepEqual([green(960, 540), green(500, 540), green(1400, 540), green(780, 110)], [true, false, false, false], "its middle; beside it; its rounded corner");
});

test("a line is whole from its first moment, its words brighten as they are said, and a view that carries it shows it once", () => {
  const kit = kitOf({}), raw = one({ kind: "glow", x: 0, y: 0, rx: 1, ry: 1, tint: "cool", a: 0 });
  const s = read(raw), band = (d: Uint8ClampedArray) => bright(d, 120, 860, 1700, 1010);
  const early = drawn(s, 1.3, kit), late = drawn(s, 4.9, kit);
  assert.ok(bright(early, 1000, 860, 1700, 1010) > 0, "its last words are there to read at the start");
  let a = 0, b = 0;
  for (let i = 1; i < early.length; i += 4) { a += early[i]; b += late[i]; }
  assert.ok(b > a * 1.15, `${a} at the first word, ${b} at the last`);
  assert.equal(band(drawn(s, 0.2, kit)), 0, "not before it is said");
  assert.equal(band(drawn(read({ ...raw, told: ["l1"] }), 3, kit)), 0, "nor when a view carries its words");
});

test("the same moment twice is the same frame, and the engine closes over nothing", () => {
  const pics = { a: paint(32, 32, [120, 120, 130]), b: paint(40, 30, [200, 190, 180]) };
  const road = { ground: "a", go: 1.5, places: [{ img: "b", name: "a place", far: 5, side: 1, size: 0.6 }], apart: "l2" };
  const s = read({ fast: [["l2", "end"]], views: [{ from: "start", view: { layers: [{ kind: "stars" }, { kind: "road", ...road }, { kind: "swarm", of: "numbers", start: "l2", from: road, into: { at: "l2.nobody", img: "b", body: { x: 900, y: 500, w: 600 } } }] } }] });
  const again = new Function("__name", `return (${sceneEngine.toString()})()`)((f: unknown) => f) as ReturnType<typeof sceneEngine>;
  const table = new Function("__name", `return (${tableEngine.toString()})()`)((f: unknown) => f) as typeof TABLE;
  for (const t of [2, 7.3, 10]) assert.deepEqual(drawn(s, t, kitOf(pics, table), false, again), drawn(s, t, kitOf(pics), false), `${t}s`);
  assert.notDeepEqual(drawn(s, 7.3, kitOf(pics)), drawn(s, 8.3, kitOf(pics)));
});

// ── a clip in the window ───────────────────────────────────────────────

test("a window plays the clip of the line it names: filling it, only inside it, and its words only while there is none", () => {
  const layer = { kind: "window", x: 960, y: 540, w: 800, h: 450, round: 0, edge: 0, clip: "l2", empty: "The clip plays here" };
  const s = read({ told: ["l1", "l2"], ...one(layer) });
  const tall = createCanvas(40, 90), x = tall.getContext("2d"); x.fillStyle = "rgb(30,200,40)"; x.fillRect(0, 0, 40, 90);
  const asked: string[] = [], kit = (c: unknown) => ({ ...kitOf({}), clip: (line: string) => { asked.push(line); return c; } }) as SceneKit;
  const on = drawn(s, 3, kit({ image: tall, width: 40, height: 90 })), green = (px: number, py: number) => { const p = at(on, px, py); return p[1] > 90 && p[1] > p[0] * 2; };
  assert.deepEqual([green(960, 540), green(590, 340), green(1330, 740)], [true, true, true], "a tall clip covers a wide window to its corners");
  assert.deepEqual([green(500, 540), green(960, 250)], [false, false], "and nothing outside it");
  assert.ok(asked.every((l) => l === "l2") && asked.length > 0);
  const words = (d: Uint8ClampedArray) => bright(d, 700, 480, 1220, 600);
  assert.ok(words(drawn(s, 3, kit(null))) > 0, "with no clip it says what goes there");
  assert.equal(words(drawn(s, 3, kit({ image: tall, width: 0, height: 0 }))), 0, "and says nothing while one is arriving");
  says(() => read(one({ ...layer, clip: "l9" })), /“l9” isn’t a line/);
  says(() => read(one({ ...layer, clip: "clip.mp4" })), /isn’t a line/);
  says(() => read(one({ ...layer, view: { layers: [{ kind: "stars" }] } })), /a view in it or a clip, not both/);
});

// ── in a film ──────────────────────────────────────────────────────────

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleScene(db, "u1", LOOK_SAMPLE);
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  return { db, id, now };
};

test("ACCEPTANCE: the McLuhan section opens as a film told as one scene, once a person, every cue finding its word and every picture there", async () => {
  const w = await open();
  assert.equal(await openSampleScene(w.db, "u1", LOOK_SAMPLE), w.id);
  const needs = (await w.now()).film.sections[0].blocks.map((b) => pictureNeed(b));
  assert.deepEqual(needs.map((x, i) => (x === "done" ? -1 : i)).filter((i) => i >= 0), [3], "the one thing the page asks for is the clip the scene has a window for");
  assert.notEqual(await openSampleScene(w.db, "u2", LOOK_SAMPLE), w.id);
  const shots = shotsNow(await w.now());
  assert.ok(shots.every((s) => s.scene?.key === "s1" && s.label === ""), shots[0].label);
  assert.ok(shots[0].stage && shots.slice(1).every((s) => !s.stage), "the scene is sent once");
  assert.deepEqual(shots.map((s) => s.scene!.at), shots.map((s) => s.startS - shots[0].startS), "each shot is the stretch of it that it covers");
  for (const p of Object.values(SAMPLE_PICTURE_AT)) assert.ok(existsSync(join(root, "public", p)), p);
  assert.ok(!/\d+(\.\d+)?s\b/.test(JSON.stringify(SAMPLE_SCENE.views.map((v) => v.from))), "and it says no times");
});

test("a gap with nothing said is room between lines; the words are within their shot", () => {
  const shots = shotsNow({ film: filmFrom(sampleScenePlan(), {}), rules: [] });
  const { lines, dur } = linesOf(shots), said = shots.filter((s) => s.sound.mode !== "breathe");
  assert.equal(lines.length, said.length);
  assert.equal(dur, shots.reduce((n, s) => n + s.dur, 0));
  lines.forEach((l, i) => assert.ok(l.words[0].t === said[i].startS + SPEAK_IN && l.end < said[i].startS + said[i].dur, l.text));
});

test("a line changed so a word is gone: the section plays as its shots and says which word; a newer scene takes over; other sections are left alone", async () => {
  const w = await open();
  const now = await w.now(), shots = shotsNow({ ...now, scenes: [] });
  assert.ok(shots.every((s) => !s.scene), "with no scene they are the shots they were");
  const [scene] = now.scenes, k = shots.findIndex((s) => s.sound.text.includes("rear-view mirror"));
  const changed = shots.map((s, i) => (i === k ? { ...s, sound: { ...s.sound, text: "He wrote a letter about it." } } : s));
  const off = withScenes(changed, [scene]);
  assert.ok(off.every((s) => !s.scene && !s.stage));
  assert.match(off[0].label, /^This section’s scene can’t play\. .*line 6 doesn’t say “(in|mirror|rear-view)”/);
  const elsewhere = { ...shots[0], section: "s2", startS: 69 } as PlayShot;
  assert.equal(withScenes([...shots, elsewhere], [scene]).at(-1), elsewhere);
  await saveFilmScene(w.db, w.id, { section: "s1", scene: { views: [{ from: "start", view: { layers: [{ kind: "stars" }] } }] }, pictures: {} });
  assert.equal((await filmScenes(w.db, w.id)).length, 2, "the one before it is kept");
  assert.equal(shotsNow(await w.now())[0].stage!.scene.views.length, 1);
});

test("the render is sent the scene once, its pictures, and both engines; each cut is its stretch; the voice stays under it; nothing is laid over it", async () => {
  const w = await open();
  const shots = shotsNow(await w.now()).map((s, i) => (i === 1 ? { ...s, sound: { ...s.sound, take: "/media/u/u1/takes/t.webm" } } : s));
  const pics = Object.fromEntries(Object.values(SAMPLE_PICTURE_AT).map((p) => [p, `data:image/webp;base64,${p.length}AAA`]));
  const plan = filmRenderPlan(shots, pics, { music: false });
  assert.deepEqual(plan.cuts.map((c) => c.scene), shots.map((s) => s.scene));
  assert.ok(plan.cuts.every((c) => !c.push && !c.motion && !c.table && !/<text|<image|<rect/.test(c.svg)));
  assert.equal(plan.cuts[1].voiceKey, "u/u1/takes/t.webm");
  assert.deepEqual(Object.keys(plan.scenes!), ["s1"]);
  assert.equal(plan.scenes!.s1.pictures.limb, pics["/assets/scene/limb.webp"]);
  assert.deepEqual([plan.scene, plan.table, plan.sceneFaces], [sceneEngine.toString(), tableEngine.toString(), { ...SCENE_FACES }]);
  assert.deepEqual([housePlan(shots, { music: false, font: "x" }).chapters, housePlan(shots, { music: false, font: "x" }).whooshes], [[], []], "no title is laid over its opening");
  /* The app's own pictures are read from where the app serves them. */
  const ASSETS = { fetch: async (r: Request) => (new URL(r.url).pathname === "/assets/scene/limb.webp" ? new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/webp" } }) : new Response("no", { status: 404 })) };
  assert.equal(await pictureUri({ MEDIA: null, ASSETS } as never, "/assets/scene/limb.webp"), "data:image/webp;base64,AQID");
  assert.equal(await pictureUri({ MEDIA: null, ASSETS } as never, "/assets/scene/gone.webp"), null);
});

test("the player draws it with the same engine on a canvas of its own; the encoder stops rather than leave a section out, and answers between frames", async () => {
  const w = await open();
  const shots = shotsNow(await w.now()), page = renderNow(w.id, shots, 69), script = playerScript();
  /* The film's own page works its shots out itself, and once left the scene behind; day one's sketches have none. */
  const n = await w.now(), film = renderFilm({ projectId: w.id, title: "t", plan: (await getFilmPlan(w.db, w.id))!, rules: n.rules, scenes: n.scenes } as never);
  assert.match(film, /class="now-scene"/);
  assert.match(film, /One shot has no picture yet/, "only the clip that isn't here yet");
  assert.match(readFileSync(join(root, "src/index.ts"), "utf8"), /renderFilm\(\{[^\n]*scenes: now\.scenes/);
  assert.ok(roughShots(shots).every((s) => !s.scene && !s.stage));
  assert.match(page, /<canvas class="now-scene" width="960" height="540"/);
  assert.ok(page.includes("font-family:'Crimson Text'"), "in the film's own faces");
  assert.ok(!renderNow(w.id, shotsNow({ ...(await w.now()), scenes: [] }), 69).includes("now-scene"), "and a film with no scene carries none of it");
  assert.ok(script.includes(sceneEngine.toString()) && script.includes("SC.draw(sceneEl, st.scene, sh.scene.at + lt, st.kit, true);"));
  const enc = readFileSync(join(root, "container/render.mjs"), "utf8");
  assert.ok(enc.includes("sceneDraw.draw(sceneCanvas, st.scene, from + lt, st.kit);"));
  assert.ok(enc.includes('if (!st) throw new Error("a cut names a scene the plan doesn\'t have");'));
  assert.match(enc, /draw\(k \/ fps, buf\);\n[^\n]*\n\s*await new Promise\(\(next\) => setImmediate\(next\)\);/);
});

test("one line is gone before the next is there, so two are never set over each other", () => {
  const raw = one({ kind: "glow", x: 0, y: 0, rx: 1, ry: 1, tint: "cool", a: 0 }), kit = kitOf({});
  const s = readScene(raw, [lineOf("The kettle was in a box.", 1, 3.5), lineOf("Nobody read what the box said.", 4.1, 7)], 8, new Set());
  assert.notDeepEqual(drawn(s, 3.2, kit), drawn({ ...s, lines: [] }, 3.2, kit), "it is there while it is said");
  assert.deepEqual(drawn(s, 3.6, kit), drawn({ ...s, lines: [] }, 3.6, kit), "and at the moment the next starts to come, nothing is");
});

test("a view comes up over the one before it: at first all the old, halfway some of each, and then only the new; without a fade it cuts", () => {
  const glow = (x: number) => ({ layers: [{ kind: "glow", x, y: 540, rx: 300, ry: 300, tint: "white", a: 1 }] }), kit = kitOf({}), raw = (fade?: number) => ({ views: [{ from: "start", view: glow(400) }, { from: "start+4", ...(fade ? { fade } : {}), view: glow(1500) }] });
  const s = readScene(raw(2), [], 10, new Set()), cut = readScene(raw(), [], 10, new Set()), left = (d: Uint8ClampedArray) => bright(d, 300, 440, 500, 640), right = (d: Uint8ClampedArray) => bright(d, 1400, 440, 1600, 640);
  const [a, m, z] = [4.02, 5, 6.1].map((t) => drawn(s, t, kit));
  assert.ok(left(a) > 20 && right(a) < 5, `${left(a)} ${right(a)}`);
  assert.ok(left(m) > 0.25 * left(a) && left(m) < 0.8 * left(a) && right(m) > 0.25 * right(z) && right(m) < 0.8 * right(z));
  assert.ok(left(z) < 5 && right(z) > 20);
  assert.ok(left(drawn(cut, 4.02, kit)) < 5);
});

test("a line of several sentences is written one at a time: the first is gone before the next is up, and never more than two rows", () => {
  const raw = one({ kind: "glow", x: 0, y: 0, rx: 1, ry: 1, tint: "cool", a: 0 }), kit = kitOf({});
  const long = "In 1947 he worked for the U.S. Army of that day. He had built the rocket for somebody else entirely, and all of that time the only thing he really wanted was to go to Mars himself, and to take everyone along. So he wrote one.";
  const s = readScene(raw, [lineOf(long, 1, 13)], 15, new Set()), alone = (text: string, from: number, to: number) => { const l = s.lines[0].words.filter((w) => w.t >= from && w.t < to); assert.equal(l.map((w) => w.s).join(" "), text); return { ...s, lines: [{ text, words: l, end: to }] }; };
  const at = (w: string): number => s.lines[0].words.find((x) => x.s === w)!.t, he = at("He"), so = at("So");
  const rows = (d: Uint8ClampedArray): number => { let n = 0; for (let y = 600; y < 1080; y += 4) if (bright(d, 150, y, 1500, y + 4) > 3) n++; return n; };
  assert.ok(rows(drawn(s, he - 1, kit)) > 0);
  assert.deepEqual(drawn(s, he - 1, kit), drawn(alone("In 1947 he worked for the U.S. Army of that day.", 0, he), he - 1, kit), "only the first sentence");
  assert.notDeepEqual(drawn(s, 2, kit), drawn(alone("In 1947 he worked for the U.S.", 0, at("Army")), 2, kit), "and U.S. doesn't end it");
  assert.ok(Math.max(...[2, 4, 6, 8, 10].map((t) => rows(drawn(s, t, kit)))) <= 40, "two rows of it at most");
  assert.ok(rows(drawn(s, so + 0.8, kit)) > 0 && rows(drawn(s, so + 0.8, kit)) < 24, "and the last is short");
});

test("the picture's box always has a right edge: with none it is no width, and the whole preview is blank", () => {
  assert.match(playerScript(), /el\.pic\.style\.right = ins && ins\.layout === "side" \? "50%" : "0";/);
});

const CLIP: FilmClip = { id: "c1", ref: { section: "s1", i: 3 }, key: "u/u1/fetched/m.mp4", mime: "video/mp4", durMs: 20000, at: 1, fromMs: 3000, sourceId: null, note: null, ownSound: true, stock: null };

test("ACCEPTANCE: a clip put on the line's shot plays in the scene's window, from where it comes in, heard, and the page stops asking for it", async () => {
  const w = await open(), bare = shotsNow(await w.now());
  assert.equal(bare[0].stage!.clips, undefined);
  await w.db.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, created_at, start_ms, own_sound) VALUES ('c1', ?, 's1', 3, ?, 'video/mp4', 20000, 1, 3000, 1)").bind(w.id, CLIP.key).run();
  const now = await w.now(), shots = shotsNow(now), st = shots[0].stage!, at = shots[3].startS;
  assert.ok(now.film.sections[0].blocks.every((b) => pictureNeed(b) === "done"));
  assert.deepEqual({ ...st.clips!.l3, shown: null }, { src: `/media/${CLIP.key}`, durS: 20, fromS: 3, sound: true, at, dur: shots[3].dur, shot: 3, shown: null });
  const [a, b] = st.clips!.l3.shown;
  assert.ok(a < at && a > at - 4 && b > at + shots[3].dur - 1 && b <= at + shots[3].dur, `ready from ${a} to ${b} around ${at}`);
  assert.ok(shots.every((s, i) => (i === 3) === Boolean(s.clip)));
  const pics = Object.fromEntries(Object.values(SAMPLE_PICTURE_AT).map((p) => [p, "data:image/webp;base64,AAAA"])), plan = filmRenderPlan(shots, pics);
  assert.deepEqual(plan.scenes!.s1.clips, { l3: { cut: 3, from: 3, at, dur: shots[3].dur, shown: [a, b] } });
  assert.deepEqual([plan.cuts[3].clipKey, plan.cuts[3].clip!.sound, plan.cuts[3].scene], [CLIP.key, true, shots[3].scene]);
  assert.ok(plan.cuts.every((c, i) => i === 3 || !c.clipKey));
  assert.ok(!/McLuhan|18th/.test(plan.cuts[3].svg), "its words are the scene's to show");
});

test("whose footage it is stays on it while it plays; a clip the scene has no window for cuts in over the scene, as the shot it is (decision 73)", async () => {
  const w = await open(), n = await w.now();
  const mine = { ...CLIP, stock: { credit: "A channel", url: "https://example.org/v", licence: "x" } };
  const on = (clip: FilmClip, scenes = n.scenes) => shotsNow({ ...n, clips: [clip], scenes } as never);
  const shots = on(mine);
  assert.equal(shots[3].credit, "Credit: A channel");
  assert.ok(shots.every((s, i) => i === 3 || s.credit === null));
  assert.match(filmRenderPlan(shots, {}).cuts[3].svg, /A channel/);
  assert.ok(!/18th/.test(filmRenderPlan(shots, {}).cuts[3].svg), "and the line is not written a second time over the scene's own");
  const blind = JSON.parse(JSON.stringify(SAMPLE_SCENE).replace('"clip":"l3",', ""));
  assert.deepEqual(linesWithClips(SAMPLE_SCENE), ["l3"]); assert.deepEqual(linesWithClips(blind), []);
  const without = on(mine, [{ ...n.scenes[0], scene: blind }]);
  /* The scene has no window for it, so it isn't the scene's: the film goes to the clip for that shot, seen and heard and credited as any clip is, and the shots either side are still the scene, each where the scene would be by then. */
  assert.deepEqual([without[0].label, without[0].stage!.clips], ["", undefined]);
  assert.deepEqual([without[3].scene, without[3].look, without[3].clip?.src, without[3].credit], [undefined, "clip", shots[3].clip!.src, "Credit: A channel"]);
  assert.deepEqual(without.map((s) => Boolean(s.scene)), without.map((s, i) => i !== 3 && s.look !== "credits"));
  assert.deepEqual([without[2].scene!.at, without[4].scene!.at], [shots[2].scene!.at, shots[4].scene!.at], "the scene goes on underneath");
  /* The export plays it as the clip it is, between two stretches of the scene. */
  const cuts = filmRenderPlan(without, {}).cuts;
  assert.deepEqual([Boolean(cuts[2].scene), Boolean(cuts[3].scene), Boolean(cuts[4].scene), cuts[3].clipKey], [true, false, true, shots[3].clip!.src.replace(/^\/media\//, "")]);
  /* A photo put on a shot of a scene is in the film the same way; a shot with nothing put on it stays the scene's. */
  const photo = on({ ...mine, mime: "image/jpeg", key: mine.key.replace(/\.\w+$/, ".jpg") }, [{ ...n.scenes[0], scene: blind }]);
  assert.deepEqual([photo[3].scene, photo[3].photo, photo[3].look, Boolean(photo[4].scene)], [undefined, true, "picture", true]);
  assert.ok(on({ ...mine, ref: { ...mine.ref, i: 9 } }, [{ ...n.scenes[0], scene: blind }]).every((x) => x.look === "credits" || x.scene), "a clip the shot doesn't play changes nothing");
  /* The scene's music starts where its section does, whichever shot that is. */
  /* And so are a shot's pictures told as a montage. */
  const film2 = { ...n.film, sections: n.film.sections.map((sec) => ({ ...sec, blocks: sec.blocks.map((b, i) => (i === 3 ? { ...b, device: "montage" as const } : b)) })) };
  const mont = shotsNow({ ...n, film: film2, clips: [mine, { ...mine, id: "c2", at: 2, mime: "image/jpeg", key: "u/u1/b.jpg" }], scenes: [{ ...n.scenes[0], scene: blind }] } as never);
  assert.deepEqual([mont[3].montage?.cuts.length, mont[3].scene, Boolean(mont[4].scene)], [2, undefined, true]);
  const bare = shotsNow({ ...n, clips: [mine], scenes: [] } as never);
  const lead = withScenes(bare.map((x, i) => (i === 0 ? { ...x, look: "clip" as const, clip: bare[3].clip } : x)), [{ ...n.scenes[0], scene: blind }]);
  assert.deepEqual([lead[0].scene, Boolean(lead[0].stage), Boolean(lead[1].scene), lead[1].scene!.at, lead[1].stage], [undefined, true, true, bare[1].startS - bare[0].startS, undefined]);
  assert.deepEqual(Object.keys(filmScores(lead)), [lead[0].section]);
});

test("ACCEPTANCE: a shot changed after its section's scene was made is its own again: it asks for what it lacks, the scene plays in its place until it has something, and then the film cuts to it (decision 73)", async () => {
  const w = await open(), n = await w.now(), plan = (await getFilmPlan(w.db, w.id))!;
  const sid = n.film.sections[0].id, made = n.scenes[0].at, AT = { section: sid, i: 6 };
  const rule = (at: number, body: Record<string, unknown>) => ({ id: `r${at}`, on: true, kind: "shot" as const, section: sid, block: AT.i, at, ...body });
  const film = (rules: unknown[], more: Record<string, unknown> = {}) => filmFrom(applyShotRules(plan, rules as never), { rules: rules as never, scenes: n.scenes, ...more });
  const asked = { picture: { kind: "wanted", what: "The launch, on film" } };
  /* Before any change it is the scene's, whatever its kind. */
  assert.deepEqual([pictureNeed(n.film.sections[0].blocks[AT.i]), n.film.sections[0].blocks[AT.i].apart], ["done", undefined]);
  /* Changed after the scene: something real, not found, and marked. Nothing else in the section moves. */
  const after = film([rule(made + 1, asked)]).sections[0].blocks;
  assert.deepEqual([after[AT.i].picture.kind, pictureNeed(after[AT.i]), after[AT.i].apart], ["wanted", "empty", true]);
  assert.deepEqual(after.map((b, i) => (i === AT.i ? "" : pictureNeed(b))), n.film.sections[0].blocks.map((b, i) => (i === AT.i ? "" : pictureNeed(b))));
  assert.ok(after.every((b, i) => i === AT.i || !b.apart));
  /* The same change made before the scene was the scene's to work with; one switched off is no change; and a line rewritten is not a picture changed. */
  for (const rules of [[rule(made - 1, asked)], [rule(made, asked)], [{ ...rule(made + 1, asked), on: false }], [rule(made + 1, { line: "Other words." })]]) {
    const b = film(rules).sections[0].blocks[AT.i];
    assert.deepEqual([pictureNeed(b), b.apart], ["done", undefined], JSON.stringify(rules));
  }
  /* A scene made again after the change is the newer word, and covers it again. */
  const again = filmFrom(applyShotRules(plan, [rule(made + 1, asked)] as never), { rules: [rule(made + 1, asked)] as never, scenes: [...n.scenes, { ...n.scenes[0], id: "later", at: made + 2 }] }).sections[0].blocks[AT.i];
  assert.deepEqual([pictureNeed(again), again.apart], ["done", undefined]);
  /* Played: empty, the scene goes on in its place and nothing is a hole. */
  const play = (rules: unknown[], more: Record<string, unknown> = {}) => shotsNow({ ...n, film: film(rules, more), rules: rules as never, ...more } as never);
  const empty = play([rule(made + 1, asked)]);
  assert.deepEqual([Boolean(empty[AT.i].scene), empty[AT.i].apart, empty.filter((x) => x.look !== "credits").every((x) => x.scene)], [true, true, true]);
  /* With a find kept on it, the film cuts to it; and a title card asked for in its place is drawn and cut to the same way. */
  const find = { ref: AT, ledgerId: "f1", at: made + 5, url: "https://example.org/v", title: "The launch", channel: "An archive", quote: "Liftoff.", startS: 4 };
  const found = play([rule(made + 1, asked)], { finds: [find] });
  assert.deepEqual([found[AT.i].scene, Boolean(found[AT.i].find), Boolean(found[AT.i - 1].scene), Boolean(found[AT.i + 1].scene)], [undefined, true, true, true]);
  /* A title card asked for in its place and not drawn yet is still nothing to show: the scene stays. */
  const card = play([rule(made + 1, { picture: { kind: "card", what: "July 1969" } })]);
  assert.deepEqual([Boolean(card[AT.i].scene), card[AT.i].apart, pictureNeed(film([rule(made + 1, { picture: { kind: "card", what: "July 1969" } })]).sections[0].blocks[AT.i])], [true, true, "empty"]);
  /* Its page says the scene plays there until it has one, and offers Scout. */
  const page = (rules: unknown[]) => { const f = film(rules); return renderShot({ projectId: "p1", film: f, shots: shotsNow({ ...n, film: f, rules: rules as never } as never), section: f.sections[0], i: AT.i, drawings: [], edited: true, oldTake: false, saved: null, takes: [], versions: [], picked: null, now: 0, link: { find: null, said: { search: null, key: true } } } as never); };
  const html = page([rule(made + 1, asked)]);
  assert.ok(html.includes('data-job="picture"') && html.includes(JOB.scout.unsent + " " + JOB.meanwhile) && html.includes(`>${JOB.scoutGo.unsent}</button>`));
  assert.ok(!page([]).includes(JOB.meanwhile) && !page([]).includes('data-job="picture"'), "a shot that is the scene's says nothing of the kind");
  /* Only a shot changed since is cut to: one that is still the scene's stays the scene's, whatever it happens to have. */
  const flat = shotsNow({ ...n, scenes: [] } as never), has = { find: { url: "https://example.org/v", source: "An archive", atS: 4 } };
  assert.ok(withScenes(flat.map((x, i) => (i === AT.i ? { ...x, ...has, faint: false, bare: undefined } : x)), n.scenes)[AT.i].scene);
  assert.equal(withScenes(flat.map((x, i) => (i === AT.i ? { ...x, ...has, faint: false, bare: undefined, apart: true as const } : x)), n.scenes)[AT.i].scene, undefined);
  assert.ok(withScenes(flat.map((x, i) => (i === AT.i ? { ...x, ...has, faint: true, bare: undefined, apart: true as const } : x)), n.scenes)[AT.i].scene, "and a ghost is nothing to show");
});

test("the encoder reads the clip forward for the stretch it draws, puts every clip in place before it draws, and stops if there is no picture", () => {
  const enc = readFileSync(join(root, "container/render.mjs"), "utf8");
  assert.match(enc, /at\.push\(\[r\.line, await r\.frame\(from \+ lt\)\]\);\s*for \(const \[line, f\] of at\) st\.now\.set\(line, f\);\s*sceneDraw\.draw\(/, "nothing waits between putting them there and drawing");
  assert.ok(enc.includes('if (!canvas) throw new Error("the clip in the scene gave no picture");'));
  assert.match(enc, /const own = cut\.scene && cut\.clip && cut\.clip\.sound === true && cut\.url/);
  assert.match(playerScript(), /if \(st\) sceneClips\(st, sh\.scene\.at \+ lt\);\s*if \(st\) SC\.draw\(/);
});

test("ACCEPTANCE: the scene Home opens: every cue finds its word, every picture is there, it asks for one clip, and it ends on the edge it began on, which is there to see before it plays", async () => {
  const w = await open(), id = await openSampleScene(w.db, "u1");
  assert.notEqual(id, w.id, "beside the one before it, which stays");
  assert.equal(await openSampleScene(w.db, "u1"), id);
  const now = await filmNow(w.db, id, (await getFilmPlan(w.db, id))!), shots = shotsNow(now), st = shots[0].stage;
  assert.ok(st, shots[0].label);
  assert.deepEqual(now.film.sections[0].blocks.map((b) => pictureNeed(b)).flatMap((x, i) => (x === "done" ? [] : [i])), [1]);
  assert.deepEqual(linesWithClips(OPENING_SCENE), ["l1"]);
  for (const p of Object.values(OPENING_PICTURE_AT)) assert.ok(existsSync(join(root, "public", p)), p);
  const kit = kitOf(Object.fromEntries(Object.keys(OPENING_PICTURE_AT).map((n) => [n, paint(64, 36, [150, 150, 150])])));
  const light = (t: number) => { const d = drawn(st.scene, t, kit); return bright(d, 0, 0, 1920, 1080); };
  const a = light(0), z = light(st.scene.dur - 0.02);
  assert.ok(a > 3 && a < 40 && Math.abs(a - z) < 4 && light(120) > 60, `${a} ${z} ${light(120)}`);
  /* All of what he said is there to read, not the end of it, and nothing in it is a hard cut or gone in a moment. */
  const views = OPENING_SCENE.views as Array<{ fade: number; view: { layers?: Array<{ text?: string }> } }>;
  const said = now.film.sections[0].blocks[1].sound.text;
  assert.ok(views.some((v) => v.view.layers?.some((l) => l.text === `“${said}”`)));
  assert.ok(views.slice(1).every((v) => v.fade >= 2) && st.scene.views.every((v, i, a) => (a[i + 1]?.from ?? st.scene.dur) - v.from >= 5));
});

test("the opening's older film gets the whole clip's words and length, and keeps the clip on it; one the person has worked on is left, and a new one opens", async () => {
  const w = await open(), { OPENING_SAMPLE } = await import("../src/sample-scene2.ts");
  const before = { ...OPENING_SAMPLE, by: OPENING_SAMPLE.was!, was: undefined, plan: () => { const p = OPENING_SAMPLE.plan(); p.sections[0].blocks[1].dur = 14; p.sections[0].blocks[1].sound.text = "cheap science fiction."; return p; } };
  const old = await openSampleScene(w.db, "u1", before);
  await addFilmClip(w.db, { projectId: old, ref: { section: "s1", i: 1 }, key: "u/u1/clip.mp4", mime: "video/mp4", durMs: 28000 });
  /* Bringing the clip is what the film asked for: the link pasted, and the length the clip gave its shot. */
  const p0 = (await getFilmPlan(w.db, old))!;
  await pasteLink(w.db, old, p0, { section: "s1", i: 1 }, { url: "https://www.youtube.com/watch?v=abc123def45" });
  await addFilmRule(w.db, old, { kind: "shot", section: "s1", block: 1, secs: 28, text: "As long as its clip." }, p0.acts.length);
  /* And a part added to it since is the person's, whatever is done to it. */
  await addToFilm(w.db, old, "A second part.\n\nIt has a line of its own.");
  await addFilmRule(w.db, old, { kind: "shot", section: "s2", block: 1, secs: 9, device: "kinetic", text: "Told with words that move." }, p0.acts.length);
  const added = (await getFilmPlan(w.db, old))!.sections.slice(1);
  assert.equal(added[0].blocks[1].dur, 9);
  assert.equal(await openSampleScene(w.db, "u1"), old, "the same film");
  assert.deepEqual((await getFilmPlan(w.db, old))!.sections.slice(1), added);
  assert.equal(await openSampleScene(w.db, "u1"), old);
  const now = await filmNow(w.db, old, (await getFilmPlan(w.db, old))!), b = now.film.sections[0].blocks[1];
  assert.deepEqual([b.dur, b.sound.text.startsWith("I’m simply mentioning as a simple fact"), now.clips.length, now.scenes.length, now.rules.length], [28, true, 1, 2, 3]);
  const st = shotsNow(now)[0].stage!;
  assert.ok(st);
  const id2 = await openSampleScene(w.db, "u2", before);
  await editShot(w.db, id2, (await getFilmPlan(w.db, id2))!, { section: "s1", i: 3 }, { line: "My own words." });
  assert.notEqual(await openSampleScene(w.db, "u2"), id2);
  assert.equal((await filmScenes(w.db, id2)).length, 1);
  const id3 = await openSampleScene(w.db, "u3", before);
  await addFilmRule(w.db, id3, { kind: "shot", section: "s1", block: 2, secs: 9, device: "kinetic", text: "Told with words that move." }, p0.acts.length);
  assert.notEqual(await openSampleScene(w.db, "u3"), id3, "a length that came with another way of telling it is their work");
  const id4 = await openSampleScene(w.db, "u4", before);
  await saveFilmScene(w.db, id4, { section: "s1", scene: OPENING_SCENE, pictures: OPENING_PICTURE_AT }, "someone's own");
  await w.db.prepare("UPDATE film_scenes SET created_at = created_at + 9 WHERE made_by = ?").bind("someone's own").run();
  assert.notEqual(await openSampleScene(w.db, "u4"), id4, "so is a scene made over the sample's");
});
