/**
 * A DIRECTION — the Manual's second paragraph on the conversation.
 *
 * Acceptance in its terms: give a direction the way you'd give it to an
 * editor and it answers with a plan — the steps, which shots, what it costs;
 * press Go and carry on while the crew works through it, with the list beside
 * the conversation showing where it's up to; and when it's done, it says so,
 * with what came back and what didn't. Underneath: only steps the crew can
 * do, what it can't do said rather than dropped, never the crew sent twice,
 * progress read off the jobs, "Done" said once, nothing deleted.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { planFill, type BlockRef } from "../src/film-needs.ts";
import { isDirection, namedAct, planDirection, planHead, planSays, stillToDo } from "../src/film-direction.ts";
import { answer } from "../src/film-talk.ts";
import { answerOffer, filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { clearDirection, directionProgress, directionReel, filmDirections, goDirection, settleDirections, type SendCrew } from "../src/film-direction-store.ts";
import { startDrawings } from "../src/film-drawings.ts";
import { beatIdFor, fillBeats, RUN_STALE_MS } from "../src/film-crew.ts";
import { createRun, writeBeats } from "../src/scout-store.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
const manual = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Manual.dc.html"), "utf8");
const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const NONE: ReadonlySet<string> = new Set();
const CEIL = 2;
/** The tests' clock: a run still running past RUN_STALE_MS reads as failed, so times are offsets from now. */
const T0 = Date.now();
const DOC = "Make act two feel like an old documentary, NASA footage wherever it exists";
const key = (r: BlockRef) => `${r.section}:${r.i}`;
const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};

test("a direction is told from a question or a note", () => {
  for (const t of [DOC, "Use real footage here wherever it exists", "make the whole film feel like a newsreel", "Give it more energy — montage where it fits", "use NASA footage, and draw the rest of it please"]) assert.ok(isDirection(t), t);
  for (const t of ["What does this scene need?", "Hold the hatch shot longer here", "How much is left to record?", "fill it"]) assert.ok(!isDirection(t), t);
  assert.equal(namedAct("in act two", film), 1);
  assert.equal(namedAct("the third act", film), 2);
  assert.equal(namedAct("no act here", film), null);
});

test("the plan: where, the steps the crew can do with their shots, what it costs, and what it left out", () => {
  /* The canvas's own example direction, about act two. */
  const p = planDirection(film, DOC, "s3", NONE, CEIL);
  assert.equal(p.where, "Act 2, “Fiction first, then the signal”", "naming an act goes wider than the open scene");
  const act2 = new Set(film.sections.filter((s) => s.act === 1).map((s) => s.id));
  const want = planFill(film, null, NONE).scout.filter((r) => act2.has(r.section));
  assert.ok(want.length > 0);
  assert.deepEqual(p.steps, [{ kind: "scout", refs: want, label: `Scout looks for ${want.length} real shots — NASA, the archives, the news` }]);
  assert.deepEqual(p.leftOut, [], "the dissolves it asks for are already the video's rule");
  assert.equal(p.costUsd, CEIL, "Scout's ceiling, the most it can cost, as Fill shows it");
  assert.equal(planSays(p), `Here’s how I’d do that for Act 2, “Fiction first, then the signal” — 1 step. You can keep working while it runs.`);
  assert.equal(planHead(p), `${want.length} shots for the crew · up to $2.00`);

  /* Inside the open scene, unless it names somewhere wider. */
  const here = planDirection(film, "Use real footage here wherever it exists", "s5", NONE, CEIL);
  assert.equal(here.where, "“The man who wrote the dream”");
  assert.deepEqual(here.steps.map((s) => s.refs), [planFill(film, "s5", NONE).scout]);
  assert.equal(planDirection(film, "Use real footage everywhere, the whole video", "s5", NONE, CEIL).where, "the whole video");

  /* Drawing, when asked for: every drawn shot still empty there, Sketch's and the moods, in film order. */
  const draw = planDirection(film, "draw everything still empty in act one", null, NONE, CEIL);
  const act1 = new Set(film.sections.filter((s) => s.act === 0).map((s) => s.id));
  const f = planFill(film, null, NONE);
  assert.deepEqual(new Set(draw.steps[0].refs.map(key)), new Set([...f.draw, ...f.moods].filter((r) => act1.has(r.section)).map(key)));
  assert.equal(draw.costUsd, 0);
  assert.equal(planHead(draw), `${draw.steps[0].refs.length} shots for the crew · nothing to pay`);

  /* What isn't made here is said, and never answered with a stand-in. */
  const painted = planDirection(film, "make it painted", null, NONE, CEIL);
  /* A look for the whole film is the film's rule from now on (test/picture-look.test.ts): one step, and nothing left out. */
  assert.deepEqual([painted.steps, painted.leftOut], [[{ kind: "rule", refs: [], look: "painted", label: "Anything generated is painted from now on" }], []]);
  assert.equal(planSays(painted), "Here’s how I’d do that for the whole video — 1 step. You can keep working while it runs.");
  assert.deepEqual(planDirection(film, "Give it more energy — montage where it fits, with captions", null, NONE, CEIL).leftOut, ["a montage or a cut to music, which need a shot that can hold several pictures"], "captions are a rule now, a step and not left out");
  assert.deepEqual(planDirection(film, "show what Kepler dreamed, generated", null, NONE, CEIL).leftOut, ["generated pictures"]);

  /* A shot the crew is already on is left out of the plan. */
  const busy = new Set([key(want[0])]);
  assert.ok(!planDirection(film, DOC, null, busy, CEIL).steps[0].refs.some((r) => key(r) === key(want[0])));

  /* The canvas's words, every fixed piece. */
  for (const piece of ["Here’s how I’d do that for ", " — ", ". You can keep working while it runs.", "Scout looks for ", " — NASA, the archives, the news", "Sketch draws ", " still waiting for a picture", " for the crew", " · nothing to pay", "Go (Recommended)", "I couldn’t turn that into steps for ", "Done with “", " to approve", " to check", "Look through them now, one at a time.", "Going. You can keep working — the list below shows where it’s up to.", "Not now. The plan stays here if you change your mind — or say it differently.", "Working on it", "Hide — it keeps working"]) {
    assert.ok(studio.includes(piece), `the canvas says ${JSON.stringify(piece)}`);
  }
  assert.match(manual, /it answers with a plan: the steps, which shots, what it costs\. Press Go and carry on with anything else while the crew works through it, with the list beside the conversation showing where it’s up to\./);
});

test("in the conversation: a plan with Go; nothing to send is kept as a note", () => {
  const a = answer(film, plan.targetS, DOC, null, NONE, CEIL);
  assert.equal(a.offer?.kind, "direction");
  assert.deepEqual([a.offer!.head, a.offer!.yes, a.offer!.no, a.offer!.diff], [planHead(a.offer!.plan!), "Go (Recommended)", "Not now", "1 step"]);
  assert.equal(a.pin, false);
  assert.ok(!isDirection("make it painted"), "said like a note, it's a note — as in the canvas");
  const painted = answer(film, plan.targetS, "make it look like a painting", "s3", NONE, CEIL);
  assert.deepEqual([painted.offer, painted.pin, painted.about], [null, true, "s3"]);
  /* Inside a scene a look goes with what is generated there; with nothing to generate it says so, and where the film's look is set. */
  assert.equal(painted.says, "I couldn’t turn that into steps for “What he meant”. Nothing in “What he meant” is waiting to be generated, so there is nothing to make painted. For every generated picture from now on, set the look under Rules. It’s pinned on the scene.");
});

/** The worker's sending, as the press does it: drawing rows, and a Scout run with the shots as its beats. */
const sender = (db: D1Database, projectId: string, f: ReturnType<typeof filmFrom>, at: number, sent: Array<[BlockRef[], BlockRef[]]>): SendCrew => async (scout, draw) => {
  sent.push([scout, draw]);
  const drawingIds = draw.length ? await startDrawings(db, projectId, draw, at) : [];
  let runId: string | null = null;
  if (scout.length) {
    runId = await createRun(db, { projectId, trigger: "fill", brief: plan.claim }, at);
    await writeBeats(db, { runId, projectId, beats: fillBeats(f, scout) });
  }
  return { runId, drawingIds };
};

function verifiedFind(raw: DatabaseSync, runId: string, ref: BlockRef, at: number, n: number) {
  raw.prepare("INSERT INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, fetched_at) VALUES (?, ?, 'youtube', ?, ?, ?, ?, 0)")
    .run(`src${n}`, runId, `yt${n}`, `https://www.youtube.com/watch?v=yt${n}`, "Archive film", "Archive channel");
  raw.prepare(
    "INSERT INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) " +
      "VALUES (?, ?, ?, 'outside', ?, ?, ?, '[]', 10, 15, 'verified', 0, 0, ?)",
  ).run(`led${n}`, runId, `${runId}:${beatIdFor(ref)}`, `src${n}`, "the launch", "the launch", at);
}

test("ACCEPTANCE: a direction planned, Go pressed, worked through, and said done — once", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, p);

  /* Said: the plan, with Go. Nothing has been sent. */
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: CEIL, busy: now.busy }, "use NASA footage wherever it exists, and draw the rest", null, T0 + 1000);
  let talk = await filmTalk(db, id);
  const offer = talk.at(-1)!;
  assert.equal(offer.offer?.kind, "direction");
  assert.deepEqual(offer.offer!.plan!.steps.map((s) => s.kind), ["scout", "sketch"]);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_drawings").get() as { n: number }).n, 0, "nothing is spent or sent before Go");

  /* Go: the crew is sent for exactly the plan's shots, and the offer settles. */
  const out = await answerOffer(db, id, offer.id, true);
  assert.ok(out?.direction);
  const sent: Array<[BlockRef[], BlockRef[]]> = [];
  const did = await goDirection(db, id, out!.direction!.talkId, out!.direction!.plan, now.film, now.busy, sender(db, id, now.film, T0 + 2000, sent), T0 + 2000);
  assert.ok(did);
  assert.deepEqual(sent.map(([s, d]) => [s.map(key), d.map(key)]), [[offer.offer!.plan!.steps[0].refs.map(key), offer.offer!.plan!.steps[1].refs.map(key)]]);
  assert.equal((await filmTalk(db, id)).find((m) => m.id === offer.id)!.done, "Going. You can keep working — the list below shows where it’s up to.");

  /* Go again: the offer is spent, and nothing is sent twice. */
  const again = await answerOffer(db, id, offer.id, true);
  assert.equal(again?.direction, undefined);

  /* Where it's up to, read off the jobs: nothing finished yet. */
  now = await filmNow(db, id, p);
  const [d] = await filmDirections(db, id);
  let prog = directionProgress(d, now.runs, now.finds, now.drawings, T0 + 3000);
  assert.deepEqual(prog.steps.map((s) => [s.kind, s.finished, s.state]), [["scout", 0, "working"], ["sketch", 0, "working"]]);
  assert.equal(await settleDirections(db, id, now, T0 + 3000), 0, "not done, nothing said");

  /* Every drawing but one comes back; one fails. Scout finds one shot, then stops. */
  const drawIds = d.steps[1].drawingIds!;
  for (const [k, did2] of drawIds.entries()) {
    if (k === 0) raw.prepare("UPDATE film_drawings SET state = 'failed', why = 'no words' WHERE id = ?").run(did2);
    else raw.prepare("UPDATE film_drawings SET state = 'done', drawing = ? WHERE id = ?").run(JSON.stringify({ design: "quote", words: { text: "x", who: "" } }), did2);
  }
  const runId = d.steps[0].runId!;
  verifiedFind(raw, runId, d.steps[0].refs[0], T0 + 4000, 1);
  now = await filmNow(db, id, p);
  prog = directionProgress((await filmDirections(db, id))[0], now.runs, now.finds, now.drawings, T0 + 4000);
  assert.deepEqual(prog.steps.map((s) => [s.finished, s.of, s.state]), [[1, d.steps[0].refs.length, "working"], [drawIds.length, drawIds.length, "done"]], "a find counts the moment it lands");

  raw.prepare("UPDATE scout_runs SET status = 'done' WHERE id = ?").run(runId);
  now = await filmNow(db, id, p);
  /* Done: said once, with what came back and what didn't. */
  /* Two reads of the film at the same moment: one of them says it. */
  const both = await Promise.all([settleDirections(db, id, now, T0 + 5000), settleDirections(db, id, now, T0 + 5000)]);
  assert.equal(both[0] + both[1], 1, "said once, even by two reads at once");
  assert.equal(await settleDirections(db, id, now, T0 + 5001), 0, "and never again");
  talk = await filmTalk(db, id);
  const done = talk.at(-1)!;
  const missed = d.steps[0].refs.length - 1;
  assert.equal(
    done.text,
    `Done with “use NASA footage wherever it exists, and draw the rest”. ${drawIds.length - 1} pictures to approve, 1 find to check. ${missed} ${missed === 1 ? "shot" : "shots"} couldn’t be found — the board says what Scout tried; 1 shot couldn’t be drawn — the video page says why.`,
  );
  /* With the walk-through, the reel: the one shot Scout found and every shot that was drawn — not the one that failed, not the ones Scout missed. */
  const reelKey = (r: { section: string; i: number }) => `${r.section}:${r.i}`;
  const reel = [reelKey(d.steps[0].refs[0]), ...d.steps[1].refs.slice(1).map(reelKey)];
  assert.deepEqual(done.offer, { kind: "look", scene: null, head: "Look through them now, one at a time.", yes: "Walk me through (Recommended)", no: "Later", diff: `${drawIds.length} shots`, reel });
  assert.equal(new Set(reel).size, reel.length);
  assert.deepEqual(directionReel((await filmDirections(db, id))[0], now.runs, now.finds, now.drawings), reel);
  /* A direction that only switched a rule, or brought nothing back, has nothing to watch. */
  assert.deepEqual(directionReel({ ...d, steps: [{ kind: "rule", label: "x", refs: [] }] }, now.runs, now.finds, now.drawings), []);
  assert.deepEqual(directionReel(d, now.runs, [], []), []);
  /* A shot that came back two ways is in it once. */
  assert.equal(directionReel({ ...d, steps: [d.steps[0], d.steps[0]] }, now.runs, now.finds, now.drawings).length, 1);

  /* The list beside the conversation: working, then done, then cleared — and still there underneath. */
  const shown = (dd: Awaited<ReturnType<typeof filmDirections>>[number]) => ({ id: dd.id, text: dd.text, done: !!dd.doneAt, progress: directionProgress(dd, now.runs, now.finds, now.drawings, T0 + 5000) });
  const page = renderFilm({ projectId: id, title: "t", plan: p, rules: now.rules, talk, scope: null, direction: shown((await filmDirections(db, id))[0]) });
  assert.match(page, /class="film-direction"/);
  /* On the line it said: "Watch what it did", a link to the film that the player's script takes over, and the canvas's closing line waiting. */
  const csv = reel.join(",");
  assert.ok(page.includes(`<a class="talk-reel" data-reel="${csv}" href="/p/${id}/film?reel=${encodeURIComponent(csv)}"`), "the reel's shots, on the button");
  assert.match(page, /▶ <span class="reel-say">Watch what it did<\/span><span class="reel-len" data-content[^>]*><\/span><\/a><div class="reel-end" hidden[^>]*>That’s everything from that direction\. Approve what you like right in the video — or redo any of it\.<\/div>/);
  assert.match(page, /●<\/span><span data-content>Scout looks for \d+ real shots? — NASA, the archives, the news</, "the plan's steps, listed under it");
  assert.match(page, /●<\/span><span data-content>Sketch draws \d+ shots? still waiting for a picture</);
  assert.match(page, />Done</);
  assert.match(page, new RegExp(`${drawIds.length}/${drawIds.length}`));
  assert.match(page, /title="Clear"/);
  assert.ok(await clearDirection(db, id, d.id));
  assert.equal((await filmDirections(db, id))[0].cleared, true);
  assert.ok(!(await clearDirection(db, "someone-else", d.id)), "another video's direction isn't cleared here");
});

test("Go sends only what is still waiting, and Not now sends nothing", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, p);
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: CEIL, busy: now.busy }, "draw everything still empty in act one", null, 1000);
  const first = (await filmTalk(db, id)).at(-1)!;
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: CEIL, busy: now.busy }, "draw everything still empty in act one", null, 1100);
  const second = (await filmTalk(db, id)).at(-1)!;

  /* The first Go sends Sketch; the second plan's shots are all busy now, so its Go sends nothing and says so. */
  const sent: Array<[BlockRef[], BlockRef[]]> = [];
  const t0 = Date.now();
  await goDirection(db, id, first.id, first.offer!.plan!, now.film, now.busy, sender(db, id, now.film, t0, sent), t0);
  now = await filmNow(db, id, p);
  assert.deepEqual(stillToDo(second.offer!.plan!, now.film, now.busy), []);
  assert.equal(await goDirection(db, id, second.id, second.offer!.plan!, now.film, now.busy, sender(db, id, now.film, t0 + 10, sent), t0 + 10), null);
  assert.equal(sent.length, 1, "the crew is never sent twice");
  assert.equal((await filmTalk(db, id)).find((m) => m.id === second.id)!.done, "Nothing in that plan is still waiting — it’s been done since.");

  /* Not now: settled, nothing sent, the plan still in the conversation. */
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: CEIL, busy: now.busy }, DOC, null, 4000);
  const third = (await filmTalk(db, id)).at(-1)!;
  assert.deepEqual(await answerOffer(db, id, third.id, false), { go: null, scope: null });
  const settled = (await filmTalk(db, id)).find((m) => m.id === third.id)!;
  assert.equal(settled.done, "Not now. The plan stays here if you change your mind — or say it differently.");
  assert.ok(settled.offer?.plan, "the plan stays");
  assert.equal((await answerOffer(db, id, third.id, true))?.direction, undefined, "and a settled offer can't be pressed into Go later");
  assert.equal((await filmDirections(db, id)).length, 1);
});

test("a Scout run that died without saying so is read as stopped, so the direction still ends — and says what didn't come back", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, p);
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: CEIL, busy: now.busy }, DOC, null, T0);
  const offer = (await filmTalk(db, id)).at(-1)!;
  const long = Date.now() - RUN_STALE_MS - 1000;
  await goDirection(db, id, offer.id, offer.offer!.plan!, now.film, now.busy, sender(db, id, now.film, long, []), long);
  now = await filmNow(db, id, p);
  assert.equal((raw.prepare("SELECT status FROM scout_runs").get() as { status: string }).status, "queued", "the row still says it hasn't finished");
  assert.equal(now.runs[0].status, "failed", "and is read as failed");
  assert.equal(now.busy.size, 0, "its shots aren't with the crew any more");
  assert.equal(await settleDirections(db, id, now), 1);
  const n = offer.offer!.plan!.steps[0].refs.length;
  assert.equal((await filmTalk(db, id)).at(-1)!.text, `Done with “${DOC.slice(0, 60)}…”. ${n} shots couldn’t be found — the board says what Scout tried.`);
});
