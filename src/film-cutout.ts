/**
 * THE PEOPLE IN A CLIP, CUT OUT OF IT (decision 149; the fifth of the
 * improvements the owner agreed to, 28 Dec 2026): words that stand behind
 * them, large, the way a title does in a film; and them in colour while
 * everything round them goes grey.
 *
 * WHERE THEY ARE comes from the render machine (container/cutout.py), which
 * makes one small video of the stretch: the picture in its top half, and how
 * much of each pixel is a person in its bottom half. The page draws from it and
 * the encoder does, so what is seen is what is rendered. Our own machine, with
 * no model paid for, so nobody is charged.
 *
 * KEPT BY FILE AND STRETCH, and by nothing else, so a clip moved to another
 * shot, or a script put in again, has nothing to make twice.
 *
 * UNTIL IT IS MADE, or where nobody is found, the words are over the picture
 * as any others are, and its colour is as it was. Nothing is ever missing for
 * it. Words go behind only where they can still be read: a place where a
 * person hides part of them and not half.
 */
import type { FilmClip } from "./film-clips.ts";
import type { Over, Them } from "./film-over.ts";
import type { SectionRule } from "./film-plan.ts";
import { FONT } from "./ui/tokens.ts";

/** One as it is kept: the stretch of its file, and where the video of it is; no video is nobody found. */
export interface KeptCutout { from: number; till: number; made: { key: string; w: number; h: number; /** How much of each square of the picture is people, a digit a square, by rows from the top. */ grid: string; /** The line to pull the room along, and how much of them would be seen twice with the room pulled away. Not known of one made before that was. */ mid?: number; twice?: number } | null }
/** One to make: the file, and the stretch of it. */
export interface CutoutAsked { key: string; from: number; len: number }
/** What a shot has of it: the video, how far into the clip's file it starts, and whether only they are in colour. */
export interface ShotCutout { src: string; from: number; w: number; h: number; colour?: true; /** And picked out of the picture: how, and when it comes. */ them?: { as: Them["as"]; at: number; /** For the room pulling away: the line it is pulled along, and how long it takes. */ x?: number; comes?: number } }

/**
 * SOMEBODY PICKED OUT OF THE PICTURE (decision 155). The owner, of the ring
 * and the arrow: "if we could get even more advanced than that… really push
 * it to the next level".
 *
 * A LINE DRAWN ROUND THEM, a little way out and smoother than they are, going
 * up both sides of them to meet at the top, and the rest of the picture taken
 * down behind it. Or LIFTED: they come forward a little with a shadow under
 * them, and the rest goes dark and soft. Both from the same cut-out video as
 * the words behind them, so either moves as they do.
 *
 * The page draws it on the graphics card and the encoder with its own
 * filters, by these numbers. Lengths are parts of the picture's width.
 */
export const PICKED = {
  /** How long either takes to come. */
  comes: 0.7,
  outline: { /** How far the edge is softened to find the line, */ soft: 0.0125, /** where in that it is drawn, from 0 to 1, */ level: 0.17, /** and half as wide as this. */ half: 0.055, dim: 0.62 },
  lift: { /** How much of a pixel has to be them for it to come with them: less, and the old background comes too, as a bright rim. */ edge: 0.5, by: 0.07, dim: 0.46, soft: 0.009, colour: 0.4, shadow: 0.55, shadowSoft: 0.014, down: 0.007 },
  /**
   * THE ROOM PULLED AWAY BEHIND THEM (decision 267). Both start this much closer,
   * and the room goes back to where it was while they don't. So nothing has to
   * be made up for behind them: where they were in the room is always inside
   * where they are now. It takes the rest of the shot.
   */
  stretch: { edge: 0.5, close: 1.34, least: 1.5 },
} as const;
/** How far it has come, quick and then slowing. */
export const picked = (since: number): number => { const u = Math.max(0, Math.min(1, since / PICKED.comes)); return 1 - (1 - u) * (1 - u) * (1 - u); };

/** The most of somebody that may be seen twice: the parts of them in the room that they, brought closer, aren't in front of (container/cutout.py, `pulled`). Nearly nothing for somebody facing the camera, and a second head for somebody leaning out of their chair. */
export const TWICE_MOST = 0.015;
/** How far the room has gone, from 0 to 1: it starts and stops softly. */
export const goneBack = (since: number, comes: number): number => { const u = Math.max(0, Math.min(1, since / comes)); return u * u * (3 - 2 * u); };
/** Why it isn't as it was asked for: still being made; nobody found; more of the clip than is made in one go; not one clip filling the screen; nowhere behind them the words could be read; or, for the room pulling away, somebody who would be seen twice. */
export type CutoutWhy = "waiting" | "none" | "long" | "one" | "room" | "twice";

export const GRID_COLS = 32, GRID_ROWS = 18;
/** Seconds made either side of what is used, so a small change has nothing to make again; and the most in one go. */
export const CUTOUT_BEFORE_S = 0.5, CUTOUT_AFTER_S = 1, CUTOUT_MOST_S = 30;
/** Less of the picture than this is nobody. */
export const CUTOUT_LEAST = 0.012;

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** Whether anything in a film asks for one. Most films don't, and nothing is read for them. */
export const cutsOut = (rules: ReadonlyArray<Pick<SectionRule, "on" | "own">>): boolean => rules.some((r) => r.on && wantsCutout(r.own?.over));
export const wantsCutout = (o: Over | undefined): boolean => Boolean(o?.colour || o?.them || o?.words?.some((w) => w.behind));

/** The film's clips, each with what has been cut out of its file. */
export async function withCutouts(db: D1Database, projectId: string, clips: FilmClip[]): Promise<FilmClip[]> {
  const by = new Map<string, KeptCutout[]>(), { results } = await db.prepare("SELECT r2_key, from_s, till_s, out_key, w, h, grid, mid, twice FROM film_cutouts WHERE project_id = ?").bind(projectId).all<{ r2_key: string; from_s: number; till_s: number; out_key: string | null; w: number | null; h: number | null; grid: string | null; mid: number | null; twice: number | null }>();
  for (const r of results ?? []) by.set(r.r2_key, [...(by.get(r.r2_key) ?? []), { from: r.from_s, till: r.till_s, made: r.out_key && r.w && r.h && r.grid?.length === GRID_COLS * GRID_ROWS ? { key: r.out_key, w: r.w, h: r.h, grid: r.grid, ...(r.mid !== null && r.twice !== null ? { mid: r.mid, twice: r.twice } : {}) } : null }]);
  return clips.map((c) => (by.has(c.key) ? { ...c, cutouts: by.get(c.key)! } : c));
}

/** What is known of a stretch: made; nobody in it; too long to make; or not made yet, with what to ask. */
export function cutoutFor(kept: readonly KeptCutout[] | undefined, key: string, from: number, len: number, /** For the room pulled away, one that says whether it can be. */ pull = false): { made: NonNullable<KeptCutout["made"]>; from: number } | "none" | "long" | { ask: CutoutAsked } {
  if (len > CUTOUT_MOST_S - CUTOUT_BEFORE_S - CUTOUT_AFTER_S) return "long";
  const k = kept?.find((x) => x.from <= from + 0.01 && x.till >= from + len - 0.05 && !(pull && x.made && x.made.twice === undefined));
  if (k) return k.made ? { made: k.made, from: k.from } : "none";
  const a = r3(Math.max(0, from - CUTOUT_BEFORE_S));
  return { ask: { key, from: a, len: r3(from + len + CUTOUT_AFTER_S - a) } };
}

/** How wide each letter from a space to a tilde is in the film's bold face, in hundredths of its size: read out of the font, so which letters somebody is in front of is known and not guessed. */
const WIDTHS = "19 31 48 73 65 79 77 27 46 46 44 55 28 49 28 44 68 38 56 58 62 58 62 58 61 62 28 28 55 55 55 59 87 74 65 75 76 63 59 76 72 25 41 72 59 89 72 80 67 82 67 65 67 70 74 109 72 71 64 46 44 46 55 49 35 57 63 56 63 57 38 63 62 27 27 57 27 95 62 60 63 63 40 50 42 61 54 82 60 54 52 46 23 46 55".split(" ").map(Number), TRACK = -0.02;
export const wide = (t: string): number => [...t].reduce((n, c) => n + (c === " " ? 0.1 : 0) + (WIDTHS[c.charCodeAt(0) - 32] ?? (/[’‘]/.test(c) ? 27 : 58)) / 100 + TRACK, 0), SPACE = wide(" ");
/** The words in so many rows, as even as they go. */
function rows(text: string, n: number): string[] | null {
  const w = text.replace(/\s+/g, " ").trim().split(" ");
  if (w.length < n) return null;
  let best: string[] | null = null, least = Infinity;
  const go = (at: number, left: number, had: string[]): void => {
    if (left === 1) { const all = [...had, w.slice(at).join(" ")], most = Math.max(...all.map(wide)); if (most < least) { least = most; best = all; } return; }
    for (let k = at + 1; k <= w.length - left + 1; k++) go(k, left - 1, [...had, w.slice(at, k).join(" ")]);
  };
  go(0, n, []);
  return best;
}
/** How much of a part of the screen has somebody in front of it, from 0 to 1. `part` is the part of the file that fills the screen. */
export function hidden(grid: string, part: readonly number[], x0: number, y0: number, x1: number, y1: number): number {
  let sum = 0, n = 0;
  for (let i = 0; i < 24; i++) for (let j = 0; j < 8; j++) {
    const x = part[0] + (x0 + ((i + 0.5) / 24) * (x1 - x0)) * (part[2] - part[0]), y = part[1] + (y0 + ((j + 0.5) / 8) * (y1 - y0)) * (part[3] - part[1]);
    const c = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x * GRID_COLS))), r = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y * GRID_ROWS)));
    sum += Number(grid[r * GRID_COLS + c]) / 9; n++;
  }
  return sum / n;
}
/** The most letters that go behind somebody: more than a few words are too small to be a title. */
export const BEHIND_LETTERS = 40;
/** The most of any one word that can be hidden and it still be read; the most of the letter it starts with, which is what it is known by; and about how much of it all looks right. */
export const HIDDEN_MOST = 0.36, FIRST_MOST = 0.45, HIDDEN_BEST = 0.13;
const W = 960, H = 540, SIDE = 48, SIZE_MOST = 190, SIZE_LEAST = 54, LEAD = 0.98;

export interface Behind { size: number; words: Array<{ t: string; x: number; y: number }> }
/**
 * Where words go behind somebody, and how large. As large as they go, at the
 * height and the side where no one word is so hidden that it can't be read:
 * with the sound off, a title with its middle missing says nothing. A row of
 * them by itself can open at a gap for the person to stand in. Null when there
 * is no such place.
 */
export function behindAt(text: string, grid: string, part: readonly number[], up = false): Behind | null {
  let best: Behind | null = null, least = Infinity;
  for (let n = 1; n <= 3; n++) {
    const lines = rows(text, n);
    if (!lines) break;
    const words = lines.map((l) => l.split(" ")), room = W - SIDE * 2, fits = Math.min(SIZE_MOST, room / Math.max(...lines.map(wide)), (H * 0.62) / (n * LEAD));
    for (const by of [1, 0.85, 0.7, 0.55]) {
      const size = Math.floor(fits * by);
      if (size < SIZE_LEAST) continue;
      const spare = room - Math.max(...lines.map(wide)) * size, tall = n * size * LEAD;
      /* Together: at the left, the middle or the right. Or, on one row, with the room there is put into one of its gaps. */
      const ways: Array<{ gap: number; more: number; from: (len: number) => number }> = [
        { gap: -1, more: 0, from: (len) => (W - len) / 2 },
        ...(spare > 40 ? [{ gap: -1, more: 0, from: () => SIDE }, { gap: -1, more: 0, from: (len: number) => W - SIDE - len }] : []),
        ...(n === 1 && spare > 40 ? words[0].slice(1).flatMap((_, k) => [0.5, 1].map((s) => ({ gap: k + 1, more: Math.min(spare, 420) * s, from: (len: number) => (W - len) / 2 }))) : []),
      ];
      for (const way of ways) {
        const laid = words.flatMap((l, row) => { let x = way.from(wide(lines[row]) * size + way.more); return l.map((t, k) => { if (k === way.gap) x += way.more; const at = { t, x, row, w: wide(t) * size }; x += at.w + SPACE * size; return at; }); });
        for (let top = 36; top + tall <= H - (up ? 120 : 36); top += 12) {
          let all = 0, worst = 0, len = 0, dim = 0;
          for (const w of laid) { const y = top + w.row * size * LEAD, h = hidden(grid, part, w.x / W, (y + size * 0.12) / H, (w.x + w.w) / W, (y + size * 0.82) / H); all += h * w.w; len += w.w; dim = Math.max(dim, ...[w.x, w.x + w.w].flatMap((x) => [y + size * 0.1, y + size * 0.8].map((v) => Math.hypot(x / W - 0.5, v / H - 0.5) / 0.75 - 0.6))); worst = Math.max(worst, h, hidden(grid, part, w.x / W, (y + size * 0.12) / H, (w.x + wide(w.t[0]) * size) / W, (y + size * 0.82) / H) > FIRST_MOST ? 1 : 0); }
          all /= len;
          if (worst > HIDDEN_MOST) continue;
          /* Large before small, high before low, and somebody in front of some of it before nobody: over a shoulder reads as standing behind them, over a lap as a mistake. And out of the corners, which the film's finish takes down (src/house.ts). */
          const cost = Math.abs(all - HIDDEN_BEST) * 2.4 + worst * 0.6 + (1 - size / SIZE_MOST) * 0.8 + (top / H) * 0.25 + dim * 1.2 + (way.more / W) * 0.35 + (way.gap < 0 && way !== ways[0] ? 0.06 : 0);
          if (cost < least) { least = cost; best = { size, words: laid.map((w) => ({ t: w.t, x: Math.round(w.x), y: Math.round(top + size * (0.8 + w.row * LEAD)) })) }; }
        }
      }
    }
  }
  return best;
}
/** The words as they are drawn behind somebody: over the whole frame, with what is behind them taken down a little so they and the person both stand off it. */
export function behindSvg(at: Behind): string {
  const esc = (t: string): string => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect x="0" y="0" width="${W}" height="${H}" fill="#0B0B0E" fill-opacity="0.42"/>${at.words.map((w) => `<text x="${w.x}" y="${w.y}" font-family="${FONT.ui}" font-size="${at.size}" font-weight="700" letter-spacing="${(at.size * TRACK).toFixed(2)}" fill="#FFFFFF">${esc(w.t)}</text>`).join("")}</svg>`;
}
