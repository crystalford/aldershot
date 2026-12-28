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
import { ulid } from "./id.ts";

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
  house: { name: "House", says: "Clean and a little cool. What every film has unless you choose another.", tone: { gain: 1, contrast: 1.06, colour: 0.9 }, shadows: { u: 4, v: -1, below: 2.2 }, glow: 0, grain: 5, edges: 0.55, light: 0.16 },
  glow: { name: "Soft glow", says: "Light spreads out of the bright parts, as through a soft filter, and the blacks lift a little.", tone: { gain: 1.03, contrast: 0.97, colour: 0.94 }, shadows: { u: 5, v: 0, below: 2.2 }, glow: 0.38, grain: 4, edges: 0.5, light: 0.2 },
  film: { name: "Old print", says: "Faded colour, dark corners and a heavy moving grain, like a print that has been shown a lot.", tone: { gain: 1.04, contrast: 0.92, colour: 0.62 }, shadows: { u: 2, v: -4, below: 2 }, glow: 0.14, grain: 16, edges: 0.72, light: 0.06 },
  mono: { name: "Black and white", says: "No colour, strong contrast and a fine grain. It makes footage from anywhere look like one film.", tone: { gain: 1, contrast: 1.16, colour: 0 }, shadows: { u: 0, v: 0, below: 2 }, glow: 0.08, grain: 10, edges: 0.6, light: 0.05 },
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

/** A small picture with a sky, a light, some greens, a red and a dark to it: what each finish is shown on. */
export const FINISH_SCENE = `<svg viewBox="0 0 160 90" preserveAspectRatio="none" style="display:block;width:100%;height:100%" aria-hidden="true"><defs><linearGradient id="fs" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3E6FA8"/><stop offset="0.62" stop-color="#B9CBDD"/><stop offset="1" stop-color="#D7DDE2"/></linearGradient></defs><rect width="160" height="90" fill="url(#fs)"/><circle cx="118" cy="26" r="9" fill="#FFFFFF"/><path d="M0 62 L38 40 L70 60 L104 36 L160 66 V90 H0 Z" fill="#3F5B4A"/><path d="M0 74 L60 62 L160 78 V90 H0 Z" fill="#24352C"/><rect x="64" y="50" width="16" height="17" fill="#A8403A"/><path d="M61 51 L72 42 L83 51 Z" fill="#5B2A2A"/></svg>`;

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

/* IN A SCRIPT: [finish: cold] and [match the clips], on lines of their own. They are about the film and not a shot, so they are read and taken out before it is laid out, and what they ask for is kept as the film's rule. A script that says neither changes neither. */
const FINISH_CUE = /^[ \t]*\[\s*(?:the )?finish\s*:\s*([^\]\n]*)\][ \t]*$/gim, MATCH_CUE = /^[ \t]*\[\s*match (?:the |all the )?(?:clips|footage)(?: to each other)?\s*\][ \t]*$/gim;
export interface FilmAsks { finish?: FinishName; match?: true }
/** Which one a name is: its own, its short one, or what somebody would call it. */
export function finishNamed(name: string): FinishName | null {
  const n = name.toLowerCase().trim();
  return FINISHES.find((k) => k === n || FINISH[k].name.toLowerCase() === n) ?? finishAsk(`make the film ${n}`);
}
export function filmAsks(script: string): { script: string; asks: FilmAsks } | { problem: string } {
  const named = [...script.matchAll(FINISH_CUE)].map((m) => m[1].trim()), asks: FilmAsks = {};
  for (const n of named) {
    const k = finishNamed(n);
    if (!k) return { problem: `“${n.slice(0, 60)}” isn’t one of the finishes. There are six: ${FINISHES.map((f) => FINISH[f].name).join(", ")}.` };
    asks.finish = k;
  }
  if (script.search(MATCH_CUE) >= 0) asks.match = true;
  return { script: named.length || asks.match ? script.replace(FINISH_CUE, "").replace(MATCH_CUE, "") : script, asks };
}
/** What a script that has been laid out asks for. */
export const asksIn = (script: string): FilmAsks => { const r = filmAsks(script); return "problem" in r ? {} : r.asks; };
/** The same, as a script says it: only what isn't how every film starts. */
export const asksWritten = (w: { finish?: FinishName; match?: boolean }): string[] => [...(w.finish && w.finish !== FINISH_DEFAULT ? [`[finish: ${FINISH[w.finish].name.toLowerCase()}]`] : []), ...(w.match ? ["[match the clips]"] : [])];
/** What a script would change of the film as it stands, in sentences. */
export const asksSay = (a: FilmAsks, now: { finish?: FinishName; match?: boolean; house?: boolean }): string[] => [
  ...(a.finish && (a.finish !== (now.finish ?? FINISH_DEFAULT) || (now.house === false && a.finish !== FINISH_DEFAULT)) ? [`The finish over the whole film becomes ${FINISH[a.finish].name}.`] : []),
  ...(a.match && !now.match ? ["The film’s clips are matched to each other."] : []),
];
