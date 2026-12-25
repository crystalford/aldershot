/**
 * THE OWNER'S OWN MATERIALS (src/materials.ts, decision 82): a document is
 * read without any of it becoming markup; a file of the house is one of four
 * kinds and nothing else; the page lists what the code can draw; and every
 * way in asks who is asking first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { HOUSE_DOCS, houseFile, isHouseDoc, mdHtml, screensFrom } from "../src/materials.ts";
import { HOUSE, renderHouse, renderHouseDoc } from "../src/ui/pages/materials.ts";
import { DESIGNS } from "../src/sketch.ts";

test("a document is read as these documents are written: headings, lists that keep their numbers, a line's own marks", () => {
  assert.equal(mdHtml("# 13 · Decisions\n\nThe reasoning."), "<h1>13 · Decisions</h1>\n<p>The reasoning.</p>");
  assert.equal(mdHtml("## Shape\n### Small"), "<h2>Shape</h2>\n<h3>Small</h3>");
  /* Decision 41 is decision 41, wherever the list starts and whatever is between. */
  assert.equal(mdHtml("41. **One room.** Nine became one. *Every extra place.*\n\n42. Next."), '<ol><li value="41"><strong>One room.</strong> Nine became one. <em>Every extra place.</em></li><li value="42">Next.</li></ol>');
  assert.equal(mdHtml("- one\n- two\n\nafter"), "<ul><li>one</li><li>two</li></ul>\n<p>after</p>");
  assert.equal(mdHtml("1. one\n- two"), '<ol><li value="1">one</li></ol>\n<ul><li>two</li></ul>', "a change of kind is a new list");
  assert.equal(mdHtml("- one\n  and more of it\n- two"), "<ul><li>one and more of it</li><li>two</li></ul>");
  assert.equal(mdHtml("a line\nand its\nnext"), "<p>a line and its next</p>");
  assert.equal(mdHtml("**Beat** — one unit. *Not* \"clip\" (`footage.js`)."), "<p><strong>Beat</strong> — one unit. <em>Not</em> &quot;clip&quot; (<code>footage.js</code>).</p>");
  assert.equal(mdHtml("> said\n\n---\n\nthen"), "<blockquote>said</blockquote>\n<hr>\n<p>then</p>");
  assert.equal(mdHtml("```\n<b> * not *\n```"), "<pre><code>&lt;b&gt; * not *</code></pre>");
  assert.equal(mdHtml("a * b * c and 2*3*4"), "<p>a * b * c and 2*3*4</p>", "a star with space round it is a star");
  assert.equal(mdHtml("`a*b*c` and `**x**`"), "<p><code>a*b*c</code> and <code>**x**</code></p>", "nothing inside code is marked");
});

test("nothing in a document is ever markup, and a link goes only to an https page", () => {
  assert.equal(mdHtml('<script>alert(1)</script> & <img src=x onerror="y">'), "<p>&lt;script&gt;alert(1)&lt;/script&gt; &amp; &lt;img src=x onerror=&quot;y&quot;&gt;</p>");
  assert.equal(mdHtml("# <b>x</b>"), "<h1>&lt;b&gt;x&lt;/b&gt;</h1>");
  assert.equal(mdHtml("- <i>x</i>"), "<ul><li>&lt;i&gt;x&lt;/i&gt;</li></ul>");
  assert.equal(mdHtml("[the page](https://example.com/a?b=1)"), '<p><a href="https://example.com/a?b=1" rel="noopener">the page</a></p>');
  for (const bad of ["[x](javascript:alert(1))", "[x](http://example.com)", "[x](/house)", '[x](https://a.com"onclick="y)']) assert.ok(!mdHtml(bad).includes("<a "), bad);
});

test("a file of the house is a canvas screen, the print sheet, a logo or a frame, and nothing else", () => {
  assert.equal(houseFile("/house/canvas/Start%20here.dc.html"), "/house/canvas/Start here.dc.html");
  assert.equal(houseFile("/house/canvas/support.js"), "/house/canvas/support.js");
  assert.equal(houseFile("/house/sheet/Logo%20Print%20Sheet.dc.html"), "/house/sheet/Logo Print Sheet.dc.html");
  assert.equal(houseFile("/house/logo/aldershot-for-dark.svg"), "/house/logo/aldershot-for-dark.svg");
  /* The canvas's frames are the app's own. */
  assert.equal(houseFile("/house/assets/frame-1.png"), "/assets/frame-1.png");
  for (const no of ["/house/docs/words.md", "/house/canvas.json", "/house/canvas/", "/house/canvas/a/b.js", "/house/canvas/..%2F..%2Fassets%2Fx.png", "/house/canvas/%2e%2e/x", "/house/logo/..", "/house/canvas/a\\b", "/house/other/x.js", "/assets/frame-1.png", "/house/canvas/%E0%A4%A", "/house//canvas/x.js"]) assert.equal(houseFile(no), null, no);
});

test("the canvas's list is its screens; anything else in it is dropped", () => {
  assert.deepEqual(screensFrom([{ file: "Home.dc.html", name: "Home", what: "Projects" }, { file: "Start here.dc.html", name: "Start here" }, { file: "../x.dc.html", name: "x" }, { file: "evil.html", name: "e" }, { name: "none" }, null, "s"]), [{ file: "Home.dc.html", name: "Home", what: "Projects" }, { file: "Start here.dc.html", name: "Start here", what: "" }]);
  assert.deepEqual(screensFrom(null), []);
  assert.deepEqual(screensFrom({ file: "Home.dc.html" }), []);
});

test("the page: the logo with its files, each screen of the canvas, each document, and what the code can draw", () => {
  const html = renderHouse({ screens: [{ file: "Start here.dc.html", name: "Start <here>", what: "How it fits & more" }] });
  for (const f of ["aldershot-for-dark.svg", "aldershot-for-dark.png", "aldershot-for-light.svg", "aldershot-for-light.png"]) assert.ok(html.includes(`href="/house/logo/${f}" download`), f);
  assert.ok(html.includes('href="/house/canvas/Start%20here.dc.html"'));
  assert.ok(html.includes("Start &lt;here&gt;") && html.includes("How it fits &amp; more") && !html.includes("<here>"));
  assert.ok(html.includes('href="/house/sheet/Logo%20Print%20Sheet.dc.html"'));
  for (const [id, d] of Object.entries(HOUSE_DOCS)) assert.ok(html.includes(`href="/house/read/${id}"`) && html.includes(d.name), id);
  for (const href of ["/manual", "/landing"]) assert.ok(html.includes(`href="${href}"`), href);
  /* A page that sends a signed-in person away is not offered to the one person who can be here. */
  assert.ok(!html.includes('href="/signin"'));
  /* Every design the engine draws, by the name and the line the engine's own table gives it. */
  const designs = /<div id="house-designs"[\s\S]*?<\/div><\/div>/.exec(html)![0];
  for (const d of Object.values(DESIGNS)) assert.ok(designs.includes(`>${d.name.replace(/&/g, "&amp;")}<`), d.name);
  assert.ok(html.includes(`<span>${HOUSE.designs}</span> <span data-content>${Object.keys(DESIGNS).length}</span>`));
  assert.ok(html.includes("Drawn, Painted, Clay, Paper cut, Abstract"));
  /* With no list of screens the canvas isn't offered, rather than offered empty. */
  assert.ok(!renderHouse({ screens: [] }).includes(HOUSE.canvas));
  assert.doesNotMatch(html, /border-left/, "flat cards: no accent bar on a card's edge");
});

test("a document's page is its words and the way back", () => {
  const html = renderHouseDoc({ doc: "words", html: mdHtml("# Glossary\n\n**Beat** — one unit.") });
  assert.ok(html.includes('<a href="/house"') && html.includes("<article><h1><span data-content>Glossary</span></h1>"));
  /* Every run of its words is marked as the document's own, the words after a closing tag too. */
  assert.ok(html.includes("<p><strong><span data-content>Beat</span></strong><span data-content> — one unit.</span></p>"));
  assert.ok(isHouseDoc("decisions") && isHouseDoc("design-language") && !isHouseDoc("toString") && !isHouseDoc("nope"));
});

test("every way into the house asks who is asking first, and nothing under it is served without the Worker", () => {
  const src = readFileSync("src/index.ts", "utf8");
  assert.match(src, /async function houseOwner\(c: Ctx\) \{\n  const user = await requireUser\(c\);\n  return user\.is_owner \? user : null;\n\}/);
  const routes = [...src.matchAll(/app\.(get|post|put|delete|all)\("(\/house[^"]*)", async \(c\) => \{\n([\s\S]*?)\n\}\);/g)];
  assert.deepEqual(routes.map((r) => `${r[1]} ${r[2]}`), ["get /house", "get /house/read/:doc", "get /house/*"]);
  for (const r of routes) {
    /* The first thing each does, and the second: ask, and turn away anyone else. Nothing is read or sent before it. */
    assert.ok(r[3]!.startsWith("  const user = await houseOwner(c);\n  if (!user) return c.notFound();\n"), `${r[2]} asks first`);
  }
  /* The files are the app's files, and the app's files are served before the Worker unless it says otherwise. */
  const wrangler = readFileSync("wrangler.jsonc", "utf8");
  assert.match(wrangler, /"assets": \{[^}]*"run_worker_first": \["\/house\/\*"\][^}]*\}/);
  assert.match(wrangler, /"build": \{ "command": "node scripts\/house-assets\.cjs" \}/);
  /* The copies are never committed: one of each. */
  const ignore = readFileSync(".gitignore", "utf8");
  for (const d of ["/public/house/canvas", "/public/house/canvas.json", "/public/house/sheet", "/public/house/docs"]) assert.ok(ignore.split("\n").includes(d), d);
});

test("the copy step touches nothing that is already right, puts back what changed, and takes away what no longer belongs", () => {
  const out = join(mkdtempSync(join(tmpdir(), "house-")), "house"), run = () => execFileSync("node", ["scripts/house-assets.cjs"], { env: { ...process.env, HOUSE_OUT: out } });
  run();
  const words = join(out, "docs", "words.md"), was = statSync(words), stray = join(out, "docs", "gone.md");
  writeFileSync(stray, "x");
  run();
  const now = statSync(words);
  assert.deepEqual([now.ino, now.mtimeMs], [was.ino, was.mtimeMs], "a file already right is the same file, never away for a moment");
  assert.ok(!existsSync(stray));
  assert.equal(readFileSync(words, "utf8"), readFileSync("docs/handoff/14-GLOSSARY.md", "utf8"));
  assert.doesNotMatch(readFileSync("scripts/house-assets.cjs", "utf8"), /recursive: true, force: true/, "no folder is cleared");
});
