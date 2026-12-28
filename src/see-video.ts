/**
 * A VIDEO, SEEN BEFORE IT IS IN A FILM (decision 152). A connected chat could
 * look at a shot, and a shot has to have been fetched: to see whether a video
 * had anything in it, the clip was put in a film, downloaded, looked at and
 * taken out. Both lists the owner's other session wrote had this first.
 *
 * YouTube keeps small pictures of every video, a few seconds apart, for the
 * strip above its own player. The person's computer brings the few that are
 * asked for (src/home-fetch-agent.ts, Run-Frames), with what the video is
 * called, whose it is, how long and from when; and its captions, as it does for
 * a word search. No video is downloaded, and the site asks YouTube for nothing
 * (invariant 9). Kept a week, then gone.
 */
import type { Tile } from "./film-see.ts";
import { clock } from "./film-see.ts";
import { emptyFiles } from "./erase.ts";
import { askLook, unpacked, WORDS_KEPT_MS, type Look } from "./home-look.ts";

/** How many frames one look is, and the most captions said back with it. */
export const FRAMES = 24, CAPTIONS_MOST = 6000;
export interface Seen_ { title: string; channel: string | null; secs: number; date: string | null; w: number; h: number; rows: number; cols: number; /** Seconds between one frame and the next. */ every: number; /** The sheets that were brought, by their place in the video. */ sheets: number[] }
export const looksFolder = (userId: string, id?: string): string => `u/${userId}/looks/${id ? `${id}/` : ""}`;
export const sheetKey = (userId: string, look: string, n: number): string => `${looksFolder(userId, look)}${n}.jpg`;
/** A sheet as it can be sent: a small picture, by its place. */
export const SHEET_MOST_BYTES = 1024 * 1024, SHEET_AT_MOST = 5000;

/** What one look is asked for as: the video, and the part of it, in whole seconds. */
export const framesAsk = (video: string, from: number | null, to: number | null): string => (from === null && to === null ? video : `${video} ${Math.max(0, Math.floor(from ?? 0))}-${to === null ? "" : Math.ceil(to)}`);
export function partOf(ask: string): { video: string; from: number | null; to: number | null } {
  const m = /^([\w-]{11})(?: (\d+)-(\d*))?$/.exec(ask);
  return m ? { video: m[1], from: m[2] === undefined ? null : Number(m[2]), to: m[3] ? Number(m[3]) : null } : { video: "", from: null, to: null };
}

/** What the computer said of a video, read whole or not at all. */
export function readSeen(json: string): Seen_ | null {
  try {
    const v = JSON.parse(json) as Record<string, unknown>, n = (x: unknown, lo: number, hi: number): x is number => typeof x === "number" && Number.isFinite(x) && x >= lo && x <= hi, text = (x: unknown, most: number): string | null => (typeof x === "string" && x.trim() ? x.replace(/\s+/g, " ").trim().slice(0, most) : null);
    const sheets = Array.isArray(v.sheets) ? v.sheets : typeof v.sheets === "number" ? [v.sheets] : [], date = /^(\d{4})(\d\d)(\d\d)$/.exec(String(v.date ?? ""));
    if (!text(v.title, 200) || !n(v.secs, 0.1, 360_000) || !n(v.w, 16, 1000) || !n(v.h, 16, 1000) || !n(v.rows, 1, 20) || !n(v.cols, 1, 20) || !n(v.every, 0.01, 3600) || !sheets.length || sheets.length > FRAMES || !sheets.every((s) => Number.isInteger(s) && n(s, 0, SHEET_AT_MOST))) return null;
    return { title: text(v.title, 200)!, channel: text(v.channel, 100), secs: v.secs, date: date ? `${date[1]}-${date[2]}-${date[3]}` : null, w: v.w, h: v.h, rows: Math.round(v.rows), cols: Math.round(v.cols), every: v.every, sheets: [...new Set(sheets as number[])].sort((a, b) => a - b) };
  } catch {
    return null;
  }
}

/** The frames to show: spread evenly over the part asked for, each from the sheet it is on, with its own time. Those on a sheet that wasn't brought are left out. */
export function framesOf(userId: string, look: string, s: Seen_, from: number | null, to: number | null): Tile[] {
  const a = Math.max(0, Math.min(from ?? 0, s.secs)), b = Math.max(a, Math.min(to ?? s.secs, s.secs)), each = s.rows * s.cols, last = Math.max(0, Math.ceil(s.secs / s.every) - 1), here = new Set(s.sheets), seen = new Set<number>();
  return Array.from({ length: FRAMES }, (_, k) => Math.min(last, Math.round((a + ((b - a) * (k + 0.5)) / FRAMES) / s.every))).flatMap((f) => {
    const sheet = Math.floor(f / each), at = f % each, x = at % s.cols, y = Math.floor(at / s.cols);
    if (seen.has(f) || !here.has(sheet)) return [];
    seen.add(f);
    return [{ key: sheetKey(userId, look, sheet), at: 0, box: [x / s.cols, y / s.rows, (x + 1) / s.cols, (y + 1) / s.rows] as [number, number, number, number], label: clock(f * s.every) }];
  });
}

export type SeeVideo = { state: "asked" } | { state: "failed"; why: string } | { state: "seen"; look: string; seen: Seen_; words: "waiting" | "none" | string[] };
const newest = async (db: D1Database, userId: string, kind: string, ask: string, since: number): Promise<Look | null> => db.prepare("SELECT * FROM home_looks WHERE user_id = ? AND kind = ? AND ask = ? AND created_at > ? ORDER BY created_at DESC, rowid DESC LIMIT 1").bind(userId, kind, ask, since).first<Look>();
/** Look at a video, or a part of one: what has come back this week, or the asking. */
export async function seeVideo(db: D1Database, userId: string, projectId: string, video: string, from: number | null, to: number | null, at = Date.now()): Promise<SeeVideo> {
  const since = at - WORDS_KEPT_MS, ask = framesAsk(video, from, to), l = await newest(db, userId, "frames", ask, since), said = await newest(db, userId, "words", video, since);
  if (!said || said.status === "failed") await askLook(db, userId, `see:${projectId}`, "words", video, at);
  if (!l || (l.status === "failed" && at - Number((l as Look & { done_at?: number }).done_at ?? 0) > 10 * 60_000)) { await askLook(db, userId, `see:${projectId}`, "frames", ask, at); return { state: "asked" }; }
  if (l.status === "failed") return { state: "failed", why: l.error ?? "it said nothing" };
  if (l.status !== "done") return { state: "asked" };
  const seen = readSeen(l.answer ?? "");
  if (!seen) return { state: "failed", why: "what came back couldn't be read" };
  const lines = said?.status === "done" ? unpacked(said.answer).filter((x) => x.e > (from ?? 0) && x.s < (to ?? Infinity)) : null;
  return { state: "seen", look: l.id, seen, words: lines === null ? "waiting" : lines.length ? spoken(lines) : "none" };
}
/** Captions in rows of a few seconds, each with the time it starts: a line for every two words can't be read. */
export function spoken(lines: ReadonlyArray<{ s: number; e: number; t: string }>, rowS = 12): string[] {
  const out: Array<{ s: number; t: string }> = [];
  for (const l of lines) { const last = out.at(-1), t = l.t.replace(/\s+/g, " ").trim(); if (!t) continue; if (last && l.s - last.s < rowS) last.t += ` ${t}`; else out.push({ s: l.s, t }); }
  return out.map((r) => `${clock(r.s)} ${r.t}`);
}

/** The pictures of looks past their week, and the rows with them. Run by the hourly sweep. */
export async function dropLooks(env: { DB: D1Database; MEDIA: R2Bucket }, at = Date.now()): Promise<number> {
  const { results } = await env.DB.prepare("SELECT id, user_id FROM home_looks WHERE kind = 'frames' AND created_at < ? LIMIT 50").bind(at - WORDS_KEPT_MS).all<{ id: string; user_id: string }>();
  for (const l of results ?? []) { await emptyFiles(env.MEDIA as never, looksFolder(l.user_id, l.id)); await env.DB.prepare("DELETE FROM home_looks WHERE id = ?").bind(l.id).run(); }
  return (results ?? []).length;
}
