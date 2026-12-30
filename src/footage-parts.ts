/**
 * PARTS OF A VIDEO PICKED BY WHAT IS SAID IN THEM (decision 189). The owner,
 * 30 Dec 2026: "what about the transcripts for the videos, like those should
 * be accessible too… those videos should be editable. so you can edit or clip
 * from footage, no?"
 *
 * The page sends which passages were picked, by where each starts. Their words
 * and their times are looked up again in the captions (invariant 2: never a
 * time a page or a model wrote), and passages that run on from one another
 * become one part. A part is then a clip in a new film's script, heard, or a
 * piece of a film's material. Pure.
 */
import type { NewPiece } from "./material.ts";
import type { Passage } from "./said-by-year.ts";
import type { FilmVideo } from "./film-footage.ts";

/** The most passages picked at once. */
export const PICKS_MOST = 60;
/** Two passages this near are one part. */
const RUNS_ON_S = 3;
export interface Part { from: number; to: number; text: string }

export function partsOf(all: readonly Passage[], starts: readonly number[]): Part[] {
  const want = starts.filter((n) => Number.isFinite(n)).slice(0, PICKS_MOST), out: Array<Part & { last: number }> = [];
  all.forEach((p, i) => {
    if (!want.some((s) => Math.abs(s - p.from) < 0.06)) return;
    const was = out.at(-1);
    if (was && was.last === i - 1 && p.from - was.to < RUNS_ON_S) { was.to = p.to; was.text += ` ${p.text}`; was.last = i; }
    else out.push({ from: p.from, to: p.to, text: p.text, last: i });
  });
  return out.map(({ last: _, ...p }) => p);
}
export const clock = (s: number): string => { const n = Math.max(0, Math.floor(s)), h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), x = String(n % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
/** What can go inside a script's square brackets, or its quotation marks, and be read back as it was. */
const safe = (s: string): string => s.replace(/[[\]|]/g, " ").replace(/["“”]/g, "'").replace(/\s+/g, " ").trim();
/** A second either side: captions come up a little late and go a little early. */
const span = (p: Part): [number, number] => [Math.max(0, Math.floor(p.from) - 1), Math.ceil(p.to) + 1];

export const partsScript = (v: Pick<FilmVideo, "title" | "who">, url: string, parts: readonly Part[]): string =>
  [`# ${safe(v.title) || "The clips"}`, ...parts.map((p) => { const [a, b] = span(p); return `"${safe(p.text)}"\n[clip: ${safe(v.title) || "The clip"} | ${url} | ${clock(a)}-${clock(b)} | ${safe(v.who ?? "") || "Not known"} | needs permission | own sound]`; })].join("\n\n");
export const partPieces = (v: Pick<FilmVideo, "title" | "who">, url: string, parts: readonly Part[]): NewPiece[] =>
  parts.map((p) => { const [a, b] = span(p); return { kind: "clip" as const, url, title: v.title, who: v.who, from_s: a, to_s: b, note: p.text }; });
