/**
 * MONTAGE ON A BEAT — the canvas's second way to tell a shot
 * (design/canvas/Home.dc.html, DEVICES and `beatDraw`): "Many short cuts —
 * one to two seconds each — on a rhythm."
 *
 * A SHOT THAT HOLDS A RUN OF PICTURES. Doc 22 left the ways that cut
 * between pictures waiting "on a shot holding a sequence", and a shot
 * already holds one: every still put on it is a row, kept in the order it
 * came (src/film-clips.ts). Held, the shot shows the newest. Told as a
 * montage it cuts through all of them, oldest first, each on screen for an
 * equal share of the shot. That equal share is the beat; nothing listens to
 * the music for one, which is the canvas's "Cut to music" and not this.
 *
 * WHERE THE PICTURES COME FROM. The canvas says "sources found by Scout".
 * What a montage cuts through is every file on the shot: the person's own
 * photos and videos, pictures and clips from a stock library
 * (src/stock-nasa.ts), and, for the owner, clips their own computer fetched
 * for Scout's finds (src/home-fetch.ts). Videos since 18 Dec: a video cut
 * plays from where it comes in, under the marks, which leave its frame clear
 * (`cut.video`). Each cut keeps its own credit, shown while it is on screen
 * and in the roll.
 *
 * TWO OF THE CANVAS'S OTHER WAYS ARE A MONTAGE WITH SOMETHING ADDED, and it
 * draws them so (`beat.glitch`, `beat.count`):
 *
 *   - Glitch: "each cut arrives torn — a signal breaking up — then
 *     settles". For the first 0.28 seconds of a cut, seven bars in the
 *     canvas's red and blue across the frame, and the picture shaken
 *     sideways.
 *   - Countdown: "numbers counting down across the cuts, to a hit on
 *     zero". One number a cut, big, bottom right, the last cut on zero.
 *
 *   - Telemetry beeps: "a beep on every cut, so the rhythm is heard as well
 *     as seen" (`beat.beeps`, since 18 Dec). Drawn as the canvas draws it,
 *     a dot top right that is lit red for the first 0.18 seconds of each
 *     cut; heard as a short 1 kHz tone at each cut's start, in the page's
 *     player and in the file (`montageCuts` says when).
 *
 * ONE FUNCTION DRAWS IT EVERYWHERE, as the speed ramp's does
 * (src/film-ramp.ts): `montageMarks` answers the frame's middle for a
 * moment, as SVG text, with the picture that is on. The player draws with
 * it; its source is what the encoder is sent. It names nothing outside
 * itself.
 */

import { FONT } from "./ui/tokens.ts";

/** The fewest stills a montage is made of, and the most it cuts through: the newest eight on the shot. */
export const MONTAGE_LEAST = 2;
export const MONTAGE_MOST = 8;
/** The least a cut is given when a montage is taken: under this a picture is on screen too briefly to be seen, and the shot is made long enough by the rule that makes it one. */
export const CUT_LEAST_S = 1.5;
/** How long a cut arrives torn, when the montage is a glitch: the canvas's 0.28 seconds. */
export const TORN_S = 0.28;

/** What a montage rule says beyond being one: whether each cut arrives torn, and whether it counts down. */
export interface Montage {
  glitch?: true;
  count?: true;
  /** Its cuts fall on the bars of the film's music (src/film-tempo.ts), and not on equal shares of the shot. The canvas's "Cut to music". */
  music?: true;
  /** A beep on every cut. The canvas's "Telemetry beeps". */
  beeps?: true;
}

/** How long the beep's dot is lit, and the beep heard, at each cut: the canvas's 0.18 seconds, and a tone short enough to stay a beep. */
export const BEEP_LIT_S = 0.18;
export const BEEP_S = 0.09;
/** The beep's pitch and how loud it is against the film's sound (0 to 1). */
export const BEEP_HZ = 1000;
export const BEEP_LEVEL = 0.22;

/** A montage as a stored rule may hold it: nothing, or either flag set true and nothing else. */
export function montageOf(v: unknown): Montage | null {
  if (v === undefined) return {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (Object.keys(o).some((k) => k !== "glitch" && k !== "count" && k !== "music" && k !== "beeps") || Object.values(o).some((x) => x !== true)) return null;
  return { ...(o.glitch ? { glitch: true as const } : {}), ...(o.count ? { count: true as const } : {}), ...(o.music ? { music: true as const } : {}), ...(o.beeps ? { beeps: true as const } : {}) };
}

/** A montage's inks and face, the same in the player and the file: the frame's white and dark, and the two colours a torn cut is torn in (the canvas's). */
export const MONTAGE_LOOK = { ink: "#ECECF1", shade: "rgba(0,0,0,0.6)", back: "#0E0E11", tornA: "rgba(239,91,79,0.35)", tornB: "rgba(111,140,255,0.35)", beepOn: "#EF5B4F", beepOff: "rgba(236,236,241,0.2)", font: FONT.ui } as const;

/** What the marks are drawn from: the shot's length, its pictures in order (each where it is read from, and its credit line when it is shown one), the two flags, and the inks. */
export interface MontageShot extends Omit<Montage, "music"> {
  dur: number;
  /**
   * When each cut begins, in seconds into the shot, the first at 0: there
   * when the montage cuts on the music's bars, one for each picture that
   * gets on screen. Absent, each picture has an equal share of the shot.
   */
  edges?: number[];
  /**
   * Each cut's picture, and its credit. A cut that is a video (since 18 Dec)
   * says so with `video`: its picture is played under the marks, from
   * `from` seconds into its file, by the page's player or by the encoder,
   * and the marks leave that cut's frame clear for it.
   */
  cuts: Array<{ image: string; credit: string | null; video?: true; from?: number; /** Where in its file it stops and holds, for a shot of an old film (src/film-reels.ts). */ till?: number }>;
  ink: string;
  /** The dark behind the number and under the credit, so both read over a bright picture. */
  shade: string;
  back: string;
  tornA: string;
  tornB: string;
  beepOn: string;
  beepOff: string;
  font: string;
}

/** When each cut of a montage begins, in seconds into the shot: its edges when it cuts on the music, else an equal share each. What the beeps are timed by. */
export function montageCuts(dur: number, n: number, edges?: readonly number[] | null): number[] {
  if (edges && edges.length) return edges.slice(0, Math.max(1, n));
  const each = Math.max(0.01, Number(dur) || 0.01) / Math.max(1, n);
  return Array.from({ length: Math.max(1, n) }, (_, i) => Math.round(i * each * 1000) / 1000);
}

/** Which cut is on, `lt` seconds into a shot `d` long that cuts through `n` pictures, and how far into it: an equal share each, the last one holding to the end. */
export function montageAt(lt: number, d: number, n: number): { i: number; local: number; each: number } {
  const each = Math.max(0.01, d) / Math.max(1, n);
  const i = Math.max(0, Math.min(Math.max(1, n) - 1, Math.floor(Math.max(0, lt) / each)));
  return { i, local: Math.max(0, lt) - i * each, each };
}

/**
 * THE FRAME'S MIDDLE AT A MOMENT: the picture that is on, filling the frame;
 * the tear over it when the cut has just arrived and the montage is a
 * glitch; the number when it counts down; and the picture's credit. SVG
 * text in the frame's units (960 × 540). Self-contained: its source is what
 * the encoder is sent.
 */
export function montageMarks(m: MontageShot, lt: number): string {
  const W = 960, H = 540;
  const esc = (t: string) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const hash = (k: number) => {
    const x = Math.sin(k * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const cuts = Array.isArray(m.cuts) ? m.cuts : [];
  const n = Math.max(1, cuts.length), each = Math.max(0.01, Number(m.dur) || 0.01) / n;
  /* Cut on the music: the cut that has begun most lately. Otherwise an equal share each. */
  const edges = Array.isArray(m.edges) && m.edges.length ? m.edges : null;
  let i = 0;
  if (edges) for (let k = 0; k < edges.length && k < n; k++) if (Math.max(0, lt) >= edges[k]) i = k;
  if (!edges) i = Math.max(0, Math.min(n - 1, Math.floor(Math.max(0, lt) / each)));
  const local = Math.max(0, lt) - (edges ? edges[i] : i * each);
  const cut = cuts[i];
  const torn = Boolean(m.glitch) && local < 0.28;
  const parts: string[] = [];
  /* A cut that is a video is played under the marks: nothing is drawn behind them on it. */
  const footage = Boolean(cut && cut.video);
  if (!footage) parts.push('<rect width="' + W + '" height="' + H + '" fill="' + m.back + '"/>');
  if (cut && cut.image && !footage) {
    const dx = torn ? (hash(i + Math.floor(lt * 40)) - 0.5) * 30 : 0;
    parts.push('<image href="' + esc(cut.image) + '" x="' + dx.toFixed(1) + '" y="0" width="' + W + '" height="' + H + '" preserveAspectRatio="xMidYMid slice"/>');
  }
  if (torn) {
    for (let k = 0; k < 7; k++) {
      const h = hash(i * 17 + k + Math.floor(lt * 30));
      parts.push('<rect x="' + ((h - 0.5) * 120).toFixed(1) + '" y="' + (h * 520).toFixed(1) + '" width="' + W + '" height="' + (10 + h * 34).toFixed(1) + '" fill="' + (k % 2 ? m.tornA : m.tornB) + '"/>');
    }
  }
  /* The number and the credit have to be read over any picture, a white wall as much as the night sky: the number has dark copies of itself just behind it on every side, and the credit sits on a dark plate, as a label does. The first montage rendered for real lost both on a white house. */
  if (m.count) {
    const num = '<text text-anchor="end" font-family="' + esc(m.font) + '" font-size="150" font-weight="700" ';
    for (const o of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) parts.push(num + 'x="' + (880 + o[0]) + '" y="' + (500 + o[1]) + '" fill="' + m.shade + '">' + (n - 1 - i) + "</text>");
    parts.push(num + 'x="880" y="500" fill="' + m.ink + '" opacity="0.92">' + (n - 1 - i) + "</text>");
  }
  /* The telemetry dot, lit as each cut lands (the canvas's, top right). */
  if (m.beeps) parts.push('<circle cx="900" cy="64" r="7" fill="' + (local < 0.18 ? m.beepOn : m.beepOff) + '"/>');
  if (cut && cut.credit) {
    parts.push('<rect x="24" y="' + (H - 52) + '" width="' + (Math.round(String(cut.credit).length * 8.6) + 24) + '" height="32" rx="6" fill="' + m.shade + '"/>');
    parts.push('<text x="36" y="' + (H - 30) + '" font-family="' + esc(m.font) + '" font-size="16" fill="' + m.ink + '">' + esc(cut.credit) + "</text>");
  }
  return parts.join("");
}

/** What the page says. */
export const MONTAGE_GLITCH = "Each cut arrives torn, then settles";
export const MONTAGE_COUNT = "Count down across the cuts, to zero on the last";
export const MONTAGE_MUSIC = "Cut on the bars of the film’s music";
export const MONTAGE_BEEPS = "A beep on every cut, so the rhythm is heard as well as seen";
/** The least of a shot that passes before its first cut on the music: a bar line sooner than this would flash the first picture by. */
export const LEAD_LEAST_S = 0.6;

/**
 * When each cut of a montage on the music begins: the first picture from
 * the shot's start, then one at each bar line (`bars`, seconds into the
 * shot) that falls at least `LEAD_LEAST_S` in, for as many pictures as
 * there are. Fewer bar lines than pictures means fewer cuts: the pictures
 * that don't get a bar don't get on.
 */
export function musicEdges(bars: readonly number[], pictures: number): number[] {
  return [0, ...bars.filter((t) => t >= LEAD_LEAST_S)].slice(0, Math.max(1, pictures));
}
/** What the strip of a shot's files says. "Pictures" until a video is among them, then what they are. */
export const stillsSay = (n: number, montage: boolean, videos = 0): string => {
  const what = videos ? (videos === n ? "clips" : "pictures and clips") : "pictures";
  return montage ? `${n} ${what} on this shot, cut through in this order.` : `${n} ${what} on this shot. Held, it shows the newest. Told as a montage, it cuts through them in this order.`;
};
