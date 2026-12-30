/**
 * FILL'S ONE CHOICE — "The moments made to be felt" (the canvas's fill
 * sheet, Studio.dc.html `out.fs`): "Draw them", free, or "Generated stills"
 * at a price. The canvas's third, generated clips, isn't made here.
 *
 * In the person's terms: Fill lists the moments made to be felt and offers
 * the two; drawn is what happens unless they pick otherwise; generated
 * stills says what that many would cost for their account, and can't be
 * picked when it can't be had, saying why. Picking it makes each of those
 * shots a generated shot — by its own rule, so any of them can be put back
 * — and sends them to be made.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { filmNow, generateMoods, getFilmPlan, getFilmRules, openSampleFilm, shotBack } from "../src/film-store.ts";
import { offerFits, type PictureOffer } from "../src/film-drawings.ts";
import { pictureNeed, planFill, whoFills } from "../src/film-needs.ts";
import { NO_MAKER } from "../src/maker-keys.ts";
import { renderFill } from "../src/ui/pages/fill.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const OURS: PictureOffer = { can: true, says: "FLUX.2 [dev], which comes with your plan. $0.00 of your $50.00 limit this month.", price: "$0.07 each", eachUsd: 0.07, leftUsd: 50 };
const THEIRS: PictureOffer = { can: true, says: "OpenAI GPT Image 2.6, on your key.", price: "on your key", eachUsd: 0, leftUsd: null };
const NONE: PictureOffer = { can: false, says: NO_MAKER, price: "", eachUsd: 0, leftUsd: 0 };

async function film() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const state = async () => {
    const plan = (await getFilmPlan(db, id))!;
    const now = await filmNow(db, id, plan);
    return { plan, now, P: planFill(now.film, null, now.busy) };
  };
  return { raw, db, id, state };
}

test("how many pictures an offer has room for: any number on your own key, what the limit has left when it is ours, none when none can be made", () => {
  assert.equal(offerFits(OURS, 3), true);
  assert.equal(offerFits({ ...OURS, leftUsd: 0.2 }, 3), false, "three at seven cents is more than twenty cents");
  assert.equal(offerFits({ ...OURS, leftUsd: 0.21 }, 3), true);
  assert.equal(offerFits(THEIRS, 500), true);
  assert.equal(offerFits(NONE, 1), false);
  assert.equal(offerFits(OURS, 0), true);
});

test("ACCEPTANCE: Fill offers the two ways in the canvas's words, drawn unless picked, with what the stills would cost", async () => {
  const f = await film();
  const { P } = await f.state();
  assert.ok(P.moods.length >= 2, "the sample film has moments made to be felt");
  const page = (gen: PictureOffer | null) => renderFill({ projectId: f.id, scene: null, plan: P, busy: 0, total: 60, ceilingUsd: 2, gen });
  const choices = (html: string) => [...html.matchAll(/<input type="radio" name="moods" value="(\w+)"( checked)?( disabled)?/g)].map((m) => [m[1], Boolean(m[2]), Boolean(m[3])]);

  /* The canvas's head and its two names. */
  assert.ok(studio.includes('pickHead: "The moments made to be felt"'));
  assert.ok(studio.includes('["draw", "Draw them", "free", true], ["still", "Generated stills"'));
  let html = page(OURS);
  assert.ok(html.includes(">The moments made to be felt</div>"));
  assert.ok(html.includes(">Draw them</span>") && html.includes(">Generated stills</span>"));
  /* Drawn is what happens unless they pick; generated stills can be picked, at the price of that many. */
  assert.deepEqual(choices(html), [["draw", true, false], ["still", false, false]]);
  assert.ok(html.includes(`>$${(0.07 * P.moods.length).toFixed(2)}</span>`), "the price of all of them");
  assert.ok(html.includes(">under 1¢ each</span>") && !html.includes(">free</span>"));
  assert.ok(html.includes(OURS.says));
  /* The choice is inside the form the button posts. */
  const form = /<form method="post" action="\/p\/[^"]+\/film\/fill"[^>]*>([\s\S]*?)<\/form>/.exec(html)![1];
  assert.ok(form.includes('name="moods" value="still"') && /<button type="submit"/.test(form));
  /* With a paid choice on the sheet it doesn't say nothing costs anything — which it does say when nothing on it can cost. */
  const quiet = (gen: PictureOffer | null) => renderFill({ projectId: f.id, scene: null, plan: { ...P, scout: [] }, busy: 0, total: 60, ceilingUsd: 2, gen });
  assert.ok(!quiet(OURS).includes("Nothing here costs anything."));
  assert.ok(quiet(THEIRS).includes("Drawings are chosen by Claude on your own key"), "on your own key nothing here costs us or the limit");
  assert.ok(quiet(NONE).includes("Drawings are chosen by Claude on your own key"));
  assert.ok(quiet({ ...OURS, leftUsd: 0.05 }).includes("Drawings are chosen by Claude on your own key"), "and when the stills can't be picked");

  /* On the person's own key: said, and nothing of ours to price. */
  html = page(THEIRS);
  assert.deepEqual(choices(html), [["draw", true, false], ["still", false, false]]);
  assert.ok(html.includes(">on your key</span>") && html.includes(THEIRS.says));

  /* More than the limit has left: shown, can't be picked, and why. */
  html = page({ ...OURS, leftUsd: 0.05 });
  assert.deepEqual(choices(html), [["draw", true, false], ["still", false, true]]);
  assert.ok(html.includes(">over your limit</span>") && html.includes(OURS.says));
  /* Nobody makes them for this account: the same, with the two ways to get one. */
  html = page(NONE);
  assert.deepEqual(choices(html), [["draw", true, false], ["still", false, true]]);
  assert.ok(html.includes(NO_MAKER));
  /* A scene with none has no choice to make. */
  html = renderFill({ projectId: f.id, scene: null, plan: { ...P, moods: [] }, busy: 0, total: 60, ceilingUsd: 2, gen: OURS });
  assert.ok(!html.includes("The moments made to be felt") && !html.includes('name="moods"'));
});

test("ACCEPTANCE: picked, each moment becomes a generated shot by its own rule, showing what it showed, and can be put back alone", async () => {
  const f = await film();
  let s = await f.state();
  const moods = s.P.moods;
  const before = moods.map((r) => s.now.film.sections.find((x) => x.id === r.section)!.blocks[r.i].picture.what);
  const made = await generateMoods(f.db, f.id, s.plan, moods, 5000);
  assert.deepEqual(made, moods);
  s = await f.state();
  /* Each is generated now, a ghost for a picture maker, with its own words for what it shows. */
  for (const [k, r] of moods.entries()) {
    const b = s.now.film.sections.find((x) => x.id === r.section)!.blocks[r.i];
    assert.deepEqual([b.picture.kind, b.picture.what, pictureNeed(b), whoFills(b)], ["gen", before[k], "empty", "gen"], `${r.section}:${r.i}`);
  }
  assert.deepEqual(s.P.gen, moods);
  assert.equal(s.P.moods.length, 0);
  /* One rule each, the shot page's kind of rule. */
  const rules = (await getFilmRules(f.db, f.id, 3)).filter((r) => r.kind === "shot" && r.picture?.kind === "gen");
  assert.equal(rules.length, moods.length);
  assert.match(rules[0].text ?? "", /: the picture is now “/);
  /* Any one can be put back as planned, and the others stay. */
  await shotBack(f.db, f.id, moods[0], "all", s.plan.acts.length);
  s = await f.state();
  assert.deepEqual(s.P.moods, [moods[0]]);
  assert.equal(s.P.gen.length, moods.length - 1);
  /* Asked again for the ones already generated: nothing more is written. */
  assert.deepEqual(await generateMoods(f.db, f.id, s.plan, moods.slice(1), 6000), []);
});

test("only a moment made to be felt is made generated this way: a drawing with words, a card, a real shot are left alone", async () => {
  const f = await film();
  const s = await f.state();
  /* s3:1 is a drawing under a line of yours; s3:0 a card under one; s3:2 a card under a breath; s5:0 wanted; s2:2 you; s2:1 a hold under silence. */
  const not = [{ section: "s3", i: 1 }, { section: "s3", i: 0 }, { section: "s3", i: 2 }, { section: "s5", i: 0 }, { section: "s2", i: 2 }, { section: "s2", i: 1 }, { section: "nope", i: 0 }];
  assert.deepEqual(await generateMoods(f.db, f.id, s.plan, not, 5000), []);
  assert.equal((await getFilmRules(f.db, f.id, 3)).filter((r) => r.kind === "shot").length, 0);
});

test("the press acts on the choice: stills only when picked and they fit, and those shots aren't also sent to be drawn", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const a = index.indexOf('app.post("/p/:id/film/fill"');
  const press = index.slice(a, index.indexOf("\n});", a));
  assert.ok(press.includes('const stills = f.moods === "still" && offer !== null && offerFits(offer, fill.moods.length + chosen.length) ? await generateMoods(c.env.DB, project.id, plan, fill.moods) : [];'));
  assert.ok(press.includes("const drawn = [...fill.draw, ...fill.moods.filter((r) => !isStill.has(`${r.section}:${r.i}`))];"));
  assert.ok(press.includes("await sendCrew(c.env, c.executionCtx, user.id, project.id, plan, now.film, his, [...drawn, ...chosen, ...stills]);") && press.includes("const his = (await canHunt(c.env, user)) ? await sendHunts(c.env, c.executionCtx, user.id, project.id, fill.scout).then(() => []) : fill.scout;"));
  assert.ok(press.includes("const chosen = offer?.can ? fill.gen : [];"));
});
