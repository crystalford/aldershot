/**
 * STRICT — the canvas's "Generated pictures and the facts" (Studio.dc.html,
 * `genfacts`): "Depict: a generated picture can show what's being talked
 * about, even over a claim — it's labelled 'Depiction' on screen, and the
 * claim keeps its receipt. Strict: nothing generated goes over a claim, for
 * work that is all evidence."
 *
 * In the person's terms: Rules has the choice, Depict unless they say; set
 * to Strict, "Generated still" can't be chosen for a shot whose line is a
 * claim, or for a shot meant to show something real, and the page says why;
 * a shot already generated there is back as it was planned — in the film,
 * the player, Fill and the export — and comes back generated, with the
 * picture that was made, when the film is set to Depict again or the line
 * is said not to be a claim.
 *
 * Underneath: nothing is switched off in storage and nothing is deleted;
 * the rule that made the shot generated is held, which reads as off to
 * everything that reads the film's rules.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { heldByStrict, STRICT_SAYS, strictShots, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan, setClaim, strictFor } from "../src/film-store.ts";
import { getWide, setWide, STRICT_CHOICES, WIDE_DEFAULT, WIDE_TEXT, wideAsk, wideSays } from "../src/film-wide.ts";
import { shotsNow } from "../src/film-player.ts";
import { planFill, pictureNeed } from "../src/film-needs.ts";
import { filmChecks } from "../src/film-export.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const plan = sampleFilmPlan();
const S31 = { section: "s3", i: 1 };
const gen = (at: number, section: string, block: number, on = true): SectionRule => ({ id: `g${at}`, on, kind: "shot", section, block, at, picture: { kind: "gen", what: "A lighthouse at dusk" } });
const claim = (at: number, section: string, block: number, on = true): SectionRule => ({ id: `c${at}`, on, kind: "claim", section, block, at });

test("the rule is the canvas's: its name, its line, its two choices, and Depict unless the person says", () => {
  assert.equal(WIDE_DEFAULT.strict, false);
  assert.ok(studio.includes('genfacts: "depict"'));
  assert.ok(studio.includes(`["genfacts", "${WIDE_TEXT.strict.name}", "${WIDE_TEXT.strict.line}", [["depict", "${STRICT_CHOICES[0]}"], ["strict", "${STRICT_CHOICES[1]}"]]]`));
  assert.deepEqual([...STRICT_CHOICES], ["Depict it, labelled", "Strict"]);
  /* The two sentences for why a way can't be taken are the canvas's; its first names the claims by number, which a film here doesn't have. */
  assert.ok(studio.includes('"This film is set to Strict: nothing generated goes over a claim ("'));
  assert.ok(studio.includes('"). Switch it to Depict in Rules to allow a labelled depiction."'));
  assert.ok(studio.includes('"This shot is meant to show something real, and the film is set to Strict."'));
  assert.deepEqual(STRICT_SAYS, {
    claim: "This film is set to Strict: nothing generated goes over a claim. Switch it to Depict in Rules to allow a labelled depiction.",
    real: "This shot is meant to show something real, and the film is set to Strict.",
  });
});

test("the Rules lens: a choice of two, the one it stands on marked, each a button that says where it should stand", () => {
  const lens = (strict: boolean) => renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens: "rules", wide: { ...WIDE_DEFAULT, strict } }).split('<div class="film-main">')[1].split('<script type="module">')[0];
  const buttons = (html: string) => [...html.matchAll(/<button type="submit" name="on" value="([01])" aria-pressed="(true|false)"[^>]*>([^<]+)<\/button>/g)].map((m) => [m[1], m[2], m[3]]);
  let html = lens(false);
  assert.ok(html.includes(WIDE_TEXT.strict.name) && html.includes(WIDE_TEXT.strict.line));
  assert.match(html, /<form method="post" action="\/p\/p1\/film\/wide\/strict"/);
  assert.deepEqual(buttons(html), [["0", "true", "Depict it, labelled"], ["1", "false", "Strict"]]);
  html = lens(true);
  assert.deepEqual(buttons(html), [["0", "false", "Depict it, labelled"], ["1", "true", "Strict"]]);
  /* It is not an on/off switch: "on" wouldn't say which. */
  assert.ok(!/action="\/p\/p1\/film\/wide\/strict"[^>]*>\s*<input type="hidden" name="on"/.test(html));
});

test("said in the conversation: strict, or depict — and what it answers", () => {
  for (const t of ["make it strict", "Strict please", "nothing generated over a claim", "no generated pictures over the facts"]) assert.deepEqual(wideAsk(t), { rule: "strict", on: true }, t);
  for (const t of ["allow depictions", "depict it, labelled", "not strict", "it isn't strict any more", "stop being strict"]) assert.deepEqual(wideAsk(t), { rule: "strict", on: false }, t);
  assert.equal(wideAsk("is the film strict?"), null, "a question is not an ask");
  assert.equal(wideSays("strict", true, false), "The film is Strict: nothing generated goes over a claim. It’s a rule now, so you can switch it back under Rules.");
  assert.equal(wideSays("strict", false, true), "A generated picture can sit over a claim, labelled “Depiction”, and the claim keeps its receipt. It was already that way.");
});

test("where Strict keeps a generated picture off: a line marked as a claim, or a shot meant to show something real", () => {
  /* s3:1 is a drawing under a line of yours; s5:1 a drawing under a breath; s5:0 is wanted (real); s2:2 is you. */
  let off = strictShots(plan, []);
  assert.equal(off.get("s3:1"), undefined);
  assert.equal(off.get("s5:0"), "real");
  assert.equal(off.get("s2:2"), "real");
  assert.equal(off.get("s2:0"), "real", "your own clip is real too");
  /* A claim on a line with words. */
  off = strictShots(plan, [claim(1, "s3", 1)]);
  assert.equal(off.get("s3:1"), "claim");
  /* Switched off — "not a claim" — it isn't one. */
  assert.equal(strictShots(plan, [claim(1, "s3", 1, false)]).get("s3:1"), undefined);
  /* A claim on a shot with no words claims nothing. */
  assert.equal(strictShots(plan, [claim(1, "s5", 1)]).get("s5:1"), undefined);
  /* A shot that is real and claimed: the claim is said first, as the canvas does. */
  assert.equal(strictShots(plan, [claim(1, "s2", 2)]).get("s2:2"), "claim");
  /* What a shot is otherwise, with the rule that makes it generated left out: a drawing made generated isn't "real", and a real one made generated still is. */
  assert.equal(strictShots(plan, [gen(1, "s3", 1)]).get("s3:1"), undefined);
  assert.equal(strictShots(plan, [gen(1, "s5", 0)]).get("s5:0"), "real");
  /* A shot the person made real stays real under a later generated rule. */
  const wanted: SectionRule = { id: "w", on: true, kind: "shot", section: "s3", block: 1, at: 1, picture: { kind: "wanted", what: "The real letter" } };
  assert.equal(strictShots(plan, [wanted, gen(2, "s3", 1)]).get("s3:1"), "real");
});

test("held: the rule that makes the shot generated reads as off and says why; every other rule is as it was", () => {
  const rules = [gen(1, "s3", 1), claim(2, "s3", 1), gen(3, "s4", 2), gen(4, "s5", 0), claim(5, "s4", 0)];
  const out = heldByStrict(plan, rules);
  assert.deepEqual(out.map((r) => [r.id, r.on, r.held ?? null]), [["g1", false, "strict"], ["c2", true, null], ["g3", true, null], ["g4", false, "strict"], ["c5", true, null]]);
  /* Nothing changed in what was passed. */
  assert.deepEqual(rules.map((r) => r.on), [true, true, true, true, true]);
  /* Nothing to hold: the same list back. */
  const free = [gen(1, "s3", 1), gen(3, "s4", 2)];
  assert.equal(heldByStrict(plan, free), free);
  /* Only the rule that makes the shot generated: its words rewritten, or a real thing asked for, on the same shot, are obeyed as ever. */
  const line: SectionRule = { id: "l", on: true, kind: "shot", section: "s3", block: 1, at: 6, line: "Other words." };
  const cam: SectionRule = { id: "m", on: true, kind: "shot", section: "s3", block: 1, at: 7, camera: { move: "left" } };
  assert.deepEqual(heldByStrict(plan, [gen(1, "s3", 1), claim(2, "s3", 1), line, cam]).map((r) => [r.id, r.on]), [["g1", false], ["c2", true], ["l", true], ["m", true]]);
  /* A rule already off isn't said to be held. */
  assert.equal(heldByStrict(plan, [gen(1, "s3", 1, false), claim(2, "s3", 1)])[0].held, undefined);
});

async function film() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  await editShot(db, id, (await getFilmPlan(db, id))!, S31, { kind: "gen", what: "A lighthouse at dusk" }, 1000);
  /* Its picture, made. */
  raw.prepare("INSERT INTO film_drawings (id, project_id, section, block, state, model, created_at, picture, mime, maker) VALUES ('pic1', ?, 's3', 1, 'done', 'm', 2000, 'u/u1/films/x/pictures/pic1.jpg', 'image/jpeg', 'cloudflare')").run(id);
  const state = async () => {
    const p = (await getFilmPlan(db, id))!;
    const now = await filmNow(db, id, p);
    const sh = shotsNow(now).find((s) => s.section === "s3" && s.shot === 2)!;
    return { plan: p, now, sh, b: now.film.sections.find((s) => s.id === "s3")!.blocks[1] };
  };
  return { raw, db, id, state };
}

test("ACCEPTANCE: set to Strict, a generated picture over a claim is back as planned everywhere — and back generated, with its picture, on Depict", async () => {
  const f = await film();
  let s = await f.state();
  await setClaim(f.db, f.id, s.plan, S31, { claim: true, receipt: null });
  /* Depict: it plays, labelled a depiction. */
  s = await f.state();
  assert.deepEqual([s.b.picture.kind, s.sh.look, s.sh.label, s.sh.image], ["gen", "picture", "Depiction · made with AI", "/media/u/u1/films/x/pictures/pic1.jpg"]);
  assert.equal(filmChecks(s.now.film, { claims: [], wide: s.now.wide, shots: shotsNow(s.now) }).find((c) => c.name === "Generated pictures")!.line, "1 generated, each labelled on screen and in the cue sheet. 1 sits over a claim, labelled “Depiction”. A depiction backs nothing: the claim still stands on its own receipt.");

  /* Strict. */
  assert.equal(await setWide(f.db, f.id, "strict", true, 5000), true);
  s = await f.state();
  assert.equal((await getWide(f.db, f.id)).strict, true);
  /* The plan as it stands: a drawing again, as it was planned, with its own words for what it shows. */
  assert.deepEqual([s.b.picture.kind, s.b.picture.what], ["sketch", plan.sections.find((x) => x.id === "s3")!.blocks[1].picture.what]);
  /* The rule is held, not switched off: it reads as off, says why, and is still on in storage. */
  const held = (await getFilmRules(f.db, f.id, 3)).filter((r) => r.kind === "shot" && r.picture?.kind === "gen");
  assert.deepEqual(held.map((r) => [r.on, r.held]), [[false, "strict"]]);
  assert.deepEqual(s.now.rules.filter((r) => r.held).length, 1);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_rules WHERE project_id = ? AND active = 1 AND rule LIKE '%\"kind\":\"gen\"%'").get(f.id) as { n: number }).n, 1);
  /* Nothing generated plays, or is in the export; the picture made for it isn't the drawing's. */
  assert.deepEqual([s.sh.look, s.sh.image, s.sh.label], ["ghost", null, "A ghost — not made yet"]);
  assert.ok(shotsNow(s.now).every((x) => x.look !== "picture"));
  assert.equal(pictureNeed(s.b), "empty");
  assert.equal(filmChecks(s.now.film, { claims: [], wide: s.now.wide, shots: shotsNow(s.now) }).find((c) => c.name === "Generated pictures")!.line, "Nothing generated, so nothing to label. The film is set to Strict: nothing generated goes over a claim.");
  /* Fill sends Sketch for it, not a picture maker. */
  const P = planFill(s.now.film, null, s.now.busy);
  assert.ok(P.draw.some((r) => r.section === "s3" && r.i === 1) && P.gen.length === 0);
  /* The picture is still there. */
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_drawings WHERE id = 'pic1'").get() as { n: number }).n, 1);

  /* Depict again: generated again, the same picture, nothing made again. */
  await setWide(f.db, f.id, "strict", false, 6000);
  s = await f.state();
  assert.deepEqual([s.b.picture.kind, s.sh.look, s.sh.image], ["gen", "picture", "/media/u/u1/films/x/pictures/pic1.jpg"]);

  /* Strict, and the line said not to be a claim: nothing keeps it off. */
  await setWide(f.db, f.id, "strict", true, 7000);
  assert.equal((await f.state()).sh.look, "ghost");
  await setClaim(f.db, f.id, (await f.state()).plan, S31, { claim: false });
  s = await f.state();
  assert.deepEqual([s.b.picture.kind, s.sh.look, s.sh.label], ["gen", "picture", "Made with AI"]);
  assert.equal(filmChecks(s.now.film, { claims: [], wide: s.now.wide, shots: shotsNow(s.now) }).find((c) => c.name === "Generated pictures")!.line, "1 generated, each labelled on screen and in the cue sheet. The film is set to Strict, so none sits over a claim.");
});

test("a film that isn't Strict is read as it always was: nothing held, and nothing asked that it doesn't need", async () => {
  const f = await film();
  const s = await f.state();
  await setClaim(f.db, f.id, s.plan, S31, { claim: true, receipt: null });
  const rules = await getFilmRules(f.db, f.id, 3);
  assert.ok(rules.every((r) => !r.held));
  assert.ok(rules.some((r) => r.on && r.kind === "claim" && r.section === "s3" && r.block === 1), "the claim is there");
  assert.equal(await strictFor(f.db, f.id, WIDE_DEFAULT, rules, S31), null, "and a film that isn't Strict keeps nothing off it");
  assert.equal(await strictFor(f.db, f.id, { ...WIDE_DEFAULT, strict: true }, rules, S31), "claim");
  /* Strict with no generated shot at all: nothing to hold. */
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  await setWide(db, id, "strict", true);
  assert.ok((await getFilmRules(db, id, 3)).every((r) => !r.held));
  assert.deepEqual(filmFrom((await getFilmPlan(db, id))!), filmFrom(sampleFilmPlan()));
});

test("ACCEPTANCE: in a strict film the way can't be chosen there — the page says why, and a post that asks anyway writes nothing", async () => {
  const f = await film();
  let s = await f.state();
  await setClaim(f.db, f.id, s.plan, { section: "s4", i: 0 }, { claim: true, receipt: null });
  await setWide(f.db, f.id, "strict", true, 5000);
  s = await f.state();
  const strict = (ref: { section: string; i: number }) => strictFor(f.db, f.id, s.now.wide, s.now.rules, ref);
  assert.equal(await strict({ section: "s4", i: 0 }), "claim");
  assert.equal(await strict({ section: "s5", i: 0 }), "real");
  assert.equal(await strict({ section: "s4", i: 2 }), null, "a drawing with no claim can still be generated");
  assert.equal(await strict(S31), null);

  const page = (section: string, i: number, why: "claim" | "real" | null) =>
    renderShot({ projectId: f.id, film: s.now.film, section: s.now.film.sections.find((x) => x.id === section)!, i, drawings: s.now.drawings, edited: false, oldTake: false, strict: why });
  /* Over a claim: shown, can't be chosen, and why. */
  let html = page("s4", 0, "claim");
  assert.match(html, /<input type="radio" name="kind" value="gen" disabled/);
  assert.ok(html.includes(STRICT_SAYS.claim));
  /* A real shot: the other sentence. */
  html = page("s5", 0, "real");
  assert.match(html, /<input type="radio" name="kind" value="gen" disabled/);
  assert.ok(html.includes(STRICT_SAYS.real) && !html.includes(STRICT_SAYS.claim));
  /* Nothing keeps it off: it can be chosen, and neither sentence is there. */
  html = page("s4", 2, null);
  assert.match(html, /<input type="radio" name="kind" value="gen" style/);
  assert.ok(!html.includes("set to Strict"));
  /* Only that way is closed. */
  assert.equal((page("s4", 0, "claim").match(/ disabled/g) ?? []).length, 1);

  /* Posted anyway: no rule for the picture; the rest of the press still holds. */
  const before = (await getFilmRules(f.db, f.id, 3)).length;
  assert.equal(await editShot(f.db, f.id, s.plan, { section: "s4", i: 0 }, { kind: "gen", what: "Something generated", noGen: true, move: "left" }, 9000), 0);
  assert.equal((await getFilmRules(f.db, f.id, 3)).length, before);
  assert.equal(await editShot(f.db, f.id, s.plan, { section: "s4", i: 0 }, { kind: "gen", what: "Something generated", noGen: true, line: "A new line for it." }, 9100), 1, "the words are still rewritten");
  /* And where nothing keeps it off, it is taken. */
  assert.equal(await editShot(f.db, f.id, s.plan, { section: "s4", i: 2 }, { kind: "gen", what: "Something generated", noGen: false }, 9200), 1);
  /* The route asks: Strict's answer for the shot is what closes the way. */
  const index = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  assert.ok(index.includes('const noGen = text("kind") === "gen" && Boolean(await strictFor(c.env.DB, project.id, wide, wide.strict ? await getFilmRules(c.env.DB, project.id, plan.acts.length) : [], ref));'));
  assert.ok(index.includes("strict: await strictFor(c.env.DB, project.id, now.wide, now.rules, ref),"));
});
