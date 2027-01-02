/**
 * WHAT A CONNECTED CHAT CAN REACH BY ITSELF (decision 250). Three things, each
 * already in Aldershot on a page, that the owner's other session asked for by
 * name on 1 Jan 2027 after an evening of waiting:
 *
 *   HOW LONG A LOOK AT YOUTUBE WILL TAKE. It was told "call this again in a
 *   minute" for eight videos, and nothing was broken: YouTube had been
 *   refusing the connection, so the person's computer was down to four
 *   questions an hour, shared with Canopticon. Two hours of waiting, said as a
 *   minute, is a page that looks stuck. The pace stays as slow as it is (the
 *   owner: "Keep the slow pace"): what changed is that it is said.
 *
 *   THE FREE LIBRARIES, which never needed YouTube: NASA, Wikimedia Commons,
 *   the Internet Archive, and Pixabay on the person's own key.
 *
 *   SCOUT, for a question. He costs money, on the person's Claude key, and the
 *   page that connected the chat promised it couldn't spend. So it can only
 *   once the person has said how many a day it may, in Settings; until then the
 *   question is saved and the press is theirs.
 */
import { betweenS, paceNow, restOf, type PaceRow } from "./home-pace.ts";
import { archiveSearch, ARCHIVE_PROBLEMS, ARCHIVE_SOME, type Fetcher } from "./stock-archive.ts";
import { COMMONS_PROBLEMS, commonsFor } from "./stock-commons.ts";
import { openSearch } from "./open-places.ts";
import { NASA_TERMS, nasaSearch, nasaVideoSearch, STOCK_PROBLEMS } from "./stock-nasa.ts";
import { PIXABAY_PROBLEMS, pixabaySearch } from "./stock-pixabay.ts";

// ── how long a look will take ───────────────────────────────────────

/** How many of its own things the person's computer does before this one: a video counts once, its pictures and its words being got together. */
export async function aheadOf(db: D1Database, userId: string, ask: string): Promise<number> {
  const { results } = await db.prepare("SELECT kind, ask, status FROM home_looks WHERE user_id = ? AND status IN ('queued', 'claimed') ORDER BY hunt_id LIKE 'said:%', created_at, rowid").bind(userId).all<{ kind: string; ask: string; status: string }>();
  const before = new Set<string>();
  for (const l of results ?? []) {
    if (l.ask === ask) return before.size;
    before.add(l.kind === "search" ? `s:${l.ask}` : l.ask.slice(0, 11));
  }
  return 0;
}
const long = (m: number): string => (m < 1.5 ? "a minute" : m < 55 ? `${Math.round(m / 5) * 5 || 5} minutes` : m < 90 ? "an hour" : `${Math.round(m / 30) / 2} hours`.replace(".5", " and a half"));
/** What to tell a chat that asked for something from YouTube: its place, about when, and why. */
export function lineSays(ahead: number, row: PaceRow | null, shared: boolean, now = Date.now()): { soon: boolean; says: string } {
  const { most } = paceNow(row, now), rest = restOf(row, now), first = rest ? (rest.until - now) / 60_000 : 0, least = first + (ahead * betweenS(most)) / 60;
  if (least < 2) return { soon: true, says: "Call this again in a minute." };
  const longest = shared ? first + (((ahead * 2) + 1) * betweenS(most)) / 60 : least, a = long(least), b = long(longest);
  return { soon: false, says: `It is in line${ahead ? `, with ${ahead} ahead of it` : ""}. YouTube has been refusing their connection, so their computer asks it for ${most} things an hour at most${shared ? ", for Aldershot and Canopticon together" : ""}. That makes it ${a === b ? `about ${a}` : `between ${a} and ${b}`}. Nothing is stuck and asking again doesn't hurry it. Tell the person how long, and go on with what doesn't need YouTube: search_archives looks through the free libraries at once.` };
}

// ── the free libraries ──────────────────────────────────────────────

export const LIBRARIES = ["archive", "loc", "commons", "nasa", "pixabay"] as const;
export type Library = (typeof LIBRARIES)[number];
export const LIBRARY_NAMES: Record<Library, string> = { nasa: "NASA", loc: "Library of Congress", commons: "Wikimedia Commons", archive: "Internet Archive", pixabay: "Pixabay" };
export interface Free { kind: "photo" | "video" | "film"; title: string; year: string | null; credit: string; licence: string; page: string; thumb: string; about?: string }
export interface FromLibrary { library: Library; list: Free[]; problem: string | null }
/** Every library asked at once. One that doesn't answer says so and holds nobody else up. */
export async function searchLibraries(get: typeof fetch, q: string, where: readonly Library[], pixabayKey: string | null): Promise<FromLibrary[]> {
  const g = get as unknown as Fetcher;
  const ask: Record<Library, () => Promise<Omit<FromLibrary, "library">>> = {
    nasa: async () => {
      const [stills, videos] = await Promise.all([nasaSearch(g as never, q), nasaVideoSearch(g as never, q)]), as = (kind: Free["kind"]) => (p: { title: string; year: string | null; credit: string; page: string; thumb: string; about?: string }): Free => ({ kind, title: p.title, year: p.year, credit: p.credit, licence: NASA_TERMS, page: p.page, thumb: p.thumb, ...(p.about ? { about: p.about } : {}) });
      const list = [...("list" in videos ? videos.list.map(as("video")) : []), ...("list" in stills ? stills.list.map(as("photo")) : [])];
      return { list, problem: "problem" in stills ? STOCK_PROBLEMS[stills.problem] : "problem" in videos ? STOCK_PROBLEMS[videos.problem] : null };
    },
    commons: async () => {
      /* Its videos and its photographs, asked for apart: one not answering leaves the other. */
      const [r, v] = await Promise.all([commonsFor(get, q), openSearch(get as never, "commons", q)]), photos = "list" in r ? r.list.map((p): Free => ({ kind: "photo", title: p.title, year: p.year, credit: p.credit, licence: p.terms, page: p.page, thumb: p.thumb })) : [];
      return { list: [...(v ?? []).map((p): Free => ({ kind: "video", ...p })), ...photos], problem: "problem" in r ? COMMONS_PROBLEMS[r.problem] : v ? null : "Its videos didn’t answer, only its photographs. Try again in a minute." };
    },
    loc: async () => { const v = await openSearch(get as never, "loc", q); return v ? { list: v.map((p): Free => ({ kind: "film", ...p })), problem: null } : { list: [], problem: "The Library of Congress didn’t answer. Try again in a minute." }; },
    archive: async () => { const r = await archiveSearch(g, q, 14); return "problem" in r ? { list: [], problem: ARCHIVE_PROBLEMS[r.problem] } : { list: r.list.map((p) => ({ kind: "film", title: p.title, year: p.year, credit: p.credit, licence: p.licence, page: p.page, thumb: p.thumb, ...(p.about ? { about: p.about } : {}) })), problem: r.some ? ARCHIVE_SOME : null }; },
    pixabay: async () => {
      if (!pixabayKey) return { list: [], problem: "It is searched on the person's own Pixabay key, and there isn't one. It is free, in Settings under Connections." };
      const r = await pixabaySearch(g as never, pixabayKey, q);
      return "problem" in r ? { list: [], problem: PIXABAY_PROBLEMS[r.problem] } : { list: r.list.map((p) => ({ kind: p.kind, title: p.title, year: null, credit: p.credit, licence: "Pixabay Content License", page: p.page, thumb: p.thumb })), problem: null };
    },
  };
  return Promise.all(where.map(async (library) => ({ library, ...(await ask[library]().catch((e) => { console.error(`[archives] ${library}`, e); return { list: [], problem: "It didn't answer." }; })) })));
}

// ── Scout, on leave given in Settings ───────────────────────────────

/** How many times a day a chat may send him, as the person can choose. None until they do. */
export const SCOUT_LEAVES = [0, 3, 10] as const;
export async function scoutLeave(db: D1Database, userId: string, now = Date.now()): Promise<{ a_day: number; left: number }> {
  const r = await db.prepare("SELECT chat_scouts AS n, (SELECT COUNT(*) FROM connect_log WHERE user_id = ?1 AND tool = 'send_scout' AND at > ?2) AS used FROM v2_users WHERE id = ?1").bind(userId, now - 86_400_000).first<{ n: number | null; used: number }>();
  const a_day = r?.n ?? 0;
  return { a_day, left: Math.max(0, a_day - (r?.used ?? 0)) };
}
export async function setScoutLeave(db: D1Database, userId: string, n: number): Promise<void> {
  if ((SCOUT_LEAVES as readonly number[]).includes(n)) await db.prepare("UPDATE v2_users SET chat_scouts = ? WHERE id = ?").bind(n, userId).run();
}
