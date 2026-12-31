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
import { renderUsed } from "../src/ui/pages/footage-films.ts";
import { libCard } from "../src/ui/pages/footage-library.ts";
import type { LibItem } from "../src/footage-library.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { FOOT, renderFootageFull, type SourceRow } from "../src/ui/pages/footage.ts";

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

const item = (o: Partial<LibItem> = {}): LibItem => ({ id: "s:s1", kind: "mine", title: "Kino Casino #372", who: null, day: "2026-09-06", dated: false, secs: 2880, url: null, picture: "/media/poster.jpg", frame: null, films: [], edits: 0, coming: false, added: 1, groups: [], ...o });
const videos = (over: Partial<SourceRow> = {}) => libCard(item(), source(over));

test("a card says what has come out of the video and what is being made from it", () => {
  const html = videos();
  assert.match(html, /11 clips found, 2 edits/);
  assert.match(html, />48:00</);
});

test("one of each is not pluralised, and none of them is not a verdict on the video", () => {
  assert.match(videos({ clip_count: 1, edit_count: 1 }), /1 clip found, 1 edit</);
  /* "0 clips" on a video nobody has scanned reads as the model finding nothing in it, rather than as nobody having looked. */
  const none = videos({ clip_count: 0, edit_count: 0 });
  assert.doesNotMatch(none, /0 (?:clip|edit)/);
  assert.match(none, /Not used yet/);
  assert.match(none, /Added 6 Sep 2026/);
});

const all = (o: object = {}) => renderFootageFull({ tab: "all", moments: [], momentCount: 0, threads: [], documents: [], documentCount: 0, mode: "exact", q: "", meaningUnavailable: false, canMean: false, thread: null, exports: [], exportCount: 0, edits: [], editsCount: 6, ...o } as never);

test("with nothing at all it says so and gives the one thing to do", () => {
  const html = all();
  assert.ok(html.includes(FOOT.none) && html.includes(FOOT.noneSays) && html.split('id="footageUpload"').length === 2 && html.includes('href="/footage?tab=documents"'));
  assert.ok(all({ tab: "documents" }).includes('<a href="/footage"'), "and a kind's own page leads back");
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
  const page = renderUsed(list[0]);
  assert.equal(page.split("<video ").length - 1, 1, "one player on a video's own page");
  assert.ok(page.includes('href="/p/p1/film/shot?at=s10%3A2"') && page.includes('href="/p/p4/film"') && page.split("data-used=").length - 1 === 3);
});

test("Find is still reachable by URL, so it comes back by flipping one condition", () => {
  const html = renderFootageFull({
    tab: "find",
    moments: [],
    momentCount: 0,
    threads: [],
    documentCount: 0,
    mode: "exact",
    q: "",
    meaningUnavailable: false,
    canMean: false,
    thread: null,
    exports: [],
    exportCount: 0,
    edits: [],
    editsCount: 0,
  });
  assert.match(html, /href="\/footage"/);
  assert.match(html, /Find a moment in a video you don't have yet/);
});

test("a page of a kind there is none of leads to the first page, and a search that found nothing doesn't", () => {
  const src = readFileSync("src/index.ts", "utf8"), route = src.slice(src.indexOf('app.get("/footage", async'), src.indexOf("The acting user, or a redirect out"));
  assert.ok(route.includes('if (counts[tab] === 0 && !query) return c.redirect("/footage", 302);') && route.indexOf("counts[tab] === 0") < route.indexOf("return c.html("));
  assert.ok(!/counts: [^;]*\b(all|documents|find):/.test(route), "the first page never leads to itself, and Documents is where one is added");
});
