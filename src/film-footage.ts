/**
 * THE FOOTAGE THAT IS IN YOUR FILMS (decision 88, and 188).
 *
 * WHY. Footage listed the videos uploaded there and what was read out of
 * them. A clip or a photo put straight on a film's shot was kept with the
 * film and listed nowhere, so a person with films full of footage opened
 * Footage to an empty page.
 *
 * It then listed every file on every shot, by the label the shot had for it,
 * and pressing one opened a page for editing that shot: a wall of "K7", "C1
 * part 1", all under one film's name. The owner, 30 Dec 2026: "it makes sense
 * that you could maybe see where the footage is used in different projects,
 * but whatever that is is just hard to understand whats even going on".
 *
 * So it is BY VIDEO: what the video is called, whose it is and the day it
 * went up, once, with the films that use it and each place they do. One that
 * came from a video on Footage is left out: the video itself is there. Nothing
 * is copied; it is a list of what the films hold.
 */
import { videoKey, type About } from "./video-about.ts";
import { youtubeId } from "./find-embed.ts";

/** One place a film uses it. */
export interface UsedAt { /** The shot, as "section:i". */ at: string; /** What the shot calls it, or nothing. */ note: string; key: string; mime: string; /** Seconds into that file. */ fromS: number }
export interface FilmVideo {
  /** What it is known by, in an address: its YouTube id, its page, or its file. */
  id: string;
  title: string;
  who: string | null;
  up: string | null;
  url: string | null;
  /** A picture of it that is a picture already; where there isn't one, a frame of its file is used. */
  picture: string | null;
  photo: boolean;
  /** When it last went on a shot. */
  at: number;
  films: Array<{ projectId: string; film: string; used: UsedAt[] }>;
}

interface Row { key: string; mime: string; start_ms: number | null; note: string | null; credit: string | null; url: string | null; project_id: string; section: string; block: number; film: string; at: number }
/** "s19" after "s2": the order the film plays them in, near enough to read down. */
const inOrder = (a: UsedAt, b: UsedAt): number => a.at.localeCompare(b.at, "en", { numeric: true });

/** Every video and photo on a shot of a film that hasn't been deleted, the one used last first. */
export async function filmVideos(db: D1Database, userId: string): Promise<FilmVideo[]> {
  const [rows, abouts] = await Promise.all([
    db.prepare(
      `SELECT c.r2_key AS key, c.mime, c.start_ms, c.note, c.credit, c.from_url AS url, c.project_id, c.section, c.block, p.title AS film, c.created_at AS at
         FROM film_clips c JOIN v2_projects p ON p.id = c.project_id
        WHERE p.user_id = ? AND p.deleted_at IS NULL AND c.off = 0 AND c.source_id IS NULL
        ORDER BY c.created_at DESC`,
    ).bind(userId).all<Row>(),
    db.prepare("SELECT video, title, channel, page, up, secs FROM video_about WHERE user_id = ?").bind(userId).all<About & { video: string }>(),
  ]);
  const about = new Map((abouts.results ?? []).map((a) => [a.video, a])), by = new Map<string, FilmVideo>();
  for (const r of rows.results ?? []) {
    const id = r.url ? videoKey(r.url) : r.key, a = about.get(id), yt = r.url ? youtubeId(r.url) : null, photo = r.mime.startsWith("image/"), note = (r.note ?? "").trim();
    let v = by.get(id);
    if (!v) by.set(id, (v = { id, title: a?.title?.trim() || note || (photo ? "A photo" : "A clip"), who: a?.channel ?? r.credit, up: a?.up ?? null, url: r.url, picture: yt ? `https://i.ytimg.com/vi/${yt}/mqdefault.jpg` : photo ? `/media/${r.key}` : null, photo, at: r.at, films: [] }));
    /* What one shot leaves out, another says. */
    if (note && (v.title === "A clip" || v.title === "A photo")) v.title = note;
    v.who ??= r.credit;
    let f = v.films.find((x) => x.projectId === r.project_id);
    if (!f) v.films.push((f = { projectId: r.project_id, film: r.film || "Untitled", used: [] }));
    f.used.push({ at: `${r.section}:${r.block}`, note, key: r.key, mime: r.mime, fromS: Math.max(0, r.start_ms ?? 0) / 1000 });
  }
  for (const v of by.values()) for (const f of v.films) f.used.sort(inOrder);
  return [...by.values()];
}
