/**
 * WHAT A FREE ACCOUNT CAN COST US (src/spend.ts, src/scout-adapters.ts;
 * decision 57).
 *
 * The owner, 22 Dec: "the free version, you know, we shouldn't have these
 * faucets on where they can just use up our resources… there's got to be
 * like some hard caps on whatever the free is."
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { brakeFor, capFor, capVerdict, CHARGE_MULTIPLE, DEFAULT_CAP_USD, DEFAULT_LIMIT_USD, FREE_CAP_USD, FREE_FULL, FREE_NO_GEN, FREE_TOGETHER_USD, freeTogether, isFree, limitFor, limitVerdict, setLimit, standingOf, underAsk, underCap, underLimit } from "../src/spend.ts";
import { PAID } from "../src/plans.ts";
import { d1QuotaStore, QuotaExhausted, QuotaLedger, quotaDay, type Quota, type QuotaStore } from "../src/scout-adapters.ts";
import { YOUTUBE_QUOTA } from "../src/scout-youtube.ts";
import { FREE_METER, LIMIT_FREE, renderSettings } from "../src/ui/pages/settings.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (f: string): string => readFileSync(f, "utf8");
const NOW = Date.UTC(2026, 11, 22);
/** Three accounts on the real tables: one free, one paying, and the owner, who pays nothing. */
function accounts() {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const add = raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES (?, ?, ?, ?, 1)");
  add.run("free", "f@example.invalid", "free", 0); add.run("paid", "p@example.invalid", "starter", 0); add.run("owner", "o@example.invalid", "free", 1);
  let n = 0;
  /** What a job cost us to run. */
  const ran = (who: string, type: string, usd: number, at = NOW) => raw.prepare("INSERT INTO usage_events (id, user_id, job_type, unit_prices, cost_usd, created_at) VALUES (?, ?, ?, '{}', ?, ?)").run(`e${++n}`, who, type, usd, at);
  /** A model call, on our account or on theirs. */
  const called = (who: string, usd: number, by: "us" | "user") => raw.prepare("INSERT INTO model_calls (id, user_id, job_id, work, model, provider, paid_by, tokens_in, tokens_out, cache_read, cache_write, unit_prices, cost_usd, at) VALUES (?, ?, NULL, 'x', 'm', 'workers-ai', ?, 1, 1, 0, 0, '{}', ?, ?)").run(`c${++n}`, who, by, usd, NOW);
  return { raw, db: fakeD1(raw) as unknown as D1Database, ran, called };
}

test("free is the plan nobody pays for, and no plan at all; the owner never is", () => {
  assert.deepEqual([isFree("free", 0), isFree(null, 0), isFree(undefined, null), isFree("enterprise", 0), isFree("", 0)], [true, true, true, true, true]);
  for (const p of [...PAID, "pro"]) assert.equal(isFree(p, 0), false, p);
  assert.deepEqual([isFree("free", 1), isFree(null, 1), isFree("starter", 1)], [false, false, false]);
});

test("a free account's brake is a dollar, whatever limit it has set; a paying account's is as it was", async () => {
  const { db } = accounts();
  assert.equal(FREE_CAP_USD, 1);
  assert.ok(FREE_CAP_USD < DEFAULT_CAP_USD / 100, "a brake for somebody paying nothing is not a plan's");
  assert.deepEqual([brakeFor(50, true), brakeFor(10_000, true), brakeFor(0, true)], [1, 1, 1]);
  assert.deepEqual([brakeFor(60), brakeFor(60, false)], [DEFAULT_CAP_USD + 20, DEFAULT_CAP_USD + 20]);
  assert.deepEqual([await capFor(db, "free"), await capFor(db, "paid"), await capFor(db, "owner")], [1, DEFAULT_CAP_USD + DEFAULT_LIMIT_USD / CHARGE_MULTIPLE, DEFAULT_CAP_USD + DEFAULT_LIMIT_USD / CHARGE_MULTIPLE]);
  await setLimit(db, "free", 3000);
  assert.deepEqual([await capFor(db, "free"), await limitFor(db, "free")], [1, 3000], "raising a limit that isn't theirs to spend opens nothing");
  assert.deepEqual(await standingOf(db, "nobody"), { limitUsd: DEFAULT_LIMIT_USD, free: true }, "an account that can't be found is held as free");
});

test("ACCEPTANCE: a free account's work stops when it has cost us a dollar, the sentence says when it starts again, and the same dollar stops nobody who pays, nor the owner", async () => {
  const { db, ran, called } = accounts();
  for (const who of ["free", "paid", "owner"]) { ran(who, "render", 0.6); ran(who, "transcribe", 0.39); }
  assert.deepEqual([(await underCap(db, "free", NOW)).allowed, (await underCap(db, "free", NOW)).capUsd], [true, 1]);
  for (const who of ["free", "paid", "owner"]) called(who, 0.01, "us");
  const v = await underCap(db, "free", NOW);
  assert.deepEqual([v.allowed, v.capUsd, Math.round(v.spentUsd * 100)], [false, 1, 100], "exactly at it is past it, and a model call on our account counts");
  assert.equal(v.says, "Free includes $1.00 of our machines a month, and this month’s is used. It starts again on the 1st.");
  assert.ok(!/raise it|Settings/.test(v.says), "it can't point at a control that isn't there");
  assert.deepEqual([(await underCap(db, "paid", NOW)).allowed, (await underCap(db, "owner", NOW)).allowed], [true, true]);
  assert.equal((await underCap(db, "free", Date.UTC(2027, 0, 1))).allowed, true, "and a new month starts clean");
  /* A call on the person's own key is theirs: it never moves our brake. */
  const own = accounts();
  own.ran("free", "render", 0.5); own.called("free", 40, "user");
  assert.equal((await underCap(own.db, "free", NOW)).allowed, true);
  /* What the paying account's refusal says is untouched. */
  assert.match(capVerdict({ spentUsd: 500, capUsd: 400 }).says, /as far as your monthly limit lets it go\. Nothing else will run until you raise it in Settings\.$/);
  assert.match(capVerdict({ spentUsd: 500, capUsd: 400, free: false }).says, /raise it in Settings/);
  assert.equal(src("src/queue.ts").match(/const cap = await underCap\(env\.DB, msg\.userId, Date\.now\(\), payFirst\(env\)\);\s*if \(!cap\.allowed\) \{\s*await failJob\(env\.DB, msg\.jobId, cap\.says\);\s*return;/)?.length, 1, "and it is the dispatcher that asks, in front of every job");
});

test("ACCEPTANCE: every free account together stops at five dollars, so a crowd trying it is never a bill; nobody who pays is stopped by it or counted in it, nor the owner", async () => {
  const { raw, db, ran, called } = accounts();
  assert.equal(FREE_TOGETHER_USD, 5);
  const add = raw.prepare("INSERT INTO v2_users (id, email, plan, is_owner, created_at) VALUES (?, ?, ?, 0, 1)");
  /* Everybody who isn't free, spending far past it: none of it is Free's. */
  for (const p of [...PAID, "pro"]) { add.run(`on-${p}`, `${p}@example.invalid`, p); ran(`on-${p}`, "render", 50); called(`on-${p}`, 50, "us"); }
  ran("owner", "render", 90); called("owner", 90, "us");
  assert.equal(await freeTogether(db, NOW), 0);
  /* Six people who spent nearly their own dollar, one on no plan at all, and one whose account is gone. */
  add.run("lapsed", "l@example.invalid", "");
  for (const who of ["lapsed", "gone"]) ran(who, "render", 0.9);
  for (let i = 0; i < 3; i++) { add.run(`f${i}`, `f${i}@example.invalid`, "free"); ran(`f${i}`, "render", 0.9); }
  called("f0", 60, "user");
  /* The platform's own hourly check of the judge is nobody's (src/canary.ts). */
  raw.prepare("INSERT INTO model_calls (id, user_id, work, model, provider, paid_by, unit_prices, cost_usd, at) VALUES ('canary', NULL, 'judge', 'm', 'workers-ai', 'us', '{}', 30, ?)").run(NOW);
  ran("f1", "render", 9, Date.UTC(2026, 10, 30));
  assert.equal(Math.round((await freeTogether(db, NOW)) * 100), 450, "last month's, and a call on their own key, are not in it");
  assert.equal((await underCap(db, "free", NOW)).allowed, true);
  called("f2", 0.5, "us");
  const v = await underCap(db, "free", NOW);
  assert.deepEqual([v.allowed, v.says, v.spentUsd], [false, FREE_FULL, 0], "somebody who has spent nothing is told it is everybody's, not theirs");
  assert.ok(!/raise|Settings/.test(FREE_FULL) && FREE_FULL.includes("the 1st"));
  assert.deepEqual([(await underAsk(db, "free", NOW)).allowed, (await underAsk(db, "free", NOW)).says], [false, FREE_FULL], "and a call made in the request asks the same question");
  for (const who of ["paid", "owner", "on-pro"]) assert.equal((await underCap(db, who, NOW)).allowed, true, who);
  assert.match((ran("f0", "render", 0.2), await underCap(db, "f0", NOW)).says, /^Free includes \$1\.00/, "past their own dollar, that is the reason given");
  assert.equal((await underCap(db, "free", Date.UTC(2027, 0, 1))).allowed, true, "and a new month opens it");
});

test("nothing is generated on our account for a free account: the limit refuses whatever it is set to, and says what does work", async () => {
  const { db, ran } = accounts();
  const v = await underLimit(db, "free", NOW);
  assert.deepEqual([v.allowed, v.capUsd, v.spentUsd, v.says], [false, 0, 0, FREE_NO_GEN]);
  await setLimit(db, "free", 250);
  assert.deepEqual([(await underLimit(db, "free", NOW)).allowed, (await underLimit(db, "free", NOW)).capUsd], [false, 0]);
  assert.ok(FREE_NO_GEN.includes("a key of your own") && !/raise/.test(FREE_NO_GEN));
  for (const who of ["paid", "owner"]) assert.deepEqual([(await underLimit(db, who, NOW)).allowed, (await underLimit(db, who, NOW)).capUsd], [true, DEFAULT_LIMIT_USD], who);
  ran("paid", "tts", DEFAULT_LIMIT_USD / CHARGE_MULTIPLE);
  assert.match((await underLimit(db, "paid", NOW)).says, /Nothing more will be generated until you raise it in Settings\.$/);
  assert.deepEqual([limitVerdict({ chargedUsd: 0, limitUsd: 50, free: true }).allowed, limitVerdict({ chargedUsd: 0, limitUsd: 50 }).allowed, limitVerdict({ chargedUsd: 0, limitUsd: 50, free: false }).allowed], [false, true, true]);
  /* The voice is the one thing only the limit stood in front of. */
  const index = src("src/index.ts"), tts = index.slice(index.indexOf('app.post("/api/beats/:id/tts"'));
  assert.ok(tts.indexOf("const limit = await underLimit(c.env.DB, user.id);") > 0 && tts.indexOf("const limit = await underLimit(c.env.DB, user.id);") < tts.indexOf("env.AI.run("), "the limit is asked before the voice is made");
  /* And a picture on our account was already a paid plan's (src/maker-keys.ts). */
  assert.ok(src("src/maker-keys.ts").includes('if (isPaid(plan) || plan === "pro") return { maker: "cloudflare",'));
});

test("a model call asked for in the request is the brake's question for a free account, and the limit's for anybody else", async () => {
  const { db, ran } = accounts();
  assert.equal((await underAsk(db, "free", NOW)).allowed, true, "the limit would have refused it: writing a line isn't generating a picture");
  ran("free", "render", 1);
  const v = await underAsk(db, "free", NOW);
  assert.deepEqual([v.allowed, v.says], [false, (await underCap(db, "free", NOW)).says]);
  ran("paid", "render", 5);
  assert.deepEqual([(await underAsk(db, "paid", NOW)).allowed, (await underAsk(db, "paid", NOW)).capUsd], [true, DEFAULT_LIMIT_USD], "a paying account's is the limit, as it was");
  ran("paid", "tts", DEFAULT_LIMIT_USD / CHARGE_MULTIPLE);
  assert.match((await underAsk(db, "paid", NOW)).says, /raise it in Settings/);
  const index = src("src/index.ts");
  assert.equal((index.match(/const limit = await underAsk\(c\.env\.DB, user\.id, Date\.now\(\), payFirst\(c\.env\)\);/g) ?? []).length, 2, "drafting a script and writing a line");
});

test("Settings says it: no limit to set on a free account, and what its work has cost to run against the dollar", () => {
  const base = { name: "M", email: "person@example.invalid", plan: "free", isOwner: false, meters: [], billingReady: false, trash: [], connections: [], ownKey: null };
  const free = renderSettings({ ...base, limit: { usd: 0, chargedUsd: 0, free: true } } as never);
  assert.ok(free.includes(LIMIT_FREE.value) && free.includes(LIMIT_FREE.line) && !free.includes('class="limit-chip"') && !free.includes('class="limit-card"'));
  const paid = renderSettings({ ...base, plan: "starter", limit: { usd: 50, chargedUsd: 3 } } as never);
  assert.ok(paid.includes('class="limit-chip"') && !paid.includes(LIMIT_FREE.value));
  const meter = renderSettings({ ...base, limit: { usd: 0, chargedUsd: 0, free: true }, meters: [{ label: FREE_METER.label, used: 0.42, cap: 1, unit: "", text: "$0.42 of $1.00", color: "#fff", note: FREE_METER.note }] } as never);
  assert.ok(meter.includes(FREE_METER.label) && meter.includes("$0.42 of $1.00") && meter.includes(FREE_METER.note));
  const index = src("src/index.ts");
  assert.ok(index.includes("const free = isFree(user.plan, user.is_owner);\n  const ran = free ? await spentThisMonth(c.env.DB, user.id).catch(() => 0) : 0;"));
  assert.ok(index.includes("text: `$${ran.toFixed(2)} of $${FREE_CAP_USD.toFixed(2)}`,") && index.includes("cap: FREE_CAP_USD,") && index.includes("limit: { usd: limit.capUsd, chargedUsd: limit.spentUsd, free },"));
  assert.ok(index.includes('note: free ? "Spent reading your footage. Resets on the 1st." :'), "a free account isn't told exporting is free");
});

/** The day's spend in a Map, by account as well. */
function memory(): QuotaStore & { rows: Map<string, number> } {
  const rows = new Map<string, number>(), k = (a: string, d: string, who?: string) => `${a}|${d}|${who ?? ""}`;
  return { rows, async spent(a, d, who) { return rows.get(k(a, d, who)) ?? 0; }, async add(a, d, n, who) { rows.set(k(a, d, who), (rows.get(k(a, d, who)) ?? 0) + n); } };
}

test("a budget the whole product has is also held to each account's share: one person's searches can't spend the day for everybody", async () => {
  const store = memory(), q: Quota = { daily: 5, each: 2, scope: "project", perSearch: 1, perMetadata: 0, unit: "search.list" };
  const a = new QuotaLedger(store, NOW, "a"), b = new QuotaLedger(store, NOW, "b"), c = new QuotaLedger(store, NOW, "c");
  await a.reserve("youtube", q, 1); await a.reserve("youtube", q, 1);
  const mine = await a.reserve("youtube", q, 1).then(() => null, (e: QuotaExhausted) => e);
  assert.ok(mine instanceof QuotaExhausted && mine.own && mine.spent === 2 && mine.daily === 2);
  assert.equal(mine!.message, "youtube: this account’s share of the daily search.list budget is spent (2 of 2)");
  assert.equal(await a.spentToday("youtube"), 2, "and the refused call cost nothing, of theirs or of everybody's");
  assert.equal(await store.spent("youtube", quotaDay(NOW), "a"), 2);
  await b.reserve("youtube", q, 2);
  assert.deepEqual([await store.spent("youtube", quotaDay(NOW), "b"), await b.spentToday("youtube")], [2, 4], "somebody else still has theirs");
  await c.reserve("youtube", q, 1);
  /* The product's own budget is still the last word, and says so as its own. */
  const all = await c.reserve("youtube", q, 1).then(() => null, (e: QuotaExhausted) => e);
  assert.ok(all instanceof QuotaExhausted && !all.own && all.message === "youtube: the daily search.list budget is spent (5 of 5)");
  assert.equal(await store.spent("youtube", quotaDay(NOW), "c"), 1, "a call the product refused isn't counted against the person");
  /* A new day, a new share. */
  await new QuotaLedger(store, NOW + 86_400_000, "a").reserve("youtube", q, 2);
  /* A free call is never refused, and never counted. */
  await a.reserve("youtube", q, 0);
  assert.equal(await store.spent("youtube", quotaDay(NOW), "a"), 2);
  /* With nobody named, or no share set, it is as it was. */
  const plain = memory();
  await new QuotaLedger(plain, NOW).reserve("youtube", q, 4);
  assert.deepEqual([...plain.rows.keys()], [`youtube|${quotaDay(NOW)}|`]);
  const whole = memory(), { each: _e, ...noShare } = q;
  await new QuotaLedger(whole, NOW, "a").reserve("youtube", noShare, 4);
  assert.deepEqual([...whole.rows.keys()], [`youtube|${quotaDay(NOW)}|`]);
});

test("YouTube's hundred a day is a fifth each, kept in the table the day's count is already in, and Scout's run says whose it is", async () => {
  assert.deepEqual([YOUTUBE_QUOTA.daily, YOUTUBE_QUOTA.each], [100, 20]);
  const { raw, db } = accounts();
  raw.exec("CREATE TABLE rate_limits (k TEXT NOT NULL, window_start INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (k, window_start))");
  const store = d1QuotaStore(db), day = quotaDay(NOW);
  await new QuotaLedger(store, NOW, "free").reserve("youtube", YOUTUBE_QUOTA, 3);
  await new QuotaLedger(store, NOW, "paid").reserve("youtube", YOUTUBE_QUOTA, 2);
  assert.deepEqual([await store.spent("youtube", day), await store.spent("youtube", day, "free"), await store.spent("youtube", day, "paid"), await store.spent("youtube", day, "owner")], [5, 3, 2, 0]);
  assert.deepEqual(raw.prepare("SELECT k, hits FROM rate_limits ORDER BY k").all().map((r) => `${r.k}=${r.hits}`), ["scout_quota:youtube=5", "scout_quota:youtube:free=3", "scout_quota:youtube:paid=2"]);
  const full = new QuotaLedger(store, NOW, "free");
  await full.reserve("youtube", YOUTUBE_QUOTA, 17);
  await assert.rejects(full.reserve("youtube", YOUTUBE_QUOTA, 1), (e: QuotaExhausted) => e.own && e.spent === 20);
  assert.ok(src("src/scout-job.ts").includes("const ledger = new QuotaLedger(d1QuotaStore(env.DB), Date.now(), job.userId);"));
});
