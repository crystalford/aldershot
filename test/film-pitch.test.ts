/**
 * WAYS TO TELL IT, AND THE PULL BACK.
 *
 * In the person's terms: on a scene's page there is a short list of ways to
 * tell it differently, worked out from the scene itself the way the canvas
 * works them out — a line of yours in moving type, a page you brought read
 * on screen, a photo you brought started tight and pulled back. One press
 * tells the shot that way, and one press puts it back. The pull back is
 * also a camera move you can choose on any still: it starts where a punch
 * in ends and finishes on the whole picture.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { aimed, CAMERA_MOVES, MOVES, parseSectionRule, type ComputedSection } from "../src/film-plan.ts";
import { stillMove } from "../src/film-player.ts";
import { AIM_SAYS, AS_PLANNED, isWay, KINETIC_SHORT, picName, pitchesFor, TELL_IT, tellEdit, TO_READ, WAY_NAME } from "../src/film-pitch.ts";
import { addFilmClip, photoOn } from "../src/film-clips.ts";
import { editShot, filmNow, getFilmPlan, MOVE_SAYS, openSampleFilm } from "../src/film-store.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { shotsNow } from "../src/film-player.ts";
import { MOVE_TEXT } from "../src/ui/pages/film-shot.ts";
import { renderScenes } from "../src/ui/pages/film-scenes.ts";
import { sceneView } from "../src/film-scenes.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");

// ── the pull back ────────────────────────────────────────────────────────

test("the pull back starts where a punch in ends, on the point, and finishes on the whole picture", () => {
  const start = stillMove("reveal", 0.25, 0.8, 0, 10);
  const end = stillMove("reveal", 0.25, 0.8, 10, 10);
  const punched = stillMove("punch", 0.25, 0.8, 10, 10);
  assert.deepEqual(start, punched);
  assert.equal(start.k, 1.7);
  assert.ok(end.k === 1 && end.x === 0 && end.y === 0, JSON.stringify(end));
  /* It only ever pulls back, and the point holds its place on the screen the whole way. */
  let was = Infinity;
  for (let t = 0; t <= 10; t += 0.5) {
    const m = stillMove("reveal", 0.25, 0.8, t, 10);
    assert.ok(m.k <= was + 1e-9, `closer at ${t}`);
    was = m.k;
    /* Where the point (0.25, 0.8) is drawn: scaled from the centre, then moved. */
    assert.ok(Math.abs((0.25 - 0.5) * m.k + 0.5 + m.x - 0.25) < 1e-9, `x at ${t}`);
    assert.ok(Math.abs((0.8 - 0.5) * m.k + 0.5 + m.y - 0.8) < 1e-9, `y at ${t}`);
  }
  /* It eases out of the detail and into the whole: slower at both ends than in the middle. */
  const k = (t: number) => stillMove("reveal", 0.5, 0.5, t, 10).k;
  assert.ok(k(0) - k(1) < k(4.5) - k(5.5));
  assert.ok(k(9) - k(10) < k(4.5) - k(5.5));
  assert.equal(k(5), 1.35);
});

test("it is a camera move beside the canvas's seven, aimed at a point, with a name and a sentence", () => {
  assert.deepEqual([...MOVES], ["in", "left", "right", "punch", "still", "parallax", "rack"]);
  assert.deepEqual([...CAMERA_MOVES], [...MOVES, "read", "reveal", "table"]);
  assert.equal(aimed("reveal"), true);
  assert.equal(MOVE_TEXT.reveal, "Pull back from a detail");
  assert.equal(MOVE_SAYS.reveal, "pulls back from a detail");
  const rule = parseSectionRule({ kind: "shot", section: "s1", block: 0, camera: { move: "reveal", focus: { x: 0.2, y: 0.4 } }, text: "t" }, "r1", true, 3);
  assert.deepEqual((rule as { camera?: unknown }).camera, { move: "reveal", focus: { x: 0.2, y: 0.4 } });
  /* The shot page offers it on a generated still and on a photo, and a click on the picture leaves it chosen. */
  const page = src("src", "ui", "pages", "film-shot.ts");
  assert.ok(page.includes('flat ? CAMERA_MOVES.filter((m) => !needsDepth(m)) : CAMERA_MOVES.filter((m) => m !== "read")'));
  assert.ok(page.includes("!(reveal && reveal.checked) && punch) punch.checked = true;"));
});

// ── the pitches ──────────────────────────────────────────────────────────

const blk = (kind: string, what: string, mode: string, text = "", extra: object = {}) => ({ picture: { kind, what, status: "sketch" }, sound: { mode, text, status: "draft" }, dur: 8, startS: 0, endS: 8, ...extra });
const sec = (blocks: unknown[]) => ({ id: "s1", n: 1, title: "t", blocks }) as unknown as ComputedSection;
const none = () => false;

test("the ways are the five that are built, named as the canvas names them", () => {
  assert.deepEqual(WAY_NAME, { kinetic: "Words that move", read: "Read it on screen", reveal: "Archive reveal", ramp: "Speed ramp", montage: "Montage on a beat" });
  const canvas = src("design", "canvas", "Studio.dc.html");
  for (const [id, name] of Object.entries(WAY_NAME)) assert.ok(canvas.includes(`["${id === "reveal" ? "reveal" : id}", "${name}"`), name);
  assert.equal(isWay("read"), true);
  assert.equal(isWay("match"), false);
  assert.equal(isWay("toString"), false);
  /* The canvas's own test for something to read, and its own line for a short line. */
  assert.ok(canvas.includes("/letter|paper|page|book|intertitle|transcript|report/i"));
  assert.equal(TO_READ.source, "letter|paper|page|book|intertitle|transcript|report");
  assert.ok(canvas.includes(".split(/\\s+/).length <= 22 ? 3 : 2"));
  assert.equal(KINETIC_SHORT, 22);
});

test("words that move: the first line of yours that isn't over you on camera; over you when that is all there is; short lines fit better", () => {
  const s = sec([blk("you", "You, at the desk", "vo", "Hello."), blk("archive", "The page", "breathe", "Music"), blk("sketch", "A map", "vo", "It was made of numbers."), blk("sketch", "A chart", "vo", "Later.")]);
  const [p] = pitchesFor(s, none);
  assert.deepEqual(p, { way: "kinetic", name: "Words that move", why: "Say shot 3 in big moving type over a slow push on the picture, a whole sentence at a time, each word brighter as it’s said. It lands a line you want remembered.", i: 2, fit: 3, on: false });
  assert.equal(pitchesFor(sec([blk("you", "You", "vo", "Hello there.")]), none)[0].i, 0);
  const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
  assert.equal(pitchesFor(sec([blk("sketch", "x", "vo", words(22))]), none)[0].fit, 3);
  assert.equal(pitchesFor(sec([blk("sketch", "x", "vo", words(23))]), none)[0].fit, 2);
  /* Somebody else's words, music, or a line with nothing in it: nothing of yours to move. */
  assert.deepEqual(pitchesFor(sec([blk("found", "x", "sync", "His words."), blk("sketch", "y", "breathe", "Music"), blk("sketch", "z", "vo", "  ")]), none), []);
  /* Already told that way: said so. */
  assert.equal(pitchesFor(sec([blk("sketch", "x", "vo", "A line.", { device: "kinetic" })]), none)[0].on, true);
});

test("read it on screen: a photo you brought of something to read; never a sketch of one, which a press could not read", () => {
  const blocks = [blk("archive", "Kepler’s letter — the page itself", "vo", "He wrote it down."), blk("archive", "The crater", "breathe")];
  const read = pitchesFor(sec(blocks), (i) => i === 0).find((p) => p.way === "read");
  assert.deepEqual(read, { way: "read", name: "Read it on screen", why: "Show “Kepler’s letter” itself and light the words as they’re said, so the viewer reads the source, not a summary of it.", i: 0, fit: 4, on: false });
  assert.ok(!pitchesFor(sec(blocks), none).some((p) => p.way === "read"));
  /* A photo of something that isn't to be read is not pitched for reading. */
  assert.ok(!pitchesFor(sec(blocks), (i) => i === 1).some((p) => p.way === "read"));
  assert.equal(pitchesFor(sec([blk("archive", "The report", "breathe", "", { camera: { move: "read" } })]), () => true).find((p) => p.way === "read")!.on, true);
  assert.equal(picName("Kepler’s letter — the page itself"), "Kepler’s letter");
  assert.equal(picName("The crater"), "The crater");
});

test("archive reveal: a photo you brought, and not the one being read when there is another", () => {
  const blocks = [blk("archive", "The front page", "breathe"), blk("archive", "The stretched Moon — February 1966", "breathe")];
  const both = pitchesFor(sec(blocks), () => true);
  assert.deepEqual(both.map((p) => [p.way, p.i, p.fit]), [["read", 0, 4], ["reveal", 1, 3]]);
  assert.equal(both[1].why, "Start on “The stretched Moon” so tight it’s a detail, and pull back until the whole thing is seen.");
  /* Only the one photo, and it is something to read: offered both ways, reading first. */
  assert.deepEqual(pitchesFor(sec(blocks), (i) => i === 0).map((p) => [p.way, p.i, p.fit]), [["read", 0, 4], ["reveal", 0, 2]]);
  /* Once it is being read, the pull back isn't offered against it: a shot has one camera. */
  const reading = [blk("archive", "The front page", "breathe", "", { camera: { move: "read" } })];
  assert.deepEqual(pitchesFor(sec(reading), () => true).map((p) => [p.way, p.on]), [["read", true]]);
  /* No photo, no camera way. */
  assert.deepEqual(pitchesFor(sec(blocks), none), []);
  assert.equal(pitchesFor(sec([blk("archive", "The Moon", "breathe", "", { camera: { move: "reveal", focus: { x: 0.1, y: 0.1 } } })]), () => true)[0].on, true);
});

test("best fit first even when found the other way round: a long line of yours comes after a photo to pull back from", () => {
  const long = Array.from({ length: 30 }, () => "word").join(" ");
  /* Found in the order read, kinetic, reveal; a long line fits 2 and the pull back 3. */
  assert.deepEqual(pitchesFor(sec([blk("archive", "The Moon", "vo", long)]), () => true).map((p) => [p.way, p.fit]), [["reveal", 3], ["kinetic", 2]]);
});

test("best fit first, and equal fits in a fixed order", () => {
  const s = sec([blk("archive", "The Moon", "vo", "A short line."), blk("archive", "The page", "breathe")]);
  assert.deepEqual(pitchesFor(s, () => true).map((p) => [p.way, p.fit]), [["read", 4], ["kinetic", 3], ["reveal", 3]]);
});

test("taking a way, or going back, asks the shot's own save for exactly that", () => {
  assert.deepEqual(tellEdit("kinetic", true), { device: "kinetic" });
  assert.deepEqual(tellEdit("kinetic", false), { device: "held" });
  assert.deepEqual(tellEdit("reveal", true), { move: "reveal", still: true });
  assert.deepEqual(tellEdit("reveal", true, { x: 0.2, y: 0.7 }), { move: "reveal", still: true, focus: { x: 0.2, y: 0.7 } });
  assert.deepEqual(tellEdit("read", true), { move: "read", still: true });
  assert.deepEqual(tellEdit("read", false, { x: 0.2, y: 0.7 }), { move: "in", still: true });
});

// ── for real, on the sample film ─────────────────────────────────────────

test("ACCEPTANCE: on the sample film a photo on a shot is pitched the pull back; taking it moves the shot's camera, and As planned puts it back", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = async () => (await getFilmPlan(db, id))!;
  const now = async () => filmNow(db, id, await plan());
  const film = (await now()).film;
  const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i } })));
  const found = all.find((x) => x.b.picture.kind === "you" && pictureNeed(x.b) === "empty");
  assert.ok(found);
  const ref = found.ref;
  const scene = async () => { const n = await now(); const s = n.film.sections.find((x) => x.id === ref.section)!; return { n, s, ways: pitchesFor(s, photoOn(n.clips, s)) }; };
  /* Before the photo: no camera way for that shot. */
  assert.ok(!(await scene()).ways.some((p) => p.way === "reveal" && p.i === ref.i));
  await addFilmClip(db, { projectId: id, ref, key: "u/u1/films/f/clips/desk.jpg", mime: "image/jpeg", durMs: null }, Date.now());
  const a = await scene();
  const pitch = a.ways.find((p) => p.way === "reveal")!;
  assert.deepEqual([pitch.i, pitch.on], [ref.i, false]);
  assert.equal(await editShot(db, id, await plan(), ref, tellEdit("reveal", true, a.s.blocks[ref.i].camera?.focus)), 1);
  const b = await scene();
  assert.equal(b.ways.find((p) => p.way === "reveal")!.on, true);
  const sh = shotsNow(b.n).find((x) => x.section === ref.section && x.shot === ref.i + 1)!;
  assert.deepEqual(sh.camera, { move: "reveal", x: 0.5, y: 0.5 });
  /* The rule says what it did, in the film's own words. */
  assert.match(b.n.rules.at(-1)!.text ?? "", /: the camera pulls back from a detail\.$/);
  /* Taking it twice writes nothing. */
  assert.equal(await editShot(db, id, await plan(), ref, tellEdit("reveal", true)), 0);
  assert.equal(await editShot(db, id, await plan(), ref, tellEdit("reveal", false, undefined, undefined, "table")), 1);
  const c = await scene();
  assert.equal(c.ways.find((p) => p.way === "reveal")!.on, false);
  assert.equal(shotsNow(c.n).find((x) => x.section === ref.section && x.shot === ref.i + 1)!.camera?.move, "table");
  /* And words that move, on a line of the sample's: on, then held again. */
  const k = c.ways.find((p) => p.way === "kinetic");
  if (k) {
    const kr = { section: ref.section, i: k.i };
    assert.equal(await editShot(db, id, await plan(), kr, tellEdit("kinetic", true)), 1);
    assert.equal((await scene()).ways.find((p) => p.way === "kinetic")!.on, true);
    assert.equal(await editShot(db, id, await plan(), kr, tellEdit("kinetic", false)), 1);
    assert.equal((await scene()).ways.find((p) => p.way === "kinetic")!.on, false);
  }
});

test("photoOn: the newest file on the shot is an image, and the shot is of a kind a file of yours fills", () => {
  const s = { id: "s1", blocks: [{ picture: { kind: "archive" } }, { picture: { kind: "sketch" } }, { picture: { kind: "you" } }] };
  const clip = (i: number, mime: string) => ({ ref: { section: "s1", i }, mime }) as never;
  const on = photoOn([clip(0, "image/jpeg"), clip(1, "image/png"), clip(2, "image/png"), clip(2, "video/mp4")], s);
  assert.deepEqual([on(0), on(1), on(2), on(3)], [true, false, false, false]);
  assert.equal(photoOn([clip(0, "image/jpeg")], { ...s, id: "s2" })(0), false);
});

// ── on the page ──────────────────────────────────────────────────────────

test("on the scene's page: each way with its shot, its reason and one press; a way taken says so, with the way back and where to aim it", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const n = await filmNow(db, id, (await getFilmPlan(db, id))!);
  const v = sceneView(n.film, n.film.sections[0].id, { touched: new Set(), watched: new Set(), busy: new Set(), unbacked: new Set(), facts: false, gen: null })!;
  const ways = [
    { way: "read" as const, name: "Read it on screen", why: "Show “The letter” itself.", i: 1, fit: 4, on: true },
    { way: "kinetic" as const, name: "Words that move", why: "Say shot 1 in big moving type.", i: 0, fit: 3, on: false },
  ];
  const html = renderScenes({ projectId: "p1", title: "t", v, ways });
  const sid = v.scene.id;
  assert.match(html, /<div id="ways"[\s\S]*Ways to tell it<\/div>/);
  const [, read, kin] = html.split("data-way=");
  assert.match(read, /^"read" data-on /);
  assert.match(read, new RegExp(`Read it on screen</span><a data-content href="/p/p1/film/shot\\?at=${sid}%3A1"[^>]*>Shot 2</a><span[^>]*>Told this way</span>`));
  assert.match(read, new RegExp(`<a data-aim href="/p/p1/film/shot\\?at=${sid}%3A1#camera"[^>]*>Click the passage on the shot’s page to light it\\.</a>`));
  assert.match(read, new RegExp(`<form method="post" action="/p/p1/film/tell"[^>]*><input type="hidden" name="at" value="${sid}:1"><input type="hidden" name="way" value="read"><input type="hidden" name="on" value="0">\\s*<button type="submit"[^>]*>As planned</button>`));
  /* A camera way not yet taken has nothing to aim. */
  assert.doesNotMatch(renderScenes({ projectId: "p1", title: "t", v, ways: [{ ...ways[0], on: false }] }), /data-aim/);
  assert.match(kin, /^"kinetic" style/);
  assert.doesNotMatch(kin, /Told this way|data-aim/);
  assert.match(kin, new RegExp(`name="at" value="${sid}:0"><input type="hidden" name="way" value="kinetic"><input type="hidden" name="on" value="1">\\s*<button type="submit"[^>]*>Tell it this way</button>`));
  assert.match(kin, /Say shot 1 in big moving type\./);
  assert.deepEqual([TELL_IT, AS_PLANNED], ["Tell it this way", "As planned"]);
  assert.equal(AIM_SAYS.reveal, "Click the detail it starts on, on the shot’s page.");
  /* Words that move, taken, has nothing to aim. */
  assert.doesNotMatch(renderScenes({ projectId: "p1", title: "t", v, ways: [{ ...ways[1], on: true }] }), /data-aim/);
  /* A scene with nothing to pitch has no such block. */
  assert.doesNotMatch(renderScenes({ projectId: "p1", title: "t", v, ways: [] }), /id="ways"/);
  assert.doesNotMatch(renderScenes({ projectId: "p1", title: "t", v }), /id="ways"/);
});

test("the route takes only a way this scene is offered now, on the shot it is offered for; and the scene's page works the ways out from the film", () => {
  const index = src("src", "index.ts");
  const route = index.slice(index.indexOf('app.post("/p/:id/film/tell"'), index.indexOf('app.post("/p/:id/film/doubt"'));
  assert.match(route, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\n  if \(!project\) return c\.notFound\(\);/);
  assert.ok(route.includes("const pitch = sec && isWay(way) ? pitchesFor(sec, photoOn(now.clips, sec)).find((p) => p.way === way && p.i === ref.i) : undefined;\n  if (!pitch) return c.redirect(back, 303);"));
  /* Only a change is written: pressing a stale page twice does nothing the second time. */
  assert.ok(route.includes("if (on !== pitch.on) {\n    await editShot(c.env.DB, project.id, plan, ref, tellEdit(pitch.way, on, sec!.blocks[ref.i].camera?.focus, sec!.blocks[ref.i], now.wide.photos && photoOn(now.clips, sec!)(ref.i) ? \"table\" : \"in\"));"));
  assert.ok(route.includes("/film/scenes?scene=${encodeURIComponent(ref.section)}#ways"));
  assert.ok(index.includes("ways: ((sec) => (sec ? pitchesFor(sec, photoOn(now.clips, sec)) : []))(now.film.sections.find((x) => x.id === v.scene.id)),"));
});
