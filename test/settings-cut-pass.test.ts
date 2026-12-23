/**
 * SETTINGS AND THE CUT, GONE OVER (22 Dec 2026).
 *
 * The owner: "go through the entire UI, go through the, you know, settings,
 * all the editor, everything… upgrade it", after "all this noise everywhere".
 * Settings was seven screens with the account and a way to close it first;
 * the design's (design/canvas/Settings.dc.html, rendered) is half that, with
 * its contents in a rail beside it. What the cut's page measures is in
 * scripts/check-editor.cjs; what is pinned here is the markup and the rules
 * those measurements rest on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ONLY_YOU, renderSettings, RUNNING_FOLD, TRASH_SHOWS, trashRestSays } from "../src/ui/pages/settings.ts";
import { ACCENT } from "../src/ui/tokens.ts";

const src = (f: string): string => readFileSync(f, "utf8");
const base = { name: "Sam", email: "person@example.invalid", plan: "starter", isOwner: false, meters: [], billingReady: false, trash: [], connections: [], limit: { usd: 50, chargedUsd: 0 }, ownKey: null, prefs: { mode: "recommend", outside: "ask" }, webhook: { url: "", said: null } };
const page = (o: object = {}): string => renderSettings({ ...base, ...o } as never);
const pile = (n: number) => Array.from({ length: n }, (_, i) => ({ entity: i % 2 ? "source" : "project", entity_id: `t${i}`, label: `thing ${i}`, deleted_at: 1_766_000_000_000 - i * 1000 }));

test("Settings is in the design's order: what the month has come to first, the account and the way to close it last", () => {
  const html = page({ trash: pile(2) });
  const at = (id: string) => html.indexOf(`<h2 id="${id}"`);
  const order = ["set-plan-usage", "set-your-monthly-limit", "set-how-it-works-with-you", "set-integrations", "set-deleted", "set-account"].map(at);
  assert.ok(order.every((n) => n > 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const ids = [...html.matchAll(/<h2 id="(set-[^"]+)" class="set-part"/g)].map((m) => m[1]);
  assert.deepEqual([ids[0], ids.at(-1)], ["set-plan-usage", "set-account"]);
  assert.ok(html.indexOf("Close this account") > at("set-deleted"), "nobody opens Settings to close their account");
});

test("its contents are a rail beside it, every link to a part that is there, and a row of links where there is no room for a rail", () => {
  const html = page();
  assert.match(html, /<div class="set-wrap">\s*<nav class="set-rail" aria-label="Settings">[\s\S]*?<\/nav>\s*<div class="set-body">/);
  const rail = html.slice(html.indexOf('<nav class="set-rail"'), html.indexOf("</nav>")), links = rail.match(/href="#[^"]+"/g)!;
  assert.ok(links.length >= 5 && links.every((h) => html.includes(`<h2 id="${h.slice(7, -1)}"`)));
  assert.equal((html.match(/class="set-part"/g) ?? []).length, links.length, "and nothing on the page is left out of it");
  const css = src("src/ui/shell.ts");
  assert.ok(css.includes(".set-wrap{display:grid;grid-template-columns:150px minmax(0,1fr);") && css.includes(".set-rail{position:sticky;top:96px;display:flex;flex-direction:column;"));
  assert.match(css, /@media \(max-width: 900px\)\{\s*\.set-wrap\{display:block\}\s*\.set-rail\{position:static;flex-direction:row;flex-wrap:wrap;/);
  assert.ok(css.includes(".set-body{min-width:0}"), "a long line in a part can't push the page wide");
});

test("the deleted pile shows its newest few and keeps the rest one press away; every one of them is still on the page", () => {
  assert.equal(TRASH_SHOWS, 6);
  const many = page({ trash: pile(10) }), part = many.slice(many.indexOf('<h2 id="set-deleted"'), many.indexOf('<h2 id="set-account"'));
  const fold = part.indexOf("<details");
  assert.ok(fold > 0);
  assert.deepEqual([(part.slice(0, fold).match(/data-item-row/g) ?? []).length, (part.slice(fold).match(/data-item-row/g) ?? []).length], [6, 4]);
  assert.ok(part.includes(`>${trashRestSays(4)}</summary>`) && trashRestSays(4) === "Show the other 4");
  assert.ok(part.indexOf("thing 0") < fold && part.indexOf("thing 5") < fold && part.indexOf("thing 6") > fold, "in the order they were given");
  assert.equal((part.match(/class="trash-restore"/g) ?? []).length, 10, "and each can still be put back");
  const few = page({ trash: pile(6) }), fewPart = few.slice(few.indexOf('<h2 id="set-deleted"'), few.indexOf('<h2 id="set-account"'));
  assert.ok(!fewPart.includes("<details") && (fewPart.match(/data-item-row/g) ?? []).length === 6, "as many as it shows needs no fold");
  assert.ok(page().includes("Nothing deleted"));
});

test("what only the owner sees is said in words, not a gold badge; how the product is running is folded and what it costs is not", () => {
  const owner = page({ isOwner: true, errors: [], cost: { lines: [], total: 12, finished: 0, dayOfMonth: 22, cache: { rows: 0, hits: 0 }, wasted: { cost: 0, count: 0 } } });
  const fold = owner.indexOf(RUNNING_FOLD);
  assert.ok(fold > 0 && owner.lastIndexOf("<details", fold) > owner.indexOf('<h2 id="set-account"'), "after everything a person came for");
  assert.ok(owner.indexOf("What went wrong") > fold, "inside the fold");
  assert.ok(owner.indexOf("What it costs to run") > 0 && owner.indexOf("What it costs to run") < owner.indexOf('<h2 id="set-how-it-works-with-you"'), "the cost is where the design has it, open");
  assert.ok(!owner.includes("OWNER ONLY") && owner.split(ONLY_YOU).length - 1 >= 2);
  assert.ok(!owner.includes(ACCENT.gold), "no amber on the page");
  assert.ok(!page().includes(RUNNING_FOLD) && !page().includes(ONLY_YOU), "and somebody who isn't the owner has neither");
});

test("the cut's page: a line's words have the row, nothing is held open for a conversation that hasn't started, the player is first on a phone, and no chip is gold", () => {
  const css = src("src/ui/shell.ts"), cut = src("src/ui/pages/cut.ts"), client = src("src/ui/client.ts");
  /* A line: wraps at any width, with what you can do under the words at the right. */
  const any = css.indexOf("\n.blk{flex-wrap:wrap}\n.blk > .blk-actions:not([style*=\"position:absolute\"]){flex:1 1 100%!important;flex-wrap:wrap;row-gap:6px;justify-content:flex-end}");
  assert.ok(any > 0 && css.lastIndexOf("@media", any) < css.lastIndexOf("}\n", any), "outside any width's own rule");
  assert.match(cut, /\$\{script \? "" : short\}\s*\$\{script \? "" : judged\}\s*\$\{script \? "" : arrow\(-1, i === 0\) \+ arrow\(1, i === total - 1\)\}\s*\$\{script \? "" : picture\}/, "the one that waits for a hover is at the far end, so it leaves no hole in the row");
  /* The conversation. */
  assert.ok(css.includes(".asst-talk{justify-content:flex-end;margin-top:auto}"));
  assert.equal((css.match(/  \.asst-talk\{max-height:3[04]0px;overflow-y:auto;justify-content:flex-start\}\n(?:  \/\*[^]*?\*\/\n)?  \.asst-talk-quiet\{min-height:0\}\n\}/g) ?? []).length, 2, "where the column is an ordinary block: stacked, and in a short window; pinned, the floor stays");
  assert.equal(css.split(".asst-talk-quiet{min-height:0}").length - 1, 2);
  assert.ok(cut.includes('<div class="asst-talk${history.length || opened ? "" : " asst-talk-quiet"}"'));
  assert.ok(client.includes('if (getComputedStyle(aside).position !== "sticky") {\n      if (fitted !== "") { fitted = ""; aside.style.height = ""; }\n      return;\n    }'), "the page's script sizes the column only while it is pinned");
  /* The player. */
  const first = css.indexOf("@media (max-width: 860px){.editor-player{order:-1}}"), under = css.indexOf("@media (max-width:1320px){.editor-player{position:static;flex:1 1 100%;max-width:100%;order:3}}");
  assert.ok(under > 0 && first > under, "after the rule that drops it under the columns, so on a phone this one wins");
  /* The chips. */
  assert.ok(cut.includes('gold ? C.ink : "rgba(236,236,241,0.7)"') && !/text-transform:uppercase[^>]*>(Clean up|Shape it)</.test(cut));
  assert.ok(cut.includes(">Clean up</div>") && cut.includes(">Shape it</div>"));
});
