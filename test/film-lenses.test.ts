/**
 * THE TO DO AND SCRIPT LENSES.
 *
 * Acceptance in the person's terms: To do is everything left between you and
 * the whole film, as one list, each thing with the one button that does it;
 * Script is the whole film as words, with how much of it is in your voice
 * and the way to record the rest. Underneath: one thing per shot and no shot
 * twice, counted in things and never percentages (invariant 3), every button
 * going where the film page's own goes, and both worked out from the
 * computed film every time.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { applyShotRules, type SectionRule } from "../src/film-plan.ts";
import type { FilmTake } from "../src/film-takes.ts";
import { pictureNeed, sectionNeed, whoFills } from "../src/film-needs.ts";
import { scriptLine, scriptRec, todo, todoFor, todoStat } from "../src/film-todo.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { isLens, LENSES, renderFilm } from "../src/ui/pages/film.ts";
import { scriptLens, todoLens } from "../src/ui/pages/film-lenses.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const NONE: ReadonlySet<string> = new Set();
const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i, at: `${s.id}:${i}` })));
const take = (section: string, i: number, at: number): FilmTake => ({ id: `t${section}${i}`, ref: { section, i }, r2Key: "k", durMs: 1, at, verdict: null, reason: null, measuredMs: null });

test("one thing per shot, the first that applies: fill, then record, then check, then approve", () => {
  for (const x of all) {
    const k = todoFor(x.b, x.at, NONE);
    const need = pictureNeed(x.b);
    const mine = x.b.sound.mode === "vo" && x.b.sound.status !== "rec";
    const want = need === "empty" ? (whoFills(x.b) === "you" ? "film" : "fill") : mine ? "record" : x.b.picture.status === "found" ? "check" : need === "waiting" ? "approve" : null;
    assert.equal(k, want, x.at);
  }
  /* The crew out for a shot: it is theirs until they're back, and named for who is out. */
  const scout = all.find((x) => pictureNeed(x.b) === "empty" && whoFills(x.b) === "scout")!;
  const sketch = all.find((x) => pictureNeed(x.b) === "empty" && (whoFills(x.b) === "sketch" || whoFills(x.b) === "mood"))!;
  assert.equal(todoFor(scout.b, scout.at, new Set([scout.at])), "looking");
  assert.equal(todoFor(sketch.b, sketch.at, new Set([sketch.at])), "drawing");
  /* A shot of you is yours: nobody is sent for it, and nothing is pressed. */
  const yours = filmFrom(applyShotRules(plan, [{ id: "e", on: true, kind: "shot", section: "s1", block: 0, picture: { kind: "you", what: "Me, at the desk" }, at: 1 }]), {});
  assert.equal(todoFor(yours.sections[0].blocks[0], "s1:0", NONE), "film");
  const mine = todo(yours).find((g) => g.kind === "film")!;
  assert.deepEqual([mine.name, mine.action, mine.items.map((it) => it.text)], ["Yours to film", "Upload a take", ["Me, at the desk", "Your shot: the Space Station crossing the sky over Niagara"]]);
  /* The sample has three of the things to press somewhere in it, and the canvas's last shot is yours to film. */
  assert.deepEqual(todo(film).map((g) => g.kind), ["record", "check", "fill", "film"]);
});

test("the list: the canvas's groups in its order, no shot twice, each item saying what and where", () => {
  const groups = todo(film);
  const refs = groups.flatMap((g) => g.items.map((it) => `${it.ref.section}:${it.ref.i}`));
  assert.equal(new Set(refs).size, refs.length, "no shot is in two groups");
  assert.equal(refs.length, all.filter((x) => todoFor(x.b, x.at, NONE)).length, "and none that needs something is left out");
  for (const g of groups) {
    /* "Yours to film" is this build's, and the one departure: the canvas files a shot only you can
       film under To fill, whose sheet offers "Upload a file, or shoot it on your phone". Nothing here
       uploads a shot yet, so it is listed with nothing to press rather than a button that can't. */
    if (g.kind !== "film" && g.kind !== "fits") assert.ok(studio.includes(`name: "${g.name}"`), `${g.name} is the canvas's group`);
    for (const it of g.items) {
      const x = all.find((y) => y.at === `${it.ref.section}:${it.ref.i}`)!;
      assert.equal(it.startS, x.b.startS);
      assert.equal(it.text, g.kind === "record" ? `“${x.b.sound.text}”` : x.b.picture.what, "your line in quotes when it's to record, otherwise what the shot shows");
      assert.equal(it.where, `${x.s.title}, ${x.b.dur} seconds`);
    }
    /* In film order within a group. */
    assert.deepEqual(g.items.map((it) => it.startS), [...g.items.map((it) => it.startS)].sort((a, b) => a - b));
  }
  assert.deepEqual(groups.map((g) => g.action), ["Record", "Check it", "Fill", "Upload a take"]);
  /* A drawing back from Sketch on a line already recorded is to approve. */
  const ghost = all.find((x) => x.b.picture.status === "ghost" && x.b.sound.mode === "vo")!;
  const drawn = filmFrom(plan, { drawings: [{ id: "d", ref: { section: ghost.s.id, i: ghost.i }, state: "done", drawing: { design: "quote", words: { text: "x", who: "" } }, why: null, at: 5 }], takes: [take(ghost.s.id, ghost.i, 6)] });
  const g = todo(drawn).find((x) => x.kind === "approve")!;
  assert.deepEqual([g.name, g.action, g.items.map((it) => `${it.ref.section}:${it.ref.i}`)], ["Yours to approve", "Approve", [ghost.at]]);
});

test("counted in things: what's between you and the whole film, and how many sections are ready", () => {
  const groups = todo(film);
  const n = groups.reduce((a, g) => a + g.items.length, 0);
  const ready = film.sections.filter((s) => sectionNeed(s, NONE).kind === "done").length;
  assert.equal(todoStat(film, groups), `${n} small things between you and the whole film · ${ready} of ${film.sections.length} sections ready`);
  assert.ok(studio.includes(" small things between you and the whole film · ") && studio.includes(" sections ready"));
  assert.doesNotMatch(todoStat(film, groups), /%/);
  const one = filmFrom(scriptToPlan({ title: "t", script: "A line." }), {});
  assert.match(todoStat(one, todo(one)), /^1 small thing between/);
});

test("the To do lens: each thing with its time, what it is, where, and the one button — going where the film page's goes", () => {
  const html = todoLens("p1", film, NONE);
  const groups = todo(film);
  for (const g of groups) {
    assert.ok(html.includes(g.name) && html.includes(g.why), g.name);
    for (const it of g.items) {
      const at = encodeURIComponent(`${it.ref.section}:${it.ref.i}`);
      const href = g.kind === "record" ? `/p/p1/film/booth?line=${at}` : g.kind === "fill" ? `/p/p1/film/fill?scene=${it.ref.section}` : g.kind === "film" ? `/p/p1/film/shot?at=${at}#clip` : `/p/p1/film/look?scene=${it.ref.section}`;
      if (g.action) assert.ok(html.includes(`<a href="${href}"`), `${g.name}: ${href}`);
      assert.ok(html.includes(`data-play-from="${it.startS}"`), "its time plays the film from there");
      assert.ok(html.includes(`href="/p/p1/film/shot?at=${at}"`), "and it opens its shot");
    }
  }
  const buttons = [...html.matchAll(/border-radius:[^;]+;background:[^;]+;color:[^;]+;text-decoration:none">([^<]+)<\/a>/g)].map((m) => m[1]);
  assert.equal(buttons.length, groups.filter((g) => g.action).reduce((a, g) => a + g.items.length, 0), "one button per thing, and none on a thing with nothing to press");
  /* The shot Scout is out for: no Fill, and the canvas's "Paste a link" in its place — to the shot's link box. */
  const scout = all.find((x) => pictureNeed(x.b) === "empty" && whoFills(x.b) === "scout")!;
  const busy = todoLens("p1", film, new Set([scout.at]));
  assert.ok(busy.includes("Wanted, Scout’s looking") && busy.includes("If you already know where one is, paste the link — it stays at its source."));
  assert.ok(studio.includes('"Paste a link"') && studio.includes("If you already know where one is, paste the link — it stays at its source."));
  assert.ok(busy.includes(`<a href="/p/p1/film/shot?at=${encodeURIComponent(scout.at)}#link"`), "Paste a link opens the shot's link box");
  const pressed = (h: string) => (h.match(/padding:5px 11px[^>]*>/g) ?? []).length;
  assert.equal(pressed(busy), pressed(html), "one button for one button");
  assert.equal((busy.match(/>Paste a link</g) ?? []).length, 1);
  /* Nothing left: said, in the canvas's words. */
  const done = filmFrom(scriptToPlan({ title: "t", script: "A line." }), { rules: [{ id: 1, on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 9 } as SectionRule], takes: [take("s1", 0, 10)] });
  const empty = todoLens("p1", done, NONE);
  assert.ok(empty.includes("Nothing is waiting on you."));
  assert.match(empty, /0 small things between you and the whole film · 1 of 1 sections ready/);
  /* What the plan says can't break out. */
  const evil = filmFrom(scriptToPlan({ title: "t", script: "# <b>x</b>\n\nA <script>y</script> line." }), {});
  assert.doesNotMatch(todoLens("p1", evil, NONE) + scriptLens("p1", evil), /<script>y|<b>x/);
});

test("the Script lens: every line in order, how much is in your voice, and the way to record the rest", () => {
  const html = scriptLens("p1", film);
  /* Every line of the film, in film order: each a row of the storyboard's own (src/ui/pages/film-board.ts), with its Edit to its shot. */
  const lines = [...html.matchAll(/<div class="film-shot sb-line" data-shot="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(lines, all.map((x) => x.at));
  assert.deepEqual([...html.matchAll(/href="\/p\/p1\/film\/shot\?at=([^"]+)" title="Edit this shot"/g)].map((m) => decodeURIComponent(m[1])), all.map((x) => x.at));
  /* Words first: one run of cards for each section, marked as the Script's so the page lays them out with the pictures in the margin. */
  assert.deepEqual([...html.matchAll(/<div class="sb sb-script" data-section="([^"]+)">/g)].map((m) => m[1]), film.sections.map((s) => s.id));
  assert.ok(!html.includes('<div class="sb">'));
  assert.equal(scriptLine({ sound: { mode: "vo", text: "Mine.", status: "draft" } }), "Mine.");
  assert.equal(scriptLine({ sound: { mode: "sync", text: "Theirs.", status: "have" } }), "In their words: Theirs.");
  assert.equal(scriptLine({ sound: { mode: "breathe", text: "Music", status: "" } }), "♪ Music");
  assert.equal(scriptLine({ sound: { mode: "silence", text: "anything", status: "" } }), "— silence —");
  for (const s of ["In their words: ", "♪ ", "— silence —", "The whole film as sound. ", "Recording the voice first is how animated films are made: the read sets the timing, and the pictures are cut to it."]) assert.ok(studio.includes(s), s);
  for (const a of film.acts.map((x, i) => `Act ${i + 1}: ${x.name}`)) assert.equal(html.split(a).length - 1, 1, `${a}, once, over its first scene`);
  for (const x of all) assert.ok(html.includes(`data-play-from="${x.b.startS}"`));

  /* None recorded, some, all: the canvas's three labels and buttons, and the booth opens at the next line. */
  const fresh = filmFrom(scriptToPlan({ title: "t", script: "One line.\n\nAnother line." }), {});
  assert.deepEqual([scriptRec(fresh).label, scriptRec(fresh).btn, scriptRec(fresh).next], ["0 of 2 lines in your voice", "Record the whole script", { section: "s1", i: 0 }]);
  const vo = all.filter((x) => x.b.sound.mode === "vo");
  const left = vo.filter((x) => x.b.sound.status !== "rec");
  const some = scriptRec(film);
  assert.ok(left.length > 0 && left.length < vo.length, "the sample has some lines recorded and some not");
  assert.deepEqual([some.label, some.btn, some.next], [`${vo.length - left.length} of ${vo.length} lines in your voice`, "Record the rest", { section: left[0].s.id, i: left[0].i }]);
  assert.ok(html.includes(`href="/p/p1/film/booth?line=${encodeURIComponent(left[0].at)}"`));
  const every = filmFrom(plan, { takes: left.map((x, k) => take(x.s.id, x.i, 5 + k)) });
  assert.deepEqual([scriptRec(every).label, scriptRec(every).btn, scriptRec(every).next], ["Every line is in your voice", "Open the booth", null]);
  assert.ok(scriptLens("p1", every).includes('href="/p/p1/film/booth"'));
  for (const s of ["Every line is in your voice", " lines in your voice", "Open the booth", "Record the rest", "Record the whole script"]) assert.ok(studio.includes(s), s);
});

test("on the film page: five lenses on the bar, each with the conversation and the player beside it", () => {
  assert.deepEqual([...LENSES], ["film", "todo", "script", "timeline", "argument", "rules"]);
  assert.ok(isLens("todo") && isLens("argument") && !isLens("nope") && !isLens(undefined));
  /* Argument is the film's only while it checks its facts (test/film-claims.test.ts). */
  for (const lens of ["film", "todo", "script", "timeline", "rules"] as const) {
    const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens });
    const name = { film: "Storyboard", todo: "To do", script: "Script", timeline: "Timeline", rules: "Rules" }[lens];
    /* The two ways of seeing the film itself carry a small drawing of their layout before the name. */
    assert.match(html, new RegExp(`<a href="/p/p1/film${lens === "film" ? "" : `\\?lens=${lens}`}"[^>]*aria-current="page"[^>]*>(?:<span aria-hidden="true"[^>]*>(?:<i [^>]*></i>)+</span>)?${name}</a>`));
    assert.equal(/aria-current="page"[^>]*><span aria-hidden="true"/.test(html), lens === "film" || lens === "script" || lens === "timeline", lens);
    assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
    assert.ok(/class="film-talk( film-talk-new)?" id="talk"/.test(html) && html.includes('id="film-play"'));
  }
  /* The two ways of seeing the film itself come first; Argument is on the bar only while the film checks its facts. */
  const names = (html: string) => [...html.split('class="film-lenses"')[1].split("</div>")[0].matchAll(/>([^<>]+)<\/a>/g)].map((m) => m[1]);
  assert.deepEqual(names(renderFilm({ projectId: "p1", title: "t", plan, rules: [] })), ["Storyboard", "Script", "Timeline", "To do", "Rules", "Material"], "and what it is made from, last");
  assert.deepEqual(names(renderFilm({ projectId: "p1", title: "t", plan, rules: [], wide: { voice: true, camera: true, house: true, match: false, score: true, joins: true, pace: true, touches: true, photos: true, facts: true, credits: true, dates: false, dissolve: false, captions: false, strict: false, read: false, loop: false } })), ["Storyboard", "Script", "Timeline", "To do", "Argument", "Rules", "Material"]);
  const main = (lens: "todo" | "script") => renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens }).split('<div class="film-main">')[1];
  assert.ok(main("todo").includes("Yours to record") && !main("todo").includes("<details"));
  assert.ok(main("script").includes("The script") && !main("script").includes("<details"));
  /* A lens the film doesn't have is the film. */
  assert.ok(renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens: "nope" as never }).includes("<details"));
});
