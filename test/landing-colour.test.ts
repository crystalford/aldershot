/**
 * THE LANDING PAGE IN COLOUR (src/landing-film.ts, src/ui/pages/landing.ts;
 * decision 58).
 *
 * The owner, 22 Dec: "go ahead and make it look great… I want to see some
 * color too, like some imagery… I don't want it to be, you know, blank… a
 * bright blue, like the sky, and some green, like a landscape shot. Vivid
 * colors. Perhaps animated too." Then, of a first try in pixels: "I think
 * the pixel will probably make it look bad instead of like high fidelity…
 * I was thinking of like Aldershot, like you know, the city". And of the
 * landscape inside the sample film's frame: "it doesn't match the video… if
 * you have the example as NASA, that doesn't really fit now, does it?"
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { landingEngine, LANDING_STILL_S } from "../src/landing-film.ts";
import { renderLanding, SHOW_IT } from "../src/ui/pages/landing.ts";
import { ACCENT } from "../src/ui/tokens.ts";

const L = landingEngine();
const html = renderLanding({ google: false, error: null, sentTo: null, devLink: null });
const draw = (kind: string, t: number, ghost = false) => L.markup(L.pic(kind, t, ghost, "what goes here"), "x");

test("a shot that is made is a picture in colour, and one that isn't is the dark sketch it was: colour means made", () => {
  for (const kind of ["you", "found", "archive"]) {
    assert.ok(draw(kind, 3).includes('<linearGradient id="x-sky"') && draw(kind, 3).includes('fill="url(#x-edge)"'), `${kind} is a picture`);
    assert.ok(!draw(kind, 3, true).includes("linearGradient") && draw(kind, 3, true).includes("A sketch of what goes here"), `${kind}, not made yet, is a sketch`);
  }
});

test("inside the film's frame a shot is of the film's own subject, and the landscape is the page's picture, outside it", () => {
  const earth = L.shot("e", "earth"), pad = L.shot("p", "pad"), moon = L.shot("m", "moon"), bay = L.bay("b");
  /* What Scout found: the Earth, vivid, over the moon's ground, in a black sky of stars, coming up. */
  assert.ok(earth.includes('<clipPath id="e-globe">') && earth.includes('stop-color="#1A6CF0"') && earth.includes('fill="#2FC46A"') && earth.includes('fill="url(#e-ground)"'));
  assert.ok(earth.includes('stop-color="#01020A"') && earth.includes("lnTwinkle") && earth.includes("lnRise 40s"));
  /* An old clip: a rocket on its pad under a bright blue sky, with green coast. */
  assert.ok(pad.includes('fill="url(#p-hull)"') && pad.includes('stroke="#E0483C"') && pad.includes('stop-color="#0A47D6"') && pad.includes('fill="url(#p-mid)"'));
  /* Yours: the moon by day over the tops of trees. Bright blue and green, and it is the moon. */
  assert.ok(moon.includes('<clipPath id="m-disc">') && moon.includes('fill="#F7FAFF"') && moon.includes('stop-color="#0A47D6"') && moon.includes('stop-color="#35BD70"') && moon.includes("lnDrift"));
  assert.ok(draw("found", 3).includes('<clipPath id="x-globe">') && draw("found", 3).includes("lnArrive"), "what Scout found comes up out of the dark");
  assert.ok(draw("archive", 3).includes('fill="url(#x-hull)"') && draw("archive", 3).includes('<feColorMatrix type="saturate" values="0.62">'), "an old clip has its colour a little gone");
  /* Your camera on it, and nobody standing in front: "I don't like the silhouette of the person with the landscape". */
  assert.ok(draw("you", 3).includes('<clipPath id="x-disc">') && draw("you", 3).includes('<path d="M48 104V60H92">') && draw("you", 3).includes("lnPulse") && !draw("you", 3).includes('fill="#0A1424"'), "the corners of a viewfinder and the recording dot, and no figure");
  /* The bay: a bright blue sky, green land, water that catches the light. In no shot of the film. */
  assert.ok(bay.includes('stop-color="#0A47D6"') && bay.includes('stop-color="#35BD70"') && bay.includes('fill="#8BEA6C"') && bay.includes('fill="url(#b-water)"') && bay.includes("lnDrift") && bay.includes("lnGlint"));
  for (const kind of ["you", "found", "archive"]) assert.ok(!draw(kind, 3).includes('id="x-refl"') && !draw(kind, 3).includes('id="x-far"'), `${kind} is not the bay`);
  for (const m of [earth, pad, moon, bay]) assert.ok(!m.includes(ACCENT.gold), "and no amber in any");
});

test("a picture in colour is written once for as long as its shot is up: it moves by the page's keyframes, not by being drawn again", () => {
  for (const kind of ["you", "found", "archive"]) assert.equal(draw(kind, 1.234), draw(kind, 9.87), kind);
  /* The hero's picture is the same string from the first moment of a shot to its last. */
  const at = 2 * 2.6 + 0.01, h = L.hero(at);
  assert.equal(h.tag, "You, on camera");
  assert.equal(L.hero(at + 2.5).pic, h.pic);
  assert.match(html, /const put = \(el, html\) => \{ if \(drawn\.get\(el\) !== html\) \{ drawn\.set\(el, html\); el\.innerHTML = html; \} \};/);
  assert.ok(html.includes("put(heroPic, h.pic);") && html.includes("movePics.forEach((el, i) => put(el, m[i]));") && !html.includes("heroPic.innerHTML = h.pic"));
  for (const k of ["lnDrift", "lnGlint", "lnTwinkle", "lnArrive", "lnRise"]) assert.ok(html.includes(`@keyframes ${k}{`), k);
  assert.ok(html.includes("@media (prefers-reduced-motion:reduce){*{animation:none!important"), "and they stop for someone who asked for less motion");
});

test("the still the page opens on is the moon by day, made, and it stays up long enough to be seen before the film moves on", () => {
  const h = L.hero(LANDING_STILL_S);
  assert.equal(h.tag, "You, on camera");
  assert.ok(h.pic.includes('<linearGradient id="ln-hero-blur-sky"') && h.pic.includes('<clipPath id="ln-hero-blur-disc">') && html.includes(h.pic));
  assert.ok(L.hero(LANDING_STILL_S + 2).tag === h.tag, "two seconds of it before the next shot");
  /* No two pictures on the page share a gradient: each is named for the picture it is in. */
  /* (The page also carries the engine's own source, where an id is a piece of code and not a name: those are left out.) */
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]).filter((id) => /^[\w-]+$/.test(id));
  assert.ok(ids.includes("ln-hero-blur-sky") && ids.includes("ln-place-sky") && ids.length > 30);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  assert.ok(html.length < 260_000, `the page is ${html.length} bytes`);
});

test("the page closes on the bay, the film is first on a phone, and Directing says the look can be said or shown", () => {
  const end = html.slice(html.lastIndexOf('<div class="ln-sec" style="text-align:center">'));
  assert.match(end, /<div aria-hidden="true" style="[^"]*aspect-ratio:16\/5[^"]*"><svg viewBox="0 150 960 300"/);
  assert.ok(end.includes('<linearGradient id="ln-place-water"') && end.indexOf("ln-place-water") < end.indexOf("Say what your film is about. Watch it come together."));
  assert.equal((html.match(/-refl"/g) ?? []).length, 2, "and the bay is on the page once: its one gradient, made and used");
  assert.ok(html.includes("@media (max-width:960px){.ln-hero > :last-child{order:-1}}"));
  assert.equal(L.ASKS[2], "Slower and darker, like the opening of Dune");
  const p = L.plan(2, 8);
  assert.equal(p.head, "That’s the film’s style now — in your words.");
  assert.ok(p.note.includes("Free to keep") && p.note.includes("your own Claude key") && p.steps.includes("Every scene made from here on is made to it"));
  assert.ok(html.includes(SHOW_IT) && html.indexOf(SHOW_IT) > html.indexOf('id="direct"') && html.indexOf(SHOW_IT) < html.indexOf('data-ask="0"'));
  assert.equal((html.match(/data-ask="/g) ?? []).length, 3);
});
