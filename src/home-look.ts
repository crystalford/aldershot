/**
 * LOOKING THINGS UP WITH THE HOME DOWNLOADER (decision 98): a YouTube search,
 * or what is said in one video, asked of the person's own computer.
 *
 * The program that fetches clips (src/home-fetch-agent.ts) also answers these,
 * and does them first: each is a few seconds, and Scout is waiting. Nothing
 * audiovisual moves: a search comes back as names and lengths, and a video's
 * words as its caption file, kept as lines with their times for a month so a
 * second shot wanting the same video doesn't ask again.
 *
 * INVARIANT 9 holds as it does for clips: the site never asks YouTube, the
 * person's own computer does, for them, and only an owner's (`mayFetch`).
 */
import { linesOf, type Line } from "./film-hunt.ts";
import { ASKED_TO_STOP } from "./home-fetch.ts";
import { noteAsked, restFromYouTube, resting } from "./home-pace.ts";
import { FRAMES, partOf, readSeen } from "./see-video.ts";

export type LookKind = "search" | "words" | "frames";
export interface Look { id: string; user_id: string; hunt_id: string; kind: LookKind; ask: string; status: "queued" | "claimed" | "done" | "failed"; answer: string | null; error: string | null; tries: number; /** "one" while the one program for both sites has it (src/home-one.ts). */ taken_by?: string | null }
export interface Result { id: string; title: string; channel: string | null; secs: number | null; views: number | null }

/** Tries before one is given up, how long a claimed one is waited for, and how long words are kept. */
export const LOOK_TRIES = 3;
export const LOOK_CLAIM_MS = 5 * 60_000;
export const WORDS_KEPT_MS = 30 * 86_400_000;
/** The most a caption file may be: the longest streams' are a few megabytes. */
export const LOOK_MAX_BYTES = 16 * 1024 * 1024;
/** The most lines kept, as text: a database row holds two megabytes. */
const KEEP_CHARS = 1_800_000;

const hex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
export const watchUrl = (id: string): string => `https://www.youtube.com/watch?v=${id}`;
const VIDEO = /^[\w-]{11}$/;
/** The most results of one channel's own search: it goes on for as long as it is let. Only the one program for both sites knows to stop (src/home-one-agent.ts), so the older one isn't given these. */
export const CHANNEL_MOST = 12;
/** A search as the program may be handed it: words only, so nothing in it can be read as an option or end a quote. */
export const searchWords = (q: string): string => q.normalize("NFKC").replace(/[^\p{L}\p{N}\s'&.,-]+/gu, " ").replace(/\s+/g, " ").trim().replace(/^[-.,&']+/, "").slice(0, 100).trim();

/** Ask for one. What a video says, read already, is copied rather than asked for again. */
export async function askLook(db: D1Database, userId: string, huntId: string, kind: LookKind, ask: string, now = Date.now()): Promise<void> {
  const had = kind === "words" ? await db.prepare("SELECT answer FROM home_looks WHERE user_id = ? AND kind = 'words' AND ask = ? AND status = 'done' AND done_at > ? ORDER BY done_at DESC LIMIT 1").bind(userId, ask, now - WORDS_KEPT_MS).first<{ answer: string }>() : null;
  await db.prepare("INSERT INTO home_looks (id, user_id, hunt_id, kind, ask, status, answer, created_at, done_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(hex(8), userId, huntId, kind, ask, had ? "done" : "queued", had?.answer ?? null, now, had ? now : null).run();
  await db.prepare("DELETE FROM home_looks WHERE user_id = ? AND created_at < ? AND kind != 'frames'").bind(userId, now - WORDS_KEPT_MS).run();
}

/** What the program is given: a whole argument for yt-dlp, made here from checked parts. Never a string of somebody else's. */
export const lookForAgent = (l: Pick<Look, "id" | "kind" | "ask">, results: number) => {
  /* A video's own small pictures (src/see-video.ts): the video, the part of it, and how many. */
  if (l.kind === "frames") { const p = partOf(l.ask); return { look: l.id, kind: l.kind, ask: watchUrl(p.video), ...(p.from === null ? {} : { from: p.from }), ...(p.to === null ? {} : { to: p.to }), frames: FRAMES }; }
  /* One channel's own videos (src/film-original.ts): its address, and the words after it. A search of all of YouTube never starts like one: searchWords leaves no @ or / in it. */
  const on = l.kind === "search" ? /^(channel\/UC[\w-]{22}|@[\w.·-]{3,30}) (.+)$/.exec(l.ask) : null;
  if (on) return { look: l.id, kind: l.kind, ask: `https://www.youtube.com/${on[1].split("/").map(encodeURIComponent).join("/").replace(/%40/g, "@")}/search?query=${encodeURIComponent(searchWords(on[2]))}`, most: CHANNEL_MOST };
  return { look: l.id, kind: l.kind, ask: l.kind === "search" ? `ytsearch${results}:${l.ask}` : watchUrl(l.ask) };
};

/** What asks for a whole pile of videos' words (src/said-by-year.ts): it waits for the clips a film is waiting for, and goes after everything asked for by somebody watching. */
export const WHOLE_PILE = "said:";
/** The next one for this person's computer, claimed. One claimed and never answered is put back, and counted as a try, unless the program has only just started: then it was the program that stopped. Nothing while YouTube is being left alone. */
export async function claimLook(db: D1Database, userId: string, now = Date.now(), fresh = false): Promise<Look | null> {
  if (fresh) await db.prepare("UPDATE home_looks SET status = 'queued', claimed_at = NULL WHERE user_id = ? AND status = 'claimed' AND claimed_at < ?").bind(userId, now - 60_000).run();
  await db.prepare("UPDATE home_looks SET status = CASE WHEN tries + 1 >= ? THEN 'failed' ELSE 'queued' END, tries = tries + 1, error = 'Your computer stopped partway', done_at = CASE WHEN tries + 1 >= ? THEN ? END WHERE user_id = ? AND status = 'claimed' AND claimed_at < ?").bind(LOOK_TRIES, LOOK_TRIES, now, userId, now - LOOK_CLAIM_MS).run();
  if ((await resting(db, userId, now)) !== null) return null;
  const next = await db.prepare("SELECT * FROM home_looks WHERE user_id = ?2 AND status = 'queued' AND (not_before IS NULL OR not_before <= ?1) AND NOT (kind = 'search' AND (ask GLOB '@*' OR ask GLOB 'channel/*')) AND (hunt_id NOT LIKE 'said:%' OR NOT EXISTS (SELECT 1 FROM home_fetch_jobs j WHERE j.user_id = ?2 AND j.status = 'queued' AND (j.not_before IS NULL OR j.not_before <= ?1) AND (j.again_at IS NULL OR j.again_at <= ?1))) ORDER BY hunt_id LIKE 'said:%', created_at, rowid LIMIT 1").bind(now, userId).first<Look>();
  if (!next) return null;
  const took = await db.prepare("UPDATE home_looks SET status = 'claimed', claimed_at = ? WHERE id = ? AND status = 'queued'").bind(now, next.id).run();
  if (!(took.meta?.changes ?? 0)) return null;
  await noteAsked(db, userId, now);
  return { ...next, status: "claimed" };
}

/** YouTube's answer to a search, as yt-dlp writes it: what can be watched now, each once. */
export function resultsOf(json: string): Result[] {
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { return []; }
  const entries = (raw as { entries?: unknown })?.entries;
  const out = new Map<string, Result>();
  for (const e of (Array.isArray(entries) ? entries : []) as Array<Record<string, unknown>>) {
    if (typeof e?.id !== "string" || !VIDEO.test(e.id) || out.has(e.id) || e.live_status === "is_live" || e.live_status === "is_upcoming") continue;
    const text = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim().slice(0, n) : null), num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
    const title = text(e.title, 160);
    if (title) out.set(e.id, { id: e.id, title, channel: text(e.channel, 80) ?? text(e.uploader, 80), secs: num(e.duration), views: num(e.view_count) });
  }
  return [...out.values()];
}

/** Lines as they are kept: [start, end, words]. */
const packed = (lines: Line[]): string => {
  const rows = lines.map((l) => JSON.stringify([Math.round(l.s * 10) / 10, Math.round(l.e * 10) / 10, l.t]));
  let n = 2, k = 0;
  while (k < rows.length && n + rows[k].length + 1 < KEEP_CHARS) n += rows[k++].length + 1;
  return `[${rows.slice(0, k).join(",")}]`;
};
export const unpacked = (s: string | null): Line[] => { try { return (JSON.parse(s ?? "[]") as Array<[number, number, string]>).map(([a, b, t]) => ({ s: a, e: b, t })); } catch { return []; } };
export const kept = (s: string | null): Result[] => { try { return JSON.parse(s ?? "[]") as Result[]; } catch { return []; } };

/** What came back, read and kept. An answer that can't be read is a failed look, not an empty one. Returns the hunt it was for. */
export async function answerLook(db: D1Database, userId: string, id: string, body: string, now = Date.now()): Promise<string | null> {
  const l = await db.prepare("SELECT * FROM home_looks WHERE id = ? AND user_id = ? AND status = 'claimed'").bind(id, userId).first<Look>();
  if (!l) return null;
  let readable = false;
  try { readable = typeof JSON.parse(body) === "object"; } catch { /* Not JSON: said below. */ }
  if (readable && l.kind === "frames") readable = readSeen(body) !== null;
  if (!readable) return failLook(db, userId, id, "What came back couldn’t be read", now);
  await db.prepare("UPDATE home_looks SET status = 'done', answer = ?, error = NULL, done_at = ? WHERE id = ?").bind(l.kind === "frames" ? body.slice(0, 20_000) : l.kind === "search" ? JSON.stringify(resultsOf(body)) : packed(linesOf(body)), now, id).run();
  return l.hunt_id;
}

/** It couldn't. A video with no captions is an answer (no lines), not a failure; YouTube asking for a pause waits a quarter of an hour. */
export async function failLook(db: D1Database, userId: string, id: string, error: string, now = Date.now()): Promise<string | null> {
  const l = await db.prepare("SELECT * FROM home_looks WHERE id = ? AND user_id = ? AND status = 'claimed'").bind(id, userId).first<Look>();
  if (!l) return null;
  if (l.kind === "words" && error.trim() === "NO WORDS") {
    await db.prepare("UPDATE home_looks SET status = 'done', answer = '[]', error = NULL, done_at = ? WHERE id = ?").bind(now, id).run();
    return l.hunt_id;
  }
  /* Said to the one program, which keeps the pace for both sites: it waits its turn again, and uses no try. */
  if (l.taken_by === "one" && ASKED_TO_STOP.test(error)) { await db.prepare("UPDATE home_looks SET status = 'queued', error = ?, claimed_at = NULL, taken_by = NULL WHERE id = ?").bind(error.trim().slice(0, 300), id).run(); return l.hunt_id; }
  const slow = ASKED_TO_STOP.test(error), wait = slow ? (await restFromYouTube(db, userId, now)) - now : 60_000, out = !slow && l.tries + 1 >= LOOK_TRIES;
  await db.prepare("UPDATE home_looks SET status = ?, tries = tries + ?, error = ?, claimed_at = NULL, taken_by = NULL, not_before = ?, done_at = ? WHERE id = ?").bind(out ? "failed" : "queued", slow ? 0 : 1, (error.trim() || "It said nothing").slice(0, 300), out ? null : now + wait, out ? now : null, id).run();
  /* YouTube says it to the computer and not about one video: the other captions wait as long, rather than each being refused in turn. */
  if (slow && l.kind === "words") await db.prepare("UPDATE home_looks SET not_before = ? WHERE user_id = ? AND kind = 'words' AND status = 'queued' AND (not_before IS NULL OR not_before < ?)").bind(now + wait, userId, now + wait).run();
  return l.hunt_id;
}

/** Everything one hunt asked for of one kind, in the order it was asked. */
export const looksOf = async (db: D1Database, huntId: string, kind: LookKind): Promise<Look[]> =>
  (await db.prepare("SELECT * FROM home_looks WHERE hunt_id = ? AND kind = ? ORDER BY created_at, rowid").bind(huntId, kind).all<Look>()).results ?? [];
/** Whether nothing a hunt asked for is still being waited on. */
export const looksDone = async (db: D1Database, huntId: string): Promise<boolean> =>
  !(await db.prepare("SELECT 1 AS x FROM home_looks WHERE hunt_id = ? AND status IN ('queued', 'claimed') LIMIT 1").bind(huntId).first());
