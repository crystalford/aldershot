/**
 * HOME IS YOUR PROJECTS (src/ui/pages/home-projects.ts), and free photographs
 * from Wikimedia Commons (src/stock-commons.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { renderProjects, STARTS, whenSays, type ProjectCard } from "../src/ui/pages/home-projects.ts";
import { filmNow, filmPoster, getFilmPlan, openSampleScene } from "../src/film-store.ts";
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

test("a film is known by a picture out of it", async () => {
  const raw = new DatabaseSync(":memory:"); schema(raw);
  const db = fakeD1(raw) as unknown as D1Database, id = await openSampleScene(db, "u1"), now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  assert.match(filmPoster(now)!, /^\/assets\/scene\/(first|moon|bootprint)\.webp$/);
  assert.equal(filmPoster({ clips: [], scenes: [{ ...now.scenes[0], pictures: { moon: "/assets/scene/moon.webp", n2: "/media/a.jpg" } }] }), "/media/a.jpg");
  assert.equal(filmPoster({ clips: [], scenes: [] }), null);
  assert.equal(filmPoster({ ...now, clips: [{ key: "u/u1/mine.jpg", mime: "image/jpeg" }] as never }), "/media/u/u1/mine.jpg", "a photo of the person's own first");
});

const file = (title: string, o: object = {}, meta: object = {}) => ({ title: `File:${title}`, index: 1, imageinfo: [{ width: 2400, height: 1600, mime: "image/jpeg", url: `https://${COMMONS_FILES}/x/${title}`, thumburl: `https://${COMMONS_FILES}/t/1920px-${title}`, descriptionurl: "https://commons.wikimedia.org/wiki/x", extmetadata: { LicenseShortName: { value: "Public domain" }, Artist: { value: "<a href='x'>Bernard Gotfryd</a>" }, DateTimeOriginal: { value: "1967" }, ImageDescription: { value: "McLuhan &amp; a <b>television</b>" }, ...meta }, ...o }] });
const read = (...f: unknown[]) => readCommons({ query: { pages: f } });

test("a free photograph is taken with who made it and on what terms; anything not free, too small or not a photograph's file is passed over", async () => {
  assert.deepEqual(read(file("Marshall_McLuhan_1967.jpg")), [{ id: "commons:Marshall McLuhan 1967", title: "Marshall McLuhan 1967", year: "1967", credit: "Bernard Gotfryd, public domain", thumb: `https://${COMMONS_FILES}/t/500px-Marshall_McLuhan_1967.jpg`, file: `https://${COMMONS_FILES}/t/1920px-Marshall_McLuhan_1967.jpg`, page: "https://commons.wikimedia.org/wiki/x", size: [1920, 1280], about: "McLuhan & a television" }]);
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
