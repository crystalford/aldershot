/**
 * AN ENDPOINT FOR AGENTS (src/agent.ts): a key per person, shown once and kept
 * as its hash; three read-only tools; receipts only with their link.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { AGENT_UNPUBLISHED, agentKeyOf, agentUser, dropAgentKey, momentsAnswer, newAgentKey, receiptsAnswer } from "../src/agent.ts";
import { agentKeyPage, renderSettings } from "../src/ui/pages/settings.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};

test("a key is shown once, kept as its hash, reaches its person, and a new one or removing it turns the old one off", async () => {
  const { raw, db } = fresh();
  const key = await newAgentKey(db, "u1", 1000);
  assert.match(key, /^[0-9a-f]{48}$/);
  const row = raw.prepare("SELECT token_hash, tail FROM agent_keys WHERE user_id = 'u1'").get() as { token_hash: string; tail: string };
  assert.notEqual(row.token_hash, key, "never kept as itself");
  assert.equal(row.tail, key.slice(-4));
  assert.equal(await agentUser(db, `Bearer ${key}`, 2000), "u1");
  assert.deepEqual(await agentKeyOf(db, "u1"), { tail: key.slice(-4), madeAt: 1000, seenAt: 2000 }, "using it marks it seen");
  for (const bad of [null, "", key, `Basic ${key}`, `Bearer ${key.toUpperCase()}`, `Bearer ${key.slice(1)}`, `Bearer ${"0".repeat(48)}`]) assert.equal(await agentUser(db, bad), null, String(bad));
  await newAgentKey(db, "u2");
  const again = await newAgentKey(db, "u1", 3000);
  assert.equal(await agentUser(db, `Bearer ${key}`), null, "a new key turns the old one off");
  assert.equal(await agentUser(db, `Bearer ${again}`), "u1");
  assert.equal((await agentKeyOf(db, "u1"))!.seenAt !== null, true);
  await dropAgentKey(db, "u1");
  assert.equal(await agentUser(db, `Bearer ${again}`), null);
  assert.equal(await agentKeyOf(db, "u1"), null);
  assert.ok(await agentKeyOf(db, "u2"), "removing one person's key leaves the others");
});

test("search_moments answers with quotes, videos and places, and says how it found them, never a score", () => {
  const a = momentsAnswer("rent", { how: "meaning", moments: [{ id: "7", quote: "the rent went up again", source_id: "s1", source_title: "Tuesday", start_ms: 65_000, end_ms: 71_250 }] });
  assert.deepEqual(a, { q: "rent", found: "by meaning and by words, fused by rank", moments: [{ id: "7", quote: "the rent went up again", video: { id: "s1", title: "Tuesday" }, at: "1:05", startS: 65, endS: 71.3 }] });
  assert.doesNotMatch(JSON.stringify(a), /score|%|confidence/i);
  assert.equal(momentsAnswer("", { how: "recent", moments: [] }).found, "nothing was asked for: the newest moments");
  assert.equal(momentsAnswer("x", { how: "words", moments: Array.from({ length: 30 }, (_, i) => ({ id: String(i), quote: "t", source_id: "s", start_ms: 0, end_ms: 1000 })) }).moments.length, 20);
});

test("get_receipts gives a cut's receipts only with its published page's link", () => {
  assert.deepEqual(receiptsAnswer("https://aldershot.io", null, null), { published: false, says: AGENT_UNPUBLISHED });
  assert.deepEqual(receiptsAnswer("https://aldershot.io", "abc", null), { published: false, says: AGENT_UNPUBLISHED }, "a page taken down is unpublished");
  const page = { title: "T", external: [] };
  assert.deepEqual(receiptsAnswer("https://aldershot.io", null, page), { published: false, says: AGENT_UNPUBLISHED }, "no link, no receipts, whatever is built");
  assert.deepEqual(receiptsAnswer("https://aldershot.io", "abc", page), { published: true, url: "https://aldershot.io/r/abc", json: "https://aldershot.io/r/abc.json", page });
});

test("ACCEPTANCE: the doors take only a key, answer only that person's things, and edit nothing", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const doors = index.slice(index.indexOf("async function agentFor(c: Ctx)"), index.indexOf('app.post("/settings/fetcher"'));
  /* Every door asks for the key first, and none reads a cookie. */
  const routes = [...doors.matchAll(/app\.(get|post|put|delete|patch)\("(\/agent\/[^"]+)"/g)];
  assert.deepEqual(routes.map((m) => `${m[1]} ${m[2]}`), ["get /agent/v1", "get /agent/v1/moments", "get /agent/v1/cuts", "get /agent/v1/cuts/:id/explain", "get /agent/v1/cuts/:id/receipts"], "read-only: GET, and nothing else");
  assert.equal((doors.match(/const who = await agentFor\(c\);\s*if \(who instanceof Response\) return who;/g) ?? []).length, routes.length);
  assert.doesNotMatch(doors, /requireUser|getCookie|INSERT|UPDATE|DELETE|MEDIA\.put|saveRules|recompute/);
  /* A cut is found by its id AND its person. */
  assert.equal((doors.match(/getProject\(c\.env\.DB, c\.req\.param\("id"\), who\.userId\)/g) ?? []).length, 2);
  assert.match(doors, /WHERE user_id = \? ORDER BY created_at DESC LIMIT 100"\)\.bind\(who\.userId\)/);
  assert.match(doors, /findMaterial\(c\.env, who\.userId, q, AGENT_MOMENTS\)/);
  assert.match(doors, /"www-authenticate": "Bearer", "cache-control": "no-store"/);
});

test("Settings: an Agents section to make, replace or remove the key, and the key shown once with how to use it", () => {
  const base = { name: "M", email: "person@example.invalid", plan: "free", isOwner: false, meters: [], billingReady: false, trash: [], connections: [], limit: { usd: 0, chargedUsd: 0 }, ownKey: null } as never;
  assert.doesNotMatch(renderSettings(base), /id="agents"/, "no block without its data");
  const page = (agent: object) => renderSettings({ ...(base as object), agent } as never);
  const none = page({ key: null });
  assert.match(none, /<form method="post" action="\/settings\/agent"[^>]*><button type="submit"[^>]*>Make a key<\/button>/);
  assert.doesNotMatch(none, /Remove the key/);
  const one = page({ key: { tail: "beef", madeAt: 1, seenAt: null } });
  assert.match(one, /Key ending beef · not used yet/);
  assert.match(one, />Make a new key</);
  assert.match(one, /<input type="hidden" name="do" value="remove"><button[^>]*>Remove the key<\/button>/);
  assert.match(page({ key: null, removed: true }), /Removed\. The key no longer works\./);
  const shown = agentKeyPage("ab".repeat(24), "https://aldershot.io");
  assert.ok(shown.includes("ab".repeat(24)) && shown.includes("https://aldershot.io/agent/v1") && shown.includes("Authorization: Bearer"));
});
