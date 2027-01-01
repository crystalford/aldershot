/**
 * FILL — doc 22, row 9c, second half.
 *
 * Acceptance in the person's terms: Fill shows what the crew would do and
 * what it can cost before anything is spent; the press sends Scout for the
 * real things still empty, exactly those; while he looks, those scenes say
 * the crew is on them; what he brings back is waiting in the walk-through
 * with its link; and a run that found nothing for a shot says so.
 *
 * Underneath: a find is DERIVED from Scout's ledger, never written into the
 * film, and it sits among the person's own rules by time so the last word on
 * a shot holds.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { computeFilm, type SectionRule } from "../src/film-plan.ts";
import { pictureNeed, planFill, sectionNeed, type BlockRef } from "../src/film-needs.ts";
import { addFilmRule, filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { beatIdFor, busyShots, crewFinds, fillBeats, fillRuns, missedShots, refFromBeatRow, withFinds, type Find } from "../src/film-crew.ts";
import { createRun, writeBeats } from "../src/scout-store.ts";
import { renderFill } from "../src/ui/pages/fill.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { atMoment, renderLook } from "../src/ui/pages/look.ts";
import { lookQueue } from "../src/film-look.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const key = (r: BlockRef) => `${r.section}:${r.i}`;
const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};

/**
 * The tests' clock: times are written as small offsets from now, because a
 * run still running past RUN_STALE_MS reads as failed (src/film-crew.ts) and a
 * run stamped at 1000ms after 1970 is long past it.
 */
const T0 = Date.now();

/** A run of Fill's, the way the press writes it: the run, then its beats. */
async function sendFill(db: D1Database, projectId: string, refs: BlockRef[], at: number) {
  const plan = (await getFilmPlan(db, projectId))!;
  const film = computeFilm(plan);
  const runId = await createRun(db, { projectId, trigger: "fill", brief: plan.claim }, T0 + at);
  await writeBeats(db, { runId, projectId, beats: fillBeats(film, refs) });
  return runId;
}

/** What a verified find looks like once Scout has scanned and checked it. */
function verifiedFind(raw: DatabaseSync, runId: string, ref: BlockRef, at: number, n = 1) {
  raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, fetched_at) VALUES (?, ?, 'youtube', ?, ?, ?, ?, 0)")
    .run(`src${n}`, runId, `yt${n}`, `https://www.youtube.com/watch?v=yt${n}`, "Man in Space (1955)", "Archive channel");
  raw.prepare(
    "INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) " +
      "VALUES (?, ?, ?, 'outside', ?, ?, ?, '[]', 192.4, 199, 'verified', 0, 0, ?)",
  ).run(`led${n}`, runId, `${runId}:${beatIdFor(ref)}`, `src${n}`, "here is the rocket", "here is the rocket", T0 + at);
}

test("a shot's beat id goes out and comes back as the same shot, and nobody else's beat is mistaken for one", () => {
  const r = { section: "s2", i: 3 };
  assert.deepEqual(refFromBeatRow(`01RUN:${beatIdFor(r)}`), r);
  assert.equal(refFromBeatRow("01RUN:B1"), null);
  assert.equal(refFromBeatRow("01RUN:C2"), null);
});

test("Scout's beats are the shots themselves: the plan's words, the plan's role, one each", () => {
  const f = computeFilm(sampleFilmPlan());
  const refs = planFill(f).scout;
  const beats = fillBeats(f, refs);
  assert.equal(beats.length, refs.length);
  for (const [k, b] of beats.entries()) {
    const s = f.sections.find((x) => x.id === refs[k].section)!;
    assert.equal(b.role, "outside");
    assert.equal(b.behaviour, s.blocks[refs[k].i].picture.what);
    assert.equal(b.name, s.title);
    assert.equal(b.needMin, 1);
  }
});

test("the last word on a shot holds: find, another, find again, keep", () => {
  const plan = sampleFilmPlan();
  const [ref] = planFill(computeFilm(plan)).scout;
  const find = (at: number, id: string): Find => ({ ref, ledgerId: id, at, url: "u", title: null, channel: null, quote: "q", startS: 0 });
  const rule = (at: number, status: "approved" | "wanted", id: string): SectionRule => ({ id, on: true, kind: "picture", section: ref.section, block: ref.i, status, at });
  const need = (rules: SectionRule[], finds: Find[]) =>
    pictureNeed(computeFilm(plan, withFinds(rules, finds)).sections.find((s) => s.id === ref.section)!.blocks[ref.i]);
  assert.equal(need([], []), "empty");
  assert.equal(need([], [find(10, "a")]), "waiting", "found");
  assert.equal(need([rule(20, "wanted", "r1")], [find(10, "a")]), "empty", "another, after the find");
  assert.equal(need([rule(20, "wanted", "r1")], [find(30, "b")]), "waiting", "a newer find after another");
  assert.equal(need([rule(20, "wanted", "r1"), rule(40, "approved", "r2")], [find(30, "b")]), "done", "kept");
  /* And a switched-off keep gives the find back. */
  assert.equal(need([rule(40, "approved", "r2")].map((r) => ({ ...r, on: false })), [find(30, "b")]), "waiting");
});

test("ACCEPTANCE: the press sends Scout exactly the real things still empty; while he looks those scenes say so", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, plan);
  const sent = planFill(now.film, null, now.busy).scout;
  assert.equal(sent.length, 5, "the canvas's film has five real things still to find");
  const runId = await sendFill(db, id, sent, 1000);

  now = await filmNow(db, id, plan);
  assert.deepEqual([...now.busy].sort(), sent.map(key).sort());
  assert.equal(planFill(now.film, null, now.busy).scout.length, 0, "nothing sent twice");
  const crewScenes = now.film.sections.filter((s) => sectionNeed(s, now.busy).kind === "crew");
  assert.deepEqual(crewScenes.map((s) => s.id).sort(), [...new Set(sent.map((r) => r.section))].sort());
  assert.match(sectionNeed(crewScenes[0], now.busy).says, /^The crew is on (one shot|\d+ shots)\.$/);
  assert.equal(sectionNeed(crewScenes[0], now.busy).action, null);
  assert.ok(runId);
});

test("ACCEPTANCE: what Scout verified is waiting in the walk-through, with its link at the moment", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const [ref] = planFill(computeFilm(plan)).scout;
  const runId = await sendFill(db, id, [ref], 1000);
  verifiedFind(raw, runId, ref, 2000);
  /* A rejected row is not a find. */
  raw.prepare("INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) VALUES ('bad', ?, ?, 'outside', 'src1', 'made up', 'made up', '[]', 1, 2, 'rejected', 0, 0, 3000)")
    .run(runId, `${runId}:${beatIdFor({ section: ref.section, i: ref.i + 1 })}`);

  const now = await filmNow(db, id, plan);
  assert.deepEqual(now.finds.map((f) => key(f.ref)), [key(ref)]);
  const q = lookQueue(now.film, { scene: ref.section, skip: [], kept: 0, again: 0, last: null });
  assert.ok(q.some((r) => key(r) === key(ref)), "it's in the walk-through");

  const html = renderLook({ projectId: id, film: now.film, state: { scene: ref.section, skip: q.filter((r) => key(r) !== key(ref)).map(key), kept: 0, again: 0, last: null }, undo: null, finds: now.finds });
  assert.match(html, /“here is the rocket”/);
  assert.match(html, /Man in Space \(1955\) · Archive channel/);
  assert.match(html, /href="https:\/\/www\.youtube\.com\/watch\?v=yt1&amp;t=192s"/);
  assert.match(html, /It stays linked where it came from\./);
});

test("a find is never written into the film: delete the ledger row and the shot is empty again", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const [ref] = planFill(computeFilm(plan)).scout;
  const runId = await sendFill(db, id, [ref], 1000);
  verifiedFind(raw, runId, ref, 2000);
  const before = JSON.stringify(await getFilmPlan(db, id));
  assert.equal((await filmNow(db, id, plan)).finds.length, 1);
  assert.equal(JSON.stringify(await getFilmPlan(db, id)), before, "the plan is untouched");
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_rules").get() as { n: number }).n, 0, "and no rule was written for it");
});

test("only a fill run's finds count, and only this film's", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const [ref] = planFill(computeFilm(plan)).scout;
  const other = await createRun(db, { projectId: id, trigger: "ask", brief: "x" }, 1000);
  verifiedFind(raw, other, ref, 2000);
  assert.equal((await crewFinds(db, id)).length, 0, "an asked-for run isn't Fill's");
  const elsewhere = await openSampleFilm(db, "u2");
  const run = await sendFill(db, elsewhere, [ref], 1000);
  verifiedFind(raw, run, ref, 2000, 2);
  assert.equal((await crewFinds(db, id)).length, 0, "somebody else's video");
});

test("a run that came back without a shot says so; one that failed says so", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const [a, b] = planFill(computeFilm(plan)).scout;
  const runId = await sendFill(db, id, [a, b], 1000);
  verifiedFind(raw, runId, a, 2000);
  let now = await filmNow(db, id, plan);
  assert.deepEqual(now.missed, [], "nothing is missed while he's still looking");
  raw.prepare("UPDATE scout_runs SET status = 'done' WHERE id = ?").run(runId);
  now = await filmNow(db, id, plan);
  assert.deepEqual(now.missed.map(key), [key(b)]);
  assert.equal(now.busy.size, 0);
  assert.equal(now.failed, false);
  const html = renderFilm({ projectId: id, title: "t", plan, rules: now.rules, finds: now.finds, busy: now.busy, failed: now.failed, missed: now.missed });
  assert.match(html, /Scout couldn’t find a picture for one shot\.<\/span> <a href="\/p\/[^"]+\/scout"[^>]*>See where he looked</);

  raw.prepare("UPDATE scout_runs SET status = 'failed' WHERE id = ?").run(runId);
  const runs = await fillRuns(db, id);
  assert.equal(runs[0].status, "failed");
  now = await filmNow(db, id, plan);
  assert.equal(now.failed, true);
  assert.deepEqual(now.missed, [], "a failed run is a failure, not a list of shots it came back without");
  assert.match(renderFilm({ projectId: id, title: "t", plan, rules: [], failed: true }), /Scout’s last look failed before he finished\./);
});

test("a shot the person decided after the run started isn't counted as missed", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const [a] = planFill(computeFilm(plan)).scout;
  const runId = await sendFill(db, id, [a], 1000);
  raw.prepare("UPDATE scout_runs SET status = 'done' WHERE id = ?").run(runId);
  await addFilmRule(db, id, { kind: "picture", section: a.section, block: a.i, status: "approved" }, plan.acts.length, 5000);
  const now = await filmNow(db, id, plan);
  assert.deepEqual(missedShots(await fillRuns(db, id), now.film, now.finds), []);
  assert.equal(busyShots(await fillRuns(db, id)).size, 0);
});

test("the sheet: the plan and its ceiling before anything is spent", () => {
  const f = filmFrom(sampleFilmPlan());
  const plan = planFill(f);
  const html = renderFill({ projectId: "p1", scene: null, plan, busy: 0, total: 40, ceilingUsd: 1.5 });
  assert.match(html, />Fill the video</);
  assert.match(html, /Scout finds 5 real things/);
  assert.match(html, /up to \$1\.50/);
  assert.match(html, /Nothing is spent until you press it\./);
  assert.match(html, /Sketch draws 17/);
  assert.match(html, /2 moments made to be felt[\s\S]*?Drawn by Sketch, like the rest\./);
  assert.match(html, /<form method="post" action="\/p\/p1\/film\/fill"[\s\S]*?>Fill them<\/button>/);
  assert.match(html, /9 new pictures waiting for you to check/);
  assert.doesNotMatch(html, /Not built yet/);

  /* Drawings alone are on the person's own key, and say so: Scout's ceiling isn't said
     when Scout isn't going. */
  const drawOnly = { ...plan, scout: [], waiting: [], moods: [], draw: [{ section: "s1", i: 0 }] };
  const d = renderFill({ projectId: "p1", scene: null, plan: drawOnly, busy: 0, total: 40, ceilingUsd: 1.5 });
  assert.match(d, /Sketch draws 1/);
  assert.match(d, /under 1¢ each, on your Claude key/);
  assert.match(d, /Drawings are chosen by Claude on your own key, for under 1¢ each\./);
  assert.doesNotMatch(d, /Nothing here costs anything|>free</);
  assert.match(d, />Fill it<\/button>/);
  assert.doesNotMatch(d, /up to \$/);

  /* Only shots you can film: listed, nothing to press. */
  const yoursOnly = { ...plan, scout: [], waiting: [], moods: [], draw: [], yours: [{ section: "s1", i: 0 }] };
  assert.doesNotMatch(renderFill({ projectId: "p1", scene: null, plan: yoursOnly, busy: 0, total: 40, ceilingUsd: 1.5 }), /<form|<button/);

  /* One scene's sheet posts for that scene. */
  const one = renderFill({ projectId: "p1", scene: { id: "s5", title: "The man who wrote the dream" }, plan: planFill(f, "s5"), busy: 0, total: 5, ceilingUsd: 1.5 });
  assert.match(one, /action="\/p\/p1\/film\/fill\?scene=s5"/);
  assert.match(one, /Fill <span data-content>“The man who wrote the dream”<\/span>/);
});

test("the film page offers Fill wherever the crew has something to send", () => {
  const plan = sampleFilmPlan();
  const f = filmFrom(plan);
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [] });
  assert.match(html, /href="\/p\/p1\/film\/fill"[^>]*>Find pictures for every shot</);
  const P = planFill(f);
  const sendable = new Set([...P.scout, ...P.draw, ...P.moods].map((r) => r.section));
  for (const s of f.sections) {
    const n = sectionNeed(s);
    const hasChip = new RegExp(`/film/fill\\?scene=${s.id}"[^>]*>Find (1 picture|\\d+ pictures)</a>`).test(html);
    assert.equal(hasChip, n.kind === "fill" && sendable.has(s.id), s.id);
    /* And on a missing picture itself, where it is the one shot in its section there is someone to send for (src/ui/pages/film.ts, card), whatever the section needs first. */
    const mine = [...P.scout, ...P.draw, ...P.moods, ...P.gen].filter((r) => r.section === s.id);
    const his = P.scout.some((r) => r.section === s.id);
    assert.equal(new RegExp(`/film/fill\\?scene=${s.id}"[^>]*>Find it for me</a>`).test(html), mine.length === 1 && !his, s.id);
    /* Scout's is sent for from the card itself, for that shot, with the most it can cost on the press (decision 84). */
    assert.equal(mine.length === 1 && his, html.includes(`action="/p/p1/film/shot/scout" style="margin:0"><input type="hidden" name="at" value="${s.id}:${mine[0]?.i}">`), s.id);
  }
  /* A scene whose empty shot is Sketch's is offered Fill: there is someone to send now. */
  const drawn = {
    claim: "c", targetS: 60, acts: ["One"],
    sections: [{ id: "d1", act: 0, title: "Drawn", question: { kind: "raises" as const, text: "q" },
      blocks: [{ dur: 10, picture: { kind: "sketch" as const, what: "a map", status: "have" as const }, sound: { mode: "vo" as const, text: "x", status: "rec" as const } }] }],
  };
  assert.equal(sectionNeed(filmFrom(drawn).sections[0]).kind, "fill", "a sketch nobody has drawn is a ghost, whatever the plan says");
  assert.match(renderFilm({ projectId: "p1", title: "t", plan: drawn, rules: [] }), /\/film\/fill\?scene=d1/);
  /* While the crew is out on every empty shot, no Fill anywhere. */
  const busy = new Set([...P.scout, ...P.draw, ...P.moods].map(key));
  assert.doesNotMatch(renderFilm({ projectId: "p1", title: "t", plan, rules: [], busy }), /\/film\/fill/);
});

test("a link opens at the moment where the platform allows it, and is left alone where it doesn't", () => {
  assert.equal(atMoment("https://www.youtube.com/watch?v=abc", 192.7), "https://www.youtube.com/watch?v=abc&t=192s");
  assert.equal(atMoment("https://youtu.be/abc?t=5", 61), "https://youtu.be/abc?t=61s");
  assert.equal(atMoment("https://example.org/a?b=1", 30), "https://example.org/a?b=1");
  assert.equal(atMoment("not a url", 30), "not a url");
});
