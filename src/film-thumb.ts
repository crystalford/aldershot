/**
 * THE PICTURE AND TITLE PEOPLE PRESS ON (decision 265). On the owner's list,
 * 1 Jan 2027: a thumbnail and title maker, out of real frames.
 *
 * REAL FRAMES, AND ONLY THOSE. Every picture offered is a frame of this video's
 * own clips, photos or him, and nothing in it is changed: it is moved, made
 * bigger, darkened and written on. A face that was never made, over a title
 * about somebody real, is a lie before the video has started.
 *
 * WHICH FRAMES. Where his footage has been looked at (src/seen.ts), the ones
 * with something going on in a face or a hand come first, each saying what it
 * was picked for; then the middle of each clip. He picks.
 *
 * TITLES are not written here: a title is a promise, and his. What is offered
 * is his own lines that are short enough to be one, and what is counted is
 * whether it will be cut off on a phone and whether it only says again what is
 * already written on the picture.
 */
import type { PlayShot } from "./film-player.ts";
import type { Box } from "./film-plan.ts";
import type { Find } from "./seen.ts";

export interface Frame { src: string; /** Seconds into it; null for a photo. */ at: number | null; box: Box | null; /** What it was picked for. */ why: string; n: number }
/** What makes a face or a hand worth pressing on, as it is looked for, and as it is said. */
export const LOOKS_FOR = [["somebody shocked with their mouth open", "Shocked"], ["somebody laughing", "Laughing"], ["an angry person yelling", "Angry"], ["a person pointing at something", "Pointing"], ["a person holding something up to the camera", "Holding something up"], ["a person with their head in their hands", "Head in hands"]] as const;
export const FRAMES_MOST = 24;
const fileOf = (src: string): string => src.replace(/^\/media\//, "").split("#")[0]!;
/** The frames offered: the ones found first, then the middle of every clip and photo, no two from one moment. */
export function framesOf(shots: readonly PlayShot[], found: ReadonlyArray<{ why: string; finds: readonly Find[] }>): Frame[] {
  const out: Frame[] = [], parts = shots.flatMap((s, k) => (s.clip ? [{ n: k + 1, src: s.clip.src.split("#")[0]!, from: s.clip.fromS, to: s.clip.fromS + Math.min(s.dur, s.clip.durS ?? s.dur), box: s.clip.view?.hold ? null : s.clip.view?.box ?? null }] : []));
  const add = (f: Frame): void => { if (out.length < FRAMES_MOST && !out.some((x) => x.src === f.src && (x.at === null || f.at === null || Math.abs(x.at - f.at) < 1.5))) out.push(f); };
  /* One of each kind before a second of any. */
  for (let k = 0; k < 4; k++) for (const g of found) {
    const mine = g.finds.filter((f) => f.word !== "long").flatMap((f) => { const p = parts.find((x) => fileOf(x.src) === f.key); return p ? [{ f, p }] : []; }), x = mine[k];
    if (x) add({ src: x.p.src, at: x.f.atS, box: x.p.box, why: g.why, n: x.p.n });
  }
  for (const p of parts) add({ src: p.src, at: Math.round(((p.from + p.to) / 2) * 10) / 10, box: p.box, why: `Shot ${p.n}`, n: p.n });
  shots.forEach((s, k) => { if (!s.clip && s.look === "picture" && s.image && !s.made) add({ src: s.image, at: null, box: null, why: `Shot ${k + 1}`, n: k + 1 }); });
  return out;
}

export const TITLE_CUT = 60, TITLES_MOST = 8;
/** His own lines that could be a title: short, whole, and not opening on a word that needs the one before. */
export function titlesFrom(shots: readonly PlayShot[]): string[] {
  const out: Array<{ t: string; at: number }> = [];
  for (const s of shots) for (const one of (s.sound.mode === "vo" || s.sound.mode === "sync" ? s.sound.text ?? "" : "").split(/(?<=[.?!])\s+/)) {
    const t = one.replace(/^["“]|["”]$/g, "").replace(/\.$/, "").trim(), w = t.split(/\s+/);
    if (w.length < 3 || t.length > TITLE_CUT || /^(?:and|but|so|or|then|because|that|this|it|which|he|she|they|his|her|their|there)\b/i.test(t) || /,$/.test(t) || out.some((x) => x.t.toLowerCase() === t.toLowerCase())) continue;
    /* A question, a number or a name pulls more than a plain line does. */
    out.push({ t, at: (/\?$/.test(t) ? 3 : 0) + (/\d/.test(t) ? 2 : 0) + (/\s\p{Lu}\p{Ll}+/u.test(t) ? 2 : 0) - Math.abs(t.length - 40) / 40 });
  }
  return out.sort((a, b) => b.at - a.at).slice(0, TITLES_MOST).map((x) => x.t);
}
/** What can be said of a title and the words on its picture, by counting. A browser runs it too, so it leans on nothing outside itself. */
export function titleNotes(title: string, words: string): string[] {
  const cut = 60, most = 100, flat = (x: string): string[] => x.toLowerCase().replace(/[\u2019']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean), t = title.trim(), out: string[] = [], a = flat(words), b = flat(t);
  if (t.length > most) out.push(`YouTube takes ${most} characters, and this is ${t.length}.`);
  else if (t.length > cut) out.push(`On a phone it is cut off after about ${cut} characters: \u201C${t.slice(0, cut).replace(/\s+\S*$/, "")}\u2026\u201D`);
  if (a.length && a.every((w) => b.includes(w))) out.push("The words on the picture are in the title too. Say a second thing there, or nothing.");
  if (a.length > 5) out.push("That\u2019s a lot to read at the size of a thumb. Four words or fewer is easier.");
  return out;
}
