/**
 * INTO FOCUS, AND OUT OF IT (decision 231), in the person's terms: the picture
 * starts soft and is sharp on the word I say, or goes soft on one; a script,
 * the shot's page and a sentence all ask for it; and the file is as soft as
 * the page at every frame.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
// @ts-expect-error plain JavaScript, with no types of its own
import { softAsk, softCommands, softnessAt as theirs } from "../container/soft.mjs";
import { applyEdits, quickEdit } from "../src/film-edit.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { overOf } from "../src/film-over.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { SOFT_LEAST_S, SOFT_S, SOFT_WIDE, softAt, softnessAt } from "../src/film-soft.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { watchFilm } from "../src/film-watch.ts";
import { filmScript } from "../src/film-write.ts";
import { overBlock } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

async function film(script: string) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const ref = { section: (await now()).film.sections[0].id, i: 0 };
  const press = async (ask: Record<string, unknown>) => changeOver(db, { id, title: "One" }, (await getFilmPlan(db, id))!, ref, { text: "", on: "", k: 0, ...ask } as Parameters<typeof changeOver>[4]);
  return { now, press, ref };
}

test("coming in, it is soft until just before the word and sharp on it; going out, it starts on the word; never in a flash", () => {
  const a = softAt({ way: "in", on: "x" }, 6, 3);
  assert.deepEqual(a, { way: "in", from: 3 - SOFT_S, till: 3 });
  assert.deepEqual([softnessAt(0, a), softnessAt(a.from, a), softnessAt(3 - SOFT_S / 2, a), softnessAt(3, a), softnessAt(6, a)].map((n) => Math.round(n * 1000) / 1000), [1, 1, 0.5, 0, 0]);
  const b = softAt({ way: "out", on: "x" }, 6, 2);
  assert.deepEqual([b.from, b.till, softnessAt(2, b), softnessAt(6, b)], [2, 2 + SOFT_S, 0, 1]);
  assert.ok(softAt({ way: "in", on: "x" }, 6, 0).till >= SOFT_LEAST_S);
  assert.ok(softAt({ way: "out" }, 6, null).till === 6 && softAt({ way: "in" }, 6, null).from < 0.5);
  const late = softAt({ way: "out", on: "x" }, 4, 3.95);
  assert.ok(late.till - late.from >= SOFT_LEAST_S - 1e-9);
});

test("ACCEPTANCE: a script asks for it either way, the page and the file have it at the same moments, and what is wrong is said", async () => {
  const f = await film('The grass held the soil for years.\n[comes into focus: on "soil"]\n\nNobody came back for it.\n[out of focus]\n\nThat was all.'), n = await f.now(), shots = shotsNow(n).filter((s) => s.section);
  assert.ok(shots[0].soft!.way === "in" && shots[0].soft!.till > 0.8 && shots[0].soft!.till < shots[0].dur);
  assert.ok(shots[1].soft!.way === "out" && Math.abs(shots[1].soft!.till - shots[1].dur) < 0.01);
  assert.equal(shots[2].soft, undefined);
  assert.deepEqual(filmRenderPlan(shots).cuts.map((c) => c.soft), shots.map((s) => (s.soft ? { ...s.soft, wide: SOFT_WIDE } : undefined)));
  const script = filmScript(n);
  assert.ok(script.includes('[into focus: on "soil"]') && script.includes("[out of focus]"));
  const no = (script: string): string => { try { scriptToFilm({ title: "T", script } as Parameters<typeof scriptToFilm>[0]); return ""; } catch (e) { return (e as Error).message; } };
  assert.match(no('It is gone.\n[into focus: on "blue"]'), /“blue” isn’t in the words above/);
  assert.match(no("It is gone.\n[into focus]\n[out of focus]"), /once\. Keep one of them/);
  assert.match(no('It is gone.\n[into focus]\n[out of focus: on "gone"]'), /once\. Keep one of them/);
  assert.equal(overOf({ soft: { way: "up" } }), null);
  assert.equal(overOf({ soft: { way: "in", fast: true } }), null);
});

test("going soft on the last word, the shot is given the time for it", async () => {
  const plain = shotsNow(await (await film("And then it was gone.")).now())[0].dur, s = shotsNow(await (await film('And then it was gone.\n[out of focus: on "gone"]')).now())[0];
  assert.ok(s.dur > plain && s.soft!.till - s.soft!.from >= SOFT_S - 0.01);
});

test("the shot's page puts it on and takes it off, and a sentence does too", async () => {
  const f = await film("And then the sky was gone.");
  assert.match(overBlock("p", "s:1", overAt(await f.now(), f.ref)!), /value="soft-in"[^]*value="soft-out"/);
  await f.press({ does: "soft-in", on: "sky" });
  assert.deepEqual((await f.now()).film.sections[0].blocks[0].own?.over?.soft, { way: "in", on: "sky" });
  assert.match(overBlock("p", "s:1", overAt(await f.now(), f.ref)!), /It comes into focus[^]*value="soft-off"/);
  await f.press({ does: "soft-off" });
  assert.equal((await f.now()).film.sections[0].blocks[0].own?.over?.soft, undefined);
  const w = watchFilm(await f.now());
  assert.deepEqual(quickEdit('bring it into focus on "sky"', w, 1), { shot: 1, do: "into_focus", on: "sky" });
  assert.deepEqual(quickEdit("go out of focus", w, 1), { shot: 1, do: "out_of_focus" });
  const did = applyEdits(w, [{ shot: 1, do: "into_focus", on: "sky" }, { shot: 1, do: "out_of_focus" }]);
  assert.ok(did.script.includes("[out of focus]") && !did.script.includes("[into focus"), "the last one asked for, and one only");
  assert.equal(applyEdits(w, [{ shot: 1, do: "into_focus", on: "elephant" }]).cant.length, 1);
});

test("the encoder's softness is the page's, frame by frame, told in both directions, and only a real one is read", () => {
  const s = { way: "in" as const, from: 0.4, till: 1.5 };
  for (let t = 0; t < 2; t += 0.07) for (const way of ["in", "out"] as const) assert.equal(theirs(t, { ...s, way }), softnessAt(t, { ...s, way }));
  const c = softCommands(s, 30, 1920, SOFT_WIDE), L = c.text.split("\n");
  assert.ok(Math.abs(Number(c.first) - 1920 * SOFT_WIDE) < 0.1);
  let was = Infinity;
  for (const l of L) { const m = /^([\d.]+) gblur sigma ([\d.]+), gblur sigmaV \2;$/.exec(l)!; assert.ok(m && Number(m[2]) < was && Number(m[1]) >= 0.4 - 1 / 30 && Number(m[1]) <= 1.5); was = Number(m[2]); }
  assert.equal(was, 0.05);
  const out = softCommands({ ...s, way: "out" }, 30, 1920, SOFT_WIDE).text.split("\n").at(-1)!;
  assert.ok(Math.abs(Number(/sigma ([\d.]+),/.exec(out)![1]) - 1920 * SOFT_WIDE) < 0.01, "and gone as soft as it goes by the end");
  for (const bad of [null, {}, { way: "up", from: 0, till: 1 }, { way: "in", from: 1, till: 1 }, { way: "in", from: "0", till: 1 }, { way: "in", from: -1, till: 1 }]) assert.equal(softAsk(bad), null);
});
