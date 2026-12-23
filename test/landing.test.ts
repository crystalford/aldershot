/**
 * THE SIGNED-OUT PAGE, ported from design/canvas/Landing.dc.html.
 *
 * What a stranger reads first, so two things are held here: that its moving
 * pictures are one engine (src/landing-film.ts) — the still the server draws
 * is the engine's, and the page's script is the engine's own source — and
 * that it sells nothing the build doesn't do. The canvas promises generated
 * pictures, a source traced to where it began, and prices for both; none of
 * that exists, so none of it is offered as if it did.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { renderLanding } from "../src/ui/pages/landing.ts";
import { landingEngine, LANDING_STILL_S } from "../src/landing-film.ts";

const page = (d: Partial<Parameters<typeof renderLanding>[0]> = {}) =>
  renderLanding({ google: false, error: null, sentTo: null, devLink: null, ...d });
const L = landingEngine();
const DEPICT = L.SHOTS.findIndex((s) => s[1] === "depict");

test("the hero: the sample film develops a shot at a time, and the painted shot never does", () => {
  assert.ok(DEPICT >= 0, "the canvas's painted shot is in the strip");
  /* At the start only the first shot is made; by the end of a cycle, every one but the painting. */
  const first = L.hero(0).strip.map((s) => s.bg !== "transparent");
  assert.deepEqual(first, L.SHOTS.map((_, i) => i === 0));
  const late = L.hero(25.9).strip.map((s) => s.bg !== "transparent");
  assert.deepEqual(late, L.SHOTS.map((_, i) => i !== DEPICT));
  /* Whenever the player is on the painting, it is a sketch waiting — at every moment of the cycle. */
  for (let t = 0; t < 52; t += 0.1) {
    const h = L.hero(t);
    assert.equal(h.strip[DEPICT].bg, "transparent", `t=${t.toFixed(1)}`);
    if (Math.floor(t / 2.6) % L.SHOTS.length === DEPICT) {
      assert.equal(h.tag, "Waiting · a sketch for now", `t=${t.toFixed(1)}`);
      assert.ok(h.pic.includes("A sketch of what goes here"));
    }
  }
  /* The clock counts what's made: never the painting, never past the film. */
  assert.equal(L.hero(25.9).clock, `${Math.floor((284 + L.SHOTS.reduce((a, s, i) => a + (i === DEPICT ? 0 : s[0]), 0) * 1.2) / 60)}:${String(Math.floor((284 + L.SHOTS.reduce((a, s, i) => a + (i === DEPICT ? 0 : s[0]), 0) * 1.2) % 60)).padStart(2, "0")} of 20:00 made`);
  assert.ok(!L.LEGEND.some((l) => /Depiction/.test(l.name)), "no square for a kind of picture nothing makes");
});

test("the directing card works through its plan: Go, then each step, then Watch what it did", () => {
  assert.equal(L.ASKS.length, 3, "the two that plan work, and the film's style said in a person's words (test/landing-colour.test.ts)");
  assert.ok(!L.ASKS.some((a) => /Generate/.test(a)), "the canvas's ask for a generated picture is not offered");
  const at = (s: number) => L.plan(0, s);
  assert.equal(at(0).btn, "Go (Recommended)");
  assert.equal(at(0).w, "0%");
  assert.equal(at(1.6).btn, "Working on it");
  assert.match(at(1.6).steps, /4\/4[\s\S]*lnPulse[\s\S]*0\/2/, "the first step done, the second at work, the third waiting");
  assert.equal(at(8).btn, "Watch what it did");
  assert.equal(at(8).w, "100%");
  assert.match(at(8).steps, /4\/4[\s\S]*✓[\s\S]*2\/2/);
  /* It goes round: nine seconds later it is asking again. */
  assert.equal(at(9.2).btn, "Go (Recommended)");
  assert.equal(L.plan(1, 0).head, "Here’s the plan for the whole film — 3 steps.");
});

test("without its script the page shows the engine's still, and the script is the engine itself", () => {
  const html = page();
  const h = L.hero(LANDING_STILL_S);
  assert.ok(html.includes(h.pic), "the hero's picture is the engine's at the still");
  assert.ok(html.includes(`>${h.line}<`) || html.includes(h.line.replace(/“|”/g, "")), "and its line");
  for (const m of L.moves(LANDING_STILL_S)) assert.ok(html.includes(m), "each of the four moves, drawn");
  assert.equal((html.match(/data-strip /g) ?? []).length, L.SHOTS.length);
  assert.ok(html.includes(landingEngine.toString()), "the page draws with the server's engine, as source");
  assert.ok(html.includes("prefers-reduced-motion: reduce"), "and holds still for someone who asked for less motion");
});

test("the page's script parses", () => {
  const html = page();
  const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const dir = mkdtempSync(join(tmpdir(), "landing-"));
  const f = join(dir, "landing.mjs");
  writeFileSync(f, scripts[0]);
  execFileSync(process.execPath, ["--check", f]);
});

test("every Start a film reaches the box, and the box is where /auth/start's answer is said", () => {
  const html = page();
  assert.match(html, /<a href="#start"[^>]*>Start a film<\/a>/, "the nav's");
  assert.match(html, /id="start"[\s\S]{0,400}action="\/auth\/start"/, "#start is the form");
  assert.equal((html.match(/action="\/auth\/start"/g) ?? []).length, 2, "the hero's and the end's");
  assert.equal((html.match(/>Start a film<\/button>/g) ?? []).length, 2);
  /* What happened to the last attempt is said at the top, under the box, where the redirect lands. */
  const sent = page({ sentTo: "x@example.org" });
  assert.ok(sent.indexOf("x@example.org") < sent.indexOf('id="rough"'), "the notice is in the hero");
  assert.ok(sent.indexOf("x@example.org") > sent.indexOf('id="start"'));
});

test("nothing is sold that isn't built", () => {
  const html = page();
  /* Generated pictures: a planned move, never a price. */
  assert.match(html, />Generate a picture<\/span><span[^>]*>Planned</);
  assert.doesNotMatch(html, /per second|36¢|12¢|\$12 a footage-hour|generated seconds|First in the queue/);
  assert.doesNotMatch(html, /or generate a picture based on the sketch/);
  assert.doesNotMatch(html, /a generated picture can fill in/);
  assert.doesNotMatch(html, />Depictions<|>Stock</, "the canvas's tags for what isn't built");
  assert.doesNotMatch(html, /Generate a painted picture/);
  /* Scout's trace: named, and built (src/scout-trace.ts), so nothing says it's planned. */
  assert.match(html, />Traced<\/span>/);
  assert.doesNotMatch(html, />Traced<\/span><span[^>]*>Planned</);
  /* Publishing to YouTube and working from Claude were two of four cards here, marked Planned and Being researched. The page says what can be done now, so they are off it (decision 60). */
  assert.doesNotMatch(html, /Publish it|Work on it from Claude|Being researched/);
  /* How it works is the Manual, which a route serves (test/manual.test.ts). */
  assert.match(html, /<a href="\/manual"[^>]*>Read how it works<\/a>/);
  assert.match(html, /<a href="\/manual">How it works<\/a>/);
});

test("no development note reaches the public page", () => {
  /*
   * An HTML comment inside a template literal ships to anyone who views
   * source. The comments stay in the source, where they are worth
   * something; src/ui/shell.ts's noDevNotes takes them out on the way to the
   * browser and the `notes` fidelity rule holds every document to it.
   */
  assert.ok(!page().includes("<!--"), "an HTML comment reached the rendered page");
  const src = readFileSync("src/ui/pages/landing.ts", "utf8");
  assert.ok(src.includes("<!--"), "the notes were deleted rather than stripped");
});
