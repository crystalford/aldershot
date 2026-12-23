/**
 * THE LANDING PAGE IN COLOUR (src/landing-film.ts, src/ui/pages/landing.ts;
 * decision 58).
 *
 * The owner, 22 Dec: "go ahead and make it look great… I want to see some
 * color too, like some imagery… I don't want it to be, you know, blank… a
 * bright blue, like the sky, and some green, like a landscape shot. Vivid
 * colors. Perhaps animated too." Then, of a first try in pixels: "I think
 * the pixel will probably make it look bad instead of like high fidelity…
 * I was thinking of like Aldershot, like you know, the city".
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
    const m = draw(kind, 3);
    assert.ok(m.includes('<linearGradient id="x-sky"') && m.includes('fill="url(#x-water)"') && m.includes('fill="url(#x-mid)"'), `${kind}: sky, land and water`);
    assert.ok(!draw(kind, 3, true).includes("linearGradient") && draw(kind, 3, true).includes("A sketch of what goes here"), `${kind}, not made yet, is a sketch`);
  }
  const day = L.bay("d", "day"), night = L.bay("n", "night");
  /* A bright blue sky and green land by day; the same place under a moon by night. */
  assert.ok(day.includes('stop-color="#0A47D6"') && day.includes('stop-color="#35BD70"') && day.includes('fill="#8BEA6C"'), "vivid blue, vivid green");
  assert.ok(night.includes('stop-color="#050B30"') && night.includes('fill="#F6F4E8"') && night.includes("lnTwinkle") && !day.includes("lnTwinkle"));
  assert.ok(day.includes("lnDrift") && day.includes("lnGlint") && night.includes("lnGlint"), "clouds drift and the water catches the light");
  /* The same land in both: only the light changes. */
  const land = (s: string) => [...s.matchAll(/<path d="(M0 3\d\dL0 [^"]+)"/g)].map((m) => m[1]);
  assert.ok(land(day).length >= 3 && JSON.stringify(land(day)) === JSON.stringify(land(night)));
  assert.ok(!day.includes(ACCENT.gold) && !night.includes(ACCENT.gold), "and no amber in either");
  assert.ok(draw("found", 3).includes("lnArrive"), "what Scout found comes up out of the dark");
  assert.ok(draw("found", 3).includes('stop-color="#050B30"') && !draw("found", 3).includes('stop-color="#0A47D6"'), "and it is the night");
  assert.ok(draw("you", 3).includes('stop-color="#0A47D6"') && draw("archive", 3).includes('stop-color="#0A47D6"'), "where you and your old clip are the day");
  assert.ok(draw("archive", 3).includes('<feColorMatrix type="saturate" values="0.38">'), "an old clip is the day with its colour gone thin");
  /* Your camera on it, and nobody standing in front: "I don't like the silhouette of the person with the landscape". */
  assert.ok(draw("you", 3).includes('<path d="M48 104V60H92">') && draw("you", 3).includes("lnPulse") && !draw("you", 3).includes('fill="#0A1424"'), "the corners of a viewfinder and the recording dot, and no figure");
});

test("a picture in colour is written once for as long as its shot is up: it moves by the page's keyframes, not by being drawn again", () => {
  for (const kind of ["you", "found", "archive"]) assert.equal(draw(kind, 1.234), draw(kind, 9.87), kind);
  /* The hero's picture is the same string from the first moment of a shot to its last. */
  const at = 2 * 2.6 + 0.01, h = L.hero(at);
  assert.equal(h.tag, "You, on camera");
  assert.equal(L.hero(at + 2.5).pic, h.pic);
  assert.match(html, /const put = \(el, html\) => \{ if \(drawn\.get\(el\) !== html\) \{ drawn\.set\(el, html\); el\.innerHTML = html; \} \};/);
  assert.ok(html.includes("put(heroPic, h.pic);") && html.includes("movePics.forEach((el, i) => put(el, m[i]));") && !html.includes("heroPic.innerHTML = h.pic"));
  for (const k of ["lnDrift", "lnGlint", "lnTwinkle", "lnArrive"]) assert.ok(html.includes(`@keyframes ${k}{`), k);
  assert.ok(html.includes("@media (prefers-reduced-motion:reduce){*{animation:none!important"), "and they stop for someone who asked for less motion");
});

test("the still the page opens on is the day, made, and it stays up long enough to be seen before the film moves on", () => {
  const h = L.hero(LANDING_STILL_S);
  assert.equal(h.tag, "You, on camera");
  assert.ok(h.pic.includes('<linearGradient id="ln-hero-blur-sky"') && html.includes(h.pic));
  assert.ok(L.hero(LANDING_STILL_S + 2).tag === h.tag, "two seconds of it before the next shot");
  /* No two pictures on the page share a gradient: each is named for the picture it is in. */
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  assert.ok(html.length < 260_000, `the page is ${html.length} bytes`);
});

test("the page ends at night, the film is first on a phone, and Directing says the look can be said or shown", () => {
  const end = html.slice(html.lastIndexOf('<div class="ln-sec" style="text-align:center">'));
  assert.match(end, /<div aria-hidden="true" style="[^"]*aspect-ratio:16\/5[^"]*"><svg viewBox="0 60 960 300"/);
  assert.ok(end.includes('<linearGradient id="ln-night-sky"') && end.indexOf("ln-night-sky") < end.indexOf("Say what your film is about. Watch it come together."));
  assert.ok(html.includes("@media (max-width:960px){.ln-hero > :last-child{order:-1}}"));
  assert.equal(L.ASKS[2], "Slower and darker, like the opening of Dune");
  const p = L.plan(2, 8);
  assert.equal(p.head, "That’s the film’s style now — in your words.");
  assert.ok(p.note.includes("Free to keep") && p.note.includes("your own Claude key") && p.steps.includes("Every scene made from here on is made to it"));
  assert.ok(html.includes(SHOW_IT) && html.indexOf(SHOW_IT) > html.indexOf('id="direct"') && html.indexOf(SHOW_IT) < html.indexOf('data-ask="0"'));
  assert.equal((html.match(/data-ask="/g) ?? []).length, 3);
});
