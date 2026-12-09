/**
 * LINES THAT LOOK LIKE CLAIMS (src/film-claim-looks.ts).
 *
 * In the person's terms: under To do, the lines with a year, a figure, a
 * "first" or someone's words in them that nobody has marked, each saying
 * why it is listed; Mark it goes to the shot's claim box; Not a claim takes
 * it off the list until the line is rewritten.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { claimLooks, claimRefusals, maybeClaims, refuseClaim } from "../src/film-claim-looks.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import type { SectionRule } from "../src/film-plan.ts";
import { todo, todoStat } from "../src/film-todo.ts";
import { MAYBE_NAME, MAYBE_WHY, todoLens } from "../src/ui/pages/film-lenses.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const plan = sampleFilmPlan();
const film = filmFrom(plan, {});

test("ACCEPTANCE: why a line looks like a claim, as a sentence — and a line with nothing checkable on its face doesn't", () => {
  const cases: Array<[string, string | null]> = [
    ["It was published in 1634, after he died.", "It has a year in it."],
    ["By the 1960s everyone had one.", "It has a year in it."],
    ["Nine probes failed before one landed.", null],
    ["9 probes failed before one landed.", "It has a figure in it."],
    ["It cost two million to build.", "It has a figure in it."],
    ["Half of them never came back.", "It has a figure in it."],
    ["Forty per cent were gone by spring.", "It has a figure in it."],
    ["The minister said it would be finished by summer.", "It says what someone said."],
    ["According to the report, nobody checked.", "It says what someone said."],
    ["People call it the first science fiction.", "It says first, only, most or never."],
    ["It is the only bridge of its kind.", "It says first, only, most or never."],
    ["Nobody had ever seen the far side.", null],
    ["So go outside and look up.", null],
    ["", null],
    ["   ", null],
  ];
  for (const [line, why] of cases) assert.equal(claimLooks(line), why, line);
  /* One reason a line, the first that applies: a year before a figure before words reported before a first. */
  assert.equal(claimLooks("In 1957 he said it was the first of 3."), "It has a year in it.");
  assert.equal(claimLooks("He said it was the first of 3."), "It has a figure in it.");
  assert.equal(claimLooks("He said it was the first."), "It says what someone said.");
  /* Whole words: "firstly" and "saidly" aren't "first" and "said"; a figure inside a word still is one. */
  assert.equal(claimLooks("The thirsty man wrote nothing down, onlyish."), "It says what someone said.");
  assert.equal(claimLooks("A recording of the sea."), null);
  assert.equal(claimLooks("It is commonly seen."), null);
  assert.equal(claimLooks("The B52 flew over."), "It has a figure in it.");
});

test("the film's suggestions: spoken lines nobody has decided about; a claim rule on or off is a decision; a refusal lasts until the line changes", () => {
  const all = maybeClaims(film, []);
  assert.ok(all.length >= 3, "the sample film was meant to have several lines that look like claims");
  for (const m of all) {
    const b = film.sections.find((s) => s.id === m.ref.section)!.blocks[m.ref.i];
    assert.ok(b.sound.mode === "vo" || b.sound.mode === "sync");
    assert.equal(m.line, b.sound.text);
    assert.equal(m.why, claimLooks(b.sound.text));
    assert.equal(m.scene, film.sections.find((s) => s.id === m.ref.section)!.title);
  }
  /* In film order. */
  const order = film.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`));
  const at = all.map((m) => order.indexOf(`${m.ref.section}:${m.ref.i}`));
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  /* Music and silence say nothing to check, whatever their note in the plan reads like. */
  const noted = structuredClone(plan);
  const music = noted.sections.flatMap((s) => s.blocks).find((b) => b.sound.mode === "breathe")!;
  music.sound.text = "Music from 1969, the first of its kind";
  assert.equal(maybeClaims(filmFrom(noted, {}), []).length, all.length);
  /* Marked as a claim: no longer a suggestion. Said not to be one (the rule switched off): not one either. */
  const first = all[0];
  const rule = (on: boolean): SectionRule => ({ id: "c1", on, kind: "claim", section: first.ref.section, block: first.ref.i, at: 1 });
  assert.equal(maybeClaims(film, [rule(true)]).some((m) => m.ref.section === first.ref.section && m.ref.i === first.ref.i), false);
  assert.equal(maybeClaims(film, [rule(false)]).some((m) => m.ref.section === first.ref.section && m.ref.i === first.ref.i), false);
  assert.equal(maybeClaims(film, [rule(true)]).length, all.length - 1);
  /* Refused in its own words: gone. Refused in other words (the line was rewritten since): back. */
  const k = `${first.ref.section}:${first.ref.i}`;
  assert.equal(maybeClaims(film, [], new Map([[k, new Set([first.line])]])).length, all.length - 1);
  assert.equal(maybeClaims(film, [], new Map([[k, new Set(["What the line used to say."])]])).length, all.length);
  /* Another shot's refusal of the same words isn't this shot's. */
  assert.equal(maybeClaims(film, [], new Map([["s99:0", new Set([first.line])]])).length, all.length);
});

test("refusals are kept with the line's words, once, for that film", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  assert.equal((await claimRefusals(db, "p1")).size, 0);
  await refuseClaim(db, "p1", "s1:0", "A line.", 1);
  await refuseClaim(db, "p1", "s1:0", "A line.", 2);
  await refuseClaim(db, "p1", "s1:0", "The line, rewritten.", 3);
  await refuseClaim(db, "p2", "s1:0", "Another film's.", 4);
  const no = await claimRefusals(db, "p1");
  assert.deepEqual([...no.get("s1:0")!].sort(), ["A line.", "The line, rewritten."]);
  assert.equal(no.size, 1);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_claim_no").get() as { n: number }).n, 3);
});

test("ACCEPTANCE: under To do, with why, Mark it and Not a claim — and not counted among the things between you and the film", () => {
  const maybes = maybeClaims(film, []);
  const html = todoLens("p1", film, new Set(), new Set(), undefined, new Map(), new Set(), maybes);
  assert.ok(html.includes(MAYBE_NAME) && html.includes(MAYBE_WHY));
  const m = maybes[0], at = encodeURIComponent(`${m.ref.section}:${m.ref.i}`);
  assert.ok(html.includes(`<a href="/p/p1/film/shot?at=${at}#claim" style="flex:none`) && />Mark it<\/a>/.test(html));
  assert.ok(html.includes(`<form method="post" action="/p/p1/film/claim/no" style="flex:none;margin:0"><input type="hidden" name="at" value="${m.ref.section}:${m.ref.i}">`));
  assert.equal((html.match(/>Not a claim<\/button>/g) || []).length, maybes.length);
  assert.ok(html.includes(`· ${m.why}`));
  /* The count over the list is the list's, with or without suggestions. */
  const groups = todo(film);
  const stat = todoStat(film, groups);
  assert.ok(html.includes(stat.replace(/&/g, "&amp;")));
  assert.ok(todoLens("p1", film, new Set()).includes(stat.replace(/&/g, "&amp;")));
  /* None: no block. */
  assert.doesNotMatch(todoLens("p1", film, new Set()), /Might be claims/);
  /* A line's words are written as text. */
  const sly = todoLens("p1", film, new Set(), new Set(), undefined, new Map(), new Set(), [{ ...m, line: "In 1999 <b>he</b> said & left" }]);
  assert.ok(sly.includes("“In 1999 &lt;b&gt;he&lt;/b&gt; said &amp; left”") && !sly.includes("<b>he</b>"));
});

test("only while the film checks its facts; the route reads the line from the film, not from the page", () => {
  const page = (facts: boolean) => renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens: "todo", wide: { facts, credits: true, captions: true, strict: false } as never });
  assert.match(page(true), /Might be claims/);
  assert.doesNotMatch(page(false), /Might be claims/);
  /* The person's refusals reach the page. */
  const first = maybeClaims(film, [])[0];
  const refused = renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens: "todo", wide: { facts: true, credits: true, captions: true, strict: false } as never, notClaims: new Map([[`${first.ref.section}:${first.ref.i}`, new Set([first.line])]]) });
  assert.equal((refused.match(/>Not a claim<\/button>/g) || []).length, maybeClaims(film, []).length - 1);
  const src = readFileSync("src/index.ts", "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/claim/no"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /const line = ref && plan \? \(await filmNow\(c\.env\.DB, project\.id, plan\)\)\.film\.sections\.find\(\(s\) => s\.id === ref\.section\)\?\.blocks\[ref\.i\]\?\.sound\.text : undefined;\s+if \(ref && line\) await refuseClaim\(c\.env\.DB, project\.id, `\$\{ref\.section\}:\$\{ref\.i\}`, line\);/);
  assert.doesNotMatch(body, /f\.line|f\.said/);
  assert.match(src, /notClaims: lens === "todo" \? await claimRefusals\(c\.env\.DB, project\.id\) : undefined,/);
});
