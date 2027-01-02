/**
 * THE FILM, STORED AND ON SCREEN — doc 22, row 9b.
 *
 * What a person can now do: press the sample film in the room, land on a page
 * that draws its acts and scenes, each scene saying its one need. What must
 * hold: the plan goes in and comes out through the closed schema, nothing
 * derived is stored, pressing twice doesn't make a second copy, and the page
 * offers nothing it can't do yet.
 */
import { renderProjects } from "../src/ui/pages/home-projects.ts";
import { test } from "node:test";
import { standing } from "../src/film-standing.ts";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PlanShapeError } from "../src/film-plan.ts";
import { sectionNeed } from "../src/film-needs.ts";
import { actName, filmFrom, getFilmPlan, listFilms, openSampleFilm, sampleFilmPlan, saveFilmPlan, SAMPLE_VERSION } from "../src/film-store.ts";
import { developedS, renderFilm, waitingS } from "../src/ui/pages/film.ts";
import { renderRoom, type RoomData } from "../src/ui/pages/room.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const db = () => {
  const d = new DatabaseSync(":memory:");
  schema(d);
  return { raw: d, db: fakeD1(d) as unknown as D1Database };
};

test("a plan goes in and comes back the same", async () => {
  const { db: d } = db();
  const plan = sampleFilmPlan();
  await saveFilmPlan(d, "p1", plan);
  assert.deepEqual(await getFilmPlan(d, "p1"), plan);
  assert.equal(await getFilmPlan(d, "nobody"), null);
});

test("nothing derived is stored: a plan carrying a total is refused, and nothing is written", async () => {
  const { db: d, raw } = db();
  const plan = { ...sampleFilmPlan(), totalS: 1180 } as unknown as ReturnType<typeof sampleFilmPlan>;
  await assert.rejects(saveFilmPlan(d, "p1", plan), PlanShapeError);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM film_plans").get() as { n: number }).n, 0);
});

test("a row that isn't a plan fails on the way out instead of drawing half a film", async () => {
  const { db: d, raw } = db();
  raw.prepare("INSERT INTO film_plans (project_id, plan, updated_at) VALUES ('p1', ?, 0)").run(JSON.stringify({ claim: "c", acts: [] }));
  await assert.rejects(getFilmPlan(d, "p1"), PlanShapeError);
});

test("the sample film: the canvas's own, with its acts named as a person would say them", () => {
  assert.equal(actName("ACT 1 · THE LINE"), "The line");
  assert.equal(actName("ACT 2 · FICTION FIRST, THEN THE SIGNAL"), "Fiction first, then the signal");
  const plan = sampleFilmPlan();
  assert.deepEqual(plan.acts, ["The line", "Fiction first, then the signal", "Who reads the message"]);
  assert.equal(plan.targetS, 1200);
  assert.equal(plan.sections.length, 21, "the canvas's twenty-one scenes");
  assert.equal(plan.sections.reduce((n, s) => n + s.blocks.reduce((m, b) => m + b.dur, 0), 0), 1200, "twenty minutes, as the canvas says");
  /* What the page does to its rows, done here too. */
  const at = (k: string) => { const [s, i] = k.split(":"); return plan.sections.find((x) => x.id === s)!.blocks[Number(i)]; };
  assert.equal(at("s3:1").picture.status, "have", "a drawing Sketch has made (DRAWN) stays made");
  assert.equal(at("s5:1").picture.status, "ghost", "one he hasn't is a ghost: described, not made");
  assert.equal(at("s3:0").picture.status, "ghost", "and so is a card nobody has set");
  assert.deepEqual([at("s21:1").picture.kind, at("s21:1").picture.status], ["you", "wanted"], "the canvas's \"shoot\": yours to film");
});

test("pressing for the sample twice opens the same project, not a second copy", async () => {
  const { db: d, raw } = db();
  const a = await openSampleFilm(d, "u1");
  const b = await openSampleFilm(d, "u1");
  assert.equal(a, b);
  assert.equal((raw.prepare("SELECT COUNT(*) AS n FROM v2_projects WHERE user_id = 'u1'").get() as { n: number }).n, 1);
  const row = raw.prepare("SELECT title, kind FROM v2_projects WHERE id = ?").get(a) as { title: string; kind: string };
  assert.deepEqual([row.title, row.kind], ["NASA as a medium", "essay"]);
  /* Somebody else gets their own. */
  assert.notEqual(await openSampleFilm(d, "u2"), a);
  /* And a deleted copy isn't reopened. */
  raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(a);
  assert.notEqual(await openSampleFilm(d, "u1"), a);
});

test("a copy of an older sample is kept as it is, and the current sample is made beside it", async () => {
  const { db: d, raw } = db();
  const old = await openSampleFilm(d, "u1");
  /* As a copy made before the canvas's film was the sample: version 1, and worked on. */
  raw.prepare("UPDATE film_plans SET sample = 1, plan = ? WHERE project_id = ?").run(JSON.stringify({ ...sampleFilmPlan(), claim: "the old one" }), old);
  const now = await openSampleFilm(d, "u1");
  assert.notEqual(now, old, "the current sample is its own project");
  assert.equal(await openSampleFilm(d, "u1"), now, "and pressing again opens it");
  assert.equal((raw.prepare("SELECT plan FROM film_plans WHERE project_id = ?").get(old) as { plan: string }).plan.includes("the old one"), true, "the old copy is not written over");
  assert.equal(SAMPLE_VERSION, 2);
  const films = await listFilms(d, "u1");
  assert.deepEqual(films.map((f) => [f.id, f.sample]).sort(), [[now, true], [old, false]].sort(), "both listed; the current one is the sample");
});

test("films are listed, so the crawl can reach one: a project with no film plan is not a film", async () => {
  const { db: d, raw } = db();
  raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at) VALUES ('cut1', 'u1', 'A cut', 'cut', 0, 0)").run();
  const id = await openSampleFilm(d, "u1");
  assert.deepEqual((await listFilms(d, "u1")).map((f) => ({ ...f })), [{ id, title: "NASA as a medium", sample: true }]);
  assert.deepEqual(await listFilms(d, "u2"), []);
});

test("ACCEPTANCE: the page draws every act and scene, each scene with its one need", () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan);
  const html = renderFilm({ projectId: "p1", title: "NASA as a medium", plan, rules: [] });
  for (const a of plan.acts) assert.ok(html.includes(a), a);
  for (const s of film.sections) {
    assert.ok(html.includes(s.title.replace(/&/g, "&amp;")), s.title);
    assert.ok(html.includes(sectionNeed(s).says), `${s.title}: ${sectionNeed(s).says}`);
  }
  assert.equal((html.match(/<details data-scene/g) ?? []).length, film.sections.length);
  assert.match(html, /Video essay, 20 minutes/);
});

test("the numbers on the page are the film's, computed", () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan);
  const all = film.sections.flatMap((s) => s.blocks);
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [] });
  const m = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  /* Where it stands is counted from the film and said under the player (src/film-standing.ts; the page's own test is test/film-standing.test.ts). */
  const st = standing(film, []);
  assert.ok(html.includes(`id="stands" data-level="${st.level}"`) && html.includes(`>${st.why.replace(/’/g, "’")}</div>`), "where it stands");
  /* Every section says how long it is, and every picture when it starts. */
  for (const s of film.sections) assert.ok(html.includes(`>${m(s.durS)}</span>`), s.id);
  assert.ok(film.sections.every((s) => html.includes(`<div class="sb-at" data-content>${m(s.startS)}</div>`)), "each section's first picture is at the section's start");
  /* Developed means nothing left to do: a pictured shot whose line is still
     a draft isn't developed, and one back from the crew isn't either. */
  assert.ok(developedS(all) < film.totalS - waitingS(all));
});

test("the first scene with something to do is the one that opens", () => {
  const plan = sampleFilmPlan();
  const film = filmFrom(plan);
  const first = film.sections.find((s) => sectionNeed(s).kind !== "done")!;
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [] });
  assert.equal((html.match(/<details data-scene="[^"]+" open/g) ?? []).length, 1);
  const opened = html.slice(html.search(/<details data-scene="[^"]+" open/));
  assert.ok(opened.slice(0, 2000).includes(first.title.replace(/&/g, "&amp;")));
});

test("every button goes where its need says: Look through, Fill, Record", () => {
  const plan = sampleFilmPlan();
  /* The film's own column: the conversation beside it has its own forms (test/film-talk.test.ts). */
  const html = renderFilm({ projectId: "p1", title: "t", plan, rules: [] }).split('<div class="film-main">')[1].split('<script type="module">')[0];
  /* The one box in it is for the film's next part (test/film-add.test.ts). */
  /* And Scout's press on a picture that is his to find, which sends him for it (decision 84). */
  assert.doesNotMatch(html.replace(/<details class="film-add"[\s\S]*?<\/details>/, "").replace(/<button type="button" class="film-(?:size|try)"[^>]*>[\s\S]*?<\/button>/g, "").replace(/<form data-scout method="post" action="\/p\/p1\/film\/shot\/scout"[\s\S]*?<\/form>/g, ""), /<button|<form|<input/);
  const links = [...html.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
  assert.ok(links.length > 0);
  for (const [href, label] of links) {
    if (/^Check /.test(label)) {
      assert.match(href, /^\/p\/p1\/film\/look(\?scene=[\w-]+)?$/, `${label} → ${href}`);
      assert.match(label, /^Check (1 picture|\d+ pictures|the new pictures)$/);
    } else if (["Change the picture", "Add a picture", "Add the clip"].includes(label)) {
      /* A picture's own presses go to the shot it is the picture of. */
      assert.match(href, /^\/p\/p1\/film\/shot\?at=[\w-]+%3A\d+$/, `${label} → ${href}`);
    } else if (label === "Find it for me") {
      assert.match(href, /^\/p\/p1\/film\/fill\?scene=[\w-]+$/, href);
    } else if (label === "Export") {
      assert.equal(href, "/p/p1/film/export");
    } else if (label === "Edit") {
      /* Every shot opens its own page (src/ui/pages/film-shot.ts). */
      assert.match(href, /^\/p\/p1\/film\/shot\?at=[\w-]+%3A\d+$/, href);
    } else if (["To do", "Rules"].includes(label)) {
      /* The lens bar: what's left, and its rules. (Storyboard and Script carry a drawing before their name: test/film-lenses.test.ts.) */
      assert.equal(href, { "To do": "/p/p1/film?lens=todo", Rules: "/p/p1/film?lens=rules" }[label]);
    } else if (label === "Scene by scene") {
      /* The canvas's way to the second view of the same film (src/film-scenes.ts). */
      assert.equal(href, "/p/p1/film/scenes");
    } else if (label === "The plan for this video") {
      assert.equal(href, "/p/p1/film/treatment");
    } else if (label === "Watch it") {
      assert.match(href, /^\/p\/p1\/film\?play=\d+(\.\d+)?#now$/, `${label} → ${href}`);
    } else if (/^Find /.test(label)) {
      assert.match(href, /^\/p\/p1\/film\/fill(\?scene=[\w-]+)?$/, `${label} → ${href}`);
      assert.match(label, /^Find (1 picture|\d+ pictures|pictures for every shot)$/);
    } else if (label === "Material") {
      assert.equal(href, "/p/p1/material");
    } else {
      assert.equal(label, "Record the next line");
      assert.match(href, /^\/p\/p1\/film\/booth\?line=[\w-]+%3A\d+$/, href);
    }
  }
  /* Every shot has its Edit link, to itself, in film order. */
  const f0 = filmFrom(plan, {});
  assert.deepEqual(
    links.filter(([, label]) => label === "Edit").map(([href]) => decodeURIComponent(href.split("at=")[1])),
    f0.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`)),
  );
  /* One Check per scene that's waiting on you, and the one for the whole film. */
  const f = filmFrom(plan);
  const looking = f.sections.filter((s) => sectionNeed(s).kind === "look").length;
  assert.equal(links.filter(([, l]) => /^Check /.test(l)).length, looking + 1);
  /* Every line still to record has its own Record, to its own line. */
  const toRecord = f.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, at: `${s.id}%3A${i}` }))).filter((x) => x.b.sound.mode === "vo" && x.b.sound.status !== "rec" && x.b.sound.text.trim());
  assert.ok(toRecord.length > 0);
  for (const x of toRecord) assert.ok(html.includes(`<a data-record href="/p/p1/film/booth?line=${x.at}"`), x.at);
  /* And one Record per scene whose need is a line, pointing at its first line not yet recorded. */
  for (const s of f.sections.filter((x) => sectionNeed(x).kind === "record" && sectionNeed(x).action)) {
    const i = s.blocks.findIndex((b) => b.sound.mode === "vo" && b.sound.status !== "rec");
    assert.ok(html.includes(`/film/booth?line=${s.id}%3A${i}"`), s.id);
  }
});

test("text from the plan is escaped", () => {
  const plan = sampleFilmPlan();
  plan.sections[0] = { ...plan.sections[0], title: "<b>R&D</b>" };
  const html = renderFilm({ projectId: "p1", title: "A <i>title</i>", plan, rules: [] });
  assert.ok(html.includes("&lt;b&gt;R&amp;D&lt;/b&gt;"));
  assert.ok(html.includes("A &lt;i&gt;title&lt;/i&gt;"));
  assert.ok(!html.includes("<b>R&D"));
});

test("Projects offers the sample film, as a form that opens it; the screen for starting something doesn't", () => {
  const base = {
    tab: "videos", outsidePref: "ask", askMode: "rec", attached: [], threads: [], mode: "meaning", who: "all", ext: [], q: "",
    meaningUnavailable: false, working: [], finished: [], sources: [], moments: [], projects: [], switch: [],
    counts: { sources: 0, moments: 0, external: 0 },
  } as unknown as RoomData;
  /* On Projects since 22 Dec, with the other sample: the screen for starting something had ten cards above its box, and these were two of them. */
  assert.doesNotMatch(renderRoom(base), /\/api\/film\/sample|\/api\/film\/scene/);
  const html = renderProjects({ projects: [], working: [] });
  const form = /<form method="post" action="\/api\/film\/sample"[\s\S]*?<\/form>/.exec(html);
  assert.ok(form, "the form is there");
  assert.match(form![0], /<button type="submit"/);
  assert.match(form![0], /NASA as a medium/);
  /* Not a MAKE card: those fill the composer on click, and this one leaves. */
  assert.doesNotMatch(form![0], /make-card|data-make/);
});

test("the assembled sentences are the canvas's words: every fixed piece is in design/canvas/Studio.dc.html", () => {
  /* These are data-content on the page, because the numbers inside them make
     a whole-sentence match impossible either side. So the fixed wording is
     checked here instead, piece by piece against the prototype that wrote it.
     A paraphrase in film-needs.ts or film.ts fails this. */
  const studio = readFileSync(join(import.meta.dirname, "..", "design", "canvas", "Studio.dc.html"), "utf8");
  const needs = readFileSync(join(import.meta.dirname, "..", "src", "film-needs.ts"), "utf8");
  const pieces: Array<[string, string]> = [
    /* What a section with pictures back or pictures missing says, and what the page said of the voice, were the canvas's too. They are the owner's words now (decision 70: "the language you're using is hard to understand", "even fill them? Like, why them?"), pinned whole in test/film-needs.test.ts. */
    [needs, "Play it once, start to finish."],
    [needs, "One shot is"],
    [needs, "shots are"],
    [needs, " line needs"],
    [needs, "lines need"],
    [needs, " your voice."],
  ];
  for (const [src, piece] of pieces) {
    assert.ok(src.includes(piece), `the code says ${JSON.stringify(piece)}`);
    assert.ok(studio.includes(piece), `the canvas says ${JSON.stringify(piece)}`);
  }
});
