/**
 * THE FRONT PAGE SAYS ONE THING AT A TIME, IN FOUR SIZES OF TYPE
 * (src/ui/pages/landing.ts; decision 60).
 *
 * The owner, 22 Dec, with two pictures of it on his phone: "the landing page
 * is actually a mess. There's so much text and small text and then fine
 * print and then other text and big text… it's not good, man. Let's do
 * better." And then: "i think the copy needs work too".
 *
 * It had twenty-nine treatments of text (a size and a weight) and nine of
 * them stood between the top of the page and its first button.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import * as P from "../src/ui/pages/landing.ts";
import { landingEngine } from "../src/landing-film.ts";

const L = landingEngine();
const page = (google = false) => P.renderLanding({ google, error: null, sentTo: null, devLink: null });
const html = page();
/* The page without its script and its stylesheets: what is on it. */
const body = (h: string) => h.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style>[\s\S]*?<\/style>/g, "");
const sheet = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1])[1];

test("the page has four sizes of type and nothing on it sets a fifth", () => {
  const sizes = [...sheet.matchAll(/\.([a-z0-9-]+)\{[^}]*?font-size:([^;}]+)/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(sizes, [["ln-page", "clamp(16.5px,1.3vw,18px)"], ["ln-h1", "clamp(38px,4.8vw,64px)"], ["ln-h2", "clamp(28px,3.6vw,44px)"], ["ln-s", "14px"]]);
  for (const google of [false, true]) {
    const set = [...body(page(google)).matchAll(/font-size:([^;"]+)/g)].map((m) => m[1]);
    /* Inside a film's frame the words are sized to the frame (cqw); the sign-in box's two small lines are the small size. */
    const odd = set.filter((v) => !/cqw$/.test(v) && v !== "14px");
    assert.deepEqual(odd, [], `google=${google}`);
    assert.ok(set.some((v) => /cqw$/.test(v)));
  }
  /* What is read is never below 16px, so a phone does not zoom when the box is tapped; the box takes the page's size. */
  assert.match(html, /<input name="email"[^>]*font:inherit/);
  assert.match(html, /<button type="submit" style="flex:none;font:inherit;font-weight:600/);
  /* Three inks for words: the heading's, the one that is read, the small one. */
  const inks = new Set([...sheet.matchAll(/\.ln-(?:page|h1|h2|s|t)\{[^}]*?[;{]color:([^;}]+)/g)].map((m) => m[1]));
  assert.deepEqual([...inks].sort(), ["#ECECF1", "rgba(236,236,241,0.5)", "rgba(236,236,241,0.72)"]);
});

test("the top of the page is a heading, a paragraph and the box, with one small line under it", () => {
  for (const google of [false, true]) {
    const h = body(page(google));
    const top = h.slice(h.indexOf('<div class="ln-hero">'), h.indexOf("NASA as a medium"));
    assert.equal((top.match(/<h1 /g) ?? []).length, 1);
    assert.ok(top.includes(`<h1 class="ln-h1">${P.HERO_HEAD}</h1>`) && top.includes(`<p class="ln-p">${P.HERO_SAYS}</p>`));
    assert.equal((top.match(/<p[ >]/g) ?? []).length, 1, "one paragraph");
    assert.equal((top.match(/<form /g) ?? []).length, 1);
    assert.equal((top.match(/<a /g) ?? []).length, google ? 1 : 0, "no second button");
    assert.equal((top.match(/font-size:14px/g) ?? []).length, google ? 2 : 1, "one small line, and Google's 'or use your email'");
    assert.ok(top.includes("Already have an account? Use the same box. We email you a link."));
  }
  for (const gone of ["See how a film develops", "on the house", "Your footage is read once. Editing is free", "This is the sample film the app opens with", "For video essays, documentaries — anything with an argument", "video essay · 20:00"]) assert.ok(!html.includes(gone), gone);
  assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1);
});

test("a section is a heading and what it says: no label over a heading, no cards of fine print", () => {
  const h = body(html);
  assert.ok(!h.includes("ln-k") && !sheet.includes(".ln-k"), "the small label over every heading is gone");
  const heads = [...h.matchAll(/<h2 class="ln-h2">([^<]+)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(heads, [P.DOORS_HEAD, P.ROUGH_HEAD, P.DIRECT_HEAD, P.SCOUT_HEAD, P.PROMISES_HEAD, P.PRICE_HEAD, P.FAQ_HEAD]);
  /* Every section opens on its heading (or the picture, for the last). */
  const secs = h.split('class="ln-sec"').slice(1);
  assert.equal(secs.length, 8);
  for (const [i, s] of secs.slice(0, 7).entries()) assert.match(s.slice(0, 260), /^[^<]*>\s*<div class="ln-w[^"]*">\s*(<div>\s*)?<h2 class="ln-h2">/, `section ${i}`);
  /* The four numbered cards and the five steps are in the Manual, which the page ends by pointing at. */
  for (const gone of ["Keep building it here", "Finish it in your editor", "Work in short sittings", ">Voiced<", "Every shot is a choice", "Need more room?"]) assert.ok(!h.includes(gone), gone);
  assert.match(h, /<a href="\/manual"[^>]*>Read how it works<\/a>/);
  /* The ten promises and the six questions are a line each until one is opened. */
  assert.equal((h.match(/<details /g) ?? []).length, 16);
  const promises = h.slice(h.indexOf('id="promises"'), h.indexOf('id="pricing"'));
  assert.equal((promises.match(/<details /g) ?? []).length, 10);
  assert.ok(promises.includes("<span>It won’t leave old edits behind.</span>") && promises.includes('<p class="ln-s" style="margin:10px 0 0 26px">Change a rule and the cut is rebuilt from scratch, so nothing from the old version hangs around. Tested by rebuilding the cut from its rules alone.</p>'));
  assert.ok(sheet.includes(".ln-cols{columns:2;") && sheet.includes("@media (max-width:720px){.ln-cols{columns:1}}"));
  /* On a phone the film's card is its picture and its strip: the key to the strip is for a wide screen. */
  assert.ok(h.includes('<div class="ln-legend ln-s"') && sheet.includes(".ln-legend{display:flex;") && sheet.indexOf(".ln-legend{display:flex;") < sheet.indexOf(".ln-legend{display:none}"));
  assert.match(sheet, /@media \(max-width:960px\)\{[^@]*\.ln-legend\{display:none\}\}/);
});

test("the page's own words: a heading names its subject or says one plain thing, and a paragraph is a few sentences with nothing to decode", () => {
  const heads = [P.HERO_HEAD, P.DOORS_HEAD, P.ROUGH_HEAD, P.DIRECT_HEAD, P.SCOUT_HEAD, P.PROMISES_HEAD, P.PRICE_HEAD, P.FAQ_HEAD, P.CLOSE_HEAD];
  const says = [P.HERO_SAYS, P.ROUGH_SAYS, P.DIRECT_SAYS, P.SHOW_IT, P.SCOUT_SAYS, P.PROMISES_SAYS, P.PRICE_LINE];
  for (const s of [...heads, ...says]) {
    assert.ok(!/—|–| - /.test(s), `no dash holding two thoughts together: ${s}`);
    assert.ok(!/\b(it’s not|isn’t just|not just|more than just)\b/i.test(s), `nothing said by what it isn’t: ${s}`);
    assert.ok(html.includes(s), s);
  }
  for (const s of heads) assert.ok(s.length <= 60, s);
  for (const s of says) {
    const sentences = s.split(/(?<=[.?!])\s+/);
    assert.ok(sentences.length <= 4, `${sentences.length} sentences: ${s}`);
    for (const one of sentences) assert.ok(one.split(/\s+/).length <= 32, one);
  }
  assert.equal(html.match(/<meta name="description" content="([^"]+)"/)![1], P.HERO_SAYS);
  /* The film's clock says made, and the key says not made yet. */
  assert.ok(L.hero(3).clock.endsWith(" of 20:00 made") && L.LEGEND[0].name === "Not made yet");
});
