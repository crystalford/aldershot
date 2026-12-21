/**
 * INTEGRATIONS (src/service-keys.ts, the Integrations section of Settings;
 * the upgrade list's tenth swing, with bring your own key).
 *
 * Every outside service in one place, each on the person's own account. These
 * pin: Pixabay's key looked at, asked about, saved sealed only when it works,
 * and taken off; Test it asking the provider again for whichever key is on,
 * saving and changing nothing; and the section itself, in its order, with
 * what can't be connected saying why.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { checkPixabay, removeServiceKey, saveServiceKey, serviceKey, serviceKeyShown, serviceSays, testKey, isTestable } from "../src/service-keys.ts";
import { saveOwnKey } from "../src/own-key.ts";
import { EPIDEMIC_SAYS, INTEGRATIONS_WHAT, LATER, PIXABAY_WHAT, renderSettings } from "../src/ui/pages/settings.ts";

const SCHEMA = readFileSync(join(import.meta.dirname, "..", "migrations", "schema.sql"), "utf8");
function db() {
  const d = new DatabaseSync(":memory:");
  const ddl = SCHEMA.split(";").find((s) => /create table if not exists own_keys\s*\(/i.test(s))!;
  d.exec(ddl.replace(/REFERENCES v2_users\(id\)/i, "") + ";");
  return d;
}
const envOf = (d: DatabaseSync) => ({ DB: fakeD1(d), SESSION_SECRET: "a-session-secret" }) as never;
const answers = (status: number) => {
  const seen: string[] = [];
  const f = (async (u: string) => (seen.push(String(u)), new Response("{}", { status }))) as unknown as typeof fetch;
  return { f, seen };
};
const PIX = "12345678-0a1b2c3d4e5f6a7b8c9d0e1f2";

test("a Pixabay key is looked at, then asked about once, and says what happened", async () => {
  assert.equal((await checkPixabay("", answers(200).f)).code, "empty");
  assert.equal((await checkPixabay("sk-not-pixabay", answers(200).f)).code, "shape");
  const ok = answers(200);
  assert.deepEqual(await checkPixabay(PIX, ok.f), { ok: true, code: "ok", says: serviceSays("pixabay", "ok") });
  assert.match(ok.seen[0], /^https:\/\/pixabay\.com\/api\/\?key=12345678-0a1b2c3d4e5f6a7b8c9d0e1f2&q=film&per_page=3$/);
  assert.equal((await checkPixabay(PIX, answers(429).f)).ok, true, "at its limit is a key that works");
  assert.equal((await checkPixabay(PIX, answers(400).f)).code, "refused");
  assert.equal((await checkPixabay(PIX, answers(503).f)).code, "unreached");
  assert.equal((await checkPixabay(PIX, (async () => { throw new Error("x"); }) as never)).code, "unreached");
});

test("saved sealed only when it works, shown by its last four, opened for the work, taken off", async () => {
  const d = db();
  const env = envOf(d);
  assert.equal((await saveServiceKey(env, "u1", "pixabay", PIX, answers(400).f)).ok, false);
  assert.equal(await serviceKeyShown(env, "u1", "pixabay"), null, "nothing written for a key that doesn't work");
  await saveServiceKey(env, "u1", "pixabay", PIX, answers(200).f);
  assert.deepEqual(await serviceKeyShown(env, "u1", "pixabay"), { tail: "e1f2", unreadable: false });
  const row = d.prepare("SELECT key_sealed FROM own_keys WHERE provider = 'pixabay'").get() as { key_sealed: string };
  assert.ok(!row.key_sealed.includes(PIX), "sealed at rest");
  assert.equal(await serviceKey(env, "u1", "pixabay"), PIX);
  assert.equal(await serviceKey(env, "u2", "pixabay"), null, "one person's key is theirs");
  assert.equal(await removeServiceKey(fakeD1(d) as never, "u1", "pixabay"), true);
  assert.equal(await serviceKey(env, "u1", "pixabay"), null);
  assert.equal((d.prepare("SELECT key_sealed FROM own_keys WHERE provider = 'pixabay'").get() as { key_sealed: string }).key_sealed, "", "the secret is wiped");
});

test("Test it asks the provider again for the key that is on, and saves nothing", async () => {
  const d = db();
  const env = envOf(d);
  assert.deepEqual(await testKey(env, "u1", "pixabay", answers(200).f), { ok: false, says: "There’s no key on to test." });
  await saveServiceKey(env, "u1", "pixabay", PIX, answers(200).f);
  const before = d.prepare("SELECT COUNT(*) AS n FROM own_keys").get();
  const revoked = await testKey(env, "u1", "pixabay", answers(400).f);
  assert.deepEqual([revoked.ok, revoked.says], [false, "Pixabay doesn’t recognise that key."]);
  assert.deepEqual(d.prepare("SELECT COUNT(*) AS n FROM own_keys").get(), before, "nothing saved or taken off");
  assert.equal((await serviceKeyShown(env, "u1", "pixabay"))?.tail, "e1f2", "still on: a test changes nothing");
  /* Claude's key, through its own check. */
  await saveOwnKey(env, "u1", "sk-ant-api03-abcdefghijklmnopqrstuvwxyz-WXYZ", answers(200).f);
  assert.equal((await testKey(env, "u1", "anthropic", answers(401).f)).says, "Anthropic doesn’t recognise that key.");
  /* A key saved under a secret this deployment can no longer open. */
  assert.deepEqual(await testKey({ ...(env as object), SESSION_SECRET: "another" } as never, "u1", "pixabay", answers(200).f), { ok: false, says: "That key can’t be read any more. Save it again." });
  assert.equal(isTestable("anthropic") && isTestable("bfl") && isTestable("pixabay"), true);
  assert.equal(isTestable("youtube"), false);
});

const base = { name: null, email: "a@b.c", plan: "free", meters: [], billingReady: false, isOwner: false, trash: [], connections: [], limit: { usd: 0, chargedUsd: 0 } };

test("the section: Claude, the picture makers, the libraries, then what can't connect yet and why", () => {
  const html = renderSettings({ ...base, ownKey: { tail: "WXYZ", perMinute: null, unreadable: false }, pixabay: { key: { tail: "e1f2", unreadable: false }, said: null }, pictures: { maker: null, says: "x", keys: [{ maker: "bfl", tail: "abcd", unreadable: false }], said: null } } as never);
  const at = (t: string) => html.indexOf(t);
  const order = ['id="integrations"', "Your own Anthropic key", "Black Forest Labs", "Pixabay", "Epidemic Sound", LATER[0][0], LATER[1][0]].map(at);
  assert.ok(order.every((n) => n > 0), String(order));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.ok(html.includes(INTEGRATIONS_WHAT) && html.includes(PIXABAY_WHAT) && html.includes(EPIDEMIC_SAYS.replace("’", "’")));
  /* Test it on every key that is on: Claude, the maker, Pixabay. */
  for (const w of ["anthropic", "bfl", "pixabay"]) assert.ok(html.includes(`class="key-test" data-which="${w}"`), w);
  assert.equal(html.match(/class="key-test"/g)?.length, 3);
  assert.match(html, /fetch\("\/api\/key-test"/);
  /* Off, it offers the box to save one and no test. */
  const off = renderSettings({ ...base, ownKey: null, pixabay: { key: null, said: null } } as never);
  assert.match(off, /action="\/settings\/service-key"[\s\S]*name="service" value="pixabay"[\s\S]*Check and save/);
  assert.doesNotMatch(off, /data-which="pixabay"/);
});

test("the routes: a library's key only by name, a test only of what can be tested", () => {
  const idx = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const save = idx.slice(idx.indexOf('app.post("/settings/service-key"'), idx.indexOf('app.post("/settings/service-key/off"'));
  assert.match(save, /if \(!isService\(f\.service\)\) return c\.redirect\("\/settings#integrations", 303\);/);
  const t = idx.slice(idx.indexOf('app.post("/api/key-test"'), idx.indexOf('app.delete("/api/own-key"'));
  assert.match(t, /const user = await requireUser\(c\);/);
  assert.match(t, /if \(!isTestable\(b\?\.which\)\) return c\.json/);
  assert.match(t, /const out = await testKey\(c\.env, user\.id, b\.which\);/, "the person's own key, never anyone else's");
});
