/**
 * WHAT IS SAID WITHOUT TALKING: words of the narrator's on the screen while
 * somebody else has the sound (decision 120), and the picture jumping in on
 * the word that matters (decision 121).
 *
 * BOTH LAND ON A WORD, and the person says which: [on screen: He voted
 * against it. Twice. | on "never"]. Nobody gives a time (invariant 2). Where
 * the word is comes from what is already measured: the aligner's times for
 * somebody in a clip (src/clip-words.ts), the take's own for a line that is
 * recorded, and the share of the line that comes before it where neither is
 * there yet.
 *
 * They are the shot's own, as what the music does is, so they are there
 * whatever the shot shows and go when the shot goes.
 */
import { markOf, markSaid, markSays, MARKS_MOST, type Mark } from "./film-mark.ts";
import { ANY, quoteWords } from "./clip-words.ts";
import { crossSaid, type CrossKind, type Into, intoOf } from "./film-cross.ts";
import type { ReelLook } from "./film-player.ts";
import { FONT } from "./ui/tokens.ts";
import { countSaid, isCountUp, type CountUp } from "./film-count.ts";

/** A few words on the screen: from the word they are on, or from the start. */
export interface OverWords { text: string; on?: string; /** Large, and behind whoever is in the clip (src/film-cutout.ts). */ behind?: true }
import { frameOf, frameSaid, frameSays, type Frame } from "./film-frame.ts";
import { layerOf, LAYERS_A_SHOT, layerSaid, layerSays, type LayerCue } from "./film-layers.ts";
import { softOf, softSaid, softSays, type Soft } from "./film-soft.ts";
import { fadeOf, fadeSaid, fadeSays, type Fade } from "./film-fade.ts";
import { toneOf, toneSaid, toneSays, type Tone } from "./film-tone.ts";
/** Where a line of the narrator's was said: in which of their own videos, and when (src/film-lift.ts). */
export interface OverVoice { url: string; atS: number; tillS: number; /** Those times as they are, and not where its words are. */ exact?: true; /** What it is, in the person's words: "me, Aug 19". */ what?: string }
export const VOICE_LONGEST_S = 55;
/** A time as a script takes it, to a tenth: "3:18", "1:02:05.3". */
export const voiceTime = (s: number): string => { const t = Math.round(s * 100) / 100, h = Math.floor(t / 3600), m = Math.floor((t - h * 3600) / 60), r = Math.round((t - h * 3600 - m * 60) * 100) / 100; return `${h ? `${h}:${m < 10 ? "0" : ""}` : ""}${m}:${r < 10 ? "0" : ""}${r}`; };
export const voiceSaid = (v: OverVoice): string => `[voice: ${[...(v.what ? [v.what] : []), v.url, `${voiceTime(v.atS)}-${voiceTime(v.tillS)}`, ...(v.exact ? ["exact"] : [])].join(" | ")}]`;
function voiceOf(v: unknown): OverVoice | null {
  const o = v as OverVoice | null;
  return o && typeof o === "object" && Object.keys(o).every((k) => ["url", "atS", "tillS", "exact", "what"].includes(k)) && typeof o.url === "string" && /^https?:\/\/\S+$/.test(o.url) && o.url.length <= 400 && Number.isFinite(o.atS) && Number.isFinite(o.tillS) && o.atS >= 0 && o.tillS > o.atS && o.tillS - o.atS <= VOICE_LONGEST_S && (o.exact === undefined || o.exact === true) && (o.what === undefined || (typeof o.what === "string" && o.what.length <= 120)) ? { url: o.url, atS: o.atS, tillS: o.tillS, ...(o.exact ? { exact: true as const } : {}), ...(o.what ? { what: o.what } : {}) } : null;
}
export interface Over { /** The person is happy with it, and nothing but their own hand changes it (src/film-keep-shot.ts). */ keep?: true; /** The line's voice, out of a video of the person's own. */ voice?: OverVoice; words?: OverWords[]; /** The words the picture jumps in on. */ closer?: string[]; /** Rings and arrows on it (src/film-mark.ts). */ marks?: Mark[]; /** Light goes across the cut into it. */ sweep?: true; /** How the picture gets here from the shot before: a whip pan, or in through somebody's eye (src/film-cross.ts). */ cross?: CrossKind; /** And what is gone into, where that is a frame in it. */ into?: Into; /** It is in black and white, or starts so and the colour comes in (src/film-tone.ts). */ tone?: Tone; /** The picture goes to white or to black on a word (src/film-fade.ts). */ fade?: Fade; /** The picture comes into focus, or goes out of it (src/film-soft.ts). */ soft?: Soft; /** How the footage is framed from here on (src/film-frame.ts). */ frame?: Frame; /** Music that comes in, goes or changes here (src/film-layers.ts). */ layers?: LayerCue[]; /** Nothing plays under it, and the picture stays after it (src/film-pace.ts, LAND_S). */ land?: true; /** It catches as it starts (src/film-stutter.ts). */ stutter?: true; /** Whoever is in the clip is in colour and the rest is grey (src/film-cutout.ts). */ colour?: true; /** Whoever is in the clip, picked out. */ them?: Them; /** The film's running count goes up on it (src/film-count.ts). */ count?: CountUp; /** What the person wrote to themselves about the shot. It is never on the film. */ note?: string }
/** Whoever is in the clip, picked out: a line drawn round them, or lifted off the picture; from the word it is on, or from the start (src/film-cutout.ts, decision 155). */
/** And the room behind them pulled away while they stay as big as they were (decision 267). */
export interface Them { as: "outline" | "lift" | "stretch"; on?: string }
export const OVER_WORDS_MOST = 4, OVER_LETTERS = 90, CLOSER_MOST = 3, ON_LETTERS = 60, NOTE_LETTERS = 280;
export const noOver = (o: Over | null | undefined): boolean => !o?.words?.length && !o?.closer?.length && !o?.marks?.length && !o?.sweep && !o?.cross && !o?.stutter && !o?.colour && !o?.them && !o?.count && !o?.note && !o?.voice && !o?.tone && !o?.fade && !o?.soft && !o?.frame && !o?.layers?.length && !o?.land && !o?.keep;

/** One as a rule holds it, or null for anything that isn't one. Empty is a shot with none. */
export function overOf(v: unknown): Over | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>, short = (t: unknown, most: number): t is string => typeof t === "string" && t.trim().length > 0 && t.length <= most;
  if (Object.keys(o).some((k) => k !== "words" && k !== "closer" && k !== "marks" && k !== "sweep" && k !== "cross" && k !== "into" && k !== "stutter" && k !== "colour" && k !== "them" && k !== "count" && k !== "note" && k !== "voice" && k !== "tone" && k !== "fade" && k !== "soft" && k !== "frame" && k !== "layers" && k !== "land" && k !== "keep") || (o.keep !== undefined && o.keep !== true) || (o.tone !== undefined && !toneOf(o.tone, ON_LETTERS)) || (o.fade !== undefined && !fadeOf(o.fade, ON_LETTERS)) || (o.soft !== undefined && !softOf(o.soft, ON_LETTERS)) || (o.frame !== undefined && !frameOf(o.frame, ON_LETTERS)) || (o.layers !== undefined && !(Array.isArray(o.layers) && o.layers.length <= LAYERS_A_SHOT && o.layers.every((l) => layerOf(l, ON_LETTERS)))) || (o.land !== undefined && o.land !== true) || (o.voice !== undefined && !voiceOf(o.voice)) || (o.count !== undefined && !isCountUp(o.count)) || (o.note !== undefined && !short(o.note, NOTE_LETTERS)) || (o.sweep !== undefined && o.sweep !== true) || (o.cross !== undefined && o.cross !== "whip" && o.cross !== "eye" && o.cross !== "frame") || (o.cross === "frame" ? !intoOf(o.into) : o.into !== undefined) || (o.stutter !== undefined && o.stutter !== true) || (o.colour !== undefined && o.colour !== true)) return null;
  const them = o.them as Them | undefined;
  if (them !== undefined && !(them && typeof them === "object" && Object.keys(them).every((k) => k === "as" || k === "on") && (them.as === "outline" || them.as === "lift" || them.as === "stretch") && (them.on === undefined || short(them.on, ON_LETTERS)))) return null;
  if (o.words !== undefined && !(Array.isArray(o.words) && o.words.length <= OVER_WORDS_MOST && o.words.every((w) => w && typeof w === "object" && Object.keys(w).every((k) => k === "text" || k === "on" || k === "behind") && (w.behind === undefined || w.behind === true) && short(w.text, OVER_LETTERS) && (w.on === undefined || short(w.on, ON_LETTERS))))) return null;
  if (o.closer !== undefined && !(Array.isArray(o.closer) && o.closer.length <= CLOSER_MOST && o.closer.every((w) => short(w, ON_LETTERS)))) return null;
  if (o.marks !== undefined && !(Array.isArray(o.marks) && o.marks.length <= MARKS_MOST && o.marks.every(markOf))) return null;
  const words = o.words as OverWords[] | undefined, closer = o.closer as string[] | undefined, marks = (o.marks as unknown[] | undefined)?.map((m) => markOf(m)!);
  return { ...(o.keep ? { keep: true as const } : {}), ...(words?.length ? { words: words.map((w) => ({ text: w.text, ...(w.on ? { on: w.on } : {}), ...(w.behind ? { behind: true as const } : {}) })) } : {}), ...(closer?.length ? { closer: [...closer] } : {}), ...(marks?.length ? { marks } : {}), ...(o.sweep ? { sweep: true as const } : {}), ...(o.cross ? { cross: o.cross as CrossKind } : {}), ...(o.cross === "frame" ? { into: intoOf(o.into)! } : {}), ...(o.stutter ? { stutter: true as const } : {}), ...(o.tone ? { tone: toneOf(o.tone, ON_LETTERS)! } : {}), ...(o.fade ? { fade: fadeOf(o.fade, ON_LETTERS)! } : {}), ...(o.soft ? { soft: softOf(o.soft, ON_LETTERS)! } : {}), ...(o.frame ? { frame: frameOf(o.frame, ON_LETTERS)! } : {}), ...((o.layers as unknown[] | undefined)?.length ? { layers: (o.layers as unknown[]).map((l) => layerOf(l, ON_LETTERS)!) } : {}), ...(o.land ? { land: true as const } : {}), ...(o.colour ? { colour: true as const } : {}), ...(them ? { them: { as: them.as, ...(them.on ? { on: them.on } : {}) } } : {}), ...(o.count ? { count: { ...(o.count as CountUp) } } : {}), ...(o.note ? { note: o.note as string } : {}), ...(o.voice ? { voice: voiceOf(o.voice)! } : {}) };
}

/** Where in a line some of its words start, counted in the aligner's words. Null when they aren't in it. */
export function placeOf(line: string, phrase: string): number | null {
  const all = quoteWords(line), want = quoteWords(phrase).filter((w) => w !== ANY);
  if (!want.length) return null;
  for (let i = 0; i + want.length <= all.length; i++) if (want.every((w, k) => all[i + k] === w)) return i;
  return null;
}

/**
 * When those words are said, in seconds into the shot. `heard` is each
 * word's start in the shot, null where it isn't known; `sayAt` answers for a
 * share of a line that is recorded; with neither, the line is taken to be
 * said evenly over `secs`.
 */
export function whenSaid(line: string, phrase: string | undefined, secs: number, heard?: ReadonlyArray<number | null> | null, sayAt?: ((share: number) => number) | null): number | null {
  if (phrase === undefined) return 0;
  const i = placeOf(line, phrase), all = quoteWords(line);
  if (i === null) return null;
  const at = heard && heard.length === all.length ? heard[i] : null;
  if (at !== null && at !== undefined) return Math.max(0, at);
  const len = (w: string): number => (w === ANY ? 6 : w.length + 1), share = all.slice(0, i).reduce((n, w) => n + len(w), 0) / Math.max(1, all.reduce((n, w) => n + len(w), 0));
  return Math.max(0, sayAt ? sayAt(share) : share * secs);
}

/** How long somebody needs to read a few words, seeing them for the first time. */
export const readFor = (text: string): number => Math.round((0.6 + text.split(/\s+/).filter(Boolean).length * 0.28) * 10) / 10;

/** The words in lines that fit, balanced so a last word isn't left alone. */
export function overLines(text: string, most = 34): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" "), rows = Math.ceil(text.length / most), aim = Math.max(12, Math.min(most, Math.ceil(text.length / rows) + 3)), out: string[] = [];
  for (const w of words) {
    if (out.length && `${out.at(-1)} ${w}`.length <= aim) out[out.length - 1] += ` ${w}`;
    else out.push(w);
  }
  return out;
}

/**
 * The words as they are drawn, over the whole frame (960 by 540): white on a
 * plain dark plate, in the middle and low, above where a caption is, or a section's title (`up`). The
 * page and the encoder draw this same picture.
 */
export function overSvg(text: string, up = false): string {
  const esc = (t: string): string => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), lines = overLines(text), size = lines.length > 2 ? 28 : 34, step = Math.round(size * 1.28), wide = Math.min(880, Math.max(...lines.map((l) => l.length)) * size * 0.56 + 48), tall = lines.length * step + 26, bottom = up ? 392 : 478, top = bottom - tall;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540"><rect x="${((960 - wide) / 2).toFixed(1)}" y="${top}" width="${wide.toFixed(1)}" height="${tall}" rx="8" fill="#0B0B0E" fill-opacity="0.86"/>${lines.map((l, i) => `<text x="480" y="${top + 13 + step * i + Math.round(size * 0.98)}" text-anchor="middle" font-family="${esc(FONT.ui).replace(/"/g, "&quot;")}" font-size="${size}" font-weight="600" fill="#FFFFFF">${esc(l)}</text>`).join("")}</svg>`;
}

/** Each on from its word until the next comes, or the shot ends. */
export interface OnScreen { at: number; till: number; svg: string; text: string; /** Asked for behind whoever is there. Still so in a shot that is ready to play only where it can be done (src/film-cutout.ts). */ behind?: true }
export function onScreen(over: Over | undefined, dur: number, when: (phrase: string | undefined) => number | null, up = false): OnScreen[] {
  const all = (over?.words ?? []).flatMap((w) => { const at = when(w.on); return at === null ? [] : [{ text: w.text, behind: w.behind, at: Math.round(Math.min(at, Math.max(0, dur - 0.3)) * 100) / 100 }]; }).sort((a, b) => a.at - b.at);
  return all.map((w, k) => ({ at: w.at, till: Math.round((all[k + 1]?.at ?? dur) * 100) / 100, svg: overSvg(w.text, up), text: w.text, ...(w.behind ? { behind: true as const } : {}) })).filter((w) => w.till > w.at);
}

/** How much closer the picture is at each jump. */
export const CLOSER_BY = 1.18;
/** And about which height of the picture: where a head is, a quarter of the way down. */
export const CLOSER_AT = 0.25;
/** The jumps as parts of the shot, from 0 to 1, in order. */
export const jumps = (over: Over | undefined, dur: number, when: (phrase: string) => number | null): number[] =>
  (over?.closer ?? []).flatMap((w) => { const at = when(w); return at === null || at >= dur - 0.1 ? [] : [Math.round((at / dur) * 1e4) / 1e4]; }).sort((a, b) => a - b);

/** As a script says them. */
/** What a script says under a shot that is to be left as it is. */
export const KEEP_CUE = "[keep this]";
export const overSays = (o: Over | undefined): string[] => [...(o?.voice ? [voiceSaid(o.voice)] : []), ...(o?.words ?? []).map((w) => `[on screen: ${w.text}${w.on ? ` | on "${w.on}"` : ""}${w.behind ? " | behind them" : ""}]`), ...(o?.closer ?? []).map((w) => `[closer: "${w}"]`), ...(o?.marks ?? []).map(markSaid), ...(o?.sweep ? ["[light sweep]"] : []), ...(o?.cross ? [crossSaid(o.cross, o.into)] : []), ...(o?.stutter ? ["[stutter]"] : []), ...(o?.tone ? [toneSaid(o.tone)] : []), ...(o?.fade ? [fadeSaid(o.fade)] : []), ...(o?.soft ? [softSaid(o.soft)] : []), ...(o?.frame ? [frameSaid(o.frame)] : []), ...(o?.layers ?? []).map(layerSaid), ...(o?.land ? ["[let it land]"] : []), ...(o?.colour ? ["[them in colour]"] : []), ...(o?.them ? [`[${o.them.as}: ${o.them.as === "stretch" ? "the room" : "them"}${o.them.on ? ` | on "${o.them.on}"` : ""}]`] : []), ...(o?.count ? [countSaid(o.count)] : []), ...(o?.note ? [`[note: ${o.note}]`] : []), ...(o?.keep ? [KEEP_CUE] : [])];

/** Words on the screen over a shot, or where it jumps in (src/film-over.ts). */
export const OVER_SAYS = (o: Over): string => (noOver(o) ? "nothing is over it now" : [o.voice ? "its voice is from a video of yours" : "", o.words?.length ? `“${o.words.map((w) => w.text).join("”, “")}” comes up ${o.words.every((w) => w.behind) ? "behind them" : "over it"}` : "", o.closer?.length ? `it jumps in on “${o.closer.join("”, “")}”` : "", o.marks?.length ? `it has ${o.marks.map(markSays).join(" and ")}` : "", o.sweep ? "light sweeps across the cut into it" : "", o.cross === "whip" ? "the picture whips across to it from the shot before" : o.cross === "frame" ? "it is gone into through a frame in the picture before it" : o.cross ? "it is gone into through the eye of whoever is on before it" : "", o.stutter ? "it catches as it starts" : "", o.tone ? toneSays(o.tone) : "", o.fade ? fadeSays(o.fade) : "", o.soft ? softSays(o.soft) : "", o.frame ? frameSays(o.frame) : "", ...(o.layers ?? []).map(layerSays), o.land ? "it is left to land" : "", o.keep ? "it is kept as it is" : "", o.colour ? "only the person in it is in colour" : "", o.them ? (o.them.as === "outline" ? "a line is drawn round the person in it" : o.them.as === "stretch" ? "the room behind the person in it pulls away" : "the person in it is lifted off the picture") : "", o.count ? `the count goes up${o.count.by ? ` by ${o.count.by}` : ""} on it` : "", o.note ? `it has your note, “${o.note}”` : ""].filter(Boolean).join(", and "));

/** The framing a push ends on: a second line over the same stopped picture goes on from there, with its colour already gone. */
export const settled = (v: ReelLook): ReelLook["box"] => {
  const [l, t, r, b] = v.box, p = 1 / (1 + v.push), j = Math.pow(1 / CLOSER_BY, v.closer?.length ?? 0), w = (r - l) * p * j, h = (b - t) * p * j, x = (l + r - w) / 2, y = t + ((b - t) * (1 - p)) / 2 + (b - t) * p * (1 - j) * CLOSER_AT, n = (k: number): number => Math.round(k * 1e5) / 1e5;
  return [n(x), n(y), n(x + w), n(y + h)];
};
