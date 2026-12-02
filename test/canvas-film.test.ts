/**
 * src/canvas-film.js IS THE CANVAS'S FILM, ENTRY FOR ENTRY.
 *
 * The sample film the room opens with is copied out of
 * design/canvas/Studio.dc.html's script, because the Worker cannot import a
 * page. A copy drifts the moment the canvas changes, so this reads the page,
 * runs the same four declarations it runs, and holds the copy to them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ACTS, CLAIMS, DRAWN, SEQ } from "../src/canvas-film.js";

const PAGE = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../design/canvas/Studio.dc.html"), "utf8");

/** One `const NAME = …;` from the page's script, evaluated as the page would. */
function fromPage(name: string): unknown {
  const start = PAGE.indexOf(`\nconst ${name} = `);
  assert.ok(start >= 0, `the canvas no longer declares ${name}`);
  const end = PAGE.slice(start).search(/[\])];?\n/);
  const decl = PAGE.slice(start + 1, start + end + 2).replace(/;?$/, ";");
  return new Function(`${decl} return ${name};`)();
}

test("the sample film's scenes, acts, drawings and claims are the canvas's own", () => {
  assert.deepEqual(SEQ, fromPage("SEQ"));
  assert.deepEqual(ACTS, fromPage("ACTS"));
  assert.deepEqual([...DRAWN], [...(fromPage("DRAWN") as Set<string>)]);
  assert.deepEqual(CLAIMS, fromPage("CLAIMS"));
});

test("and the copy is not empty, so a broken reader can't pass by finding nothing", () => {
  assert.equal(SEQ.length, 21);
  assert.equal(ACTS.length, 3);
  assert.ok(DRAWN.size > 0);
  assert.ok(CLAIMS.length > 30);
});
