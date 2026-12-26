/**
 * Finishing for everyone (src/film-player.ts, citedDrawing): a find whose
 * footage isn't here is drawn as what it says — Scout's checked words and
 * whose they are — and a link nobody checked is the line as its picture, and its label says whose link.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { citedDrawing, playerShots } from "../src/film-player.ts";
import { shotFrame } from "../src/film-render.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { WIDE_DEFAULT } from "../src/film-wide.ts";
import type { Find } from "../src/film-crew.ts";

const base: Find = { ref: { section: "s2", i: 0 }, ledgerId: "l1", at: 20, url: "https://www.youtube.com/watch?v=abc", title: "Our World", channel: "BBC", quote: "We are watching the first live pictures.", startS: 61.5 };
const shotWith = (f: Find) => playerShots(filmFrom(sampleFilmPlan(), { finds: [f] }), { finds: [f] }, WIDE_DEFAULT).find((s) => s.section === "s2" && s.shot === 1)!;

test("Scout's find is its words, typed, with whose they are — labelled as somebody else's", () => {
  const s = shotWith(base);
  assert.equal(s.look, "drawing");
  assert.deepEqual(s.drawing, { design: "quote", words: { text: base.quote, who: "BBC" } });
  const frame = shotFrame(s);
  assert.ok(frame.includes("We are watching"), "the words");
  assert.ok(frame.includes(">BBC</text>"), "whose");
  assert.ok(s.label && frame.includes(`>${s.label}</text>`), "and its label, as a framed find had");
  assert.doesNotMatch(frame, /Linked, not downloaded/);
});

test("a link the person pasted, or a find with no words, is the line as its picture, and its label says whose link", () => {
  assert.equal(citedDrawing({ ...base, yours: true }), null);
  assert.equal(citedDrawing({ ...base, quote: "  " }), null);
  const pasted = shotWith({ ...base, yours: true });
  assert.deepEqual([pasted.look, pasted.bare, pasted.drawing?.design, pasted.label], ["drawing", true, "line", "Your link, preview"]);
  assert.equal(citedDrawing({ ...base, channel: null, title: "Only a title" })!.words.who, "Only a title");
  assert.equal(citedDrawing({ ...base, quote: "x".repeat(900) })!.words.text.length, 400);
});
