/**
 * THE BOOTH — recording a film's lines, one at a time.
 *
 * Acceptance in the person's terms: Record the next line opens on that line;
 * keeping a take marks it recorded and moves on to the next line not yet
 * recorded; the voice total goes up; the scene's need moves on. Underneath:
 * "recorded" is derived from the takes, every take is kept, and the plan is
 * never edited.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { computeFilm, parseSectionRule, PlanShapeError } from "../src/film-plan.ts";
import { sectionNeed } from "../src/film-needs.ts";
import { addFilmRule, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { addFilmTake, filmTakes, lineKey, linesOf, readLine, takeRules } from "../src/film-takes.ts";
import { boothLine } from "./helpers/film-line.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};

test("a sound rule records one line and nothing else; a picture rule can't say it", () => {
  const plan = sampleFilmPlan();
  const f = computeFilm(plan);
  const open = linesOf(f).find((l) => l.block.sound.status !== "rec")!;
  const after = computeFilm(plan, [{ id: 1, on: true, kind: "sound", section: open.ref.section, block: open.ref.i, sound: "rec" }]);
  const line = (x: typeof f) => x.sections.find((s) => s.id === open.ref.section)!.blocks[open.ref.i];
  assert.equal(line(after).sound.status, "rec");
  assert.equal(after.voice.recordedS - f.voice.recordedS, line(f).dur);
  assert.equal(after.totalS, f.totalS, "a recorded line keeps its planned length until the take is measured");
  assert.match(computeFilm(plan, [{ id: 2, on: true, kind: "sound", section: open.ref.section, block: open.ref.i, sound: "loud" as never }]).problems[0], /something a sound can't be/);
  assert.equal(parseSectionRule({ kind: "sound", section: "s1", block: 2, sound: "rec" }, "r", true, 3).sound, "rec");
  assert.throws(() => parseSectionRule({ kind: "sound", section: "s1", block: 2, status: "approved" }, "r", true, 3), PlanShapeError);
  assert.throws(() => parseSectionRule({ kind: "sound", section: "s1", block: 2, sound: "rec", status: "approved" }, "r", true, 3), PlanShapeError, "a picture's field on a sound rule");
});

test("the lines are the narration, in film order, each knowing its place in its scene", () => {
  const f = computeFilm(sampleFilmPlan());
  const lines = linesOf(f);
  assert.ok(lines.length > 10);
  assert.ok(lines.every((l) => l.block.sound.mode === "vo"));
  const order = f.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, k: `${s.id}:${i}` }))).filter((x) => x.b.sound.mode === "vo").map((x) => x.k);
  assert.deepEqual(lines.map((l) => lineKey(l.ref)), order);
  const s2 = lines.filter((l) => l.ref.section === "s2");
  assert.deepEqual(s2.map((l) => [l.inSection, l.ofSection]), s2.map((_, k) => [k, s2.length]));
});

test("a line asked for by its place is that line, and junk isn't one", () => {
  const f = computeFilm(sampleFilmPlan());
  const last = linesOf(f)[linesOf(f).length - 1].ref;
  assert.deepEqual(readLine(f, lineKey(last)), last);
  assert.equal(readLine(f, "s1:1"), null, "a silence is not a line");
  assert.equal(readLine(f, "s2:99"), null);
  assert.equal(readLine(f, "<b>"), null);
});

test("ACCEPTANCE: a take makes its line recorded, every take is kept, and the plan is never edited", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const planBefore = JSON.stringify(plan);
  let now = await filmNow(db, id, plan);
  const line = boothLine(now.film, null)!;
  const sec = now.film.sections.find((s) => s.id === line.section)!;
  const voiceBefore = now.film.voice.recordedS;

  await addFilmTake(db, { projectId: id, ref: line, r2Key: "u/u1/films/a.webm", durMs: 4000 }, 1000);
  await addFilmTake(db, { projectId: id, ref: line, r2Key: "u/u1/films/b.webm", durMs: 4200 }, 2000);
  now = await filmNow(db, id, plan);
  const after = now.film.sections.find((s) => s.id === line.section)!;
  assert.equal(after.blocks[line.i].sound.status, "rec");
  assert.equal(now.film.voice.recordedS - voiceBefore, sec.blocks[line.i].dur);
  assert.deepEqual(now.takes.map((t) => t.r2Key), ["u/u1/films/a.webm", "u/u1/films/b.webm"], "both kept, newest last");
  assert.equal(JSON.stringify(await getFilmPlan(db, id)), planBefore);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n, 0);
  assert.equal(takeRules(await filmTakes(db, id), plan).length, 1, "one rule per line, from its newest take");
});

test("ACCEPTANCE: recording a scene's lines moves its need on", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, plan);
  /* A scene with lines still to record, its every picture kept first, so
     the lines are all it needs. */
  const s = now.film.sections.find((x) => x.blocks.some((b) => b.sound.mode === "vo" && b.sound.status !== "rec"))!;
  for (const [i] of s.blocks.entries()) await addFilmRule(db, id, { kind: "picture", section: s.id, block: i, status: "approved", text: "keep" }, plan.acts.length);
  now = await filmNow(db, id, plan);
  assert.equal(sectionNeed(now.film.sections.find((x) => x.id === s.id)!).kind, "record");
  const open = s.blocks.map((b, i) => ({ b, i })).filter((x) => x.b.sound.mode === "vo" && x.b.sound.status !== "rec");
  for (const [k, x] of open.entries()) await addFilmTake(db, { projectId: id, ref: { section: s.id, i: x.i }, r2Key: `k${k}`, durMs: null }, 1000 + k);
  now = await filmNow(db, id, plan);
  assert.notEqual(sectionNeed(now.film.sections.find((x) => x.id === s.id)!).kind, "record");
});

test("the film page counts a take: the voice line and the scene both move", () => {
  const plan = sampleFilmPlan();
  const f = computeFilm(plan);
  const line = boothLine(f, null)!;
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [], takes: [{ id: "t", ref: line, r2Key: "k", durMs: null, at: 1, verdict: null, reason: null, measuredMs: null }] });
  /* The line's own row is a recorded line now, with nothing on it to record; without the take it is one to record. */
  const row = (page: string) => page.split(`data-shot="${line.section}:${line.i}"`)[1].split('class="film-shot')[0];
  assert.ok(/^[^>]*data-kind="recorded"/.test(row(html)) && !row(html).includes("data-record"), "the line moved");
  const before = renderFilm({ projectId: "p1", title: "t", plan, rules: [] });
  assert.ok(/^[^>]*data-kind="line"/.test(row(before)) && row(before).includes("data-record"));
  /* And where the film stands counts it: one more of its lines is recorded. */
  const lit = (page: string) => (page.split('id="stands"')[1].split("</section>")[0].match(/background:#5EC98F/g) ?? []).length + Number(/width:(\d+)px;background:#5EC98F/.exec(page)?.[1] ?? 0);
  assert.ok(lit(html) > lit(before), "the count moved");
});
