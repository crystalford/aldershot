/**
 * EVERY TAKE, AND EVERY EARLIER PICTURE — the canvas's "Use this one" and
 * "Versions · Pick one to put it back."
 *
 * Every take and every drawing was always kept; the film used the newest.
 * A `pick` rule (invariant 1) says which is the one in the film, and
 * `picked` puts it where it would be had it been made when it was picked —
 * so everything that reads "the newest" reads it, and anything made after
 * the pick is newer than it, as something new should be. Nothing is deleted:
 * switch the pick off and the newest is back.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { parseSectionRule, PlanShapeError, type SectionRule } from "../src/film-plan.ts";
import { editShot, filmNow, getFilmPlan, getFilmRules, openSampleFilm, pick, picked, setFilmRule } from "../src/film-store.ts";
import { addFilmTake } from "../src/film-takes.ts";
import { drawingOf } from "../src/film-drawings.ts";
import { pictureNeed, reviewOrder } from "../src/film-needs.ts";
import { playerShots } from "../src/film-player.ts";
import { ago, renderShot } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
/* s3:1 is a line of yours over a drawing: it has takes and drawings both. */
const LINE = { section: "s3", i: 1 };
const drawn = (raw: DatabaseSync, project: string, id: string, at: number, text: string) =>
  raw.prepare("INSERT INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at) VALUES (?, ?, 's3', 1, 'done', ?, NULL, NULL, ?)")
    .run(id, project, JSON.stringify({ design: "quote", words: { text, who: "" } }), at);

test("a pick names one take or one drawing, and nothing else", () => {
  assert.equal(parseSectionRule({ kind: "pick", section: "s3", block: 1, take: "t1" }, "r", true, 3).take, "t1");
  assert.equal(parseSectionRule({ kind: "pick", section: "s3", block: 1, drawing: "d1" }, "r", true, 3).drawing, "d1");
  for (const bad of [
    { kind: "pick", section: "s3", block: 1 },
    { kind: "pick", section: "s3", block: 1, take: "t1", drawing: "d1" },
    { kind: "pick", section: "s3", take: "t1" },
    { kind: "pick", section: "s3", block: 1, take: 7 },
    { kind: "pick", section: "s3", block: 1, take: "t1", status: "approved" },
  ]) assert.throws(() => parseSectionRule(bad, "r", true, 3), PlanShapeError, JSON.stringify(bad));
});

test("the one picked is put where it would be had it been made when it was picked", () => {
  const t = (id: string, at: number, section = "s3", i = 1) => ({ id, ref: { section, i }, at });
  const rule = (take: string, at: number, on = true, section = "s3", block = 1): SectionRule => ({ id: `p${at}`, on, kind: "pick", section, block, take, at });
  const items = [t("a", 10), t("b", 20), t("other", 25, "s4", 0), t("c", 30)];
  const ids = (rules: SectionRule[], xs = items) => picked(xs, rules, "take").map((x) => x.id);
  assert.deepEqual(ids([]), ["a", "b", "other", "c"], "nothing picked: as they came");
  assert.deepEqual(ids([rule("a", 40)]), ["b", "other", "c", "a"], "picked after them all: last, so it is the one");
  assert.deepEqual(ids([rule("a", 15)]), ["a", "b", "other", "c"], "a take made since the pick is newer, and is the one again");
  assert.deepEqual(ids([rule("a", 40), rule("b", 50)]), ["a", "other", "c", "b"], "the newest pick stands, and the one before it goes back to its own time");
  assert.deepEqual(ids([rule("a", 40, false)]), ["a", "b", "other", "c"], "switched off, it is as if it was never said");
  assert.deepEqual(ids([rule("zzz", 40)]), ["a", "b", "other", "c"], "a take that isn't there picks nothing");
  assert.deepEqual(ids([rule("a", 40, true, "s4", 0)]), ["a", "b", "other", "c"], "another shot's pick is not this one's");
  /* A drawing pick doesn't move takes. */
  assert.deepEqual(picked(items, [{ id: "d", on: true, kind: "pick", section: "s3", block: 1, drawing: "a", at: 40 }], "take").map((x) => x.id), ["a", "b", "other", "c"]);
  assert.deepEqual([ago(1000, 1000 + 20_000), ago(0, 5 * 60_000), ago(0, 3 * 3_600_000), ago(0, 2 * 86_400_000)], ["just now", "5 min ago", "3 h ago", "2 d ago"]);
});

test("ACCEPTANCE: an older take picked is the one in the film — the player plays it — until a newer one; switched off, the newest is back", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const take = (n: number, at: number) => addFilmTake(db, { projectId: id, ref: LINE, r2Key: `u1/takes/t${n}.webm`, durMs: 30000 + n * 1000 }, at);
  const t1 = await take(1, 1000), t2 = await take(2, 2000), t3 = await take(3, 3000);
  const inFilm = async () => (await filmNow(db, id, plan)).takes.filter((t) => t.ref.section === "s3" && t.ref.i === 1).at(-1)!.id;
  const plays = async () => { const n = await filmNow(db, id, plan); return playerShots(n.film, { takes: n.takes }).find((x) => x.section === "s3" && x.shot === 2)!.sound.take; };
  assert.equal(await inFilm(), t3, "the newest, until one is picked");

  assert.equal(await pick(db, id, plan, LINE, { take: t3 }), 0, "already the one in the video");
  assert.equal(await pick(db, id, plan, LINE, { take: "nope" }), 0);
  assert.equal(await pick(db, id, plan, { section: "s4", i: 0 }, { take: t1 }), 0, "another line's take");
  assert.equal(await pick(db, id, plan, LINE, { take: t1 }, 4000), 1);
  assert.equal(await pick(db, id, plan, LINE, { take: t1 }, 4001), 0, "picked twice writes once");
  assert.equal((await getFilmRules(db, id, plan.acts.length)).at(-1)!.text, "“What he meant”, shot 2: take 1 is the one in the video.");
  assert.equal(await inFilm(), t1);
  assert.equal(await plays(), "/media/u1/takes/t1.webm", "and it is what plays under the line");

  /* A take recorded since is newer, and is the one again. */
  const t4 = await take(4, 5000);
  assert.equal(await inFilm(), t4);
  assert.equal(await pick(db, id, plan, LINE, { take: t2 }, 6000), 1);
  assert.equal(await inFilm(), t2);

  /* Switched off, the picks are gone and nothing else is: the newest is back, every take still there. */
  for (const r of await getFilmRules(db, id, plan.acts.length)) if (r.kind === "pick") await setFilmRule(db, id, String(r.id), false);
  assert.equal(await inFilm(), t4);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_takes").get() as { n: number }).n, 4);

  /* Words rewritten: the takes are of the old words, so there is nothing to pick. */
  await editShot(db, id, (await getFilmPlan(db, id))!, LINE, { line: "New words for this line." }, 7000);
  assert.equal((await filmNow(db, id, (await getFilmPlan(db, id))!)).takes.filter((t) => t.ref.section === "s3").length, 0);
  assert.equal(await pick(db, id, (await getFilmPlan(db, id))!, LINE, { take: t1 }, 8000), 0);
});

test("ACCEPTANCE: an earlier drawing picked is back in the film, kept — and the walk-through doesn't ask about it again", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  drawn(raw, id, "d1", 1000, "the first");
  drawn(raw, id, "d2", 2000, "the second");
  const shot = async () => { const n = await filmNow(db, id, plan); return { n, b: n.film.sections.find((s) => s.id === "s3")!.blocks[1] }; };
  let { n, b } = await shot();
  assert.equal(drawingOf(n.drawings, LINE)!.id, "d2");
  assert.equal(pictureNeed(b), "waiting", "the newest drawing, waiting for your eye");

  assert.equal(await pick(db, id, plan, LINE, { drawing: "d2" }), 0, "already the one in the video");
  assert.equal(await pick(db, id, plan, LINE, { drawing: "d1" }, 3000), 1);
  ({ n, b } = await shot());
  assert.equal(drawingOf(n.drawings, LINE)!.id, "d1");
  assert.equal(b.picture.status, "approved", "picked is chosen: kept");
  assert.ok(!reviewOrder(n.film).some((r) => r.section === "s3" && r.i === 1), "nothing left to look at here");
  const sh = playerShots(n.film, { drawings: n.drawings }).find((x) => x.section === "s3" && x.shot === 2)!;
  assert.deepEqual(sh.drawing, { design: "quote", words: { text: "the first", who: "" } }, "the player draws the one picked");

  /* Sketch draws again: the new one is newer than the pick, and waits for your eye. */
  drawn(raw, id, "d3", 4000, "the third");
  ({ n, b } = await shot());
  assert.equal(drawingOf(n.drawings, LINE)!.id, "d3");
  assert.equal(pictureNeed(b), "waiting");
});

test("the shot page: every take with the one in the film, every earlier picture — and nothing when there is only one", () => {
  const base = { projectId: "p1", film: null as never, section: null as never, i: 1, drawings: [], edited: false, oldTake: false, now: 10 * 60_000 };
  return (async () => {
    const { db } = fresh();
    const id = await openSampleFilm(db, "u1");
    const plan = (await getFilmPlan(db, id))!;
    const n = await filmNow(db, id, plan);
    const s3 = n.film.sections.find((s) => s.id === "s3")!;
    const d = { ...base, film: n.film, section: s3 };
    const takes = [
      { id: "t1", n: 1, secs: 31.24, at: 0, src: "/media/u1/takes/t1.webm", inFilm: false },
      { id: "t2", n: 2, secs: null, at: 5 * 60_000, src: "/media/u1/takes/t2.webm", inFilm: true },
    ];
    const versions = [
      { id: "d1", name: "Drawn · Quote", at: 0, inFilm: true },
      { id: "d2", name: "Drawn · Timeline", at: 9 * 60_000, inFilm: false },
    ];
    const html = renderShot({ ...d, takes, versions, picked: { take: 1 } });
    assert.match(html, /<form id="pick" method="post" action="\/p\/p1\/film\/pick"/);
    assert.ok(html.indexOf(">Take 2<") > 0 && html.indexOf(">Take 2<") < html.indexOf(">Take 1<"), "newest first, as the canvas lists them");
    assert.ok(html.includes("31.2s · 10 min ago") && html.includes(">5 min ago<"), "how long, when");
    assert.match(html, /href="\/media\/u1\/takes\/t1\.webm"[^>]*>Play</);
    assert.match(html, /name="take" value="t1"[^>]*>Use this one</);
    assert.doesNotMatch(html, /name="take" value="t2"/, "the one in the video has nothing to press");
    assert.ok(html.includes(">In the video<"));
    assert.ok(html.includes("Versions · One earlier picture, kept. Pick one to put it back."));
    assert.match(html, /name="drawing" value="d2"/);
    assert.ok(html.includes("in the video now"));
    assert.ok(html.includes("Take 1 is back in the video."));
    for (const s of ["Versions · ", "One earlier picture, kept.", " earlier pictures, kept.", "Pick one to put it back.", "in the film now", "Use this one", "In the film", "Play", "Take ", " min ago", "just now", "The one you had is kept here too."]) assert.ok(studio.includes(s), s);
    /* One take and one drawing: nothing to choose between. */
    assert.doesNotMatch(renderShot({ ...d, takes: takes.slice(0, 1), versions: versions.slice(0, 1) }), /id="pick"/);
    /* What a take's path says can't break out. */
    assert.doesNotMatch(renderShot({ ...d, takes: [{ ...takes[0], src: '"><script>x</script>' }, takes[1]] }), /<script>x/);
  })();
});
