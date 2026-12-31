/**
 * PICTURES ON CUE (src/cut-pictures.ts, decision 198).
 *
 * In the person's terms: I choose pictures and say "flash these when I get to
 * the part about the wind"; they come up on that word, over me still talking,
 * wherever the cut has put it, and not at all if I cut it.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { cueOf, EACH_S, keepPics, picSets, playsIn, setPicsOff, stillsOver, whereSaid, type PicSet } from "../src/cut-pictures.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

/** A line said from `s`, half a second a word. */
const seg = (idx: number, s: number, text: string) => ({ idx, words: JSON.stringify(text.split(" ").map((w, i) => ({ w, s: s + i * 0.5, e: s + i * 0.5 + 0.4 }))) });
const LINES = [seg(0, 0, "Welcome back everybody"), seg(1, 10, "What Febreze learned about smell"), seg(2, 20, "The winds took all the soil that year"), seg(3, 30, "And Febreze again")];
const everywhere = () => true, cut = (start: number, end: number, key = "k") => ({ sourceKey: key, start_ms: start * 1000, end_ms: end * 1000 });

test("the sentence says which words to listen for and how long each is up", () => {
  const w = (t: string) => cueOf(t)?.words ?? null, s = (t: string) => cueOf(t)?.eachS;
  assert.equal(w("Use this video where I talk about branding, then show these"), "branding");
  assert.equal(w("really quickly show 3-4 of these images when I get to the part about Febreze."), "Febreze");
  assert.equal(w("show these when I say “the winds took it”"), "the winds took it");
  assert.equal(w("put them up while I'm talking about the dust storm for 2 seconds each"), "the dust storm");
  assert.equal(w("flash these at the part where I mention the bank"), "the bank");
  assert.deepEqual([w("show these pictures"), w("show these when I get to")], [null, null], "it has to say when");
  assert.deepEqual([s("flash these when I say soil"), s("show these when I say soil"), s("hold these when I say soil"), s("show these for 2.5 seconds each when I say soil")], [EACH_S.quick, EACH_S.plain, EACH_S.slow, 2.5]);
});

test("ACCEPTANCE: it is the first time the words are said in what the cut still plays, and words nobody says are not found", () => {
  assert.deepEqual(whereSaid(LINES, everywhere, "Febreze"), { seg: 1, word: 1, line: "Welcome back everybody What Febreze learned about smell The winds took all the soil" });
  assert.deepEqual([whereSaid(LINES, (ms) => ms >= 20_000, "Febreze")?.seg, whereSaid(LINES, (ms) => ms < 10_000, "Febreze")], [3, null], "cut there, it is the next; cut everywhere, it is nowhere");
  assert.equal(whereSaid(LINES, everywhere, "the wind taking the soil")?.seg, 2, "not in those words, where most of them are");
  for (const no of ["the bank", "sm", "soil bank money house"]) assert.equal(whereSaid(LINES, everywhere, no), null, no);
});

test("ACCEPTANCE: they are up on the word wherever the cut has put it, one after another over whatever plays next, and never past the end", () => {
  const set = (o: Partial<PicSet> = {}): PicSet => ({ id: "p", words: "x", line: "", seg: 1, word: 1, eachS: 1, files: [{ key: "a", name: "" }, { key: "b", name: "" }, { key: "c", name: "" }], ...o });
  /* The word is at 10.5 s of the recording. The cut plays 9.5 to 11.7, then 20 to 21. */
  const cuts = [cut(0, 5), cut(9.5, 11.7), cut(20, 21)], got = stillsOver(cuts, [set()], LINES, "k");
  assert.deepEqual(got, [[], [{ key: "a", from: 1, to: 2 }, { key: "b", from: 2, to: 2.2 }], [{ key: "b", from: 0, to: 0.8 }, { key: "c", from: 0.8, to: 1 }]]);
  assert.deepEqual(stillsOver([cuts[1], cuts[0]], [set({ files: [{ key: "a", name: "" }] })], LINES, "k")[0], [{ key: "a", from: 1, to: 2 }], "moved to the front, they move with it");
  assert.deepEqual(stillsOver([cut(0, 5)], [set()], LINES, "k"), [[]], "the word cut, no pictures");
  assert.deepEqual(stillsOver([cut(9.5, 11.7, "another")], [set()], LINES, "k"), [[]], "nor over that time of another recording");
  assert.deepEqual([playsIn(cuts, "k")(10_500), playsIn(cuts, "k")(6000), playsIn(cuts, "z")(10_500)], [true, false, false]);
});

test("taken off they are kept, and can be put back; only from the project they are in", async () => {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await keepPics(db, "p1", { words: "Febreze", line: "What Febreze", seg: 1, word: 1, eachS: 0.7, files: [{ key: "a", name: "one.jpg" }] });
  assert.deepEqual((await picSets(db, "p1")).map((s) => [s.words, s.eachS, s.files[0].key]), [["Febreze", 0.7, "a"]]);
  await setPicsOff(db, "p2", id, true); assert.equal((await picSets(db, "p1")).length, 1);
  await setPicsOff(db, "p1", id, true); assert.equal((await picSets(db, "p1")).length, 0);
  await setPicsOff(db, "p1", id, false); assert.equal((await picSets(db, "p1")).length, 1);
});

test("the preview and the export read one list, and the sound under them is copied", () => {
  const index = readFileSync("src/index.ts", "utf8"), job = readFileSync("src/render-job.ts", "utf8"), box = readFileSync("container/render.mjs", "utf8"), at = box.indexOf("PICTURES ON CUE");
  for (const s of [index, job]) assert.ok(s.includes("stillsOver(built.edl.cuts, await picSets("));
  /* The player makes its own list of what plays, and dropped this from it the first time. */
  assert.equal(readFileSync("src/ui/client.ts", "utf8").split("stills: r.stills || null").length, 2);
  assert.ok(at > 0 && box.slice(at, at + 2600).includes('"-c:a", "copy"'));
});
