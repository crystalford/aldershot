/**
 * "GIVE IT MORE ENERGY" — a direction that tells scenes another way.
 *
 * In the person's terms: say to a film "make it less static" (the canvas's
 * own words for it) and the plan has a step, "Tell 4 scenes differently —
 * words that move, …". Go, and each of those scenes has one shot told the
 * new way, by the same rule its own page would write. It doesn't put the
 * same way on every scene: the canvas's scoring marks a way down for
 * repeating the scene before, and leaves scenes told plainly between.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { ComputedSection } from "../src/film-plan.ts";
import { pitchFilm, pitchesFor, tellLabel, toldThisWay } from "../src/film-pitch.ts";
import { planDirection, stillToDo } from "../src/film-direction.ts";
import { goDirection } from "../src/film-direction-store.ts";
import { answerOffer, filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const blk = (kind: string, what: string, mode: string, text = "", extra: object = {}) => ({ picture: { kind, what, status: "sketch" }, sound: { mode, text, status: "draft" }, dur: 8, startS: 0, endS: 8, ...extra });
const sec = (id: string, blocks: unknown[]) => ({ id, n: 1, title: id, blocks }) as unknown as ComputedSection;
const none = () => () => false;
const line = (extra: object = {}) => blk("sketch", "A map", "vo", "A short line of yours.", extra);

test("the canvas's scoring, number for number: a strong fit always; a lighter one only after two scenes told plainly; never the same way twice running", () => {
  const canvas = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
  assert.ok(canvas.includes("(p.fit || 1) - (this.mainDev(p) === prev ? 4 : 0) - (this.mainDev(p) === prev2 ? 2 : 0)"));
  assert.ok(canvas.includes('sc(best) >= 4 || (sc(best) >= 3 && prev === "held" && prev2 === "held")'));
  /* Words that move fits 3: a lighter one. Five scenes that are each offered only that. */
  const five = ["a", "b", "c", "d", "e"].map((id) => sec(id, [line()]));
  /* Nothing has been told plainly yet at the start ("" is not "held"), so the first two wait; the third is taken; then two rest. */
  assert.deepEqual(pitchFilm(five, none).map((x) => x.section), ["c"]);
  const eight = ["a", "b", "c", "d", "e", "f", "g", "h"].map((id) => sec(id, [line()]));
  assert.deepEqual(pitchFilm(eight, none).map((x) => x.section), ["c", "f"]);
  /* A page to read fits 4: taken at once, wherever it is. */
  const page = sec("p", [blk("archive", "The letter", "breathe")]);
  const withPage = [page, ...five];
  const got = pitchFilm(withPage, (s) => (s.id === "p" ? () => true : () => false));
  assert.deepEqual(got.map((x) => [x.section, x.pitch.way]), [["p", "read"], ["c", "kinetic"]]);
  /* Two pages running: the second would repeat the first's way (4 − 4), so its other offer is weighed, and nothing earns it. */
  const two = [sec("p1", [blk("archive", "The letter", "breathe")]), sec("p2", [blk("archive", "The report", "breathe")])];
  assert.deepEqual(pitchFilm(two, () => () => true).map((x) => [x.section, x.pitch.way]), [["p1", "read"]]);
});

test("the way two scenes back counts too: a page, a scene with nothing to pitch, then another page is not read again so soon", () => {
  const page = (id: string) => sec(id, [blk("archive", "The letter", "breathe")]);
  const plain = sec("q", [blk("found", "x", "sync", "His words.")]);
  /* The third scene's reading scores 4 − 2, and its pull back 2: neither earns it. */
  assert.deepEqual(pitchFilm([page("p1"), plain, page("p2")], () => () => true).map((x) => x.section), ["p1"]);
  /* Three scenes on, it is far enough back. */
  assert.deepEqual(pitchFilm([page("p1"), plain, plain, page("p2")], () => () => true).map((x) => x.section), ["p1", "p2"]);
});

test("a scene already told some way is left as it is, and counts as that way for the scenes after it", () => {
  const told = sec("a", [line({ device: "kinetic" })]);
  const rest = ["b", "c", "d"].map((id) => sec(id, [line()]));
  /* After a kinetic scene, b would repeat it (3 − 4) and c is two after it (3 − 2): neither. d has two plain scenes before it. */
  assert.deepEqual(pitchFilm([told, ...rest], none).map((x) => x.section), ["d"]);
  assert.ok(!pitchFilm([told], none).length);
  /* A page already being read, then another page: reading it too would repeat the scene before. */
  const reading = sec("r", [blk("archive", "The letter", "breathe", "", { camera: { move: "read" } })]);
  assert.deepEqual(pitchFilm([reading, sec("p", [blk("archive", "The report", "breathe")])], () => () => true), []);
  assert.equal(toldThisWay(told.blocks[0], "kinetic"), true);
  assert.equal(toldThisWay(rest[0].blocks[0], "kinetic"), false);
});

test("the step's line is the canvas's: how many scenes, and the first three ways by name", () => {
  const p = (name: string) => ({ pitch: { name } }) as never;
  assert.equal(tellLabel([p("Words that move")]), "Tell 1 scene differently — words that move");
  assert.equal(tellLabel([p("Read it on screen"), p("Words that move"), p("Archive reveal"), p("Words that move")]), "Tell 4 scenes differently — read it on screen, words that move, archive reveal");
});

const film = filmFrom(sampleFilmPlan(), {});

test("a direction in the canvas's words plans the step for the scenes it applies to; a montage asked for by name is said to be left out", () => {
  const p = planDirection(film, "make the whole film less static", null, new Set(), 2);
  const step = p.steps.find((s) => s.tell);
  assert.ok(step, JSON.stringify(p));
  const picks = pitchFilm(film.sections, none);
  assert.ok(picks.length >= 2, `the sample film is pitched ${picks.length}`);
  assert.deepEqual(step!.tell, picks.map((x) => ({ ref: { section: x.section, i: x.pitch.i }, way: x.pitch.way })));
  assert.equal(step!.kind, "rule");
  assert.equal(step!.label, tellLabel(picks));
  assert.deepEqual(p.leftOut, []);
  /* It costs nothing: no crew is sent. */
  assert.equal(p.costUsd, 0);
  /* Inside one scene it is that scene's only. */
  const one = planDirection(film, "more energy here", picks[0].section, new Set(), 2);
  assert.ok((one.steps.find((s) => s.tell)?.tell ?? []).every((t) => t.ref.section === picks[0].section));
  /* Named, the ways that aren't built are said. */
  const m = planDirection(film, "give the whole film more energy — montage where it fits", null, new Set(), 2);
  assert.ok(m.steps.some((s) => s.tell));
  assert.deepEqual(m.leftOut, ["a montage or a cut to music, which need a shot that can hold several pictures"]);
  /* And a film with nothing to pitch says that, not nothing. */
  const bare = { ...film, sections: [sec("x", [blk("found", "x", "sync", "His words.")])] } as typeof film;
  const none2 = planDirection(bare, "make the whole film more dynamic", null, new Set(), 2);
  assert.ok(!none2.steps.some((s) => s.tell));
  assert.deepEqual(none2.leftOut, ["telling scenes another way: no scene here is offered one it isn’t already told"]);
});

test("ACCEPTANCE: said to the sample film, Go pressed, and each scene it named has its shot told the new way; said again, there is nothing left to do", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const fp = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, fp);
  await sayToFilm(db, id, { film: now.film, targetS: fp.targetS, ceilingUsd: 2, busy: now.busy }, "make the whole film less static", null, Date.now());
  const offer = (await filmTalk(db, id)).at(-1)!;
  assert.equal(offer.offer?.kind, "direction");
  const step = offer.offer!.plan!.steps.find((s) => s.tell)!;
  assert.ok(step.tell!.length >= 2);
  /* Nothing is told another way before Go. */
  assert.ok(now.film.sections.every((s) => s.blocks.every((b) => !b.device)));
  const out = await answerOffer(db, id, offer.id, true);
  let sent = 0;
  await goDirection(db, id, out!.direction!.talkId, out!.direction!.plan, now.film, now.busy, async () => (sent++, { runId: null, drawingIds: [] }));
  assert.equal(sent, 0, "no crew is sent for it");
  now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  for (const t of step.tell!) {
    const b = now.film.sections.find((s) => s.id === t.ref.section)!.blocks[t.ref.i];
    assert.equal(toldThisWay(b, t.way), true, `${t.ref.section}:${t.ref.i} ${t.way}`);
  }
  /* One rule a shot, each saying what it did. */
  const said = now.rules.filter((r) => /told with words that move\.$/.test(r.text ?? ""));
  assert.equal(said.length, step.tell!.filter((t) => t.way === "kinetic").length);
  /* The plan, looked at again, has nothing of that step left; and pitching the film again offers none of those scenes. */
  assert.ok(!stillToDo(out!.direction!.plan, now.film, now.busy).some((s) => s.tell));
  const again = new Set(pitchFilm(now.film.sections, none).map((x) => x.section));
  assert.ok(step.tell!.every((t) => !again.has(t.ref.section)));
  /* The scene's own page agrees: the way is on. */
  const first = now.film.sections.find((s) => s.id === step.tell![0].ref.section)!;
  assert.equal(pitchesFor(first, () => false).find((p) => p.way === step.tell![0].way)!.on, true);
});

test("the conversation is given the film's photos, so the camera's ways can be pitched from it", () => {
  const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", "src", ...p), "utf8");
  assert.ok(src("index.ts").includes("{ film: now.film, stills: (sec) => photoOn(now.clips, sec), targetS: plan.targetS,"));
  assert.ok(src("film-talk-store.ts").includes("film.wide, undefined, film.gen, film.stills);"));
  assert.ok(src("film-talk.ts").includes("const p = planDirection(film, text, scope, busy, ceilingUsd, wide, gen, stills);"));
});
