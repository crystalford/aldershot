/**
 * THE SIGNED-OUT PAGE (decisions 144 and 168).
 *
 * What a stranger reads first, so what is held here is that everything it
 * shows is true: each sentence at the top does what it says when it is typed
 * in the box under a film, the changes are said the way the app says them,
 * its one box leads somewhere, and it sells nothing the build doesn't do.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync, writeFileSync, mkdtempSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CHANGED, DOORS, FILM_S, HERO_HEAD, HERO_SAYS, renderLanding, SAID, SAID_FROM, SAMPLE_SAYS, SHOTS, UPRIGHT } from "../src/ui/pages/landing.ts";
import { applyEdits, quickEdit, type EditDo } from "../src/film-edit.ts";
import { filmChanges, type WatchFilm } from "../src/film-watch.ts";
import { doorOf } from "../src/door.ts";

const page = (d: Partial<Parameters<typeof renderLanding>[0]> = {}) => renderLanding({ google: false, error: null, sentTo: null, devLink: null, ...d });
const html = page();
const text = html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style>[\s\S]*?<\/style>/g, "");

const url = (n: string) => `https://www.youtube.com/watch?v=${n.padEnd(11, "0")}`, clip = (n: string, more = "") => `[clip: ${n} | ${url(n)} | 0:10-0:16 | A | free${more}]`;
const film = (...t: string[]): WatchFilm => ({ asks: [], shots: t.map((x, i) => ({ k: `s1:${i}`, t: x, d: 4 })) });

test("every sentence at the top is one the box under a film does as it is written, for nothing, and is the edit its clip shows", () => {
  const shows: Record<string, EditDo> = { freeze: "freeze", faces: "face_lock", back: "run_back", beside: "side_by_side", ring: "ring", stutter: "stutter" };
  const f = film(`He is angry before anybody has said a word.\n${clip("angry")}`, "Nobody in the film asks him why.", `"You can't expect other people to judge your work exactly as you judge it."\n${clip("howard", " | own sound")}`, `They were too sad, or too late.\n${clip("sad")}\n[then: late | ${url("late")} | 0:01-0:05 | A | free]`);
  const on: Record<string, number> = { freeze: 2, back: 3, faces: 4, beside: 4, ring: 1, stutter: 1 };
  assert.equal(new Set(SAID.map((s) => s.clip)).size, SAID.length);
  for (const s of SAID) {
    const e = quickEdit(s.say, f, on[s.clip]);
    assert.equal(e?.do, shows[s.clip], s.say);
    const done = applyEdits(f, [e!]);
    assert.deepEqual([done.did.length, done.cant.map((c) => c.why)], [1, []], s.say);
  }
  assert.equal(quickEdit(SAID.find((s) => s.clip === "ring")!.say, f, 1)!.text, "Howard");
});

test("each has its clip and a still, small enough for a phone, and the page says where they are from", () => {
  const there = readdirSync("public/assets/said");
  for (const s of SAID) for (const x of ["mp4", "jpg"]) assert.ok(there.includes(`${s.clip}.${x}`), `${s.clip}.${x}`);
  for (const f of there) assert.ok(statSync(`public/assets/said/${f}`).size < (f.endsWith(".mp4") ? 1_300_000 : 160_000), f);
  for (const [, f] of html.matchAll(/(?:src|poster)="\/assets\/([\w/.-]+)"|url\(\/assets\/([\w/.-]+)\)/g)) if (f) assert.ok(existsSync(`public/assets/${f}`), f);
  assert.ok(text.includes(SAID_FROM) && /[Cc]ut in Aldershot/.test(SAID_FROM) && /public domain/.test(SAID_FROM));
  assert.ok(!/cut .{0,30}by hand/.test(text));
});

test("ACCEPTANCE: it goes from what you ask for, to how a film gets made, to what comes out and what it costs; and every card shows the thing it is about", () => {
  assert.deepEqual([...text.matchAll(/<h2>([^<]+)<\/h2>/g)].map((m) => m[1]), ["Say how you want it cut.", "Start with whatever you have.", "Then watch it come together.", "One film, and the shorts that come out of it.", "Pricing.", "What people ask first.", "What’s your film about?"]);
  const cards = text.split(/<div class="card /).slice(1).concat(text.split(/<div class="card" /).slice(1)).filter((c) => !c.startsWith("price"));
  assert.equal(cards.length, 14);
  for (const c of cards) assert.match(c, /class="(?:show|wipe|board|outs)[ "][\s\S]*?class="tx"[^>]*><h3>/, c.slice(0, 120));
});
test("the owner, 29 Dec: not a list of everything, nor of what it won't do, and nothing sold about claims", () => {
  assert.ok(!/\bclaims?\b|\bsources?\b|[Bb]acks (?:this|it)|won’t do/.test(text));
  assert.ok(text.includes('<a href="/manual">it’s all in the manual</a>'), "the rest is one press away");
  assert.ok(!/href="\/manual\/all#/.test(text));
});
test("the shorts on it are ones made here, small, with the words of somebody who can't see them, and they play only where they can be seen", () => {
  assert.equal(UPRIGHT.length, 3);
  for (const [clip, says] of UPRIGHT) { assert.ok(existsSync(`public/assets/said/${clip}.mp4`) && existsSync(`public/assets/said/${clip}.jpg`), clip); assert.ok(html.includes(`src="/sample/said/${clip}.mp4" aria-label="${says}"`), clip); }
  assert.match(html, /<video data-up muted loop playsinline preload="none"/);
  assert.match(html, /if \(!calm\.matches && "IntersectionObserver" in window\) \{ const w = new IntersectionObserver\(\(es\) => es\.forEach/);
});

test("the film at the top is one made here, and its strip is its shots", () => {
  assert.match(SAMPLE_SAYS, /cut in Aldershot/);
  assert.deepEqual(SHOTS.map(([at, s]) => Math.round((at + s) * 100) / 100), [...SHOTS.slice(1).map(([at]) => at), FILM_S], "end to end");
  assert.equal((text.match(/<button type="button" data-at=/g) ?? []).length, SHOTS.length);
  assert.ok(statSync("public/assets/dust-bowl/film.mp4").size < 6_000_000);
});

test("the changes further down are said as the app says them", () => {
  const a = film(`This is Howard.\n${clip("howard")}`, `He thinks a mark was unfair.\n${clip("mark")}`, `"You can't expect other people to judge your work exactly as you judge it."\n${clip("judge", " | own sound")}`, `Everybody had a problem.\n${clip("all")}`, `She has been on the telephone since dinner.\n${clip("phone")}`, `Then it is morning.\n${clip("bed")}`);
  const b = film(a.shots[0].t, a.shots[4].t, a.shots[1].t, `${a.shots[2].t}\n[closer: "exactly"]`, a.shots[3].t);
  assert.deepEqual(filmChanges(a, b, 12).steps.map((s) => s.says).sort(), [...CHANGED].sort());
  for (const c of CHANGED) assert.ok(text.includes(`<span>${c}</span><b>Undo</b>`), c);
});

test("clips on the public pages are served in parts, which Safari needs, and nothing else is", () => {
  const src = readFileSync("src/index.ts", "utf8"), at = src.indexOf('app.get("/sample/:set{said|moves|dust-bowl}/:file{[a-z-]+\\\\.mp4}"'), route = src.slice(at, src.indexOf('app.get("/media/*"'));
  assert.ok(at > 0 && route.includes("status: 206") && route.includes('"content-range": `bytes ${from}-${to}/${total}`') && route.includes("status: 416"));
  assert.ok(html.includes('"/sample/said/"') && html.includes(`src="/sample/said/${SAID[0].clip}.mp4"`) && !/src="\/assets\/[^"]*\.mp4"/.test(html));
  assert.ok(!/src="\/assets\/[^"]*\.mp4"/.test(readFileSync("src/ui/pages/guide.ts", "utf8")), "nor on the manual");
});

test("the page's script parses, plays nothing by itself for a person who asked for less motion, and rests off screen", () => {
  const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const f = join(mkdtempSync(join(tmpdir(), "landing-")), "landing.mjs");
  writeFileSync(f, scripts[0]);
  execFileSync(process.execPath, ["--check", f]);
  assert.match(scripts[0], /const may = \(\) => asked \|\| \(seen && !stopped && !calm\.matches && !document\.hidden\);/);
  assert.match(scripts[0], /if \(near && !calm\.matches && !document\.hidden\)/);
  assert.ok(html.includes("@media (prefers-reduced-motion:reduce){*{animation:none!important"));
  assert.match(html, /<video id="clip" muted playsinline[^>]* aria-label="/);
  assert.match(html, /id="clip-play" class="pp" aria-pressed="false" aria-label="Play"/, "and it can be stopped");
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

test("nothing is sold that isn't built", () => {
  assert.match(text, /<summary>Can it publish to YouTube\?<\/summary><p>Not yet\./);
  assert.doesNotMatch(text, /[Tt]railer|earlier cut|Story and Supercut/, "none of these is in the app");
  assert.doesNotMatch(html, /per second|36¢|12¢|\$12 a footage-hour|generated seconds|First in the queue/);
  assert.match(text, /<nav class="nav-anchor"><a href="#how">How it works<\/a><a href="#pricing">Pricing<\/a><a href="\/manual">Help<\/a><\/nav>/, "three words anybody knows");
  assert.match(text, /<h3>We run everything<\/h3>[\s\S]*?<span class="soon">Not on sale yet\.<\/span>[\s\S]*?<h3>Use your own Claude, and pay much less<\/h3>[\s\S]*?<span class="soon">Not on sale yet\.<\/span>/, "until they can be bought");
  assert.ok(!/<h3>Free|Free with|own Claude key/.test(text), "nothing says a film is free: reading, exporting and keeping it cost us, whoever pays for Claude");
  assert.ok(!/downloader/i.test(text));
});

test("the heading, the sentence under it and the description are the page's own words, and no development note reaches it", () => {
  assert.equal((text.match(/<h1>/g) ?? []).length, 1);
  assert.ok(text.includes(`<h1>${HERO_HEAD}</h1>`) && text.includes(`>${HERO_SAYS}</p>`));
  assert.ok(html.includes(`<meta name="description" content="${HERO_SAYS}"/>`));
  assert.ok(!page({ google: true }).includes("<!--"));
  assert.ok(!/\{\{|<sc-|_blob/.test(html), "nothing of a design's own format is left in it");
  /* No amber: he hates it, and it was the mark on the notice for a while. */
  assert.ok(!/#D9B36A/i.test(html));
});

test("the menu, the top of the page and every section share one pair of edges", () => {
  /* The owner, 23 Dec: "the alignment is all messed up on the home page". */
  const css = html.slice(html.lastIndexOf("<style>"), html.lastIndexOf("</style>"));
  assert.ok(!/100vw/.test(css));
  assert.match(text, /<div class="ln-w ln-bar">/);
  assert.match(text, /<div class="ln-w hero">/);
  assert.equal((css.match(/max-width:1240px/g) ?? []).length, 1, "one width, said once");
  assert.equal((text.match(/<div (?:id="[a-z]+" )?class="ln-sec">\s*<div class="ln-w/g) ?? []).length, (text.match(/class="ln-sec"/g) ?? []).length);
});
