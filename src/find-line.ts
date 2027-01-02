/**
 * WHERE A FAMOUS LINE CAN BE FOUND (decision 117): which video has it, and
 * when it is said.
 *
 * A cut-in (decision 116) is only as good as the line, and a chat knows
 * thousands of lines and no links: it can say what Chang says and not where a
 * copy of him saying it is. The person's own computer can search YouTube and
 * read what is said in a video (src/home-look.ts); this asks it for both, and
 * answers from what came back. No model, and nothing audiovisual moves.
 *
 * WHICH VIDEOS. The search is the line, what it is from, and nothing else.
 * What comes back is a mix of the clip itself, ten-hour loops and people
 * talking about it, so a short one is read before a long one. Many copies of
 * a two-second clip have no captions; one that is short enough to be only the
 * clip is said to be that, since a cut-in finds the line in the sound of
 * whatever it is given (src/clip-words.ts).
 */
import { saidWhere, type Hit } from "./film-said-where.ts";
import { askLook, kept, searchWords, WORDS_KEPT_MS, type Look, type Result } from "./home-look.ts";

/** How many of a search's videos are read, the longest worth reading, and how short one is to be the clip and little else. */
export const LINE_READS = 6, LINE_LONGEST_S = 25 * 60, LINE_WHOLE_S = 40;

export const lineSearch = (line: string, from: string): string => searchWords(`${line} ${from}`.trim());

/** The ones worth reading, the likeliest first: short before long, and of two much the same length the one more people have watched. */
export function worthReading(found: readonly Result[]): Result[] {
  const band = (r: Result): number => (r.secs === null ? 3 : r.secs <= LINE_WHOLE_S ? 0 : r.secs <= 180 ? 1 : 2);
  return found.filter((r) => r.secs === null || (r.secs >= 1 && r.secs <= LINE_LONGEST_S)).sort((a, b) => band(a) - band(b) || (b.views ?? 0) - (a.views ?? 0)).slice(0, LINE_READS);
}

export interface LineFound { state: "searching" | "reading" | "done" | "failed"; why?: string; /** Said in it, with when. */ said: Array<{ video: Result; hits: Hit[] }>; /** Short enough to be the clip itself, with no captions to say so. */ likely: Result[]; /** Read, and it isn't in them. */ not: Result[]; /** What is being searched for, while it is waited on. */ ask?: string; /** When reading starts again, where YouTube has asked for a pause. */ until?: number }

/** What is known so far, asking the person's computer for whatever isn't. */
export async function findLine(db: D1Database, userId: string, projectId: string, line: string, from: string, at = Date.now()): Promise<LineFound> {
  const ask = lineSearch(line, from), none = { said: [], likely: [], not: [] };
  const l = await db.prepare("SELECT * FROM home_looks WHERE user_id = ? AND kind = 'search' AND ask = ? AND created_at > ? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(userId, ask, at - WORDS_KEPT_MS).first<Look & { created_at: number }>();
  if (!l || (l.status === "failed" && at - l.created_at > 3_600_000)) {
    await askLook(db, userId, `line:${projectId}`, "search", ask, at);
    return { state: "searching", ask, ...none };
  }
  if (l.status === "failed") return { state: "failed", why: l.error ?? "it didn't say why", ...none };
  if (l.status !== "done") return { state: "searching", ask, ...none };
  const videos = worthReading(kept(l.answer)), got = await saidWhere(db, userId, projectId, videos.map((v) => v.id), line, at), silent = new Set(got.silent);
  const said = videos.flatMap((v) => { const hits = got.hits.filter((h) => h.video === v.id); return hits.length ? [{ video: v, hits: hits.slice(0, 3) }] : []; });
  return { state: got.waiting ? "reading" : "done", ...(got.until ? { until: got.until } : {}), said, likely: videos.filter((v) => (silent.has(v.id) || got.failed.includes(v.id)) && v.secs !== null && v.secs <= LINE_WHOLE_S), not: videos.filter((v) => !silent.has(v.id) && !got.failed.includes(v.id) && !said.some((s) => s.video.id === v.id) && got.read > 0) };
}
