/**
 * SCOUT FINISHES.
 *
 * Acceptance in the person's terms: Scout goes out, reads what he found,
 * checks it, puts it in order and comes back; or comes back and says so; and
 * he never spends past what his button said, and is never out all night.
 *
 * The first real run to get as far as finding anything (24 Dec 2026, "The
 * moon child") found eleven sources and stopped, because three of the
 * planner's phases had no code behind them. Every piece was tested. Nothing
 * had driven the whole. This does: each step is the queue's, message in and
 * message out, against the real tables.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { carried, MAX_STEPS, runScoutPhase, TRIES, type ScoutJob } from "../src/scout-job.ts";
import { createRun, runOver, writeBeats, writeSearches, writeSources } from "../src/scout-store.ts";
import { cameBack, couldBe, UNHEARD_KEEP, unheardLinks } from "../src/scout-unheard.ts";
import { crewFinds } from "../src/film-crew.ts";
import { boardFor } from "../src/scout-board-data.ts";
import type { SourceCandidate } from "../src/scout-adapters.ts";
import { fakeD1 } from "./helpers/fake-d1.ts";

const BEAT = "f:s2:3";
const WHAT = "Wernher von Braun explaining his rocket on Disney's Man in Space, 1955";
const LINE = "Here is my design for a four stage orbital rocket ship";
/** The database as it really is, whole: every table a run touches, as src/schema.ts makes them. */
const SQL = readFileSync(join(import.meta.dirname, "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*--.*$/gm, "");
function whole(): DatabaseSync {
  const raw = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false } as never);
  for (const q of SQL.split(";")) if (q.trim()) try { raw.exec(q); } catch (e) { if (!/duplicate column/.test(String(e))) throw e; }
  return raw;
}
const src = (id: string, over: Partial<SourceCandidate> = {}): SourceCandidate => ({ adapter: "podcast", externalId: id, url: `https://example.org/${id}`, title: `Von Braun and the rocket, part ${id}`, transcript: "native", transcriptUrl: `https://example.org/${id}.vtt`, ...over });
const stamp = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.000`;
/** A transcript this many minutes long, a line every ten seconds, with these lines at these minutes. */
const vtt = (minutes: number, said: Record<number, string> = {}) =>
  "WEBVTT\n\n" + Array.from({ length: minutes * 6 }, (_, k) => `${stamp(k * 10)} --> ${stamp(k * 10 + 9)}\n${(k % 6 === 0 && said[k / 6]) || `minute ${Math.floor(k / 6)} part ${k % 6} of some other talk about the weather that day`}.\n`).join("\n");

interface Setup { search?: string; sources?: SourceCandidate[]; files?: Record<string, string | number>; spend?: number; spendPerRead?: number; reduce?: (rows: string) => string; pending?: number }
async function out(o: Setup) {
  const raw = whole();
  const db = fakeD1(raw) as unknown as D1Database;
  const run = await createRun(db, { projectId: "p1", trigger: "fill", brief: "The moon child" });
  await writeBeats(db, { runId: run, projectId: "p1", beats: [{ id: BEAT, role: "outside", name: "2", behaviour: WHAT, needMin: 1 }] as never });
  raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, pct, created_at) VALUES ('j1','u1','scout',?,'running',0,1)").run(run);
  const pay = (usd: number) => raw.prepare("UPDATE scout_searches SET cost_usd = cost_usd + ? WHERE run_id = ?").run(usd, run);
  await writeSearches(db, [{ runId: run, beatId: BEAT, family: "direct", adapter: "podcast", query: "von braun rocket", hyde: null, resultsN: 3, quotaUnits: 0, outcome: o.search ?? "ok", failReason: null }] as never);
  if (o.sources?.length) await writeSources(db, run, o.sources);
  if (o.spend) pay(o.spend);
  const asked = { expand: 0, scan: [] as string[], reduce: 0 }, fetched: string[] = [], said: string[] = [];
  const env = {
    DB: db,
    AI: {
      run: async (_m: string, input: { messages: Array<{ content: string }> }) => {
        const [sys, user] = input.messages.map((m) => m.content), answer = (v: unknown) => ({ response: typeof v === "string" ? v : JSON.stringify(v), usage: { prompt_tokens: 1, completion_tokens: 1 } });
        if (sys.includes("writing search queries")) return asked.expand++, answer({ queries: [] });
        if (sys.includes("putting verified evidence in order")) return asked.reduce++, answer(o.reduce ? o.reduce(user) : "not json");
        asked.scan.push(user);
        if (o.spendPerRead) pay(o.spendPerRead);
        /* The words as the model is shown them have a number every few; the quote it gives back has none. */
        const heard = user.replace(/\s*\[w\d+\]\s*/g, " ").replace(/\s+/g, " ").includes(LINE);
        return answer(heard ? { answer: "QUOTE", quote: LINE, first_word_id: "" } : { answer: "NONE", quote: "", first_word_id: "" });
      },
    },
  };
  let job: ScoutJob | null = { runId: run, projectId: "p1", userId: "u1", subject: "The moon child", brief: "The moon child", ...(o.pending ? { queriesPending: Array.from({ length: o.pending }, (_, i) => ({ adapter: "youtube", beatId: BEAT, family: "crowd", query: `q${i}` })) as never } : {}) };
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL) => {
    const url = String(u); fetched.push(url);
    const f = o.files?.[url.replace("https://example.org/", "").replace(".vtt", "")];
    return typeof f === "string" ? new Response(f, { headers: { "content-type": "text/vtt" } }) : new Response("", { status: f ?? 404 });
  }) as never;
  let steps = 0;
  try {
    while (job && steps < MAX_STEPS + 5) {
      steps++;
      const next: ScoutJob | null = await runScoutPhase(env as never, job, (async (l: string) => void said.push(l)) as never);
      /* Only what the message carries comes back, as the queue sends it. */
      job = next && { runId: run, projectId: "p1", userId: "u1", subject: job.subject, brief: job.brief, ...JSON.parse(JSON.stringify(carried(next))) };
    }
  } finally { globalThis.fetch = real; }
  const all = (q: string, ...b: string[]) => (raw.prepare(q).all(...b) as any[]).map((r) => ({ ...r }));
  return { raw, db, run, steps, asked, fetched, said, all, status: all("SELECT status, stop_reason FROM scout_runs")[0], over: await runOver(db, run) };
}

test("ACCEPTANCE: what a search finds is judged, read, checked and put in order, and the run ends as done", async () => {
  const r = await out({ sources: [src("a"), src("b"), src("quiet", { transcript: "none", transcriptUrl: undefined })], files: { a: vtt(12, { 5: LINE }), b: vtt(12) } });
  assert.deepEqual([r.over, r.status.status], [true, "done"]);
  assert.deepEqual(r.all("SELECT verify, rank FROM scout_ledger"), [{ verify: "verified", rank: 1 }]);
  assert.equal(r.asked.reduce, 0, "one moment is in order as it is: nobody is paid to say so");
  assert.ok(r.said.some((l) => l === "Choosing which of 3 sources to read.") && r.said.some((l) => l === "Finishing with one checked moment."), r.said.join(" | "));
  const found = await crewFinds(r.db, "p1");
  assert.deepEqual(found.map((f) => [f.quote, f.url, Math.round(f.startS / 60)]), [[LINE, "https://example.org/a", 5]]);
});

test("ACCEPTANCE: a source longer than one pass is read to its end, each part once, and what was found early is still counted", async () => {
  const r = await out({ sources: [src("long")], files: { long: vtt(900, { 3: LINE }) } });
  assert.equal(r.over, true);
  assert.ok(r.asked.scan.length > 24, `one pass is 24 questions and this asked ${r.asked.scan.length}`);
  assert.equal(new Set(r.asked.scan).size, r.asked.scan.length, "a part was read twice");
  assert.ok(r.asked.scan.some((u) => u.includes("minute 899")), "the end was never read");
  assert.deepEqual(r.all("SELECT scanned, yield_n FROM scout_sources"), [{ scanned: 1, yield_n: 1 }]);
});

test("ACCEPTANCE: a source that won't load is asked for a few times and let go", async () => {
  const r = await out({ sources: [src("down"), src("a")], files: { down: 503, a: vtt(12, { 5: LINE }) } });
  assert.equal(r.over, true);
  assert.equal(r.fetched.filter((u) => u.includes("/down")).length, TRIES);
  assert.equal(r.all("SELECT id FROM scout_ledger WHERE verify = 'verified'").length, 1, "and it doesn't take the others with it");
});

test("ACCEPTANCE: a quote whose source stops loading before it can be checked is left unchecked, never shown, and the run ends", async () => {
  let n = 0;
  const files = { get a() { return n++ === 0 ? vtt(12, { 5: LINE }) : 503; } };
  const r = await out({ sources: [src("a")], files });
  assert.equal(r.over, true);
  assert.equal(r.all("SELECT id FROM scout_ledger WHERE verified_at IS NULL").length, 1);
  assert.deepEqual(await crewFinds(r.db, "p1"), []);
  /* Let go means let go: the finds that come in after it don't send him back to it. */
  let m = 0;
  const said = vtt(12, { 5: LINE }), more = await out({ sources: ["a", "b", "c", "d", "e", "f", "g"].map((x) => src(x, x === "a" ? {} : { title: `A talk, ${x}` })), files: { get a() { return m++ === 0 ? said : 503; }, b: said, c: said, d: said, e: said, f: said, g: said } });
  assert.deepEqual([more.over, m, more.all("SELECT id FROM scout_ledger WHERE verify = 'verified'").length], [true, 1 + TRIES, 6]);
});

test("ACCEPTANCE: at $1.50 he stops reading and searching, checks and keeps what he has, and the run is done, by the budget's name", async () => {
  const r = await out({ sources: [src("a"), src("long")], files: { a: vtt(12, { 5: LINE }), long: vtt(900) }, spendPerRead: 0.05, pending: 3 });
  assert.deepEqual([r.over, r.status.stop_reason], [true, "budget_spend"]);
  assert.ok(r.asked.scan.length <= 30 + 24 * 3, `it read on: ${r.asked.scan.length}`);
  assert.ok(!r.asked.scan.some((u) => u.includes("minute 899")));
  assert.equal(r.asked.expand, 0, "and nothing new is thought of");
  assert.deepEqual(r.all("SELECT verify, rank FROM scout_ledger"), [{ verify: "verified", rank: 1 }]);
  const broke = await out({ spend: 2, pending: 3 });
  assert.deepEqual([broke.over, broke.status.stop_reason, broke.fetched.length], [true, "budget_spend", 0]);
});

test("ACCEPTANCE: two moments are put in order, and the shot is offered the stronger; when that can't be done both are kept", async () => {
  const two = { sources: [src("a"), src("b")], files: { a: vtt(12, { 5: LINE }), b: vtt(12, { 8: LINE }) } };
  /* Named by its source, not by its place in the list: two finds of the same moment stand in either order. */
  for (const strongest of ["a", "b"]) {
    const r = await out({ ...two, reduce: (rows) => {
      const lines = rows.split("\n").filter((l) => /\br[12]\b/.test(l) && l.includes("part ")), id = (x: string) => /\b(r[12])\b/.exec(lines.find((l) => l.includes(`part ${x}`)) ?? "")?.[1];
      const order = [id(strongest), id(strongest === "a" ? "b" : "a")];
      assert.deepEqual([...order].sort(), ["r1", "r2"], rows);
      return JSON.stringify({ beats: [{ beat_id: BEAT, order }], duplicates: [], why: [] });
    } });
    assert.equal(r.asked.reduce, 1);
    assert.deepEqual(r.all("SELECT s.url, l.rank FROM scout_ledger l JOIN scout_sources s ON s.id = l.source_id ORDER BY l.rank").map((x) => [x.url, x.rank]), [[`https://example.org/${strongest}`, 1], [`https://example.org/${strongest === "a" ? "b" : "a"}`, 2]]);
    assert.equal((await crewFinds(r.db, "p1"))[0].url, `https://example.org/${strongest}`);
  }
  /* On one set of rows, either way round: the place in the order decides, and not which came in last. */
  const same = await out({ ...two, reduce: () => "not json" }), ids = same.all("SELECT l.id, s.url FROM scout_ledger l JOIN scout_sources s ON s.id = l.source_id");
  for (const [first, second] of [[0, 1], [1, 0]]) {
    same.raw.prepare("UPDATE scout_ledger SET rank = 1 WHERE id = ?").run(ids[first].id);
    same.raw.prepare("UPDATE scout_ledger SET rank = 2 WHERE id = ?").run(ids[second].id);
    assert.equal((await crewFinds(same.db, "p1"))[0].url, ids[first].url);
  }
  const lost = await out({ ...two, reduce: () => { throw new Error("busy"); } });
  assert.deepEqual([lost.over, lost.all("SELECT rank FROM scout_ledger").map((x) => x.rank).sort()], [true, [1, 2]]);
});

test("the readable sources nobody has time for are set aside; and a run that can't end is stopped, and isn't called done", async () => {
  const r = await out({ sources: Array.from({ length: 14 }, (_, i) => src(`s${i}`)), files: Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`s${i}`, vtt(12)])) });
  assert.equal(r.over, true);
  assert.equal(r.all("SELECT id FROM scout_sources WHERE triage_score < 0").length, 6);
  assert.equal(r.all("SELECT id FROM scout_sources WHERE scanned = 1").length, 8);
  /* Something owed that nothing here can finish. */
  const w = await out({});
  w.raw.prepare("UPDATE scout_runs SET status = 'running', finished_at = NULL").run();
  assert.equal(await runScoutPhase({ DB: w.db } as never, { runId: w.run, projectId: "p1", userId: "u1", subject: "x", brief: "x", steps: MAX_STEPS }), null);
  assert.equal(await runOver(w.db, w.run), false);
  /* And the queue closes that out as a failure, where a run that is over is finished. */
  const q = readFileSync(join(import.meta.dirname, "../src/queue.ts"), "utf8"), at = q.indexOf('case "scout"'), arm = q.slice(at, q.indexOf('case "align"', at));
  assert.match(arm, /\.\.\.carried\(next\)/);
  assert.match(arm, /if \(await runOver\(env\.DB, msg\.runId\)\) return void \(await finishJob/);
  assert.match(arm, /failJob\(env\.DB, msg\.jobId, "Scout stopped partway through\."\)/);
  for (const k of Object.keys(carried({} as ScoutJob))) assert.ok(new RegExp(`${k}: \\(?msg\\.${k}`).test(arm), `${k} is carried and never read back`);
});

test("ACCEPTANCE: when not one search got an answer he doesn't say he found nothing: the run has failed; one refused among others is only written down", async () => {
  const none = await out({ search: "failed" });
  assert.deepEqual([none.over, none.status.status === "done"], [false, false]);
  const some = await out({ sources: [src("a")], files: { a: vtt(12) }, pending: 1 });
  assert.ok(some.all("SELECT outcome FROM scout_searches").some((x) => x.outcome === "failed"), "the search with no key was refused, and is on the log");
  assert.deepEqual([some.over, some.status.status], [true, "done"]);
});

test("ACCEPTANCE: back without it, he says where he looked, where he couldn't, and what it cost on the person's key; and a search nobody could make isn't called one that was tried", async () => {
  const r = await out({ sources: [src("a")], files: { a: vtt(12) }, pending: 3 }), ref = { section: "s2", i: 3 };
  const call = (job: string, by: string, usd: number) => r.raw.prepare("INSERT INTO model_calls (id, at, user_id, job_id, work, model, provider, paid_by, unit_prices, cost_usd) VALUES (?, 1, 'u1', ?, 'expand', 'm', 'p', ?, '{}', ?)").run(`${job}${by}${usd}`, job, by, usd);
  r.raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, pct, created_at) VALUES ('other','u1','scout','another run','done',0,1)").run();
  call("j1", "user", 0.2); call("j1", "user", 0.03); call("j1", "us", 0.5); call("other", "user", 4);
  const back = await cameBack(r.db, "p1", ref);
  assert.deepEqual([back!.asked, back!.couldnt, back!.usd.toFixed(2)], [["podcasts"], ["YouTube"], "0.23"]);
  /* One that answered once was searched, whatever else it refused. */
  r.raw.prepare("UPDATE scout_searches SET outcome = 'ok' WHERE id = (SELECT MIN(id) FROM scout_searches WHERE adapter = 'youtube')").run();
  assert.deepEqual([(await cameBack(r.db, "p1", ref))!.asked, (await cameBack(r.db, "p1", ref))!.couldnt], [["podcasts", "YouTube"], []]);
  const n = (await boardFor(r.db, "p1")).beats[0].queriesTried;
  assert.equal(n, r.all("SELECT id FROM scout_searches WHERE outcome = 'ok' AND beat_id IS NOT NULL").length);
  assert.ok(n < r.all("SELECT id FROM scout_searches WHERE beat_id IS NOT NULL").length);
  r.raw.prepare("UPDATE scout_runs SET status = 'running'").run();
  assert.equal(await cameBack(r.db, "p1", ref), null);
});

test("ACCEPTANCE: what he found and can't listen to is handed to the person, closest first, once he is back, and only what could be it", async () => {
  const none = { transcript: "none" as const, transcriptUrl: undefined, adapter: "loc" as const };
  const r = await out({ sources: [
    src("1", { ...none, title: "Man in Space: von Braun's rocket", channel: "Disney" }),
    src("2", { ...none, title: "A rocket launch, unidentified" }),
    src("3", { ...none, title: "Interview with a farmer" }),
    src("4", { ...none, title: "", channel: "Wernher von Braun rocket" }),
    ...Array.from({ length: 7 }, (_, i) => src(`x${i}`, { ...none, title: `Braun rocket talk ${i}`, channel: "Library of Congress" })),
    src("read", { title: "Von Braun's rocket, read aloud" }),
  ], files: { read: vtt(12) } });
  assert.equal(r.over, true);
  const links = await unheardLinks(r.db, "p1", { section: "s2", i: 3 }, WHAT);
  assert.equal(links.length, UNHEARD_KEEP);
  assert.deepEqual(links[0], { url: "https://example.org/1", title: "Man in Space: von Braun's rocket", who: "Disney", at: "The Library of Congress" });
  assert.ok(links.slice(1).every((l) => l.who === null), "it isn't named twice");
  assert.ok(links.every((l) => !["2", "3", "4", "read"].some((n) => l.url === `https://example.org/${n}`)), JSON.stringify(links));
  assert.deepEqual(await unheardLinks(r.db, "p1", { section: "s2", i: 4 }, WHAT), [], "another shot's");
  assert.deepEqual(await unheardLinks(r.db, "p2", { section: "s2", i: 3 }, WHAT), [], "another film's");
  r.raw.prepare("UPDATE scout_runs SET status = 'running'").run();
  assert.deepEqual(await unheardLinks(r.db, "p1", { section: "s2", i: 3 }, WHAT), [], "he is still out");
  r.raw.prepare("UPDATE scout_runs SET status = 'done'").run();
  r.raw.prepare("UPDATE scout_sources SET expires_at = 5").run();
  assert.deepEqual(await unheardLinks(r.db, "p1", { section: "s2", i: 3 }, WHAT, 10), [], "past when it may be kept");
  const few = await out({ sources: [src("2", { ...none, title: "A rocket launch, unidentified" }), src("3", { ...none, title: "Interview with a farmer" }), src("read", { title: "Von Braun's rocket, read and not in it" })], files: { read: vtt(12) } });
  assert.deepEqual([few.over, await unheardLinks(few.db, "p1", { section: "s2", i: 3 }, WHAT)], [true, []], "one word of it isn't it, and one he has read isn't one nobody has");
  assert.equal(couldBe("anything at all", "with the of"), false);
  assert.equal(couldBe("The Hindenburg", "Hindenburg"), true);
});
