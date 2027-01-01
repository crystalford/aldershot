/**
 * A DIRECTION THAT ASKS FOR GENERATED PICTURES — the Manual's own example:
 * "make act two feel like an old documentary, NASA footage wherever it
 * exists, a painted depiction for Kepler's dream" (design/canvas, Manual and
 * Studio `planDirection`).
 *
 * In the person's terms: say it and the plan has a step for it — which
 * shots, at most three, what they come to — and Go makes those shots
 * generated and sends them, with the list showing where it's up to. When
 * generated pictures can't be had for the account, the plan says why
 * rather than leaving them out as "not made here".
 *
 * Underneath: asking is the person's choice for those shots, written as
 * each shot's own rule so any can be put back; the moments made to be felt
 * go first and lines marked as claims last; a strict film's kept-off shots
 * are never planned; the plan never asks for more than the limit has left.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { editShot, filmFrom, filmNow, generateShots, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { GEN_AT_ONCE, isDirection, planDirection, planHead, planSays, stillToDo, type GenRoom } from "../src/film-direction.ts";
import { directionProgress, filmDirections, goDirection } from "../src/film-direction-store.ts";
import { answerOffer, filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { startDrawings, type PictureOffer } from "../src/film-drawings.ts";
import { pictureNeed, type BlockRef } from "../src/film-needs.ts";
import { NO_MAKER } from "../src/maker-keys.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const film = filmFrom(sampleFilmPlan(), {});
const NOBODY: ReadonlySet<string> = new Set();
const OURS: PictureOffer = { can: true, says: "FLUX.2 [dev], which comes with your plan. $0.00 of your $50.00 limit this month.", price: "$0.07 each", eachUsd: 0.07, leftUsd: 50 };
const room = (o: Partial<GenRoom> = {}): GenRoom => ({ offer: OURS, off: new Set(), claimed: new Set(), ...o });
const key = (r: BlockRef) => `${r.section}:${r.i}`;
const ASK = "show what he imagined, as a depiction";
const at = (k: string) => { const [s, i] = k.split(":"); return film.sections.find((x) => x.id === s)!.blocks[Number(i)]; };

test("ACCEPTANCE: asked for, the plan has a step for generated pictures — its shots, in the canvas's words, and what they come to", () => {
  const p = planDirection(film, ASK, null, NOBODY, 2, undefined, room());
  const step = p.steps.find((s) => s.kind === "gen")!;
  assert.ok(step, "a generated step");
  assert.equal(step.refs.length, GEN_AT_ONCE);
  assert.equal(GEN_AT_ONCE, 3);
  assert.ok(studio.includes(".slice(0, sec ? 2 : 3)"), "the canvas's three at once");
  /* Its words: the canvas's label for stills. */
  assert.equal(step.label, "Generate 3 drawn stills with a slow push in for 3 shots");
  assert.ok(studio.includes('" with a slow push in"') && studio.includes('"Generate "'));
  /* Every one is a drawing, and the moments made to be felt come first. */
  for (const r of step.refs) assert.equal(at(key(r)).picture.kind, "sketch");
  /* The sample film has two drawn moments made to be felt: they are the first two, and the third is a drawing under words. */
  assert.deepEqual(step.refs.slice(0, 2).map(key), ["s5:1", "s14:1"]);
  assert.deepEqual(step.refs.map((r) => ["breathe", "silence"].includes(at(key(r)).sound.mode)), [true, true, false]);
  /* What they come to, and the head says it. */
  assert.ok(Math.abs(step.usd! - 0.21) < 1e-9 && Math.abs(p.costUsd - 0.21) < 1e-9);
  assert.equal(planHead(p), "3 shots for the crew · up to $0.21");
  assert.equal(p.leftOut.includes("generated pictures"), false);
  assert.equal(p.cant, undefined);
  /* With Scout sent too, the two add up. */
  const both = planDirection(film, `NASA footage wherever it exists, and ${ASK}`, null, NOBODY, 2, undefined, room());
  assert.deepEqual(both.steps.map((s) => s.kind), ["scout", "gen"]);
  assert.ok(Math.abs(both.costUsd - 2.21) < 1e-9);
  /* On the person's own key it comes to nothing of ours. */
  const own = planDirection(film, ASK, null, NOBODY, 2, undefined, room({ offer: { ...OURS, eachUsd: 0, leftUsd: null, price: "on your key" } }));
  assert.equal(planHead(own), "3 shots for the crew · nothing to pay");
  /* In one scene, it says which: one drawing there, under a line of yours. */
  const inScene = planDirection(film, ASK, "s3", NOBODY, 2, undefined, room());
  assert.deepEqual(inScene.steps.map((s) => [s.kind, s.refs.map(key), s.label]), [["gen", ["s3:1"], "Generate a drawn still with a slow push in for “What he meant”"]]);
});

test("asking for generated pictures in so many words is a direction, however short — and a question about them is not", () => {
  for (const t of ["generate a picture for this", "a depiction here", "Depict the dream", "a painted depiction for Kepler’s dream"]) assert.ok(isDirection(t), t);
  for (const t of ["is this a depiction?", "what does depict mean", "can you generate pictures?", "why was this generated"]) assert.ok(!isDirection(t), t);
  /* The canvas's own test still decides everything else. */
  assert.ok(studio.includes('isDirection(t) { return /(feel like|look like|in the style|style of|wherever|everywhere|whole film|'));
  assert.ok(isDirection("make the whole video feel like a newsreel") && !isDirection("Hold the hatch shot longer here"));
});

test("which shots: drawings and shots already chosen as generated, not busy, not kept off; moments made to be felt first, claims last", () => {
  const s4 = film.sections.find((s) => s.id === "s4")!;
  assert.deepEqual(s4.blocks.map((b) => [b.picture.kind, b.sound.mode]), [["you", "vo"], ["card", "breathe"], ["sketch", "vo"]]);
  /* In "A probe about probes": only the drawing. Not you, not the card — its words are its picture. */
  const one = (r: Partial<GenRoom> = {}, busy = NOBODY) => planDirection(film, ASK, "s4", busy, 2, undefined, room(r)).steps.find((s) => s.kind === "gen")?.refs.map(key) ?? [];
  assert.deepEqual(one(), ["s4:2"]);
  /* With the crew already: not planned twice. */
  assert.deepEqual(one({}, new Set(["s4:2"])), []);
  /* Where a strict film keeps generated pictures off: never. */
  assert.deepEqual(one({ off: new Set(["s4:2"]) }), []);
  /* Order: a breath before words, and a line marked as a claim after one that isn't. */
  const s5 = film.sections.find((s) => s.id === "s5")!;
  assert.deepEqual(s5.blocks.map((b) => [b.picture.kind, b.sound.mode]), [["wanted", "vo"], ["sketch", "breathe"], ["you", "vo"]]);
  const act1 = planDirection(film, `${ASK}, in act one`, null, NOBODY, 2, undefined, room({ claimed: new Set(["s3:1"]) })).steps.find((s) => s.kind === "gen")!.refs.map(key);
  const order = (k: string) => act1.indexOf(k);
  assert.ok(act1.every((k) => at(k).picture.kind === "sketch"));
  const words = act1.filter((k) => at(k).sound.mode === "vo"), quiet = act1.filter((k) => at(k).sound.mode !== "vo");
  assert.ok(quiet.every((q) => words.every((w) => order(q) < order(w))), "the moments made to be felt first");
  /* A shot already chosen as generated and not made is its to make; one already made is not. */
  const rules = [{ id: "g", on: true, kind: "shot" as const, section: "s4", block: 2, at: 1, picture: { kind: "gen" as const, what: "A probe" } }];
  const chosen = filmFrom(sampleFilmPlan(), { rules });
  /* (rules reach the film through the plan as it stands; here the plan is given them directly) */
  const planned = filmFrom((() => { const p = sampleFilmPlan(); p.sections.find((s) => s.id === "s4")!.blocks[2].picture = { kind: "gen", what: "A probe", status: "have" }; return p; })(), {});
  assert.equal(pictureNeed(planned.sections.find((s) => s.id === "s4")!.blocks[2]), "empty", "a generated shot with no picture is a ghost");
  assert.deepEqual(planDirection(planned, ASK, "s4", NOBODY, 2, undefined, room()).steps.find((s) => s.kind === "gen")?.refs.map(key), ["s4:2"]);
  const made = filmFrom((() => { const p = sampleFilmPlan(); p.sections.find((s) => s.id === "s4")!.blocks[2].picture = { kind: "gen", what: "A probe", status: "have" }; return p; })(), {
    drawings: [{ id: "p", ref: { section: "s4", i: 2 }, state: "done", drawing: null, picture: { key: "u/u1/x.jpg", mime: "image/jpeg", maker: "cloudflare", model: "m" }, why: null, at: 5 }],
  });
  assert.equal(planDirection(made, ASK, "s4", NOBODY, 2, undefined, room()).steps.some((s) => s.kind === "gen"), false, "already made: nothing to generate");
  assert.ok(chosen);
});

test("ACCEPTANCE: when they can't be had, the plan says why — and never asks for more than the limit has left", () => {
  /* Nobody makes them for this account: the two ways to get one, not "isn't made here". */
  let p = planDirection(film, ASK, null, NOBODY, 2, undefined, room({ offer: { can: false, says: NO_MAKER, price: "", eachUsd: 0, leftUsd: 0 } }));
  assert.deepEqual([p.steps.length, p.leftOut, p.cant], [0, [], [NO_MAKER]]);
  assert.equal(planSays(p), `I couldn’t turn that into steps for the whole video. ${NO_MAKER}`);
  /* Room for two of the three: two are planned. */
  p = planDirection(film, ASK, null, NOBODY, 2, undefined, room({ offer: { ...OURS, leftUsd: 0.15 } }));
  assert.equal(p.steps.find((s) => s.kind === "gen")!.refs.length, 2);
  assert.equal(p.steps.find((s) => s.kind === "gen")!.label, "Generate 2 drawn stills with a slow push in for 2 shots");
  /* Room for none: said, with where the limit stands. */
  p = planDirection(film, ASK, null, NOBODY, 2, undefined, room({ offer: { ...OURS, leftUsd: 0.01 } }));
  assert.deepEqual([p.steps.length, p.cant], [0, [`Generated pictures would go over your limit. ${OURS.says}`]]);
  /* Beside steps it can take, why is said after them. */
  p = planDirection(film, `NASA footage wherever it exists, and ${ASK}`, null, NOBODY, 2, undefined, room({ offer: { can: false, says: NO_MAKER, price: "", eachUsd: 0, leftUsd: 0 } }));
  assert.deepEqual(p.steps.map((s) => s.kind), ["scout"]);
  assert.ok(planSays(p).endsWith(` ${NO_MAKER}`));
  /* Nothing known about pictures for the account (a caller that doesn't ask): named as left out, as before. */
  p = planDirection(film, ASK, null, NOBODY, 2);
  assert.deepEqual([p.steps.length, p.leftOut], [0, ["generated pictures"]]);
  /* It doesn't fall back to line drawings for something it was asked to generate. */
  for (const q of [room({ offer: { can: false, says: NO_MAKER, price: "", eachUsd: 0, leftUsd: 0 } }), room({ offer: { ...OURS, leftUsd: 0.01 } })]) {
    assert.equal(planDirection(film, ASK, null, NOBODY, 2, undefined, q).steps.some((s) => s.kind === "sketch"), false);
  }
});

async function live() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const state = async () => {
    const plan = (await getFilmPlan(db, id))!;
    return { plan, now: await filmNow(db, id, plan) };
  };
  return { raw, db, id, state };
}

test("the shots a direction asked for become generated by their own rules: a drawing is made one, one already chosen is left, anything else is not", async () => {
  const f = await live();
  let s = await f.state();
  await editShot(f.db, f.id, s.plan, { section: "s4", i: 2 }, { kind: "gen", what: "A probe leaving" }, 1000);
  s = await f.state();
  const asked = [{ section: "s3", i: 1 }, { section: "s4", i: 2 }, { section: "s4", i: 1 }, { section: "s5", i: 0 }, { section: "s2", i: 2 }, { section: "nope", i: 0 }];
  const before = (await getFilmRules(f.db, f.id, 3)).length;
  const out = await generateShots(f.db, f.id, s.plan, asked, 5000);
  assert.deepEqual(out.map(key), ["s3:1", "s4:2"], "the drawing and the one already chosen; not the card, the real shot or you");
  assert.equal((await getFilmRules(f.db, f.id, 3)).length, before + 1, "one rule: only the drawing needed one");
  s = await f.state();
  const b = s.now.film.sections.find((x) => x.id === "s3")!.blocks[1];
  assert.deepEqual([b.picture.kind, b.picture.what], ["gen", film.sections.find((x) => x.id === "s3")!.blocks[1].picture.what], "showing what it already showed");
});

test("ACCEPTANCE: said, offered, Go — the shots are made generated and sent, and the list follows them", async () => {
  const f = await live();
  let s = await f.state();
  const T = Date.now();
  await sayToFilm(f.db, f.id, { film: s.now.film, targetS: s.plan.targetS, ceilingUsd: 2, busy: s.now.busy, gen: room() }, `draw the diagrams, and ${ASK}`, "s4", T + 1000);
  const offer = (await filmTalk(f.db, f.id)).at(-1)!;
  assert.equal(offer.offer?.kind, "direction");
  const steps = offer.offer!.plan!.steps;
  /* The shot to be generated is not also sent to Sketch: it would be made, and paid for, twice. */
  assert.deepEqual(steps.map((x) => [x.kind, x.refs.map(key)]), [["gen", ["s4:2"]], ["sketch", ["s4:1"]]]);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_drawings").get() as { n: number }).n, 0, "nothing is made or sent before Go");

  const out = await answerOffer(f.db, f.id, offer.id, true);
  const sent: Array<{ scout: string[]; draw: string[]; gen: string[] }> = [];
  const did = await goDirection(f.db, f.id, out!.direction!.talkId, out!.direction!.plan, s.now.film, s.now.busy, async (scout, draw, gen) => {
    /* The worker's part: the generated shots made generated, then everything sent in the order drawings, generated. */
    const made = await generateShots(f.db, f.id, s.plan, gen, T + 2000);
    sent.push({ scout: scout.map(key), draw: draw.map(key), gen: made.map(key) });
    return { runId: null, drawingIds: await startDrawings(f.db, f.id, [...draw, ...made], T + 2001) };
  }, T + 2000);
  assert.ok(did);
  assert.deepEqual(sent, [{ scout: [], draw: ["s4:1"], gen: ["s4:2"] }]);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_drawings WHERE section = 's4' AND block = 2").get() as { n: number }).n, 1, "one row for the shot, so one picture");
  /* Each step follows its own rows: Sketch's two, then the generated one. */
  const [d] = await filmDirections(f.db, f.id);
  const genStep = d.steps.find((x) => x.kind === "gen")!, drawStep = d.steps.find((x) => x.kind === "sketch")!;
  assert.deepEqual([drawStep.drawingIds!.length, genStep.drawingIds!.length], [1, 1]);
  assert.ok(!drawStep.drawingIds!.includes(genStep.drawingIds![0]));
  /* The shot is generated now, by its own rule. */
  s = await f.state();
  assert.equal(s.now.film.sections.find((x) => x.id === "s4")!.blocks[2].picture.kind, "gen");
  /* Progress: the picture made, counted as back to approve; failed, counted as not. */
  f.raw.prepare("UPDATE film_drawings SET state = 'done', picture = 'u/u1/films/x/pictures/p.jpg', mime = 'image/jpeg', maker = 'cloudflare' WHERE id = ?").run(genStep.drawingIds![0]);
  s = await f.state();
  let prog = directionProgress(d, s.now.runs, s.now.finds, s.now.drawings, T + 3000);
  assert.deepEqual(prog.steps.find((x) => x.kind === "gen"), { label: genStep.label, kind: "gen", finished: 1, of: 1, state: "done" });
  assert.equal(prog.drawn, 1);
  f.raw.prepare("UPDATE film_drawings SET state = 'failed', why = 'The picture model didn’t answer.', picture = NULL WHERE id = ?").run(genStep.drawingIds![0]);
  s = await f.state();
  prog = directionProgress(d, s.now.runs, s.now.finds, s.now.drawings, T + 3000);
  assert.deepEqual([prog.drawn, prog.failedDraw], [0, 1]);
});

test("Go sends nothing twice: a generated step keeps only the shots still waiting for it", () => {
  const p = planDirection(film, ASK, "s4", NOBODY, 2, undefined, room());
  assert.deepEqual(stillToDo(p, film, NOBODY).map((s) => [s.kind, s.refs.map(key)]), [["gen", ["s4:2"]]]);
  /* With the crew: nothing left to send. */
  assert.deepEqual(stillToDo(p, film, new Set(["s4:2"])), []);
  /* Made since: nothing left either. */
  const made = filmFrom((() => { const q = sampleFilmPlan(); q.sections.find((s) => s.id === "s4")!.blocks[2].picture = { kind: "gen", what: "A probe", status: "have" }; return q; })(), {
    drawings: [{ id: "p", ref: { section: "s4", i: 2 }, state: "done", drawing: null, picture: { key: "u/u1/x.jpg", mime: "image/jpeg", maker: "cloudflare", model: "m" }, why: null, at: 5 }],
  });
  assert.deepEqual(stillToDo(p, made, NOBODY), []);
});

test("the worker gives the conversation what it needs, and makes the shots generated before sending them", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.ok(index.includes("gen: await genRoom(c.env, user, project.id, now),"));
  assert.ok(index.includes("offer: await pictureOffer(env, user.id, user.plan),"));
  assert.ok(index.includes("off: new Set(planned ? strictShots(planned, now.rules).keys() : []),"));
  assert.ok(index.includes("sendCrew(c.env, c.executionCtx, user.id, project.id, plan, now.film, scout, [...draw, ...(gen.length ? await generateShots(c.env.DB, project.id, plan, gen, Date.now(), genLook) : [])]),"));
});
