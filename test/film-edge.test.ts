import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { gripOf, pulled, readPull, wordsOf, type Pull } from "../src/film-edge.ts";
import { edgeShots, gripsIn, pullEdge } from "../src/film-edge-store.ts";
import { addFilmClip, filmClips } from "../src/film-clips.ts";
import { shotsNow } from "../src/film-player.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { cutsOnWords, onScreenS } from "../src/film-pace.ts";
import { partsOf } from "../src/film-write.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { applyEdits } from "../src/film-edit.ts";
import { watchFilm } from "../src/film-watch.ts";
import { toFind } from "../src/film-words.ts";
import { cutKey, quoteWords } from "../src/clip-words.ts";

const url = (n: string) => `https://www.youtube.com/watch?v=${n.padEnd(11, "0")}`, clip = (n: string, t = "0:10-0:20", more = "", word = "clip") => `[${word}: ${n} | ${url(n)} | ${t} | A | free${more}]`;
const LINE = "He tried the door, and then the window, and then he sat down on the step.", QUOTE = '"I have never once been late for anything, and nobody can say that I have."';
const SCRIPT = ["[title: The morning | 4 seconds]", clip("street", "0:30-0:36", "", "quiet"), `${LINE}\n${clip("door")}\n${clip("window", "0:40-0:44", "", "then")}\n${clip("step", "0:50-0:54", "", "then")}`, `${QUOTE}\n${clip("him", "0:10-0:16", " | own sound")}`, `Nobody believed a word of it.\n${clip("desk")}`].join("\n\n");

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Late", script }), project = { id, title: "Late" };
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), parts = async () => partsOf(await now()).map((p) => p.text);
  /* Each arrives as the home downloader brings it: from three seconds before the part, to four after it. */
  const n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) {
    const lead = Math.min(3, w.find.startS), len = (w.find.tillS ?? w.find.startS + w.shotS) - w.find.startS;
    const c = await addFilmClip(db, { projectId: id, ref: w.ref, key: `${/v=([a-z]+)/.exec(w.find.url)![1]}.mp4`, mime: "video/mp4", durMs: (lead + len + 4) * 1000, startMs: lead * 1000, stock: { credit: "A", url: w.find.url, licence: "x", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) } as never);
    if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE id = ?").run(typeof c === "string" ? c : (c as { id: string }).id);
  }
  let t = Date.now() + 10;
  const pull = async (k: number, p: Pull | { find: string; put: string }) => pullEdge(db, project, await at(k), "edge" in p ? { pull: p } : p, shotsNow, (t += 10));
  const grips = async () => { const x = await now(); return gripsIn(x, shotsNow(x)); }, at = async (k: number) => { const p = partsOf(await now())[k]; return `${p.section}:${p.i}`; };
  const grip = async (k: number) => { const a = await at(k); return (await grips()).find((g) => g.at === a); };
  const block = async (k: number) => (await now()).film.sections.flatMap((s) => s.blocks)[k];
  const files = async () => { const x = await now(); return { wanted: wantedOf(x.film, x.finds, x.clips).length, clips: (await filmClips(db, id)) }; };
  return { raw, db, id, project, now, parts, pull, grip, grips, block, files, at };
}

const span = (t: string): string => /\| (\d+:[\d.:]+-\d+:[\d.:]+)/.exec(t)![1], still = async (f: Awaited<ReturnType<typeof film>>) => Object.fromEntries((await f.now()).clips.map((c) => [c.key.replace(".mp4", ""), (c.words?.toldMs ?? c.fromMs) / 1000]));

test("ACCEPTANCE: an edge let go is the film's script saying so, the shot is that long, its file is the one that was here, and an undo is the film as it was", async () => {
  const f = await film(), was = await f.parts(), from = await still(f);
  assert.equal((await f.files()).wanted, 0);
  const pulls: Array<[number, Pull]> = [[0, { edge: "end", to: 2.2 }], [1, { edge: "end", to: 3.4 }], [1, { edge: "start", by: -1.5 }], [2, { edge: "join", k: 1, on: "then the window" }], [2, { edge: "slide", k: 2, by: 1.2 }], [3, { edge: "start", by: 1 }], [4, { edge: "end", to: 4.5 }]], back: Array<{ k: number; find: string; put: string }> = [];
  for (const [k, p] of pulls) { const d = await f.pull(k, p); assert.equal(d.did, "done", JSON.stringify(p)); if (d.did === "done") back.unshift({ k, find: d.now, put: d.was }); }
  const now = await f.parts();
  assert.equal(now[0], "[title: The morning | 2 seconds]");
  assert.equal(span(now[1]), "0:28.5-0:33.4");
  assert.equal(onScreenS(await f.block(1)), 4.9, "as long as it was pulled to, and not the whole second");
  assert.match(now[2], /window00000 \| 0:40-0:44 \| A \| free \| on "then the window"\]/);
  assert.equal(span(now[2].split("\n")[3]), "0:51.2-0:55.2");
  assert.equal(span(now[3]), "0:11-0:16");
  assert.match(now[4], /\| hold 2.5\]$/);
  assert.equal(onScreenS(await f.block(4)), 4.5, "the line and what it holds, though it is the last thing in the film");
  assert.equal((await f.files()).wanted, 0, "nothing is fetched again");
  assert.deepEqual(await still(f), { ...from, street: 1.5, step: 4.2, him: 4 });
  for (const { k, ...u } of back) assert.equal((await f.pull(k, u)).did, "done");
  assert.deepEqual(await f.parts(), was);
  assert.deepEqual(await still(f), from, "and each file plays from where it did");
});

test("a clip that is heard starts and stops on its words, and past the last of them the film stays on who said it", async () => {
  const f = await film(), row = (await filmClips(f.db, f.id)).find((c) => c.key === "him.mp4")!, line = quoteWords(QUOTE);
  const heard = line.map((_, i) => 3.2 + i * 0.4), hear = (text: string, fromMs: number, words: number[]) => f.raw.prepare("UPDATE film_clips SET word_cut = ? WHERE id = ?").run(JSON.stringify({ key: cutKey(text, fromMs, null), from: fromMs, stop: null, at: Date.now(), in: 3.1, out: 9, heard: words }), row.id);
  hear(QUOTE, 3000, heard);
  const g = (await f.grip(3))!;
  assert.deepEqual([g.end!.by, g.end!.holds, g.start!.by, g.words![0]], ["words", true, "words", [0.1, "I"]]);
  assert.equal(g.end!.least, g.words![1][0], "a word of it is left");
  const nobody = g.words!.find((w) => w[1].startsWith("nobody"))![0];
  assert.equal((await f.pull(3, { edge: "end", to: 7.9 })).did, "done");
  assert.match((await f.parts())[3], /own sound \| hold 2\]|hold 2 \| own sound\]/);
  assert.equal((await f.pull(3, { edge: "end", to: 6 })).did, "done", "and off it again");
  assert.doesNotMatch((await f.parts())[3], /hold/);
  const short = await f.pull(3, { edge: "end", to: nobody + 0.1 });
  assert.equal(short.did, "done");
  const [said, cue] = (await f.parts())[3].split("\n");
  assert.equal(said, '"I have never once been late for anything, and"');
  assert.equal(span(cue), `0:10-0:${Math.round((10 + nobody + 0.1) * 100) / 100}`, "and nothing after it is heard while the words are looked for again");
  assert.equal((await still(f)).him, 3, "from where the script gave it, and not from where a word had moved it to");
  assert.equal((await f.files()).wanted, 0);
  /* Where its words are is known from the longer quote, so the next pull is by a word too, and there is nothing to look for. */
  const n = await f.now(), g2 = (await f.grip(3))!;
  assert.deepEqual([g2.end!.by, g2.words!.length], ["words", g.words!.findIndex((w) => w[1].startsWith("nobody"))]);
  assert.deepEqual(toFind(n.film, n.clips), []);
  assert.ok(Math.abs(g2.end!.len - (nobody + 0.1 - 0.04 - 0.1)) < 0.02, "and it stops just before the first word that went: " + g2.end!.len);
  assert.equal((await f.pull(3, { find: short.did === "done" ? short.now : "", put: short.did === "done" ? short.was : "" })).did, "done");
  assert.deepEqual((await f.grip(3)), g, "put back, it is as it was, to the word");
});

test("the start of a quote is a word of it, and what was on a word that is gone goes with it", () => {
  const play = { section: "s1", shot: 1, startS: 0, dur: 6, look: "clip", clip: { src: "/m.mp4", durS: 13, fromS: 3 }, sound: { mode: "sync" } } as never, heard = quoteWords(QUOTE).map((_, i) => i * 0.4);
  const x = { part: `${QUOTE}\n${clip("him", "0:10-0:16", " | own sound")}\n[closer: "never"]\n[on screen: No | on "nobody"]`, play, files: [{ src: "/m.mp4", from: 3, durS: 13 }], dur: 5.8, heard }, out = pulled(x, { edge: "start", by: 2.9 })!;
  assert.match(out, /^"anything, and nobody can say that I have\."\n/);
  assert.doesNotMatch(out, /closer/);
  assert.match(out, /\[on screen: No \| on "nobody"\]/);
  assert.equal(span(out), "0:12.75-0:16");
});

test("what can't be pulled has no grip: the end of the file, a shot timed to the one before it, a film with no room after a line", async () => {
  const f = await film(), g = (await f.grip(1))!;
  assert.deepEqual([g.end!.most, g.start!.back, g.slides![0].on], [10, 3, 4], "three seconds before the part and four after it is all there is of it here");
  assert.equal((await f.pull(1, { edge: "end", to: 0.1 })).did, "done", "half a second is the least");
  assert.equal(onScreenS(await f.block(1)), 0.5);
  assert.equal((await f.pull(0, { edge: "end", to: 0.1 })).did, "done");
  assert.equal(onScreenS(await f.block(0)), 1, "and a second for a card");
  await f.pull(1, { edge: "end", to: 40 });
  assert.equal(span((await f.parts())[1]), "0:30-0:40");
  assert.equal((await f.files()).wanted, 0);
  assert.equal((await f.pull(1, { edge: "end", to: 12 })).did, "same");
  assert.equal((await f.pull(4, { edge: "end", to: 0.2 })).did, "same", "a line takes as long as it takes to say");
  const x = await f.now(), none = gripsIn({ ...x, wide: { ...x.wide!, pace: false } }, shotsNow(x));
  assert.equal(none.find((q) => q.at.endsWith(":4"))?.end, undefined);
  const shots = [...edgeShots(x, shotsNow(x)).values()];
  assert.equal(gripOf({ ...shots[4], part: "Nobody believed a word of it.\n[freeze]" }), null);
  assert.deepEqual([null, {}, { edge: "end" }, { edge: "end", to: "4" }, { edge: "join", k: 0, on: null }, { edge: "slide", k: 9, by: 1 }, { edge: "start", by: Infinity }].map(readPull), Array(7).fill(null));
  assert.equal((await f.pull(1, { find: "not in it", put: "x" })).did, "gone");
});

test("a word is named by as much as tells it from the same word before it", () => {
  assert.deepEqual(wordsOf("the door, and the window.").map((w) => w.phrase), ["the", "door", "and", "the window", "window"]);
});

test("a clip under a line comes in on the word it is put on, and the rest where they did unless that is in their way", async () => {
  assert.deepEqual(cutsOnWords([0, 2, 4], [null, 2.6, null], 6), [0, 2.6, 4]);
  assert.deepEqual(cutsOnWords([0, 2, 4], [null, 5, null], 6), [0, 5, 5.5], "pushed along");
  assert.deepEqual(cutsOnWords([0, 2, 4], [null, null, 1], 6), [0, 0.5, 1]);
  assert.deepEqual(cutsOnWords([0, 2, 4], [null, 4, 3], 6), [0, 4, 5], "a word out of order has no cut");
  assert.deepEqual(cutsOnWords(null, [null, null, 5], 6), [0, 2, 5]);
  assert.equal(cutsOnWords(null, [null, null], 6), null);
  assert.deepEqual(cutsOnWords([0, 2, 4], [null, null, 5.9], 6), [0, 2, 4], "or one with no time left after it");
  const f = await film(), edges = async () => shotsNow(await f.now())[2].montage!.edges!, was = await edges(), at = (await f.grip(2))!.words!.find((w) => w[1] === "the window")![0];
  await f.pull(2, { edge: "join", k: 1, on: "the window" });
  assert.deepEqual(await edges(), [0, at, was[2]]);
  assert.deepEqual((await f.grip(2))!.joins, [0, at, was[2]]);
  const before = onScreenS(await f.block(2));
  await f.pull(2, { edge: "end", to: 8 });
  assert.equal(onScreenS(await f.block(2)), 8, `and the last of them stays after the line, which was ${before}`);
  await f.pull(2, { edge: "end", to: 0 });
  await f.pull(2, { edge: "join", k: 1, on: null });
  assert.deepEqual(await edges(), was);
  assert.throws(() => scriptToFilm({ title: "T", script: SCRIPT.replace("0:40-0:44 | A | free", '0:40-0:44 | A | free | on "the roof"') }), /“the roof” isn’t in the words above/);
  assert.throws(() => scriptToFilm({ title: "T", script: `A line.\n${clip("a", "0:10-0:14", ' | on "line"')}` }), /Only a clip after the first/);
  const seen = watchFilm(await f.now()), said = applyEdits({ ...seen, shots: seen.shots.map((s, i) => (i === 2 ? { ...s, t: s.t.replace("0:40-0:44 | A | free", '0:40-0:44 | A | free | on "the window"') } : s)) }, [{ shot: 3, do: "say", text: "He tried the door and gave up." }], "T").script;
  assert.match(said, /gave up\.\n[^\n]*\n\[then: window [^\]]*free\]/, "a line put another way without the word leaves the clip and lets the word go");
});
