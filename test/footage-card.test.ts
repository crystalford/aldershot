/**
 * What a video's card says, and which tabs exist.
 *
 * Footage is the page whose whole subject is "everything you have", and a
 * card said its title and the date — less than Clipping's little picker
 * strip, which has always said "11 clips found". Neither the clips a video
 * yielded nor the edits being made from it appeared anywhere on the surface
 * built to show you your library.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { filmFootage } from "../src/film-footage.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { FOOT, FOOT_SHOWS, footAll, renderFootageFull, type SourceRow } from "../src/ui/pages/footage.ts";

const source = (over: Partial<SourceRow> = {}): SourceRow => ({
  id: "s1",
  title: "Kino Casino #372",
  filename: "kino.mp4",
  duration_s: 2880,
  transcript_state: "ready",
  poster_r2_key: "poster.jpg",
  created_at: Date.UTC(2026, 8, 6),
  clip_count: 11,
  edit_count: 2,
  ...over,
});

const videos = (over: Partial<SourceRow> = {}) =>
  renderFootageFull({
    tab: "sources",
    sources: [source(over)],
    moments: [],
    momentCount: 0,
    threads: [],
    documentCount: 0,
    mode: "exact",
    q: "",
    meaningUnavailable: false,
    canMean: false,
    thread: null,
    sort: "newest",
    exports: [],
    exportCount: 0,
    edits: [],
    editsCount: 0,
  });

test("a card says what has come out of the video and what is being made from it", () => {
  const html = videos();
  assert.match(html, /11 clips/);
  assert.match(html, /2 edits/);
});

test("one of each is not pluralised", () => {
  const html = videos({ clip_count: 1, edit_count: 1 });
  assert.match(html, /1 clip · 1 edit/);
});

test("a zero is not a verdict on the video", () => {
  /* "0 clips" on a video nobody has scanned reads as the model finding
     nothing in it, rather than as nobody having looked. */
  const html = videos({ clip_count: 0, edit_count: 0 });
  assert.doesNotMatch(html, /0 clip/);
  assert.doesNotMatch(html, /0 edit/);
  assert.match(html, /6 Sept/);
});

const all = (o: object = {}) => renderFootageFull({ tab: "all", sources: [], films: [], moments: [], momentCount: 0, threads: [], documents: [], documentCount: 0, mode: "exact", q: "", meaningUnavailable: false, canMean: false, thread: null, exports: [], exportCount: 0, edits: [], editsCount: 6, ...o } as never);
const inFilm = (n: number) => ({ key: `u/u1/f${n}.mp4`, mime: "video/mp4", fromS: 0, note: n ? `Clip <${n}>` : "", credit: null, projectId: "p1", film: "The moon child", at: `s2:${n}` });

test("Footage opens on what is there: a section for each kind there is some of, no tabs, and never a nought (decision 88)", () => {
  const html = all({ films: Array.from({ length: 10 }, (_, i) => inFilm(i)) });
  assert.deepEqual([...html.matchAll(/data-kind="(\w+)"/g)].map((m) => m[1]), ["films"]);
  assert.ok(html.includes(">In your films</h2>") && html.includes('href="/p/p1/film/shot?at=s2%3A1"') && html.includes("Clip &lt;1&gt;") && html.includes("The moon child"));
  assert.equal(html.split("<video ").length - 1, FOOT_SHOWS);
  assert.ok(html.includes(`<a data-content href="/footage?tab=films"`) && html.includes(footAll(10)));
  assert.ok(!html.includes("tab-strip") && !/· 0|>0</.test(html) && !html.includes("tab=find") && !html.includes(FOOT.none));
  /* A search is for what was said in clips: with none, there is nothing to search. */
  assert.ok(!html.includes('name="q"') && html.split('id="footageUpload"').length === 2);
  assert.equal(all({ films: [inFilm(1)] }).includes("See all"), false, "all of it is already there");
});

test("with nothing at all it says so and gives the one thing to do; a kind's own page leads back", () => {
  const html = all();
  assert.ok(html.includes(FOOT.none) && html.includes(FOOT.noneSays) && html.includes('id="footageUpload"') && html.includes('href="/footage?tab=documents"') && !html.includes("data-kind"));
  const page = all({ tab: "films", films: Array.from({ length: 10 }, (_, i) => inFilm(i)) });
  assert.ok(page.includes('<a href="/footage"') && page.split("<video ").length - 1 === 10 && !page.includes("tab-strip"));
});

test("what is in the films: each file once, of films still there, and never one that is a video on Footage already", async () => {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database;
  for (const [id, user, gone] of [["p1", "u1", null], ["p2", "u1", 5], ["p3", "u2", null]] as const) raw.prepare("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at,deleted_at) VALUES (?,?,?,'essay',1,1,?)").run(id, user, `Film ${id}`, gone);
  const put = (id: string, project: string, key: string, at: number, o: { off?: number; source?: string } = {}) => raw.prepare("INSERT INTO film_clips (id,project_id,section,block,r2_key,mime,off,created_at,source_id,start_ms,note) VALUES (?,?,'s1',2,?,'video/mp4',?,?,?,4000,' A note ')").run(id, project, key, o.off ?? 0, at, o.source ?? null);
  put("a", "p1", "k/a", 1); put("b", "p1", "k/b", 3); put("b2", "p1", "k/b", 4); put("off", "p1", "k/off", 5, { off: 1 }); put("lib", "p1", "k/lib", 6, { source: "v1" }); put("gone", "p2", "k/gone", 7); put("other", "p3", "k/other", 8);
  const list = await filmFootage(db, "u1");
  assert.deepEqual(list.map((f) => f.key), ["k/b", "k/a"]);
  assert.deepEqual({ ...list[1] }, { key: "k/a", mime: "video/mp4", fromS: 4, note: "A note", credit: null, projectId: "p1", film: "Film p1", at: "s1:2" });
});

test("Find is still reachable by URL, so it comes back by flipping one condition", () => {
  const html = renderFootageFull({
    tab: "find",
    sources: [source()],
    moments: [],
    momentCount: 0,
    threads: [],
    documentCount: 0,
    mode: "exact",
    q: "",
    meaningUnavailable: false,
    canMean: false,
    thread: null,
    sort: "newest",
    exports: [],
    exportCount: 0,
    edits: [],
    editsCount: 0,
  });
  assert.match(html, /href="\/footage"/);
  assert.match(html, /Find a moment in a video you don't have yet/);
});

test("the video grid fills the row rather than stranding the leftover", () => {
  /* The first version of this banned auto-fill and aimed at the wrong half.
     The problem is a PIXEL max: capped at 240px, a 960px column fits three
     cards and leaves 208px dead on every row — "it looks weird having only 3
     and then blank space". 1fr shares the row out; auto-fill keeps the track
     count steady so two videos do not balloon to half the page each. */
  const html = videos();
  assert.match(html, /repeat\(auto-fill,minmax\(min\(210px,100%\),1fr\)\)/);
  assert.doesNotMatch(html, /minmax\([^)]*,\s*\d+px\)/, "a px cap is back");
});

test("a page of a kind there is none of leads to the first page, and a search that found nothing doesn't", () => {
  const src = readFileSync("src/index.ts", "utf8"), route = src.slice(src.indexOf('app.get("/footage", async'), src.indexOf("The acting user, or a redirect out"));
  assert.ok(route.includes('if (counts[tab] === 0 && !query) return c.redirect("/footage", 302);') && route.indexOf("counts[tab] === 0") < route.indexOf("return c.html("));
  assert.ok(!/counts: [^;]*\b(all|documents|find):/.test(route), "the first page never leads to itself, and Documents is where one is added");
});
