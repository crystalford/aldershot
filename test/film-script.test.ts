/**
 * A FILM FROM YOUR OWN SCRIPT.
 *
 * Acceptance in the person's terms: paste the words you'll say, press one
 * button, and you are in a film of your own — its scenes named, its shots
 * timed by how long they take to say, every line waiting for your voice and
 * every picture waiting to be drawn. Underneath: not one word of the script
 * is changed, dropped or moved (invariant 10); lengths are targets worked out
 * from the words, never timestamps (invariant 2); nothing is invented to fill
 * a field; and a script that can't be laid out says why and writes nothing.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { SCENE_S, SCRIPT_MAX, ScriptError, SHOT_S, scriptToPlan, sentences } from "../src/film-script.ts";
import { computeFilm, MIN_BLOCK_S, WORDS_PER_S } from "../src/film-plan.ts";
import { createFilmFromScript, filmNow, getFilmPlan, listFilms } from "../src/film-store.ts";
import { planFill, sectionNeed } from "../src/film-needs.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { renderFilmNew } from "../src/ui/pages/film-new.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const words = (t: string) => t.split(/\s+/).filter(Boolean);
/** N sentences of about `w` words each, each one different. */
const para = (tag: string, n: number, w = 12) =>
  Array.from({ length: n }, (_, i) => `${tag[0].toUpperCase()}${tag.slice(1)} sentence ${i + 1} ${Array.from({ length: w - 3 }, (_, k) => `w${k}`).join(" ")}.`).join(" ");
const said = (plan: ReturnType<typeof scriptToPlan>) => plan.sections.flatMap((s) => s.blocks.map((b) => b.sound.text)).join(" ");

const ESSAY = `# The hook

He said it like a throwaway. I think it’s the whole story: the space age wasn’t just broadcast. It was produced.

Why did a rocket need a television studio? Dr. von Braun went on Disney’s show in 1955, three years before N.A.S.A. existed!

# A second scene, named by its heading

A second scene, one line long.`;

test("not one word is changed, dropped or moved", () => {
  const plan = scriptToPlan({ title: "My film", script: ESSAY });
  const body = ESSAY.split("\n").filter((l) => !l.startsWith("#")).join(" ");
  assert.deepEqual(words(said(plan)), words(body));
  /* And a long one with no headings at all. */
  const long = Array.from({ length: 30 }, (_, i) => para(`p${i}`, 5)).join("\n\n");
  assert.deepEqual(words(said(scriptToPlan({ title: "t", script: long }))), words(long));
});

test("sentences: split where one ends and the next begins, and not after a title or an initial", () => {
  assert.deepEqual(sentences("One. Two! Three? “Four,” she said. Five"), ["One.", "Two!", "Three?", "“Four,” she said.", "Five"]);
  assert.deepEqual(sentences("Dr. von Braun met J. Edgar Hoover. It went badly."), ["Dr. von Braun met J. Edgar Hoover.", "It went badly."]);
  assert.deepEqual(sentences("It cost 3.5 million. Take e.g. Mars. Then stop."), ["It cost 3.5 million.", "Take e.g. Mars.", "Then stop."]);
  assert.deepEqual(sentences("  spread\nover   lines.  Next one.  "), ["spread over lines.", "Next one."]);
  assert.deepEqual(sentences(""), []);
});

test("headings name the scenes; a scene's question is one it asks, and none is invented", () => {
  const plan = scriptToPlan({ title: "My film", script: ESSAY });
  assert.deepEqual(plan.sections.map((s) => s.title), ["The hook", "A second scene, named by its heading"]);
  assert.deepEqual(plan.sections.map((s) => s.id), ["s1", "s2"]);
  assert.deepEqual(plan.sections[0].question, { kind: "raises", text: "Why did a rocket need a television studio?" });
  assert.deepEqual(plan.sections[1].question, { kind: "answers", text: "" }, "no question asked, none made up");
  /* What somebody in a clip asks is theirs, and not what the scene is about. */
  const theirs = scriptToPlan({ title: "t", script: '# One\n\nHe sat down.\n\n"Does she have to do this every morning?"\n[clip: Her mother | https://www.youtube.com/watch?v=abcdefghijk | 0:02-0:05 | P | public domain | own sound]' });
  assert.deepEqual(theirs.sections[0].question, { kind: "answers", text: "" });
  /* One level of heading: scenes, in one act named after the film. */
  assert.deepEqual([plan.acts, plan.sections.map((s) => s.act)], [["My film"], [0, 0]]);
  /* Two levels: the top one is the act, and words straight under it are a scene named by how they start. */
  const deep = scriptToPlan({ title: "My film", script: "# Part one\n\nStraight under the act.\n\n## Disney\nFirst words here.\n\n# Part two\n## The bill\nSecond words here." });
  assert.deepEqual([deep.acts, deep.sections.map((s) => [s.title, s.act])], [["Part one", "Part two"], [["Straight under the act", 0], ["Disney", 0], ["The bill", 1]]]);
});

test("acts: a line that says so starts one; words before the first are an act named after the film; an empty act is not kept", () => {
  const plan = scriptToPlan({
    title: "My film",
    script: "Before any act, a cold open.\n\nAct 1: The promise\n\n# Disney\n\nA line.\n\nACT TWO — The bill\n\nAct 3: Nothing under it\n\nAct 4: The close\nThe last line.",
  });
  assert.deepEqual(plan.acts, ["My film", "The promise", "The close"], "act two and three have no scene of their own");
  assert.deepEqual(plan.sections.map((s) => [s.title, plan.acts[s.act]]), [["Before any act, a cold open", "My film"], ["Disney", "The promise"], ["The last line", "The close"]]);
  /* A sentence that happens to start with the word is a sentence. */
  const prose = scriptToPlan({ title: "t", script: "Act one of this story is a long sentence that runs well past a dozen words and is not a heading at all." });
  assert.deepEqual(prose.acts, ["t"]);
});

test("with no headings: paragraphs gathered into scenes of about a minute and a half, never splitting one, named by how they start", () => {
  /* Each paragraph is 5 × 12 words = 24s. Four make 96s, past SCENE_S. */
  const script = Array.from({ length: 9 }, (_, i) => para(`p${i}`, 5)).join("\n\n");
  const plan = scriptToPlan({ title: "t", script });
  const film = computeFilm(plan);
  assert.deepEqual(film.sections.map((s) => s.durS), [96, 96, 24]);
  for (const s of film.sections.slice(0, -1)) assert.ok(s.durS >= SCENE_S, "a scene closes only once it has run that long");
  assert.deepEqual(plan.sections.map((s) => s.title), ["P0 sentence 1 w0 w1 w2…", "P4 sentence 1 w0 w1 w2…", "P8 sentence 1 w0 w1 w2…"]);
  /* With headings, only a heading closes a scene, however long it runs. */
  const headed = scriptToPlan({ title: "t", script: `# One\n\n${script}\n\n# Two\n\nShort.` });
  assert.deepEqual(computeFilm(headed).sections.map((s) => [s.title, s.durS]), [["One", 216], ["Two", 2]]);
  /* A paragraph is never split across scenes: each scene starts at a paragraph's first sentence. */
  for (const s of plan.sections) assert.match(s.blocks[0].sound.text, /^P\d sentence 1 /);
});

test("shots: sentences said together, up to about eighteen seconds, never across a paragraph; each timed by its words", () => {
  const plan = scriptToPlan({ title: "t", script: `${para("a", 5)}\n\n${para("b", 1)}\n\nOk.` });
  const blocks = plan.sections.flatMap((s) => s.blocks);
  /* 12-word sentences: three are 36 words (14.4s), a fourth would pass 18s. */
  assert.deepEqual(blocks.map((b) => words(b.sound.text).length), [36, 24, 12, 1]);
  for (const b of blocks) {
    const n = words(b.sound.text).length;
    assert.equal(b.dur, Math.max(MIN_BLOCK_S, Math.round(n / WORDS_PER_S)), "its length is its words at the plan's pace");
    assert.ok(n / WORDS_PER_S <= SHOT_S);
    assert.deepEqual([b.sound.mode, b.sound.status], ["vo", "draft"], "your line, not yet in your voice");
    assert.deepEqual([b.picture.kind, b.picture.status], ["sketch", "have"], "every shot starts as a sketch");
  }
  assert.equal(blocks[3].dur, MIN_BLOCK_S, "one word still holds for the shortest a shot can be");
  assert.equal(blocks[0].picture.what, "A drawing for “A sentence 1 w0 w1 w2 w3 w4…”", "described only as being for its line");
  assert.equal(blocks[3].picture.what, "A drawing for “Ok”");
  /* One sentence longer than a shot is still one shot: a sentence is never cut. */
  const one = scriptToPlan({ title: "t", script: `${Array.from({ length: 80 }, (_, i) => `w${i}`).join(" ")}.` });
  assert.equal(one.sections[0].blocks.length, 1);
  assert.equal(one.sections[0].blocks[0].dur, 32);
});

test("what it asks for is the script as written: its own length to the minute above, the claim or the name", () => {
  const plan = scriptToPlan({ title: "  My film  ", script: para("a", 20) });
  const film = computeFilm(plan);
  assert.equal(film.totalS, 94, "six shots of 36 words (14s) and one of 24 (10s)");
  assert.equal(plan.targetS, 120);
  assert.ok(film.overS <= 0, "a video laid out from its script is never over what was asked");
  assert.equal(plan.claim, "My film");
  assert.equal(scriptToPlan({ title: "t", claim: " NASA is a medium ", script: "A line." }).claim, "NASA is a medium");
  assert.equal(scriptToPlan({ title: "t", script: "A line." }).targetS, 60);
});

test("a script that can't be laid out says why, as a sentence", () => {
  const why = (input: Parameters<typeof scriptToPlan>[0]) => {
    try { scriptToPlan(input); } catch (e) { assert.ok(e instanceof ScriptError); return (e as Error).message; }
    return null;
  };
  assert.equal(why({ title: " ", script: "A line." }), "Give the video a name.");
  assert.equal(why({ title: "t", script: "  \n\n " }), "There’s nothing to lay out yet. Paste the words you’ll say.");
  assert.equal(why({ title: "t", script: "# Only\n\n# Headings" }), "There’s nothing to lay out yet. Paste the words you’ll say.");
  assert.equal(why({ title: "t", script: "x".repeat(SCRIPT_MAX + 1) }), "That’s longer than one video takes — about three hours of speech. Paste a shorter script.");
  assert.equal(why({ title: "t", script: "A line." }), null);
});

test("ACCEPTANCE: pasted, it is a film of your own — listed, drawn, and with everything left to do said", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const count = (t: string) => (raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;

  /* Can't be laid out: nothing is written — no project left behind with no film in it. */
  await assert.rejects(createFilmFromScript(db, "u1", { title: "t", script: "" }), ScriptError);
  assert.deepEqual([count("v2_projects"), count("film_plans")], [0, 0]);

  const id = await createFilmFromScript(db, "u1", { title: "My film", claim: "NASA is a medium", script: ESSAY });
  assert.deepEqual((await listFilms(db, "u1")).map((f) => ({ ...f })), [{ id, title: "My film", sample: false }]);
  assert.deepEqual(await listFilms(db, "u2"), [], "yours, and nobody else's");
  assert.equal((raw.prepare("SELECT sample FROM film_plans WHERE project_id = ?").get(id) as { sample: number }).sample, 0, "not the sample: pressing for the sample opens a different video");
  const plan = (await getFilmPlan(db, id))!;
  assert.equal(plan.claim, "NASA is a medium");
  const now = await filmNow(db, id, plan);

  /* Everything is still to do, and the film says so: no line recorded, every picture a ghost for Sketch. */
  assert.equal(now.film.voice.recordedS, 0);
  assert.equal(now.film.voice.totalS, now.film.sections.flatMap((s) => s.blocks).reduce((n, b) => n + b.dur, 0), "every shot is a line, and the breaths between them are nobody's to record");
  const shots = now.film.sections.flatMap((s) => s.blocks);
  assert.ok(shots.every((b) => b.picture.status === "ghost"), "a sketch nobody has drawn is a ghost");
  const fill = planFill(now.film, null, now.busy);
  assert.equal(fill.draw.length + fill.moods.length, shots.length, "Fill would send Sketch for every shot");
  assert.equal(fill.scout.length, 0);
  for (const s of now.film.sections) assert.notEqual(sectionNeed(s, now.busy).kind, "done");

  /* The page draws it. */
  const html = renderFilm({ projectId: id, title: "My film", plan, rules: now.rules, drawings: now.drawings, takes: now.takes });
  assert.ok(html.includes("The hook") && html.includes("Why did a rocket need a television studio?"));
  assert.ok(html.includes("Fill the video"));
  const main = html.split('<div class="film-main">')[1];
  assert.equal((main.match(/padding-bottom:10px">/g) ?? []).length, 0, "the question it asks is one of its lines, and isn't said by itself above them as well");
});

test("the form: a name, the words, one button — and what was typed comes back with the reason", () => {
  const html = renderFilmNew();
  assert.match(html, /<form method="post" action="\/film\/new"/);
  for (const name of ["title", "claim", "script"]) assert.ok(html.includes(`name="${name}"`), name);
  assert.match(html, /<button type="submit"[^>]*>Lay it out<\/button>/);
  assert.doesNotMatch(html, /role="alert"/);
  const back = renderFilmNew({ title: 'A "film"', claim: "c", script: "</textarea><script>x</script>", problem: "There’s nothing to lay out yet. Paste the words you’ll say." });
  assert.match(back, /role="alert"[^>]*>There’s nothing to lay out yet\. Paste the words you’ll say\.</);
  assert.ok(back.includes('value="A &quot;film&quot;"'));
  assert.ok(back.includes("&lt;/textarea&gt;&lt;script&gt;x&lt;/script&gt;</textarea>"), "what was pasted is kept, and can't break out of the box");
  assert.doesNotMatch(back, /<script>x/);
});

test("a film with nothing real to look for isn't offered real footage, and asking for it isn't answered with drawings", async () => {
  const { planDirection } = await import("../src/film-direction.ts");
  const { suggestions } = await import("../src/film-talk.ts");
  const { filmFrom } = await import("../src/film-store.ts");
  const film = filmFrom(scriptToPlan({ title: "One minute", script: "A line. Another line." }), {});
  const p = planDirection(film, "Use real footage here wherever it exists", null, new Set(), 2);
  assert.deepEqual(p.steps, [], "Sketch isn't sent in Scout's place");
  assert.deepEqual(suggestions(film, null, new Set()), ["Fill the video", "How much is left to record?"]);
  /* Asked to draw, he draws. */
  assert.deepEqual(planDirection(film, "draw everything in the whole video, and make it clear", null, new Set(), 2).steps.map((s) => s.kind), ["sketch"]);
  /* And a one-minute film says "minute". */
  const html = renderFilm({ projectId: "p", title: "One minute", plan: scriptToPlan({ title: "One minute", script: "A line. Another line." }), rules: [] });
  assert.ok(html.includes("Video essay, 1 minute<"));
});
