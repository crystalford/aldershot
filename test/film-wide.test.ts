/**
 * THE FILM-WIDE RULES — the canvas's Rules tab, the three the player obeys.
 *
 * Acceptance in the person's terms: the film has a Rules tab; each rule is a
 * sentence with a switch; switch one and the film plays differently, switch
 * it back and it plays as it did; and saying it in the conversation ("captions
 * on") switches it too, and says so. Underneath: a switch is a new row and
 * never an update (invariant 6), nothing about a shot is stored (invariant 1),
 * and a rule that changes nothing is never claimed to have changed.
 *
 * What each rule does to the film is test/film-player.test.ts's.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filmFrom, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { getWide, isWideRule, keepAsks, setSign, setWide, WIDE_DEFAULT, WIDE_RULES, WIDE_TEXT, wideAsk, wideFrom, wideSays } from "../src/film-wide.ts";
import { changeSettings } from "../src/film-settings.ts";
import { answer } from "../src/film-talk.ts";
import { answerOffer, filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { planDirection, planHead, stillToDo } from "../src/film-direction.ts";
import { directionProgress, filmDirections, goDirection, settleDirections } from "../src/film-direction-store.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The canvas says film; the word is video now (decision 215). */
const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8").replace(/(?<!to )\b(f)ilm(s?)\b(?=[^"]*")/gi, (_, f, n) => (f === "F" ? "Video" : "video") + n);
const plan = sampleFilmPlan();
const film = filmFrom(plan, {});
const NONE: ReadonlySet<string> = new Set();
const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};
const rows = (raw: DatabaseSync) => (raw.prepare("SELECT COUNT(*) AS n FROM film_wide_rules").get() as { n: number }).n;

test("where the rules stand: the canvas's defaults, then the newest switch of each", () => {
  assert.deepEqual(wideFrom([]), { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: true, captions: false, strict: false, read: false, loop: false });
  /* The canvas's own defaults, read out of its `rule(id)`. */
  assert.match(studio, /credits: true, dissolve: true, captions: false/);
  assert.deepEqual(wideFrom([{ rule: "captions", on: true }, { rule: "dissolve", on: false }, { rule: "captions", on: false }, { rule: "captions", on: true }]), { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: false, captions: true, strict: false, read: false, loop: false });
  /* And the canvas's default for generated pictures and the facts: depict, which is not strict. */
  assert.match(studio, /genfacts: "depict"/);
  assert.deepEqual(wideFrom([{ rule: "budget", on: true }]), WIDE_DEFAULT, "a rule the video doesn't have changes nothing");
  assert.ok(isWideRule("credits") && !isWideRule("budget") && !isWideRule(undefined));
});

test("each rule is in the canvas's words", () => {
  /* Three rules are not the canvas's: "read" is the choosing research's (test/film-held.test.ts), "house" the owner's ask of 20 Dec (test/house.test.ts), and "joins" his of 21 Dec (test/film-joins.test.ts); "loop" is his too, of 25 Dec (test/film-loop.test.ts), and "pace" and "touches" of 26 Dec (test/film-flow.test.ts), "dates" of 29 Dec (test/video-about.test.ts), "age" of 1 Jan (test/film-age.test.ts), and "studio" of 1 Jan (test/film-studio.test.ts). */
  for (const id of WIDE_RULES.filter((r) => r !== "read" && r !== "voice" && r !== "camera" && r !== "house" && r !== "sections" && r !== "match" && r !== "score" && r !== "joins" && r !== "pace" && r !== "touches" && r !== "studio" && r !== "photos" && r !== "loop" && r !== "dates" && r !== "age")) {
    assert.ok(studio.includes(WIDE_TEXT[id].name), WIDE_TEXT[id].name);
    /* The line, or — for captions — the half of it that is true without an export. */
    for (const sentence of WIDE_TEXT[id].line.split(/(?<=\.) /)) assert.ok(studio.includes(sentence.replace(/\.$/, "")), sentence);
  }
});

test("a switch is a new row, never an update; switching to where it stands writes nothing", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  assert.deepEqual(await getWide(db, id), WIDE_DEFAULT, "a video nobody has switched anything on stands on the defaults");
  assert.equal(await setWide(db, id, "captions", true, 100), true);
  assert.equal(await setWide(db, id, "captions", true, 101), false, "already on");
  assert.equal(await setWide(db, id, "credits", true, 102), false, "on by default");
  assert.equal(rows(raw), 1);
  assert.equal(await setWide(db, id, "captions", false, 103), true);
  assert.equal(await setWide(db, id, "captions", true, 104), true);
  assert.equal(rows(raw), 3, "every switch is kept");
  assert.deepEqual(await getWide(db, id), { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: true, captions: true, strict: false, read: false, loop: false });
  assert.equal(await setWide(db, id, "budget" as never, true), false);
  /* Another film is untouched, and the film as it stands carries its rules. */
  const other = await openSampleFilm(db, "u2");
  assert.deepEqual(await getWide(db, other), WIDE_DEFAULT);
  assert.deepEqual((await filmNow(db, id, (await getFilmPlan(db, id))!)).wide, { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: true, captions: true, strict: false, read: false, loop: false });
});

test("the section titles are their own switch: no finish, name or house look moves them (decision 279)", async () => {
  const now = async (db: D1Database, id: string) => { const w = await getWide(db, id); return [w.house, w.sections]; };
  const ways: Array<[string, (db: D1Database, id: string) => Promise<unknown>]> = [
    ["a finish from Claude", (db, id) => changeSettings(db, id, { switches: {}, finish: "vivid" }, 900)],
    ["a finish in the script", (db, id) => keepAsks(db, id, { finish: "vivid" }, 900)],
    ["a name in the corner", (db, id) => setSign(db, id, "Chris", 900)],
    ["the house look", (db, id) => setWide(db, id, "house", true, 900)],
  ];
  for (const [what, turn] of ways) {
    const { db, raw } = fresh();
    /* Turned off on its own switch. */
    const a = await openSampleFilm(db, "u1");
    await setWide(db, a, "sections", false, 100); await setWide(db, a, "house", false, 101);
    await turn(db, a);
    assert.deepEqual(await now(db, a), [true, false], `${what} brought them back`);
    /* And a film from before there was one, whose house look was off. */
    const b = await openSampleFilm(db, "u2");
    raw.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, created_at) VALUES ('old', ?, 'house', 0, 100)").run(b);
    assert.deepEqual(await now(db, b), [false, false], "it had none, and has none");
    await turn(db, b);
    assert.deepEqual(await now(db, b), [true, false], `${what} gave an older video titles it didn't have`);
  }
  /* The house look off leaves them where they were. */
  const { db } = fresh(), id = await openSampleFilm(db, "u1");
  await setWide(db, id, "house", false, 100);
  assert.deepEqual(await now(db, id), [false, true]);
  assert.deepEqual(wideAsk("take the section titles off"), { rule: "sections", on: false });
});

test("a rule asked for in so many words, and not a question about one", () => {
  const asks: Array<[string, ReturnType<typeof wideAsk>]> = [
    ["captions on", { rule: "captions", on: true }],
    ["Add captions", { rule: "captions", on: true }],
    ["turn the subtitles off", { rule: "captions", on: false }],
    ["no captions", { rule: "captions", on: false }],
    ["credit them at the end", { rule: "credits", on: false }],
    ["roll the credits together", { rule: "credits", on: false }],
    ["credit every found shot on screen", { rule: "credits", on: true }],
    ["dissolve between sections", { rule: "dissolve", on: true }],
    ["don’t dissolve", { rule: "dissolve", on: false }],
    ["hard cuts everywhere", { rule: "dissolve", on: false }],
    ["check the facts", { rule: "facts", on: true }],
    ["Trace my claims", { rule: "facts", on: true }],
    ["stop checking the facts", { rule: "facts", on: false }],
    ["don’t check the facts", { rule: "facts", on: false }],
    ["does it check the facts?", null],
    ["the facts are in scene two", null],
    ["are the captions on?", null],
    ["what do the credits say", null],
    ["who gets a credit", null],
    ["fill it", null],
    ["Hold the hatch shot longer here", null],
  ];
  for (const [said, want] of asks) assert.deepEqual(wideAsk(said), want, said);
});

test("in the conversation: the rule is switched and said; already that way, nothing is switched", async () => {
  const on = answer(film, plan.targetS, "captions on", "s3", NONE, 2);
  assert.deepEqual(on.rule, { rule: "captions", on: true });
  assert.equal(on.says, "Captions are on for every spoken line. It’s a rule now, so you can switch it back under Rules.");
  assert.deepEqual([on.pin, on.offer, on.about], [false, null, null], "about the whole video, whichever scene is open; not a note");
  const already = answer(film, plan.targetS, "captions on", null, NONE, 2, { ...WIDE_DEFAULT, captions: true });
  assert.equal(already.rule, undefined);
  assert.equal(already.says, "Captions are on for every spoken line. It was already that way.");
  assert.equal(wideSays("credits", false, false), "Found shots are credited together at the end. It’s a rule now, so you can switch it back under Rules.");
  assert.equal(wideSays("dissolve", false, false), "The video cuts everywhere, with no dissolves. It’s a rule now, so you can switch it back under Rules.");

  /* Said to the film: stored, and the next read of the film has it. */
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, p);
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy, wide: now.wide }, "credit them at the end", null, 1000);
  now = await filmNow(db, id, p);
  assert.equal(now.wide.credits, false);
  assert.equal((await filmTalk(db, id)).at(-1)!.text, "Found shots are credited together at the end. It’s a rule now, so you can switch it back under Rules.");
  /* Said again: said to stand, and no second row. */
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy, wide: now.wide }, "credit them at the end", null, 2000);
  assert.equal(rows(raw), 1);
  assert.match((await filmTalk(db, id)).at(-1)!.text, /It was already that way\.$/);
});

test("in a direction: a rule is a step, in the canvas's words, only when it would change something", () => {
  const said = "Make the whole film feel like an old documentary, with captions";
  const p = planDirection(film, said, null, NONE, 2, { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: false, captions: false, strict: false, read: false, loop: false });
  const rules = p.steps.filter((s) => s.kind === "rule");
  assert.deepEqual(rules.map((s) => [s.label, s.rule, s.refs]), [
    ["Captions on every spoken line", { rule: "captions", on: true }, []],
    ["Dissolve between sections, like a broadcast documentary", { rule: "dissolve", on: true }, []],
  ]);
  for (const s of rules) assert.ok(studio.includes(s.label), s.label);
  assert.deepEqual(p.leftOut, []);
  /* Already that way: no step, and nothing claimed. */
  assert.deepEqual(planDirection(film, said, null, NONE, 2, { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: true, captions: true, strict: false, read: false, loop: false }).steps.filter((s) => s.kind === "rule"), []);
  /* Rules alone: the canvas's head, and nothing to pay. */
  const only = planDirection(film, "make everything with captions on, and with captions please", null, NONE, 2);
  assert.deepEqual(only.steps.map((s) => s.kind), ["rule"]);
  assert.equal(planHead(only), "Rule changes only · nothing to pay");
  assert.ok(studio.includes("Rule changes only"));
  /* By the time Go is pressed the rule may already stand: the step is dropped. */
  assert.deepEqual(stillToDo(only, film, NONE, WIDE_DEFAULT).map((s) => s.kind), ["rule"]);
  assert.deepEqual(stillToDo(only, film, NONE, { ...WIDE_DEFAULT, captions: true }), []);
});

test("ACCEPTANCE: a direction that only changes a rule — Go switches it, sends nobody, and is said done", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, p);
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy, wide: now.wide }, "make everything with captions on, and with captions please", null, 1000);
  const offer = (await filmTalk(db, id)).at(-1)!;
  assert.equal(offer.offer?.head, "Rule changes only · nothing to pay");
  assert.equal((await getWide(db, id)).captions, false, "nothing is switched before Go");

  const out = await answerOffer(db, id, offer.id, true);
  let sent = 0;
  const did = await goDirection(db, id, out!.direction!.talkId, out!.direction!.plan, now.film, now.busy, async () => { sent += 1; return { runId: null, drawingIds: [] }; }, 2000);
  assert.ok(did);
  assert.equal(sent, 0, "a rule is switched here; the crew isn't sent for nothing");
  assert.equal((await getWide(db, id)).captions, true);

  now = await filmNow(db, id, p);
  const d = (await filmDirections(db, id))[0];
  const prog = directionProgress(d, now.runs, now.finds, now.drawings);
  assert.deepEqual([prog.done, prog.rules, prog.steps.map((s) => [s.finished, s.of, s.state])], [true, 1, [[1, 1, "done"]]]);
  assert.equal(await settleDirections(db, id, { runs: now.runs, finds: now.finds, drawings: now.drawings }, 3000), 1);
  const done = (await filmTalk(db, id)).at(-1)!;
  assert.equal(done.text, "Done with “make everything with captions on, and with captions please”. 1 change to the rules.");
  assert.equal(done.offer, null, "nothing came back to look through");
  assert.ok(studio.includes(" change to the rules") && studio.includes(" changes to the rules"));

  /* Go pressed on the same plan again: the rule already stands, so nothing is done twice. */
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy }, "make everything with captions on, and with captions please", null, 4000);
  const again = (await filmTalk(db, id)).at(-1)!;
  const out2 = await answerOffer(db, id, again.id, true);
  assert.equal(await goDirection(db, id, out2!.direction!.talkId, out2!.direction!.plan, now.film, now.busy, async () => ({ runId: null, drawingIds: [] }), 5000), null);
});

test("the Rules lens: each rule with its switch, a form that says where it should stand next", () => {
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [], lens: "rules", wide: { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: false, captions: false, strict: false, read: false, loop: false } });
  const main = html.split('<div class="film-main">')[1].split('<script type="module">')[0];
  for (const id of WIDE_RULES) {
    assert.ok(main.includes(WIDE_TEXT[id].name) && main.includes(WIDE_TEXT[id].line), id);
    /* "Generated pictures and the facts" is a choice of two, pinned in test/film-strict.test.ts. */
    if (id === "strict") continue;
    const form = new RegExp(`<form method="post" action="/p/p1/film/wide/${id}"[^>]*>\\s*<input type="hidden" name="on" value="([01])">\\s*<button type="submit" role="switch" aria-checked="(true|false)"[^>]*title="([^"]+)"`).exec(main);
    assert.ok(form, `${id} has its switch`);
    const on = id === "voice" || id === "camera" || id === "credits" || id === "house" || id === "sections" || id === "score" || id === "joins" || id === "pace" || id === "touches" || id === "studio" || id === "photos";
    assert.deepEqual([form![1], form![2], form![3]], on ? ["0", "true", "On — switch off"] : ["1", "false", "Off — switch on"], id);
  }
  /* And six more forms: how the captions look (test/film-captions-look.test.ts), the name in the corner (test/film-sign.test.ts), how anything generated looks, a choice of five (test/picture-look.test.ts), the finish, a choice of six (test/film-match.test.ts), and how much room is left after a line, a choice of three (test/film-rhythm.test.ts), and what a running count counts (test/film-count.test.ts). */
  assert.equal((main.match(/<form /g) ?? []).length, WIDE_RULES.length + 6, "the film-wide rules, the look, how the captions look, the finish, the name in the corner, the room after a line, the running count, and no switch for one that does nothing yet");
  /* The lens bar says which is open, and the film's scenes are not under Rules. */
  assert.match(main, /<a href="\/p\/p1\/film\?lens=rules"[^>]*aria-current="page"[^>]*>Rules<\/a>/);
  assert.doesNotMatch(main, /<details/);
  /* The conversation and the player stay beside it, and the player plays by the rules as they stand. */
  assert.ok(/class="film-talk( film-talk-new)?" id="talk"/.test(html) && html.includes('id="film-play"'));
  const play = JSON.parse(/<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(html)![1]);
  assert.ok(play.shots.every((s: { tin: string }) => s.tin === "cut"), "dissolve is off, so every shot cuts");
  /* The Film lens is the default, with the bar on it. */
  const filmHtml = renderFilm({ projectId: "p1", title: "t", plan, rules: [] });
  assert.match(filmHtml, /<a href="\/p\/p1\/film"[^>]*aria-current="page"[^>]*><span aria-hidden="true".*?<\/span>Storyboard<\/a>/);
  assert.ok(filmHtml.includes("<details"));
  const def = JSON.parse(/<script type="application\/json" class="film-play" id="film-play">([\s\S]*?)<\/script>/.exec(filmHtml)![1]);
  assert.ok(def.shots.some((s: { tin: string }) => s.tin === "dissolve"), "on by default");
});

test("said in the conversation, the film starts checking its facts — and the Argument tab is there on the next page", async () => {
  const { db } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  let now = await filmNow(db, id, p);
  assert.equal(answer(now.film, p.targetS, "check the facts", null, NONE, 2, now.wide).says, "The video checks its facts: every claim is traced to a source. It’s a rule now, so you can switch it back under Rules.");
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy, wide: now.wide }, "check the facts", null, 1000);
  now = await filmNow(db, id, p);
  assert.equal(now.wide.facts, true);
  assert.match(renderFilm({ projectId: id, title: "t", plan: p, rules: now.rules, wide: now.wide }), />Argument<\/a>/);
  await sayToFilm(db, id, { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy, wide: now.wide }, "stop checking the facts", null, 2000);
  assert.equal((await filmNow(db, id, p)).wide.facts, false);
  assert.equal((await filmTalk(db, id)).at(-1)!.text, "The video doesn’t ask about sources. It’s a rule now, so you can switch it back under Rules.");
});
