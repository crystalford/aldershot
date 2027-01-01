/**
 * CHECK THE FACTS — claims, and what backs them.
 *
 * Acceptance in the person's terms: switch "Check the facts" on, say which
 * lines claim something, and give each its source — one of Scout's finds, or
 * a link of your own with the words that back it. The Argument tab lists
 * every claim with what stands behind it, and a claim with nothing behind it
 * says so and keeps its scene from being done. Underneath: invariant 4 —
 * every claim keeps its receipt, "nothing backs this" is a reachable answer,
 * and a source nobody here opened is never said to have been checked.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseSectionRule, PlanShapeError, type Receipt, type SectionRule } from "../src/film-plan.ts";
import { filmFrom, filmNow, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan, setClaim } from "../src/film-store.ts";
import { claimsOf, claimStat, readReceipt, receiptFromFind, receiptSays, unbacked } from "../src/film-claims.ts";
import { sectionNeed } from "../src/film-needs.ts";
import { todo, todoStat } from "../src/film-todo.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { setWide, WIDE_DEFAULT, WIDE_TEXT } from "../src/film-wide.ts";
import type { FilmTake } from "../src/film-takes.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { argumentLens } from "../src/ui/pages/film-lenses.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The canvas says film; the word is video now (decision 215). */
const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8").replace(/(?<!to )\b(f)ilm(s?)\b(?=[^"]*")/gi, (_, f, n) => (f === "F" ? "Video" : "video") + n);
const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const R: Receipt = { url: "https://example.org/letter", says: "purely rear-view mirror", from: "McLuhan, a letter, 1977" };
const claim = (at: number, section: string, block: number, receipt?: Receipt, on = true): SectionRule => ({ id: `c${at}`, on, kind: "claim", section, block, at, ...(receipt ? { receipt } : {}) });
const FACTS = { ...WIDE_DEFAULT, facts: true };
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};

test("the rule: off by default, in the canvas's words", () => {
  assert.equal(WIDE_DEFAULT.facts, false);
  assert.ok(studio.includes(`"${WIDE_TEXT.facts.name}"`) && studio.includes(WIDE_TEXT.facts.line));
});

test("a claim rule is closed: a receipt says where it is, and which words back the line", () => {
  assert.equal(parseSectionRule({ kind: "claim", section: "s1", block: 2 }, "r", true, 3).receipt, undefined, "a claim with nothing behind it is a claim");
  assert.deepEqual(parseSectionRule({ kind: "claim", section: "s1", block: 2, receipt: { url: " https://a.b/c ", says: " the words ", from: " Who " } }, "r", true, 3).receipt, { url: "https://a.b/c", says: "the words", from: "Who" });
  assert.equal(parseSectionRule({ kind: "claim", section: "s1", block: 2, receipt: { url: "https://a.b", says: "w", find: "l1" } }, "r", true, 3).receipt!.find, "l1");
  for (const bad of [
    { kind: "claim", section: "s1", block: 2, receipt: { url: "a.b/c", says: "w" } },
    { kind: "claim", section: "s1", block: 2, receipt: { url: "javascript:alert(1)", says: "w" } },
    { kind: "claim", section: "s1", block: 2, receipt: { url: "https://a.b", says: "  " } },
    { kind: "claim", section: "s1", block: 2, receipt: { url: "https://a.b", says: "w", checked: true } },
    { kind: "claim", section: "s1", block: 2, receipt: "https://a.b" },
    { kind: "claim", section: "s1", block: 2, line: "x" },
    { kind: "claim", section: "s1" },
  ]) assert.throws(() => parseSectionRule(bad, "r", true, 3), PlanShapeError, JSON.stringify(bad));
});

test("the film's claims: the newest word on each, in film order, and only on lines the film has", () => {
  const quiet = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "breathe")!;
  const rules = [
    claim(5, "s4", 0),
    claim(1, "s3", 1),
    claim(9, "s3", 1, R),
    claim(12, "s5", 2, R, false),
    claim(13, quiet.s.id, quiet.i),
    claim(14, "nope", 0),
    claim(15, "s3", 99),
  ];
  const claims = claimsOf(film, rules);
  assert.deepEqual(claims.map((c) => [`${c.ref.section}:${c.ref.i}`, c.receipt?.says ?? null]), [["s3:1", "purely rear-view mirror"], ["s4:0", null]]);
  assert.deepEqual([claims[0].line, claims[0].scene, claims[0].startS], [film.sections[2].blocks[1].sound.text, film.sections[2].title, film.sections[2].blocks[1].startS]);
  /* The later rule wins even when it takes the receipt away. */
  assert.equal(claimsOf(film, [claim(1, "s3", 1, R), claim(2, "s3", 1)])[0].receipt, null);
  assert.deepEqual([...unbacked(claims)], ["s4:0"]);
  assert.equal(claimStat(claims), "2 claims · 1 sourced · 1 unsourced");
  assert.equal(claimStat(claims.slice(0, 1)), "1 claim · 1 sourced · 0 unsourced");
  assert.doesNotMatch(claimStat(claims), /%/);
});

test("who checked it is said, and never more than is true", () => {
  assert.equal(receiptSays(R), "Your source, not checked by Aldershot.");
  const find = { ref: { section: "s2", i: 1 }, ledgerId: "l1", at: 1, url: "https://y/watch?v=a", title: "Man in Space", channel: "Disney", quote: "we will go to the moon", startS: 61 };
  const r = receiptFromFind(find, "https://y/watch?v=a&t=61s");
  assert.deepEqual(r, { url: "https://y/watch?v=a&t=61s", says: "we will go to the moon", from: "Man in Space · Disney", find: "l1" });
  assert.equal(receiptSays(r), "Scout checked the words are there.");
  /* As typed: nothing at all is no receipt; half a receipt says which half is missing. */
  assert.equal(readReceipt({ url: " ", says: "", from: "" }), null);
  assert.deepEqual(readReceipt({ url: "example.org", says: "words" }), { problem: "A source needs its link, starting with http." });
  assert.deepEqual(readReceipt({ url: "https://example.org/x", says: "  " }), { problem: "Say which words in the source back the line." });
  assert.deepEqual(readReceipt({ url: "https://example.org/x", says: " the\n words ", from: " Who " }), { receipt: { url: "https://example.org/x", says: "the words", from: "Who" } });
});

test("a scene isn't done until its claims are backed — and the claim is the last thing it asks for", () => {
  const take = (i: number): FilmTake => ({ id: `t${i}`, ref: { section: "s1", i }, r2Key: "k", durMs: 1, at: 20 + i, verdict: null, reason: null, measuredMs: null });
  const one = scriptToPlan({ title: "t", script: "A line that claims. Another line." });
  const keep: SectionRule = { id: "k", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 9 };
  const ready = filmFrom(one, { rules: [keep], takes: [take(0)] });
  const s = ready.sections[0];
  assert.equal(sectionNeed(s).kind, "done");
  assert.deepEqual(sectionNeed(s, new Set(), new Set(["s1:0"])), { kind: "claims", count: 1, says: "One claim has nothing behind it.", action: "Back it" });
  assert.equal(sectionNeed(s, new Set(), new Set(["s9:0"])).kind, "done", "another scene's claim is not this one's");
  /* A scene with work left says that first. */
  const raw = filmFrom(one, {}).sections[0];
  assert.equal(sectionNeed(raw, new Set(), new Set(["s1:0"])).kind, "fill");
  /* To do: listed once the shot needs nothing else, with the line; and the scene isn't counted ready. */
  const groups = todo(ready, new Set(), new Set(["s1:0"]));
  assert.deepEqual(groups.map((g) => [g.kind, g.name, g.action, g.items.map((it) => it.text)]), [["claim", "Claims with nothing behind them", "Back it", [`“${s.blocks[0].sound.text}”`]]]);
  assert.match(todoStat(ready, groups, new Set(), new Set(["s1:0"])), /^1 small thing between you and the whole video · 0 of 1 sections ready$/);
  assert.deepEqual(todo(filmFrom(one, {}), new Set(), new Set(["s1:0"])).map((g) => g.kind), ["fill"], "a shot still to fill says that, not its claim");
});

test("ACCEPTANCE: marked, backed, changed, and said not to be a claim — each a rule, only when something changes, nothing deleted", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  await setWide(db, id, "facts", true, 100);
  const p = (await getFilmPlan(db, id))!;
  const count = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n;
  const stands = async () => { const now = await filmNow(db, id, p); return claimsOf(now.film, now.rules); };
  const LINE = { section: "s3", i: 1 };

  assert.equal((await filmNow(db, id, p)).wide.facts, true);
  /* Marked, with nothing behind it: kept, and said. */
  assert.equal(await setClaim(db, id, p, LINE, { claim: true }, 1000), 1);
  assert.deepEqual((await stands()).map((c) => [c.ref, c.receipt]), [[LINE, null]]);
  assert.equal(await setClaim(db, id, p, LINE, { claim: true }, 1001), 0, "already so");
  /* Backed. */
  assert.equal(await setClaim(db, id, p, LINE, { claim: true, receipt: R }, 2000), 1);
  assert.deepEqual((await stands())[0].receipt, R);
  assert.equal(await setClaim(db, id, p, LINE, { claim: true, receipt: { ...R } }, 2001), 0, "the same receipt again writes nothing");
  assert.match((await getFilmRules(db, id, p.acts.length)).at(-1)!.text!, /shot 2: a claim, backed by McLuhan, a letter, 1977\.$/);
  /* A line with no words can't claim anything; a shot the film doesn't have, neither. */
  const quiet = p.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "breathe")!;
  assert.equal(await setClaim(db, id, p, { section: quiet.s.id, i: quiet.i }, { claim: true }), 0);
  assert.equal(await setClaim(db, id, p, { section: "nope", i: 0 }, { claim: true }), 0);
  /* Someone else's words can: a quote is a claim somebody made. */
  const sync = p.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "sync")!;
  assert.equal(await setClaim(db, id, p, { section: sync.s.id, i: sync.i }, { claim: true }, 3000), 1);
  assert.equal((await stands()).length, 2);
  /* Not a claim: switched off, both rules still there. */
  const before = count();
  assert.equal(await setClaim(db, id, p, LINE, { claim: false }), 2);
  assert.deepEqual((await stands()).map((c) => c.ref), [{ section: sync.s.id, i: sync.i }]);
  assert.equal(count(), before, "nothing is deleted");
  assert.equal(await setClaim(db, id, p, LINE, { claim: false }), 0);
});

test("the Argument lens: every claim with what stands behind it — or that nothing does", () => {
  const claims = claimsOf(film, [claim(1, "s3", 1, R), claim(2, "s4", 0), claim(3, "s7", 1, { ...R, find: "l1", url: 'https://x/"><script>y</script>' })]);
  const html = argumentLens("p1", claims);
  assert.ok(html.includes("The argument") && html.includes("3 claims · 2 sourced · 1 unsourced") && html.includes("What the video stands on."));
  assert.ok(studio.includes("The argument") && studio.includes("What the video stands on."));
  assert.ok(html.includes("“purely rear-view mirror”") && html.includes("McLuhan, a letter, 1977"));
  assert.equal(html.split("Your source, not checked by Aldershot.").length - 1, 1);
  assert.equal(html.split("Scout checked the words are there.").length - 1, 1);
  assert.equal(html.split("Nothing backs this yet.").length - 1, 1, "said as plainly as the rest");
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=s4%3A0#claim"[^>]*>Back it<\/a>/);
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=s3%3A1#claim"[^>]*>Change<\/a>/);
  assert.doesNotMatch(html, /<script>y/);
  for (const c of claims) assert.ok(html.includes(`data-play-from="${c.startS}"`));
  assert.ok(argumentLens("p1", []).includes("No line is marked as a claim yet."));
});

test("on the film page: Argument is on the bar only while the film checks its facts, and a scene's unbacked claim has its button", () => {
  const rules = [claim(1, "s3", 1)];
  const off = renderFilm({ projectId: "p1", title: "t", plan, rules });
  assert.doesNotMatch(off, />Argument<\/a>/);
  assert.ok(renderFilm({ projectId: "p1", title: "t", plan, rules, lens: "argument" }).includes("<details data-scene"), "asked for with the rule off, it is the video");
  const on = renderFilm({ projectId: "p1", title: "t", plan, rules, wide: FACTS });
  assert.match(on, /<a href="\/p\/p1\/film\?lens=argument"[^>]*>Argument<\/a>/);
  const arg = renderFilm({ projectId: "p1", title: "t", plan, rules, wide: FACTS, lens: "argument" });
  assert.ok(arg.includes("1 claim · 0 sourced · 1 unsourced") && !arg.split('<div class="film-main">')[1].includes("<details data-scene"));
  /* A scene with everything in and a claim unbacked: "Back it", to the claim on its shot. With the rule off, it is done. */
  const one = scriptToPlan({ title: "t", script: "A line that claims." });
  const done: SectionRule[] = [{ id: "k", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 9 }, claim(10, "s1", 0)];
  const takes: FilmTake[] = [{ id: "t", ref: { section: "s1", i: 0 }, r2Key: "k", durMs: 1, at: 20, verdict: null, reason: null, measuredMs: null }];
  const page = renderFilm({ projectId: "p1", title: "t", plan: one, rules: done, takes, wide: FACTS });
  assert.ok(page.includes("One claim has nothing behind it."));
  assert.match(page, /href="\/p\/p1\/film\/shot\?at=s1%3A0#claim"[^>]*>Back it<\/a>/);
  const plain = renderFilm({ projectId: "p1", title: "t", plan: one, rules: done, takes });
  assert.ok(plain.includes("Play it once, start to finish.") && !plain.includes("One claim has nothing behind it."));
});

test("on the shot page: the claim form only while the film checks its facts, on a line with words; what stands is said first", () => {
  const s1 = film.sections[2];
  const base = { projectId: "p1", film, section: s1, i: 1, drawings: [], edited: false, oldTake: false };
  assert.doesNotMatch(renderShot(base), /id="claim"/);
  const empty = renderShot({ ...base, claim: { on: false, receipt: null, finds: [] } });
  assert.match(empty, /<form id="claim" method="post" action="\/p\/p1\/film\/claim"/);
  assert.match(empty, /name="claim" value="1" style/, "not ticked");
  assert.doesNotMatch(empty, /Nothing backs this yet|name="find"/);
  const marked = renderShot({ ...base, claim: { on: true, receipt: null, finds: [{ id: "l1", says: "we will go", from: "Man in Space · Disney" }] } });
  assert.ok(marked.includes("Nothing backs this yet.") && marked.includes('name="claim" value="1" checked'));
  assert.ok(marked.includes('name="find" value="l1"') && marked.includes("“we will go”") && marked.includes("A source of my own"));
  const backed = renderShot({ ...base, claim: { on: true, receipt: R, finds: [] } });
  assert.ok(backed.includes("“purely rear-view mirror”") && backed.includes("Your source, not checked by Aldershot.") && backed.includes('value="https://example.org/letter"'));
  const scout = renderShot({ ...base, claim: { on: true, receipt: { ...R, find: "l1" }, finds: [{ id: "l1", says: "x", from: "y" }] } });
  assert.ok(scout.includes('name="find" value="l1" checked') && scout.includes("Scout checked the words are there."));
  assert.doesNotMatch(scout, /value="https:\/\/example.org\/letter"/, "a find's link isn't put in the box for a source of your own");
  assert.ok(renderShot({ ...base, claim: { on: false, receipt: null, finds: [], problem: "A source needs its link, starting with http." } }).includes('role="alert"'));
  /* A breath claims nothing. */
  const quiet = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "breathe")!;
  assert.doesNotMatch(renderShot({ ...base, section: quiet.s, i: quiet.i, claim: { on: false, receipt: null, finds: [] } }), /id="claim"/);
});
