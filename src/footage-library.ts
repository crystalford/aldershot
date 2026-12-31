/**
 * ALL OF SOMEBODY'S FOOTAGE, AS ONE LIST (decision 197).
 *
 * WHY. Footage was a section for each place a video had come in by: eight of
 * the ones in films, eight uploaded, and "See all 198" to a wall in no order.
 * The owner, 30 Dec 2026: "this needs to be a database of footage people want
 * to grow and also be able to find things, and have things organized".
 *
 * So a video is one thing here however it came: uploaded, on a shot of a
 * film, saved to a project, on its way from his computer, or kept by its link
 * with no film yet. Each says whose it is, when it went up, how long it runs
 * and what uses it, because those are what a library is searched and sorted
 * by. Nothing is copied (src/film-footage.ts): it is read from where it is.
 *
 * GROUPS. What the tools people already use have in common (Resolve's smart
 * bins, Final Cut's smart collections, Eagle's smart folders, Frame.io's
 * collections) is a folder that is a question asked again each time, so what
 * comes in later is in it by itself. A group here is a name and the words
 * that put a video in it: "Phil: Phil, DSP, Darksydephil". Any video can also
 * be put in by hand or taken out, and that stands whatever the words say.
 */
import { filmVideos, type FilmVideo } from "./film-footage.ts";
import { youtubeId } from "./find-embed.ts";
import { ulid } from "./id.ts";
import { videoKey } from "./video-about.ts";
import { saidIn, saidSoFar } from "./film-said-where.ts";
import { likeable } from "./library.ts";

export type LibKind = "mine" | "web" | "photo";
export interface LibItem {
  /** "s:" and the id for a video of theirs; what `videoKey` gives for any other. */
  id: string;
  kind: LibKind;
  title: string;
  who: string | null;
  /** The day it went up, or was added where that isn't known, as "2026-12-30". */
  day: string | null; dated: boolean;
  secs: number | null;
  url: string | null;
  picture: string | null;
  /** A file of ours to take a frame from where there is no picture. */
  frame: { key: string; at: number } | null;
  /** What uses it. None used and one named is saved there and not on a shot. */
  films: Array<{ id: string; name: string; used: number }>;
  /** Cuts of its own being made from a video of theirs. */
  edits: number;
  coming: boolean;
  added: number;
  groups: string[];
}
export interface Group { id: string; name: string; words: string[] }

/** Whose it is, from a credit a script wrote: "Phil, March to October 2024" is Phil. */
export const personOf = (who: string | null | undefined): string | null => (who ?? "").replace(/,\s[^,]*\b(?:19|20)\d\d\b.*$/, "").trim() || null;
/** The day in Toronto, as elsewhere here: by UTC a video added in the evening was added tomorrow. */
const isoDay = (at: number): string => new Date(at).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });

interface SourceIn { id: string; title: string; duration_s: number | null; poster_r2_key: string | null; created_at: number; edit_count?: number }
const add = (it: LibItem, film: { id: string; name: string }, used: number): void => {
  const f = it.films.find((x) => x.id === film.id);
  if (f) f.used += used;
  else it.films.push({ ...film, used });
};

/** Everything, the newest in first. `sources` and `videos` are read by the page already. */
export async function library(db: D1Database, userId: string, sources: readonly SourceIn[], videos?: readonly FilmVideo[]): Promise<{ items: LibItem[]; groups: Group[] }> {
  const [inFilms, own, saved, coming, links, abouts, groups, picks] = await Promise.all([
    videos ?? filmVideos(db, userId),
    db.prepare(
      `SELECT c.source_id AS s, p.id AS pid, p.title AS film, COUNT(*) AS n FROM film_clips c JOIN v2_projects p ON p.id = c.project_id
        WHERE p.user_id = ? AND p.deleted_at IS NULL AND c.off = 0 AND c.source_id IS NOT NULL GROUP BY c.source_id, p.id`,
    ).bind(userId).all<{ s: string; pid: string; film: string | null; n: number }>(),
    db.prepare(
      `SELECT m.url, m.title, m.who, m.created_at AS at, p.id AS pid, p.title AS film FROM material m JOIN v2_projects p ON p.id = m.project_id
        WHERE p.user_id = ? AND p.deleted_at IS NULL AND m.off_at IS NULL AND m.url IS NOT NULL AND m.kind IN ('clip', 'link', 'quote') ORDER BY m.created_at DESC LIMIT 5000`,
    ).bind(userId).all<{ url: string; title: string | null; who: string | null; at: number; pid: string; film: string | null }>(),
    db.prepare(
      `SELECT j.url, j.title, j.channel AS who, j.created_at AS at, p.id AS pid, p.title AS film FROM home_fetch_jobs j JOIN v2_projects p ON p.id = j.project_id
        WHERE j.user_id = ? AND p.deleted_at IS NULL AND j.status IN ('queued', 'claimed') ORDER BY j.created_at DESC LIMIT 5000`,
    ).bind(userId).all<{ url: string; title: string | null; who: string | null; at: number; pid: string; film: string | null }>(),
    db.prepare("SELECT video, url, title, who, at FROM footage_links WHERE user_id = ? AND off = 0 ORDER BY at DESC LIMIT 5000").bind(userId).all<{ video: string; url: string; title: string | null; who: string | null; at: number }>(),
    db.prepare("SELECT video, title, channel, up, secs FROM video_about WHERE user_id = ?").bind(userId).all<{ video: string; title: string | null; channel: string | null; up: string | null; secs: number | null }>(),
    groupsOf(db, userId),
    db.prepare("SELECT group_id AS g, item, is_in FROM footage_picks WHERE user_id = ?").bind(userId).all<{ g: string; item: string; is_in: number }>(),
  ]);
  const about = new Map((abouts.results ?? []).map((a) => [a.video, a])), by = new Map<string, LibItem>();
  for (const s of sources) by.set(`s:${s.id}`, { id: `s:${s.id}`, kind: "mine", title: s.title, who: null, day: isoDay(s.created_at), dated: false, secs: s.duration_s, url: null, picture: s.poster_r2_key ? `/media/${s.poster_r2_key}` : null, frame: null, films: [], edits: s.edit_count ?? 0, coming: false, added: s.created_at, groups: [] });
  for (const r of own.results ?? []) { const it = by.get(`s:${r.s}`); if (it) add(it, { id: r.pid, name: r.film || "Untitled" }, r.n); }
  for (const v of inFilms) {
    const a = about.get(v.id), u = v.films[0].used[0];
    by.set(v.id, { id: v.id, kind: v.photo ? "photo" : "web", title: v.title, who: a?.channel ?? personOf(v.who), day: v.up ?? isoDay(v.at), dated: Boolean(v.up), secs: v.photo ? null : a?.secs ?? null, url: v.url, picture: v.picture, frame: v.picture ? null : { key: u.key, at: u.fromS }, films: v.films.map((f) => ({ id: f.projectId, name: f.film, used: f.used.length })), edits: 0, coming: false, added: v.at, groups: [] });
  }
  /** A video known only by its link. A page that isn't a video is no footage, so only a site that is read as one is taken from a project's links. */
  const linked = (r: { url: string; title: string | null; who: string | null; at: number }): LibItem => {
    const id = videoKey(r.url), had = by.get(id);
    if (had) return had;
    const a = about.get(id), yt = youtubeId(r.url);
    const it: LibItem = { id, kind: "web", title: a?.title?.trim() || r.title?.trim() || r.url.replace(/^https?:\/\/(?:www\.)?/, "").slice(0, 80), who: a?.channel ?? personOf(r.who), day: a?.up ?? isoDay(r.at), dated: Boolean(a?.up), secs: a?.secs ?? null, url: r.url, picture: yt ? `https://i.ytimg.com/vi/${yt}/mqdefault.jpg` : null, frame: null, films: [], edits: 0, coming: false, added: r.at, groups: [] };
    by.set(id, it);
    return it;
  };
  for (const r of links.results ?? []) linked(r);
  for (const r of coming.results ?? []) { const it = linked(r); it.coming = true; add(it, { id: r.pid, name: r.film || "Untitled" }, 0); }
  for (const r of saved.results ?? []) if (youtubeId(r.url) || by.has(videoKey(r.url))) add(linked(r), { id: r.pid, name: r.film || "Untitled" }, 0);
  const items = [...by.values()].sort((a, b) => b.added - a.added), pick = new Map((picks.results ?? []).map((p) => [`${p.g} ${p.item}`, p.is_in === 1]));
  for (const it of items) it.groups = groups.filter((g) => pick.get(`${g.id} ${it.id}`) ?? wordsFit(g.words, it)).map((g) => g.id);
  return { items, groups };
}

// ── groups ──────────────────────────────────────────────────────────────

const flat = (s: string): string => ` ${s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
/** Any of a group's words, as whole words, in what a video is called or whose it is. "dsp" is in "DSP's day" and in the channel "DSPGaming", where it is what the name starts with, and not in "clasped". */
export function wordsFit(words: readonly string[], it: Pick<LibItem, "title" | "who">): boolean {
  const title = flat(it.title), who = flat(it.who ?? "");
  return words.some((w) => { const f = flat(w).trim(); return f !== "" && (title.includes(` ${f} `) || title.includes(` ${f}s `) || who.includes(` ${f}`)); });
}
export const GROUP_NAME_MOST = 40, GROUP_WORDS_MOST = 20, GROUPS_MOST = 60;
/** "Phil, DSP,  phil" is two words. */
export const groupWords = (text: string): string[] => [...new Map(text.split(/[,\n]/).map((w) => w.replace(/\s+/g, " ").trim().slice(0, 60)).filter(Boolean).map((w) => [w.toLowerCase(), w])).values()].slice(0, GROUP_WORDS_MOST);
export async function groupsOf(db: D1Database, userId: string): Promise<Group[]> {
  const { results } = await db.prepare("SELECT id, name, words FROM footage_groups WHERE user_id = ? AND off = 0 ORDER BY name COLLATE NOCASE LIMIT ?").bind(userId, GROUPS_MOST).all<{ id: string; name: string; words: string }>();
  return (results ?? []).map((r) => ({ id: r.id, name: r.name, words: JSON.parse(r.words) as string[] }));
}
const nameOf = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, GROUP_NAME_MOST).trim();
/** A new group, or one of that name there is already. Null with no name, or when there are as many as there can be. */
export async function makeGroup(db: D1Database, userId: string, name: string, words: readonly string[], at = Date.now()): Promise<string | null> {
  const called = nameOf(name), have = await groupsOf(db, userId), same = have.find((g) => g.name.toLowerCase() === called.toLowerCase());
  if (same) return same.id;
  if (!called || have.length >= GROUPS_MOST) return null;
  const id = ulid(at);
  await db.prepare("INSERT INTO footage_groups (id, user_id, name, words, created_at, off) VALUES (?, ?, ?, ?, ?, 0)").bind(id, userId, called, JSON.stringify(words), at).run();
  return id;
}
export async function changeGroup(db: D1Database, userId: string, id: string, name: string, words: readonly string[]): Promise<void> {
  const called = nameOf(name);
  await db.prepare("UPDATE footage_groups SET name = CASE WHEN ? = '' THEN name ELSE ? END, words = ? WHERE id = ? AND user_id = ?").bind(called, called, JSON.stringify(words), id, userId).run();
}
/** The group goes; what was in it doesn't. */
export const dropGroup = async (db: D1Database, userId: string, id: string): Promise<void> => { await db.prepare("UPDATE footage_groups SET off = 1 WHERE id = ? AND user_id = ?").bind(id, userId).run(); };
/** Put in, or taken out, by hand. Says how many, or null for a group that isn't theirs. */
export async function pickInto(db: D1Database, userId: string, group: string, items: readonly string[], isIn: boolean): Promise<number | null> {
  if (!(await db.prepare("SELECT 1 AS n FROM footage_groups WHERE id = ? AND user_id = ? AND off = 0").bind(group, userId).first())) return null;
  const put = db.prepare("INSERT INTO footage_picks (user_id, group_id, item, is_in) VALUES (?, ?, ?, ?) ON CONFLICT(group_id, item) DO UPDATE SET is_in = excluded.is_in");
  for (let i = 0; i < items.length; i += 50) await db.batch(items.slice(i, i + 50).map((x) => put.bind(userId, group, x, isIn ? 1 : 0)));
  return items.length;
}

/** Words that say nothing about who or what a video is of. */
const COMMON = new Set("the and for you your with this that from how why what when who his her their our its are was not has have video videos full part episode official live stream new best top ever about into over after before just all out one two first last more most than then them they him she can will get got his day year years clip clips compilation reaction reacts react untitled photo footage shot shots episode ep vs".split(" "));
/** THE GROUP THERE SHOULD BE: a name in the titles of a good many videos from several places, that no group has most of. One at a time, offered and never made. */
export function groupToOffer(items: readonly LibItem[], groups: readonly Group[]): { word: string; n: number } | null {
  const seen = new Map<string, { n: number; who: Set<string>; as: Map<string, number>; in: number }>(), named = new Set(groups.flatMap((g) => [g.name, ...g.words]).map((w) => flat(w).trim()));
  for (const it of items) for (const raw of new Set(it.title.replace(/[’']s\b/g, "").match(/[\p{Lu}][\p{L}\p{N}]{2,}/gu) ?? [])) {
    const k = raw.toLowerCase();
    if (COMMON.has(k) || named.has(k)) continue;
    const s = seen.get(k) ?? { n: 0, who: new Set<string>(), as: new Map<string, number>(), in: 0 };
    s.n += 1; if (it.who) s.who.add(it.who); s.as.set(raw, (s.as.get(raw) ?? 0) + 1); if (it.groups.length) s.in += 1;
    seen.set(k, s);
  }
  const best = [...seen.values()].filter((s) => s.n >= 8 && s.who.size >= 3 && s.in < s.n / 2).sort((a, b) => b.n - a.n)[0];
  return best ? { word: [...best.as].sort((a, b) => b[1] - a[1])[0][0], n: best.n } : null;
}

// ── growing it ──────────────────────────────────────────────────────────

export const LINKS_AT_ONCE = 20;
/** The links in what was pasted, a line or a sentence at a time, each once. */
export const linksIn = (text: string): string[] => [...new Map((text.match(/https?:\/\/[^\s<>"'|\])]+/gi) ?? []).map((u) => u.replace(/[.,;]+$/, "").slice(0, 500)).map((u) => [videoKey(u), u])).values()];
export async function keepLink(db: D1Database, userId: string, url: string, a: { title: string | null; who: string | null }, at = Date.now()): Promise<void> {
  await db.prepare("INSERT INTO footage_links (user_id, video, url, title, who, at, off) VALUES (?, ?, ?, ?, ?, ?, 0) ON CONFLICT(user_id, video) DO UPDATE SET off = 0, at = excluded.at, title = COALESCE(excluded.title, title), who = COALESCE(excluded.who, who)")
    .bind(userId, videoKey(url), url, a.title, a.who, at).run();
}

// ── what is said in it ──────────────────────────────────────────────────

export interface Said { item: string; atS: number; line: string; more: number }
export const SAID_MOST = 200;
/** Where the words are said in anything whose words have been read: his videos' transcripts, and the captions his computer has read. The first place in each, and how many more. */
export async function saidInLibrary(db: D1Database, userId: string, items: readonly Pick<LibItem, "id" | "url">[], phrase: string): Promise<{ hits: Said[]; read: number }> {
  const words = phrase.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 100), hits = new Map<string, Said>();
  const put = (item: string, atS: number, line: string): void => { const h = hits.get(item); if (h) h.more += 1; else hits.set(item, { item, atS: Math.max(0, Math.floor(atS)), line: line.replace(/\s+/g, " ").trim().slice(0, 220), more: 0 }); };
  if (words.length < 2 || !likeable(words)) return { hits: [], read: 0 };
  const [mine, readMine] = await Promise.all([
    db.prepare("SELECT s.source_id AS id, s.start_ms, s.text FROM segments s JOIN sources v ON v.id = s.source_id WHERE v.user_id = ? AND v.deleted_at IS NULL AND LOWER(s.text) LIKE ? ESCAPE '\\' ORDER BY s.source_id, s.start_ms LIMIT 2000").bind(userId, `%${words.replace(/[\\%_]/g, (c) => `\\${c}`)}%`).all<{ id: string; start_ms: number; text: string }>(),
    db.prepare("SELECT COUNT(*) AS n FROM sources WHERE user_id = ? AND deleted_at IS NULL AND transcript_state = 'ready'").bind(userId).first<{ n: number }>(),
  ]);
  for (const r of mine.results ?? []) put(`s:${r.id}`, r.start_ms / 1000, r.text);
  const yt = new Map(items.flatMap((i) => { const id = i.url ? youtubeId(i.url) : null; return id ? [[id, i.id] as const] : []; })), first = words.split(" ")[0];
  const far = await saidSoFar(db, userId, [...yt.keys()].slice(0, SAID_MOST), (video, lines) => {
    /* Cheap first: hours of talk are gone through word by word only where the first of the words is somewhere in them. */
    if (!lines.some((l) => l.t.toLowerCase().includes(first))) return;
    for (const h of saidIn(lines, words, video)) put(yt.get(video)!, h.atS, `${h.before} ${h.said} ${h.after}`);
  });
  return { hits: [...hits.values()].slice(0, SAID_MOST), read: Number(readMine?.n ?? 0) + far.read.length };
}
