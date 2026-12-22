/**
 * YOUR OWN MODEL KEY (src/own-key.ts) — checked before it is saved, sealed
 * when it is, carried only on a copy of one account's environment, and what
 * the load-bearing jobs run on when it is there.
 *
 * The properties pinned here are the ones that cost money or leak a secret
 * when they go wrong: a key that does not work is never saved; a removed key
 * is wiped; one account's key never reaches the shared env; and a call made
 * with it is paid for by it, blamed on it, and kept off the platform's pool.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { accountEnv, aboutTokens, checkKey, keyShape, ownKey, removeOwnKey, saveOwnKey } from "../src/own-key.ts";
import { resolveFor } from "../src/models.ts";
import { callRouted } from "../src/breaker.ts";
import { ModelCallFailed } from "../src/llm.ts";
import { renderSettings } from "../src/ui/pages/settings.ts";

const SCHEMA = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const KEY = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz-WXYZ";

function db(...tables: string[]) {
  const d = new DatabaseSync(":memory:");
  for (const t of ["own_keys", ...tables]) {
    const ddl = SCHEMA.split(";").find((s) => new RegExp(`create table if not exists ${t}\\s*\\(`, "i").test(s));
    assert.ok(ddl, `migrations/schema.sql has no ${t} — run \`npm run schema\``);
    /* The foreign key to v2_users is the product's; these tests have no users table. */
    d.exec(ddl.replace(/REFERENCES v2_users\(id\)/i, "") + ";");
  }
  return d;
}
const envOf = (d: DatabaseSync, secret = "a-session-secret") => ({ DB: fakeD1(d), SESSION_SECRET: secret, AI: { run: async () => ({ response: "{}" }) } }) as never;

/** Anthropic, as one fixed answer. */
const answers = (status: number, body = "{}", headers: Record<string, string> = {}) =>
  (async () => new Response(body, { status, headers })) as unknown as typeof fetch;

test("a key is looked at before anything is sent", () => {
  assert.equal(keyShape(""), "Paste your key first.");
  assert.match(keyShape("sk-proj-1234567890abcdefghijkl") ?? "", /start sk-ant-/);
  assert.match(keyShape("sk-ant-abc") ?? "", /too short/);
  assert.equal(keyShape(KEY), null);
});

test("the check says what happened, in a sentence, for every answer Anthropic gives", async () => {
  const ok = await checkKey(KEY, answers(200, "{}", { "anthropic-ratelimit-input-tokens-limit": "80000" }));
  assert.equal(ok.ok, true);
  assert.equal(ok.perMinute, 80000);
  assert.equal(ok.says, "It works. Anthropic lets it send about 80,000 tokens a minute.");
  assert.equal((await checkKey(KEY, answers(200))).says, "It works.", "no header, no figure: nothing is invented");
  const busy = await checkKey(KEY, answers(429));
  assert.equal(busy.ok, true, "a key at its limit is a key that works");
  assert.match(busy.says, /at its limit right now/);
  for (const [status, body, says] of [
    [401, "", /doesn’t recognise/],
    [403, "", /isn’t allowed/],
    [404, "", /can’t use Claude Opus 5\.5 yet/],
    [400, '{"error":{"message":"Your credit balance is too low"}}', /no credit/],
    [529, "", /overloaded/],
    [400, "something else", /turned that key down/],
  ] as const) {
    const out = await checkKey(KEY, answers(status, body));
    assert.equal(out.ok, false, `${status} is not a working key`);
    assert.match(out.says, says);
  }
  const offline = await checkKey(KEY, (async () => { throw new Error("no network"); }) as never);
  assert.deepEqual(offline, { ok: false, says: "Anthropic didn’t answer. Try again in a minute." });
  /* Nothing leaves for a key that can't be one. */
  let sent = 0;
  await checkKey("nope", (async () => { sent += 1; return new Response("{}"); }) as never);
  assert.equal(sent, 0);
});

test("the check uses the key once, on the model it will be used for, for one token", async () => {
  let seen: { url: string; init: RequestInit } | null = null;
  await checkKey(`  ${KEY}  `, (async (url: string, init: RequestInit) => { seen = { url, init }; return new Response("{}"); }) as never);
  assert.ok(seen);
  const s = seen as { url: string; init: RequestInit };
  assert.equal(s.url, "https://api.anthropic.com/v1/messages");
  assert.equal((s.init.headers as Record<string, string>)["x-api-key"], KEY, "trimmed");
  const body = JSON.parse(String(s.init.body));
  assert.equal(body.model, "claude-opus-5-5");
  assert.equal(body.max_tokens, 1);
});

test("a figure is rounded, because a limit is a ceiling and not a promise", () => {
  assert.equal(aboutTokens(80_000), "about 80,000");
  assert.equal(aboutTokens(450_123), "about 450,000");
  assert.equal(aboutTokens(4_000), "about 4,000");
});

test("a key that doesn't work is never saved; one that does is sealed and shown by its last four", async () => {
  const d = db();
  const env = envOf(d);
  const no = await saveOwnKey(env, "u1", KEY, answers(401));
  assert.equal(no.ok, false);
  assert.equal(d.prepare("SELECT COUNT(*) AS n FROM own_keys").get()!.n, 0, "a refused key was written");

  const yes = await saveOwnKey(env, "u1", KEY, answers(200, "{}", { "anthropic-ratelimit-input-tokens-limit": "80000" }));
  assert.equal(yes.ok, true);
  assert.equal(yes.tail, "WXYZ");
  const row = d.prepare("SELECT key_sealed, tail, per_minute FROM own_keys").get() as Record<string, unknown>;
  assert.ok(!String(row.key_sealed).includes(KEY) && !String(row.key_sealed).includes("abcdefgh"), "the key is stored in the clear");
  assert.deepEqual(await ownKey(env, "u1"), { tail: "WXYZ", perMinute: 80000, unreadable: false });
  assert.equal(await ownKey(env, "u2"), null, "another account sees no key");
});

test("a new key replaces the old one, and a removed key is wiped and its row kept", async () => {
  const d = db();
  const env = envOf(d);
  await saveOwnKey(env, "u1", KEY, answers(200));
  await saveOwnKey(env, "u1", KEY.replace("WXYZ", "LMNO"), answers(200), Date.now() + 1);
  const rows = d.prepare("SELECT key_sealed, tail, removed_at FROM own_keys ORDER BY created_at").all() as Array<Record<string, unknown>>;
  assert.equal(rows.length, 2);
  assert.equal(rows[0].key_sealed, "", "the replaced key is still there");
  assert.notEqual(rows[0].removed_at, null);
  assert.equal((await ownKey(env, "u1"))?.tail, "LMNO");

  assert.equal(await removeOwnKey(fakeD1(d) as never, "u1"), true);
  assert.equal(await ownKey(env, "u1"), null);
  const after = d.prepare("SELECT key_sealed FROM own_keys").all() as Array<{ key_sealed: string }>;
  assert.ok(after.every((r) => r.key_sealed === ""), "a removed key's secret is still in the table");
  assert.equal(after.length, 2, "nothing is deleted: the record of the key is kept");
});

test("one account's key goes on a copy of the environment, never on the shared one", async () => {
  const d = db();
  const env = envOf(d) as Record<string, unknown>;
  await saveOwnKey(env as never, "u1", KEY, answers(200));
  const mine = (await accountEnv(env as never, "u1")) as Record<string, unknown>;
  assert.equal(mine.OWN_ANTHROPIC_KEY, KEY);
  assert.notEqual(mine, env);
  assert.equal(env.OWN_ANTHROPIC_KEY, undefined, "the key was written onto the env every request shares");
  assert.equal(mine.DB, env.DB, "the copy keeps the bindings");
  /* An account with no key runs on the env as it is, with only whose work it is added (src/call-ledger.ts). */
  const plain = (await accountEnv(env as never, "u2", "j1")) as Record<string, unknown>;
  assert.deepEqual(plain, { ...env, ACCOUNT_ID: "u2", ACCOUNT_JOB: "j1" });
  assert.equal(mine.ACCOUNT_ID, "u1");
  assert.equal(env.ACCOUNT_ID, undefined, "whose work it is was written onto the shared env");
  assert.equal(await accountEnv(env as never, null), env);
  /* Sealed under a secret this deployment no longer has: the work stays on the platform's models, and Settings says so. */
  const rotated = { ...env, SESSION_SECRET: "a-different-secret" };
  assert.equal((await accountEnv(rotated as never, "u1") as Record<string, unknown>).OWN_ANTHROPIC_KEY, undefined);
  assert.equal((await ownKey(rotated as never, "u1"))?.unreadable, true);
  /* No table at all is not an error a request should see. */
  const bare = { DB: fakeD1(new DatabaseSync(":memory:")), SESSION_SECRET: "x" };
  assert.deepEqual(await accountEnv(bare as never, "u1"), { ...bare, ACCOUNT_ID: "u1" });
});

test("with a key, the load-bearing jobs and the writing work go to Claude; route, name and read stay where they were", () => {
  const own = { OWN_ANTHROPIC_KEY: KEY };
  /* Since bring your own key (21 Dec), the writing work runs on the key too: test/byok.test.ts has the whole list. */
  for (const cap of ["judge", "classify", "direct", "stage", "draw", "arrange", "rules"] as const) {
    assert.equal(resolveFor(cap, own).provider, "anthropic", `${cap} runs on the key`);
    assert.equal(resolveFor(cap, {}).provider, "workers-ai");
  }
  for (const cap of ["read", "route", "name"] as const) {
    assert.deepEqual(resolveFor(cap, own), resolveFor(cap, {}), `${cap} doesn't run on the key`);
  }
});

test("a call made with it is paid for by it, blamed on it, and kept off the platform's pool", async () => {
  const d = db("pool_health", "call_cache");
  const real = globalThis.fetch;
  const keys: string[] = [];
  let status = 200;
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    keys.push((init.headers as Record<string, string>)["x-api-key"]);
    return new Response(status === 200 ? JSON.stringify({ content: [{ type: "text", text: "{}" }], usage: { input_tokens: 1, output_tokens: 1 } }) : "slow down", { status });
  }) as never;
  try {
    const env = { ...(envOf(d) as object), ANTHROPIC_API_KEY: "sk-ant-platform-0000000000000000", OWN_ANTHROPIC_KEY: KEY } as never;
    const model = resolveFor("judge", env);
    const out = await callRouted(env, "judge", model, { system: "s", user: "u", maxTokens: 100 });
    assert.equal(keys[0], KEY, "the platform's key paid for the account's work");
    assert.equal(out.onUserKey, true);
    assert.equal(out.pool, "anthropic/user");

    status = 429;
    const err = await callRouted(env, "judge", model, { system: "s", user: "u2", maxTokens: 100 }).catch((e) => e);
    assert.ok(err instanceof ModelCallFailed);
    assert.equal(err.blame, "user_key_limit");
    assert.equal(keys.length, 2, "a failing key fell back to our bill");
    assert.equal(keys[1], KEY);
    const health = d.prepare("SELECT COUNT(*) AS n FROM pool_health WHERE failures > 0").get()!.n;
    assert.equal(health, 0, "one account's limit counted against a shared pool");
  } finally {
    globalThis.fetch = real;
  }
});

test("Settings shows the key by its last four, and never more", () => {
  const base = { name: null, email: "a@b.c", plan: "free", isOwner: false, meters: [], limit: { usd: 50, chargedUsd: 0 }, billingReady: false, trash: [], cost: null };
  const off = renderSettings({ ...base, ownKey: null });
  assert.match(off, /Your own Anthropic key/);
  assert.match(off, /Paste your key/);
  assert.match(off, /Check and save/);
  assert.match(off, /class="own-key" id="claude-key" data-on="0"/);
  const on = renderSettings({ ...base, ownKey: { tail: "WXYZ", perMinute: 80000, unreadable: false } });
  assert.match(on, /Connected &middot; ends WXYZ/);
  assert.match(on, /about 80,000 tokens a minute/);
  assert.match(on, /class="own-key" id="claude-key" data-on="1"/);
  const broken = renderSettings({ ...base, ownKey: { tail: "WXYZ", perMinute: null, unreadable: true } });
  assert.match(broken, /Can’t be read any more/);
  assert.match(broken, /data-on="0"/, "an unreadable key is not shown as on");
  assert.doesNotMatch(broken + on, /Bedrock/, "the copy promises a provider nothing wires");
});
