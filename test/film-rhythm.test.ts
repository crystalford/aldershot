import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { farOver, minute, ownRhythm, phraseWord, readHeard, rhythmOf, roomFor, takeOn, takenSays, type Heard, type Rhythm } from "../src/film-rhythm.ts";
import { askRhythm, archiveId, keepRhythmFile, putRhythm, rhythmAgain, rhythmArrived, rhythmNow, rhythmsOf, runRhythm, RHYTHM_PROBLEMS } from "../src/film-rhythm-store.ts";
import { isRhythmJob } from "../src/film-rhythm-job.ts";
import { breathe, ROOM_OF, roomAsk } from "../src/film-pace.ts";
import { claimNext } from "../src/home-fetch.ts";
import { createFilmFromScript, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { getWide, setRoom, setWide } from "../src/film-wide.ts";
import { asksWritten, filmAsks } from "../src/film-finish.ts";
import { filmChanges, watchFilm } from "../src/film-watch.ts";
import { becauseNow, undoAll } from "../src/film-watch-store.ts";
import { rhythmAsk, talkHref } from "../src/film-talk.ts";
import { sayToFilm } from "../src/film-talk-store.ts";
import { renderRhythm, RHYTHM_LOUD, RHYTHM_SAME, RHYTHM_USE } from "../src/ui/pages/film-rhythm.ts";

const cuts = (each: number, n: number, gap: number | null = 0.2): Heard => ({ seconds: each * n, shots: Array.from({ length: n }, (_, i): [number, number] => [i * each, (i + 1) * each]), pauses: gap === null ? [] : Array.from({ length: n }, (_, i): [number, number] => [i * each + 1, i * each + 1 + gap]) });
const url = (n: string) => `https://www.youtube.com/watch?v=${n.padEnd(11, "0")}`, clip = (n: string, more = "") => `[clip: ${n} | ${url(n)} | 0:10-0:30 | A | free${more}]`;
const LONG = "He told everybody at the office he had never been late, and every single one of them had seen him run for the lift that same morning with his coat still open.";
const SCRIPT = `${LONG}
${clip("desk")}

[quiet: The empty street | ${url("street")} | 0:05-0:17 | A | free]

They gave up on him.
${clip("queue")}

"I have never once been late for anything in my life, and anybody who says that I have been is a liar and I will tell them so to their face today."
${clip("him", " | own sound | hold 1.5")}

${LONG.replace("everybody", "nobody")}
${clip("door")}
[then: hall | ${url("hall")} | 0:20-0:24 | A | free]
[then: lift | ${url("lift")} | 0:20-0:24 | A | free]
[then: road | ${url("road")} | 0:20-0:24 | A | free]`;
async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Late", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), seen = async () => watchFilm(await now());
  return { raw, db, id, project: { id, title: "Late" }, now, seen };
}
const FAST = rhythmOf(cuts(2.5, 40, 0.15))!;

test("a video's rhythm is how long its pictures stay and how much quiet is left, and one that is hardly cut has none", () => {
  assert.deepEqual({ ...FAST, first: FAST.first.length }, { seconds: 100, shots: 40, shotS: 2.5, shortS: 2.5, longS: 2.5, openS: 2.5, quietS: 0.15, first: 24 });
  assert.equal(rhythmOf(cuts(60, 5)), null);
  assert.equal(rhythmOf(cuts(3, 40, null))!.quietS, null, "music all the way through is no pauses, and isn't said to be none");
  assert.equal(rhythmOf({ ...cuts(3, 40), pauses: null })!.quietS, null);
  assert.equal(minute([50, 20, 5]).reduce((a, b) => a + b, 0), 60);
  assert.deepEqual([readHeard({ v: 1, seconds: 3, shots: [[0, 3]], pauses: null }) !== null, readHeard({ v: 1, seconds: 3, shots: [[3, 0]], pauses: null }), readHeard({ v: 2, seconds: 3, shots: [] }), readHeard(null)], [true, null, null, null]);
});

test("ACCEPTANCE: a film takes on what it can: less room, a long line that jumps in on a phrase, a quiet shot brought down; and says what has nothing to cut to", async () => {
  const f = await film(), a = await f.seen(), t = takeOn(a, FAST);
  assert.equal(t.room, "tight");
  assert.deepEqual(t.edits.map((e) => [e.shot, e.do]), [[1, "closer"], [2, "shorter"]], "the short line, the one somebody is held on in, and the one over four clips are left");
  assert.equal(t.edits[1].text, "3");
  assert.deepEqual(t.stays.map((s) => s.n), [1, 4], "in two and still long, and the one that can't be cut, are named");
  assert.match(t.edits[0].because!, /^On for \d+ seconds\. A picture in theirs is usually on for 2\.5\.$/);

  await keepRhythmFile(f.db, "u1", f.id, "r1", "Fast one.mp4", "k");
  f.raw.prepare("UPDATE film_rhythms SET rhythm = ? WHERE id = 'r1'").run(JSON.stringify(FAST));
  assert.equal(await putRhythm(f.db, f.project, "r1", Date.now() + 1000), true);
  const b = await f.seen(), { steps } = filmChanges(a, b, 12);
  assert.deepEqual(steps.map((s) => s.did), ["film", "changed", "changed"]);
  assert.equal(steps[0].says, "Less room after each line");
  assert.ok(Object.values((await becauseNow(f.db, f.id))!).every((w) => /^On for/.test(w)));
  assert.ok((await f.now()).film.totalS < 60 && ownRhythm(b).shotS <= ownRhythm(a).shotS);
  assert.equal(await putRhythm(f.db, f.project, "r1", Date.now() + 2000), false, "and again, there is nothing more to take");
  assert.equal(await putRhythm(f.db, f.project, "nope"), false);
  /* All of it back, the room as well. */
  assert.equal(await undoAll(f.db, f.project, a, Date.now() + 3000), true);
  assert.deepEqual([(await getWide(f.db, f.id)).room, (await f.seen()).shots.map((s) => s.t)], [undefined, a.shots.map((s) => s.t)]);
});

test("a slower video leaves more room and cuts nothing, and one like this film changes nothing", async () => {
  const a = await (await film()).seen(), slow = rhythmOf(cuts(20, 20, 1.2))!;
  assert.deepEqual([takeOn(a, slow).room, takeOn(a, slow).edits], ["loose", []]);
  assert.equal(takeOn(a, rhythmOf(cuts(20, 20, 0.4))!).room, null);
  assert.equal(takeOn(a, FAST, "tight").room, null, "it is that way already");
  assert.equal(roomFor({ ...FAST, quietS: null }), null);
  assert.ok(farOver(FAST) >= 3.5);
});

test("one jump in a stretch, and none on a shot with something on it already", async () => {
  const line = (n: number) => LONG.replace("the lift", `lift ${n}`);
  const near = await (await film([1, 2, 3, 4, 5].map((n) => `${line(n)}\n${clip(`c${n}`)}`).join("\n\n"))).seen(), t = takeOn(near, FAST);
  assert.deepEqual([t.edits.map((e) => e.shot), t.stays.length], [[1, 4], 5], "half a minute between them");
  const busy = await (await film([`${line(1)}\n${clip("c1")}\n[on screen: Late | on "office"]`, `${line(2)}\n${clip("c2")}\n[title: Later | 14 seconds]`].join("\n\n"))).seen();
  assert.deepEqual(takeOn(busy, FAST).edits.map((e) => e.shot), [2], "and a title is left as long as it was given");
  const stops = { ...cuts(2.5, 40, 0.15), pauses: [...Array.from({ length: 8 }, (_, i): [number, number] => [i, i + 0.2]), ...Array.from({ length: 12 }, (_, i): [number, number] => [20 + i * 5, 24 + i * 5])] };
  assert.equal(rhythmOf(stops)!.quietS, 0.2, "a stop isn't the gap between two sentences");
});

test("the word it jumps in on starts a phrase near the middle, and is in the line once", () => {
  assert.equal(phraseWord(LONG), "every");
  assert.equal(phraseWord("He never came back to the shop that week, nobody had thought to ask him why."), "nobody");
  assert.equal(phraseWord("The door the door the door."), null);
  assert.equal(phraseWord("Too short."), null);
});

test("how much room is a rule of the film: laid after a line, not where somebody is held on, and written in its script", async () => {
  const f = await film(), gaps = async () => (await f.now()).film.sections.flatMap((s) => s.blocks.map((b) => b.breath ?? 0)), was = await gaps();
  assert.equal(await setRoom(f.db, f.id, "tight"), true);
  assert.equal(await setRoom(f.db, f.id, "tight"), false);
  const is = await gaps();
  assert.ok(is[0] < was[0] && is[0] > 0, `${is[0]} is less than ${was[0]}`);
  assert.equal(is[3], was[3], "somebody held on is held as long as they were");
  assert.deepEqual(asksWritten(await getWide(f.db, f.id)), ["[room after lines: tight]"]);
  await setWide(f.db, f.id, "pace", false);
  await setRoom(f.db, f.id, "loose");
  assert.equal((await getWide(f.db, f.id)).pace, true, "asking for some of it puts the room back on");
  const r = filmAsks("[room after lines: loose]\n\nHello there.");
  assert.deepEqual("problem" in r ? r : [r.asks.room, r.script.trim()], ["loose", "Hello there."]);
  assert.match((filmAsks("[room after lines: huge]") as { problem: string }).problem, /tight, usual or loose/);
  assert.deepEqual(["less room after each line", "leave more space between the lines", "no gaps between lines", "the usual room after each line", "more space before the car wash", "give him more room"].map(roomAsk), ["tight", "loose", "tight", "usual", null, null]);
  assert.equal(ROOM_OF.usual, 1);
  assert.ok(typeof breathe === "function");
  const plan = (await getFilmPlan(f.db, f.id))!;
  await sayToFilm(f.db, f.id, { film: (await f.now()).film, targetS: plan.targetS, ceilingUsd: 1, busy: new Set(), wide: (await f.now()).wide }, "less room after each line", null);
  assert.equal((await getWide(f.db, f.id)).room, "tight");
});

test("the sample film cut like a video and all of it put back reads word for word as it did", async () => {
  const f = await film(), id = await openSampleFilm(f.db, "u2"), project = { id, title: "S" }, seen = async () => watchFilm(await filmNow(f.db, id, (await getFilmPlan(f.db, id))!)), was = await seen();
  f.raw.prepare("INSERT INTO film_rhythms (id, user_id, project_id, name, rhythm, asked_at, created_at) VALUES ('r', 'u2', ?, 'x', ?, 1, 1)").run(id, JSON.stringify(FAST));
  assert.equal(await putRhythm(f.db, project as never, "r"), true);
  assert.notDeepEqual((await seen()).shots.map((s) => s.t), was.shots.map((s) => s.t));
  assert.equal(await undoAll(f.db, project as never, was), true);
  /* A curly mark round somebody's own words and a straight one are the same mark. */
  const flat = (w: { shots: Array<{ t: string }> }): string[] => w.shots.map((s) => s.t.replace(/[“”]/g, '"'));
  assert.deepEqual(flat(await seen()), flat(was));
});

test("said under the film, with a link or without, it opens the page that measures it", async () => {
  assert.deepEqual([`cut it like this one ${url("abc")}`, "Cut mine like that video", "same pacing as this video", "cut it like a documentary", "make it look like that video", "cut this shot", "cut him like you mean it"].map(rhythmAsk), [url("abc"), null, null, undefined, undefined, undefined, undefined]);
  const f = await film(), plan = (await getFilmPlan(f.db, f.id))!, out = await sayToFilm(f.db, f.id, { film: (await f.now()).film, targetS: plan.targetS, ceilingUsd: 1, busy: new Set() }, `cut it like this one ${url("abc")}`, null);
  assert.equal(talkHref(f.id, out.go!), `/p/${f.id}/film/rhythm?url=${encodeURIComponent(url("abc"))}`);
});

test("a link goes the way it can: the Archive's now, YouTube's by the person's own computer before anything else it has, and nothing else", async () => {
  const f = await film();
  assert.equal(archiveId("https://archive.org/details/SnapOuto1951"), "SnapOuto1951");
  assert.deepEqual(await askRhythm(f.db, "u1", f.id, "https://example.com/x", true), { problem: "link" });
  assert.deepEqual(await askRhythm(f.db, "u1", f.id, url("abc"), false), { problem: "computer" });
  const arch = await askRhythm(f.db, "u1", f.id, "https://archive.org/details/SnapOuto1951", false, 5);
  assert.ok("id" in arch && arch.go);
  f.raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, created_at) VALUES ('0000000000000001', 'u1', ?, 's1', 0, ?, 0, 1)").run(f.id, url("old"));
  const yt = await askRhythm(f.db, "u1", f.id, url("abc"), true, 9);
  assert.ok("id" in yt && !yt.go);
  const job = (await claimNext(f.db, "u1", "2"))!;
  assert.ok(isRhythmJob(job.section) && job.url === url("abc") && job.to_s === 360, "somebody is waiting for it, and it is a few minutes of the video");
  const row = (await rhythmsOf(f.db, f.id))[0];
  assert.equal(rhythmNow(row, { status: "claimed", error: null }).state, "waiting");
  assert.deepEqual(rhythmNow(row, { status: "failed", error: "Video unavailable" }), { state: "failed", why: "Your computer couldn’t fetch it. Video unavailable" });
  assert.equal(await rhythmArrived(f.db, { section: job.section, r2_key: "u/x.mp4", project_id: f.id, title: null }), (yt as { id: string }).id);
  assert.equal(await rhythmArrived(f.db, { section: "rhythm-nope", r2_key: "u/x.mp4", project_id: f.id, title: null }), null);
});

test("it is gone through once, the file goes whichever way it went, and what went wrong is said on its row", async () => {
  const f = await film(), gone: string[] = [], env = { DB: f.db, MEDIA: { delete: async (k: string) => { gone.push(k); } } } as never, msg = (id: string) => ({ userId: "u1", projectId: f.id, id, jobId: "j" });
  for (const id of ["ok", "bad", "still", "odd"]) await keepRhythmFile(f.db, "u1", f.id, id, `${id}.mov`, `k-${id}`);
  const get = (async () => { throw new Error("nothing is fetched"); }) as never;
  assert.equal(await runRhythm(env, msg("ok"), async () => ({ v: 1, ...cuts(2.5, 40) }), get), true);
  assert.equal(await runRhythm(env, msg("ok"), async () => { throw new Error("asked twice"); }, get), true);
  assert.equal(await runRhythm(env, msg("bad"), async () => { throw new Error("no picture"); }, get), false);
  assert.equal(await runRhythm(env, msg("still"), async () => ({ v: 1, ...cuts(90, 2) }), get), false);
  assert.equal(await runRhythm(env, msg("odd"), async () => ({ shots: "no" }), get), false);
  assert.deepEqual(gone, ["k-ok", "k-bad", "k-still", "k-odd"]);
  const by = Object.fromEntries((await rhythmsOf(f.db, f.id)).map((r) => [r.id, r]));
  assert.deepEqual([by.ok.rhythm!.shotS, by.ok.key, by.bad.why, by.still.why, by.odd.why], [2.5, null, RHYTHM_PROBLEMS.read, RHYTHM_PROBLEMS.uncut, RHYTHM_PROBLEMS.read]);
  await assert.rejects(runRhythm(env, { ...msg("ok"), userId: "u2" }, async () => ({}), get), /isn't here/);
  assert.equal(await rhythmAgain(f.db, f.id, "ok"), null);
  assert.equal(await rhythmAgain(f.db, f.id, "bad"), "go");
});

test("the page draws the two minutes one over the other, says what would change, and no likeness is scored", async () => {
  const f = await film(), a = await f.seen(), one = { id: "r1", name: "Fast <one>", url: null, key: null, rhythm: FAST, why: null, askedAt: 1 }, taken = takeOn(a, FAST);
  const page = (rhythm: Rhythm, t = taken) => renderRhythm({ projectId: f.id, computer: false, problem: null, film: a, one: { ...one, rhythm }, at: { state: "ready", why: null }, step: null, taken: t, refs: t.stays.map((s) => a.shots[s.n - 1].k), others: [] });
  const html = page(FAST);
  assert.ok(html.includes("Fast &lt;one&gt;") && html.includes(RHYTHM_USE) && takenSays(taken).every((s) => html.includes(s)));
  assert.ok(html.includes(`/film/shot?at=${encodeURIComponent(a.shots[3].k)}`));
  assert.ok(!html.includes("%") || !/\d%/.test(html.replace(/<[^>]*>/g, "")), "no percentage");
  assert.ok(!html.includes(RHYTHM_LOUD) && page({ ...FAST, quietS: null }).includes(RHYTHM_LOUD));
  assert.ok(page(FAST, { room: null, edits: [], stays: [] }).includes(RHYTHM_SAME));
  assert.ok(!/YouTube link is fetched/.test(html), "somebody with no computer that fetches isn't told of one");
  const container = readFileSync("container/render.mjs", "utf8"), at = container.indexOf("async function rhythmIn"), fn = container.slice(at, container.indexOf("async function shotsIn"));
  assert.ok(at > 0 && fn.includes("silencedetect") && !/mjpeg|still/.test(fn), "no picture of it is kept");
});
