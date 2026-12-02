/**
 * THE LEDGER, ONE ROW A MODEL CALL (src/call-ledger.ts).
 *
 * What each text call cost — Workers AI's own word on it, in neurons, or
 * Anthropic's dollars — and whose key paid. A job's row no longer prices
 * text tokens, so the call rows are the only place that cost lives, and the
 * brake and the cost panel read them: ours counted, the account's own key's
 * never.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { callCost, forAccount, recordCall, usedBy } from "../src/call-ledger.ts";
import { callReason, runRead } from "../src/llm.ts";
import { callRouted } from "../src/breaker.ts";
import { resolveFor } from "../src/models.ts";
import { PRICES, computeCost, meter, monthUsage } from "../src/usage.ts";
import { spentThisMonth } from "../src/spend.ts";

const SCHEMA = readFileSync(join(import.meta.dirname, "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
function db() {
  const d = new DatabaseSync(":memory:");
  for (const t of ["model_calls", "usage_events", "pool_health", "call_cache", "v2_users"]) {
    const ddl = SCHEMA.split(";").find((s) => new RegExp(`create table if not exists ${t}\\s*\\(`, "i").test(s));
    assert.ok(ddl, `migrations/schema.sql has no ${t} — run \`npm run schema\``);
    d.exec(ddl + ";");
  }
  d.exec("ALTER TABLE usage_events ADD COLUMN outcome TEXT;");
  return d;
}
const rows = (d: DatabaseSync) => d.prepare("SELECT * FROM model_calls ORDER BY rowid").all() as Array<Record<string, unknown>>;

const GLM = "@cf/zai-org/glm-5.3";
const INKLING = "@cf/thinkingmachines/inkling-2-small";
const ai = (usage: Record<string, unknown>) => ({ run: async () => ({ response: "{}", usage }) });

test("what an answer says it used: both providers' counts, and the neurons when Workers AI says them", () => {
  assert.deepEqual(usedBy({ usage: { prompt_tokens: 10, completion_tokens: 20, neurons: 31.5 } }), { tokens_in: 10, tokens_out: 20, cache_read: 0, cache_write: 0, neurons: 31.5 });
  assert.deepEqual(usedBy({ usage: { input_tokens: 5, output_tokens: 7, cache_read_input_tokens: 900, cache_creation_input_tokens: 40 } }), { tokens_in: 5, tokens_out: 7, cache_read: 900, cache_write: 40, neurons: null });
  for (const raw of [null, undefined, {}, { usage: { neurons: "lots", prompt_tokens: "x" } }]) {
    const u = usedBy(raw);
    assert.equal(u.neurons, null, JSON.stringify(raw));
    assert.ok([u.tokens_in, u.tokens_out, u.cache_read, u.cache_write].every(Number.isFinite));
  }
});

test("a call's cost: the neurons it reported, else its own model's rate, else the dearest", () => {
  const call = { provider: "workers-ai" as const, tokens_in: 1_000_000, tokens_out: 1_000_000, cache_read: 0, cache_write: 0 };
  /* Reported neurons are the bill, whatever the tokens. */
  assert.ok(Math.abs(callCost({ ...call, model: INKLING, neurons: 100_000 }) - 1.1) < 1e-9);
  /* Not reported: a title on inkling at inkling's rate, not glm-5.3's. */
  assert.ok(Math.abs(callCost({ ...call, model: INKLING, neurons: null }) - 1.3) < 1e-9);
  assert.ok(Math.abs(callCost({ ...call, model: GLM, neurons: null }) - 5.8) < 1e-9);
  /* A model with no rate here errs the way a brake should: at the dearest. */
  assert.ok(Math.abs(callCost({ ...call, model: "@cf/someone/new", neurons: null }) - 5.8) < 0.01);
  /* Anthropic in dollars, the cache at its own prices, the three figures adding up. */
  const claude = { provider: "anthropic" as const, model: "claude-opus-5-5", neurons: null };
  assert.equal(callCost({ ...claude, tokens_in: 1_000_000, tokens_out: 1_000_000, cache_read: 0, cache_write: 0 }), 24);
  assert.equal(callCost({ ...claude, tokens_in: 0, tokens_out: 0, cache_read: 1_000_000, cache_write: 0 }), 0.2);
  assert.equal(callCost({ ...claude, tokens_in: 0, tokens_out: 0, cache_read: 0, cache_write: 1_000_000 }), 5);
});

test("every Workers AI call is a row as it is made: whose, which job, what asked, and what it said it cost", async () => {
  const d = db();
  const env = forAccount({ DB: fakeD1(d) as unknown as D1Database, AI: ai({ prompt_tokens: 1200, completion_tokens: 300, neurons: 42 }) }, "u1", "j1");
  await runRead(env, "name", INKLING, { messages: [], max_tokens: 4000 });
  const [r] = rows(d);
  assert.deepEqual(
    [r.user_id, r.job_id, r.work, r.model, r.provider, r.paid_by, r.tokens_in, r.tokens_out, r.neurons],
    ["u1", "j1", "name", INKLING, "workers-ai", "us", 1200, 300, 42],
  );
  assert.equal(r.cost_usd, (42 / 1000) * PRICES.usd_per_1k_neurons);
  assert.equal(JSON.parse(String(r.unit_prices)).usd_per_1k_neurons, PRICES.usd_per_1k_neurons, "the prices it was written with");
  /* callReason on Workers AI, named by what asked. */
  await callReason({ ...env, AI: ai({ prompt_tokens: 9, completion_tokens: 9 }) }, resolveFor("classify", {}), { system: "s", user: "u", maxTokens: 100 }, { where: "classify" });
  assert.equal(rows(d)[1].work, "classify");
  assert.equal(rows(d)[1].neurons, null, "it didn't say, so it isn't made up");
});

test("whose key paid: the account's own is theirs; ours, or ours after theirs failed with leave, is ours", async () => {
  const d = db();
  const real = globalThis.fetch;
  let fail = false;
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    const key = (init.headers as Record<string, string>)["x-api-key"];
    if (fail && key === "sk-ant-mine") return new Response('{"error":{"type":"rate_limit_error"}}', { status: 429 });
    return new Response(JSON.stringify({ content: [{ type: "text", text: "{}" }], usage: { input_tokens: 1000, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } }), { status: 200 });
  }) as never;
  try {
    const base = { DB: fakeD1(d) as unknown as D1Database, AI: ai({}), ANTHROPIC_API_KEY: "sk-ant-ours" };
    const call = { system: "s", user: "u", maxTokens: 100 };
    const judge = resolveFor("judge", { OWN_ANTHROPIC_KEY: "x" });
    assert.equal(judge.provider, "anthropic");
    await callReason(forAccount({ ...base, OWN_ANTHROPIC_KEY: "sk-ant-mine" }, "u1"), judge, call, { where: "judge" });
    await callReason(forAccount(base, "u2"), judge, call, { where: "judge" });
    fail = true;
    await callReason(forAccount({ ...base, OWN_ANTHROPIC_KEY: "sk-ant-mine" }, "u1"), judge, call, { where: "judge", billUsIfMyKeyFails: true });
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(rows(d).map((r) => [r.user_id, r.provider, r.paid_by]), [
    ["u1", "anthropic", "user"],
    ["u2", "anthropic", "us"],
    ["u1", "anthropic", "us"],
  ]);
  assert.equal(rows(d)[0].cost_usd, 1000 / 1e6 * 4 + 100 / 1e6 * 20, "what it cost them, kept, though none of it was ours");
});

test("an answer the cache kept is no call: nothing on the ledger", async () => {
  const d = db();
  let asked = 0;
  const env = forAccount({ DB: fakeD1(d) as unknown as D1Database, AI: { run: async () => (asked++, { response: "{}", usage: { prompt_tokens: 10, completion_tokens: 10, neurons: 5 } }) } }, "u1");
  const model = resolveFor("route", {});
  const call = { system: "s", user: "u", maxTokens: 2000 };
  await callRouted(env as never, "route", { ...model, temperature: 0 }, call, { promptVersion: "v1" });
  const again = await callRouted(env as never, "route", { ...model, temperature: 0 }, call, { promptVersion: "v1" });
  assert.equal(again.cached, true);
  assert.equal(asked, 1);
  assert.equal(rows(d).length, 1, "the second answer came from the cache and cost nothing");
  assert.equal(rows(d)[0].work, "route", "named by the capability");
});

test("a ledger that can't be written never takes the answer away", async () => {
  const broken = { DB: { prepare() { throw new Error("no such table: model_calls"); } } as never, AI: ai({ neurons: 1 }) };
  const raw = await runRead(forAccount(broken, "u1"), "name", INKLING, { messages: [], max_tokens: 10 });
  assert.ok(raw);
  /* No database at all — a stand-in — records nothing and says what it would have. */
  const row = await recordCall({}, { work: "w", model: GLM, provider: "workers-ai", paid_by: "us", raw: { usage: { neurons: 3 } } });
  assert.equal(row?.neurons, 3);
});

test("a job's row prices no text tokens now; embeddings, minutes and machines still; history keeps its price", () => {
  const judge = { user_id: "u", job_type: "judge" as const, tokens_in: 1_000_000, tokens_out: 1_000_000 };
  assert.equal(computeCost(judge, PRICES), 0);
  assert.equal(computeCost({ ...judge, provider: "anthropic" }, PRICES), 0);
  assert.ok(computeCost({ user_id: "u", job_type: "embed", tokens_in: 1_000_000 }, PRICES) > 0, "an embedding isn't a call on the ledger");
  assert.ok(computeCost({ user_id: "u", job_type: "transcribe", source_minutes: 60 }, PRICES) > 0);
  const { text_priced_per_call: _x, ...before } = PRICES;
  assert.ok(Math.abs(computeCost(judge, before as never) - 5.8) < 0.01, "a row written before the ledger keeps its price");
});

test("the brake counts our calls and never the account's own key's; the cost panel puts each call on its job's line", async () => {
  const d = db();
  const DB = fakeD1(d) as unknown as D1Database;
  const now = Date.UTC(2026, 11, 2);
  const since = Date.UTC(2026, 11, 1);
  await meter(DB, { user_id: "u1", job_type: "judge", tokens_in: 1_000_000, tokens_out: 1_000_000, outcome: "found" });
  await meter(DB, { user_id: "u1", job_type: "transcribe", source_minutes: 100, outcome: "found" });
  const call = (paid_by: "us" | "user", work: string, neurons: number) =>
    recordCall(forAccount({ DB }, "u1"), { work, model: GLM, provider: "workers-ai", paid_by, raw: { usage: { neurons } } }, now);
  await call("us", "judge", 100_000); // $1.10
  await call("us", "name", 10_000); // $0.11
  await call("user", "judge", 1_000_000); // $11, theirs
  await recordCall(forAccount({ DB }, "u2"), { work: "judge", model: GLM, provider: "workers-ai", paid_by: "us", raw: { usage: { neurons: 1e6 } } }, now);
  await recordCall({ DB }, { work: "judge", model: GLM, provider: "workers-ai", paid_by: "us", raw: { usage: { neurons: 1e6 } } }, now);
  await recordCall(forAccount({ DB }, "u1"), { work: "judge", model: GLM, provider: "workers-ai", paid_by: "us", raw: { usage: { neurons: 1e6 } } }, since - 1);

  const minutes = computeCost({ user_id: "u1", job_type: "transcribe", source_minutes: 100 }, PRICES);
  const spent = await spentThisMonth(DB, "u1", now);
  assert.ok(Math.abs(spent - (minutes + 1.1 + 0.11)) < 1e-9, `spent ${spent}`);

  const roll = await monthUsage(DB, "u1", since);
  assert.ok(Math.abs(roll.total - spent) < 1e-9, "the panel's total and the brake's sum are one sum");
  const judge = roll.lines.find((l) => l.job_type === "judge")!;
  assert.ok(Math.abs(judge.cost - 1.1) < 1e-9);
  assert.equal(judge.count, 2, "the judge job and its call");
  assert.ok(roll.lines.some((l) => l.job_type === "name" && Math.abs(l.cost - 0.11) < 1e-9));
  assert.deepEqual(roll.onTheirKey, { cost: 11, count: 1 });
});
