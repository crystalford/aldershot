/**
 * SOMEBODY PICKED OUT OF THE PICTURE, AND NAMED (decision 155).
 *
 * Acceptance in the person's terms: I write that they are to be outlined or
 * lifted, on a word, and it comes on that word and not before; until they
 * have been cut out the picture is as it was and the page says so; a name
 * goes on whoever it is and where they go; and the file is made by the
 * numbers the page draws with.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { GRID_COLS, GRID_ROWS, PICKED, picked, wantsCutout } from "../src/film-cutout.ts";
import { applyEdits, CANT, quickEdit, type Edit } from "../src/film-edit.ts";
import { drawnMark, markOf, markSvg, type MarkedOn } from "../src/film-mark.ts";
import { noOver, overOf, overSays } from "../src/film-over.ts";
import { pictureLints } from "../src/film-picture-lints.ts";
import { playerShots, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap } from "../src/film-swap-store.ts";
import { filmChanges, watchFilm } from "../src/film-watch.ts";
import { filmScript } from "../src/film-write.ts";
import { toFind } from "../src/film-words.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { overBlock, THEM_ASK, THEM_IS } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=vote0000000", LINE = "She had an answer for all of it and none of it was true.", CLIP = `[clip: Her in the hall | ${V} | 0:10-0:15 | A | free]`;
async function film(under: string, line = LINE, clip = CLIP) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "T", script: `# One\n\n${line}\n${clip}${under}\n\nAnd that was all.` });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) await addFilmClip(db, { projectId: id, ref: w.ref, key: "her.mp4", mime: "video/mp4", durMs: 60_000, startMs: 10_000, stock: { credit: "A", url: w.find.url, licence: "free", note: "" } });
  return { raw, db, id, now, plan: async () => (await getFilmPlan(db, id))!, shots: async (): Promise<PlayShot[]> => { const x = await now(); return playerShots(x.film, x, x.wide).filter((s) => s.section); } };
}
/** She has been cut out of the clip: down the middle of it. */
const cutOut = (f: { raw: DatabaseSync; id: string }): void => { f.raw.prepare("INSERT INTO film_cutouts (project_id, r2_key, from_s, till_s, out_key, w, h, grid, made_at) VALUES (?, 'her.mp4', 0, 60, 'cut.mp4', 960, 540, ?, 1)").run(f.id, Array.from({ length: GRID_ROWS }, () => "0".repeat(12) + "9".repeat(8) + "0".repeat(GRID_COLS - 20)).join("")); };

test("ACCEPTANCE: a line comes round her on the word I said, once she is cut out, and the file is made by the page's numbers", async () => {
  for (const as of ["outline", "lift"] as const) {
    const f = await film(`\n[${as}: them | on "none"]`);
    let [s] = await f.shots();
    assert.deepEqual([s.cutout, s.cutWhy, Boolean(s.cutAsk)], [undefined, "waiting", true]);
    cutOut(f);
    [s] = await f.shots();
    assert.equal(s.cutout!.them!.as, as);
    assert.ok(s.cutout!.them!.at > 1.5 && s.cutout!.them!.at < s.dur - 0.4, `on “none”, not at the start: ${s.cutout!.them!.at}`);
    const c = filmRenderPlan(await f.shots()).cuts[0].cutout!;
    assert.deepEqual(c.them, { as, at: s.cutout!.them!.at, comes: PICKED.comes, ...PICKED[as] });
  }
  const plain = await film(`\n[outline: them]`);
  cutOut(plain);
  assert.equal((await plain.shots())[0].cutout!.them!.at, 0, "with no word, from the start");
  assert.deepEqual([picked(-1), picked(0), picked(PICKED.comes), picked(9)], [0, 0, 1, 1]);
  assert.ok(picked(PICKED.comes / 2) > 0.8, "quick, and then slowing");
});

test("ACCEPTANCE: the script says it back, and put in again it changes nothing", async () => {
  const f = await film(`\n[outline: them | on "none"]\n[label: the face | "Her neighbour / said she saw nothing" | on "answer"]`), t = filmScript(await f.now());
  assert.ok(t.includes('[outline: them | on "none"]') && t.includes('[label: the face | "Her neighbour / said she saw nothing" | on "answer"]'), t);
  const seen = (await seeSwap(f.db, f.id, t, "T"))!;
  assert.equal(seen.changes, false);
  assert.equal((await seeSwap(f.db, f.id, t.replace("[outline: them", "[lift: them"), "T"))!.changes, true);
});

test("what can't be read is said, with what to write", () => {
  const bad = (t: string): string => { try { scriptToFilm({ title: "T", script: `# T\n\n${LINE}\n${CLIP}\n${t}` }); } catch (e) { return (e as Error).message; } return ""; };
  assert.match(bad("[outline: the lamp]"), /goes on whoever is in the clip: write \[outline: them\]/);
  assert.match(bad("[lift: them | slowly]"), /which word it comes up on/);
  assert.match(bad('[lift: them | on "never"]'), /“never” isn’t in the words above \[lift: them\]/);
  assert.match(bad("[lift: them]\n[outline: them]"), /Keep one/);
  assert.match(bad("[label: the face]"), /needs what it says/);
  assert.equal(bad("[outline: her]"), "");
});

test("a word it is to land on is looked for in what somebody in a clip says, though the clip was told to be exactly there", async () => {
  const heard = (under: string) => film(under, `"I never said that."`, CLIP.replace("]", " | own sound | exact]")).then(async (f) => { f.raw.prepare("UPDATE film_clips SET own_sound = 1, look = '{\"exact\":true,\"stop\":15}'").run(); const x = await f.now(); return toFind(x.film, x.clips).length; });
  assert.deepEqual([await heard(""), await heard(`\n[lift: them | on "never"]`)], [0, 1]);
});

test("a rule holds only what it can: one of the two ways, a word, and a name that says something", () => {
  assert.deepEqual(overOf({ them: { as: "lift", on: "none" } }), { them: { as: "lift", on: "none" } });
  for (const v of [{ as: "glow" }, { as: "lift", on: "" }, { as: "lift", at: 2 }, "lift"]) assert.equal(overOf({ them: v }), null, JSON.stringify(v));
  assert.deepEqual([wantsCutout({ them: { as: "outline" } }), wantsCutout({})], [true, false]);
  assert.deepEqual([noOver({ them: { as: "lift" } }), noOver({})], [false, true]);
  assert.deepEqual(overSays({ them: { as: "lift" } }), ["[lift: them]"]);
  assert.equal(markOf({ shape: "label", at: "face" }), null);
  assert.ok(markOf({ shape: "label", at: [62, 40], text: "The door" }));
});

const on = (o: Partial<MarkedOn> = {}): MarkedOn => ({ dur: 5, box: [0, 0, 1, 1], push: 0, closer: [], from: 0, rate: 1, ...o });
const say = (m: Parameters<typeof drawnMark>[0], t: number, o?: Partial<MarkedOn>): string => markSvg([drawnMark(m, 0, on(o))!], t, "Sans");
test("a name: a dot, then its line, then the words, on the side there is room, all of it on the screen", () => {
  const text = "Her neighbour / said she saw nothing", at = (x: number, y: number) => say({ shape: "label", at: [x, y], text }, 2);
  assert.ok(!say({ shape: "label", at: [60, 50], text }, 0.1).includes("<text"), "nothing is said before the line has got there");
  const s = at(60, 50), xs = [...s.matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-size="(\d+)"[^>]*>([^<]+)/g)].map((m) => [Number(m[1]), Number(m[2]), Number(m[3]), m[4]] as const);
  assert.deepEqual(xs.map((x) => x[3]), ["Her neighbour", "said she saw nothing"]);
  assert.ok(xs[0][2] > xs[1][2], "what is after the slash is smaller");
  assert.ok(xs[0][0] < 0.6 * 960, "to the left, where there is more room");
  assert.ok(Number(/<text x="([\d.]+)"/.exec(at(20, 50))![1]) > 0.2 * 960, "and to the right of something on the left");
  assert.ok(xs[0][1] < 270, "above it");
  assert.ok(Number(/<text x="[\d.]+" y="([\d.]+)"/.exec(at(60, 10))![1]) > 0.1 * 540, "and under something at the top");
  for (const [x, y] of [[1, 1], [99, 1], [1, 99], [99, 99], [50, 50], [50, 12]]) for (const m of at(x, y).matchAll(/<text x="([\d.]+)" y="([\d.]+)"[^>]*font-size="(\d+)"/g)) assert.ok(Number(m[1]) >= 0 && Number(m[1]) < 960 - 200 && Number(m[2]) - Number(m[3]) >= 0 && Number(m[2]) <= 540, `${x} ${y}: ${m[0]}`);
  assert.ok(say({ shape: "label", at: [50, 50], text: "A <b> & c" }, 2).includes("A &lt;b&gt; &amp; c"));
});

test("on the shot's page: one press puts it on, on a word; another way takes its place; and it comes off", async () => {
  const f = await film(""), ref = { section: "s1", i: 0 }, ask = async (does: string, more: Record<string, unknown> = {}) => changeOver(f.db, { id: f.id, title: "T" }, await f.plan(), ref, { does, text: "", on: "", k: 0, ...more });
  const has = async () => (await f.now()).film.sections[0].blocks[0].own?.over ?? {};
  assert.equal(await ask("outline", { on: "none" }), null);
  assert.deepEqual((await has()).them, { as: "outline", on: "none" });
  await ask("lift");
  assert.deepEqual((await has()).them, { as: "lift" });
  assert.equal(await ask("lift", { on: "nowhere" }), "words");
  const html = overBlock("p1", "s1:0", { ...overAt(await f.now(), ref)! });
  assert.ok(html.includes(THEM_ASK) && html.includes(THEM_IS.lift));
  await ask("them-off");
  assert.equal((await has()).them, undefined);
  assert.equal(await ask("label-face"), "name", "a name with nothing in it");
  await ask("label-face", { text: "Her neighbour" });
  await ask("label", { text: "The door", place: [20, 30, 16] });
  assert.deepEqual((await has()).marks, [{ shape: "label", at: "face", text: "Her neighbour" }, { shape: "label", at: [20, 30], text: "The door" }]);
});

test("asked for in words, for nothing, and only where it can be done", async () => {
  const f = await film(""), w = watchFilm(await f.now()), q = (t: string) => quickEdit(t, w, 1);
  assert.deepEqual(q("draw a line round her"), { shot: 1, do: "outline" });
  assert.deepEqual(q("outline him on “none”"), { shot: 1, do: "outline", on: "none" });
  assert.deepEqual(q("lift her off the background"), { shot: 1, do: "lift" });
  assert.deepEqual(q("label her “The neighbour”"), { shot: 1, do: "label", text: "The neighbour" });
  const go = (e: Edit, from = w) => applyEdits(from, [e]), one = go({ shot: 1, do: "outline", on: "none" });
  assert.ok(one.script.includes('[outline: them | on "none"]'));
  assert.deepEqual([go({ shot: 2, do: "lift" }).cant[0].why, go({ shot: 1, do: "lift", on: "nowhere" }).cant[0].why, go({ shot: 1, do: "label" }).cant[0].why], [CANT.clip, CANT.words, CANT.words]);
  const g = await film(`\n[outline: them]`), v = watchFilm(await g.now()), other = go({ shot: 1, do: "lift" }, v).script;
  assert.ok(other.includes("[lift: them]") && !other.includes("[outline"));
  assert.ok(!go({ shot: 1, do: "undo_move", text: "outline" }, v).script.includes("[outline"));
  assert.deepEqual(filmChanges(w, v, 9).steps.map((x) => x.says), ["Draws a line round them"]);
});

test("used over and over it is said to be worn", async () => {
  const f = await film(`\n[outline: them]`);
  cutOut(f);
  const [s] = await f.shots(), many = (n: number) => pictureLints(Array.from({ length: n }, (_, k) => ({ ...s, startS: k * 100, shot: k + 1 }))).filter((x) => x.kind === "worn").map((x) => x.text);
  assert.deepEqual(many(2), []);
  assert.match(many(3)[0], /picks somebody out 3 times/);
});
