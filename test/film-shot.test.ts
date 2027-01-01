/**
 * ONE SHOT, EDITED.
 *
 * Acceptance in the person's terms: open any shot, say what its picture is
 * and who makes it, rewrite your line — and the film, the booth and the crew
 * all see the shot as it now is; anything made for the shot as it was (a
 * drawing, a find, a keep, a take of the old words) no longer counts; and
 * "Put it back as planned" puts all of it back. Underneath: an edit is a
 * rule, never a write over the plan (invariants 1 and 6), and only what
 * changed is written.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { applyShotRules, computeFilm, parseSectionRule, PlanShapeError, shotEditTimes, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmFrom, filmNow, getFilmPlan, getFilmRules, getPlannedFilm, openSampleFilm, sampleFilmPlan, shotBack, SHOT_KINDS, stillTrue } from "../src/film-store.ts";
import type { Find } from "../src/film-crew.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import type { FilmTake } from "../src/film-takes.ts";
import { planFill } from "../src/film-needs.ts";
import { renderShot, WAY_TEXT, wayNow, wayOf } from "../src/ui/pages/film-shot.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const plan = sampleFilmPlan();
const shotRule = (at: number, section: string, block: number, body: Partial<SectionRule>, on = true): SectionRule => ({ id: `r${at}`, on, kind: "shot", section, block, at, ...body });
const blockOf = (p: typeof plan, section: string, i: number) => p.sections.find((s) => s.id === section)!.blocks[i];
/* s1:0 is something real Scout found, with no words of yours; s3:1 is a line of yours, between two other shots. */
const REAL = { section: "s1", i: 0 }, LINE = { section: "s3", i: 1 };
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};

test("the sample's shots are what this test takes them for", () => {
  assert.equal(blockOf(plan, "s1", 0).picture.kind, "found");
  assert.notEqual(blockOf(plan, "s1", 0).sound.mode, "vo");
  assert.equal(blockOf(plan, "s3", 1).sound.mode, "vo");
  assert.equal(blockOf(plan, "s3", 1).picture.status, "have", "a drawing Sketch has made");
  assert.equal(plan.sections.find((x) => x.id === "s3")!.blocks.length, 3, "with a shot on either side");
});

test("a shot rule is closed like the rest: it changes a picture or a line, and says which", () => {
  const ok = parseSectionRule({ kind: "shot", section: "s1", block: 0, picture: { kind: "card", what: " Our World, 1967 " }, line: " New words. " }, "r1", true, 3);
  assert.deepEqual([ok.picture, ok.line], [{ kind: "card", what: "Our World, 1967" }, "New words."]);
  for (const bad of [
    { kind: "shot", section: "s1", block: 0 },
    { kind: "shot", section: "s1", block: 0, picture: { kind: "card", what: "  " } },
    { kind: "shot", section: "s1", block: 0, picture: { kind: "painting", what: "x" } },
    { kind: "shot", section: "s1", block: 0, picture: { kind: "card", what: "x", status: "have" } },
    { kind: "shot", section: "s1", block: 0, line: "" },
    { kind: "shot", section: "s1", block: 0, line: "x", after: "s2" },
    { kind: "shot", section: "s1", line: "x" },
  ]) assert.throws(() => parseSectionRule(bad, "r", true, 3), PlanShapeError, JSON.stringify(bad));
});

test("the plan as it stands: a new picture is not made yet, new words are not recorded and take as long as they take to say", () => {
  const was = blockOf(plan, "s1", 0);
  const to = (kind: string, what = "A rocket") => blockOf(applyShotRules(plan, [shotRule(5, "s1", 0, { picture: { kind: kind as never, what } })]), "s1", 0).picture;
  assert.deepEqual(to("sketch"), { kind: "sketch", what: "A rocket", status: "have" }, "a drawing waits for Sketch (a drawn shot with no drawing is a ghost)");
  assert.deepEqual(to("card"), { kind: "card", what: "A rocket", status: "have" });
  assert.deepEqual(to("wanted"), { kind: "wanted", what: "A rocket", status: "wanted" }, "something real waits for Scout");
  assert.deepEqual(to("found"), { kind: "wanted", what: "A rocket", status: "wanted" }, "and is wanted until he finds it, whichever word asked");
  assert.deepEqual(to("you"), { kind: "you", what: "A rocket", status: "wanted" }, "a shot of you waits for you");
  assert.deepEqual(to("hold"), { kind: "hold", what: "A rocket", status: "have" }, "a held frame is nothing to make");
  /* The sound and the length are untouched by a picture edit. */
  const after = blockOf(applyShotRules(plan, [shotRule(5, "s1", 0, { picture: { kind: "sketch", what: "A rocket" } })]), "s1", 0);
  assert.deepEqual([after.sound, after.dur], [was.sound, was.dur]);

  /* A line: 20 words is 8s, plus the room the shot had after its old words. */
  const old = blockOf(plan, "s3", 1);
  const room = Math.max(0, old.dur - Math.round(old.sound.text.split(/\s+/).length / 2.5));
  const words = Array.from({ length: 70 }, (_, i) => `w${i}`).join(" ");
  const said = blockOf(applyShotRules(plan, [shotRule(5, "s3", 1, { line: words })]), "s3", 1);
  assert.deepEqual(said.sound, { mode: "vo", text: words, status: "draft" });
  assert.equal(said.dur, 28 + room);
  assert.notEqual(said.dur, old.dur, "the shot is as long as the new words");
  assert.deepEqual(said.picture, old.picture);
  /* One word still holds for the shortest a shot can be. */
  assert.ok(blockOf(applyShotRules(plan, [shotRule(5, "s3", 1, { line: "No." })]), "s3", 1).dur >= 2);
  /* Someone else's words are theirs: a line rule on them changes nothing. */
  const sync = plan.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "sync")!;
  assert.deepEqual(blockOf(applyShotRules(plan, [shotRule(5, sync.s.id, sync.i, { line: "Mine now." })]), sync.s.id, sync.i).sound, sync.b.sound);
});

test("the last word on a shot holds; a rule switched off, or for a shot the film doesn't have, changes nothing; the plan is never written over", () => {
  const before = JSON.stringify(plan);
  const rules = [
    shotRule(9, "s1", 0, { picture: { kind: "card", what: "Later" } }),
    shotRule(5, "s1", 0, { picture: { kind: "sketch", what: "Earlier" } }),
    shotRule(12, "s1", 0, { picture: { kind: "you", what: "Off" } }, false),
    shotRule(13, "s1", 99, { picture: { kind: "you", what: "No such shot" } }),
    shotRule(14, "nope", 0, { line: "No such scene" }),
  ];
  assert.equal(blockOf(applyShotRules(plan, rules), "s1", 0).picture.what, "Later");
  assert.equal(JSON.stringify(plan), before);
  assert.equal(applyShotRules(plan, [shotRule(1, "s1", 0, { line: "x" }, false)]), plan, "nothing on: the same plan");
  /* computeFilm leaves a shot rule alone — it is applied to the plan, once — and says nothing about it. */
  const film = computeFilm(plan, rules);
  assert.deepEqual(film.problems, []);
  assert.equal(film.sections.find((s) => s.id === "s1")!.blocks[0].picture.what, blockOf(plan, "s1", 0).picture.what);
  assert.deepEqual([...shotEditTimes(rules).picture], [["s1:0", 9], ["s1:99", 13]]);
});

test("what was made for the shot as it was no longer counts — and comes back when the edit is switched off", () => {
  const find: Find = { ref: REAL, ledgerId: "l1", at: 10, url: "https://www.youtube.com/watch?v=a", title: "T", channel: "C", quote: "q", startS: 3 };
  const keep: SectionRule = { id: "k1", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 20 };
  const take = (id: string, at: number): FilmTake => ({ id, ref: LINE, r2Key: `u/${id}.webm`, durMs: 1000, at, verdict: null, reason: null, measuredMs: null });
  const drawing = (id: string, at: number): FilmDrawing => ({ id, ref: REAL, state: "done", drawing: { design: "quote", words: { text: "x", who: "" } }, why: null, at });
  const edits = [shotRule(30, "s1", 0, { picture: { kind: "sketch", what: "A rocket diagram" } }), shotRule(30, "s3", 1, { line: "New words for this line." })];
  const parts = { rules: [keep, ...edits], finds: [find], takes: [take("t1", 25)], drawings: [] as FilmDrawing[] };

  /* Before the edits: found and kept; recorded. */
  const was = filmFrom(plan, { ...parts, rules: [keep] });
  assert.equal(was.sections[0].blocks[0].picture.status, "approved");
  assert.equal(was.sections[2].blocks[1].sound.status, "rec");

  /* After: the plan as it stands, and nothing from before. */
  const edited = applyShotRules(plan, edits);
  const now = filmFrom(edited, parts);
  assert.deepEqual(now.sections[0].blocks[0].picture, { kind: "sketch", what: "A rocket diagram", status: "ghost" }, "a drawing nobody has drawn — the old find and its keep are for another picture");
  assert.deepEqual([now.sections[2].blocks[1].sound.text, now.sections[2].blocks[1].sound.status], ["New words for this line.", "draft"], "the take is of the old words");
  const still = stillTrue(parts);
  assert.deepEqual([still.finds, still.takes, still.rules.some((r) => r.id === "k1")], [[], [], false]);
  assert.ok(planFill(now, null, new Set()).draw.some((r) => r.section === "s1" && r.i === 0) || planFill(now, null, new Set()).moods.some((r) => r.section === "s1" && r.i === 0), "Fill would send Sketch for it");

  /* Made since the edit: counts. */
  const since = filmFrom(edited, { ...parts, drawings: [drawing("d2", 40)], takes: [take("t1", 25), take("t2", 41)] });
  assert.equal(since.sections[0].blocks[0].picture.status, "drafted");
  assert.equal(since.sections[2].blocks[1].sound.status, "rec");
  assert.deepEqual(stillTrue({ ...parts, drawings: [drawing("d1", 29), drawing("d2", 40)] }).drawings.map((d) => d.id), ["d2"], "a drawing of the old description doesn't");

  /* Switched off: as planned, with everything that was made for it. */
  const off = edits.map((r) => ({ ...r, on: false }));
  const back = filmFrom(applyShotRules(plan, off), { ...parts, rules: [keep, ...off] });
  assert.equal(back.sections[0].blocks[0].picture.status, "approved");
  assert.equal(back.sections[2].blocks[1].sound.status, "rec");
});

test("ACCEPTANCE: edited, the film reads the shot as it now is; only what changed is written; put back, it is as planned", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const count = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n;
  let p = (await getFilmPlan(db, id))!;

  /* Nothing changed: nothing written. A kind that isn't offered, or no description: nothing either. */
  const same = blockOf(p, "s1", 0);
  assert.equal(await editShot(db, id, p, REAL, { kind: "wanted", what: same.picture.what, line: "ignored: not your line" }), 0, "found and wanted are the same way; someone else's words aren't rewritten");
  assert.equal(await editShot(db, id, p, REAL, { kind: "painting", what: "x" }), 0);
  assert.equal(await editShot(db, id, p, REAL, { kind: "sketch", what: "   " }), 0);
  assert.equal(await editShot(db, id, p, { section: "nope", i: 0 }, { kind: "sketch", what: "x" }), 0);
  assert.equal(count(), 0);

  /* The picture and the line of one shot: two rules, so each can be put back on its own. */
  assert.equal(await editShot(db, id, p, LINE, { kind: "card", what: "1967", line: "  New   words\nfor this line. " }, 1000), 2);
  p = (await getFilmPlan(db, id))!;
  assert.deepEqual(blockOf(p, "s3", 1).picture, { kind: "card", what: "1967", status: "have" });
  assert.equal(blockOf(p, "s3", 1).sound.text, "New words for this line.");
  const rules = await getFilmRules(db, id, p.acts.length);
  assert.deepEqual(rules.map((r) => [r.kind, r.on, !!r.picture, !!r.line]), [["shot", true, true, false], ["shot", true, false, true]]);
  assert.match(rules[0].text!, /^“.+”, shot 2: the picture is now “1967”\.$/);
  /* The stored plan is untouched. */
  assert.deepEqual(await getPlannedFilm(db, id), plan);
  /* The film, from storage, has it — and the page for the film draws it. */
  const now = await filmNow(db, id, p);
  assert.equal(now.film.sections[2].blocks[1].sound.text, "New words for this line.");
  assert.ok(renderFilm({ projectId: id, title: "t", plan: p, rules: now.rules }).includes("New words for this line."));

  /* Saved again unchanged: nothing more is written. */
  assert.equal(await editShot(db, id, p, LINE, { kind: "card", what: "1967", line: "New words for this line." }), 0);

  /* The old words back: the picture stays changed. Nothing is deleted. */
  assert.equal(await shotBack(db, id, LINE, "line", p.acts.length), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(blockOf(p, "s3", 1).sound.text, blockOf(plan, "s3", 1).sound.text);
  assert.equal(blockOf(p, "s3", 1).picture.kind, "card");
  /* Another shot in the same scene, edited: putting this one back leaves it alone. */
  assert.equal(await editShot(db, id, p, { section: "s3", i: 0 }, { kind: "card", what: "Another shot" }, 2000), 1);
  /* As planned. */
  assert.equal(await shotBack(db, id, LINE, "all", p.acts.length), 1);
  assert.equal(blockOf((await getFilmPlan(db, id))!, "s3", 0).picture.what, "Another shot");
  assert.equal(await shotBack(db, id, { section: "s3", i: 0 }, "all", p.acts.length), 1);
  assert.deepEqual(await getFilmPlan(db, id), plan);
  assert.equal(count(), 3, "switched off, not deleted");
  assert.equal(await shotBack(db, id, LINE, "all", p.acts.length), 0, "already as planned");
});

test("the page: what the picture is now, the five ways, your line in a box — and someone else's words not in one", () => {
  const film = filmFrom(plan, {});
  const s1 = film.sections[2];
  const html = renderShot({ projectId: "p1", film, section: s1, i: 1, drawings: [], edited: false, oldTake: false });
  assert.match(html, /<form method="post" action="\/p\/p1\/film\/shot"/);
  assert.ok(html.includes('name="at" value="s3:1"'));
  for (const k of SHOT_KINDS) {
    assert.ok(html.includes(WAY_TEXT[k].name) && html.includes(WAY_TEXT[k].line), k);
    assert.equal(new RegExp(`value="${k}" checked`).test(html), k === wayOf(s1.blocks[1].picture.kind), `${k} is checked only if it is the shot's way`);
  }
  assert.ok(html.includes(wayNow(s1.blocks[1])));
  assert.match(html, /<textarea data-content id="shot-line" name="line"[^>]*>[^<]+<\/textarea>/);
  assert.doesNotMatch(html, /Put it back as planned|You recorded the old words/);
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=s3%3A0"[^>]*>Previous shot/);
  assert.match(html, /href="\/p\/p1\/film\/shot\?at=s3%3A2"[^>]*>Next shot/);
  assert.match(html, /href="\/p\/p1\/film\?scene=s3"/, "back to the video, on its scene");
  assert.doesNotMatch(renderShot({ projectId: "p1", film, section: film.sections[0], i: 0, drawings: [], edited: false, oldTake: false }), /Previous shot/, "the video's first shot");

  /* Edited, with a take of the old words: both ways out, each a button on the same form. */
  const ed = renderShot({ projectId: "p1", film, section: s1, i: 1, drawings: [], edited: true, oldTake: true, saved: 2 });
  assert.match(ed, /formaction="\/p\/p1\/film\/shot\/back" name="which" value="all"[^>]*>Put it back as planned</);
  assert.match(ed, /formaction="\/p\/p1\/film\/shot\/back" name="which" value="line"[^>]*>Put the old words back</);
  assert.match(ed, /href="\/p\/p1\/film\/booth\?line=s3%3A1"[^>]*>Record it again</);
  assert.ok(ed.includes("Changed. They’re rules now"));

  /* Someone else's words: shown, and no box. */
  const sync = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "sync")!;
  const quoted = renderShot({ projectId: "p1", film, section: sync.s, i: sync.i, drawings: [], edited: false, oldTake: false });
  assert.doesNotMatch(quoted, /<textarea(?![^>]*id="shot-note")/, "the note is mine; their words are not mine to change");
  assert.ok(quoted.includes("In their words"));

  /* What the plan says can't break out of the page. */
  const evil = applyShotRules(plan, [shotRule(1, "s3", 1, { picture: { kind: "card", what: '"><script>x</script>' }, line: "</textarea><script>y</script>" })]);
  const ef = filmFrom(evil, {});
  const eh = renderShot({ projectId: "p1", film: ef, section: ef.sections[2], i: 1, drawings: [], edited: true, oldTake: false });
  assert.doesNotMatch(eh, /<script>[xy]/);
});

test("the words are the canvas's: the ways it has, how it says what's in the film now, and its promise about edits", () => {
  for (const k of ["sketch", "you", "card", "hold"] as const) {
    assert.ok(studio.includes(`name: "${WAY_TEXT[k].name}"`), WAY_TEXT[k].name);
    assert.ok(studio.includes(WAY_TEXT[k].line.replace(/\.$/, "")), WAY_TEXT[k].line);
  }
  for (const s of ["In the film now: ", ", a draft waiting for you", ", a find waiting for you", ", not made yet", "Every shot starts as a sketch. Make it…", "Put it back as planned", "Put the old words back", "Record it again", "Edits are saved as changes to the plan, never over it.", "Edit this block"]) assert.ok(studio.includes(s), s);
  const film = filmFrom(plan, {});
  assert.equal(wayNow(film.sections[0].blocks[0]), "In the video now: found by scout, a find waiting for you");
  const ghost = film.sections.flatMap((s) => s.blocks).find((b) => b.picture.status === "ghost")!;
  assert.match(wayNow(ghost), /^In the video now: (motion graphic|title card), not made yet$/);
});

test("how it's told: offered for your own line, written only when it changes, and put back with the rest", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  let p = (await getFilmPlan(db, id))!;
  assert.equal(await editShot(db, id, p, LINE, { device: "held" }), 0, "already held");
  assert.equal(await editShot(db, id, p, LINE, { device: "montage" }), 0, "a way that isn't built");
  assert.equal(await editShot(db, id, p, REAL, { device: "kinetic" }), 0, "someone else's words");
  assert.equal(await editShot(db, id, p, LINE, { device: "kinetic" }, 1000), 1);
  p = (await getFilmPlan(db, id))!;
  assert.equal(blockOf(p, "s3", 1).device, "kinetic");
  assert.equal(await editShot(db, id, p, LINE, { device: "kinetic" }), 0, "unchanged");
  const film = filmFrom(p, {});
  const html = renderShot({ projectId: "p1", film, section: film.sections[2], i: 1, drawings: [], edited: true, oldTake: false });
  assert.match(html, /name="device" value="kinetic" checked/);
  assert.doesNotMatch(html, /name="device" value="held" checked/);
  assert.ok(html.includes("Words that move") && html.includes("The spoken words, big, moving with a slow push on the picture — the promo style."));
  assert.ok(studio.includes('["kinetic", "Words that move", "The spoken words, big, moving with a slow push on the picture — the promo style."') && studio.includes('["held", "Held", "One picture stays while the words carry it."'));
  /* Not offered where the words aren't yours. */
  const sync = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i }))).find((x) => x.b.sound.mode === "sync")!;
  assert.doesNotMatch(renderShot({ projectId: "p1", film, section: sync.s, i: sync.i, drawings: [], edited: false, oldTake: false }), /name="device" value="kinetic"/);
  /* Put back as planned: held again. */
  assert.equal(await shotBack(db, id, LINE, "all", p.acts.length), 1);
  assert.equal(blockOf((await getFilmPlan(db, id))!, "s3", 1).device, undefined);
});
