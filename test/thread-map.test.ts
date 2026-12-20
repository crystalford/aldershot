/**
 * THE THREAD MAP (src/thread-map.ts, src/kinds.ts typicalOf): each thread as
 * three moments like it and one that isn't, under the archive sentence.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { typicalOf } from "../src/kinds.ts";
import { threadMap } from "../src/thread-map.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const K = [
  ["k1", "the kettle was in the box marked books"],
  ["k2", "found the kettle in the books box"],
  ["k3", "the kettle box marked books again"],
  ["k4", "kettle, books, the wrong box"],
  ["k5", "my grandmother taught me patience"],
] as const;

test("three most like the rest, the one least like them, and no outlier in a thread of four or fewer", () => {
  /* Whatever order they come in: the one apart first here. */
  const t = typicalOf([K[4], ...K.slice(0, 4)].map(([id, quote]) => ({ id, quote })));
  assert.equal(t.typical.length, 3);
  assert.ok(!t.typical.includes("k5"));
  assert.equal(t.outlier, "k5");
  assert.equal(typicalOf(K.slice(0, 4).map(([id, quote]) => ({ id, quote }))).outlier, null);
  assert.deepEqual(typicalOf([{ id: "a", quote: "x" }]), { typical: ["a"], outlier: null });
});

test("from the library: the biggest threads, each moment playable at its second; the card folds it under the sentence", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_threads (id, user_id, name, summary, clip_count, created_at) VALUES ('t1', 'u', 'the kettle', NULL, 5, 1), ('t2', 'u', 'small', NULL, 1, 1), ('t3', 'other', 'theirs', NULL, 9, 1)").run();
  K.forEach(([id, quote], i) => {
    raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at) VALUES (?, 'u', 's1', ?, ?, ?, 1, 'read', ?)").run(id, i * 10_500, i * 10_500 + 5000, quote, i);
    raw.prepare("INSERT INTO v2_clip_threads (clip_id, thread_id, confidence) VALUES (?, 't1', 0.9)").run(id);
  });
  raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at, deleted_at) VALUES ('gone', 'u', 's1', 0, 1, 'deleted kettle', 1, 'read', 9, 5)").run();
  raw.prepare("INSERT INTO v2_clip_threads (clip_id, thread_id, confidence) VALUES ('gone', 't1', 0.9)").run();
  const map = await threadMap(db, "u");
  assert.deepEqual(map.map((t) => t.name), ["the kettle"], "yours, with moments; a thread whose moments are gone or none isn't mapped");
  assert.equal(map[0].moments, 5, "the deleted moment isn't counted");
  assert.equal(map[0].outlier!.id, "k5");
  assert.equal(map[0].outlier!.atS, 42, "at the second it starts");
  const room = readFileSync("src/ui/pages/room.ts", "utf8");
  assert.match(room, /href="\/sources\/\$\{esc\(m\.sourceId\)\}\?t=\$\{m\.atS\}"/);
  assert.match(room, /\$\{mapOf\(d\.threadMap \?\? \[\]\)\}/);
  assert.match(readFileSync("src/index.ts", "utf8"), /threadMap: await threadMap\(c\.env\.DB, user\.id\),/);
  /* Yours twice over: your threads, and your moments in them. */
  const src = readFileSync("src/thread-map.ts", "utf8");
  assert.match(src, /FROM v2_threads WHERE user_id = \? AND clip_count > 0/);
  assert.match(src, /WHERE ct\.thread_id = \? AND c\.user_id = \? AND c\.deleted_at IS NULL/);
});
