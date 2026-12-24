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
import { addFilmTake, boothLine, filmTakes, lineKey, linesOf, nextUnrecorded, readLine, takeRules, takesOf } from "../src/film-takes.ts";
import { boothWords, COUNT_IN, renderBooth } from "../src/ui/pages/booth.ts";
import { readFileSync } from "node:fs";
import { WORDS_PER_S } from "../src/film-plan.ts";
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

test("the booth opens on the line asked for, else the first not recorded; junk isn't a line", () => {
  const f = computeFilm(sampleFilmPlan());
  const first = linesOf(f).find((l) => l.block.sound.status !== "rec")!.ref;
  assert.deepEqual(boothLine(f, null), first);
  const last = linesOf(f)[linesOf(f).length - 1].ref;
  assert.notDeepEqual(last, first);
  assert.deepEqual(boothLine(f, readLine(f, lineKey(last))), last);
  assert.equal(readLine(f, "s1:1"), null, "a silence is not a line");
  assert.equal(readLine(f, "s2:99"), null);
  assert.equal(readLine(f, "<b>"), null);
});

test("after a take, the next line not recorded — forward first, then from the top", () => {
  const plan = sampleFilmPlan();
  const lines = linesOf(computeFilm(plan));
  const open = lines.filter((l) => l.block.sound.status !== "rec");
  const rules = open.slice(1).map((l, k) => ({ id: k, on: true, kind: "sound" as const, section: l.ref.section, block: l.ref.i, sound: "rec" as const }));
  const f = computeFilm(plan, rules);
  const last = lines[lines.length - 1].ref;
  /* Everything but the first open line is recorded: from the end, it wraps to that one. */
  assert.deepEqual(nextUnrecorded(f, last), open[0].ref);
  /* And from that line itself, nothing is left. */
  assert.equal(nextUnrecorded(f, open[0].ref), null);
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
  assert.deepEqual(takesOf(now.takes, line).map((t) => t.r2Key), ["u/u1/films/b.webm", "u/u1/films/a.webm"], "both kept, newest first");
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

test("the booth page: the line large, its neighbours, the count, and the recorder pointed at this line", () => {
  const f = computeFilm(sampleFilmPlan());
  const line = boothLine(f, null)!;
  const l = linesOf(f).find((x) => lineKey(x.ref) === lineKey(line))!;
  const html = renderBooth({ projectId: "p1", film: f, line, takes: [], plan: sampleFilmPlan() });
  assert.match(html, /Recording the script/);
  const lines = linesOf(f);
  const rec = lines.filter((x) => x.block.sound.status === "rec").length;
  assert.match(html, new RegExp(`>${rec} of ${lines.length} lines · `));
  /* The line is on the page a word at a time, and reads as the line. */
  assert.ok(html.includes(`<div class="booth-line"`) && html.includes(boothWords(l.block.sound.text)));
  assert.match(html, new RegExp(`class="blk-rec film-rec" data-count-in="${COUNT_IN}" data-wps="${WORDS_PER_S}" data-record-to="/api/films/p1/takes\\?line=${line.section}%3A${line.i}"`));
  assert.match(html, /class="blk-record"[^>]*>Record it</);
  assert.match(html, /class="rec-stop"/);
  assert.match(html, /class="rec-cancel"/);
  assert.match(html, new RegExp(`shot ${l.block.dur}s`));
  /* One way to every line from the bar. */
  assert.equal((html.match(/\/film\/booth\?line=/g) ?? []).length >= lines.length, true);
  assert.doesNotMatch(html, /<audio/, "nothing recorded, nothing to play");

  const withTake = renderBooth({ projectId: "p1", plan: sampleFilmPlan(), film: f, line, takes: [{ id: "t1", ref: line, r2Key: "u/u1/films/x.webm", durMs: 3000, at: 1, verdict: null, reason: null, measuredMs: null }] });
  assert.match(withTake, /<audio controls preload="none" src="\/media\/u\/u1\/films\/x\.webm"/);
});

test("a film with no lines of yours says so instead of drawing an empty booth", () => {
  const plan = {
    claim: "c", targetS: 60, acts: ["One"],
    sections: [{ id: "a", act: 0, title: "Quiet", question: { kind: "raises" as const, text: "q" },
      blocks: [{ dur: 10, picture: { kind: "card" as const, what: "x", status: "have" as const }, sound: { mode: "silence" as const, text: "", status: "" as const } }] }],
  };
  const f = computeFilm(plan);
  assert.equal(boothLine(f, null), null);
  assert.match(renderBooth({ projectId: "p1", film: f, line: null, takes: [], plan }), /Nothing in this film is in your voice\./);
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

test("the count-in and the words: three beats before the take, the line a word at a time, lit at the pace the film plans with", () => {
  assert.equal(COUNT_IN, 3);
  /* The words: one span each, the line's own words in order, escaped, a space between. */
  const html = boothWords("  Eleven days,  in <one> kitchen & out. ");
  const words = [...html.matchAll(/<span class="booth-word" data-content style="transition:opacity \.18s">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(words, ["Eleven", "days,", "in", "&lt;one&gt;", "kitchen", "&amp;", "out."]);
  assert.equal(html.replace(/<[^>]+>/g, ""), "Eleven days, in &lt;one&gt; kitchen &amp; out.");
  assert.equal(boothWords("   "), "");
  /* The page: a place for the count, hidden until it counts. */
  const f = computeFilm(sampleFilmPlan());
  const page = renderBooth({ projectId: "p1", film: f, line: boothLine(f, null)!, takes: [], plan: sampleFilmPlan() });
  assert.match(page, /<span class="rec-count" data-content hidden aria-live="assertive"/);
  /* The recorder: the count before the take, the clock and the words from when the take starts, and a way out of the count. */
  const client = readFileSync("src/ui/client.ts", "utf8");
  const rec = client.slice(client.indexOf("async function record(button)"), client.indexOf("const COUNT_BEAT_MS = 700;") + 30);
  assert.match(rec, /const countIn = Math\.max\(0, Math\.min\(5, Number\(panel\.getAttribute\("data-count-in"\) \|\| 0\)\)\);/);
  assert.match(rec, /for \(let n = countIn; n >= 1 && !ended; n--\) \{\s*countEl\.textContent = String\(n\);\s*if \(camCount\) camCount\.firstElementChild\.textContent = String\(n\);\s*await new Promise\(\(resolve\) => setTimeout\(resolve, COUNT_BEAT_MS\)\);\s*\}/);
  assert.match(rec, /counting = false;\s*if \(ended\) return;\s*started = Date\.now\(\);\s*if \(camRec\) camRec\.hidden = false;\s*recorder\.start\(\);/);
  assert.match(rec, /if \(counting\) return;\s*const s2 = /, "the clock doesn't run during the count");
  assert.match(rec, /if \(lineWords\.length\) lightWords\(Math\.floor\(\(\(Date\.now\(\) - started\) \/ 1000\) \* wps\) \+ 1\);/);
  assert.match(rec, /const lightWords = \(n\) => \{ for \(const set of lineSets\) for \(let i = 0; i < set\.length; i\+\+\) set\[i\]\.style\.opacity = i < n \? "1" : "0\.38"; \};/);
  assert.match(rec, /ended = true;\s*if \(countEl\) \{ countEl\.hidden = true; countEl\.textContent = ""; \}[\s\S]{0,200}?for \(let i = 0; i < lineWords\.length; i\+\+\) lineWords\[i\]\.style\.opacity = "";/);
  /* A filmed take keeps the camera on for the next line; a sound take closes its microphone. */
  assert.match(rec, /if \(!filmed\) stream\.getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\);/);
  assert.match(rec, /stream = filmed \? camStream : await navigator\.mediaDevices\.getUserMedia\(\{ audio: true \}\);/);
  /* What it is sent as is what the browser made. */
  assert.match(rec, /headers: filmed \? \{ "content-type": type, "x-duration-ms": String\(ms\), "x-layout": layoutNow\(\) \} : \{ "content-type": type, "x-duration-ms": String\(ms\) \}/);
  /* Only where the panel asks: a block in the cut has no count and no words. */
  assert.match(rec, /const lineSets = wps > 0 \? \[\.\.\.document\.querySelectorAll\("\.booth-line, \.booth-prompter"\)\]\.map\(\(el\) => \[\.\.\.el\.querySelectorAll\("\.booth-word"\)\]\) : \[\];/);
  assert.match(rec, /let counting = countIn > 0;/);
  assert.ok(!rec.includes("`") && !rec.includes("${"));
});
