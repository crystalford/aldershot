/**
 * EVERY TIME SOMEBODY SAYS A WORD (decision 113).
 *
 * Acceptance in the person's terms: a chat asks for a word, and gets every
 * time it is said in the videos the film links to, with what is said round
 * it; a video not read yet is read by the person's own computer, once, and
 * the answer says what is still to come.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { cutFor } from "../src/clip-words.ts";
import { connectServer } from "../src/connect-tools.ts";
import type { ToolResult } from "../src/connect-mcp.ts";
import { saidIn, videosOf } from "../src/film-said-where.ts";
import { createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { answerLook, claimLook, failLook } from "../src/home-look.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const L = (s: number, e: number, t: string) => ({ s, e, t });
test("a word and more than one of it, across lines, with where in the line it is", () => {
  const lines = [L(0, 4, "you are an idiot and"), L(4, 8, "those people are Idiots."), L(8, 10, "you're idiotic"), L(10, 14, "all he cared"), L(14, 16, "about was this")];
  assert.deepEqual(saidIn(lines, "idiot", "v").map((h) => [h.video, h.atS, h.endS, h.said]), [["v", 2.4, 3.2, "idiot"], ["v", 7, 8, "Idiots."]]);
  assert.deepEqual(saidIn(lines, "Cared about").map((h) => [h.atS, h.before, h.said, h.after]), [[12.7, "and those people are Idiots. you're idiotic all he", "cared about", "was this"]]);
  assert.equal(saidIn(lines, "youre idiotic").length, 1, "an apostrophe is not a different word");
  assert.deepEqual([saidIn(lines, "?!").length, saidIn(lines, "idiot people").length, saidIn([], "idiot").length], [0, 0, 0]);
});

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0")}`, vid = (id: string) => id.padEnd(11, "0");
const SCRIPT = `# One\n\n"You did this."\n[clip: Him | ${v("a")} | 0:01-0:04 | Channel A | own sound]\n\nA line.\n[clip: Him again | ${v("b")} | 0:01-0:04 | Channel B]\n[then: ${v("a")} | 0:09-0:12]\n[quiet: A page | https://example.com/page | 0:01-0:02]`;
const text = (r: ToolResult) => (r.content[0] as { text: string }).text;
const caps = (...said: Array<[number, string]>) => JSON.stringify({ events: said.map(([s, t]) => ({ tStartMs: s * 1000, dDurationMs: 2000, segs: [{ utf8: t }] })) });

async function world(owner = 1) {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script: SCRIPT });
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  if (owner) raw.prepare("UPDATE v2_users SET is_owner = 1").run();
  raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at) VALUES ('u1', 'h', 't', 1)").run();
  raw.prepare("UPDATE home_fetchers SET seen_at = ?").run(Date.now());
  return { raw, db, id, find: (a: Record<string, unknown>) => connectServer(db, "u1", "g", "https://x.test").call("find_words", { film_id: id, ...a }) };
}

test("the videos of a film are the ones it links to, each once, the most used first", async () => {
  const w = await world(), now = await filmNow(w.db, w.id, (await getFilmPlan(w.db, w.id))!);
  assert.deepEqual(videosOf(now, [...Array.from({ length: 6 }, () => ({ url: v("c"), title: "C", who: null })), { url: null, title: "A note", who: null }]).map((x) => [x.id, x.name]), [[vid("c"), "C"], [vid("a"), "Channel A"], [vid("b"), "Channel B"]]);
});

test("ACCEPTANCE: the person's computer reads what hasn't been read, once, and each time the word is said comes back with its video and time", async () => {
  const w = await world();
  let t = text(await w.find({ words: "idiot" }));
  assert.match(t, /is said 0 times in 0 videos read so far\. 2 more are being read/);
  await w.find({ words: "idiot" });
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM home_looks").get() as { n: number }).n, 2, "asked for once each");
  const one = (await claimLook(w.db, "u1"))!;
  await answerLook(w.db, "u1", one.id, caps([5, "you are an idiot"], [3661, "what idiots they are"]));
  t = text(await w.find({ words: "idiot" }));
  assert.match(t, /is said 2 times in 1 video read so far\. 1 more is being read/);
  assert.match(t, new RegExp(`Channel A, https://www\\.youtube\\.com/watch\\?v=${vid("a")}\\n- 0:06\\.5 to 0:07: …you are an \\[idiot\\] what idiots they are…\\n- 1:01:01\\.5 to 1:01:02: `));
  w.raw.exec("UPDATE home_fetchers SET asked = NULL");
  const two = (await claimLook(w.db, "u1"))!;
  await failLook(w.db, "u1", two.id, "NO WORDS");
  assert.match(text(await w.find({ words: "idiot" })), /No captions to read: Channel B\.[\s\S]*good to a second or two/);
});

test("in other videos when they are given; and said plainly with no computer, no videos or nothing to look for", async () => {
  const w = await world();
  await w.find({ words: "hello", videos: [v("z"), "https://example.com/x"] });
  assert.deepEqual((w.raw.prepare("SELECT ask FROM home_looks").all() as Array<{ ask: string }>).map((r) => r.ask), [vid("z")]);
  assert.match(text(await w.find({ words: "hello", videos: ["https://example.com/x"] })), /None of those is a YouTube video/);
  assert.match(text(await w.find({ words: "…" })), /needs the words/);
  const other = await world(0);
  assert.match(text(await other.find({ words: "hello" })), /none is connected/);
  assert.equal((other.raw.prepare("SELECT COUNT(*) AS n FROM home_looks").get() as { n: number }).n, 0);
});

test("a clip of one word is cut on it when it is surely there, and not where it might be", () => {
  const h = (p: number) => ({ words: [[2, 2.4, p]] as Array<[number, number, number]>, before: 1.9, after: 2.5, levels: Array.from({ length: 500 }, () => -20) });
  const c = cutFor(h(0.9), ["idiot"], { in: 1, out: 4 })!;
  assert.ok(c.in! > 1.8 && c.out! < 2.6);
  assert.equal(cutFor(h(0.5), ["idiot"], { in: 1, out: 4 }), null);
});

test("with their computer off, a chat is told so at once, what waits, and to say it to the person", async () => {
  const w = await world();
  w.raw.prepare("UPDATE home_fetchers SET seen_at = ?").run(Date.now() - 3 * 3600_000);
  const r = text(await w.find({ words: "idiot" }));
  assert.match(r, /2 more are waiting\. Their computer last checked in 3 hours ago, so it is off, asleep or offline\. This waits for it[\s\S]*Tell the person now/);
  assert.match(text(await connectServer(w.db, "u1", "g", "https://x.test").call("find_line", { film_id: w.id, line: "I'll allow it" })), /^Nobody has looked for “I'll allow it” yet\. Their computer last checked in 3 hours ago/);
  w.raw.prepare("UPDATE home_fetchers SET seen_at = ?").run(Date.now());
  assert.doesNotMatch(text(await w.find({ words: "idiot" })), /Tell the person/);
});
