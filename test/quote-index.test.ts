/**
 * The shared index (src/quote-index.ts): a copy found by anyone traced to
 * where its words were first said, from pointers that say nothing about
 * who filed them.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { shingles, stretchesNeeded } from "../src/quote-index.ts";
import { traceRun, creditId } from "../src/scout-trace.ts";
import { boardFor } from "../src/scout-board-data.ts";
import { renderBoard, TRACE_FOUND } from "../src/ui/pages/board.ts";

const STREAM = "okay chat listen to me I am not going to read your messages tonight because you never stop";
const CLIPPED = "I am not going to read your messages tonight because you never stop";

test("five-word stretches, each once, and how many a trimmed copy must share", async () => {
  assert.equal((await shingles("one two three four")).length, 0, "under five words has no stretch");
  assert.equal((await shingles("one two three four five six")).length, 2);
  assert.equal((await shingles("a b c d e a b c d e")).length, 5, "a repeated stretch is one");
  assert.match((await shingles(CLIPPED))[0], /^[0-9a-f]{16}$/);
  /* An unbroken run of n words is n − 4 stretches: six tenths of thirteen words is eight, four stretches. */
  assert.equal(stretchesNeeded(13, 19), 4);
  assert.equal(stretchesNeeded(5, 40), 1);
});

const SCHEMA = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../migrations/schema.sql"), "utf8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);
const table = (name: string) => {
  const ddl = SCHEMA.split(";").find((s) => new RegExp(`create table if not exists ${name}\\b`, "i").test(s));
  assert.ok(ddl, `migrations/schema.sql has no ${name}`);
  return ddl + ";";
};
const JAN_2024 = Date.UTC(2024, 0, 15);

/* Two people, two projects, two runs: what one verified traces the other's copy. */
function db() {
  const d = new DatabaseSync(":memory:");
  for (const name of [
    "v2_users", "sources", "v2_projects", "scout_runs", "scout_beats", "scout_searches", "scout_sources",
    "scout_ledger", "scout_missions", "scout_attributions", "scout_watch", "plans", "plan_beats",
    "quote_pointers", "quote_index", "scout_traces",
  ]) d.exec(table(name));
  for (const [u, p, r] of [["u1", "p1", "r1"], ["u2", "p2", "r2"]]) {
    d.prepare("INSERT INTO v2_users (id, email, created_at) VALUES (?, ?, 1)").run(u, `${u}@x.y`);
    d.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES (?, ?, 'P', 'cut', 1, 1)").run(p, u);
    d.prepare("INSERT INTO scout_runs (id, project_id, trigger, status, created_at) VALUES (?, ?, 'brief', 'done', 1)").run(r, p);
    d.prepare(
      "INSERT INTO scout_beats (id, run_id, project_id, idx, role, name, behaviour, status) VALUES (?, ?, ?, 0, 'subject', 'Chat', 'x', 'met')",
    ).run(`${r}:B1`, r, p);
  }
  return d;
}
const source = (d: DatabaseSync, id: string, run: string, o: { kind: string; channel: string; title: string; ext?: string; transcript?: string; at?: number }) =>
  d
    .prepare(
      "INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, kind, published_at, transcript, fetched_at) " +
        "VALUES (?, ?, 'youtube', ?, ?, ?, ?, ?, ?, ?, 1)",
    )
    .run(id, run, o.ext ?? id, `https://www.youtube.com/watch?v=${o.ext ?? id}`, o.title, o.channel, o.kind, o.at ?? JAN_2024, o.transcript ?? "native");
const ledger = (d: DatabaseSync, id: string, run: string, sourceId: string, quote: string, t: number) =>
  d
    .prepare(
      "INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, created_at) " +
        "VALUES (?, ?, ?, 'subject', ?, ?, ?, '[]', ?, ?, 'verified', ?)",
    )
    .run(id, run, `${run}:B1`, sourceId, quote, quote.toLowerCase(), t, t + 8, t);
const api = (d: DatabaseSync) => fakeD1(d) as unknown as D1Database;

test("one person's verified stream traces another person's compilation, and the index holds nothing about either", async () => {
  const d = db();
  source(d, "sv", "r1", { kind: "vod", channel: "Streamer", title: "Friday night stream" });
  ledger(d, "L1", "r1", "sv", STREAM, 3600);
  await traceRun(api(d), "r1");

  /* What was filed: a pointer and stretches. No user, project, run, beat or ledger column exists to fill. */
  const cols = (t: string) => (d.prepare(`PRAGMA table_info(${t})`).all() as Array<{ name: string }>).map((c) => c.name);
  for (const t of ["quote_pointers", "quote_index"]) {
    assert.deepEqual(cols(t).filter((c) => /user|project|run|beat|ledger|brief/.test(c)), [], `${t} says nothing about who`);
  }
  assert.equal((d.prepare("SELECT COUNT(*) AS n FROM quote_pointers").get() as { n: number }).n, 1);
  assert.ok(!JSON.stringify(d.prepare("SELECT * FROM quote_index").all()).includes("listen"), "the words are hashed");

  /* The second person's run finds only the compilation. */
  source(d, "sc", "r2", { kind: "compilation", channel: "Clipper", title: "Best of" });
  ledger(d, "L2", "r2", "sc", CLIPPED, 42);
  assert.deepEqual(await traceRun(api(d), "r2"), { traced: 1, credits: 1 });
  assert.equal(
    (d.prepare("SELECT credit_text FROM scout_attributions WHERE id = ?").get(creditId("L2")) as { credit_text: string }).credit_text,
    "Source: Streamer · youtube · Jan 2024 · via Clipper",
  );
  assert.equal((d.prepare("SELECT original_of FROM scout_ledger WHERE id = 'L2'").get() as { original_of: string | null }).original_of, null, "never linked to another person's row");

  const board = await boardFor(api(d), "p2");
  const row = board.beats[0].rows[0];
  assert.deepEqual(row.trace, {
    found: true,
    sourceName: "Friday night stream",
    credit: "Source: Streamer · youtube · Jan 2024",
    url: "https://www.youtube.com/watch?v=sv&t=3600s",
    tS: 3600,
  });
  assert.equal(row.credit, "Source: Streamer · youtube · Jan 2024 · via Clipper");
  assert.ok(renderBoard(board).includes(`${TRACE_FOUND} Friday night stream`));

  /* Again: already traced, nothing new. */
  assert.deepEqual(await traceRun(api(d), "r2"), { traced: 0, credits: 0 });
});

test("what is never filed, and what is never a match", async () => {
  const d = db();
  /* A person's own recording, a compilation, and a quote too short to have a stretch. */
  source(d, "own", "r1", { kind: "vod", channel: "Me", title: "My capture", transcript: "yours" });
  ledger(d, "L1", "r1", "own", STREAM, 10);
  source(d, "comp", "r1", { kind: "compilation", channel: "Clipper", title: "Best of" });
  ledger(d, "L2", "r1", "comp", "a different set of words about something else entirely here", 20);
  source(d, "vod", "r1", { kind: "vod", channel: "Streamer", title: "Stream" });
  ledger(d, "L3", "r1", "vod", "short one", 30);
  await traceRun(api(d), "r1");
  assert.equal((d.prepare("SELECT COUNT(*) AS n FROM quote_pointers").get() as { n: number }).n, 0);

  /* A pointer to the copy's own video is not where its words were first said. */
  source(d, "sv", "r1", { kind: "vod", channel: "Streamer", title: "Stream", ext: "same" });
  ledger(d, "L4", "r1", "sv", STREAM, 3600);
  await traceRun(api(d), "r1");
  source(d, "sc", "r2", { kind: "reupload", channel: "Reuploader", title: "Re-up", ext: "same" });
  ledger(d, "L5", "r2", "sc", CLIPPED, 3600);
  assert.equal((await traceRun(api(d), "r2")).traced, 0);

  /* Too little shared: five words in common between two long quotes is a phrase. */
  source(d, "sc2", "r2", { kind: "compilation", channel: "Clipper", title: "Best of" });
  ledger(d, "L6", "r2", "sc2", "she said I am not going to read anything at all from the people who write to her every single day", 50);
  assert.equal((await traceRun(api(d), "r2")).traced, 0);
  assert.equal((d.prepare("SELECT COUNT(*) AS n FROM scout_traces").get() as { n: number }).n, 0);
});
