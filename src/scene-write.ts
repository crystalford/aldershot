/**
 * "MAKE THIS A SCENE": a section's lines, written as one scene by a model.
 *
 * WHY. Every scene so far was written by hand (src/sample-scene2.ts), and an
 * essay has seven parts. The language a scene is written in is closed and
 * has no times in it (src/scene-read.ts), which is what makes it something a
 * model can be asked for: whatever comes back is read by the same reader a
 * person's scene is, and a mistake is a sentence saying what is wrong.
 *
 * HOW IT GOES.
 *   1. The lines are read for what could be shown, and NASA's library is
 *      searched for it (free, and free to use: src/stock-nasa.ts). Those,
 *      the app's own shelf and the person's photos on the section's shots are
 *      everything it may use. It names pictures; it can't bring one.
 *   2. The scene is written, whole.
 *   3. It is read, piece by piece, so every mistake is found and not only the
 *      first. All of them go back once, to be put right by piece.
 *   4. What is still wrong is left out, and said (invariant 7). What can't
 *      play at all isn't put on.
 *
 * WHAT CODE HOLDS IT TO, whatever it writes:
 *   - no time, ever (invariant 2): a cue is a word of a line;
 *   - words on screen are the script's own words, in their order. It can't
 *     put a sentence in somebody's mouth;
 *   - a picture's credit is written here from where the picture came from,
 *     and a scene that sets one itself is refused;
 *   - a line somebody else says has a window for its clip.
 *
 * IT RUNS ON THE PERSON'S OWN CLAUDE KEY. Without one it isn't offered.
 */
import type { Env } from "./env.ts";
import { callRouted } from "./breaker.ts";
import { assistantText, usageTokens } from "./grounding.ts";
import { resolveFor } from "./models.ts";
import { jsonIn } from "./sketch-draw.ts";
import { meter, PRICES } from "./usage.ts";
import { ulid } from "./id.ts";
import { quiet, jobNow, type JobNow, type Say } from "./job-steps.ts";
import { readScene, SceneError } from "./scene-read.ts";
import type { Keyed, Layer, SceneLine, TimedScene, View, Words } from "./scene.ts";
import { linesOf, shotOfLine } from "./film-staged.ts";
import { shotsNow } from "./film-player.ts";
import { clipOf, isPhoto, PHOTO_MAX_BYTES } from "./film-clips.ts";
import { COMMONS_AGENT, commonsSearch, FILE_HOSTS } from "./stock-commons.ts";
import { filmNow, getFilmPlan, saveFilmScene } from "./film-store.ts";
import { nasaFetch, nasaSearch, type StockPicture } from "./stock-nasa.ts";
import { getRef, getStyle, REF_BYTES, REF_MIMES } from "./film-style.ts";
import { OPENING_SCENE, openingPlan } from "./sample-scene2.ts";

export const SCENE_WRITE_VERSION = "scene-write-5";

/** A picture it may use: what is in it, whose it is, and whether it is a cut-out (a thing with nothing behind it) or a whole photo. */
export interface Offered { says: string; credit: string; cut?: boolean; path?: string; nasa?: string; /** Its size, when known: how close it can be gone to before it is soft. */ size?: [number, number]; /** A small copy to look at. */ thumb?: string; /** Where its copy is, for one that isn't NASA's. */ file?: string }

/** The app's own: all NASA's, public domain, served from /assets/scene. */
export const SHELF: Record<string, Offered> = {
  moon: { cut: true, says: "the full Moon", credit: "NASA" },
  mars: { cut: true, says: "the whole of Mars", credit: "NASA" },
  jupiter: { cut: true, says: "the whole of Jupiter", credit: "NASA" },
  limb: { cut: true, says: "the edge of Mars, very large, to sit at the foot of the frame like a horizon (about: [0.5, 0.88], w about 3000)", credit: "NASA" },
  mariner: { cut: true, says: "a Mariner space probe, a real model, 1964", credit: "Mariner 4 model, NASA, 1964" },
  bootprint: { size: [2560, 2560], says: "a boot print in the dust of the Moon", credit: "Apollo 11, 1969. NASA" },
  ground: { says: "bare grey lunar ground, no print: a road's ground, or a texture", credit: "Apollo 11, 1969. NASA" },
  first: { size: [3072, 1594], says: "the first television picture of Mars, coloured in by hand in pastel over strips of printed numbers", credit: "The first television picture of Mars, 1965. NASA/JPL-Caltech/Dan Goods" },
  numbers: { size: [3072, 2048], says: "very close on that picture: the printed numbers under the pastel", credit: "The first television picture of Mars, 1965. NASA/JPL-Caltech/Dan Goods" },
  engineer: { size: [2048, 1548], says: "a man standing in front of that hand-coloured picture on a wall", credit: "NASA/JPL-Caltech/Dan Goods" },
};
export const shelfPath = (name: string): string => `/assets/scene/${name}.webp`;

/** The longest section it is asked for, and the most lines: past these the answer doesn't fit in one. */
export const SCENE_MOST_S = 180, SCENE_MOST_LINES = 24;
export const SEARCHES_MOST = 6, FOUND_EACH = 5, FETCH_MOST = 12, LOOK_MOST = 26, LOOK_BYTES = 900_000;
const ROOM = 32000, MEND_ROOM = 16000;

// ── what could be shown ──────────────────────────────────────────────────

export const PICTURES_SCHEMA = { type: "object", additionalProperties: false, required: ["searches"], properties: { searches: { type: "array", items: { type: "string" } } } } as const;
export const picturesSystem = (): string => [
  "You are given the lines of one section of a video essay. Real photographs will be shown while they are said.",
  `Give up to ${SEARCHES_MOST} searches, each two to four plain words, for photographs that show what these lines are about: the people they name, by their full names, and the things, machines, rooms and places, and the time they are from. They are looked for in NASA's library and in Wikimedia Commons, which has the public archives' photographs of people and places.`,
  "Search for what can be photographed. Not a feeling, not an idea, not a word of the argument.",
  'Answer with JSON only: {"searches": ["…"]}. An empty list is a good answer when nothing anybody photographed belongs here.',
].join("\n");
export function readSearches(raw: unknown): string[] {
  const o = jsonIn(assistantText(raw)) as { searches?: unknown } | null;
  return o && Array.isArray(o.searches) ? [...new Set(o.searches.filter((x): x is string => typeof x === "string" && Boolean(x.trim())).map((x) => x.trim().slice(0, 60)))].slice(0, SEARCHES_MOST) : [];
}

// ── asking for it ────────────────────────────────────────────────────────

const LANGUAGE = `THE LANGUAGE. Answer with one JSON object: {"told": [...], "fast": [...], "views": [...]}.

The frame is 1920 wide and 1080 high; x and y are the middle of a thing unless said. Black space is behind everything.

CUES. You never say a time. Everything happens at a cue, a string:
  "start", "end"      of the section
  "l3"                line 3 begins        "l3.end"      line 3 is over
  "l3.mirror"         the word "mirror" is said in line 3 ("l3.the#2" is the second "the")
  any of them with a lead or lag of at most 6 seconds: "l3.mirror-0.2", "l3.end+1.5"
A word in a cue must be a word of that line, spelled as it is there, without its punctuation.

A NUMBER THAT CHANGES is a list of keys, [cue, value, ease], in time order: [["l2", 0.8], ["l2.end", 0.4]]. The ease says how it leaves that key: "both" (soft, the usual), "in", "out", "line" (even), "late", "hold" (stays, then jumps). At most 16 keys. A number that stays is just the number.

VIEWS follow one another; each is on from its "from" until the next one's. {"from": cue, "fade": seconds, "view": VIEW}. The first is from "start". fade, 0 to 5, is how long it takes to come up over the one before.
A VIEW is either
  A PHOTO filled to the frame, filmed as if it lay on a table under a light:
    {"photo": name, "at": [across, down], "close": k, "pitch", "yaw", "roll", "light", "dust"}
    at is where the camera looks, 0 to 1 across and down the picture. close is how much of it is in frame: 1 is all, 0.15 is very near. pitch and yaw tilt it (-0.5 to 0.5), roll turns it a little. light 0 to 1, dust 0 to 1. at, close, pitch, yaw, roll and light can all move, and a photo that doesn't move is dead.
  or LAYERS, drawn in order: {"layers": [LAYER, …]}, at most 24.

A LAYER has a "kind", and any of them may have "in", "out" (cues: it fades up at one and is gone by the other) and "fade" (seconds).
  stars   {a, speed}                      a slow drift of stars. a about 0.5.
  glow    {x, y, rx, ry, tint, a}         soft light. Tints: cool, warm, rose, white, deep. deep at a 0.35 behind everything makes black space a place.
  body    {img, x, y, w, far, turn, bright, about}   a cut-out thing. w its width. far divides it: from 80 to 1 it comes up out of the distance, from 1 to 80 it leaves. turn in radians. ONLY the pictures marked cut-out.
  sun     {x, y, a}
  words   {text, x, y, px, face, lead, who, wide, middle, shade}   px is its size: 50 to 130. face "quote" for somebody's own words, "say" for yours. x is its LEFT edge and y its first line's foot, unless middle is true, when x is its middle. lead is a small line above, who a small line under. wide is where it wraps. shade 0.8 puts a dark fall-off behind it over a photo.
  rings   {x, y, at: [cues], tint, grow}  a ring of light goes out at each cue.
  window  {x, y, w, h, round, edge, tint, glow, fill, lean, view | clip}   a frame with a whole VIEW inside it, or a line's clip ("clip": "l3"). What is inside is 16 by 9 and covers the window from its middle, so keep w to h near 16 to 9 or it is cropped. Never a frame with nothing in it. round is 1 for a circle and 0.05 for a frame's soft corners. Under about 20 wide it is a point of light. It is what joins one thing to the next: a point opens into a frame, a frame grows to fill the screen (w 2040, h 1150, round 0), a frame closes to a point.
  road    {ground, go, places: [{img, name, far, side, size}], named: [cue, cue], apart: cue}   a road to the horizon with cut-outs beside it. ground is "ground". go is how far along, 1 to 6. side is -1 or 1.
  swarm   {of: "numbers" | "lights", start: cue, into: {at: cue, img, body: {x, y, w}}}   a cloud of numbers or lights, which can gather into a cut-out.

told: the lines whose words a view already carries, as ["l3"]. Every other line is written across the bottom left as it is said, a sentence at a time and at most two rows, from y 830 down. Keep words layers above y 800 while one of those is being said, and what matters in a picture above there too.
fast: stretches where something moves quickly, as [cue, cue], so it is blurred as a camera would.`;

const HOW = `WHAT MAKES IT GOOD.
- It is slow. Think of the opening of Dune or Blade Runner: large, dark, deliberate, each picture given time to be looked at. A picture is on for eight to fourteen seconds and in that time does one thing, one long even drift, in or across, that you notice only afterwards.
- One picture becomes the next by dissolving. Give every view a "fade" of 1.5 to 3 seconds; the one before goes on moving under it. A hard cut (no fade) is for one moment in the whole section, if any.
- Photographs fill the frame. That is the usual thing, and most of a section. A window, a cut-out coming out of the dark, a ring or a swarm is an event: one or two in a section, for the thing that deserves it. A frame that grows out of a point is used once at most. Never the same move twice in a row, and never one picture after another arriving the same way.
- Nothing snaps. A window takes at least four seconds to open or close. A photo's close changes by a quarter at most over the whole time it is on.
- What somebody says in a clip is written under them in full by itself, so leave a clip's line out of told and never put part of it up as words.
- What happens, happens on the word it belongs to. Put the arrival on the noun, not on the start of the line.
- You can see the photographs. Look at each before you use it. Frame it on what matters: a person's whole head and what they hold, the machine and not the sky. at is the middle of the frame, so with close 0.5 and at [0.5, 0.3] the frame runs from a quarter to three quarters across, and its top is the picture's top. A frame that cuts a head off is wrong. Pass over a photograph that is blurred, a scan of a page, a logo, or not what its words say.
- A photo is used for what is in it, where the line is about that. Go close to the part that matters. Never use one because it is pretty, and never let one stand for something it isn't a picture of.
- Leave room round one thing at a time, and nothing over somebody's face. But never leave the frame with only stars and a caption for more than two seconds: something you can look at is always there, or arriving.
- Words are big, few and whole: a sentence or a clause that makes sense with the sound off, never one stray word. Only for a line worth stopping on, two or three in a section. Never the same sentence twice.
- The parts of the film run on from one another. Begin and end quietly: a dark frame with stars, or a photograph coming up out of it.

WHAT YOU MAY NOT DO.
- Put words on screen that aren't the script's. A words layer's text is a run of words from the lines, in their order, with … where you leave some out. lead and who are only names, dates and plain words from the script.
- Use a picture that isn't in the list, or give one a credit: credits are written for you.
- Say a time, a caption about the picture, or anything outside the JSON.`;

export function sceneSystem(): string {
  const said = openingPlan().sections[0].blocks.filter((b) => b.sound.mode === "vo" || b.sound.mode === "sync").map((b, i) => `l${i + 1}${b.sound.mode === "sync" ? " (a clip of somebody saying it)" : ""}: ${b.sound.text}`);
  return [
    "You direct one section of a video essay: a short film made in code from real photographs, light and words, dark and cinematic, that a person will read their lines over.",
    LANGUAGE,
    HOW,
    `A SCENE THAT WORKS, for you to see the language used well. Don't copy its ideas; find this section's own.\nIts lines:\n${said.join("\n")}\nThe scene:\n${JSON.stringify({ ...OPENING_SCENE, views: OPENING_SCENE.views.map(({ credit: _c, ...v }: { credit?: unknown }) => v) }, (k, v) => (k === "empty" ? undefined : v))}`,
  ].join("\n\n");
}

export interface SceneAsk {
  title: string;
  claim: string;
  lines: SceneLine[];
  dur: number;
  /** The lines somebody else says, in a clip. */
  clips: string[];
  pictures: Record<string, Offered>;
  /** The scene as it stands and what the person wants changed. */
  was?: { scene: unknown; note: string };
  /** A picture the person gave to go by (src/film-style.ts): shown first, and never one of the pictures. */
  ref?: { mime: string; base64: string };
  /** The film's style, in the person's own words (src/film-style.ts): how every scene of it should look and move. */
  style?: string;
}
export function sceneUser(q: SceneAsk): string {
  const pics = Object.entries(q.pictures).map(([n, p]) => `  ${n}${p.cut ? " (cut-out)" : ` (photo${p.size && !p.cut ? `, ${shapeSays(p.size)}` : ""})`}: ${p.says}`);
  return [
    `THE FILM: ${q.title}. ${q.claim}`,
    `THIS SECTION is ${Math.round(q.dur)} seconds. Its lines:`,
    ...q.lines.map((l, i) => `l${i + 1}${q.clips.includes(`l${i + 1}`) ? " (a clip of somebody saying it: give it a window with \"clip\")" : ""}, ${(l.end - (l.words[0]?.t ?? 0)).toFixed(0)} seconds: ${l.text}`),
    `Before l1 there ${gap(q.lines[0]?.words[0]?.t ?? 0)}; after the last line there ${gap(q.dur - (q.lines.at(-1)?.end ?? 0))}.`,
    `THE PICTURES, and there are no others:\n${pics.join("\n")}`,
    /* Their words, as they said them (invariant 10): what they mean is the writer's to work out, inside everything above. */
    ...(q.style ? [`THE FILM'S STYLE, in the words of the person making it. Every scene of this film is made to it, as far as the language above allows: ${q.style}`] : []),
    ...(q.ref ? [REF_SAYS] : []),
    ...(q.was ? [`THE SCENE AS IT IS:\n${JSON.stringify(q.was.scene)}`, `WHAT THE PERSON WANTS DIFFERENT: ${q.was.note || "Another way of doing it, better than this one."}\nChange what that asks for and keep what it doesn't. Answer with the whole scene.`] : ["Write the scene."]),
  ].join("\n");
}
/** What the picture a person gave to go by is called when it is shown, and what the writer is told about it. */
export const REF_NAME = "THE PICTURE TO GO BY (not one of the pictures)";
export const REF_SAYS = `A PICTURE TO GO BY is shown to you before the others. The person making the film gave it as how the film should look. Take from it what the language above can do: how dark it is and where its light falls, its colour (the tints, light and dust), how much is in the frame and how much is left empty, how big and how few its words are, how still it is. It is not one of the pictures and nothing of it is shown: never name it in a view. Where it and the film's style in words disagree, the words win.`;

/** What a photo's shape and size mean for how it can be filmed: what a frame at close 1 takes in, and how near it can be gone to. */
export const shapeSays = ([w, h]: [number, number]): string => {
  const asp = w / h, all = asp > 16 / 9 ? `all its height and ${Math.round(((16 / 9) / asp) * 100)}% of its width` : `all its width and ${Math.round((asp / (16 / 9)) * 100)}% of its height`;
  return `at close 1 the frame takes in ${all}; close no less than ${closest([w, h], FRAME).toFixed(2)} full frame`;
};
/** The frame's width, and how many of a picture's own pixels there have to be for each two of the frame's before it looks soft. */
const FRAME = 1920, SHARP = 0.45;
/** The nearest a picture can be gone to in something `wide` across. */
export const closest = ([w, h]: [number, number], wide: number): number => Math.min(1, (wide * SHARP) / Math.min(w, h * (16 / 9)));
const gap = (s: number): string => (s < 1 ? "is no room" : `are ${s.toFixed(0)} seconds with nothing said`);

// ── reading what came back ───────────────────────────────────────────────

const fold = (w: string): string => w.toLowerCase().replace(/[’‘]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
const wordsOf = (t: string): string[] => t.split(/[\s—–]+/).map(fold).filter(Boolean);
/** Small words a lead or a who may join names with. */
const PLAIN = new Set("a an the in on of to at and by from he she they it we i said says wrote writes on, about before after when a month year later".split(" "));

export interface Held { lines: SceneLine[]; dur: number; pictures: Record<string, Offered>; clips: string[]; /** Every word the film says, its title and its claim: what a lead or a who may be made of. */ film: Set<string> }
export interface Fault { view: number; layer?: number; says: string; /** It can't play, or says something it may not. The rest only make it poorer. */ hard: boolean }

/** Words a layer shows that the script doesn't say, in a sentence; or null. */
export function unsaid(l: Record<string, unknown>, held: Pick<Held, "lines" | "film">): string | null {
  const all = ` ${held.lines.flatMap((x) => wordsOf(x.text)).join(" ")} `;
  for (const run of String(l.text ?? "").split(/…|\.\.\./)) {
    const w = wordsOf(run);
    if (w.length && !all.includes(` ${w.join(" ")} `)) return `“${run.trim()}” isn’t a run of words from the lines.`;
  }
  for (const k of ["lead", "who"]) for (const w of wordsOf(String(l[k] ?? ""))) if (!held.film.has(w) && !PLAIN.has(w)) return `its ${k} says “${w}”, which the script doesn’t.`;
  return null;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => Boolean(v) && typeof v === "object" && !Array.isArray(v);
/** Every layer in a view, those in windows' views too, and every photo. */
function* pieces(v: unknown): Generator<{ layer?: Obj; photo?: Obj }> {
  if (!isObj(v)) return;
  if ("photo" in v) return void (yield { photo: v });
  for (const l of Array.isArray(v.layers) ? v.layers : []) if (isObj(l)) { yield { layer: l }; if (l.view) yield* pieces(l.view); }
}

const values = (k: unknown): number[] => (Array.isArray(k) ? k.map((x) => (Array.isArray(x) ? Number(x[1]) : 0)) : [Number(k ?? 0)]);
/** What is wrong in one piece that the reader wouldn't say: a picture used as what it isn't, words nobody says, a credit or a stand-in it may not write. */
function misuse(p: { layer?: Obj; photo?: Obj }, held: Held): string | null {
  const cut = (n: unknown): boolean => typeof n === "string" && n in held.pictures && !held.pictures[n].cut;
  if (p.photo) return typeof p.photo.photo === "string" && held.pictures[p.photo.photo]?.cut ? `“${p.photo.photo}” is a cut-out: a photo fills the frame.` : null;
  const l = p.layer!;
  if (l.empty !== undefined) return "“empty” isn’t something it has.";
  /* A square frame round nothing. A ring, or one that opens over the whole frame, is a move and not a picture. */
  if (l.kind === "window" && !l.view && !l.clip) { const w = values(l.w), r = values(l.round); if (Math.max(...w) > 60 && Math.max(...w) < 1900 && Math.min(...r) < 0.5) return "it is a frame with nothing in it. Put a view in it or take it out."; }
  if (l.kind === "body" && cut(l.img)) return `“${String(l.img)}” is a whole photo: a body is a cut-out.`;
  if (l.kind === "road" && l.ground !== "ground") return "a road’s ground is “ground”.";
  if (isObj(l.into) && cut(l.into.img)) return `“${String(l.into.img)}” is a whole photo: a swarm gathers into a cut-out.`;
  if (l.kind === "road") for (const q of Array.isArray(l.places) ? l.places : []) { if (isObj(q) && cut(q.img)) return `“${String(q.img)}” is a whole photo: a road has cut-outs beside it.`; if (isObj(q) && wordsOf(String(q.name ?? "")).some((w) => !held.film.has(w) && !PLAIN.has(w))) return `a place is named “${String(q.name)}”, which the script doesn’t say.`; }
  return l.kind === "words" ? unsaid(l, held) : null;
}

/** Everything wrong with a written scene, piece by piece. */
export function faultsOf(raw: unknown, held: Held): Fault[] {
  const names = new Set(Object.keys(held.pictures)), out: Fault[] = [];
  const reads = (o: unknown): string | null => { try { readScene(o, held.lines, held.dur, names); return null; } catch (e) { if (!(e instanceof SceneError)) throw e; return e.message; } };
  if (!isObj(raw) || !Array.isArray(raw.views) || !raw.views.length) return [{ view: 0, says: "There is no scene in the answer.", hard: true }];
  raw.views.forEach((v: unknown, i) => {
    const n = i + 1;
    if (!isObj(v)) return void out.push({ view: n, says: "it isn’t a view.", hard: true });
    if (v.credit !== undefined) out.push({ view: n, says: "credits are written for you.", hard: true });
    const layers = isObj(v.view) && Array.isArray(v.view.layers) ? v.view.layers : null;
    let inside = false;
    for (const [k, l] of (layers ?? []).entries()) {
      const bad = reads({ views: [{ from: "start", view: { layers: [l] } }] }) ?? [...pieces({ layers: [l] })].map((p) => misuse(p, held)).find(Boolean);
      if (bad) { inside = true; out.push({ view: n, layer: k + 1, says: bad.replace(/^view 1, layer 1 ?/, "").replace(/^view 1, /, ""), hard: true }); }
    }
    if (!inside) {
      const { credit: _c, ...rest } = v, bad = reads({ views: [rest] }) ?? (layers ? null : [...pieces(v.view)].map((p) => misuse(p, held)).find(Boolean));
      if (bad) out.push({ view: n, says: bad, hard: true });
    }
  });
  if (out.length) return out;
  const whole = reads(raw);
  if (whole) return [{ view: 0, says: whole, hard: true }];
  return poorer(raw, readScene(raw, held.lines, held.dur, names), held);
}

/** The longest anything may be left with nothing new, and a view held. */
export const STILL_MOST_S = 14, VIEW_MOST_S = 24, DARK_MOST_S = 3;
/** And the other way, since the first ones rushed (the owner, 22 Dec: "it seems like it's rushing… slower, more deliberate"): the least a view is on, the least a frame takes to open or close and how many may, how fast a camera may close in, and how many hard cuts there may be. */
export const VIEW_LEAST_S = 5, OPEN_LEAST_S = 3, OPENS_MOST = 1, PUSH_MOST = 0.06, CUTS_MOST = 1;
const most = (k: Keyed): number => (typeof k === "number" ? k : Math.max(...k.map((x) => x[1])));
/** A keyed number at a moment, evenly between its keys: near enough to say whether a thing is there. */
const near = (k: Keyed | undefined, t: number, none = 0): number => { if (k === undefined) return none; if (typeof k === "number") return k; if (t <= k[0][0]) return k[0][1]; for (let i = 1; i < k.length; i++) if (t < k[i][0]) return k[i - 1][1] + ((k[i][1] - k[i - 1][1]) * (t - k[i - 1][0])) / (k[i][0] - k[i - 1][0] || 1); return k[k.length - 1][1]; };
const at = (k: Keyed | undefined, t: number, none: number): number => { if (k === undefined) return none; if (typeof k === "number") return k; let v = k[0]?.[1] ?? none; for (const [a, b] of k) if (a <= t) v = b; return v; };
const box = (l: Words, t: number): [number, number, number, number] => {
  const px = at(l.px, t, 90), wide = l.wide ?? 1680, full = l.text.length * px * (l.face === "quote" ? 0.42 : 0.5), rows = Math.max(1, Math.ceil(full / wide)), w = Math.min(full, wide), x = at(l.x, t, 190), y = at(l.y, t, 420);
  return [l.middle ? x - w / 2 : x, y - px - (l.lead ? px * 0.9 : 0), l.middle ? x + w / 2 : x + w, y + (rows - 1) * px * (l.face === "quote" ? 1.5 : 1.25) + px * 0.3 + (l.who ? 80 : 0)];
};

/** What plays, and is poorer than it should be: a long stretch with nothing new, words off the frame or over other words, a clip with no window, a line said nowhere. */
function poorer(raw: Obj, s: TimedScene, held: Held): Fault[] {
  const out: Fault[] = [], news: number[] = [0, s.dur], shown = new Set<string>(), when = (t: number): string => { const i = s.lines.findIndex((l) => t < l.end); return i < 0 ? "after the last line" : `around l${i + 1}`; };
  const keys = (o: unknown): void => { if (Array.isArray(o)) { if (o.length >= 2 && typeof o[0] === "number" && typeof o[1] === "number" && o.length <= 3) return void news.push(o[0]); o.forEach(keys); } };
  const walk = (v: View, a: number, b: number, n: number): void => {
    if (!("layers" in v)) { for (const x of Object.values(v)) if (Array.isArray(x)) keys(x); return; }
    v.layers.forEach((l: Layer) => {
      for (const t of [l.in, l.out]) if (t !== undefined && t > a && t < b) news.push(t);
      if (l.kind === "rings") news.push(...l.at);
      if (l.kind === "swarm") news.push(l.start, ...(l.into ? [l.into.at] : []));
      for (const x of Object.values(l)) if (Array.isArray(x)) keys(x);
      if (l.kind === "window") { if (l.clip) shown.add(l.clip); if (l.view) walk(l.view, a, b, n); }
    });
    const words = v.layers.filter((l): l is Words => l.kind === "words"), on = (l: Words): [number, number] => [Math.max(a, l.in ?? a), Math.min(b, l.out ?? b)];
    words.forEach((l, i) => {
      const [p, q] = on(l), mid = (p + q) / 2, me = box(l, mid);
      if (q <= p) return void out.push({ view: n, says: `“${l.text}” is never on: it goes before it comes, or its view is over.`, hard: false });
      if (me[0] < 30 || me[2] > 1900 || me[1] < 20 || me[3] > 1070) out.push({ view: n, says: `“${l.text}” runs off the frame. Make it smaller, or wrap it with wide.`, hard: false });
      if (q - p < 1.2) out.push({ view: n, says: `“${l.text}” is only up for ${(q - p).toFixed(1)} seconds: too short to read.`, hard: false });
      if (me[3] > 830 && s.lines.some((x) => !x.told && (x.words[0]?.t ?? 1e9) < q && x.end > p)) out.push({ view: n, says: `“${l.text}” is over the line being said at the foot of the frame. Move it above y 800, or put that line in told.`, hard: false });
      for (const o of words.slice(i + 1)) { const [r, u] = on(o), from = Math.max(p, r), to = Math.min(q, u), it = box(o, (from + to) / 2), m = box(l, (from + to) / 2); if (to - from > 0.7 && m[0] < it[2] && it[0] < m[2] && m[1] < it[3] && it[1] < m[3]) out.push({ view: n, says: `“${l.text}” and “${o.text}” are over each other.`, hard: false }); }
    });
  };
  /* A photo gone nearer to than it has pixels for, in the frame or in a window as big as it gets. */
  const soft = (v: View, wide: number, n: number): void => {
    if ("photo" in v) {
      const size = held.pictures[v.photo]?.size, near = typeof v.close === "number" ? v.close : Math.min(...v.close.map((k) => k[1])), least = size ? closest(size, wide) : 0;
      if (size && !v.detail && near < least - 0.02) out.push({ view: n, says: `“${v.photo}” is gone too near to and will be soft: close ${near} where it is ${least >= 1 ? "too small to be this big at all, so put it in a smaller window or leave it out" : `no less than ${least.toFixed(2)}`}.`, hard: false });
      return;
    }
    for (const l of v.layers) if (l.kind === "window" && l.view) soft(l.view, Math.min(FRAME, most(l.w)), n);
  };
  s.views.forEach((v, i) => soft(v.view, FRAME, i + 1));
  /* Too fast, and the same thing again. */
  let opens = 0, cuts = 0;
  const hurry = (v: View, a: number, b: number, n: number): void => {
    if ("photo" in v) {
      const k = Array.isArray(v.close) ? v.close.map(([t]) => t).filter((t) => t > a && t < b) : [], at = [a, ...k, b], c = at.map((t) => near(v.close, t));
      for (let i = 1; i < at.length; i++) { const rate = Math.abs(Math.log(c[i] / c[i - 1])) / Math.max(0.1, at[i] - at[i - 1]); if (rate > PUSH_MOST) { out.push({ view: n, says: `the camera closes in on “${v.photo}” too fast. Change close less, or over longer.`, hard: false }); break; } }
      return;
    }
    for (const l of v.layers) if (l.kind === "window") {
      if (Array.isArray(l.w)) for (let i = 1; i < l.w.length; i++) { const [t0, w0] = l.w[i - 1], [t1, w1] = l.w[i]; if (Math.min(w0, w1) <= 300 && Math.max(w0, w1) >= 600 && t1 > a && t0 < b) { if (w1 > w0) opens++; if (t1 - t0 < OPEN_LEAST_S) out.push({ view: n, says: `a frame ${w1 > w0 ? "opens" : "closes"} in ${(t1 - t0).toFixed(1)} seconds. Take at least ${OPEN_LEAST_S + 1}.`, hard: false }); } }
      if (l.view) hurry(l.view, a, b, n);
    }
  };
  s.views.forEach((v, i) => {
    const to = s.views[i + 1]?.from ?? s.dur;
    hurry(v.view, v.from, to, i + 1);
    if (to - v.from < VIEW_LEAST_S) out.push({ view: i + 1, says: `it is on for only ${(to - v.from).toFixed(1)} seconds. Give it ${VIEW_LEAST_S} at least, or take it out.`, hard: false });
    if (i && (v.fade ?? 0) < 0.8) cuts++;
  });
  if (cuts > CUTS_MOST) out.push({ view: 0, says: `${cuts} views cut in hard. Give all but one a fade of 1.5 to 3.`, hard: false });
  if (opens > OPENS_MOST) out.push({ view: 0, says: `a frame grows out of a point ${opens} times. Once at most: bring the others in as whole views that dissolve.`, hard: false });
  /* Stretches with nothing to look at: a photo, a cut-out, a window with something in it, words, numbers, a road. A caption at the foot isn't something to look at. */
  const seen = (l: Layer, t: number): boolean => {
    if (t < (l.in ?? -1) + (l.in === undefined ? 0 : 0.2) || t > (l.out ?? 1e9) - 0.2) return false;
    if (l.kind === "body") return near(l.w, t) / Math.max(1, near(l.far, t, 1)) > 150;
    if (l.kind === "window") return Boolean(l.view || l.clip) && near(l.w, t) > 200;
    return l.kind === "words" || l.kind === "road" || (l.kind === "swarm" && t >= l.start);
  };
  let dark = -1;
  for (let t = 0; t <= s.dur + 0.01; t += 0.25) {
    const v = s.views.filter((x) => x.from <= t).at(-1)?.view, lit = v && ("photo" in v || v.layers.some((l) => seen(l, t)));
    if (!lit && t < s.dur) { if (dark < 0) dark = t; continue; }
    if (dark > 0 && t < s.dur && t - dark > DARK_MOST_S) out.push({ view: s.views.filter((x) => x.from <= dark).length, says: `there is nothing to look at for ${Math.round(t - dark)} seconds, ${when(dark)}: only stars and a caption. Bring something in.`, hard: false });
    dark = -1;
  }
  s.views.forEach((v, i) => {
    const to = s.views[i + 1]?.from ?? s.dur;
    news.push(v.from); walk(v.view, v.from, to, i + 1);
    if (to - v.from > VIEW_MOST_S) out.push({ view: i + 1, says: `it is on for ${Math.round(to - v.from)} seconds. Give the section more views.`, hard: false });
  });
  const t = news.filter((x) => x >= 0 && x <= s.dur).sort((x, y) => x - y);
  for (let i = 1; i < t.length; i++) if (t[i] - t[i - 1] > STILL_MOST_S) out.push({ view: s.views.filter((v) => v.from <= t[i - 1]).length, says: `nothing new happens for ${Math.round(t[i] - t[i - 1])} seconds, ${when(t[i - 1])}.`, hard: false });
  for (const c of held.clips) if (!shown.has(c)) out.push({ view: 0, says: `${c} is a clip of somebody saying it, and no window has "clip": "${c}".`, hard: true });
  s.lines.forEach((l, i) => { if (l.told && !held.clips.includes(`l${i + 1}`) && !s.views.some((v) => [...pieces(v.view)].some((p) => p.layer?.kind === "words" && String(p.layer.text).split(/…|\.\.\./).some((r) => { const w = wordsOf(r); return w.length > 1 && ` ${wordsOf(l.text).join(" ")} `.includes(` ${w.join(" ")} `); })))) out.push({ view: 0, says: `l${i + 1} is in told and none of its words are on screen. Take it out of told.`, hard: false }); });
  return out;
}

export const faultsSay = (f: Fault[]): string => f.map((x) => `- ${x.view ? `view ${x.view}${x.layer ? `, layer ${x.layer}` : ""}: ` : ""}${x.says}`).join("\n");
export const mendSystem = (): string => [LANGUAGE, HOW, `You wrote a scene and some of it is wrong. Put right only what is listed. Answer with JSON only: {"edits": [EDIT, …]}, where an EDIT is one of
  {"view": 2, "layer": 3, "now": {the whole layer, right}}
  {"view": 2, "layer": 3, "now": null}                 the layer is taken out
  {"view": 2, "now": {"from": …, "view": …}}           the whole view, right
  {"view": 2, "now": null}                             the view is taken out
  {"after": 2, "now": {"from": …, "view": …}}          a new view after view 2
  {"told": ["l3"]}  {"fast": [["l2", "l2.end"]]}      those, whole
Views and layers are counted from 1, as they are numbered in the list, before any edit.`].join("\n\n");

/** The edits, put into the scene. Anything that isn't an edit is passed over: the scene is read again after. */
export function applyEdits(raw: unknown, answer: unknown): unknown {
  if (!isObj(raw) || !Array.isArray(raw.views) || !isObj(answer) || !Array.isArray(answer.edits)) return raw;
  const views: Array<{ v: unknown; layers: Map<number, unknown>; next: unknown[] }> = raw.views.map((v) => ({ v, layers: new Map(), next: [] })), out: Obj = { ...raw };
  for (const e of answer.edits) {
    if (!isObj(e)) continue;
    if (Array.isArray(e.told)) out.told = e.told;
    else if (Array.isArray(e.fast)) out.fast = e.fast;
    else if (typeof e.after === "number" && views[e.after - 1] && isObj(e.now)) views[e.after - 1].next.push(e.now);
    else if (typeof e.view === "number" && views[e.view - 1] && "now" in e) { if (typeof e.layer === "number") views[e.view - 1].layers.set(e.layer - 1, e.now); else views[e.view - 1].v = e.now; }
  }
  out.views = views.flatMap(({ v, layers, next }) => {
    let now = v;
    if (layers.size && isObj(v) && isObj(v.view) && Array.isArray(v.view.layers)) now = { ...v, view: { ...v.view, layers: v.view.layers.map((l, i) => (layers.has(i) ? layers.get(i) : l)).filter((l) => l !== null) } };
    return [...(now === null ? [] : [now]), ...next];
  });
  return tidy(out);
}
/** An empty told or fast is the same as none, and the reader wants none. */
const tidy = (o: Obj): Obj => { for (const k of ["told", "fast"]) if (Array.isArray(o[k]) && !(o[k] as unknown[]).length) delete o[k]; return o; };

/** What can't be mended, left out: a layer, or a whole view. What was left out is returned, to be said. */
export function leaveOut(raw: unknown, held: Held): { scene: unknown; out: string[] } {
  let scene = raw;
  const out: string[] = [];
  for (let k = 0; k < 12; k++) {
    const hard = faultsOf(scene, held).filter((f) => f.hard);
    if (!hard.length) return { scene, out };
    const on = hard.filter((f) => f.view > 0);
    if (!on.length) {
      if (!isObj(scene)) return { scene: null, out: [hard[0].says] };
      /* The scene as a whole: its told or its fast, which it can do without. */
      const o = scene as Obj, bad = /^told/.test(hard[0].says) ? "told" : /^fast/.test(hard[0].says) || o.fast ? "fast" : null;
      if (!bad || o[bad] === undefined) return { scene: null, out: [hard[0].says] };
      const { [bad]: _gone, ...rest } = o; scene = rest; continue;
    }
    scene = applyEdits(scene, { edits: on.map((f) => ({ view: f.view, ...(f.layer ? { layer: f.layer } : {}), now: null })) });
    out.push(...on.map((f) => f.says));
  }
  return { scene: null, out };
}

/** The credit for each view that shows a picture somebody made, written from where it came from, and a stand-in for a clip that isn't there yet. */
export function withCredits(raw: Obj, pictures: Record<string, Offered>): Obj {
  const views = raw.views as Obj[];
  let was = "";
  return { ...raw, views: views.map((v, i) => {
    const used: string[] = [];
    for (const p of pieces(v.view)) for (const n of [p.photo?.photo, isObj(p.photo?.detail) ? p.photo!.detail.img : undefined, p.layer?.img]) if (typeof n === "string" && pictures[n] && !(pictures[n].cut && pictures[n].credit === "NASA")) used.push(pictures[n].credit);
    const text = [...new Set(used)].join(" · ").slice(0, 200), again = text === was;
    was = text;
    const filled = JSON.parse(JSON.stringify(v), (_k, x) => (isObj(x) && x.kind === "window" && x.clip && !x.view ? { ...x, empty: "The clip plays here" } : x)) as Obj;
    return text && !again ? { ...filled, credit: { text, from: v.from, to: (views[i + 1]?.from as string) ?? "end" } } : filled;
  }) };
}

/** A scene as it was written, without what code put on it: what a model is shown and may send back. */
export const bare = (scene: unknown): unknown => JSON.parse(JSON.stringify(scene), (k, v) => (k === "credit" || k === "empty" ? undefined : v));

// ── the whole of it ──────────────────────────────────────────────────────

export type Look = { name: string; mime: string; base64: string };
export type Ask = (what: "pictures" | "scene" | "mend", system: string, user: string, images?: Look[]) => Promise<unknown>;
export interface Written { scene: Obj; pictures: Record<string, Offered>; views: number; out: string[] }
export const SCENE_PROBLEMS = {
  nothing: "Nothing that can play came back, so the section is as it was. Try again.",
  gone: "That section isn’t in the film any more.",
  silent: "The section has no lines yet, and a scene is timed to what is said.",
  long: `The section is longer than a scene can be made for in one go (${SCENE_MOST_S / 60} minutes, ${SCENE_MOST_LINES} lines). Split it in two.`,
} as const;
export class NoScene extends Error {}

/** A picture a search found. `file` is where its copy is, for a library that isn't asked by an id. */
export interface Found { id: string; title: string; description?: string | null; credit: string; size?: [number, number]; thumb?: string; file?: string }

export async function writeScene(ask: Ask, q: Omit<SceneAsk, "pictures">, held: Omit<Held, "pictures">, offered: Record<string, Offered>, search: (q: string) => Promise<Found[]>, say: Say = quiet, look: (p: Offered) => Promise<Omit<Look, "name"> | null> = async () => null): Promise<Written> {
  await say("Looking for pictures of what it is about");
  const pictures: Record<string, Offered> = { ...offered };
  const words = readSearches(await ask("pictures", picturesSystem(), q.lines.map((l) => l.text).join("\n") + (q.was?.note ? `\n\nThe person also asked: ${q.was.note}` : "")).catch(() => null));
  let n = Math.max(0, ...Object.keys(pictures).map((k) => Number(/^n(\d+)$/.exec(k)?.[1] ?? 0)));
  const ids = new Set(Object.values(pictures).map((p) => p.nasa).filter(Boolean));
  for (const list of await Promise.all(words.map((w) => search(w).catch(() => []))))
    for (const p of list.slice(0, FOUND_EACH)) if (!ids.has(p.id)) { ids.add(p.id); pictures[`n${++n}`] = { nasa: p.id, says: `${p.title}${p.description ? `. ${p.description.replace(/\s+/g, " ").slice(0, 220)}` : ""}`, credit: `${p.title.length > 56 ? `${p.title.slice(0, 54).replace(/\s+\S*$/, "")}…` : p.title}. ${p.credit}`, ...(p.size ? { size: p.size } : {}), ...(p.thumb ? { thumb: p.thumb } : {}), ...(p.file ? { file: p.file } : {}) }; }
  const all: Held = { ...held, pictures };
  await say("Looking at the pictures");
  const images = (await Promise.all(Object.entries(pictures).filter(([, p]) => !p.cut && (p.thumb || p.path)).slice(0, LOOK_MOST).map(async ([name, p]): Promise<Look | null> => { const got = await look(p).catch(() => null); return got && { name, ...got }; }))).filter((x): x is Look => x !== null);
  await say("Writing the scene");
  let raw = jsonIn(assistantText(await ask("scene", sceneSystem(), sceneUser({ ...q, pictures }), q.ref ? [{ name: REF_NAME, ...q.ref }, ...images] : images)));
  if (isObj(raw)) raw = tidy(raw);
  const faults = faultsOf(raw, all);
  if (faults.length && isObj(raw) && Array.isArray(raw.views)) {
    await say("Putting right what it got wrong");
    const back = await ask("mend", mendSystem(), `${sceneUser({ ...q, was: undefined, pictures }).replace(/\nWrite the scene\.$/, "")}\n\nTHE SCENE:\n${JSON.stringify(raw)}\n\nWHAT IS WRONG:\n${faultsSay(faults)}`).catch(() => null);
    const mended = applyEdits(raw, back === null ? null : jsonIn(assistantText(back)));
    /* A mend that broke more than it put right isn't taken. */
    if (faultsOf(mended, all).filter((f) => f.hard).length <= faults.filter((f) => f.hard).length) raw = mended;
  }
  const kept = leaveOut(raw, all);
  if (!isObj(kept.scene)) throw new NoScene(SCENE_PROBLEMS.nothing);
  const scene = kept.scene, used = new Set<string>();
  JSON.stringify(scene, (_k, v) => { if (typeof v === "string" && v in pictures) used.add(v); return v; });
  return { scene, pictures: Object.fromEntries(Object.entries(pictures).filter(([k]) => used.has(k))), views: (scene.views as unknown[]).length, out: kept.out };
}

/** About what one costs, in cents, at the prices the ledger uses: what the first ones measured, said before the press. */
export const SCENE_TOKENS = { in: 24_000, out: 20_000 };
export const sceneCents = (): number => Math.round((SCENE_TOKENS.in * PRICES.usd_per_m_anthropic_in + SCENE_TOKENS.out * PRICES.usd_per_m_anthropic_out) / 1e6 * 20) * 5;

export const sceneJob = (db: D1Database, projectId: string): Promise<JobNow> => jobNow(db, "scene", projectId, "Making the scene stopped before it finished.");

/** One section, made a scene: written, its pictures copied in, and put on. Answers with the line the film's conversation says. Throws NoScene, a sentence, when there is none to put on. */
export async function runScene(env: Env, userId: string, projectId: string, section: string, note = "", jobId = "", say: Say = quiet, get: typeof fetch = (u, i) => fetch(u, i), asks?: Ask): Promise<string> {
  const plan = await getFilmPlan(env.DB, projectId), now = plan ? await filmNow(env.DB, projectId, plan) : null, sec = now?.film.sections.find((s) => s.id === section);
  if (!plan || !now || !sec) throw new NoScene(SCENE_PROBLEMS.gone);
  const shots = shotsNow({ ...now, scenes: [] }).filter((s) => s.section === section && s.look !== "credits"), { lines, dur } = linesOf(shots);
  if (!lines.length) throw new NoScene(SCENE_PROBLEMS.silent);
  if (dur > SCENE_MOST_S || lines.length > SCENE_MOST_LINES) throw new NoScene(SCENE_PROBLEMS.long);
  const clips = lines.map((_, i) => `l${i + 1}`).filter((l) => sec.blocks[shotOfLine(shots, l)]?.sound.mode === "sync");
  const offered: Record<string, Offered> = { ...SHELF };
  sec.blocks.forEach((b, i) => { const c = clipOf(now.clips, { section, i }); if (c && isPhoto(c)) offered[`yours${i + 1}`] = { says: b.picture.what, credit: c.stock?.credit ?? "", path: `/media/${c.key}` }; });
  const old = now.scenes.filter((s) => s.section === section).at(-1);
  for (const [k, p] of Object.entries(old?.about ?? {})) offered[k] ??= { ...p, path: old!.pictures[k] };
  const film = new Set([project(plan), ...now.film.sections.flatMap((s) => [s.title, ...s.blocks.map((b) => b.sound.text)])].flatMap(wordsOf));
  const ask: Ask = asks ?? (async (what, system, user, images) => {
    const cap = what === "pictures" ? "stage" : "scene", model = resolveFor(cap, env);
    const out = await callRouted(env, cap, model, { system, user, maxTokens: what === "pictures" ? 2000 : what === "scene" ? ROOM : MEND_ROOM, ...(images?.length ? { images } : {}), ...(what === "pictures" ? { schema: PICTURES_SCHEMA as unknown as Record<string, unknown> } : {}) }, { promptVersion: SCENE_WRITE_VERSION, where: `scene-${what}` });
    const used = usageTokens(out.raw);
    await meter(env.DB, { user_id: userId, job_type: "pass", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: model.provider === "anthropic" ? "anthropic" : "workers-ai", outcome: "found" }).catch(() => undefined);
    return out.raw;
  });
  const style = await getStyle(env.DB, projectId);
  /* The picture to go by, out of the person's storage. One that is gone or can't be looked at is said in the scene's message: the scene is made without it, and not silently. */
  const refAt = await getRef(env.DB, projectId), ref = refAt ? await refLook(env, refAt) : null;
  const w = await writeScene(ask, { title: sec.title, claim: plan.claim, lines, dur, clips, ...(old ? { was: { scene: bare(old.scene), note } } : {}), ...(style ? { style } : {}), ...(ref ? { ref } : {}) }, { lines, dur, clips, film }, offered,
    async (words) => {
      const [n, c] = await Promise.all([nasaSearch(get as never, words), commonsSearch(get, words)]), nasa = "list" in n ? n.list : [];
      const as = (p: StockPicture & { file?: string }): Found => ({ id: p.id, title: p.title, description: [p.year, p.about].filter(Boolean).join(". "), credit: p.credit, size: p.size, thumb: p.thumb, ...(p.file ? { file: p.file } : {}) });
      /* One from each in turn, so neither library fills the list. */
      return Array.from({ length: Math.max(nasa.length, c.length) }, (_, i) => [c[i], nasa[i]]).flat().filter(Boolean).map(as);
    }, say,
    async (p) => {
      /* The library's small copy, or the person's own photo out of their storage. One too big to send, or gone, is known by its words. */
      const file = p.thumb ? await get(p.thumb, { headers: { "user-agent": COMMONS_AGENT }, signal: AbortSignal.timeout(8000) }).then((r) => (r.ok ? r.arrayBuffer().then((b) => ({ bytes: b, mime: r.headers.get("content-type") ?? "" })) : null)) : await env.MEDIA.get(p.path!.replace(/^\/media\//, "")).then((o) => (o ? o.arrayBuffer().then((b) => ({ bytes: b, mime: o.httpMetadata?.contentType ?? "" })) : null));
      const mime = file?.mime.split(";")[0].trim() ?? "";
      return file && /^image\/(jpeg|png|webp)$/.test(mime) && file.bytes.byteLength <= LOOK_BYTES ? { mime, base64: base64(new Uint8Array(file.bytes)) } : null;
    });
  /* The pictures it chose, copied in. One that can't be had takes what used it with it. */
  await say("Copying in the pictures");
  const have: Record<string, string> = {}, held: Record<string, Offered> = {};
  for (const [name, p] of Object.entries(w.pictures)) {
    if (p.path) have[name] = p.path;
    else if (name in SHELF) have[name] = shelfPath(name);
    else if (p.nasa && Object.keys(have).filter((k) => /^n\d/.test(k)).length < FETCH_MOST) {
      const got = p.file ? await copyOf(get, p.file) : await nasaFetch(get as never, p.nasa);
      if (!got || "problem" in got) continue;
      const key = `u/${userId}/films/${projectId}/scene/${ulid()}.${got.mime === "image/png" ? "png" : "jpg"}`;
      await env.MEDIA.put(key, got.bytes, { httpMetadata: { contentType: got.mime } });
      have[name] = `/media/${key}`;
    }
    if (have[name]) held[name] = p;
  }
  const kept = leaveOut(w.scene, { lines, dur, clips, film, pictures: { ...held } });
  if (!isObj(kept.scene)) throw new NoScene(SCENE_PROBLEMS.nothing);
  const scene = withCredits(kept.scene, held);
  readScene(scene, lines, dur, new Set(Object.keys(have)));
  await saveFilmScene(env.DB, projectId, { section, scene, pictures: have, about: Object.fromEntries(Object.entries(held).filter(([k]) => !(k in SHELF)).map(([k, p]) => [k, { says: p.says, credit: p.credit, ...(p.nasa ? { nasa: p.nasa } : {}), ...(p.size ? { size: p.size } : {}), ...(p.thumb ? { thumb: p.thumb } : {}) }])) }, `model ${SCENE_WRITE_VERSION}`);
  const cost = jobId ? (await env.DB.prepare("SELECT SUM(cost_usd) AS usd FROM model_calls WHERE job_id = ?").bind(jobId).first<{ usd: number | null }>().catch(() => null))?.usd ?? null : null;
  const says = madeSays({ title: sec.title, views: (scene.views as unknown[]).length, found: Object.keys(have).filter((k) => /^n\d/.test(k)).length, out: w.out.length + kept.out.length, usd: cost, again: Boolean(old), ...(refAt && !ref ? { blind: true } : {}) });
  await env.DB.prepare("INSERT INTO film_talk (id, project_id, who, text, scene, offer, created_at) VALUES (?, ?, 'story', ?, NULL, NULL, ?)").bind(ulid(), projectId, says, Date.now()).run();
  return says;
}
/** A free photograph, copied: a JPEG or PNG a film's photo may be, or null. */
async function copyOf(get: typeof fetch, file: string): Promise<{ bytes: ArrayBuffer; mime: "image/jpeg" | "image/png" } | null> {
  if (!FILE_HOSTS.includes(new URL(file).hostname)) return null;
  const r = await get(file, { headers: { "user-agent": COMMONS_AGENT }, signal: AbortSignal.timeout(25_000) }).catch(() => null), mime = (r?.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!r?.ok || (mime !== "image/jpeg" && mime !== "image/png")) return null;
  const bytes = await r.arrayBuffer();
  return bytes.byteLength && bytes.byteLength <= PHOTO_MAX_BYTES ? { bytes, mime } : null;
}
const base64 = (b: Uint8Array): string => { let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
const project = (plan: { claim: string; acts: string[] }): string => [plan.claim, ...plan.acts].join(" ");

// ── on the film's page ───────────────────────────────────────────────────

export const SCENE_MAKE = "Make this a scene", SCENE_AGAIN = "Make it again", SCENE_OFF = "Take the scene off";
export const SCENE_ASK = "What should be different? Say it in your own words.";
export const SCENE_KEY = "One picture that moves with your words, made for you. It runs on your own Claude key.", SCENE_KEY_ADD = "Add your key in Settings";
/** What a press makes and what it costs, before it is pressed. */
export const sceneSays = (cents = sceneCents()): string => `Aldershot finds pictures and writes one moving scene to these lines, with music under it. A few minutes, and about ${cents}¢ on your Claude key.`;

/** What the film's conversation says once it is made. */
/** The picture to go by, read for the writer to look at, or null when it is gone or isn't one it can take. */
export async function refLook(env: Pick<Env, "MEDIA">, key: string): Promise<{ mime: string; base64: string } | null> {
  const o = await env.MEDIA.get(key).catch(() => null);
  if (!o) return null;
  const mime = (o.httpMetadata?.contentType ?? "").split(";")[0].trim(), bytes = await o.arrayBuffer();
  return (REF_MIMES as readonly string[]).includes(mime) && bytes.byteLength > 0 && bytes.byteLength <= REF_BYTES ? { mime, base64: base64(new Uint8Array(bytes)) } : null;
}
export const MADE_BLIND = "The picture to go by couldn’t be read, so this was made without it. Give it again under Rules.";

export function madeSays(d: { title: string; views: number; found: number; out: number; usd: number | null; again: boolean; blind?: boolean }): string {
  const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
  return [
    `“${d.title}” ${d.again ? "has a new scene" : "is a scene now"}: ${many(d.views, "view", "views")}${d.found ? `, with ${many(d.found, "picture", "pictures")} from the archives` : ""}.`,
    ...(d.out ? [`${many(d.out, "thing in it", "things in it")} couldn’t play and ${d.out === 1 ? "was" : "were"} left out.`] : []),
    ...(d.usd ? [`It cost ${d.usd < 1 ? `${Math.max(1, Math.round(d.usd * 100))}¢` : `$${d.usd.toFixed(2)}`} on your Claude key.`] : []),
    ...(d.blind ? [MADE_BLIND] : []),
    "Play it, and say what should change.",
  ].join(" ");
}
