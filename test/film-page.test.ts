/**
 * THE FILM'S PAGE (src/ui/pages/film-page.ts, decision 209).
 *
 * Acceptance in the owner's terms: one list of blocks with every block in it,
 * no code anywhere he can see, a sentence and a press for each thing to fix,
 * nothing he has to read too small to read, and the page before it whole.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { computeFilm } from "../src/film-plan.ts";
import { playerShots } from "../src/film-player.ts";
import { sampleFilmPlan } from "../src/film-store.ts";
import { FILM_PAGE_CSS } from "../src/ui/film-page-css.ts";
import { blockName, fixesOf, isCode, isPageView, longSays, newPage, PAGE_COOKIE, type PageParts } from "../src/ui/pages/film-page.ts";
import { renderFilm } from "../src/ui/pages/film.ts";

const plan = sampleFilmPlan(), film = computeFilm(plan), playing = playerShots(film), blocks = film.sections.flatMap((s) => s.blocks);
const page = (more: object = {}): string => renderFilm({ projectId: "p1", title: "t", plan, rules: [], playing, page: true, ...more } as never);
const seen = (html: string): string => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ");

test("the new page opens unless this browser went back to the one before", () => {
  assert.deepEqual([null, "a=1", `x=1; ${PAGE_COOKIE}=old; y=2`, `${PAGE_COOKIE}=new`, `${PAGE_COOKIE}=older`].map(newPage), [true, true, false, true, true]);
  assert.deepEqual(["fix", "library", "whole", "rules", undefined].map(isPageView), [true, true, true, false, false]);
});

test("ACCEPTANCE: every block of the film is in the one list, in order, once, with one open", () => {
  const html = page(), at = [...html.matchAll(/<article class="fb [^"]*" data-shot="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(at, film.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`)));
  assert.equal(html.match(/class="fb film-shot is-open"/g)!.length, 1);
  assert.equal(page({ lens: "script" }).match(/<article class="fb /g)!.length, blocks.length, "Script is the same list");
  assert.equal([...page({ view: "whole" }).matchAll(/class="fwh-block"/g)].length, blocks.length);
  for (const id of ['id="now"', 'id="talk"', 'id="film-strip"']) assert.ok(html.includes(id), id);
});

test("ACCEPTANCE: a label off somebody's own list is never what a block is called", () => {
  for (const c of ["K4b", "C8", "HC2", "RY3", "KH3 part 1", "B1 part 2", "C27", "12"]) assert.ok(isCode(c), c);
  for (const c of ["Apollo 11", "The yard", "V-2 rocket", "NASA", "A map of Kansas", "Mars"]) assert.ok(!isCode(c), c);
  const b = { ...blocks[0], picture: { ...blocks[0].picture, what: "K4b" }, sound: { ...blocks[0].sound, mode: "sync", text: "And luckily, I just bought a new hand cart to help me with this." } } as never;
  assert.equal(blockName(b, undefined), "“And luckily, I just bought a new hand cart…”");
  assert.equal(blockName({ ...blocks[0], picture: { ...blocks[0].picture, what: "One" } } as never, undefined, "One") === "One", false, "nor by the name of the part it is in");
  const coded = structuredClone(plan) as typeof plan;
  for (const s of coded.sections) for (const x of s.blocks) x.picture.what = "KH3 part 1";
  const f = computeFilm(coded), shots = playerShots(f);
  for (const v of [{}, { view: "whole" }, { view: "fix" }, { view: "library" }]) assert.doesNotMatch(seen(renderFilm({ projectId: "p1", title: "t", plan: coded, rules: [], playing: shots, page: true, ...v } as never).replace(/<div class="now-label"[\s\S]*?<\/div>/g, "").replace(/<aside class="film-now"[\s\S]*?<\/aside>/, "")), /KH3/, JSON.stringify(v));
});

const parts = (more: Partial<PageParts> = {}): PageParts => ({ projectId: "p1", title: "t", film, shots: new Map(playing.map((x) => [`${x.section}:${x.shot - 1}`, x])), music: false, findable: new Set(), ways: new Map(), takes: new Map(), findings: [], news: [], waiting: 0, fits: new Set(), facts: false, ...more });
test("ACCEPTANCE: each thing to fix is a sentence with somewhere to press, and the bar counts the same things", () => {
  const ref = "s1:0", was = `${film.sections[1].id}:0`;
  const f = fixesOf(parts({ news: ["Scout couldn’t find a picture for one block."], waiting: 2, findings: [{ kind: "again", name: "The same moment twice", text: "1 clip uses a moment.", items: [{ ref, was, startS: 0, label: "K4b", note: "the same as scene 8, shot 11" }] }] }));
  assert.ok(f.length >= 4);
  assert.ok(f.some((x) => x.name === "2 new pictures to look at" && x.press.includes("/film/look")));
  assert.ok(f.some((x) => /lines? (?:isn’t|aren’t) recorded/.test(x.name) && x.press.includes("data-record")));
  const twice = f.find((x) => x.name === "The same moment twice")!;
  assert.equal(twice.body!.match(/<figure>/g)!.length, 2, "both pictures, side by side");
  assert.doesNotMatch(twice.body!, /scene 8|K4b/);
  assert.ok(twice.body!.includes(`/film/shot?at=${encodeURIComponent(ref)}`));
  const html = page({ view: "fix" }), n = /<h2 data-content>(\d+) things? to fix/.exec(html)![1];
  assert.ok(html.includes(`aria-current="page" data-content>${n} thing`), "the bar says the same number");
  assert.equal(html.match(/<article class="fx"/g)!.length, Number(n));
});

test("nothing drawn for this page is under 13px, and the one page has a way to everything: recording first, and no link to any page before it (decision 213)", () => {
  const small = [...FILM_PAGE_CSS.replace(/\[style\*="[^"]*"\]/g, "").matchAll(/font-size:([\d.]+)px/g)].map((m) => Number(m[1])).filter((n) => n < 13);
  assert.deepEqual(small, []);
  const html = page();
  for (const to of ["/p/p1/turn", "lens=library", "lens=rules", "lens=whole", "lens=timeline", "/film/export", "/film/script", "/film/fill"]) assert.ok(html.includes(to), to);
  for (const p of [html, page({ page: false }), page({ view: "fix" })]) assert.doesNotMatch(p, /new page|page before|data-film-page/i);
  assert.doesNotMatch(html + page({ view: "fix" }), /lens=todo|sitting/i, "what is left to do is in one place");
  const n = Number(/Record (\d+) lines/.exec(html)![1]);
  assert.equal(n, film.sections.flatMap((s) => s.blocks).filter((b) => b.sound.mode === "vo" && b.sound.status !== "rec" && b.sound.text.trim()).length);
  assert.match(html, /<a class="fp-record" data-record href="\/p\/p1\/film\/booth">/);
  const fits = fixesOf(parts({ fits: new Set(["s1:0"]) })).find((x) => /footage that fits/.test(x.name))!;
  assert.ok(fits.body!.includes(`/film/shot?at=${encodeURIComponent("s1:0")}`), "a block with footage for it is one press away");
});

test("a length is said the way somebody would say it", () => {
  assert.deepEqual([4, 1, 60, 125, 6 * 60].map(longSays), ["4 seconds", "1 second", "60 seconds", "2 minutes", "6 minutes"]);
});
