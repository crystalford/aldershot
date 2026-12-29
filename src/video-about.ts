/**
 * WHOSE A VIDEO IS, AND WHEN IT WAS PUT UP (decision 167; the owner, 29 Dec
 * 2026: "fill in each clip's channel and upload date, one switch to show
 * them").
 *
 * The person's own computer reads a video's page to fetch any of it, and the
 * page says both. It keeps them now and sends them with the clip
 * (src/home-fetch-agent.ts, version 7), so nothing more is asked of anybody.
 * They are what the page said that day: a channel changes its name.
 */
import { youtubeId } from "./find-embed.ts";

export interface About { title: string | null; channel: string | null; page: string | null; /** The day it was put up, "2019-03-14". */ up: string | null; secs: number | null }

/** What a video is known by: YouTube's own id, whichever way its link was written, and any other site's address less what is after it. */
export const videoKey = (url: string): string => youtubeId(url) ?? url.replace(/[?#].*$/, "").replace(/\/+$/, "").slice(0, 300);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "14 Mar 2019". */
export const dayOf = (up: string | null | undefined): string | null => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(up ?? ""); return m && Number(m[2]) >= 1 && Number(m[2]) <= 12 ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : null; };

/** What the computer sent, in yt-dlp's words. Null when there is nothing in it worth keeping. */
export function readAbout(v: unknown): About | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>, text = (x: unknown, n: number): string | null => (typeof x === "string" && x.trim() ? x.replace(/\s+/g, " ").trim().slice(0, n) : null);
  const d = /^(\d{4})(\d\d)(\d\d)$/.exec(typeof o.upload_date === "string" ? o.upload_date : ""), up = d ? `${d[1]}-${d[2]}-${d[3]}` : null, page = text(o.channel_url, 300);
  const a: About = { title: text(o.title, 200), channel: text(o.channel, 80) ?? text(o.uploader, 80), page: page && /^https?:\/\//.test(page) ? page : null, up: dayOf(up) ? up : null, secs: typeof o.duration === "number" && Number.isFinite(o.duration) && o.duration > 0 ? Math.round(o.duration) : null };
  return a.channel || a.up ? a : null;
}

/** Kept for the person whose computer read it. What it doesn't say this time stays as it was. */
export async function keepAbout(db: D1Database, userId: string, url: string, a: About, now = Date.now()): Promise<void> {
  await db.prepare(`INSERT INTO video_about (user_id, video, title, channel, page, up, secs, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, video) DO UPDATE SET title = COALESCE(excluded.title, title), channel = COALESCE(excluded.channel, channel), page = COALESCE(excluded.page, page), up = COALESCE(excluded.up, up), secs = COALESCE(excluded.secs, secs), at = excluded.at`)
    .bind(userId, videoKey(url), a.title, a.channel, a.page, a.up, a.secs, now).run();
}

export type Abouts = ReadonlyMap<string, About>;
/** Everything the owner of a project's computer has read. */
export async function aboutsFor(db: D1Database, projectId: string): Promise<Abouts> {
  const { results } = await db.prepare("SELECT a.video, a.title, a.channel, a.page, a.up, a.secs FROM video_about a JOIN v2_projects p ON p.user_id = a.user_id WHERE p.id = ?").bind(projectId).all<About & { video: string }>();
  return new Map((results ?? []).map((r) => [r.video, { title: r.title, channel: r.channel, page: r.page, up: r.up, secs: r.secs }]));
}

/** A name nobody would credit: the script had nobody to say, so whoever wrote it said that. */
const NOBODY = /^(?:|\?+|-+|unknown(?: (?:channel|creator|uploader))?|you ?tube|channel|uploader|n\/?a|tbd|tbc|not sure)$/i;
/** Who a clip is credited to: whoever the script says, or the channel it is from where it says nobody. */
export const whoseClip = (said: string | null | undefined, url: string | null | undefined, abouts: Abouts | undefined): string => { const s = (said ?? "").trim(); return NOBODY.test(s) ? (url ? abouts?.get(videoKey(url))?.channel : null) ?? s : s; };
/** The same, with the channel it is from and the day it was put up. As it was, where they aren't known. */
export function datedClip(who: string, url: string | null | undefined, abouts: Abouts | undefined): string {
  const a = url ? abouts?.get(videoKey(url)) : undefined, day = dayOf(a?.up);
  return `${a?.channel ?? who}${day ? `, ${day}` : ""}`;
}
