/**
 * A SHOT'S OWN CHOICE AGAINST A FILM-WIDE RULE — the canvas's "On top, and
 * in and out" on the shot panel (design/canvas/Studio.dc.html, `topsOf`):
 * "Defaults come from Rules; change any of them here, for this shot."
 *
 * Three are built, the three the film-wide rules decide: the credit line on
 * a found shot, captions on a line of yours, and how a shot comes in. Held:
 * a key the shot hasn't set follows the rule; one it has set holds whatever
 * the rule does afterwards; a credit taken off a picture is never lost, it
 * rolls at the end; the files that list who is credited list everyone
 * either way; and only a change from what the page showed is written.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { applyShotRules, parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { addFilmRule, editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, openSampleFilm, sampleFilmPlan, shotBack } from "../src/film-store.ts";
import { playerShots, rollSeconds } from "../src/film-player.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import { filmChecks, filmPackage, type ExportParts } from "../src/film-export.ts";
import type { Find } from "../src/film-crew.ts";
import { renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const plan = sampleFilmPlan();
/* Two found shots, kept, credited to different people: s6:0 with Scout's find (Disney), s7:0 by what it shows. s3:1 is a line of yours. */
const FIND: Find = { ref: { section: "s6", i: 0 }, ledgerId: "l1", at: 5, url: "https://www.youtube.com/watch?v=xyz", title: "Man in Space", channel: "Disney", quote: "q", startS: 12 };
const KEEP: SectionRule = { id: "k", on: true, kind: "picture", section: "s6", block: 0, status: "approved", at: 50 };
const KEEP2: SectionRule = { id: "k2", on: true, kind: "picture", section: "s7", block: 0, status: "approved", at: 51 };
const own = (at: number, section: string, block: number, o: SectionRule["own"], on = true): SectionRule => ({ id: `o${at}`, on, kind: "shot", section, block, at, own: o });
/* A line is captioned over a picture; where there is none, it is the picture (decision 93). So the line these tests caption has a drawing. */
const INKED = [{ id: "d1", ref: { section: "s3", i: 1 }, state: "done" as const, drawing: { design: "quote" as const, words: { text: "A road", who: "" } }, why: null, at: 1 }];
const shots = (rules: SectionRule[], wide = WIDE_DEFAULT) => playerShots(filmFrom(applyShotRules(plan, rules), { rules: [KEEP, KEEP2, ...rules], finds: [FIND], drawings: INKED }), { finds: [FIND], drawings: INKED }, wide);
const at = (list: ReturnType<typeof shots>, section: string, i: number) => list.find((s) => s.section === section && s.shot === i + 1)!;
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};

test("the sample has what this test needs: two found shots credited to different people, and a line of yours", () => {
  const all = shots([]);
  const credited = all.filter((s) => s.by);
  assert.ok(credited.length >= 2 && new Set(credited.map((s) => s.by)).size >= 2, JSON.stringify(credited.map((s) => s.by)));
  assert.ok(at(all, "s6", 0).by, "s6:0 is credited");
  assert.equal(at(all, "s3", 1).sound.mode, "vo");
  assert.equal(all.some((s) => s.look === "credits"), false, "the rule is on by default: no roll");
});

test("a shot's own choice is closed: the three things a rule decides, and at least one of them", () => {
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s6", block: 0, own: { credit: false, captions: true, tin: "dissolve" } }, "r", true, 3).own, { credit: false, captions: true, tin: "dissolve" });
  assert.deepEqual(parseSectionRule({ kind: "shot", section: "s6", block: 0, own: { tin: "cut" } }, "r", true, 3).own, { tin: "cut" });
  for (const bad of [{}, { credit: "no" }, { captions: 1 }, { tin: "fade" }, { strap: true }, [], "x"]) {
    assert.throws(() => parseSectionRule({ kind: "shot", section: "s6", block: 0, own: bad }, "r", true, 3), PlanShapeError, JSON.stringify(bad));
  }
});

test("choices add up key by key, the last word on each holding; off, the shot follows the rules again", () => {
  const p = applyShotRules(plan, [own(10, "s6", 0, { credit: false }), own(20, "s6", 0, { tin: "dissolve" }), own(30, "s6", 0, { credit: true })]);
  assert.deepEqual(p.sections.find((s) => s.id === "s6")!.blocks[0].own, { credit: true, tin: "dissolve" });
  assert.deepEqual(applyShotRules(plan, [own(10, "s6", 0, { credit: false }, false)]), plan);
  assert.equal(plan.sections.find((s) => s.id === "s6")!.blocks[0].own, undefined, "the stored plan is not written over");
});

test("the credit: off one picture it rolls at the end, alone; on one picture while the rule is off, the rest roll", () => {
  const who = at(shots([]), "s6", 0).by!;
  /* The rule on, this shot's credit off its picture. */
  const off = shots([own(10, "s6", 0, { credit: false })]);
  assert.equal(at(off, "s6", 0).credit, null);
  assert.equal(at(off, "s6", 0).by, who, "still credited to them");
  const roll = off.at(-1)!;
  assert.equal(roll.look, "credits");
  assert.deepEqual(roll.roll, [who], "only the one that is on no picture");
  assert.equal(roll.dur, rollSeconds(1));
  assert.ok(off.filter((s) => s.credit).length >= 1, "every other found shot keeps its credit on the picture");

  /* The rule off, this shot keeps its credit on its picture: it is not in the roll, the others are. */
  const on = shots([own(10, "s6", 0, { credit: true })], { ...WIDE_DEFAULT, credits: false });
  assert.equal(at(on, "s6", 0).credit, who);
  const rolled = on.at(-1)!.roll!;
  assert.ok(rolled.length >= 1 && !rolled.includes(who), JSON.stringify(rolled));
  assert.equal(on.filter((s) => s.credit).length, 1);

  /* No way of switching loses one: on a picture or in the roll, every credit is somewhere. */
  for (const list of [off, on, shots([]), shots([], { ...WIDE_DEFAULT, credits: false })]) {
    const somewhere = new Set([...list.filter((s) => s.credit).map((s) => s.credit), ...(list.find((s) => s.look === "credits")?.roll ?? [])]);
    for (const s of list.filter((x) => x.by)) assert.ok(somewhere.has(s.by), `${s.by} is lost`);
  }
});

test("captions and the way in: the shot's own answer, either way round, and never under words that move", () => {
  /* Rule off, this line captioned. */
  const one = shots([own(10, "s3", 1, { captions: true })]);
  assert.equal(at(one, "s3", 1).captions, true);
  assert.equal(one.filter((s) => s.captions).length, 1);
  /* Rule on, this line not. */
  const but = shots([own(10, "s3", 1, { captions: false })], { ...WIDE_DEFAULT, captions: true });
  assert.equal(at(but, "s3", 1).captions, false);
  assert.ok(but.filter((s) => !s.bare && s.sound.mode === "vo" && s !== at(but, "s3", 1)).every((s) => s.captions));
  /* Words that move are the words on screen already. */
  const moving = shots([{ id: "d", on: true, kind: "shot", section: "s3", block: 1, device: "kinetic", at: 5 }, own(10, "s3", 1, { captions: true })]);
  assert.equal(at(moving, "s3", 1).captions, false);
  /* Someone else's words are not captioned by this, whatever the shot says. */
  const sync = shots([]).find((s) => s.sound.mode === "sync")!;
  assert.equal(at(shots([own(10, sync.section, sync.shot - 1, { captions: true })]), sync.section, sync.shot - 1).captions, false);

  /* A section's first shot dissolves in by the rule; this one cuts. A shot inside a section cuts by the rule; this one dissolves. */
  assert.equal(at(shots([]), "s3", 0).tin, "dissolve");
  assert.equal(at(shots([own(10, "s3", 0, { tin: "cut" })]), "s3", 0).tin, "cut");
  assert.equal(at(shots([]), "s3", 1).tin, "cut");
  assert.equal(at(shots([own(10, "s3", 1, { tin: "dissolve" })]), "s3", 1).tin, "dissolve");
  /* And it holds when the rule is switched off afterwards. */
  assert.equal(at(shots([own(10, "s3", 1, { tin: "dissolve" })], { ...WIDE_DEFAULT, dissolve: false }), "s3", 1).tin, "dissolve");
});

test("the export says where the credits are, and its files list everyone whichever way", () => {
  const BOTH = [KEEP, KEEP2];
  const rules = [...BOTH, own(10, "s6", 0, { credit: false })];
  const film = filmFrom(applyShotRules(plan, rules), { rules, finds: [FIND] });
  const parts = (r: SectionRule[], wide = WIDE_DEFAULT): ExportParts => {
    const f = filmFrom(applyShotRules(plan, r), { rules: r, finds: [FIND] });
    return { claims: [], wide, shots: playerShots(f, { finds: [FIND] }, wide) };
  };
  const line = (p: ExportParts) => filmChecks(film, p).find((c) => c.name === "Other people’s footage")!.line;
  const n = parts(BOTH).shots.filter((s) => s.by).length;
  assert.equal(n, 2);
  assert.match(line(parts(BOTH)), /^2 shots are someone else’s — each credited on screen\./);
  assert.match(line(parts(BOTH, { ...WIDE_DEFAULT, credits: false })), /— credited together at the end\./);
  assert.match(line(parts(rules)), new RegExp(`— ${n - 1} credited on screen, 1 at the end\\.`));
  /* credits.md: the same people, with the credit off a picture or on it. */
  const credits = (p: ExportParts) => filmPackage("t", plan.claim, film, p, new Date(0)).find((f) => f.name === "credits.md")!.data;
  assert.equal(credits(parts(rules)), credits(parts(BOTH)));
  assert.equal(credits(parts(BOTH, { ...WIDE_DEFAULT, credits: false })), credits(parts(BOTH)));
  assert.ok(String(credits(parts(rules))).includes("Disney"));
  /* The pages that build the export pass the film's rules as they stand, not credits forced on. */
  for (const f of ["src/index.ts", "src/film-receipts.ts"]) assert.doesNotMatch(readFileSync(f, "utf8"), /\{ \.\.\.now\.wide, credits: true \}/, f);
});

test("ACCEPTANCE: only what was changed from what the page showed is written, as one rule; put back, the shot follows the rules", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  /* Scout's find for the first shot, kept — so it is in the film and credited. */
  await addFilmRule(db, id, { kind: "picture", section: "s1", block: 0, status: "approved" }, p.acts.length, 500);
  const count = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n - 1;
  const FOUND = { section: "s1", i: 0 }, LINE = { section: "s3", i: 1 };
  assert.equal(p.sections[0].blocks[0].picture.kind, "found");

  /* Shown and left as they were: nothing. */
  assert.equal(await editShot(db, id, p, FOUND, { own: { credit: { to: true, was: true }, tin: { to: "dissolve", was: "dissolve" } } }), 0);
  /* A credit is a found shot's; captions are a line of yours; a way in the player doesn't have isn't one. */
  assert.equal(await editShot(db, id, p, LINE, { own: { credit: { to: false, was: true } } }), 0);
  assert.equal(await editShot(db, id, p, FOUND, { own: { captions: { to: true, was: false } } }), 0);
  assert.equal(await editShot(db, id, p, LINE, { own: { tin: { to: "fade", was: "cut" } } }), 0);
  assert.equal(count(), 0);

  /* Two changed in one press: one rule, saying both. */
  assert.equal(await editShot(db, id, p, FOUND, { own: { credit: { to: false, was: true }, tin: { to: "cut", was: "dissolve" } } }, 1000), 1);
  const r = (await getFilmRules(db, id, p.acts.length)).find((x) => x.kind === "shot")!;
  assert.deepEqual(r.own, { credit: false, tin: "cut" });
  assert.match(r.text!, /^“.+”, shot 1: its own choice — no credit on its picture, cuts in\.$/);
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  const first = playerShots(now.film, { finds: now.finds }, now.wide)[0];
  assert.deepEqual([first.credit, first.tin, !!first.by], [null, "cut", true]);

  assert.equal(await editShot(db, id, p, LINE, { own: { captions: { to: true, was: false } } }, 2000), 1);
  assert.equal(await shotBack(db, id, FOUND, "all", p.acts.length), 1);
  const back = await filmNow(db, id, (await getFilmPlan(db, id))!);
  const again = playerShots(back.film, { finds: back.finds, drawings: INKED }, back.wide);
  assert.deepEqual([!!again[0].credit, again[0].tin], [true, "dissolve"]);
  assert.equal(again.find((s) => s.section === "s3" && s.shot === 2)!.captions, true, "another shot's choice is left alone");
  assert.equal(count(), 2, "switched off, not deleted");
});

test("the page: each choice as the shot has it now, in the canvas's words, with what the page showed beside it", () => {
  for (const words of ["On top, and in and out", "Defaults come from Rules; change any of them here, for this shot.", "from a rule — every found shot is credited", "the rule is off", "only on found shots", "from a rule — every spoken line", "the spoken words, as they’re said", '"Coming in"', '["cut", "Cut"]', '["dissolve", "Dissolve"]']) {
    assert.ok(studio.includes(words), `the canvas says: ${words}`);
  }
  /* s1:0 kept, so it is a found shot in the film. */
  const K1: SectionRule = { id: "k1", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 40 };
  const film = filmFrom(plan, { rules: [K1], finds: [FIND] });
  const page = (section: string, i: number, wide = WIDE_DEFAULT, f = film) =>
    renderShot({ projectId: "p1", film: f, section: f.sections.find((s) => s.id === section)!, i, drawings: [], edited: false, oldTake: false, saved: null, takes: [], versions: [], picked: null, now: 0, wide } as never);

  /* A found shot, first in its section: credited by the rule, dissolving in by the rule; not a line of yours, so no captions box. */
  const found = page("s1", 0);
  assert.match(found, /On top, and in and out[\s\S]*Defaults come from Rules; change any of them here, for this shot\./);
  assert.match(found, /<input type="checkbox" name="credit" value="1" checked[^>]*><input type="hidden" name="credit_was" value="1">\s*<span[^>]*>Credit line<\/span><span[^>]*>from a rule — every found shot is credited<\/span>/);
  assert.match(found, /name="tin" value="dissolve" checked/);
  assert.match(found, /<input type="hidden" name="tin_was" value="dissolve">/);
  assert.doesNotMatch(found, /name="captions"/);
  assert.match(page("s1", 0, { ...WIDE_DEFAULT, credits: false }), /name="credit" value="1" style[^>]*><input type="hidden" name="credit_was" value="0">\s*<span[^>]*>Credit line<\/span><span[^>]*>the rule is off</);

  /* A line of yours inside a section: no credit to choose, captions as the rule has them, cutting in. */
  const line = page("s3", 1);
  assert.match(line, />Credit line<\/span><span[^>]*>only on found shots</);
  assert.doesNotMatch(line, /name="credit"/);
  assert.match(line, /name="captions" value="1" style[^>]*><input type="hidden" name="captions_was" value="0">\s*<span[^>]*>Captions<\/span><span[^>]*>the spoken words, as they’re said</);
  assert.match(page("s3", 1, { ...WIDE_DEFAULT, captions: true }), /name="captions" value="1" checked[^>]*><input type="hidden" name="captions_was" value="1">\s*<span[^>]*>Captions<\/span><span[^>]*>from a rule — every spoken line</);
  assert.match(line, /name="tin" value="cut" checked/);

  /* Once the shot has chosen, the page says it is the shot's own. */
  const rules = [K1, own(10, "s1", 0, { credit: false, tin: "cut" })];
  const chosen = page("s1", 0, WIDE_DEFAULT, filmFrom(applyShotRules(plan, rules), { rules, finds: [FIND] }));
  assert.match(chosen, /name="credit" value="1" style[^>]*><input type="hidden" name="credit_was" value="0">\s*<span[^>]*>Credit line<\/span><span[^>]*>this shot’s own choice</);
  assert.match(chosen, /name="tin" value="cut" checked[\s\S]*name="tin_was" value="cut">\s*<span[^>]*>this shot’s own choice</);
  /* Saved with the rest of the shot; and with no rules to show, not drawn at all. */
  assert.ok(found.indexOf('id="on-top"') < found.indexOf(">Save changes<"));
  assert.doesNotMatch(renderShot({ projectId: "p1", film, section: film.sections[0], i: 0, drawings: [], edited: false, oldTake: false, saved: null, takes: [], versions: [], picked: null, now: 0 } as never), /id="on-top"/);
});

test("the route: a box not ticked isn't posted, so each choice comes with what the page showed", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const r = index.slice(index.indexOf('app.post("/p/:id/film/shot"'), index.indexOf('app.post("/p/:id/film/shot"') + 3200);
  assert.match(r, /const ticked = \(k: string\) => \(text\(`\$\{k\}_was`\) === undefined \? undefined : \{ to: text\(k\) === "1", was: text\(`\$\{k\}_was`\) === "1" \}\);/);
  assert.match(r, /own: \{ credit: ticked\("credit"\), captions: ticked\("captions"\), tin, music \},/);
  assert.match(index, /oldTake, saved, reworded, rampAsk: c\.req\.query\("ramp"\) === "no", commons: await commons, stock: [^\n]+ stockWhy: c\.req\.query\("stockwhy"\) \?\? null, claim, wide: now\.wide,/);
});
