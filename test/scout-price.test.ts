/**
 * SCOUT'S PRICE IS ON THE BUTTON BEFORE THE PRESS.
 *
 * Doc 18, §1: a run has a max spend, "default $1.50, shown before Run".
 * In the person's terms: every control that sends Scout says the most that
 * run may spend, and the figure is the one the runner is held to.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_BUDGET, SCOUT_CEILING, SCOUT_STOPS } from "../src/scout-stop.ts";
import { SEND_SCOUT, SEND_SCOUT_AGAIN } from "../src/claim-scout.ts";
import { TAKE_AND_SEND } from "../src/revise-store.ts";
import { renderCut, type CutData } from "../src/ui/pages/cut.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", "src", ...p), "utf8");

test("the ceiling is the budget's own figure, as dollars and cents", () => {
  assert.equal(DEFAULT_BUDGET.maxSpendUsd, 1.5);
  assert.equal(SCOUT_CEILING, "$1.50");
  /* Read from the budget, not typed beside it: a changed budget changes every button. */
  assert.match(src("scout-stop.ts"), /export const SCOUT_CEILING = `\$\$\{DEFAULT_BUDGET\.maxSpendUsd\.toFixed\(2\)\}`;/);
  assert.equal(SCOUT_STOPS, "A run stops at $1.50, 4 rounds or 40 sources, whichever comes first, and says which.");
  assert.match(src("scout-stop.ts"), /\$\{DEFAULT_BUDGET\.maxRounds\} rounds or \$\{DEFAULT_BUDGET\.maxSources\} sources/);
});

test("each button's words carry it", () => {
  assert.equal(SEND_SCOUT, "Send Scout · up to $1.50");
  assert.equal(SEND_SCOUT_AGAIN, "Send Scout again · up to $1.50");
  assert.equal(TAKE_AND_SEND, "Take this claim and send Scout again · up to $1.50");
});

const base = { projectId: "p1", title: "t", sourceId: null, sourceTitle: null, sourceKey: null, posterKey: null, cuts: [], runtimeMs: 359000, keptCount: 0, plan: "", windowSize: 120, cleanups: { fillers: { found: 0, savedMs: 0 }, pauses: { found: 0, savedMs: 0 } }, beats: [], job: null, addable: [], blockRule: {}, cutLine: "", rules: [], moments: [], passes: [], blocks: [{ id: "s:0", origin: "footage", start_ms: 0, end_ms: 4000, struck: false, text: "a line", words: [], score: null, why: null }] } as unknown as CutData;

test("the cut's Send Scout says the most the run may spend, and its row explains the three limits", () => {
  const html = renderCut(base);
  assert.match(html, /<form method="post" action="\/api\/projects\/p1\/scout\/runs"[^>]*><button type="submit"[^>]*>Send Scout · up to \$1\.50<\/button><\/form>/);
  assert.match(html, /<section title="[^"]*A run stops at \$1\.50, 4 rounds or 40 sources, whichever comes first, and says which\."/);
});

test("no page starts a run from a button that doesn't say it", () => {
  const dir = join(import.meta.dirname, "..", "src", "ui", "pages");
  let forms = 0;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
    const text = readFileSync(join(dir, f), "utf8");
    /* A bare "Send Scout" as a button's whole text is a press with no price. */
    assert.doesNotMatch(text, />Send Scout( again)?<\/button>/, f);
    /* As far as the form's own button: the cut's form can hold a box for the sentence before it (a cut of one video has none of its own). */
    for (const hit of text.matchAll(/scout\/runs"[\s\S]{0,1400}?<\/button>/g)) {
      forms++;
      assert.match(hit[0], /\$\{esc\(SEND_SCOUT(_AGAIN)?\)\}<\/button>$/, f);
    }
  }
  assert.ok(forms >= 1, `found ${forms}`);
});

test("taking a proposed claim: the server sends the button's words and the client uses them", () => {
  assert.match(src("index.ts"), /revision: \{\n\s+id: proposalId,\n[^\n]*\n\s+take: TAKE_AND_SEND,/);
  const client = src("ui", "client.ts");
  assert.ok(client.includes("go.textContent = body.revision.take;"));
  /* And the client has no copy of its own to fall behind the budget. */
  assert.doesNotMatch(client, /send Scout again"/);
});
