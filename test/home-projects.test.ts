/**
 * HOME IS YOUR PROJECTS (src/ui/pages/home-projects.ts), and free photographs
 * from Wikimedia Commons (src/stock-commons.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { chooseFace, chosenFaces, faceOf, facesOf } from "../src/film-face.ts";
import { coverOf, SHAPES, TINTS, tintsFor } from "../src/project-tint.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { sceneFrameAt } from "../src/ui/pages/film-board.ts";
import { PROJ_GO, PROJ_LANDED, PROJ_LAST, PROJ_NEW, renderProjects, STARTS, whenSays, type ProjectCard } from "../src/ui/pages/home-projects.ts";
import { filmNow, getFilmPlan, openSampleScene } from "../src/film-store.ts";
import { COMMONS_FILES, commonsSearch, commonsUrl, readCommons } from "../src/stock-commons.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const NOW = Date.UTC(2026, 11, 22, 18);
const p = (o: Partial<ProjectCard> = {}): ProjectCard => ({ id: "p1", title: "The moon <child>", kind: "Film", poster: "/media/x.jpg", secs: 145.4, parts: 2, updatedAt: NOW - 3 * 3600_000, ...o });

test("a project is a card with its picture, its name and what it is; with none, Home says so and how to start", () => {
  const html = renderProjects({ projects: [p(), p({ id: "p2", title: "A cut", kind: "Cut", poster: null, secs: null, parts: null, updatedAt: NOW - 30 * 86_400_000 })], working: ["“A cut”"], now: NOW });
  assert.match(html, /<a href="\/p\/p1"[\s\S]*?src="\/media\/x\.jpg"[\s\S]*?The moon &lt;child&gt;<\/span>[\s\S]*?Film · 2:25 · 2 parts · 3 hours ago/);
  assert.match(html, /href="\/p\/p2"[\s\S]*?Cut · 22 Nov/);
  assert.ok(html.includes("Working on “A cut”."));
  const none = renderProjects({ projects: [], working: [], now: NOW });
  assert.ok(none.includes("Nothing yet.") && !none.includes("proj-grid"));
  for (const s of STARTS) assert.ok(none.includes(`href="${s.href}"`) && none.includes(s.name));
  assert.deepEqual([whenSays(NOW, NOW), whenSays(NOW - 5 * 60_000, NOW), whenSays(NOW - 26 * 3600_000, NOW), whenSays(NOW - 3 * 86_400_000, NOW)], ["just now", "5 minutes ago", "yesterday", "3 days ago"]);
});

test("Home is the projects, its old tab leads there, and a link that means the room still gets the room", () => {
  const src = readFileSync(new URL("../src/index.ts", import.meta.url).pathname, "utf8"), home = src.slice(src.indexOf('app.get("/", async (c) => {'), src.indexOf("async function projectsHandler("));
  assert.ok(home.includes("if (!visitor) return homeHandler(c);") && home.includes('if (c.req.query("tab") === "projects") return c.redirect("/", 303);'));
  assert.ok(home.includes("? roomHandler(c) : projectsHandler(c, visitor.id, visitor.email);") && home.includes('app.get("/make", (c) => roomHandler(c));'));
  assert.ok(src.includes('app.get("/projects", (c) => c.redirect("/", 303));'));
  const room = readFileSync(new URL("../src/ui/pages/room.ts", import.meta.url).pathname, "utf8");
  assert.doesNotMatch(room, /tab\("Words"/, "words that did nothing when pressed");
});

const shot = (o: Partial<PlayShot>): PlayShot => ({ section: "s1", shot: 1, look: "picture", faint: false, drawing: null, image: null, ...o }) as unknown as PlayShot;

test("ACCEPTANCE: a film is known by a shot of its own: the one chosen, or the first real picture no project above it is showing; a shot not made is never it", async () => {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await openSampleScene(db, "u1"), now = await filmNow(db, id, (await getFilmPlan(db, id))!), shots = shotsNow(now), stage = new Map(shots.filter((x) => x.stage).map((x) => [x.section, x.stage]));
  const faces = facesOf(shots, (x) => sceneFrameAt(stage.get(x.section), x));
  /* What is on screen as it opens, and never a picture that is only stored with it. */
  assert.match(faceOf(faces, null)!.img!, /moon|first/);
  assert.equal(faceOf(faces, null)!.at, "s1:0");
  const one = faceOf(faces, null)!, two = faceOf(faces, null, new Set([one.key]))!;
  assert.notEqual(two.key, one.key, "two films of the same pictures don't show the same one");
  const last = faces.at(-1)!;
  assert.equal(faceOf(faces, last.at, new Set([last.key]))!.at, last.at, "the person's choice stands, whoever else has it");
  assert.equal(faceOf(faces, "s99:0")!.at, "s1:0", "and one that isn't in the film any more is no choice");
  const none = () => undefined, list = facesOf([shot({ faint: true, drawing: {} as never }), shot({ shot: 2, drawing: {} as never }), shot({ shot: 3, clip: { src: "/media/a.mp4", durS: 1, fromS: 0, sound: false } }), shot({ shot: 4, image: "/media/b.jpg" }), shot({ shot: 5 }), shot({ shot: 6, look: "credits", image: "x" }), shot({ shot: 7, scene: { key: "s1", at: 0 }, image: "x" })], none);
  assert.deepEqual(list.map((f) => [f.at, f.key, f.real]), [["s1:1", "drawn:s1:1", false], ["s1:2", "/media/a.mp4", true], ["s1:3", "/media/b.jpg", true]]);
  assert.equal(faceOf(list, null)!.at, "s1:2", "something real before something drawn");
  assert.equal(faceOf(list, null, new Set(["/media/a.mp4", "/media/b.jpg"]))!.at, "s1:1", "and its own drawing before somebody else's picture");
  assert.equal(faceOf([...list].reverse(), null, new Set(["/media/a.mp4", "/media/b.jpg"]))!.at, "s1:1");
  assert.equal(faceOf([], null), null);
  await chooseFace(db, id, { section: "s1", i: 4 }, 1); await chooseFace(db, id, { section: "s1", i: 2 }, 2);
  assert.deepEqual([...(await chosenFaces(db, "u1"))], [[id, "s1:2"]]);
  assert.equal((await chosenFaces(db, "u2")).size, 0);
});

test("ACCEPTANCE: every project has a colour of its own: eight made one after another are eight colours, and one made later never changes an earlier one's", () => {
  const ids = Array.from({ length: 40 }, (_, i) => `01M${String(i).padStart(4, "0")}${(i * 7919) % 997}`), all = tintsFor(ids);
  for (let i = 0; i + TINTS.length <= ids.length; i++) assert.equal(new Set(ids.slice(i, i + TINTS.length).map((x) => all.get(x)!.name)).size, TINTS.length, String(i));
  for (const n of [1, 5, 12]) for (const [id, t] of tintsFor(ids.slice(0, n))) assert.deepEqual(all.get(id), t);
  assert.deepEqual([...tintsFor([...ids].reverse())].map(([k, t]) => [k, t.name]).sort(), [...all].map(([k, t]) => [k, t.name]).sort(), "whatever order they are asked for in");
  /* Light enough on it to be read: 4.5 to 1. */
  const lum = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, k) => n + v * [0.2126, 0.7152, 0.0722][k], 0), ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const t of TINTS) assert.ok(ratio(t.lit, t.deep) >= 4.5 && ratio(t.lit, t.dark) >= 4.5 && ratio("#ECECF1", t.deep) >= 7, t.name);
  for (let i = 0; i + SHAPES <= ids.length; i++) assert.equal(new Set(ids.slice(i, i + SHAPES).map((x) => all.get(x)!.shape)).size, SHAPES, "nor the same shape on its cover");
  assert.equal(new Set(ids.slice(0, 8).map((id) => coverOf(id, all.get(id)!))).size, 8);
  assert.doesNotMatch(coverOf("x", { ...TINTS[0], shape: 0 }), /<text|<image/);
});

test("ACCEPTANCE: the last one worked on is large with the way back in; what is new says so; two of one name say when each was made; what hasn't been touched for a fortnight folds away", () => {
  const day = 86_400_000, at = (d: number, o: Partial<ProjectCard>) => p({ poster: null, updatedAt: NOW - d * day, madeAt: NOW - 40 * day, ...o });
  const list = [at(0, { id: "a", title: "Moon", landed: 2 }), at(1, { id: "b", title: "NASA as a medium", landed: 1 }), at(2, { id: "c", title: "nasa as a medium ", madeAt: NOW - 22 * day }), at(3, { id: "d", title: "Fresh", madeAt: NOW - day, unopened: true }), at(3, { id: "f", title: "Made yesterday, and worked in since", madeAt: NOW - day }), at(15, { id: "e", title: "Old" })];
  const html = renderProjects({ projects: list, working: [], now: NOW }), cards = Object.fromEntries(html.split('<div class="proj-card').slice(1).map((x) => [/href="\/p\/(\w+)"/.exec(x)![1], x]));
  assert.ok(html.split("proj-big").length === 2 && cards.a.startsWith(" proj-big") && cards.a.includes(PROJ_LAST) && cards.a.includes(PROJ_GO) && cards.a.includes(PROJ_LANDED(2)));
  assert.ok(cards.b.includes("1 new thing in it") && cards.b.includes("made 12 Nov") && cards.c.includes("made 30 Nov"));
  assert.ok(!cards.a.includes("made ") && !cards.c.includes("proj-tag") && cards.d.includes(`>${PROJ_NEW}</span>`) && !cards.f.includes("proj-tag"));
  const older = html.slice(html.indexOf('class="proj-older"'), html.indexOf("</details>"));
  assert.ok(older.includes('href="/p/e"') && !older.includes('href="/p/d"') && !html.includes('class="proj-older" open'));
  assert.ok(!renderProjects({ projects: list.slice(2), working: [], now: NOW }).includes("proj-older"), "with only a few, nothing is folded");
  assert.ok(Object.values(cards).every((x) => x.includes('class="item-rename"') && x.includes("data-cover")));
  /* Decision 85: every card is the app's own flat dark one; what tells them apart is the picture, and with none, a cover of its own. */
  assert.deepEqual([...new Set(Object.values(cards).map((x) => /background:(#\w+)/.exec(x)![1]))], ["#17171B"]);
  assert.equal(new Set(Object.values(cards).map((x) => /data-cover[^>]*>([\s\S]*?)<\/svg>/.exec(x)![1])).size, 6);
  /* A picture that doesn't load leaves its cover, never an empty box. */
  assert.match(renderProjects({ projects: [p()], working: [], now: NOW }), /onerror="this\.remove\(\)"[^>]*><span data-cover data-under aria-hidden="true"><svg/);
  for (const t of TINTS) assert.ok(!html.includes(t.deep) && !html.includes(t.dark), `${t.name} fills nothing`);
});

const file = (title: string, o: object = {}, meta: object = {}) => ({ title: `File:${title}`, index: 1, imageinfo: [{ width: 2400, height: 1600, mime: "image/jpeg", url: `https://${COMMONS_FILES}/x/${title}`, thumburl: `https://${COMMONS_FILES}/t/1920px-${title}`, descriptionurl: "https://commons.wikimedia.org/wiki/x", extmetadata: { LicenseShortName: { value: "Public domain" }, Artist: { value: "<a href='x'>Bernard Gotfryd</a>" }, DateTimeOriginal: { value: "1967" }, ImageDescription: { value: "McLuhan &amp; a <b>television</b>" }, ...meta }, ...o }] });
const read = (...f: unknown[]) => readCommons({ query: { pages: f } });

test("a free photograph is taken with who made it and on what terms; anything not free, too small or not a photograph's file is passed over", async () => {
  assert.deepEqual(read(file("Marshall_McLuhan_1967.jpg")), [{ id: "commons:Marshall McLuhan 1967", name: "File:Marshall_McLuhan_1967.jpg", terms: "Public domain", title: "Marshall McLuhan 1967", year: "1967", credit: "Bernard Gotfryd, public domain", thumb: `https://${COMMONS_FILES}/t/500px-Marshall_McLuhan_1967.jpg`, file: `https://${COMMONS_FILES}/t/1920px-Marshall_McLuhan_1967.jpg`, page: "https://commons.wikimedia.org/wiki/x", size: [1920, 1280], about: "McLuhan & a television" }]);
  assert.equal(read(file("a.jpg", {}, { LicenseShortName: { value: "CC BY-SA 4.0" } }))[0].credit, "Bernard Gotfryd, CC BY-SA 4.0");
  for (const terms of ["Fair use", "CC BY-NC 2.0", "GFDL", "", undefined]) assert.deepEqual(read(file("a.jpg", {}, { LicenseShortName: { value: terms } })), [], String(terms));
  assert.deepEqual(read(file("a.jpg", { width: 341 }), file("b.svg", { mime: "image/svg+xml" }), file("c.jpg", { thumburl: "https://evil.example/x.jpg" }), { title: "File:d.jpg" }), []);
  assert.deepEqual(read({ ...file("two.jpg"), index: 2 }, { ...file("one.jpg"), index: 1 }).map((x) => x.title), ["one", "two"], "in the order they were found");
  assert.deepEqual([readCommons(null), readCommons({ query: {} })], [[], []]);
  const asked: string[] = [], get = (async (u: string, i: { headers: Record<string, string> }) => { asked.push(u, i.headers["user-agent"]); return new Response(JSON.stringify({ query: { pages: [file("a.jpg")] } })); }) as unknown as typeof fetch;
  assert.equal((await commonsSearch(get, "Marshall McLuhan")).length, 1);
  assert.deepEqual([asked[0], /Aldershot/.test(asked[1])], [commonsUrl("Marshall McLuhan"), true]);
  assert.deepEqual(await commonsSearch((async () => { throw new Error("down"); }) as never, "x"), []);
  assert.deepEqual(await commonsSearch(get, " "), []);
});
