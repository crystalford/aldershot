/**
 * THE McLUHAN SECTION, AS A SCENE: the piece in design/look/, which was made
 * by hand as code, written again in the scene language (src/scene-read.ts).
 *
 * It is the proof the language is enough, and the answer a model is to be
 * held to: nothing here draws, and nothing here says a time.
 */

import { parseFilmPlan, type FilmPlan } from "./film-plan.ts";

/** The section as a film plans it: what is said, or a gap with nothing said, and for how long. */
const ROWS: Array<[number, "vo" | "sync" | "breathe", string]> = [
  [4, "vo", "Mars came back as numbers."],
  [9, "vo", "NASA’s engineers couldn’t wait for the finished picture, so they stuck the printouts to a wall in strips and coloured them in by hand."],
  [5, "breathe", "Room for the picture to become the next one"],
  [4, "sync", "18th-century types… never been through the real course… cheap science fiction."],
  [5, "vo", "The first time I heard it, I heard never been there."],
  [3, "vo", "That isn’t what he meant."],
  [8, "vo", "In a letter in 1977 he spelled it out. NASA, he wrote, lives in the old visual space of Newton — purely rear-view mirror."],
  [3, "breathe", "Room for the mirror"],
  [5, "vo", "NASA thought of space as a road with places on it."],
  [9, "vo", "He thought the electric age had turned space into something else: information, all around us, arriving."],
  [3, "breathe", "Room for the numbers to become the probe"],
  [5, "vo", "A space probe leaves, and nobody ever sees it again."],
  [4, "vo", "All that comes back is its message."],
  [2, "breathe", "Room to go round again"],
];
export const SAMPLE_SCENE_TITLE = "What he meant";
/** The one shot the scene can't draw: it has a window for the clip, and the clip is the person's to bring. */
export const SAMPLE_CLIP = "McLuhan on NASA, the clip";

export function sampleScenePlan(): FilmPlan {
  return parseFilmPlan({
    claim: "McLuhan said NASA had never been through the real course. He meant that space had become information.",
    targetS: Math.ceil(ROWS.reduce((n, r) => n + r[0], 0) / 60) * 60,
    acts: [SAMPLE_SCENE_TITLE],
    sections: [{
      id: "s1", act: 0, title: SAMPLE_SCENE_TITLE, question: { kind: "answers", text: "" },
      blocks: ROWS.map(([dur, mode, text]) => ({ dur, picture: mode === "sync" ? { kind: "wanted", what: SAMPLE_CLIP, status: "wanted" } : { kind: "sketch", what: "Part of the section’s one scene", status: "have" }, sound: { mode, text, status: mode === "sync" ? "wanted" : "draft" } })),
    }],
  });
}

/** The pictures, all NASA's and in the public domain, by the name the scene uses, and where each is served from. */
export const SAMPLE_PICTURE_AT: Record<string, string> = Object.fromEntries(
  ["first", "numbers", "engineer", "bootprint", "limb", "mariner", "ground", "moon", "mars", "jupiter"].map((n) => [n, `/assets/scene/${n}.webp`]),
);

const NUMBERS = [0.4666, 0, 0.3185, 0.4091];
const FLAT = { photo: "first", at: [0.5, 0.5], close: 1, pitch: 0, yaw: 0, roll: 0, light: 0, dust: 0 };

const ROAD = {
  ground: "ground",
  go: [["l6.rear-view", 2.7, "line"], ["l7-0.4", 1.8, "in"], ["l8.information+2", 6.6, "line"], ["l8.end+3", 6.7]],
  places: [
    { img: "moon", name: "the Moon", far: 5.9, side: 1, size: 0.52, gap: 1.5 },
    { img: "mars", name: "Mars", far: 10.2, side: -1, size: 0.95 },
    { img: "jupiter", name: "Jupiter", far: 18.5, side: 1, size: 3.1 },
  ],
  named: ["l7.places", "l8.something"],
  apart: "l8.something",
};
const MARINER = {
  kind: "body", img: "mariner",
  x: [["l8.end+2", 1114, "late"], ["l9.end+0.4", 1320]], y: [["l8.end+2", 480, "late"], ["l9.end+0.4", 384]],
  w: 1500, far: [["l8.end+2", 1, "late"], ["l9.end+0.4", 90]], turn: [["l8.end+0.8", -0.1, "line"], ["l9.end+0.2", 0.14]], bright: [["l8.end+2", 0.92, "late"], ["l9.end", 1.4]],
};
const EDGE = { kind: "body", img: "limb", w: 3000, about: [0.5, 0.8824] };

export const SAMPLE_SCENE = {
  told: ["l3", "l4", "l5", "l6"],
  fast: [["start", "l1.came+1"], ["l2.end+2", "l3+0.2"], ["l6.mirror", "l7+0.2"], ["l8.something", "l9-0.3"], ["l10.back", "end"]],
  views: [
    {
      from: "start",
      view: {
        photo: "first", detail: { img: "numbers", box: NUMBERS },
        at: [[["start", 0.5], ["l1.back+0.5", 0.61, "line"], ["l2.wall", 0.69]], [["start", 0.5], ["l1.back+0.5", 0.2, "line"], ["l2.wall", 0.145]]],
        close: [["start", 0.86], ["l1.back+0.3", 0.075, "line"], ["l2.wall", 0.105]],
        pitch: [["start", 0], ["l1.back+0.5", -0.68, "line"], ["l2.wall", -0.48]], yaw: [["start", 0], ["l1.back+0.5", 0.3, "line"], ["l2.wall", -0.12]], roll: [["start", 0], ["l1.back+0.5", 0.07, "line"], ["l2.wall", -0.03]],
        light: [["start", 0], ["l1.back", 0.55]], soft: 0.8, rich: [["start", 0], ["l1.back", 0.75]],
      },
    },
    { from: "l2.strips-0.15", view: { photo: "engineer", at: [[["l2.strips-0.2", 0.7, "line"], ["l2.end+0.7", 0.8]], [["l2.strips-0.2", 0.5, "line"], ["l2.end+0.7", 0.56]]], close: [["l2.strips-0.2", 0.82], ["l2.end+0.7", 0.56]], pitch: -0.03, yaw: [["l2.strips-0.2", 0.16, "line"], ["l2.end+0.7", 0.02]], roll: 0, light: 0.8, dust: 0.6 } },
    {
      from: "l2.end+0.7", credit: { text: "Mariner 4, 1965. NASA/JPL-Caltech/Dan Goods", from: "l2.end+0.8", to: "l2.end+2.1" },
      view: { layers: [
        { kind: "glow", x: 960, y: 460, rx: 1300, ry: 720, tint: "deep", a: 0.34 },
        { kind: "stars", a: [["l2.end+2", 0], ["l3-1.4", 0.7]] },
        { ...EDGE, x: [["l3-2.6", 1080], ["l6.end+1.4", 1720]], y: [["l3-2.6", 2560], ["l6.end+1.4", 2130]], turn: [["l3-2.6", -0.07, "line"], ["l6.end+1.4", -0.17]], in: "l3-2.8", fade: 2.6 },
        { kind: "window", x: 960, y: [["l2.end+2", 540], ["l3-1.5", 497]], w: [["l2.end+2", 1990], ["l3-1.5", 14]], h: [["l2.end+2", 1090], ["l3-1.5", 14]], round: [["l2.end+2", 0], ["l3-2", 0.06], ["l3-1.5", 1]], edge: 0, glow: [["l2.end+2", 0], ["l2.end+2.9", 1], ["l3-1.5", 0.4]], tint: "rose", view: FLAT, out: "l3-0.9", fade: 0.5 },
        { kind: "rings", x: 960, y: 497, at: ["l3-1.6", "l3-1.25"], tint: "rose", grow: 1000 },
        { kind: "window", x: 960, y: [["l3-1", 497], ["l3", 457]], w: [["l3-1.5", 14, "in"], ["l3-0.8", 190, "both"], ["l3", 1200]], h: [["l3-1.5", 14, "in"], ["l3-0.8", 190, "both"], ["l3", 675]], round: [["l3-1.2", 1], ["l3", 0.055]], fill: 0.75, clip: "l3", empty: "Your McLuhan clip plays here", in: "l3-1.5", out: "l4", fade: 0.4 },
        { kind: "words", face: "quote", text: "“18th-century types… never been through the real course… cheap science fiction.”", who: "Marshall McLuhan", x: 960, y: 900, px: 56, wide: 1760, middle: true, in: "l3+0.1", out: "l4" },
      ] },
    },
    {
      from: "l4-0.7",
      view: { layers: [
        { kind: "glow", x: 800, y: 420, rx: 1300, ry: 720, tint: "deep", a: 0.34 },
        { kind: "stars", a: 0.5 },
        { ...EDGE, x: [["l3-2.6", 1080], ["l6.end+1.4", 1720]], y: [["l3-2.6", 2560], ["l6.end+1.4", 2130]], turn: [["l3-2.6", -0.07, "line"], ["l6.end+1.4", -0.17]] },
        { kind: "words", face: "quote", lead: "He said", text: "“…never been through the real course…”", x: 184, y: 430, px: 106, in: "l4-0.8" },
      ] },
    },
    {
      from: "l4.never-0.25", credit: { text: "Apollo 11, 1969. NASA", from: "l4.never-0.1", to: "l5-0.1" },
      view: { layers: [
        { kind: "window", x: 960, y: 540, w: 1990, h: 1090, round: 0, edge: 0, view: { photo: "bootprint", at: [[["l4.never-0.3", 0.36, "line"], ["l5", 0.37]], [["l4.never-0.3", 0.62, "line"], ["l5", 0.63]]], close: [["l4.never-0.3", 0.7], ["l5", 0.66]], pitch: [["l4.never-0.3", -0.16, "line"], ["l5", -0.1]], yaw: [["l4.never-0.3", 0.05, "line"], ["l5", -0.02]], roll: -0.02, light: 1 } },
        { kind: "words", face: "quote", lead: "The first time, I heard", text: "“…never been there.”", x: 184, y: 520, px: 122, in: "l4.never", shade: 0.8 },
      ] },
    },
    {
      from: "l5-0.12",
      view: { layers: [
        { kind: "glow", x: 800, y: 420, rx: 1300, ry: 720, tint: "deep", a: 0.34 },
        { kind: "stars", a: 0.5 },
        { ...EDGE, x: [["l3-2.6", 1080], ["l6.end+1.4", 1720]], y: [["l3-2.6", 2560], ["l6.end+1.4", 2130]], turn: [["l3-2.6", -0.07, "line"], ["l6.end+1.4", -0.17]], out: "l6.end+2.2" },
        { kind: "sun", x: 1540, y: [["l3-2.6", 1060], ["l6.end+1.4", 642]], a: [["l5.meant", 0], ["l6.mirror", 1]], out: "l6.end+2" },
        { kind: "words", face: "quote", lead: "He said", text: "“…never been through the real course…”", x: 184, y: 400, px: 106, in: "l5-2", out: "l6+0.7", soft: [["l6", 0, "in"], ["l6+0.7", 14]] },
        { kind: "words", text: "That isn’t what he meant.", x: 188, y: 526, px: 66, in: "l5-0.05", out: "l6+0.7" },
        { kind: "words", face: "quote", text: "“NASA lives in the old visual space of Newton — purely rear-view mirror.”", who: "McLuhan, in a letter, 1977", x: 190, y: [["l6.mirror", 340], ["l6.mirror+1.5", 250]], px: [["l6.mirror", 104], ["l6.mirror+1.5", 86]], in: "l6.in", out: "l6.end+2.4" },
        {
          kind: "window", in: "l6.mirror-0.35", fade: 0.35,
          x: [["l6.mirror", 1330], ["l6.mirror+1.5", 960]], y: [["l6.mirror", 486, "out"], ["l6.mirror+1", 740, "both"], ["l6.end+1.9", 755], ["l6.end+3.4", 540]],
          w: [["l6.mirror", 720], ["l6.mirror+1.5", 1460, "hold"], ["l6.end+1.9", 1460], ["l6.end+3.4", 2040]], h: [["l6.mirror", 120], ["l6.mirror+1.5", 390, "hold"], ["l6.end+1.9", 390], ["l6.end+3.4", 1150]],
          round: [["l6.mirror", 0.1], ["l6.mirror+1.5", 0.6, "hold"], ["l6.end+1.9", 0.6], ["l6.end+3.4", 0]], lean: [["l6.mirror", 0], ["l6.mirror+1.5", 1, "hold"], ["l6.end+1.9", 1], ["l6.end+3.4", 0]],
          fill: [["l6.mirror-0.1", 0.1], ["l6.mirror+0.5", 1]], glow: 0.7, tint: "cool", edge: [["l6.end+1.9", 0.85], ["l6.end+3.4", 0]],
          view: { layers: [{ kind: "stars", a: 0.5, speed: 0.02 }, { kind: "road", ...ROAD }] },
        },
      ] },
    },
    {
      from: "l7-0.05",
      view: { layers: [
        { kind: "glow", x: 960, y: 500, rx: 1500, ry: 500, tint: "deep", a: 0.4 },
        { kind: "stars", a: [["l8.something", 0.5], ["l8.information", 0.8]], speed: 0.02 },
        { kind: "road", ...ROAD },
        { ...EDGE, w: 2800, x: [["l8.end+1.6", 1500, "line"], ["end", 1330]], y: [["l8.end+1.6", 2150, "line"], ["end", 2330]], turn: [["l8.end+1.6", -0.24, "line"], ["end", -0.29]], in: "l8.end+1.8", fade: 1.8 },
        { kind: "sun", x: 1600, y: [["l8.end+1.6", 755, "line"], ["end", 958]], a: [["l9", 0], ["l10", 0.8]] },
        { ...MARINER, in: "l8.end+1.3", fade: 1.3, out: "l9.end+0.6" },
        { kind: "swarm", of: "numbers", start: "l8.something", from: ROAD, into: { at: "l8.end+0.2", img: "mariner", body: MARINER } },
        { kind: "rings", x: 1320, y: 384, at: ["l10.all", "l10.comes", "l10.its-0.1"], tint: "cool" },
        {
          kind: "window", in: "l10.message-0.4", fade: 0.3, x: [["l10.message-0.2", 1320], ["l10.message+1.1", 960]], y: [["l10.message-0.2", 384], ["l10.message+1.1", 457], ["l10.end+1", 457], ["end", 540]],
          w: [["l10.message-0.4", 14, "in"], ["l10.message+0.3", 260], ["l10.message+1.2", 1200, "hold"], ["l10.end+1", 1200], ["end", 2235]], h: [["l10.message-0.4", 14, "in"], ["l10.message+0.3", 260], ["l10.message+1.2", 675, "hold"], ["l10.end+1", 675], ["end", 1257]],
          round: [["l10.message+0.2", 1], ["l10.message+1.2", 0.055, "hold"], ["l10.end+1", 0.055], ["end", 0]], edge: [["l10.end+1", 0.9], ["end", 0]], tint: "rose", glow: 0.4,
          view: { ...FLAT, close: 0.98 },
        },
      ] , },
      credit: { text: "Mariner 4 model, NASA, 1964", from: "l9.space", to: "l9.nobody" },
    },
  ],
};

/** The piece in design/look/, kept as the one the engine is held to (test/scene.test.ts). Home opens src/sample-scene2.ts. */
export const LOOK_SAMPLE = { by: "mcluhan-2", title: SAMPLE_SCENE_TITLE, plan: sampleScenePlan, scene: SAMPLE_SCENE, pictures: SAMPLE_PICTURE_AT };
