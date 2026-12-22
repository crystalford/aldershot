/**
 * THE OPENING OF THE NASA ESSAY, AS A SCENE: McLuhan's clip, and the moon
 * child. Written in the scene language (src/scene-read.ts), as
 * src/sample-scene.ts is; Home opens this one.
 *
 * It begins and ends on the same point of light, so it goes round.
 */

import { parseFilmPlan, type FilmPlan } from "./film-plan.ts";

/** All of what he says in the clip, as its captions have it: 28 seconds, whole. */
const SAID = "I’m simply mentioning as a simple fact that the NASA people are 18th-century types, pre-Jules Verne, pre-H.G. Wells. They live in a kind of nursery world, like a yellow submarine. NASA is a very old-fashioned bunch, semi-literate, never been through the real course. Anyway, the stuff they put out is cheap science fiction.";
const SAID_S = 28;

/** What is said, or a gap with nothing said, and for how long. */
const ROWS: Array<[number, "vo" | "sync" | "breathe", string]> = [
  [3, "breathe", "A point of light opens"],
  [SAID_S, "sync", SAID],
  [4, "vo", "People hear that and start explaining it."],
  [5, "vo", "I’d like to leave it the way he said it."],
  [8, "vo", "In June 1969, a month before the landing, he wrote an essay for Newsweek. It never ran."],
  [7, "vo", "He says Apollo 11 is scheduled to put a man on the moon on his birthday, and he’s flattered."],
  [6, "vo", "He was born on July 21st, under Cancer, the sign the moon rules."],
  [7, "vo", "He says they chose July because it’s the moon’s month, out of the occult symbolism of the zodiac."],
  [8, "vo", "He calls the moon a space capsule, and says the touchdown will make a new bond of resonance with it."],
  [6, "vo", "He says it will change all the music and all the patterns on Earth for good."],
  [7, "vo", "And he says the people doing it have no idea what their images are going to do."],
  [4, "breathe", "Back to the point of light"],
];
export const OPENING_TITLE = "The moon child";
/** The one shot the scene can't draw: it has a window for the clip, and the clip is the person's to bring. */
export const OPENING_CLIP = "McLuhan on NASA, the clip";

export function openingPlan(): FilmPlan {
  return parseFilmPlan({
    claim: "McLuhan called what NASA puts out cheap science fiction, and wrote that Apollo 11 was landing on his birthday.",
    targetS: 90,
    acts: [OPENING_TITLE],
    sections: [{
      id: "s1", act: 0, title: OPENING_TITLE, question: { kind: "answers", text: "" },
      blocks: ROWS.map(([dur, mode, text]) => ({
        dur,
        picture: mode === "sync" ? { kind: "wanted", what: OPENING_CLIP, status: "wanted" } : { kind: "sketch", what: "Part of the section’s one scene", status: "have" },
        sound: { mode, text, status: mode === "sync" ? "wanted" : mode === "vo" ? "draft" : "" },
      })),
    }],
  });
}

export const OPENING_PICTURE_AT: Record<string, string> = Object.fromEntries(["first", "numbers", "bootprint", "moon"].map((n) => [n, `/assets/scene/${n}.webp`]));

const SKY = { kind: "glow", x: 960, y: 480, rx: 1400, ry: 760, tint: "deep", a: 0.36 };
const PICTURE = { photo: "first", detail: { img: "numbers", box: [0.4666, 0, 0.3185, 0.4091] }, at: [0.5, 0.5], close: [["l10.images", 0.9], ["end", 1]], pitch: 0, yaw: 0, roll: 0, light: 0, dust: 0 };
/** The moon: a light, then a place, then what is in the capsule's window. */
const MOON = {
  kind: "body", img: "moon",
  x: [["l5.scheduled", 1330], ["l6", 1330, "both"], ["l7.month", 1500, "line"], ["l8.calls", 1470, "both"], ["l8.capsule+0.9", 960]],
  y: [["l5.scheduled", 430], ["l6", 420, "both"], ["l7.month", 640, "line"], ["l8.calls", 660, "both"], ["l8.capsule+0.9", 440]],
  w: [["l5.scheduled", 640], ["l6", 720, "both"], ["l7.month", 1900, "line"], ["l8.calls", 2020, "both"], ["l8.capsule+0.9", 600]], far: [["l5.scheduled-0.6", 80, "both"], ["l5.moon+0.4", 1]],
  turn: [["l5", -0.16, "line"], ["l8.end", 0.16]], bright: [["l5.scheduled", 1.2], ["l5.moon", 0.95], ["l6", 0.95], ["l7.month", 0.72], ["l8.capsule+0.9", 1]],
};

/** What he is saying, a sentence at a time under the picture, as he says it. */
const under = (text: string, from: string, to: string, px = 50, who = "") => ({ kind: "words", face: "quote", text, x: 960, y: 912, px, wide: 1800, middle: true, in: from, out: to, fade: 0.35, ...(who ? { who } : {}) });
const HEARD = [
  under("“…as a simple fact that the NASA people are 18th-century types, pre-Jules Verne, pre-H.G. Wells.", "l1+0.4", "l1.nursery-3", 44, "Marshall McLuhan"),
  under("They live in a kind of nursery world, like a yellow submarine.", "l1.nursery-2.6", "l1.bunch-1.8"),
  under("NASA is a very old-fashioned bunch, semi-literate, never been through the real course.", "l1.bunch-1.4", "l1.anyway-0.5"),
  under("Anyway, the stuff they put out is cheap science fiction.”", "l1.anyway-0.1", "l2"),
];

export const OPENING_SCENE = {
  told: ["l1", "l3", "l4"],
  fast: [["start", "l1+0.3"], ["l2.explaining-0.2", "l3+0.4"], ["l5.scheduled-0.6", "l5.moon+0.6"], ["l8.calls", "l8.touchdown+1.4"], ["l10.images-0.8", "end"]],
  views: [
    {
      from: "start",
      view: { layers: [
        SKY,
        { kind: "stars", a: 0.7 },
        { kind: "rings", x: 960, y: 480, at: ["start+0.3", "l1-1.4", "l1-1"], tint: "cool", grow: 1100 },
        {
          kind: "window", x: 960, y: [["l1-1.2", 480], ["l1", 440]], clip: "l1", empty: "McLuhan’s clip plays here",
          w: [["l1-1.3", 14, "in"], ["l1-0.7", 220, "both"], ["l1+0.2", 1280, "line"], ["l1.end", 1330], ["l2.start", 1330, "both"], ["l2.explaining+0.6", 230, "in"], ["l2.end+0.3", 10]],
          h: [["l1-1.3", 14, "in"], ["l1-0.7", 220, "both"], ["l1+0.2", 720, "line"], ["l1.end", 748], ["l2.start", 748, "both"], ["l2.explaining+0.6", 130, "in"], ["l2.end+0.3", 10]],
          round: [["l1-0.9", 1], ["l1+0.2", 0.05]], fill: 0.75, glow: 0.5, tint: "cool", edge: 0.8, out: "l3+0.1", fade: 0.4,
        },
        ...HEARD,
      ] },
    },
    {
      from: "l3-0.1",
      view: { layers: [
        SKY,
        { kind: "stars", a: 0.5, speed: 0.03 },
        { kind: "words", face: "quote", text: "“The stuff they put out is cheap science fiction.”", who: "Marshall McLuhan, on NASA", x: 184, y: 430, px: [["l3", 118, "line"], ["l4", 124]], wide: 1560, in: "l3", out: "l4-0.2", fade: 0.5 },
      ] },
    },
    {
      from: "l4-0.15",
      view: { layers: [
        SKY,
        { kind: "stars", a: 0.5, speed: 0.03 },
        { kind: "words", face: "quote", lead: "June 1969, a month before the landing", text: "Marshall McLuhan writes an essay for Newsweek.", x: 184, y: 380, px: 104, wide: 1500, in: "l4", out: "l5-0.2", fade: 0.5 },
        { kind: "words", text: "It was never printed.", x: 188, y: 720, px: 60, in: "l4.wrote+0.6", out: "l5-0.2", fade: 0.5 },
      ] },
    },
    {
      from: "l5-0.2",
      view: { layers: [
        SKY,
        { kind: "stars", a: [["l5", 0.7], ["l7.occult", 0.9], ["l7.zodiac", 1.6], ["l8", 0.9]], speed: 0.05 },
        { kind: "rings", x: 1330, y: 420, at: ["l5.moon", "l6.cancer", "l6.moon"], tint: "cool", grow: 1700 },
        { ...MOON, in: "l5", fade: 1, out: "l8.touchdown+0.7" },
        {
          kind: "window", x: 960, y: 440, in: "l8.capsule-0.3", fade: 0.4, round: [["l8.capsule", 1], ["l8.touchdown", 1], ["l8.touchdown+1.1", 0]], tint: "cool", glow: 0.7,
          w: [["l8.capsule-0.3", 1500, "out"], ["l8.capsule+0.8", 820, "hold"], ["l8.touchdown-0.1", 820, "both"], ["l8.touchdown+1.1", 2100]], h: [["l8.capsule-0.3", 1500, "out"], ["l8.capsule+0.8", 820, "hold"], ["l8.touchdown-0.1", 820, "both"], ["l8.touchdown+1.1", 1400]],
          edge: [["l8.capsule", 1], ["l8.touchdown", 1], ["l8.touchdown+1", 0]], fill: [["l8.capsule", 0], ["l8.touchdown-0.3", 0], ["l8.touchdown", 1]],
        },
      ] },
    },
    {
      from: "l8.touchdown+0.25", credit: { text: "Apollo 11, 1969. NASA", from: "l8.touchdown+0.6", to: "l9" },
      view: { layers: [
        SKY,
        { kind: "stars", a: 0.6 },
        {
          kind: "window", x: 960, y: 540, w: [["l8.touchdown+0.1", 820], ["l8.touchdown+1.1", 2000]], h: [["l8.touchdown+0.1", 820], ["l8.touchdown+1.1", 1130]], round: [["l8.touchdown+0.1", 1], ["l8.touchdown+1.1", 0]], edge: [["l8.touchdown+0.2", 1], ["l8.touchdown+1", 0]], tint: "cool", out: "l9.patterns+1", fade: 2.2,
          view: { photo: "bootprint", at: [[["l8.touchdown", 0.36, "line"], ["l9.end", 0.39]], [["l8.touchdown", 0.62, "line"], ["l9.end", 0.59]]], close: [["l8.touchdown", 0.8], ["l9.end", 0.6]], pitch: [["l8.touchdown", -0.2, "line"], ["l9.end", -0.05]], yaw: [["l8.touchdown", 0.07, "line"], ["l9.end", -0.04]], roll: -0.02, light: 1 },
        },
        { kind: "rings", x: 960, y: 480, at: ["l8.resonance", "l8.resonance+0.3", "l9.change", "l9.music", "l9.music+0.3", "l9.patterns", "l9.patterns+0.3", "l9.earth"], tint: "white", grow: 1900 },
        { kind: "swarm", of: "numbers", start: "l9.music" },
      ] },
    },
    {
      from: "l10-0.2", credit: { text: "The first television picture of Mars, 1965. NASA/JPL-Caltech/Dan Goods", from: "l10.images+0.4", to: "end-2.4" },
      view: { layers: [
        SKY,
        { kind: "stars", a: 0.6 },
        { kind: "swarm", of: "numbers", start: "l9.music", out: "l10.images+0.8", fade: 1.6 },
        { kind: "rings", x: 960, y: 480, at: ["l10.images-0.5", "end-1"], tint: "rose", grow: 1200 },
        {
          kind: "window", x: 960, y: [["l10.images-0.4", 480], ["l10.images+0.8", 450], ["l10.end+0.4", 450], ["end-0.6", 480]], view: PICTURE,
          w: [["l10.images-0.6", 14, "in"], ["l10.images-0.1", 240, "both"], ["l10.images+0.8", 1150, "line"], ["l10.end+0.8", 1190, "both"], ["end-0.6", 14]],
          h: [["l10.images-0.6", 14, "in"], ["l10.images-0.1", 240, "both"], ["l10.images+0.8", 647, "line"], ["l10.end+0.8", 669, "both"], ["end-0.6", 14]],
          round: [["l10.images-0.2", 1], ["l10.images+0.8", 0.05], ["l10.end+0.8", 0.05], ["end-0.6", 1]], in: "l10.images-0.6", fade: 0.3, tint: "rose", glow: 0.6, edge: 0.8,
        },
      ] },
    },
  ],
};

/** The scene Home opens. A film made from the one before gets this on it, with the clip already on its shot kept. */
export const OPENING_SAMPLE = { by: "moon-child-2", was: "moon-child-1", title: OPENING_TITLE, plan: openingPlan, scene: OPENING_SCENE, pictures: OPENING_PICTURE_AT };
