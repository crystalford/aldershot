/**
 * A find drawn as what it is (src/find-card.ts; the upgrade list's fourth
 * swing, second half): an article's headline as it ran, or its page with the
 * passage lit; words said as a quote with whose and when. And where Scout
 * found nothing, the ways a shot can still have a picture (src/ui/pages/film.ts).
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { dayOf, findDrawing, IN_ARTICLE, isHeadline, OPEN_ARTICLE, siteOf } from "../src/find-card.ts";
import { playerShots } from "../src/film-player.ts";
import { shotFrame } from "../src/film-render.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { renderLook } from "../src/ui/pages/look.ts";
import { readLook } from "../src/film-look.ts";
import { renderBoard } from "../src/ui/pages/board.ts";
import { coverage } from "../src/dossier.ts";
import { DRAW_INSTEAD, LOOK_IN_LIBRARIES, MISSED_MOST, MISSED_WAYS, renderFilm } from "../src/ui/pages/film.ts";
import type { Find } from "../src/film-crew.ts";

const DAY = Date.UTC(2026, 11, 14, 12, 15);
const video: Find = { ref: { section: "s2", i: 0 }, ledgerId: "l1", at: 20, url: "https://www.youtube.com/watch?v=abc", title: "Our World", channel: "BBC", quote: "We are watching the first live pictures.", startS: 61.5 };
const article: Find = { ref: { section: "s2", i: 0 }, ledgerId: "l2", at: 30, url: "https://www.example-news.com/2026/12/rents.html", title: "Rents fell in three cities after the tax change", channel: "example-news.com", quote: "did exactly what it was meant to do", startS: 14, adapter: "gdelt_news", published: DAY };

test("an article's checked headline is the headline card: the site, the headline as it ran, the day", () => {
  const d = findDrawing({ ...article, quote: "Rents fell in three cities after the tax change" })!;
  assert.deepEqual(d, { design: "headline", words: { outlet: "example-news.com", headline: article.title, when: "14 Dec 2026" } });
  assert.equal(isHeadline("rents fell in three cities after", article.title!), true, "most of it, in any case");
  assert.equal(isHeadline("rents fell", article.title!), false, "a few of its words are a passage, not the headline");
  assert.equal(isHeadline("rents rose in three cities after the tax change", article.title!), false, "a word it doesn't have");
});

test("an article's checked passage is its page with the passage lit; a passage too long to read out on it is the quote", () => {
  assert.deepEqual(findDrawing(article), { design: "document", words: { title: article.title, passage: article.quote, page: "example-news.com, 14 Dec 2026" } });
  const long = findDrawing({ ...article, quote: "word ".repeat(60).trim() })!;
  assert.equal(long.design, "quote");
  assert.equal(long.words.who, "example-news.com, Rents fell in three cities after the tax change, 14 Dec 2026");
  assert.equal(findDrawing({ ...article, title: null })!.words.title, "example-news.com", "no headline: the site");
});

test("words said stay the quote card, now with when they were said under whose they are", () => {
  assert.deepEqual(findDrawing({ ...video, published: DAY }), { design: "quote", words: { text: video.quote, who: "BBC, 14 Dec 2026" } });
  assert.deepEqual(findDrawing(video)!.words.who, "BBC", "no date, none said");
  assert.equal(findDrawing({ ...article, yours: true }), null, "a pasted link is not drawn");
  assert.equal(findDrawing({ ...article, quote: " " }), null);
  assert.equal(dayOf(null), "");
  assert.equal(siteOf({ channel: null, url: "https://www.site.org/a" }), "site.org");
});

test("in the film, an article find plays as its card, labelled as somebody else's like every find", () => {
  const f = { ...article, quote: "Rents fell in three cities after the tax change" };
  const s = playerShots(filmFrom(sampleFilmPlan(), { finds: [f] }), { finds: [f] }, WIDE_DEFAULT).find((x) => x.section === "s2" && x.shot === 1)!;
  assert.equal(s.look, "drawing");
  assert.equal(s.drawing?.design, "headline");
  const frame = shotFrame(s);
  assert.ok(frame.includes("EXAMPLE-NEWS.COM"), "the site");
  assert.ok(frame.includes("14 Dec 2026"), "the day");
  assert.ok(s.label && frame.includes(`>${s.label}</text>`), "its label");
});

test("an article has a place in it, not a time: it is opened, not opened at 0:14", () => {
  const f = filmFrom(sampleFilmPlan(), { finds: [article] });
  const shot = renderShot({ projectId: "p1", film: f, section: f.sections.find((s) => s.id === "s2")!, i: 0, drawings: [], edited: false, oldTake: false, link: { find: article } } as never);
  assert.ok(shot.includes(`${OPEN_ARTICLE} &nearr;`), "the shot's page");
  assert.doesNotMatch(shot, /Open it at <span data-content>0:14/);
  const look = renderLook({ projectId: "p1", film: f, state: readLook({ scene: "s2" }), undo: null, finds: [article] });
  assert.ok(look.includes(`${OPEN_ARTICLE} &nearr;`), "looking through what came back");
  const videoLook = renderLook({ projectId: "p1", film: filmFrom(sampleFilmPlan(), { finds: [video] }), state: readLook({ scene: "s2" }), undo: null, finds: [video] });
  assert.match(videoLook, /Open it at <span data-content>1:01<\/span>/, "a video still opens at its moment");

  const board = (host: string) =>
    renderBoard({
      verifiedMoments: 1, crowdRows: 0, stopped: true, sourcesRead: 1, sourcesLinkOnly: 0, candidatesScanned: 1,
      beats: [{ id: "B1", name: "The pattern", role: "subject", behaviour: "x", needMin: 1, queriesTried: 1, familiesTried: 1, rows: [{ kind: "verified", acq: "scouted", route: "feed", text: "the words", tS: 14, sourceName: "Site", host, credit: "Source: S", ledgerId: "v", url: "https://a.example/x" }] }],
      dossier: { when: [{ label: "December 2026", items: [{ ledgerId: "v", beatId: "B1", text: "the words", sourceName: "Site", publishedAt: DAY, tS: 14, url: "https://a.example/x", host }] }], cover: coverage([{ id: "B1", name: "The pattern", tried: 1 }], []) },
    } as never);
  const a = board("gdelt_news");
  assert.ok(a.includes(`>${OPEN_ARTICLE}</a>`), "the board's button");
  assert.ok(a.includes(`Site, in an ${IN_ARTICLE}`), "the board's source line");
  assert.ok(a.includes(`text-decoration:none">${IN_ARTICLE}</a>`), "the dossier's link");
  assert.doesNotMatch(a, /0:14/);
  assert.match(board("youtube"), /Open at 0:14/, "a video keeps its time");
});

test("where Scout came back without a shot, each says how it can still have a picture: a library's or a drawing", () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan, {});
  const refs = film.sections.flatMap((s) => s.blocks.map((_, i) => ({ section: s.id, i }))).slice(0, MISSED_MOST + 2);
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [], finds: [], busy: new Set(), failed: false, missed: refs });
  assert.ok(html.includes(MISSED_WAYS));
  const first = film.sections[0];
  const what = first.blocks[0].picture.what;
  assert.ok(html.includes(`href="/p/p1/film/shot?at=${encodeURIComponent(`${first.id}:0`)}&amp;stock=${encodeURIComponent(what.slice(0, 100))}#stock"`), "the libraries, with the search already made from what it shows");
  assert.match(html, new RegExp(`<form method="post" action="/p/p1/film/shot"[^>]*><input type="hidden" name="at" value="${first.id}:0"><input type="hidden" name="kind" value="sketch"><input type="hidden" name="what" value="[^"]+"><button[^>]*>${DRAW_INSTEAD}</button>`), "a drawing, as a change to the shot");
  assert.equal((html.match(new RegExp(LOOK_IN_LIBRARIES, "g")) ?? []).length, MISSED_MOST, "no more than six listed");
  assert.ok(html.includes("2 more are on the board."), "the rest are counted, not dropped");
  assert.doesNotMatch(renderFilm({ projectId: "p1", title: "t", plan, rules: [], finds: [], busy: new Set(), failed: false, missed: [] }), new RegExp(MISSED_WAYS));
});

test("from the store: a find knows it came from an article and when, and so does the board's dossier", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  const { dirname, join } = await import("node:path");
  const { fakeD1 } = await import("./helpers/fake-d1.ts");
  const { crewFinds } = await import("../src/film-crew.ts");
  const { boardFor } = await import("../src/scout-board-data.ts");
  const schema = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const d = new DatabaseSync(":memory:");
  for (const name of ["v2_users", "sources", "v2_projects", "scout_runs", "scout_beats", "scout_searches", "scout_sources", "scout_ledger", "scout_missions", "scout_attributions", "scout_watch", "plans", "plan_beats", "quote_pointers", "quote_index", "scout_traces"]) {
    d.exec(schema.split(";").find((s: string) => new RegExp(`create table if not exists ${name}\\b`, "i").test(s))! + ";");
  }
  d.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@b.c', 1)").run();
  d.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p1', 'u1', 'P', 'cut', 1, 1)").run();
  d.prepare("INSERT INTO scout_runs (id, project_id, trigger, status, created_at) VALUES ('r1', 'p1', 'fill', 'done', 1)").run();
  d.prepare("INSERT INTO scout_beats (id, run_id, project_id, idx, role, name, behaviour, status) VALUES ('r1:f:s2:0', 'r1', 'p1', 0, 'subject', 'Shot', 'x', 'met')").run();
  d.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, kind, published_at, transcript, fetched_at) VALUES ('sa', 'r1', 'gdelt_news', ?, ?, ?, 'example-news.com', 'news', ?, 'native', 1)").run(article.url, article.url, article.title, DAY);
  d.prepare("INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, created_at) VALUES ('L1', 'r1', 'r1:f:s2:0', 'subject', 'sa', ?, ?, '[]', 14, 16, 'verified', 5)").run(article.quote, article.quote);
  const db = fakeD1(d) as unknown as D1Database;
  const [f] = await crewFinds(db, "p1");
  assert.deepEqual([f.adapter, f.published, f.ref], ["gdelt_news", DAY, { section: "s2", i: 0 }]);
  assert.equal(findDrawing(f)?.design, "document");
  const board = await boardFor(db, "p1");
  assert.equal(board.dossier?.when[0].items[0].host, "gdelt_news");
});

test("a headline card draws the headline as the page wrote it when the checked words are all of it", () => {
  const f = { ...article, title: "Rents fell in three cities after the tax change", quote: "Rents Fell In Three Cities After The Tax Change" };
  assert.equal(findDrawing(f)!.words.headline, "Rents Fell In Three Cities After The Tax Change");
  assert.equal(findDrawing({ ...f, quote: "rents fell in three cities after the tax" })!.words.headline, f.title, "part of it: the headline GDELT gave");
});
