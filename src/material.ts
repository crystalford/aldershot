/**
 * MATERIAL: what a film is made from, kept before there is a script
 * (decision 89).
 *
 * The owner, 25 Dec 2026: a script "is never done", and every editing program
 * "forces a linear structure immediately". He collects for months: clips from
 * around the world, quotes, figures, notes, questions. So a project can start
 * with a name and nothing else, and hold loose pieces in no order. The script
 * arrives a part at a time, whenever there is one, onto the same project
 * (src/film-store.ts, `writeOnto`), and a film that has a script already has
 * its material beside it.
 *
 * WHAT A PIECE IS IS WORKED OUT FROM WHAT WAS PASTED, by rule (`readPiece`):
 * words in quotation marks are a quote, a video's link is a clip, a line that
 * asks is a question, lines of "label: number" are figures. No model reads
 * it, so adding costs nothing and gives the same answer each time. The person
 * can say it is something else.
 *
 * PIECES ARE MADE READY AS THEY ARRIVE. A quote and a set of figures are
 * drawn by the same code a film draws them with (src/sketch.ts). A clip goes
 * on the home downloader's list (src/home-fetch.ts), so the file is here
 * before the line it goes under is written.
 *
 * Nothing is deleted (invariant 6): a piece put away can be put back.
 */
import { ulid } from "./id.ts";
import { fetchable, type FetchJob } from "./home-fetch.ts";
import { youtubeId } from "./find-embed.ts";
import type { Drawing } from "./sketch.ts";
import { FIELD_MAX, LONG_FIELD_MAX } from "./sketch.ts";
import type { LinkCheck } from "./link-check.ts";

export const PIECE_KINDS = ["quote", "clip", "link", "photo", "figures", "note", "question"] as const;
export type PieceKind = (typeof PIECE_KINDS)[number];
export const isPieceKind = (v: unknown): v is PieceKind => typeof v === "string" && (PIECE_KINDS as readonly string[]).includes(v);

export interface Piece {
  id: string;
  project_id: string;
  user_id: string;
  kind: PieceKind;
  /** The piece's own words: the quote, the note, the question, the figures one a line. */
  words: string;
  /** Who said it, or whose it is. */
  who: string | null;
  /** What the person wrote about it. */
  note: string | null;
  url: string | null;
  /** What the link's page calls itself, once it has been asked. */
  title: string | null;
  /** The part of the video that matters, in seconds from its start. */
  from_s: number | null;
  to_s: number | null;
  /** The person's own name for what it belongs with. */
  part_of: string | null;
  r2_key: string | null;
  mime: string | null;
  created_at: number;
  off_at: number | null;
}

/** The most one piece's words can be, and how many a project holds: a stop for a paste of a whole book. */
export const WORDS_MAX = 12_000;
export const PIECES_MAX = 2000;
/** The kinds that can be a shot's picture. A link, a note and a question are what the film is thought out with. */
export const MATERIAL_USABLE: readonly PieceKind[] = ["quote", "clip", "photo", "figures"];
const NAME_MAX = 60;

// ── what was pasted ──────────────────────────────────────────────────────

export type Read = Pick<Piece, "kind" | "words" | "who" | "note" | "url" | "from_s" | "to_s">;

/** Places whose links are videos. Anywhere else is a link until the person says it is a clip. */
const VIDEO_HOSTS = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|tiktok\.com|dailymotion\.com|twitch\.tv|rumble\.com|cpac\.ca|c-span\.org|bitchute\.com|streamable\.com)$/i;
export function isVideoLink(url: string): boolean {
  try {
    const u = new URL(url);
    return VIDEO_HOSTS.test(u.hostname) || /\.(mp4|mov|webm|m4v)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

const CLOCK = String.raw`\d{1,3}(?::[0-5]?\d){1,2}`;
/** "2:14" and "1:02:03" as seconds; null for anything else. */
export function clockS(t: string): number | null {
  const s = t.trim();
  if (!new RegExp(`^${CLOCK}$`).test(s)) return null;
  return s.split(":").reduce((n, p) => n * 60 + Number(p), 0);
}
/** Seconds as a person writes them. */
export const clockSays = (s: number): string => {
  const n = Math.max(0, Math.round(s)), h = Math.floor(n / 3600), m = Math.floor((n % 3600) / 60), x = String(n % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`;
};

/** A YouTube link's own t=, in seconds. */
function linkS(url: string): number | null {
  try {
    const u = new URL(url), t = u.searchParams.get("t") ?? u.searchParams.get("start"), m = t ? /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t) : null;
    return m && (m[1] || m[2] || m[3]) ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : null;
  } catch {
    return null;
  }
}

const URL_IN = /https?:\/\/[^\s<>"”]+/gi;
/** A link in running words loses the full stop or bracket that was after it. */
const trimUrl = (u: string): string => {
  let s = u.replace(/[.,;:!?'’]+$/, "");
  while (s.endsWith(")") && (s.match(/\(/g) ?? []).length < (s.match(/\)/g) ?? []).length) s = s.slice(0, -1);
  return s;
};

/** Lines of "label: number", with a line over them as what they are of. Two at least: one number is a sentence. */
export function figuresIn(text: string): { items: string; of: string } | null {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const one = /^[^:]{1,80}:\s*[$£€]?\s*-?\d[\d,]*(?:\.\d+)?\s*(?:%|[a-z]{1,12})?$/i;
  const of = lines.length > 2 && !one.test(lines[0]) ? lines.shift()! : "";
  return lines.length >= 2 && lines.every((l) => one.test(l)) ? { items: lines.join("\n"), of } : null;
}

const QUOTED = /^["“]([\s\S]+?)["”]\s*(?:[—–-]{1,2}\s*([\s\S]+)|\(([\s\S]+)\)|,\s*([\s\S]+))?$/;

/** What was pasted, as the piece or pieces it is. Several links on lines of their own are a piece each; anything else is one. */
export function readPiece(input: string): Read[] {
  const text = input.replace(/\r\n?/g, "\n").trim().slice(0, WORDS_MAX);
  if (!text) return [];
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines.every((l) => /^https?:\/\/\S+$/i.test(l))) return lines.flatMap(one);
  return one(text);
}

function one(text: string): Read[] {
  const base: Read = { kind: "note", words: text, who: null, note: null, url: null, from_s: null, to_s: null };
  const urls = [...text.matchAll(URL_IN)].map((m) => trimUrl(m[0]));
  /* A piece has one link of its own. Words with several in them are a note, with every one of them still in it. */
  const url = urls.length === 1 && urls[0].length <= 600 ? urls[0] : null;
  const rest = (url ? text.replace(url, " ") : text).replace(/[ \t]{2,}/g, " ").trim();
  const q = QUOTED.exec(rest);
  if (q) {
    const who = (q[2] ?? q[3] ?? q[4] ?? "").replace(/\s+/g, " ").replace(/[\s,;—–-]+$/, "").trim();
    return [{ ...base, kind: "quote", words: q[1].trim(), who: who ? who.slice(0, 300) : null, url }];
  }
  if (url) {
    const kind = isVideoLink(url) ? "clip" : "link";
    const span = kind === "clip" ? new RegExp(`\\b(${CLOCK})(?:\\s*(?:to|until|-|–|—)\\s*(${CLOCK}))?\\b`, "i").exec(rest) : null;
    const from = span ? clockS(span[1]) : linkS(url), to = span?.[2] ? clockS(span[2]) : null;
    /* The times are kept as times, and what is left is what the person said about it. */
    const note = (span ? rest.replace(span[0], " ") : rest).replace(/^[\s,;:—–-]+|[\s,;:—–-]+$/g, "").replace(/\b(?:from|at)\s*$/i, "").trim();
    return [{ ...base, kind, words: "", note: note || null, url, from_s: kind === "clip" ? from : null, to_s: to !== null && from !== null && to > from ? to : null }];
  }
  const figures = figuresIn(text);
  if (figures) return [{ ...base, kind: "figures", words: figures.items, who: figures.of || null }];
  if (/\?["”’')]*$/.test(text) && !text.includes("\n") && text.length <= 300) return [{ ...base, kind: "question" }];
  return [base];
}

// ── the graphic a piece is, ready to use ─────────────────────────────────

/** The drawing a quote or a set of figures is, or why it isn't one. Null when it was never going to be. */
export function graphicOf(p: Pick<Piece, "kind" | "words" | "who">): { drawing: Drawing } | { why: string } | null {
  if (p.kind === "quote") {
    if (!p.words.trim()) return { why: "Put in the words that were said." };
    if (p.words.length > LONG_FIELD_MAX) return { why: `It’s too long for one graphic. Cut it to ${LONG_FIELD_MAX} letters or fewer and it’s drawn.` };
    return { drawing: { design: "quote", words: { text: p.words, who: (p.who ?? "").slice(0, FIELD_MAX) } } };
  }
  if (p.kind === "figures") {
    const f = figuresIn(p.words);
    if (!f) return { why: "Write one a line, like “1990: 40”, and it’s drawn." };
    if (f.items.length > LONG_FIELD_MAX || f.items.split("\n").length > 8) return { why: "There are too many for one chart. Keep it to eight and it’s drawn." };
    return { drawing: { design: "chart", words: { items: f.items, unit: "", caption: (p.who ?? f.of).slice(0, FIELD_MAX) } } };
  }
  return null;
}

// ── kept ─────────────────────────────────────────────────────────────────

const COLUMNS = "id, project_id, user_id, kind, words, who, note, url, title, from_s, to_s, part_of, r2_key, mime, created_at, off_at";
const nameOf = (v: string | null | undefined): string | null => (v ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX) || null;

/** Every piece of a project, newest first: what is put away is among them, and says so. */
export async function materialOf(db: D1Database, projectId: string): Promise<Piece[]> {
  return (await db.prepare(`SELECT ${COLUMNS} FROM material WHERE project_id = ? ORDER BY created_at DESC, id DESC`).bind(projectId).all<Piece>()).results ?? [];
}

export type NewPiece = Partial<Read> & Pick<Read, "kind"> & { title?: string | null; r2_key?: string | null; mime?: string | null; part_of?: string | null };
/** Pieces in, all or none. Null when the project is full. */
export async function addPieces(db: D1Database, projectId: string, userId: string, pieces: NewPiece[], now = Date.now()): Promise<string[] | null> {
  if (!pieces.length) return [];
  const have = await db.prepare("SELECT COUNT(*) AS n FROM material WHERE project_id = ?").bind(projectId).first<{ n: number }>();
  if (Number(have?.n ?? 0) + pieces.length > PIECES_MAX) return null;
  const ids = pieces.map((_, i) => ulid(now + i));
  const put = db.prepare(`INSERT INTO material (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`);
  await db.batch([
    ...pieces.map((p, i) => put.bind(ids[i], projectId, userId, p.kind, p.words ?? "", p.who ?? null, p.note ?? null, p.url ?? null, p.title ?? null, p.from_s ?? null, p.to_s ?? null, nameOf(p.part_of), p.r2_key ?? null, p.mime ?? null, now + i)),
    touch(db, projectId, now),
  ]);
  return ids;
}
const plain = (s: string | null): string => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const videoOf = (url: string): string => youtubeId(url) ?? url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
/** The piece that is this one already: the same words, or the same page at about the same moment. So two of them collecting (the person, a chat, Scout) don't keep a thing twice. */
export function already(p: NewPiece, have: readonly Piece[]): Piece | null {
  const words = plain(p.words ?? "");
  return have.find((h) => (words ? plain(h.words) === words : !!p.url && !!h.url && !h.words && videoOf(h.url) === videoOf(p.url) && Math.abs((h.from_s ?? 0) - (p.from_s ?? 0)) < 5)) ?? null;
}
/** Collecting is working on it: the project comes to the front of the list. */
const touch = (db: D1Database, projectId: string, now: number) => db.prepare("UPDATE v2_projects SET updated_at = ? WHERE id = ?").bind(now, projectId);

export const pieceOf = (db: D1Database, projectId: string, id: string): Promise<Piece | null> =>
  db.prepare(`SELECT ${COLUMNS} FROM material WHERE project_id = ? AND id = ?`).bind(projectId, id).first<Piece>();

export type PieceEdit = Pick<Piece, "kind" | "words" | "who" | "note" | "url" | "from_s" | "to_s" | "part_of">;
/** A piece as the person has it now. A link changed for another is a page nobody has asked yet, so what the old one was called goes. */
export async function savePiece(db: D1Database, projectId: string, id: string, e: PieceEdit, now = Date.now()): Promise<void> {
  await db.batch([
    db
      .prepare("UPDATE material SET kind = ?3, words = ?4, who = ?5, note = ?6, title = CASE WHEN url IS ?7 THEN title END, url = ?7, from_s = ?8, to_s = ?9, part_of = ?10 WHERE project_id = ?1 AND id = ?2")
      .bind(projectId, id, e.kind, e.words.slice(0, WORDS_MAX), e.who, e.note, e.url, e.from_s, e.to_s, nameOf(e.part_of)),
    touch(db, projectId, now),
  ]);
}

export async function putPieceAway(db: D1Database, projectId: string, id: string, away: boolean, now = Date.now()): Promise<void> {
  await db.batch([db.prepare("UPDATE material SET off_at = ? WHERE project_id = ? AND id = ?").bind(away ? now : null, projectId, id), touch(db, projectId, now)]);
}

/** What a link's own page said it is, kept on the piece. Whose it is fills in only where the person left it. */
export async function namePiece(db: D1Database, id: string, url: string, c: Pick<LinkCheck, "state" | "title" | "who">): Promise<void> {
  if (c.state !== "there" || !(c.title || c.who)) return;
  await db.prepare("UPDATE material SET title = ?3, who = COALESCE(who, ?4) WHERE id = ?1 AND url = ?2").bind(id, url, c.title?.slice(0, 300) ?? null, c.who?.slice(0, 300) ?? null).run();
}

// ── a clip, fetched by the person's own computer ─────────────────────────

/** With no part said, this much of a video is fetched, from its start. All of a shorter one. */
export const WHOLE_S = 20 * 60;
/** With only a start said, this much after it: room to find where it ends. */
export const AFTER_S = 2 * 60;
/** Room either side of a part, to move its start or its end without fetching again. */
const ROOM_S = 10;

/** The stretch asked for, in seconds into the video. */
export function stretchOf(p: Pick<Piece, "from_s" | "to_s">): { from: number; to: number; at: number } {
  if (p.from_s === null) return { from: 0, to: WHOLE_S, at: 0 };
  const from = Math.max(0, p.from_s - ROOM_S), to = p.to_s !== null ? p.to_s + ROOM_S : p.from_s + AFTER_S;
  return { from, to: Math.min(to, from + WHOLE_S), at: p.from_s };
}

/** A job for a piece is kept under this, as a shot's is under its section (src/home-fetch.ts). */
export const jobSection = (pieceId: string): string => `material-${pieceId}`;
export const isMaterialJob = (section: string): boolean => section.startsWith("material-");

/** Whether what a job brought, or is bringing, already covers the part wanted. */
const covers = (j: Pick<FetchJob, "from_s" | "to_s" | "url">, p: Piece): boolean => {
  if (j.url !== p.url) return false;
  if (p.from_s === null) return (j.from_s ?? 0) === 0;
  return (j.from_s ?? 0) <= p.from_s && (j.to_s ?? Infinity) >= (p.to_s ?? p.from_s);
};

/** Put every clip nobody has fetched on the list. One whose part has moved outside what was fetched is asked for again; one that failed waits to be asked. Returns how many went on. */
export async function queueClips(db: D1Database, userId: string, pieces: Piece[], jobs: ReadonlyMap<string, FetchJob>, now = Date.now()): Promise<number> {
  const want = pieces.filter((p) => p.kind === "clip" && !p.off_at && !p.r2_key && p.url && fetchable(p.url) && !(jobs.get(p.id) && covers(jobs.get(p.id)!, p)));
  if (!want.length) return 0;
  const id = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const res = await db.batch(
    want.map((p) => {
      const s = stretchOf(p);
      /* The same start with a later end is the same row asked again. One being fetched this minute is left to finish. */
      return db
        .prepare(
          `INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, from_s, to_s, at_s, channel, title, created_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(project_id, section, block, url, at_s) DO UPDATE SET status = 'queued', from_s = excluded.from_s, to_s = excluded.to_s, tries = 0, error = NULL, again_at = NULL, not_before = NULL, upload_id = NULL, parts = NULL, created_at = excluded.created_at
             WHERE status <> 'claimed'`,
        )
        .bind(id(), userId, p.project_id, jobSection(p.id), p.url, s.from, s.to, s.at, p.who, p.title, now);
    }),
  );
  return res.reduce((n, r) => n + (r.meta?.changes ?? 0), 0);
}

/** The newest job for each piece that has one. */
export async function clipJobs(db: D1Database, projectId: string): Promise<Map<string, FetchJob>> {
  const { results } = await db.prepare("SELECT * FROM home_fetch_jobs WHERE project_id = ? AND section LIKE 'material-%' ORDER BY created_at, id").bind(projectId).all<FetchJob>();
  return new Map((results ?? []).map((j) => [j.section.slice("material-".length), j]));
}

/** The file a clip plays, and where in the file the video's own start of the part is. Null until it is here. */
export function fileOf(p: Piece, j: FetchJob | undefined): { key: string; mime: string; startsAt: number } | null {
  if (p.r2_key) return { key: p.r2_key, mime: p.mime ?? "video/mp4", startsAt: 0 };
  return j?.status === "done" && j.r2_key && j.url === p.url ? { key: j.r2_key, mime: "video/mp4", startsAt: j.from_s ?? 0 } : null;
}

/** How many pieces each of a person's projects has, and the picture to put on its card: for Projects. */
export async function materialCounts(db: D1Database, userId: string): Promise<Map<string, { n: number; photo: string | null; clip: string | null; at: number }>> {
  const { results } = await db
    .prepare(
      `SELECT project_id AS id, COUNT(*) AS n, MAX(created_at) AS at,
              (SELECT r2_key FROM material x WHERE x.project_id = m.project_id AND x.kind = 'photo' AND x.off_at IS NULL ORDER BY created_at DESC LIMIT 1) AS photo,
              (SELECT url FROM material x WHERE x.project_id = m.project_id AND x.kind = 'clip' AND x.off_at IS NULL AND x.url IS NOT NULL ORDER BY created_at DESC LIMIT 1) AS clip
         FROM material m WHERE user_id = ? AND off_at IS NULL GROUP BY project_id`,
    )
    .bind(userId)
    .all<{ id: string; n: number; at: number; photo: string | null; clip: string | null }>();
  return new Map((results ?? []).map((r) => [r.id, { n: Number(r.n), photo: r.photo, clip: r.clip, at: Number(r.at) }]));
}
