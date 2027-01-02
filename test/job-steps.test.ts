/**
 * PROGRESS YOU CAN WATCH (src/job-steps.ts; the upgrade list's seventh swing).
 *
 * Every slow job says its step as it goes, with a measured count where there
 * is one, and the page that shows it is live while it runs, so nobody looks
 * at a sentence that says "a few minutes" or at a bare spinner. These pin:
 * the step written to the job's row and read back; each slow job saying its
 * steps in order with counts that end at the total; drawings made several at
 * once while paid pictures stay one at a time; each page showing the step and
 * keeping itself live; and every job in the queue declaring how it shows
 * progress, so a new one can't arrive silent.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, schema } from "./helpers/fake-d1.ts";
import { filmAtWork, FILM_LEADS, jobNow, stampOf, stepper, type JobNow } from "../src/job-steps.ts";
import { priceAngles } from "../src/angles.ts";
import { directFilm, stageShots } from "../src/film-director.ts";
import { DRAW_AT_ONCE, DRAW_STEPS, runFilmDraw, type Choose } from "../src/film-drawings.ts";
import { createFilmFromScript, filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { SCOUT_STEPS } from "../src/scout-job.ts";
import { workLine, forHowLong } from "../src/ui/pages/at-work.ts";
import { renderPlan } from "../src/ui/pages/plan.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { renderBoard, SCOUT_OUT } from "../src/ui/pages/board.ts";
import { STAGE_STEPS } from "../src/film-direct-run.ts";

const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
const job = (raw: DatabaseSync, id: string, type: string, ref: string, state: string, at: number) =>
  raw.prepare("INSERT INTO jobs (id, user_id, type, ref_id, state, pct, created_at) VALUES (?, 'u1', ?, ?, ?, 0, ?)").run(id, type, ref, state, at);

test("a step is written to the job's row with its count and a percentage from the same count, and read back", async () => {
  const { raw, db } = fresh();
  job(raw, "j1", "draw", "p1", "running", 1);
  const say = stepper(db, "j1", 10, 90);
  await say("Drawing: 3 of 4 shots done.", 3, 4);
  const now = await jobNow(db, "draw", "p1");
  assert.deepEqual([now.running, now.step, now.pct], [true, "Drawing: 3 of 4 shots done.", 70]);
  await say("Reading.");
  assert.equal((await jobNow(db, "draw", "p1")).pct, 10, "a step with no count sits at the start of its stretch");
  /* A finished job stays finished: a step written after it can't bring it back. */
  raw.prepare("UPDATE jobs SET state = 'ready' WHERE id = 'j1'").run();
  await say("Drawing: 4 of 4 shots done.", 4, 4);
  assert.equal((await jobNow(db, "draw", "p1")).running, false);
  assert.equal(stampOf(await jobNow(db, "draw", "p1")), "-");
  assert.notEqual(stampOf({ running: true, step: "a", pct: 10, failed: null, since: 1 }), stampOf({ running: true, step: "b", pct: 10, failed: null, since: 1 }), "a new step is a new stamp");
});

test("the loop says how many beats it has looked for, ending at all of them", async () => {
  const seen: Array<[number, number]> = [];
  const angles = [
    { claim: "a", take: "", why: "", beats: [{ role: "subject", name: "1", need: "x" }, { role: "subject", name: "2", need: "y" }] },
    { claim: "b", take: "", why: "", beats: [{ role: "subject", name: "3", need: "y" }, { role: "subject", name: "4", need: "z" }] },
  ];
  await priceAngles(angles as never, async () => true, (d, t) => void seen.push([d, t]));
  assert.deepEqual(seen.map(([, t]) => t), [3, 3, 3], "a need asked twice is counted once");
  assert.deepEqual(seen.map(([d]) => d).sort(), [1, 2, 3]);
  const q = readFileSync("src/queue.ts", "utf8");
  assert.match(q, /await loopStep\(env, msg\.userId, msg\.planId, stepper\(env\.DB, msg\.jobId, 5, 95\)\);/);
});

test("the director says the shots chosen so far as he reads, then the placing, ending at the total", async () => {
  const { db } = fresh();
  const script = Array.from({ length: 3 }, (_, k) => `# Scene ${k + 1}\n\n` + Array.from({ length: 20 }, (_, i) => `Line ${k}-${i} of the film is said here.`).join("\n\n")).join("\n\n");
  const id = await createFilmFromScript(db, "u1", { title: "Long", script });
  const film = (await filmNow(db, id, (await getFilmPlan(db, id))!)).film;
  const shots = stageShots(film);
  assert.ok(shots.length > 40, `${shots.length} shots: more than one part`);
  const said: Array<[string, number, number]> = [];
  await directFilm(
    async (_s, user) => ({ response: { shots: shots.filter((s) => user.includes(s.line.slice(0, 18))).map((s) => ({ shot: s.id, show: "draw", what: `for ${s.id}` })) } }),
    film,
    { depict: false },
    async () => {},
    async (step, done, total) => void said.push([step, done, total]),
  );
  const reading = said.filter((s) => s[0] === "reading");
  assert.ok(reading.length >= 2, "a step for each part");
  assert.equal(reading[0][1], 0);
  assert.ok(reading[1][1] > 0 && reading[1][1] < reading[1][2]);
  const last = said[said.length - 1];
  assert.deepEqual([last[0], last[1] === last[2]], ["placing", true]);
  assert.match(STAGE_STEPS.reading(0, 120), /Reading the script to choose what each of 120 shots shows\./);
  assert.match(STAGE_STEPS.reading(40, 120), /40 of 120 shots chosen/);
});

test("Sketch draws several shots at once, never more than DRAW_AT_ONCE, and counts each as it lands", async () => {
  const { raw, db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const film0 = (await filmNow(db, id, (await getFilmPlan(db, id))!)).film;
  const sketches = film0.sections.flatMap((s) => s.blocks.map((b, i) => ({ s: s.id, i, kind: b.picture.kind }))).filter((x) => x.kind === "sketch");
  assert.ok(sketches.length >= 3, `${sketches.length} drawn shots in the sample`);
  sketches.forEach((x, k) => raw.prepare("INSERT INTO film_drawings (id, project_id, section, block, state, created_at) VALUES (?, ?, ?, ?, 'drawing', ?)").run(`w${k}`, id, x.s, x.i, 1000 + k));
  const film = (await filmNow(db, id, (await getFilmPlan(db, id))!)).film;
  let at = 0, most = 0;
  const choose: Choose = async () => {
    at += 1;
    most = Math.max(most, at);
    await new Promise((r) => setTimeout(r, 5));
    at -= 1;
    return { drawing: { design: "path" as const, words: { from: "Here", to: "There", caption: "", miss: "no" } }, model: "m" };
  };
  const said: Array<[string, number, number]> = [];
  const out = await runFilmDraw({ DB: db }, "u1", id, sketches.map((_, k) => `w${k}`), film, choose, undefined, async (step, d, t) => void said.push([step, d!, t!]));
  assert.deepEqual(out, { drawn: sketches.length, failed: 0 });
  assert.equal(most, Math.min(DRAW_AT_ONCE, sketches.length), "as many at once as allowed, and no more");
  assert.deepEqual(said[0], [DRAW_STEPS.drawing(0, sketches.length), 0, sketches.length], "said before the first lands");
  assert.deepEqual(said[said.length - 1], [DRAW_STEPS.drawing(sketches.length, sketches.length), sketches.length, sketches.length], "and ends at all of them");
});

test("Scout says each phase in words, with the run's own counts", () => {
  assert.equal(SCOUT_STEPS.search(1, 0), "Searching: 1 search so far, 0 sources read.");
  assert.equal(SCOUT_STEPS.scan(12, 5), "Reading what the searches found: 5 sources read after 12 searches.");
  assert.equal(SCOUT_STEPS.expand(1), "Writing searches for 1 thing to find.");
  const src = readFileSync("src/scout-job.ts", "utf8");
  for (const p of ["decompose", "expand", "search", "scan", "verify", "snowball"]) assert.match(src, new RegExp(`p === "${p}" \\? SCOUT_STEPS\\.${p}\\(`), `the ${p} phase says its step`);
  assert.match(readFileSync("src/queue.ts", "utf8"), /\}, stepper\(env\.DB, msg\.jobId, 0, 0\)\);\s*if \(hasMoreToDo\(next\)\)/);
});

const ON: JobNow = { running: true, step: "Drawing: 3 of 9 shots done.", pct: 33, failed: null, since: 1000 };

test("a line at work: who, the step, how long, and a bar only for a counted step", () => {
  const line = workLine("Sketch is at work.", ON, 61_000);
  assert.match(line, /Sketch is at work\.<\/span> Drawing: 3 of 9 shots done\./);
  assert.match(line, /data-since="1000"[^>]*>\(for 1 minute\)/);
  assert.match(line, /width:33%/);
  assert.doesNotMatch(workLine("Scout is out.", { ...ON, pct: 0 }, 2000), /width:\d+%/, "no bar for a step nobody can count");
  assert.equal(forHowLong(null, 5), "");
  assert.equal(forHowLong(0 || 1000, 1000 + 95_000), "for 1 minute", "whole minutes, so 95 seconds isn't two");
  assert.equal(forHowLong(0 || 1000, 1000 + 1000), "for 1 second");
});

test("the plan page, the film page and the Scout board each show the step, and keep themselves live while it runs", async () => {
  const base = { id: "p1", topic: "t", claim: "c", state: "beats", projectId: null, beats: [{ id: "b", role: "subject", name: "n", need: "x", kept: true, found: 0, backed: null, gap: null, byUser: false, advice: null }] };
  const plan = renderPlan({ ...base, loop: null, loopRun: ON, live: { stamp: "s1", waiting: true }, now: 2000 } as never);
  assert.match(plan, /id="film-live" data-stamp="s1" data-waiting="1" data-url="\/plan\/p1\/stamp"/);
  assert.match(plan, /<script type="module">/);
  assert.match(plan, /Drawing: 3 of 9 shots done\./);
  assert.doesNotMatch(renderPlan({ ...base, loop: null } as never), /film-live/, "no stamp given, nothing asked for");

  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, p);
  const film = renderFilm({ projectId: id, title: "t", plan: p, rules: now.rules, atWork: [{ lead: FILM_LEADS.draw, job: ON }], at: 2000 });
  assert.match(film, /data-at-work[\s\S]*?Sketch is at work\.<\/span> Drawing: 3 of 9 shots done\./);

  const board = renderBoard({ projectId: "p1", beats: [], verifiedMoments: 0, crowdRows: 0, scoutNow: { ...ON, step: SCOUT_STEPS.search(3, 1) }, live: { stamp: "b1", waiting: true }, now: 2000 } as never);
  assert.match(board, /data-url="\/p\/p1\/scout\/stamp"/);
  assert.ok(board.includes(`${SCOUT_OUT}</span> Searching: 3 searches so far, 1 source read.`));
  assert.match(board, /<script type="module">/);
  assert.equal(readFileSync("src/ui/pages/board.ts", "utf8").match(/\(live \? liveScript\(\) : ""\)/g)?.length, 2, "both of the board's ways out keep it live");
  assert.doesNotMatch(renderBoard({ projectId: "p1", beats: [], verifiedMoments: 0, crowdRows: 0 } as never), /film-live|Scout is out/);
  /* The header's word follows his job: working while it runs, even on a run once stopped; not running when it isn't. */
  const meta = (scoutNow: JobNow | undefined, stopped: boolean) => /against the source\. (He [^<]+)</.exec(renderBoard({ projectId: "p1", beats: [{ id: "b", role: "subject", name: "n", behaviour: "x", needMin: 1, rows: [], queriesTried: 0 }], verifiedMoments: 0, crowdRows: 0, stopped, scoutNow } as never))?.[1];
  assert.equal(meta(ON, true), "He is still looking.");
  assert.equal(meta({ ...ON, running: false }, false), "He isn’t looking now.");
  assert.equal(meta({ ...ON, running: false }, true), "He has finished looking.");
  assert.equal(meta(undefined, false), "He is still looking.", "with no job read, as it was");
});

test("who is at work on a film: only what is running, Scout on the film's newest run", async () => {
  const { raw, db } = fresh();
  assert.deepEqual(await filmAtWork(db, "p1"), []);
  raw.prepare("INSERT INTO scout_runs (id, project_id, trigger, created_at) VALUES ('r-old', 'p1', 'fill', 1), ('r-new', 'p1', 'fill', 2)").run();
  job(raw, "j1", "scout", "r-old", "running", 1);
  job(raw, "j2", "scout", "r-new", "running", 2);
  job(raw, "j3", "draw", "p1", "ready", 3);
  job(raw, "j4", "stage", "p1", "queued", 4);
  job(raw, "j5", "draw", "p2", "running", 5);
  const at = await filmAtWork(db, "p1");
  assert.deepEqual(at.map((w) => w.lead), [FILM_LEADS.scout, FILM_LEADS.stage]);
  assert.equal(at[1].job.step, "Waiting to start.");
  raw.prepare("UPDATE jobs SET state = 'ready' WHERE id = 'j2'").run();
  assert.deepEqual((await filmAtWork(db, "p1")).map((w) => w.lead), [FILM_LEADS.stage], "an older run's job isn't the film's Scout");
});

/*
 * EVERY JOB SAYS HOW IT SHOWS PROGRESS. A job in the queue is either one that
 * reports its steps, in the code named here, or one that is quick by nature,
 * with the reason. A new case in the queue that is neither fails this test.
 */
const STEPS: Record<string, { in: string } | { quick: string }> = {
  transcribe: { in: "src/ingest.ts" },
  score: { in: "src/begin.ts" },
  "short-render": { in: "src/short-render.ts" },
  render: { in: "src/render-job.ts" },
  proxy: { in: "src/queue.ts" },
  scout: { in: "src/scout-job.ts" },
  align: { in: "src/queue.ts" },
  judge: { in: "src/queue.ts" },
  loop: { in: "src/loop-run.ts" },
  stage: { in: "src/film-direct-run.ts" },
  scene: { in: "src/scene-write.ts" },
  "film-draw": { in: "src/film-drawings.ts" },
  "film-render": { in: "src/film-render.ts" },
  "film-short": { in: "src/film-short-make.ts" },
  "film-part": { in: "src/film-long.ts" },
  "film-check": { in: "src/film-check.ts" },
  sound: { in: "src/moment-sound.ts" },
  take: { quick: "one recorded line, checked against its words: seconds" },
  "film-take": { quick: "one recorded line, checked against its words: seconds" },
  "film-depth": { quick: "one picture's depth, one model call" },
  "film-words": { in: "src/queue.ts" },
  "film-lift": { in: "src/queue.ts" },
  "film-trim": { in: "src/queue.ts" },
  "film-straight": { in: "src/queue.ts" },
  "film-sound": { in: "src/queue.ts" },
  "film-page": { in: "src/queue.ts" },
  "film-frame": { in: "src/queue.ts" },
  "film-read": { in: "src/queue.ts" },
  "film-faces": { in: "src/queue.ts" },
  "film-names": { in: "src/queue.ts" },
  "film-light": { in: "src/queue.ts" },
  "film-places": { in: "src/queue.ts" },
  "film-poses": { in: "src/queue.ts" },
  "film-rant": { in: "src/queue.ts" },
  "film-open": { in: "src/queue.ts" },
  "film-piece": { in: "src/queue.ts" },
  "film-backtalk": { in: "src/queue.ts" },
  "seen": { in: "src/queue.ts" },
  "film-reel": { in: "src/film-reels.ts" },
  "film-rhythm": { in: "src/film-rhythm-store.ts" },
  "film-voice-search": { quick: "one question to the Library of Congress; the page says it is being asked (src/ui/pages/film-voices.ts, VOICES_WAIT)" },
  "mail-draft": { quick: "one question to Claude, a few seconds; the Mail page says it is being written (src/ui/pages/mail.ts, MAIL_WORDS.writing)" },
  pile: { quick: "one question to Claude, a few minutes for a big pile; the page says it is being sorted and for how long (src/ui/pages/pile.ts, PILE.wait)" },
  "film-hunt": { quick: "one question to Claude at a time, seconds each; the shot says which step he is on (src/film-hunt-send.ts, huntSays)" },
  "film-said": { quick: "one question to Claude with its web search on, up to a minute; the shot says it is being looked for (src/ui/pages/film-shot.ts, SAID_WAIT)" },
  "said-subject": { in: "src/said-by-year.ts" },
  "film-original": { quick: "captions that are here already are compared, a second or two for a whole film; the page says which step each clip is on (src/ui/pages/film-originals.ts)" },
  "film-voice": { in: "src/film-voices.ts" },
  "film-reel-see": { in: "src/film-reel-see.ts" },
  "film-look": { quick: "one shot of a few seconds, under a minute; the line under the picture says it is being made (src/ui/pages/film-player.ts)" },
  "film-tempo": { quick: "one music file listened to once" },
  reactions: { quick: "one model call over a transcript already read" },
  outline: { quick: "one model call over a transcript already read" },
};

test("every job in the queue reports its steps, or is quick and says why", () => {
  const q = readFileSync("src/queue.ts", "utf8");
  const cases = [...q.matchAll(/\n {4}case "([a-z-]+)":/g)].map((m) => m[1]);
  assert.ok(cases.length >= 19);
  for (const c of cases) {
    const how = STEPS[c];
    assert.ok(how, `the job "${c}" doesn't say how it shows progress: add it to STEPS, with where its steps are said or why it is quick`);
    if ("in" in how) assert.match(readFileSync(how.in, "utf8"), /\badvance\(|\bsay\(|\bstepper\(|onProgress/, `${c}: no step is said in ${how.in}`);
  }
  for (const k of Object.keys(STEPS)) assert.ok(cases.includes(k), `STEPS names "${k}", which the queue no longer has`);
});
