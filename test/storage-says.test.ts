/**
 * A CONNECTED STORAGE SAYS HOW IT IS (decision 195), asked of the storage
 * when its line is opened: how many videos are in it, or why it didn't open in
 * words that say what to do. A new key is kept only once it opens.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { listConnections, lookInStorage, rekeyStorage } from "../src/connections.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const conn = { endpoint: "https://files.example.invalid", bucket: "my-archive", accessKeyId: "k", secretAccessKey: "s" };
const answers = (status: number, body = ""): typeof fetch => (async () => new Response(body, { status })) as never;
const list = (...keys: string[]): string => `<?xml version="1.0"?><ListBucketResult>${keys.map((k) => `<Contents><Key>${k}</Key><Size>5</Size><LastModified>2026-01-01T00:00:00Z</LastModified></Contents>`).join("")}<IsTruncated>false</IsTruncated></ListBucketResult>`;

test("each way it can fail is said as itself, and only a key that would mend it asks for one", async () => {
  const says = async (f: typeof fetch) => lookInStorage(conn as never, { fetcher: f });
  assert.deepEqual(await says(answers(200, list("a.mp4", "b.mov", "notes.txt"))), { ok: true, says: "Connected. 2 videos in it." });
  assert.deepEqual(await says(answers(200, list("notes.txt"))), { ok: true, says: "Connected, with no videos in it that Aldershot can read." });
  const refused = await says(answers(403)), missing = await says(answers(404)), ill = await says(answers(503));
  const silent = await says((async () => { throw new TypeError("fetch failed"); }) as never), gone = await lookInStorage(null);
  assert.deepEqual([refused, missing, ill, silent, gone].map((x) => [x.ok, Boolean(x.key)]), [[false, true], [false, false], [false, false], [false, false], [false, true]]);
  assert.ok(missing.says.includes("my-archive"));
  assert.equal(new Set([refused, missing, ill, silent, gone].map((x) => x.says)).size, 5, "five reasons, five sentences");
});

test("ACCEPTANCE: a new key is kept only once it opens the storage, and only by whoever connected it", async () => {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const env = { DB: fakeD1(raw), SESSION_SECRET: "a-secret-for-a-test" } as never, db = (env as { DB: D1Database }).DB;
  raw.prepare("INSERT INTO connections (id, user_id, provider, endpoint, bucket, access_key_id, secret_sealed, created_at) VALUES ('c1', 'ann', 'r2', 'https://files.example.invalid', 'my-archive', 'old', 'sealed-before', 1)").run();
  const kept = () => { const r = raw.prepare("SELECT access_key_id a, secret_sealed s FROM connections WHERE id = 'c1'").get() as { a: string; s: string }; return [r.a, r.s]; };
  const key = { accessKeyId: "new", secretAccessKey: "new-secret-words" };
  assert.equal((await rekeyStorage(env, "ann", "c1", key, { fetcher: answers(403) }))?.ok, false);
  assert.deepEqual(kept(), ["old", "sealed-before"], "one that doesn't open it changes nothing");
  assert.equal(await rekeyStorage(env, "bob", "c1", key, { fetcher: answers(200, list("a.mp4")) }), null);
  assert.deepEqual(kept(), ["old", "sealed-before"]);
  assert.equal((await rekeyStorage(env, "ann", "c1", key, { fetcher: answers(200, list("a.mp4")) }))?.ok, true);
  assert.equal(kept()[0], "new");
  assert.ok(kept()[1] !== "sealed-before" && !kept()[1].includes("new-secret-words"), "sealed, never as it was typed");
  assert.equal((await listConnections(db, "ann")).length, 1);
});
