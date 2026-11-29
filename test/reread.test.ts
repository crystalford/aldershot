/**
 * READING A VIDEO AGAIN — which the product could not do at all.
 *
 * `setTranscriptState` is only ever called with `failed`, `running` or
 * `pending`. Nothing sets a source back from `ready`, and
 * reReadRefusedBecause answered "already read" to every attempt. A bad
 * transcription was not hard to recover from: it was impossible, for
 * imported footage and for your own uploads alike.
 *
 * The guard was right and too absolute. Invariant 5 — read once, charged
 * once — exists so nobody is billed twice for pressing a button twice. That
 * is a reason to CONFIRM, not an answer to "the words are wrong".
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { reReadRefusedBecause } from "../src/jobs.ts";
import { afterReread } from "../src/reread.ts";
import { renderSource } from "../src/ui/pages/source.ts";

const SRC = { id: "src1", user_id: "u1", transcript_state: "ready" } as never;

function world() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE segments (id TEXT PRIMARY KEY, source_id TEXT, idx INTEGER, start_ms INTEGER,
             end_ms INTEGER, speaker TEXT, text TEXT, words TEXT)`);
  db.exec(`CREATE TABLE v2_clips (id TEXT PRIMARY KEY, user_id TEXT, source_id TEXT,
             start_ms INTEGER, end_ms INTEGER, quote TEXT, why TEXT, score INTEGER, heat INTEGER,
             frame_r2_key TEXT, kept INTEGER, origin TEXT, used_count INTEGER,
             created_at INTEGER, deleted_at INTEGER)`);
  db.exec(`CREATE TABLE jobs (id TEXT PRIMARY KEY, user_id TEXT, type TEXT, ref_id TEXT,
             state TEXT, stage_label TEXT, error TEXT, created_at INTEGER)`);

  /* The NEW transcript — what the second read heard. */
  const seg = (i: number, a: number, b: number, t: string) =>
    db.prepare(`INSERT INTO segments VALUES (?,?,?,?,?,NULL,?,NULL)`).run("s" + i, "src1", i, a, b, t);
  seg(0, 0, 10_000, "What he actually said.");
  seg(1, 10_000, 20_000, "And the rest of it.");

  const clip = (o: { id: string; origin: string; score: number | null; quote: string; a?: number; b?: number }) =>
    db.prepare(
      `INSERT INTO v2_clips (id,user_id,source_id,start_ms,end_ms,quote,why,score,heat,
         frame_r2_key,kept,origin,used_count,created_at,deleted_at)
       VALUES (?, 'u1','src1',?,?,?,NULL,?,NULL,'',1,?,0,1,NULL)`,
    ).run(o.id, o.a ?? 0, o.b ?? 20_000, o.quote, o.score, o.origin);

  const row = (id: string) =>
    db.prepare(`SELECT quote, deleted_at, origin, score FROM v2_clips WHERE id=?`).get(id) as {
      quote: string; deleted_at: number | null; origin: string; score: number | null;
    };
  return { db: fakeD1(db) as never, clip, row };
}

/* ── The guard ──────────────────────────────────────────────────────────── */

test("ACCEPTANCE: an unconfirmed re-read is still refused", async () => {
  const w = world();
  assert.equal(await reReadRefusedBecause(w.db, SRC, "u1"), "already read");
  assert.equal(await reReadRefusedBecause(w.db, SRC, "u1", {}), "already read");
  assert.equal(await reReadRefusedBecause(w.db, SRC, "u1", { confirmed: false }), "already read");
});

test("ACCEPTANCE: a confirmed one gets through", async () => {
  /* The whole point. "No" is not an answer to "the words are wrong". */
  const w = world();
  assert.equal(await reReadRefusedBecause(w.db, SRC, "u1", { confirmed: true }), null);
});

test("confirming does not override a read that is already running", async () => {
  /* Invariant 5's other half: two reads at once is two charges for one
     video, and the person confirmed ONE re-read. */
  const w = world();
  (w as never as { db: { prepare: (s: string) => { bind: (...a: unknown[]) => { run: () => unknown } } } }).db
    .prepare(`INSERT INTO jobs VALUES ('j1','u1','transcribe','src1','running',NULL,NULL,1)`)
    .bind().run();
  assert.equal(
    await reReadRefusedBecause(w.db, SRC, "u1", { confirmed: true }),
    "a read is already running",
  );
});

test("a source that was never read needs no confirmation", async () => {
  const w = world();
  const unread = { id: "src1", user_id: "u1", transcript_state: "unread" } as never;
  assert.equal(await reReadRefusedBecause(w.db, unread, "u1"), null);
});

/* ── What happens to what the first read made ───────────────────────────── */

test("ACCEPTANCE: moments cut out of the old words go", async () => {
  /* Machine-made spans carrying no human judgement, cut out of words that
     turned out to be wrong. */
  const w = world();
  w.clip({ id: "m1", origin: "read", score: null, quote: "What he never said." });
  const out = await afterReread(w.db, SRC);
  assert.equal(out.cleared, 1);
  assert.ok(w.row("m1").deleted_at, "a moment made from the wrong words survived");
});

test("ACCEPTANCE: a moment somebody scored is kept, and its words are corrected", async () => {
  /*
   * Invariant 6 — nothing is deleted — so the row stays. But the quote came
   * from the old read, and a hallucinated quote is the whole reason somebody
   * is re-reading, so it is rebuilt from the new transcript over the same
   * range. Milliseconds are absolute in the video, so it still points at the
   * same footage.
   */
  const w = world();
  w.clip({ id: "m2", origin: "editor", score: 80, quote: "A sentence he never said." });
  const out = await afterReread(w.db, SRC);
  assert.equal(out.cleared, 0, "somebody's work was deleted");
  assert.equal(out.refreshed, 1);
  const r = w.row("m2");
  assert.equal(r.deleted_at, null);
  assert.equal(r.quote, "What he actually said. And the rest of it.");
  assert.equal(r.score, 80, "the judgement was lost");
});

test("a scored read-made moment is kept too, because a pass had an opinion", async () => {
  const w = world();
  w.clip({ id: "m3", origin: "read", score: 60, quote: "Old words." });
  const out = await afterReread(w.db, SRC);
  assert.equal(out.cleared, 0);
  assert.equal(w.row("m3").deleted_at, null);
});

test("ACCEPTANCE: a moment the new read heard nothing in keeps its old words", async () => {
  /*
   * Replacing a sentence with an empty string would lose the only record of
   * what the moment was for. The new read heard nothing there; that is not a
   * reason to erase what the old one did.
   */
  const w = world();
  w.clip({ id: "m4", origin: "editor", score: 50, quote: "Said at the end.", a: 90_000, b: 99_000 });
  await afterReread(w.db, SRC);
  assert.equal(w.row("m4").quote, "Said at the end.");
});

test("an already-deleted moment is not touched again", async () => {
  const w = world();
  w.clip({ id: "m5", origin: "read", score: null, quote: "Gone already." });
  await afterReread(w.db, SRC);
  const first = w.row("m5").deleted_at;
  const second = await afterReread(w.db, SRC);
  assert.equal(second.cleared, 0, "a soft-deleted row was cleared twice");
  assert.equal(w.row("m5").deleted_at, first);
});

/* ── Reachable ──────────────────────────────────────────────────────────── */

test("the control exists, and names the charge before the press", () => {
  /*
   * Invariant 5 makes this cost real money. A second charge somebody did not
   * expect is worse than no button — and a capability with no way in is the
   * defect this branch has found five times.
   */
  /*
   * RENDERED, not grepped. The first version of this read the SOURCE FILE
   * for the string — so deleting `${reread}` from the returned template left
   * the constant defined, the file still matched, and the test passed about
   * a button that no longer appeared anywhere.
   */
  const html = renderSource({
    source: { id: "src1", title: "A video", filename: "a.mp4", duration_s: 60, transcript_state: "ready" } as never,
    segments: [
      { id: "s1", source_id: "src1", idx: 0, start_ms: 0, end_ms: 9000, speaker: null, text: "Words.", words: null },
    ] as never,
    cuts: [] as never,
    edits: [] as never,
    job: null as never,
  } as never);
  assert.match(html, />Read it again</, "the control is not on the page");
  assert.match(html, /name="again" value="1"/);
  assert.match(html, /charged again/);
  assert.match(html, /action="\/api\/sources\/src1\/retry"/);

  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.match(index, /String\(\(form as Record<string, unknown>\)\.again \?\? ""\) === "1"/);
  assert.match(index, /reReadRefusedBecause\(c\.env\.DB, src, user\.id, \{ confirmed \}\)/);
  assert.match(index, /await afterReread\(c\.env\.DB, src\)/);
});
