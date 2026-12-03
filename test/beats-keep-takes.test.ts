/**
 * A RECORDED LINE SURVIVES THE CUT BEING REWRITTEN.
 *
 * Two bugs, one found by pressing a hand decision on the kitchen fixture:
 *
 *   - putBeats deleted every beat and inserted them again as two writes, and
 *     takes.beat_id references beats(id) — so with a take on any beat, every
 *     rewrite (a move, an insert, a rule change) failed on the foreign key.
 *   - a rule change rewrote the cut as the rules' clips and nothing else, so
 *     before takes had a foreign key it deleted the lines you'd written and
 *     recorded, without a word.
 *
 * Run against real SQLite with the foreign keys D1 enforces, and a batch that
 * is one transaction, as D1's is.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { getBeats, moveBeat, putBeats, type Beat } from "../src/projects.ts";
import { mergeRecomputed } from "../src/assemble.ts";

function db() {
  const d = new DatabaseSync(":memory:");
  d.exec(`
    CREATE TABLE v2_projects (id TEXT PRIMARY KEY, updated_at INTEGER);
    CREATE TABLE beats (id TEXT PRIMARY KEY, project_id TEXT NOT NULL REFERENCES v2_projects(id), idx INTEGER NOT NULL, kind TEXT NOT NULL,
      act TEXT, clip_id TEXT, text TEXT, struck TEXT, dur_ms INTEGER, media_r2_key TEXT, recorded_at INTEGER,
      take_verdict TEXT, take_reason TEXT, take_words TEXT, over_claim INTEGER, UNIQUE(project_id, idx));
    CREATE TABLE takes (id TEXT PRIMARY KEY, beat_id TEXT NOT NULL REFERENCES beats(id), r2_key TEXT NOT NULL, created_at INTEGER NOT NULL);
    INSERT INTO v2_projects VALUES ('p1', 0);
  `);
  return { d, D: fakeD1(d) as unknown as D1Database };
}
const row = (id: string, kind: string, clip_id: string | null, extra: Partial<Beat> = {}) =>
  ({ id, kind, act: null, clip_id, text: `${kind} ${id}`, struck: "0", dur_ms: 1000, media_r2_key: null, recorded_at: null, ...extra }) as Beat;

test("a beat with a take can be moved, and keeps its take's verdict", async () => {
  const { d, D } = db();
  await putBeats(D, "p1", [row("c1", "clip", "m1"), row("v1", "vo", null, { media_r2_key: "k/v1", take_verdict: "drifted", take_reason: "half of it" })]);
  d.exec(`INSERT INTO takes VALUES ('t1', 'v1', 'k/v1', 1)`);
  const after = await moveBeat(D, "p1", "v1", -1);
  assert.deepEqual(after.map((b) => b.id), ["v1", "c1"]);
  assert.equal(after[0].take_verdict, "drifted", "a rewrite used to clear it");
  assert.equal(after[0].take_reason, "half of it");
});

test("a rewrite that would orphan a take fails whole, and changes nothing", async () => {
  const { d, D } = db();
  await putBeats(D, "p1", [row("c1", "clip", "m1"), row("v1", "vo", null)]);
  d.exec(`INSERT INTO takes VALUES ('t1', 'v1', 'k/v1', 1)`);
  await assert.rejects(putBeats(D, "p1", [row("c1", "clip", "m1")]));
  assert.deepEqual((await getBeats(D, "p1")).map((b) => b.id), ["c1", "v1"], "the delete did not happen without the inserts");
});

test("a rule change keeps your lines where they were, and the clips the rules still keep keep their rows", () => {
  const old = [row("v0", "vo", null), row("c1", "clip", "m1"), row("v1", "vo", null), row("c2", "clip", "m2", { struck: "1" }), row("g2", "generated", null), row("c3", "clip", "m3"), row("v3", "vo", null)];
  /* The rules now keep m3 then m1, drop m2, and add m4. */
  const fresh = ["m3", "m1", "m4"].map((m) => ({ id: `new-${m}`, kind: "clip" as const, act: null, struck: "0", text: `quote ${m}`, clip_id: m, dur_ms: 2000, media_r2_key: null, recorded_at: null }));
  const out = mergeRecomputed(old, fresh, new Set());
  assert.deepEqual(out.map((b) => b.id), ["v0", "c3", "v3", "c1", "v1", "g2", "new-m4"]);
  /* m2 went, and what followed it goes with the nearest clip before it that stayed: m1. */
  assert.equal(out.find((b) => b.id === "c1")!.text, "quote m1", "the moment's words are the rules' now");
  assert.equal(out.find((b) => b.id === "c1")!.dur_ms, 2000);
});

test("a clip the rules drop stays, struck, when a take hangs off it", () => {
  const old = [row("c1", "clip", "m1"), row("c2", "clip", "m2"), row("c3", "clip", "m3", { media_r2_key: "k/old" })];
  const fresh = [{ id: "n1", kind: "clip" as const, act: null, struck: "0", text: "q", clip_id: "m1", dur_ms: 1, media_r2_key: null, recorded_at: null }];
  const out = mergeRecomputed(old, fresh, new Set(["c2"]));
  assert.deepEqual(out.map((b) => [b.id, b.struck]), [["c1", "0"], ["c2", "1"], ["c3", "1"]]);
  /* Without the take it goes: the moment is still in the library, and the rules can bring it back. */
  assert.deepEqual(mergeRecomputed([row("c1", "clip", "m1"), row("c2", "clip", "m2")], fresh, new Set()).map((b) => b.id), ["c1"]);
});

test("and the merged rewrite goes through putBeats with the takes attached", async () => {
  const { d, D } = db();
  await putBeats(D, "p1", [row("c1", "clip", "m1"), row("v1", "vo", null), row("c2", "clip", "m2")]);
  d.exec(`INSERT INTO takes VALUES ('t1', 'v1', 'k/v1', 1)`);
  const fresh = [{ id: "n2", kind: "clip" as const, act: null, struck: "0", text: "q2", clip_id: "m2", dur_ms: 1, media_r2_key: null, recorded_at: null }];
  await putBeats(D, "p1", mergeRecomputed(await getBeats(D, "p1"), fresh, new Set(["v1"])));
  assert.deepEqual((await getBeats(D, "p1")).map((b) => b.id), ["v1", "c2"]);
});
