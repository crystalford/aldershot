/**
 * Traced: a compilation's quote followed back to where it was first said,
 * and the credit that names the original first (src/scout-trace.ts).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeD1 } from "./helpers/fake-d1.ts";
import { sameWords, sharedRun, traceCopies, traceRun, creditId } from "../src/scout-trace.ts";
import type { LedgerRow } from "../src/scout-reduce.ts";
import { boardFor } from "../src/scout-board-data.ts";
import { renderBoard, TRACE_FOUND, TRACE_NOT_YET } from "../src/ui/pages/board.ts";

const STREAM = "okay chat listen to me I am not going to read your messages tonight because you never stop";
const CLIPPED = "I am not going to read your messages tonight because you never stop";

const row = (id: string, over: Partial<LedgerRow> = {}): LedgerRow => ({
  id,
  beatId: "b1",
  verify: "verified",
  quoteExact: STREAM,
  tStartS: 100,
  tEndS: 110,
  sourceId: `s-${id}`,
  ...over,
});

test("the same run of words: a trimmed copy matches, a shared phrase doesn't", () => {
  assert.equal(sharedRun(["a", "b", "c", "d"], ["x", "b", "c", "y"]), 2);
  assert.equal(sharedRun(["a", "b", "c"], ["c", "b", "a"]), 1, "in order and unbroken");
  assert.ok(sameWords(STREAM, CLIPPED), "a compilation cuts in late and out early");
  assert.ok(!sameWords(CLIPPED, CLIPPED.split(" ").reverse().join(" ")), "the same words in another order are another sentence");
  assert.ok(!sameWords("I don't know", "I don't know"), "under five words is a phrase people say");
  assert.ok(
    !sameWords(
      "honestly I do not know what to tell you about the weather this week it has been terrible",
      "and I do not know what to tell you about my brother who moved to Calgary last spring",
    ),
    "seven shared words out of eighteen is two people using a phrase",
  );
});

test("a compilation's quote is linked to the stream it was cut from, never the other way", () => {
  const rows = [
    row("vod", { sourceKind: "vod", publishedAt: 1_000 }),
    row("comp", { sourceKind: "compilation", quoteExact: CLIPPED, publishedAt: 5_000 }),
  ];
  assert.deepEqual(traceCopies(rows), [{ copyId: "comp", originalId: "vod" }]);

  /* Different words: nothing to trace. */
  assert.deepEqual(traceCopies([rows[0], { ...rows[1], quoteExact: "something else said entirely on another day" }]), []);
  /* The same source twice is not a copy of itself. */
  assert.deepEqual(traceCopies([rows[0], { ...rows[1], sourceId: rows[0].sourceId }]), []);
  /* Already traced: left where it was put. */
  assert.deepEqual(traceCopies([rows[0], { ...rows[1], originalOf: "elsewhere" }]), []);
});

test("where it FIRST appeared: past another copy to its original, and the original over a copy", () => {
  /* The stream's row is worded differently (linked on an earlier pass); only the compilation matches the re-upload. */
  const vod = row("vod", { sourceKind: "vod", publishedAt: 1_000, quoteExact: "a different stretch of the same stream" });
  const comp = row("comp", { sourceKind: "compilation", quoteExact: CLIPPED, publishedAt: 3_000, originalOf: "vod" });
  const reup = row("reup", { sourceKind: "reupload", quoteExact: CLIPPED, publishedAt: 9_000 });
  assert.deepEqual(traceCopies([vod, comp, reup]), [{ copyId: "reup", originalId: "vod" }], "the link lands on the stream");

  /* Two copies and no original: the re-upload is the compilation's copy, never the reverse. */
  const comp3 = row("comp3", { sourceKind: "compilation", publishedAt: 9_000 });
  const reup3 = row("reup3", { sourceKind: "reupload", publishedAt: 1_000 });
  assert.deepEqual(traceCopies([comp3, reup3]), [{ copyId: "reup3", originalId: "comp3" }]);

  /* Two matches: the one that isn't a copy, then the earliest. */
  const late = row("late", { sourceKind: "interview", publishedAt: 8_000 });
  const early = row("early", { sourceKind: "news", publishedAt: 2_000 });
  const comp2 = row("comp2", { sourceKind: "compilation", publishedAt: 9_000 });
  assert.deepEqual(traceCopies([late, comp2, early]), [{ copyId: "comp2", originalId: "early" }]);
  const otherComp = row("other", { sourceKind: "compilation", publishedAt: 500 });
  assert.deepEqual(
    traceCopies([otherComp, comp2, late]).find((l) => l.copyId === "comp2"),
    { copyId: "comp2", originalId: "late" },
    "an earlier compilation is still a compilation",
  );
});

/* ── Against the database ───────────────────────────────────────────────── */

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
const MAR_2024 = Date.UTC(2024, 2, 2);

function db() {
  const d = new DatabaseSync(":memory:");
  for (const name of [
    "v2_users",
    "sources",
    "v2_projects",
    "scout_runs",
    "scout_beats",
    "scout_searches",
    "scout_sources",
    "scout_ledger",
    "scout_missions",
    "scout_attributions",
    "scout_watch",
    "quote_pointers",
    "quote_index",
    "scout_traces",
    "plans",
    "plan_beats",
  ]) {
    d.exec(table(name));
  }
  d.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1','a@b.c',1)").run();
  d.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p1','u1','P','cut',1,1)").run();
  d.prepare("INSERT INTO scout_runs (id, project_id, trigger, status, created_at) VALUES ('r1','p1','brief','done',1)").run();
  d.prepare(
    "INSERT INTO scout_beats (id, run_id, project_id, idx, role, name, behaviour, status) VALUES ('r1:B1','r1','p1',0,'subject','Chat','Won\u2019t read chat','met')",
  ).run();
  const source = (id: string, kind: string, channel: string, title: string, at: number) =>
    d
      .prepare(
        "INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, kind, published_at, transcript, fetched_at) " +
          "VALUES (?, 'r1', 'youtube', ?, ?, ?, ?, ?, ?, 'native', 1)",
      )
      .run(id, id, `https://www.youtube.com/watch?v=${id}`, title, channel, kind, at);
  source("sc", "compilation", "Clipper", "Best of the chat meltdowns", MAR_2024);
  source("sv", "vod", "Streamer", "Friday night stream", JAN_2024);
  return d;
}

const ledger = (d: DatabaseSync, id: string, sourceId: string, quote: string, t: number, verify = "verified") =>
  d
    .prepare(
      "INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, created_at) " +
        "VALUES (?, 'r1', 'r1:B1', 'subject', ?, ?, ?, '[]', ?, ?, ?, ?)",
    )
    .run(id, sourceId, quote, quote.toLowerCase(), t, t + 8, verify, t);

const api = (d: DatabaseSync) => fakeD1(d) as unknown as D1Database;
const credit = (d: DatabaseSync, id: string) =>
  d.prepare("SELECT * FROM scout_attributions WHERE id = ?").get(creditId(id)) as Record<string, unknown> | undefined;

test("every verified moment gets its credit at verify time, and a traced copy's names the original first", async () => {
  const d = db();
  ledger(d, "Lc", "sc", CLIPPED, 42);
  ledger(d, "Lx", "sc", "a quote the verifier could not find anywhere in it", 90, "rejected");

  /* Round one: only the compilation is verified. Its credit is its own, and the board says it isn't traced. */
  assert.deepEqual(await traceRun(api(d), "r1"), { traced: 0, credits: 1 });
  assert.equal(credit(d, "Lc")?.credit_text, "Source: Clipper · youtube · Mar 2024");
  assert.equal(credit(d, "Lx"), undefined, "nothing is written for a quote nobody verified");
  let board = await boardFor(api(d), "p1");
  assert.deepEqual(board.beats[0].rows.find((r) => r.ledgerId === "Lc")?.trace, { found: false, copyKind: "compilation" });
  /* Drawn: the gold TRACE chip, and what is missing said beside it. */
  let html = renderBoard(board);
  assert.match(html, /data-trace[\s\S]*?>A copy</);
  assert.ok(html.includes(TRACE_NOT_YET.compilation), "says the original hasn't been found");
  assert.doesNotMatch(html, /Open the original/);

  /* A person takes that credit off. */
  d.prepare("UPDATE scout_attributions SET removed = 1 WHERE id = ?").run(creditId("Lc"));

  /* Round two finds the stream. The copy is linked, its credit becomes the chain, and the removal stands. */
  ledger(d, "Lv", "sv", STREAM, 3600);
  assert.deepEqual(await traceRun(api(d), "r1"), { traced: 1, credits: 1 });
  assert.equal((d.prepare("SELECT original_of FROM scout_ledger WHERE id = 'Lc'").get() as { original_of: string }).original_of, "Lv");
  const chained = credit(d, "Lc")!;
  assert.equal(chained.credit_text, "Source: Streamer · youtube · Jan 2024 · via Clipper");
  assert.equal(chained.chain_parent, creditId("Lv"));
  assert.match(String(chained.url), /v=sv/, "find out for yourself lands on the original");
  assert.equal(chained.removed, 1, "a credit a person took off stays off");
  assert.equal(credit(d, "Lv")?.credit_text, "Source: Streamer · youtube · Jan 2024");

  /* Run again: nothing new, nothing rewritten. */
  assert.deepEqual(await traceRun(api(d), "r1"), { traced: 0, credits: 0 });

  /* The board: where it was first said, the original's link at its own time, and the chain as the credit. */
  board = await boardFor(api(d), "p1");
  const copy = board.beats[0].rows.find((r) => r.ledgerId === "Lc")!;
  assert.equal(copy.credit, "Source: Streamer · youtube · Jan 2024 · via Clipper");
  assert.deepEqual(copy.trace, {
    found: true,
    sourceName: "Friday night stream",
    url: "https://www.youtube.com/watch?v=sv&t=3600s",
    tS: 3600,
  });
  assert.equal(board.beats[0].rows.find((r) => r.ledgerId === "Lv")?.trace, undefined, "an original has nothing to trace");
  /* The Dossier, off the same rows: who else carried the stream's words, and when each was said. */
  assert.deepEqual(board.beats[0].rows.find((r) => r.ledgerId === "Lv")?.quotedBy, ["Best of the chat meltdowns"]);
  assert.deepEqual(board.dossier?.when.map((g) => [g.label, g.items.map((i) => i.ledgerId)]), [["January 2024", ["Lv"]], ["March 2024", ["Lc"]]]);
  assert.deepEqual(board.dossier?.cover.beats.map((b) => b.cells), [[2]]);
  html = renderBoard(board);
  assert.ok(html.includes(`${TRACE_FOUND} “Friday night stream”.`));
  assert.match(html, /<a href="https:\/\/www\.youtube\.com\/watch\?v=sv&amp;t=3600s"[^>]*>Open the original at 1:00:00</);
  assert.doesNotMatch(html, /data-trace[^>]*>[^<]*<span[^>]*>A copy</, "traced, the chip is gone");
  assert.equal((html.match(/data-trace/g) ?? []).length, 1, "only the copy carries a trace line");
});
