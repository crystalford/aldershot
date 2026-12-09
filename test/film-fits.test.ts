/**
 * WHAT THE LIBRARY ALREADY HAS FOR A FILM'S EMPTY SHOTS (src/film-clips.ts,
 * `footageFits`; src/film-todo.ts, the "Already in your footage" group).
 *
 * In the person's terms: footage keeps being added, and when To do is opened
 * the film's empty shots are looked at against all of it. A shot that a
 * moment already says is listed first, with the moment, and one button that
 * goes to where it can be used. Nothing is put on a shot for them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { FIT_WORDS, footageFits, matchMoments, type ClipMoment, type FilmClip } from "../src/film-clips.ts";
import { pictureNeed, whoFills } from "../src/film-needs.ts";
import { fitLine, todo, todoFor, todoStat } from "../src/film-todo.ts";
import { todoLens } from "../src/ui/pages/film-lenses.ts";

const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i, at: `${s.id}:${i}` })));
/* The shot only you can film: the Space Station crossing the sky over Niagara. */
const yours = all.find((x) => pictureNeed(x.b) === "empty" && whoFills(x.b) === "you")!;
const m = (id: string, quote: string, o: Partial<ClipMoment> = {}): ClipMoment => ({ id, source_id: "src1", source_title: "Niagara, October", start_ms: 72_000, end_ms: 80_000, quote, ...o });
const SAYS = m("fit", "There it is, the space station crossing right over Niagara");
const ONE_WORD = m("one", "We stopped at the station for coffee");
const NOTHING = m("none", "The dog would not get in the car");

test("ACCEPTANCE: an empty shot is fitted by a moment that says its words, and by nothing less", () => {
  assert.equal(yours.b.picture.kind, "you");
  assert.match(yours.b.picture.what, /Space Station crossing the sky over Niagara/);
  const fits = footageFits(film, [], [NOTHING, ONE_WORD, SAYS]);
  assert.deepEqual([...fits.keys()], [yours.at]);
  assert.equal(fits.get(yours.at)!.id, "fit");
  /* One shared word offers a moment on the shot's own page, and isn't enough to say so unasked. */
  assert.equal(FIT_WORDS, 2);
  assert.equal(matchMoments([ONE_WORD], `${yours.b.picture.what} ${yours.b.sound.text}`).length, 1);
  assert.equal(footageFits(film, [], [ONE_WORD, NOTHING]).size, 0);
  /* An empty library is no fits, not an error. */
  assert.equal(footageFits(film, [], []).size, 0);
});

test("only a shot that is still empty, that a clip can fill, and that has none", () => {
  /* It already has a clip. */
  const clip: FilmClip = { id: "c", ref: { section: yours.s.id, i: yours.i }, key: "k", mime: "video/mp4", durMs: 1, at: 1, fromMs: 0, sourceId: null, note: null, ownSound: false };
  assert.equal(footageFits(film, [clip], [SAYS]).size, 0);
  /* A shot the film already has isn't looked at, whatever a moment says: every word of its own, and no fit. */
  const done = all.find((x) => x.b.picture.kind === "you" && pictureNeed(x.b) === "done")!;
  assert.equal(footageFits(film, [], [m("d", `${done.b.picture.what} ${done.b.sound.text}`)]).has(done.at), false);
  /* A drawing still to draw isn't footage. */
  const ghost = all.find((x) => x.b.picture.kind === "sketch" && pictureNeed(x.b) === "empty")!;
  assert.equal(footageFits(film, [], [m("g", `${ghost.b.picture.what} ${ghost.b.sound.text}`)]).has(ghost.at), false);
  /* The best moment is the one that says most, and the same one every time. */
  const more = m("more", "The space station crossing the sky over Niagara, right on the minute");
  assert.equal(footageFits(film, [], [SAYS, more]).get(yours.at)!.id, "more");
  assert.equal(footageFits(film, [], [more, SAYS]).get(yours.at)!.id, "more");
});

test("To do: the shot moves to 'Already in your footage', first, with the moment and one button; no shot twice and the count unchanged", () => {
  const fits = footageFits(film, [], [SAYS]);
  const before = todo(film);
  const groups = todo(film, new Set(), new Set(), fits);
  assert.equal(groups[0].kind, "fits");
  assert.deepEqual([groups[0].name, groups[0].action, groups[0].items.length], ["Already in your footage", "Look", 1]);
  const it = groups[0].items[0];
  assert.deepEqual(it.ref, { section: yours.s.id, i: yours.i });
  assert.equal(it.text, yours.b.picture.what);
  assert.equal(it.fit, "“There it is, the space station crossing right over Niagara” — Niagara, October · 1:12");
  /* It left the group it was in, and nothing else moved. */
  const n = (gs: typeof groups) => gs.reduce((a, g) => a + g.items.length, 0);
  assert.equal(n(groups), n(before));
  assert.equal(groups.flatMap((g) => g.items).filter((x) => x.ref.section === yours.s.id && x.ref.i === yours.i).length, 1);
  assert.equal(todoStat(film, groups), todoStat(film, before));
  assert.equal(before.some((g) => g.kind === "fits"), false);
  /* Without fits no item carries one. */
  assert.equal(before.flatMap((g) => g.items).some((x) => x.fit), false);
  /* While the crew is out for a shot it stays theirs. */
  const wanted = all.find((x) => pictureNeed(x.b) === "empty" && whoFills(x.b) === "scout")!;
  assert.equal(todoFor(wanted.b, wanted.at, new Set([wanted.at]), new Set(), new Set([wanted.at])), "looking");
  assert.equal(todoFor(wanted.b, wanted.at, new Set(), new Set(), new Set([wanted.at])), "fits");
  /* And a fit named for a shot that isn't empty changes nothing. */
  const done = all.find((x) => pictureNeed(x.b) === "done" && x.b.sound.mode !== "vo")!;
  assert.equal(todoFor(done.b, done.at, new Set(), new Set(), new Set([done.at])), todoFor(done.b, done.at, new Set()));
});

test("the lens: the moment under its shot, Look going to the shot's footage, and Upload a take going to the shot's upload", () => {
  const sly = m("sly", "The <b>space station</b> crossing over Niagara & the falls");
  const html = todoLens("p1", film, new Set(), new Set(), undefined, footageFits(film, [], [sly]));
  const at = encodeURIComponent(yours.at);
  assert.ok(html.includes("Already in your footage"));
  assert.ok(html.includes(`<a href="/p/p1/film/shot?at=${at}#footage"`));
  assert.match(html, />Look<\/a>/);
  /* A moment's words are somebody's speech: written as text, never as markup. */
  assert.ok(html.includes("“The &lt;b&gt;space station&lt;/b&gt; crossing over Niagara &amp; the falls” — Niagara, October · 1:12"));
  assert.doesNotMatch(html, /<b>space station<\/b>/);
  /* Without a fit the shot is yours to film, and its button goes to the upload on its page. */
  const plain = todoLens("p1", film, new Set());
  assert.doesNotMatch(plain, /Already in your footage/);
  assert.ok(plain.includes(`<a href="/p/p1/film/shot?at=${at}#clip"`));
  assert.match(plain, />Upload a take<\/a>/);
});

test("a long moment is cut short with an ellipsis; the film page looks only when To do is open", () => {
  const long = fitLine({ quote: "word ".repeat(40), source_title: "T", start_ms: 5000 });
  assert.match(long, /^“(word ){17}word…” — T · 0:05$/);
  assert.equal(fitLine({ quote: "  Short one.  ", source_title: "T", start_ms: 605_000 }), "“Short one.” — T · 10:05");
  const src = readFileSync("src/index.ts", "utf8");
  assert.match(src, /const fits = lens === "todo" \? footageFits\(now\.film, now\.clips, await listMoments\(c\.env\.DB, user\.id, CLIP_POOL\)\) : undefined;/);
  assert.match(src, /sitting, fits, watched: now\.watched/);
  assert.match(readFileSync("src/ui/pages/film.ts", "utf8"), /sittingView\(d\.sitting, film, busy, open, wide\.facts, d\.watched\) : null \}, d\.fits\)/);
});
