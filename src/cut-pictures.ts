/**
 * PICTURES ON CUE (decision 198): "flash these when I get to the part about
 * the wind".
 *
 * WHY. A person talking to a camera is the fastest film there is to make, and
 * what slows it down is the one thing it needs: pictures of what they are
 * talking about, up at the right moment, over their voice. The owner sent a
 * post by somebody who makes his videos by saying exactly that sentence
 * (30 Dec 2026).
 *
 * HOW IT IS PLACED. Whoever asks says which words, and never a time. The
 * words are looked for in what is said and still in the cut, in code: the
 * words themselves first, then the stretch that has the most of them. What is
 * kept is that WORD, by its line and its place in it, so the pictures come up
 * on it however the cut changes round it, and not at all if it is cut
 * (invariant 2). Words nobody says are said not to be there.
 *
 * They run on over whatever plays next, through any gaps taken out, for as
 * long as each was asked to be up. The sound under them is the cut's own and
 * is not touched. The preview and the export read the same list.
 */
import { parseWords, wordStartMs } from "./cuts.ts";
import type { EdlCut } from "./edl.ts";
import { ulid } from "./id.ts";

export const PICS_MOST = 12, PIC_MAX_BYTES = 12 * 1024 * 1024, PIC_TYPES: Readonly<Record<string, string>> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
/** How long each is up: flashed, as it comes, and held. */
export const EACH_S = { quick: 0.7, plain: 1.8, slow: 3.5 } as const;

// ── what was asked ──────────────────────────────────────────────────────

export interface Cue { words: string; eachS: number }
/** The small words between "when" and what it is about. */
const LEAD = /^(?:(?:i['’]m|we['’]re|he['’]s|she['’]s|they['’]re|i|we|he|she|they|it|you|am|is|are|get|gets|got|getting|come|comes|coming|start|starts|begin|begins|talk|talks|talking|say|says|saying|said|mention|mentions|mentioning|speak|speaks|speaking|bring|brings|discuss|discusses|explain|explains|explaining|first|to|up|on|over|of|in|into|through|where|when|with|about|the (?:part|bit|section|moment|place|line)|at|that|word|words)\b\s*)+/i;
/** "Show these quickly when I get to the part about Febreze": the words to listen for, and how long each is up. Null where it doesn't say when. */
export function cueOf(text: string): Cue | null {
  const t = text.replace(/\s+/g, " ").trim(), secs = /(\d+(?:\.\d+)?)\s*(?:s|secs?|seconds?)\b(?:\s*each)?/i.exec(t);
  const eachS = secs ? Math.min(20, Math.max(0.3, Number(secs[1]))) : /\b(?:quick\w*|fast|flash\w*|rapid\w*|blink\w*)\b/i.test(t) ? EACH_S.quick : /\b(?:slow\w*|hold|held|linger\w*)\b/i.test(t) ? EACH_S.slow : EACH_S.plain;
  const quoted = /[“"]([^”"]{2,120})[”"]/.exec(t);
  if (quoted) return { words: quoted[1].trim(), eachS };
  const when = /\b(?:when(?:ever)?|where|while|as soon as|once|at the (?:part|bit|point|moment)|during|over the (?:part|bit)|on the (?:part|bit|word|words))\b(.*)$/i.exec(t);
  if (!when) return null;
  const words = when[1].trim().replace(LEAD, "").replace(/\s*(?:,|;|\.(?:\s|$)|\bfor \d|\band (?:hold|keep|leave|make|then)\b|\bthen\b|\bquickly\b|\breally fast\b|\bplease\b).*$/i, "").replace(/[.!?]+$/, "").trim();
  return words ? { words, eachS } : null;
}

// ── where it is said ────────────────────────────────────────────────────

const flat = (w: string): string => w.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
/** The same word, near enough: "winds" and "wind", "drinking" and "drink". */
const same = (a: string, b: string): boolean => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)) && Math.abs(a.length - b.length) <= 3);
const SMALL = new Set("the a an of to and or in on at for with is are was were it its this that my your his her their our i we he she they you be do does did so but not".split(" "));
/** How far apart the words of one thing can be said and still be about it. */
const WINDOW = 30;
export interface Said { seg: number; word: number; line: string }
interface Seg { idx: number; words: string | null }

/** Whether a moment of the recording plays in the cut, read off the cut itself however it was made. */
export const playsIn = (cuts: readonly Pick<EdlCut, "sourceKey" | "start_ms" | "end_ms">[], sourceKey: string) => (ms: number): boolean => cuts.some((c) => c.sourceKey === sourceKey && ms >= c.start_ms - 20 && ms < c.end_ms);
/** The word the pictures come up on: the first time it is said in what is still in the cut. */
export function whereSaid(segments: readonly Seg[], plays: (ms: number) => boolean, asked: string): Said | null {
  const all = segments.flatMap((s) => parseWords(s.words).map((w, i) => ({ seg: s.idx, word: i, w: w.w.trim(), f: flat(w.w), ms: wordStartMs(w) })).filter((w) => w.f && plays(w.ms)));
  const every = asked.split(/\s+/).map(flat).filter(Boolean), line = (k: number): string => all.slice(Math.max(0, k - 4), k + 10).map((w) => w.w).join(" ");
  const at = (k: number): Said => ({ seg: all[k].seg, word: all[k].word, line: line(k) });
  if (!every.length) return null;
  for (let k = 0; k + every.length <= all.length; k++) if (every.every((x, i) => same(all[k + i].f, x))) return at(k);
  /* Not said in those words together: where the most of the words that mean something are said near each other, and at least half of them. */
  const mean = [...new Set(every.filter((x) => !SMALL.has(x)))];
  if (mean.length < 2) return null;
  let best: { k: number; n: number } | null = null;
  for (let k = 0; k < all.length; k++) {
    if (!mean.some((x) => same(all[k].f, x))) continue;
    const near = all.slice(k, k + WINDOW), n = mean.filter((x) => near.some((w) => same(w.f, x))).length;
    if (!best || n > best.n) best = { k, n };
  }
  return best && best.n >= Math.max(2, Math.ceil(mean.length / 2)) ? at(best.k) : null;
}

// ── what is kept ────────────────────────────────────────────────────────

export interface PicSet { id: string; words: string; line: string; seg: number; word: number; eachS: number; files: Array<{ key: string; name: string }> }
export async function picSets(db: D1Database, projectId: string): Promise<PicSet[]> {
  const { results } = await db.prepare("SELECT id, words, line, seg, word, each_s, files FROM cut_pictures WHERE project_id = ? AND off = 0 ORDER BY seg, word, created_at").bind(projectId).all<{ id: string; words: string; line: string; seg: number; word: number; each_s: number; files: string }>();
  return (results ?? []).map((r) => ({ id: r.id, words: r.words, line: r.line, seg: r.seg, word: r.word, eachS: r.each_s, files: JSON.parse(r.files) as PicSet["files"] }));
}
export async function keepPics(db: D1Database, projectId: string, s: Omit<PicSet, "id"> & { id?: string }, at = Date.now()): Promise<string> {
  const id = s.id ?? ulid(at);
  await db.prepare("INSERT INTO cut_pictures (id, project_id, words, line, seg, word, each_s, files, created_at, off) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)").bind(id, projectId, s.words.slice(0, 200), s.line.slice(0, 300), s.seg, s.word, s.eachS, JSON.stringify(s.files), at).run();
  return id;
}
/** Off, or back on: nothing is deleted. */
export const setPicsOff = async (db: D1Database, projectId: string, id: string, off: boolean): Promise<void> => { await db.prepare("UPDATE cut_pictures SET off = ? WHERE id = ? AND project_id = ?").bind(off ? 1 : 0, id, projectId).run(); };

// ── on the cut ──────────────────────────────────────────────────────────

/** A picture over part of one piece of the cut, in seconds from where that piece starts. */
export interface Still { key: string; from: number; to: number }
/** Which pictures are over each piece of the cut. A set whose word isn't in it is over none. */
export function stillsOver(cuts: readonly Pick<EdlCut, "sourceKey" | "start_ms" | "end_ms">[], sets: readonly PicSet[], segments: readonly Seg[], sourceKey: string): Still[][] {
  const out: Still[][] = cuts.map(() => []), starts: number[] = [];
  let t = 0;
  for (const c of cuts) { starts.push(t); t += (c.end_ms - c.start_ms) / 1000; }
  const by = new Map(segments.map((s) => [s.idx, s]));
  for (const s of sets) {
    const w = parseWords(by.get(s.seg)?.words ?? null)[s.word];
    if (!w) continue;
    const ms = wordStartMs(w), k = cuts.findIndex((c) => c.sourceKey === sourceKey && ms >= c.start_ms - 20 && ms < c.end_ms);
    if (k < 0) continue;
    const first = starts[k] + Math.max(0, ms - cuts[k].start_ms) / 1000;
    s.files.forEach((f, n) => {
      const a = first + n * s.eachS, b = a + s.eachS;
      cuts.forEach((c, i) => {
        const from = Math.max(0, a - starts[i]), to = Math.min((c.end_ms - c.start_ms) / 1000, b - starts[i]);
        if (to - from > 0.02) out[i].push({ key: f.key, from: Math.round(from * 1000) / 1000, to: Math.round(to * 1000) / 1000 });
      });
    });
  }
  return out;
}
