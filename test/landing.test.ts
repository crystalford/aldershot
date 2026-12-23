/**
 * THE SIGNED-OUT PAGE (decision 62), ported from "design/canvas/Front page.dc.html".
 *
 * What a stranger reads first, so what is held here is that it opens on real
 * footage and says who cut it, that its one box leads somewhere, and that it
 * sells nothing the build doesn't do.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DOORS, FILM_S, HERO_HEAD, HERO_SAYS, PLANS, renderLanding, SAMPLE_SAYS, SHOTS } from "../src/ui/pages/landing.ts";
import { TOLD_TEXT, TOLD_WAYS } from "../src/film-wide.ts";
import { doorOf } from "../src/door.ts";

const page = (d: Partial<Parameters<typeof renderLanding>[0]> = {}) => renderLanding({ google: false, error: null, sentTo: null, devLink: null, ...d });
const html = page();
const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style>[\s\S]*?<\/style>/g, "");

test("it opens on a film: a real video in both kinds, silent until asked, with a still before it plays", () => {
  const v = /<video id="film"([^>]*)>([\s\S]*?)<\/video>/.exec(html)!;
  for (const a of [" muted", " loop", " playsinline", 'poster="/assets/dust-bowl/poster.jpg"', "aria-label="]) assert.ok(v[1].includes(a), a);
  assert.match(v[2], /src="\/sample\/film\.webm" type="video\/webm"[\s\S]*src="\/sample\/film\.mp4" type="video\/mp4"/);
  for (const m of html.matchAll(/\/assets\/dust-bowl\/[\w.-]+/g)) assert.ok(existsSync(`public${m[0]}`), m[0]);
  for (const f of ["film.webm", "film.mp4"]) assert.ok(existsSync(`public/assets/dust-bowl/${f}`));
  assert.ok(html.includes('id="film-sound" aria-pressed="false"') && html.includes("Sound off"));
});

test("and says who cut it, beside it: Aldershot didn't, and can't yet", () => {
  assert.ok(text.includes(SAMPLE_SAYS) && /cut this sample by hand/.test(SAMPLE_SAYS) && /can’t cut a montage like this by itself yet/.test(SAMPLE_SAYS));
  assert.ok(text.indexOf(SAMPLE_SAYS) < text.indexOf('id="how"'));
});

test("the strip is the film's own cut list: every shot, end to end, each with where it came from", () => {
  let at = 0;
  for (const [start, s, from] of SHOTS) { assert.equal(start, at); at += s; assert.ok(from.length > 10); }
  assert.equal(at, FILM_S);
  assert.equal((text.match(/data-shot="/g) ?? []).length, SHOTS.length);
  assert.ok(text.includes(`Shot 1 of ${SHOTS.length}. ${SHOTS[0][2]}`), "said before the script runs");
});

test("the film is served in parts, which Safari needs, and only the film is", () => {
  const src = readFileSync("src/index.ts", "utf8");
  const route = src.slice(src.indexOf('app.get("/sample/:file"'), src.indexOf('app.get("/media/*"'));
  assert.match(src, /const SAMPLE_FILES: Record<string, string> = \{ "film\.webm": "video\/webm", "film\.mp4": "video\/mp4" \};/);
  assert.ok(route.includes("status: 206") && route.includes('"content-range": `bytes ${from}-${to}/${total}`') && route.includes("status: 416"));
  assert.ok(route.indexOf("if (!type) return c.notFound();") < route.indexOf("ASSETS"), "a name that isn't one of the two asks for nothing");
});

test("the page's script parses, moves nothing for a person who asked for less, and rests off screen", () => {
  const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const f = join(mkdtempSync(join(tmpdir(), "landing-")), "landing.mjs");
  writeFileSync(f, scripts[0]);
  execFileSync(process.execPath, ["--check", f]);
  assert.match(scripts[0], /if \(seen && !calm\.matches && !document\.hidden\) play\(\); else film\.pause\(\);/);
  assert.ok(html.includes("@media (prefers-reduced-motion:reduce){*{animation:none!important"));
});

test("the box: a sentence, then the sign-in it needs; what the last sign-in answered is said there", () => {
  assert.match(html, /<div id="say-step">\s*<form id="say-form"/);
  assert.match(html, /<div id="sign-step" hidden>[\s\S]*?action="\/auth\/start"/);
  assert.equal((html.match(/action="\/auth\/start"/g) ?? []).length, 1);
  assert.match(html, /<a href="#start"[^>]*>Start a film<\/a>/);
  for (const d of [{ sentTo: "x@example.org" }, { error: "google" }]) {
    const back = page(d);
    assert.match(back, /<div id="say-step" hidden>/);
    assert.match(back, /<div id="sign-step">/);
  }
  const sent = page({ sentTo: "x@example.org" });
  assert.ok(sent.indexOf("x@example.org") > sent.indexOf('id="start"') && sent.indexOf("x@example.org") < sent.indexOf('id="how"'));
});

test("the sentence typed here reaches the start screen's box, once, and never leaves the browser before there is an account", () => {
  const client = readFileSync("src/ui/client.ts", "utf8");
  assert.ok(html.includes('localStorage.setItem("aldershot:said"') && !/fetch\(/.test(html));
  assert.match(client, /location\.pathname === "\/" && !location\.search\) \{\s*if \(Date\.now\(\) - waiting\.at < 3600000\) location\.replace\("\/make"\);/);
  assert.match(client, /localStorage\.removeItem\("aldershot:said"\);\s*if \(before && typeof before\.text === "string"/, "taken out as it is read");
  assert.match(client, /&& !brief\.value\.trim\(\)\) \{ brief\.value = before\.text/, "and never over what is already typed");
});

test("a plain subject from somebody with no footage becomes a film, which is what the page promises", () => {
  assert.equal(doorOf({ text: "The Dust Bowl, and what caused it", video: false, empty: true }), "essay");
  assert.equal(doorOf({ text: "The Dust Bowl, and what caused it", video: false }), "cut", "with footage it is asked of the footage, as before");
  assert.equal(doorOf({ text: "tighten this recording", video: false, empty: true }), "cut", "and a sentence that asks for something else is still that");
  assert.equal(doorOf({ text: DOORS[0][1], video: false }), "essay", "the subject the page fills in is read as one either way");
});

test("directing is an example of the real thing: three asks, each with a plan of three steps, the first already laid out", () => {
  assert.equal(PLANS.length, 3);
  for (const p of PLANS) { assert.equal(p.steps.length, 3); assert.ok(text.includes(`“${p.ask}”`)); assert.ok(!/[Gg]enerate/.test(p.ask)); }
  for (const [label] of PLANS[0].steps) assert.ok(text.includes(label), label);
  assert.equal((text.match(/data-told="/g) ?? []).length, 3);
  assert.ok(text.includes(TOLD_TEXT.words.line));
  for (const w of TOLD_WAYS) assert.ok(html.includes(TOLD_TEXT[w].line), "the start screen's own sentence");
});

test("nothing is sold that isn't built", () => {
  assert.match(text, />Not built yet<\/span><span>Publishing to YouTube \(planned\)<\/span><span>Generated pictures \(planned\)<\/span><span>Working on a film from Claude \(being researched\)</);
  assert.doesNotMatch(text, /[Tt]railer|[Ee]very version|earlier cut|Story and Supercut/, "none of these is in the app");
  assert.doesNotMatch(html, /per second|36¢|12¢|\$12 a footage-hour|generated seconds|First in the queue/);
  assert.match(text, /<a href="\/manual"[^>]*>Read how it works<\/a>/);
  assert.equal((text.slice(text.indexOf('id="promises"'), text.indexOf('id="pricing"')).match(/font-size:17px;font-weight:600/g) ?? []).length, 10, "ten promises");
});

test("the heading, the sentence under it and the description are the page's own words, and no development note reaches it", () => {
  assert.equal((text.match(/<h1 /g) ?? []).length, 1);
  assert.ok(text.includes(`>${HERO_HEAD}</h1>`) && text.includes(`>${HERO_SAYS}</p>`));
  assert.ok(html.includes(`<meta name="description" content="${HERO_SAYS}"/>`));
  assert.ok(!page({ google: true }).includes("<!--"));
  assert.ok(!/\{\{|<sc-|_blob/.test(html), "nothing of the design's own format is left in it");
  /* No amber: he hates it, and it was the mark on the notice for a while. */
  assert.ok(!/#D9B36A/i.test(html));
});

test("the menu, the top of the page and every section share one pair of edges", () => {
  /* The owner, 23 Dec: "the alignment is all messed up on the home page". The top measured itself with 100vw, which counts the scrollbar, so its headline sat to the right of the logo, and the film ran off the side. */
  const css = html.slice(html.lastIndexOf("<style>"), html.lastIndexOf("</style>"));
  assert.ok(!/100vw/.test(css));
  assert.match(text, /<div class="ln-w ln-bar"/);
  assert.match(text, /<div class="ln-w hf">/);
  assert.equal((css.match(/max-width:1280px/g) ?? []).length, 1, "one width, said once");
  assert.ok(!/\.hf(-frame|-copy|-text)?\{[^}]*padding(-left|-right)?:/.test(css), "nothing at the top has sides of its own");
});
