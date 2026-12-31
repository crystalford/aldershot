/**
 * A DRAWING'S WORDS, CHANGED BY HAND — the canvas's Sketch draws "in code,
 * so they can change later", and its editor for a design is the design's
 * name and a box for each thing it draws.
 *
 * In the person's terms: open a drawn shot, change what the drawing says,
 * save, and the film shows the drawing with those words; the drawing it
 * replaced is kept and can be put back.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { BY_HAND, drawingOf, filmDrawings, rewordDrawing } from "../src/film-drawings.ts";
import { DESIGNS, FIELD_MAX, LONG_FIELD_MAX } from "../src/sketch.ts";
import { NOT_REWORDED, REWORDED, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
/* s3:1 is a drawn shot of the sample film. */
const LINE = { section: "s3", i: 1 };
const SIGNAL = { design: "signal", words: { from: "Earth", to: "Voyager 1", time: "22 hours", back: "yes" } };
const draw = (raw: DatabaseSync, project: string, id: string, at: number, drawing: unknown = SIGNAL, o: { state?: string; section?: string; block?: number } = {}) =>
  raw.prepare("INSERT INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, 'a-model', ?)")
    .run(id, project, o.section ?? "s3", o.block ?? 1, o.state ?? "done", drawing === null ? null : JSON.stringify(drawing), at);
const open = async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  draw(raw, id, "d1", 1000);
  return { db, raw, id };
};
const models = (raw: DatabaseSync) => (raw.prepare("SELECT id, model FROM film_drawings WHERE section='s3' AND block=1 ORDER BY created_at").all() as Array<{ id: string; model: string }>);

test("ACCEPTANCE: new words are a new drawing of the shot, the one in the film; the one before is kept", async () => {
  const { db, raw, id } = await open();
  const made = await rewordDrawing(db, id, LINE, "d1", { to: "Voyager 2", time: "18 hours" }, 2000);
  assert.ok(made && made !== "same");
  const all = await filmDrawings(db, id);
  const now = drawingOf(all, LINE)!;
  assert.equal(now.id, made);
  /* The design stays, the boxes typed in changed, and the ones not posted are as they were. */
  assert.deepEqual(now.drawing, { design: "signal", words: { from: "Earth", to: "Voyager 2", time: "18 hours", back: "yes" } });
  /* Nothing replaced is gone, and the new one says a person wrote it where a model's name would be. */
  assert.deepEqual(models(raw).map((r) => [r.id === made ? "new" : r.id, r.model]), [["d1", "a-model"], ["new", BY_HAND]]);
  assert.deepEqual(all.find((d) => d.id === "d1")!.drawing, SIGNAL);
  /* And the film as it stands draws it. */
  const plan = (await getFilmPlan(db, id))!;
  const n = await filmNow(db, id, plan);
  assert.equal(drawingOf(n.drawings, LINE)!.id, made);
});

test("words as typed: a one-line box stays one line, a long one keeps its lines, both lose the space around them", async () => {
  const { db, raw, id } = await open();
  await rewordDrawing(db, id, LINE, "d1", { from: "  The  pale\nblue dot " }, 2000);
  assert.equal(drawingOf(await filmDrawings(db, id), LINE)!.drawing!.words.from, "The pale blue dot");
  draw(raw, id, "t1", 3000, { design: "timeline", words: { items: "1977: launch" } });
  await rewordDrawing(db, id, LINE, "t1", { items: "\r\n1977: launch\r\n1990: the photograph\n\n" }, 4000);
  assert.equal(drawingOf(await filmDrawings(db, id), LINE)!.drawing!.words.items, "1977: launch\n1990: the photograph");
});

test("nothing changed writes nothing", async () => {
  const { db, raw, id } = await open();
  assert.equal(await rewordDrawing(db, id, LINE, "d1", { ...SIGNAL.words }, 2000), "same");
  assert.equal(await rewordDrawing(db, id, LINE, "d1", {}, 2000), "same");
  /* The same words with space around them are the same words. */
  assert.equal(await rewordDrawing(db, id, LINE, "d1", { from: " Earth " }, 2000), "same");
  assert.equal(models(raw).length, 1);
});

test("refused, and nothing written: no words left, a word too long, a box the design doesn't draw", async () => {
  const { db, raw, id } = await open();
  assert.equal(await rewordDrawing(db, id, LINE, "d1", { from: "", to: " ", time: "", back: "" }, 2000), null);
  assert.equal(await rewordDrawing(db, id, LINE, "d1", { from: "x".repeat(FIELD_MAX + 1) }, 2000), null);
  /* A box that isn't the design's is not posted by the page; posted anyway, it is left out rather than drawn. */
  assert.equal(await rewordDrawing(db, id, LINE, "d1", { caption: "A caption signal doesn't draw" }, 2000), "same");
  assert.equal(models(raw).length, 1);
  /* At the limit it is drawn. */
  assert.ok(await rewordDrawing(db, id, LINE, "d1", { from: "x".repeat(FIELD_MAX) }, 2000));
  draw(raw, id, "t1", 3000, { design: "timeline", words: { items: "1977: launch" } });
  assert.equal(await rewordDrawing(db, id, LINE, "t1", { items: "y".repeat(LONG_FIELD_MAX + 1) }, 4000), null);
});

test("words posted against a drawing that isn't this shot's, this film's, or finished change nothing", async () => {
  const { db, raw, id } = await open();
  const other = await openSampleFilm(db, "u2");
  draw(raw, other, "theirs", 1000);
  draw(raw, id, "elsewhere", 1000, SIGNAL, { section: "s4", block: 0 });
  draw(raw, id, "unfinished", 1000, null, { state: "drawing" });
  draw(raw, id, "failed", 1000, SIGNAL, { state: "failed" });
  const count = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_drawings").get() as { n: number }).n;
  const before = count();
  for (const from of ["theirs", "elsewhere", "unfinished", "failed", "nope"]) {
    assert.equal(await rewordDrawing(db, id, LINE, from, { to: "Voyager 2" }, 2000), null, from);
  }
  /* The right drawing, asked for the wrong shot. */
  assert.equal(await rewordDrawing(db, id, { section: "s3", i: 2 }, "d1", { to: "Voyager 2" }, 2000), null);
  assert.equal(count(), before);
});

test("the page: the design's name and a box for each thing it draws, under the canvas's labels", async () => {
  const { db, id } = await open();
  const plan = (await getFilmPlan(db, id))!;
  const n = await filmNow(db, id, plan);
  const s3 = n.film.sections.find((s) => s.id === "s3")!;
  assert.equal(s3.blocks[1].picture.kind, "sketch", "the shot this test uses is a drawn one");
  const d = { projectId: id, film: n.film, section: s3, i: 1, drawings: n.drawings, wide: n.wide };
  const html = renderShot(d as never);
  assert.match(html, /<input type="hidden" name="words_of" value="d1">/);
  /* The canvas's own labels, in its order, each a box with what the drawing says now. */
  for (const [fid, label] of [["from", "From"], ["to", "To"], ["time", "How long it takes"], ["back", "Comes back (yes or no)"]]) {
    assert.ok(studio.includes(`["${fid}", "${label}"]`), `the canvas labels ${fid} "${label}"`);
    assert.ok(html.includes(`${label}</span><input name="w_${fid}" type="text" maxlength="${FIELD_MAX}" value="${(SIGNAL.words as Record<string, string>)[fid]}"`), `no box for ${label}`);
  }
  assert.deepEqual(DESIGNS.signal.fields.map((f) => f.id), ["from", "to", "time", "back"]);
  assert.match(html, /Design<\/span><span data-content[^>]*>Signal</);
  assert.ok(studio.includes("Drawn in code — redraws free, every time.") && html.includes("Drawn in code — redraws free, every time."));
  /* Inside the shot's own form, so one Save saves it with the rest. */
  const form = html.slice(html.indexOf(`action="/p/${id}/film/shot"`));
  assert.ok(form.indexOf('name="words_of"') > 0 && form.indexOf('name="words_of"') < form.indexOf("</form>"));
  /* A long box is a textarea; what is in it is escaped. */
  const long = renderShot({ ...d, drawings: [{ id: "t", ref: LINE, state: "done", drawing: { design: "timeline", words: { items: "1977: <b>launch</b>" } }, why: null, at: 9e12 }] } as never);
  assert.match(long, new RegExp(`<textarea name="w_items" rows="3" maxlength="${LONG_FIELD_MAX}"[^>]*>1977: &lt;b&gt;launch&lt;/b&gt;</textarea>`));
  /* What it says afterwards. */
  assert.ok(renderShot({ ...d, reworded: "yes" } as never).includes(REWORDED));
  assert.ok(renderShot({ ...d, reworded: "no" } as never).includes(NOT_REWORDED));
  assert.ok(!html.includes(REWORDED) && !html.includes(NOT_REWORDED));
});

test("no boxes where there is no drawing of Sketch's to change", async () => {
  const { db, id } = await open();
  const plan = (await getFilmPlan(db, id))!;
  const n = await filmNow(db, id, plan);
  const s3 = n.film.sections.find((s) => s.id === "s3")!;
  const d = { projectId: id, film: n.film, section: s3, i: 1, wide: n.wide };
  /* Not drawn yet. */
  assert.doesNotMatch(renderShot({ ...d, drawings: [] } as never), /name="words_of"/);
  /* Any shot that isn't a sketch: a card's words are the shot's own. */
  for (const s of n.film.sections) s.blocks.forEach((b, i) => {
    if (b.picture.kind === "sketch") return;
    const html = renderShot({ ...d, section: s, i, drawings: [{ id: "x", ref: { section: s.id, i }, state: "done", drawing: SIGNAL, why: null, at: 9e12 }] } as never);
    assert.doesNotMatch(html, /name="words_of"/, `${s.id}:${i} is a ${b.picture.kind}`);
  });
});

test("the route saves the boxes the page posted, against the drawing it showed", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = index.slice(index.indexOf('app.post("/p/:id/film/shot", async'), index.indexOf('async function sendDepth'));
  assert.match(route, /if \(text\("words_of"\)\) \{/);
  assert.match(route, /if \(k\.startsWith\("w_"\) && typeof v === "string"\) typed\[k\.slice\(2\)\] = v;/);
  assert.match(route, /rewordDrawing\(c\.env\.DB, project\.id, ref, text\("words_of"\) as string, typed, Date\.now\(\), placed\)/);
  assert.match(route, /did === "same" \? "" : did \? "&words=yes" : "&words=no"/);
  assert.match(index, /const reworded = c\.req\.query\("words"\) === "yes" \? "yes" : c\.req\.query\("words"\) === "no" \? "no" : null;/);
});
