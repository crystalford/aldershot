/**
 * TRIMMING A LINE YOU'VE RECORDED (decision 225), in the person's terms: I
 * take words out of the middle and the gap closes; a long pause gets shorter;
 * the line, its captions and its pictures follow; I can put any of it back,
 * and it is as I said it; and nobody else's words are ever cut.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
// @ts-expect-error the container's own file has no types
import { joined, settle, trimAsk, TRIM_CROSS, TRIM_RATE, wavOf } from "../container/trim.mjs";
import { shotsNow } from "../src/film-player.ts";
import { addFilmTake } from "../src/film-takes.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { movedTo, pausesIn, planTrim, readWant, runTrims, saidOf, textWithout, toTrim, trimProblem, TRIM_NO, TRIM_WRONG, WORTH_S, type TrimMachine } from "../src/film-trim.ts";
import { scriptWords } from "../src/take.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const near = (a: number, b: number, by = 0.002) => assert.ok(Math.abs(a - b) <= by, `${a} should be ${b}`);
/** A word every half second, 0.3 s long, from 0.5 s in; `after` puts a longer quiet after some of them. */
const timed = (text: string, after: Record<number, number> = {}) => { let t = 0.5; return scriptWords(text).map((w, i) => { const s = t, e = t + 0.3; t = e + (after[i] ?? 0.2); return { w, s: Math.round(s * 1000) / 1000, e: Math.round(e * 1000) / 1000 }; }); };

test("the sound: the parts that stay are joined with no click, the word that goes is gone, and where each part ended up is said", () => {
  const rate = TRIM_RATE, hz = [220, 330, 440], sound = new Int16Array(rate * 2);
  hz.forEach((f, k) => { for (let i = 0; i < rate * 0.3; i++) sound[Math.round((0.2 + k * 0.5) * rate) + i] = Math.round(9000 * Math.sin((i / rate) * 2 * Math.PI * f)); });
  const { sound: out, parts } = joined(sound, [[0.1, 0.6], [1.1, 1.7]]);
  assert.equal(parts.length, 2);
  near(out.length / rate, parts.reduce((n: number, [a, b]: number[]) => n + b - a, 0) - TRIM_CROSS, 0.0001);
  /* How much of each tone is in it. */
  const has = (f: number): number => { let a = 0, b = 0; for (let i = 0; i < out.length; i++) { a += out[i] * Math.sin((i / rate) * 2 * Math.PI * f); b += out[i] * Math.cos((i / rate) * 2 * Math.PI * f); } return Math.hypot(a, b) / out.length; };
  assert.ok(has(220) > 500 && has(440) > 500 && has(330) < has(220) / 20, "the middle one is gone");
  /* A click is a jump from one sample to the next bigger than any tone here makes. */
  const most = Math.max(...sound.slice(1).map((x, i) => Math.abs(x - sound[i])));
  assert.ok(Math.max(...[...out].slice(1).map((x, i) => Math.abs(x - out[i]))) <= most * 1.05);
  assert.equal(wavOf(out).length, 44 + out.length * 2);
});

test("joined in the middle of a sound, where the two sides meet at their furthest apart, it still doesn't click; and where there is a quieter moment beside it, that is where it is cut", () => {
  const rate = TRIM_RATE, tone = Int16Array.from({ length: rate * 2 }, (_, i) => Math.round(9000 * Math.sin((i / rate) * 2 * Math.PI * 200))), jump = (x: Int16Array) => Math.max(...[...x].slice(1).map((v, i) => Math.abs(v - x[i])));
  /* A quarter of a turn past the top on one side, the bottom on the other. */
  const { sound } = joined(tone, [[0.1, 0.50125], [1.00375, 1.5]]);
  assert.ok(jump(sound) < jump(tone) * 2, `${jump(sound)} against ${jump(tone)}`);
  const dip = tone.map((v, i) => (i > 0.515 * rate && i < 0.525 * rate ? 0 : v)), { parts } = joined(dip, [[0.1, 0.5], [1, 1.5]]);
  near(parts[0][1], 0.52, 0.003);
});

test("an end put a little inside a word is moved to the quiet beside it, and never past the other end", () => {
  const rate = TRIM_RATE, sound = new Int16Array(rate * 2).fill(0);
  for (let i = 0; i < rate * 2; i++) sound[i] = i > 0.58 * rate && i < 0.62 * rate ? 0 : Math.round(6000 * Math.sin(i / 20));
  const [[, a], [b]] = settle(sound, [[0.1, 0.57], [0.9, 1.5]]);
  assert.ok(a / rate >= 0.58 && a / rate <= 0.62, `${a / rate}`);
  assert.ok(b >= a);
  /* Two words with nothing between them: straight on from one part to the next, and never the same moment twice. */
  const [[, c], [d]] = settle(sound, [[0.1, 1], [1, 1.5]]);
  assert.ok(d >= c);
  for (const bad of [{}, { parts: [] }, { parts: [[1, 0.5]] }, { parts: [[0, 1], [0.5, 2]] }, { parts: [[0, "x"]] }, { parts: [[-1, 1]] }, { parts: [[0, 9999]] }]) assert.equal(trimAsk(bad), null, JSON.stringify(bad));
});

test("what goes is cut between the words, and the quiet left is how it was being said", () => {
  const text = "He kept, you know, every letter. She never knew.", said = saidOf(text, timed(text, { 5: 1.5 }))!, span = { from: 0.4, to: 6 };
  assert.deepEqual(planTrim(said, [], null, span, WORTH_S), { parts: [[0.4, 6]], saves: 0 });
  const { parts } = planTrim(said, [2, 3], null, span, WORTH_S), [, kept] = [said[2], said[1]];
  assert.equal(parts.length, 2);
  /* After "kept," and before "every", with none of "you know" in either. */
  assert.ok(parts[0][1] >= kept.e && parts[0][1] <= said[2].s && parts[1][0] >= said[3].e && parts[1][0] <= said[4].s);
  near(parts[0][1] - kept.e + said[4].s - parts[1][0], 0.2);
  /* The long pause after the sentence: as much left as was asked for, and a short one isn't touched. */
  for (const air of [0.25, 0.45, 0.7]) { const p = planTrim(said, [], air, span, WORTH_S); assert.equal(p.parts.length, 2); near(p.parts[0][1] - said[5].e + said[6].s - p.parts[1][0], air); near(p.saves, 1.5 - air); }
  assert.equal(planTrim(said, [], 1.45, span, WORTH_S).parts.length, 1, "not worth a cut");
  /* The first words and the last. */
  const ends = planTrim(said, [0, 1, 8], null, span, WORTH_S).parts;
  assert.ok(ends[0][0] >= said[1].e && ends[0][0] < said[2].s && ends.at(-1)![1] > said[7].e && ends.at(-1)![1] <= said[8].s);
  assert.deepEqual(planTrim(said, said.map((_, k) => k), null, span, WORTH_S).parts, []);
});

test("the line reads right with the words out of it", () => {
  const out = (text: string, gone: number[]) => textWithout(saidOf(text, timed(text))!, gone);
  assert.equal(out("He kept, you know, every letter.", [2, 3]), "He kept, every letter.");
  assert.equal(out("He kept every letter, all of them.", [4, 5, 6]), "He kept every letter.");
  assert.equal(out("So he kept every letter.", [0]), "He kept every letter.");
  assert.equal(out("He left. Well, she knew.", [2]), "He left. She knew.");
  assert.equal(out("He kept every letter — every one.", [5, 6]), "He kept every letter.");
  assert.equal(out("“Well I kept it.”", [0]), "“I kept it.”");
  assert.equal(out("He left, and she knew.", [3, 4]), "He left, and.");
  assert.equal(out("It’s a well-known one.", [2]), "It’s a one.");
  assert.equal(saidOf("He kept it.", timed("He kept")), null, "words and times that don't go together");
});

const V = "https://www.youtube.com/watch?v=aaaaaaaaaaa";
async function film(script: string) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "F", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), files = new Map<string, unknown>(), asked: Array<{ key: string; parts: Array<[number, number]> }> = [];
  const machine: TrimMachine = async (key, parts) => { asked.push({ key, parts }); return { bytes: new Uint8Array([1]), parts }; };
  let t = Date.now() + 1000;
  const record = async (at: string, after: Record<number, number> = {}, more: { mime?: string; voice?: object } = {}) => {
    const [s, i] = at.split(":"), text = (await now()).film.sections.find((x) => x.id === s)!.blocks[Number(i)].sound.text, words = timed(text, after), end = words.at(-1)!.e;
    const take = await addFilmTake(db, { projectId: id, ref: { section: s, i: Number(i) }, r2Key: `u/u1/films/${id}/take-${at}.wav`, durMs: Math.round(end * 1000) + 500, mime: more.mime ?? "audio/wav" }, (t += 100));
    raw.prepare("UPDATE film_takes SET verdict = 'matches', words = ?, measured_ms = ?, voice = ? WHERE id = ?").run(JSON.stringify(words), Math.round((end - 0.5) * 1000), more.voice ? JSON.stringify({ ...more.voice, says: text }) : null, take);
  };
  const env = { DB: db, MEDIA: { put: async (k: string, b: unknown) => void files.set(k, b) } as unknown as R2Bucket };
  const run = (...wants: Array<{ at: string; out?: number[]; air?: number | null }>) => runTrims(env, "u1", id, wants.map((w) => ({ out: [], air: null, ...w })), machine, undefined, () => (t += 100));
  return { raw, db, id, now, record, run, files, asked };
}

test("ACCEPTANCE: words come out of a recorded line; its shot, its words and its picture on a word follow; and put back, it is the recording as it was", async () => {
  const f = await film(`He kept, you know, every letter she wrote.\n[clip: The box | ${V} | 0:10-0:20 | A | free]\n[to black: on "wrote"]\n\nShe never knew.`);
  await f.record("s1:0", { 1: 1 });
  const was = shotsNow(await f.now())[0], lineWas = (await f.now()).film.sections[0].blocks[0].sound.text;
  assert.deepEqual(await f.run({ at: "s1:0", out: [2, 3] }), { done: 1, wrong: [] });
  let n = await f.now(), s = shotsNow(n)[0];
  assert.equal(n.film.sections[0].blocks[0].sound.text, "He kept, every letter she wrote.");
  assert.ok(s.sound.take!.includes("/trim-") && f.files.has(s.sound.take!.replace("/media/", "")));
  assert.ok(s.dur < was.dur - 1, `${was.dur} ${s.dur}`);
  assert.deepEqual([s.label, s.credit], [was.label, was.credit], "what is seen on it is still on it");
  /* The word a move waits for is where it is said now. */
  const take = n.takes.filter((x) => x.ref.section === "s1" && x.ref.i === 0).at(-1)!, wrote = take.words!.at(-1)!;
  assert.equal(wrote.w, "wrote");
  assert.ok(Math.abs(s.fade!.from - wrote.s) < 0.35, `${s.fade!.from} ${wrote.s}`);
  assert.deepEqual(take.words!.map((w) => w.w), scriptWords("He kept, every letter she wrote."));
  assert.ok(take.words!.every((w, k, l) => w.e >= w.s && (!k || w.s >= l[k - 1].e - 0.011)), "in order");
  /* Trimmed again, it is made from the whole recording, and what is asked for is all that is out. */
  await f.run({ at: "s1:0", out: [5, 6], air: 0.45 });
  assert.equal(f.asked.length, 2);
  assert.ok(f.asked.every((a) => a.key.endsWith("/take-s1:0.wav")));
  n = await f.now();
  assert.equal(n.film.sections[0].blocks[0].sound.text, "He kept, you know, every wrote.");
  assert.equal(f.asked[1].parts.length, 3, "the pause after “kept” as well");
  /* Asked for what it is already, nothing is made; put back, nothing is either: the recording itself is on top. */
  await f.run({ at: "s1:0", out: [5, 6], air: 0.45 });
  await f.run({ at: "s1:0" });
  assert.equal(f.asked.length, 2);
  n = await f.now(); s = shotsNow(n)[0];
  assert.equal(n.film.sections[0].blocks[0].sound.text, lineWas);
  assert.deepEqual([s.sound.take, s.sound.from, s.sound.to, s.dur], [was.sound.take, was.sound.from, was.sound.to, was.dur]);
  assert.equal(toTrim(n, "s1:0") instanceof Object && (toTrim(n, "s1:0") as { base: { out: number[] } }).base.out.length, 0);
});

test("a move that waits for a word that is going is said before any sound is touched, and nothing changes", async () => {
  const f = await film(`He kept every letter.\n[clip: The box | ${V} | 0:10-0:20 | A | free]\n[to black: on "letter"]`);
  await f.record("s1:0");
  const before = await f.now(), out = await f.run({ at: "s1:0", out: [3] });
  assert.equal(out.done, 0);
  assert.match(out.wrong[0], /“letter” isn’t in the words above/);
  assert.equal(f.asked.length, 0);
  assert.deepEqual((await f.now()).takes, before.takes);
  assert.equal(await trimProblem(f.db, f.id, "F", before, { at: "s1:0", out: [0, 1, 2, 3], air: null }), TRIM_WRONG.all);
  assert.equal(await trimProblem(f.db, f.id, "F", before, { at: "s1:0", out: [9], air: null }), TRIM_WRONG.odd);
});

test("every long pause at once: only the lines that have one, what it saves is said, and words already out stay out", async () => {
  const f = await film("He kept every letter.\n\nShe never, ever knew.\n\nThat was all.");
  await f.record("s1:0", { 1: 1.45 }); await f.record("s1:1"); await f.record("s1:2", { 0: 0.95 });
  await f.run({ at: "s1:0", out: [2] });
  const p = pausesIn(await f.now(), 0.45);
  assert.deepEqual(p.lines, ["s1:2"]);
  near(p.saves, 0.5, 0.06);
  await f.run({ at: "s1:2", air: 0.45 });
  assert.deepEqual(pausesIn(await f.now(), 0.45).lines, []);
  assert.deepEqual(pausesIn(await f.now(), null).lines, ["s1:2"], "and back to how they were said");
  assert.equal((await f.now()).film.sections[0].blocks[0].sound.text, "He kept letter.");
});

test("nobody else's words are cut, nor a filmed line, nor one that isn't recorded or lined up yet", async () => {
  const f = await film("Nothing here yet.\n\nShe never knew.\n\nThat was all.\n\nNobody asked.");
  await editShot(f.db, f.id, (await getFilmPlan(f.db, f.id))!, { section: "s1", i: 0 }, { line: "He kept every letter." });
  await f.record("s1:0", {}, { voice: { who: "Somebody", credit: "A", url: V, licence: "free" } }); await f.record("s1:1", {}, { mime: "video/webm" }); await f.record("s1:2");
  f.raw.prepare("UPDATE film_takes SET verdict = NULL, words = NULL WHERE block = 2").run();
  const n = await f.now();
  assert.deepEqual(["s1:0", "s1:1", "s1:2", "s1:3", "nope"].map((at) => toTrim(n, at)), ["theirs", "filmed", "waiting", "none", "none"]);
  assert.deepEqual((await f.run({ at: "s1:0", out: [1] })).wrong, [TRIM_NO.theirs]);
  assert.equal(f.asked.length, 0);
});

test("what a page sends is read closely", () => {
  assert.deepEqual(readWant("s1:0", "3,1,3", "0.45"), { at: "s1:0", out: [1, 3], air: 0.45 });
  assert.deepEqual(readWant("s1:0", "", ""), { at: "s1:0", out: [], air: null });
  for (const [a, b, c] of [["s1", "", ""], ["s1:0", "x", ""], ["s1:0", "-1", ""], ["s1:0", "", "9"], [1, "", ""]]) assert.equal(readWant(a, b, c), null);
  near(movedTo(2, [[0, 1], [1.5, 3]]), 1.49);
});
