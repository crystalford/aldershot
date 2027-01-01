/**
 * A SHOT'S LENGTH, SET BY HAND — the canvas's Length on the shot panel
 * (design/canvas/Studio.dc.html, `setDur`: a second at a time, 2 to 120).
 *
 * Acceptance in the person's terms: open a shot, say how long it is, and the
 * film is that much longer or shorter; record the line afterwards and the
 * shot follows your voice again; put the shot back and it is as planned.
 * Underneath: the length is a shot rule (never a write over the plan), the
 * last word on a shot holds — between a length, new words and a take — and
 * only a change from what the page showed is written.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MAX_SHOT_S, MIN_BLOCK_S, WORDS_PER_S, applyShotRules, computeFilm, parseSectionRule, PlanShapeError, shotEditTimes, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, getPlannedFilm, openSampleFilm, sampleFilmPlan, shotBack } from "../src/film-store.ts";
import { fitSecs, takeRules, type FilmTake } from "../src/film-takes.ts";
import { lengthNote, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const plan = sampleFilmPlan();
/* s3:1 is a line of yours, between two other shots. */
const LINE = { section: "s3", i: 1 };
const blockOf = (p: typeof plan, section = "s3", i = 1) => p.sections.find((s) => s.id === section)!.blocks[i];
const planned = blockOf(plan);
const rule = (at: number, body: Partial<SectionRule>, on = true): SectionRule => ({ id: `r${at}`, on, kind: "shot", section: "s3", block: 1, at, ...body });
const take = (over: Partial<FilmTake>): FilmTake => ({ id: "t", ref: LINE, r2Key: "k", durMs: null, at: 1, verdict: "matches", reason: null, measuredMs: 4200, ...over });
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};

test("the shot this test uses is a line of yours with room after its words", () => {
  assert.equal(planned.sound.mode, "vo");
  assert.ok(planned.dur >= 6 && planned.dur <= 100, `planned ${planned.dur}s`);
});

test("a length is a shot rule of its own: whole seconds, the canvas's 2 to 120, and nothing else", () => {
  assert.match(studio, /const setDur = v => this\.edSet\(key, \{ dur: Math\.max\(2, Math\.min\(120, v\)\) \}\)/);
  assert.deepEqual([MIN_BLOCK_S, MAX_SHOT_S], [2, 120]);
  assert.equal(parseSectionRule({ kind: "shot", section: "s3", block: 1, secs: 14 }, "r", true, 3).secs, 14);
  /* A script can ask for one second: a card that flashes up. A film with one in it could be made, and then not read. */
  assert.equal(parseSectionRule({ kind: "shot", section: "s3", block: 1, secs: 1 }, "r", true, 3).secs, 1);
  for (const secs of [0, 121, 4.5, "4", -3, null]) {
    assert.throws(() => parseSectionRule({ kind: "shot", section: "s3", block: 1, secs }, "r", true, 3), PlanShapeError, String(secs));
  }
});

test("the plan as it stands: the shot is as long as you said, and the film is that much longer", () => {
  const want = planned.dur + 5;
  const p = applyShotRules(plan, [rule(10, { secs: want })]);
  assert.equal(blockOf(p).dur, want);
  assert.equal(computeFilm(p).totalS - computeFilm(plan).totalS, 5);
  /* Nothing else about the shot moved, and the stored plan is not written over. */
  assert.deepEqual({ ...blockOf(p), dur: planned.dur }, planned);
  assert.equal(blockOf(plan).dur, planned.dur);
  /* Off, it is as planned. */
  assert.deepEqual(applyShotRules(plan, [rule(10, { secs: want }, false)]), plan);
});

test("the last word holds: new words after a length size the shot again, keeping the room the length left; a length after new words is the length", () => {
  const words = (t: string) => Math.round(t.split(/\s+/).filter(Boolean).length / WORDS_PER_S);
  const line = "Six short words for this shot.";
  const set = planned.dur + 10;
  const room = set - words(planned.sound.text);
  /* Length, then words. */
  const a = applyShotRules(plan, [rule(10, { secs: set }), rule(20, { line })]);
  assert.equal(blockOf(a).dur, Math.max(MIN_BLOCK_S, words(line) + room));
  /* Words, then length — and both in one rule, where the length is said last. */
  assert.equal(blockOf(applyShotRules(plan, [rule(10, { line }), rule(20, { secs: 31 })])).dur, 31);
  assert.equal(blockOf(applyShotRules(plan, [rule(10, { line, secs: 31 })])).dur, 31);
  /* By time, whatever order they are stored in. */
  assert.equal(blockOf(applyShotRules(plan, [rule(20, { secs: 31 }), rule(10, { secs: 9 })])).dur, 31);
  assert.deepEqual([...shotEditTimes([rule(10, { secs: 9 }), rule(20, { secs: 31 }), rule(30, { secs: 40 }, false)]).length], [["s3:1", 20]]);
});

test("your voice and your hand: a length set after the take holds; a take recorded after the length fits the shot again", () => {
  const read = 4.2;
  /* No length: the take fits the planned shot (the canvas's fitDur). */
  const fitted = fitSecs(planned.dur, read, planned.sound.text);
  assert.equal(blockOf(filmFrom(plan, { takes: [take({ at: 100 })] }) as never).dur, fitted);
  assert.notEqual(fitted, 33, "or this test would prove nothing");

  /* Recorded at 100, length set at 200: the shot is 33 seconds, and the line is still recorded. */
  const rules = [rule(200, { secs: 33 })];
  const p = applyShotRules(plan, rules);
  const held = blockOf(filmFrom(p, { rules, takes: [take({ at: 100 })] }) as never);
  assert.equal(held.dur, 33);
  assert.equal(held.sound.status, "rec");
  const [r] = takeRules([take({ at: 100 })], p, shotEditTimes(rules).length);
  assert.deepEqual([r.sound, r.secs], ["rec", undefined]);

  /* Length set at 200, recorded again at 300: it follows the voice, with the room 33 seconds left. */
  const again = blockOf(filmFrom(p, { rules, takes: [take({ at: 100 }), take({ id: "t2", at: 300 })] }) as never);
  assert.equal(again.dur, fitSecs(33, read, planned.sound.text));
  assert.notEqual(again.dur, 33);
  /* The length switched off: the first take fits the planned shot again. */
  const off = [rule(200, { secs: 33 }, false)];
  assert.equal(blockOf(filmFrom(applyShotRules(plan, off), { rules: off, takes: [take({ at: 100 })] }) as never).dur, fitted);
});

test("ACCEPTANCE: only a change from what the page showed is written; it is kept to 2–120; put back, the shot is as planned", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const count = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n;
  let p = (await getFilmPlan(db, id))!;
  const was = blockOf(p).dur;
  const same = { kind: "sketch", what: blockOf(p).picture.what, line: blockOf(p).sound.text };

  /* The form always posts the length. Untouched, or with nothing to compare it to, nothing is written. */
  assert.equal(await editShot(db, id, p, LINE, { ...same, kind: undefined, secs: was, secsWas: was }), 0);
  assert.equal(await editShot(db, id, p, LINE, { ...same, kind: undefined, secs: was + 4 }), 0, "no secs_was: the page didn't say what it showed");
  /* The page showed a shot fitted to a take (9s) while the plan says more: saving it untouched must not pin 9. */
  assert.equal(await editShot(db, id, p, LINE, { ...same, kind: undefined, secs: 9, secsWas: 9 }), 0);
  assert.equal(count(), 0);

  assert.equal(await editShot(db, id, p, LINE, { secs: was + 4, secsWas: was }, 1000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(blockOf(p).dur, was + 4);
  const rules = await getFilmRules(db, id, p.acts.length);
  assert.deepEqual([rules[0].kind, rules[0].secs], ["shot", was + 4]);
  assert.match(rules[0].text!, new RegExp(`^“.+”, shot 2: ${was + 4} seconds long\\.$`));
  assert.deepEqual(await getPlannedFilm(db, id), plan, "the stored plan is untouched");
  assert.equal((await filmNow(db, id, p)).film.sections.flatMap((s) => s.blocks).reduce((n, b) => n + b.dur, 0), computeFilm(plan).totalS + 4);

  /* Out of range is kept in range, as the canvas does. */
  assert.equal(await editShot(db, id, p, LINE, { secs: 500, secsWas: was + 4 }, 2000), 1);
  assert.equal(blockOf((await getFilmPlan(db, id))!).dur, 120);
  assert.equal(await editShot(db, id, (await getFilmPlan(db, id))!, LINE, { secs: 0, secsWas: 120 }, 3000), 1);
  assert.equal(blockOf((await getFilmPlan(db, id))!).dur, 2);

  /* New words and a length in one press: two rules, and the length holds. */
  p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, LINE, { line: "Entirely new words for the line.", secs: 17, secsWas: 2 }, 4000), 2);
  assert.equal(blockOf((await getFilmPlan(db, id))!).dur, 17);

  /* As planned: every one of them off, none deleted. */
  assert.equal(await shotBack(db, id, LINE, "all", p.acts.length), 5);
  assert.deepEqual(await getFilmPlan(db, id), plan);
  assert.equal(count(), 5);
});

test("the page: Length, in seconds, with what the page showed beside it and the canvas's note on the film", () => {
  const film = computeFilm(plan);
  const section = film.sections.find((s) => s.id === "s3")!;
  const html = renderShot({ projectId: "p1", film, section, i: 1, drawings: [], edited: false, oldTake: false, saved: null, takes: [], versions: [], picked: null, now: 0 } as never);
  const b = section.blocks[1];
  assert.match(html, new RegExp(`<label for="shot-secs"[^>]*>Length</label>\\s*<input id="shot-secs" name="secs" type="number" inputmode="numeric" min="2" max="120" step="1" value="${b.dur}"`));
  assert.match(html, new RegExp(`<input type="hidden" name="secs_was" value="${b.dur}">`));
  assert.ok(html.indexOf('name="secs"') < html.indexOf(">Save changes<"), "saved with the rest of the shot");
  assert.ok(html.includes(lengthNote(film)));
  /* The note is the canvas's sentence. */
  assert.match(studio, /lenNote: "The film is " \+ fmt\(total\) \+ \(total !== TARGET \? \(total > TARGET \? ", " \+ fmt\(total - TARGET\) \+ " over the 20:00 you asked for" : ", " \+ fmt\(TARGET - total\) \+ " under 20:00"\) : ""\) \+ "\."/);
  assert.equal(lengthNote({ totalS: 1214, overS: 14 }), "The video is 20:14, 0:14 over the 20:00 you asked for.");
  assert.equal(lengthNote({ totalS: 1170, overS: -30 }), "The video is 19:30, 0:30 under 20:00.");
  assert.equal(lengthNote({ totalS: 1200, overS: 0 }), "The video is 20:00.");
});

test("the route reads whole seconds only, and what the page showed", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const r = index.slice(index.indexOf('app.post("/p/:id/film/shot"'), index.indexOf('app.post("/p/:id/film/shot/back"') > 0 ? index.indexOf('app.post("/p/:id/film/shot/back"') : undefined);
  assert.match(r, /const whole = \(k: string\) => \(\/\^\\d\{1,3\}\$\/\.test\(text\(k\) \?\? ""\) \? Number\(text\(k\)\) : undefined\);/);
  assert.match(r, /secs: whole\("secs"\), secsWas: whole\("secs_was"\),/);
});
