/**
 * SETTINGS AND THE CUT, GONE OVER (22 Dec 2026).
 *
 * The owner: "go through the entire UI, go through the, you know, settings,
 * all the editor, everything… upgrade it", after "all this noise everywhere".
 * Settings was seven screens with the account and a way to close it first;
 * the design's (design/canvas/Settings.dc.html, rendered) is half that, with
 * its contents in a rail beside it; since 30 Dec it is five rows. What the cut's page measures is in
 * scripts/check-editor.cjs; what is pinned here is the markup and the rules
 * those measurements rest on.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ONLY_YOU, renderSettings, renderSite, ROOMS, TRASH_SHOWS, trashRestSays } from "../src/ui/pages/settings.ts";
import { ACCENT, C } from "../src/ui/tokens.ts";

const src = (f: string): string => readFileSync(f, "utf8");
const base = { name: "Sam", email: "person@example.invalid", plan: "starter", isOwner: false, meters: [], billingReady: false, trash: [], connections: [], limit: { usd: 50, chargedUsd: 0 }, ownKey: null, prefs: { mode: "recommend", outside: "ask" }, webhook: { url: "", said: null } };
const page = (o: object = {}): string => renderSettings({ ...base, ...o } as never);
const pile = (n: number) => Array.from({ length: n }, (_, i) => ({ entity: i % 2 ? "source" : "project", entity_id: `t${i}`, label: `thing ${i}`, deleted_at: 1_766_000_000_000 - i * 1000 }));

const rooms = (html: string): string[] => [...html.matchAll(/<details class="set-room" id="set-([a-z]+)"/g)].map((m) => m[1]);
const roomOf = (html: string, id: string): string => { const at = html.indexOf(`id="set-${id}"`), next = html.indexOf('<details class="set-room"', at); assert.ok(at > 0, id); return html.slice(at, next < 0 ? undefined : next); };

test("Settings is five rows (decision 195), each saying how it stands before it is opened, the first one open and the account near the end", () => {
  const html = page({ trash: pile(2), agent: { key: null, removed: false } });
  assert.deepEqual(rooms(html), ["balance", "storage", "connections", "you", "developers"]);
  assert.deepEqual(rooms(html), Object.keys(ROOMS));
  assert.equal((html.match(/class="set-room" id="[^"]+" open>/g) ?? []).length, 1, "one open");
  assert.ok(html.includes('id="set-balance" open>'));
  for (const id of rooms(html)) assert.match(roomOf(html, id), /<span data-content class="set-room-state">[^<]+<\/span>/, id);
  assert.ok(roomOf(html, "storage").includes("2 deleted") && roomOf(html, "connections").includes("Claude off"));
  assert.ok(roomOf(html, "you").includes("Close this account"), "nobody opens Settings to close their account");
});

test("a link to a part of Settings still finds it, and opens the rows it is in", () => {
  const html = page({ agent: { key: null, removed: false }, pixabay: { key: null, said: null } });
  for (const id of ["claude-key", "storage", "integrations", "agents"]) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /for \(let e = at; e; e = e\.parentElement\) if \(e\.tagName === "DETAILS"\) e\.open = true;/);
  assert.match(html, /addEventListener\("hashchange", show\); show\(\);/);
});

test("the deleted pile shows its newest few and keeps the rest one press away; every one of them is still on the page", () => {
  assert.equal(TRASH_SHOWS, 6);
  const pileOf = (n: number): string => { const r = roomOf(page({ trash: pile(n) }), "storage"); return r.slice(r.indexOf(">Deleted</span>")); };
  const part = pileOf(10), fold = part.indexOf("<details");
  assert.ok(fold > 0);
  assert.deepEqual([(part.slice(0, fold).match(/data-item-row/g) ?? []).length, (part.slice(fold).match(/data-item-row/g) ?? []).length], [6, 4]);
  assert.ok(part.includes(`>${trashRestSays(4)}</summary>`) && trashRestSays(4) === "Show the other 4");
  assert.ok(part.indexOf("thing 0") < fold && part.indexOf("thing 5") < fold && part.indexOf("thing 6") > fold, "in the order they were given");
  assert.equal((part.match(/class="trash-restore"/g) ?? []).length, 10, "and each can still be put back");
  assert.ok(!pileOf(6).includes("<details") && (pileOf(6).match(/data-item-row/g) ?? []).length === 6, "as many as it shows needs no fold");
  assert.ok(page().includes("Nothing deleted"));
});

test("what the site costs and whether it is working are on a page of their own, for the owner and nobody else", () => {
  const cost = { lines: [], total: 12, finished: 0, dayOfMonth: 22, cache: { rows: 0, hits: 0 }, wasted: { cost: 0, count: 0 } };
  const owner = page({ isOwner: true, errors: [], cost }), site = renderSite({ errors: [], cost } as never);
  assert.ok(owner.includes('href="/settings/site"') && !owner.includes("What it costs to run") && !owner.includes("What went wrong"));
  assert.ok(site.includes("What it costs to run") && site.includes("What went wrong") && site.includes(ONLY_YOU));
  assert.ok(!owner.includes(ACCENT.gold) && !site.includes(ACCENT.gold), "no amber on either");
  assert.ok(!page().includes("/settings/site") && !page().includes(ONLY_YOU), "and somebody who isn't the owner has no way to it");
  const index = src("src/index.ts"), at = index.indexOf('app.get("/settings/site"');
  assert.ok(at > 0 && index.slice(at, at + 220).includes("if (!user.is_owner) return c.notFound();"), "nor an answer from it");
});

test("small grey words can be read: every grey the pages write with is at least 4.5 to 1 on a card", () => {
  const lum = (v: number[]): number => { const [r, g, b] = v.map((c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const card = [24, 24, 28];
  for (const [name, css] of Object.entries({ ink70: C.ink70, ink45: C.ink45, ink32: C.ink32 })) {
    const [r, g, b, a] = css.match(/[\d.]+/g)!.map(Number), on = [r, g, b].map((c, i) => c * a + card[i] * (1 - a));
    assert.ok((lum(on) + 0.05) / (lum(card) + 0.05) >= 4.5, `${name} is ${((lum(on) + 0.05) / (lum(card) + 0.05)).toFixed(2)}`);
  }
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
