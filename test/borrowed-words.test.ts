/**
 * READING A VIDEO THE ARCHIVE HAS ALREADY TRANSCRIBED.
 *
 * Neolog's `transcript_words` is a word table already, so a source imported
 * from it can be read for nothing — no audio extraction, no transcription,
 * no footage-hour meter. src/neolog.ts refused those words outright because
 * the archive runs a workflow scanning for hallucinated text and a receipt
 * pointing at a word never said is worse than no receipt.
 *
 * What changed is not the trust. It is that "Read it again" now exists, so
 * taking them is no longer a one-way door: somebody can read what it heard,
 * decide it is wrong, and replace it with ours. `words_from` records which
 * it was, because invariant 4 is that every claim keeps its receipt and a
 * receipt should be able to say whose words it quotes.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ingest = readFileSync(join(import.meta.dirname, "..", "src", "ingest.ts"), "utf8");
const clean = ingest
  .replace(/\/\*[\s\S]*?\*\//g, " ")
  .split("\n")
  .filter((l) => !/^\s*\/\//.test(l))
  .join("\n");

test("ACCEPTANCE: borrowed words are never charged for", () => {
  /*
   * The one that touches real money. Nothing was transcribed, so nothing is
   * billed — but the read is still metered, because the usage ledger is how
   * the owner's own consumption says what a plan should cost (src/plans.ts
   * meters the owner for exactly that reason).
   */
  assert.match(clean, /source_minutes: borrowed\.length \? 0 : result\.duration \/ 60,/);
  assert.match(clean, /await meter\(env\.DB, \{/, "the read must still be recorded");
});

test("ACCEPTANCE: the cap cannot refuse a read that costs nothing", () => {
  /*
   * Checked before the cap on purpose. Refusing a free read because the
   * month's minutes are spent would be refusing the wrong thing — and it is
   * exactly what would happen to somebody importing an archive at the end of
   * a busy month.
   */
  assert.match(clean, /const cap = borrowed\.length\s*\n?\s*\? \{ ok: true as const \}\s*\n?\s*: await checkCap\(/);
  assert.ok(
    clean.indexOf("const borrowed = await archiveWordsFor") < clean.indexOf("const cap = borrowed.length"),
    "the archive is consulted after the cap, so a free read can still be refused",
  );
});

test("ACCEPTANCE: nothing is transcribed when the words are already there", () => {
  assert.match(clean, /const result = borrowed\.length\s*\n?\s*\?/);
  assert.match(clean, /: await transcribeObject\(/, "the ordinary path must still exist");
});

test("ACCEPTANCE: a re-read clears the borrowed mark", () => {
  /*
   * Set on EVERY read, not only a borrowed one. Without the null branch a
   * source that had once borrowed words would claim them for ever, and
   * "Read it again" — the control that makes borrowing safe — would leave
   * the receipt saying somebody else's name over our own transcript.
   */
  assert.match(clean, /transcript_state=.ready., words_from=\? WHERE id=\?/);
  assert.match(clean, /borrowed\.length \? "neolog" : null/);
});

test("the archive is only consulted for a source that came from one", () => {
  const conns = readFileSync(join(import.meta.dirname, "..", "src", "connections.ts"), "utf8");
  assert.match(conns, /if \(!src\.foreign_id \|\| !archiveBound\(env\)\) return \[\];/);
});

test("an archive that cannot be read is not an error", () => {
  /*
   * Another schema, no such table, no permission. The footage is read the
   * ordinary way — which is the behaviour this replaces rather than adds to,
   * so falling back to it is always correct.
   */
  const conns = readFileSync(join(import.meta.dirname, "..", "src", "connections.ts"), "utf8");
  const fn = conns.slice(conns.indexOf("export async function archiveWordsFor"));
  assert.match(fn.slice(0, fn.indexOf("\n}")), /catch \{[\s\S]*?return \[\];/);
});

test("the words are ordered by the archive's own index, in the query too", () => {
  /* segmentsFromWords sorts defensively, but a query that asks for them in
     order is one fewer thing depending on a defensive sort. */
  const conns = readFileSync(join(import.meta.dirname, "..", "src", "connections.ts"), "utf8");
  assert.match(conns, /FROM transcript_words WHERE vlog_id = \? ORDER BY word_index/);
});
