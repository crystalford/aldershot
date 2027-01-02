/**
 * FROM SIDE TO SIDE, AND A WALL THAT FILLS (decision 156).
 *
 * Acceptance in the person's terms: two clips take turns, one on the left and
 * one on the right, faster each time and never too fast to look at; and side
 * by side, a clip I put on a word arrives in its place on that word.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { addFilmClip } from "../src/film-clips.ts";
import { applyEdits, CANT, quickEdit, type EditDo } from "../src/film-edit.ts";
import { montageMarks, SWING, swingFor, type MontageShot } from "../src/film-montage.ts";
import { lookOf } from "../src/film-plan.ts";
import { playerShots, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan, setClipsBeside } from "../src/film-store.ts";
import { seeSwap } from "../src/film-swap-store.ts";
import { filmChanges, watchFilm } from "../src/film-watch.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`, clip = (id: string, more = "", word = "clip") => `[${word}: ${id} | ${v(id)} | 0:10-0:18 | A | free${more}]`;
const TWO = `He said one thing at home, and another thing to everybody at work.\n${clip("home")}\n${clip("work", "", "then")}`;
const WALL = `They tried the door, and then the window, and after all of that the roof.\n${clip("door")}\n${clip("window", ' | on "the window"', "then")}\n${clip("roof", ' | on "the roof"', "then")}`;
async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: `# One\n\n${script}` }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: `${w.what}-${w.cut}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: 10_000, stock: { credit: "A", url: w.find.url, licence: "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) } as Parameters<typeof addFilmClip>[1]);
  return { db, id, now, shot: async (): Promise<PlayShot> => { const x = await now(); return playerShots(x.film, x, x.wide)[0]; } };
}

test("ACCEPTANCE: two clips take turns from side to side, faster each time, on the page and in the file alike", async () => {
  const f = await film(`${TWO}\n[swing]`), s = await f.shot(), [l, r] = s.montage!.cuts;
  assert.equal(s.montage!.together, true);
  assert.ok(l.view!.place![2] <= 0.5 && r.view!.place![0] >= 0.5, "one on the left, the other on the right");
  assert.deepEqual([l.shown, r.shown], swingFor(s.dur));
  assert.equal(l.wait, undefined, "both run all the way through");
  const c = filmRenderPlan([s]).cuts[0];
  assert.deepEqual(c.montageClips!.pieces.map((p) => p!.shown), [l.shown, r.shown]);
});

test("the turns: each side in its turn with no gap, each shorter than the last, and never more than three a second", () => {
  for (const d of [1.5, 3, 5.2, 9, 24]) {
    const [a, b] = swingFor(d), all = [...a, ...b].sort((x, y) => x[0] - y[0]), long = all.map(([x, y]) => y - x);
    assert.equal(all[0][0], 0);
    assert.equal(all.at(-1)![1], d);
    all.slice(1).forEach((x, i) => assert.equal(x[0], all[i][1], `${d}: a gap`));
    all.forEach((x, i) => assert.equal(a.includes(x), i % 2 === 0, "turn about"));
    long.slice(1, -1).forEach((x, i) => assert.ok(x <= long[i] + 0.002, `${d}: slower at ${i}`));
    assert.ok(long.every((x) => x >= Math.min(SWING.least, d / 4) - 0.002), `${d}: ${long}`);
    if (d >= 3) assert.ok(long.every((x) => x > 1 / 3), "no more than three changes a second");
    assert.ok(b.length > 0, "there is a swing in it");
  }
});

test("ACCEPTANCE: a wall fills a clip at a time, each in its place on its word", async () => {
  const f = await film(`${WALL}\n[side by side]`), s = await f.shot(), [door, window, roof] = s.montage!.cuts;
  assert.equal(door.shown, undefined, "the first is there from the start");
  assert.ok(window.wait! > 0.5 && roof.wait! > window.wait! && roof.wait! < s.dur);
  assert.deepEqual(roof.shown, [[roof.wait, s.dur]]);
  const p = filmRenderPlan([s]).cuts[0].montageClips!.pieces;
  assert.deepEqual(p.map((x) => x!.wait), [undefined, window.wait, roof.wait]);
  /* One after another, as it was: the word is where it is cut to. */
  assert.equal((await (await film(WALL)).shot()).montage!.cuts[1].shown, undefined);
});

test("what is in a clip's corner comes and goes with it", () => {
  const at = (t: number): string => montageMarks({ together: true, dur: 4, ink: "", shade: "", back: "", tornA: "", tornB: "", beepOn: "", beepOff: "", font: "", cuts: [{ image: "", credit: null, video: true, place: [0, 0, 0.5, 1], corner: "2016", shown: [[1, 2]] }, { image: "still.jpg", credit: null, place: [0.5, 0, 1, 1], shown: [[2, 4]] }] } as unknown as MontageShot, t);
  assert.deepEqual([0.5, 1.5, 2.5].map((t) => [/2016/.test(at(t)), /still/.test(at(t))]), [[false, false], [true, false], [false, true]]);
});

test("the script says it back, and what it can't be under is said", async () => {
  const f = await film(`${TWO}\n[swing]`), t = filmScript(await f.now());
  assert.match(t, /\| swing\]/);
  assert.ok(!t.includes("side by side"));
  assert.equal((await seeSwap(f.db, f.id, t, "T"))!.changes, false);
  assert.equal((await seeSwap(f.db, f.id, t.replaceAll("| swing]", "| side by side]"), "T"))!.changes, true);
  const bad = (x: string): string => { try { scriptToFilm({ title: "T", script: `# T\n\n${x}` }); } catch (e) { return (e as Error).message; } return ""; };
  assert.match(bad(`${WALL}\n[swing]`), /goes between two clips/);
  assert.match(bad(`He left.\n${clip("home")}\n[swing]`), /\[swing\] needs two clips/);
  assert.equal(lookOf({ swing: true }), null);
  assert.deepEqual(lookOf({ beside: true, swing: true }), { beside: true, swing: true });
});

test("a press turns it on, and taking them apart takes it off whole", async () => {
  const f = await film(TWO), ref = { section: "s1", i: 0 }, plan = (await getFilmPlan(f.db, f.id))!;
  assert.equal(await setClipsBeside(f.db, f.id, plan, ref, true, Date.now() + 5, "swing"), true);
  assert.ok((await f.shot()).montage!.cuts[0].shown);
  assert.equal(await setClipsBeside(f.db, f.id, plan, ref, false, Date.now() + 10), true);
  assert.equal((await f.shot()).montage!.together, undefined);
  assert.ok(!/swing|side by side/.test(filmScript(await f.now())));
  assert.equal(await setClipsBeside((await film(WALL)).db, "x", plan, ref, true, Date.now(), "swing"), false);
  const three = await film(WALL);
  assert.equal(await setClipsBeside(three.db, three.id, (await getFilmPlan(three.db, three.id))!, ref, true, Date.now() + 5, "swing"), false, "not between three");
});

test("asked for in words, one takes the place of the other", async () => {
  const f = await film(TWO), w = watchFilm(await f.now()), go = (x: EditDo, from = w) => applyEdits(from, [{ shot: 1, do: x }]);
  assert.deepEqual(quickEdit("swing between them", w, 1), { shot: 1, do: "swing" });
  assert.match(go("swing").script, /\n\[swing\]/);
  const g = await film(`${TWO}\n[swing]`), s = watchFilm(await g.now()), other = go("side_by_side", s).script;
  assert.ok(/side by side/.test(other) && !/swing/.test(other), other);
  assert.equal(applyEdits(watchFilm(await (await film(WALL)).now()), [{ shot: 1, do: "swing" }]).cant[0].why, CANT.two);
  assert.ok(!/swing/.test(applyEdits(s, [{ shot: 1, do: "undo_move", text: "swing" }]).script));
  assert.ok(filmChanges(w, s, 9).steps.length === 1);
});
