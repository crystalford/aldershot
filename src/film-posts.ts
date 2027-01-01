/**
 * A REAL POST ON THE SCREEN (decision 130; the owner, 26 Dec: "if we're
 * talking about a tweet, then a tweet comes up").
 *
 * `[post: https://x.com/…/status/…]` under a line, and nothing typed by
 * anybody: who wrote it, what they wrote and when are read from the post
 * itself, by the address X gives anybody who wants to show one. No key and
 * nothing charged. It is drawn in Sketch's own card for a post (src/sketch.ts)
 * with X's words in it, so a chat can't write one that was never posted.
 *
 * KEPT AS THE SHOT'S DRAWING, made BY_LINK, with the address it was read from.
 * Another address on the shot is another post and is read again. One X won't
 * give (deleted, or a locked account) says so on the shot and is asked for
 * again a while later: a person can put a post back.
 */
import type { FilmDrawing } from "./film-drawings.ts";
import { ulid } from "./id.ts";
import type { BlockRef } from "./film-needs.ts";
import type { ComputedFilm } from "./film-plan.ts";
import { BY_LINK, postAt } from "./film-post-at.ts";
import { LONG_FIELD_MAX, parseDrawing, type Drawing } from "./sketch.ts";

export const POSTS_AT_ONCE = 8;
const AGAIN_MS = 30 * 60_000, UNDER_WAY_MS = 60_000;

export const POST_GONE = "X says this post isn’t there: it was taken down, or the account is private. A screenshot of it can go here as a picture.", POST_LATER = "X didn’t answer. It is asked again when the video is next opened.";

export interface PostRead { name: string; handle: string; text: string; when: string }
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“" };
const plain = (html: string): string => html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d: string, h: string, n: string) => { const c = d ? Number(d) : h ? parseInt(h, 16) : null; return c !== null ? (c > 0 && c < 0x110000 ? String.fromCodePoint(c) : "") : NAMED[n.toLowerCase()] ?? all; }).replace(/\s+/g, " ").trim();
const MONTHS = "January February March April May June July August September October November December".split(" ");
/** What X hands back for a post, as who, what and when. Null when it isn't one. */
export function readPost(v: unknown): PostRead | null {
  const o = v as { html?: unknown; author_name?: unknown; author_url?: unknown } | null;
  if (!o || typeof o !== "object" || typeof o.html !== "string") return null;
  const said = /<p[^>]*>([\s\S]*?)<\/p>/i.exec(o.html)?.[1], after = o.html.slice(o.html.search(/<\/p>/i)), handle = /\(@(\w{1,20})\)/.exec(plain(after))?.[1] ?? /\.com\/(\w{1,20})\/?$/.exec(typeof o.author_url === "string" ? o.author_url : "")?.[1];
  if (said === undefined || !handle) return null;
  /* A picture or a video in it is an address nobody can read: what it was of isn't in the words. */
  const text = plain(said.replace(/<a[^>]*>(?:\s*(?:pic\.(?:twitter|x)\.com|https?:\/\/t\.co)\/[^<]*)<\/a>/gi, " ")), day = /([A-Z][a-z]+) (\d{1,2}), (\d{4})/.exec(plain(after));
  if (!text) return null;
  return { name: typeof o.author_name === "string" && o.author_name.trim() ? o.author_name.trim() : handle, handle: `@${handle}`, text: text.length > LONG_FIELD_MAX ? `${text.slice(0, LONG_FIELD_MAX - 1).replace(/\s+\S*$/, "")}…` : text, when: day && MONTHS.includes(day[1]) ? `${day[2]} ${day[1]} ${day[3]}` : "" };
}

export interface PostToRead { ref: BlockRef; url: string }
/** The shots with a post on them that hasn't been read, or not from the address there now. */
export function postsToRead(film: ComputedFilm, drawings: FilmDrawing[], now = Date.now()): PostToRead[] {
  return film.sections.flatMap((s) => s.blocks.flatMap((b, i) => {
    const url = b.picture.kind === "sketch" ? postAt(b.picture.what) : null;
    if (!url) return [];
    const last = drawings.filter((d) => d.ref.section === s.id && d.ref.i === i).at(-1), mine = last?.post === url;
    if (last && mine && (last.state === "done" || (last.state === "failed" && now - last.at < AGAIN_MS) || (last.state === "drawing" && now - last.at < UNDER_WAY_MS))) return [];
    /* One reworded or drawn by hand on its page is theirs, and stays. */
    if (last && !last.post && last.state === "done") return [];
    return [{ ref: { section: s.id, i }, url }];
  }));
}

export type AskPost = (url: string) => Promise<{ post: PostRead } | { gone: true } | null>;
/** X's own address for showing a post. */
export const askX = (get: typeof fetch = fetch): AskPost => async (url) => {
  const r = await get(`https://publish.twitter.com/oembed?omit_script=1&dnt=1&hide_thread=1&lang=en&url=${encodeURIComponent(url.replace("https://x.com/", "https://twitter.com/"))}`, { redirect: "follow", headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r) return null;
  if (r.status === 404 || r.status === 403 || r.status === 410) return { gone: true };
  const post = r.ok ? readPost(await r.json().catch(() => null)) : null;
  return post ? { post } : null;
};

/** Read the ones that are left. Each is a row from the moment it is asked for, so two openings of the film don't ask twice. */
export async function readPosts(db: D1Database, projectId: string, film: ComputedFilm, drawings: FilmDrawing[], ask: AskPost = askX(), now = Date.now): Promise<number> {
  const all = postsToRead(film, drawings, now()).slice(0, POSTS_AT_ONCE);
  if (!all.length) return 0;
  const rows = all.map((p, k) => ({ ...p, id: ulid(now() + k) }));
  await db.batch(rows.map((r, k) => db.prepare("INSERT INTO film_drawings (id, project_id, section, block, state, why, model, created_at) VALUES (?, ?, ?, ?, 'drawing', ?, ?, ?)").bind(r.id, projectId, r.ref.section, r.ref.i, r.url, BY_LINK, now() + k)));
  const seen = new Map<string, ReturnType<AskPost>>(), once = (url: string) => { const had = seen.get(url) ?? ask(url).catch(() => null); seen.set(url, had); return had; };
  let done = 0;
  await Promise.all(rows.map(async (r) => {
    const got = await once(r.url);
    if (got && "post" in got) {
      const drawing: Drawing = parseDrawing({ design: "post", words: { platform: "X", name: got.post.name, handle: got.post.handle, text: got.post.text, when: got.post.when, stat: "" } });
      await db.prepare("UPDATE film_drawings SET state = 'done', drawing = ? WHERE id = ?").bind(JSON.stringify(drawing), r.id).run();
      done++;
    } else await db.prepare("UPDATE film_drawings SET state = 'failed', why = ? WHERE id = ?").bind(`${got ? POST_GONE : POST_LATER} ${r.url}`, r.id).run();
  }));
  return done;
}
