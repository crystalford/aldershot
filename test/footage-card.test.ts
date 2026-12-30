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
import { filmVideos } from "../src/film-footage.ts";
import { renderUsed, videoCard, VIDEOS_SHOWN } from "../src/ui/pages/footage-films.ts";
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
const inFilm = (n: number, o: object = {}) => ({ id: `video${n}`, title: `Clip <${n}>`, who: "A channel", up: "2019-03-14", url: null, picture: `https://i.ytimg.com/vi/v${n}/mqdefault.jpg`, photo: false, films: [{ projectId: "p1", film: "The moon child", used: [{ at: `s2:${n}`, note: "K7", key: `u/u1/f${n}.mp4`, mime: "video/mp4", fromS: 4 }] }], ...o });

test("Footage opens on what is there: a section for each kind there is some of, no tabs, and never a nought (decision 88)", () => {
  const html = all({ films: Array.from({ length: 10 }, (_, i) => inFilm(i)) });
  assert.deepEqual([...html.matchAll(/data-kind="(\w+)"/g)].map((m) => m[1]), ["films"]);
  assert.ok(html.includes(">In your films</h2>") && html.includes('href="/footage/used?v=video1"') && html.includes("Clip &lt;1&gt;") && html.includes("A channel, 14 Mar 2019") && html.includes("1 clip in The moon child"));
  assert.equal(html.split('href="/footage/used?').length - 1, FOOT_SHOWS);
  assert.ok(!html.includes("<video "), "a card is a picture, never a player");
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
  assert.ok(page.includes('<a href="/footage"') && page.split('href="/footage/used?').length - 1 === 10 && !page.includes("tab-strip"));
});

test("what is in the films: each video once, with every film and shot it is on, of films still there, and never one that is a video on Footage already", async () => {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, Y = "https://www.youtube.com/watch?v=abcdefghijk";
  for (const [id, user, gone] of [["p1", "u1", null], ["p2", "u1", 5], ["p3", "u2", null], ["p4", "u1", null]] as const) raw.prepare("INSERT INTO v2_projects (id,user_id,title,kind,created_at,updated_at,deleted_at) VALUES (?,?,?,'essay',1,1,?)").run(id, user, `Film ${id}`, gone);
  raw.prepare("INSERT INTO video_about (user_id, video, title, channel, page, up, secs, at) VALUES ('u1', 'abcdefghijk', 'The stream he meant', 'His channel', NULL, '2019-03-14', 100, 1)").run();
  const put = (id: string, project: string, key: string, at: number, o: { off?: number; source?: string; url?: string; sec?: string } = {}) => raw.prepare("INSERT INTO film_clips (id,project_id,section,block,r2_key,mime,off,created_at,source_id,start_ms,note,from_url,credit) VALUES (?,?,?,2,?,'video/mp4',?,?,?,4000,' A note ',?,'Somebody')").run(id, project, o.sec ?? "s1", key, o.off ?? 0, at, o.source ?? null, o.url ?? null);
  put("a", "p1", "k/a", 1); put("b", "p1", "k/b", 3, { url: Y, sec: "s10" }); put("b2", "p1", "k/b2", 4, { url: "https://youtu.be/abcdefghijk?t=9", sec: "s2" }); put("b4", "p4", "k/b3", 2, { url: Y });
  put("off", "p1", "k/off", 5, { off: 1 }); put("lib", "p1", "k/lib", 6, { source: "v1" }); put("gone", "p2", "k/gone", 7); put("other", "p3", "k/other", 8);
  const list = await filmVideos(db, "u1");
  assert.deepEqual(list.map((v) => [v.id, v.title, v.who, v.up]), [["abcdefghijk", "The stream he meant", "His channel", "2019-03-14"], ["k/a", "A note", "Somebody", null]]);
  assert.deepEqual(list[0].films.map((f) => [f.film, f.used.map((u) => u.at)]), [["Film p1", ["s2:2", "s10:2"]], ["Film p4", ["s1:2"]]], "one video however its link is written, its shots in the film's order");
  assert.equal(list[0].picture, "https://i.ytimg.com/vi/abcdefghijk/mqdefault.jpg");
  const card = videoCard(list[0]), page = renderUsed(list[0]), plain = videoCard(list[1]);
  assert.ok(card.includes("2 clips in Film p1") && card.includes("1 clip in Film p4") && !card.includes("<video"));
  assert.ok(plain.includes('data-thumb="/media/k/a#t=4.5"') && !/<video[^>]* src=/.test(plain), "a file with no picture gives one when it is near the screen, and isn't opened with the page");
  assert.equal(page.split("<video ").length - 1, 1, "one player on a video's own page");
  assert.ok(page.includes('href="/p/p1/film/shot?at=s10%3A2"') && page.includes('href="/p/p4/film"') && page.split("data-used=").length - 1 === 3);
});

test("ACCEPTANCE: however much is in somebody's films, their page of it opens no videos, and is kept to one film when asked", () => {
  const many = Array.from({ length: 300 }, (_, i) => inFilm(i, i % 3 ? {} : { films: [{ projectId: "p9", film: "Another", used: [{ at: "s1:0", note: "", key: "k", mime: "video/mp4", fromS: 0 }] }] }));
  const page = all({ tab: "films", films: many }), one = all({ tab: "films", films: many, ofFilm: "p9" });
  assert.ok(!/<video[^>]* src=/.test(page) && page.split('href="/footage/used?').length - 1 === VIDEOS_SHOWN);
  assert.match(page, /href="\/footage\?tab=films&n=120#more"/);
  assert.ok(one.includes("in Another") && !one.includes("in The moon child") && one.includes('href="/footage?tab=films&film=p9&n=120#more"'));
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
