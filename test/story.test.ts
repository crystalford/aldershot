/**
 * ONE STORY, EVERY TIME IT WAS TOLD (src/story.ts, decision 268). In the
 * person's terms: he has told the one about the shop fire for years. I name
 * it, give the words that come up in it, and get every telling by date, with
 * the number that grew. One that isn't the story I take out, and it stays out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer } from "../src/connect-tools.ts";
import { personFile } from "../src/person-file.ts";
import { library, makeGroup } from "../src/footage-library.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { addPieces } from "../src/material.ts";
import { numbersAt } from "../src/said-clash.ts";
import { changesIn, changeSays, dropStory, getStory, isOut, keepStory, notIt, storiesOn, storyWords, tellingsIn, tellingsOf } from "../src/story.ts";
import { renderStory, STORY } from "../src/ui/pages/story.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const id11 = (k: string): string => k.padEnd(11, "0");
type L = [number, number, string];
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  const say = (v: string, up: string | null, title: string, lines: L[]): void => {
    raw.prepare("INSERT INTO video_about (user_id, video, title, channel, page, up, secs, at) VALUES ('u1', ?, ?, 'The Brill Show', '', ?, 6000, 1)").run(id11(v), title, up);
    raw.prepare("INSERT INTO home_looks (id, user_id, hunt_id, kind, ask, status, answer, created_at, done_at) VALUES (?, 'u1', 'h', 'words', ?, 'done', ?, ?, ?)").run(`l${v}`, id11(v), JSON.stringify(lines), Date.now(), Date.now());
  };
  const film = await createFilmFromScript(db, "u1", { title: "Ned", script: "# One\n\nNed Brill, again." });
  await addPieces(db, film, "u1", ["late", "young", "other", "none"].map((v) => ({ kind: "link" as const, url: `https://www.youtube.com/watch?v=${id11(v)}`, title: `Ned Brill, ${v}` })));
  say("late", "2021-03-02", "Ned Brill at length", [[100, 106, "so the fire took the whole shop"], [106, 112, "and it was five days before the insurance man came"], [400, 406, "my insurance is a good company"]]);
  say("young", "2014-05-01", "Ned Brill, young", [[20, 26, "there was a fire at the shop"], [26, 33, "I waited three days for the insurance"]]);
  say("other", null, "Ned Brill somewhere", [[5, 9, "I like a fire in winter"], [300, 306, "the shop opens at nine"]]);
  raw.prepare("INSERT INTO home_looks (id, user_id, hunt_id, kind, ask, status, created_at) VALUES ('lw', 'u1', 'h', 'words', ?, 'queued', ?)").run(id11("none"), Date.now());
  const g = (await makeGroup(db, "u1", "Ned Brill", ["Ned Brill"]))!, items = async () => (await personFile(db, "u1", g, (await library(db, "u1", [])).items))!.videos;
  return { raw, db, g, items };
}

test("ACCEPTANCE: every telling by the day it went up, and the number that isn't the same, each with its day; one word of it alone is no telling", async () => {
  const w = await world(), id = (await keepStory(w.db, "u1", w.g, { name: "The shop fire", words: storyWords("fire, shop, insurance") }))!, s = (await getStory(w.db, "u1", id))!, t = await tellingsOf(w.db, "u1", s, await w.items());
  assert.deepEqual(t.told.map((x) => [x.day, Math.round(x.from)]), [["2014-05-01", 20], ["2021-03-02", 100]]);
  assert.match(t.told[1]!.text, /^so the fire took .* insurance man came$/, "all of it, in his words");
  assert.deepEqual(t.changes.map((c) => changeSays(c, t.told)), ["“three days” (2014-05-01); “five days” (2021-03-02)"]);
  assert.deepEqual([t.read, t.unread, t.out], [3, 1, 0]);
  const page = renderStory(s, { id: w.g, name: "Ned Brill" }, t);
  assert.match(page, /<u data-content>five days<\/u>/);
  assert.match(page, /<b data-content>fire<\/b>/);
  assert.match(page, /<strong data-content>three days<\/strong><span data-content><a href="#t0">/);
  assert.ok(page.includes(STORY.two));
});

test("one that isn't the story is taken out and stays out, though the captions fall a little differently next time; and back again", async () => {
  const w = await world(), id = (await keepStory(w.db, "u1", w.g, { name: "The shop fire", words: ["fire", "shop"] }))!, all = async () => tellingsOf(w.db, "u1", (await getStory(w.db, "u1", id))!, await w.items());
  const first = (await all()).told[0]!;
  await notIt(w.db, "u2", (await getStory(w.db, "u1", id))!, first.key);
  assert.equal((await all()).told.length, 2, "only I can take one out");
  await notIt(w.db, "u1", (await getStory(w.db, "u1", id))!, first.key);
  const now = await all();
  assert.deepEqual([now.told.length, now.out], [1, 1]);
  assert.deepEqual([isOut({ item: first.item, from: first.from + 4 }, [first.key]), isOut({ item: first.item, from: first.from + 400 }, [first.key]), isOut({ item: "x", from: first.from }, [first.key])], [true, false, false]);
  await notIt(w.db, "u1", (await getStory(w.db, "u1", id))!, null);
  assert.equal((await all()).told.length, 2);
});

test("a story is mine: kept once by its name, its words changed where it is, gone when dropped, and nobody else's to read or change", async () => {
  const w = await world(), keep = (u: string, name: string, words: string[], id?: string) => keepStory(w.db, u, w.g, { id, name, words });
  const id = (await keep("u1", "The shop fire", ["fire"]))!;
  assert.deepEqual([await keep("u2", "Mine", ["x"]), await keep("u1", " ", ["fire"]), await keep("u1", "No words", [])], [null, null, null]);
  assert.equal(await keep("u1", "the SHOP fire", ["fire", "shop"]), id);
  assert.deepEqual((await storiesOn(w.db, "u1", w.g)).map((s) => s.words), [["fire", "shop"]]);
  assert.equal(await getStory(w.db, "u2", id), null);
  await dropStory(w.db, "u2", id);
  assert.ok(await getStory(w.db, "u1", id));
  await dropStory(w.db, "u1", id);
  assert.equal(await getStory(w.db, "u1", id), null);
  assert.deepEqual(storyWords("fire, Fires, the shop,, \"the boss\"; of"), ["fire", "the shop", "the boss", "of"], "the same word twice is one");
});

test("a run ends where he leaves it, and no telling goes on for ever", () => {
  const p = (from: number, text: string) => ({ video: "v", from, to: from + 10, text });
  assert.deepEqual(tellingsIn([p(0, "the fire"), p(20, "nothing here"), p(40, "the shop"), p(200, "a fire"), p(210, "the shop again")], ["fire", "shop"], "v").map((t) => [t.from, t.to]), [[0, 50], [200, 220]]);
  assert.ok(tellingsIn(Array.from({ length: 80 }, (_, i) => p(i * 10, "fire shop")), ["fire", "shop"], "v").every((t) => t.to - t.from <= 300));
  assert.equal(tellingsIn([p(0, "the fire")], ["fire"], "v").length, 1, "one word is enough where it is all there is");
  assert.equal(tellingsIn([p(0, "the boss")], ["my boss", "fire"], "v").length, 0);
});

test("a number two tellings share isn't a change, one that is a number of something else isn't either, and which words say it is known", () => {
  const t = (s: string) => ({ numbers: numbersAt(s.split(" ")).filter((x) => x.of).map((x) => ({ ...x, words: s.split(" ").slice(x.at, x.till + 1).join(" ") })) });
  assert.deepEqual(changesIn([t("it was three days"), t("three days or four days")]), []);
  assert.deepEqual(changesIn([t("it was three days"), t("it was five miles")]), []);
  assert.deepEqual(changesIn([t("they paid $300 for it"), t("they paid two hundred dollars")]).map((c) => c.said.map((s) => [s.words, s.n])), [[["$300", 300], ["two hundred dollars", 200]]]);
  assert.deepEqual(numbersAt("we waited twenty five long days".split(" ")), [{ n: 25, of: "long", at: 2, till: 4 }]);
});

test("a chat keeps it and reads it, and is told to listen before it calls a number a change", async () => {
  const w = await world(), t = connectServer(w.db, "u1", "c1", "https://x.test");
  const call = async (a: object) => { const r = (await (t as unknown as { call: (n: string, a: object) => Promise<unknown> }).call("track_story", a)) as { content: Array<{ text: string }>; isError?: boolean }; return { text: r.content[0]!.text, bad: Boolean(r.isError) }; };
  assert.match((await call({ name: "Ned Brill", story: "The shop fire" })).text, /There is no story called that/);
  const got = await call({ name: "Ned", story: "The shop fire", words: ["fire", "shop", "insurance"] });
  assert.match(got.text, /told 2 times in the 3 of their videos/);
  assert.match(got.text, /listen to both/);
  assert.match(got.text, /watch\?v=young000000&t=20s: there was a fire/);
  assert.match((await call({ name: "Ned Brill", story: "the shop fire" })).text, /three days/, "the name alone is enough after that");
});
