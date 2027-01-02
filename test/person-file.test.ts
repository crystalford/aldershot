/**
 * THE FILE ON ONE PERSON (src/person-file.ts, decision 260). In the person's
 * terms: I've made two videos about him and I'm starting a third. One page has
 * everything he has said that I've used, by date, where I used it, my own
 * lines about him, and the facts; and a chat can read it before it writes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { connectServer, TOOLS } from "../src/connect-tools.ts";
import { library, makeGroup } from "../src/footage-library.ts";
import { scriptToFilm } from "../src/film-script.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { addPieces } from "../src/material.ts";
import { dayIn, dropFact, fileOn, fileText, keepFact, personFile, quotesScript } from "../src/person-file.ts";
import { renderPersonFile } from "../src/ui/pages/person-file.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const V = (k: string): string => `https://www.youtube.com/watch?v=aaaaaaaaaa${k}`;
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  const first = await createFilmFromScript(db, "u1", { title: "Ned at work", script: `# One\n\nNed Brill opened a shop.\n[clip: The shop | ${V("s")} | 0:10-0:14 | A town | free]\n\n"I have never been late."\n[clip: Ned at his desk | ${V("1")} | 1:00-1:04 | The Brill Show | free | own sound]\n\nNobody checked, and the nedle moved.` });
  const second = await createFilmFromScript(db, "u1", { title: "Ned again", script: `# One\n\n"I have never been late."\n[clip: Ned again | ${V("1")} | 1:00-1:04 | The Brill Show | free | own sound]\n\n"The bus was late, so I was late."\n[clip: Ned on the phone | ${V("2")} | 2:00-2:06 | The Brill Show | free | own sound]\n\n"He is a menace."\n[clip: A neighbour | ${V("3")} | 0:02-0:04 | The street | free | own sound]\n\nNed's shop shut.` });
  const other = await createFilmFromScript(db, "u2", { title: "Not mine", script: `# One\n\n"Ned is mine."\n[clip: Ned | ${V("4")} | 0:02-0:04 | The Brill Show | free | own sound]` });
  for (const [v, up] of [["1", "2021-03-02"], ["2", "2019-05-01"]]) raw.prepare("INSERT INTO video_about (user_id, video, title, channel, page, up, secs, at) VALUES ('u1', ?, ?, 'The Brill Show', '', ?, 600, 1)").run(`aaaaaaaaaa${v}`, `Show ${v}`, up);
  const g = (await makeGroup(db, "u1", "Ned Brill", ["Ned", "Brill"]))!;
  return { raw, db, first, second, other, g, file: async () => (await personFile(db, "u1", g, (await library(db, "u1", [])).items))! };
}

test("ACCEPTANCE: what he said is there once, by the day it went up, with every project it is in; a neighbour's words aren't his", async () => {
  const w = await world(), f = await w.file();
  assert.deepEqual(f.quotes.map((q) => [q.words, q.day, q.from, q.till, q.in.map((x) => x.name).sort()]), [["The bus was late, so I was late.", "2019-05-01", 120, 126, ["Ned again"]], ["I have never been late.", "2021-03-02", 60, 64, ["Ned again", "Ned at work"]]]);
  assert.deepEqual(f.lines.map((l) => l.words).sort(), ["Ned Brill opened a shop.", "Ned's shop shut."], "my own lines that name him, and not one with his name inside another word");
  assert.ok(!JSON.stringify(f).includes("is mine"), "somebody else's videos are theirs");
  assert.deepEqual(f.films.map((x) => x.name).sort(), ["Ned again", "Ned at work"]);
});

test("a quote and a note saved to a project are in it, one about somebody else isn't, and one used and saved is one quote", async () => {
  const w = await world();
  await addPieces(w.db, w.first, "u1", [{ kind: "quote", words: "I have never been late.", who: "Ned Brill", url: V("1"), from_s: 60, to_s: 64 }, { kind: "quote", words: "Shops are easy.", who: "Ned Brill" }, { kind: "note", words: "Ned sold the shop in 2022." }, { kind: "note", words: "The needle trade fell." }]);
  const f = await w.file();
  assert.deepEqual(f.quotes.map((q) => q.words), ["The bus was late, so I was late.", "I have never been late.", "Shops are easy."], "one with no day is last");
  assert.deepEqual(f.quotes[1]!.in.map((x) => `${x.name}, ${x.at ? "used" : "saved"}`).sort(), ["Ned again, used", "Ned at work, saved", "Ned at work, used"]);
  assert.deepEqual(f.notes.map((n) => n.words), ["Ned sold the shop in 2022."]);
});

test("a fact is kept with its day and its link, a day that isn't one is left out, only I can add to it or take one out", async () => {
  const w = await world(), id = (await keepFact(w.db, "u1", w.g, { words: " He  sold it. ", day: "2022-06", url: "https://example.org/a" }))!;
  assert.deepEqual([await keepFact(w.db, "u2", w.g, { words: "Mine now" }), await keepFact(w.db, "u1", w.g, { words: "  " })], [null, null]);
  await keepFact(w.db, "u1", w.g, { words: "Then he left.", day: "last June", url: "javascript:alert(1)" });
  assert.deepEqual((await w.file()).notes.map((n) => [n.words, n.day, n.url]).sort(), [["He sold it.", "2022-06", "https://example.org/a"], ["Then he left.", null, null]]);
  await dropFact(w.db, "u2", id);
  assert.equal((await w.file()).notes.length, 2);
  await dropFact(w.db, "u1", id);
  assert.equal((await w.file()).notes.length, 1);
  assert.deepEqual(["2022", "2022-06-01", "22", "2022-6", null].map(dayIn), ["2022", "2022-06-01", null, null, null]);
});

test("the ones I tick are a script that reads back: his words, his clip, its times, heard", async () => {
  const w = await world(), f = await w.file(), script = quotesScript("Ned Brill", f.quotes);
  const b = scriptToFilm({ title: "T", script }).plan.sections.flatMap((s) => s.blocks);
  assert.deepEqual(b.map((x) => [x.sound.mode, x.sound.said ?? x.sound.under ?? x.sound.text]), [["sync", "The bus was late, so I was late."], ["sync", "I have never been late."]]);
  assert.match(script, /2:00-2:06 \| The Brill Show \| free \| own sound/);
  assert.equal(quotesScript("N", [{ ...f.quotes[0]!, url: null }]), "");
});

test("nothing typed in it runs on the page, and every quote with a video can be ticked", async () => {
  const w = await world();
  await keepFact(w.db, "u1", w.g, { words: "<script>alert(1)</script>" });
  const html = renderPersonFile(await w.file(), { films: [{ id: w.first, title: "<b>" }] });
  assert.ok(!html.includes("<script>alert") && !html.includes("<b>") && !html.includes("undefined"));
  assert.equal(html.match(/name="quote"/g)!.length, 2);
  assert.match(html, /2 videos from 2019 to 2021/);
});

test("a chat reads it, looks in everything he has said, and keeps a fact; told plainly when there is no file, and makes one only with names", async () => {
  const w = await world(), t = connectServer(w.db, "u1", "c1", "https://x.test") as unknown as { call: (n: string, a: object) => Promise<{ content: Array<{ text: string }> }> };
  const ask = async (n: string, a: object): Promise<string> => JSON.stringify(await t.call(n, a));
  const read = await ask("person_file", { name: "ned" });
  for (const x of ["THE FILE ON NED BRILL", "2019-05-01", "used in “Ned at work”", "Ned Brill opened a shop.", `/footage/file?g=${w.g}`]) assert.ok(read.includes(x), x);
  assert.match(await ask("person_file", { name: "Somebody Else" }), /There is one on Ned Brill/);
  assert.match(await ask("add_to_person_file", { name: "Ned", fact: "He sold it.", day: "2022" }), /no link: tell the person it has no source/);
  assert.match(await ask("person_file", { name: "Ned Brill" }), /2022: He sold it\./);
  assert.match(await ask("add_to_person_file", { name: "Ada", fact: "She came." }), /no file on them yet/);
  assert.match(await ask("add_to_person_file", { name: "Ada", fact: "She came.", names: ["Ada"] }), /Kept in the file on Ada/);
  assert.equal(TOOLS.find((x) => x.name === "person_file")!.annotations.readOnlyHint, true);
  assert.equal(fileOn([{ id: "1", name: "Ned Brill", words: ["DSP"] }], "dsp")!.id, "1");
  void fileText;
});
