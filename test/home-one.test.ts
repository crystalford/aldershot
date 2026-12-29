/** The one downloader for both sites, as this site answers it (src/home-one.ts, decision 174). */
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { claimNext, failFetch, fetcherStatus, MAX_TRIES, newFetcherKey, QUIET_MIN, upcomingWait } from "../src/home-fetch.ts";
import { onePs1, oneInstallLine, oneInstallPs1, OTHER_SITE } from "../src/home-one-agent.ts";
import { aliveFor, backFor, claimFor, idsIn, ONE_QUIET_MS, ONE_VERSION, oneRuns, workFor } from "../src/home-one.ts";
import { answerLook, askLook, failLook, looksOf } from "../src/home-look.ts";
import { PACES, paceIn, readPace, restOf } from "../src/home-pace.ts";
import { fetcherKeyPage } from "../src/ui/pages/settings.ts";

const T0 = Date.parse("2026-12-29T20:00:00Z"), V = "aaaa_aaaaaa", W = "bbbbbbbbbbb", yt = (v: string) => `https://www.youtube.com/watch?v=${v}`, id = (n: number) => n.toString(16).padStart(16, "0");
const ASK = { program: ONE_VERSION, started: false, youtube: true, pace: null }, BOT = "ERROR: [youtube] x: Sign in to confirm you’re not a bot.";
function world() {
  const raw = new DatabaseSync(":memory:"), db = fakeD1(raw) as unknown as D1Database;
  schema(raw);
  const put = (n: number, url: string, from: number | null = null, to: number | null = null, more: Record<string, string | number | null> = {}) =>
    raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, status, created_at, tries, again_at, not_before) VALUES (?, ?, 'p', 's1', ?, ?, ?, ?, 0, 'queued', ?, ?, ?, ?)").run(id(n), more.user ?? "u1", n, url, from, to, n, more.tries ?? 0, more.again ?? null, more.before ?? null);
  const job = (n: number) => raw.prepare("SELECT status, tries, error, again_at, taken_by, claimed_at, beat_at FROM home_fetch_jobs WHERE id = ?").get(id(n)) as { status: string; tries: number; error: string | null; again_at: number | null; taken_by: string | null; beat_at: number | null };
  const row = () => raw.prepare("SELECT * FROM home_fetchers WHERE user_id = 'u1'").get() as Record<string, never>;
  return { raw, db, put, job, row };
}
const ready = async () => { const w = world(); await newFetcherKey(w.db, "u1", T0); return w; };

test("ACCEPTANCE: being told what is waiting takes nothing, and leaves YouTube out while it is resting", async () => {
  const w = await ready();
  w.put(1, yt(V), 10, 20); w.put(2, "https://archive.org/details/x"); w.put(3, yt(W), 1, 2, { user: "u2" }); w.put(4, yt(W), 1, 2, { again: T0 + 1 }); w.put(5, yt(W), 1, 2, { before: T0 + 1 });
  await askLook(w.db, "u1", "h", "words", W, T0);
  await askLook(w.db, "u1", "said:p", "words", V, T0);
  const a = await workFor(w.db, "u1", ASK, T0), b = await workFor(w.db, "u1", ASK, T0);
  assert.deepEqual(a.jobs.map((j) => [j.mode, j.url, j.from, j.to]), [["words", yt(W), undefined, undefined], ["section", yt(V), 10, 20], ["video", "https://archive.org/details/x", undefined, undefined], ["words", yt(V), undefined, undefined]], "what somebody is watching for, the clips, and then the pile");
  assert.deepEqual(b.jobs, a.jobs);
  assert.deepEqual((await workFor(w.db, "u1", { ...ASK, youtube: false }, T0)).jobs.map((j) => j.id), [id(2)]);
});

test("ACCEPTANCE: a video is handed over with everything due of it, by one of ours or by the other site's address", async () => {
  const w = await ready();
  w.put(1, yt(V), 10, 20); w.put(2, `https://youtu.be/${V}?t=4`, 40, 50); w.put(3, yt(V.replace("_", "x")), 1, 2); w.put(4, yt(V), 10, 25); w.put(5, yt(V), 60, 70, { again: T0 + 9 }); w.put(6, yt(V), 1, 2, { user: "u2" }); w.put(7, `${yt(W)}&after=${V}`, 1, 2);
  await askLook(w.db, "u1", "h", "words", V, T0); await askLook(w.db, "u1", "h", "frames", `${V} 3-9`, T0); await askLook(w.db, "u1", "h", "words", W, T0); await askLook(w.db, "u1", "h", "search", V, T0);
  const got = await claimFor(w.db, "u1", { id: id(1) }, T0);
  assert.deepEqual(got.map((j) => [j.mode, j.from, j.to]), [["words", undefined, undefined], ["frames", 3, 9], ["section", 10, 20], ["section", 40, 50]], "not one that starts at the same second, isn't due, is somebody else's, or whose id only looks like it");
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((n) => w.job(n).taken_by), ["one", "one", null, null, null, null, null]);
  assert.deepEqual(await claimFor(w.db, "u1", { id: id(1) }, T0), [], "once");
  assert.deepEqual((await claimFor(w.db, "u1", { url: `https://www.youtube.com/shorts/${V}` }, T0)).map((j) => j.id), [id(4)], "the other site's way of writing it");
  assert.deepEqual(await claimFor(w.db, "u1", { url: "https://kick.com/a/videos/1" }, T0), []);
  const search = (await workFor(w.db, "u1", ASK, T0)).jobs.find((j) => j.mode === "search")!;
  assert.deepEqual((await claimFor(w.db, "u1", { id: search.id }, T0)).map((j) => j.url), [`ytsearch8:${V}`], "a search goes alone");
});

test("ACCEPTANCE: given back, or put down by a restart, a clip is as it was and has lost no try", async () => {
  const w = await ready();
  w.put(1, yt(V), 1, 2, { tries: 1 }); w.put(2, yt(W), 1, 2);
  await askLook(w.db, "u1", "h", "words", V, T0);
  const got = await claimFor(w.db, "u1", { id: id(1) }, T0);
  await backFor(w.db, "u1", got.map((j) => j.id));
  assert.deepEqual([w.job(1).status, w.job(1).tries, w.job(1).taken_by], ["queued", 1, null]);
  assert.deepEqual((await looksOf(w.db, "h", "words")).map((l) => [l.status, l.tries]), [["queued", 0]]);
  await claimFor(w.db, "u1", { id: id(1) }, T0);
  /* What the older program has is not the new one's to put down. */
  assert.equal((await claimNext(w.db, "u1", "8", T0))!.id, id(2));
  await workFor(w.db, "u1", { ...ASK, started: true }, T0 + 1000);
  assert.deepEqual([w.job(1).status, w.job(1).tries, w.job(2).status], ["queued", 1, "claimed"]);
});

test("ACCEPTANCE: refused by YouTube, a clip waits its turn with no try used, and this site starts no rest of its own", async () => {
  const w = await ready();
  w.put(1, yt(V), 1, 2);
  await askLook(w.db, "u1", "h", "words", V, T0);
  const got = await claimFor(w.db, "u1", { id: id(1) }, T0), look = got.find((j) => j.mode === "words")!.id;
  assert.equal(await failFetch(w.db, "u1", id(1), BOT, T0), true);
  await failLook(w.db, "u1", look, BOT, T0);
  assert.deepEqual([w.job(1).status, w.job(1).tries, w.job(1).again_at, w.job(1).taken_by], ["queued", 0, null, null]);
  assert.deepEqual((await looksOf(w.db, "h", "words")).map((l) => [l.status, l.tries]), [["queued", 0]]);
  assert.deepEqual([w.row().pause_until, w.row().told], [null, null]);
  /* Anything else is the clip's own, as it always was. */
  await claimFor(w.db, "u1", { id: id(1) }, T0);
  await failFetch(w.db, "u1", id(1), "ERROR: Video unavailable", T0);
  assert.deepEqual([w.job(1).tries, w.job(1).taken_by], [1, null]);
  assert.equal(upcomingWait("[download] It is on now does not pass filter (!is_live), skipping .."), 7200);
});

test("a look the older program was refused loses no try either, however often it is", async () => {
  const w = await ready();
  await askLook(w.db, "u1", "h", "words", V, T0);
  for (let k = 0; k < 5; k++) { w.raw.exec("UPDATE home_looks SET status = 'claimed'"); await failLook(w.db, "u1", (await looksOf(w.db, "h", "words"))[0].id, BOT, T0 + k); }
  assert.deepEqual((await looksOf(w.db, "h", "words")).map((l) => [l.status, l.tries]), [["queued", 0]]);
});

test("ACCEPTANCE: the pace is the program's: kept as it says, shown as it is, and handed back to one that has lost it", async () => {
  const w = await ready();
  w.raw.prepare("UPDATE home_fetchers SET pause_until = ?, asked = ?, told = ?").run(T0 + 5000, JSON.stringify([T0 - 1000]), JSON.stringify([{ at: T0 - 9000, hour: 4 }]));
  const had = { pause_until: T0 + 5000, asked: [T0 - 1000], told: [{ at: T0 - 9000, hour: 4 }] }, now = { pause_until: T0 + 7_200_000, asked: [T0], told: [{ at: T0, hour: 3 }] };
  assert.deepEqual((await workFor(w.db, "u1", ASK, T0)).pace, had);
  assert.deepEqual(paceIn(w.row()), had, "and one that says nothing changes nothing");
  assert.deepEqual((await workFor(w.db, "u1", { ...ASK, pace: now }, T0)).pace, had, "what was here before it spoke");
  assert.deepEqual(paceIn(w.row()), now);
  assert.equal((await fetcherStatus(w.db, "u1", T0)).rest!.until, now.pause_until);
  assert.deepEqual(readPace(now), now);
  for (const bad of [null, "x", {}, { ...now, pause_until: "soon" }, { ...now, asked: [null] }, { ...now, told: [{ at: 1 }] }, { ...now, asked: 3 }, { ...now, pause_until: -1 }]) assert.equal(readPace(bad), null, JSON.stringify(bad));
  assert.equal(readPace({ ...now, asked: Array(500).fill(1) })!.asked.length, 50);
});

test("ACCEPTANCE: the older program is given nothing while this one runs, and work again ten minutes after it stops", async () => {
  const w = await ready();
  assert.equal(await oneRuns(w.db, "u1", T0), false);
  await workFor(w.db, "u1", ASK, T0);
  assert.deepEqual([await oneRuns(w.db, "u1", T0 + ONE_QUIET_MS - 1), await oneRuns(w.db, "u1", T0 + ONE_QUIET_MS)], [true, false]);
  await aliveFor(w.db, "u1", [], T0 + 60_000);
  assert.equal(await oneRuns(w.db, "u1", T0 + ONE_QUIET_MS), true);
  const { readFileSync } = await import("node:fs"), next = readFileSync("src/index.ts", "utf8").split('app.get("/fetcher/next"')[1].split("app.post(")[0];
  assert.ok(next.indexOf("oneRuns(") > 0 && next.indexOf("oneRuns(") < next.indexOf("UPDATE home_fetchers") && next.indexOf("oneRuns(") < next.indexOf("claimLook("), "before anything is written down or handed over");
});

test("a long download is kept while it is heard about, and goes back, as a try, when it isn't", async () => {
  const w = await ready(), quiet = QUIET_MIN * 60_000;
  w.put(1, yt(V), 1, 2, { tries: MAX_TRIES - 2 });
  await claimFor(w.db, "u1", { id: id(1) }, T0);
  await aliveFor(w.db, "u1", [id(1)], T0 + quiet);
  await workFor(w.db, "u1", ASK, T0 + quiet + 1000);
  assert.equal(w.job(1).status, "claimed");
  await workFor(w.db, "u1", ASK, T0 + 2 * quiet + 1000);
  assert.deepEqual([w.job(1).status, w.job(1).tries], ["queued", MAX_TRIES - 1]);
});

test("an answer to a look it has is taken, and Settings says which program is there", async () => {
  const w = await ready();
  await askLook(w.db, "u1", "h", "words", V, T0);
  const [l] = await claimFor(w.db, "u1", { url: yt(V) }, T0);
  assert.equal(await answerLook(w.db, "u1", l.id, '{"events":[]}', T0), "h");
  assert.equal((await fetcherStatus(w.db, "u1", T0)).one, null);
  await workFor(w.db, "u1", ASK, T0);
  assert.deepEqual((await fetcherStatus(w.db, "u1", T0)).one, { alone: false });
  await workFor(w.db, "u1", { ...ASK, off: true }, T0);
  assert.deepEqual((await fetcherStatus(w.db, "u1", T0)).one, { alone: true });
});

test("only its own ids are taken from it", () => {
  assert.deepEqual(idsIn([id(1), id(1), "x", 3, null, "a' OR 1=1"]), [id(1)]);
  assert.deepEqual(idsIn("x"), []);
});

test("the program has both sites, the same numbers as the pages, and no address, key or path that isn't there", () => {
  const t = onePs1("https://aldershot.example/settings?x=1");
  assert.ok(t.includes("url = 'https://aldershot.example'") && t.includes(OTHER_SITE) && t.includes(`$Paces = @(${PACES.join(", ")})`) && t.includes(`$Version = '${ONE_VERSION}'`) && t.trimEnd().endsWith("# The end."));
  assert.doesNotMatch(t, /__[A-Z]+__|\$\{|\bundefined\b|`/);
  assert.throws(() => onePs1("https://x.example'; rm"));
  assert.throws(() => onePs1("http://x.example"));
  /* Its page is opened in one place. Everything else is had from what that wrote down, and never opens it again. */
  assert.equal(t.split("'--', $url)").length, 2);
  assert.ok(t.includes("$load = @('--load-info-json', $info, '--ignore-errors'"));
  assert.doesNotMatch(t.replace(/^\s*#.*$/gm, ""), /Expand-Archive/);
});

test("the line to paste has no key in it unless a new one was made, and nothing else can be put in it", () => {
  assert.equal(oneInstallLine("https://a.example"), "irm 'https://a.example/fetcher/one/install.ps1' | iex");
  const key = "ab".repeat(24);
  assert.ok(oneInstallPs1("https://a.example", key).includes(`$given = '${key}'`) && oneInstallPs1("https://a.example", null).includes("$given = ''"));
  for (const bad of ["x", "'; rm", key.toUpperCase()]) { assert.throws(() => oneInstallPs1("https://a.example", bad)); assert.throws(() => oneInstallLine("https://a.example", bad)); }
  assert.match(fetcherKeyPage(oneInstallLine("https://a.example", key), true), /fetches for Canopticon too/);
});

test("one gap for everything, after a rest or any other time", () => {
  const at = (asked: number[], told: number[] = []) => restOf({ asked: JSON.stringify(asked), told: JSON.stringify(told.map((t) => ({ at: t, hour: 1 }))) }, T0)?.until ?? 0;
  assert.equal(at([]), 0);
  assert.equal(at([T0 - 1000]), T0 - 1000 + 3_600_000 / PACES[0]);
  assert.equal(at([T0 - 1000], [T0 - 8_000_000]), T0 - 1000 + 3_600_000 / PACES[1]);
});
