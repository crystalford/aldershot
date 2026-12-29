/**
 * THE BEST FACE (decision 161): of all the moments in a clip, the one where
 * they are looking at you with their eyes open.
 *
 * The owner, 29 Dec 2026, of a time-lapse of one man over fifteen years cut
 * from the times a chat had guessed at: some months land on a blink. A clip
 * that is on for an eighth of a second is one frame's worth of somebody, and
 * nobody can say to the frame when a stranger's eyes are open from a list of
 * minutes and seconds. The machine can: it reads every face for Face Lock.
 *
 * WHAT IS MEASURED comes from container/facemap.py, fifteen times a second:
 * how open the eyes are, how the head is turned and tipped, where they look,
 * the mouth, how sharp it is. WHAT IS CHOSEN is here, with no model: every
 * place the clip could start is given what is wrong with it, and the least
 * wrong is used. Eyes are judged against that person's own eyes at their
 * widest in the same clip, since some people's are narrow and some light is
 * bad, and never against a number.
 *
 * It stays in the shot the script's time is in: past a cut is another
 * picture. And it only chooses which part of what is there plays. Nothing
 * about anybody's face is changed.
 */

import { BEST_MOST } from "./film-plan.ts";

/** What the machine said at each reading, null where it wasn't sure. Angles in degrees; the rest are parts of the eye, the face, or its own scale. */
export interface FaceSaid { yaw: Array<number | null>; lids: Array<number | null>; pitch: Array<number | null>; look: Array<number | null>; mouth: Array<number | null>; sharp: Array<number | null>; /** How far apart the readings of it were: a hand in front of a face pulls them apart. */ off: Array<number | null> }
/** A moment it could start: seconds into the file, and how open the eyes are there at their least, beside their widest: 1 is wide open. */
export interface BestMoment { s: number; open: number }

/** Two choices nearer than this are the same moment. */
const APART_S = 0.6;
/** Turned or tipped by less than this is looking at you. */
const FACING = 6;
/** Eyes less open than this, beside their widest, are blinking or on their way to it. */
export const SHUT = 0.7;

/** Less crisp than this, beside the crispest in the clip, is out of focus or moving. */
export const BLURRED = 0.6;

const KEYS = ["yaw", "lids", "pitch", "look", "mouth", "sharp", "off"] as const;
export function readSaid(v: unknown, n: number): FaceSaid | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  return KEYS.every((k) => Array.isArray(o[k]) && (o[k] as unknown[]).length === n && (o[k] as unknown[]).every((x) => x === null || (typeof x === "number" && Number.isFinite(x)))) ? (Object.fromEntries(KEYS.map((k) => [k, o[k]])) as unknown as FaceSaid) : null;
}

const nth = (xs: number[], q: number): number => { const s = [...xs].sort((a, b) => a - b); return s[Math.round(q * (s.length - 1))] ?? 0; };

/** What is wrong with each reading: 0 is nothing. Null where nobody was sure of it. */
export function wrongWith(said: FaceSaid): Array<number | null> {
  const known = (k: keyof FaceSaid): number[] => said[k].filter((x): x is number => x !== null);
  const wide = Math.max(nth(known("lids"), 0.93), 1e-6), crisp = Math.max(nth(known("sharp"), 0.85), 1e-6);
  return said.yaw.map((yaw, i) => {
    const lids = said.lids[i], pitch = said.pitch[i], look = said.look[i], mouth = said.mouth[i], sharp = said.sharp[i], apart = said.off[i];
    if (yaw === null || lids === null || pitch === null || look === null || mouth === null || sharp === null || apart === null) return null;
    const open = Math.min(1, lids / wide), clear = Math.min(1, sharp / crisp), off = (d: number): number => Math.max(0, Math.abs(d) - FACING) / 20;
    return (1 - open) * 3 + (open < SHUT ? 3 : 0) + off(yaw) * 1.4 + off(pitch) * 0.7 + Math.min(1, Math.abs(look) / 0.2) * 0.7 + Math.min(1, mouth / 0.12) * 0.6 + (1 - clear) * 1.6 + (clear < BLURRED ? 3 : 0) + Math.min(1, apart / 0.05) * 1.2;
  });
}

/**
 * The best places for it to start, best first, each its own moment. `len` is
 * how long it is on for, in seconds of its file. A stretch is as good as it is
 * on the whole and no better than its worst frame lets it be, so a long one
 * with a blink in the middle loses to a duller one without.
 */
export function bestMoments(t: { fps: number; from: number; said: FaceSaid; /** Where the picture cuts to something else, in seconds into the file. */ cuts?: readonly number[] }, len: number, most = BEST_MOST): BestMoment[] {
  const wrong = wrongWith(t.said), n = Math.max(1, Math.ceil(len * t.fps - 1e-6)), wide = Math.max(nth(t.said.lids.filter((x): x is number => x !== null), 0.93), 1e-6);
  const all: Array<{ i: number; cost: number }> = [];
  for (let i = 0; i + n <= wrong.length; i++) {
    const s = t.from + i / t.fps;
    /* Past a cut is another picture, and so is the frame either side of one. */
    if (t.cuts?.some((c) => c > s - 0.5 / t.fps && c < s + len + 1 / t.fps)) continue;
    const part = wrong.slice(i, i + n), sure = part.filter((x): x is number => x !== null);
    /* The first frame is what the eye lands on: it has to be one that was seen, and it counts for more. */
    if (part[0] === null || sure.length < n * 0.8) continue;
    all.push({ i, cost: sure.reduce((a, b) => a + b, 0) / sure.length + Math.max(...sure) * 0.6 + part[0] * 0.8 });
  }
  all.sort((a, b) => a.cost - b.cost || a.i - b.i);
  const out: Array<{ i: number }> = [];
  for (const c of all) { if (out.length >= most) break; if (out.every((o) => Math.abs(o.i - c.i) >= Math.max(APART_S * t.fps, n * 0.5))) out.push(c); }
  return out.map(({ i }) => ({ s: Math.round((t.from + i / t.fps) * 1000) / 1000, open: Math.round(Math.min(1, Math.min(...t.said.lids.slice(i, i + n).filter((x): x is number => x !== null)) / wide) * 100) / 100 }));
}
