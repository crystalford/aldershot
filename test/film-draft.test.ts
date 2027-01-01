/**
 * A FILM FROM A SENTENCE.
 *
 * Acceptance in the person's terms: on "Start from your script", say what
 * the film is about and press Draft a script. A draft appears in the script
 * box with a title and what it argues, and a note saying nothing in it has
 * been checked. Where the draft needed a fact it says [check: …], and the
 * film cannot be laid out until each is filled in or taken out. No film
 * exists until they press Lay it out on words they have read.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DRAFT_PROBLEMS, draftFilmWith, draftNote, draftToScript, FILM_DRAFT_SCHEMA, filmDraftSystem, filmDraftUser, PARAGRAPHS, readDraft, SCENES, TOPIC_MAX } from "../src/film-draft.ts";
import { ScriptError, scriptToPlan, uncheckedIn } from "../src/film-script.ts";
import { renderFilmNew } from "../src/ui/pages/film-new.ts";

const scene = (name: string, ...paragraphs: string[]) => ({ name, paragraphs });
const ANSWER = {
  title: "The rent and the wage",
  claim: "Rent rose faster than pay because nothing was built where the jobs were.",
  scenes: [
    scene("Where the jobs went", "The jobs moved to four cities. I watched it happen from one of them.", "Nothing was built to hold the people who followed."),
    scene("# What it cost", "By [check: the year rents passed a third of pay] the gap was plain. Buckle up. A third of a wage is a lot to hand over."),
    scene("Act 2: What nobody built", "The plans existed. They were turned down street by street."),
    scene("Where it lands", "So the price is a decision, and it was made in public."),
  ],
};
const asked = (answer: unknown) => { const calls: Array<[string, string]> = []; return { calls, ask: async (s: string, u: string) => { calls.push([s, u]); if (answer instanceof Error) throw answer; return answer; } }; };

test("the writer is told what it may not do: no times, no facts of its own, and the mark to leave where one is needed", () => {
  const sys = filmDraftSystem();
  assert.match(sys, /3 to 10 scenes/);
  assert.match(sys, /1 to 5 paragraphs/);
  assert.match(sys, /Do not supply any figure, date, name of a study, or anybody's words/);
  assert.match(sys, /\[check: what is needed\]/);
  assert.match(sys, /Do not say how long anything runs/);
  assert.doesNotMatch(sys, /\b\d+\s*(seconds|minutes|words)\b/i, "invariant 2: it is handed no length");
  assert.deepEqual([SCENES, PARAGRAPHS, TOPIC_MAX], [[3, 10], [1, 5], 600]);
  const s = FILM_DRAFT_SCHEMA.schema;
  assert.deepEqual([s.additionalProperties, s.properties.scenes.minItems, s.properties.scenes.maxItems, s.properties.scenes.items.additionalProperties], [false, 3, 10, false]);
  /* Invariant 10: the genre word never reaches it. */
  assert.equal(filmDraftUser("a video essay about why rent outran wages"), "It is about: why rent outran wages");
});

test("the answer is read closed, tidied, and its teaser sentences are taken out and counted", () => {
  const read = readDraft({ response: ANSWER })!;
  assert.equal(read.removed, 1);
  assert.deepEqual(read.draft.scenes.map((s) => s.name), ["Where the jobs went", "What it cost", "What nobody built", "Where it lands"], "a name starts no heading or act of its own");
  assert.equal(read.draft.scenes[1].paragraphs[0], "By [check: the year rents passed a third of pay] the gap was plain. A third of a wage is a lot to hand over.");
  assert.deepEqual(readDraft(JSON.stringify(ANSWER))!.draft, read.draft, "as text or as an object");
  /* Too few scenes with anything in them is no draft; so is any other shape. */
  for (const bad of [null, "sorry", { response: { scenes: "x" } }, { response: { ...ANSWER, scenes: ANSWER.scenes.slice(0, 2) } }, { response: { ...ANSWER, scenes: [...ANSWER.scenes.slice(0, 2), scene("", "x"), scene("Empty", "  "), { name: "No paragraphs" }] } }])
    assert.equal(readDraft(bad), null, JSON.stringify(bad)?.slice(0, 60));
  /* More than the most is cut to the most; a paragraph that was only a teaser is gone, and a scene left with nothing goes with it. */
  const many = readDraft({ response: { ...ANSWER, scenes: Array.from({ length: 14 }, (_, i) => scene(`S${i}`, "One.", "Two.", "Three.", "Four.", "Five.", "Six.")) } })!;
  assert.deepEqual([many.draft.scenes.length, many.draft.scenes[0].paragraphs.length], [10, 5]);
  const hollow = readDraft({ response: { ...ANSWER, scenes: [...ANSWER.scenes, scene("Only a teaser", "Stay tuned.")] } })!;
  assert.deepEqual([hollow.draft.scenes.length, hollow.removed], [4, 2]);
  /* Long fields are held to the form's own lengths. */
  const long = readDraft({ response: { ...ANSWER, title: "t".repeat(300), claim: "c".repeat(900) } })!;
  assert.deepEqual([long.draft.title.length, long.draft.claim.length], [140, 300]);
});

test("the draft is a script the layout reads: each scene a heading, and laid out it is those scenes with not a word changed", () => {
  const { draft } = readDraft({ response: ANSWER })!;
  const script = draftToScript(draft);
  assert.ok(script.startsWith("# Where the jobs went\n\nThe jobs moved to four cities. I watched it happen from one of them.\n\nNothing was built"));
  assert.deepEqual(uncheckedIn(script), ["[check: the year rents passed a third of pay]"]);
  const filled = script.replace("[check: the year rents passed a third of pay]", "2019");
  const plan = scriptToPlan({ title: draft.title, claim: draft.claim, script: filled });
  assert.deepEqual(plan.sections.map((s) => s.title), draft.scenes.map((s) => s.name));
  assert.equal(plan.claim, draft.claim);
  const said = plan.sections.flatMap((s) => s.blocks.map((b) => (b.sound as { text: string }).text)).join(" ");
  assert.equal(said, draft.scenes.flatMap((s) => s.paragraphs).join(" ").replace("[check: the year rents passed a third of pay]", "2019"));
});

test("a script with a fact still to be found cannot be laid out, and says which", () => {
  const lay = (script: string) => { try { scriptToPlan({ title: "T", script }); return null; } catch (e) { assert.ok(e instanceof ScriptError); return (e as Error).message; } };
  assert.equal(lay("It passed in [check: the year]. That was that."), "One place still says [check: the year]. Fill it in or take it out, then lay it out.");
  assert.equal(lay("In [check: the year] it cost [Check: how much].\n\nAnd [check:].") , "3 places still say [check: …], starting with [check: the year]. Fill each in or take it out, then lay it out.");
  assert.equal(lay("It passed in 2019 [see the bill]. Check: it did."), null, "other brackets, and the word, are the person's own");
  assert.deepEqual(uncheckedIn("nothing here"), []);
});

test("from the sentence to the box: a draft, or a sentence saying why not; the model is asked once", async () => {
  const ok = asked({ response: ANSWER });
  const out = await draftFilmWith(ok.ask, "  a documentary about   why rent outran wages ");
  assert.ok(!("problem" in out));
  if ("problem" in out) return;
  assert.deepEqual([out.title, out.claim, out.removed, out.unchecked], [ANSWER.title, ANSWER.claim, 1, 1]);
  assert.ok(out.script.includes("# Where it lands"));
  assert.deepEqual(ok.calls.map(([, u]) => u), ["It is about: why rent outran wages"]);
  /* Nothing said is not asked about at all. */
  for (const empty of ["", "   ", "\n\t"]) {
    const none = asked({ response: ANSWER });
    assert.deepEqual(await draftFilmWith(none.ask, empty), { problem: DRAFT_PROBLEMS.empty }, JSON.stringify(empty));
    assert.equal(none.calls.length, 0);
  }
  assert.deepEqual(await draftFilmWith(asked(new Error("503")).ask, "rent"), { problem: DRAFT_PROBLEMS.away });
  assert.deepEqual(await draftFilmWith(asked("I can't help with that").ask, "rent"), { problem: DRAFT_PROBLEMS.nothing });
  /* A very long sentence is held to the most taken. */
  const long = asked({ response: ANSWER });
  await draftFilmWith(long.ask, "rent ".repeat(400));
  assert.ok(long.calls[0][1].length <= "It is about: ".length + TOPIC_MAX);
});

test("what the page says above a draft: unchecked, always; and the marks and the removals when there are any", () => {
  assert.equal(draftNote({ removed: 0, unchecked: 0 }), "A first draft, written from your sentence. Nothing in it has been checked. Read it and change it before you lay it out.");
  assert.equal(draftNote({ removed: 0, unchecked: 1 }).split("lay it out. ")[1], "One place says [check: …] where a fact is needed. Fill it in or take it out: a script can't be laid out with one left.");
  assert.equal(draftNote({ removed: 0, unchecked: 3 }).split("lay it out. ")[1], "3 places say [check: …] where a fact is needed. Fill each in or take them out: a script can't be laid out with one left.");
  assert.ok(draftNote({ removed: 1, unchecked: 0 }).endsWith("lay it out. One sentence was taken out for sounding like a trailer."));
  assert.ok(draftNote({ removed: 2, unchecked: 2 }).endsWith("one left. 2 sentences were taken out for sounding like a trailer."));
});

test("on the page: a sentence and Draft a script, above the script box; the draft arrives in the box, the same Lay it out below", () => {
  const empty = renderFilmNew();
  /* Folded for somebody with a script, open for whoever came with a sentence. */
  assert.match(empty, /<details class="film-no-script" style/);
  for (const d of [{ topic: "rent" }, { fromHome: true }, { topicProblem: "x" }]) assert.match(renderFilmNew(d as never), /<details class="film-no-script" open style/, JSON.stringify(d));
  assert.match(empty, /<form method="post" action="\/film\/draft"[\s\S]*<input id="film-topic" name="topic" type="text" required maxlength="600" value=""[\s\S]*>Draft a script<\/button>/);
  assert.ok(empty.indexOf('action="/film/draft"') < empty.indexOf('action="/film/new"'));
  assert.ok(!empty.includes("film-drafted") && !empty.includes('role="alert"'));
  const drafted = renderFilmNew({ topic: "why <rent> rose", title: "The rent", claim: "It rose.", script: "# One\n\nWords <here>.", drafted: draftNote({ removed: 0, unchecked: 1 }) });
  assert.ok(drafted.includes('name="topic" type="text" required maxlength="600" value="why &lt;rent&gt; rose"'));
  assert.match(drafted, /class="film-drafted" data-content role="status"[^>]*>A first draft, written from your sentence\. Nothing in it has been checked\./);
  assert.ok(drafted.includes('name="title" type="text" required maxlength="140" value="The rent"') && drafted.includes("# One\n\nWords &lt;here&gt;.</textarea>"));
  const failed = renderFilmNew({ topic: "rent", topicProblem: DRAFT_PROBLEMS.away });
  assert.ok(failed.includes(`role="alert" style="margin-top:8px;font-size:13px;line-height:1.6;color:#ECECF1">The writer couldn&#39;t be reached.`) || failed.includes("The writer couldn"), "the reason, by the sentence box");
  assert.ok(failed.indexOf("The writer couldn") < failed.indexOf('id="film-topic"'));
  /* The route: behind the brake, makes no project, and comes back as the page. */
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  const route = src.slice(src.indexOf('app.post("/film/draft"'), src.indexOf('app.post("/api/film/sample"'));
  assert.ok(route.indexOf("underAsk(c.env.DB, user.id, Date.now(), payFirst(c.env))") > 0 && route.indexOf("underAsk(c.env.DB, user.id, Date.now(), payFirst(c.env))") < route.indexOf("draftFilm("), "the brake is before the model");
  assert.doesNotMatch(route, /createFilmFromScript|createProject|saveFilmPlan|\.run\(\)/, "a draft is not a video");
  assert.match(route, /renderFilmNew\(\{ topic, told: toldAsked\(f\.told\), \.\.\.d \}\)/);
});

test("an essay sentence typed on Home, with no footage in the library, arrives in the sentence box with why", () => {
  const sent = renderFilmNew({ topic: "why rent outran wages", fromHome: true });
  assert.ok(sent.includes('name="topic" type="text" required maxlength="600" value="why rent outran wages"'));
  assert.match(sent, /class="film-from-home" role="status"[^>]*>There’s no footage in your library yet, so this starts as a video you write\. Press Draft a script, or paste your own below\.</);
  assert.ok(!renderFilmNew({ topic: "typed here" }).includes("film-from-home"), "typed on this page, there is nothing to explain");
  const src = readFileSync(join(import.meta.dirname, "..", "src", "index.ts"), "utf8");
  /* Home: only an essay, only with nothing attached, only an empty library; before the plan's model call. The route drafts nothing itself;
     since the ninth swing (an essay from one sentence) it sends go=1, and the page asks for the draft as it opens, for the person to read
     before anything is made (test/essay-one-sentence.test.ts). */
  const begin = src.slice(src.indexOf('if (readIntent(brief) === "essay") {'), src.indexOf("const made = await assembleFromLibrary(c.env, { userId: user.id, brief, scope });"));
  assert.match(begin, /if \(!scope && !\(await listMoments\(c\.env\.DB, user\.id, 1\)\)\.length\) \{\s+return c\.json\(\{ intent: "essay", projectId: null, jobId: null, href: `\/film\/new\?topic=\$\{encodeURIComponent\(brief\.slice\(0, TOPIC_MAX\)\)\}&go=1&told=\$\{toldAsked\(\(b as \{ told\?: unknown \}\)\.told\)\}` \}\);/);
  assert.ok(begin.indexOf("/film/new?topic=") < begin.indexOf("draftPlan(c.env, brief)"), "before a plan is paid for");
  assert.ok(!begin.slice(0, begin.indexOf("draftPlan(")).includes("draftFilm("));
  /* The page reads the sentence from the address, held to the most taken. */
  const get = src.slice(src.indexOf('app.get("/film/new"'), src.indexOf('app.post("/film/new"'));
  assert.match(get, /const topic = \(c\.req\.query\("topic"\) \?\? ""\)\.slice\(0, TOPIC_MAX\);/);
  assert.match(get, /renderFilmNew\(topic \? \{ topic, fromHome: !go, drafting: go, told: toldAsked\(c\.req\.query\("told"\)\) \} : \{ told: toldAsked\(c\.req\.query\("told"\)\) \}\)/);
  assert.doesNotMatch(get, /draftFilm\(|underLimit/, "arriving is not a press");
});
