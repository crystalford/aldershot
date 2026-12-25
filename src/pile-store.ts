/**
 * A PILE, KEPT (src/pile.ts, decision 78): what was put in, what Claude
 * answered, and the script as the person has left it.
 *
 * Claude's answer is kept as the numbers it was, and the script is made from
 * it here, so the words are always the pile's own. Once a pile is sorted what
 * is in it no longer changes, because the numbers are its passages'; adding to
 * it starts another with the same things in it, and this one stays.
 */
import { ulid } from "./id.ts";
import { callReason, ModelCallFailed, reportRoom } from "./llm.ts";
import { callCost, usedBy } from "./call-ledger.ts";
import { ANTHROPIC_BEST } from "./models.ts";
import type { Resolved } from "./models.ts";
import type { Env } from "./env.ts";
import { usageTokens } from "./grounding.ts";
import { besideOf, cutPile, finishedIn, PILE_MAX, pileAsk, readSorted, readWritten, SORT_ROOM, SORT_SYSTEM, sortedScript, WRITE_ROOM, WRITE_SYSTEM, writtenScript, type Cut, type PileDoc, type Sorted, type Written } from "./pile.ts";

export type PileWork = "sort" | "write";
export interface Pile { id: string; userId: string; /** The film it is for, or became. */ projectId: string | null; title: string; docs: PileDoc[]; sorted: Sorted | null; written: Written | null; /** The two scripts, once the person has changed them. */ scripts: Partial<Record<PileWork, string>>; doing: PileWork | null; why: string | null; usd: number; askedAt: number | null; createdAt: number }

/** A job is a few minutes at most; past this it isn't coming back. */
export const PILE_STALE_MS = 15 * 60_000;
export const PILE_PROBLEMS = {
  key: "This runs on your own Claude key, and there isn’t one on your account. Add it in Settings.",
  empty: "There’s nothing in the pile to sort yet.",
  big: "That’s more than Claude can read at once, which is about fifty thousand words. Switch something off, or make two piles.",
  cut: "Claude ran out of room before it finished, so nothing was kept. A smaller pile would fit.",
  unread: "Claude’s answer couldn’t be read, so nothing was kept. You can try again.",
  stopped: "It didn’t come back. You can try again.",
  ours: "Claude refused how we asked. That’s ours to fix, and trying again won’t help. Nothing was kept.",
} as const;

interface Row { id: string; user_id: string; project_id: string | null; title: string; docs: string; sorted: string | null; written: string | null; scripts: string; doing: string | null; why: string | null; usd: number; asked_at: number | null; created_at: number }
const read = (r: Row): Pile => ({ id: r.id, userId: r.user_id, projectId: r.project_id, title: r.title, docs: JSON.parse(r.docs), sorted: r.sorted ? JSON.parse(r.sorted) : null, written: r.written ? JSON.parse(r.written) : null, scripts: JSON.parse(r.scripts), doing: r.doing === "sort" || r.doing === "write" ? r.doing : null, why: r.why, usd: r.usd, askedAt: r.asked_at, createdAt: r.created_at });

export async function getPile(db: D1Database, id: string, userId: string): Promise<Pile | null> {
  const r = await db.prepare("SELECT * FROM piles WHERE id = ? AND user_id = ?").bind(id, userId).first<Row>();
  return r ? read(r) : null;
}
export interface PileCard { id: string; title: string; things: number; state: "waiting" | "working" | "sorted" | "written"; projectId: string | null; at: number }
export async function pilesOf(db: D1Database, userId: string): Promise<PileCard[]> {
  const { results } = await db.prepare("SELECT id, title, json_array_length(docs) AS things, sorted IS NOT NULL AS s, written IS NOT NULL AS w, doing, asked_at, project_id, created_at FROM piles WHERE user_id = ? AND away_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 30").bind(userId).all<{ id: string; title: string; things: number; s: number; w: number; doing: string | null; asked_at: number | null; project_id: string | null; created_at: number }>();
  return (results ?? []).map((r) => ({ id: r.id, title: r.title, things: r.things, state: r.doing && Date.now() - (r.asked_at ?? 0) < PILE_STALE_MS ? "working" : r.w ? "written" : r.s ? "sorted" : "waiting", projectId: r.project_id, at: r.created_at }));
}
export async function makePile(db: D1Database, userId: string, docs: PileDoc[], projectId: string | null = null, now = Date.now()): Promise<string> {
  const id = ulid(now);
  await db.prepare("INSERT INTO piles (id, user_id, project_id, title, docs, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(id, userId, projectId, docs[0]?.name ?? "Untitled", JSON.stringify(docs), now).run();
  return id;
}
/** What is in it, changed, while nothing has been sorted. False when it has been. */
export async function setDocs(db: D1Database, p: Pile, docs: PileDoc[]): Promise<boolean> {
  const r = await db.prepare("UPDATE piles SET docs = ?, why = NULL WHERE id = ? AND user_id = ? AND sorted IS NULL AND written IS NULL AND doing IS NULL").bind(JSON.stringify(docs), p.id, p.userId).run();
  return (r.meta?.changes ?? 0) > 0;
}
/** One thing in it switched off or back on. */
export const switchDoc = (p: Pile, i: number, off: boolean): PileDoc[] => p.docs.map((d, n) => (n === i ? { name: d.name, text: d.text, ...(off ? { off: true } : {}) } : d));
export const saveScript = (db: D1Database, p: Pile, which: PileWork, script: string) => db.prepare("UPDATE piles SET scripts = json_set(scripts, ?, ?) WHERE id = ? AND user_id = ?").bind(`$.${which}`, script, p.id, p.userId).run();
export const pileFor = (db: D1Database, id: string, userId: string, projectId: string) => db.prepare("UPDATE piles SET project_id = ? WHERE id = ? AND user_id = ?").bind(projectId, id, userId).run();
export const putPileAway = (db: D1Database, id: string, userId: string, away: boolean) => db.prepare("UPDATE piles SET away_at = ? WHERE id = ? AND user_id = ?").bind(away ? Date.now() : null, id, userId).run();

/** What is read: everything in it that is switched on. */
export const pileOn = (p: Pick<Pile, "docs">): PileDoc[] => p.docs.filter((d) => !d.off);
export const pileCut = (p: Pick<Pile, "docs">): Cut => cutPile(pileOn(p));
export const pileSize = (p: Pick<Pile, "docs">): number => pileOn(p).reduce((n, d) => n + d.text.length, 0);
/** The thing in it that is a finished script already, or null. */
export const finished = (p: Pick<Pile, "docs">): PileDoc | null => pileOn(p)[finishedIn(pileOn(p))] ?? null;
export const working = (p: Pick<Pile, "doing" | "askedAt">, now = Date.now()): boolean => p.doing !== null && now - (p.askedAt ?? 0) < PILE_STALE_MS;
/** The script as it stands: what the person left, or what the pile makes. */
export function scriptOfPile(p: Pile, which: PileWork): string {
  const cut = pileCut(p);
  return p.scripts[which] ?? (which === "write" ? (p.written ? writtenScript(p.written, cut) : "") : p.sorted ? sortedScript(p.sorted, cut) : "");
}
export const pileBeside = (p: Pile) => (p.sorted ? besideOf(p.sorted, pileCut(p)) : null);

/** Written down before its job is sent, and only once at a time: two presses are one ask. */
export async function askPile(db: D1Database, p: Pile, work: PileWork, now = Date.now()): Promise<{ send: boolean; why: string | null }> {
  const why = !pileOn(p).length ? PILE_PROBLEMS.empty : pileSize(p) > PILE_MAX ? PILE_PROBLEMS.big : null;
  if (why) return { send: false, why };
  const r = await db.prepare(`UPDATE piles SET doing = ?, why = NULL, asked_at = ? WHERE id = ? AND user_id = ? AND (doing IS NULL OR asked_at < ?) AND ${work === "sort" ? "sorted" : "written"} IS NULL`).bind(work, now, p.id, p.userId, now - PILE_STALE_MS).run();
  return { send: (r.meta?.changes ?? 0) > 0, why: null };
}

/*
 * WHAT CLAUDE MAY ANSWER WITH. Passage numbers, link numbers, and a few words
 * of its own for a name or a reason. No field holds a time or a link, so
 * neither can come back from it (invariant 2). Written out in full, since the
 * gate reads these for exactly that.
 */
const CLIP_SCHEMA = {
  type: "object", additionalProperties: false, required: ["kind", "what", "from", "link", "own"],
  properties: { kind: { type: "string", enum: ["clip", "photo", "draw"] }, what: { type: "string" }, from: { type: "string" }, link: { type: "integer" }, own: { type: "boolean" } },
} as const;
export const SORT_SCHEMA = {
  name: "pile_sorted", strict: true,
  schema: {
    type: "object", additionalProperties: false, required: ["title", "claim", "sections", "clips", "sources", "check", "notes", "same"],
    properties: {
      title: { type: "string" }, claim: { type: "string" },
      sections: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "lines"], properties: { name: { type: "string" }, lines: { type: "array", items: { type: "object", additionalProperties: false, required: ["say", "clips"], properties: { say: { type: "string" }, clips: { type: "array", items: CLIP_SCHEMA } } } } } } },
      clips: { type: "array", items: CLIP_SCHEMA },
      sources: { type: "array", items: { type: "string" } },
      check: { type: "array", items: { type: "object", additionalProperties: false, required: ["from", "why"], properties: { from: { type: "string" }, why: { type: "string" } } } },
      notes: { type: "array", items: { type: "string" } },
      same: { type: "array", items: { type: "object", additionalProperties: false, required: ["from", "as"], properties: { from: { type: "string" }, as: { type: "string" } } } },
    },
  },
} as const;
export const WRITE_SCHEMA = {
  name: "pile_written", strict: true,
  schema: {
    type: "object", additionalProperties: false, required: ["title", "claim", "scenes"],
    properties: {
      title: { type: "string" }, claim: { type: "string" },
      scenes: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "paragraphs"], properties: { name: { type: "string" }, paragraphs: { type: "array", items: { type: "object", additionalProperties: false, required: ["text", "from", "clips"], properties: { text: { type: "string" }, from: { type: "array", items: { type: "string" } }, clips: { type: "array", items: CLIP_SCHEMA } } } } } } },
    },
  },
} as const;

type Ask = typeof callReason;
const MODEL: Resolved = { provider: "anthropic", id: ANTHROPIC_BEST, context: 200_000, jsonSchema: true, diarizes: false, effort: "medium" };

/** The job. One call, on the person's key and no other; what it cost and why it failed are written on the pile, so the page can say both. */
export async function runPile(env: Env, msg: { userId: string; id: string; work: PileWork }, ask: Ask = (...call) => callReason(...call)): Promise<boolean> {
  const p = await getPile(env.DB, msg.id, msg.userId);
  if (!p) throw new Error("that pile isn't here any more");
  if (msg.work === "sort" ? p.sorted : p.written) return true;
  const done = async (why: string | null, usd = 0, set = "", ...v: unknown[]): Promise<boolean> => {
    await env.DB.prepare(`UPDATE piles SET doing = NULL, why = ?, usd = usd + ?${set} WHERE id = ? AND user_id = ?`).bind(why, usd, ...v, msg.id, msg.userId).run();
    return why === null;
  };
  const key = env.OWN_ANTHROPIC_KEY?.trim();
  if (!key) return done(PILE_PROBLEMS.key);
  const docs = pileOn(p), cut = cutPile(docs), sort = msg.work === "sort", room = sort ? SORT_ROOM : WRITE_ROOM;
  let raw: unknown;
  try {
    raw = (await ask(env, MODEL, { system: sort ? SORT_SYSTEM : WRITE_SYSTEM, user: pileAsk(docs, cut), maxTokens: room, schema: sort ? SORT_SCHEMA : WRITE_SCHEMA }, { userKey: key, where: sort ? "pile-sort" : "pile-write" })).raw;
  } catch (e) {
    console.log(`[pile] ${msg.work} ${msg.id}: ${e instanceof ModelCallFailed ? e.blame : e instanceof Error ? e.name : "failed"}`);
    return done(e instanceof ModelCallFailed ? (e.blame === "ours" ? PILE_PROBLEMS.ours : e.message) : PILE_PROBLEMS.stopped);
  }
  const usd = callCost({ provider: "anthropic", model: ANTHROPIC_BEST, ...usedBy(raw) });
  if ((raw as { stop_reason?: string } | null)?.stop_reason === "max_tokens" || reportRoom("pile", usageTokens(raw).tokensOut, room)) return done(PILE_PROBLEMS.cut, usd);
  const got = sort ? readSorted(raw, cut) : readWritten(raw, cut);
  if (!got) return done(PILE_PROBLEMS.unread, usd);
  return done(null, usd, `, ${sort ? "sorted" : "written"} = ?${got.title ? ", title = ?" : ""}`, JSON.stringify(got), ...(got.title ? [got.title] : []));
}
