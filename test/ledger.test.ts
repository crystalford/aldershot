/**
 * THE CUT'S LEDGER (src/ledger.ts): every moment in or out, and the rule
 * that decided, in the canvas's words.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cutLedger, reasonOf } from "../src/ledger.ts";
import type { Rule } from "../src/rules.ts";

const RULES: Rule[] = [
  { id: "a", kind: "keep", on: true, text: "Keep every time he says the number." },
  { id: "h1", kind: "keep", on: true, hand: true, cid: 7 },
  { id: "b", kind: "drop", on: false, text: "No politics." },
  { id: "h2", kind: "drop", on: true, hand: true, cid: 9 },
  { id: "c", kind: "cap", on: true, text: "Keep it under six minutes." },
  { id: "d", kind: "drop", on: true, text: "Nothing from the Q&A" },
];
const m = (o: Partial<Parameters<typeof reasonOf>[0]>) => ({ in: false, byId: null, dropId: null, ...o });

test("a moment that is in says which rule keeps it, numbered as the pane numbers rules", () => {
  assert.equal(reasonOf(m({ in: true, byId: "a" }), RULES), "rule 1 keeps it (“Keep every time he says the number”)");
  /* Hand decisions aren't rules and take no number: "d" is the fourth rule in the pane, though sixth in the list. */
  assert.equal(reasonOf(m({ dropId: "d" }), RULES), "rule 4 cuts it (“Nothing from the Q&A”)");
  assert.equal(reasonOf(m({ in: true, byId: "h1" }), RULES), "you put it back by hand");
  assert.equal(reasonOf(m({ in: true }), RULES), "kept");
});

test("a moment that is out says what took it out", () => {
  assert.equal(reasonOf(m({ dropId: "h2" }), RULES), "you cut it by hand");
  assert.equal(reasonOf(m({ dropId: "c" }), RULES), "rule 3 — it didn’t fit the length; the longest quieter moments go first");
  assert.equal(reasonOf(m({}), RULES), "no rule keeps it");
  /* A rule that is no longer in the set decides nothing that can be named. */
  assert.equal(reasonOf(m({ dropId: "gone" }), RULES), "no rule keeps it");
});

test("a moment two rules disagree about names both, and which won", () => {
  assert.equal(reasonOf(m({ dropId: "d", contest: { k: "a", d: "d" } }), RULES), "rule 1 keeps it and rule 4 cuts it — the later rule wins");
  /* A contest that was about another rule isn't this drop's reason. */
  assert.equal(reasonOf(m({ dropId: "d", contest: { k: "a", d: "b" } }), RULES), "rule 4 cuts it (“Nothing from the Q&A”)");
  /* Kept by hand and cut by a rule: the hand has no number to name. */
  assert.equal(reasonOf(m({ dropId: "d", contest: { k: "h1", d: "d" } }), RULES), "rule 4 cuts it (“Nothing from the Q&A”)");
});

test("the ledger lists the rules, then what is in, then what is out", () => {
  const md = cutLedger("The number", RULES, [
    { ...m({ in: true, byId: "a" }), where: "Tuesday 12:04", text: "It was\nforty  thousand." },
    { ...m({ dropId: "d" }), where: "Tuesday 51:30", text: "Any questions?" },
    { ...m({}), where: "Friday 0:09", text: "Is this on?" },
  ]);
  assert.equal(
    md,
    [
      "# The cut ledger — The number",
      "",
      "The cut is made from these rules:",
      "",
      "- 1. Keep every time he says the number.",
      "- 2. No politics. (off)",
      "- 3. Keep it under six minutes.",
      "- 4. Nothing from the Q&A",
      "",
      "## In",
      "",
      "- Tuesday 12:04 — “It was forty thousand.” — rule 1 keeps it (“Keep every time he says the number”)",
      "",
      "## Out",
      "",
      "- Tuesday 51:30 — “Any questions?” — rule 4 cuts it (“Nothing from the Q&A”)",
      "- Friday 0:09 — “Is this on?” — no rule keeps it",
      "",
    ].join("\n"),
  );
});

test("a ledger with nothing in a part says so, and a cut with no rules says that", () => {
  const none = cutLedger("Struck by hand", [], []);
  assert.match(none, /This cut has no rules: its lines were struck by hand\./);
  assert.match(none, /## In\n\nNothing is in\.\n/);
  assert.match(none, /## Out\n\nNothing was left out\.\n/);
  assert.doesNotMatch(none, /made from these rules/);
});

test("the export panel links the ledger, and the route judges with the rules the Footage lens uses", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = join(import.meta.dirname, "..", "src");
  assert.match(readFileSync(join(root, "ui/pages/export.ts"), "utf8"), /href="\/api\/projects\/\$\{esc\(projectId\)\}\/ledger"/);
  const index = readFileSync(join(root, "index.ts"), "utf8");
  const route = index.slice(index.indexOf('app.get("/api/projects/:id/ledger"'), index.indexOf('app.get("/api/projects/:id/manifest"'));
  assert.match(route, /getProject\(c\.env\.DB, c\.req\.param\("id"\), user\.id\)/, "the ledger is read without checking whose cut it is");
  assert.match(route, /inScope\(await listMoments\(c\.env\.DB, user\.id, CANDIDATE_POOL\), scopeOf\(project\)\)/);
  assert.match(route, /compute\(rules, \{ set: toFootageSet\(pool, await copyTagger\(c\.env\.DB, user\.id, pool\)\) \}\)/);
});
