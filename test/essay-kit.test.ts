/**
 * The essay kit (src/sketch.ts, ESSAY_KIT): a post, a headline, a document's
 * passage, a map, a name card and two numbers — drawn in code, moving, inside
 * the frame, with every word they were given on screen by the end.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { DESIGNS, ESSAY_KIT, SKETCH_PICKS, drawingSvg, parseDrawing, shapes, stillAt, type DesignId } from "../src/sketch.ts";
import { DRAW_SCHEMA, QUOTE_FIELDS, refuseDrawing, unbackedQuote } from "../src/sketch-draw.ts";
import { withGeo } from "../src/geo.ts";
import { hasNoRaster } from "../src/graphics.ts";

const WORDS: Record<string, Record<string, string>> = {
  post: { platform: "X", name: "Mission Control", handle: "@nasa", text: "We have received a signal from Voyager 1 for the first time in five months.", when: "20 Apr 2024", stat: "48K likes" },
  headline: { outlet: "Daily Express", headline: "The first pictures from the Moon, printed here", deck: "Received by a fax machine in Manchester", when: "4 February 1966" },
  document: { title: "Mishap Investigation Board", passage: "The output was in English units of pound-seconds.", page: "p. 16" },
  map: { places: "Jodrell Bank\nManchester\nMoscow", caption: "Where the pictures went" },
  person: { name: "Bernard Lovell", role: "Director, Jodrell Bank", note: "His telescope picked up Luna 9 first." },
  versus: { leftLabel: "Planned", left: "327.6", rightLabel: "Spent", right: "193.1", caption: "In millions of dollars" },
  atlas: { lit: "Oklahoma\nKansas", places: "Boise City, Oklahoma = 36.73, -102.51\nNew York City = 40.71, -74", joined: "yes", caption: "Where the dust went" },
  scale: { a: "5 million acres", aLabel: "of grass plowed", b: "New Jersey", caption: "About the same size" },
  under: { top: "A green field", store: "The Ogallala Aquifer", caption: "Pumped out faster than the rain fills it", falls: "yes" },
};

const said = (t: DesignId, lt: number, d: number) =>
  shapes(t, withGeo({ design: t, words: WORDS[t] }).words, lt, d).texts.filter((x) => x.op > 0.001 && x.t).map((x) => x.t).join(" ");

test("the designs of their own, each one Sketch can reach for", () => {
  assert.deepEqual(ESSAY_KIT, ["post", "headline", "document", "map", "atlas", "scale", "person", "versus", "under"]);
  for (const t of ESSAY_KIT) {
    /* The map that was a diagram is still drawn where one was made, and no longer picked: there is a real one (decision 202). */
    if (t === "map") { assert.ok(!SKETCH_PICKS.includes(t)); continue; }
    assert.ok(SKETCH_PICKS.includes(t), t);
    assert.ok((DRAW_SCHEMA.properties.design.enum as readonly string[]).includes(t), t);
    assert.deepEqual(Object.keys(WORDS[t]).sort(), DESIGNS[t].fields.map((f) => f.id).sort(), `${t} is tried with every field`);
  }
});

test("by the end, every word is on screen; at the start, the drawing hasn't arrived yet", () => {
  for (const t of ESSAY_KIT) {
    for (const d of [5, 12]) {
      const end = said(t, stillAt(d), d).toLowerCase();
      for (const [k, v] of Object.entries(WORDS[t])) {
        if (k === "platform" || k === "places" || k === "falls" || k === "lit" || k === "joined") continue;
        for (const word of v.split(/\s+/)) assert.ok(end.includes(word.toLowerCase()), `${t}.${k} "${word}" by the end of ${d}s`);
      }
      assert.notEqual(said(t, 0, d).toLowerCase(), end, `${t} moves`);
    }
  }
  /* A place is a pin with its name; the list is a line each. */
  const pins = shapes("map", WORDS.map, stillAt(8), 8).texts.filter((x) => x.id.startsWith("place"));
  assert.deepEqual(pins.map((x) => x.t), ["Jodrell Bank", "Manchester", "Moscow"]);
  /* Two numbers count up to themselves, and are themselves at the end. */
  assert.match(said("versus", 0.6, 8), /\d/);
  assert.doesNotMatch(said("versus", 0.6, 8), /327\.6/);
  assert.match(said("versus", stillAt(8), 8), /327\.6.*193\.1/);
  /* A post is typed in. */
  assert.ok(!said("post", 1.2, 8).includes("five months."));
});

test("inside the frame, code only, and its words escaped", () => {
  for (const t of ESSAY_KIT) {
    for (const lt of [0.3, 1.5, stillAt(10)]) {
      const s = shapes(t, withGeo({ design: t, words: WORDS[t] }).words, lt, 10);
      for (const r of s.rects.filter((r) => r.op > 0.001)) assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 960 && r.y + r.h <= 540, `${t} rect at ${lt}s: ${JSON.stringify(r)}`);
      for (const c of s.circles.filter((c) => c.op > 0.001)) assert.ok(c.cx - c.r >= 0 && c.cy - c.r >= 0 && c.cx + c.r <= 960 && c.cy + c.r <= 540, `${t} circle`);
      for (const x of s.texts.filter((x) => x.op > 0.001)) assert.ok(x.x >= 0 && x.x <= 960 && x.y > 0 && x.y <= 540, `${t} text "${x.t}" at ${x.x},${x.y}`);
      assert.ok(hasNoRaster(drawingSvg(parseDrawing({ design: t, words: WORDS[t] }), lt, 10)), t);
    }
  }
  const svg = drawingSvg(parseDrawing({ design: "post", words: { ...WORDS.post, text: "<script>x</script> & co" } }), stillAt(8), 8);
  assert.doesNotMatch(svg, /<script/);
  assert.match(svg, /&lt;script&gt;/);
});

test("long words stay in bounds: a long headline, title and note are cut to their lines", () => {
  const long = "word ".repeat(80).trim();
  for (const [t, k] of [["headline", "headline"], ["document", "title"], ["document", "passage"], ["person", "note"], ["post", "text"]] as Array<[DesignId, string]>) {
    const s = shapes(t, { ...WORDS[t], [k]: long }, stillAt(10), 10);
    for (const x of s.texts.filter((x) => x.op > 0.001)) assert.ok(x.y > 0 && x.y <= 540, `${t}.${k} stays on the frame`);
  }
  assert.ok(shapes("map", { places: "A\nB\nC\nD\nE\nF\nG", caption: "" }, stillAt(8), 8).texts.filter((x) => x.id.startsWith("place")).length <= 5);
});

test("a post, a headline or a passage Sketch wrote himself is refused, as a made-up number is", () => {
  const brief = { what: "A post by NASA saying they received a signal from Voyager 1", line: "We have received a signal from Voyager 1 for the first time in five months.", scene: "Voyager" };
  const post = (text: string) => parseDrawing({ design: "post", words: { ...WORDS.post, text, stat: "", when: "" } });
  assert.equal(refuseDrawing(post("We have received a signal from Voyager 1 for the first time in five months."), brief), null, "the line's own words");
  assert.equal(refuseDrawing(post("we have received a signal from Voyager 1, for the first time in 5 months"), brief), null, "lowercase, a comma, and the line's \"five\" as a 5 all pass");
  assert.match(refuseDrawing(post("we have received a signal from Voyager 1 for the first time in 6 months"), brief) ?? "", /number/, "a number the shot doesn't have is still refused");
  assert.equal(unbackedQuote(post("Voyager is back and we could not be happier about it"), brief), "Voyager is back and we could not be happier about it");
  assert.match(refuseDrawing(post("Voyager is back and we could not be happier about it"), brief) ?? "", /as if somebody had posted or printed them/);
  /* A name card's note and a map are not quotes: they are held to the numbers rule alone. */
  assert.equal(unbackedQuote(parseDrawing({ design: "person", words: WORDS.person }), brief), null);
  assert.deepEqual(Object.keys(QUOTE_FIELDS).sort(), ["document", "headline", "post"]);
});
