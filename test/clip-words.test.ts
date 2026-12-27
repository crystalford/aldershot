/**
 * A CLIP CUT ON ITS WORDS (decision 107).
 *
 * Acceptance in the person's terms: a clip that is to say "All you cared
 * about was this" starts on "All" and stops after "this", though he runs
 * straight on with the next thing; words that aren't in the clip leave it at
 * the times it was given, and say so; and a start or a length somebody sets
 * by hand afterwards is theirs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { cutFor, quoteWords, type QuoteHeard } from "../src/clip-words.ts";
import { addFilmClip, clipOf, clipStartMs, clipStartText, setClipSound, setClipStart } from "../src/film-clips.ts";
import { playerShots } from "../src/film-player.ts";
import { addFilmRule, createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { filmPulse } from "../src/film-touched.ts";
import { askWords, AT_ONCE, runFilmWords, toFind } from "../src/film-words.ts";
import { filmScript } from "../src/film-write.ts";
import { FETCHED_TERMS, wantedOf } from "../src/home-fetch.ts";
import type { JobMessage } from "../src/queue.ts";
import { CLIP_UNHEARD, clipCutSays } from "../src/ui/pages/film-shot.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

test("the words of a quote, as the aligner takes them", () => {
  assert.deepEqual(quoteWords("“You suck. It’s your fault — all of it.”"), ["you", "suck", "it's", "your", "fault", "all", "of", "it"]);
  assert.deepEqual(quoteWords("Café, twenty-one 40 people, $3, 50%"), ["cafe", "twenty", "one", "forty", "people", "three", "dollars", "fifty", "percent"]);
  assert.deepEqual(quoteWords("in 1999 for $4.50 [swears] and that"), ["in", "*", "for", "*", "and", "that"], "a year, a price with cents and a bleep are anything at all, and two together are one");
  assert.deepEqual(quoteWords("…for that day off… but in the end…"), ["for", "that", "day", "off", "*", "but", "in", "the", "end"], "dots in the middle leave something out; at an end they don't");
});

/** Ten words a second from `from`, the way speech with no gaps comes: each touches the next. */
const levels = (secs: number, dips: number[]): number[] => Array.from({ length: secs * 100 }, (_, i) => (dips.some((d) => Math.abs(i / 100 - d) < 0.006) ? -50 : -15));
const heard = (o: Partial<QuoteHeard> = {}): QuoteHeard => ({ words: [[2, 2.3, 0.9], [2.4, 2.6, 0.9], [2.7, 3, 0.9]], before: 1.9, after: 3.2, levels: levels(10, [1.95, 3.12]), ...o });
const W = ["all", "about", "this"];

test("words that touch are cut at the quietest moment between them", () => {
  const c = cutFor(heard(), W, { in: 1, out: 5 })!;
  assert.ok(Math.abs(c.in! - 1.95) < 0.02 && Math.abs(c.out! - 3.12) < 0.02, JSON.stringify(c));
  assert.equal(c.mid, true, "somebody is still talking after it");
  const none = cutFor(heard({ levels: levels(10, []) }), W, { in: 1, out: 5 })!;
  assert.ok(none.in! > 1.9 && none.in! < 2 && none.out! > 3 && none.out! < 3.2, "and with nothing quieter than the rest, still between them");
});

test("where there is a gap the word is let ring, and nothing of the next is heard", () => {
  const c = cutFor(heard({ before: 0.5, after: 6 }), W, { in: 0, out: 8 })!;
  assert.ok(c.in! >= 1.8 && c.in! < 2 && c.out! > 3.1 && c.out! < 3.4 && !c.mid, JSON.stringify(c));
  const end = cutFor(heard({ before: null, after: null }), W, { in: 0, out: 8 })!;
  assert.ok(end.in! >= 1.8 && end.in! < 2 && end.out! > 3.1 && end.out! < 3.4 && !end.mid, "nobody else in it at all");
});

test("times already in the right gaps are left exactly where they were put", () => {
  const c = cutFor(heard({ before: 0.5, after: 6 }), W, { in: 1.7, out: 3.55 })!;
  assert.deepEqual([c.in, c.out], [1.7, 3.55]);
});

test("words that aren't in it aren't forced on it", () => {
  assert.equal(cutFor(heard({ words: [[2, 2.3, 0.1], [2.4, 2.6, 0.3], [2.7, 3, 0.2]] }), W, { in: 1, out: 5 }), null);
  /* Sure of the middle and not of the end: that end stays as it was told. */
  const c = cutFor(heard({ words: [[2, 2.3, 0.9], [2.4, 2.6, 0.9], [2.65, 2.7, 0.9], [2.7, 2.8, 0.05], [2.8, 3, 0.05]] }), [...W, "or", "so"], { in: 1, out: 5 })!;
  assert.ok(c.in !== null && c.out === null, JSON.stringify(c));
  assert.equal(cutFor(heard(), ["*", "about", "*"], { in: 1, out: 5 }), null, "nothing certain at either end");
});

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SCRIPT = `# The queue

"You suck. All you cared about was this."
[clip: A man at a counter | ${v("counter")} | 0:10-0:14 | A channel | fair dealing, to check | own sound]

And then he went home.
[clip: The street | ${v("street")} | 0:05-0:08 | A town | free]

"Another thing he said."
[clip: The man again | ${v("again")} | 0:20-0:22 | A channel | fair dealing, to check | bleep 0:21-0:21.4 | own sound]`;

async function film() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Queue", script: SCRIPT });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) {
    await addFilmClip(db, { projectId: id, ref: w.ref, key: `${w.ref.i}.mp4`, mime: "video/mp4", durMs: 60_000, startMs: w.find.startS * 1000, stock: { credit: "x", url: w.find.url, licence: FETCHED_TERMS, note: "" }, ...(w.find.look ? { look: w.find.look } : {}) });
    if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
  }
  const sent: JobMessage[] = [], ask = async () => askWords(db, async (m) => { sent.push(m); }, "u1", id, await now());
  /* The machine: each word a fifth of a second, from three seconds in, with somebody talking either side. */
  const asked: Array<{ key: string; startMs: number; endMs: number; words: string[] }> = [];
  const machine = (p = 0.9) => async (key: string, _on: string, qs: Array<{ startMs: number; endMs: number; words: string[] }>): Promise<Array<QuoteHeard | null>> => qs.map((q) => {
    asked.push({ key, ...q });
    const end = 3 + q.words.length * 0.2;
    return { words: q.words.map((_, k) => [3 + k * 0.2, 3.2 + k * 0.2 - 0.02, p] as [number, number, number]), before: 2.9, after: end + 0.08, levels: levels((q.endMs - q.startMs) / 1000, [2.95, end + 0.03]) };
  });
  const at = async (i: number) => { const x = await now(), s = x.film.sections[0]; return { clip: clipOf(x.clips, { section: s.id, i })!, b: s.blocks[i], ref: { section: s.id, i }, play: playerShots(x.film, x, x.wide).filter((q) => q.section === s.id)[i], x }; };
  return { raw, db, id, now, sent, ask, asked, machine, at, run: (m = machine()) => runFilmWords({ DB: db }, "u1", id, m, () => Date.now() + 1000) };
}

test("ACCEPTANCE: a clip in somebody's own words is heard from the first to the last of them, and is on for as long as they take", async () => {
  const f = await film();
  assert.deepEqual(toFind((await f.now()).film, (await f.now()).clips).map((t) => t.clip.ref.i), [0, 2], "the clip under the narrator's line has no words of its own to find");
  /* Even heard in its own sound: the line under it is the narrator's. */
  await setClipSound(f.db, f.id, (await f.at(1)).ref, true);
  assert.deepEqual(toFind((await f.now()).film, (await f.now()).clips).map((t) => t.clip.ref.i), [0, 2]);
  assert.equal(await f.ask(), true);
  assert.equal(f.sent[0].type, "film-words");
  const before = await filmPulse(f.db, f.id);
  assert.deepEqual(await f.run(), { done: 2, left: 0 });
  assert.notEqual(await filmPulse(f.db, f.id), before, "a page left open on the film sees it");
  assert.deepEqual([f.asked[0].startMs, f.asked[0].endMs], [7000, 18000], "looked for a little either side of where it was told");
  const { clip, b, play } = await f.at(0);
  /* Seven words from ten seconds in: 9.95 to 11.43. */
  assert.ok(Math.abs(clip.fromMs - 9955) < 15 && Math.abs(clip.look!.stop! - 1.68) < 0.03, JSON.stringify([clip.fromMs, clip.look]));
  assert.equal(b.dur, 2);
  assert.ok(Math.abs(play.clip!.fromS - 9.955) < 0.015 && Math.abs(play.heard!.to + play.heard!.go! - clip.look!.stop!) < 0.01, "stops there in the player");
  assert.ok(play.heard!.go! <= 0.02, "and quickly: a longer fade is heard in the next word");
  assert.equal(play.tail, undefined, "nothing of what he says next goes on under the voice");
  /* The tone stays on its word: it was one second into a clip that now comes in a little earlier. */
  const third = await f.at(2);
  assert.ok(Math.abs(third.clip.look!.bleep![0][0] - (21 - third.clip.fromMs / 1000)) < 0.002, JSON.stringify(third.clip));
  /* Once: there is nothing left to ask for. */
  assert.equal(await f.ask(), false);
});

test("the script still says the times it was given, and sent back it changes nothing about the cut", async () => {
  const f = await film();
  await f.run();
  const text = filmScript(await f.now()), was = (await f.at(0)).clip;
  assert.equal(text, SCRIPT);
  await swapIn(f.db, f.id, `${text}\n\nOne more line.`, "Queue", Date.now() + 2000);
  assert.deepEqual([(await f.at(0)).clip.fromMs, (await f.at(0)).clip.look], [was.fromMs, was.look]);
  assert.equal(toFind((await f.now()).film, (await f.now()).clips).length, 0, "and isn't looked for again");
});

test("other words for the same clip are looked for again", async () => {
  const f = await film();
  await f.run();
  await swapIn(f.db, f.id, SCRIPT.replace("You suck. All you", "All you"), "Queue", Date.now() + 2000);
  assert.deepEqual(toFind((await f.now()).film, (await f.now()).clips).map((t) => t.words[0]), ["all"]);
});

test("words that aren't in the clip leave it at its times, and its page says so", async () => {
  const f = await film();
  await f.run(f.machine(0.1));
  const { clip, b } = await f.at(0);
  assert.deepEqual([clip.fromMs, clip.look?.stop, clip.unheard], [10_000, undefined, true]);
  assert.equal(b.dur, 4);
  assert.equal(clipCutSays(clip, b.sound.said), CLIP_UNHEARD);
  assert.equal(await f.ask(), false, "and it isn't asked of the machine again");
});

test("a start or a length set by hand afterwards is the person's", async () => {
  const f = await film();
  await f.run();
  const a = await f.at(0), end = a.clip.fromMs / 1000 + a.clip.look!.stop!;
  assert.match(clipCutSays(a.clip, a.b.sound.said), /starts on “You”.*right after “this”, between/);
  await setClipStart(f.db, f.id, a.ref, clipStartMs(clipStartText(a.clip.fromMs))!);
  assert.equal((await f.at(0)).clip.fromMs, a.clip.fromMs, "the tenth it was shown, pressed again, changes nothing");
  await setClipStart(f.db, f.id, a.ref, 10_300);
  const b = await f.at(0);
  assert.equal(b.clip.fromMs, 10_300);
  assert.ok(Math.abs(b.clip.fromMs / 1000 + b.clip.look!.stop! - end) < 0.002, "and it still stops on the word");
  assert.equal(await f.ask(), false);
  await editShot(f.db, f.id, (await getFilmPlan(f.db, f.id))!, a.ref, { secs: 6, secsWas: b.b.dur }, Date.now() + 5000);
  const c = await f.at(0);
  assert.deepEqual([c.b.dur, c.clip.look?.stop, c.clip.fromMs], [6, undefined, 10_300], "six seconds is six seconds");
  assert.match(clipCutSays(c.clip, c.b.sound.said), /stops where you said/);
  assert.equal(await f.ask(), false, "and that isn't undone by looking again");
});

test("a length the shot was given before its words were found gives way to them", async () => {
  const f = await film(), a = await f.at(0);
  await addFilmRule(f.db, f.id, { kind: "shot", section: a.ref.section, block: 0, secs: 4, text: "as long as its clip" }, 1);
  await f.run();
  assert.equal((await f.at(0)).b.dur, 2);
});

test("one job at a time, a dozen clips in it, and none while the machine is refusing", async () => {
  const f = await film();
  assert.equal(await f.ask(), true);
  assert.equal(await f.ask(), false, "one is on its way");
  await assert.rejects(runFilmWords({ DB: f.db }, "u1", f.id, async () => { throw new Error("the aligner isn't running"); }), /isn't running/);
  f.raw.exec("UPDATE jobs SET state = 'failed', finished_at = created_at");
  assert.equal(await f.ask(), false, "it is left alone for a while");
  f.raw.exec("UPDATE jobs SET created_at = created_at - 3600000, finished_at = finished_at - 3600000");
  assert.equal(await f.ask(), true);
  /* One file that can't be read doesn't stop the others. */
  const m = f.machine();
  assert.deepEqual(await f.run(async (k, on, q) => { if (k === "0.mp4") throw new Error("gone"); return m(k, on, q); }), { done: 1, left: 1 });
  assert.deepEqual(await runFilmWords({ DB: f.db }, "somebody else", f.id, m), { done: 0, left: 0 }, "nobody else's film");
  assert.equal(AT_ONCE, 12);
});
