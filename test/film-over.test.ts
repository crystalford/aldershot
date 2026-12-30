/**
 * WORDS OVER THEIR CLIP, CLOSER ON A WORD, THE HOLD AND RUNNING IT BACK
 * (decisions 120 to 123).
 *
 * Acceptance in the person's terms: what I put on the screen comes up on the
 * word I said and no sooner; the picture jumps in on that word; somebody I
 * hold on stays after their last word with no sound and no music; and what I
 * run back is said again, only the words I asked for, from the clip that is
 * already there.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { quoteWords, type QuoteHeard } from "../src/clip-words.ts";
import { addFilmClip, clipOf, setWordCut } from "../src/film-clips.ts";
import { musicLevel } from "../src/film-music.ts";
import { CLOSER_BY, overLines, overOf, overSvg, placeOf, readFor, whenSaid } from "../src/film-over.ts";
import { BACK_S } from "../src/film-pace.ts";
import { playerShots, reelView, type PlayShot } from "../src/film-player.ts";
import { filmRenderPlan } from "../src/film-render.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { seeSwap, swapIn } from "../src/film-swap-store.ts";
import { keptOf, toFind } from "../src/film-words.ts";
import { filmScript } from "../src/film-write.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { whereNow } from "../src/film-moved.ts";
import { changeOver, overAt } from "../src/film-over-change.ts";
import { HOLD_OFF, HOLD_ON, overBlock } from "../src/ui/pages/over.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = "https://www.youtube.com/watch?v=vote0000000", SAID = "I have never missed a vote on this and everybody knows it.";
const CLIP = `"${SAID}"\n[clip: Him at the desk | ${V} | 0:10-0:16 | A | free | own sound]`;
const words = quoteWords(SAID);
/** Said from two seconds into the stretch looked in, half a second a word. */
const heard: QuoteHeard = { words: words.map((_, i) => [3 + i * 0.5, 3.4 + i * 0.5, 0.9]), before: 1, after: 3.4 + words.length * 0.5 + 2, levels: Array(2000).fill(-50) };

async function film(under: string, find = true) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Votes", script: `# Votes\n\n${CLIP}${under}` }), now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), n = await now();
  for (const w of wantedOf(n.film, n.finds, n.clips)) {
    await addFilmClip(db, { projectId: id, ref: w.ref, key: "vote.mp4", mime: "video/mp4", durMs: 60_000, startMs: 10_000, stock: { credit: "A", url: w.find.url, licence: "free", note: "" }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.look ? { look: w.find.look } : {}) });
    if (w.spoken) raw.prepare("UPDATE film_clips SET own_sound = 1, quiet = '[]' WHERE project_id = ? AND section = ? AND block = ?").run(id, w.ref.section, w.ref.i);
  }
  if (find) {
    const m = await now();
    for (const t of toFind(m.film, m.clips)) {
      /* What is asked for is found where it is in what he said. */
      const from = placeOf(SAID, t.words.join(" "))!, h = { ...heard, words: heard.words.slice(from, from + t.words.length), before: from ? heard.words[from - 1]![1] : 1, after: from + t.words.length < words.length ? heard.words[from + t.words.length]![0] : heard.after };
      await setWordCut(db, id, t.clip.id, keptOf(t, h, 1));
    }
  }
  return { raw, db, id, now, shots: async (): Promise<PlayShot[]> => { const x = await now(); return playerShots(x.film, x, x.wide).filter((s) => s.section); } };
}
/** Into the file: the stretch looked in starts three seconds before the ten it was told. */
const inFile = (i: number): number => 7 + 3 + i * 0.5;

test("ACCEPTANCE: what I put on the screen comes up on the word, by where it is heard, and stays to the end", async () => {
  const f = await film(`\n[on screen: He missed eleven. | on "never"]\n\nHe did.`), [s] = await f.shots(), at = inFile(words.indexOf("never")) - s.clip!.fromS;
  assert.equal(s.notes!.length, 1);
  assert.ok(Math.abs(s.notes![0].at - at) < 0.011, `${s.notes![0].at} for ${at}`);
  assert.equal(s.notes![0].till, s.dur);
  assert.match(s.notes![0].svg, />He missed eleven\.</);
  /* And before anything has listened to it, by how much of the line comes first. */
  const g = (await (await film(`\n[on screen: He missed eleven. | on "never"]`, false)).shots())[0];
  assert.ok(g.notes![0].at > 0.3 && g.notes![0].at < g.dur / 3);
  /* With no word named it is there from the start; two of them take turns. */
  const two = (await (await film(`\n[on screen: Not so.]\n[on screen: He missed eleven. | on "vote"]`)).shots())[0].notes!;
  assert.ok(two[0].at === 0 && two[0].till === two[1].at && two[1].till > two[1].at);
});

test("the picture jumps in on the word and stays, on the same frame in the page and the file", async () => {
  const f = await film(`\n[closer: "never"]\n[closer: "everybody"]`), n = await f.now(), all = playerShots(n.film, n, n.wide), [s] = all, v = s.clip!.view!;
  assert.deepEqual(v.closer!.map((u) => Math.abs(u * s.dur - (inFile(words.indexOf("never")) - s.clip!.fromS)) < 0.02), [true, false]);
  const wide = (u: number) => { const [l, , r] = reelView([0, 0, 1, 1], 16 / 9, 16 / 9, u, 0, v.closer); return r - l; };
  assert.equal(wide(v.closer![0] - 0.001), 1);
  assert.ok(Math.abs(wide(v.closer![0]) - 1 / CLOSER_BY) < 1e-9 && Math.abs(wide(1) - 1 / CLOSER_BY ** 2) < 1e-9);
  assert.deepEqual(filmRenderPlan(all, {}).cuts[0].clip?.view?.closer, v.closer);
  assert.ok(String(reelView).includes("1.18") && CLOSER_BY === 1.18, "the encoder is sent the function as it stands, and has the number itself");
});

test("a jump in lasts to the next cut and no further", async () => {
  const f = await film(`\n\nHe missed eleven of them, and then he missed the one after that, and he said so on the stairs.\n[clip: The door | ${V.replace("vote", "door")} | 0:01-0:05 | B | free]\n[then: The stairs | ${V.replace("vote", "stai")} | 0:01-0:05 | C | free]\n[closer: "eleven"]`), s = (await f.shots())[1];
  assert.deepEqual(s.montage!.cuts.map((c) => c.view?.closer?.length ?? 0), [1, 0]);
});

test("a hold stays on them after the last word: their sound gone, the music out, nobody else over it", async () => {
  const DOOR = `\n\nHe did, and then he went out by the back door as if nobody had seen him do it.\n[clip: The door | ${V.replace("vote", "door")} | 0:01-0:09 | B | free]`, plain = await film(DOOR), held = await film(`\n[hold]${DOOR}`), [a] = await plain.shots(), [b, after] = await held.shots();
  assert.ok(Math.abs(b.dur - a.dur - (1.5 - 0.25)) < 0.02, `${a.dur} then ${b.dur}`);
  assert.ok(b.heard!.to <= a.heard!.to + 0.01 && b.dur - b.heard!.to > 1.4);
  assert.equal(musicLevel(b), 0);
  assert.ok((await plain.shots())[1].mix, "without it he is still on screen as I start");
  assert.ok(musicLevel(a) > 0 && !b.tail && !after.mix);
});

test("ACCEPTANCE: run back, it is the same clip again, only the words asked for, closer, with them on the screen, and the picture runs back to it", async () => {
  const f = await film(`\n\n[run it back: "never missed a vote"]\n\nHe missed eleven.`), [one, two, three] = await f.shots(), from = inFile(words.indexOf("never"));
  assert.equal(three.sound.text, "He missed eleven.");
  assert.equal(two.clip!.src, one.clip!.src);
  assert.ok(two.clip!.sound && Math.abs(two.clip!.fromS - from) < 0.15 && Math.abs(two.dur - 2) < 0.7, JSON.stringify([two.clip, two.dur, from]));
  assert.deepEqual([two.clip!.view!.closer, two.notes!.map((n) => [n.at, n.text])], [[0], [[0, "“never missed a vote”"]]]);
  const w = one.rewind!;
  assert.ok(Math.abs(one.dur - w.at - BACK_S) < 0.002 && w.to === two.clip!.fromS && w.from > w.to + 1 && w.from <= one.clip!.fromS + one.dur);
  assert.ok(w.at >= one.heard!.to, "he has finished before it runs");
  const n = await f.now(), plan = filmRenderPlan(playerShots(n.film, n, n.wide), {});
  assert.deepEqual([plan.cuts[0].rewind, plan.cuts[1].rewind, plan.cuts[1].notes!.length], [w, undefined, 1]);
  /* All of it, where nobody says which words. */
  const all = await film("\n\n[run it back]"), again = (await all.now()).film.sections[0].blocks[1];
  assert.equal(again.sound.said, SAID);
  assert.equal(wantedOf((await f.now()).film, (await f.now()).finds, (await f.now()).clips).length, 0);
});

test("the script the film writes has them all as they were put, and changes nothing; one taken out is the only change", async () => {
  const f = await film(`\n[hold]\n[on screen: He missed eleven. | on "never"]\n[closer: "vote"]\n\n[run it back: "never missed a vote"]\n\nHe did.\n[on screen: Twice.]`), text = filmScript(await f.now());
  for (const has of [/\| hold 1\.5 \|/, /\[on screen: He missed eleven\. \| on "never"\]/, /\[closer: "vote"\]/, /\n\n\[run it back: "never missed a vote"\]\n\n/, /He did\.\n\[on screen: Twice\.\]/]) assert.match(text, has);
  assert.equal((await seeSwap(f.db, f.id, text, "Votes"))!.changes, false, text);
  const less = text.replace(/\n\[closer: "vote"\]/, ""), seen = (await seeSwap(f.db, f.id, less, "Votes"))!, lines = seen.sections[0].lines;
  assert.deepEqual([seen.changes, lines[0].over?.closer, lines[0].over?.words?.length, lines.slice(1).some((l) => l.over)], [true, undefined, 1, false]);
  assert.ok(await swapIn(f.db, f.id, less, "Votes"));
  const after = (await f.shots())[0];
  assert.ok(after.notes?.length === 1 && !after.clip!.view?.closer && after.clip!.linger);
  const still = (await f.shots())[0].clip!.src;
  assert.ok(await swapIn(f.db, f.id, less.replace(" | hold 1.5", ""), "Votes"));
  const free = (await f.shots())[0];
  assert.ok(!free.clip!.linger && free.clip!.src === still && free.dur < after.dur - 1, "let go of, and it is the same clip");
  assert.ok(await swapIn(f.db, f.id, less.replace(/\n\[on screen: He missed[^\n]*/, ""), "Votes"));
  assert.equal((await f.shots())[0].notes, undefined, "and what a script no longer says is gone");
});

test("a clip listened to before the words' own times were kept is listened to again, once, where something is to land on one", async () => {
  const f = await film(`\n[closer: "never"]`), n = await f.now(), c = clipOf(n.clips, { section: n.film.sections[0].id, i: 0 })!;
  assert.deepEqual(toFind(n.film, n.clips), []);
  const cut = JSON.parse((f.raw.prepare("SELECT word_cut FROM film_clips WHERE id = ?").get(c.id) as { word_cut: string }).word_cut);
  delete cut.heard;
  await setWordCut(f.db, f.id, c.id, cut);
  const m = await f.now();
  assert.equal(toFind(m.film, m.clips).length, 1);
  await swapIn(f.db, f.id, `# Votes\n\n${CLIP}`, "Votes");
  const p = await f.now();
  assert.equal(toFind(p.film, p.clips).length, 0, "and not where nothing is");
});

test("the shot's page puts each on and takes it off, says why it can't, and the script has it either way", async () => {
  const f = await film("\n\nHe did."), was = `${(await f.now()).film.sections[0].id}:0`, here = async () => { const [section, i] = (await whereNow(f.db, f.id, was))!.split(":"); return { section, i: Number(i) }; }, at = await here(), press = async (does: string, text = "", on = "", k = 0) => changeOver(f.db, { id: f.id, title: "Votes" }, (await getFilmPlan(f.db, f.id))!, await here(), { does, text, on, k }), script = async () => filmScript(await f.now());
  assert.deepEqual(overAt(await f.now(), at), { over: {}, first: true, said: true, clip: true, heard: { linger: false } });
  assert.equal(await press("words", "He missed eleven.", "never"), null);
  assert.equal(await press("words", "Twice.", "banana"), "words");
  assert.equal(await press("words", "x".repeat(200)), "long");
  assert.equal(await press("closer", "", "vote"), null);
  assert.equal(await press("hold"), null);
  assert.match(await script(), /\| hold 1\.5 \|[^\n]*\n\[on screen: He missed eleven\. \| on "never"\]\n\[closer: "vote"\]\n\nHe did\./);
  assert.equal(overAt(await f.now(), at)!.heard!.linger, true);
  assert.equal(await press("back", "", "banana"), "words");
  assert.equal(await press("back", "", "missed a vote"), null);
  assert.match(await script(), /\[closer: "vote"\]\n\n\[run it back: "missed a vote"\]\n\nHe did\./);
  assert.equal(await press("words-off"), null);
  assert.equal(await press("closer-off"), null);
  assert.equal(await press("hold-off"), null);
  assert.ok(!/hold 1|on screen|closer/.test(await script()));
  const block = overBlock("p", "s:0", { over: { words: [{ text: "<b>", on: '"' }] }, said: true, clip: true, heard: { linger: true } });
  assert.ok(!block.includes("<b>") && block.includes(HOLD_OFF) && !block.includes("undefined"));
  assert.ok(!overBlock("p", "s:0", { over: {}, said: false, clip: false, heard: null }).includes(HOLD_ON), "nobody to hold on");
});

test("what can't be done says so, in the words of the script", () => {
  const no = (under: string): string => { try { scriptToFilm({ title: "T", script: `# T\n\n${CLIP}${under}` }); return ""; } catch (e) { return (e as Error).message; } };
  assert.match(no(`\n[on screen: No. | on "banana"]`), /“banana” isn’t in the words above/);
  assert.match(no(`\n[closer: "banana"]`), /“banana” isn’t in the words above/);
  assert.match(no(`\n[on screen: ${"long ".repeat(30)}]`), /more than can be read/);
  assert.match(no(`\n[on screen: No. | 0:03]`), /which word it comes up on/);
  assert.match(no(`\n\n[run it back: "I always vote"]`), /isn’t in what was just said/);
  assert.match(no(`\n\n# Next\n\n[run it back]`), /nobody talking before it/);
  assert.match(no(`\n\nA line.\n[clip: A door | ${V} | 0:01-0:04 | A | free]\n[hold]`), /somebody talking above it/);
  assert.match(no(`\n\nA line.\n[clip: A door | ${V} | 0:01-0:04 | A | free | hold 9]`), /longer or shorter than it can/);
  assert.equal(no(`\n[hold]\n[on screen: No. | on "never"]\n[closer: "vote"]\n\n[run it back]`), "");
});

test("the small parts: where a phrase is, when it is said, how it is set, and what a rule may hold", () => {
  assert.equal(placeOf("I'll never do 21 of these. Never.", "never"), 1);
  assert.equal(placeOf("One two three", "two three"), 1);
  assert.equal(placeOf("One two three", "three two"), null);
  assert.equal(whenSaid("a b c d", "c", 8), 4);
  assert.equal(whenSaid("a b c d", "c", 8, [0, 1, 1.5, 3]), 1.5);
  assert.equal(whenSaid("a b c d", "c", 8, [0, 1, null, 3], (s) => s * 100), 50);
  assert.deepEqual(overLines("He voted against it. Twice."), ["He voted against it. Twice."]);
  assert.ok(overLines("He voted against it twice and then said that he had never seen it before in his life").every((l) => l.length <= 34 && l.includes(" ")));
  assert.ok(!overSvg(`<b>"x" & y`).includes("<b>") && overSvg("a", true) !== overSvg("a"));
  assert.ok(readFor("one two three four") > readFor("one"));
  assert.deepEqual(overOf({}), {});
  for (const bad of [null, [], { x: 1 }, { words: [{ text: "" }] }, { words: [{ text: "a", at: 3 }] }, { closer: [""] }, { closer: ["a", "b", "c", "d"] }]) assert.equal(overOf(bad), null, JSON.stringify(bad));
});
