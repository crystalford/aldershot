/**
 * SCENE BY SCENE (src/film-scenes.ts, src/ui/pages/film-scenes.ts) — the
 * canvas's Scenes.dc.html: the strip, the open scene, a card per shot with
 * the one next thing, and the five steps.
 *
 * Held to the canvas's own rules (`sceneDone`, `madeP`, `voiceDone`, the
 * card states and STEPS) on the sample film, and to its words: every
 * sentence the page builds is checked against the page it was ported from.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { sceneDone, sceneState, sceneView, shotCard, touchedScenes } from "../src/film-scenes.ts";
import { filmFrom, markWatched, openSampleFilm, sampleFilmPlan, watchedScenes } from "../src/film-store.ts";
import { renderScenes } from "../src/ui/pages/film-scenes.ts";
import type { SectionRule } from "../src/film-plan.ts";
import type { FilmDrawing } from "../src/film-drawings.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The Scenes page, and the Studio's for the one button it borrows from there ("Paste a link"). */
const canvas = ["Scenes.dc.html", "Studio.dc.html"].map((f) => readFileSync(join(import.meta.dirname, "..", "design", "canvas", f), "utf8")).join("\n");
const NONE = new Set<string>();
const opts = (o: Partial<Parameters<typeof sceneView>[2]> = {}) => ({ touched: NONE, watched: NONE, busy: NONE, unbacked: NONE, facts: false, ...o });
const film = filmFrom(sampleFilmPlan(), {});
const sec = (id: string) => film.sections.find((s) => s.id === id)!;

test("a scene is finished when every shot is made and every line of yours is in your voice; on its way once something has happened to it", () => {
  /* s2: McLuhan's archive clip, a hold, and you on camera with your line recorded. */
  assert.equal(sceneDone(sec("s2")), true);
  assert.equal(sceneDone(sec("s1")), false, "Scout's find is waiting for your eye");
  assert.equal(sceneDone(sec("s4")), false, "made, but your line isn't recorded");
  assert.equal(sceneState(sec("s2"), NONE), "finished");
  assert.equal(sceneState(sec("s3"), NONE), "rough");
  assert.equal(sceneState(sec("s3"), new Set(["s3"])), "on its way");
  const touched = touchedScenes({ rules: [{ section: "s5" }, {}], finds: [{ ref: { section: "s6", i: 0 } }], takes: [{ ref: { section: "s7", i: 2 } }], drawings: [{ ref: { section: "s3", i: 1 } }] });
  assert.deepEqual([...touched].sort(), ["s3", "s5", "s6", "s7"]);
});

test("each shot's card: where it stands, and the one thing to press, in the canvas's words", () => {
  const c = (id: string, i: number, o: { busy?: string[]; unbacked?: string[]; f?: typeof film } = {}) => shotCard((o.f ?? film).sections.find((s) => s.id === id)!, i, new Set(o.busy ?? []), new Set(o.unbacked ?? []));
  const found = c("s1", 0);
  assert.deepEqual([found.state, found.acts.map((a) => a.label), found.why, found.dot], ["Scout found it — is it right?", ["Use it", "Find another"], "Linked at its source, credited on screen.", "work"]);
  assert.deepEqual(found.acts.map((a) => (a.kind === "post" ? a.act : a.href)), ["use", "another"]);
  const drawn = c("s3", 0);
  assert.deepEqual([drawn.state, drawn.acts.map((a) => a.label), drawn.dot], ["Still rough", ["Keep it drawn"], "open"]);
  const real = c("s5", 0);
  assert.deepEqual([real.acts.map((a) => a.label), real.why], [["Find the real thing", "Paste a link"], "Something real goes here."]);
  assert.deepEqual(real.acts.map((a) => a.kind === "go" && a.href), ["fill", "link"]);
  const out = c("s5", 0, { busy: ["s5:0"] });
  assert.deepEqual([out.state, out.busy, out.acts.length, out.dot], ["Being made", "Scout is looking", 0, "work"]);
  assert.equal(c("s3", 1, { busy: ["s3:1"] }).busy, "Sketch is drawing");
  const rec = c("s4", 0);
  assert.deepEqual([rec.state, rec.acts.map((a) => a.label), rec.why], ["Pictured · your line to record", ["Record this line"], `${sec("s4").blocks[0].dur} seconds`]);
  assert.equal(rec.lineYours && !rec.lineRecorded, true);
  const done = c("s2", 2);
  assert.deepEqual([done.state, done.acts.length, done.dot, done.lineRecorded], ["Done", 0, "done", true]);
  assert.deepEqual(c("s2", 2, { unbacked: ["s2:2"] }).acts.map((a) => a.label), ["Back it"]);
  /* A drawing Sketch has made is a draft for your eye; you on camera, still to shoot, is only yours. */
  const DRAWN: FilmDrawing = { id: "d", ref: { section: "s3", i: 1 }, state: "done", drawing: { design: "quote", words: { text: "x", who: "y" } } as never, why: null, at: 9 };
  const WANT: SectionRule = { id: "w", on: true, kind: "picture", section: "s4", block: 0, status: "wanted", at: 9 };
  const f2 = filmFrom(sampleFilmPlan(), { drawings: [DRAWN], rules: [WANT] });
  const draft = c("s3", 1, { f: f2 });
  assert.deepEqual([draft.state, draft.acts.map((a) => a.label), draft.why], ["A draft — is it right?", ["Use it", "Draw it again"], ""]);
  const you = c("s4", 0, { f: f2 });
  assert.deepEqual([you.acts.length, you.why], [0, "Only you can shoot this."]);
  /* Someone else's words are the line too, never as yours. */
  const sync = c("s2", 0);
  assert.equal(sync.lineYours, false);
  assert.ok(sync.line);
  for (const s of [found, drawn, real, out, rec, done, draft, you]) {
    assert.ok(canvas.includes(s.state), s.state);
    for (const a of s.acts) assert.ok(canvas.includes(a.label), a.label);
    if (s.why && !/seconds$/.test(s.why)) assert.ok(canvas.includes(s.why), s.why);
  }
});

test("the scene: its five steps, what's next, and the strip of every scene", () => {
  const v = sceneView(film, "s4", opts({ touched: new Set(["s3"]) }))!;
  assert.equal(v.scene.where, `Scene 4 of 21 · Act 1 · ${Math.floor(sec("s4").durS / 60)}:${String(Math.round(sec("s4").durS) % 60).padStart(2, "0")}`);
  assert.deepEqual(v.scene.question, { kind: "Raises", text: sec("s4").question.text });
  assert.deepEqual([v.prev, v.next], ["s3", "s5"]);
  assert.deepEqual(v.steps.map((x) => [x.name, x.done]), [["Written", true], ["Proven", true], ["Voiced", false], ["Pictured", false], ["Watched", false]]);
  assert.equal(v.steps[1].detail, "Your own argument.", "the film doesn't check its facts");
  assert.equal(v.nextStep, 2);
  assert.equal(v.nextLine, "Next: voiced — the first card on the left with a blue button.");
  assert.equal(v.watchNext, false);
  assert.equal(v.finished, null);
  assert.equal(v.tally, "1 of 21 scenes finished");
  assert.deepEqual(v.strip.map((x) => x.state).slice(0, 4), ["rough", "finished", "on its way", "rough"]);
  assert.deepEqual(v.strip.filter((x) => x.current).map((x) => x.id), ["s4"]);
  assert.deepEqual(v.strip.map((x) => x.dur), film.sections.map((s) => s.durS));
  /* Everything made: watching it through is what's left — then it's finished, and the next one not finished is offered. */
  const two = sceneView(film, "s2", opts())!;
  assert.deepEqual([two.nextStep, two.watchNext, two.nextLine], [4, true, "Everything’s made. Watch it once, start to finish, and it’s done."]);
  assert.deepEqual(two.finished, { head: `“${sec("s2").title}” is finished.`, sub: "1 of 21 scenes done.", next: { id: "s3", title: sec("s3").title } });
  const seen = sceneView(film, "s2", opts({ watched: new Set(["s2"]) }))!;
  assert.deepEqual([seen.nextStep, seen.nextLine, seen.steps[4].detail], [-1, "This scene is finished.", "You watched it through."]);
  /* Claims, when the film checks them. */
  const proven = sceneView(film, "s4", opts({ facts: true, unbacked: new Set(["s4:0", "s4:2"]) }))!;
  assert.deepEqual([proven.steps[1].done, proven.steps[1].detail], [false, "2 claims still need their receipt."]);
  assert.equal(sceneView(film, "s4", opts({ facts: true, unbacked: new Set(["s4:0"]) }))!.steps[1].detail, "1 claim still needs its receipt.");
  assert.equal(sceneView(film, "s4", opts({ facts: true }))!.steps[1].detail, "Every claim sourced.");
  assert.deepEqual(sceneView(film, "s4", opts({ facts: false, unbacked: new Set(["s4:0"]) }))!.steps[1], { name: "Proven", done: true, detail: "Your own argument." }, "claims aren't counted while the film doesn't check them");
  /* The next one offered is the next not finished: s3 finished too, so s4. */
  const s3done: SectionRule[] = [0, 1, 2].map((i) => ({ id: `p${i}`, on: true, kind: "picture", section: "s3", block: i, status: "approved", at: 9 }) as SectionRule).concat([{ id: "v", on: true, kind: "sound", section: "s3", block: 1, sound: "rec", at: 9 } as SectionRule]);
  const fin3 = filmFrom(sampleFilmPlan(), { rules: s3done });
  assert.equal(sceneDone(fin3.sections[2]), true);
  assert.deepEqual(sceneView(fin3, "s2", opts())!.finished!.next, { id: "s4", title: sec("s4").title });
  /* No scene asked for, or one the film doesn't have: the first not finished. */
  assert.equal(sceneView(film, null, opts())!.scene.id, "s1");
  assert.equal(sceneView(film, "nope", opts())!.scene.id, "s1");
  for (const s of ["Every line drafted.", "No words — the pictures carry it.", "Your own argument.", "Every claim sourced.", "Nothing to record.", "You watched it through.", "Play it once, start to finish.", "This scene is finished.", "Everything’s made. Watch it once, start to finish, and it’s done.", " — the first card on the left with a blue button.", " scenes finished", " is finished.", " lines recorded", "Raises", "Answers"]) assert.ok(canvas.includes(s), s);
});

test("the page: every scene a link, each card's button a form or a page, and watching it through one press", () => {
  const v = sceneView(film, "s1", opts())!;
  const html = renderScenes({ projectId: "p1", title: "NASA as a medium", v });
  assert.doesNotMatch(html, /<script/, "the page has no script of its own");
  assert.equal((html.match(/href="\/p\/p1\/film\/scenes\?scene=s\d+"/g) ?? []).length >= 21, true);
  assert.match(html, /<form method="post" action="\/p\/p1\/film\/scenes"[^>]*><input type="hidden" name="scene" value="s1"><input type="hidden" name="section" value="s1"><input type="hidden" name="block" value="0"><input type="hidden" name="do" value="use"><button type="submit"[^>]*>Use it<\/button><\/form>/);
  assert.match(html, /<input type="hidden" name="do" value="another"><button type="submit"[^>]*>Find another<\/button>/);
  assert.match(html, /href="\/p\/p1\/film\?scene=s1&amp;play=0#now"[^>]*>Play the scene</);
  assert.match(html, /href="\/p\/p1\/film\?scene=s1"[^>]*>The whole film</);
  assert.doesNotMatch(html, /film\/scenes\/watched/, "nothing to watch through until everything's made");
  assert.ok(html.includes("Next: <span data-content>pictured</span><span> — the first card on the left with a blue button.</span>"));
  const s5 = renderScenes({ projectId: "p1", title: "t", v: sceneView(film, "s5", opts())! });
  assert.match(s5, /href="\/p\/p1\/film\/fill\?scene=s5"[^>]*>Find the real thing</);
  assert.match(s5, /href="\/p\/p1\/film\/shot\?at=s5%3A0#link"[^>]*>Paste a link</);
  assert.match(s5, /href="\/p\/p1\/film\/booth\?line=s5%3A2"[^>]*>Record this line</);
  const s2 = renderScenes({ projectId: "p1", title: "t", v: sceneView(film, "s2", opts())! });
  assert.match(s2, /<form method="post" action="\/p\/p1\/film\/scenes\/watched"[^>]*><input type="hidden" name="scene" value="s2"><button type="submit"[^>]*>Watch it through<\/button><\/form>/);
  assert.match(s2, /href="\/p\/p1\/film\/scenes\?scene=s3"[^>]*>Next: “/);
  for (const s of ["Scene by scene", "The whole film", "From rough to finished", "This scene", "Play the scene", "Watch it through", "Rough", "On its way", "Finished", "Next scene (→)", "Other ways to tell this scene, in the Studio"]) assert.ok(canvas.includes(s), s);
});

test("watched through: kept, every time, and read back as the scenes watched", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  assert.deepEqual([...(await watchedScenes(db, id))], []);
  await markWatched(db, id, "s2", 1);
  await markWatched(db, id, "s2", 2);
  await markWatched(db, id, "s5", 3);
  assert.deepEqual([...(await watchedScenes(db, id))].sort(), ["s2", "s5"]);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_watched").get() as { n: number }).n, 3, "nothing overwritten");
  assert.deepEqual([...(await watchedScenes(db, "other"))], []);
});
