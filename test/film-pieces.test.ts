/**
 * DRAWN FROM SCRATCH (decision 274). In the person's terms: somebody's Claude
 * writes the code for something that was never in Aldershot, looks at it, puts
 * it in, and it is in the video, timed to the words, drawn again when they
 * change, and taken off in one press with what was there before back.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { addPiece, askPieces, facesIn, fontAsked, fontsFor, piecesLeft, runPieces, shapesOf, TheirCode, wordTimes, type Drawer, type ToDraw, withPieces } from "../src/film-pieces.ts";
import { hasPicture } from "../src/film-needs.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { putBack, scriptsBefore, swapIn } from "../src/film-swap-store.ts";
import { copyFilm } from "../src/film-versions.ts";
import { filmScript } from "../src/film-write.ts";
import { HOW_TO_DRAW } from "../src/how-to-draw.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=aaaaaaaaaaa", CODE = "export function draw(t, f) { f.clips[0]; }", PLAIN = "export function draw(t, f) { f.stage; }";
const SCRIPT = `# One\n\n[title: The door / October 2026 | 3 seconds]\n\nHe tried the door, and then it fell apart.\n[clip: The door | ${V} | 0:10-0:16 | A | free]\n[on screen: It fell | on "fell"]\n\nNobody came to look.\n[clip: The street | ${V} | 0:20-0:25 | A | free]`;
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.prepare("INSERT INTO v2_users (id, email, plan, created_at) VALUES ('u1', 'a@x.test', 'free', 1)").run();
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "The door", script: SCRIPT });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), shots = async (): Promise<PlayShot[]> => shotsNow(await now()).filter((s) => s.section), section = (await now()).film.sections[0]!.id;
  for (const i of [1, 2]) await addFilmClip(db, { projectId: id, ref: { section, i }, key: `u/u1/films/${id}/c${i}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: i * 10_000, stock: { credit: "A", url: V, licence: "free", note: "" } });
  const drawn: Array<{ d: ToDraw; key: string }> = [], looked: Array<{ d: ToDraw; at: number[] }> = [], by: Drawer = { async look(d, at) { looked.push({ d, at }); return { sheet: new Uint8Array([255, 216]), at, says: [] }; }, async make(d, key) { drawn.push({ d, key }); } };
  const run = async (b = by, at = Date.now) => { const n = await now(); return runPieces({ DB: db }, { userId: "u1", projectId: id }, { shots: shotsNow(n), ...(n.pieces ? { pieces: n.pieces } : {}) }, b, at); };
  const sent: unknown[] = [], s = connectServer(db, "u1", "g1", "https://x.test", null, null, undefined, async (m) => void sent.push(m), null, { get: fetch, pixabay: async () => null, claude: async () => false, draw: by }), call = async (n: string, a: object = {}) => { const r = await s.call(n, { film_id: id, ...a }); return { bad: Boolean(r.isError), text: r.content.map((c) => (c.type === "text" ? c.text : "[picture]")).join("\n") }; };
  return { raw, db, id, section, now, shots, run, drawn, looked, sent, call, by };
}

test("ACCEPTANCE: written, looked at, put in: it is drawn with the line's words and the shot's own footage, and is on the page and in the file", async () => {
  const w = await world();
  const tried = await w.call("try_drawing", { shot: 2, code: CODE, fonts: ["Abril Fatface"] });
  assert.ok(!tried.bad && /\[picture\]/.test(tried.text) && /Nothing in the film is changed/.test(tried.text), tried.text);
  assert.ok(!(await w.shots())[1]!.pieces, "and nothing was");
  const { d, at } = w.looked[0]!;
  assert.equal(at.length, 6);
  assert.deepEqual(d.ask.clips.map((c) => [c.key.endsWith("c1.mp4"), c.from]), [[true, 10]]);
  assert.deepEqual(d.ask.film.words.map((x) => x.say).join(" "), "He tried the door, and then it fell apart.");
  const put = await w.call("put_drawing", { shot: 2, name: "The door, in pieces", code: CODE, fonts: ["Abril Fatface"] });
  assert.ok(!put.bad && /“The door, in pieces” is in/.test(put.text) && w.sent.length === 1, put.text);
  const before = (await w.shots())[1]!;
  assert.equal(before.pieces![0]!.src, null);
  assert.ok(before.clip && before.notes?.length, "until it is drawn the shot is as it was");
  assert.deepEqual(await w.run(), { made: 1, failed: 0 });
  const after = (await w.shots())[1]!, n = await w.now();
  assert.match(after.pieces![0]!.src!, /^\/media\/u\/u1\/films\/.*\/drawn\/[0-9a-f]+\.mp4$/);
  assert.deepEqual(w.drawn[0]!.d.fonts, ["Abril Fatface"]);
  const plan = JSON.stringify(filmRenderPlan(shotsNow(n), { total: n.film.totalS } as never));
  assert.ok(plan.includes(`"pieces":[{"key":"${after.pieces![0]!.src!.slice(7)}"}]`), "and the encoder is sent it");
  assert.equal((await w.run()).made, 0, "drawn once");
});

test("it is drawn again when what it was drawn from changes, and not when something before it does, unless it asks where it is", async () => {
  const w = await world();
  await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 2 }, name: "A", code: PLAIN, fonts: [], through: false });
  await w.run();
  const change = async (from: string, to: string) => { await swapIn(w.db, w.id, filmScript(await w.now()).replace(from, to), "The door", Date.now(), true); };
  await change("He tried the door, and then it fell apart.", "He tried the door, and then it fell apart, all of it, and then the wall did as well.");
  assert.equal((await w.shots())[2]!.pieces![0]!.src !== null, true, "the line before it is longer, and it is the same picture");
  await change("Nobody came to look.", "Nobody at all came to look at it.");
  const s = (await w.shots())[2]!;
  assert.equal(s.pieces![0]!.src, null, "its own line is another, and it goes with the shot");
  assert.equal(s.pieces![0]!.ask.film.line, "Nobody at all came to look at it.");
  const at = async (code: string) => { await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 2 }, name: "B", code, fonts: [], through: false }); return (await w.shots())[2]!.pieces![0]!.ask.film; };
  assert.equal((await at(PLAIN)).start, undefined);
  assert.ok((await at("export function draw(t, f) { f.start + t }")).start! > 3);
});

test("a shot with no picture has one once something is made for it, and nobody asks for another", async () => {
  const w = await world();
  w.raw.prepare("DELETE FROM film_clips").run();
  const has = async () => hasPicture((await w.now()).film.sections[0]!.blocks[2]!);
  assert.equal(await has(), false);
  const id = await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 2 }, name: "A", code: PLAIN, fonts: [], through: false });
  await w.run();
  const s = (await w.shots())[2]!;
  assert.deepEqual([await has(), s.label, s.faint], [true, "", false]);
  await w.call("take_off_drawing", { id });
  assert.equal(await has(), false);
});

test("it goes with its shot into another part of the video", async () => {
  const w = await world();
  await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 2 }, name: "A", code: PLAIN, fonts: [], through: false });
  const s = filmScript(await w.now()), at = s.indexOf("Nobody came");
  await swapIn(w.db, w.id, `${s.slice(0, at)}# Two\n\n${s.slice(at)}`, "The door", Date.now(), true);
  const x = (await w.shots()).find((y) => y.sound.text === "Nobody came to look.")!;
  assert.ok(x.sceneTitle === "Two" && x.pieces?.[0]?.name === "A", JSON.stringify([x.sceneTitle, x.pieces?.length]));
});

test("one piece of code is every title, or every word on the screen: it is handed each, and what it stands in for goes once it is here", async () => {
  const w = await world();
  await addPiece(w.db, w.id, { for: "titles", name: "Titles", code: PLAIN, fonts: [], through: true });
  await addPiece(w.db, w.id, { for: "words", name: "Words", code: PLAIN, fonts: [], through: false });
  const [a, b, c] = await w.shots();
  assert.equal(a!.pieces![0]!.ask.film.title, "The door\nOctober 2026");
  assert.ok(a!.title, "the usual one, until then");
  const item = b!.pieces![0]!.ask.film.items[0]!;
  assert.ok(item.text === "It fell" && item.from > 1 && item.till > item.from && b!.pieces![0]!.through, JSON.stringify(item));
  assert.ok(b!.notes!.length === 1 && !c!.pieces);
  await w.run();
  const [a2, b2] = await w.shots();
  assert.ok(!a2!.title && !b2!.notes!.length && a2!.clip);
});

test("the look is code the others share: changed, everything that uses it is drawn again", async () => {
  const w = await world();
  await w.call("put_drawing", { shot: 2, name: "A", code: PLAIN });
  await w.run();
  const r = await w.call("put_drawing", { for: "look", name: "Torn paper", code: "export const ink = '#123';", fonts: ["Jost"] });
  assert.ok(!r.bad && /It is on 1 shot/.test(r.text), r.text);
  assert.equal(piecesLeft(await w.shots(), (await w.now()).pieces).length, 1);
  await w.run();
  assert.deepEqual([w.drawn[1]!.d.look, w.drawn[1]!.d.fonts], ["export const ink = '#123';", ["Jost"]]);
  await w.call("put_drawing", { id: (await w.now()).pieces!.list.find((p) => p.for === "look")!.id, edits: [{ was: "#123", now: "#456" }] });
  assert.equal(piecesLeft(await w.shots(), (await w.now()).pieces).length, 1, "one colour in it is enough");
});

test("one is changed by saying what to change in it, and taken off with what was there before back", async () => {
  const w = await world(), id = async (name: string) => new RegExp(`${name} \\(id (\\w+)\\)`).exec((await w.call("list_drawings")).text)?.[1];
  await w.call("put_drawing", { shot: 2, name: "First", code: PLAIN });
  const first = (await id("First"))!;
  assert.match((await w.call("put_drawing", { id: first, edits: [{ was: "nowhere", now: "x" }] })).text, /is in the code nowhere/);
  assert.match((await w.call("put_drawing", { id: first, edits: [{ was: "f", now: "x" }] })).text, /times, so it isn't clear/);
  assert.ok(!(await w.call("put_drawing", { id: first, edits: [{ was: "f.stage", now: "f.canvas()" }] })).bad);
  const now = (await w.now()).pieces!.list;
  assert.deepEqual(now.map((p) => [p.name, p.code.includes("f.canvas()"), p.ref!.i]), [["First", true, 1]]);
  await w.call("put_drawing", { shot: 2, name: "Second", code: CODE });
  assert.equal((await w.shots())[1]!.pieces![0]!.name, "Second");
  await w.call("take_off_drawing", { id: await id("Second") });
  assert.equal((await w.shots())[1]!.pieces![0]!.name, "First");
  await w.call("take_off_drawing", { id: await id("First") });
  assert.ok(!(await w.shots())[1]!.pieces);
});

test("what is wrong is said: no draw, a typeface that isn't one, a shot that isn't there, a shot with nothing to draw for, and code that broke", async () => {
  const w = await world();
  assert.match((await w.call("put_drawing", { shot: 2, name: "A", code: "const a = 1" })).text, /has to export draw/);
  assert.match((await w.call("put_drawing", { shot: 2, name: "A", code: PLAIN, fonts: ["https://x/y.woff2"] })).text, /isn't a typeface/);
  assert.match((await w.call("put_drawing", { shot: 9, name: "A", code: PLAIN })).text, /There is no shot 9/);
  assert.match((await w.call("try_drawing", { for: "titles", shot: 2, code: PLAIN })).text, /it isn't a title card/);
  assert.match((await w.call("put_drawing", { shot: 2, code: PLAIN })).text, /Give it a name/);
  await w.call("put_drawing", { shot: 2, name: "A", code: PLAIN });
  assert.deepEqual(await w.run({ ...w.by, make: async () => { throw new TheirCode("x is not defined (line 3 of the code)"); } }), { made: 0, failed: 1 });
  assert.match((await w.call("list_drawings")).text, /It couldn't be drawn: x is not defined \(line 3 of the code\)/);
  assert.equal((await w.run(w.by, () => Date.now() + 9e6)).made, 0, "wrong code isn't tried again, however long it is");
  assert.ok((await w.shots())[1]!.clip, "and the shot is as it was");
});

test("our machine failing is tried once more, later, and what it said stays with us", async () => {
  const w = await world();
  await w.call("put_drawing", { shot: 2, name: "A", code: PLAIN });
  await w.run({ ...w.by, make: async () => { throw new Error("secret detail"); } });
  assert.ok(!/secret/.test((await w.call("list_drawings")).text));
  assert.equal((await w.run()).made, 0, "not straight away");
  assert.equal((await w.run(w.by, () => Date.now() + 6 * 60_000)).made, 1);
});

test("ACCEPTANCE: the way into a shot is one file over both sides of the cut, handed both pictures; the shots are as long as they were and heard as they were", async () => {
  const w = await world(), before = await w.shots();
  assert.match((await w.call("put_drawing", { for: "cut", shot: 1, name: "A", code: CODE })).text, /first shot/);
  const put = await w.call("put_drawing", { for: "cut", shot: 3, name: "Torn across", code: CODE, before: 0.8, after: 0.4 });
  assert.ok(!put.bad, put.text);
  await w.run();
  const [, a, b] = await w.shots(), out = a!.pieces!.at(-1)!, into = b!.pieces!.at(-1)!;
  assert.deepEqual([w.drawn.length, out.src, out.mark], [1, into.src, into.mark]);
  assert.deepEqual([out.at, out.till, out.from, into.at, into.till, into.from], [Math.round((a!.dur - 0.8) * 1000) / 1000, a!.dur, 0, 0, 0.4, 0.8]);
  const { ask } = w.drawn[0]!.d;
  assert.deepEqual([ask.film.dur, ask.film.cut, ask.clips.map((c) => [c.key.slice(-6), c.from, c.lead ?? 0])], [1.2, 0.8, [["c1.mp4", Math.round((10 + a!.dur - 0.8) * 1000) / 1000, 0], ["c2.mp4", 20, 0.8]]]);
  assert.deepEqual((await w.shots()).map((s) => [s.startS, s.dur, s.sound.text]), before.map((s) => [s.startS, s.dur, s.sound.text]));
  const n = await w.now(), plan = JSON.stringify(filmRenderPlan(shotsNow(n), { total: n.film.totalS } as never));
  assert.ok(plan.includes('"at":0,"till":0.4,"from":0.8'), "and the encoder is told which part is which");
  assert.match((await w.call("list_drawings")).text, /Between two shots, into shot 3\. It is in, on 1 shot/);
});

test("it goes from and into what is drawn on the two shots, and never takes more than half of either", async () => {
  const w = await world();
  await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 1 }, name: "A", code: PLAIN, fonts: [], through: false });
  await w.run();
  const a = (await w.shots())[1]!;
  await addPiece(w.db, w.id, { for: "cut", ref: { section: w.section, i: 2 }, name: "B", code: CODE, fonts: [], through: false, span: { before: 3, after: 3 } });
  const [, x, y] = await w.shots(), p = y!.pieces![0]!;
  assert.equal(p.ask.clips[0]!.key, a.pieces![0]!.src!.slice(7));
  await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 1 }, name: "C", code: CODE, fonts: [], through: false });
  assert.ok(!(await w.shots())[2]!.pieces, "what it goes from isn't drawn yet, so it waits");
  await w.run();
  assert.ok((await w.shots())[2]!.pieces);
  assert.ok(p.from! <= x!.dur / 2 + 0.02 && p.till! <= y!.dur / 2 + 0.02);
});

test("ACCEPTANCE: one thing on several shots is told which it is and how long it has been on, and is listed, changed and taken off as one", async () => {
  const w = await world(), GROWS = "export function draw(t, f) { f.gone + t }";
  const r = await w.call("put_drawing", { shots: [3, 2], name: "The map", code: GROWS });
  assert.ok(!r.bad && /on 2 shots/.test(r.text), r.text);
  const on = async () => (await w.shots()).flatMap((s) => (s.pieces ?? []).map((p) => [p.ask.film.step, p.ask.film.steps, p.ask.film.gone]));
  const [, b] = await w.shots();
  assert.deepEqual(await on(), [[1, 2, 0], [2, 2, b!.dur]]);
  const list = (await w.call("list_drawings")).text, id = /id (\w+)/.exec(list)![1]!;
  assert.equal(list.split("The map").length, 2);
  assert.match(list, /On shots 2, 3\./);
  await w.call("put_drawing", { id, edits: [{ was: "f.gone", now: "f.gone * 2" }] });
  assert.deepEqual((await w.now()).pieces!.list.map((p) => [p.code.includes("* 2"), p.ref!.i]), [[true, 1], [true, 2]]);
  await w.call("take_off_drawing", { id: (await w.now()).pieces!.list[1]!.id });
  assert.equal((await w.now()).pieces, undefined);
  assert.match((await w.call("put_drawing", { shots: [2, 9], name: "x", code: GROWS })).text, /There is no shot 9/);
});

test("ACCEPTANCE: a sequence over two lines knows every word of both on one clock, and a line that changes has all of it drawn again to fit", async () => {
  const w = await world();
  await w.call("put_drawing", { shots: [2, 3], name: "The robots take over", code: "export function draw(t, f) { f.run.words; f.gone + t; f.words }" });
  const at = async () => (await w.shots()).flatMap((s) => (s.pieces ?? []).map((p) => ({ p, s }))), [a, b] = await at(), run = a!.p.ask.film.run!;
  assert.deepEqual(run, b!.p.ask.film.run, "the same for both");
  assert.deepEqual([run.dur, run.shots.map((x) => [x.from, x.dur])], [a!.s.dur + b!.s.dur, [[0, a!.s.dur], [a!.s.dur, b!.s.dur]]]);
  assert.deepEqual(run.words.map((x) => x.say), [...a!.p.ask.film.words, ...b!.p.ask.film.words].map((x) => x.say));
  const last = run.words.at(-1)!, own = b!.p.ask.film.words.at(-1)!;
  assert.ok(Math.abs(last.from - (a!.s.dur + own.from)) < 0.002, `${last.from}`);
  /* The second line takes a second longer to say: the first shot's part is timed to it too. */
  const now = await w.now(), plain = (await w.shots()).map(({ pieces: _p, ...s }) => s), later = withPieces(plain.map((s) => ({ ...s, dur: s.startS === b!.s.startS ? s.dur + 1 : s.dur, startS: s.startS > b!.s.startS ? s.startS + 1 : s.startS })), now.film, now.pieces, now.takes);
  assert.notEqual(later.flatMap((s) => s.pieces ?? [])[0]!.mark, a!.p.mark);
  /* One that doesn't ask isn't drawn again for it. */
  const own2 = await world();
  await own2.call("put_drawing", { shots: [2, 3], name: "Plain", code: "export function draw(t, f) { f.words }" });
  assert.ok((await own2.shots()).flatMap((s) => s.pieces ?? []).every((p) => p.ask.film.run === undefined));
});

test("real places come with their real shapes, and one nobody can find is said", async () => {
  const got = await shapesOf(["Oklahoma", "Dalhart, Texas"], async () => [-102.52, 36.06]);
  assert.ok(got["Oklahoma"]!.rings![0]!.length > 10 && Math.abs(got["Oklahoma"]!.at[0] + 98) < 2);
  assert.deepEqual(got["Dalhart, Texas"], { at: [-102.52, 36.06] });
  await assert.rejects(shapesOf(["Atlantis"], async () => null), /couldn't be found on a map/);
});

test("nobody else's: another person can't read it, try on it, put on it or take off it", async () => {
  const w = await world(), them = connectServer(w.db, "u2", "g2", "https://x.test", null, null, undefined, async () => {}, null, { get: fetch, pixabay: async () => null, claude: async () => false, draw: w.by });
  const pid = await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 1 }, name: "A", code: PLAIN, fonts: [], through: false });
  for (const [n, a] of [["list_drawings", {}], ["try_drawing", { shot: 2, code: PLAIN }], ["put_drawing", { shot: 2, code: PLAIN, name: "x" }], ["take_off_drawing", { id: pid }]] as const) assert.equal((await them.call(n, { film_id: w.id, ...a })).isError, true, n);
  assert.equal((await w.now()).pieces!.list.length, 1);
});

test("it goes with the film: into a copy, drawn already, and back with the script before", async () => {
  const w = await world();
  await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 2 }, name: "A", code: PLAIN, fonts: [], through: false });
  await w.run();
  w.raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('copy', 'u1', 'Copy', 'film', 1, 1)").run();
  assert.ok(await copyFilm(w.db, w.id, "copy"));
  const c = await filmNow(w.db, "copy", (await getFilmPlan(w.db, "copy"))!);
  assert.ok(shotsNow(c).find((s) => s.pieces)?.pieces![0]!.src);
  await swapIn(w.db, w.id, "# Other\n\nSomething else entirely is said here.", "The door", Date.now(), true);
  assert.ok(!(await w.shots()).some((s) => s.pieces));
  await putBack(w.db, w.id, (await scriptsBefore(w.db, w.id))[0]!.id);
  assert.ok((await w.shots())[2]!.pieces![0]!.src);
});

test("asked for once while somebody is at it", async () => {
  const w = await world(), sent: unknown[] = [];
  await addPiece(w.db, w.id, { for: "shot", ref: { section: w.section, i: 1 }, name: "A", code: PLAIN, fonts: [], through: false });
  const left = piecesLeft(await w.shots(), (await w.now()).pieces);
  for (let n = 0; n < 2; n++) await askPieces(w.db, async (m) => sent.push(m), "u1", w.id, left);
  assert.equal(sent.length, 1);
});

test("words are timed to the recording where there is one, and spread by their length where there isn't", () => {
  const even = wordTimes("a bbbb cc", 3, null), said = wordTimes("a bbbb cc", 3, (x) => 1 + x);
  assert.deepEqual(even.map((w) => w.from), [0, 0.6, 2.1]);
  assert.ok(even.at(-1)!.to === 3 && said[0]!.from === 1);
});

test("a typeface is fetched once and kept; its Latin letters, and nothing that isn't Google's own file", async () => {
  const css = `/* cyrillic */\n@font-face { font-family: 'Abril Fatface'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/s/a/c.woff2) format('woff2'); unicode-range: U+0400; }\n/* latin */\n@font-face { font-family: 'Abril Fatface'; font-style: normal; font-weight: 400; src: url(https://fonts.gstatic.com/s/a/b.woff2) format('woff2'); unicode-range: U+0000-00FF; }\n/* latin */\n@font-face { font-family: 'X'; src: url(https://evil.example/b.woff2); }`;
  assert.deepEqual(facesIn(css).map((f) => [f.family, f.weight, f.range]), [["Abril Fatface", "400", "U+0000-00FF"]]);
  const held = new Map<string, string>(), media = { get: async (k: string) => (held.has(k) ? { json: async () => JSON.parse(held.get(k)!) } : null), put: async (k: string, v: string) => void held.set(k, v) } as unknown as R2Bucket, asked: string[] = [];
  const get = (async (u: string) => { asked.push(u); return u.includes("css2") ? new Response(css) : new Response(new Uint8Array([1, 2])); }) as unknown as typeof fetch;
  assert.equal((await fontsFor(media, ["Abril Fatface"], get))[0]!.data, "AQI=");
  await fontsFor(media, ["Abril Fatface", "Abril Fatface"], get);
  assert.equal(asked.length, 2);
  assert.deepEqual(["Inter:wght@400;700", "Archivo:wdth,wght@62..125,100..900", "a&family=b", "../x", ""].map((f) => Boolean(fontAsked(f))), [true, true, false, false, false]);
  await assert.rejects(fontsFor(undefined, ["Nope"], (async () => new Response("", { status: 400 })) as never), TheirCode);
});

test("what somebody's Claude is told is what the machine does", () => {
  const page = readFileSync("drawing/page.js", "utf8");
  for (const m of HOW_TO_DRAW.matchAll(/\bf\.([a-zA-Z]+)/g)) {
    const name = m[1]!, given = ["w", "h", "dur", "line", "words", "items", "title", "section", "cut", "places", "world", "step", "steps", "gone", "run", "footage", "credit", "start", "n", "of", "total", "shots"];
    assert.ok(given.includes(name) || new RegExp(`\\b${name}[:,]|f\\.${name}\\s*=|f\\.${name} \\?\\?=`).test(page), `f.${name} is in what it is told and not in the machine`);
  }
});
