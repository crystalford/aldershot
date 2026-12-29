/**
 * A COUNT THAT GOES UP THROUGH THE FILM (decision 171).
 *
 * Acceptance in the person's terms: I say what is being counted, once, and
 * which clips it goes up on. The number is in the corner of every shot, right
 * on each of them, and still right when I move a shot or take one out.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { COUNT_LANDS_S, countIn, countLabel, countSaid, countSvg, isCountUp } from "../src/film-count.ts";
import { cuesIn } from "../src/film-cues.ts";
import { asksWritten, filmAsks } from "../src/film-finish.ts";
import { overOf } from "../src/film-over.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { shotsNow } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmChanges } from "../src/film-watch.ts";
import { getWide, setCount, setWide } from "../src/film-wide.ts";
import { filmScript } from "../src/film-write.ts";
import { COUNT_OFF, COUNT_ON, overBlock } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const bare = (w: string) => w.replace(/^["“\s]+|["”\s]+$/g, "");
const url = (k: string) => `https://www.youtube.com/watch?v=${k.padEnd(11, "0")}`, clip = (k: string) => `[clip: ${k} | ${url(k)} | 0:01-0:09 | A | free]`;
const LINE = "He told it one way that night and he never told it that way again.";
const SCRIPT = `[running count: Times it changes]\n\n# One\n\n${LINE}\n${clip("a")}\n[count up: on "never"]\n\nNobody asked him.\n${clip("b")}\n\n[title: Two years later | 3 seconds]\n\n# Two\n\n${LINE}\n${clip("c")}\n[count up: 2]\n\nAnd that was all.\n${clip("d")}`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), plan = async () => (await getFilmPlan(db, id))!, now = async () => filmNow(db, id, await plan());
  return { db, id, plan, now, shots: async () => shotsNow(await now()) };
}
const numbers = (shots: Array<{ count?: Array<{ n: number }> }>) => shots.map((s) => s.count?.map((c) => c.n) ?? null);

test("ACCEPTANCE: it is on every shot from 0, goes up where it was told to, on the word, and never on a title card or the credits", async () => {
  const f = await film(), shots = await f.shots();
  assert.deepEqual(numbers(shots.filter((s) => s.section)), [[0, 1, 1], [1], null, [3, 3], [3]]);
  await setWide(f.db, f.id, "credits", false);
  const roll = (await f.shots()).filter((s) => !s.section);
  assert.deepEqual([roll.length, roll[0]?.count], [1, undefined], "the credits at the end");
  const [was, lands, stays] = shots[0].count!, dur = shots[0].dur;
  assert.ok(was.at === 0 && was.till === lands.at && lands.at > dur * 0.4 && lands.at < dur * 0.8, `on “never”: ${lands.at} of ${dur}`);
  assert.ok(Math.abs(lands.till - lands.at - COUNT_LANDS_S) < 0.011 && stays.at === lands.till && Math.abs(stays.till - dur) < 0.011);
  assert.equal(shots.find((s) => s.count?.at(-1)?.n === 3)!.count![0].at, 0, "with no word it goes up as the shot starts");
  assert.ok(shots.every((s) => !s.up), "how it was worked out isn't sent to the page");
  assert.ok(was.svg.includes(">0</text>") && was.svg.includes(">Times it changes</text>"));
});

test("a shot moved or taken out is counted where it now is, and the script keeps both", async () => {
  const f = await film(), script = filmScript(await f.now());
  assert.ok(script.includes("[running count: Times it changes]") && script.includes(`[count up: on "never"]`) && script.includes("[count up: 2]"), script);
  await swapIn(f.db, f.id, script.replace(/\[count up: on "never"\]\n?/, ""), "One", Date.now(), true);
  assert.deepEqual(numbers((await f.shots()).filter((s) => s.section)), [[0], [0], null, [2, 2], [2]]);
  await setCount(f.db, f.id, "");
  assert.ok((await f.shots()).every((s) => !s.count && !s.up), "taken off, the shots it went up on are only shots");
  assert.ok(!filmScript(await f.now()).includes("running count") && filmScript(await f.now()).includes("[count up: 2]"), "and they are remembered for if it is put back");
});

test("the export has it as the player does, beside words of the person's own", async () => {
  const f = await film(SCRIPT.replace(`[count up: on "never"]`, `[count up: on "never"]\n[on screen: He said this twice.]`)), shots = await f.shots(), plan = filmRenderPlan(shots, {}) as { cuts: Array<{ notes?: Array<{ svg: string; at: number; till: number }> }> };
  assert.deepEqual(plan.cuts[0].notes!.map((n) => n.svg), [...shots[0].notes!, ...shots[0].count!].map((n) => n.svg));
  assert.equal(plan.cuts[0].notes!.length, 4);
  assert.deepEqual(plan.cuts[1].notes!.map((n) => [n.at, n.svg]), [[0, countSvg("Times it changes", 1)]]);
});

test("what is written is read or said to be wrong", () => {
  assert.deepEqual([countIn(undefined, bare), countIn("2", bare), countIn("by 3 | on \"never\"", bare), countIn("1", bare)], [{}, { by: 2 }, { by: 3, on: "never" }, {}]);
  for (const bad of ["never", "0", "2 | 3", "on"]) assert.equal(typeof countIn(bad, bare), "string", bad);
  assert.deepEqual([countSaid({}), countSaid({ by: 2 }), countSaid({ on: "never" }), countSaid({ by: 3, on: "a b" })], ["[count up]", "[count up: 2]", "[count up: on \"never\"]", "[count up: 3 | on \"a b\"]"]);
  assert.match(cuesIn("A line.\n[count up]\n[count up]").problems[0], /more than one \[count up\]/);
  assert.match(cuesIn("A line.\n[count up: soon]").problems[0], /can only say how many/);
  assert.deepEqual(cuesIn("A line.\n[count up]").parts[0].over, { count: {} });
  for (const bad of [{ by: 1 }, { by: 2.5 }, { by: 1000 }, { on: "" }, { x: 1 }, [], 3]) assert.equal(isCountUp(bad), false, JSON.stringify(bad));
  assert.deepEqual([overOf({ count: { by: 2 } }), overOf({ count: { by: 1 } })], [{ count: { by: 2 } }, null]);
  const said = (s: string) => { const r = filmAsks(s); return "problem" in r ? r.problem : r.asks.count; };
  assert.equal(said("[running count: “Lies”]"), "Lies");
  assert.match(String(said("[running count: a]\n[running count: b]")), /more than one/);
  assert.match(String(said("[running count: ]")), /doesn’t say what/);
  assert.match(String(said(`[running count: ${"a".repeat(50)}]`)), /more than fits/);
  assert.deepEqual([asksWritten({ count: "Lies" }), asksWritten({})], [["[running count: Lies]"], []]);
  assert.equal(countLabel("  a \n b "), "a b");
  assert.ok(countSvg("<b>", 5).includes("&lt;b&gt;"));
});

test("a word that isn't said there stops the script, and says which", async () => {
  await assert.rejects(film(SCRIPT.replace(`on "never"`, `on "banana"`)), /banana/);
});

test("by hand: a box under Rules, and a press on the shot", async () => {
  const f = await film(SCRIPT.replace("[running count: Times it changes]\n\n", "").replace(/\[count up[^\]]*\]\n?/g, "")), ref = { section: (await f.now()).film.sections[0].id, i: 0 }, project = { id: f.id, title: "One" };
  assert.equal(overAt(await f.now(), ref)!.counts, undefined, "nothing about a count in a film without one");
  assert.deepEqual([await setCount(f.db, f.id, " Times it changes "), await setCount(f.db, f.id, "Times it changes"), (await getWide(f.db, f.id)).count], [true, false, "Times it changes"]);
  assert.equal(await changeOver(f.db, project, await f.plan(), ref, { does: "count", text: "", on: "banana", k: 1 }), "words");
  assert.equal(await changeOver(f.db, project, await f.plan(), ref, { does: "count", text: "", on: "never", k: 2 }), null);
  const shots = await f.shots();
  assert.deepEqual(numbers(shots).slice(0, 2), [[0, 2, 2], [2]]);
  const o = overAt(await f.now(), ref, undefined, shots[0])!, html = overBlock(f.id, "s1:0", o);
  assert.ok(html.includes(COUNT_OFF) && html.includes("It goes up on this shot: “Times it changes”, 2 after it."), html.slice(html.indexOf("count"), 400));
  await changeOver(f.db, project, await f.plan(), ref, { does: "count-off", text: "", on: "", k: 0 });
  assert.ok(overBlock(f.id, "s1:0", overAt(await f.now(), ref, undefined, (await f.shots())[0])!).includes(`>${COUNT_ON}</button>`));
});

test("a change to it is said as one", () => {
  const w = (asks: string[], t: string) => ({ asks, shots: [{ k: "s1:0", t, d: 4 }] });
  assert.deepEqual(filmChanges(w([], "A line."), w(["[running count: Lies]"], "A line.\n[count up]"), 9).steps.map((s) => s.says), ["Keeps a count on the screen: “Lies”", "The count goes up on it"]);
  assert.deepEqual(filmChanges(w(["[running count: Lies]"], "A line.\n[count up]"), w([], "A line."), 9).steps.map((s) => s.says), ["Takes the count off the screen", "The count no longer goes up on it"]);
});
