/** WHERE A LIBRARY'S CLIP STARTS (src/clip-opening.ts, decision 86). The browser's half is pressed in scripts/check-presses.cjs. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { openingAt, type Look } from "../src/clip-opening.ts";

/** A clip as letters, half a second each: d dark, s a still card, m moving, c the cut to something new. */
const looks = (s: string): Look[] => [...s].map((k, i) => ({ t: i / 2, light: k === "d" ? 2 : 90, moved: i === 0 || k === "d" || k === "s" ? 0 : k === "c" ? 60 : 6 }));

test("it starts at the first lit frames that move, past black and past a title card", () => {
  assert.equal(openingAt(looks("ddddsssscmmmm"), 60, 5), 4);
  assert.equal(openingAt(looks("ddddcmmmm"), 60, 5), 2);
  assert.equal(openingAt(looks("scscssscmmm"), 60, 5), 3.5, "a cut between two cards is not the picture moving");
});

test("one with no opening, one that never moves and one that would run out are left alone", () => {
  assert.equal(openingAt(looks("mmmmmm"), 60, 5), 0);
  assert.equal(openingAt(looks("dddsssss"), 60, 5), null);
  assert.equal(openingAt(looks("ddddddddmmmm"), 8, 5), 0, "four seconds in, with five to fill and eight in all");
  assert.equal(openingAt(looks("ddddddddmmmm"), 9, 5), 4);
  assert.equal(openingAt([], 60, 5), null);
  const dim = looks("ddddmmmmmm").map((l) => ({ ...l, light: 5 }));
  assert.equal(openingAt(dim, 60, 5), null, "movement in the dark is grain");
});

test("both libraries' film clips land on the page that finds it, and only a clip from a library still at its start is looked through", () => {
  const index = readFileSync("src/index.ts", "utf8"), shot = readFileSync("src/ui/pages/film-shot.ts", "utf8");
  assert.equal(index.split("return c.redirect(`${back}&settle=1#clip`, 303);").length, 3);
  assert.ok(index.includes('settle: c.req.query("settle") === "1",'));
  assert.ok(shot.includes('d.settle && d.clip?.stock && !isPhoto(d.clip) && d.clip.fromMs === 0 ? settleScript(b.dur) : ""'));
  assert.ok(shot.indexOf("const __name = (f) => f;\n  const openingAt = ${openingAt.toString()};") > 0, "the bundled function calls a helper the page has to have");
  assert.ok(shot.includes("if (!(at > 0) || box.value !== box.defaultValue) return;"), "a start somebody typed stands");
});
