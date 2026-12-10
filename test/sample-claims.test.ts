/**
 * THE SAMPLE FILM'S CLAIMS, AND HOW A SOURCE STANDS.
 *
 * Acceptance in the person's terms: open the sample, switch "Check the
 * facts" on, and the Argument tab is the canvas's fact-check — each claim on
 * the line that makes it, with its source by name and the canvas's word for
 * how it stands: Confirmed, Secondary only, Attributed. And backing a claim
 * of your own, you say which of the three your source is, and a book with
 * no link is a source.
 *
 * Underneath: invariant 4 — every claim keeps its receipt, and a source
 * nobody here opened is never said to have been checked, whatever it is
 * called.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { CLAIMS, SEQ } from "../src/canvas-film.js";
import { parseSectionRule, PlanShapeError, type Receipt, type SectionRule } from "../src/film-plan.ts";
import { SAMPLE_CLAIMS, sampleClaims } from "../src/sample-claims.ts";
import { filmFrom, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan, saveFilmPlan, seedSampleClaims, setClaim, switchWide } from "../src/film-store.ts";
import { claimsOf, claimStat, readReceipt, receiptProblem, receiptSays, RECEIPT_PROBLEMS, STANDING_ASKS, STANDING_SAYS, standingOf } from "../src/film-claims.ts";
import { receiptStale, seedWords, verdictOf } from "../src/film-drawings.ts";
import { filmPackage } from "../src/film-export.ts";
import { playerShots } from "../src/film-player.ts";
import { setWide, WIDE_DEFAULT } from "../src/film-wide.ts";
import { argumentLens } from "../src/ui/pages/film-lenses.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
const plan = sampleFilmPlan();
const seeds = sampleClaims();
const asRules = (): SectionRule[] => seeds.map((c, k) => ({ ...c.rule, id: `c${k}`, on: true, at: k }));
const BOOK: Receipt = { url: "", says: "concerned with the old visual space of Newton", from: "Letters of Marshall McLuhan, p. 531", standing: "confirmed" };

test("each seed is a row its scene stands on, put on a line that is spoken; no row and no line twice", () => {
  assert.equal(SAMPLE_CLAIMS.length, 25);
  for (const [at, n] of SAMPLE_CLAIMS) {
    const [id, i] = at.split(":"), sec = SEQ.find((s) => s.id === id)!;
    assert.ok(sec.claims.includes(n), `${at}: the canvas hangs row ${n} on this scene`);
    assert.ok(["vo", "sync"].includes(String(sec.rows[Number(i)][4])), `${at} has words`);
  }
  assert.equal(new Set(SAMPLE_CLAIMS.map(([at]) => at)).size, 25, "a line has one receipt");
  assert.equal(new Set(SAMPLE_CLAIMS.map(([, n]) => n)).size, 25);
  /* The rows no one line makes, by number: a row added to the canvas shows up here until somebody places it. */
  const seeded = new Set(SAMPLE_CLAIMS.map(([, n]) => n));
  assert.deepEqual(CLAIMS.map((c) => c[0]).filter((n) => !seeded.has(n)), [3, 4, 10, 19, 22, 26, 30, 31, 34]);
});

test("a seed carries the canvas's own words: what was checked, the source by name, and how it stands", () => {
  const of = (n: number) => seeds[SAMPLE_CLAIMS.findIndex(([, r]) => r === n)];
  assert.deepEqual(of(2).rule.receipt, { url: "", says: CLAIMS[1][1], from: "Letters of Marshall McLuhan, p. 531", standing: "confirmed" });
  assert.equal(of(1).rule.receipt!.standing, "attributed");
  assert.equal(of(7).rule.receipt!.standing, "secondary");
  assert.equal(of(9).line, "In March 1965 America watched Ranger 9 fall into a crater, live. Five thousand eight hundred pictures in eighteen minutes, each one closer.");
  assert.equal(of(9).rule.text, "“Live, then dead”, shot 1: a claim, backed by NASA Photojournal.");
  /* Every one goes through the closed schema, and comes out as it went in. */
  for (const c of seeds) assert.deepEqual(parseSectionRule(c.rule, "r", true, 3).receipt, c.rule.receipt);
  const tally = { confirmed: 0, secondary: 0, attributed: 0 };
  for (const c of seeds) tally[c.rule.receipt!.standing!]++;
  assert.deepEqual(tally, { confirmed: 18, secondary: 6, attributed: 1 });
});

test("the sample told to check its facts gets the canvas's fact-check, once; they are the film's claims, each on its line", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const count = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_rules WHERE project_id = ?").get(id) as { n: number }).n;
  assert.equal(count(), 0, "nothing until the film checks its facts: no rule about something the film isn't doing");
  assert.equal(await switchWide(db, id, "captions", true, 50), true);
  assert.equal(count(), 0, "another rule switched brings nothing");
  assert.equal(await switchWide(db, id, "facts", true, 100), true);
  assert.equal(count(), 25);
  await switchWide(db, id, "facts", false, 200);
  await switchWide(db, id, "facts", true, 300);
  assert.equal(await switchWide(db, id, "facts", true, 400), false, "already on");
  assert.equal(count(), 25, "off and on again adds nothing");
  const rules = await getFilmRules(db, id, 3);
  assert.deepEqual(rules.map((r) => `${r.section}:${r.block}`), SAMPLE_CLAIMS.map(([at]) => at), "the rules are in the film's order too, as they read down the Rules list");
  const claims = claimsOf(filmFrom((await getFilmPlan(db, id))!, { rules }), rules);
  assert.equal(claimStat(claims), "25 claims · 25 sourced · 0 unsourced");
  assert.deepEqual(claims.map((c) => `${c.ref.section}:${c.ref.i}`), SAMPLE_CLAIMS.map(([at]) => at), "in film order");
  for (const [k, c] of claims.entries()) assert.equal(c.line, seeds[k].line);
});

test("only a sample, only where nobody has marked a claim, only on a line that still says what the canvas's says", async () => {
  /* A film of the person's own that happens to say the same lines is not the sample. */
  const a = fresh();
  await saveFilmPlan(a.db, "own", plan);
  await switchWide(a.db, "own", "facts", true);
  assert.equal((await getFilmRules(a.db, "own", 3)).length, 0);
  /* Switching the rule off is not what brings them: a sample already checking its facts, switched off, gets nothing. */
  await saveFilmPlan(a.db, "on", plan, { sample: true });
  await setWide(a.db, "on", "facts", true, 10);
  assert.equal(await switchWide(a.db, "on", "facts", false, 20), true);
  assert.equal((await getFilmRules(a.db, "on", 3)).length, 0);
  /* A copy of an older sample is still a sample. */
  await saveFilmPlan(a.db, "old", plan, { sample: true });
  a.raw.prepare("UPDATE film_plans SET sample = 1 WHERE project_id = 'old'").run();
  assert.equal(await seedSampleClaims(a.db, "old"), 25);
  /* One the person marked a claim on, even one they took back: theirs. */
  const b = fresh();
  await saveFilmPlan(b.db, "p", plan, { sample: true });
  await setClaim(b.db, "p", plan, { section: "s3", i: 1 }, { claim: true });
  await setClaim(b.db, "p", plan, { section: "s3", i: 1 }, { claim: false });
  assert.equal(await seedSampleClaims(b.db, "p"), 0);
  assert.equal((await getFilmRules(b.db, "p", 3)).length, 1);
  /* A line that no longer says what the canvas's says takes no claim; the rest do. */
  const c = fresh();
  const mine = structuredClone(plan);
  const s9 = mine.sections.find((s) => s.id === "s9")!;
  s9.blocks[0].sound = { ...s9.blocks[0].sound, text: "Something else entirely." } as typeof s9.blocks[0]["sound"];
  await saveFilmPlan(c.db, "p", mine, { sample: true });
  assert.equal(await seedSampleClaims(c.db, "p"), 24);
  assert.ok(!(await getFilmRules(c.db, "p", 3)).some((r) => r.section === "s9"));
  /* And a film with no plan is nothing to seed. */
  assert.equal(await seedSampleClaims(c.db, "nobody"), 0);
});

test("a receipt says where it is: a link, or a name; and how it stands is one of three or not said", () => {
  const rule = (receipt: unknown) => ({ kind: "claim", section: "s1", block: 2, receipt });
  assert.deepEqual(parseSectionRule(rule(BOOK), "r", true, 3).receipt, BOOK);
  assert.deepEqual(parseSectionRule(rule({ url: "https://a.b", says: "w", standing: "attributed" }), "r", true, 3).receipt, { url: "https://a.b", says: "w", from: "", standing: "attributed" });
  for (const bad of [{ url: "", says: "w" }, { url: "", says: "w", from: "  " }, { url: "a.b", says: "w", from: "A book" }, { ...BOOK, standing: "proven" }, { ...BOOK, standing: "" }, { ...BOOK, says: " " }])
    assert.throws(() => parseSectionRule(rule(bad), "r", true, 3), PlanShapeError, JSON.stringify(bad));
  /* As typed. */
  assert.deepEqual(readReceipt({ url: "", says: " the words ", from: " A book, p. 3 ", standing: "secondary" }), { receipt: { url: "", says: "the words", from: "A book, p. 3", standing: "secondary" } });
  assert.deepEqual(readReceipt({ url: "", says: "the words", from: "" }), { problem: RECEIPT_PROBLEMS.where });
  assert.deepEqual(readReceipt({ url: "a.b", says: "the words", from: "A book" }), { problem: RECEIPT_PROBLEMS.link }, "a link that isn't one is not waved through because a name came with it");
  assert.deepEqual(readReceipt({ url: "", says: "", from: "A book" }), { problem: RECEIPT_PROBLEMS.words });
  assert.deepEqual(readReceipt({ url: "https://a.b", says: "w", from: "", standing: "proven" }), { receipt: { url: "https://a.b", says: "w", from: "" } }, "a standing that isn't one is not said");
  assert.equal(readReceipt({ url: "https://a.b", says: "w", standing: "" })!.hasOwnProperty("problem"), false);
  assert.deepEqual([standingOf("confirmed"), standingOf("Confirmed"), standingOf(undefined)], ["confirmed", undefined, undefined]);
  /* The page is sent back with a name, and the name finds its sentence. */
  assert.deepEqual([receiptProblem("where"), receiptProblem("link"), receiptProblem("words"), receiptProblem("toString"), receiptProblem(undefined)].map((s) => s && s.slice(0, 12)), ["Say where th", "A source nee", "Say which wo", null, null]);
  /* Who checked: a name with no link is said to be that, and nobody's word makes it checked. */
  assert.equal(receiptSays(BOOK), "Named with no link, not checked by Aldershot.");
  assert.equal(receiptSays({ ...BOOK, url: "https://a.b" }), "Your source, not checked by Aldershot.");
  assert.equal(receiptSays({ ...BOOK, find: "l1" }), "Scout checked the words are there.");
});

test("the Argument tab and the shot's page say how a source stands, and a source with no link is not a link", () => {
  const rules = asRules();
  const claims = claimsOf(filmFrom(plan, { rules }), rules);
  const html = argumentLens("p1", claims);
  assert.equal(html.split('data-standing="confirmed"').length - 1, 18);
  assert.equal(html.split('data-standing="secondary"').length - 1, 6);
  assert.equal(html.split('data-standing="attributed"').length - 1, 1);
  assert.match(html, /data-standing="secondary"[^>]*>Secondary only<\/span>/);
  assert.ok(html.includes(">Letters of Marshall McLuhan, p. 531</span>") && !html.includes('href=""'), "a name, not a link to nowhere");
  assert.ok(html.includes("Named with no link, not checked by Aldershot."));
  /* A source with a link and nothing said about it: the link, and no word for how it stands. */
  const linked = argumentLens("p1", [{ ...claims[0], receipt: { url: "https://a.b/c", says: "w", from: "Who" } }]);
  assert.ok(linked.includes('href="https://a.b/c"') && !linked.includes("data-standing"));
  /* The shot's page: what stands, then the form asking which of the three, with the one that stands chosen. */
  const film = filmFrom(plan, { rules });
  const sec = film.sections.find((s) => s.id === "s3")!;
  const base = { projectId: "p1", film, section: sec, i: 0, drawings: [], edited: false, oldTake: false };
  const page = renderShot({ ...base, claim: { on: true, receipt: BOOK, finds: [] } });
  assert.match(page, /data-standing="confirmed"[^>]*>Confirmed<\/span>/);
  assert.ok(!page.includes('href=""'));
  assert.match(page, /<select id="claim-standing" name="standing"/);
  for (const k of ["confirmed", "secondary", "attributed"] as const) assert.ok(page.includes(`<option value="${k}"${k === "confirmed" ? " selected" : ""}>${STANDING_ASKS[k]}</option>`), k);
  assert.ok(page.includes('<option value="">Not said</option>'));
  assert.ok(page.includes('name="from" type="text" maxlength="200" value="Letters of Marshall McLuhan, p. 531"'), "the form comes back with what stands, so saving it again saves the same");
  const none = renderShot({ ...base, claim: { on: true, receipt: { url: "https://a.b", says: "w", from: "" }, finds: [] } });
  assert.ok(none.includes('<option value="" selected>Not said</option>') && !none.includes("data-standing"));
  /* One of Scout's finds is not the person's to call anything: the form doesn't come back saying it is. */
  const scout = renderShot({ ...base, claim: { on: true, receipt: { ...BOOK, url: "https://a.b", find: "l1" }, finds: [{ id: "l1", says: "x", from: "y" }] } });
  assert.ok(scout.includes('<option value="" selected>Not said</option>'));
  assert.deepEqual(Object.values(STANDING_SAYS), ["Confirmed", "Secondary only", "Attributed"]);
});

test("a drawn receipt: somebody's say-so reads Attributed, and nobody's word reads Checked", () => {
  assert.equal(verdictOf({ ...BOOK, standing: "attributed" }), "Attributed");
  assert.equal(verdictOf(BOOK), "Single", "confirmed by the person's word is one source on a viewer's screen");
  assert.equal(verdictOf({ ...BOOK, standing: "attributed", find: "l1" }), "Checked");
  assert.equal(seedWords("receipt", "A line.", "what", { ...BOOK, standing: "attributed" }).verdict, "Attributed");
  const drawn = { design: "receipt", words: { verdict: "Single" } } as unknown as Parameters<typeof receiptStale>[0];
  assert.deepEqual(receiptStale(drawn, { ...BOOK, standing: "attributed" }), { says: "single", now: "attributed" });
  assert.equal(receiptStale(drawn, BOOK), null);
});

test("the export: a named source goes out by name, with how it stands, and no empty line where a link would be", () => {
  const rules = asRules();
  const film = filmFrom(plan, { rules });
  const wide = { ...WIDE_DEFAULT, facts: true };
  const files = filmPackage("t", plan.claim, film, { claims: claimsOf(film, rules), wide, shots: playerShots(film, {}, wide) }, new Date("2026-12-10T00:00:00Z"));
  const rc = files.find((f) => f.name === "receipts.md")!.data;
  assert.ok(rc.includes("“1977 letter: NASA “concerned with the old visual space of Newton””  \nLetters of Marshall McLuhan, p. 531  \nConfirmed. Named with no link, not checked by Aldershot.\n"), rc.slice(0, 600));
  assert.ok(rc.includes("Attributed. Named with no link") && rc.includes("Secondary only. Named with no link"));
  const m = JSON.parse(files.find((f) => f.name === "manifest.json")!.data) as { shots: Array<{ claim: null | { url: string | null; standing: string | null; from: string } }> };
  const backed = m.shots.filter((s) => s.claim);
  assert.equal(backed.length, 25);
  assert.deepEqual(backed[1].claim, { backed: true, says: CLAIMS[1][1], from: "Letters of Marshall McLuhan, p. 531", url: null, standing: "confirmed", checkedBy: "nobody here" });
  /* The edit's markers name the source where there is no link to give. */
  const xml = files.find((f) => f.name === "edit.xml")!.data;
  assert.ok(xml.includes("(Letters of Marshall McLuhan, p. 531)") && !xml.includes("()"), "on the claim's marker");
  assert.ok(xml.includes("” — Letters of Marshall McLuhan, p. 531<") && !xml.includes("” — <"), "and in the shot's own notes");
});
