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
import { DatabaseSync } from "node:sqlite";
import { arrivedSays, FIT_WORDS, fitRefusals, fitsSeenAt, footageFits, footageSince, markFitsSeen, matchMoments, newFits, refuseFit, type ClipMoment, type FilmClip } from "../src/film-clips.ts";
import { allFits } from "../src/film-fits.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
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

test("a long moment is cut short with an ellipsis; the film page looks only when what to fix is open", () => {
  const long = fitLine({ quote: "word ".repeat(40), source_title: "T", start_ms: 5000 });
  assert.match(long, /^“(word ){17}word…” — T · 0:05$/);
  assert.equal(fitLine({ quote: "  Short one.  ", source_title: "T", start_ms: 605_000 }), "“Short one.” — T · 10:05");
  const src = readFileSync("src/index.ts", "utf8");
  assert.match(src, /const looks = lens === "todo" \|\| c\.req\.query\("lens"\) === "fix" \|\| \(await footageSince\(c\.env\.DB, user\.id, seen\)\);/);
  assert.match(src, /const choices = looks \? fitChoices\(await meantChoices\(c\.env, user\.id, project\.id, now\.film, now\.clips\), footageChoices\(now\.film, now\.clips, await listMoments\(c\.env\.DB, user\.id, CLIP_POOL\), no\), no\) : undefined;/);
  assert.match(src, /sitting, fits, fresh, notClaims: [^\n]+?, music: await filmMusic\(c\.env\.DB, project\.id\), layers: now\.layers, watched: now\.watched/);
  assert.match(readFileSync("src/ui/pages/film.ts", "utf8"), /sittingView\(d\.sitting, film, busy, open, wide\.facts, d\.watched\) : null \}, d\.fits, d\.fresh, wide\.facts \? maybeClaims\(film, d\.rules, d\.notClaims, readWhys\(d\.claimReads \?\? new Map\(\)\)\) : \[\], d\.searches, /);
});

// ── footage that arrived ─────────────────────────────────────────────────

test("ACCEPTANCE: a fit is new when its moment was laid down after To do was last opened, and stops being new once To do is opened", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const T = 1_800_000_000_000;
  /* Never opened: nothing to measure from but the film's own making. */
  assert.equal(await fitsSeenAt(db, "p1"), null);
  const old = footageFits(film, [], [{ ...SAYS, created_at: T - 5000 }]);
  const arrived = footageFits(film, [], [{ ...SAYS, created_at: T + 5000 }]);
  assert.deepEqual([...newFits(old, T)], []);
  assert.deepEqual([...newFits(arrived, T)], [yours.at]);
  /* A moment with no date is never called new, and one laid down at the very moment isn't either. */
  assert.deepEqual([...newFits(footageFits(film, [], [SAYS]), 0)], []);
  assert.deepEqual([...newFits(footageFits(film, [], [{ ...SAYS, created_at: T }]), T)], []);
  /* To do is opened: the mark moves, and the same footage is no longer new. */
  await markFitsSeen(db, "p1", T + 10_000);
  assert.equal(await fitsSeenAt(db, "p1"), T + 10_000);
  assert.deepEqual([...newFits(arrived, (await fitsSeenAt(db, "p1"))!)], []);
  /* It only moves forward, and it is this film's. */
  await markFitsSeen(db, "p1", T);
  assert.equal(await fitsSeenAt(db, "p1"), T + 10_000);
  assert.equal(await fitsSeenAt(db, "p2"), null);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_fits_seen").get() as { n: number }).n, 1);
});

test("the cheap question first: has any of this person's footage been laid down since, deleted ones and other people's aside", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const add = (id: string, user: string, at: number, deleted: number | null = null) => raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at, deleted_at) VALUES (?,?,?,?,?,?,1,'read',?,?)").run(id, user, "s", 0, 1000, "q", at, deleted);
  assert.equal(await footageSince(db, "u1", 0), false);
  add("a", "u1", 100);
  assert.equal(await footageSince(db, "u1", 50), true);
  assert.equal(await footageSince(db, "u1", 100), false);
  add("b", "u2", 500);
  assert.equal(await footageSince(db, "u1", 100), false);
  add("c", "u1", 600, 700);
  assert.equal(await footageSince(db, "u1", 100), false);
  const src = readFileSync("src/index.ts", "utf8");
  /* Measured from when To do was last opened, or from when the film was made; and only To do moves the mark. */
  assert.match(src, /const seen = \(await fitsSeenAt\(c\.env\.DB, project\.id\)\) \?\? project\.created_at;/);
  assert.match(src, /const fresh = fits \? newFits\(fits, seen\) : undefined;\n  if \(lens === "todo" \|\| c\.req\.query\("lens"\) === "fix"\) \{\n    await markFitsSeen\(c\.env\.DB, project\.id\);\n    await clearArrived\(c\.env\.DB, project\.id\);\n  \}/);
});

test("where it is said: New beside the fit in To do; one line with a way to To do on the other lenses; nothing when nothing arrived", () => {
  const fits = footageFits(film, [], [{ ...SAYS, created_at: 10 }]);
  const fresh = newFits(fits, 5);
  const it = todo(film, new Set(), new Set(), fits, fresh)[0].items[0];
  assert.equal(it.fresh, true);
  assert.equal(todo(film, new Set(), new Set(), fits)[0].items[0].fresh, undefined);
  const lens = todoLens("p1", film, new Set(), new Set(), undefined, fits, fresh);
  assert.match(lens, /<span style="font-weight:600;color:#5EC98F">New<\/span> <span data-content>“There it is/);
  assert.doesNotMatch(todoLens("p1", film, new Set(), new Set(), undefined, fits), />New<\/span>/);
  /* The film page. */
  assert.equal(arrivedSays(1), "New footage fits 1 empty shot.");
  assert.equal(arrivedSays(3), "New footage fits 3 empty shots.");
  const page = (lens: "film" | "todo" | "script", f?: ReadonlySet<string>) => renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens, fits, fresh: f });
  for (const l of ["film", "script"] as const) {
    const html = page(l, fresh);
    assert.ok(html.includes(`<span data-content>New footage fits 1 empty shot.</span> <a href="/p/p1/film?lens=todo"`), l);
    assert.match(html, />See them in To do<\/a>/);
  }
  /* To do shows them, so it doesn't also announce them. */
  assert.doesNotMatch(page("todo", fresh), /New footage fits/);
  assert.match(page("todo", fresh), />New<\/span>/);
  /* Nothing new, or nothing looked for: nothing said. */
  assert.doesNotMatch(page("film", new Set()), /New footage fits/);
  assert.doesNotMatch(page("film"), /New footage fits/);
});

// ── "Not this" ───────────────────────────────────────────────────────────

test("ACCEPTANCE: Not this — a moment refused for a shot isn't offered there again, the next best is, and another shot can still have it", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const more = m("more", "The space station crossing the sky over Niagara, right on the minute");
  assert.equal(footageFits(film, [], [SAYS, more]).get(yours.at)!.id, "more");
  assert.equal((await fitRefusals(db, "p1")).size, 0);
  await refuseFit(db, "p1", yours.at, "more", 1000);
  /* Said twice is said once. */
  await refuseFit(db, "p1", yours.at, "more", 2000);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_fit_no").get() as { n: number }).n, 1);
  let no = await fitRefusals(db, "p1");
  assert.deepEqual([...no.get(yours.at)!], ["more"]);
  /* The next best takes its place. */
  assert.equal(footageFits(film, [], [SAYS, more], no).get(yours.at)!.id, "fit");
  /* Both refused: the shot has no fit, and goes back to being yours to film. */
  await refuseFit(db, "p1", yours.at, "fit", 3000);
  no = await fitRefusals(db, "p1");
  assert.equal(footageFits(film, [], [SAYS, more], no).has(yours.at), false);
  assert.equal(todo(film, new Set(), new Set(), footageFits(film, [], [SAYS, more], no)).some((g) => g.kind === "fits"), false);
  /* It is that shot's refusal and that film's: the same moment elsewhere is untouched. */
  assert.equal(footageFits(film, [], [SAYS, more], new Map([["s99:0", new Set(["more"])]])).get(yours.at)!.id, "more");
  assert.equal((await fitRefusals(db, "p2")).size, 0);
  /* And a refused moment doesn't win the shot by meaning either; the word match keeps it. */
  const only = new Map([[yours.at, new Set(["more"])]]);
  assert.equal(allFits(new Map([[yours.at, more]]), new Map([[yours.at, SAYS]]), only).get(yours.at)!.id, "fit");
  assert.equal(allFits(new Map([[yours.at, more]]), new Map(), only).has(yours.at), false);
  assert.equal(allFits(new Map([[yours.at, more]]), new Map([[yours.at, SAYS]])).get(yours.at)!.id, "more");
});

test("the list carries the moment's id and the lens has the button; the route says it of the person's own film and goes back to To do", () => {
  const fits = footageFits(film, [], [SAYS]);
  const it = todo(film, new Set(), new Set(), fits)[0].items[0];
  assert.equal(it.fitId, "fit");
  const html = todoLens("p1", film, new Set(), new Set(), undefined, fits);
  assert.ok(html.includes(`<form method="post" action="/p/p1/film/fit/no" style="flex:none;margin:0"><input type="hidden" name="at" value="${yours.at}"><input type="hidden" name="clip" value="fit">`));
  assert.match(html, />Not this<\/button>/);
  /* Only on a fit. */
  assert.equal((html.match(/film\/fit\/no/g) || []).length, 1);
  assert.doesNotMatch(todoLens("p1", film, new Set()), /film\/fit\/no/);
  const src = readFileSync("src/index.ts", "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/fit/no"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\s+if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /if \(ref && clip && clip\.length <= 80\) await refuseFit\(c\.env\.DB, project\.id, `\$\{ref\.section\}:\$\{ref\.i\}`, clip\);/);
  assert.match(body, /return c\.redirect\(`\/p\/\$\{project\.id\}\/film\?lens=todo`, 303\);/);
  assert.match(src, /const no = looks \? await fitRefusals\(c\.env\.DB, project\.id\) : new Map\(\);/);
  /* And the check that runs when footage is read doesn't announce a refused fit. */
  assert.match(readFileSync("src/film-fits.ts", "utf8"), /const no = await fitRefusals\(env\.DB, f\.id\);\s+const fresh = newFits\(allFits\(await meantFits\([^;]*footageFits\(at\.film, at\.clips, moments, no\), no\), seen\);/);
});
