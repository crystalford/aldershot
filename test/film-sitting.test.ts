/**
 * MILESTONES AND TODAY'S SITTING (src/film-sitting.ts) — the top of the
 * canvas's To do: what the film can do so far, counted in things, and about
 * twenty minutes of work, whole scenes, nearest done first, planned once and
 * ticked off as it's done.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { milestones, planSitting, readSitting, SIT_MAX, SIT_MINUTES, sitDone, sittingView, type SitItem } from "../src/film-sitting.ts";
import { filmFrom, filmNow, getFilmPlan, getSitting, sittingNow, createFilmFromScript, openSampleFilm, planNewSitting, sampleFilmPlan, addFilmRule } from "../src/film-store.ts";
import { swapIn } from "../src/film-swap-store.ts";
import { scriptToPlan } from "../src/film-script.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { todoLens } from "../src/ui/pages/film-lenses.ts";
import type { SectionRule } from "../src/film-plan.ts";
import { fakeD1, realSchema, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const NONE: ReadonlySet<string> = new Set();
const all = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i })));

test("milestones: what the film can do so far, counted in things, the first not done is next", () => {
  const ms = milestones(film);
  assert.deepEqual(ms.map((m) => m.name), ["The whole video plays", "Every line is recorded", "Every shot has a picture", "Safe to publish"]);
  const lines = all.filter((x) => x.b.sound.mode === "vo"), rec = lines.filter((x) => x.b.sound.status === "rec").length;
  const pic = all.filter((x) => ["done", "waiting"].includes(pictureNeed(x.b))).length, waiting = all.filter((x) => pictureNeed(x.b) === "waiting").length;
  assert.deepEqual(ms.map((m) => m.count), ["From start to finish, with your words where a picture is missing.", `${rec} of ${lines.length} lines`, `${pic} of ${all.length} shots`, `${waiting} finds and drawings to check`]);
  assert.deepEqual(ms.map((m) => m.state), ["Done", "Next", "Later", "Later"]);
  assert.deepEqual(ms[1].go, { label: "Record the rest", to: "booth" });
  assert.equal(ms[0].go, null);
  assert.equal(milestones(film, new Set(["s3:1", "s4:0"]))[3].count, `2 claims with nothing behind them · ${waiting} finds and drawings to check`);
  for (const m of ms) assert.doesNotMatch(m.count, /%/);
  /* A film with everything in: every one done, nothing to press. */
  const one = scriptToPlan({ title: "t", script: "A line." });
  const done = filmFrom(one, { rules: [{ id: "k", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 9 }, { id: "r", on: true, kind: "sound", section: "s1", block: 0, sound: "rec", at: 9 }] as SectionRule[] });
  const finished = milestones(done);
  assert.deepEqual([finished.map((m) => m.state), finished[3].count, finished.every((m) => !m.go)], [["Done", "Done", "Done", "Done"], "Every claim backed, every find checked", true]);
  for (const s of ["The whole film plays", "Every shot has a picture", "Safe to publish", "Every claim backed, every find checked", " finds and drawings to check", "Record the rest", "Record the script"]) assert.ok(studio.includes(s), s);
});

test("a sitting: about twenty minutes, eight things at most, whole scenes, nearest done first — and a line to record", () => {
  const items = planSitting(film);
  assert.ok(items.length > 0 && items.length <= SIT_MAX);
  const mins = items.reduce((a, x) => a + x.m, 0);
  assert.ok(mins <= SIT_MINUTES + 10, `about twenty minutes: ${mins}`);
  assert.ok(items.some((x) => x.kind === "record"), "your voice is the part nobody else can do");
  /* Whole scenes: every scene in it has all it needs in it (but for the one line added at the end). */
  const scenes = [...new Set(items.filter((x, k) => k < items.length - 1 || x.kind !== "record").map((x) => x.ref.section))];
  for (const sid of scenes) {
    const s = film.sections.find((x) => x.id === sid)!;
    const needs = s.blocks.filter((b) => (b.sound.mode === "vo" && b.sound.status !== "rec") || ["found", "drafted", "figures"].includes(b.picture.status) || (pictureNeed(b) === "empty" && b.picture.kind !== "you")).length;
    /* …and, the canvas's last step, watching it through once. */
    assert.equal(items.filter((x) => x.ref.section === sid).length, needs + 1, `${sid} is whole`);
    assert.equal(items.filter((x) => x.ref.section === sid && x.kind === "watch").length, 1);
  }
  /* "Nearest done" first: the canvas's own film has scene 2 with everything in, so watching it is the first thing. */
  assert.deepEqual([items[0].kind, items[0].ref.section, items[0].label], ["watch", "s2", "Watch it through"]);
  assert.equal(items[0].m, Math.max(1, Math.ceil(film.sections[1].durS / 60)), "a minute a minute of scene");
  /* Watched, it's done, and not planned. */
  assert.ok(!planSitting(film, NONE, NONE, false, new Set(["s2"])).some((x) => x.ref.section === "s2"));
  /* The canvas's labels. */
  for (const x of items) assert.match(x.label, /^(Record: “.+…”|Fill: .+|Check Scout’s find: .+|Approve the drawing: .+|Check the figures: .+|Back the claim: “.+…”|Watch it through)$/);
  for (const s of ["Record: “", "Fill: ", "Check Scout’s find: ", "Approve the drawing: ", "Check the figures: ", '"Watch it through"']) assert.ok(studio.includes(s), s);
  /* A line to record even when no scene with one fits: ten one-shot scenes, every line in but the last
     scene's; seven scenes fill the sitting, and the last scene's line is added at the end. */
  const ten = scriptToPlan({ title: "t", script: Array.from({ length: 10 }, (_, k) => `# Scene ${k + 1}\n\nLine ${k + 1} is said here.`).join("\n\n") });
  const voiced = filmFrom(ten, { rules: ten.sections.slice(0, 9).map((x, k) => ({ id: `r${k}`, on: true, kind: "sound", section: x.id, block: 0, sound: "rec", at: 9 }) as SectionRule) });
  const nine = planSitting(voiced, NONE, NONE, false, new Set(ten.sections.map((x) => x.id)));
  assert.equal(nine.length, SIT_MAX);
  assert.deepEqual([nine.at(-1)!.kind, nine.at(-1)!.ref], ["record", { section: "s10", i: 0 }], "your voice, even when it didn't fit");
  assert.equal(nine.filter((x) => x.kind === "record").length, 1);
  /* Nothing left: an empty plan, said as the rest being done. */
  const one = scriptToPlan({ title: "t", script: "A line." });
  const done = filmFrom(one, { rules: [{ id: "k", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 9 }, { id: "r", on: true, kind: "sound", section: "s1", block: 0, sound: "rec", at: 9 }] as SectionRule[] });
  assert.deepEqual(planSitting(done).map((x) => x.kind), ["watch"], "everything in: watching it is what's left");
  /* Several sections with everything in: watched once, from the start, and done when all of it has been (decision 194). */
  const three = scriptToPlan({ title: "t", script: "# A\n\nOne.\n\n# B\n\nTwo.\n\n# C\n\nThree." });
  const whole = filmFrom(three, { rules: three.sections.flatMap((x, k) => [{ id: `k${k}`, on: true, kind: "picture", section: x.id, block: 0, status: "approved", at: 9 }, { id: `r${k}`, on: true, kind: "sound", section: x.id, block: 0, sound: "rec", at: 9 }]) as SectionRule[] });
  const once = planSitting(whole);
  assert.deepEqual(once.map((x) => [x.kind, x.label, x.all, x.ref.section]), [["watch", "Watch the whole video", true, "s1"]]);
  assert.equal(sitDone(once[0], whole, NONE, NONE, new Set(["s1"])), false);
  assert.equal(sitDone(once[0], whole, NONE, NONE, new Set(["s1", "s2", "s3"])), true);
  assert.deepEqual(readSitting(JSON.stringify(once)), once, "and it is still that when it is read back");
  assert.deepEqual(planSitting(whole, NONE, NONE, false, new Set(["s1"])).map((x) => x.ref.section), ["s2", "s3"], "one watched already: the others, by themselves");
  const seen = new Set(["s1"]);
  assert.deepEqual(planSitting(done, NONE, NONE, false, seen), []);
  assert.equal(sittingView([], done).plan, "Nothing left that a sitting can do — the rest of the video is done.");
  assert.ok(studio.includes("Nothing left that a sitting can do — the rest of the film is done."));
  /* While the film checks its facts, a claim with nothing behind it is the scene's work — and only then. */
  assert.deepEqual(planSitting(done, NONE, new Set(["s1:0"]), true, seen).map((x) => [x.kind, x.label]), [["claim", "Back the claim: “A line.…”"]]);
  assert.deepEqual(planSitting(done, NONE, new Set(["s1:0"]), false, seen), [], "a video that doesn't check its facts asks nothing about sources");
});

test("ticked off from the film as it stands, the next one current, and a line when it's all done", () => {
  const items = planSitting(film);
  const v0 = sittingView(items, film);
  assert.equal(v0.doneN, 0);
  assert.equal(v0.items.filter((x) => x.current).length, 1);
  assert.ok(v0.items[0].current);
  assert.match(v0.plan, /^Mostly “.+”.*\. Start at the top and only look at the next line\.$/);
  /* Do the first: approve it, record it, or the crew is out for it. */
  const first = items[0];
  const watched = first.kind === "watch" ? new Set([first.ref.section]) : NONE;
  const rules: SectionRule[] = first.kind === "watch" ? [] : first.kind === "record"
    ? [{ id: "r", on: true, kind: "sound", section: first.ref.section, block: first.ref.i, sound: "rec", at: 50 }]
    : [{ id: "r", on: true, kind: "picture", section: first.ref.section, block: first.ref.i, status: "approved", at: 50 }];
  const after = filmFrom(plan, { rules });
  const v1 = sittingView(items, after, first.kind === "fill" ? new Set([`${first.ref.section}:${first.ref.i}`]) : NONE, NONE, false, watched);
  assert.equal(v1.doneN, 1);
  assert.ok(v1.items[0].done && !v1.items[0].current && v1.items[1].current);
  /* Each kind's own test. */
  const it = (kind: SitItem["kind"], section: string, i: number): SitItem => ({ kind, ref: { section, i }, m: 1, label: "x" });
  assert.equal(sitDone(it("record", "s4", 0), film), false, "a line still in draft");
  assert.equal(sitDone(it("record", "s4", 0), filmFrom(plan, { rules: [{ id: "r", on: true, kind: "sound", section: "s4", block: 0, sound: "rec", at: 9 }] })), true, "recorded");
  assert.equal(sitDone(it("fill", "s5", 1), film, new Set(["s5:1"])), true, "the crew is out for it");
  assert.equal(sitDone(it("claim", "s3", 1), film, NONE, new Set(["s3:1"])), false);
  assert.equal(sitDone(it("claim", "s3", 1), film, NONE, NONE), true);
  assert.equal(sitDone(it("check", "nope", 0), film), true, "a shot the video no longer has can't be left hanging");
  assert.equal(sitDone(it("watch", "s2", 0), film), false);
  assert.equal(sitDone(it("watch", "s2", 0), film, NONE, NONE, new Set(["s2"])), true, "watched through");
  assert.equal(sitDone(it("watch", "nope", 0), film), true, "a scene the video no longer has");
  /* All done: what was done, and how many scenes finished outright. */
  const done = sittingView([it("check", "s1", 0)], filmFrom(plan, { rules: [{ id: "k", on: true, kind: "picture", section: "s1", block: 0, status: "approved", at: 9 }] }), NONE, NONE, false, new Set(["s1"]));
  assert.equal(done.doneLine, "Done — 1 thing, about 1 minute of work. 1 of 1 sections finished outright.");
  assert.ok(studio.includes(" sections finished outright.") && studio.includes(" minutes of work. "));
});

test("ACCEPTANCE: planned once and kept, ticked off as the work is done; planned again, the old plan stays", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  assert.equal(await getSitting(db, id), null, "nothing planned until To do is opened");
  const items = await planNewSitting(db, id, await filmNow(db, id, p), 1000);
  assert.deepEqual((await getSitting(db, id))!.items, items, "kept as planned");
  /* The first thing done: the plan doesn't change; the view ticks it. */
  const first = items.find((x) => x.kind === "check" || x.kind === "approve")!;
  await addFilmRule(db, id, { kind: "picture", section: first.ref.section, block: first.ref.i, status: "approved" }, p.acts.length, 2000);
  const now = await filmNow(db, id, p);
  assert.deepEqual((await getSitting(db, id))!.items, items);
  assert.equal(sittingView(items, now.film, now.busy).items.find((x) => x.ref.section === first.ref.section && x.ref.i === first.ref.i)!.done, true);
  /* Planned again: a new row, and the one before is still there. */
  const again = await planNewSitting(db, id, now, 3000);
  assert.ok(!again.some((x) => x.ref.section === first.ref.section && x.ref.i === first.ref.i && x.kind === first.kind), "what is done isn't planned again");
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_sittings").get() as { n: number }).n, 2);
  assert.deepEqual((await getSitting(db, id))!.items, again, "the newest stands");
  assert.deepEqual(readSitting("not json"), []);
  assert.deepEqual(readSitting(JSON.stringify([{ kind: "delete", ref: { section: "s1", i: 0 }, m: 1, label: "x" }, { kind: "fill", ref: { section: "s1", i: 0 }, m: 2, label: "Fill: x" }])), [{ kind: "fill", ref: { section: "s1", i: 0 }, m: 2, label: "Fill: x" }], "only what is a sitting item");
});

test("on the page: the milestones, the sitting with its one button, then everything else", () => {
  const items = planSitting(film);
  const v = sittingView(items, film);
  const html = todoLens("p1", film, NONE, NONE, { miles: milestones(film), sitting: v });
  assert.ok(html.indexOf("The whole film plays") < html.indexOf("Today’s sitting") && html.indexOf("Today’s sitting") < html.indexOf("Everything else"), "in the canvas's order");
  assert.ok(html.includes(`about ${v.minutes} minutes · 0 of ${items.length} done`));
  assert.match(html, /<form method="post" action="\/p\/p1\/film\/sitting"[^>]*><button type="submit"[^>]*>Plan a different one<\/button>/);
  assert.match(html, /href="\/p\/p1\/film\/booth"[^>]*>Record the rest</, "the milestone's button");
  const cur = v.items.find((x) => x.current)!;
  /* The first is watching s2 through: one press keeps it and plays the scene. */
  assert.equal(cur.kind, "watch");
  assert.match(html, /<form method="post" action="\/p\/p1\/film\/scenes\/watched"[^>]*><input type="hidden" name="scene" value="s2"><button type="submit"[^>]*>Watch it<\/button><\/form>/);
  assert.ok(studio.includes('watch: "Watch it"'));
  const rest = sittingView(items, film, NONE, NONE, false, new Set(["s2"]));
  const next = rest.items.find((x) => x.current)!;
  const want = next.kind === "record" ? `/p/p1/film/booth?line=${encodeURIComponent(`${next.ref.section}:${next.ref.i}`)}` : next.kind === "fill" ? `/p/p1/film/fill?scene=${next.ref.section}` : `/p/p1/film/look?scene=${next.ref.section}`;
  assert.ok(todoLens("p1", film, NONE, NONE, { miles: milestones(film), sitting: rest }).includes(`<a href="${want}"`), `the current one's button goes where To do's does: ${want}`);
  assert.equal((html.match(/padding:7px 14px;border-radius:7px/g) ?? []).length, 1, "one button in the sitting: the next thing");
  for (const s of ["Today’s sitting", "Plan a different one", "Plan the next one", "Everything else", " min", "Start at the top and only look at the next line."]) assert.ok(studio.includes(s), s);
  /* Without the top, To do is as it was. */
  assert.doesNotMatch(todoLens("p1", film, NONE), /Today’s sitting/);
});

test("a change of script takes today's sitting with it: each thing is on its own shot still, and one whose shot is gone goes", async () => {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "One", script: "# Start\n\nThe grass held the soil.\n\nThen the wind came and took it.\n\nNobody had seen a sky like it." });
  const film = async () => filmNow(db, id, (await getFilmPlan(db, id))!), items = await planNewSitting(db, id, await film(), 1000), lines = items.filter((x) => x.kind === "record");
  assert.ok(lines.length >= 2);
  assert.deepEqual(await sittingNow(db, id, await film()), items, "nothing changed: as it was planned");
  await swapIn(db, id, "# Start\n\nThen the wind came and took it.\n\nA line that wasn't there.\n\nThe grass held the soil.", "One");
  const now = await film(), next = (await sittingNow(db, id, now))!, view = sittingView(next, now.film);
  for (const x of view.items) {
    assert.notEqual(x.where, "“”", "every one says where it is");
    if (x.kind !== "record") continue;
    const said = now.film.sections.find((s) => s.id === x.ref.section)!.blocks[x.ref.i].sound.text;
    assert.ok(x.label.includes(said.split(" ").slice(0, 4).join(" ")), `${x.label} is on “${said}”`);
    assert.equal(x.done, false, "a line nobody has recorded isn't ticked");
  }
  assert.ok(!view.items.some((x) => /Nobody had seen/.test(x.label)));
  await swapIn(db, id, "# Another\n\nSomething else entirely is said here.", "One", Date.now() + 5000);
  assert.equal(await sittingNow(db, id, await film()), null, "nothing of it is left: a new one is planned");
});
