/**
 * MONTAGE ON A BEAT.
 *
 * In the person's terms: put several pictures on a shot (their own photos,
 * or stills from NASA's library) and the shot's page shows them in order
 * and offers "Montage on a beat". Taken, the shot cuts through them, each
 * on screen for the same time, in the film and in its file. Two boxes make
 * each cut arrive torn, or count down to zero on the last. Each picture
 * keeps its own credit. "Ways to tell it" offers it on a scene whose shot
 * has more than one picture. Held again, it shows the newest as before.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { BEEP_HZ, BEEP_LEVEL, BEEP_LIT_S, BEEP_S, MONTAGE_BEEPS, montageCuts, CUT_LEAST_S, MONTAGE_COUNT, MONTAGE_GLITCH, MONTAGE_LEAST, MONTAGE_LOOK, MONTAGE_MOST, montageAt, montageMarks, montageOf, stillsSay, TORN_S, type MontageShot } from "../src/film-montage.ts";
import { applyShotRules, parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { addFilmClip, dropFilmClip, filmClips, moveStill, photoOn, piecesOn, stillsOn } from "../src/film-clips.ts";
import { createFilmFromScript, editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, sampleFilmPlan } from "../src/film-store.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan, frameParts, montageShot, pushSource, shotFrame } from "../src/film-render.ts";
import { isWay, pitchesFor, tellEdit, WAY_NAME } from "../src/film-pitch.ts";
import { filmPackage } from "../src/film-export.ts";
import { DEVICE_TEXT, renderShot } from "../src/ui/pages/film-shot.ts";
import { NASA_TERMS, nasaPage, stockEdit, stockRow } from "../src/stock-nasa.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const rects = (s: string) => (s.match(/<rect x="-?[\d.]+" y="[\d.]+" width="960"/g) ?? []).length;
const shot = (m: Partial<MontageShot> = {}): MontageShot => ({ dur: 8, cuts: [{ image: "/media/a.jpg", credit: "Credit: NASA" }, { image: "/media/b.jpg", credit: null }, { image: "/media/c.jpg", credit: "Credit: NASA/JPL" }, { image: "/media/d.jpg", credit: null }], ...MONTAGE_LOOK, ...m });
const pic = (n: string) => ({ id: n, title: `Picture ${n}`, year: "2017", credit: n === "B" ? "NASA/JPL-Caltech" : "NASA", thumb: "", page: nasaPage(n) });
/* A script film whose first shot has been given `n` stock stills, oldest first: A, B, C… */
async function withStills(n: number, script = "Voyager left in the seventies.\n\nIt is still going.") {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "Voyager", script });
  let p = (await getFilmPlan(db, id))!;
  const ref = { section: p.sections[0].id, i: 0 };
  await editShot(db, id, p, ref, stockEdit(pic("A")), 1000);
  for (let k = 0; k < n; k++) await addFilmClip(db, { projectId: id, ref, key: `u/u1/films/f/clips/${"ABCDEFGHIJKL"[k]}.jpg`, mime: "image/jpeg", durMs: null, stock: stockRow(pic("ABCDEFGHIJKL"[k])) }, 2000 + k);
  const plan = async () => (await getFilmPlan(db, id))!;
  const now = async () => filmNow(db, id, await plan());
  return { raw, db, id, ref, plan, now };
}
const first = async (w: Awaited<ReturnType<typeof withStills>>, wide: object = {}) => {
  const n = await w.now();
  return { n, list: shotsNow({ ...n, wide: { ...n.wide, ...wide } }) };
};

// ── the beat and the marks ───────────────────────────────────────────────

test("each picture is on for an equal share of the shot, in order, and the last holds to the end", () => {
  assert.deepEqual(montageAt(0, 8, 4), { i: 0, local: 0, each: 2 });
  assert.deepEqual(montageAt(1.99, 8, 4).i, 0);
  assert.deepEqual([montageAt(2, 8, 4).i, montageAt(2, 8, 4).local], [1, 0]);
  assert.deepEqual([montageAt(7.5, 8, 4).i, montageAt(7.5, 8, 4).local], [3, 1.5]);
  assert.equal(montageAt(99, 8, 4).i, 3);
  assert.equal(montageAt(-1, 8, 4).i, 0);
  const on = (lt: number, m: Partial<MontageShot> = {}) => /href="([^"]+)"/.exec(montageMarks(shot(m), lt))![1];
  assert.deepEqual([0, 1.9, 2, 4.1, 6, 7.99, 50].map((lt) => on(lt)), ["/media/a.jpg", "/media/a.jpg", "/media/b.jpg", "/media/c.jpg", "/media/d.jpg", "/media/d.jpg", "/media/d.jpg"]);
  /* The picture fills the frame, over the frame's dark; and its own credit is on while it is. */
  const a = montageMarks(shot(), 1), b = montageMarks(shot(), 3);
  assert.ok(a.startsWith(`<rect width="960" height="540" fill="${MONTAGE_LOOK.back}"/><image href="/media/a.jpg" x="0.0" y="0" width="960" height="540" preserveAspectRatio="xMidYMid slice"/>`));
  assert.ok(a.includes(">Credit: NASA<") && !b.includes("Credit:") && !b.includes("<text") && montageMarks(shot(), 5).includes(">Credit: NASA/JPL<"));
  /* Within a cut nothing changes, so a page can leave the picture alone between cuts. */
  assert.equal(montageMarks(shot(), 0.4), montageMarks(shot(), 1.7));
  assert.notEqual(montageMarks(shot(), 1.7), montageMarks(shot(), 2.1));
  /* Words can't break out of the picture; no pictures draws the dark and nothing else. */
  assert.ok(montageMarks(shot({ cuts: [{ image: 'x"><script>', credit: "A & <B>" }] }), 0).includes('href="x&quot;&gt;&lt;script&gt;"') && montageMarks(shot({ cuts: [{ image: "x", credit: "A & <B>" }] }), 0).includes(">A &amp; &lt;B&gt;<"));
  assert.equal(montageMarks(shot({ cuts: [] }), 1), `<rect width="960" height="540" fill="${MONTAGE_LOOK.back}"/>`);
  /* It names nothing outside itself: its source runs alone. */
  const alone = new Function("__name", "return (" + montageMarks.toString() + ")")((f: unknown) => f) as typeof montageMarks;
  for (const lt of [0, 0.1, 2.05, 7]) assert.equal(alone(shot({ glitch: true, count: true }), lt), montageMarks(shot({ glitch: true, count: true }), lt));
});

test("the canvas's glitch and countdown, on the cuts: torn for the first 0.28 seconds in its red and blue, and a number a cut down to zero", () => {
  const canvas = src("design", "canvas", "Home.dc.html");
  assert.ok(canvas.includes('["montage", "Montage on a beat", "Many short cuts — one to two seconds each — on a rhythm, sources found by Scout.", true]'));
  assert.ok(canvas.includes("torn = beat.glitch && at.local < 0.28;") && canvas.includes('fill: k % 2 ? "rgba(239,91,79,0.35)" : "rgba(111,140,255,0.35)"') && canvas.includes("for (let k = 0; k < 7; k++)"));
  assert.equal(TORN_S, 0.28);
  const bars = rects;
  const g = (lt: number) => montageMarks(shot({ glitch: true }), lt);
  /* Torn as each cut arrives, settled after; never without the flag. */
  assert.deepEqual([0, 0.2, 0.27, 0.28, 1, 2, 2.27, 2.3, 6.1, 6.4].map((lt) => bars(g(lt))), [7, 7, 7, 0, 0, 7, 7, 0, 7, 0]);
  assert.equal(bars(montageMarks(shot(), 0.1)), 0);
  assert.ok(g(0.1).includes(`fill="${MONTAGE_LOOK.tornA}"`) && g(0.1).includes(`fill="${MONTAGE_LOOK.tornB}"`));
  assert.deepEqual([MONTAGE_LOOK.tornA, MONTAGE_LOOK.tornB], ["rgba(239,91,79,0.35)", "rgba(111,140,255,0.35)"]);
  /* The picture is shaken sideways while it is torn, by no more than fifteen either way, and sits still after. */
  const dx = (s: string) => Number(/<image href="[^"]+" x="(-?[\d.]+)"/.exec(s)![1]);
  assert.ok(Math.abs(dx(g(0.1))) <= 15 && dx(g(0.1)) !== 0);
  assert.equal(dx(g(1)), 0);
  /* The same moment tears the same way. */
  assert.equal(g(0.13), g(0.13));
  /* Counting down: one number a cut, the last on zero. */
  const num = (lt: number) => />(\d+)<\/text>/.exec(montageMarks(shot({ count: true }), lt))?.[1];
  assert.deepEqual([0, 1.9, 2, 4, 6, 7.9].map(num), ["3", "3", "2", "1", "0", "0"]);
  assert.equal(num(1), "3");
  assert.ok(montageMarks(shot({ count: true }), 1).includes('font-size="150" font-weight="700"'));
  assert.doesNotMatch(montageMarks(shot(), 1), /font-size="150"/);
  /* Read over any picture: the number has a dark copies just behind it on every side, and a credit sits on a dark plate as wide as its words. */
  const counted = montageMarks(shot({ count: true }), 1);
  for (const at of ['x="876" y="496"', 'x="884" y="496"', 'x="876" y="504"', 'x="884" y="504"']) assert.ok(counted.indexOf(`${at} fill="${MONTAGE_LOOK.shade}">3<`) > 0 && counted.indexOf(at) < counted.indexOf(`x="880" y="500" fill="${MONTAGE_LOOK.ink}"`), at);
  assert.ok(montageMarks(shot(), 1).includes(`<rect x="24" y="488" width="${Math.round("Credit: NASA".length * 8.6) + 24}" height="32" rx="6" fill="${MONTAGE_LOOK.shade}"/><text x="36" y="510"`));
  assert.ok(!montageMarks(shot(), 3).includes('rx="6"'), "no credit, no plate");
});

// ── the rule ─────────────────────────────────────────────────────────────

test("a montage is a shot rule, closed: only a montage says torn or counting, each as true; held puts it back", () => {
  const plan = sampleFilmPlan();
  const rule = (at: number, body: Partial<SectionRule>): SectionRule => ({ id: `r${at}`, on: true, kind: "shot", section: "s15", block: 0, at, ...body });
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s15", block: 0, device: "montage" }, "r", true, 3).montage, {});
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s15", block: 0, device: "montage", montage: { glitch: true, count: true } }, "r", true, 3).montage, { glitch: true, count: true });
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s15", block: 0, device: "montage", montage: { count: true } }, "r", true, 3).montage, { count: true });
  for (const bad of [
    { device: "montage", montage: { glitch: false } },
    { device: "montage", montage: { glitch: "yes" } },
    { device: "montage", montage: { beeps: 1 } },
    { device: "montage", montage: { beep: true } },
    { device: "montage", montage: [] },
    { device: "montage", montage: "glitch" },
    { device: "held", montage: {} },
    { device: "kinetic", montage: { glitch: true } },
    { montage: { glitch: true } },
  ]) assert.throws(() => parseSectionRule({ kind: "shot", section: "s15", block: 0, ...bad }, "r", true, 3), PlanShapeError, JSON.stringify(bad));
  assert.deepEqual([montageOf(undefined), montageOf(null), montageOf({ count: true })], [{}, null, { count: true }]);
  const b = (rules: SectionRule[]) => applyShotRules(plan, rules).sections.find((s) => s.id === "s15")!.blocks[0];
  assert.deepEqual([b([rule(1, { device: "montage", montage: { glitch: true } })]).device, b([rule(1, { device: "montage", montage: { glitch: true } })]).montage], ["montage", { glitch: true }]);
  assert.deepEqual(b([rule(1, { device: "montage" })]).montage, {});
  for (const device of ["held", "kinetic"] as const) {
    const back = b([rule(1, { device: "montage", montage: { count: true } }), rule(2, { device })]);
    assert.deepEqual([back.device, back.montage], [device === "kinetic" ? "kinetic" : undefined, undefined]);
  }
  /* A ramp takes its place and a montage takes a ramp's, each leaving nothing of the other. */
  const swapped = b([rule(1, { device: "ramp", ramp: { span: 3600 } }), rule(2, { device: "montage" })]);
  assert.deepEqual([swapped.device, swapped.ramp, swapped.montage], ["montage", undefined, {}]);
  /* It needs no line: it stays when the line is swapped for music. */
  assert.equal(b([rule(1, { device: "montage" }), rule(2, { hear: "music" })]).device, "montage");
});

test("saving a shot writes the montage as a rule when the shot has the pictures for one; only a change is written; a short shot is given the room", async () => {
  const one = await withStills(1);
  assert.equal(await editShot(one.db, one.id, await one.plan(), one.ref, { device: "montage" }, 5000), 0, "one picture is not a montage");
  const w = await withStills(4);
  let p = await w.plan();
  const was = p.sections[0].blocks[0].dur;
  assert.ok(was < 4 * CUT_LEAST_S, "the shot starts too short for four pictures");
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage" }, 5000), 1);
  p = await w.plan();
  const b = () => p.sections[0].blocks[0];
  assert.deepEqual([b().device, b().montage, b().dur], ["montage", {}, Math.ceil(4 * CUT_LEAST_S)]);
  let rules = await getFilmRules(w.db, w.id, p.acts.length);
  assert.match(rules[rules.length - 1].text!, /^“.+”, shot 1: a montage of its 4 pictures, and 6 seconds to cut through them in\.$/);
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage", montage: {} }, 6000), 0, "unchanged");
  /* The two boxes are a change, and are said; the length isn't stretched again. */
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage", montage: { glitch: true, count: true } }, 7000), 1);
  p = await w.plan();
  assert.deepEqual([b().montage, b().dur], [{ glitch: true, count: true }, 6]);
  rules = await getFilmRules(w.db, w.id, p.acts.length);
  assert.match(rules[rules.length - 1].text!, /a montage of its 4 pictures, each cut arriving torn, counting down\.$/);
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage", montage: { glitch: true } }, 8000), 1, "a box unticked is a change");
  p = await w.plan();
  assert.deepEqual(b().montage, { glitch: true });
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage", montage: {} }, 8100), 1, "and so is the other");
  p = await w.plan();
  assert.deepEqual(b().montage, {});
  /* Made shorter by hand afterwards, it isn't stretched again by a change to its boxes. */
  assert.equal(await editShot(w.db, w.id, p, w.ref, { secs: 3, secsWas: 6 }, 8200), 1);
  p = await w.plan();
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage", montage: { count: true } }, 8300), 1);
  p = await w.plan();
  assert.equal(b().dur, 3);
  /* Held puts it back. */
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "held" }, 9000), 1);
  p = await w.plan();
  assert.deepEqual([b().device, b().montage], [undefined, undefined]);
  /* A length typed with it is the person's. */
  const typed = await withStills(4);
  assert.equal(await editShot(typed.db, typed.id, await typed.plan(), typed.ref, { device: "montage", secs: 12, secsWas: was }, 5000), 2);
  assert.equal((await typed.plan()).sections[0].blocks[0].dur, 12);
  assert.ok((await getFilmRules(typed.db, typed.id, 3)).every((r) => !/seconds to cut through/.test(r.text ?? "")));
  /* When the newest file on the shot is a video, the video is one of the cuts (since 18 Dec; before, there was no montage to take). */
  const video = await withStills(3);
  await addFilmClip(video.db, { projectId: video.id, ref: video.ref, key: "u/u1/v.mp4", mime: "video/mp4", durMs: 9000 }, 9000);
  assert.equal(await editShot(video.db, video.id, await video.plan(), video.ref, { device: "montage" }, 9500), 1);
  assert.equal((await video.plan()).sections[0].blocks[0].dur, Math.ceil(4 * CUT_LEAST_S), "four cuts' room, the video among them");
});

// ── the pictures on a shot ───────────────────────────────────────────────

test("a shot's stills are every photo on it, oldest first, the newest eight; and one can be taken off without the others", async () => {
  const w = await withStills(10);
  await addFilmClip(w.db, { projectId: w.id, ref: { section: w.ref.section, i: 1 }, key: "u/u1/other.jpg", mime: "image/jpeg", durMs: null }, 100);
  let clips = await filmClips(w.db, w.id);
  assert.deepEqual(stillsOn(clips, w.ref).map((c) => c.key.slice(-5, -4)), ["C", "D", "E", "F", "G", "H", "I", "J"]);
  assert.equal(MONTAGE_MOST, 8);
  assert.equal(stillsOn(clips, w.ref, 3).length, 3);
  assert.deepEqual([stillsOn(clips, w.ref, 20).length, stillsOn(clips, { section: w.ref.section, i: 1 }).map((c) => c.key)], [10, ["u/u1/other.jpg"]], "each shot's own");
  const d = stillsOn(clips, w.ref)[1];
  assert.equal(await dropFilmClip(w.db, w.id, w.ref, d.id), true);
  assert.equal(await dropFilmClip(w.db, w.id, w.ref, d.id), false, "it is off already");
  assert.equal(await dropFilmClip(w.db, w.id, { section: w.ref.section, i: 1 }, stillsOn(clips, w.ref)[0].id), false, "a row of another shot's isn't taken off through this one");
  clips = await filmClips(w.db, w.id);
  assert.deepEqual(stillsOn(clips, w.ref).map((c) => c.key.slice(-5, -4)), ["B", "C", "E", "F", "G", "H", "I", "J"]);
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM film_clips WHERE off = 1").get() as { n: number }).n, 1, "kept, marked off");
});

test("a still moves a place earlier or later among the shot's stills, and nothing else on the shot moves", async () => {
  const w = await withStills(4);
  const keys = async () => stillsOn(await filmClips(w.db, w.id), w.ref).map((c) => c.key.slice(-5, -4)).join("");
  const id = async (k: string) => stillsOn(await filmClips(w.db, w.id), w.ref).find((c) => c.key.endsWith(`${k}.jpg`))!.id;
  /* A video put on between them, and a still on another shot: neither is touched. */
  await addFilmClip(w.db, { projectId: w.id, ref: { section: w.ref.section, i: 1 }, key: "u/u1/other.jpg", mime: "image/jpeg", durMs: null }, 2001);
  const others = () => JSON.stringify(w.raw.prepare("SELECT id, created_at FROM film_clips WHERE r2_key = 'u/u1/other.jpg'").all());
  const before = others();
  assert.equal(await keys(), "ABCD");
  assert.equal(await moveStill(w.db, w.id, w.ref, await id("C"), "earlier"), true);
  assert.equal(await keys(), "ACBD");
  assert.equal(await moveStill(w.db, w.id, w.ref, await id("C"), "earlier"), true);
  assert.equal(await keys(), "CABD");
  assert.equal(await moveStill(w.db, w.id, w.ref, await id("C"), "earlier"), false, "the first can't go earlier");
  assert.equal(await moveStill(w.db, w.id, w.ref, await id("D"), "later"), false, "nor the last later");
  assert.equal(await moveStill(w.db, w.id, w.ref, await id("A"), "later"), true);
  assert.equal(await keys(), "CBAD");
  assert.equal(await moveStill(w.db, w.id, w.ref, "nope", "later"), false);
  assert.equal(await moveStill(w.db, w.id, { section: w.ref.section, i: 1 }, await id("A"), "later"), false, "not through another shot");
  assert.equal(await keys(), "CBAD");
  assert.equal(others(), before);
  /* The times they were put on are the same four, handed round. */
  assert.deepEqual((w.raw.prepare("SELECT created_at FROM film_clips WHERE r2_key LIKE '%clips/_.jpg' ORDER BY created_at").all() as Array<{ created_at: number }>).map((r) => r.created_at), [2000, 2001, 2002, 2003]);
  /* The last is what the shot holds on, and what a montage ends on. */
  await moveStill(w.db, w.id, w.ref, await id("D"), "earlier");
  assert.equal(await keys(), "CBDA");
  assert.equal(shotsNow(await w.now())[0].image, "/media/u/u1/films/f/clips/A.jpg");
  /* Stills put on in the same millisecond still move. */
  const tie = await withStills(0);
  for (const k of ["X", "Y", "Z"]) await addFilmClip(tie.db, { projectId: tie.id, ref: tie.ref, key: `u/u1/films/f/clips/${k}.jpg`, mime: "image/jpeg", durMs: null }, 5000);
  const tk = async () => stillsOn(await filmClips(tie.db, tie.id), tie.ref).map((c) => c.key.slice(-5, -4)).join("");
  const first = await tk();
  const mid = stillsOn(await filmClips(tie.db, tie.id), tie.ref)[1];
  assert.equal(await moveStill(tie.db, tie.id, tie.ref, mid.id, "earlier"), true);
  assert.equal(await tk(), first[1] + first[0] + first[2]);
  /* The page: each picture has the ways it can go, and only those; the route takes a row and a way. */
  const n = await w.now();
  const html = renderShot({ projectId: w.id, film: n.film, section: n.film.sections[0], i: 0, drawings: [], edited: true, oldTake: false, clip: stillsOn(n.clips, w.ref).slice(-1)[0], stills: stillsOn(n.clips, w.ref) });
  const ways = [...html.matchAll(/formaction="\/p\/[^"]+\/film\/shot\/clip\/move" name="to" value="(earlier|later)" aria-label="Move picture (\d) /g)].map((m) => `${m[2]}${m[1][0]}`);
  assert.deepEqual(ways, ["1l", "2e", "2l", "3e", "3l", "4e"]);
  const index = src("src", "index.ts");
  assert.ok(index.includes('if (typeof f.clip === "string" && (f.to === "earlier" || f.to === "later")) await moveStill(c.env.DB, project.id, ref, f.clip, f.to);'));
});

// ── the player and the file ──────────────────────────────────────────────

test("in the player the shot cuts through its pictures oldest first, each with its own credit; held, it is the newest as before", async () => {
  const w = await withStills(3);
  let { list } = await first(w);
  assert.equal(list[0].montage, undefined);
  assert.equal(list[0].image, "/media/u/u1/films/f/clips/C.jpg", "held: the newest");
  await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage", montage: { count: true } }, 5000);
  ({ list } = await first(w));
  const sh = list[0];
  assert.deepEqual(sh.montage!.cuts.map((c) => [c.image, c.credit]), [["/media/u/u1/films/f/clips/A.jpg", "Credit: NASA"], ["/media/u/u1/films/f/clips/B.jpg", "Credit: NASA/JPL-Caltech"], ["/media/u/u1/films/f/clips/C.jpg", "Credit: NASA"]]);
  assert.deepEqual([sh.montage!.count, sh.montage!.glitch], [true, undefined]);
  assert.deepEqual(sh.montage!.cuts[1].stock, { credit: "NASA/JPL-Caltech", url: nasaPage("B"), licence: NASA_TERMS });
  /* The shot has no one credit on the frame: each cut draws its own. It is credited to all of them where credits are listed. */
  assert.deepEqual([sh.credit, sh.by, sh.look, sh.camera], [null, "Credit: NASA, NASA/JPL-Caltech", "picture", { move: "still", x: 0.5, y: 0.5 }]);
  /* With credits off the picture, no cut shows one, and both are in the roll at the end. */
  const quiet = (await first(w, { credits: false })).list;
  assert.ok(quiet[0].montage!.cuts.every((c) => c.credit === null));
  assert.deepEqual(quiet[quiet.length - 1].roll, ["Credit: NASA", "Credit: NASA/JPL-Caltech"]);
  assert.ok((await first(w)).list.every((x) => x.look !== "credits"), "on the picture, so nothing is left to roll");
  /* Down to one picture, it is held on it again, whatever the rule says. */
  const clips = await filmClips(w.db, w.id);
  for (const c of stillsOn(clips, w.ref).slice(0, 2)) await dropFilmClip(w.db, w.id, w.ref, c.id);
  ({ list } = await first(w));
  assert.deepEqual([list[0].montage, list[0].image, list[0].credit], [undefined, "/media/u/u1/films/f/clips/C.jpg", "Credit: NASA"]);
  assert.equal(MONTAGE_LEAST, 2);
});

test("the file draws it with the player's function, every picture read for it; and the package credits each picture", async () => {
  const w = await withStills(3);
  await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage", montage: { glitch: true } }, 5000);
  const { n, list } = await first(w);
  const sh = list[0];
  const pictures = Object.fromEntries(sh.montage!.cuts.map((c, k) => [c.image, `data:image/jpeg;base64,PIC${k}`]));
  const out = filmRenderPlan(list, pictures);
  const cut = out.cuts[0];
  assert.equal(cut.push!.move, "montage");
  assert.deepEqual(cut.push!.cuts, [{ image: "data:image/jpeg;base64,PIC0", credit: "Credit: NASA" }, { image: "data:image/jpeg;base64,PIC1", credit: "Credit: NASA/JPL-Caltech" }, { image: "data:image/jpeg;base64,PIC2", credit: "Credit: NASA" }]);
  assert.deepEqual({ ...cut.push, prefix: "", suffix: "" }, { prefix: "", suffix: "", ...montageShot(sh, pictures), x: 0.5, y: 0.5 });
  const fn = new Function("__name", "return (" + out.push + ")")((f: unknown) => f) as (m: unknown, lt: number) => string;
  for (const lt of [0, 0.1, 1, sh.dur / 3 + 0.01, sh.dur - 0.1]) assert.equal(fn(cut.push, lt), montageMarks(montageShot(sh, pictures), lt), String(lt));
  assert.equal(pushSource(), out.push);
  /* The halves: the frame up to its middle, and what is written over it. One place for the marks, the frame closed after. */
  const f = frameParts(sh, pictures);
  assert.ok(f.prefix.startsWith("<svg ") && f.suffix.endsWith("</svg>") && !f.push && !f.prefix.includes("<image"));
  /* Held still, it is its first picture, settled, and nothing of the others. */
  const still = shotFrame(sh, pictures);
  assert.ok(still.includes("PIC0") && !still.includes("PIC1") && !still.includes("\u0000") && still.endsWith("</svg>"));
  assert.equal(rects(still), 0);
  assert.equal((still.match(/Credit: NASA</g) ?? []).length, 1, "its credit once: drawn with the cut, not by the frame as well");
  /* The render reads every picture a montage cuts through, and fails loudly when one can't be read. */
  const job = src("src", "film-render.ts");
  assert.ok(job.includes("for (const path of new Set(shots.flatMap((s) => s.scene ? Object.values(s.stage?.pictures ?? {}) : [s.image, ...(s.montage?.cuts.filter((c) => !c.video).map((c) => c.image) ?? [])]).filter((p): p is string => Boolean(p)))) {"));
  /* A picture missing from what was read draws nothing rather than a broken address. */
  assert.equal(montageShot(sh, {}).cuts[0].image, "");
  /* In the package: the shot's credit names both, and the credits give each picture's page and terms. */
  const files = filmPackage("Voyager", "", n.film, { shots: list, claims: [], wide: n.wide } as never, new Date(0));
  const credits = files.find((x) => x.name === "credits.md")!.data as string;
  assert.ok(credits.includes("— NASA, NASA/JPL-Caltech"), credits);
  for (const k of ["A", "B", "C"]) assert.ok(credits.includes(`${nasaPage(k)}  \n  ${NASA_TERMS}`), k);
  const manifest = JSON.parse(files.find((x) => x.name === "manifest.json")!.data as string) as { shots: Array<{ copiedFrom?: unknown }> };
  assert.deepEqual(manifest.shots[0].copiedFrom, [{ credit: "NASA", page: nasaPage("A"), terms: NASA_TERMS }, { credit: "NASA/JPL-Caltech", page: nasaPage("B"), terms: NASA_TERMS }, { credit: "NASA", page: nasaPage("C"), terms: NASA_TERMS }]);
});

// ── offered ──────────────────────────────────────────────────────────────

test("the shot's page shows the pictures in order, each with its own way off, and offers the montage once there are two", async () => {
  const one = await withStills(1);
  const page = async (w: Awaited<ReturnType<typeof withStills>>) => {
    const n = await w.now();
    const clips = n.clips;
    return renderShot({ projectId: w.id, film: n.film, section: n.film.sections[0], i: 0, drawings: [], edited: true, oldTake: false, clip: stillsOn(clips, w.ref).slice(-1)[0], stills: stillsOn(clips, w.ref) });
  };
  let html = await page(one);
  assert.doesNotMatch(html, /name="device" value="montage"/);
  assert.ok(!html.includes('id="stills"'));
  const w = await withStills(3);
  html = await page(w);
  assert.match(html, /name="device" value="montage"(?! checked)/);
  assert.ok(html.includes(DEVICE_TEXT.montage.name) && html.includes(DEVICE_TEXT.montage.line));
  assert.match(html, new RegExp(`<input type="checkbox" name="montage_glitch" value="1" [^>]*>${MONTAGE_GLITCH}</label>`));
  assert.match(html, new RegExp(`<input type="checkbox" name="montage_count" value="1" [^>]*>${MONTAGE_COUNT}</label>`));
  assert.ok(html.includes(stillsSay(3, false)));
  const offs = [...html.matchAll(/<form method="post" action="\/p\/[^"]+\/film\/shot\/clip\/off"[^>]*>\s*<input type="hidden" name="at" value="[^"]+"><input type="hidden" name="clip" value="([^"]+)">\s*<img alt="" src="([^"]+)"/g)];
  assert.deepEqual(offs.map((m) => m[2].slice(-5, -4)), ["A", "B", "C"]);
  assert.deepEqual(offs.map((m) => m[1]), stillsOn(await filmClips(w.db, w.id), w.ref).map((c) => c.id));
  assert.ok(html.includes("2 · NASA/JPL-Caltech"));
  /* Taken, with both boxes: chosen, ticked, and the pictures said to be cut through. */
  await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage", montage: { glitch: true, count: true } }, 5000);
  html = await page(w);
  assert.match(html, /name="device" value="montage" checked/);
  assert.match(html, /name="montage_glitch" value="1" checked/);
  assert.match(html, /name="montage_count" value="1" checked/);
  assert.ok(html.includes(stillsSay(3, true)) && !html.includes(stillsSay(3, false)));
  assert.deepEqual([stillsSay(3, true), stillsSay(2, false)], ["3 pictures on this shot, cut through in this order.", "2 pictures on this shot. Held, it shows the newest. Told as a montage, it cuts through them in this order."]);
  /* The routes: the two boxes reach the save, the page is handed the stills, and "Take it off" with a row takes off that one. */
  const index = src("src", "index.ts");
  assert.ok(index.includes('montage: { does: text("montage_does"), glitch: text("montage_glitch") === "1", count: text("montage_count") === "1", music: text("montage_music") === "1", beeps: text("montage_beeps") === "1" },'));
  assert.ok(index.includes("?? piecesOn(now.clips, ref),"));
  assert.ok(index.includes('if (typeof f.clip === "string" && f.clip) await dropFilmClip(c.env.DB, project.id, ref, f.clip);\n  else await dropFilmClips(c.env.DB, project.id, ref);'));
});

test("a scene is offered it where a shot has more than one picture, and one press takes it and one puts it back", async () => {
  assert.equal(WAY_NAME.montage, "Montage on a beat");
  assert.equal(isWay("montage"), true);
  const one = await withStills(1);
  const n1 = await one.now();
  assert.equal(pitchesFor(n1.film.sections[0], photoOn(n1.clips, n1.film.sections[0])).find((x) => x.way === "montage"), undefined);
  const w = await withStills(10);
  let n = await w.now();
  let on = photoOn(n.clips, n.film.sections[0]);
  assert.deepEqual([on(0), on.stills(0), on.stills(1)], [true, 8, 0]);
  const pitch = pitchesFor(n.film.sections[0], on).find((x) => x.way === "montage")!;
  assert.deepEqual([pitch.i, pitch.fit, pitch.on], [0, 3, false]);
  assert.equal(pitch.why, "Cut through the 8 pictures on shot 1 on a beat, each on screen for the same time, instead of holding on the newest.");
  /* A plain predicate, with no count behind it, pitches none: whoever asks has to know the pictures are there. */
  assert.equal(pitchesFor(n.film.sections[0], (i) => i === 0).find((x) => x.way === "montage"), undefined);
  assert.deepEqual([tellEdit("montage", true), tellEdit("montage", false)], [{ device: "montage" }, { device: "held" }]);
  assert.equal(await editShot(w.db, w.id, await w.plan(), w.ref, tellEdit("montage", true), 5000), 1);
  n = await w.now();
  on = photoOn(n.clips, n.film.sections[0]);
  assert.equal(pitchesFor(n.film.sections[0], on).find((x) => x.way === "montage")!.on, true);
  assert.equal(await editShot(w.db, w.id, await w.plan(), w.ref, tellEdit("montage", false), 6000), 1);
  assert.equal((await w.now()).film.sections[0].blocks[0].device, undefined);
  /* A shot told some other way already is left to it. */
  const sec = n.film.sections[0];
  assert.equal(pitchesFor({ ...sec, blocks: [{ ...sec.blocks[0], device: "kinetic" as const }, ...sec.blocks.slice(1)] }, on).find((x) => x.way === "montage"), undefined);
  void filmFrom;
});

// ── the telemetry beeps ─────────────────────────────────────────────────

test("the canvas's telemetry beeps: a dot top right lit red for the first 0.18 seconds of each cut, and a rule that says so", async () => {
  assert.deepEqual([BEEP_LIT_S, BEEP_S, BEEP_HZ, BEEP_LEVEL], [0.18, 0.09, 1000, 0.22]);
  assert.deepEqual([MONTAGE_LOOK.beepOn, MONTAGE_LOOK.beepOff], ["#EF5B4F", "rgba(236,236,241,0.2)"]);
  const dot = (svg: string) => /<circle cx="900" cy="64" r="7" fill="([^"]+)"\/>/.exec(svg)?.[1] ?? null;
  assert.equal(dot(montageMarks(shot(), 0.05)), null, "no dot without beeps");
  const m = shot({ beeps: true });
  assert.equal(dot(montageMarks(m, 0.05)), MONTAGE_LOOK.beepOn, "lit as the first cut lands");
  assert.equal(dot(montageMarks(m, 0.17)), MONTAGE_LOOK.beepOn);
  assert.equal(dot(montageMarks(m, 0.19)), MONTAGE_LOOK.beepOff, "and out after 0.18 s");
  const each = m.dur / m.cuts.length;
  assert.equal(dot(montageMarks(m, each + 0.1)), MONTAGE_LOOK.beepOn, "lit again on the next cut");
  assert.equal(dot(montageMarks(m, each + 0.3)), MONTAGE_LOOK.beepOff);
  /* On the music, it is lit on the bar lines. */
  const onBars = shot({ beeps: true, edges: [0, 1.1, 3.7] });
  assert.equal(dot(montageMarks(onBars, 3.75)), MONTAGE_LOOK.beepOn);
  assert.equal(dot(montageMarks(onBars, 3.6)), MONTAGE_LOOK.beepOff);
  /* A rule holds it as true and nothing else. */
  assert.deepEqual(montageOf({ beeps: true }), { beeps: true });
  assert.deepEqual(montageOf({ glitch: true, beeps: true }), { glitch: true, beeps: true });
  assert.equal(montageOf({ beeps: 1 }), null);
  assert.equal(montageOf({ beep: true }), null);
  /* Saving the box writes it, says it, and only once. */
  const w = await withStills(3);
  assert.equal(await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage", montage: { beeps: true } }, 5000), 1);
  const p = await w.plan();
  assert.deepEqual(p.sections[0].blocks[0].montage, { beeps: true });
  const rules = await getFilmRules(w.db, w.id, p.acts.length);
  assert.match(rules[rules.length - 1].text!, /a montage of its 3 pictures, a beep on every cut/);
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage", montage: { beeps: true } }, 6000), 0, "unchanged");
  assert.equal(await editShot(w.db, w.id, p, w.ref, { device: "montage", montage: {} }, 7000), 1, "unticked is a change");
  assert.deepEqual((await w.plan()).sections[0].blocks[0].montage, {});
});

test("each cut's start is when its beep is heard: equal shares, or the bar lines; in the player, and in the file at film time", async () => {
  assert.deepEqual(montageCuts(8, 4), [0, 2, 4, 6]);
  assert.deepEqual(montageCuts(5, 3), [0, 1.667, 3.333]);
  assert.deepEqual(montageCuts(8, 4, [0, 1.1, 3.7]), [0, 1.1, 3.7], "on the music, the edges");
  assert.deepEqual(montageCuts(8, 2, [0, 1.1, 3.7]), [0, 1.1], "no more than the pictures");
  assert.deepEqual(montageCuts(0, 0), [0]);
  const w = await withStills(3);
  await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage", montage: { beeps: true } }, 5000);
  const { list } = await first(w);
  assert.deepEqual(list[0].montage!.beeps, true, "the player is told");
  const plan = filmRenderPlan(list);
  const start = list[0].startS;
  assert.deepEqual(plan.beeps, { times: montageCuts(list[0].dur, 3).map((t) => Math.round((start + t) * 1000) / 1000), hz: BEEP_HZ, len: BEEP_S, level: BEEP_LEVEL, end: plan.durationS });
  assert.equal(montageShot(list[0]).beeps, true, "and the frame draws its dot");
  /* At film time: the same montage ten seconds later in the film beeps ten seconds later. */
  const later = filmRenderPlan(list.map((x) => ({ ...x, startS: x.startS + 10 })));
  assert.deepEqual(later.beeps!.times, plan.beeps!.times.map((t) => Math.round((t + 10) * 1000) / 1000));
  /* No montage asking for beeps, no beeps in the file. */
  await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage", montage: {} }, 6000);
  assert.equal(filmRenderPlan((await first(w)).list).beeps, undefined);
});

test("the shot's page offers the box with the montage's others, and the save route reads it; the page's player and the encoder make the sound", async () => {
  const w = await withStills(3);
  const n = await w.now();
  const html = renderShot({ projectId: w.id, film: n.film, section: n.film.sections[0], i: 0, drawings: [], edited: false, oldTake: false, clips: n.clips, stills: n.clips.filter(() => true) } as never);
  assert.ok(html.includes(`name="montage_beeps" value="1"`) && html.includes(MONTAGE_BEEPS), "offered");
  assert.ok(src("src", "index.ts").includes('beeps: text("montage_beeps") === "1" }'));
  /* The page's player: a tone as each cut lands, while playing, from the cuts' own starts, and only after Play (a browser asks for that). */
  const player = src("src", "ui", "pages", "film-player.ts");
  assert.ok(player.includes("const montageCuts = ${montageCuts.toString()};"));
  assert.ok(player.includes("if (playing && key !== beepWas && lt - starts[on] < 0.25) beep();"));
  assert.ok(player.includes("o.frequency.value = BEEP.hz;") && player.includes("g.gain.linearRampToValueAtTime(BEEP.level, at + BEEP.len / 2);"));
  /* The encoder: a tone at each time, faded in and out over its length, under the limiter. */
  const enc = src("container", "mix.mjs");
  assert.ok(enc.includes("const env = beeps.map((t) => `between(t,${t.toFixed(3)},${(t + len).toFixed(3)})*sin(PI*(t-${t.toFixed(3)})/${len.toFixed(3)})`).join(\"+\");"));
  assert.ok(enc.includes("`aevalsrc=exprs='${level.toFixed(3)}*sin(2*PI*${hz}*t)*(${env})':s=48000:d=${end.toFixed(3)}`"));
  assert.ok(enc.indexOf('say("adding the beeps");') > enc.indexOf('say("laying the music under it");'), "over the music");
});

// ── video in a montage ──────────────────────────────────────────────────

/* A film whose first shot has a still, then a video coming in 2 s into its file, then another video: the order they were put on. */
async function mixed() {
  const w = await withStills(1);
  await addFilmClip(w.db, { projectId: w.id, ref: w.ref, key: "u/u1/films/f/clips/v1.mp4", mime: "video/mp4", durMs: 12000, startMs: 2000 }, 3000);
  await addFilmClip(w.db, { projectId: w.id, ref: w.ref, key: "u/u1/films/f/clips/v2.mp4", mime: "video/mp4", durMs: 6000 }, 4000);
  return w;
}

test("a montage cuts through every file on the shot, videos as well as pictures, oldest first; a video can be moved in the order like a picture", async () => {
  const w = await mixed();
  const n = await w.now();
  assert.deepEqual(piecesOn(n.clips, w.ref).map((c) => c.key.split("/").pop()), ["A.jpg", "v1.mp4", "v2.mp4"]);
  assert.deepEqual(stillsOn(n.clips, w.ref).map((c) => c.key.split("/").pop()), ["A.jpg"], "the stills alone are still the stills");
  assert.deepEqual(piecesOn(n.clips, w.ref, 2).map((c) => c.key.split("/").pop()), ["v1.mp4", "v2.mp4"], "the newest few");
  assert.equal(await moveStill(w.db, w.id, w.ref, piecesOn(n.clips, w.ref)[2].id, "earlier"), true, "a video moves");
  assert.deepEqual(piecesOn((await w.now()).clips, w.ref).map((c) => c.key.split("/").pop()), ["A.jpg", "v2.mp4", "v1.mp4"]);
  /* Offered as a way to tell the scene with a video newest, and taken. */
  const sec = n.film.sections[0];
  assert.equal(photoOn(n.clips, sec).stills(0), 3);
  assert.ok(pitchesFor(sec, photoOn(n.clips, sec)).some((p) => p.way === "montage" && p.i === 0));
  assert.equal(await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage" }, 5000), 1);
});

test("in the player a video cut is a video, from where it comes in, and the shot is the montage's; held, a video newest plays as it did", async () => {
  const w = await mixed();
  let { list } = await first(w);
  assert.deepEqual([list[0].look, list[0].montage ?? null], ["clip", null], "held: the newest plays, as before");
  await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage" }, 5000);
  ({ list } = await first(w));
  assert.equal(list[0].look, "picture");
  assert.equal(list[0].clip ?? null, null, "the shot isn't the video's");
  assert.deepEqual(list[0].montage!.cuts.map((c) => [c.image.split("/").pop(), c.video ?? false, c.from ?? null]), [["A.jpg", false, null], ["v1.mp4", true, 2], ["v2.mp4", true, 0]]);
});

test("the marks leave a video cut's frame clear for it, and still draw the torn bars, the number, the dot and the credit over it", () => {
  const m = shot({ glitch: true, count: true, beeps: true, cuts: [{ image: "/media/a.jpg", credit: "Credit: NASA" }, { image: "/media/v.mp4", credit: "Credit: CPAC", video: true, from: 2 }] });
  const each = m.dur / 2;
  const still = montageMarks(m, 1), video = montageMarks(m, each + 0.1);
  assert.ok(still.startsWith(`<rect width="960" height="540" fill="${MONTAGE_LOOK.back}"/>`) && still.includes('href="/media/a.jpg"'));
  assert.ok(!video.includes(`fill="${MONTAGE_LOOK.back}"`) && !video.includes("<image"), "nothing behind the marks, and no picture of the video");
  assert.ok(video.includes(MONTAGE_LOOK.tornA) && video.includes(">0</text>") && video.includes('<circle cx="900" cy="64"') && video.includes(">Credit: CPAC</text>"));
});

test("the file: a montage with video goes out with each video's key and where it comes in, its frame clear behind the marks; one of stills is as it was", async () => {
  const w = await mixed();
  await editShot(w.db, w.id, await w.plan(), w.ref, { device: "montage" }, 5000);
  const { list } = await first(w);
  const cut = filmRenderPlan(list, { [list[0].montage!.cuts[0].image]: "data:image/jpeg;base64,PIC0" }).cuts[0];
  assert.deepEqual(cut.montageClips, { starts: montageCuts(list[0].dur, 3), pieces: [null, { key: "u/u1/films/f/clips/v1.mp4", from: 2 }, { key: "u/u1/films/f/clips/v2.mp4", from: 0 }] });
  assert.ok(!cut.push!.prefix.includes('<rect width="960" height="540" fill="#0E0E11"/>'), "the frame keeps no background of its own");
  /* Cut on the music, the videos come in on the bar lines. */
  const onBars = filmRenderPlan([{ ...list[0], montage: { ...list[0].montage!, edges: [0, 1.1, 3.7] } }]).cuts[0];
  assert.deepEqual(onBars.montageClips!.starts, [0, 1.1, 3.7]);
  assert.deepEqual((cut.push as unknown as MontageShot).cuts.map((c) => [c.image, c.video ?? false, c.from ?? null]), [["data:image/jpeg;base64,PIC0", false, null], ["", true, 2], ["", true, 0]]);
  /* Stills only: no montageClips, and its background as before. */
  const s = await withStills(3);
  await editShot(s.db, s.id, await s.plan(), s.ref, { device: "montage" }, 5000);
  const plain = filmRenderPlan((await first(s)).list).cuts[0];
  assert.equal(plain.montageClips, undefined);
  assert.ok(plain.push!.prefix.includes('<rect width="960" height="540" fill="#0E0E11"/>'));
  /* The job signs each video as it signs a clip, and fails loudly when one can't be. */
  const job = src("src", "film-render.ts");
  assert.ok(job.includes("const montageUrls = await Promise.all(list.map((c) => (c.montageClips ? Promise.all(c.montageClips.pieces.map((p) => (p ? sign(p.key) : null))) : null)));"));
  assert.ok(job.includes('return { problem: "Couldn\'t give the encoder a way to read one of the montage\'s videos." };'));
  /* The encoder: each video from where it comes in, filling the frame and holding its last frame; black under a still; the marks over all of it. */
  const enc = src("container", "render.mjs");
  const branch = enc.slice(enc.indexOf("} else if (cut.push && pushFn && cut.montageClips"), enc.indexOf("} else if ((cut.motion && engine) || (cut.push && pushFn)) {"));
  assert.ok(branch.includes('inputs.push(...(Number(p.from) > 0 ? ["-ss", Number(p.from).toFixed(3)] : []), "-t", stopAt(p)[1] ? Math.min(Number(len), Number(stopAt(p)[1])).toFixed(3) : len, "-i", at(p.url));'));
  assert.ok(branch.includes("${viewFor(p.url, p.view, p.from, lens[k]) || fillFor(p.url)},fps=30,tpad=stop_mode=clone:stop_duration=${len}${viewFor(p.url, p.view, p.from, lens[k]) ? driftFor(p.view, lens[k], p.url, p.from) : \"\"},trim=duration=${len},setpts=PTS-STARTPTS[c${k}]"));
  assert.ok(branch.includes('inputs.push("-f", "lavfi", "-t", len, "-i", `color=c=black:s=${w}x${h}:r=30`);'));
  assert.ok(branch.includes("concat=n=${pieces.length}:v=1:a=0[base];") && branch.includes("[base][${over}:v]overlay=format=auto"));
  assert.ok(enc.includes("const wanted = [...new Set(cuts.flatMap((c) => [c.url, c.voiceUrl, c.inset && c.inset.url, c.mix && c.mix.url, c.cutout && c.cutout.url, ...(c.stills || []).map((s) => s.url), ...montageUrls(c)]).filter(Boolean))];"), "the videos are fetched once, as sources");
});

test("the shot's page: its strip shows a video at the frame it comes in on, says what the files are, and the page's player plays a video cut", async () => {
  assert.deepEqual([stillsSay(3, true, 0), stillsSay(3, true, 3), stillsSay(3, false, 1)], [
    "3 pictures on this shot, cut through in this order.",
    "3 clips on this shot, cut through in this order.",
    "3 pictures and clips on this shot. Held, it shows the newest. Told as a montage, it cuts through them in this order.",
  ]);
  const w = await mixed();
  const n = await w.now();
  const html = renderShot({ projectId: w.id, film: n.film, section: n.film.sections[0], i: 0, drawings: [], edited: false, oldTake: false, clip: piecesOn(n.clips, w.ref).at(-1), stills: piecesOn(n.clips, w.ref) } as never);
  assert.ok(html.includes(stillsSay(3, false, 2)));
  assert.ok(html.includes('<video muted playsinline preload="none" data-thumb="/media/u/u1/films/f/clips/v1.mp4#t=2.0"') && html.includes('<img alt="" src="/media/u/u1/films/f/clips/A.jpg"'));
  assert.match(html, /name="device" value="montage"/, "the montage is offered");
  const player = src("src", "ui", "pages", "film-player.ts");
  assert.ok(player.includes("const want = (cut.from || 0) + Math.min(stop, Math.max(0, lt - starts[on]) * ((cut.view && cut.view.rate) || 1));"));
  assert.ok(player.includes("clipEl.hidden = !vid;") && player.includes("clipEl.muted = true;"));
});
