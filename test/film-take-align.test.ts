/**
 * A FILM'S TAKE, MEASURED — shots follow your voice.
 *
 * Acceptance: a take that reads its line fits its shot to the read, the
 * canvas's way; one that reads something else stays recorded and sizes
 * nothing; a newer take not measured yet never inherits an older one's fit;
 * and the browser's timing is never used for a length.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { computeFilm, parseSectionRule, PlanShapeError } from "../src/film-plan.ts";
import { filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { addFilmTake, boothLine, filmTakes, fitSays, fitSecs, linesOf, takeRules, type FilmTake } from "../src/film-takes.ts";
import { runFilmTake } from "../src/film-take-run.ts";
import { renderBooth } from "../src/ui/pages/booth.ts";
import type { Aligned } from "../src/align.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};
const take = (over: Partial<FilmTake> & Pick<FilmTake, "ref">): FilmTake =>
  ({ id: "t", r2Key: "k", durMs: null, at: 1, verdict: null, reason: null, measuredMs: null, ...over });
/** A clean reading: every word placed, in order, scoring well. */
const reading = (n: number, totalMs: number): Aligned[] =>
  Array.from({ length: n }, (_, i) => ({ index: i, startMs: (i * totalMs) / n, endMs: ((i + 1) * totalMs) / n, score: 0.95 }));

test("the fit is the canvas's fitDur, number for number", () => {
  /* Lifted out of the prototype and run beside ours over a grid of inputs. */
  const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
  const src = /fitDur\(base, took, line\) \{([\s\S]*?)\n\s*cleanLine/.exec(studio)![1].replace(/\}\s*$/, "");
  const WPS = 2.5;
  const canvas = new Function("base", "took", "line", "WPS", "const self = { cleanLine: (t) => String(t || '') };" + src.replace(/this\./g, "self.")) as (b: number, t: number, l: string, w: number) => number;
  const lines = ["Watch how fast a picture becomes a program.", "He said it like a throwaway. I think it's the whole story — the space age wasn't just broadcast.", "Three"];
  for (const base of [2, 6, 22, 55, 120]) for (const took of [0.4, 3.2, 9.9, 40, 130]) for (const line of lines) {
    assert.equal(fitSecs(base, took, line), canvas(base, took, line, WPS), `${base}s, ${took}s, ${line.slice(0, 20)}`);
  }
});

test("a measured take that reads its line fits its shot; the film's length follows", () => {
  const plan = sampleFilmPlan();
  const f = computeFilm(plan);
  const line = boothLine(f, null)!;
  const planned = plan.sections.find((s) => s.id === line.section)!.blocks[line.i];
  const t = take({ ref: line, verdict: "matches", measuredMs: 4200 });
  const [rule] = takeRules([t], plan);
  const want = fitSecs(planned.dur, 4.2, planned.sound.text);
  assert.equal(rule.secs, want);
  const after = computeFilm(plan, [rule]);
  const b = after.sections.find((s) => s.id === line.section)!.blocks[line.i];
  assert.equal(b.dur, want);
  assert.equal(b.sound.status, "rec");
  assert.equal(after.totalS - f.totalS, want - planned.dur);
});

test("a take of something else stays recorded and sizes nothing; nor does an unmeasured one", () => {
  const plan = sampleFilmPlan();
  const line = boothLine(computeFilm(plan), null)!;
  for (const t of [take({ ref: line, verdict: "drifted", measuredMs: 4200 }), take({ ref: line }), take({ ref: line, verdict: "matches", measuredMs: null, durMs: 9000 })]) {
    const [rule] = takeRules([t], plan);
    assert.equal(rule.sound, "rec");
    assert.equal(rule.secs, undefined, JSON.stringify(t));
  }
});

test("the newest take is the one in use: an older take's fit is never carried onto a newer recording", () => {
  const plan = sampleFilmPlan();
  const line = boothLine(computeFilm(plan), null)!;
  const old = take({ id: "a", ref: line, at: 1, verdict: "matches", measuredMs: 3000 });
  const fresh = take({ id: "b", ref: line, at: 2 });
  const rules = takeRules([old, fresh], plan);
  assert.equal(rules.length, 1);
  assert.equal(rules[0].id, "take:b");
  assert.equal(rules[0].secs, undefined);
});

test("a sound rule's length is checked like any other", () => {
  assert.equal(parseSectionRule({ kind: "sound", section: "s1", block: 2, sound: "rec", secs: 9 }, "r", true, 3).secs, 9);
  assert.throws(() => parseSectionRule({ kind: "sound", section: "s1", block: 2, sound: "rec", secs: 2.5 }, "r", true, 3), PlanShapeError);
  const plan = sampleFilmPlan();
  const line = boothLine(computeFilm(plan), null)!;
  assert.match(computeFilm(plan, [{ id: 1, on: true, kind: "sound", section: line.section, block: line.i, sound: "rec", secs: -3 }]).problems[0], /isn't whole seconds/);
});

test("ACCEPTANCE: the run measures the newest take against its line, and the film fits the shot", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const line = boothLine(computeFilm(plan), null)!;
  const planned = plan.sections.find((s) => s.id === line.section)!.blocks[line.i];
  const takeId = await addFilmTake(db, { projectId: id, ref: line, r2Key: "u/u1/films/a.webm", durMs: 99_000 }, 1000);

  let asked: string[] = [];
  const out = await runFilmTake({ DB: db } as never, "u1", takeId, async (key, words) => {
    assert.equal(key, "u/u1/films/a.webm");
    asked = words;
    return reading(words.length, 4200);
  });
  assert.equal(out.verdict, "matches");
  assert.equal(asked.join(" "), planned.sound.text.toLowerCase().replace(/[^a-z0-9'\s]/g, " ").split(/\s+/).filter(Boolean).join(" "), "aligned against the plan's own line");

  const [t] = await filmTakes(db, id);
  assert.equal(t.verdict, "matches");
  assert.equal(t.measuredMs, 4200);
  assert.equal(t.durMs, 99_000, "the browser's number is kept");
  const now = await filmNow(db, id, plan);
  const b = now.film.sections.find((s) => s.id === line.section)!.blocks[line.i];
  assert.equal(b.dur, fitSecs(planned.dur, 4.2, planned.sound.text), "fitted to the read, not to the browser's 99 seconds");
  assert.ok(raw.prepare("SELECT words FROM film_takes").get());
});

test("the run never rejects a take: one that reads another line is recorded and says why", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const line = boothLine(computeFilm(plan), null)!;
  const takeId = await addFilmTake(db, { projectId: id, ref: line, r2Key: "k", durMs: null }, 1000);
  const out = await runFilmTake({ DB: db } as never, "u1", takeId, async (_k, words) => reading(words.length, 4000).map((w) => ({ ...w, score: 0.05 })));
  assert.equal(out.verdict, "drifted");
  const now = await filmNow(db, id, plan);
  const b = now.film.sections.find((s) => s.id === line.section)!.blocks[line.i];
  assert.equal(b.sound.status, "rec");
  assert.equal(b.dur, plan.sections.find((s) => s.id === line.section)!.blocks[line.i].dur, "planned length kept");

  const html = renderBooth({ projectId: id, film: now.film, line, takes: now.takes, plan });
  assert.match(html, /What is said in it is not this line\./);
});

test("someone else's take can't be measured through this run", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const takeId = await addFilmTake(db, { projectId: id, ref: boothLine(computeFilm(plan), null)!, r2Key: "k", durMs: null }, 1000);
  await assert.rejects(runFilmTake({ DB: db } as never, "u2", takeId, async () => []), /isn't here any more/);
});

test("the booth says what a measured take did to the shot, in the canvas's words", () => {
  const plan = sampleFilmPlan();
  const f = computeFilm(plan);
  const line = linesOf(f).find((l) => l.block.sound.status !== "rec")!;
  const planned = plan.sections.find((s) => s.id === line.ref.section)!.blocks[line.ref.i];
  const tight = take({ ref: line.ref, verdict: "matches", measuredMs: 1000 });
  assert.match(fitSays(planned.dur, tight, planned.sound.text)!, /^1\.0s — the shot tightens to \d+s around it\.$/);
  const long = take({ ref: line.ref, verdict: "matches", measuredMs: (planned.dur + 30) * 1000 });
  assert.match(fitSays(planned.dur, long, planned.sound.text)!, /^\d+\.\ds — 30s longer than the shot\. The shot grows to \d+s\.$/);
  assert.equal(fitSays(planned.dur, take({ ref: line.ref }), planned.sound.text), null);

  /* The pieces are the canvas's. */
  const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
  for (const piece of [" — it fits the ", "-second shot.", "s longer than the shot.", " — the shot tightens to ", "s around it."]) assert.ok(studio.includes(piece), piece);
});
