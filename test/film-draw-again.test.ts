/**
 * SKETCH IS ASKED ONCE MORE when a drawing comes back that can't be used
 * (src/film-drawings.ts, `runFilmDraw`). Found by the first real run: about
 * one shot in eight came back with no words, and the film was left with an
 * empty shot for a fault that wasn't the person's.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { runFilmDraw, type Choose } from "../src/film-drawings.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const DRAWN = { drawing: { design: "path" as const, words: { from: "Here", to: "There", caption: "", miss: "no" } }, model: "test-model" };
const REFUSED = { why: "Sketch came back with a drawing that has no words in it.", model: "test-model" };

/** The sample film with one drawn shot (s3:1) waiting on Sketch. */
const waiting = async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  raw.prepare("INSERT INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at) VALUES ('w1', ?, 's3', 1, 'drawing', NULL, NULL, NULL, 1000)").run(id);
  const film = (await filmNow(db, id, (await getFilmPlan(db, id))!)).film;
  assert.equal(film.sections.find((s) => s.id === "s3")!.blocks[1].picture.kind, "sketch");
  const row = () => raw.prepare("SELECT state, why, drawing, model FROM film_drawings WHERE id='w1'").get() as { state: string; why: string | null; drawing: string | null; model: string | null };
  return { db, id, film, row };
};

test("refused once and drawn the second time: the shot is drawn, and nothing says it failed", async () => {
  const w = await waiting();
  let asked = 0;
  const choose: Choose = async () => (++asked === 1 ? REFUSED : DRAWN);
  assert.deepEqual(await runFilmDraw({ DB: w.db }, "u1", w.id, ["w1"], w.film, choose), { drawn: 1, failed: 0 });
  assert.equal(asked, 2);
  assert.equal(w.row().state, "done");
  assert.equal(w.row().why, null);
  assert.deepEqual(JSON.parse(w.row().drawing!), DRAWN.drawing);
});

test("refused twice: asked twice and no more, and the reason kept is the first", async () => {
  const w = await waiting();
  let asked = 0;
  const choose: Choose = async () => (++asked === 1 ? REFUSED : { why: "Sketch's answer wasn't a drawing.", model: "test-model" });
  assert.deepEqual(await runFilmDraw({ DB: w.db }, "u1", w.id, ["w1"], w.film, choose), { drawn: 0, failed: 1 });
  assert.equal(asked, 2);
  assert.equal(w.row().state, "failed");
  assert.equal(w.row().why, REFUSED.why);
});

test("drawn the first time: asked once", async () => {
  const w = await waiting();
  let asked = 0;
  const choose: Choose = async () => { asked++; return DRAWN; };
  assert.deepEqual(await runFilmDraw({ DB: w.db }, "u1", w.id, ["w1"], w.film, choose), { drawn: 1, failed: 0 });
  assert.equal(asked, 1);
});

test("a model that can't be reached isn't asked again; and one that breaks on the second asking leaves the first reason", async () => {
  const down = await waiting();
  let asked = 0;
  assert.deepEqual(await runFilmDraw({ DB: down.db }, "u1", down.id, ["w1"], down.film, async () => { asked++; throw new Error("provider is busy"); }), { drawn: 0, failed: 1 });
  assert.equal(asked, 1);
  assert.equal(down.row().why, "Sketch couldn't be reached. Try again in a minute.");

  const half = await waiting();
  let n = 0;
  const choose: Choose = async () => { if (++n === 1) return REFUSED; throw new Error("provider is busy"); };
  assert.deepEqual(await runFilmDraw({ DB: half.db }, "u1", half.id, ["w1"], half.film, choose), { drawn: 0, failed: 1 });
  assert.equal(n, 2);
  assert.equal(half.row().why, REFUSED.why);
});
