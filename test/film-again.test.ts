/**
 * WHAT THE OWNER'S OTHER SESSION FOUND ON HIS FILMS, 28 Dec 2026 (decision
 * 150). In the person's terms: three words run back play for about as long as
 * three words, whether anybody has found them yet or not; a clip told to use
 * its times uses them; the frames of one clip never carry another's link; and
 * a film that stops somebody nineteen times is told so.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import type { QuoteHeard } from "../src/clip-words.ts";
import { againSecs, shareOf } from "../src/film-again.ts";
import { addFilmClip, clipOf } from "../src/film-clips.ts";
import { cuesIn } from "../src/film-cues.ts";
import { pictureLints, STOP_EVERY_S, STOPS_LEAST } from "../src/film-picture-lints.ts";
import { playerShots, type PlayShot } from "../src/film-player.ts";
import { seeShot, TILES_MOST } from "../src/film-see.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { runFilmWords, toFind } from "../src/film-words.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { CLIP_GUESS, clipCutSays } from "../src/ui/pages/film-shot.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`;
const SAID = "I went all the way down there and I didn't see it twice, not once";
async function film(script: string, get: (what?: string) => boolean = () => true, files: "own" | "same" = "own") {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) if (get(w.what)) {
    const name = /v=([a-z]+)/.exec(w.find.url)![1];
    await addFilmClip(db, { projectId: id, ref: w.ref, key: `u/${name}${files === "own" ? `-${w.ref.i}-${w.cut ?? 0}` : ""}.mp4`, mime: "video/mp4", durMs: 60_000, /* Each file has its own room before the part that was asked for. */ startMs: files === "own" ? 3000 + w.ref.i * 500 : 3000, stock: { credit: "x", url: w.find.url, licence: "x", note: "" }, ...(w.find.look ? { look: w.find.look } : {}), ...(w.cut === undefined ? {} : { cut: w.cut }) } as Parameters<typeof addFilmClip>[1]);
    if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1 WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
  }
  const at = async (i: number) => { const x = await now(), s = x.film.sections[0]; return { clip: clipOf(x.clips, { section: s.id, i }), b: s.blocks[i], play: playerShots(x.film, x, x.wide).filter((q) => q.section === s.id)[i] }; };
  /* The machine: a word every half second from half a second after where it was told to look from. */
  const asked: string[][] = [], machine = (p = 0.9) => async (_k: string, _on: string, qs: Array<{ startMs: number; endMs: number; words: string[] }>): Promise<Array<QuoteHeard | null>> => qs.map((q) => { asked.push(q.words); return { words: q.words.map((_, k) => [3.2 + k * 0.5, 3.6 + k * 0.5, p] as [number, number, number]), before: null, after: null, levels: Array.from({ length: Math.round((q.endMs - q.startMs) / 10) }, () => -20) }; });
  return { raw, db, id, now, at, asked, find: (p?: number) => runFilmWords({ DB: db }, "u1", id, machine(p), () => Date.now() + 1000), left: async () => { const x = await now(); return toFind(x.film, x.clips).length; } };
}
const HEARD = `"${SAID}."\n[clip: Him at the door | ${v("door")} | 1:00-1:10 | A | free | own sound]`, BACK = `${HEARD}\n\n[run it back: "didn't see it twice"]`;

test("ACCEPTANCE: words run back are on for about as long as they take, with the clip not here, here, looked in and never found", async () => {
  const none = await film(BACK, () => false);
  assert.equal((await none.at(0)).b.dur, 10);
  assert.ok((await none.at(1)).b.dur <= 5, `with nothing here it is ${(await none.at(1)).b.dur} seconds, and it was ten`);
  /* Here, and nobody has looked: from about where they are. */
  const f = await film(BACK), guess = await f.at(1), [a, z] = shareOf(SAID, "didn't see it twice")!;
  assert.ok(guess.b.dur <= 5 && guess.clip!.look!.stop! < 5);
  assert.ok(Math.abs((guess.clip!.fromMs - 3500) / 1000 - (a * 10 - 0.6)) < 0.01, "as far into the clip as they are into the line, in its own file");
  assert.ok((guess.clip!.fromMs - 3500) / 1000 + guess.clip!.look!.stop! >= z * 10, "and past the end of them");
  assert.equal(clipCutSays(guess.clip!, guess.b.sound.said), CLIP_GUESS);
  assert.equal(await f.left(), 2, "and both are still to be looked in");
  /* The one before it is found first: that is enough. Its fourteen words start every half second from 3.2 into where it was looked for. */
  await runFilmWords({ DB: f.db }, "u1", f.id, async (k, on, qs) => { if (/-1-/.test(k)) throw new Error("gone"); return qs.map((q) => ({ words: q.words.map((_, i) => [3.2 + i * 0.5, 3.6 + i * 0.5, 0.9] as [number, number, number]), before: null, after: null, levels: Array.from({ length: 1700 }, () => -20) })); }, () => Date.now() + 1000);
  const known = await f.at(1), first = 3.2 + 9 * 0.5;
  assert.ok(Math.abs((known.clip!.fromMs - 500) / 1000 - (first - 0.08)) < 0.02, `${known.clip!.fromMs}`);
  assert.ok(Math.abs(known.clip!.look!.stop! - (4 * 0.5 + 0.04)) < 0.05, `four words of it, ${known.clip!.look!.stop}`);
  assert.equal(known.b.dur, 2);
  assert.ok(known.play.dur < 2.6, `on for ${known.play.dur}`);
  assert.equal(known.clip!.words!.heard!.length, 4);
  assert.equal(known.clip!.words!.guess, undefined);
  assert.equal(await f.left(), 0, "and there is nothing left to look for");
  assert.equal(filmScript(await f.now()), filmScript(await none.now()), "and the script is what it was");
});

test("looked for and not found, it is where it should be and not all of the clip; longer than it was planned, it is still whole", async () => {
  const f = await film(BACK);
  await f.find(0.1);
  const { clip, b } = await f.at(1);
  assert.deepEqual([clip!.words!.guess, await f.left()], [true, 0]);
  assert.ok(b.dur <= 5);
  /* Said slowly: four words over six seconds, where four was thought enough. */
  const slow = await film(BACK);
  await runFilmWords({ DB: slow.db }, "u1", slow.id, async (_k, _o, qs) => qs.map((q) => ({ words: q.words.map((_, i) => (q.words.length === 4 ? [3 + i * 1.5, 4.4 + i * 1.5, 0.9] : [3 + i * 0.3, 3.2 + i * 0.3, 0.1]) as [number, number, number]), before: null, after: null, levels: Array.from({ length: 1700 }, () => -20) })), () => Date.now() + 1000);
  const s = await slow.at(1);
  assert.ok(s.play.dur >= 5.8, `${s.play.dur} seconds for words that take six`);
  /* All of it run back is all of it. */
  const all = await film(`${HEARD}\n\n[run it back]`);
  assert.equal((await all.at(1)).b.dur, 10);
  assert.deepEqual([againSecs("one two three four", "two", 8), againSecs("one two", "one two", 8.2), againSecs("one two three", "two", 1)], [3, 9, 1]);
});

test("exact: the times stand, whatever the words are and wherever they fall", async () => {
  const clip = (look: string, t = "1:00.2-1:04.6") => `"You weirdo losers."\n[clip: Him at the door | ${v("door")} | ${t} | A | free | own sound${look}]`;
  const f = await film(clip(" | exact"));
  assert.equal(await f.left(), 0, "there is nothing to look for");
  const x = await f.at(0);
  assert.deepEqual([x.clip!.fromMs, x.clip!.look!.stop], [3000, 4.4]);
  assert.ok(Math.abs(x.play.dur - 4.4) < 0.8);
  assert.match(filmScript(await f.now()), /\| own sound \| exact\]|\| exact \| own sound\]/);
  /* Without it the cut is on the words, as it was. */
  const g = await film(clip(""));
  await g.find();
  assert.ok((await g.at(0)).clip!.look!.stop! < 2.5);
  /* Words on the screen land on a word of it: the words are found, and the times still stand. */
  const h = await film(`${clip(" | exact")}\n[on screen: His word | on "losers"]`);
  assert.equal(await h.left(), 1);
  await h.find();
  const y = await h.at(0);
  assert.deepEqual([y.clip!.fromMs, y.clip!.look!.stop, y.clip!.words!.heard!.length, await h.left()], [3000, 4.4, 3, 0]);
  assert.ok(y.play.notes![0].at > 0.5);
  /* Whole seconds too; and only where there is something for it to mean. */
  assert.equal((await (await film(clip(" | exact", "1:00-1:04"))).at(0)).clip!.look!.stop, 4);
  for (const bad of [`He left.\n[clip: Him | ${v("door")} | 1:00-1:04 | exact]`, `He left.\n[clip: Him | ${v("door")} | own sound | exact]`]) assert.match(cuesIn(bad).problems[0], /exact/);
});

test("ACCEPTANCE: a line with several clips is seen clip by clip, each by its own video's times and link", async () => {
  const f = await film(`He was in all of them, for all of those years.\n[clip: First | ${v("one")} | 0:20-0:24 | A | free]\n[then: Second | ${v("two")} | 5:00-5:04 | B | free]\n[then: Third | ${v("three")} | 1:01:00-1:01:04 | C | free]`), n = await f.now(), s = seeShot(n, 1)!;
  assert.equal(s.tiles.length, TILES_MOST);
  for (const [k, name, m] of [[1, "one", /^Clip 1, 0:/], [2, "two", /^Clip 2, (?:4:5|5:0)/], [3, "three", /^Clip 3, 1:0[01]:/]] as const) {
    const mine = s.tiles.filter((t) => t.key === `u/${name}-0-${k - 1}.mp4`);
    assert.equal(mine.length, 4);
    for (const t of mine) assert.match(t.label, m);
    assert.ok(s.lines.some((l) => l.startsWith(`Clip ${k} uses `) && l.includes(v(name))), name);
  }
  const two = seeShot(n, 1, 2)!;
  assert.deepEqual([two.tiles.length, new Set(two.tiles.map((t) => t.key)).size], [TILES_MOST, 1]);
  assert.match(two.lines.join("\n"), /clip 2 of 3[\s\S]*two/);
  assert.equal(seeShot(n, 1, 4), null);
});

type Clip = NonNullable<PlayShot["clip"]>;
const shot = (startS: number, o: Partial<PlayShot> = {}, clip: Partial<Clip> = {}): PlayShot => ({ section: "s1", sceneTitle: "The shop", sceneN: 1, shot: Math.round(startS) + 1, shots: 9, startS, dur: 5, look: "clip", what: `at ${startS}`, label: "", faint: false, drawing: null, image: null, made: null, camera: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false, ramp: null, sound: { mode: "vo", says: "", text: "", take: null }, clip: { src: "x", durS: 60, fromS: 0, sound: false, ...clip }, ...o }) as PlayShot;
const freeze = (t: number, section = "s1", sceneTitle = "The shop"): PlayShot => shot(t, { section, sceneTitle }, { view: { box: [0, 0, 1, 1], push: 0, drain: 0.3 } } as Partial<Clip>);

test("a film that stops somebody too often is told, by how long it is, and where most of them are", () => {
  const every = (k: number, gap: number) => Array.from({ length: k }, (_, i) => [freeze(i * gap, i < 4 ? "s1" : `s${i}`, i < 4 ? "The shop" : `Part ${i}`), shot(i * gap + 6)]).flat();
  const said = pictureLints(every(19, 47)).find((x) => x.kind === "worn")!;
  assert.match(said.text, /stops somebody 19 times, 4 of them in “The shop”/);
  assert.equal(pictureLints(every(STOPS_LEAST, 40)).find((x) => x.kind === "worn"), undefined);
  assert.equal(pictureLints(every(8, STOP_EVERY_S)).find((x) => x.kind === "worn"), undefined, "eight in twelve minutes is one every minute and a half");
});

test("one video for more than a minute, in a film that has others", () => {
  const of = (t: number, url: string) => shot(t, { find: { url, atS: t, source: "x" } as unknown as PlayShot["find"] }), run = (k: number) => Array.from({ length: k }, (_, i) => of(i * 5, "a"));
  assert.match(pictureLints([...run(14), of(80, "b"), of(85, "c")]).find((x) => x.kind === "same")!.text, /stays on one video for more than 60 seconds/);
  assert.equal(pictureLints([...run(11), of(80, "b"), of(85, "c")]).find((x) => x.kind === "same"), undefined);
  assert.equal(pictureLints([...run(14), of(80, "b")]).find((x) => x.kind === "same"), undefined, "a film about one video is about one video");
});
