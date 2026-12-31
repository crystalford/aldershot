/**
 * SKETCH DRAWS IT — a film's drawn shots, drawn.
 *
 * Acceptance in the person's terms: a drawn shot nobody has drawn yet is a
 * sketch still to fill, whatever the plan says; Fill sends Sketch for it;
 * what comes back is waiting for your eye, shown as the drawing itself; Keep
 * puts it in and Draw another sends him back for something different; and a
 * shot he couldn't draw says so, with why. Underneath: the drawing is the
 * canvas's code, a drawing is a design and words checked closed, a number
 * Sketch made up is refused, and the plan is never edited.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { withGeo } from "../src/geo.ts";
import { ESSAY_KIT, cardDrawing, DESIGN_IDS, DESIGNS, drawingMarks, drawingMotion, drawingMotionData, drawingSvg, DrawingShapeError, parseDrawing, shapes, SKETCH_PICKS, stillAt, type DesignId, type Drawing } from "../src/sketch.ts";
import { DRAW_SCHEMA, drawSystem, drawUser, readDrawing, unbackedNumbers, type ShotBrief } from "../src/sketch-draw.ts";
import { briefFor, drawFailures, drawingNow, drawingRules, filmDrawings, runFilmDraw, STALE_MS, startDrawings, type Choose } from "../src/film-drawings.ts";
import { addFilmRule, filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { pictureNeed, planFill, whoFills, type BlockRef } from "../src/film-needs.ts";
import { hasNoRaster } from "../src/graphics.ts";
import { renderLook } from "../src/ui/pages/look.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { lookQueue, readLook } from "../src/film-look.ts";
import { CAPABILITIES, resolveFor } from "../src/models.ts";
import { FONT } from "../src/ui/tokens.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};
const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");

/** Words for every design: the canvas's own where it has them, else plausible ones. */
const WORDS: Record<DesignId, Record<string, string>> = {
  signal: { from: "Us", to: "The probe", time: "Only the signal comes back", back: "yes" },
  rings: { label: "Sputnik · 20 and 40 MHz", caption: "One watt. Any radio amateur could hear it." },
  count: { number: "11:22", unit: "minutes for the signal to reach us", caption: "The rover is already on the ground" },
  noise: { from: "November 2023 — gibberish", to: "20 April 2024 — Voyager 1 again" },
  path: { from: "Pounds", to: "Mars", caption: "1999 — one team in pounds, one in newtons", miss: "yes" },
  quote: { text: "NASA lives in the old visual space of Newton — purely rear-view mirror.", who: "McLuhan, in a letter, 1977" },
  layers: { a: "Red filter", b: "Green filter", c: "Blue filter", result: "One red planet" },
  print: { caption: "Luna 9, on the Daily Express’s fax — 4 February 1966", stretch: "1.45" },
  timeline: { items: "1976: Viking measures Mars’s air\n1979: A rock is found in Antarctic ice\n1983: Its trapped gas matches" },
  chart: { items: "Apollo: 25,400\nShuttle: 1,500.5\nViking: 1000", unit: "M", caption: "Cost per mission" },
  wave: { label: "Beep, beep", caption: "Heard from orbit" },
  receipt: { claim: "The first pictures were printed by a newspaper's fax.", source: "Daily Express, 1966", verdict: "attributed" },
  captions: { text: "So this isn't a film about whether to believe it. It's about what kind of belief a message asks for." },
  compare: { left: "Raw", right: "Coloured", caption: "Same frame" },
  post: { platform: "X", name: "Mission Control", handle: "@nasa", text: "We have received a signal from Voyager 1 for the first time in five months.", when: "20 Apr 2024", stat: "48K likes" },
  headline: { outlet: "Daily Express", headline: "The first pictures from the Moon, printed here", deck: "Received by a fax machine in Manchester", when: "4 February 1966" },
  document: { title: "Mishap Investigation Board, Phase I Report", passage: "The output from the SM_FORCES application code was in English units of pound-seconds.", page: "p. 16" },
  map: { places: "Jodrell Bank\nManchester\nMoscow", caption: "Where the pictures went" },
  person: { name: "Bernard Lovell", role: "Director, Jodrell Bank", note: "His telescope picked up Luna 9 before anyone else in the West." },
  versus: { leftLabel: "Planned", left: "327.6", rightLabel: "Spent", right: "193.1", caption: "Mars Climate Orbiter, in millions of dollars" },
  atlas: { lit: "Oklahoma\nKansas", places: "Boise City, Oklahoma = 36.73, -102.51\nNew York City = 40.71, -74", joined: "yes", caption: "Where the dust went" },
  scale: { a: "5 million acres", aLabel: "of grass plowed", b: "New Jersey", caption: "About the same size" },
  under: { top: "A green field", store: "The Ogallala Aquifer", caption: "The water is pumped out faster than rain puts it back", falls: "yes" },
};

test("the drawing code is the canvas's: the same marks, design by design, moment by moment", () => {
  /* The prototype's own mgDraw and its helpers, lifted out and run beside the port. */
  const grab = (re: RegExp) => { const m = re.exec(studio); assert.ok(m, String(re)); return m![0]; };
  const src = [
    grab(/const MGI = [^\n]+\n/),
    grab(/const mgEase = [^\n]+\n/),
    grab(/const mgHash = [^\n]+\n/),
    grab(/const mgWrap = [^\n]+\n/),
    grab(/function mgDraw\(t, f, lt, d\) \{[\s\S]*?\n\}\n/),
  ].join("");
  const canvas = new Function(src + "return mgDraw;")() as (t: string, f: Record<string, string>, lt: number, d: number) => {
    paths: Array<Record<string, unknown>>; circles: Array<Record<string, unknown>>; texts: Array<Record<string, unknown>>; rects: Array<Record<string, unknown>>;
  };
  const MGR = /MGR = "([^"]+)"/.exec(src)![1];
  const r2 = (v: unknown) => (typeof v === "number" ? Math.round(v * 1000) / 1000 : v);

  assert.deepEqual([...DESIGN_IDS].sort(), Object.keys(WORDS).sort(), "every design is tried");
  /* The essay kit is this repo's own (test/essay-kit.test.ts); every other design is the canvas's. */
  for (const t of DESIGN_IDS.filter((x) => !ESSAY_KIT.includes(x))) {
    for (const d of [4, 15, 45]) {
      for (const lt of [0, 0.5, 1.3, 2.7, 6, d - 0.01]) {
        const want = canvas(t, WORDS[t], lt, d);
        const got = shapes(t, WORDS[t], lt, d);
        const at = `${t} at ${lt}s of ${d}s`;
        assert.deepEqual(
          got.paths.map((p) => [p.d, r2(p.draw), r2(p.dots ? p.op * (p.draw > 0 ? 1 : 0) : p.op), p.stroke, p.w, p.dots]),
          want.paths.map((p) => [p.d, r2(p.draw), r2(p.op), p.stroke, p.w, p.dots]),
          `${at}: paths`,
        );
        assert.deepEqual(got.circles.map((c) => [c.cx, c.cy, c.r, c.fill, c.stroke, c.w, c.op].map(r2)), want.circles.map((c) => [c.cx, c.cy, c.r, c.fill, c.stroke, c.w, c.op].map(r2)), `${at}: circles`);
        assert.deepEqual(got.rects.map((x) => [x.x, x.y, x.w, x.h, x.fill, x.op, x.rx, x.stroke].map(r2)), want.rects.map((x) => [x.x, x.y, x.w, x.h, x.fill, x.op, x.rx, x.stroke].map(r2)), `${at}: rects`);
        assert.deepEqual(
          got.texts.map((x) => [x.x, x.y, x.t, x.size, x.fill, x.anchor, x.weight, x.op, x.id, x.serif].map(r2)),
          want.texts.map((x) => [x.x, x.y, String(x.t ?? ""), x.size, x.fill, x.anchor, x.weight, x.op, x.id, x.font === MGR].map(r2)),
          `${at}: texts`,
        );
      }
    }
  }
});

/**
 * The drawing engine as the page runs it: the script's own lines up to the
 * engine, run with nothing else in scope. `without` takes a line out first.
 */
const engineFrom = (script: string, without = "") => {
  const m = /<script type="module">\n([\s\S]*?)\nconst FONT/.exec(script);
  assert.ok(m, "the page is sent the engine's source");
  const code = without ? m![1].replace(without, "") : m![1];
  return {
    src: code,
    run: () => new Function(`"use strict";\n${code}\nreturn E;`)() as { marks: (t: string, w: Record<string, string>, lt: number, d: number, font: string) => string },
  };
};
const SHIM = "const __name = (f) => f;";

/** The page's script run against a stand-in for the browser: one drawing, a clock, and frames on demand. */
const playPage = (script: string, data: unknown, reduce = false) => {
  const body = /<script type="module">\n([\s\S]*)<\/script>$/.exec(script)![1];
  const g = { innerHTML: "the still" };
  const el = { getAttribute: (k: string) => (k === "data-drawing" ? JSON.stringify(data) : null), querySelector: () => g };
  let cb: ((now: number) => void) | null = null;
  let clock = 1000;
  new Function("document", "matchMedia", "requestAnimationFrame", "performance", body)(
    { querySelectorAll: () => [el] },
    () => ({ matches: reduce }),
    (f: (now: number) => void) => { cb = f; },
    { now: () => clock },
  );
  return {
    g,
    scheduled: cb !== null,
    frame(t: number) { clock = 1000 + t * 1000; cb!(clock); return g.innerHTML; },
  };
};

test("the drawing plays on the page from the code the server drew it with, needing nothing outside it", () => {
  const E = engineFrom(drawingMotion()).run();
  for (const t of DESIGN_IDS) {
    for (const d of [4, 45]) {
      for (const lt of [0, 1.3, 2.7, d - 0.01]) {
        const svg = drawingSvg({ design: t, words: WORDS[t] }, lt, d);
        assert.ok(svg.includes(`<g data-marks>${E.marks(t, withGeo({ design: t, words: WORDS[t] }).words, lt, d, FONT.ui)}</g>`), `${t} at ${lt}s of ${d}s`);
      }
    }
  }
  /* The page itself, run against a stand-in for the browser: each frame is
     what the server draws at that moment, on the canvas's loop. */
  const words = WORDS.path;
  const lt = (t: number, loop: number) => ((1000 + t * 1000 - 1000) / 1000) % loop;
  const p = playPage(drawingMotion(), { design: "path", words, dur: 6 });
  assert.equal(p.g.innerHTML, "the still", "nothing is redrawn before the first frame");
  for (const t of [0, 1.3, 2.7, 5.9, 7.3, 13.1]) assert.equal(p.frame(t), E.marks("path", words, lt(t, 6), 6, FONT.ui), `frame at ${t}s`);
  const once = p.frame(20.5), again = p.frame(26.5);
  assert.equal(once, again, "it loops over the shot");
  assert.notEqual(p.frame(26.6), p.frame(28.5), "and moves while it plays");
  /* A shot shorter than a second still loops over one. */
  const short = playPage(drawingMotion(), { design: "path", words, dur: 0.5 });
  assert.equal(short.frame(1.7), E.marks("path", words, lt(1.7, 1), 0.5, FONT.ui));
  /* Less motion asked for: the still stays, and nothing is scheduled. */
  const calm = playPage(drawingMotion(), { design: "path", words, dur: 6 }, true);
  assert.equal(calm.scheduled, false);
  assert.equal(calm.g.innerHTML, "the still");

  /* What the page is told to draw survives an attribute, whatever the words say. */
  const hostile: Drawing = { design: "quote", words: { text: `He said "go" & <b>left</b>`, who: "</script><i>" } };
  const attr = drawingMotionData(hostile, 9);
  assert.doesNotMatch(attr, /["<>]/);
  assert.deepEqual(JSON.parse(attr.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")), { ...hostile, dur: 9 });
});

test("the drawing engine survives the bundler that ships it", async () => {
  /* Wrangler bundles with esbuild and keeps names, which wraps inner functions
     in a helper of its own. Bundle the module the same way and run what the
     page would get. */
  const { build } = await import("esbuild");
  const out = await build({ entryPoints: [join(import.meta.dirname, "..", "src", "sketch.ts")], bundle: true, write: false, format: "esm", platform: "neutral", target: "es2022", keepNames: true });
  const mod = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
  const shipped = engineFrom(mod.drawingMotion());
  assert.match(shipped.src, /__name\(/, "the bundle wraps inner functions, so this test is testing something");
  assert.throws(() => engineFrom(mod.drawingMotion(), SHIM).run(), /__name/, "without its pass-through the page would break");
  const E = shipped.run();
  for (const t of DESIGN_IDS) assert.ok(drawingSvg({ design: t, words: WORDS[t] }, 2.7, 15).includes(`<g data-marks>${E.marks(t, withGeo({ design: t, words: WORDS[t] }).words, 2.7, 15, FONT.ui)}</g>`), t);
});

test("the designs are the canvas's, in its words", () => {
  for (const id of DESIGN_IDS.filter((x) => !ESSAY_KIT.includes(x))) {
    const d = DESIGNS[id];
    const row = new RegExp(`\\b${id}:\\s*\\{ name: "${d.name}",\\s*line: "${d.line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}", fields: \\[([^\\n]*)\\] \\}`).exec(studio);
    assert.ok(row, id);
    const fields = [...row![1].matchAll(/\["(\w+)", "([^"]+)"(, 1)?\]/g)].map((m) => [m[1], m[2], !!m[3]]);
    assert.deepEqual(d.fields.map((x) => [x.id, x.label, !!x.long]), fields, id);
  }
  /* Sketch reaches for the motion designs; the receipt, side by side and just
     the words are ways a person picks (the canvas's WAYS). */
  assert.deepEqual(SKETCH_PICKS.filter((x) => ["receipt", "compare", "captions"].includes(x)), []);
  assert.deepEqual([...DRAW_SCHEMA.properties.design.enum], SKETCH_PICKS);
});

test("a drawing is a design and its words, checked closed", () => {
  const ok = parseDrawing({ design: "path", words: { from: "Here", to: "There" } });
  assert.deepEqual(ok, { design: "path", words: { from: "Here", to: "There", caption: "", miss: "" } });
  for (const bad of [
    null,
    { design: "path" },
    { design: "spiral", words: {} },
    { design: "path", words: { from: "a", time: "b" } },
    { design: "path", words: { from: 3 } },
    { design: "path", words: { from: "x".repeat(161) } },
    { design: "path", words: {}, colour: "red" },
    { design: "path", words: ["from"] },
  ]) {
    assert.throws(() => parseDrawing(bad), DrawingShapeError, JSON.stringify(bad));
  }
  assert.equal(parseDrawing({ design: "timeline", words: { items: "x".repeat(400) } }).words.items.length, 400, "a list gets more room than a caption");
});

test("every drawing is code: no pixel in any of them, and its words escaped", () => {
  for (const t of DESIGN_IDS) {
    for (const lt of [0.4, 3, stillAt(20)]) {
      const svg = drawingSvg(parseDrawing({ design: t, words: WORDS[t] }), lt, 20);
      assert.ok(hasNoRaster(svg), t);
      assert.match(svg, /^<svg [^>]*viewBox="0 0 960 540"/);
    }
  }
  const svg = drawingSvg({ design: "quote", words: { text: "<script>alert(1)</script> & co", who: "" } }, 30, 20);
  assert.doesNotMatch(svg, /<script/);
  assert.match(svg, /&lt;script&gt;/);
  /* The still is the shot's end: the whole quote is typed out by then. */
  const q = drawingSvg({ design: "quote", words: { text: "Haunted by this obsolete image of space.", who: "McLuhan, 1970" } }, stillAt(8), 8);
  assert.match(q, />McLuhan, 1970</);
});

test("a title card needs no model: its words are its own", () => {
  assert.deepEqual(cardDrawing("Title: NASA as a medium"), { design: "quote", words: { text: "NASA as a medium", who: "" } });
  assert.deepEqual(cardDrawing("End card: NASA as a medium").words.text, "NASA as a medium");
  assert.deepEqual(cardDrawing("January 27, 1967").words.text, "January 27, 1967");
});

const brief: ShotBrief = { what: "A timeline draws itself: 1955 broadcast → 1958 NASA → 1961 first American in space", line: "It started on television.", scene: "Before NASA, there was Disney" };
const answer = (o: unknown) => ({ response: JSON.stringify(o) });

test("what Sketch sends back is read closed, and a number he made up is refused", () => {
  const good = readDrawing(answer({ design: "timeline", fields: [{ field: "items", text: "1955: Broadcast\n1958: NASA\n1961: First American in space" }] }), brief);
  assert.ok("drawing" in good, JSON.stringify(good));
  assert.equal(good.drawing.design, "timeline");

  const why = (o: unknown) => { const r = readDrawing(answer(o), brief); assert.ok("why" in r, JSON.stringify(o)); return r.why; };
  assert.match(why({ design: "receipt", fields: [] }), /a design he doesn't draw/);
  assert.match(why({ design: "spiral", fields: [] }), /a design he doesn't draw/);
  assert.match(why({ design: "path", fields: [{ field: "from", text: "a" }, { field: "from", text: "b" }] }), /twice/);
  assert.match(why({ design: "path", fields: [{ field: "items", text: "a" }] }), /doesn't fit its design/);
  assert.match(why({ design: "path", fields: [{ field: "from", text: "" }] }), /no words in it/);
  assert.match(why({ design: "timeline", fields: [{ field: "items", text: "1955: Broadcast\n1969: The Moon" }] }), /a number in the drawing that the shot doesn't have: 1969/);
  assert.match(readDrawing({ response: "I'd draw a rocket." }, brief) && (readDrawing({ response: "I'd draw a rocket." }, brief) as { why: string }).why, /wasn't a drawing/);
  /* A fenced answer is still an answer. */
  assert.ok("drawing" in readDrawing({ response: "```json\n" + JSON.stringify({ design: "path", fields: [{ field: "from", text: "Florida" }, { field: "to", text: "Pacific" }] }) + "\n```" }, brief));
});

test("a number counts as backed when the shot, its line or its scene has it", () => {
  const dr = (words: Record<string, string>): Drawing => ({ design: "count", words: { number: "", unit: "", caption: "", ...words } });
  assert.deepEqual(unbackedNumbers(dr({ number: "1958" }), brief), []);
  assert.deepEqual(unbackedNumbers(dr({ number: "1,958" }), brief), [], "a thousands comma is the same number");
  assert.deepEqual(unbackedNumbers(dr({ number: "11:22" }), { what: "A clock counting 11 minutes 22 seconds", line: "", scene: "" }), [], "the parts of a time");
  assert.deepEqual(unbackedNumbers(dr({ number: "42", caption: "in 1961, 7 flights" }), brief), ["42", "7"]);
  assert.deepEqual(unbackedNumbers(dr({ number: "19:55" }), brief), ["19:55"], "a time whose parts aren't there");
  assert.deepEqual(unbackedNumbers(dr({ number: "19.58" }), brief), ["19.58"], "a decimal isn't backed by its pieces");
  assert.deepEqual(unbackedNumbers({ design: "print", words: { caption: "", stretch: "1.45" } }, brief), [], "how wide a print-out is drawn is a setting, not a fact");
});

test("the model call is a capability of its own, closed and pinned", () => {
  assert.equal(CAPABILITIES.draw.temperature, 0);
  assert.equal(CAPABILITIES.draw.loadBearing, false);
  assert.equal(resolveFor("draw", {}).jsonSchema, true);
  assert.match(drawSystem(), /Add no facts, names, dates or numbers of your own\./);
  for (const id of SKETCH_PICKS) assert.ok(drawSystem().includes(`- ${id}: ${DESIGNS[id].line}`), id);
  assert.doesNotMatch(drawSystem(), /- receipt:/);
  /* Draw another asks a different question, so it gets a different answer. */
  const again = drawUser({ ...brief, tried: [{ design: "timeline", words: { items: "1955: Broadcast" } }] });
  assert.match(again, /Already tried[\s\S]*- timeline: items "1955: Broadcast"/);
  assert.notEqual(again, drawUser(brief));
});

const at = (film: ReturnType<typeof filmFrom>, r: BlockRef) => film.sections.find((s) => s.id === r.section)!.blocks[r.i];

test("a drawn shot nobody has drawn is a sketch still to fill, whatever the plan says", () => {
  const plan = sampleFilmPlan();
  const drawnShots = plan.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i } }))).filter((x) => x.b.picture.kind === "sketch" || x.b.picture.kind === "card");
  assert.ok(drawnShots.some((x) => x.b.picture.status === "have"), "the plan says some are there");
  const film = filmFrom(plan);
  for (const x of drawnShots) {
    assert.equal(at(film, x.ref).picture.status, "ghost", `${x.ref.section}:${x.ref.i}`);
    assert.equal(pictureNeed(at(film, x.ref)), "empty");
  }
  /* And they are Sketch's to fill: the drawings, and the two drawn under a breath. */
  const P = planFill(film);
  assert.equal(P.draw.length + P.moods.length, drawnShots.length);
  /* A title card under a breath is still a card, and still Sketch's. */
  const card = drawnShots.find((x) => x.b.picture.kind === "card" && x.b.sound.mode === "breathe")!;
  assert.equal(whoFills(at(film, card.ref)), "sketch");
});

test("ACCEPTANCE: Fill sends Sketch, what comes back waits for your eye as a drawing, and the plan is never edited", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const before = JSON.stringify(plan);
  let now = await filmNow(db, id, plan);
  const P = planFill(now.film, null, now.busy);
  const refs = [...P.draw, ...P.moods];
  const ids = await startDrawings(db, id, refs);

  /* Sent: every one of them is the crew's now, and Fill won't send them twice. */
  now = await filmNow(db, id, plan);
  for (const r of refs) assert.ok(now.busy.has(`${r.section}:${r.i}`));
  assert.equal(planFill(now.film, null, now.busy).draw.length, 0);
  assert.match(renderFilm({ projectId: id, title: "t", plan, rules: now.rules, busy: now.busy, drawings: now.drawings }), /The crew is on/);

  /* The job: one shot Sketch can't be reached for, the rest drawn. Cards never ask. */
  const asked: ShotBrief[] = [];
  const failOn = refs.find((r) => at(now.film, r).picture.kind === "sketch")!;
  const choose: Choose = async (_env, s) => {
    asked.push(s);
    if (s.what === at(now.film, failOn).picture.what) throw new Error("provider is busy");
    return { drawing: { design: "path", words: { from: "Here", to: "There", caption: "", miss: "no" } }, model: "test-model" };
  };
  const out = await runFilmDraw({ DB: db }, "u1", id, ids, now.film, choose);
  const cards = refs.filter((r) => at(now.film, r).picture.kind === "card").length;
  assert.ok(cards > 0);
  assert.equal(asked.length, refs.length - cards, "a card is drawn from its own words");
  assert.deepEqual(out, { drawn: refs.length - 1, failed: 1 });

  now = await filmNow(db, id, plan);
  assert.equal(drawingNow(now.drawings).size, 0, "nothing is still being drawn");
  for (const r of refs) {
    const need = pictureNeed(at(now.film, r));
    assert.equal(need, r === failOn ? "empty" : "waiting", `${r.section}:${r.i}`);
  }
  /* The one he couldn't draw is said, with why, on the film page. */
  assert.equal(now.drawFailed.length, 1);
  assert.equal(now.drawFailed[0].why, "Sketch couldn't be reached. Try again in a minute.");
  const page = renderFilm({ projectId: id, title: "t", plan, rules: now.rules, drawings: now.drawings, drawFailed: now.drawFailed });
  assert.match(page, /Sketch couldn’t draw one shot\./);
  /* The page says Sketch couldn't be reached, in our words; what the provider said is in the log, not on the page (src/plain-why.ts). */
  assert.match(page, /Sketch couldn&#39;t be reached\. Try again in a minute\.|Sketch couldn't be reached\. Try again in a minute\./);
  assert.doesNotMatch(page, /provider is busy/);

  /* The walk-through shows the drawing itself, not a description of one. */
  const first = lookQueue(now.film, readLook({})).find((r) => refs.some((x) => x.section === r.section && x.i === r.i) && at(now.film, r).picture.kind === "sketch")!;
  const others = lookQueue(now.film, readLook({})).filter((r) => r.section !== first.section || r.i !== first.i);
  const state = readLook({ skip: others.map((r) => `${r.section}:${r.i}`).join(",") });
  assert.deepEqual(lookQueue(now.film, state), [first]);
  const look = renderLook({ projectId: id, film: now.film, state, undo: null, finds: now.finds, drawings: now.drawings });
  assert.match(look, /<div class="film-drawing"[^>]*><svg /);
  assert.match(look, />Trajectory</);
  /* And it plays: the page carries what to draw again and the code to draw it with. */
  const data = /data-drawing="([^"]*)"/.exec(look);
  assert.ok(data, "the drawing says what it is to the page");
  const unesc = data![1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  assert.deepEqual(JSON.parse(unesc), { design: "path", words: { from: "Here", to: "There", caption: "", miss: "no" }, dur: at(now.film, first).dur });
  assert.equal(look.split("<script type=\"module\">").length - 1, 1, "the drawing code is sent once");
  assert.match(look, /Draw another/);

  assert.equal(JSON.stringify(await getFilmPlan(db, id)), before);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n, 0, "drawings are derived, never written as rules");
});

test("keep holds; draw another sends him back; a newer drawing waits again — the last word holds", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, plan);
  const ref = planFill(now.film).draw.find((r) => at(now.film, r).picture.kind === "sketch")!;
  const choose: Choose = async () => ({ drawing: { design: "wave", words: { label: "Beep", caption: "" } }, model: "m" });
  const need = async () => { now = await filmNow(db, id, plan); return pictureNeed(at(now.film, ref)); };

  await runFilmDraw({ DB: db }, "u1", id, await startDrawings(db, id, [ref], 1000), now.film, choose);
  assert.equal(await need(), "waiting");
  await new Promise((r) => setTimeout(r, 5));
  const keep = await addFilmRule(db, id, { kind: "picture", section: ref.section, block: ref.i, status: "approved", text: "keep" }, plan.acts.length);
  assert.ok(keep);
  assert.equal(await need(), "done", "kept");

  await new Promise((r) => setTimeout(r, 5));
  await addFilmRule(db, id, { kind: "picture", section: ref.section, block: ref.i, status: "wanted", text: "another" }, plan.acts.length);
  assert.equal(await need(), "empty", "draw another");
  assert.ok(planFill(now.film).draw.some((r) => r.section === ref.section && r.i === ref.i), "and Fill would send him");

  /* The second time, he's told what he drew the first time. */
  await new Promise((r) => setTimeout(r, 5));
  let told: ShotBrief | null = null;
  await runFilmDraw({ DB: db }, "u1", id, await startDrawings(db, id, [ref]), now.film, async (_e, s) => { told = s; return choose(_e, s); });
  assert.equal(told!.tried?.length, 1);
  assert.equal(await need(), "waiting", "the new drawing is back");
  assert.equal(now.drawings.filter((d) => d.ref.section === ref.section && d.ref.i === ref.i).length, 2, "both kept");
});

test("a drawing nobody finished is a failure that says so, never a shot drawing forever", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const ref = planFill(filmFrom(plan)).draw[0];
  const t0 = 1_000_000;
  await startDrawings(db, id, [ref], t0);
  const ds = await filmDrawings(db, id);
  assert.equal(drawingNow(ds, t0 + 1000).size, 1);
  assert.deepEqual(drawFailures(ds, t0 + 1000), []);
  assert.equal(drawingNow(ds, t0 + STALE_MS + 1).size, 0);
  assert.match(drawFailures(ds, t0 + STALE_MS + 1)[0].why, /stopped before he finished/);
});

test("a drawing that can't be read back is not drawn wrong: its row reads as failed", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const ref = planFill(filmFrom(plan)).draw[0];
  const [rowId] = await startDrawings(db, id, [ref]);
  raw.prepare("UPDATE film_drawings SET state = 'done', drawing = ? WHERE id = ?").run(JSON.stringify({ design: "spiral", words: {} }), rowId);
  const ds = await filmDrawings(db, id);
  assert.equal(ds[0].state, "failed");
  assert.equal(pictureNeed(at(filmFrom(plan, { drawings: ds }), ref)), "empty");
});

test("someone else's film can't be drawn through the job", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const ids = await startDrawings(db, id, [planFill(filmFrom(plan)).draw[0]]);
  await assert.rejects(runFilmDraw({ DB: db }, "u2", id, ids, filmFrom(plan), async () => { throw new Error("never asked"); }), /isn't here any more/);
});

test("what Sketch is told is the shot as the film has it", () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan);
  const ref = planFill(film).draw.find((r) => at(film, r).sound.mode === "vo")!;
  const s = briefFor(film, ref, [])!;
  assert.equal(s.what, at(film, ref).picture.what);
  assert.equal(s.line, at(film, ref).sound.text);
  assert.equal(s.scene, film.sections.find((x) => x.id === ref.section)!.title);
  assert.equal(s.tried, undefined);
  assert.equal(briefFor(film, { section: "nope", i: 0 }, []), null);
  /* The ghosts are rules like any other, ordered first. */
  assert.ok(drawingRules(plan, []).every((r) => r.status === "ghost" && r.at === 0));
});

/* ── numbers the shot says in words (the live models, 1 Dec 2026) ──────── */

test("a number the shot says in words backs the same number in digits", async () => {
  const { wordNumbers, unbackedNumbers } = await import("../src/sketch-draw.ts");
  assert.deepEqual(wordNumbers("peaked around four and a half percent in 1966"), ["4.5"]);
  assert.deepEqual(wordNumbers("the last three Moon missions"), ["3"]);
  assert.deepEqual(wordNumbers("twenty-three seconds, then seventeen"), ["23", "17"]);
  assert.deepEqual(wordNumbers("three hundred and twelve people"), ["312"]);
  assert.deepEqual(wordNumbers("two million viewers, a dozen cameras, half the country"), ["2000000", "12", "0.5"]);
  assert.deepEqual(wordNumbers("a thousand rockets"), ["1000"]);
  assert.deepEqual(wordNumbers("nothing here and nothing there"), []);
  assert.deepEqual(wordNumbers("one. two"), ["1", "2"], "a number ends at a sentence");
  /* The shot that every model drew correctly and the guard refused. */
  const shot = { what: "NASA’s share of federal spending, drawn as a line", line: "NASA’s share of federal spending peaked around four and a half percent in 1966. By the time Apollo 17 flew, the last three Moon missions had already been cancelled.", scene: "It was arithmetic" };
  assert.deepEqual(unbackedNumbers({ design: "figures", words: { items: "1966: 4.5%\nApollo 17\n3 missions cancelled" } } as never, shot), []);
  /* And an invented number is still refused. */
  assert.deepEqual(unbackedNumbers({ design: "figures", words: { items: "1966: 4.5%\n1970: 2.1%" } } as never, shot), ["1970", "2.1"]);
});

test("a bar chart writes a figure with its unit the way it is written: £400, 40%, 400 pounds", () => {
  const drawn = (unit: string) => drawingSvg({ design: "chart", words: { items: "Rent: 400\nVan: 60", unit, caption: "What it costs" } }, stillAt(10), 10);
  /* The first real film's chart came out "400 £". */
  for (const sign of ["£", "$", "€", " £ "]) assert.ok(drawn(sign).includes(`>${sign.trim()}400<`) && drawn(sign).includes(`>${sign.trim()}60<`) && !drawn(sign).includes(`400 ${sign.trim()}`), sign);
  assert.ok(drawn("%").includes(">400%<") && !drawn("%").includes("400 %"));
  assert.ok(drawn("pounds").includes(">400 pounds<"));
  assert.ok(drawn(" pounds").includes(">400 pounds<"), "one space, however the unit was typed");
  assert.ok(drawn("M").includes(">400 M<"));
  assert.ok(drawn("").includes(">400<") && drawn("  ").includes(">400<"));
});

test("a line that says something costs nothing backs a zero beside it, and only that", () => {
  /* The first real run's shot, and the chart the live model drew for it. */
  const shot = { scene: "The sum", what: "A drawing of the sum", line: "A month of rent is four hundred pounds. A van is sixty. The passport costs nothing but time." };
  const chart = { design: "chart" as const, words: { items: "Rent: 400\nVan: 60\nPassport: 0", unit: " pounds", caption: "What it costs" } };
  assert.deepEqual(unbackedNumbers(chart, shot), []);
  /* The same chart over a line that never says nothing: the zero is the model's own. */
  assert.deepEqual(unbackedNumbers(chart, { ...shot, line: "A month of rent is four hundred pounds. A van is sixty. The passport is in the post." }), ["0"]);
  /* "Nothing" backs a zero and no other number. */
  assert.deepEqual(unbackedNumbers({ design: "chart" as const, words: { items: "Rent: 400\nVan: 60\nPassport: 5", unit: "", caption: "" } }, shot), ["5"]);
  /* "None" and "nil" say it too; "no" and "not" don't. */
  assert.deepEqual(unbackedNumbers({ design: "count" as const, words: { number: "0", unit: "left" } }, { scene: "", what: "", line: "There are none left." }), []);
  assert.deepEqual(unbackedNumbers({ design: "count" as const, words: { number: "0", unit: "left" } }, { scene: "", what: "", line: "There is no way it is not left." }), ["0"]);
});

test("the line as the picture: whole sentences, every row on the frame, no word left alone, lit as it is said (decision 93)", () => {
  const rows = (text: string, lt: number, d: number, seed = 0) => shapes("line", { text, seed: String(seed) }, lt, d).texts.filter((x) => x.id === "text");
  const said = (text: string, lt: number, d: number, seed = 0) => rows(text, lt, d, seed).map((x) => x.t).join(" ");
  const TWO = "He said it like a throwaway. The Moon was cheap science fiction to him, and nobody at the time ever wrote it down at all.";
  assert.equal(said(TWO, 0.1, 12), "He said it like a throwaway.");
  assert.equal(said(TWO, 11.9, 12), "The Moon was cheap science fiction to him, and nobody at the time ever wrote it down at all.", "a sentence isn't broken at its comma");
  assert.equal(said("Dr. Smith wrote it.", 0.1, 5), "Dr. Smith wrote it.");
  assert.equal(said("“The moon shot is … cheap science fiction.”", 4, 5), "“The moon shot is … cheap science fiction.”");
  /* A very long one is broken, and every word of it is shown at some moment. */
  const long = Array.from({ length: 70 }, (_, n) => `word${n}`).join(" ");
  const seen = new Set<string>();
  for (let t = 0; t < 40; t += 0.25) for (const w of said(long, t, 40).split(" ")) seen.add(w);
  assert.equal(seen.size, 70);
  /* On the frame, in every layout, and never one short word alone under a full row. */
  const LINES = [TWO, long, "It's a hill.", "A century later, Armstrong mentioned it.", "They’re translations — and the translator is us.", "The first pictures from another world are printed by strangers, on a tabloid’s fax — and they guess the proportions wrong."];
  for (const text of LINES) for (let seed = 0; seed < 6; seed++) for (const t of [0.6, 5, 19.9]) {
    for (const x of rows(text, t, 20, seed)) {
      const w = x.t.length * x.size * 0.54, left = x.anchor === "start" ? x.x : x.x - w / 2;
      assert.ok(left >= 40 && left + w <= 920 && x.y > 60 && x.y < 510, `${x.t} at ${left}, ${x.y}, size ${x.size}`);
    }
  }
  assert.ok(rows("A century later, Armstrong mentioned it.", 5, 6).at(-1)!.t.length > 6);
  /* Words light as they are said, and the ones to come are there to read. */
  const lit = (t: number) => rows("It found Neptune before anyone had seen it.", t, 5).reduce((n, x) => n + x.lit!, 0);
  assert.ok(lit(0.1) < lit(1.5) && lit(1.5) < lit(4.9));
  assert.equal(said("It found Neptune before anyone had seen it.", 0.1, 5), "It found Neptune before anyone had seen it.");
  /* The one figure in a line goes big, with the line whole under it. */
  const fig = shapes("line", { text: "A self-published book in 1976.", seed: "0" }, 3, 5).texts;
  assert.deepEqual([fig[0].t, fig[0].size > 150, fig.slice(1).map((x) => x.t).join(" ")], ["1976", true, "A self-published book in 1976."]);
  assert.equal(shapes("line", { text: "From 1950 to 1970 it grew.", seed: "0" }, 3, 5).texts[0].id, "text", "two figures are nobody's headline");
  for (const text of ["McLuhan: an 18th-century type.", "It was the V-20 rocket that flew.", "The 60s were like that."]) assert.equal(shapes("line", { text, seed: "0" }, 3, 5).texts[0].id, "text", text);
  /* Quiet: the light alone. And it is never stored or picked. */
  assert.equal(shapes("line", { text: "", seed: "1" }, 1, 5).texts.length, 0);
  assert.throws(() => parseDrawing({ design: "line", words: { text: "x" } }));
});

test("a row part of the way through being lit keeps the space where its two pieces meet, in the file as on the page", () => {
  /* What turns a frame into a picture for the file dropped it: "seen himrun for", found by looking at a real film through check_film, 28 Dec 2026. */
  const text = "He had seen him run for the lift that same morning with his coat still open and nobody said a word.", marks = Array.from({ length: 40 }, (_, k) => drawingMarks({ design: "line", words: { text, seed: "3" } } as Parameters<typeof drawingMarks>[0], k * 0.15, 6));
  const split = marks.flatMap((m) => [...m.matchAll(/<text ([^>]*)>(<tspan[^>]*>[^<]*<\/tspan><tspan[^>]*>[^<]*)/g)]);
  assert.ok(split.length > 5, "some rows are partly lit");
  for (const [, attrs, inside] of split) assert.match(attrs, /xml:space="preserve"/, inside);
  if (spawnSync("rsvg-convert", ["--version"]).status !== 0) return;
  /* And drawn, there is as much room between the pieces as in the row whole. */
  const wide = (inner: string): number => {
    const png = spawnSync("rsvg-convert", ["-f", "svg"], { input: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="60">${inner}</svg>` });
    return png.status === 0 ? [...String(png.stdout).matchAll(/<use [^>]*x="([\d.]+)"/g)].reduce((n, m) => Math.max(n, Number(m[1])), 0) : -1;
  };
  const row = (body: string): string => `<text x="10" y="40" font-size="30" font-family="sans-serif" xml:space="preserve">${body}</text>`, whole = wide(row("seen him run")), parts = wide(row("<tspan>seen him </tspan><tspan>run</tspan>"));
  assert.ok(Math.abs(whole - parts) < 1, `${whole} and ${parts}`);
});
