/**
 * THE STRIP OF A FILM IS ITS TIMELINE, NOT A ROW OF SWATCHES (decision 59;
 * src/ui/pages/film-scenes.ts). The front page's own strip is stills of its film
 * now, held by test/landing.test.ts.
 *
 * The owner, 22 Dec, of the blocks under the front page's film: "the blocks
 * representing each part of the film could be designed much better. It looks
 * pretty basic, and I'm not sure if I can sign off on that. Like, it looks
 * weird too, because it looks like a palette, like a color palette that's
 * just underneath the thumbnails… if that is also in the system, then we have
 * to change that too." It was: Scene by scene had the same row.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneView } from "../src/film-scenes.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";
import { renderScenes } from "../src/ui/pages/film-scenes.ts";
import { ACCENT, C } from "../src/ui/tokens.ts";
import { fmt } from "../src/rules.ts";

test("Scene by scene: a rail of numbered frames as wide as their scenes are long, a line along the foot for how far each has come", () => {
  const film = filmFrom(sampleFilmPlan(), {});
  const NONE = new Set<string>();
  const v = sceneView(film, "s4", { touched: new Set(["s3"]), watched: NONE, busy: NONE, unbacked: NONE, facts: false })!;
  const page = renderScenes({ projectId: "p1", title: "T", v });
  const frames = [...page.matchAll(/<a class="scn-f" href="([^"]+)" title="([^"]+)"( aria-current="true")? style="([^"]+)"><span class="scn-n" data-content style="([^"]+)">(\d+)<\/span><span style="[^"]*bottom:0;height:3px;background:([^"]+)"><\/span><\/a>/g)];
  assert.equal(frames.length, film.sections.length);
  assert.deepEqual(frames.map((m) => Number(m[6])), film.sections.map((_, i) => i + 1));
  assert.deepEqual(frames.map((m) => m[4].match(/flex:(\d+) 1 0/)![1]), film.sections.map((s) => String(Math.max(1, Math.round(s.durS)))));
  /* rough, finished, on its way, and the open one. */
  assert.deepEqual(v.strip.slice(0, 4).map((x) => x.state), ["rough", "finished", "on its way", "rough"]);
  assert.deepEqual(frames.slice(0, 4).map((m) => m[7]), ["transparent", ACCENT.green, "#6F8CFF", "transparent"]);
  assert.ok(frames[1][4].includes("background:rgba(94,201,143,0.16)") && frames[2][4].includes("background:rgba(111,140,255,0.16)") && frames[0][4].includes("background:rgba(236,236,241,0.05)"));
  assert.deepEqual(frames.map((m) => !!m[3]), film.sections.map((s) => s.id === "s4"));
  assert.ok(frames[3][4].includes(`box-shadow:inset 0 0 0 1.5px ${C.ink}`) && frames[3][5].includes(`color:${C.ink}`) && frames[0][4].includes("box-shadow:none"));
  assert.ok(frames[3][1].endsWith("scene=s4") && frames[1][2].startsWith("2. ") && frames[1][2].endsWith(" — finished"));
  /* The film's whole length at the end of the rail, and what the lines mean said with the same marks. */
  assert.ok(page.includes(`<span data-content style="margin-left:auto;font-variant-numeric:tabular-nums">${fmt(film.sections.reduce((a, s) => a + s.durS, 0))}</span>`));
  for (const name of ["Rough", "On its way", "Finished"]) assert.match(page, new RegExp(`bottom:0;height:2px;background:[^"]+"></span></span>${name}</span>`));
  assert.ok(!page.includes("min-width:6px;height:30px"), "and the row of flat blocks is gone");
});
