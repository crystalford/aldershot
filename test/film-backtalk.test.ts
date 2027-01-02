/**
 * TALK BACK TO IT (src/film-backtalk.ts, decision 266). In the person's terms:
 * I play his clip, stop it twice and say something, and my video has his first
 * sentence, what I said in my own voice, his next, what I said, and the rest;
 * with every word of his still there, and one Undo for all of it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { cutKey, quoteWords } from "../src/clip-words.ts";
import { answered, askBack, BackNothing, cutFor, keepBack, latestBack, remarksIn, runBack, type Remark } from "../src/film-backtalk.ts";
import { addFilmClip } from "../src/film-clips.ts";
import type { HeardWord } from "../src/film-straight.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { filmScript } from "../src/film-write.ts";
import { renderBack } from "../src/ui/pages/film-backtalk.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=abcdefghijk", Q = "I have never been late. Not once in my life. Everybody knows that about me.";
/** Its words in the file, one every third of a second from 3.2, with half a second of quiet after each sentence. */
const SAID = quoteWords(Q), STOPS = [5, 10], TIMES = SAID.map((_, i) => 3.2 + i * 0.33 + STOPS.filter((s) => i >= s).length * 0.5), QUIET: Array<[number, number]> = STOPS.map((s) => [TIMES[s]! - 0.55, TIMES[s]! - 0.05]);

async function world(found = true) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Him", script: `# One\n\nHere he is.\n\n"${Q}"\n[clip: Him | ${V} | 7:20-7:28 | A | free | own sound]\n\nAnd that was that.` });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  await addFilmClip(db, { projectId: id, ref: { section: "s1", i: 1 }, key: "u/u1/him.mp4", mime: "video/mp4", durMs: 60_000, startMs: 3000, ownSound: true, stock: { credit: "A", url: V, licence: "free" } } as unknown as Parameters<typeof addFilmClip>[1]);
  if (found) raw.prepare("UPDATE film_clips SET own_sound = 1, quiet = ?, look = ?, word_cut = ?").run(JSON.stringify(QUIET), JSON.stringify({ stop: 8 }), JSON.stringify({ key: cutKey(Q, 3000, 8), from: 3000, stop: 8, at: Date.now(), in: 3.1, out: 11, heard: TIMES }));
  else raw.prepare("UPDATE film_clips SET own_sound = 1").run();
  const put = new Map<string, number>(), MEDIA = { put: async (k: string, v: ArrayBuffer) => void put.set(k, v.byteLength) } as unknown as R2Bucket;
  /** What was said, a word every third of a second, each remark from where it starts in the recording. */
  const talk = (...lines: Array<[string, number]>): HeardWord[] => lines.flatMap(([t, from]) => t.split(" ").map((w, i) => ({ w, s: from + i * 0.3, e: from + i * 0.3 + 0.25 })));
  const go = async (said: Remark[], words: HeardWord[]) => { await keepBack(db, { id: "b1", userId: "u1", projectId: id, at: "s1:1", key: "u/u1/rec.webm", said }); return runBack({ DB: db, MEDIA }, { userId: "u1", projectId: id, backId: "b1" }, { listen: async () => ({ words, secs: 30 }), cut: async (_k, a, z) => new ArrayBuffer(Math.round((z - a) * 100)) }, async () => undefined); };
  return { raw, db, id, now, put, talk, go, script: async () => filmScript(await now()) };
}

test("ACCEPTANCE: two things said back are two lines of mine between what he says, each with its own recording, and every word of his is there", async () => {
  const w = await world(), done = await w.go([{ at: TIMES[5]! + 0.3, from: 0, to: 3 }, { at: TIMES[10]! + 0.2, from: 3, to: 6 }], w.talk(["you were late on Tuesday", 0.4], ["I know it about you.", 3.4]));
  assert.deepEqual(done.lines, ["You were late on Tuesday.", "I know it about you."]);
  const parts = (await w.script()).split("\n\n");
  assert.deepEqual(parts.slice(2, 7).map((p) => p.split("\n")[0]), ['"I have never been late."', "You were late on Tuesday.", '"Not once in my life."', "I know it about you.", '"Everybody knows that about me."']);
  assert.ok(parts[3]!.includes("[freeze]"), "over the picture stopped where I stopped it");
  const spans = parts.filter((p) => p.startsWith('"')).map((p) => /(\d+:[\d.]+)-(\d+:[\d.]+)/.exec(p)!.slice(1));
  assert.equal(spans[0]![0], "7:20");
  assert.equal(spans[2]![1], "7:28", "from where it started to where it ended");
  const takes = (await w.now()).takes;
  assert.deepEqual(takes.map((t) => [t.ref.i, t.r2Key.replace(/^.*\//, "")]), [[2, "back-b1-0.wav"], [4, "back-b1-1.wav"]]);
  assert.equal(w.put.size, 2);
  assert.deepEqual((await latestBack(w.db, "u1", w.id))!.done, done);
});

test("the same thing said twice is two lines, each with its own recording", async () => {
  const w = await world();
  await w.go([{ at: TIMES[5]!, from: 0, to: 2 }, { at: TIMES[10]!, from: 2, to: 4 }], w.talk(["no you didn't", 0.3], ["no you didn't", 2.3]));
  assert.deepEqual((await w.now()).takes.map((t) => t.ref.i), [2, 4]);
});

test("I press a word or two late, and it is cut at the end of the sentence; in the middle of a long one, between two words; at the end, after it", () => {
  const cut = (at: number): number | "end" | null => { const c = cutFor(TIMES, Q, QUIET, at); return c && c !== "end" ? c.words : c; };
  assert.deepEqual([cut(TIMES[5]! + 0.6), cut(TIMES[5]! - 0.4), cut(TIMES[10]! + 1)], [5, 5, 10]);
  assert.deepEqual([cut(TIMES.at(-1)! + 1), cut(1)], ["end", null]);
  const long = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen", at = quoteWords(long).map((_, i) => i * 0.5);
  assert.equal((cutFor(at, long, [], 3.6) as { words: number }).words, 8);
  const air = cutFor(TIMES, Q, QUIET, TIMES[5]!) as { stop: number; go: number };
  assert.ok(air.go - air.stop < 0.3 && air.go < TIMES[5]! && air.stop > QUIET[0]![0] && air.stop < TIMES[5]! - 0.3, "the quiet between them isn't left at both ends");
});

test("with his words not found, what I say goes after the clip and his quote is whole", async () => {
  const w = await world(false), got = answered(await w.now(), { section: "s1", i: 1 }, [{ at: 4, text: "No." }, { at: 6, text: "[clip: x] # Still no." }])!;
  assert.deepEqual(got.text.split("\n\n").map((p) => p.split("\n")[0]), [`"${Q}"`, "No.", "clip: x # Still no."], "and nothing I say can be read as an instruction");
});

test("a stop where nothing can be heard is left out and said; with nothing heard at all, or the clip gone, nothing is changed", async () => {
  const w = await world(), done = await w.go([{ at: TIMES[5]!, from: 0, to: 3 }, { at: TIMES[10]!, from: 10, to: 12 }], w.talk(["you were late", 0.4]));
  assert.deepEqual([done.lines.length, done.silent], [1, 1]);
  const q = await world(), before = await q.script();
  await assert.rejects(q.go([{ at: 4, from: 0, to: 3 }], []), (e) => e instanceof BackNothing && /Nobody could be heard/.test(e.message));
  const g = await world(), sent: unknown[] = [];
  g.raw.prepare("UPDATE film_clips SET off = 1").run();
  await assert.rejects(g.go([{ at: 4, from: 0, to: 3 }], g.talk(["hello there", 0.4])), /has changed since/);
  assert.equal(await q.script(), before);
  await askBack(g.db, async (m) => void sent.push(m), "u1", g.id, "b1");
  assert.deepEqual(sent.map((m) => (m as { type: string }).type), ["film-backtalk"]);
});

test("what a page sends is read and never trusted, and nothing typed in it runs", () => {
  assert.deepEqual(remarksIn([{ at: 1, from: 4, to: 6 }, { at: 1, from: 0, to: 2 }, { at: "1", from: 0, to: 2 }, { at: 1, from: 2, to: 2.1 }, null, { at: -1, from: 0, to: 3 }]), [{ at: 1, from: 0, to: 2 }, { at: 1, from: 4, to: 6 }]);
  assert.deepEqual(remarksIn("no"), []);
  const html = renderBack({ projectId: "p", at: "s1:1", clip: { src: "/media/a", from: 3, to: 9, box: [0.1, 0, 0.9, 0.8] }, quote: "<i>x", found: true, going: false, failed: "<b>", done: { lines: ["<u>"], silent: 1, play: 4 } });
  assert.ok(!html.includes("<i>x") && !html.includes("<b>\"") && !html.includes("<u>") && html.includes("Nothing could be heard at some"));
});
