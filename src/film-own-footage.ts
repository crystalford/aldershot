/**
 * A VIDEO OF YOURS IN A SCRIPT (decision 184).
 *
 * Three things on one day, 30 Dec 2026. The session that cuts the owner's
 * films: "Let me drop in a video file I already have." Another, of his own
 * vlogs, which a connected archive had put on Footage: "None of the tools
 * Aldershot gives me reach that connector." And a film made here to show the
 * product had four graphics in it with no address to give a script.
 *
 * A clip in a script is a link and its times. What is on Footage has a page,
 * so that page is its link:
 *
 *   [clip: Me in the van | https://aldershot.io/sources/<id> | 4:10.37-4:16.02 | me | free]
 *
 * and every way there is of using a clip works on it: its own sound, Face
 * Lock, cuts under a line. The file goes on the shot the moment the film is
 * read. Nothing is fetched, nothing is copied and nothing is read again: the
 * row names the video's editing copy.
 *
 * Only the person's own. An id that is somebody else's is a link to nothing.
 * Nobody but them can open it, so it is never printed as a credit or put in
 * a list of sources.
 */
import { addFilmClip, CLIP_KINDS } from "./film-clips.ts";
import type { FilmNow } from "./film-store.ts";
import { ownFootage, wantedOf } from "./home-fetch.ts";

export const footageLink = (origin: string, id: string): string => `${origin}/sources/${id}`;

interface Row { id: string; title: string; r2_key: string; proxy_r2_key: string | null; duration_s: number | null; connection_id: string | null; transcript_state: string; /** Recorded here: a browser's file has no index, so nothing plays from it until its copy is made. */ recorded?: string | null }
/** The file a film plays of a video: its editing copy, or itself. Null while it is only in somebody's own archive, which a film can't play from. */
export const playsFrom = (s: Pick<Row, "r2_key" | "proxy_r2_key" | "connection_id" | "recorded">): string | null => s.proxy_r2_key || (s.connection_id || s.recorded ? null : s.r2_key);

/** The person's own videos a film's script asks for, put on their shots. Returns how many. */
export async function fromFootage(db: D1Database, userId: string, projectId: string, now: Pick<FilmNow, "film" | "finds" | "clips">, at = Date.now()): Promise<number> {
  const wanted = wantedOf(now.film, now.finds, now.clips, true).flatMap((w) => { const id = ownFootage(w.find.url); return id ? [{ w, id }] : []; });
  if (!wanted.length) return 0;
  const ids = [...new Set(wanted.map((x) => x.id))], rows = new Map(((await db.prepare("SELECT id, title, r2_key, proxy_r2_key, duration_s, connection_id, transcript_state, recorded FROM sources WHERE user_id = ? AND deleted_at IS NULL AND id IN (SELECT value FROM json_each(?))").bind(userId, JSON.stringify(ids)).all<Row>()).results ?? []).map((r) => [r.id, r]));
  /* One somebody took off its shot stays off (src/shelf.ts, fromShelf). */
  const off = new Set(((await db.prepare("SELECT section, block, from_url FROM film_clips WHERE project_id = ? AND off = 1 AND from_url IS NOT NULL").bind(projectId).all<{ section: string; block: number; from_url: string }>()).results ?? []).map((r) => `${r.section}:${r.block} ${r.from_url}`));
  let n = 0;
  for (const { w, id } of wanted) {
    const s = rows.get(id), key = s && playsFrom(s), b = now.film.sections.find((x) => x.id === w.ref.section)?.blocks[w.ref.i], startS = Math.max(0, w.find.startS);
    if (!s || !key || !b || !CLIP_KINDS.includes(b.picture.kind) || off.has(`${w.ref.section}:${w.ref.i} ${w.find.url}`) || (s.duration_s && startS >= s.duration_s)) continue;
    const clip = await addFilmClip(db, { projectId, ref: w.ref, key, mime: "video/mp4", durMs: s.duration_s ? s.duration_s * 1000 : null, from: { sourceId: s.id, startMs: Math.round(startS * 1000), note: s.title }, stock: { credit: "Yours", url: w.find.url, licence: "Your own", note: s.title }, ...(w.cut !== undefined ? { cut: w.cut } : {}), ...(w.find.crop ? { crop: w.find.crop } : {}), ...(w.find.look ? { look: w.find.look } : {}) }, at + n);
    if (w.spoken) await db.prepare("UPDATE film_clips SET own_sound = 1 WHERE id = ?").bind(clip).run();
    n++;
  }
  return n;
}

// ── finding one ─────────────────────────────────────────────────────────

export interface OwnVideo { id: string; title: string; secs: number | null; when: number | null; read: boolean; plays: boolean }
/** What is on Footage, newest first, and those whose name has the words in it. */
export async function ownVideos(db: D1Database, userId: string, name = "", most = 40): Promise<{ videos: OwnVideo[]; of: number }> {
  const all = ((await db.prepare("SELECT id, title, r2_key, proxy_r2_key, duration_s, connection_id, transcript_state, recorded, recorded_at, created_at FROM sources WHERE user_id = ? AND deleted_at IS NULL ORDER BY COALESCE(recorded_at, created_at) DESC").bind(userId).all<Row & { recorded_at: number | null; created_at: number }>()).results ?? []);
  const words = name.toLowerCase().split(/\s+/).filter(Boolean), some = all.filter((s) => words.every((w) => s.title.toLowerCase().includes(w)));
  return { of: some.length, videos: some.slice(0, most).map((s) => ({ id: s.id, title: s.title, secs: s.duration_s, when: s.recorded_at, read: s.transcript_state === "ready", plays: playsFrom(s) !== null })) };
}

export interface OwnWord { text: string; startMs: number; endMs: number }
export interface OwnHit { id: string; title: string; from: number; till: number; line: string }
const plain = (t: string): string => t.toLowerCase().replace(/[’']/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
/**
 * Every time something is said in them, with when its first word starts and
 * its last one ends, in milliseconds: the words' own times, and not the
 * line's, because a cut a tenth of a second out is a word with its end off.
 */
export function hitsIn(words: readonly OwnWord[], said: string): Array<{ a: number; z: number }> {
  const want = plain(said).split(" ").filter(Boolean), have = words.flatMap((w, i) => plain(w.text).split(" ").filter(Boolean).map((t) => ({ t, i }))), out: Array<{ a: number; z: number }> = [];
  if (!want.length) return out;
  for (let k = 0; k + want.length <= have.length; k++) if (want.every((t, j) => have[k + j].t === t)) { out.push({ a: have[k].i, z: have[k + want.length - 1].i }); k += want.length - 1; }
  return out;
}
export const OWN_HITS = 40;
export async function saidInYours(db: D1Database, userId: string, said: string, only: string | null = null): Promise<{ hits: OwnHit[]; of: number }> {
  const first = plain(said).split(" ").sort((a, b) => b.length - a.length)[0];
  if (!first) return { hits: [], of: 0 };
  /* The rows with its longest word in them, and the ones either side: a line can break in the middle of it. */
  const { results } = await db.prepare(
    `SELECT s.id, s.title, g.idx, g.words FROM segments g JOIN sources s ON s.id = g.source_id
      WHERE s.user_id = ?1 AND s.deleted_at IS NULL AND (?3 IS NULL OR s.id = ?3) AND g.words IS NOT NULL
        AND EXISTS (SELECT 1 FROM segments n WHERE n.source_id = g.source_id AND n.idx BETWEEN g.idx - 1 AND g.idx + 1 AND instr(replace(replace(lower(n.text), '’', ''), '''', ''), ?2) > 0)
      ORDER BY COALESCE(s.recorded_at, s.created_at) DESC, s.id, g.idx LIMIT 4000`,
  ).bind(userId, first, only).all<{ id: string; title: string; idx: number; words: string }>();
  const by = new Map<string, { title: string; runs: Array<{ last: number; words: OwnWord[] }> }>();
  for (const r of results ?? []) {
    let ws: OwnWord[] = [];
    try { ws = (JSON.parse(r.words) as Array<{ w: string; s: number; e: number }>).filter((w) => typeof w?.w === "string" && Number.isFinite(w.s) && Number.isFinite(w.e)).map((w) => ({ text: w.w, startMs: Math.round(w.s * 1000), endMs: Math.round(w.e * 1000) })); } catch { /* A row that can't be read has nothing in it. */ }
    const v = by.get(r.id) ?? { title: r.title, runs: [] }, run = v.runs.at(-1);
    if (run && run.last === r.idx - 1) { run.words.push(...ws); run.last = r.idx; } else v.runs.push({ last: r.idx, words: ws });
    by.set(r.id, v);
  }
  const hits = [...by].flatMap(([id, v]) => v.runs.flatMap(({ words }) => hitsIn(words, said).map(({ a, z }) => ({ id, title: v.title, from: words[a].startMs, till: words[z].endMs, line: words.slice(Math.max(0, a - 8), z + 9).map((w) => w.text.trim()).join(" ") }))));
  return { hits: hits.slice(0, OWN_HITS), of: hits.length };
}
