/**
 * THE FINISH: one look over the whole film (decision 126), chosen once.
 *
 * A film of other people's footage comes from ten places and looks it. The
 * house look (src/house.ts) already lays one light and one grain over
 * everything; this is which light and which grain. There are six, each made
 * of the same few parts: contrast and colour, a tint in the shadows, a soft
 * glow, the edges taken down, and grain. A film has one, or it isn't a look.
 *
 * NO WARM ONE. The owner's words: no amber, anywhere.
 *
 * Drawn from one set of numbers by both: the page's player as CSS filters
 * over its stage, the encoder as ffmpeg's. `gain` and the rest mean what CSS
 * means by them, and `eqFor` says the same to ffmpeg.
 */
import { isRoom, ROOM_SAYS, type Room } from "./film-pace.ts";
import { ulid } from "./id.ts";
import { COUNT_CUE, COUNT_LETTERS, countLabel } from "./film-count.ts";

export const FINISHES = ["house", "glow", "film", "mono", "cold", "vivid"] as const;
export type FinishName = (typeof FINISHES)[number];
export const FINISH_DEFAULT: FinishName = "house";

export interface Tone { /** Times this much light, before the contrast. */ gain: number; /** Contrast about the middle grey, and colour, as CSS has them. */ contrast: number; colour: number }
export interface Finish {
  name: string; says: string; tone: Tone;
  /** The tint in the shadows, on the blue and red difference planes. */
  shadows: { u: number; v: number; below: number };
  /** How much of a blurred, brighter copy is laid over the picture: a soft filter on the lens. */
  glow: number;
  grain: number;
  /** How far the edges go down, and how strong the light from the corner is. */
  edges: number; light: number;
}
export const FINISH: Record<FinishName, Finish> = {
  house: { name: "House", says: "Clean and a little cool. What every video has unless you choose another.", tone: { gain: 1, contrast: 1.06, colour: 0.9 }, shadows: { u: 4, v: -1, below: 2.2 }, glow: 0, grain: 5, edges: 0.55, light: 0.16 },
  glow: { name: "Soft glow", says: "Light spreads out of the bright parts, as through a soft filter, and the blacks lift a little.", tone: { gain: 1.03, contrast: 0.97, colour: 0.94 }, shadows: { u: 5, v: 0, below: 2.2 }, glow: 0.38, grain: 4, edges: 0.5, light: 0.2 },
  film: { name: "Old print", says: "Faded colour, dark corners and a heavy moving grain, like a print that has been shown a lot.", tone: { gain: 1.04, contrast: 0.92, colour: 0.62 }, shadows: { u: 2, v: -4, below: 2 }, glow: 0.14, grain: 16, edges: 0.72, light: 0.06 },
  mono: { name: "Black and white", says: "No colour, strong contrast and a fine grain. It makes footage from anywhere look like one video.", tone: { gain: 1, contrast: 1.16, colour: 0 }, shadows: { u: 0, v: 0, below: 2 }, glow: 0.08, grain: 10, edges: 0.6, light: 0.05 },
  cold: { name: "Cold", says: "Blue in the shadows, little colour, hard contrast. For an investigation.", tone: { gain: 0.97, contrast: 1.14, colour: 0.68 }, shadows: { u: 11, v: -5, below: 1.7 }, glow: 0.06, grain: 7, edges: 0.68, light: 0.2 },
  vivid: { name: "Vivid", says: "Full colour, clean, almost no grain.", tone: { gain: 1.02, contrast: 1.09, colour: 1.16 }, shadows: { u: 2, v: 0, below: 2.4 }, glow: 0.05, grain: 1, edges: 0.32, light: 0.08 },
};
/** How much brighter the copy that glows is. */
export const GLOW_LIGHT = 1.12;

const r3 = (n: number): string => String(Math.round(n * 1000) / 1000);
/** A tone as the page draws it. */
export const cssTone = (t: Tone): string => `brightness(${r3(t.gain)}) contrast(${r3(t.contrast)}) saturate(${r3(t.colour)})`;
/** And as the encoder does. ffmpeg's contrast is about middle grey with an amount added after; its colour isn't carried along by the contrast as CSS's is. */
export const eqFor = (t: Tone): string => `eq=contrast=${r3(t.gain * t.contrast)}:brightness=${r3(0.5 * t.contrast * (t.gain - 1))}:saturation=${r3(t.colour * t.gain * t.contrast)}`;

/** Each finish on the same second of a public-domain film ("Dating: Do's and Don'ts", 1949), as the encoder made it. `made-from.json` beside them is what each was when its still was made: change a finish and test/guide.test.ts asks for a new one. */
export const finishStill = (f: FinishName): string => `/assets/finishes/${f}.jpg`;

export const isFinish = (v: unknown): v is FinishName => (FINISHES as readonly unknown[]).includes(v);
/** The film's own, kept as every film-wide choice is: a row a time, the newest one standing. */
export async function setFinish(db: D1Database, projectId: string, to: FinishName, was: FinishName, now = Date.now()): Promise<boolean> {
  if (to === was) return false;
  await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'finish', 1, ?, ?)").bind(ulid(now), projectId, to, now).run();
  return true;
}

/** One asked for in words: "make it black and white", "give it a soft glow". Null when it isn't. */
export function finishAsk(text: string): FinishName | null {
  const t = text.toLowerCase().replace(/[’']/g, "'").trim();
  if (t.length > 90 || !/\b(film|video|movie|it|look|finish|all|everything|whole thing)\b/.test(t) || /\b(this (shot|clip|line|scene)|section|music|voice|photo|title)\b/.test(t)) return null;
  if (/\b(black and white|black & white|black-and-white|b&w|monochrome)\b/.test(t)) return /\b(no|not|un|out of|stop)\b/.test(t) ? "house" : "mono";
  const asks = /\b(make|give|use|want|put|try|change|go for|look like|finish)\b/.test(t);
  if (!asks) return null;
  if (/\b(house|normal|usual|standard) (look|finish)\b/.test(t)) return "house";
  if (/\b(soft glow|glowy|dreamy|gauzy|hazy)\b/.test(t)) return "glow";
  if (/\b(old print|old film|vintage|faded|film grain|grainy)\b/.test(t)) return "film";
  if (/\b(cold|colder|icy|bluer|thriller)\b/.test(t)) return "cold";
  if (/\b(vivid|vibrant|colou?rful|punchy|more colou?r)\b/.test(t)) return "vivid";
  return null;
}
export const finishSays = (f: FinishName, already = false): string => `${already ? "It has that finish already" : "Done"}: ${FINISH[f].name}. ${FINISH[f].says}${already ? "" : " It is under Rules, where you can change it back."}`;

/* IN A SCRIPT: [finish: cold], [match the clips] and [loop the film], on lines of their own. They are about the film and not a shot, so they are read and taken out before it is laid out, and what they ask for is kept as the film's rule. A script that says none of them changes none of them. */
const FINISH_CUE = /^[ \t]*\[\s*(?:the )?finish\s*:\s*([^\]\n]*)\][ \t]*$/gim, MATCH_CUE = /^[ \t]*\[\s*match (?:the |all the )?(?:clips|footage)(?: to each other)?\s*\][ \t]*$/gim, LOOP_CUE = /^[ \t]*\[\s*(?:loop(?: (?:the|this) (?:film|video)| it)?|end (?:by running |back )?(?:back )?into the start)\s*\][ \t]*$/gim, DATES_CUE = /^[ \t]*\[\s*(?:(?:show |with )?(?:the )?(?:clip|clips|upload|channel and)(?:'s|’s|s')? (?:dates?|days?)|(?:show )?(?:the )?channels? and (?:upload )?dates?)\s*\][ \t]*$/gim, ROOM_CUE = /^[ \t]*\[\s*room after (?:the |each )?lines?\s*:\s*([^\]\n]*)\][ \t]*$/gim;
export interface FilmAsks { finish?: FinishName; match?: true; /** It ends by running back into its first frame. */ loop?: true; /** Each clip's credit has its channel and the day it was put up (src/video-about.ts). */ dates?: true; /** What the running count counts (src/film-count.ts). */ count?: string; /** How much room is left after each line (src/film-pace.ts). */ room?: Room }
/** Which one a name is: its own, its short one, or what somebody would call it. */
export function finishNamed(name: string): FinishName | null {
  const n = name.toLowerCase().trim();
  return FINISHES.find((k) => k === n || FINISH[k].name.toLowerCase() === n) ?? finishAsk(`make the video ${n}`);
}
export function filmAsks(script: string): { script: string; asks: FilmAsks } | { problem: string } {
  const named = [...script.matchAll(FINISH_CUE)].map((m) => m[1].trim()), asks: FilmAsks = {};
  for (const n of named) {
    const k = finishNamed(n);
    if (!k) return { problem: `“${n.slice(0, 60)}” isn’t one of the finishes. There are six: ${FINISHES.map((f) => FINISH[f].name).join(", ")}.` };
    asks.finish = k;
  }
  if (script.search(MATCH_CUE) >= 0) asks.match = true;
  if (script.search(LOOP_CUE) >= 0) asks.loop = true;
  if (script.search(DATES_CUE) >= 0) asks.dates = true;
  for (const m of script.matchAll(COUNT_CUE)) {
    if (asks.count !== undefined) return { problem: "There is more than one [running count: …]. A video has one: leave one of them in." };
    if (m[1].trim().length > COUNT_LETTERS + 2) return { problem: `“${m[1].trim().slice(0, 60)}” is more than fits in the corner. Keep what is counted to ${COUNT_LETTERS} letters.` };
    if (!(asks.count = countLabel(m[1]))) return { problem: "[running count: …] doesn’t say what it counts, like [running count: Times his story changes]." };
  }
  for (const m of script.matchAll(ROOM_CUE)) {
    const to = m[1].trim().toLowerCase();
    if (!isRoom(to)) return { problem: `“${m[1].trim().slice(0, 60)}” isn’t how much room there can be after each line: tight, usual or loose.` };
    asks.room = to;
  }
  return { script: named.length || asks.match || asks.loop || asks.dates || asks.count !== undefined || asks.room ? script.replace(FINISH_CUE, "").replace(MATCH_CUE, "").replace(LOOP_CUE, "").replace(DATES_CUE, "").replace(COUNT_CUE, "").replace(ROOM_CUE, "") : script, asks };
}
/** What a script that has been laid out asks for. */
export const asksIn = (script: string): FilmAsks => { const r = filmAsks(script); return "problem" in r ? {} : r.asks; };
/** The same, as a script says it: only what isn't how every film starts. */
export const asksWritten = (w: { finish?: FinishName; match?: boolean; loop?: boolean; dates?: boolean; count?: string; room?: Room }): string[] => [...(w.finish && w.finish !== FINISH_DEFAULT ? [`[finish: ${FINISH[w.finish].name.toLowerCase()}]`] : []), ...(w.match ? ["[match the clips]"] : []), ...(w.loop ? ["[loop the video]"] : []), ...(w.dates ? ["[clip dates]"] : []), ...(w.count ? [`[running count: ${w.count}]`] : []), ...(w.room && w.room !== "usual" ? [`[room after lines: ${w.room}]`] : [])];
/** What a script would change of the film as it stands, in sentences. */
export const asksSay = (a: FilmAsks, now: { finish?: FinishName; match?: boolean; loop?: boolean; dates?: boolean; house?: boolean; count?: string; room?: Room }): string[] => [
  ...(a.finish && (a.finish !== (now.finish ?? FINISH_DEFAULT) || (now.house === false && a.finish !== FINISH_DEFAULT)) ? [`The finish over the whole video becomes ${FINISH[a.finish].name}.`] : []),
  ...(a.room && a.room !== (now.room ?? "usual") ? [`${ROOM_SAYS[a.room]}.`] : []),
  ...(a.match && !now.match ? ["The video’s clips are matched to each other."] : []),
  ...(a.loop && !now.loop ? ["The video ends by running back into its start."] : []),
  ...(a.count && a.count !== now.count ? [`A running count is on the screen: “${a.count}”.`] : []),
  ...(a.dates && !now.dates ? ["Each clip’s credit gives its channel and the day it was put up."] : []),
];
