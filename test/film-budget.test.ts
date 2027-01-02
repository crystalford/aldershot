/**
 * WHAT THE PICTURES CAN COST — the canvas's budget (Studio.dc.html: the card
 * at the top of Rules, `recFor`, Fill's recommended pick, and the shot
 * panel's "Aldershot recommends").
 *
 * In the person's terms: at the top of Rules is a card with two choices,
 * Nothing and A little. Under it: how many shots are still to make, what
 * they come to at this budget, and what Aldershot would make each as. With
 * a little to spend, Fill starts on generated stills for the moments made
 * to be felt, and a shot's page says what Aldershot recommends for it and
 * why. Money changes only those moments. When a picture can't be had — no
 * maker for the account, or the month's limit reached — the recommendation
 * is the drawing again, and says why.
 *
 * The canvas's third choice, generated video and licensed stock, isn't made
 * here and isn't offered.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { asksFree, BUDGET_DEFAULT, BUDGET_FREE_SAYS, BUDGET_HEAD, BUDGET_TEXT, BUDGETS, budgetView, getBudget, isBudget, recFor, setBudget, stillPrice, type Budget } from "../src/film-budget.ts";
import { filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import type { PictureOffer } from "../src/film-drawings.ts";
import { hasPicture, planFill } from "../src/film-needs.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { planDirection, stillToDo, type GenRoom } from "../src/film-direction.ts";
import { goDirection } from "../src/film-direction-store.ts";
import { getLook } from "../src/picture-look.ts";
import { getWide } from "../src/film-wide.ts";
import { NO_MAKER } from "../src/maker-keys.ts";
import { renderFill } from "../src/ui/pages/fill.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { REC_SAYS, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The canvas says film; the word is video now (decision 215). */
const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8").replace(/(?<!to )\b(f)ilm(s?)\b(?=[^"]*")/gi, (_, f, n) => (f === "F" ? "Video" : "video") + n);
const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const OURS: PictureOffer = { can: true, says: "FLUX.2 [dev], which comes with your plan. $0.00 of your $50.00 limit this month.", price: "$0.07 each", eachUsd: 0.07, leftUsd: 50 };
const THEIRS: PictureOffer = { can: true, says: "OpenAI GPT Image 2.6, on your key.", price: "on your key", eachUsd: 0, leftUsd: null };
const NONE: PictureOffer = { can: false, says: NO_MAKER, price: "", eachUsd: 0, leftUsd: 0 };
const OVER: PictureOffer = { can: false, says: "You’ve reached this month’s limit of $50.00. Raise it in Settings.", price: "", eachUsd: 0, leftUsd: 0 };
const shot = (kind: string, mode: string) => ({ picture: { kind }, sound: { mode } });

test("the choices are the canvas's first two, in its words; a film spends nothing until someone says; its third isn't offered", () => {
  assert.ok(studio.includes('BUD = [["free", "Nothing", "Drawn in code, words on screen, sound made visible, archives and free stock. No generating at all."], ["little", "A little", "The same, plus a generated still with a slow push in where a moment needs a mood — 12¢ each."], ["shows", "Where it shows",'));
  assert.deepEqual([...BUDGETS], ["free", "little"]);
  /* The canvas calls it nothing. A drawing is Claude on the person's own key, so it says what that takes (decision 194). */
  assert.deepEqual(BUDGET_TEXT.free, { name: "Almost nothing", line: "Drawn in code on your own Claude key for under 1¢ each, words on screen, sound made visible, archives and free stock. No generating at all." });
  /* "A little" stops before the canvas's list price: the page says what one costs for this account. */
  assert.deepEqual(BUDGET_TEXT.little, { name: "A little", line: "The same, plus a generated still with a slow push in where a moment needs a mood" });
  assert.ok(studio.includes(">What the pictures can cost</div>"));
  assert.equal(BUDGET_HEAD, "What the pictures can cost");
  assert.ok(studio.includes('budget: "free", look: "drawn"'));
  assert.equal(BUDGET_DEFAULT, "free");
  for (const b of ["free", "little"]) assert.ok(isBudget(b));
  for (const b of ["shows", "Free", "", null, 1]) assert.equal(isBudget(b), false, String(b));
  assert.deepEqual([stillPrice(OURS), stillPrice(THEIRS), stillPrice({ ...OURS, eachUsd: 0.12 })], ["7¢", "on your key", "12¢"]);
});

test("ACCEPTANCE: what Aldershot recommends is the canvas's rule, sentence for sentence — and money changes only the moments made to be felt", () => {
  /* Its sentences are in the canvas's `recFor`. */
  for (const s of [
    '["camera", "It’s you — nobody else can shoot it."]', '["clip", "It’s already in your archive."]', '["archive", "Something real goes here. The archives have it — free, and credited on screen."]',
    '["card", "Words on screen do this best, and they’re free."]', '["hold", "A held frame gives the line room."]',
    '"It carries a claim — a diagram drawn from the facts says it best, and it’s free." : "A diagram says this best — drawn in code, free, at any budget."',
    '["motion", "On a free video: drawn in code, moving, costs nothing."]', '"A little budget: one generated picture with a slow push in — 12¢, and only because nothing here is claimed."',
  ]) assert.ok(studio.includes(s), s);

  /* Whatever the budget, and whether or not a picture can be had: these never change. */
  for (const b of BUDGETS) for (const o of [OURS, THEIRS, NONE, null]) {
    assert.deepEqual(recFor(shot("you", "vo"), b, o), { way: "you", why: "It’s you — nobody else can shoot it." });
    assert.deepEqual(recFor(shot("archive", "vo"), b, o), { way: "wanted", why: "It’s already in your archive." });
    for (const k of ["found", "wanted"]) assert.deepEqual(recFor(shot(k, "sync"), b, o), { way: "wanted", why: "Something real goes here. The archives have it — free, and credited on screen." });
    assert.deepEqual(recFor(shot("card", "breathe"), b, o), { way: "card", why: "Words on screen do this best, and they’re free." }, "a card under a breath is still a card");
    assert.deepEqual(recFor(shot("hold", "silence"), b, o), { way: "hold", why: "A held frame gives the line room." });
    /* A drawing under words is a diagram at any budget; under a claim, it says so. */
    assert.deepEqual(recFor(shot("sketch", "vo"), b, o), { way: "sketch", why: "A diagram says this best — drawn in code, for under a cent, at any budget." });
    assert.deepEqual(recFor(shot("sketch", "vo"), b, o, true), { way: "sketch", why: "It carries a claim — a diagram drawn from the facts says it best, for under a cent." });
  }

  /* A moment made to be felt: a drawing under a breath or a silence. */
  for (const mode of ["breathe", "silence"]) {
    assert.deepEqual(recFor(shot("sketch", mode), "free", OURS), { way: "sketch", why: "On a video with no generated pictures: drawn in code, moving, for under a cent." });
    assert.deepEqual(recFor(shot("sketch", mode), "little", OURS), { way: "gen", why: "A little budget: one generated picture with a slow push in — 7¢, and only because nothing here is claimed." });
    assert.deepEqual(recFor(shot("sketch", mode), "little", THEIRS), { way: "gen", why: "A little budget: one generated picture with a slow push in — on your key, and only because nothing here is claimed." });
  }
  /* A claim mark on a breath claims nothing — nothing is said there — so it is still a moment to feel. */
  assert.equal(recFor(shot("sketch", "breathe"), "little", OURS, true).way, "gen");

  /* It eases off when a picture can't be had: the drawing again, with the sentence that says why. */
  assert.deepEqual(recFor(shot("sketch", "breathe"), "little", NONE), { way: "sketch", why: `Drawn in code, for under a cent. ${NO_MAKER}` });
  assert.deepEqual(recFor(shot("sketch", "breathe"), "little", OVER), { way: "sketch", why: "Drawn in code, for under a cent. You’ve reached this month’s limit of $50.00. Raise it in Settings." });
  assert.equal(recFor(shot("sketch", "breathe"), "little", null).way, "sketch");
});

test("ACCEPTANCE: the sum under the card — the shots still to make, what Aldershot would make each as, and what that comes to", () => {
  const todo = film.sections.flatMap((s) => s.blocks).filter((b) => !hasPicture(b)).length;
  const moods = planFill(film, null, new Set()).moods.length;
  assert.ok(todo > 10 && moods >= 2);

  /* Nothing to spend on generating: what is left is drawings, on the person's own key. */
  let v = budgetView(film, plan, "free", OURS, false);
  const drawings = (x: { mix: string[] }) => Number((x.mix.find((m) => m.endsWith(" × motion graphic")) ?? "0").split(" ")[0]);
  assert.ok(drawings(v) > 2);
  assert.equal(v.sum, `${todo} shots still to make. The ${drawings(v)} drawings are under ${drawings(v)}¢ in all, on your Claude key.`, "it never says a drawing is free");
  assert.ok(v.mix.every((m) => /^\d+ × [a-z ]+$/.test(m)) && !v.mix.some((m) => m.includes("generated still")));
  assert.equal(v.mix.reduce((n, m) => n + Number(m.split(" ")[0]), 0), todo, "every shot still to make is in the mix once");
  assert.deepEqual(v.mix.map((m) => Number(m.split(" ")[0])), [...v.mix.map((m) => Number(m.split(" ")[0]))].sort((a, b) => b - a), "most first");
  assert.equal(v.note, `Money only changes the shots made to be felt — ${moods} in this video. Over a claim, a generated picture is labelled a depiction and the claim keeps its receipt.`);
  assert.ok(studio.includes('"Money only changes the shots made to be felt — "') && studio.includes('"Over a claim, a generated picture is labelled a depiction and the claim keeps its receipt."'));
  assert.equal(v.moods, moods);

  /* A little: the moments made to be felt become stills, and nothing else changes. */
  const free = v;
  v = budgetView(film, plan, "little", OURS, false);
  assert.equal(v.sum, `${todo} shots still to make. About $${(0.07 * moods).toFixed(2)}; the ${drawings(v)} drawings are under ${drawings(v)}¢ in all, on your Claude key.`);
  assert.ok(v.mix.includes(`${moods} × generated still`));
  const count = (x: typeof v, name: string) => Number((x.mix.find((m) => m.endsWith(` × ${name}`)) ?? "0").split(" ")[0]);
  assert.equal(count(v, "motion graphic"), count(free, "motion graphic") - moods, "and they are no longer drawings");
  for (const name of ["found by scout", "on camera", "title card", "hold the last frame"]) assert.equal(count(v, name), count(free, name), name);
  /* On the person's own key they cost us nothing, and it says whose key. */
  v = budgetView(film, plan, "little", THEIRS, false);
  assert.equal(v.sum, `${todo} shots still to make. The ${moods} generated stills are on your own key; the ${drawings(v)} drawings are under ${drawings(v)}¢ in all, on your Claude key.`);
  /* A little, with no picture to be had: the same as nothing. */
  v = budgetView(film, plan, "little", NONE, false);
  assert.deepEqual([v.sum, v.mix], [free.sum, free.mix]);
  /* A strict film says what stays. */
  assert.ok(budgetView(film, plan, "free", OURS, true).note.endsWith("Facts stay drawn or found at any budget — the video is set to Strict."));
  assert.ok(studio.includes('"Facts stay drawn or found at any budget — the video is set to Strict."'));

  /* One left to make reads as one. */
  const one = filmFrom({ ...plan, sections: plan.sections.slice(0, 1) }, {});
  assert.match(budgetView(one, { ...plan, sections: plan.sections.slice(0, 1) }, "free", OURS, false).sum, /^Every shot is made, so there is nothing left to pay for\.$/, "what is waiting for a yes is made, and has been paid for");
  const line = scriptToPlan({ title: "t", script: "One line." });
  assert.equal(budgetView(filmFrom(line, {}), line, "free", OURS, false).sum, "1 shot still to make. The drawing is under 1¢, on your Claude key.");
});

function db() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const d = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, plan) VALUES ('u1', 'a@example.com', 'creator')").run();
  return { raw, db: d };
}

test("the film's budget is kept like its look: the newest choice stands, the same again writes nothing, and the rules beside it are untouched", async () => {
  const { raw, db: d } = db();
  const id = await openSampleFilm(d, "u1");
  const rows = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules WHERE project_id = ? AND rule = 'budget'").get(id) as { n: number }).n;
  assert.equal(await getBudget(d, id), "free");
  assert.equal(await setBudget(d, id, "free", 1000), false);
  assert.equal(await setBudget(d, id, "little", 2000), true);
  assert.equal(await setBudget(d, id, "little", 3000), false);
  assert.deepEqual([await getBudget(d, id), rows()], ["little", 1]);
  assert.equal(await setBudget(d, id, "shows" as Budget, 4000), false, "the canvas's third isn't a choice here");
  raw.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES ('x', ?, 'budget', 1, 'shows', 9000)").run(id);
  assert.equal(await getBudget(d, id), "little");
  assert.equal(await setBudget(d, id, "free", 9500), true);
  assert.equal(await getBudget(d, id), "free");
  /* The look and the switches don't read it as theirs. */
  assert.equal(await getLook(d, id), "drawn");
  assert.deepEqual(await getWide(d, id), { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: true, captions: false, strict: false, read: false, loop: false });
});

// ── the pages ──────────────────────────────────────────────────────────

test("ACCEPTANCE: the card at the top of Rules — two choices, the film's marked, what one still costs here, the sum, the mix and the note", () => {
  const view = budgetView(film, plan, "little", OURS, false);
  const page = (money?: { budget: Budget; price: string | null }) =>
    renderFilm({ projectId: "p1", title: "T", plan, rules: [], finds: [], lens: "rules", ...(money ? { money: { ...money, view: budgetView(film, plan, money.budget, money.price ? OURS : NONE, false) } } : {}) } as Parameters<typeof renderFilm>[0]);
  let html = page({ budget: "little", price: "7¢" });
  const card = /<div id="budget"[\s\S]*?<\/div>\s*<\/div>\s*<div style="margin-top:22px;display:flex;flex-direction:column;gap:2px">/.exec(html)![0];
  assert.ok(card.includes(">What the pictures can cost</div>"));
  const picks = [...card.matchAll(/<button type="submit" name="budget" value="(\w+)" aria-pressed="(true|false)"/g)].map((m) => [m[1], m[2] === "true"]);
  assert.deepEqual(picks, [["free", false], ["little", true]]);
  assert.ok(card.includes('<form method="post" action="/p/p1/film/budget"'));
  assert.ok(card.includes(">Almost nothing</span>") && card.includes(">A little</span>") && !card.includes("Where it shows"));
  /* What one costs for this account, after the canvas's line. */
  assert.ok(card.includes("The same, plus a generated still with a slow push in where a moment needs a mood <span data-content>— 7¢ each.</span>"));
  assert.ok(card.includes(`>${view.sum}</div>`) && card.includes(`>${view.note}</div>`));
  for (const m of view.mix) assert.ok(card.includes(`>${m}</span>`), m);
  /* It comes before the switches. */
  assert.ok(html.indexOf('id="budget"') < html.indexOf("Check the facts"));
  /* On the person's own key it doesn't say "each" after a price that isn't one. */
  assert.ok(page({ budget: "little", price: "on your key" }).includes("<span data-content>— on your key.</span>"));
  /* No picture can be had: the line ends where the canvas's does, without a price. */
  html = page({ budget: "free", price: null });
  assert.ok(html.includes("where a moment needs a mood.</span>") && !html.includes("each.</span>"));
  assert.deepEqual([...html.matchAll(/name="budget" value="(\w+)" aria-pressed="true"/g)].map((m) => m[1]), ["free"]);
  /* Only under Rules, and only when the page was given it. */
  assert.ok(!page().includes('id="budget"'));
  assert.ok(!renderFilm({ projectId: "p1", title: "T", plan, rules: [], finds: [], money: { budget: "free", price: null, view } } as Parameters<typeof renderFilm>[0]).includes('id="budget"'));
});

test("ACCEPTANCE: Fill starts on what Aldershot recommends for the moments made to be felt — stills with a little to spend and room for them, drawings otherwise — and marks it", () => {
  const P = planFill(film, null, new Set());
  const page = (budget: Budget | undefined, gen: PictureOffer | null) => renderFill({ projectId: "p1", scene: null, plan: P, busy: 0, total: 60, ceilingUsd: 2, gen, ...(budget ? { budget } : {}) });
  const read = (html: string) => {
    const picks = [...html.matchAll(/<input type="radio" name="moods" value="(\w+)"( checked)?( disabled)?/g)].map((m) => [m[1], Boolean(m[2]), Boolean(m[3])]);
    const dot = [...html.matchAll(/name="moods" value="(\w+)"[^>]*>\s*<span class="fill-rec" title="Aldershot recommends this for your budget"/g)].map((m) => m[1]);
    return { chosen: picks.filter((p) => p[1]).map((p) => p[0]), dot };
  };
  assert.ok(studio.includes('title="Aldershot recommends this for your budget"'));
  /* Nothing to spend, or no budget said: drawings, as before. */
  assert.deepEqual(read(page("free", OURS)), { chosen: ["draw"], dot: ["draw"] });
  assert.deepEqual(read(page(undefined, OURS)), { chosen: ["draw"], dot: ["draw"] });
  /* A little, and they fit: stills. */
  assert.deepEqual(read(page("little", OURS)), { chosen: ["still"], dot: ["still"] });
  assert.deepEqual(read(page("little", THEIRS)), { chosen: ["still"], dot: ["still"] });
  /* A little, and they don't fit, or nobody makes them: drawings, and the stills can't be chosen. */
  assert.deepEqual(read(page("little", { ...OURS, leftUsd: 0.05 })), { chosen: ["draw"], dot: ["draw"] });
  assert.deepEqual(read(page("little", NONE)), { chosen: ["draw"], dot: ["draw"] });
  /* Exactly one is chosen, always. */
  for (const b of [undefined, "free", "little"] as const) for (const o of [OURS, THEIRS, NONE]) assert.equal(read(page(b, o)).chosen.length, 1);
});

test("ACCEPTANCE: a shot's page says what Aldershot recommends and why, over the ways", () => {
  const sec = film.sections.find((s) => s.id === "s5")!;
  const page = (rec?: { way: "sketch" | "gen"; why: string }) => renderShot({ projectId: "p1", film, section: sec, i: 1, drawings: [], edited: false, oldTake: false, ...(rec ? { rec } : {}) });
  assert.ok(studio.includes('<span style="color:#6F8CFF;font-weight:600">Aldershot recommends {{ ed.recName }}.</span> {{ ed.recWhy }}'));
  let html = page(recFor(shot("sketch", "breathe"), "little", OURS) as { way: "gen"; why: string });
  assert.ok(html.includes('<span style="color:#6F8CFF;font-weight:600">Aldershot recommends <span data-content>a generated still</span>.</span> <span data-content>A little budget: one generated picture with a slow push in — 7¢, and only because nothing here is claimed.</span>'));
  assert.ok(html.indexOf('id="rec"') < html.indexOf("Every shot starts as a sketch. Make it…"));
  html = page(recFor(shot("sketch", "breathe"), "free", OURS) as { way: "sketch"; why: string });
  assert.ok(!html.includes('id="rec"'), "a shot that already is what would be recommended isn't told so");
  assert.ok(!page().includes('id="rec"'));
  assert.deepEqual(REC_SAYS, { you: "you, on camera", wanted: "something real, found by Scout", card: "a title card", hold: "holding the last frame", sketch: "a motion graphic", gen: "a generated still" });
});

// ── said in a direction ────────────────────────────────────────────────

const room = (o: Partial<GenRoom> = {}): GenRoom => ({ offer: OURS, off: new Set(), claimed: new Set(), ...o });
const NOBODY: ReadonlySet<string> = new Set();

test("ACCEPTANCE: a direction that asks for a free film makes it one — a step in the canvas's words, only when the film is spending, and Go sets it", async () => {
  assert.ok(studio.includes('if (/(free|no budget|cheap|nothing generated|zero cost)/.test(t) && this.rule("budget") !== "free" && !inScene) steps.push({ kind: "rule", label: "Pictures cost nothing — drawn, found and words only"'));
  assert.equal(BUDGET_FREE_SAYS, "Pictures cost next to nothing — drawn, found and words only");
  for (const t of ["make it free", "no budget for this one", "keep it cheap everywhere", "nothing generated in the whole film", "zero cost"]) assert.ok(asksFree(t), t);
  for (const t of ["the freedom of the press", "make act two feel like an old documentary", "cheaply"]) assert.ok(!asksFree(t), t);

  /* Spending a little: the step is there. */
  let p = planDirection(film, "keep the whole film free, no budget", null, NOBODY, 2, undefined, room({ budget: "little" }));
  assert.deepEqual(p.steps.filter((s) => s.kind === "rule").map((s) => [s.label, s.budget]), [["Pictures cost next to nothing — drawn, found and words only", "free"]]);
  /* Already free: nothing to change. In one scene: the film's rule is left alone. */
  assert.ok(!planDirection(film, "keep the whole video free, no budget", null, NOBODY, 2, undefined, room()).steps.some((s) => s.budget));
  assert.ok(!planDirection(film, "make it free", "s3", NOBODY, 2, undefined, room({ budget: "little" })).steps.some((s) => s.budget));
  /* A plan made before doesn't set it twice. */
  assert.equal(stillToDo(p, film, NOBODY, undefined, undefined, "little").filter((s) => s.budget).length, 1);
  assert.equal(stillToDo(p, film, NOBODY, undefined, undefined, "free").filter((s) => s.budget).length, 0);

  /* Go. */
  const { db: d } = db();
  const id = await openSampleFilm(d, "u1");
  await setBudget(d, id, "little", 1000);
  const now = await filmNow(d, id, (await getFilmPlan(d, id))!);
  p = planDirection(now.film, "keep the whole film free, no budget", null, now.busy, 2, now.wide, room({ budget: "little" }));
  await goDirection(d, id, "talk1", p, now.film, now.busy, async () => ({ runId: null, drawingIds: [] }));
  assert.equal(await getBudget(d, id), "free");
});

test("the presses: the card sets the budget; Fill, the shot's page and a direction's room are each told it", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const a = index.indexOf('app.post("/p/:id/film/budget", async');
  assert.ok(a > 0);
  const press = index.slice(a, index.indexOf("\n});", a));
  assert.ok(press.includes('const project = await getProject(c.env.DB, c.req.param("id") ?? "", user.id);') && press.includes("if (isBudget(f.budget)) await setBudget(c.env.DB, project.id, f.budget);"));
  assert.ok(index.includes("budget: await getBudget(c.env.DB, project.id),"), "Fill");
  assert.ok(index.includes("rec: await recOf(c.env, user, project.id, now, ref),"), "the shot's page");
  assert.ok(index.includes("budget: await getBudget(env.DB, projectId),"), "a direction's room");
  /* The recommendation is made from the shot as the plan first had it, and asks what a picture would take only where that changes the answer. */
  const b = index.indexOf("async function recOf(");
  const rec = index.slice(b, index.indexOf("\n}", b));
  assert.ok(rec.includes("const planned = await getPlannedFilm(env.DB, projectId);") && rec.includes('const offer = budget === "little" && mood ? await pictureOffer(env, user.id, user.plan) : null;'));
});

// ── Scene by scene: generate a depiction ───────────────────────────────

import { shotCard, STRICT_OFF, type SceneGen } from "../src/film-scenes.ts";
import { renderScenes } from "../src/ui/pages/film-scenes.ts";
import { sceneView } from "../src/film-scenes.ts";

test("ACCEPTANCE: Scene by scene offers Generate a depiction on a drawing still to make — with what it costs here, and in a strict film over a claim it says why there isn't one", () => {
  const scenes = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Scenes.dc.html"), "utf8");
  assert.ok(scenes.includes('btn("Generate a depiction · " + usd(GEN_PRICE.still), () => this.startWork(k, "gen"), "", "From the sketch, " + rule("look") + ", labelled")'));
  assert.ok(scenes.includes('btn("Generate", () => {}, "dim", "This film is Strict: nothing generated over a claim")'));
  const card = (id: string, i: number, gen?: SceneGen | null, busy: string[] = []) => shotCard(film.sections.find((s) => s.id === id)!, i, new Set(busy), new Set(), gen);
  const CAN: SceneGen = { price: "7¢", off: new Set(), look: "painted" };

  /* A drawing still to make (s3:1): Keep it drawn first, then the depiction, priced, with the canvas's line naming the film's look. */
  let c = card("s3", 1, CAN);
  assert.deepEqual(c.acts, [
    { label: "Keep it drawn", kind: "go", href: "fill", primary: true },
    { label: "Generate a depiction", kind: "post", act: "generate", primary: false, price: "7¢", title: "From the sketch, painted, labelled" },
  ]);
  assert.equal(card("s3", 1, { ...CAN, price: "on your key" }).acts[1].kind === "post" && (card("s3", 1, { ...CAN, price: "on your key" }).acts[1] as { price?: string }).price, "on your key");
  /* Strict keeps one off this shot: the button is there, can't be pressed, and says why in the canvas's sentence. */
  c = card("s3", 1, { ...CAN, off: new Set(["s3:1"]) });
  assert.deepEqual(c.acts[1], { label: "Generate", kind: "off", primary: false, title: "This video is Strict: nothing generated over a claim" });
  assert.equal(STRICT_OFF, "This video is Strict: nothing generated over a claim");
  /* No picture can be had for the account, or the page wasn't told: only the drawing. */
  assert.deepEqual(card("s3", 1, { ...CAN, price: null }).acts.map((a) => a.label), ["Keep it drawn"]);
  assert.deepEqual(card("s3", 1).acts.map((a) => a.label), ["Keep it drawn"]);
  /* Only a drawing still to make: not something real, not you, not a shot the crew is out for, not one that is made. */
  for (const [id, i] of [["s1", 0], ["s5", 0], ["s2", 2], ["s2", 1]] as const) assert.ok(!card(id, i, CAN).acts.some((a) => a.label.startsWith("Generate")), `${id}:${i}`);
  assert.deepEqual(card("s3", 1, CAN, ["s3:1"]).acts, [], "nothing to press while it is being made");

  /* On the page: a form that posts the press, the price on the button, the line under the pointer. */
  const view = (gen: SceneGen) => sceneView(film, "s3", { touched: new Set(), watched: new Set(), busy: new Set(), unbacked: new Set(), facts: false, gen })!;
  let html = renderScenes({ projectId: "p1", title: "T", v: view(CAN) });
  assert.match(html, /<input type="hidden" name="section" value="s3"><input type="hidden" name="block" value="1"><input type="hidden" name="do" value="generate"><button type="submit" title="From the sketch, painted, labelled"[^>]*>Generate a depiction <span data-content>· 7¢<\/span><\/button>/);
  html = renderScenes({ projectId: "p1", title: "T", v: view({ ...CAN, off: new Set(["s3:1"]) }) });
  /* The canvas dims the button; this build shows no control that can't be pressed, so the sentence stands where it would be. */
  assert.match(html, /<span class="scene-off"[^>]*>This video is Strict: nothing generated over a claim\.<\/span>/);
  assert.ok(!html.includes("disabled"));
  assert.ok(!html.includes('name="block" value="1"><input type="hidden" name="do" value="generate"'), "the kept-off shot has no press");
});

test("the press: Generate a depiction asks again what the card was shown under, makes the shot generated by its own rule, and sends it", () => {
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const a = index.indexOf('app.post("/p/:id/film/scenes", async');
  const press = index.slice(a, index.indexOf("\n});", a));
  assert.ok(press.includes('if (sec && b && act === "generate" && b.picture.kind === "sketch" && pictureNeed(b) === "empty" && !now.busy.has(`${ref.section}:${ref.i}`)) {'));
  assert.ok(press.includes("if (room.offer.can && offerFits(room.offer, 1) && !room.off.has(`${ref.section}:${ref.i}`)) {"));
  assert.ok(press.indexOf("await generateShots(c.env.DB, project.id, plan, [ref]);") < press.indexOf("await sendCrew(c.env, c.executionCtx, user.id, project.id, plan, film, [], refs);"));
  /* The card's price is one picture's, and only when one fits. */
  assert.ok(index.includes("price: room.offer.can && offerFits(room.offer, 1) ? stillPrice(room.offer) : null, off: room.off,"));
});
