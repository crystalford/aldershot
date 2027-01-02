/**
 * HOW ANYTHING GENERATED LOOKS — the canvas's film-wide rule and a shot's
 * own style (Studio.dc.html: the Rules lens's `look`, the shot panel's
 * "Style", and the direction reader's look words).
 *
 * In the person's terms: under Rules there is "How anything generated
 * looks" with six choices — Drawn, Painted, Clay, Paper cut, Abstract, Photoreal —
 * and the film is Drawn until they pick. Pictures made after that are made
 * in the look chosen. A generated shot can have its own. A picture already
 * made keeps the look it was made in, and its page says which. Said in a
 * direction, "painted" sets the film's look, or, inside one scene, the look
 * of the shots that direction generates there.
 *
 * Underneath: a look changes one sentence of what the maker is sent and
 * never the sentences that keep a picture from carrying words and from
 * showing anyone real; Drawn is word for word what
 * was sent before there was a choice.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getLook, isLook, LOOK_DEFAULT, LOOK_NAME, LOOK_RULE, lookAsked, LOOKS, lookSays, setLook, type Look } from "../src/picture-look.ts";
import { LOOK_STYLE, PICTURE_LOOK, pictureLook, picturePrompt, SURFACE_LOOK, type PictureMade } from "../src/picture-makers.ts";
import { applyShotRules, parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmFrom, filmNow, generateShots, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { filmDrawings, pictureOf, runFilmDraw, startDrawings, type FilmDrawing, type PictureOffer } from "../src/film-drawings.ts";
import { isDirection, planDirection, stillToDo, type GenRoom } from "../src/film-direction.ts";
import { goDirection } from "../src/film-direction-store.ts";
import { getWide } from "../src/film-wide.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const S31 = { section: "s3", i: 1 };

test("the looks are the canvas's five in its order and its names, then Photoreal, and Drawn until someone chooses", () => {
  assert.ok(studio.includes('["look", "How anything generated looks", "Never photoreal, never anyone real, always labelled. This sets the style for the whole film.", [["drawn", "Drawn"], ["painted", "Painted"], ["clay", "Clay"], ["paper", "Paper cut"], ["abstract", "Abstract"]]]'));
  assert.deepEqual([...LOOKS], ["drawn", "painted", "clay", "paper", "abstract", "photo"]);
  assert.deepEqual(LOOKS.map((l) => LOOK_NAME[l]), ["Drawn", "Painted", "Clay", "Paper cut", "Abstract", "Photoreal"]);
  /* The canvas's "Never photoreal" went with decision 210; what is left of its line is the two things that aren't about taste. */
  assert.equal(LOOK_RULE.name, "How anything generated looks");
  assert.ok(!/never photoreal/i.test(LOOK_RULE.line) && /is labelled, and never shows a real person/.test(LOOK_RULE.line));
  /* The canvas's film starts Drawn. */
  assert.ok(studio.includes('look: "drawn", genfacts: "depict"'));
  assert.equal(LOOK_DEFAULT, "drawn");
  for (const l of LOOKS) assert.ok(isLook(l));
  for (const bad of ["photoreal", "Drawn", "", null, 3, undefined]) assert.equal(isLook(bad), false);
});

test("ACCEPTANCE: a look changes how a picture is drawn and never what it may be — no words and nobody real whatever the look, and only Photoreal is let be a photograph", () => {
  /* Drawn is what every picture was sent before there was a choice, to the letter: a film nobody has changed makes what it made. */
  assert.equal(
    PICTURE_LOOK,
    "Style: a flat, stylised editorial illustration — bold simple shapes, a limited palette, visible texture like a screen print or cut paper. It must not look like a photograph or a film still. No words, letters, numbers, captions, logos or watermarks anywhere in the picture. No recognisable real person: any figure is a simplified, anonymous shape. Wide 16:9 composition with one clear subject.",
  );
  assert.equal(pictureLook("drawn"), PICTURE_LOOK);
  assert.equal(picturePrompt("A lighthouse at dusk"), `A lighthouse at dusk. ${PICTURE_LOOK}`);
  assert.equal(picturePrompt("A lighthouse at dusk", "flat", "drawn"), picturePrompt("A lighthouse at dusk"));
  const seen = new Set<string>();
  for (const l of LOOKS) {
    const p = picturePrompt("A lighthouse at dusk", "flat", l);
    /* Its own sentence, once, straight after what the picture shows. */
    assert.ok(p.startsWith(`A lighthouse at dusk. Style: ${LOOK_STYLE[l]} `), l);
    seen.add(LOOK_STYLE[l]);
    /* And what no look is let off. */
    for (const must of ["No words, letters, numbers, captions, logos or watermarks anywhere in the picture.", "No recognisable real person: "]) assert.ok(p.includes(must), `${l}: ${must}`);
    /* The five that are drawn say they aren't a photograph; Photoreal asks for one, and isn't told the opposite in the next sentence. */
    assert.equal(p.includes("It must not look like a photograph or a film still."), l !== "photo", l);
    assert.equal(p.includes("any figure is a simplified, anonymous shape"), l !== "photo", l);
    assert.equal(/photo(graph|real)|realistic|cinematic|film still/i.test(LOOK_STYLE[l]), l === "photo", l);
    /* A globe in that look is still a surface: the look's sentence, and the surface's rules in place of a composition. */
    const g = picturePrompt("Mars", "globe", l);
    assert.ok(g.includes(`Style: ${LOOK_STYLE[l]} `) && g.includes("The surface fills the whole rectangular frame") && !g.includes("one clear subject"), l);
  }
  assert.equal(seen.size, 6, "six different looks");
  assert.ok(picturePrompt("Mars", "globe").endsWith(SURFACE_LOOK));
});

function db() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const d = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan) VALUES ('u1', 'a@example.com', 'creator')").run();
  return { raw, db: d };
}

test("ACCEPTANCE: the film's look is kept as a rule — the newest choice stands, choosing the same again writes nothing, and the switches beside it are untouched", async () => {
  const { raw, db: d } = db();
  const id = await openSampleFilm(d, "u1");
  const rows = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules WHERE project_id = ?").get(id) as { n: number }).n;
  assert.equal(await getLook(d, id), "drawn");
  assert.equal(await setLook(d, id, "drawn", 1000), false, "it already is");
  assert.equal(rows(), 0);
  assert.equal(await setLook(d, id, "painted", 2000), true);
  assert.equal(await getLook(d, id), "painted");
  assert.equal(await setLook(d, id, "painted", 3000), false);
  assert.equal(rows(), 1);
  assert.equal(await setLook(d, id, "clay", 4000), true);
  assert.equal(await setLook(d, id, "drawn", 5000), true, "back to Drawn is a choice too");
  assert.deepEqual([await getLook(d, id), rows()], ["drawn", 3]);
  /* Nothing that isn't one of the five is kept, or read back. */
  assert.equal(await setLook(d, id, "photoreal" as Look, 6000), false);
  await setLook(d, id, "clay", 6500);
  raw.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES ('x', ?, 'look', 1, 'photoreal', 9000)").run(id);
  assert.equal(await getLook(d, id), "clay", "a value that isn't a look doesn't hide the choice before it");
  /* Another film has its own, and the film-wide switches don't see a look as one of theirs. */
  raw.prepare("INSERT INTO v2_users (id, email, plan) VALUES ('u2', 'b@example.com', 'creator')").run();
  const other = await openSampleFilm(d, "u2");
  assert.notEqual(other, id);
  await setLook(d, other, "abstract", 7000);
  assert.deepEqual([await getLook(d, id), await getLook(d, other)], ["clay", "abstract"]);
  assert.deepEqual(await getWide(d, other), { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: true, captions: false, strict: false, read: false, loop: false, look: "abstract" });
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 6, 7, 8]);
const MADE: PictureMade = { bytes: JPEG, mime: "image/jpeg", maker: "cloudflare", model: "m", paidBy: "us", costUsd: 0.02 };

async function film(refs = [S31]) {
  const { raw, db: d } = db();
  const id = await openSampleFilm(d, "u1");
  let t = 1000;
  for (const r of refs) await editShot(d, id, (await getFilmPlan(d, id))!, r, { kind: "gen", what: "A lighthouse at dusk" }, (t += 10));
  const env = { DB: d, MEDIA: { async put() {} } } as unknown as Pick<Env, "DB"> & Partial<Env>;
  const state = async () => { const plan = (await getFilmPlan(d, id))!; return { plan, now: await filmNow(d, id, plan) }; };
  const asked: Array<{ what: string; look?: string }> = [];
  const make = async (shots = refs) => {
    const { now } = await state();
    const ids = await startDrawings(d, id, shots, Date.now());
    await runFilmDraw(env, "u1", id, ids, now.film, async () => { throw new Error("no"); }, {
      makerFor: async () => ({ maker: "cloudflare", says: "x" }),
      make: async (_e, _m, what, o) => { asked.push({ what, ...(o.look ? { look: o.look } : {}) }); return MADE; },
      depth: async () => false,
    });
    return ids;
  };
  return { raw, db: d, id, state, make, asked };
}

test("ACCEPTANCE: a picture is made in the film's look, or the shot's own; the look it was made in stays on it", async () => {
  const S51 = { section: "s5", i: 1 };
  const f = await film([S31, S51]);
  /* Nobody has chosen: Drawn, which is what a maker is sent when nothing is said. */
  await f.make();
  assert.deepEqual(f.asked.map((a) => a.look), [undefined, undefined]);
  let pics = await filmDrawings(f.db, f.id);
  assert.equal(pictureOf(pics, S31)!.look, "drawn");

  /* The film is Painted from now on; one shot is Clay on its own. */
  await setLook(f.db, f.id, "painted");
  await editShot(f.db, f.id, (await f.state()).plan, S51, { look: "clay", lookWas: "painted" }, 5000);
  f.asked.length = 0;
  await f.make();
  assert.deepEqual(f.asked.map((a) => a.look), ["painted", "clay"]);
  pics = await filmDrawings(f.db, f.id);
  assert.deepEqual([pictureOf(pics, S31)!.look, pictureOf(pics, S51)!.look], ["painted", "clay"]);
  /* The first pictures are still there, as what they were made as. */
  assert.deepEqual(pics.filter((p) => p.picture).map((p) => p.picture!.look), ["drawn", "drawn", "painted", "clay"]);
  /* A picture stored before there was a choice has no look on its row, and is read as having none said. */
  f.raw.prepare("UPDATE film_drawings SET look = NULL").run();
  assert.equal(pictureOf(await filmDrawings(f.db, f.id), S31)!.look, undefined);
});

const rule = (o: Record<string, unknown>) => parseSectionRule({ kind: "shot", section: "s3", block: 1, text: "t", ...o }, "r", true, 3);

test("a shot's own look is a shot rule, closed to the five; saved only when it isn't what the page showed; and its picture stays", async () => {
  assert.equal(rule({ look: "clay" }).look, "clay");
  for (const bad of ["photoreal", "Clay", "", 3, null, { look: "clay" }]) assert.throws(() => rule({ look: bad }), PlanShapeError, JSON.stringify(bad));
  /* Applied: the newest holds; a stored plan never carries one. */
  const r = (at: number, look: Look, on = true): SectionRule => ({ id: `l${at}`, on, kind: "shot", section: "s3", block: 1, at, look });
  const lookOf = (rules: SectionRule[]) => applyShotRules(sampleFilmPlan(), rules).sections.find((s) => s.id === "s3")!.blocks[1].look;
  assert.equal(lookOf([]), undefined);
  assert.equal(lookOf([r(1, "clay"), r(2, "paper")]), "paper");
  assert.equal(lookOf([r(1, "clay", false)]), undefined);

  const f = await film();
  let t = 2000;
  const set = async (to: Parameters<typeof editShot>[4], ref = S31) => editShot(f.db, f.id, (await f.state()).plan, ref, to, (t += 10));
  /* The page showed the film's look, Drawn, and the person left it: nothing. */
  assert.equal(await set({ look: "drawn", lookWas: "drawn" }), 0);
  /* They chose another: the shot's own. */
  assert.equal(await set({ look: "paper", lookWas: "drawn" }), 1);
  assert.equal((await getFilmRules(f.db, f.id, 3)).at(-1)!.text, "“What he meant”, shot 2: its generated picture is paper cut.");
  assert.equal(await set({ look: "paper", lookWas: "drawn" }), 0, "the same again");
  /* Back to the film's look is a choice against its own, so it is written. */
  assert.equal(await set({ look: "drawn", lookWas: "drawn" }), 1);
  /* Not one of the five, or a shot that isn't generated: nothing. */
  assert.equal(await set({ look: "photoreal", lookWas: "drawn" }), 0);
  assert.equal(await set({ look: "clay", lookWas: "drawn" }, { section: "s4", i: 2 }), 0);
  /* A picture made before stays the shot's picture: a look isn't an edit that throws it away. */
  await f.make();
  await set({ look: "clay", lookWas: "drawn" });
  const { now } = await f.state();
  assert.equal(pictureOf(now.drawings, S31)!.look, "drawn");
  assert.equal(now.film.sections.find((s) => s.id === "s3")!.blocks[1].look, "clay");
});

// ── said in a direction ────────────────────────────────────────────────

const plan0 = filmFrom(sampleFilmPlan(), {});
const NOBODY: ReadonlySet<string> = new Set();
const OURS: PictureOffer = { can: true, says: "FLUX.2 [dev], which comes with your plan.", price: "$0.07 each", eachUsd: 0.07, leftUsd: 50 };
const room = (o: Partial<GenRoom> = {}): GenRoom => ({ offer: OURS, off: new Set(), claimed: new Set(), ...o });

test("the words that name a look are the canvas's — and the paper in a newspaper isn't one", () => {
  assert.ok(studio.includes('const look = /paint/.test(t) ? "painted" : /\\bclay\\b/.test(t) ? "clay" : /(paper|cut.?out|collage)/.test(t) ? "paper" : /abstract/.test(t) ? "abstract" : /(\\bink\\b|line art|hand.?drawn)/.test(t) ? "drawn" : null;'));
  for (const [t, l] of [
    ["a painted depiction for Kepler’s dream", "painted"], ["paint it", "painted"], ["make it clay", "clay"], ["as a cut-out", "paper"], ["a collage", "paper"],
    ["paper cut stills", "paper"], ["in cut paper", "paper"], ["make them in paper", "paper"], ["a paper look", "paper"], ["something abstract", "abstract"], ["ink drawings", "drawn"], ["hand-drawn", "drawn"], ["line art", "drawn"],
  ] as const) assert.equal(lookAsked(t), l, t);
  /* Narrower than the canvas, on purpose: a film about the news says "paper" all the time. */
  for (const t of ["find what the paper printed", "the newspaper’s front page", "NASA footage wherever it exists", "his paper on gravity", "make it feel like an old documentary", "claymore"]) assert.equal(lookAsked(t), null, t);
  assert.equal(lookSays("painted"), "Anything generated is painted from now on");
  assert.ok(studio.includes('label: "Anything generated is " + look + " from now on"'));
});

test("ACCEPTANCE: said for the whole film, a look is the film's rule from now on and the stills are named in it; said in one scene, it goes with that scene's shots and the film's rule is left alone", () => {
  /* The whole film. */
  let p = planDirection(plan0, "a painted depiction of what he imagined", null, NOBODY, 2, undefined, room());
  assert.deepEqual(p.steps.map((s) => [s.kind, s.label, s.look ?? null]), [
    ["rule", "Anything generated is painted from now on", "painted"],
    ["gen", "Generate 3 painted stills with a slow push in for 3 shots", null],
  ]);
  assert.ok(!p.leftOut.some((x) => /look/.test(x)), "a look is no longer something it can't do");
  /* Already painted: there is no rule to change, and the stills are still named painted. */
  p = planDirection(plan0, "a painted depiction of what he imagined", null, NOBODY, 2, undefined, room({ look: "painted" }));
  assert.deepEqual(p.steps.map((s) => [s.kind, s.label]), [["gen", "Generate 3 painted stills with a slow push in for 3 shots"]]);
  /* No look said: the film's own names them. */
  p = planDirection(plan0, "a depiction of what he imagined", null, NOBODY, 2, undefined, room({ look: "clay" }));
  assert.deepEqual(p.steps.map((s) => [s.kind, s.label, s.look ?? null]), [["gen", "Generate 3 clay stills with a slow push in for 3 shots", null]]);
  /* A look alone is a direction, and its plan is the one rule. */
  assert.ok(isDirection("make everything generated look like a painting"));
  p = planDirection(plan0, "make everything generated look like a painting", null, NOBODY, 2, undefined, room());
  assert.deepEqual(p.steps.filter((s) => s.kind === "rule").map((s) => s.look), ["painted"]);

  /* One scene: its shot carries the look, and the film keeps its own. */
  p = planDirection(plan0, "a clay depiction here", "s3", NOBODY, 2, undefined, room());
  assert.deepEqual(p.steps.map((s) => [s.kind, s.label, s.look ?? null]), [["gen", "Generate a clay still with a slow push in for “What he meant”", "clay"]]);
  /* In a scene that asks for the film's own look, nothing extra is carried. */
  p = planDirection(plan0, "a clay depiction here", "s3", NOBODY, 2, undefined, room({ look: "clay" }));
  assert.equal(p.steps[0].look, undefined);
  /* In a scene with nothing to generate, the look changes nothing, and that is said. */
  p = planDirection(plan0, "make it painted", "s1", NOBODY, 2, undefined, room());
  assert.ok(!p.steps.some((s) => s.look));
  assert.deepEqual([p.steps, p.leftOut, p.cant], [[], [], ["Nothing in “Cold open: the numbers” is waiting to be generated, so there is nothing to make painted. For every generated picture from now on, set the look under Rules."]]);

  /* Once the film has the look, a plan made before doesn't set it again. */
  const before = planDirection(plan0, "make everything generated look like a painting", null, NOBODY, 2, undefined, room());
  assert.equal(stillToDo(before, plan0, NOBODY, undefined, "drawn").filter((s) => s.look).length, 1);
  assert.equal(stillToDo(before, plan0, NOBODY, undefined, "painted").filter((s) => s.look).length, 0);
});

test("ACCEPTANCE: Go sets the film's look before anything is sent, and hands a scene's look to the shots it generates", async () => {
  const f = await film([]);
  const sent: Array<{ gen: string[]; look?: string; filmLookWhenSent: string }> = [];
  const go = async (text: string, scope: string | null) => {
    const { now } = await f.state();
    const p = planDirection(now.film, text, scope, now.busy, 2, now.wide, room({ look: await getLook(f.db, f.id) }));
    await goDirection(f.db, f.id, "talk1", p, now.film, now.busy, async (_scout, _draw, gen, look) => {
      sent.push({ gen: gen.map((r) => `${r.section}:${r.i}`), ...(look ? { look } : {}), filmLookWhenSent: await getLook(f.db, f.id) });
      /* What the worker does with them: each a generated shot by its own rule, in the scene's look when there is one. */
      /* One moment for both: on a slow machine the pictures were begun after the last of the rules, were still being made when the next direction came, and it had nothing to send. */
      const at = Date.now();
      await generateShots(f.db, f.id, (await f.state()).plan, gen, at, look);
      return { runId: null, drawingIds: await startDrawings(f.db, f.id, gen, at) };
    });
  };
  /* The whole film, painted: the rule is set by the time the crew is sent, and no shot carries a look of its own. */
  await go("a painted depiction of what he imagined", null);
  assert.equal(await getLook(f.db, f.id), "painted");
  assert.deepEqual([sent[0].gen.length, sent[0].look, sent[0].filmLookWhenSent], [3, undefined, "painted"]);
  let { now } = await f.state();
  assert.ok(now.film.sections.flatMap((s) => s.blocks).every((b) => b.look === undefined));

  /* One scene, clay: the film stays painted and that shot is clay. */
  await go("a clay depiction here", "s3");
  assert.equal(await getLook(f.db, f.id), "painted");
  assert.deepEqual([sent[1].gen, sent[1].look], [["s3:1"], "clay"]);
  now = (await f.state()).now;
  const b = now.film.sections.find((s) => s.id === "s3")!.blocks[1];
  assert.deepEqual([b.picture.kind, b.look], ["gen", "clay"]);
});

// ── the pages ──────────────────────────────────────────────────────────

test("ACCEPTANCE: Rules shows the look as a choice of six, the film's marked, each a press that sets it", () => {
  const page = (look?: Look) => renderFilm({ projectId: "p1", title: "T", plan: sampleFilmPlan(), rules: [], finds: [], lens: "rules", ...(look ? { look } : {}) } as Parameters<typeof renderFilm>[0]);
  const picks = (html: string) => {
    const form = /<form method="post" action="\/p\/p1\/film\/look-rule"[^>]*>([\s\S]*?)<\/form>/.exec(html)![1];
    return [...form.matchAll(/<button type="submit" name="look" value="(\w+)" aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g)].map((m) => [m[1], m[2] === "true", m[3]]);
  };
  let html = page();
  assert.ok(html.includes(">How anything generated looks</div>") && html.includes(`>${LOOK_RULE.line}</div>`));
  assert.deepEqual(picks(html), [["drawn", true, "Drawn"], ["painted", false, "Painted"], ["clay", false, "Clay"], ["paper", false, "Paper cut"], ["abstract", false, "Abstract"], ["photo", false, "Photoreal"]]);
  html = page("paper");
  assert.deepEqual(picks(html).filter((p) => p[1]).map((p) => p[0]), ["paper"]);
  /* It sits with the other rule about generated pictures. */
  assert.ok(html.indexOf("Generated pictures and the facts") < html.indexOf("How anything generated looks"));
  /* No other lens shows it. */
  for (const lens of [undefined, "todo", "script"]) assert.ok(!renderFilm({ projectId: "p1", title: "T", plan: sampleFilmPlan(), rules: [], finds: [], ...(lens ? { lens } : {}) } as Parameters<typeof renderFilm>[0]).includes("How anything generated looks"), String(lens));
});

const GEN: SectionRule = { id: "g", on: true, kind: "shot", section: "s3", block: 1, at: 1000, picture: { kind: "gen", what: "A lighthouse at dusk" } };

test("ACCEPTANCE: a generated shot's page — the canvas's Style, the film's look marked until the shot has its own, and what its picture was made as when that differs", () => {
  const page = (o: { film?: Look; own?: Look; made?: Look | null; kind?: "gen" | "sketch" }) => {
    const rules: SectionRule[] = [...(o.kind === "sketch" ? [] : [GEN]), ...(o.own ? [{ id: "l", on: true, kind: "shot" as const, section: "s3", block: 1, at: 1100, look: o.own }] : [])];
    const drawings: FilmDrawing[] = o.made === undefined ? [] : [{ id: "d1", ref: S31, state: "done", drawing: null, picture: { key: "u/u1/films/p1/pictures/d1.jpg", mime: "image/jpeg", maker: "cloudflare", model: "m", ...(o.made ? { look: o.made } : {}) }, why: null, at: 2000 }];
    const f = filmFrom(applyShotRules(sampleFilmPlan(), rules), { rules, drawings });
    return renderShot({ projectId: "p1", film: f, section: f.sections.find((s) => s.id === "s3")!, i: 1, drawings, edited: true, oldTake: false, ...(o.film ? { look: o.film } : {}) });
  };
  const marked = (html: string) => [...html.matchAll(/<input type="radio" name="look" value="(\w+)"( checked)?/g)].map((m) => [m[1], Boolean(m[2])]);
  /* The label, and the looks. */
  let html = page({});
  assert.ok(html.includes(">Style</span>"));
  assert.deepEqual(marked(html), [["drawn", true], ["painted", false], ["clay", false], ["paper", false], ["abstract", false], ["photo", false]]);
  for (const l of LOOKS) assert.ok(html.includes(`>${LOOK_NAME[l]}</label>`));
  /* What the page showed goes back with the form, so leaving it alone saves nothing. */
  assert.ok(html.includes('<input type="hidden" name="look_was" value="drawn">'));
  /* The film's look is the one marked… */
  html = page({ film: "painted" });
  assert.deepEqual(marked(html).filter((m) => m[1]).map((m) => m[0]), ["painted"]);
  assert.ok(html.includes('name="look_was" value="painted"'));
  /* …until the shot has its own. */
  html = page({ film: "painted", own: "clay" });
  assert.deepEqual(marked(html).filter((m) => m[1]).map((m) => m[0]), ["clay"]);

  /* A picture made in another look says so, and what the next will be. */
  html = page({ film: "painted", made: "drawn" });
  assert.ok(html.includes(">This picture is Drawn. The next one made for this shot will be Painted.</div>"));
  /* One with no look on it was made before there was a choice: Drawn. */
  assert.ok(page({ film: "paper", made: null }).includes(">This picture is Drawn. The next one made for this shot will be Paper cut.</div>"));
  /* Made in the look it has: nothing to say. */
  assert.ok(!page({ film: "painted", made: "painted" }).includes("This picture is"));
  assert.ok(!page({ own: "clay", made: "clay" }).includes("This picture is"));
  /* A drawing has no style to choose. */
  assert.ok(!page({ kind: "sketch" }).includes(">Style</span>"));
});

test("the presses: the Rules lens sets the film's look, the shot's page saves its own against what it showed, and the job reads the film's look once", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const a = index.indexOf('app.post("/p/:id/film/look-rule", async');
  assert.ok(a > 0);
  const press = index.slice(a, index.indexOf("\n});", a));
  assert.ok(press.includes('const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);') && press.includes("if (isLook(f.look)) await setLook(c.env.DB, project.id, f.look);"));
  const b = index.indexOf('app.post("/p/:id/film/shot", async');
  const shot = index.slice(b, index.indexOf("\n});", b));
  assert.ok(shot.includes('look: text("look"),') && shot.includes('lookWas: text("look_was"),'));
  /* A direction's Go hands the scene's look on. */
  assert.ok(index.includes("await generateShots(c.env.DB, project.id, plan, gen, Date.now(), genLook)"));
  /* And the room a direction is planned in knows the film's look. */
  assert.ok(index.includes("look: await getLook(env.DB, projectId),"));
});

test("ACCEPTANCE: photoreal is asked for by saying it, in a few words, and saying not to have it never sets it (decision 210)", () => {
  for (const said of ["make the pictures photoreal", "photorealistic pictures", "I want the generated ones to look like a real photograph", "photo-realistic please", "give it a realistic look"]) {
    assert.equal(lookAsked(said), "photo", said);
    assert.ok(isDirection(said), said);
  }
  /* Refusing it, asking about it, or wanting a real photo of something is none of those. */
  for (const said of ["not photoreal", "nothing photorealistic", "don't make it look like a photograph", "find a real photo of him", "is this realistic for a weekend", "a photo of the house"]) assert.equal(lookAsked(said), null, said);
  assert.equal(lookAsked("painted, not photoreal"), "painted");
  assert.ok(!isDirection("can it be photoreal?"));
  assert.equal(lookSays("photo"), "Anything generated is photoreal from now on");
});
