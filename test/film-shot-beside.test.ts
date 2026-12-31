/**
 * A SHOT OPENS BESIDE THE FILM (decision 72).
 *
 * Acceptance in the person's terms: press a shot on the film's page and its
 * page opens under the player with the storyboard still there; what is done
 * in it shows in the film beside it; and nothing about the shot's own page
 * is a second copy that could say something else. Underneath: the panel is
 * the shot's own page, drawn without what the film page around it already
 * has; both say which film they were drawn from, and the film page is made
 * again when the panel's is not its own. The browser's half (the panel
 * opening, following, and the page being made again) is pressed in
 * scripts/check-presses.cjs.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { computeFilm } from "../src/film-plan.ts";
import { editShot, filmNow, getFilmPlan, openSampleFilm, sampleFilmPlan } from "../src/film-store.ts";
import { filmRev } from "../src/film-rev.ts";
import { renderShot, type ShotPageData } from "../src/ui/pages/film-shot.ts";
import { page as shell } from "../src/ui/shell.ts";
import { playerScript } from "../src/ui/pages/film-player.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (f: string) => readFileSync(join(import.meta.dirname, "..", "src", f), "utf8");
const film = computeFilm(sampleFilmPlan());
const shot = (at: string, more: Partial<ShotPageData> = {}): string => {
  const [sid, i] = at.split(":");
  return renderShot({ projectId: "p1", film, section: film.sections.find((s) => s.id === sid)!, i: Number(i), drawings: [], edited: false, oldTake: false, saved: null, takes: [], versions: [], picked: null, now: 0, ...more } as ShotPageData);
};

test("ACCEPTANCE: two pages drawn from the same film say so, and a film that has changed says something else", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await openSampleFilm(db, "u1");
  const plan = (await getFilmPlan(db, id))!;
  const a = filmRev(await filmNow(db, id, plan)), again = filmRev(await filmNow(db, id, plan));
  assert.match(a, /^[0-9a-f]{16}$/);
  assert.equal(a, again, "read twice, the same film");
  /* A shot's line rewritten is a different film; put back by a second rule, a third. */
  await editShot(db, id, plan, { section: "s3", i: 1 }, { line: "Other words." });
  const b = filmRev(await filmNow(db, id, plan));
  assert.notEqual(b, a);
  /* It reads everything a film's pages draw from, and nothing that moves by itself. */
  const now = await filmNow(db, id, plan);
  for (const k of ["rules", "finds", "takes", "drawings", "clips", "scenes"] as const) assert.notEqual(filmRev({ ...now, [k]: [...now[k], { x: 1 }] } as never), b, k);
  assert.notEqual(filmRev({ ...now, wide: { ...now.wide, captions: !now.wide.captions } }), b);
  assert.notEqual(filmRev({ ...now, film: { ...now.film, totalS: now.film.totalS + 1 } }), b, "the film as its rules compute it");
  assert.notEqual(filmRev({ ...now, beat: { bpm: 120 } } as never), b);
  assert.equal(filmRev({ ...now, busy: new Set(["s1:0"]), failed: true, missed: [{ section: "s1", i: 0 }] } as never), b, "who is out looking is not the film");
});

test("ACCEPTANCE: beside the film the shot's page leaves out what the film page has — its list and its still — and says which film it was drawn from", () => {
  const html = shot("s3:1", { panel: true, rev: "abc123" });
  assert.match(html, /<div class="shot-room" data-panel data-film-rev="abc123">\s*<div class="shot-panel">/);
  assert.ok(!html.includes('<nav class="shot-film"'), "the storyboard beside it is the list");
  assert.match(html, /<div class="shot-see" hidden /, "the player over it is the picture");
  /* Everything else is the same page: what it needs, how it is made, the one form. */
  assert.ok(html.includes('<section id="job"') && html.includes('data-row="picture"') && html.includes('action="/p/p1/film/shot"') && html.includes(">Next shot<"));
  /* A picture the camera is aimed on is something to press: its still stays. */
  const photo = { id: "c", ref: { section: "s2", i: 2 }, key: "u/u1/films/p1/c.jpg", mime: "image/jpeg", durMs: null, at: 1, fromMs: 0, sourceId: null, note: null };
  assert.match(shot("s2:2", { panel: true, clip: photo } as Partial<ShotPageData>), /<div class="shot-see" style=/);
  /* A way out of the shot is a way out of the page around it; another shot stays in the panel; a form is never sent out. */
  const script = html.slice(html.lastIndexOf('<script type="module">'));
  assert.ok(script.includes('if (href.charAt(0) === "#" || a.target) continue;') && script.includes('if (to.origin !== location.origin || !/\\/film\\/shot$/.test(to.pathname)) a.target = "_top";'));
  assert.ok(!script.includes("form"));
  /* On its own page it is whole, and still says which film. */
  const own = shot("s3:1", { rev: "abc123" });
  assert.match(own, /<div class="shot-room" data-film-rev="abc123">\s*<nav class="shot-film"/);
  assert.match(own, /<div class="shot-see" style=/);
  assert.ok(!own.includes('a.target = "_top"') && !own.includes("data-panel"));
  assert.ok(!shot("s3:1").includes("data-film-rev"));
});

test("a page shown inside another is drawn without the bar", () => {
  const opts = { title: "T", view: "room" as const, screenLabel: "Shot", email: "a@example.com" };
  const whole = shell(opts, "<p>body</p>"), bare = shell({ ...opts, bare: true }, "<p>body</p>");
  assert.ok(whole.includes('class="bar-row"') && whole.includes(">Projects<"));
  assert.ok(!bare.includes('class="bar-row"') && !bare.includes(">Projects<") && !bare.includes("a@example.com"));
  assert.ok(bare.includes("<p>body</p>") && bare.includes('data-screen-label="Shot"') && bare.includes('<script src="/app.js" type="module"></script>') && bare.includes("<title>T</title>"));
});

test("the routes: the shot is in its panel when the film page asks for it or the browser says the request is for a frame, and both pages say which film", () => {
  const index = src("index.ts");
  assert.ok(index.includes('const panel = c.req.query("panel") === "1" || c.req.header("sec-fetch-dest") === "iframe";'));
  assert.ok(index.includes('{ title: project.title, view: "room", screenLabel: "Shot", email: user.email, bare: panel },'));
  assert.ok(index.includes("        panel, rev: filmRev(now),\n"));
  assert.ok(index.includes("renderFilm({ big: playerBig(c.req.header(\"cookie\")), page: isNew, view, ...lib, rev: filmRev(now), playing: shotsNow(now), projectId: project.id,"));
  const page = src("ui/pages/film.ts");
  assert.equal(page.split('${d.rev ? ` data-film-rev="${esc(d.rev)}"` : ""}>').length, 4, "on the storyboard, on the Script and on the new page");
});

test("the film page's half: wide enough it opens the shot beside the film, follows it, and is made again only when the panel was drawn from another film", () => {
  const js = playerScript();
  /* Where there is room for both; narrower, a link goes where it says. */
  assert.ok(js.includes('const roomy = () => typeof matchMedia === "function" && matchMedia("(min-width:1180px)").matches;'));
  assert.ok(js.includes('if (!a || a.hasAttribute("data-shot-full") || (a.target && a.target !== "_self") || !roomy() || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;'));
  /* Not the Timeline, whose room is laid out another way. */
  assert.ok(js.includes('const room = document.querySelector(".film-room:not(.film-time)");'));
  /* Made again from the film as it now is: never on the panel's first page, so a page made again can't make itself again. */
  assert.ok(js.includes('if (shotLoads > 1 && theirs && mine && theirs.getAttribute("data-film-rev") !== mine) {'));
  /* Where it stands, with nothing reloaded (decision 87); made again whole only when that failed or there is no conversation to do it. */
  assert.ok(js.includes('if (talkCol) document.dispatchEvent(new CustomEvent("film-changed", { detail: { failed: again } }));\n      else { again(); return; }'));
  assert.match(src("ui/pages/film-talk.ts"), /addEventListener\("film-changed", async \(e\) => \{\s*try \{[\s\S]*?await redraw\(res, \{ why: e\.detail\.why, by: e\.detail\.by \}\);\s*\} catch \(err\) \{ e\.detail\.failed\(\); \}/);
  assert.ok(src("ui/pages/film-talk.ts").includes("if (sd && ns) sd.replaceWith(ns);"));
  assert.ok(js.includes("shotLoads = 0;") && js.includes("shotLoads += 1;"));
  /* Sent on to something that isn't a shot, the panel gives the whole window to it. */
  assert.ok(js.includes("if (!/\\/film\\/shot$/.test(loc.pathname)) { location.href = loc.href; return; }"));
  /* Only the page that made itself again opens the panel again, and only once: where it was is written down as it reloads and nowhere else, and read once. */
  assert.equal(js.split("sessionStorage.setItem(SHOT_KEY").length, 2);
  assert.ok(js.includes("try { const was = sessionStorage.getItem(SHOT_KEY); sessionStorage.removeItem(SHOT_KEY); if (was && roomy()) openShot(was); } catch (e) {}"));
  /* With a shot open, a press on another shot's line opens that one; with none open it only plays. */
  assert.ok(js.includes('if (pressed && shotPanel.at() && shotPanel.at() !== pressed) shotPanel.open("/p/" + encodeURIComponent(first.root.getAttribute("data-project")) + "/film/shot?at=" + encodeURIComponent(pressed));'));
  assert.ok(js.includes('shotPanel.at = () => (drawer ? shotAt : "");') && js.includes("shotPanel.open = openShot;"));
  /* Room for three columns: the panel has its own, and the player keeps its place. */
  assert.ok(js.includes('const three = matchMedia("(min-width:1500px)").matches;') && js.includes("(three ? room : first.root).appendChild(drawer);") && js.includes('if (three) room.classList.add("shot-wide");') && js.includes('room.classList.remove("shot-open", "shot-wide", "shot-big");'));
  assert.ok(js.includes('document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer) closeShot(); });'));
  /* The conversation comes with it (decision 84): moved, never copied, and put back where it was. */
  assert.ok(js.includes('talkWas = document.createComment("talk"); talkCol.replaceWith(talkWas);') && js.includes("if (talkWas && talkCol) { talkWas.replaceWith(talkCol); talkWas = null; }") && js.includes("talkHome();\n    drawer.remove();"));
  assert.ok(js.includes("if (talkCol && three) first.root.appendChild(talkCol);") && js.includes("drawer.appendChild(talkCol);"));
  /* Something said that changes the film draws the panel again, and never over something typed in it. */
  assert.ok(js.includes('if (!typed && theirs && theirs.getAttribute("data-film-rev") !== room.getAttribute("data-film-rev")) { shotLoads = 0; frame.contentWindow.location.reload(); }'));
  assert.ok(!src("ui/shell.ts").includes(".film-room.shot-open>.film-talk{display:none}"));
  assert.ok(js.includes('doc.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && !typed) closeShot(); });'));
  /* "You were here" is for coming back from a shot's own page. */
  assert.ok(js.includes("if (!a || e.defaultPrevented) return;"));
  /* The script is one template: a backtick would end it. */
  assert.ok(!js.slice(js.indexOf("A SHOT OPENS BESIDE THE FILM"), js.indexOf("THE LIST FOLLOWS THE FILM")).includes("`"));
});
