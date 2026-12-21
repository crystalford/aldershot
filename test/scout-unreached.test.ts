/**
 * A search that never reached its source (src/scout-adapters.ts): said in
 * words, and the source not asked again that round after two in a row.
 * Every real run's Scout printed dozens of workerd's "internal error;
 * reference = …" lines, which is how a fetch that can't reach its host is
 * thrown (tried 21 Dec against an address that doesn't resolve), and each
 * failed search kept the reference as its reason.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { failSays, isUnreached, QuotaLedger, runSearches, sourceName, UNREACHED_STOP, type AdapterName, type ScoutAdapter, type SearchRequest } from "../src/scout-adapters.ts";

const store = () => { const m = new Map<string, number>(); return { spent: async (a: AdapterName, d: string) => m.get(`${a}${d}`) ?? 0, add: async (a: AdapterName, d: string, u: number) => void m.set(`${a}${d}`, (m.get(`${a}${d}`) ?? 0) + u) }; };
const FREE = { daily: 0, scope: "none" as const, perSearch: 0, perMetadata: 0, unit: "search" };
const req = (adapter: AdapterName, query: string): SearchRequest => ({ adapter, beatId: null, family: "direct", query });
const internal = () => new Error("internal error; reference = gm5ms2prjcq0tgdn0pt0gmud");

test("a source that can't be reached is said so, by name; a slow one and one that says no, as they are", () => {
  assert.equal(failSays("gdelt_tv", internal()), "GDELT television couldn't be reached");
  assert.equal(failSays("gdelt_news", new Error("Network connection lost.")), "GDELT news couldn't be reached");
  assert.equal(failSays("podcast", Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" })), "Podcasts didn't answer in time");
  assert.equal(failSays("gdelt_news", new Error("GDELT news: HTTP 429")), "GDELT news said it is being asked too often");
  assert.equal(failSays("youtube", new Error("YouTube: HTTP 403")), "YouTube: HTTP 403");
  assert.equal(isUnreached(new Error("GDELT TV: HTTP 500")), false);
  assert.equal(sourceName("something_new"), "something_new");
});

test("after two searches in a row couldn't reach it, a source isn't asked again that round; the others are", async () => {
  let asked = 0;
  const dead: ScoutAdapter = { name: "gdelt_tv", quota: FREE, async search() { asked++; throw internal(); } };
  const alive: ScoutAdapter = { name: "gdelt_news", quota: FREE, async search() { return []; } };
  const out = await runSearches([req("gdelt_tv", "a"), req("gdelt_tv", "b"), req("gdelt_tv", "c"), req("gdelt_tv", "d"), req("gdelt_news", "a"), req("gdelt_news", "b")], new Map([["gdelt_tv", dead], ["gdelt_news", alive]]) as never, new QuotaLedger(store()));
  assert.equal(asked, UNREACHED_STOP, "asked twice, then left");
  assert.deepEqual(out.rows.map((r) => [r.adapter, r.outcome, r.failReason]), [
    ["gdelt_tv", "failed", "GDELT television couldn't be reached"],
    ["gdelt_tv", "failed", "GDELT television couldn't be reached"],
    ["gdelt_tv", "failed", "GDELT television didn't take 2 searches in a row, so it wasn't asked again this round"],
    ["gdelt_tv", "failed", "GDELT television didn't take 2 searches in a row, so it wasn't asked again this round"],
    ["gdelt_news", "ok", null],
    ["gdelt_news", "ok", null],
  ]);
});

test("one that reaches it in between starts the count again; a source that answers with an error is still asked", async () => {
  const answers = [internal(), null, internal(), null];
  let asked = 0;
  const flaky: ScoutAdapter = { name: "gdelt_tv", quota: FREE, async search() { const a = answers[asked++]; if (a) throw a; return []; } };
  await runSearches(["a", "b", "c", "d"].map((q) => req("gdelt_tv", q)), new Map([["gdelt_tv", flaky]]) as never, new QuotaLedger(store()));
  assert.equal(asked, 4);
  let said = 0;
  const refusing: ScoutAdapter = { name: "gdelt_tv", quota: FREE, async search() { said++; throw new Error("GDELT TV: HTTP 500"); } };
  await runSearches(["a", "b", "c"].map((q) => req("gdelt_tv", q)), new Map([["gdelt_tv", refusing]]) as never, new QuotaLedger(store()));
  assert.equal(said, 3, "it answered: it is there");
});

test("a source that says it is asked too often is left alone the same way", async () => {
  let asked = 0;
  const busy: ScoutAdapter = { name: "gdelt_news", quota: FREE, async search() { asked++; throw new Error("GDELT news: HTTP 429"); } };
  await runSearches(["a", "b", "c", "d"].map((q) => req("gdelt_news", q)), new Map([["gdelt_news", busy]]) as never, new QuotaLedger(store()));
  assert.equal(asked, UNREACHED_STOP);
});
