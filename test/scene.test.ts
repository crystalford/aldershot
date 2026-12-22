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
import { linesOf, SCENE_FACES, SPEAK_IN, withScenes } from "../src/film-staged.ts";
import { SAMPLE_PICTURE_AT, SAMPLE_SCENE, sampleScenePlan } from "../src/sample-scene.ts";
import { filmFrom, filmNow, filmScenes, getFilmPlan, openSampleScene, saveFilmScene } from "../src/film-store.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan, pictureUri } from "../src/film-render.ts";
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

// ── in a film ──────────────────────────────────────────────────────────

const open = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleScene(db, "u1");
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  return { db, id, now };
};

test("ACCEPTANCE: the McLuhan section opens as a film told as one scene, once a person, every cue finding its word and every picture there", async () => {
  const w = await open();
  assert.equal(await openSampleScene(w.db, "u1"), w.id);
  assert.ok((await w.now()).film.sections[0].blocks.every((b) => pictureNeed(b) === "done"), "nothing on the page asks for its shots to be made");
  assert.notEqual(await openSampleScene(w.db, "u2"), w.id);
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
  assert.doesNotMatch(film, /still a sketch/);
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

test("the picture's box always has a right edge: with none it is no width, and the whole preview is blank", () => {
  assert.match(playerScript(), /el\.pic\.style\.right = ins && ins\.layout === "side" \? "50%" : "0";/);
});
