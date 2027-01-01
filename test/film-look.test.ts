/**
 * LOOKING THROUGH WHAT CAME BACK — doc 22, row 9c.
 *
 * Acceptance, in the person's terms: press Look through, see the first shot
 * that came back, keep it or ask for another or skip it, and the next one is
 * there; at the end, a line saying what happened. Underneath: a keep is a
 * rule that switches off (invariant 6), the queue is computed rather than
 * kept, and nothing stale can act on a shot already decided.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { computeFilm, parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { pictureNeed, reviewOrder, sectionNeed } from "../src/film-needs.ts";
import { addFilmRule, getFilmRules, openSampleFilm, getFilmPlan, sampleFilmPlan, setFilmRule } from "../src/film-store.ts";
import { isWaiting, lookPosition, lookQuery, lookQueue, lookSummary, readLook, skipKey, type LookState } from "../src/film-look.ts";
import { renderLook } from "../src/ui/pages/look.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const fresh = (): LookState => ({ scene: null, skip: [], kept: 0, again: 0, last: null });
const pick = (section: string, block: number, status: "approved" | "wanted", id: string | number = 1, on = true): SectionRule =>
  ({ id, on, kind: "picture", section, block, status });

test("a picture rule changes that one shot and nothing else, and switched off it's as it was", () => {
  const plan = sampleFilmPlan();
  const [first] = reviewOrder(computeFilm(plan));
  const before = computeFilm(plan);
  const kept = computeFilm(plan, [pick(first.section, first.i, "approved")]);
  const b = (f: typeof before) => f.sections.find((s) => s.id === first.section)!.blocks[first.i];
  assert.equal(pictureNeed(b(before)), "waiting");
  assert.equal(b(kept).picture.status, "approved");
  assert.equal(pictureNeed(b(kept)), "done");
  /* Everything else identical, times included. */
  const strip = (f: typeof before) => f.sections.map((s) => s.blocks.map((x) => x.picture.status).join()).join("|");
  assert.equal(strip(kept).split("|").filter((x, k) => x !== strip(before).split("|")[k]).length, 1);
  assert.equal(kept.totalS, before.totalS);
  assert.deepEqual(computeFilm(plan, [pick(first.section, first.i, "approved", 1, false)]), before);
});

test("another sends it back among the empty ones, so the fill plan picks it up", () => {
  const plan = sampleFilmPlan();
  const [first] = reviewOrder(computeFilm(plan));
  const f = computeFilm(plan, [pick(first.section, first.i, "wanted")]);
  const sec = f.sections.find((s) => s.id === first.section)!;
  assert.equal(pictureNeed(sec.blocks[first.i]), "empty");
  assert.ok(!reviewOrder(f).some((r) => r.section === first.section && r.i === first.i));
});

test("a picture rule that can't apply says so", () => {
  const plan = sampleFilmPlan();
  assert.match(computeFilm(plan, [pick("nowhere", 0, "approved")]).problems[0], /no section “nowhere”/);
  assert.match(computeFilm(plan, [pick(plan.sections[0].id, 99, "approved")]).problems[0], /has no shot 100/);
});

test("a stored rule is read through a closed schema", () => {
  const r = parseSectionRule({ kind: "picture", section: "s2", block: 1, status: "approved" }, "r1", true, 3);
  assert.deepEqual([r.kind, r.section, r.block, r.status, r.on], ["picture", "s2", 1, "approved", true]);
  assert.throws(() => parseSectionRule({ kind: "picture", section: "s2", block: 1, status: "approved", startS: 40 }, "r", true, 3), PlanShapeError);
  assert.throws(() => parseSectionRule({ kind: "picture", section: "s2", block: -1, status: "approved" }, "r", true, 3), PlanShapeError);
  assert.throws(() => parseSectionRule({ kind: "picture", section: "s2", block: 0, status: "great" }, "r", true, 3), PlanShapeError);
  assert.throws(() => parseSectionRule({ kind: "trim", section: "s2" }, "r", true, 3), PlanShapeError);
  /* The other kinds read too, so the store can hold them when something makes them. */
  assert.equal(parseSectionRule({ kind: "len", section: "s2", secs: 65 }, "r", true, 3).secs, 65);
  assert.throws(() => parseSectionRule({ kind: "len", section: "s2", secs: 65, block: 1 }, "r", true, 3), PlanShapeError);
});

test("rules are stored one by one, in order, and switch off without being deleted", async () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  const db = fakeD1(d) as unknown as D1Database;
  const a = await addFilmRule(db, "p1", { kind: "picture", section: "s2", block: 1, status: "approved" }, 3, 1000);
  const b = await addFilmRule(db, "p1", { kind: "picture", section: "s3", block: 0, status: "wanted" }, 3, 1000);
  await addFilmRule(db, "p2", { kind: "drop", section: "s1" }, 3, 1000);
  let rules = await getFilmRules(db, "p1", 3);
  assert.deepEqual(rules.map((r) => [r.id, r.on]), [[a, true], [b, true]]);
  assert.equal(await setFilmRule(db, "p1", a, false), true);
  assert.equal(await setFilmRule(db, "p2", b, false), false, "not that video's rule");
  rules = await getFilmRules(db, "p1", 3);
  assert.deepEqual(rules.map((r) => [r.id, r.on]), [[a, false], [b, true]]);
  /* A rule that wouldn't read back is never written. */
  await assert.rejects(addFilmRule(db, "p1", { kind: "picture", section: "s2", block: 1, status: "lovely" as never }, 3), PlanShapeError);
  assert.equal((d.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n, 3);
});

test("the walk-through's state round-trips through its link, and junk reads as nothing", () => {
  const s: LookState = { scene: "s2", skip: ["s2:1", "s5:0"], kept: 3, again: 1, last: "01ABC" };
  const q = Object.fromEntries(new URLSearchParams(lookQuery(s).slice(1)));
  assert.deepEqual(readLook(q), s);
  assert.equal(lookQuery(fresh()), "");
  assert.deepEqual(readLook({ scene: "<script>", skip: "a b,s1:0", kept: "-4", again: "lots", last: "x\"y" }), { scene: null, skip: ["s1:0"], kept: 0, again: 0, last: null });
});

test("ACCEPTANCE: walking the sample film — keep, another, skip — reaches the end and says what happened", async () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  const db = fakeD1(d) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const film = async () => computeFilm(plan, await getFilmRules(db, id, plan.acts.length));

  let s = fresh();
  const total = lookQueue(await film(), s).length;
  assert.equal(total, 11, "the canvas's film has eleven shots back to look at");
  /* Empty shots the crew can fill; the canvas's last shot is yours to film, which nobody is sent for. */
  const sketches = (await film()).sections.flatMap((x) => x.blocks).filter((b) => pictureNeed(b) === "empty" && b.picture.kind !== "you").length;
  const seen: string[] = [];
  for (let step = 0; ; step += 1) {
    const f = await film();
    const [next] = lookQueue(f, s);
    if (!next) break;
    assert.deepEqual(lookPosition(f, s), { at: step + 1, of: total }, `step ${step}`);
    seen.push(skipKey(next));
    /* The same three answers the page's form posts. */
    if (step % 3 === 0) { s.last = await addFilmRule(db, id, { kind: "picture", section: next.section, block: next.i, status: "approved" }, plan.acts.length); s.kept += 1; }
    else if (step % 3 === 1) { s.last = await addFilmRule(db, id, { kind: "picture", section: next.section, block: next.i, status: "wanted" }, plan.acts.length); s.again += 1; }
    else s = { ...s, skip: [...s.skip, skipKey(next)], last: null };
  }
  assert.equal(seen.length, 11);
  assert.equal(new Set(seen).size, 11, "no shot shown twice");
  assert.deepEqual(seen, reviewOrder(computeFilm(plan)).map(skipKey), "in the order the video plays");
  const end = await film();
  /* Four kept, four sent for another (each back to a sketch), three skipped. */
  assert.equal(lookSummary(end, s), `You kept 4, 3 skipped for now. ${sketches + 4} shots are still a sketch.`);
  /* Skipped shots are still waiting next time; kept ones aren't. */
  assert.equal(reviewOrder(end).length, 3);
});

test("a stale answer can't act on a shot that's already been decided or skipped", () => {
  const plan = sampleFilmPlan();
  const [first, second] = reviewOrder(computeFilm(plan));
  const after = computeFilm(plan, [pick(first.section, first.i, "approved")]);
  assert.equal(isWaiting(after, fresh(), first), false);
  assert.equal(isWaiting(after, fresh(), second), true);
  assert.equal(isWaiting(after, { ...fresh(), skip: [skipKey(second)] }, second), false);
  assert.equal(isWaiting(after, fresh(), { section: first.section, i: 99 }), false);
});

test("one scene's walk-through shows only that scene", () => {
  const f = computeFilm(sampleFilmPlan());
  const s = f.sections.find((x) => sectionNeed(x).kind === "look")!;
  const q = lookQueue(f, { ...fresh(), scene: s.id });
  assert.ok(q.length >= 1);
  assert.ok(q.every((r) => r.section === s.id));
});

test("the page: one shot, the canvas's three answers as a form, and the end line when it's done", () => {
  const plan = sampleFilmPlan();
  const f = computeFilm(plan);
  const [first] = reviewOrder(f);
  const sec = f.sections.find((s) => s.id === first.section)!;
  const html = renderLook({ projectId: "p1", film: f, state: fresh(), undo: null });
  assert.match(html, /Looking through what came back/);
  assert.match(html, />1 of 11</);
  assert.ok(html.includes(sec.blocks[first.i].picture.what.replace(/&/g, "&amp;")));
  assert.match(html, /<form method="post" action="\/p\/p1\/film\/look"/);
  for (const v of ["keep", "again", "skip"]) assert.match(html, new RegExp(`<button type="submit" name="do" value="${v}"`));
  assert.match(html, new RegExp(`name="section" value="${first.section}"`));
  assert.match(html, new RegExp(`name="block" value="${first.i}"`));
  assert.match(html, />Keep it</);
  assert.match(html, sec.blocks[first.i].picture.status === "found" ? />Find another</ : />Draw another</);
  assert.doesNotMatch(html, />Undo</, "nothing to undo yet");

  const withUndo = renderLook({ projectId: "p1", film: f, state: { ...fresh(), kept: 1, last: "r9" }, undo: { ruleId: "r9", state: fresh() } });
  assert.match(withUndo, /action="\/p\/p1\/film\/rules\/r9\/off"[\s\S]*?>Undo</);

  const done = renderLook({ projectId: "p1", film: f, state: { ...fresh(), skip: reviewOrder(f).map(skipKey) }, undo: null });
  assert.doesNotMatch(done, /name="do"/);
  assert.match(done, />11 skipped for now\./);
  assert.match(done, /href="\/p\/p1\/film"[^>]*>Back to the video</);
});
