/**
 * WATCH THEIR CHANNEL (decision 269). On the owner's list, 1 Jan 2027: a new
 * clip that fits a video shows up in it.
 *
 * WHY. He makes videos about people who are still talking. What they said this
 * morning is the thing the video was missing, and he found out about it days
 * later or not at all.
 *
 * WHAT IS LOOKED AT is the list a channel publishes of its own last fifteen
 * uploads (src/scout-youtube.ts, the feed): what each is called, its link and
 * its day. Nothing is played or downloaded here (invariant 9). What is said in
 * a new one is read by the person's own computer, at the slow pace and after
 * everything else it has to do, and only for the new ones.
 *
 * ONE TO START. The first look keeps the newest and no more: fifteen at once
 * would be a pile to go through, and what was asked for is what comes next.
 *
 * WHETHER IT FITS is by rule: the words of a video of his that come up in this
 * one, and which they are is the reason given. It is never put in anything by
 * this: saving it to the project is a press.
 */
import { parseChannelFeed, CHANNEL_ID, FEED } from "./scout-youtube.ts";
import { saidSoFar } from "./film-said-where.ts";
import { getFilmPlan } from "./film-store.ts";
import { groupsOf, keepLink, pickInto, type LibItem } from "./footage-library.ts";
import { askLook, watchUrl, WHOLE_PILE } from "./home-look.ts";
import { LITTLE } from "./said-clash.ts";
import { root } from "./said-by-year.ts";
import { keepAbout } from "./video-about.ts";

const HOUR = 3_600_000;
/** How long between looks, how many channels one sweep looks at, and how long a new video is given to have its words up before they are asked for. */
export const LOOK_EVERY_MS = 12 * HOUR, LOOKS_A_SWEEP = 20, WORDS_AFTER_MS = 6 * HOUR;
export const CHANNELS_MOST = 12, SHOWN_MOST = 12, NEW_FOR_MS = 30 * 24 * HOUR, FITS_LOOKED = 30;

export interface Watched { channel: string; name: string; /** When it was last looked at, and why the last look got nothing, where it did. */ lastAt: number | null; why: string | null }
export interface Upload { video: string; channel: string; title: string; upAt: number; seen: boolean }
type Get = (url: string, init?: RequestInit) => Promise<Response>;

/** A channel's id out of what somebody pasted: the id, or a link with it in. A link by name doesn't say it. */
export const channelIn = (t: string): string | null => { const id = /(?:^|\/channel\/)(UC[A-Za-z0-9_-]{22})(?![A-Za-z0-9_-])/.exec(t.trim())?.[1] ?? ""; return CHANNEL_ID.test(id) ? id : null; };

export async function watchedOn(db: D1Database, userId: string, groupId: string): Promise<Watched[]> {
  const { results } = await db.prepare("SELECT channel, name, last_at, why FROM channel_watch WHERE user_id = ? AND group_id = ? AND off = 0 ORDER BY created_at").bind(userId, groupId).all<{ channel: string; name: string; last_at: number | null; why: string | null }>();
  return (results ?? []).map((r) => ({ channel: r.channel, name: r.name, lastAt: r.last_at, why: r.why }));
}
/** The channels their videos are from, the most first, that aren't watched yet: what there is to press. */
export async function channelsToWatch(db: D1Database, userId: string, videos: readonly Pick<LibItem, "id">[], watched: readonly Watched[]): Promise<Array<{ channel: string; name: string; n: number }>> {
  const { results } = await db.prepare("SELECT page, channel, COUNT(*) AS n FROM video_about WHERE user_id = ? AND page IS NOT NULL AND video IN (SELECT value FROM json_each(?)) GROUP BY page ORDER BY n DESC LIMIT 40").bind(userId, JSON.stringify(videos.map((v) => v.id).slice(0, 2000))).all<{ page: string; channel: string | null; n: number }>();
  const on = new Set(watched.map((w) => w.channel));
  return (results ?? []).flatMap((r) => { const id = channelIn(r.page); return id && !on.has(id) ? [{ channel: id, name: r.channel || "A channel", n: r.n }] : []; }).slice(0, 5);
}
export async function watchChannel(db: D1Database, userId: string, groupId: string, channel: string, name: string, now = Date.now()): Promise<boolean> {
  if (!CHANNEL_ID.test(channel) || !(await groupsOf(db, userId)).some((g) => g.id === groupId) || (await watchedOn(db, userId, groupId)).length >= CHANNELS_MOST) return false;
  await db.prepare("INSERT INTO channel_watch (user_id, group_id, channel, name, created_at, last_at, up_to, why, off) VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, 0) ON CONFLICT(user_id, group_id, channel) DO UPDATE SET off = 0, last_at = NULL, why = NULL").bind(userId, groupId, channel, name.replace(/\s+/g, " ").trim().slice(0, 80) || "A channel", now).run();
  return true;
}
export const stopWatching = async (db: D1Database, userId: string, groupId: string, channel: string): Promise<void> => { await db.prepare("UPDATE channel_watch SET off = 1 WHERE user_id = ? AND group_id = ? AND channel = ?").bind(userId, groupId, channel).run(); };

// ── looking ─────────────────────────────────────────────────────────────

/** A channel's list, or why there isn't one, as somebody would say it. */
export async function uploadsOf(channel: string, get: Get = fetch): Promise<{ uploads: Array<{ video: string; title: string; upAt: number }>; name: string | null } | { why: string }> {
  try {
    const r = await get(FEED + channel, { signal: AbortSignal.timeout(10_000) });
    if (r.status === 404) { await r.body?.cancel(); return { why: "YouTube says there’s no channel there now." }; }
    if (!r.ok) { await r.body?.cancel(); return { why: `YouTube didn’t give its list of uploads (it answered ${r.status}).` }; }
    const all = parseChannelFeed((await r.text()).slice(0, 2_000_000));
    return { name: all[0]?.channel ?? null, uploads: all.flatMap((v) => (/^[\w-]{11}$/.test(v.externalId) && v.publishedAt ? [{ video: v.externalId, title: v.title.slice(0, 200), upAt: v.publishedAt }] : [])).sort((a, b) => b.upAt - a.upAt) };
  } catch { return { why: "YouTube didn’t answer." }; }
}
type Row = { user_id: string; group_id: string; channel: string; name: string; up_to: number | null };
/** One channel looked at for everybody who watches it: what has gone up since the last look is in their footage, in the group it is watched for. */
async function look(db: D1Database, channel: string, rows: readonly Row[], get: Get, now: number): Promise<number> {
  const got = await uploadsOf(channel, get);
  let found = 0;
  for (const w of rows) {
    const mine = db.prepare("UPDATE channel_watch SET last_at = ?, why = ?, name = ?, up_to = ? WHERE user_id = ? AND group_id = ? AND channel = ?");
    if ("why" in got) { await mine.bind(now, got.why, w.name, w.up_to, w.user_id, w.group_id, channel).run(); continue; }
    const fresh = w.up_to === null ? got.uploads.slice(0, 1) : got.uploads.filter((u) => u.upAt > w.up_to!), name = got.name ?? w.name;
    for (const u of fresh) {
      const url = watchUrl(u.video);
      await keepLink(db, w.user_id, url, { title: u.title, who: name }, now);
      await keepAbout(db, w.user_id, url, { title: u.title, channel: name, page: `https://www.youtube.com/channel/${channel}`, up: new Date(u.upAt).toISOString().slice(0, 10), secs: null }, now);
      await pickInto(db, w.user_id, w.group_id, [u.video], true);
      await db.prepare("INSERT OR IGNORE INTO channel_uploads (user_id, group_id, video, channel, title, up_at, found_at, asked, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL)").bind(w.user_id, w.group_id, u.video, channel, u.title, u.upAt, now).run();
      found += 1;
    }
    await mine.bind(now, null, name.slice(0, 80), got.uploads[0]?.upAt ?? w.up_to ?? now, w.user_id, w.group_id, channel).run();
  }
  return found;
}
/** What is said in the new ones, asked of the person's own computer once they have been up long enough to have their words. */
async function askWords(db: D1Database, now: number): Promise<void> {
  const { results } = await db.prepare("SELECT DISTINCT user_id, video FROM channel_uploads WHERE asked = 0 AND up_at < ? LIMIT 40").bind(now - WORDS_AFTER_MS).all<{ user_id: string; video: string }>();
  for (const r of results ?? []) {
    await askLook(db, r.user_id, `${WHOLE_PILE}channel`, "words", r.video, now);
    await db.prepare("UPDATE channel_uploads SET asked = 1 WHERE user_id = ? AND video = ?").bind(r.user_id, r.video).run();
  }
}
/** The sweep: the channels that have waited longest, a few at a time. Or one, when somebody has just asked for it. */
export async function lookAtChannels(db: D1Database, o: { get?: Get; now?: number; only?: string } = {}): Promise<number> {
  const now = o.now ?? Date.now();
  const due = o.only ? [o.only] : ((await db.prepare("SELECT channel, MIN(COALESCE(last_at, 0)) AS l FROM channel_watch WHERE off = 0 AND COALESCE(last_at, 0) < ? GROUP BY channel ORDER BY l LIMIT ?").bind(now - LOOK_EVERY_MS, LOOKS_A_SWEEP).all<{ channel: string }>()).results ?? []).map((r) => r.channel);
  let found = 0;
  for (const channel of due) {
    const { results } = await db.prepare("SELECT user_id, group_id, channel, name, up_to FROM channel_watch WHERE channel = ? AND off = 0").bind(channel).all<Row>();
    if (results?.length) found += await look(db, channel, results, o.get ?? fetch, now);
  }
  await askWords(db, now);
  return found;
}

// ── shown ───────────────────────────────────────────────────────────────

export async function uploadsFor(db: D1Database, userId: string, groupId: string, now = Date.now()): Promise<Upload[]> {
  const { results } = await db.prepare("SELECT video, channel, title, up_at, seen_at FROM channel_uploads WHERE user_id = ? AND group_id = ? AND found_at > ? ORDER BY up_at DESC LIMIT ?").bind(userId, groupId, now - NEW_FOR_MS, SHOWN_MOST).all<{ video: string; channel: string; title: string; up_at: number; seen_at: number | null }>();
  return (results ?? []).map((r) => ({ video: r.video, channel: r.channel, title: r.title, upAt: r.up_at, seen: r.seen_at !== null }));
}
/** How many nobody has looked at yet, in each group: said beside it on Footage. */
export async function unseen(db: D1Database, userId: string): Promise<Map<string, number>> {
  const { results } = await db.prepare("SELECT group_id, COUNT(*) AS n FROM channel_uploads WHERE user_id = ? AND seen_at IS NULL AND found_at > ? GROUP BY group_id").bind(userId, Date.now() - NEW_FOR_MS).all<{ group_id: string; n: number }>();
  return new Map((results ?? []).map((r) => [r.group_id, r.n]));
}
export const markSeen = async (db: D1Database, userId: string, groupId: string, now = Date.now()): Promise<void> => { await db.prepare("UPDATE channel_uploads SET seen_at = ? WHERE user_id = ? AND group_id = ? AND seen_at IS NULL").bind(now, userId, groupId).run(); };

export interface Fit { film: string; name: string; /** The words of his video that come up in theirs. */ both: string[] }
/** A word is what somebody is talking about when it is this many of every thousand they say: in hours of talk nearly everything comes up twice. */
const TALKS_ABOUT = 1.5;
const telling = (t: string): Map<string, { n: number; word: string }> => {
  const out = new Map<string, { n: number; word: string }>();
  for (const raw of t.split(/[^\p{L}\p{N}'’]+/u)) { const w = raw.toLowerCase().replace(/[’']s?$/, ""); if (w.length < 4 || LITTLE.has(w.replace(/[’']/g, "")) || /^\d/.test(w)) continue; const r = root(w), h = out.get(r); if (h) h.n += 1; else out.set(r, { n: 1, word: w }); }
  return out;
};
/** The video of his this one has most to do with, or none. A word of his that is in every one of his says nothing, and so does the person's own name. */
export function fitOf(theirs: { title: string; said: string }, films: ReadonlyArray<{ id: string; name: string; words: string }>, leaveOut: readonly string[]): Fit | null {
  const long = Math.max(1, theirs.said.split(/\s+/).length), title = telling(theirs.title), said = telling(theirs.said), out = new Set(leaveOut.flatMap((w) => w.split(/\s+/).map(root))), all = films.map((f) => ({ f, has: telling(`${f.name} ${f.words}`) }));
  const common = (r: string): boolean => films.length > 2 && all.filter((x) => x.has.has(r)).length > films.length / 2;
  const scored = all.map(({ f, has }) => {
    const both = [...has].flatMap(([r, h]) => { if (out.has(r) || common(r)) return []; const t = title.has(r) ? 3 : 0, n = said.get(r)?.n ?? 0, s = n > 1 && (n * 1000) / long >= TALKS_ABOUT ? 3 : 0, mine = Math.min(2, h.n); return t || (s && mine > 1) ? [{ word: h.word, score: (t + s) * mine }] : []; }).sort((a, b) => b.score - a.score);
    return { f, both, score: both.reduce((n, b) => n + b.score, 0) };
  }).sort((a, b) => b.score - a.score)[0];
  /* Two things in common at least: one is a coincidence. */
  return scored && scored.both.length >= 2 && scored.score >= 9 ? { film: scored.f.id, name: scored.f.name, both: scored.both.slice(0, 5).map((b) => b.word) } : null;
}
/** What is new, with the video of his each might go in, and whether what is said in it has been read. */
export async function newWithFits(db: D1Database, userId: string, uploads: readonly Upload[], films: ReadonlyArray<{ id: string; name: string }>, leaveOut: readonly string[]): Promise<Array<Upload & { read: boolean; fit: Fit | null }>> {
  if (!uploads.length) return [];
  const said = new Map<string, string>(), mine: Array<{ id: string; name: string; words: string }> = [];
  await saidSoFar(db, userId, uploads.map((u) => u.video), (v, lines) => void said.set(v, lines.map((l) => l.t).join(" ").slice(0, 400_000)));
  for (const f of films.slice(0, FITS_LOOKED)) { const p = await getFilmPlan(db, f.id); if (p) mine.push({ ...f, words: p.sections.flatMap((s) => s.blocks.map((b) => b.sound.text ?? "")).join(" ") }); }
  return uploads.map((u) => ({ ...u, read: said.has(u.video), fit: fitOf({ title: u.title, said: said.get(u.video) ?? "" }, mine, leaveOut) }));
}
