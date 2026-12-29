/**
 * EVERY TIME SOMEBODY SAYS A WORD (decision 113), across the videos a film is
 * made from.
 *
 * From the owner's list of 27 Dec 2026: "Supercuts by word. Find every time he
 * says 'idiot' and cut them together, with the year in the corner." A chat
 * could only do that with times it was given. The person's own computer can
 * already read a video's captions (src/home-look.ts), so the videos linked in
 * the film and its material are read, once a month at most, and searched here
 * by rule: no model, and nothing audiovisual moves.
 *
 * A caption's time is good to a second or two. That is enough: a quote is
 * found in its clip and cut on its words when it arrives (decision 107).
 */
import { youtubeId } from "./find-embed.ts";
import type { Line } from "./film-hunt.ts";
import type { FilmNow } from "./film-store.ts";
import { askLook, unpacked, WORDS_KEPT_MS } from "./home-look.ts";
import type { Piece } from "./material.ts";

/** The most videos asked for at once, and the most times named. */
export const VIDEOS_MOST = 40, HITS_MOST = 80;
/** Words of what is round it, either side. */
const ROUND = 9;
export interface Hit { video: string; atS: number; endS: number; before: string; said: string; after: string }

const flat = (w: string): string => w.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
/** The same word, or more than one of it. */
const same = (heard: string, asked: string): boolean => heard === asked || (asked.length > 2 && (heard === `${asked}s` || heard === `${asked}es`));

/** Each time the words are said, in order. A caption's words are spread evenly over its line, which is as near as it says; words can run from one line into the next. */
export function saidIn(lines: readonly Line[], phrase: string, video = ""): Hit[] {
  const asked = phrase.split(/\s+/).map(flat).filter(Boolean);
  if (!asked.length) return [];
  const all = lines.flatMap((l) => { const ws = l.t.split(/\s+/).filter((w) => flat(w)); return ws.map((w, k) => ({ w, f: flat(w), s: l.s + ((l.e - l.s) * k) / ws.length, e: l.s + ((l.e - l.s) * (k + 1)) / ws.length })); });
  const out: Hit[] = [], r = (n: number): number => Math.round(n * 10) / 10;
  for (let i = 0; i + asked.length <= all.length; i++) {
    if (!asked.every((a, k) => (k === asked.length - 1 ? same(all[i + k].f, a) : all[i + k].f === a))) continue;
    const j = i + asked.length, of = (a: number, b: number): string => all.slice(Math.max(0, a), b).map((x) => x.w).join(" ");
    out.push({ video, atS: r(all[i].s), endS: r(all[j - 1].e), before: of(i - ROUND, i), said: of(i, j), after: of(j, j + ROUND) });
    i = j - 1;
  }
  return out;
}

/** The YouTube videos a film links to, with what each is called where that is known, the most used first. */
export function videosOf(now: Pick<FilmNow, "rules" | "finds"> | null, pieces: readonly Pick<Piece, "url" | "title" | "who">[]): Array<{ id: string; name: string }> {
  const n = new Map<string, { n: number; name: string }>(), add = (url: string | null | undefined, name: string | null | undefined): void => {
    const id = url ? youtubeId(url) : null;
    if (!id) return;
    const had = n.get(id);
    n.set(id, { n: (had?.n ?? 0) + 1, name: had?.name || (name ?? "") });
  };
  for (const r of now?.rules ?? []) if (r.on && r.kind === "link" && r.link) for (const l of [r.link, ...(r.link.then ?? [])]) add(l.url, l.who);
  for (const f of now?.finds ?? []) add(f.url, f.title || f.channel);
  for (const p of pieces) add(p.url, p.title ?? p.who);
  return [...n].sort((a, b) => b[1].n - a[1].n).map(([id, x]) => ({ id, name: x.name }));
}

/** What to say while some are still being read. */
export const waitSays = (until: number | undefined, at = Date.now()): string => (until === undefined ? "" : `YouTube has asked their computer to slow down, so it starts again by itself in about ${Math.max(1, Math.round((until - at) / 60_000))} minutes. Call this again after that.`);
export interface SaidWhere { hits: Hit[]; /** Videos read, ones with no captions, ones still being read, and ones that couldn't be. */ read: number; silent: string[]; waiting: number; failed: string[]; /** When reading starts again, where YouTube has asked their computer to wait and nothing is being read until then. */ until?: number }
export interface SoFar { /** Videos read, ones with no captions, ones asked for and not back, ones that couldn't be read in the last hour, and ones nobody has asked for. */ read: string[]; silent: string[]; waiting: string[]; failed: string[]; not: string[]; until?: number }
/** How many videos' captions are out of the database at once: three hours of talk is a third of a megabyte. */
const AT_ONCE = 12;
/** What is known of what is said in these videos. Each one that has been read is handed over as it is come to, and let go of. Nothing is asked for. */
export async function saidSoFar(db: D1Database, userId: string, videos: readonly string[], each: (video: string, lines: Line[]) => void, at = Date.now()): Promise<SoFar> {
  const out: SoFar = { read: [], silent: [], waiting: [], failed: [], not: [] };
  let next = Infinity;
  for (let i = 0; i < videos.length; i += AT_ONCE) {
    const some = videos.slice(i, i + AT_ONCE);
    const { results } = await db.prepare("SELECT ask, status, answer, created_at, not_before FROM home_looks WHERE user_id = ? AND kind = 'words' AND created_at > ? AND ask IN (SELECT value FROM json_each(?)) ORDER BY created_at DESC, rowid DESC").bind(userId, at - WORDS_KEPT_MS, JSON.stringify(some)).all<{ ask: string; status: string; answer: string | null; created_at: number; not_before: number | null }>();
    const newest = new Map<string, { status: string; answer: string | null; created_at: number; not_before: number | null }>();
    for (const r of results ?? []) if (!newest.has(r.ask) || (r.status === "done" && newest.get(r.ask)!.status !== "done")) newest.set(r.ask, r);
    for (const id of some) {
      const l = newest.get(id);
      if (l?.status === "done") {
        const lines = unpacked(l.answer);
        if (!lines.length) out.silent.push(id);
        else { out.read.push(id); each(id, lines); }
      } else if (l?.status === "failed" && at - l.created_at < 3_600_000) out.failed.push(id);
      else if (!l || l.status === "failed") out.not.push(id);
      else { out.waiting.push(id); next = Math.min(next, l.status === "queued" ? l.not_before ?? 0 : 0); }
    }
  }
  /* A minute is only the pause after any failure. */
  if (next !== Infinity && next > at + 90_000) out.until = next;
  return out;
}
/** Look in these videos, asking the person's computer for the words of any not read yet. */
export async function saidWhere(db: D1Database, userId: string, projectId: string, videos: readonly string[], phrase: string, at = Date.now()): Promise<SaidWhere> {
  const hits: Hit[] = [], s = await saidSoFar(db, userId, videos.slice(0, VIDEOS_MOST), (id, lines) => void hits.push(...saidIn(lines, phrase, id)), at);
  for (const id of s.not) await askLook(db, userId, `words:${projectId}`, "words", id, at);
  return { hits, read: s.read.length, silent: s.silent, waiting: s.waiting.length + s.not.length, failed: s.failed, ...(s.until && !s.not.length ? { until: s.until } : {}) };
}
