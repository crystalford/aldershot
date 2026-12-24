/**
 * THE OPENING OF THE NASA ESSAY, AS A SCENE: McLuhan's clip, and the moon
 * child. Written in the scene language (src/scene-read.ts), as
 * src/sample-scene.ts is; Home opens this one.
 *
 * It begins and ends on the moon's edge in the dark, so it goes round. It is also the one
 * a model is shown before it writes one (src/scene-write.ts), so its pace is
 * the pace the others will have: long, dissolving, one move at a time.
 */

import { parseFilmPlan, type FilmPlan } from "./film-plan.ts";

/** All of what he says in the clip, as its captions have it: 28 seconds, whole. */
const SAID = "I’m simply mentioning as a simple fact that the NASA people are 18th-century types, pre-Jules Verne, pre-H.G. Wells. They live in a kind of nursery world, like a yellow submarine. NASA is a very old-fashioned bunch, semi-literate, never been through the real course. Anyway, the stuff they put out is cheap science fiction.";
const SAID_S = 28;

/** What is said, or a gap with nothing said, and for how long. The gaps are most of what makes it slow: the owner on the one before, 22 Dec, "it seems like it's rushing… think of like the intro to a movie". */
const ROWS: Array<[number, "vo" | "sync" | "breathe", string]> = [
  [11, "breathe", "The edge of the moon against a black sky"],
  [SAID_S, "sync", SAID],
  [3, "breathe", "His quote fades in on black"],
  [6, "vo", "People hear that and start explaining it."],
  [7, "vo", "I’d like to leave it the way he said it."],
  [6, "breathe", "His whole quote, as text on screen"],
  [10, "vo", "In June 1969, a month before the landing, he wrote an essay for Newsweek. It never ran."],
  [3, "breathe", "The moon rising"],
  [9, "vo", "He says Apollo 11 is scheduled to put a man on the moon on his birthday, and he’s flattered."],
  [8, "vo", "He was born on July 21st, under Cancer, the sign the moon rules."],
  [9, "vo", "He says they chose July because it’s the moon’s month, out of the occult symbolism of the zodiac."],
  [3, "breathe", "The full moon, alone on black"],
  [9, "vo", "He calls the moon a space capsule, and says the touchdown will make a new bond of resonance with it."],
  [8, "vo", "He says it will change all the music and all the patterns on Earth for good."],
  [4, "breathe", "A bootprint in the moon dust"],
  [9, "vo", "And he says the people doing it have no idea what their images are going to do."],
  [9, "breathe", "The edge of the moon against black again"],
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
const FAR = { kind: "stars", a: 0.45, speed: 0.006 };
/** The clip, all of it, in one frame that hardly moves; and what he is saying, a sentence at a time under it, as he says it. */
const under = (text: string, from: string, to: string, px = 50, who = "") => ({ kind: "words", face: "quote", text, x: 960, y: 930, px, wide: 1800, middle: true, in: from, out: to, fade: 0.5, ...(who ? { who } : {}) });
const HEARD = [
  under("“I’m simply mentioning as a simple fact that the NASA people are 18th-century types, pre-Jules Verne, pre-H.G. Wells.", "l1+0.3", "l1.nursery-3", 40, "Marshall McLuhan"),
  under("They live in a kind of nursery world, like a yellow submarine.", "l1.nursery-2.6", "l1.bunch-1.8"),
  under("NASA is a very old-fashioned bunch, semi-literate, never been through the real course.", "l1.bunch-1.4", "l1.anyway-0.5"),
  under("Anyway, the stuff they put out is cheap science fiction.”", "l1.anyway-0.1", "l2-1.6"),
];

export const OPENING_SCENE = {
  told: ["l1", "l4"],
  views: [
    {
      /* The moon, so near that only its edge is in the frame, and hardly lit. */
      from: "start", fade: 0,
      view: { layers: [
        SKY, FAR,
        { kind: "body", img: "moon", x: 960, y: [["start", 2010, "line"], ["l1", 1900]], w: 2700, bright: [["start", 0.24], ["l1", 0.52]], turn: [["start", -0.05, "line"], ["l1", 0.02]] },
      ] },
    },
    {
      from: "l1-2.5", fade: 2.5,
      view: { layers: [
        SKY, FAR,
        { kind: "window", x: 960, y: 446, clip: "l1", empty: "McLuhan’s clip plays here", w: [["l1-2.5", 1330, "line"], ["l2", 1400]], h: [["l1-2.5", 748, "line"], ["l2", 788]], round: 0.02, fill: 0.75, glow: 0.25, tint: "cool", edge: 0.25 },
        ...HEARD,
      ] },
    },
    {
      from: "l2-2.4", fade: 2.4,
      view: { layers: [
        SKY, FAR,
        { kind: "words", face: "quote", text: "“I’m simply mentioning as a simple fact that the NASA people are 18th-century types, pre-Jules Verne, pre-H.G. Wells. They live in a kind of nursery world, like a yellow submarine. NASA is a very old-fashioned bunch, semi-literate, never been through the real course. Anyway, the stuff they put out is cheap science fiction.”", who: "Marshall McLuhan", x: 190, y: 186, px: 64, wide: 1540, in: "l2-1.4" },
      ] },
    },
    {
      from: "l4-3", fade: 3,
      view: { layers: [
        SKY, FAR,
        { kind: "body", img: "moon", x: 1330, y: 520, w: [["l4-3", 560, "line"], ["l5", 600]], bright: [["l4-3", 0.05], ["l4.newsweek", 0.2], ["l5", 0.75]], turn: [["l4-3", -0.12, "line"], ["l5", -0.08]] },
        { kind: "words", face: "quote", lead: "June 1969, a month before the landing", text: "He wrote an essay for Newsweek.", x: 184, y: 440, px: 84, wide: 860, in: "l4+0.4", out: "l5-1", fade: 1.4 },
        { kind: "words", text: "It never ran.", x: 188, y: 760, px: 52, in: "l4.ran-0.3", out: "l5-1", fade: 1.4 },
      ] },
    },
    {
      /* One long move for all three lines about it: from a thing in the sky to nearly the whole of the frame. */
      from: "l5-1.5", fade: 3,
      view: { layers: [
        SKY, FAR,
        { kind: "body", img: "moon", x: [["l5-1.5", 1330, "both"], ["l8", 960]], y: [["l5-1.5", 520, "both"], ["l8", 1000]], w: [["l5-1.5", 598, "both"], ["l8", 1800]], bright: [["l5-1.5", 0.75], ["l6", 0.95], ["l8", 0.6]], turn: [["l5-1.5", -0.08, "line"], ["l8", 0.1]] },
      ] },
    },
    {
      from: "l8.touchdown-1", fade: 3.5, credit: { text: "Apollo 11, 1969. NASA", from: "l8.end", to: "l9.end" },
      view: { photo: "bootprint", at: [[["l8.touchdown-1", 0.36, "line"], ["l10", 0.41]], [["l8.touchdown-1", 0.6, "line"], ["l10", 0.57]]], close: [["l8.touchdown-1", 0.8, "line"], ["l10", 0.66]], pitch: [["l8.touchdown-1", -0.16, "line"], ["l10", -0.06]], yaw: [["l8.touchdown-1", 0.05, "line"], ["l10", -0.02]], roll: 0, light: 0.8 },
    },
    {
      from: "l10-2", fade: 3.5, credit: { text: "The first television picture of Mars, 1965. NASA/JPL-Caltech/Dan Goods", from: "l10+1.5", to: "l10.end+1" },
      view: { photo: "first", detail: { img: "numbers", box: [0.4666, 0, 0.3185, 0.4091] }, at: [[["l10-2", 0.55, "line"], ["end", 0.5]], [["l10-2", 0.32, "line"], ["end", 0.42]]], close: [["l10-2", 0.52, "both"], ["end", 0.72]], pitch: 0, yaw: 0, roll: 0, light: 0.4, dust: 0 },
    },
    {
      /* Back to the moon's edge, where it began, so it goes round. */
      from: "l10.end+2.6", fade: 4.5,
      view: { layers: [SKY, FAR, { kind: "body", img: "moon", x: 960, y: [["l10.end+2.6", 2060, "line"], ["end", 2010]], w: 2700, bright: 0.24, turn: [["l10.end+2.6", -0.09, "line"], ["end", -0.05]] }] },
    },
  ],
};

/** The scene Home opens. A film made from the one before gets this on it, with the clip already on its shot kept. */
export const OPENING_SAMPLE = { by: "moon-child-3", was: "moon-child-2", title: OPENING_TITLE, plan: openingPlan, scene: OPENING_SCENE, pictures: OPENING_PICTURE_AT };
