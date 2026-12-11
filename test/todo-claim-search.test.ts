/**
 * TO DO SAYS WHEN SCOUT CAME BACK FOR A CLAIM.
 *
 * In the person's terms: a claim with nothing behind it that Scout was sent
 * for says, on its row in To do, that he is looking, that he found nothing,
 * or that he found something to read — and when he did, the button reads
 * what he found. Before this that was only on the Argument tab, so a search
 * that came back could sit unread.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SectionRule } from "../src/film-plan.ts";
import { filmFrom } from "../src/film-store.ts";
import { READ_THEM, searchNews, todo } from "../src/film-todo.ts";
import { scriptToPlan } from "../src/film-script.ts";
import type { ClaimSearch } from "../src/claim-scout.ts";
import type { FilmTake } from "../src/film-takes.ts";
import type { Find } from "../src/film-crew.ts";
import { todoLens } from "../src/ui/pages/film-lenses.ts";

const plan = scriptToPlan({ title: "t", script: "A line that claims.\n\nAnother line that claims.\n\nA third." });
const keep = (block: number): SectionRule => ({ id: `k${block}`, on: true, kind: "picture", section: "s1", block, status: "approved", at: 9 });
const take = (i: number): FilmTake => ({ id: `t${i}`, ref: { section: "s1", i }, r2Key: "k", durMs: 1, at: 20, verdict: null, reason: null, measuredMs: null });
const n = plan.sections[0].blocks.length;
const film = filmFrom(plan, { rules: Array.from({ length: n }, (_, i) => keep(i)), takes: Array.from({ length: n }, (_, i) => take(i)) });
const find = (id: string) => ({ ledgerId: id }) as unknown as Find;
const unbacked = new Set(["s1:0", "s1:1", "s1:2"]);
const claims = (searches?: ReadonlyMap<string, ClaimSearch>) => todo(film, new Set(), unbacked, new Map(), new Set(), searches).find((g) => g.kind === "claim")!.items;

test("the film in this test has three claims with nothing behind them, and nothing else to do", () => {
  assert.equal(n, 3);
  assert.deepEqual(todo(film, new Set(), unbacked).map((g) => [g.kind, g.items.length]), [["claim", 3]]);
});

test("a claim Scout was never sent for says nothing more; one he is out for, back empty for, or back with finds for, says which", () => {
  const got = claims(new Map<string, ClaimSearch>([["s1:0", { state: "looking", finds: [] }], ["s1:1", { state: "back", finds: [] }], ["s1:2", { state: "back", finds: [find("a"), find("b")] }]]));
  assert.deepEqual(got.map((it) => [it.search, it.read]), [
    ["Scout is looking for a source.", undefined],
    ["Scout looked and found nothing that says this.", undefined],
    ["Scout found 2 things that may say this. Read them and decide.", true],
  ]);
  assert.deepEqual(claims().map((it) => [it.search, it.read]), [[undefined, undefined], [undefined, undefined], [undefined, undefined]]);
  assert.deepEqual(claims(new Map([["s1:1", { state: "back", finds: [find("a")] }]])).map((it) => it.search), [undefined, "Scout found one thing that may say this. Read it and decide.", undefined]);
});

test("while he is out again, what he found before is not offered as the answer yet", () => {
  const [it] = claims(new Map<string, ClaimSearch>([["s1:0", { state: "looking", finds: [find("a")] }]]));
  assert.equal(it.search, "Scout is looking for a source.");
  assert.equal(it.read, undefined);
});

test("a search is said only on a claim's row: a shot that needs something else first says that", () => {
  const raw = filmFrom(plan, {});
  const groups = todo(raw, new Set(), unbacked, new Map(), new Set(), new Map([["s1:0", { state: "back", finds: [find("a")] }]]));
  assert.ok(!groups.some((g) => g.kind === "claim"));
  assert.ok(groups.every((g) => g.items.every((it) => it.search === undefined && it.read === undefined)));
});

test("said once at the top, across the film: what he has to read, what he found nothing for; not what he is still out for, and not a claim since backed", () => {
  const S = (state: ClaimSearch["state"], k: number): ClaimSearch => ({ state, finds: Array.from({ length: k }, (_, i) => find(String(i))) });
  const news = (m: Array<[string, ClaimSearch]>, open = unbacked) => searchNews(open, new Map(m));
  assert.equal(news([]), null);
  assert.equal(news([["s1:0", S("looking", 0)], ["s1:1", S("looking", 2)]]), null);
  assert.deepEqual(news([["s1:0", S("back", 2)]]), { says: "Scout came back with something to read for 1 claim.", read: true });
  assert.deepEqual(news([["s1:0", S("back", 1)], ["s1:1", S("back", 3)]]), { says: "Scout came back with something to read for 2 claims.", read: true });
  assert.deepEqual(news([["s1:0", S("back", 0)]]), { says: "He looked for 1 claim and found nothing.", read: false });
  assert.deepEqual(news([["s1:0", S("back", 0)], ["s1:1", S("back", 0)]]), { says: "He looked for 2 claims and found nothing.", read: false });
  assert.deepEqual(news([["s1:0", S("back", 1)], ["s1:1", S("back", 0)], ["s1:2", S("looking", 0)]]), { says: "Scout came back with something to read for 1 claim. He looked for 1 more and found nothing.", read: true });
  /* A claim that has its source now is not news, whatever he found for it. */
  assert.equal(news([["s1:0", S("back", 2)]], new Set(["s1:1"])), null);
  /* And it does not depend on the claim's shot having its own row: a shot with a line still to record counts. */
  assert.deepEqual(news([["s9:4", S("back", 1)]], new Set(["s9:4"])), { says: "Scout came back with something to read for 1 claim.", read: true });
});

test("on the page: the line at the top goes to the Argument, and is absent with nothing to say", () => {
  const html = todoLens("p1", film, new Set(), unbacked, undefined, new Map(), new Set(), [], new Map([["s1:2", { state: "back", finds: [find("a")] }]]));
  assert.match(html, /<a data-search-news href="\/p\/p1\/film\?lens=argument"[^>]*><span data-content>Scout came back with something to read for 1 claim\.<\/span> <span[^>]*>Read them on Argument<\/span><\/a>/);
  const empty = todoLens("p1", film, new Set(), unbacked, undefined, new Map(), new Set(), [], new Map([["s1:2", { state: "back", finds: [] }]]));
  assert.match(empty, /<span data-content>He looked for 1 claim and found nothing\.<\/span> <span[^>]*>See them on Argument<\/span>/);
  assert.doesNotMatch(todoLens("p1", film, new Set(), unbacked, undefined, new Map(), new Set(), [], new Map([["s1:2", { state: "looking", finds: [] }]])), /data-search-news/);
  assert.doesNotMatch(todoLens("p1", film, new Set(), unbacked), /data-search-news/);
});

test("on the page: the sentence under the claim, and the button reads what he found", () => {
  const searches = new Map<string, ClaimSearch>([["s1:1", { state: "back", finds: [] }], ["s1:2", { state: "back", finds: [find("a"), find("b")] }]]);
  const html = todoLens("p1", film, new Set(), unbacked, undefined, new Map(), new Set(), [], searches);
  const rows = html.split('padding:9px 0;border-top').slice(1);
  assert.equal(rows.length, 3);
  assert.doesNotMatch(rows[0], /data-search/);
  assert.match(rows[0], /href="\/p\/p1\/film\/shot\?at=s1%3A0#claim"[^>]*>Back it<\/a>/);
  assert.match(rows[1], /<span data-content data-search[^>]*>Scout looked and found nothing that says this\.<\/span>/);
  assert.match(rows[1], />Back it<\/a>/);
  assert.match(rows[2], /<span data-content data-search[^>]*>Scout found 2 things that may say this\. Read them and decide\.<\/span>/);
  assert.match(rows[2], /href="\/p\/p1\/film\/shot\?at=s1%3A2#claim"[^>]*>Read them<\/a>/);
  assert.equal(READ_THEM, "Read them");
  /* Given no searches, the list is as it was. */
  assert.doesNotMatch(todoLens("p1", film, new Set(), unbacked), /data-search|Read them/);
});

test("the film page loads the searches for To do while the film checks its facts, and hands them to the list", () => {
  const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", "src", ...p), "utf8");
  assert.ok(src("index.ts").includes('searches: lens === "argument" || (lens === "todo" && now.wide.facts) ? await claimSearches(c.env.DB, project.id) : undefined,'));
  assert.ok(src("ui", "pages", "film.ts").includes("wide.facts ? maybeClaims(film, d.rules, d.notClaims, readWhys(d.claimReads ?? new Map())) : [], d.searches, wide.facts ? { unread:"));
  assert.ok(src("ui", "pages", "film-lenses.ts").includes("const groups = todo(film, busy, unbacked, fits, fresh, searches);"));
});
