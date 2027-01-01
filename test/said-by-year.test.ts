/**
 * WHAT SOMEBODY SAID ABOUT A SUBJECT, BY YEAR (decision 169).
 *
 * Acceptance in the person's terms: I give a subject. Every part of the videos
 * I collected where it comes up is laid out by the day the video went up, with
 * the words, the time and the clip. If I press for it, Claude finds what is
 * said without the word, says each part in a sentence, and shows me the pairs
 * that don't seem to agree. A part I want is kept in one press.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import type { ToolResult } from "../src/connect-mcp.ts";
import { saidSoFar } from "../src/film-said-where.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { answerLook, askLook, claimLook, failLook, WHOLE_PILE } from "../src/home-look.ts";
import { about, askSubject, inOrder, passagesOf, READ_MOST, READ_OF_ONE, readRead, readWays, root, runSubject, saidCents, searchSaid, subjectNow, subjectsOf, SUBJECT_PROBLEMS, tells, toRead, type Found, type SubjectAsk } from "../src/said-by-year.ts";
import { ALL_OF_IT } from "../src/said-clash.ts";
import { keepAbout } from "../src/video-about.ts";
import { keptKey, marked, renderSaid, SAID_KEEP, SAID_KEPT, SAID_MEANING, SAID_PAIRS, SAID_UNDATED, type SaidPageData } from "../src/ui/pages/said-by-year.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const L = (s: number, e: number, t: string) => ({ s, e, t }), long = (n: number, w = "word") => Array.from({ length: n }, (_, i) => `${w}${i}`).join(" ");
const vid = (id: string) => id.padEnd(11, "0"), url = (id: string) => `https://www.youtube.com/watch?v=${vid(id)}`;

test("captions become passages of a size to read, which end at a pause and never lose a word or run into another's time", () => {
  const lines = [L(0, 4, long(10)), L(4, 8, long(10)), L(12, 16, long(10, "next")), L(16, 20, long(40, "b")), L(20, 24, "end")], ps = passagesOf(lines, "v");
  assert.deepEqual(ps.map((p) => [p.from, p.to, p.text.split(" ").length]), [[0, 8, 20], [12, 20, 50], [20, 24, 1]]);
  assert.equal(ps.map((p) => p.text).join(" "), lines.map((l) => l.t).join(" "));
  const slow = passagesOf(Array.from({ length: 30 }, (_, i) => L(i * 4, i * 4 + 4, "well yes")), "v");
  assert.ok(slow.length >= 4 && slow.every((p) => p.to - p.from <= 28), "somebody slow isn't one passage of two minutes");
  assert.deepEqual(passagesOf([], "v"), []);
});

test("a word is found in its other forms, and not inside another word", () => {
  for (const [a, b] of [["drive", "driving"], ["drives", "drive"], ["stories", "story"], ["running", "run"], ["stopped", "stop"], ["Kids'", "kid"], ["school's", "school"], ["making", "make"], ["caring", "care"], ["getting", "get"], ["asked", "ask"], ["cars", "car"], ["denied", "deny"]]) assert.equal(root(a), root(b), `${a}, ${b}`);
  for (const [a, b] of [["car", "care"], ["pass", "pas"], ["thing", "th"], ["king", "k"], ["bus", "bu"]]) assert.notEqual(root(a), root(b), `${a}, ${b}`);
  assert.deepEqual(tells("what he did about the driving"), [root("driving")]);
  assert.deepEqual(tells("who he was"), ["who", "he", "was"], "all little words, so all of them");
  const p = (text: string, from = 0) => ({ video: "v", from, to: from + 5, text });
  const all = [p("i was driving home that night", 0), p("my licence was gone", 10), p("a disc drive in the machine", 20), p("nothing at all", 30)];
  assert.deepEqual(about(all, "driving").map((f) => [f.from, f.exact, f.marks]).sort(), [[0, true, [2]], [20, true, [2]]]);
  const more = about(all, "driving", ["my licence", "carpet"]);
  assert.deepEqual(more.find((f) => f.from === 10), { ...all[1], exact: false, marks: [0, 1], score: more.find((f) => f.from === 10)!.score });
  assert.equal(about([p("the first wife left"), p("my wife said the first one was fine", 9), p("a wife", 20)], "first wife").length, 2, "both words of a short subject");
  assert.equal(about(all, "?!").length, 0);
});

test("what Claude reads is the likeliest, only so many from one video, in the order it was said", () => {
  const f = (video: string, from: number, score: number): Found => ({ video, from, to: from + 5, text: "x", exact: true, marks: [0], score });
  const many = [...Array.from({ length: 40 }, (_, i) => f("a", i * 10, 100 - i)), f("b", 5, 1)].sort((x, y) => y.score - x.score), up = (v: string) => (v === "b" ? "2015-01-01" : "2019-01-01");
  const read = toRead(many, up);
  assert.equal(read.length, READ_OF_ONE + 1);
  assert.deepEqual([read[0].video, read[1].from, read.at(-1)!.from], ["b", 0, (READ_OF_ONE - 1) * 10]);
  assert.equal(toRead(Array.from({ length: 300 }, (_, i) => f(`v${i}`, 0, 1)), up).length, READ_MOST);
  assert.deepEqual(inOrder([f("z", 1, 1), f("a", 9, 1), f("a", 2, 1)], (v) => (v === "a" ? "2020-01-01" : null)).map((x) => [x.video, x.from]), [["a", 2], ["a", 9], ["z", 1]], "one whose day isn't known comes last");
  assert.ok(saidCents(10) < saidCents(140) && saidCents(9999) === saidCents(READ_MOST) && saidCents(READ_MOST) < 30);
});

const says = (o: unknown) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });
test("Claude answers with the numbers it was given or not at all, and a pair is two parts that are both shown", () => {
  const sent = [0, 1, 2, 3].map((i): Found => ({ video: `v${i}`, from: i, to: i + 1, text: `t${i}`, exact: true, marks: [0], score: 1 }));
  const got = readRead(says({ about: [{ n: 4, says: " He  drove. " }, { n: 1, says: "He never drove." }], disagree: [{ a: 4, b: 1, why: "He did and didn't." }, { a: 1, b: 4, why: "again" }, { a: 1, b: 1, why: "itself" }, { a: 1, b: 2, why: "one that isn't shown" }] }), sent)!;
  assert.deepEqual(got.rows.map((r) => [r.video, r.from, r.says]), [["v0", 0, "He never drove."], ["v3", 3, "He drove."]]);
  assert.deepEqual(got.pairs, [{ a: 0, b: 1, why: "He did and didn't." }]);
  for (const bad of [{ about: [{ n: 5, says: "x" }], disagree: [] }, { about: [{ n: 0, says: "x" }], disagree: [] }, { about: [{ n: 1, says: "x" }, { n: 1, says: "y" }], disagree: [] }, { about: [{ n: 1 }], disagree: [] }, { about: [], disagree: [{ a: 1, b: 9, why: "x" }] }, { about: [] }, "no"]) assert.equal(readRead(says(bad), sent), null, JSON.stringify(bad));
  assert.deepEqual(readWays(says({ ways: ["Behind the Wheel", "behind the wheel", " ", "of the", "licence", "a very long phrase of many words"] })), ["behind the wheel", "licence"]);
  assert.equal(readWays(says({ ways: "car" })), null);
});

const caps = (...said: Array<[number, string]>) => JSON.stringify({ events: said.map(([s, t]) => ({ tStartMs: s * 1000, dDurationMs: 4000, segs: [{ utf8: t }] })) });
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script: `# One\n\nA line.\n${["a", "b", "c"].map((v, i) => `[${i ? "then" : "clip"}: Him | ${url(v)} | 0:01-0:04 | A channel]`).join("\n")}` });
  raw.prepare("INSERT INTO v2_users (id, email, created_at, is_owner) VALUES ('u1', 'a@example.com', 1, 1)").run();
  raw.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at, seen_at) VALUES ('u1', 'h', 't', 1, ?)").run(Date.now());
  const read = async (v: string, body: string | null) => { await askLook(db, "u1", "x", "words", vid(v)); raw.exec("UPDATE home_fetchers SET asked = NULL"); const l = (await claimLook(db, "u1"))!; assert.equal(l.ask, vid(v)); if (body) await answerLook(db, "u1", l.id, body); else await failLook(db, "u1", l.id, "NO WORDS"); };
  return { raw, db, id, read };
}
const A = caps([5, "i have never driven a car in my life"], [30, "we had soup"]), B = caps([61, "so i got behind the wheel that night"], [90, "and i was driving for an hour"]);

test("ACCEPTANCE: by its words for nothing, and by meaning when asked: each part in a sentence, by date, and the two that don't agree", async () => {
  const w = await world(), all = ["a", "b", "c"].map(vid);
  await w.read("a", A); await w.read("b", B); await w.read("c", null);
  await keepAbout(w.db, "u1", url("a"), { title: "An old talk", channel: "Him", page: null, up: "2021-05-04", secs: 60 });
  await keepAbout(w.db, "u1", url("b"), { title: "An older talk", channel: "Him", page: null, up: "2018-02-01", secs: 60 });
  const free = await searchSaid(w.db, "u1", all, "drive");
  assert.deepEqual([free.found.map((f) => [f.video, f.from]).sort(), free.read, free.silent], [[[vid("b"), 90]], [vid("a"), vid("b")], [vid("c")]], "“driven” is another word to it, which is what the second search is for");
  const { id, send } = await askSubject(w.db, "u1", w.id, "drive", 2);
  assert.deepEqual([send, (await askSubject(w.db, "u1", w.id, "Drive", 2)).send], [true, false], "one still going isn't paid for twice");
  const asked: string[] = [], ask: SubjectAsk = async (what, _s, user) => {
    asked.push(user);
    if (what === "ways") return says({ ways: ["behind the wheel", "driven a car"] });
    return says({ about: [{ n: 1, says: "He got behind the wheel that night." }, { n: 2, says: "He drove for an hour." }, { n: 3, says: "He has never driven a car." }], disagree: [{ a: 3, b: 2, why: "He says he never drove, and that he drove for an hour." }] });
  };
  assert.equal(await runSubject({ DB: w.db } as never, { userId: "u1", projectId: w.id, id, jobId: "j" }, all, undefined, ask), true);
  assert.match(asked[1], /1\. \[2018-02-01, “An older talk”\] so i got behind the wheel that night\n2\. \[2018-02-01, “An older talk”\] and i was driving for an hour\n3\. \[2021-05-04, “An old talk”\] i have never driven a car in my life$/);
  const [one] = await subjectsOf(w.db, w.id);
  assert.deepEqual([subjectNow(one), one.videos, one.rows!.map((r) => [r.video, r.from, r.says]), one.pairs], ["ready", 2, [[vid("b"), 61, "He got behind the wheel that night."], [vid("b"), 90, "He drove for an hour."], [vid("a"), 5, "He has never driven a car."]], [{ a: 1, b: 2, why: "He says he never drove, and that he drove for an hour." }]]);
  await runSubject({ DB: w.db } as never, { userId: "u1", projectId: w.id, id, jobId: "j" }, all, undefined, async () => assert.fail("asked twice"));
  await assert.rejects(runSubject({ DB: w.db } as never, { userId: "u2", projectId: w.id, id, jobId: "j" }, all, undefined, ask), /isn’t here/, "somebody else's");
});

test("an answer that can't be used, no key, and nothing found: each is said, and nothing is made up", async () => {
  const w = await world(), all = [vid("a")], go = async (s: string, ask?: SubjectAsk) => { const { id } = await askSubject(w.db, "u1", w.id, s, 1); await runSubject({ DB: w.db } as never, { userId: "u1", projectId: w.id, id, jobId: "j" }, all, undefined, ask); return (await subjectsOf(w.db, w.id)).find((r) => r.id === id)!; };
  await w.read("a", A);
  const bad = await go("soup", async (what) => says(what === "ways" ? { ways: [] } : { about: [{ n: 7, says: "x" }], disagree: [] }));
  assert.deepEqual([subjectNow(bad), bad.why, bad.rows], ["failed", SUBJECT_PROBLEMS.unread, null]);
  assert.equal((await askSubject(w.db, "u1", w.id, "soup", 1)).send, true, "and it can be asked again");
  assert.equal((await go("cake")).why, SUBJECT_PROBLEMS.key);
  let n = 0;
  const none = await go("sailing", async () => { n++; return says({ ways: ["a boat"] }); });
  assert.deepEqual([subjectNow(none), none.rows, n], ["ready", [], 1], "nothing to read, so nothing more is paid for");
});

test("reading a whole collection waits for the clips a film is waiting for, and for anything somebody is watching for", async () => {
  const w = await world();
  await askLook(w.db, "u1", `${WHOLE_PILE}${w.id}`, "words", vid("a"));
  await askLook(w.db, "u1", "words:x", "words", vid("b"));
  assert.equal((await claimLook(w.db, "u1"))!.ask, vid("b"), "one somebody asked for goes first");
  w.raw.exec("UPDATE home_fetchers SET asked = NULL");
  const cols = (w.raw.prepare("PRAGMA table_info(home_fetch_jobs)").all() as Array<{ name: string; notnull: number; dflt_value: unknown; type: string }>).filter((c) => c.notnull && c.dflt_value === null || ["status", "user_id", "id"].includes(c.name)), val = (c: { name: string; type: string }) => (c.name === "status" ? "queued" : c.name === "user_id" ? "u1" : c.name === "url" ? url("z") : c.type === "INTEGER" ? 1 : "x");
  w.raw.prepare(`INSERT INTO home_fetch_jobs (${cols.map((c) => c.name).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).run(...cols.map(val));
  assert.equal(await claimLook(w.db, "u1"), null);
  w.raw.prepare("UPDATE home_fetch_jobs SET status = 'done'").run();
  assert.equal((await claimLook(w.db, "u1"))!.ask, vid("a"));
  const at = await saidSoFar(w.db, "u1", ["a", "b", "c"].map(vid), () => undefined);
  assert.deepEqual([at.waiting, at.not], [[vid("a"), vid("b")], [vid("c")]]);
});

const text = (r: ToolResult) => (r.content[0] as { text: string }).text;
test("a connected chat gets the same, by date, with its own other words, and what hasn't been read is asked for once", async () => {
  const w = await world(), s = connectServer(w.db, "u1", "g", "https://x.test"), ask = (a: object) => s.call("what_they_said", { film_id: w.id, subject: "drive", ...a });
  await w.read("a", A); await w.read("b", B);
  await keepAbout(w.db, "u1", url("a"), { title: "An old talk", channel: null, page: null, up: "2021-05-04", secs: null });
  const r = text(await ask({ words: ["driven a car"] }));
  assert.match(r, /2 parts in 2 videos read so far\. 1 more is being read by their computer/);
  assert.ok(r.indexOf(`4 May 2021, An old talk, ${url("a")}\n- 0:05 to 0:09: i have never driven`) < r.indexOf(`Day not known, A channel, ${url("b")}\n- 1:30 to 1:34: and i was driving`) && r.includes("4 May 2021"), r);
  await ask({});
  assert.equal((w.raw.prepare("SELECT COUNT(*) AS n FROM home_looks WHERE hunt_id LIKE 'said:%'").get() as { n: number }).n, 1);
  assert.match(text(await ask({ subject: "…" })), /needs a subject/);
});

test("ACCEPTANCE: what clashes with no subject given: only the likeliest pairs are read, both sides are kept by the day, it works with no model of meaning, and a wrong answer keeps nothing", async () => {
  const w = await world(), all = ["a", "b"].map(vid), asked: string[] = [];
  await w.read("a", caps([5, "when i opened the bakery i put in forty thousand dollars of my own money"], [200, "the dog slept on the porch all summer and i fixed the gate"]));
  await w.read("b", caps([61, "people ask how i paid for the bakery and it was twelve thousand dollars of my own money"]));
  await keepAbout(w.db, "u1", url("a"), { title: "Later", channel: "Her", page: null, up: "2021-05-04", secs: 60 });
  await keepAbout(w.db, "u1", url("b"), { title: "Earlier", channel: "Her", page: null, up: "2018-02-01", secs: 60 });
  const go = async (ask: SubjectAsk, means: (t: string[]) => Promise<number[][] | null>) => { const { id } = await askSubject(w.db, "u1", w.id, ALL_OF_IT, 2); await runSubject({ DB: w.db } as never, { userId: "u1", projectId: w.id, id, jobId: "j" }, all, undefined, ask, means); return (await subjectsOf(w.db, w.id)).find((r) => r.id === id)!; };
  const ask: SubjectAsk = async (what, _s, user) => { assert.equal(what, "clash"); asked.push(user); return says({ clash: [{ pair: 1, one_says: "She put in $40,000.", other_says: "She put in $12,000.", why: "The amounts aren't the same." }] }); };
  const got = await go(ask, async () => { throw new Error("no model"); });
  assert.deepEqual([got.pairs, got.rows!.map((r) => [r.video, r.says])], [[{ a: 0, b: 1, why: "The amounts aren't the same." }], [[vid("b"), "She put in $12,000."], [vid("a"), "She put in $40,000."]]], "the earlier day is first");
  assert.ok(asked.length === 1 && !asked[0].includes("dog"), "what nothing clashes with isn't read");
  const bad = await go(async () => says({ clash: [{ pair: 44, one_says: "x", other_says: "y", why: "z" }] }), async () => null);
  assert.deepEqual([bad.rows, bad.why], [null, SUBJECT_PROBLEMS.unread]);
  /* On the page with no subject, and not among the subjects to look at again. */
  const d: SaidPageData = { projectId: "p1", subject: "", videos: [{ id: vid("a"), name: "A" }, { id: vid("b"), name: "B" }], read: 2, silent: 0, waiting: 0, failed: 0, not: 0, rests: null, computer: true, abouts: new Map(), found: [], more: 0, one: null, all: null, clash: 9, others: [], key: true, cents: 5, kept: new Set() };
  assert.ok(renderSaid(d).includes("Up to about 9¢ on your Claude key."));
  const full = renderSaid({ ...d, all: got });
  assert.ok(full.includes("The amounts aren&#39;t the same.") || full.includes("The amounts aren't the same."));
  assert.ok(!full.includes("Up to about 9¢") && renderSaid({ ...d, read: 5, all: got }).includes("3 more videos have been read since."));
  assert.ok(!renderSaid({ ...d, subject: "bread", all: got }).includes("The amounts"));
});

test("the page: years in order, both sides of a pair with their clips and dates, what is kept says so, and nothing somebody said is markup", () => {
  const p = (video: string, from: number, t: string) => ({ video: vid(video), from, to: from + 4, text: t, exact: true, marks: [0] }), rows = [{ ...p("a", 5, "<b>never</b> drove"), says: "He never drove." }, { ...p("b", 61, "i drove"), says: "He drove." }, { ...p("c", 1, "a car"), says: "A car." }];
  const d: SaidPageData = { all: null, clash: 12, projectId: "p1", subject: "drive", videos: ["a", "b", "c", "d"].map((v) => ({ id: vid(v), name: `Name ${v}` })), read: 3, silent: 0, waiting: 0, failed: 0, not: 1, rests: null, computer: true, abouts: new Map([[vid("a"), { title: "T", channel: null, page: null, up: "2018-02-01", secs: null }], [vid("b"), { title: null, channel: null, page: null, up: "2021-05-04", secs: null }]]), found: rows, more: 0, one: null, others: ["school"], key: true, cents: 9, kept: new Set([keptKey(p("b", 61.4, ""))]) };
  const free = renderSaid(d);
  const at = ["2018", "2021", SAID_UNDATED].map((y) => free.indexOf(`<span data-content>${y}</span></h2>`));
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], String(at));
  assert.ok(!free.includes("<b>never</b>") && free.includes("&lt;b&gt;never&lt;/b&gt;"));
  assert.ok(free.includes(SAID_MEANING) && free.includes("Up to about 9¢") && free.includes("Read the other 1") && !free.includes(SAID_PAIRS));
  assert.deepEqual([free.split(`>${SAID_KEEP}<`).length - 1, free.split(`<span>${SAID_KEPT}</span>`).length - 1], [2, 1]);
  assert.ok(free.includes(`/embed/${vid("b")}?autoplay=1&playsinline=1&rel=0&start=60&end=67"`));
  const one = { id: "s", subject: "drive", ways: [], rows, pairs: [{ a: 0, b: 1, why: "He did and didn't." }], videos: 3, why: null, usd: 0.05, askedAt: 1, doneAt: 2 };
  const full = renderSaid({ ...d, one }), pair = full.slice(full.indexOf('id="said-pairs"'), full.indexOf("</section>", full.indexOf('id="said-pairs"')));
  assert.ok(pair.includes("He did and didn't.") && pair.includes("1 Feb 2018") && pair.includes("4 May 2021") && pair.split("data-said-play").length === 3, pair.slice(0, 300));
  assert.ok(!full.includes(SAID_MEANING) && renderSaid({ ...d, one: { ...one, videos: 2 } }).includes("1 more video has been read since"));
  assert.ok(renderSaid({ ...d, key: false }).includes('href="/settings') && !renderSaid({ ...d, key: false }).includes('value="meaning"'));
  assert.equal(marked("a b", [1]).includes(">b</b>"), true);
});
