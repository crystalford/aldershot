/**
 * THE ONCE-OVER OF 22 DEC: every screen photographed on a desktop and a
 * phone, and what was rough on them put right. What ran off the side of a
 * phone is held by the gate's own check (scripts/check-phone.cjs), which
 * looks at the pages in a browser; these hold the rest.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NOT_FOUND, renderNotFound } from "../src/ui/pages/not-found.ts";
import { renderReceiptsAdmin } from "../src/ui/pages/receipts-admin.ts";
import { allProjectsSays, HOME_SHOWS, LIST_SHOWS, renderProjects, type ProjectCard } from "../src/ui/pages/home-projects.ts";
import { editList, type ProjectRow } from "../src/ui/pages/projects.ts";
import { renderLanding } from "../src/ui/pages/landing.ts";

const root = join(import.meta.dirname, "..");
const src = (f: string): string => readFileSync(join(root, f), "utf8");

test("a wrong address gets a page that says so and where to go; a program gets JSON; neither says whether the thing exists", () => {
  const mine = renderNotFound(true), anyone = renderNotFound(false);
  for (const html of [mine, anyone]) assert.ok(html.includes(`<h1`) && html.includes(NOT_FOUND.title) && html.includes(NOT_FOUND.why));
  assert.match(mine, /<a href="\/"[^>]*>Your projects<\/a>/);
  assert.match(anyone, /<a href="\/"[^>]*>Back to the start<\/a>/);
  assert.ok(!/yours|permission|sign in/i.test(anyone), "the same words whether it is gone, wrong, or somebody else's");
  const index = src("src/index.ts"), at = index.indexOf("app.notFound(async (c) => {"), body = index.slice(at, index.indexOf("\n});", at));
  assert.ok(at > 0);
  assert.ok(body.includes('if (path.startsWith("/api/") || path.startsWith("/media/")') && body.includes('return c.json({ error: "not found" }, 404);'));
  assert.ok(body.includes("renderNotFound(Boolean(user))), 404);"), "and the page is still a 404");
  assert.ok(body.includes('email: user?.email ?? null'), "with the bar of whoever is signed in");
  assert.match(body, /try \{\s*await ensureV2Schema\(c\.env\.DB\);\s*user = await currentUser\(c\.env, c\.req\.header\("cookie"\)\);\s*\} catch \{/, "a database that can't say who is asking doesn't stop it, and one with no tables yet is given them first");
});

test("Receipts for viewers is a page of the app: in the shell, with the way back to its project, in both of its states", () => {
  const off = renderReceiptsAdmin({ projectId: "p<1>", title: "The <launch>", url: null });
  assert.match(off, /<a href="\/p\/p&lt;1&gt;"[^>]*>‹ The &lt;launch&gt;<\/a>/);
  assert.ok(off.includes(">Publish it</button>") && off.includes('name="do" value="publish"') && off.includes("Nothing is public until you press this."));
  assert.ok(!off.includes("Take it down"));
  const on = renderReceiptsAdmin({ projectId: "p1", title: "", url: "https://a.example/r/tok<en>" });
  assert.ok(on.includes(">https://a.example/r/tok&lt;en&gt;</div>") && on.includes('href="https://a.example/r/tok&lt;en&gt;"'));
  assert.ok(on.includes(">Take it down</button>") && on.includes('name="do" value="revoke"') && !on.includes("Publish it") && on.includes("‹ Untitled"));
  for (const html of [on, off]) assert.ok(!/#d8b96a|<html|<body/i.test(html), "none of the page it used to be");
  const index = src("src/index.ts"), at = index.indexOf("const receiptsAdmin = async (c: Ctx) => {"), body = index.slice(at, index.indexOf("\n};", at));
  assert.ok(body.includes('return c.html(page({ title: `Receipts for viewers') && body.includes("renderReceiptsAdmin({ projectId: project.id, title: project.title, url })"));
  assert.ok(body.includes("if (!project) return c.notFound();"));
});

const NOW = Date.UTC(2026, 11, 22, 18);
const card = (n: number): ProjectCard => ({ id: `p${n}`, title: `Film ${n}`, kind: "Film", poster: null, secs: 60, parts: 1, updatedAt: NOW - n * 60_000 });
const row = (n: number): ProjectRow => ({ id: `p${n}`, title: `Cut ${n}`, kind: "cut", pct: 0, runtime_s: null, next_action: null, poster_r2_key: null, updated_at: NOW - n * 60_000, needs: 0, beats: 0 });
const many = <T>(n: number, of: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => of(i + 1));
const ids = (html: string): string[] => [...html.matchAll(/href="\/p\/(p\d+)[/"]/g)].map((m) => m[1]);

test("projects are listed whole in one place, Home, and a long list there is the newest twelve until all of it is asked for", () => {
  const few = renderProjects({ projects: many(HOME_SHOWS, card), working: [], now: NOW });
  assert.equal(new Set(ids(few)).size, HOME_SHOWS);
  assert.ok(!few.includes("/?all=1"), "twelve is all of twelve");
  const lots = renderProjects({ projects: many(40, card), working: [], now: NOW });
  assert.deepEqual([...new Set(ids(lots))], many(HOME_SHOWS, (i) => `p${i}`), "the first twelve it was given, which are the newest");
  assert.match(lots, /<a href="\/\?all=1"[^>]*>Show all 40 projects<\/a>/);
  const all = renderProjects({ projects: many(40, card), working: [], now: NOW, all: true });
  assert.equal(new Set(ids(all)).size, 40);
  assert.ok(!all.includes("/?all=1"));
  assert.ok(src("src/index.ts").includes('renderProjects({ projects: cards, working, all: c.req.query("all") === "1" })'));
  assert.equal(allProjectsSays(3), "Show all 3 projects");
});

test("the lists of projects elsewhere show the newest and lead to Home for the rest; the room no longer has one", () => {
  const short = editList(many(LIST_SHOWS, row));
  assert.equal(new Set(ids(short)).size, LIST_SHOWS);
  assert.ok(!short.includes("/?all=1"));
  const long = editList(many(60, row).reverse());
  assert.deepEqual([...new Set(ids(long))].sort(), many(LIST_SHOWS, (i) => `p${i}`).sort(), "the newest, whatever order they came in");
  assert.match(long, /<a href="\/\?all=1"[^>]*>Show all 60 projects<\/a>/);
  const cut = src("src/ui/pages/cut.ts");
  assert.ok(cut.includes("others = every.slice(0, LIST_SHOWS);") && cut.includes("allProjectsSays(every.length + 1)"), "a cut's own list counts the cut it is in");
  assert.ok(src("src/ui/pages/room.ts").includes('TABS.filter(([t]) => t !== "projects").map('));
});

test("a project has an address of its own, which Home's cards and the Receipts page lead to: it opens the film, the material or the cut", () => {
  const index = src("src/index.ts"), at = index.indexOf('app.get("/p/:id", async (c) => {'), body = index.slice(at, index.indexOf("\n});", at));
  assert.ok(at > 0, "there was no such route, and every card on Home led to the not-found page");
  assert.ok(body.includes("const project = await getProject(c.env.DB, c.req.param(\"id\"), user.id);") && body.includes("if (!project) return c.notFound();"), "somebody else's is not found");
  assert.ok(body.includes('return c.redirect(`/p/${project.id}/${(await getFilmPlan(c.env.DB, project.id)) ? "film" : project.kind === "collection" ? "material" : "cut"}`, 302);'));
  assert.ok(at < index.indexOf('app.get("/p/:id/:stagePath"'));
  const card = renderProjects({ projects: [{ id: "p9", title: "t", kind: "Film", poster: null, secs: 1, parts: 1, updatedAt: NOW }], working: [], now: NOW });
  assert.match(card, /<a href="\/p\/p9" /);
  assert.ok(renderReceiptsAdmin({ projectId: "p9", title: "t", url: null }).includes('<a href="/p/p9" '));
});

test("there is one Home: the old one's address leads to it for somebody signed in", () => {
  const index = src("src/index.ts");
  assert.ok(index.includes('return (await currentUser(c.env, c.req.header("cookie"))) ? c.redirect("/", 303) : homeHandler(c);'));
  assert.ok(!index.includes('app.get("/home", homeHandler);'));
  /* And the labelling page isn't under Footage on the bar. */
  assert.ok(index.includes('{ title: "What backs what — Aldershot", view: "archive", at: null, screenLabel: "Labelling", email: user.email }'));
});

test("the landing page's section links leave a phone, so Sign in and Start a film stay on it", () => {
  const html = renderLanding({ google: false, error: null, sentTo: null, devLink: null } as never);
  /* Their display was on the element, which outranks the rule that hides them: they never left. */
  assert.match(html, /<nav class="nav-anchor" style="(?![^"]*display)/);
  assert.ok(html.includes(".nav-anchor{display:flex;"));
  assert.ok(html.indexOf(".nav-anchor{display:flex;") < html.indexOf(".nav-anchor{display:none}"), "and the rule that hides them comes after the one that shows them");
});


test("the cut editor's box is the same three things: the words, a microphone and Send; how much it decides is on Settings", () => {
  const cut = src("src/ui/pages/cut.ts"), at = cut.indexOf('<form class="pass-form"'), form = cut.slice(at, cut.indexOf("</form>", at));
  assert.ok(at > 0);
  assert.equal((form.match(/<button /g) ?? []).length, 2, "a microphone and one button");
  assert.ok(form.includes('class="asst-mic" aria-label="${BOX_SAY}"') && form.includes('<span class="asst-mic-label"></span>'), "the microphone has no word on it while it waits");
  assert.ok(form.includes('>${BOX_SEND}</button>') && !form.includes("Run it") && !form.includes("dial("));
  assert.ok(form.includes('<span class="asst-hint"'), "and somewhere to say it is listening");
  const client = src("src/ui/client.ts");
  assert.match(client, /hint: assist\.querySelector\("\.asst-hint"\),\s*idleLabel: "",/);
});
