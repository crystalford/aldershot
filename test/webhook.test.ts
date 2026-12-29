/**
 * A WEBHOOK WHEN A PIECE FINISHES (src/webhook.ts).
 *
 * In the person's terms: they give an address; when a render of theirs is
 * ready, a short signed message goes there; it only ever goes to a public
 * https site by name; the secret is theirs to see and to change; a receiver
 * that is down doesn't fail their render; and Settings says what happened
 * to the last one.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { deliverWebhook, newSecret, newWebhookSecret, saveWebhook, setWebhookOn, signWebhook, tellRenderFinished, webhookBody, webhookOf, webhookProblem, webhookSecret, webhookUrl, WEBHOOK_TRIES } from "../src/webhook.ts";
import { renderSettings, WEBHOOK_LINE, WEBHOOK_NAME, WEBHOOK_NEVER, WEBHOOK_SIGNED, type SettingsData } from "../src/ui/pages/settings.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T = 1_800_000_000_000;
const open = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const env = { DB: db, SESSION_SECRET: "a-test-secret-that-is-long-enough-to-be-one" } as unknown as Env;
  const calls: Array<{ url: string; init: RequestInit }> = [];
  let answers: Array<number | "throw" | "timeout"> = [200];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const a = answers.length > 1 ? answers.shift()! : answers[0];
    if (a === "throw") throw new TypeError("fetch failed: connect ECONNREFUSED 10.0.0.1:443 secret-looking-text");
    if (a === "timeout") { const e = new Error("The operation timed out"); e.name = "TimeoutError"; throw e; }
    return new Response("the other end's own words, which are never kept", { status: a });
  }) as unknown as typeof fetch;
  const row = () => raw.prepare("SELECT url, secret, on_, last_at, last_ok, last_says FROM webhooks WHERE user_id = 'u1'").get() as Record<string, unknown> | undefined;
  return { raw, db, env, calls, fetchFn, row, answer: (...a: Array<number | "throw" | "timeout">) => { answers = a; } };
};

test("where it will send: a public site's name over https, and nothing else", () => {
  for (const ok of ["https://hooks.zapier.com/hooks/catch/1/abc", "https://example.com/in?x=1", " https://n8n.my-site.co.uk/webhook/9 ", "https://EXAMPLE.com/a#frag"]) assert.equal(webhookProblem(ok), null, ok);
  const no: Array<[string, RegExp]> = [
    ["", /Type the address/],
    ["   ", /Type the address/],
    ["not an address", /isn’t a web address/],
    ["http://example.com/hook", /https:\/\//],
    ["ftp://example.com/hook", /https:\/\//],
    ["javascript:alert(1)", /https:\/\//],
    ["https://user:pass@example.com/hook", /name and password/],
    ["https://example.com:8443/hook", /port/],
    ["https://localhost/hook", /public site/],
    ["https://127.0.0.1/hook", /public site/],
    ["https://10.0.0.5/hook", /public site/],
    ["https://192.168.1.10/hook", /public site/],
    ["https://169.254.169.254/latest/meta-data", /public site/],
    ["https://[::1]/hook", /public site/],
    ["https://[fd00::1]/hook", /public site/],
    ["https://[::ffff:127.0.0.1]/hook", /public site/],
    ["https://[::ffff:10.0.0.1]/hook", /public site/],
    ["https://myserver/hook", /public site/],
    ["https://intranet/hook", /public site/],
    ["https://db.internal/hook", /public site/],
    ["https://printer.local/hook", /public site/],
    ["https://router.lan/hook", /public site/],
    ["https://api.localhost/hook", /public site/],
    ["https://2130706433/hook", /public site/],
    ["https://example.com/" + "a".repeat(500), /too long/],
  ];
  for (const [url, why] of no) assert.match(webhookProblem(url) ?? "(accepted)", why, url);
  /* As kept: what the parser makes of it, without the fragment. */
  assert.equal(webhookUrl(" https://EXAMPLE.com/a#frag "), "https://example.com/a");
  assert.equal(webhookUrl("http://example.com"), null);
});

test("the signature is HMAC-SHA256 of the timestamp, a full stop and the body, and a secret is long and random", async () => {
  const body = webhookBody({ event: "test" }, T);
  assert.equal(body, JSON.stringify({ event: "test", at: new Date(T).toISOString() }));
  const sig = await signWebhook("whsec_abc", 1_800_000_000, body);
  assert.equal(sig, createHmac("sha256", "whsec_abc").update(`1800000000.${body}`).digest("hex"));
  assert.notEqual(sig, await signWebhook("whsec_abd", 1_800_000_000, body));
  assert.notEqual(sig, await signWebhook("whsec_abc", 1_800_000_001, body), "a body replayed under another time doesn't check out");
  const a = newSecret(), b = newSecret();
  assert.match(a, /^whsec_[0-9a-f]{64}$/);
  assert.notEqual(a, b);
  /* What is sent about a render: what it is, how long, whose project, where its page is. No file, no key. */
  const full = JSON.parse(webhookBody({ event: "render.finished", render: { id: "r1", kind: "film", seconds: 62 }, project: { id: "p1", title: "The kitchen", page: "https://aldershot.example/p/p1" } }, T));
  assert.deepEqual(full, { event: "render.finished", at: new Date(T).toISOString(), render: { id: "r1", kind: "film", seconds: 62 }, project: { id: "p1", title: "The kitchen", page: "https://aldershot.example/p/p1" } });
});

test("ACCEPTANCE: saved, then a finished render is announced there, signed with the secret the person can see", async () => {
  const w = open();
  assert.equal(await webhookOf(w.db, "u1"), null);
  assert.deepEqual(await saveWebhook(w.env, "u1", "http://example.com/hook", T), { ok: false, says: "The address has to start with https://." });
  assert.equal(w.row(), undefined, "a refused address saves nothing");
  const saved = await saveWebhook(w.env, "u1", " https://hooks.example.com/in#x ", T);
  assert.ok(saved.ok && saved.secret && /^whsec_/.test(saved.secret));
  const secret = (saved as { secret: string }).secret;
  /* Kept sealed: the row doesn't hold it as it is. And the person can ask to see it. */
  assert.ok(!String(w.row()!.secret).includes(secret) && !String(w.row()!.secret).includes("whsec_"));
  assert.equal(await webhookSecret(w.env, "u1"), secret);
  assert.deepEqual(await webhookOf(w.db, "u1"), { url: "https://hooks.example.com/in", on: true, lastAt: null, lastOk: null, lastSays: null });
  /* The same address again keeps its secret. */
  assert.deepEqual(await saveWebhook(w.env, "u1", "https://hooks.example.com/in", T + 5), { ok: true, secret: null });
  assert.equal(await webhookSecret(w.env, "u1"), secret);

  w.raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p1','u1','The kitchen','essay',1,1)").run();
  w.raw.prepare("INSERT INTO renders (id, project_id, user_id, kind, format, state, duration_s, created_at) VALUES ('r1','p1','u1','film','mp4','ready',62,1)").run();
  assert.equal(await tellRenderFinished(w.env, "u1", "r1", "https://aldershot.example/", { fetchFn: w.fetchFn, now: T + 1000 }), "sent");
  assert.equal(w.calls.length, 1);
  const { url, init } = w.calls[0];
  assert.equal(url, "https://hooks.example.com/in");
  assert.equal(init.method, "POST");
  assert.equal(init.redirect, "manual");
  assert.ok(init.signal instanceof AbortSignal);
  const h = init.headers as Record<string, string>;
  assert.equal(h["content-type"], "application/json");
  assert.equal(h["x-aldershot-event"], "render.finished");
  const ts = Math.floor((T + 1000) / 1000);
  assert.equal(h["x-aldershot-timestamp"], String(ts));
  assert.equal(h["x-aldershot-signature"], "sha256=" + createHmac("sha256", secret).update(`${ts}.${init.body as string}`).digest("hex"));
  assert.deepEqual(JSON.parse(init.body as string), { event: "render.finished", at: new Date(T + 1000).toISOString(), render: { id: "r1", kind: "film", seconds: 62 }, project: { id: "p1", title: "The kitchen", page: "https://aldershot.example/p/p1" } });
  assert.deepEqual(await webhookOf(w.db, "u1"), { url: "https://hooks.example.com/in", on: true, lastAt: T + 1000, lastOk: true, lastSays: "Delivered. It answered 200." });
});

test("only a ready render of the person's own is announced; off, or with no webhook, nothing is sent", async () => {
  const w = open();
  w.raw.prepare("INSERT INTO renders (id, project_id, user_id, kind, format, state, duration_s, created_at) VALUES ('failed',NULL,'u1','cut','mp4','failed',NULL,1)").run();
  w.raw.prepare("INSERT INTO renders (id, project_id, user_id, kind, format, state, duration_s, created_at) VALUES ('short',NULL,'u1','short','mp4','ready',30,1)").run();
  w.raw.prepare("INSERT INTO renders (id, project_id, user_id, kind, format, state, duration_s, created_at) VALUES ('theirs',NULL,'u2','cut','mp4','ready',30,1)").run();
  assert.equal(await tellRenderFinished(w.env, "u1", "short", "https://a.example", { fetchFn: w.fetchFn, now: T }), "none");
  await saveWebhook(w.env, "u1", "https://hooks.example.com/in", T);
  assert.equal(await tellRenderFinished(w.env, "u1", "failed", "https://a.example", { fetchFn: w.fetchFn, now: T }), "not ready");
  assert.equal(await tellRenderFinished(w.env, "u1", "theirs", "https://a.example", { fetchFn: w.fetchFn, now: T }), "not ready");
  assert.equal(await tellRenderFinished(w.env, "u1", "nope", "https://a.example", { fetchFn: w.fetchFn, now: T }), "not ready");
  assert.equal(w.calls.length, 0);
  /* A short has no project: it is announced without one. */
  assert.equal(await tellRenderFinished(w.env, "u1", "short", "https://a.example", { fetchFn: w.fetchFn, now: T }), "sent");
  assert.deepEqual(JSON.parse(w.calls[0].init.body as string), { event: "render.finished", at: new Date(T).toISOString(), render: { id: "short", kind: "short", seconds: 30 } });
  await setWebhookOn(w.db, "u1", false, T + 1);
  assert.equal(await tellRenderFinished(w.env, "u1", "short", "https://a.example", { fetchFn: w.fetchFn, now: T + 2 }), "off");
  assert.equal(w.calls.length, 1);
  /* Back on, it is the same webhook: same address, same secret. */
  const secret = await webhookSecret(w.env, "u1");
  await setWebhookOn(w.db, "u1", true, T + 3);
  assert.equal(await webhookSecret(w.env, "u1"), secret);
  assert.equal((await webhookOf(w.db, "u1"))!.on, true);
});

test("a receiver that fails: tried twice, never thrown, and what is written down is ours — its status, never its words or the error's", async () => {
  const w = open();
  await saveWebhook(w.env, "u1", "https://hooks.example.com/in", T);
  const says = async () => (await webhookOf(w.db, "u1"))!.lastSays;
  assert.equal(WEBHOOK_TRIES, 2);
  w.answer(500);
  assert.equal(await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 1 }), "failed");
  assert.equal(w.calls.length, 2);
  assert.equal(await says(), "It answered 500.");
  assert.equal((await webhookOf(w.db, "u1"))!.lastOk, false);
  /* Down once, then up: delivered on the second try. */
  w.answer(503, 200);
  assert.equal(await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 2 }), "sent");
  assert.equal(w.calls.length, 4);
  /* A plain no isn't asked twice. */
  w.answer(404);
  assert.equal(await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 3 }), "failed");
  assert.equal(w.calls.length, 5);
  assert.equal(await says(), "It answered 404.");
  /* Too many requests is asked again. */
  w.answer(429);
  await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 4 });
  assert.equal(w.calls.length, 7);
  /* A redirect isn't followed, and says so. */
  w.answer(302);
  await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 5 });
  assert.equal(await says(), "It answered 302, a redirect, which isn’t followed.");
  /* Unreachable, and slow. The error's own words (an address, anything) are not kept. */
  w.answer("throw");
  assert.equal(await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 6 }), "failed");
  assert.equal(await says(), "It couldn’t be reached.");
  w.answer("timeout");
  await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 7 });
  assert.equal(await says(), "It didn’t answer in time.");
  assert.ok(!JSON.stringify(w.row()).includes("ECONNREFUSED") && !JSON.stringify(w.row()).includes("own words"));
  /* A row whose address is no longer allowed is not sent to. */
  w.raw.prepare("UPDATE webhooks SET url = 'https://127.0.0.1/hook' WHERE user_id = 'u1'").run();
  const before = w.calls.length;
  assert.equal(await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 8 }), "unsafe");
  assert.equal(w.calls.length, before);
  /* A secret that can't be read sends nothing signed with nothing. */
  w.raw.prepare("UPDATE webhooks SET url = 'https://hooks.example.com/in', secret = 'garbage' WHERE user_id = 'u1'").run();
  assert.equal(await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 9 }), "failed");
  assert.equal(w.calls.length, before);
  /* A database that is gone doesn't throw either. */
  assert.equal(await deliverWebhook({ DB: { prepare: () => { throw new Error("gone"); } } } as unknown as Env, "u1", { event: "test" }, { fetchFn: w.fetchFn }), "failed");
});

test("a new secret: the old one stops checking out; a new address gets its own", async () => {
  const w = open();
  assert.equal(await newWebhookSecret(w.env, "u1", T), false);
  const first = ((await saveWebhook(w.env, "u1", "https://hooks.example.com/in", T)) as { secret: string }).secret;
  assert.equal(await newWebhookSecret(w.env, "u1", T + 1), true);
  const second = (await webhookSecret(w.env, "u1"))!;
  assert.notEqual(second, first);
  assert.match(second, /^whsec_[0-9a-f]{64}$/);
  await deliverWebhook(w.env, "u1", { event: "test" }, { fetchFn: w.fetchFn, now: T + 2 });
  const h = w.calls[0].init.headers as Record<string, string>;
  const ts = h["x-aldershot-timestamp"];
  assert.equal(h["x-aldershot-signature"], "sha256=" + createHmac("sha256", second).update(`${ts}.${w.calls[0].init.body as string}`).digest("hex"));
  const moved = (await saveWebhook(w.env, "u1", "https://other.example.com/in", T + 3)) as { secret: string };
  assert.ok(moved.secret && moved.secret !== second);
  /* And what the last address answered isn't said of the new one. */
  assert.equal((await webhookOf(w.db, "u1"))!.lastAt, null);
});

test("Settings and the routes: the address, a switch, a test, the last thing that happened, the secret only on request; each render job announces itself", () => {
  const base = { name: "M", email: "m@example.org", plan: "free", isOwner: false, meters: [], billingReady: false, trash: [], connections: [], limit: { usd: 0, chargedUsd: 0 }, ownKey: null } as unknown as SettingsData;
  assert.doesNotMatch(renderSettings(base), /id="webhook"/);
  const none = renderSettings({ ...base, webhook: { row: null } });
  assert.ok(none.includes(WEBHOOK_LINE) && none.includes(`>${WEBHOOK_NAME}<`));
  assert.match(none, /<form method="post" action="\/settings\/webhook"[^>]*>\s*<input data-content name="url" type="url"/);
  assert.doesNotMatch(none, /webhook\/test|webhook\/on|Show the secret/);
  const set = renderSettings({ ...base, webhook: { row: { url: "https://hooks.example.com/in", on: true, lastAt: null, lastOk: null, lastSays: null } } });
  assert.ok(set.includes('value="https://hooks.example.com/in"') && set.includes(WEBHOOK_NEVER) && set.includes(WEBHOOK_SIGNED));
  assert.match(set, /action="\/settings\/webhook\/on"[^>]*>\s*<input type="hidden" name="on" value="0">\s*<button type="submit" role="switch" aria-checked="true"/);
  assert.match(set, /action="\/settings\/webhook\/test"/);
  assert.match(set, /<a href="\/settings\?secret=show#webhook"[^>]*>Show the secret<\/a>/);
  assert.doesNotMatch(set, /whsec_/);
  const shown = renderSettings({ ...base, webhook: { row: { url: "https://hooks.example.com/in", on: false, lastAt: Date.now() - 120_000, lastOk: false, lastSays: "It answered 500." }, secret: "whsec_abc", said: "Nope <b>" } });
  assert.match(shown, /class="webhook-secret"[^>]*>whsec_abc<\/code>/);
  assert.match(shown, /class="webhook-last"[^>]*>It answered 500\. 2 min ago<\/span>/);
  assert.match(shown, /name="on" value="1">\s*<button type="submit" role="switch" aria-checked="false"/);
  assert.ok(shown.includes("Nope &lt;b&gt;"));
  const index = readFileSync("src/index.ts", "utf8");
  assert.match(index, /const saved = await saveWebhook\(c\.env, user\.id, typeof f\.url === "string" \? f\.url : ""\);/);
  assert.match(index, /secret: c\.req\.query\("secret"\) === "show" \? await webhookSecret\(c\.env, user\.id\) : null \},/);
  assert.match(index, /said: WEBHOOK_SAID\[c\.req\.query\("webhook"\) \?\? ""\] \?\? null,/);
  assert.match(index, /const out = await deliverWebhook\(c\.env, user\.id, \{ event: "test" \}\);/);
  const queue = readFileSync("src/queue.ts", "utf8");
  assert.equal((queue.match(/await tellRenderFinished\(env, msg\.userId, msg\.renderId, env\.APP_ORIGIN\);/g) ?? []).length, 4, "the cut, the short, the film and a short out of a film");
  /* The secret and the address are never logged. */
  const src = readFileSync("src/webhook.ts", "utf8");
  for (const m of src.matchAll(/console\.log\(([^\n]*)\)/g)) assert.doesNotMatch(m[1], /secret|row\.url|err\.message|String\(err\)/);
});
