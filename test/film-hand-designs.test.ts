/**
 * THREE DESIGNS A PERSON CHOOSES (src/film-drawings.ts, HAND_DESIGNS).
 *
 * In the person's terms: a drawn shot can be made a receipt, a side by side
 * or just the words with one press, at once and free, from the shot's own
 * words; a receipt says what backs the line now; and when that changes, the
 * page says the receipt on screen is out of date.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { BY_HAND, designDrawing, drawingOf, filmDrawings, HAND_DESIGNS, isHandDesign, receiptStale, seedWords, verdictOf } from "../src/film-drawings.ts";
import { FIELD_MAX, LONG_FIELD_MAX, parseDrawing, SKETCH_PICKS, drawingSvg } from "../src/sketch.ts";
import { DRAW_AS, DRAW_AS_SAYS, HAND_NAMES, staleSays } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

test("the three: the canvas's own, the ones Sketch never picks", () => {
  assert.deepEqual([...HAND_DESIGNS], ["receipt", "compare", "captions"]);
  for (const d of HAND_DESIGNS) assert.ok(!(SKETCH_PICKS as string[]).includes(d), d);
  assert.deepEqual(HAND_NAMES, {
    receipt: { name: "Receipt", line: "The claim, its source and what backs it — on screen." },
    compare: { name: "Side by side", line: "Two pictures next to each other." },
    captions: { name: "Just the words", line: "The spoken words, big, on black, as they’re said. Nothing else." },
  });
  assert.deepEqual([isHandDesign("receipt"), isHandDesign("timeline"), isHandDesign(""), isHandDesign(3), isHandDesign(undefined)], [true, false, false, false, false]);
  assert.deepEqual([DRAW_AS, DRAW_AS_SAYS], ["Or draw it as", "Drawn now from the shot’s own words, free. Change the words after."]);
});

test("ACCEPTANCE: the words each starts with are the shot's own, and a receipt says what backs the line now", () => {
  const line = "In 1966 a probe landed on the moon and sent a picture home.";
  assert.deepEqual(seedWords("captions", line, "A drawing", null), { text: line });
  assert.deepEqual(seedWords("compare", line, "A drawing", null), { left: "", right: "", caption: line });
  /* What backs it: Scout's checked find, a source of the person's, or nothing. */
  assert.deepEqual(seedWords("receipt", line, "A drawing", null), { claim: line, source: "", verdict: "Unsourced" });
  assert.deepEqual(seedWords("receipt", line, "A drawing", { from: "Example Space Archive" }), { claim: line, source: "Example Space Archive", verdict: "Single" });
  assert.deepEqual(seedWords("receipt", line, "A drawing", { from: "Our World · BBC", find: "l1" }), { claim: line, source: "Our World · BBC", verdict: "Checked" });
  assert.deepEqual([verdictOf(null), verdictOf({}), verdictOf({ find: "x" })], ["Unsourced", "Single", "Checked"]);
  /* A shot with no line is drawn from what it shows. */
  assert.deepEqual(seedWords("captions", "  ", "The falls at night", null), { text: "The falls at night" });
  /* Every one of them is a drawing its design accepts, however long the line. */
  const long = "word ".repeat(200).trim();
  for (const d of HAND_DESIGNS) {
    const words = seedWords(d, long, "x", { from: "s".repeat(500) });
    const drawn = parseDrawing({ design: d, words });
    assert.equal(drawn.design, d);
    for (const [k, w] of Object.entries(words)) assert.ok(w.length <= (k === "claim" || k === "text" ? LONG_FIELD_MAX : FIELD_MAX), `${d}.${k} is ${w.length}`);
  }
  assert.match(seedWords("compare", long, "x", null).caption, /word…$/, "cut at a word, and said to be cut");
  /* The drawing draws the verdict's words, which is why the field holds the key. */
  const svg = (v: string) => drawingSvg({ design: "receipt", words: { claim: line, source: "S", verdict: v } }, 5, 5);
  assert.ok(svg("Unsourced").includes("Nothing backs this"));
  assert.ok(svg("Single").includes("One source"));
  assert.ok(svg("Checked").includes("Checked"));
});

test("drawn at once, by hand, and the one before is kept", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('p1','u1','F','essay',1,1)").run();
  const ref = { section: "s1", i: 0 };
  const a = await designDrawing(db, "p1", ref, "captions", seedWords("captions", "First words.", "x", null), 100);
  const b = await designDrawing(db, "p1", ref, "receipt", seedWords("receipt", "First words.", "x", null), 200);
  assert.ok(a && b && a !== b);
  const all = await filmDrawings(db, "p1");
  assert.equal(all.length, 2);
  assert.deepEqual(all.map((d) => [d.state, d.drawing!.design]), [["done", "captions"], ["done", "receipt"]]);
  assert.equal(drawingOf(all, ref)!.drawing!.design, "receipt", "the newest is the one in the film");
  assert.equal((raw.prepare("SELECT model FROM film_drawings WHERE id = ?").get(b) as { model: string }).model, BY_HAND);
  /* Words that make no drawing, or don't fit their design, write nothing. */
  assert.equal(await designDrawing(db, "p1", ref, "compare", { left: "", right: "", caption: "" }, 300), null);
  assert.equal(await designDrawing(db, "p1", ref, "captions", { text: "x".repeat(LONG_FIELD_MAX + 1) }, 300), null);
  assert.equal(await designDrawing(db, "p1", ref, "captions", { nope: "x" } as never, 300), null);
  assert.equal((await filmDrawings(db, "p1")).length, 2);
});

test("a receipt that no longer says what backs its claim is said to be out of date; one that agrees, or isn't a receipt, is not", () => {
  const r = (verdict: string) => ({ design: "receipt" as const, words: { claim: "c", source: "s", verdict } });
  assert.deepEqual(receiptStale(r("Unsourced"), { from: "x" } as never), { says: "unsourced", now: "single" });
  assert.deepEqual(receiptStale(r("Checked"), null), { says: "checked", now: "unsourced" });
  assert.deepEqual(receiptStale(r("Single"), { find: "l1" }), { says: "single", now: "checked" });
  /* An empty verdict draws as "Checked", so it is held to that. */
  assert.deepEqual(receiptStale(r(""), null), { says: "checked", now: "unsourced" });
  assert.equal(receiptStale(r(""), { find: "l1" }), null);
  for (const [v, receipt] of [["Unsourced", null], ["single source", {}], ["CHECKED", { find: "l" }]] as const) assert.equal(receiptStale(r(v), receipt as never), null, v);
  /* Who said it is the person's to say, and isn't measured here. */
  assert.equal(receiptStale(r("Attributed"), null), null);
  assert.equal(receiptStale({ design: "captions", words: { text: "t" } }, null), null);
  assert.equal(receiptStale(null, null), null);
  assert.equal(staleSays({ says: "unsourced", now: "single" }), "The receipt on this shot says “Nothing backs this”. The claim now has “One source”. Draw it as a receipt again to bring it up to date.");
  assert.equal(staleSays({ says: "checked", now: "unsourced" }), "The receipt on this shot says “Checked”. The claim now has “Nothing backs this”. Draw it as a receipt again to bring it up to date.");
});

test("the page and the route: three buttons on a drawn shot only, sent to the design route, drawn from the film as it stands", () => {
  const shot = readFileSync("src/ui/pages/film-shot.ts", "utf8");
  assert.match(shot, /\$\{b\.picture\.kind === "sketch" \? drawAs\(d\.projectId, quiet, inked\?\.drawing \?\? null, d\.claim\?\.on \? d\.claim\.receipt : null, head\) : ""\}/);
  assert.match(shot, /<button type="submit" formmethod="post" formaction="\/p\/\$\{esc\(projectId\)\}\/film\/shot\/design" formnovalidate name="design" value="\$\{id\}"/);
  assert.match(shot, /\$\{stale \? `<div data-content class="receipt-stale"/);
  const index = readFileSync("src/index.ts", "utf8");
  const route = index.slice(index.indexOf('app.post("/p/:id/film/shot/design"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /if \(!project\) return c\.notFound\(\);/);
  assert.match(body, /if \(!isHandDesign\(f\.design\)\) return back\(""\);/);
  assert.match(body, /if \(!b \|\| b\.picture\.kind !== "sketch"\) return back\(""\);/);
  assert.match(body, /const claim = claimsOf\(now\.film, now\.rules\)\.find\(\(x\) => x\.ref\.section === ref\.section && x\.ref\.i === ref\.i\);/);
  assert.match(body, /seedWords\(f\.design, b\.sound\.mode === "vo" \|\| b\.sound\.mode === "sync" \? b\.sound\.text : "", b\.picture\.what, claim\?\.receipt \?\? null\)\);/);
  assert.doesNotMatch(body, /env\.AI|chooseDrawing|startDrawings/, "no model is asked");
});
