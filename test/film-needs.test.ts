/**
 * WHAT THE FILM NEEDS, DERIVED — src/film-needs.ts.
 *
 * Doc 21 phase 4's acceptance, in the canvas's shape: the need is derived
 * from block statuses and never hand-kept, so changing one status changes
 * the need with nothing else touched. Run against the prototype's own sample
 * film (design/next/film.js) and against small sections built to hit each
 * branch.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { computeFilm, sectionFromRows, type FilmPlan, type PlanBlock } from "../src/film-plan.ts";
import { pictureNeed, planFill, reviewOrder, sectionNeed, whoFills } from "../src/film-needs.ts";

const ref: { SEQ: any[]; ACTS: Array<{ label: string }> } = await import(pathToFileURL(join(import.meta.dirname, "..", "design", "next", "film.js")).href);
const sample = (): FilmPlan => ({
  claim: "NASA is a medium",
  targetS: 1200,
  acts: ref.ACTS.map((a) => a.label),
  sections: ref.SEQ.map((s) => sectionFromRows(s, ref.ACTS.length)),
});

const block = (picture: [string, string], sound: [string, string] = ["vo", "rec"], dur = 10): PlanBlock =>
  ({ dur, picture: { kind: picture[0], what: "a picture", status: picture[1] }, sound: { mode: sound[0], text: "words", status: sound[1] } }) as PlanBlock;
const film = (...sections: PlanBlock[][]) =>
  computeFilm({ claim: "c", targetS: 600, acts: ["One"], sections: sections.map((blocks, i) => ({ id: `s${i + 1}`, act: 0, title: `Scene ${i + 1}`, question: { kind: "raises", text: "q" }, blocks })) });

test("a picture is empty, waiting for the person's eye, or in", () => {
  assert.equal(pictureNeed(block(["wanted", "wanted"])), "empty");
  assert.equal(pictureNeed(block(["found", "found"])), "waiting");
  assert.equal(pictureNeed(block(["sketch", "figures"])), "waiting");
  assert.equal(pictureNeed(block(["sketch", "drafted"])), "waiting");
  assert.equal(pictureNeed(block(["archive", "have"])), "done");
  assert.equal(pictureNeed(block(["sketch", "approved"])), "done");
  /* A wanted ghost Scout has found is waiting, and once kept it's in — the
     status says so even though the kind still says wanted. */
  assert.equal(pictureNeed(block(["wanted", "found"])), "waiting");
  assert.equal(pictureNeed(block(["wanted", "approved"])), "done");
});

test("who would fill it: Scout the real thing, you yourself, a mood is a mood, Sketch the rest", () => {
  assert.equal(whoFills(block(["wanted", "wanted"])), "scout");
  assert.equal(whoFills(block(["archive", "wanted"])), "scout");
  assert.equal(whoFills(block(["you", "wanted"])), "you");
  assert.equal(whoFills(block(["sketch", "wanted"], ["breathe", ""])), "mood");
  assert.equal(whoFills(block(["sketch", "wanted"], ["silence", ""])), "mood");
  assert.equal(whoFills(block(["card", "wanted"])), "sketch");
});

test("ACCEPTANCE: one need per scene, in order — look, then fill, then record, then done", () => {
  const f = film(
    [block(["found", "found"]), block(["wanted", "wanted"]), block(["archive", "have"], ["vo", "draft"])],
    [block(["wanted", "wanted"]), block(["archive", "have"], ["vo", "draft"])],
    [block(["archive", "have"], ["vo", "draft"]), block(["archive", "have"], ["vo", "draft"])],
    [block(["archive", "have"])],
  );
  const needs = f.sections.map((s) => sectionNeed(s));
  assert.deepEqual(needs.map((n) => n.kind), ["look", "fill", "record", "done"]);
  /* In the owner's words and not the canvas's (decision 70): "even fill them? Like, why them?". A press says what it does and how many. */
  assert.equal(needs[0].says, "One new picture is waiting for you to check.");
  assert.equal(needs[0].action, "Check 1 picture");
  assert.equal(needs[1].says, "One shot has no picture yet.");
  assert.equal(needs[1].action, "Find 1 picture");
  assert.equal(needs[2].says, "2 lines need your voice.");
  assert.equal(needs[3].action, "Watch it", "the canvas's button for the last need: play it, in the player beside the film");
});

test("a shot only you can film never makes a scene ask the crew to fill it", () => {
  const [s] = film([block(["you", "wanted"])]).sections;
  const n = sectionNeed(s);
  assert.notEqual(n.kind, "fill");
  assert.equal(n.says, "One shot is yours to film.");
  assert.equal(n.action, null);
});

test("ACCEPTANCE: the need follows the status, with nothing kept by hand", () => {
  /* Phase 4's acceptance: recording the take flips the need with no queue
     to update. The same section, before and after one status changes. */
  const before = film([block(["archive", "have"], ["vo", "draft"])]).sections[0];
  const after = film([block(["archive", "have"], ["vo", "rec"])]).sections[0];
  assert.equal(sectionNeed(before).kind, "record");
  assert.equal(sectionNeed(after).kind, "done");
});

test("fill the film: every empty shot sorted by who fills it, and what's back listed to look at first", () => {
  const f = film(
    [block(["wanted", "wanted"]), block(["card", "wanted"]), block(["sketch", "wanted"], ["breathe", ""])],
    [block(["you", "wanted"]), block(["found", "found"]), block(["archive", "have"])],
  );
  const p = planFill(f);
  assert.deepEqual(p.scout, [{ section: "s1", i: 0 }]);
  assert.deepEqual(p.draw, [{ section: "s1", i: 1 }]);
  assert.deepEqual(p.moods, [{ section: "s1", i: 2 }]);
  assert.deepEqual(p.yours, [{ section: "s2", i: 0 }]);
  assert.deepEqual(p.waiting, [{ section: "s2", i: 1 }]);
  /* And for one scene only, which is what "fill it" means inside a scene. */
  const one = planFill(f, "s2");
  assert.deepEqual([one.scout.length, one.yours.length, one.waiting.length], [0, 1, 1]);
});

test("the walk-through is everything that came back, in the order the film plays it", () => {
  const f = film([block(["sketch", "figures"]), block(["archive", "have"])], [block(["found", "found"]), block(["sketch", "drafted"])]);
  assert.deepEqual(reviewOrder(f), [{ section: "s1", i: 0 }, { section: "s2", i: 0 }, { section: "s2", i: 1 }]);
  assert.deepEqual(reviewOrder(f, "s2"), [{ section: "s2", i: 0 }, { section: "s2", i: 1 }]);
});

test("on the prototype's sample film the counts are the canvas's", () => {
  /* design/next/film.js: 7 wanted shots for Scout, 7 back to look at, no
     empty drawing or mood, nothing of yours left to film. If film.js or the
     derivation changes, this says which. */
  const f = computeFilm(sample());
  const p = planFill(f);
  assert.deepEqual([p.scout.length, p.draw.length, p.moods.length, p.yours.length, p.waiting.length], [7, 0, 0, 0, 7]);
  assert.equal(reviewOrder(f).length, p.waiting.length);
  const kinds = f.sections.map((s) => sectionNeed(s).kind);
  assert.ok(kinds.includes("look") && kinds.includes("fill") && kinds.includes("record"), kinds.join(" "));
});

test("and on the canvas's film, the one the room opens, its own counts", async () => {
  /* design/canvas/Studio.dc.html (src/canvas-film.js): 5 real things for
     Scout, 11 drawings and 2 moods still to make (its ghosts), the last shot
     yours to film, and 11 back to look at. */
  const { sampleFilmPlan } = await import("../src/film-store.ts");
  const f = computeFilm(sampleFilmPlan());
  const p = planFill(f);
  assert.deepEqual([p.scout.length, p.draw.length, p.moods.length, p.yours.length, p.waiting.length], [5, 11, 2, 1, 11]);
  assert.deepEqual(p.yours, [{ section: "s21", i: 1 }]);
  assert.equal(reviewOrder(f).length, p.waiting.length);
});
