/**
 * THE CONVERSATION THAT FOLLOWS YOU — doc 22, row 9d.
 *
 * Acceptance in the Manual's terms: open a scene and what you say is about
 * that scene; "fill it" and "what does this scene need?" stay inside it; a
 * tag says which scene you're talking about; close it, or say "the whole
 * film", to go wider. Underneath: every answer is worked out from the film
 * (no model, no guess), every suggestion offered is one it answers, a note is
 * pinned where the reply says it is, and nothing is deleted.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { filmFrom, openSampleFilm, getFilmPlan, sampleFilmPlan } from "../src/film-store.ts";
import type { SectionRule } from "../src/film-plan.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { answer, lengthAnswer, saysWholeFilm, sceneCounts, sceneNeedAnswer, suggestions, talkBack, talkHref, voiceLeft } from "../src/film-talk.ts";
import { answerOffer, filmNotes, filmTalk, sayToFilm } from "../src/film-talk-store.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { EDITOR_SAY } from "../src/film-edit.ts";
import { renderTalk, TALK_HELLO, TALK_SCRIPT, TALK_SEND } from "../src/ui/pages/film-talk.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The canvas says film; the word is video now (decision 215). */
const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8").replace(/(?<!to )\b(f)ilm(s?)\b(?=[^"]*")/gi, (_, f, n) => (f === "F" ? "Video" : "video") + n);
const manual = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Manual.dc.html"), "utf8");
const plan = sampleFilmPlan();
const NONE: ReadonlySet<string> = new Set();
const CEIL = 2;
const film = (rules: SectionRule[] = []) => filmFrom(plan, { rules, finds: [], takes: [], drawings: [] });
const fresh = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};
/** Every picture of a scene kept, so the scene has nothing left but what its sound needs. */
const keepAll = (sid: string): SectionRule[] =>
  plan.sections.find((s) => s.id === sid)!.blocks.map((_, i) => ({ id: `k${sid}${i}`, on: true, kind: "picture", section: sid, block: i, status: "approved", at: 10 + i }) as SectionRule);

test("what you say about an open scene stays inside it; the whole film goes wider", () => {
  const f = film();
  /* "fill it", scoped and not. */
  assert.deepEqual(answer(f, plan.targetS, "fill it", "s4", NONE, CEIL), { says: "Here’s what the crew would do for “A probe about probes”.", offer: null, go: { to: "fill", scene: "s4" }, pin: false, about: "s4", ask: false });
  assert.deepEqual(answer(f, plan.targetS, "Fill this scene", "s4", NONE, CEIL).go, { to: "fill", scene: "s4" });
  assert.deepEqual(answer(f, plan.targetS, "Fill the video", "s4", NONE, CEIL).go, { to: "fill", scene: null }, "the whole video goes wider");
  assert.equal(answer(f, plan.targetS, "fill it", null, NONE, CEIL).says, "Here’s the plan for the whole video.");
  assert.deepEqual(answer(f, plan.targetS, "fill it", "s99", NONE, CEIL).go, { to: "fill", scene: null }, "a scene the video doesn't have is no scope");
  for (const t of ["the whole film", "everything", "act two", "the second act", "every scene"]) assert.ok(saysWholeFilm(t), t);
  assert.ok(!saysWholeFilm("this scene"));

  /* "what does this scene need?" is a scene question: it needs a scene. */
  const need = answer(f, plan.targetS, "What does this scene need?", "s4", NONE, CEIL);
  assert.equal(need.says, "“A probe about probes”: 2 shots are still a sketch, 2 lines need your voice.");
  assert.deepEqual(need.offer, { kind: "fill", scene: "s4", head: "Fill “A probe about probes”.", yes: "Show me the plan (Recommended)", no: "Not now", diff: "2 shots" });
  assert.equal(answer(f, plan.targetS, "what’s left here?", "s4", NONE, CEIL).says, need.says);
  assert.deepEqual(answer(f, plan.targetS, "finish what’s left", "s4", NONE, CEIL).go, { to: "fill", scene: "s4" }, "typed with a curly apostrophe, read the same");
  assert.equal(answer(f, plan.targetS, "What does this scene need?", null, NONE, CEIL).ask, true, "with no scene open it is asked of the video, never answered with a made-up count");
});

test("the answers are worked out from the film, in the canvas's sentences", () => {
  const f = film();
  /* A scene with something back: looking comes before filling, as the card's need does. */
  const s7 = sceneNeedAnswer(f.sections.find((s) => s.id === "s7")!, NONE);
  assert.equal(s7.says, "“Counting to zero”: 1 shot is back from the crew for you to look at, 1 shot is still a sketch.");
  assert.deepEqual(s7.offer, { kind: "look", scene: "s7", head: "Look through what came back.", yes: "Walk me through (Recommended)", no: "Later", diff: "1 shot" });

  /* A scene with nothing left. */
  const done = film(keepAll("s1"));
  assert.deepEqual(sceneNeedAnswer(done.sections.find((s) => s.id === "s1")!, NONE), { says: "“Cold open: the numbers” has everything it needs. Watch it once through and it’s done.", offer: null });

  /* The crew out for a shot is said, never "has everything it needs". */
  const s13 = f.sections.find((s) => s.id === "s13")!;
  assert.equal(sceneCounts(s13, NONE).empty, 1);
  const busy = new Set([`s13:${s13.blocks.findIndex((b) => pictureNeed(b) === "empty")}`]);
  assert.deepEqual(sceneNeedAnswer(s13, busy), { says: "“Lost in translation”: the crew is on 1 shot.", offer: null });

  /* The voice still to do: the film's own figures, the words to the nearest fifty. */
  assert.equal(voiceLeft(f), "The video is 20:00. Your voice: 3:18 recorded of 15:12 — about 1,800 words to go. The biggest stretch is “A probe about probes”, 1:20 of drafts.");
  assert.equal(answer(f, plan.targetS, "How much is left to record?", "s4", NONE, CEIL).says, voiceLeft(f));
  assert.match(voiceLeft({ ...f, voice: { ...f.voice, wordsToGo: 1837 } }), /about 1,850 words to go/, "about, so to the nearest fifty");
  assert.equal(voiceLeft({ ...f, voice: { ...f.voice, recordedS: f.voice.totalS } }), "The video is 20:00. Every line is in your voice.");

  /* The length, against what it was planned at. */
  assert.equal(lengthAnswer(f, plan.targetS), "It’s 20:00 on the nose, so nothing has to go.");
  assert.equal(lengthAnswer(f, plan.targetS - 90), "It’s 20:00, 1:30 over the 18:30 it’s planned at.");
  assert.equal(lengthAnswer(f, plan.targetS + 60), "It’s 20:00, 1:00 under the 21:00 it’s planned at, so nothing has to go.");
  assert.equal(answer(f, plan.targetS, "make it shorter", null, NONE, CEIL).says, lengthAnswer(f, plan.targetS));

  /* The booth, at the next line not yet in your voice. */
  const rec = answer(f, plan.targetS, "record the whole script", "s4", NONE, CEIL);
  assert.match(rec.says, /^Opening the booth\. \d+ lines are left, in video order\.$/);
  assert.equal(rec.go?.to, "booth");
  const first = f.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, k: `${s.id}:${i}` }))).find((x) => x.b.sound.mode === "vo" && x.b.sound.status !== "rec")!.k;
  assert.deepEqual(rec.go, { to: "booth", line: first });

  /* The walk-through, or the plain fact that nothing is back. */
  assert.deepEqual(answer(f, plan.targetS, "Look through what came back", "s7", NONE, CEIL).go, { to: "look", scene: "s7" });
  assert.deepEqual(answer(f, plan.targetS, "Look through what came back", "s4", NONE, CEIL), { says: "Nothing is waiting for your eye right now.", offer: null, go: null, pin: false, about: "s4", ask: false });

  /* Anything else is pinned where the reply says it is. */
  assert.deepEqual(answer(f, plan.targetS, "Hold the hatch shot longer here", "s4", NONE, CEIL), { says: "Noted in “A probe about probes” — it’s pinned on the scene.", offer: null, go: null, pin: true, about: "s4", ask: false, unrouted: true }, "matched by nothing the patterns know, so a model may yet read it (src/film-route.ts)");
  const dir = answer(f, plan.targetS, "Make act two feel like an old documentary", "s4", NONE, CEIL);
  assert.equal(dir.pin, false, "a direction gets a plan, not a note (test/film-direction.test.ts)");
  assert.equal(dir.about, null, "and naming an act goes wider than the open scene");
  assert.equal(dir.offer?.kind, "direction");
  assert.deepEqual(answer(f, plan.targetS, "The video needs a quieter mix than the trailer", "s4", NONE, CEIL), { says: "Noted — it’s pinned on the video.", offer: null, go: null, pin: true, about: null, ask: false, unrouted: true }, "a note about the video is pinned on the video");

  /* Every fixed piece of every sentence is the canvas's. */
  for (const piece of [
    "Here’s what the crew would do for ", "Here’s the plan for the whole video.", " has everything it needs. Watch it once through and it’s done.",
    " back from the crew for you to look at", " still a sketch", " your voice", " yours to film", "Look through what came back.", "Walk me through (Recommended)",
    "Show me the plan (Recommended)", "Not now", "Later", "Opening the booth. ", " left, in video order.", "Every line is already in your voice. The booth is open if you want to redo any of them.",
    "Nothing is waiting for your eye right now.", "One at a time, then.", "The video is ", ". Your voice: ", " recorded of ", " words to go. The biggest stretch is ", " of drafts", " on the nose, so nothing has to go.",
    "Here’s the plan.", "Left as it was.", "The crew is on ",
  ]) assert.ok(studio.includes(piece), `the canvas says ${JSON.stringify(piece)}`);
});

test("the suggestions are the canvas's, and only ones the conversation answers", () => {
  const f = film();
  /* With a picture on every shot there is nothing to fill, and it isn't offered. */
  const whole = { ...f, sections: f.sections.map((x) => ({ ...x, blocks: x.blocks.map((b) => ({ ...b, picture: { ...b.picture, status: "have" as const } })) })) };
  assert.ok(!suggestions(whole, null, NONE).includes("Fill the video"));
  assert.ok(suggestions(whole, null, NONE).includes(EDITOR_SAY) && !suggestions(f, null, NONE).includes(EDITOR_SAY), "an editor is offered a video that is all there");
  assert.deepEqual(suggestions(f, null, NONE), ["Fill the video", "Make act two feel like an old documentary, NASA footage wherever it exists", "How much is left to record?"]);
  assert.deepEqual(suggestions(f, "s7", NONE), ["Look through what came back", "What does this scene need?", "Use real footage here wherever it exists"]);
  /* s4 has nothing real to look for, so real footage isn't offered there — Sketch isn't sent in Scout's place. */
  assert.deepEqual(suggestions(f, "s4", NONE), ["Fill this scene", "What does this scene need?"]);
  /* A direction is offered only where it has a step to take: s6 has no real shot left to find. */
  assert.deepEqual(suggestions(f, "s6", NONE), ["Look through what came back", "What does this scene need?"]);
  assert.deepEqual(suggestions(film(keepAll("s1")), "s1", NONE), ["What does this scene need?"]);
  for (const scope of [null, ...f.sections.map((s) => s.id)]) {
    for (const t of suggestions(f, scope, NONE)) {
      assert.ok(studio.includes(`"${t}"`), `the canvas offers ${t}`);
      const a = answer(f, plan.targetS, t, scope, NONE, CEIL);
      assert.equal(a.pin, false, `${t} is answered, not pinned (${scope})`);
      if (a.offer?.kind === "direction") assert.ok(a.offer.plan!.steps.length, `${t} has steps (${scope})`);
    }
  }
});

test("ACCEPTANCE: open a scene, ask, answer the offer, pin a note — kept in order, on its scene, nothing deleted", async () => {
  const { db, raw } = fresh();
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const f = filmFrom(p, { rules: [], finds: [], takes: [], drawings: [] });
  const rows = () => (raw.prepare("SELECT COUNT(*) AS n FROM film_talk").get() as { n: number }).n;

  /* Nothing said is nothing kept. */
  assert.deepEqual(await sayToFilm(db, id, { film: f, targetS: p.targetS, ceilingUsd: CEIL, busy: NONE }, "   ", "s4", 1000), { go: null, scope: "s4" });
  assert.equal(rows(), 0);

  /* Asked about the open scene: the answer, with its offer, both on that scene. */
  assert.deepEqual(await sayToFilm(db, id, { film: f, targetS: p.targetS, ceilingUsd: CEIL, busy: NONE }, "What does this scene need?", "s4", 2000), { go: null, scope: "s4" });
  let talk = await filmTalk(db, id);
  assert.deepEqual(talk.map((m) => [m.who, m.text, m.scene]), [
    ["you", "What does this scene need?", "s4"],
    ["story", "“A probe about probes”: 2 shots are still a sketch, 2 lines need your voice.", "s4"],
  ]);
  const offerId = talk[1].id;
  assert.equal(talk[1].offer?.kind, "fill");

  /* Yes opens the plan for that scene, and the offer settles; a second answer changes nothing. */
  assert.deepEqual(await answerOffer(db, id, offerId, true), { go: { to: "fill", scene: "s4" }, scope: "s4" });
  assert.equal((await filmTalk(db, id))[1].done, "Here’s the plan.");
  await answerOffer(db, id, offerId, false);
  assert.equal((await filmTalk(db, id))[1].done, "Here’s the plan.", "settled once");
  assert.equal(await answerOffer(db, "someone-else", offerId, true), null, "another video's offer isn't answered here");

  /* A scene the film doesn't have is no scope, here as in the answer. */
  assert.deepEqual(await sayToFilm(db, id, { film: f, targetS: p.targetS, ceilingUsd: CEIL, busy: NONE }, "fill it", "s99", 2500), { go: { to: "fill", scene: null }, scope: null });

  /* Fill opens straight away, as the canvas opens the sheet. */
  const fill = await sayToFilm(db, id, { film: f, targetS: p.targetS, ceilingUsd: CEIL, busy: NONE }, "fill it", "s4", 3000);
  assert.equal(talkHref(id, fill.go!), `/p/${id}/film/fill?scene=s4`);

  /* A note on the scene, and one said about the whole film, each where the reply says. */
  await sayToFilm(db, id, { film: f, targetS: p.targetS, ceilingUsd: CEIL, busy: NONE }, "Hold the hatch shot longer here", "s4", 4000);
  await sayToFilm(db, id, { film: f, targetS: p.targetS, ceilingUsd: CEIL, busy: NONE }, "The film needs a quieter mix than the trailer", "s4", 5000);
  const notes = await filmNotes(db, id);
  assert.deepEqual(notes.map((n) => [n.text, n.scene]), [["Hold the hatch shot longer here", "s4"], ["The film needs a quieter mix than the trailer", null]]);

  /* On the page: the scene opens and the conversation says it is about it; the note is on its scene. */
  talk = await filmTalk(db, id);
  const page = renderFilm({ projectId: id, title: "t", plan: p, rules: [], talk, notes, scope: "s4" });
  assert.match(page, /<details data-scene="s4" open/);
  assert.match(page, /<div data-scope-for="s4" data-placeholder="Say what to change in this scene, or ask about it">/, "the tag for the open scene is shown");
  assert.match(page, /<div data-scope-for="" data-placeholder="[^"]*" hidden>/, "the video's is hidden");
  assert.match(page, /About <span data-content>“A probe about probes”<\/span>/);
  assert.match(page, /<form class="film-say"[^>]*>\s*<input type="hidden" name="scope" value="s4">/, "the box says what it's about");
  const s4 = page.slice(page.indexOf('<details data-scene="s4"'), page.indexOf("</details>", page.indexOf('<details data-scene="s4"')));
  assert.match(s4, /“Hold the hatch shot longer here”<\/span><span[^>]*>Note</);
  assert.doesNotMatch(s4, /quieter mix than the trailer/, "the film's note isn't on the scene");
  assert.match(page, /◆<\/span><span data-content[^>]*>“The film needs a quieter mix than the trailer”/);
  assert.match(page, /Noted in “A probe about probes” — it’s pinned on the scene\./);
  assert.match(page, />Here’s the plan\.</, "the settled offer says how it settled, and offers nothing");

  /* Unscoped, nothing opens on its say-so and the film's suggestions are shown. */
  const wide = renderFilm({ projectId: id, title: "t", plan: p, rules: [], talk, notes, scope: null });
  assert.match(wide, /<div data-scope-for="" data-placeholder="Say an edit, like “freeze him there”, or ask about the video">/);
  assert.match(wide, /<form class="film-say"[^>]*>\s*<input type="hidden" name="scope" value="">/);

  /* Nothing deleted: every line said is still there. */
  assert.equal(rows(), 10);
  assert.equal(talkBack(id, "s4"), `/p/${id}/film?scene=s4#talk`);
  assert.equal(talkBack(id, null), `/p/${id}/film#talk`);
});

/** The page's script run against a stand-in page: a conversation, three scene cards, a clock that runs timers at once. */
function stage(opts: { sticky?: boolean; hash?: string; scope?: string } = {}) {
  const ev = () => {
    const fns: Record<string, Array<(e: unknown) => void>> = {};
    return { addEventListener: (k: string, f: (e: unknown) => void) => ((fns[k] ??= []).push(f)), fire: (k: string, e: unknown) => (fns[k] ?? []).forEach((f) => f(e)) };
  };
  const block = (id: string) => ({ id, hidden: id !== (opts.scope ?? ""), getAttribute: (k: string) => (k === "data-scope-for" ? id : k === "data-placeholder" ? (id ? "scene words" : "film words") : null) });
  const blocks = ["", "s1", "s2", "s3"].map(block);
  const box = { ...ev(), value: "", placeholder: "", style: {} as Record<string, string>, scrollHeight: 40, focus() {} };
  const scopeIn = { value: opts.scope ?? "" };
  let submitted = 0;
  const form = { querySelector: (q: string) => (q.includes("scope") ? scopeIn : box), requestSubmit: () => { submitted += 1; } };
  const scroll = { scrollTop: 0, scrollHeight: 900, firstElementChild: { children: [] as unknown[] }, scrollTo() {} };
  const talk = { ...ev(), querySelector: (q: string) => (q === "form.film-say" ? form : q === ".film-talk-scroll" ? scroll : null), querySelectorAll: () => blocks };
  const cards = ["s1", "s2", "s3"].map((id) => { const summary = { ...ev(), parentElement: null as unknown }; const card = { id, open: false, summary, scrolled: false, getAttribute: () => id, querySelector: () => summary, scrollIntoView() { this.scrolled = true; } };  summary.parentElement = card; return card; });
  const urls: string[] = [];
  const doc = ev();
  const loaded: Array<() => void> = [];
  let scrolledTop = false;
  const href = "http://x/p/1/film" + (opts.scope ? "?scene=" + opts.scope : "") + (opts.hash ?? "");
  const body = /^<script type="module">\n([\s\S]*)<\/script>$/.exec(TALK_SCRIPT)![1];
  new Function("document", "location", "history", "getComputedStyle", "CSS", "setTimeout", "window", "URL", body)(
    { ...doc, readyState: "loading", head: { appendChild() {} }, createElement: () => ({ style: {}, setAttribute() {}, appendChild() {} }), getElementById: () => talk, querySelectorAll: () => cards, querySelector: (q: string) => cards.find((c) => q.includes(`"${c.id}"`)) ?? null },
    { href, hash: opts.hash ?? "" },
    { replaceState: (_s: unknown, _t: unknown, u: URL) => urls.push(String(u)) },
    () => ({ position: opts.sticky ? "sticky" : "static" }),
    { escape: (v: string) => v },
    (f: () => void) => f(),
    { scrollTo: () => { scrolledTop = true; }, addEventListener: (k: string, f: () => void) => { if (k === "load") loaded.push(f); } },
    URL,
  );
  const target = (link = false, off = false) => ({ closest: (q: string) => (q === "a" && link) || (q === "[data-scope-off]" && off) ? {} : null });
  return {
    scope: () => scopeIn.value,
    shown: () => blocks.filter((b) => !b.hidden).map((b) => b.id),
    placeholder: () => box.placeholder,
    urls, scroll, cards, submitted: () => submitted, scrolledTop: () => scrolledTop,
    /** The page finishes loading: what waits for it runs. */
    load() { loaded.splice(0).forEach((f) => f()); return this; },
    /* A press on a scene's summary, delegated from the document: the film beside the conversation is redrawn in place, so nothing is bound to a card itself. */
    toggle(id: string, open: boolean, link = false) { const c = cards.find((x) => x.id === id)!; c.open = open; doc.fire("click", { target: { closest: (q: string) => (q === "a" && link ? {} : q === "details[data-scene] > summary" ? c.summary : null) } }); },
    off() { talk.fire("click", { target: target(false, true), preventDefault() {} }); },
    key(k: string, value: string, shift = false) { box.value = value; box.fire("keydown", { key: k, shiftKey: shift, isComposing: false, preventDefault() {} }); },
  };
}

test("the page's script makes the conversation follow the open scene, as the Manual says", () => {
  assert.match(manual, /A small tag above the box says which scene you’re talking about; close it, or say “the whole film”, to go wider\./);
  const p = stage();
  assert.deepEqual(p.shown(), [""], "the video's tag and suggestions to start");
  assert.equal(p.scroll.scrollTop, 900, "the newest line is in view");

  /* Open a scene: the conversation is about it, and the address says so. */
  p.toggle("s3", true);
  assert.equal(p.scope(), "s3");
  assert.deepEqual(p.shown(), ["s3"]);
  assert.equal(p.placeholder(), "scene words");
  assert.equal(p.urls.at(-1), "http://x/p/1/film?scene=s3");

  /* Closing another card changes nothing; a press on a link in a card isn't opening it. */
  p.toggle("s1", false);
  assert.equal(p.scope(), "s3");
  p.toggle("s2", true, true);
  assert.equal(p.scope(), "s3");

  /* Close the scene talked about, and it widens to the film. */
  p.toggle("s3", false);
  assert.equal(p.scope(), "");
  assert.deepEqual(p.shown(), [""]);
  assert.equal(p.placeholder(), "film words");
  assert.equal(p.urls.at(-1), "http://x/p/1/film");

  /* Or close the tag. */
  p.toggle("s2", true);
  p.off();
  assert.equal(p.scope(), "");
  assert.deepEqual(p.shown(), [""]);

  /* Enter says it; Shift+Enter is a new line; nothing typed says nothing. */
  p.key("Enter", "fill it");
  p.key("Enter", "two\nlines", true);
  p.key("Enter", "   ");
  assert.equal(p.submitted(), 1);

  /* Back from saying something, beside the film: the scene it was about comes back into view. */
  const back = stage({ sticky: true, hash: "#talk", scope: "s2" });
  assert.equal(back.cards.find((c) => c.id === "s2")!.scrolled, false, "not before the page has loaded, or the browser's own jump lands after it");
  assert.equal(back.load().cards.find((c) => c.id === "s2")!.scrolled, true);
  assert.equal(stage({ sticky: true, hash: "#talk" }).load().scrolledTop(), true, "or the top, when it was about the video");
  const phone = stage({ sticky: false, hash: "#talk", scope: "s2" }).load();
  assert.equal(phone.cards.find((c) => c.id === "s2")!.scrolled, false, "on a phone the address takes you to the conversation");
});

/* ── what isn't understood (the live site, 1 Dec 2026: "greag" was pinned as a note) ── */

test("a word that matches nothing is said not to be followed, and is not pinned; a remark still is", async () => {
  const { isNote } = await import("../src/film-talk.ts");
  const { answerOffer, filmNotes, filmTalk, sayToFilm } = await import("../src/film-talk-store.ts");
  const { filmNow, getFilmPlan, openSampleFilm } = await import("../src/film-store.ts");
  for (const [said, note] of [["greag", false], ["asdf jkl", false], ["ok", false], ["…", false], ["Hold the hatch shot longer here", true], ["note: warmer", true], ["remember Disney", true], ["don’t forget credits", true], ["quieter mix overall", true]] as const) assert.equal(isNote(said), note, said);

  const f = filmFrom(plan, {});
  const a = answer(f, plan.targetS, "greag", null, NONE, CEIL);
  assert.equal(a.pin, false);
  assert.equal(a.says, "I didn’t follow “greag”. Say what to change, ask about the video, or keep it as a note.");
  assert.deepEqual([a.offer?.kind, a.offer?.head, a.offer?.yes, a.offer?.no], ["note", "Keep it as a note on the video?", "Keep it as a note", "Leave it"]);
  assert.equal(answer(f, plan.targetS, "greag", "s3", NONE, CEIL).offer?.head, "Keep it as a note on “What he meant”?");
  /* What it does understand is unchanged: a rule, a question, a remark. */
  assert.equal(answer(f, plan.targetS, "captions on", null, NONE, CEIL).offer, null);
  assert.equal(answer(f, plan.targetS, "The video needs a quieter mix than the trailer", null, NONE, CEIL).pin, true);

  /* Stored: nothing pinned; "Leave it" leaves it; "Keep it as a note" pins what was said. */
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const now = await filmNow(db, id, p);
  const ctx = { film: now.film, targetS: p.targetS, ceilingUsd: 2, busy: now.busy };
  await sayToFilm(db, id, ctx, "greag", null, 1000);
  assert.deepEqual(await filmNotes(db, id), []);
  const first = (await filmTalk(db, id)).at(-1)!;
  await answerOffer(db, id, first.id, false);
  assert.deepEqual(await filmNotes(db, id), []);
  assert.equal((await filmTalk(db, id)).at(-1)!.done, "Left it.");
  await sayToFilm(db, id, ctx, "warmer", null, 2000);
  const second = (await filmTalk(db, id)).at(-1)!;
  await answerOffer(db, id, second.id, true);
  assert.deepEqual((await filmNotes(db, id)).map((n) => n.text), ["warmer"], "only the one kept, and in the person's own word");
  assert.equal((await filmTalk(db, id)).at(-1)!.done, "Kept. It’s pinned on the video.");
});

test("Talk, at the playhead: the button and where the playhead is, heard once and sent in the scene under it", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const p = (await getFilmPlan(db, id))!;
  const page = renderFilm({ projectId: id, title: "t", plan: p, rules: [], talk: [], notes: [], scope: null });
  const form = page.slice(page.indexOf('<form class="film-say"'), page.indexOf("</form>", page.indexOf('<form class="film-say"')));
  assert.match(form, /<button type="button" class="film-mic" title="Say it instead of typing\. It lands at the playhead\." aria-label="Say it instead of typing"[^>]*>[\s\S]*?<span class="film-mic-label">Speak<\/span><\/button>/);
  /* Which shot "him" and "this" are is said under the box, and goes with what is sent. */
  assert.match(form, /<div class="film-mic-at" data-content[^>]* hidden><\/div>/);
  assert.match(TALK_SCRIPT, /const about = f === form && meant \? meant\.k : document\.body\.dataset\.filmShot;\s*if \(about\) body\.set\("at", about\);/, "the one it was when the typing began");
  assert.ok(form.indexOf("film-mic") < form.indexOf('type="submit"'), "the microphone sits before Send");
  assert.match(form, new RegExp(`<button type="submit"[^>]*>${TALK_SEND}</button>`));
  /* Heard by the product's one capability, put in the box, landed in the playhead's scene, then sent. */
  const script = TALK_SCRIPT;
  assert.match(script, /fetch\("\/api\/dictate", \{ method: "POST"/);
  const after = script.slice(script.indexOf('if (!res.ok || !out.text) throw'));
  const scope = after.indexOf("setScope(here)"), fill = after.indexOf("box.value = out.text;"), send = after.indexOf("form.requestSubmit();");
  assert.ok(scope > 0 && fill > scope && send > fill, "the scene is set, then the words, then it is sent");
  assert.match(script, /const here = document\.body\.dataset\.filmScene;/);
  assert.match(script, /attributeFilter: \["data-film-at", "data-film-shot"\]/);
  assert.match(script, /stream\.getTracks\(\)\.forEach\(\(t\) => t\.stop\(\)\);/, "the microphone is let go");
  /* The player says where it is. */
  const player = readFileSync(join(import.meta.dirname, "..", "src", "ui", "pages", "film-player.ts"), "utf8");
  assert.match(player, /if \(document\.body\) \{\s*document\.body\.dataset\.filmAt = String\(Math\.floor\(T\)\);\s*document\.body\.dataset\.filmScene = sh\.section;[\s\S]{0,140}dataset\.filmShot = sh\.section \+ ":" \+ \(sh\.shot - 1\);/);
});


test("before anything is said the column says what it is, with the box right under it; once there is a conversation it is pinned with the box under its lines", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const film = filmFrom((await getFilmPlan(db, id))!, {});
  const base = { projectId: id, film, busy: new Set<string>(), scope: null };
  const fresh = renderTalk({ ...base, talk: [] });
  assert.match(fresh, /<aside class="film-talk film-talk-new" id="talk">/);
  assert.ok(fresh.includes(TALK_HELLO.head) && fresh.includes(TALK_HELLO.line));
  assert.ok(fresh.indexOf("film-talk-hello") < fresh.indexOf("film-talk-scroll") && fresh.indexOf("film-talk-scroll") < fresh.indexOf('class="film-say"'));
  const going = renderTalk({ ...base, talk: [{ id: "t1", who: "you", text: "Make it shorter", at: 1 } as never] });
  assert.match(going, /<aside class="film-talk" id="talk">/);
  assert.ok(!going.includes("film-talk-hello"));
  /* And the first thing said turns the one into the other without the page being opened again. */
  assert.match(TALK_SCRIPT, /talk\.className = nt\.className;\s*const hello = talk\.querySelector\("\.film-talk-hello"\);\s*if \(hello && !nt\.querySelector\("\.film-talk-hello"\)\) hello\.remove\(\);/);
  const css = readFileSync("src/ui/shell.ts", "utf8");
  /* The lines take only the room they need, so the box is under the last of them: a conversation of one line isn't a tall empty column with a box at its foot. */
  assert.ok(css.includes(".film-talk-scroll{flex:0 1 auto;min-height:0;overflow-y:auto;") && !css.includes(".film-talk-scroll{flex:1 1 auto"));
  assert.ok(!/class="film-talk-scroll">\s*<div style="margin-top:auto/.test(going), "and nothing pushes them to the foot");
});
