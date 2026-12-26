/**
 * A TITLE CARD (decision 97), in the person's terms: written in the script it
 * is finished; it shows a title and a smaller line and never the note about
 * them; it is set over the clip it introduces, or the one it ends on, in
 * silence; and the storyboard says what it is, and that nobody talks.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isTitleCard, titleDrawing, titleOver, titleWords, withTitles } from "../src/film-title.ts";
import type { PlayShot } from "../src/film-player.ts";
import { drawingRules } from "../src/film-drawings.ts";
import { pictureNeed } from "../src/film-needs.ts";
import { kindName, NOBODY_LOOKING, quietSays } from "../src/ui/pages/film-board.ts";
import { filmRenderPlan, shotFrame } from "../src/film-render.ts";
import { housePlan } from "../src/house.ts";
import { shapes, stillAt } from "../src/sketch.ts";
import type { FilmPlan } from "../src/film-plan.ts";

test("the words are the title and the smaller line under it, however they are written", () => {
  assert.deepEqual(titleWords("THE LONG ROAD / Deleted scenes"), { title: "THE LONG ROAD", sub: "Deleted scenes" });
  assert.deepEqual(titleWords("29 October 2026. Six days earlier"), { title: "29 October 2026", sub: "Six days earlier" });
  assert.deepEqual(titleWords("November 2026. A slow night. Kick is one of the sites."), { title: "November 2026", sub: "A slow night. Kick is one of the sites" });
  assert.deepEqual(titleWords("Title: NASA as a medium"), { title: "NASA as a medium", sub: "" });
  assert.deepEqual(titleWords("9/11"), { title: "9/11", sub: "" }, "a slash inside a word is part of it");
  assert.deepEqual(titleWords("This is a whole long sentence that nobody would set as a title. And another."), { title: "This is a whole long sentence that nobody would set as a title. And another", sub: "" });
  assert.deepEqual(titleWords("What happened next..."), { title: "What happened next...", sub: "" });
});

test("it is finished when it is written: never a missing picture, and never somebody's to find; a card under a line still waits", () => {
  const b = (kind: string, mode: string) => ({ picture: { kind, what: "A title", status: "have" }, sound: { mode, text: "x", status: "" }, dur: 4 });
  const plan = { acts: ["A"], sections: [{ id: "s1", blocks: [b("card", "breathe"), b("card", "silence"), b("card", "vo"), b("sketch", "breathe")] }] } as unknown as FilmPlan;
  assert.deepEqual(drawingRules(plan, []).map((r) => r.block), [2, 3]);
  assert.equal(pictureNeed(plan.sections[0].blocks[0] as never), "done");
  assert.deepEqual(plan.sections[0].blocks.map((x) => isTitleCard(x as never)), [true, true, false, false]);
});

const shot = (o: Partial<PlayShot> & { shot: number }): PlayShot => ({ section: "s1", sceneTitle: "S", sceneN: 1, shots: 9, startS: (o.shot - 1) * 5, dur: 5, look: "drawing", what: "A / b", label: "", faint: false, drawing: titleDrawing("A / b", false), image: null, made: null, camera: null, find: null, tin: "cut", credit: null, by: null, captions: false, kinetic: false, ramp: null, sound: { mode: "breathe", says: "", text: "", take: null }, ...o }) as PlayShot;
const clip = (n: number, src: string, fromS: number, o: Partial<PlayShot> = {}) => shot({ shot: n, look: "clip", drawing: null, clip: { src, durS: 60, fromS, tillS: fromS + 5, sound: true }, by: `Credit: ${src}`, ...o });

test("it is set over the clip it introduces, running up to where that starts; at the end, over the one before, running on; silent either way", () => {
  const cards = new Set(["s1:1", "s1:3"]);
  const out = withTitles([clip(1, "before", 10), shot({ shot: 2 }), clip(3, "after", 20), shot({ shot: 4 })], cards);
  assert.deepEqual([out[1].look, out[1].clip, out[1].drawing, out[1].by], ["clip", { src: "after", durS: 60, fromS: 15, sound: false }, null, "Credit: after"]);
  assert.deepEqual(out[3].clip, { src: "after", durS: 60, fromS: 25, sound: false }, "it runs on from where the shot before stopped, and past where that was cut");
  assert.equal(withTitles([shot({ shot: 1 }), clip(2, "x", 2)], new Set(["s1:0"]))[0].clip!.fromS, 0, "never before the file starts");
  /* Not over another section's, nor over a card, nor when it isn't one. */
  assert.equal(withTitles([clip(1, "x", 9, { section: "s0" }), shot({ shot: 1 })], new Set(["s1:0"]))[1].look, "drawing");
  assert.equal(withTitles([clip(1, "x", 9), shot({ shot: 2 })], new Set())[1].look, "drawing");
});

test("the page and the finished file set the same words, large, with the smaller line under; and nothing is cut", () => {
  const over = titleOver("THE LONG ROAD / Deleted scenes", 4);
  assert.match(over, />THE LONG ROAD<\/text>.*>Deleted scenes<\/text>/s);
  assert.ok(!over.includes("/ Deleted"));
  const [s] = [withTitles([shot({ shot: 1, what: "THE LONG ROAD / Deleted scenes" }), clip(2, "x", 9)], new Set(["s1:0"]))[0]];
  assert.ok(shotFrame({ ...shot({ shot: 1 }), drawing: titleDrawing("One & two", false) }).includes("One &amp; two"));
  assert.equal(s.title, titleOver("THE LONG ROAD / Deleted scenes", 5));
  const cut = filmRenderPlan([s]).cuts[0];
  assert.match(cut.clip!.over, />THE LONG ROAD<\/text>.*>Deleted scenes<\/text>/s, "the finished file has them over the clip");
  assert.deepEqual([cut.clip!.sound, cut.clip!.from, (cut.clip!.over.match(/<svg/g) ?? []).length], [false, 4, 1]);
  for (const t of ["A", "29 October 2026", "THE LONG ROAD HOME AGAIN", "A title of a good many words that goes on to a second row", "Antidisestablishmentarianism"]) {
    const x = shapes("title", { title: t, sub: "", over: "yes" }, stillAt(4), 4).texts.filter((m) => m.id === "title");
    assert.equal(x.map((m) => m.t).join(" "), t, "every word of it is there");
    for (const m of x) assert.ok(m.t.length * m.size * (/[a-z]/.test(m.t) ? 0.4 : 0.58) <= 850 && m.y - m.size > 0 && m.size >= 34, `${t}: ${m.size}`);
  }
});

test("a section that opens on one has no chapter title over it", () => {
  const plan = (first: PlayShot) => housePlan([first, clip(2, "x", 9)], { music: false, font: "F" }).chapters.length;
  assert.deepEqual([plan(clip(1, "x", 9)), plan(shot({ shot: 1 })), plan(shot({ shot: 1, look: "clip", title: "<svg/>", drawing: null, clip: { src: "x", durS: 1, fromS: 0, sound: false } }))], [1, 0, 0]);
  assert.equal(housePlan([clip(1, "x", 9, { dur: 2 }), shot({ shot: 2, startS: 2 })], { music: false, font: "F" }).chapters.length, 0, "nor one that would still be up when a card comes");
});

test("the storyboard says what a shot is, and that nobody talks", () => {
  const b = (kind: string, status: string, mode = "vo") => ({ picture: { kind, what: "w", status }, sound: { mode, text: "x", status: "" }, dur: 4 }) as never;
  assert.equal(kindName(b("card", "have", "breathe"), undefined), "Title card");
  assert.equal(kindName(b("wanted", "wanted"), undefined), "Clip or photo needed");
  assert.equal(kindName(b("wanted", "wanted", "sync"), undefined), "Clip needed");
  assert.equal(kindName(b("wanted", "have"), clip(1, "x", 1)), "Clip");
  assert.equal(kindName(b("wanted", "have"), shot({ shot: 1, look: "picture", photo: true })), "Photo");
  assert.equal(kindName(b("sketch", "have"), shot({ shot: 1 })), "Drawing");
  assert.equal(quietSays(4, "breathe", false), "No talking for 4 seconds");
  assert.equal(quietSays(1, "breathe", true), "Music, no talking, for 1 second");
  assert.equal(quietSays(3, "silence", true), "Silence for 3 seconds");
  assert.match(NOBODY_LOOKING, /Nothing is looking/);
});
