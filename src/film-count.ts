/**
 * A COUNT THAT GOES UP THROUGH THE FILM (decision 171; the owner, 29 Dec
 * 2026: "a running count on screen through the whole film that goes up on
 * clips I choose").
 *
 * [running count: Times the story changes] anywhere in the script puts it in
 * the top corner of every shot, from nought. [count up] under a line makes it
 * go up there, on a word if one is given, or by more than one. How many it is
 * at any moment is added up from the shots before it, so a shot moved, taken
 * out or put in is counted where it now is, and nobody types a number.
 *
 * It is a still picture for each number and not something drawn for every
 * frame: over two hours that is the difference between minutes and hours.
 * A title card has the screen to itself, and the credits come after the film.
 */
import type { PlayShot } from "./film-player.ts";
import { FONT } from "./ui/tokens.ts";

/** Up by one, or by this many, from the start of the shot or on this word. */
export interface CountUp { by?: number; on?: string }
export const COUNT_LETTERS = 40, COUNT_BY_MOST = 999;
/** How long a new number is large for. */
export const COUNT_LANDS_S = 0.45;
export const COUNT_CUE = /^[ \t]*\[\s*(?:the )?running count(?:er)?\s*:\s*([^\]\n]*)\][ \t]*$/gim;

/** What is written after "count up:", or what is wrong with it. */
export function countIn(v: string | undefined, bare: (w: string) => string): CountUp | string {
  if (v === undefined) return {};
  const out: CountUp = {};
  for (const p of v.split("|").map((x) => x.trim()).filter(Boolean)) {
    const by = /^(?:by )?(\d{1,3})$/i.exec(p), on = /^on\s+(\S.*)$/i.exec(p);
    if (by && Number(by[1]) >= 1 && out.by === undefined) out.by = Number(by[1]);
    else if (on && bare(on[1]) && bare(on[1]).length <= 60 && out.on === undefined) out.on = bare(on[1]);
    else return "can only say how many it goes up by, like 2, and which word it goes up on, like on \"never\".";
  }
  if (out.by === 1) delete out.by;
  return out;
}
export const countSaid = (c: CountUp): string => { const more = [c.by ? String(c.by) : "", c.on ? `on "${c.on}"` : ""].filter(Boolean); return more.length ? `[count up: ${more.join(" | ")}]` : "[count up]"; };
/** One as a rule holds it. */
export const isCountUp = (v: unknown): v is CountUp => {
  const c = v as CountUp;
  return Boolean(v) && typeof v === "object" && !Array.isArray(v) && Object.keys(c).every((k) => k === "by" || k === "on") && (c.by === undefined || (Number.isInteger(c.by) && c.by >= 2 && c.by <= COUNT_BY_MOST)) && (c.on === undefined || (typeof c.on === "string" && c.on.trim().length > 0 && c.on.length <= 60));
};
/** What it counts, as it is kept: one short line. */
export const countLabel = (s: string): string => s.replace(/\s+/g, " ").replace(/^["“\s]+|["”\s]+$/g, "").slice(0, COUNT_LETTERS).trim();

/** The label and the number on one dark plate in the top right corner, over the whole frame (960 by 540). `lands` is the number as it arrives: larger, on a white plate of its own. */
export function countSvg(label: string, n: number, lands = false): string {
  const esc = (t: string): string => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"), font = esc(FONT.ui).replace(/"/g, "&quot;"), num = String(n);
  const nw = Math.max(34, num.length * 17 + 18), lw = label ? label.length * 9.4 + 26 : 0, right = 932, top = 26, h = 40, grow = lands ? 5 : 0, x = right - nw;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540"><rect x="${(x - lw).toFixed(1)}" y="${top}" width="${(nw + lw).toFixed(1)}" height="${h}" rx="7" fill="#0B0B0E" fill-opacity="0.82"/>${label ? `<text x="${(x - 10).toFixed(1)}" y="${top + 26}" text-anchor="end" font-family="${font}" font-size="17" font-weight="500" fill="#FFFFFF" fill-opacity="0.82">${esc(label)}</text>` : ""}${lands ? `<rect x="${(x - grow).toFixed(1)}" y="${top - grow}" width="${nw + grow * 2}" height="${h + grow * 2}" rx="8" fill="#FFFFFF"/>` : ""}<text x="${(x + nw / 2).toFixed(1)}" y="${top + (lands ? 30.5 : 29)}" text-anchor="middle" font-family="${font}" font-size="${lands ? 31 : 26}" font-weight="700" fill="${lands ? "#0B0B0E" : "#FFFFFF"}">${num}</text></svg>`;
}

/** What a shot has of it: which number, from when to when, and the picture of it. */
export interface CountOn { at: number; till: number; n: number; svg: string }
/** The count on every shot of the film, added up from the ones it goes up on. Without one, those are only shots. */
export function withCount<S extends PlayShot>(shots: S[], label: string | undefined): S[] {
  if (!label) return shots.some((s) => s.up) ? shots.map(({ up: _u, ...s }) => s as S) : shots;
  let n = 0;
  const r = (x: number): number => Math.round(x * 100) / 100;
  return shots.map(({ up: u, ...rest }) => {
    const s = rest as S, was = n, on: CountOn[] = [];
    if (u) n += u.by;
    if (!s.section || (s.look === "drawing" && s.drawing?.design === "title")) return s;
    const say = (at: number, till: number, k: number, lands = false): void => { if (till - at > 0.01) on.push({ at: r(at), till: r(till), n: k, svg: countSvg(label, k, lands) }); };
    /* Always for long enough to be seen landing, however late in the shot its word is. */
    const at = u ? Math.max(0, Math.min(u.at, s.dur - COUNT_LANDS_S)) : 0;
    if (!u) say(0, s.dur, n);
    else { say(0, at, was); say(at, Math.min(s.dur, at + COUNT_LANDS_S), n, true); say(at + COUNT_LANDS_S, s.dur, n); }
    return { ...s, count: on };
  });
}
