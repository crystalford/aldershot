/**
 * WHAT YOUTUBE REFUSED, AND WHERE (src/home-trouble.ts, decision 183).
 *
 * In the owner's terms: when the downloader stops I can read the exact words
 * and which step they came at, a refused caption doesn't stop my clips, and a
 * video's captions are asked for once. The program itself is run for real on
 * Windows by scripts/check-one.cjs. This is the site's half.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { fetcherStatus, newFetcherKey } from "../src/home-fetch.ts";
import { askLook } from "../src/home-look.ts";
import { computerNow } from "../src/home-now.ts";
import { onePs1 } from "../src/home-one-agent.ts";
import { claimFor, ONE_VERSION, workFor } from "../src/home-one.ts";
import { restOf, restSays } from "../src/home-pace.ts";
import { hearTrouble, lessSays, notNow, refusals, stoppedBy, troubleIn, troubleOf, type Trouble } from "../src/home-trouble.ts";
import { renderSettings, REFUSED_HEAD } from "../src/ui/pages/settings.ts";

/* Settings reads the clock itself, so "now" here is two minutes after a T0 that is two minutes ago. */
const T0 = Math.floor(Date.now() / 1000) * 1000 - 2 * 60_000, MIN = 60_000, HOUR = 60 * MIN, V = "aaaa_aaaaaa", W = "bbbbbbbbbbb", yt = (v: string) => `https://www.youtube.com/watch?v=${v}`, id = (n: number) => n.toString(16).padStart(16, "0");
const BOT = "[youtube] GkjgEOwVr8A: Sign in to confirm you’re not a bot.", CAPS = "Unable to download video subtitles for 'en-orig': HTTP Error 429: Too Many Requests";
const page = (at: number, says = BOT) => ({ at, step: "page", says, after: "video", after_at: at - 15 * MIN, video: "GkjgEOwVr8A" }), ASK = { program: ONE_VERSION, started: false, youtube: true, pace: null };
const said = (o: Partial<Trouble> = {}): Trouble => ({ refused: [], less: { words: 0, frames: 0 }, ytdlp: "2026.12.12", ...o }) as Trouble;
async function world() {
  const raw = new DatabaseSync(":memory:"), db = fakeD1(raw) as unknown as D1Database;
  schema(raw);
  await newFetcherKey(db, "u1", T0);
  const put = (n: number, url: string, from = 1, to = 2) => raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, status, created_at) VALUES (?, 'u1', 'p', 's1', ?, ?, ?, ?, 0, 'queued', ?)").run(id(n), n, url, from, to, n);
  return { raw, db, put, row: () => raw.prepare("SELECT * FROM home_fetchers WHERE user_id = 'u1'").get() as Record<string, never> };
}

test("what the program says it was refused is read as a stranger's, and what isn't that is not kept", async () => {
  const t = troubleOf({ refused: [page(T0), { ...page(T0 + 1), step: "mining" }, { at: "soon", step: "page" }, null, { at: T0 + 2, step: "words", says: `  <b>${"x".repeat(900)}\n`, after: "elsewhere", after_at: -4 }], less: { words: T0 + HOUR, frames: "later" }, ytdlp: "2026.12.12", extra: 1 })!;
  assert.deepEqual(t.refused.map((r) => [r.at, r.step, r.says.length, r.after, r.after_at]), [[T0, "page", BOT.length, "video", T0 - 15 * MIN], [T0 + 2, "words", 300, "", 0]]);
  assert.deepEqual([t.less, t.ytdlp], [{ words: T0 + HOUR, frames: 0 }, "2026.12.12"]);
  assert.equal(troubleOf({ refused: Array.from({ length: 50 }, (_, k) => page(T0 + k)), less: null })!.refused.length, 20);
  assert.equal(troubleOf({ refused: [], ytdlp: "2026.12.12; rm -rf" })!.ytdlp, "");
  for (const no of [null, "x", 4, {}, { refused: "many" }]) assert.equal(troubleOf(no), null, JSON.stringify(no));
  assert.deepEqual([notNow(["words", "frames", "section", 7]), notNow(["frames"]), notNow("words"), notNow(null)], [["words", "frames"], ["frames"], [], []]);
  const w = await world();
  await hearTrouble(w.db, "u1", { refused: "many" });
  assert.equal(w.row().trouble, null);
  await hearTrouble(w.db, "u1", said({ refused: [page(T0)] as never }));
  assert.deepEqual(troubleIn(w.row().trouble)!.refused.map((r) => r.says), [BOT]);
  assert.equal(troubleIn("{not json"), null);
});

test("ACCEPTANCE: with its captions refused, the captions stay on the list and the clips behind them are handed over", async () => {
  const w = await world();
  /* More captions waiting than a list holds: asked for first, they would be all the program saw. */
  for (let k = 0; k < 25; k++) await askLook(w.db, "u1", "h", "words", `c${String(k).padStart(10, "0")}`, T0);
  await askLook(w.db, "u1", "h", "words", V, T0); await askLook(w.db, "u1", "h", "frames", `${V} 3-9`, T0);
  w.put(1, yt(V)); w.put(2, yt(W));
  const all = await workFor(w.db, "u1", ASK, T0), less = await workFor(w.db, "u1", { ...ASK, not: ["words"] }, T0);
  assert.ok(all.jobs.every((j) => j.mode === "words"), "which is what the list was");
  assert.deepEqual(less.jobs.map((j) => j.mode), ["frames", "section", "section"]);
  const got = await claimFor(w.db, "u1", { id: id(1), not: ["words"] }, T0);
  assert.deepEqual(got.map((j) => j.mode), ["frames", "section"], "everything else of that video, and not its captions");
  assert.equal(w.raw.prepare("SELECT COUNT(*) AS n FROM home_looks WHERE kind = 'words' AND status = 'queued'").get()!.n, 26, "none is lost, failed or counted as a try");
  assert.deepEqual((await claimFor(w.db, "u1", { id: id(2), not: [] }, T0)).map((j) => j.mode), ["section"]);
  const route = readFileSync("src/index.ts", "utf8").split('app.post("/fetcher/:ask{work|claim|back|alive}"')[1].split("app.get(")[0];
  assert.match(route, /workFor\(db, user\.id, \{[^}]*not: notNow\(b\.not\) \}\)/);
  assert.match(route, /claimFor\(db, user\.id, \{ \.\.\.\(id \? \{ id \} : \{ url \}\), not: notNow\(b\.not\) \}\)/);
  assert.match(route, /await hearTrouble\(db, user\.id, b\.trouble\);/);
});

test("ACCEPTANCE: a rest says what YouTube refused, at which step, in its words; and \"not a bot\" is said plainly", async () => {
  const w = await world(), now = T0 + 2 * MIN;
  w.put(1, yt(V));
  await workFor(w.db, "u1", { ...ASK, pace: { pause_until: T0 + 30 * MIN, asked: [T0], told: [{ at: T0, hour: 1 }] } }, now);
  const plain = "YouTube asked your computer to slow down, so it’s waiting. It carries on by itself in about 28 minutes, at up to 12 videos an hour.";
  assert.equal(restSays(restOf(w.row(), now)!, now), plain, "one that hasn't said is an older program");
  await hearTrouble(w.db, "u1", said({ refused: [page(T0)] as never }));
  const says = restSays(restOf(w.row(), now)!, now);
  assert.equal(says, "YouTube refused to open a video’s page: it wasn’t sure a person was asking. Its words were “Sign in to confirm you’re not a bot”. Your computer is waiting, and tries again by itself in about 28 minutes, at up to 12 videos an hour.");
  assert.equal((await computerNow(w.db, "u1", now))!.line, `${says} 1 clip to go.`);
  assert.ok(renderSettings({ name: "A", email: "a@example.invalid", plan: "studio", isOwner: true, meters: [], billingReady: false, trash: [], connections: [], ownKey: null, balance: null, limit: { usd: 50, chargedUsd: 0, free: false }, fetcher: { status: await fetcherStatus(w.db, "u1", now), now: await computerNow(w.db, "u1", now), site: "https://a.example", removed: false } } as never).includes(says), "and Settings says the same");
  /* Something else at the page is in its own words too. */
  assert.equal(stoppedBy(said({ refused: [page(T0, "[youtube] GkjgEOwVr8A: HTTP Error 429: Too Many Requests")] as never }), now), "YouTube refused to open a video’s page. Its words were “HTTP Error 429: Too Many Requests”.");
  /* Captions refused are not why everything is resting, and nor is something from yesterday. */
  assert.equal(stoppedBy(said({ refused: [{ ...page(T0), step: "words", says: CAPS }] as never }), now), null);
  assert.equal(stoppedBy(said({ refused: [page(T0 - 6 * HOUR)] as never }), now), null);
  assert.equal(stoppedBy(null, now), null);
});

test("ACCEPTANCE: captions refused are said to be waiting by themselves, while the page goes on saying the clips are coming", async () => {
  const w = await world(), now = T0 + MIN;
  w.put(1, yt(V));
  await workFor(w.db, "u1", ASK, now);
  const t = said({ refused: [{ ...page(T0), step: "words", says: CAPS }] as never, less: { words: T0 + HOUR, frames: 0 } });
  await hearTrouble(w.db, "u1", t);
  const c = (await computerNow(w.db, "u1", now))!;
  assert.deepEqual(c.less, ["YouTube refused a video’s captions, so only captions wait, for about 59 minutes. Clips carry on."]);
  assert.equal(c.state, "working", "nothing else is resting");
  assert.deepEqual((await computerNow(w.db, "u1", T0 + HOUR + 1))!.less, [], "and it is over when it is over");
  assert.deepEqual(lessSays(said({ less: { words: 0, frames: T0 + 3 * HOUR } }), now), ["YouTube refused a video’s small pictures, so only small pictures wait, for about 3 hours. Clips carry on."]);
  assert.match(readFileSync("src/ui/client.ts", "utf8"), /\.\.\.pc\.less\.map\(\(l\) => el\("div", "pc-net", l\)\)/);
});

test("ACCEPTANCE: Settings lists each refusal with its exact words, its step and what had just come through, newest first", async () => {
  const w = await world(), now = T0 + 10 * MIN;
  await workFor(w.db, "u1", ASK, now);
  const t = said({ refused: [{ ...page(T0 - 4 * 86_400_000) }, { at: T0 - 20 * HOUR, step: "words", says: CAPS, after: "", after_at: 0 }, page(T0, `${BOT} <script> & co`)] as never });
  assert.deepEqual(refusals(t, now), [
    { at: T0, what: "YouTube refused to open a video’s page.", says: "Sign in to confirm you’re not a bot. <script> & co", before: "15 minutes before, YouTube had given it a video." },
    { at: T0 - 20 * HOUR, what: "YouTube refused a video’s captions.", says: "Unable to download video subtitles for 'en-orig': HTTP Error 429: Too Many Requests", before: "" },
  ], "three days of them, and without the program's own way of naming the video");
  await hearTrouble(w.db, "u1", t);
  const html = renderSettings({ name: "A", email: "a@example.invalid", plan: "studio", isOwner: true, meters: [], billingReady: false, trash: [], connections: [], ownKey: null, balance: null, limit: { usd: 50, chargedUsd: 0, free: false }, fetcher: { status: await fetcherStatus(w.db, "u1", now), now: await computerNow(w.db, "u1", now), site: "https://a.example", removed: false } } as never);
  assert.ok(html.includes(REFUSED_HEAD) && html.includes("It said “Sign in to confirm you’re not a bot. script &amp; co”. 15 minutes before, YouTube had given it a video.") && !/<script> |& co/.test(html));
  assert.ok(html.indexOf("to open a video’s page") < html.indexOf("a video’s captions.") && html.includes("It downloads with yt-dlp 2026.12.12"));
  await hearTrouble(w.db, "u1", said());
  const none = renderSettings({ name: "A", email: "a@example.invalid", plan: "studio", isOwner: true, meters: [], billingReady: false, trash: [], connections: [], ownKey: null, balance: null, limit: { usd: 50, chargedUsd: 0, free: false }, fetcher: { status: await fetcherStatus(w.db, "u1", now), now: await computerNow(w.db, "u1", now), site: "https://a.example", removed: false } } as never);
  assert.ok(!none.includes(REFUSED_HEAD), "nothing refused is nothing said");
});

test("the program: one caption track, every refusal with its step, a log somebody can read, and nothing that gets round a refusal", () => {
  const t = onePs1("https://a.example"), code = t.replace(/^\s*#.*$/gm, "");
  assert.equal(ONE_VERSION, "3");
  /* One track at a time, by its name, and never the five there were. */
  assert.equal(code.split("'--sub-langs'").length, 2);
  assert.ok(code.includes("'--sub-langs', $track.name,") && !/en,en-orig|--write-subs', '--write-auto-subs'/.test(code));
  assert.ok(code.includes("notmatch '[?&]tlang='") && code.includes("Select-Object -First 2"));
  /* Nowhere is it refused without saying where. */
  assert.deepEqual(code.match(/Refused \$\w+ '(\w+)'/g)!.map((m) => m.split("'")[1]).sort(), ["frames", "frames", "list", "page", "video", "video", "video", "words"]);
  assert.equal(code.match(/(?<![\w-])Refused \$/g)!.length, 8);
  /* Only what the connection was refused rests everything. */
  assert.ok(code.includes("  if ($script:State.less.ContainsKey($step)) {\n    $script:State.less[$step] = [long]($now +") && code.includes("  } else { Save-State; Rest-Now }"));
  /* Half an hour for one alone, and longer only in a row. */
  assert.ok(code.includes("@(0.5, 1, 2, 4)[[Math]::Min(3, $script:State.row)]") && code.includes("if (-not $script:State.less.ContainsKey($step)) { $script:State.row = 0 }"));
  /* The log: no running commentary, and no address with the connection's own in it. */
  assert.ok(code.includes("if ($l -and $l -notmatch $Chatter) { Log $l }") && code.includes("-replace 'https?://\\S*googlevideo\\S*', '(the video)'"));
  /* A file that couldn't be sent is the connection's trouble, and is kept. */
  assert.ok(code.includes("[Net.WebExceptionStatus]::ConnectionClosed"));
  /* The owner, 30 Dec: "Don't add ways around YouTube's block." */
  assert.doesNotMatch(t, /cookies|--proxy|impersonate|po_token|player_client|user-agent|--geo|extractor-args/i);
  assert.doesNotMatch(t, /__[A-Z]+__|\$\{|\bundefined\b|`/);
});
