/**
 * THE DOUBTER'S PATTERNS.
 *
 * In the person's terms: on the Argument tab you write what someone who
 * doesn't believe the film would say, tick the claims that answer it and
 * say how it stands. The row then says what that comes to — how many claims
 * answer it, whether any of them has nothing behind it, and, in red, when
 * the film says a doubt holds up or turns around and shows nothing for it.
 * The sample film arrives with the canvas's eight. A doubt is set aside and
 * brought back, never deleted.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { answersSay, DOUBT_CLAIMS_MAX, DOUBT_MAX, DOUBT_PROBLEMS, doubtProblem, doubtRows, doubtStat, readDoubt, STANDS, STANDS_ASKS, STANDS_SAYS, standsOf, type Doubt } from "../src/film-doubts.ts";
import { listDoubts, saveDoubt, seedSampleDoubts, setDoubtOn } from "../src/film-doubts-store.ts";
import { SAMPLE_DOUBTS, sampleDoubts } from "../src/sample-doubts.ts";
import { SAMPLE_CLAIMS } from "../src/sample-claims.ts";
import type { Claim } from "../src/film-claims.ts";
import type { Receipt } from "../src/film-plan.ts";
import { argumentLens } from "../src/ui/pages/film-lenses.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const receipt = { url: "", says: "the words", from: "NASA JPL", standing: "confirmed" } as Receipt;
const claim = (section: string, i: number, line: string, r: Receipt | null = receipt, startS = 0): Claim => ({ ref: { section, i }, startS, line, scene: section, receipt: r });
const doubt = (id: string, text: string, stands: Doubt["stands"], claims: string[], at = 1, on = true): Doubt => ({ id, text, stands, claims, on, at });
const CLAIMS = [claim("s1", 0, "Kepler wrote a journey to the Moon.", receipt, 10), claim("s2", 1, "The rocket equation came from a reader of Verne.", null, 40), claim("s3", 0, "The V-2 wore the film’s logo.", receipt, 70)];

test("the three ways a doubt stands are the canvas's, each said and each asked with what it means", () => {
  assert.deepEqual([...STANDS], ["holds", "turns", "open"]);
  assert.deepEqual(STANDS_SAYS, { holds: "Holds up", turns: "Has a point", open: "Can’t be settled" });
  for (const s of STANDS) assert.ok(STANDS_ASKS[s].startsWith(STANDS_SAYS[s] + ": "), s);
  assert.equal(standsOf("turns"), "turns");
  assert.equal(standsOf("toString"), undefined);
  assert.equal(standsOf(""), undefined);
});

test("a doubt as the form sent it: trimmed, its claims real and once each; or the reason it isn't one", () => {
  assert.deepEqual(readDoubt({ text: "  We only have   NASA’s word for it ", stands: "turns", claims: ["s20:0", "s20:0", "s20:1", "nonsense", "s1:x", ""] }), { doubt: { text: "We only have NASA’s word for it", stands: "turns", claims: ["s20:0", "s20:1"] } });
  assert.deepEqual(readDoubt({ text: "   ", stands: "turns" }), { why: "words" });
  assert.deepEqual(readDoubt({ text: "x".repeat(DOUBT_MAX + 1), stands: "turns" }), { why: "long" });
  assert.ok("doubt" in readDoubt({ text: "x".repeat(DOUBT_MAX), stands: "turns" }));
  assert.deepEqual(readDoubt({ text: "A doubt", stands: "maybe" }), { why: "stands" });
  assert.deepEqual(readDoubt({ text: "A doubt" }), { why: "stands" });
  const many = readDoubt({ text: "A doubt", stands: "open", claims: Array.from({ length: 40 }, (_, i) => `s1:${i}`) });
  assert.ok("doubt" in many && many.doubt.claims.length === DOUBT_CLAIMS_MAX);
  assert.equal(doubtProblem("words"), DOUBT_PROBLEMS.words);
  assert.equal(doubtProblem("toString"), null);
  assert.equal(doubtProblem(undefined), null);
});

test("what a row comes to: the claims that answer it, the ones with nothing behind them, the ones the film lost", () => {
  assert.equal(answersSay("holds", [CLAIMS[0], CLAIMS[2]], 0), "Answered by 2 claims");
  assert.equal(answersSay("holds", [CLAIMS[0]], 0), "Answered by 1 claim");
  assert.equal(answersSay("turns", [CLAIMS[0], CLAIMS[1]], 0), "Answered by 2 claims · 1 has nothing behind it");
  assert.equal(answersSay("turns", [CLAIMS[1], claim("s9", 0, "x", null)], 0), "Answered by 2 claims · 2 have nothing behind them");
  assert.equal(answersSay("holds", [CLAIMS[0]], 1), "Answered by 1 claim · 1 claim it named is no longer in the video");
  assert.equal(answersSay("holds", [], 2), "No claim in the video answers it · 2 claims it named are no longer in the video");
  assert.equal(answersSay("turns", [], 0), "No claim in the video answers it");
  /* A doubt that can't be settled has no claim that could answer it, and that is not a fault. */
  assert.equal(answersSay("open", [], 0), "No claim answers it, and none could");
});

test("doubts laid against the film's claims: in the order written, answers in film order, set-aside ones left out", () => {
  const rows = doubtRows(
    [doubt("b", "Second", "turns", ["s3:0", "s1:0", "s7:4"], 2), doubt("a", "First", "holds", [], 1), doubt("c", "Aside", "holds", ["s1:0"], 3, false), doubt("d", "Open", "open", [], 4)],
    CLAIMS,
  );
  assert.deepEqual(rows.map((r) => r.doubt.text), ["First", "Second", "Open"]);
  assert.deepEqual(rows[1].answers.map((c) => c.ref.section), ["s1", "s3"]);
  assert.equal(rows[1].gone, 1);
  assert.equal(rows[1].says, "Answered by 2 claims · 1 claim it named is no longer in the video");
  /* Said to hold up, with nothing shown for it: the film asserts it and doesn't show it. */
  assert.equal(rows[0].bare, true);
  assert.equal(rows[1].bare, false);
  /* Can't be settled, with no claim: not a fault. */
  assert.equal(rows[2].bare, false);
  /* Written at the same moment, the id decides, so the order is the same on every load. */
  assert.deepEqual(doubtRows([doubt("z", "Z", "open", [], 5), doubt("y", "Y", "open", [], 5)], []).map((r) => r.doubt.id), ["y", "z"]);
});

test("the count, in things, and only the kinds there are", () => {
  const rows = (kinds: Doubt["stands"][]) => doubtRows(kinds.map((k, i) => doubt(String(i), "d", k, [], i)), []);
  assert.equal(doubtStat(rows(["holds", "holds", "holds", "holds", "turns", "turns", "turns", "open"])), "8 doubts · 4 hold up · 3 have a point · 1 can’t be settled");
  assert.equal(doubtStat(rows(["holds"])), "1 doubt · 1 holds up");
  assert.equal(doubtStat(rows(["turns"])), "1 doubt · 1 has a point");
  assert.equal(doubtStat(rows(["open", "open"])), "2 doubts · 2 can’t be settled");
});

test("the sample's eight are the canvas's, each naming the shots its seeded rows are on", () => {
  const canvas = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
  const table = canvas.slice(canvas.indexOf("const PATTERNS = ["), canvas.indexOf("const VERDICT = "));
  for (const [text, stands, rows] of SAMPLE_DOUBTS) assert.ok(table.includes(`["${text}", "${stands}", [${rows.join(", ")}]]`), text);
  assert.equal(SAMPLE_DOUBTS.length, (table.match(/^\s+\["/gm) ?? []).length);
  const got = sampleDoubts();
  assert.equal(got.length, 8);
  const shotOf = new Map(SAMPLE_CLAIMS.map(([at, row]) => [row, at]));
  assert.deepEqual(got[0], { text: "Space travel was fiction first", stands: "holds", claims: [5, 6, 7, 32, 33].map((r) => shotOf.get(r)) });
  /* Rows no line of the film makes are left out: 22 is the only row of its doubt, so that doubt names nothing. */
  assert.deepEqual(got[5], { text: "Everything comes from the same old stock", stands: "turns", claims: [] });
  assert.deepEqual(got[1].claims, [12, 18].map((r) => shotOf.get(r)));
  assert.deepEqual(got[7], { text: "Every independent check is part of the template", stands: "open", claims: [] });
});

function db() {
  const sql = new DatabaseSync(":memory:");
  schema(sql);
  for (const id of ["p1", "p2"]) sql.prepare("INSERT INTO v2_projects (id, user_id, title, kind, brief, created_at, updated_at) VALUES (?, 'u1', 't', 'essay', '', 1, 1)").run(id);
  return fakeD1(sql) as unknown as D1Database;
}

test("kept: written, changed, set aside and brought back; another film's doubt cannot be touched", async () => {
  const d1 = db();
  const id = await saveDoubt(d1, "p1", { text: "We only have NASA’s word for it", stands: "turns", claims: ["s20:0"] }, null, 100);
  assert.ok(id);
  await saveDoubt(d1, "p1", { text: "A later one", stands: "open", claims: [] }, null, 200);
  assert.deepEqual((await listDoubts(d1, "p1")).map((d) => [d.text, d.stands, d.claims, d.on, d.at]), [["We only have NASA’s word for it", "turns", ["s20:0"], true, 100], ["A later one", "open", [], true, 200]]);
  assert.equal(await saveDoubt(d1, "p1", { text: "We only have their word", stands: "holds", claims: ["s20:0", "s20:1"] }, id, 300), id);
  const changed = (await listDoubts(d1, "p1"))[0];
  assert.deepEqual([changed.text, changed.stands, changed.claims, changed.at], ["We only have their word", "holds", ["s20:0", "s20:1"], 100]);
  /* Not this film's: nothing changes, and it says so. */
  assert.equal(await saveDoubt(d1, "p2", { text: "Mine now", stands: "open", claims: [] }, id), null);
  assert.equal(await setDoubtOn(d1, "p2", id!, false), false);
  assert.equal((await listDoubts(d1, "p1"))[0].text, "We only have their word");
  assert.equal((await listDoubts(d1, "p1"))[0].on, true);
  assert.deepEqual(await listDoubts(d1, "p2"), []);
  assert.equal(await setDoubtOn(d1, "p1", id!, false), true);
  assert.equal((await listDoubts(d1, "p1"))[0].on, false);
  /* Set aside is still there. */
  assert.equal((await listDoubts(d1, "p1")).length, 2);
  assert.equal(await setDoubtOn(d1, "p1", id!, true), true);
  assert.equal((await listDoubts(d1, "p1"))[0].on, true);
});

test("the sample's eight arrive once, on a sample film that has never had a doubt, the first time its Argument is opened", async () => {
  const sql = new DatabaseSync(":memory:");
  schema(sql);
  for (const id of ["p1", "p2", "p3"]) sql.prepare("INSERT INTO v2_projects (id, user_id, title, kind, brief, created_at, updated_at) VALUES (?, 'u1', 't', 'essay', '', 1, 1)").run(id);
  /* p1 and p2 are samples; p3 is somebody's own film. */
  for (const [id, sample] of [["p1", 2], ["p2", 2], ["p3", 0]] as const) sql.prepare("INSERT INTO film_plans (project_id, plan, sample, updated_at) VALUES (?, '{}', ?, 1)").run(id, sample);
  const d1 = fakeD1(sql) as unknown as D1Database;
  assert.equal(await seedSampleDoubts(d1, "p1", 1000), 8);
  const got = await listDoubts(d1, "p1");
  assert.deepEqual(got.map((d) => d.text), SAMPLE_DOUBTS.map((d) => d[0]));
  assert.deepEqual(got.map((d) => d.at), [1000, 1001, 1002, 1003, 1004, 1005, 1006, 1007]);
  assert.equal(await seedSampleDoubts(d1, "p1", 2000), 0);
  assert.equal((await listDoubts(d1, "p1")).length, 8);
  /* One written by hand is the person's: the sample's don't pile on top, even if theirs is set aside. */
  const id = await saveDoubt(d1, "p2", { text: "Mine", stands: "open", claims: [] }, null);
  await setDoubtOn(d1, "p2", id!, false);
  assert.equal(await seedSampleDoubts(d1, "p2"), 0);
  /* A film of your own never gets the sample's doubts, and neither does a project that is no film. */
  assert.equal(await seedSampleDoubts(d1, "p3"), 0);
  assert.equal(await seedSampleDoubts(d1, "nothing"), 0);
  assert.deepEqual(await listDoubts(d1, "p3"), []);
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.ok(src.includes('if (lens === "argument") await seedSampleDoubts(c.env.DB, project.id);'));
  /* Before the page reads them, or the first opening would show none. */
  assert.ok(src.indexOf('if (lens === "argument") await seedSampleDoubts(') < src.indexOf('doubts: lens === "argument" ? await listDoubts('));
});

test("on the page: each doubt a row with what it comes to and how it stands, opening onto its answers and its form", () => {
  const all = [doubt("d1", "Space travel was fiction first", "holds", ["s2:1", "s3:0"], 1), doubt("d2", "Too convenient", "turns", [], 2), doubt("d3", "Part of the template", "open", [], 3), doubt("d4", "An old one", "holds", [], 4, false)];
  const html = argumentLens("p1", CLAIMS, new Map(), [], { all, why: null });
  assert.match(html, /id="doubts"[\s\S]*What a doubter would say<\/span><span data-content[^>]*>3 doubts · 1 holds up · 1 has a point · 1 can’t be settled<\/span>/);
  assert.match(html, /<details data-doubt="d1" data-stands="holds" style[\s\S]*?>Space travel was fiction first<\/span>\s*<span data-content[^>]*>Answered by 2 claims · 1 has nothing behind it<\/span>\s*<span data-stand[^>]*>Holds up<\/span>/);
  /* Said to turn around, with nothing shown: marked. Can't be settled with nothing: not. */
  assert.match(html, /<details data-doubt="d2" data-stands="turns" data-bare /);
  assert.match(html, /<details data-doubt="d3" data-stands="open" style/);
  assert.match(html.slice(html.indexOf('data-doubt="d2"'), html.indexOf('data-doubt="d3"')), /<span data-stand[^>]*>Has a point<\/span>/);
  assert.match(html.slice(html.indexOf('data-doubt="d3"'), html.indexOf("data-doubt-new")), /<span data-stand[^>]*>Can’t be settled<\/span>/);
  /* Its answers, each a link to the shot's claim; the one with nothing behind it says so. */
  const d1 = html.slice(html.indexOf('data-doubt="d1"'), html.indexOf('data-doubt="d2"'));
  assert.match(d1, /href="\/p\/p1\/film\/shot\?at=s3%3A0#claim"[^>]*>The V-2 wore the film’s logo\.<\/a><\/div>/);
  assert.match(d1, /href="\/p\/p1\/film\/shot\?at=s2%3A1#claim"[^>]*>The rocket equation came from a reader of Verne\.<\/a><span data-note[^>]*>Nothing yet<\/span>/);
  /* Its form: its id, its words, how it stands chosen, its claims ticked and the others not. */
  assert.match(d1, /<form method="post" action="\/p\/p1\/film\/doubt"[^>]*>\s*<input type="hidden" name="id" value="d1">/);
  assert.match(d1, /<label for="doubt-text-d1"[\s\S]*<input id="doubt-text-d1" name="text" type="text" required maxlength="200" value="Space travel was fiction first"/);
  assert.match(d1, /<option value="holds" selected>Holds up: /);
  assert.match(d1, /name="claim" value="s3:0" checked/);
  assert.match(d1, /name="claim" value="s2:1" checked/);
  assert.match(d1, /name="claim" value="s1:0" style/);
  /* The ones it names come first, so the list opens on what is ticked. */
  assert.deepEqual([...d1.matchAll(/name="claim" value="([^"]+)"/g)].map((m) => m[1]), ["s2:1", "s3:0", "s1:0"]);
  const d2 = html.slice(html.indexOf('data-doubt="d2"'), html.indexOf('data-doubt="d3"'));
  assert.deepEqual([...d2.matchAll(/name="claim" value="([^"]+)"/g)].map((m) => m[1]), ["s1:0", "s2:1", "s3:0"]);
  assert.match(d1, /<button type="submit" name="aside" value="1" formnovalidate[^>]*>Set it aside<\/button>/);
  /* A new one: no id, nothing chosen yet, every claim offered. */
  const fresh = html.slice(html.indexOf("data-doubt-new"), html.indexOf("data-doubt-aside"));
  assert.doesNotMatch(fresh, /name="id"/);
  assert.match(fresh, /<option value="" selected>Choose one<\/option>/);
  assert.equal((fresh.match(/name="claim"/g) ?? []).length, 3);
  assert.doesNotMatch(fresh, / checked/);
  assert.doesNotMatch(fresh, /name="aside"/);
  /* The one set aside: not among the rows, listed with its way back. */
  assert.doesNotMatch(html, /data-doubt="d4"/);
  assert.match(html, /data-doubt-aside[\s\S]*Set aside · 1[\s\S]*name="id" value="d4">[\s\S]*An old one[\s\S]*name="aside" value="0"[^>]*>Bring it back<\/button>/);
  /* Every label on the page finds one field, and only one. */
  const ids = [...html.matchAll(/ id="(doubt-[^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length);
  for (const f of html.matchAll(/<label for="(doubt-[^"]+)"/g)) assert.ok(ids.includes(f[1]), f[1]);
});

test("a form that came back says why, with the new one open; no doubts, no count and no aside; and a lens given no doubts shows none of it", () => {
  const back = argumentLens("p1", CLAIMS, new Map(), [], { all: [], why: DOUBT_PROBLEMS.stands });
  assert.match(back, /<div role="alert" data-content[^>]*>Say how the doubt stands\.<\/div>/);
  assert.match(back, /<details data-doubt-new open /);
  const none = argumentLens("p1", CLAIMS, new Map(), [], { all: [], why: null });
  assert.match(none, /What a doubter would say<\/span><\/div>/);
  assert.doesNotMatch(none, /role="alert"|data-doubt-aside|data-doubt="/);
  assert.match(none, /<details data-doubt-new style/);
  assert.doesNotMatch(argumentLens("p1", CLAIMS, new Map(), []), /id="doubts"/);
  /* With no claims yet there is nothing to tick, and the form says nothing about ticking. */
  assert.doesNotMatch(argumentLens("p1", [], new Map(), [], { all: [], why: null }), /The claims that answer it/);
});

test("the route: this person's film only, the form read by the one reader, set aside before anything is read, and back to the doubts", () => {
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = src.slice(src.indexOf('app.post("/p/:id/film/doubt"'), src.indexOf("const isMaker = "));
  assert.match(route, /const project = await getProject\(c\.env\.DB, c\.req\.param\("id"\) \?\? "", user\.id\);\n  if \(!project\) return c\.notFound\(\);/);
  assert.match(route, /parseBody\(\{ all: true \}\)/);
  assert.match(route, /await setDoubtOn\(c\.env\.DB, project\.id, id, text\("aside"\) === "0"\);/);
  assert.match(route, /const read = readDoubt\(\{ text: text\("text"\), stands: text\("stands"\), claims: many\("claim"\) \}\);\n  if \("why" in read\) return back\(`&why=\$\{read\.why\}`\);\n  await saveDoubt\(c\.env\.DB, project\.id, read\.doubt, id\);/);
  assert.match(route, /film\?lens=argument\$\{q\}#doubts/);
  /* And the page loads them for the Argument lens, with the reason a form came back. */
  assert.ok(src.includes('doubts: lens === "argument" ? await listDoubts(c.env.DB, project.id) : undefined, doubtWhy: doubtProblem(c.req.query("why")),'));
});
