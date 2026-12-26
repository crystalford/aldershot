/**
 * SCOUT, SENT FOR A SAVED QUESTION (decision 92).
 *
 * The owner, 25 Dec 2026, on collecting before there is a script: "Scout
 * finding footage so it's all ready when the script is nailed". Until now he
 * could only be sent for a shot or a claim, and both need a script. A question
 * in the material ("Who has filmed a plant with the lights off?") is what
 * somebody knows they want before they have a line for it.
 *
 * A RUN OF ITS OWN KIND (`trigger = 'question'`), as a claim's is
 * (src/claim-scout.ts), with one beat that carries the question's id. So what
 * he finds comes back to the question it was for, and never becomes a shot's
 * picture on its own.
 *
 * WHAT COMES BACK IS TWO LISTS, KEPT APART. Finds: words that are in the
 * source at the time he says, checked by code. And links he found and couldn't
 * listen to, said as that (src/scout-unheard.ts), which for a question about
 * what somebody FILMED is often where the answer is, since footage with nobody
 * talking has no words to check. Neither goes into the material until it is
 * kept, and then it is a clip or a link like any other.
 *
 * It costs what a run costs, on the person's own Claude key, and only on
 * their press: the button carries the most it can be.
 */
import { RUN_STALE_MS } from "./film-crew.ts";
import type { ScoutBeat } from "./scout-decompose.ts";
import { cameBackOf, telling, unheardOf, type CameBack, type Unheard } from "./scout-unheard.ts";
import { isVideoLink, type NewPiece, type Piece } from "./material.ts";

const beatOf = (pieceId: string): string => `q:${pieceId}`;
/** The question a stored beat row is for, or null for any other beat. */
export const pieceFromBeat = (row: string): string | null => /:q:([A-Za-z0-9_-]+)$/.exec(row)?.[1] ?? null;

/** Scout's beat for a question: the question, and what the person noted about it. */
export function questionBeat(p: Pick<Piece, "id" | "words" | "note">): ScoutBeat {
  return { id: beatOf(p.id), role: "subject", name: p.words.slice(0, 80), behaviour: `Real footage of this, or someone on record who answers it: ${p.words}${p.note ? ` (${p.note})` : ""}`, needMin: 2 };
}
/** What the question is about, in the few words a search is made of. */
/* How a question is asked says nothing of what it is about, and no recording is called by it. */
const ASKING = new Set("has had does did can could would should any anyone anybody someone somebody ever why where when how filmed filming shot recorded find found show shows showing seen see get got".split(" "));
const about = (words: string): string => [...telling(words)].filter((w) => !ASKING.has(w)).join(" ");
export const subjectOf = (words: string): string => about(words).split(" ").slice(0, 5).join(" ") || words.split(/\s+/).slice(0, 5).join(" ");

export interface QuestionFind { id: string; url: string; title: string | null; who: string | null; quote: string; fromS: number; toS: number }
export interface QuestionSearch {
  state: "looking" | "back" | "broke";
  finds: QuestionFind[];
  /** Found and not listened to, from the newest run. */
  unheard: Unheard[];
  /** Where the newest run looked, where it couldn't, and what it cost. */
  back: CameBack | null;
}

const FINISHED = new Set(["done", "stopped", "failed"]);
/** Where Scout stands on each question he has been sent for, by the piece's id: the newest run says so, and every find of every run is kept. */
export async function questionSearches(db: D1Database, projectId: string, pieces: readonly Pick<Piece, "id" | "words">[], now = Date.now()): Promise<Map<string, QuestionSearch>> {
  const { results: runs } = await db
    .prepare("SELECT r.id AS id, r.status AS status, r.created_at AS at, b.id AS beat FROM scout_runs r JOIN scout_beats b ON b.run_id = r.id WHERE r.project_id = ? AND r.trigger = 'question' ORDER BY r.created_at, r.id")
    .bind(projectId)
    .all<{ id: string; status: string; at: number; beat: string }>();
  const out = new Map<string, QuestionSearch>(), newest = new Map<string, string>();
  for (const r of runs ?? []) {
    const id = pieceFromBeat(r.beat);
    if (!id) continue;
    /* One that never said it finished, long after any run would have, died (the rule src/film-crew.ts gives Fill's). */
    const state = FINISHED.has(r.status) ? (r.status === "failed" ? "broke" : "back") : now - r.at > RUN_STALE_MS ? "broke" : "looking";
    out.set(id, { state, finds: [], unheard: [], back: null });
    newest.set(id, r.id);
  }
  if (!out.size) return out;
  const { results: found } = await db
    .prepare(
      `SELECT l.id AS id, l.beat_id AS beat, l.quote_exact AS quote, l.t_start_s AS a, l.t_end_s AS b, s.url AS url, s.title AS title, s.channel AS who
         FROM scout_ledger l JOIN scout_runs r ON r.id = l.run_id JOIN scout_sources s ON s.id = l.source_id
        WHERE r.project_id = ? AND r.trigger = 'question' AND l.verify = 'verified' ORDER BY l.created_at DESC, COALESCE(l.rank, 1000000), l.id`,
    )
    .bind(projectId)
    .all<{ id: string; beat: string | null; quote: string; a: number; b: number; url: string; title: string | null; who: string | null }>();
  for (const f of found ?? []) {
    const s = f.beat ? out.get(pieceFromBeat(f.beat) ?? "") : undefined, fromS = Math.floor(Number(f.a) || 0);
    /* The same moment found by two runs is one find. */
    if (s && !s.finds.some((x) => x.url === f.url && Math.abs(x.fromS - fromS) < 2)) s.finds.push({ id: f.id, url: f.url, title: f.title, who: f.who, quote: f.quote, fromS, toS: Math.max(fromS + 1, Math.ceil(Number(f.b) || 0)) });
  }
  for (const [id, s] of out) {
    const p = pieces.find((x) => x.id === id);
    if (s.state === "looking" || !p) continue;
    const run = newest.get(id)!;
    s.unheard = (await unheardOf(db, run, about(p.words), now)).filter((u) => !s.finds.some((f) => f.url === u.url));
    s.back = await cameBackOf(db, run);
  }
  return out;
}

/** What Scout brought back, as the piece it becomes when it is kept: with the question's group, and its words or where they weren't heard in the note. */
export function keptPiece(s: QuestionSearch, which: string, question: Pick<Piece, "part_of">): NewPiece | null {
  const f = s.finds.find((x) => x.id === which);
  if (f) return { kind: isVideoLink(f.url) ? "clip" : "link", url: f.url, title: f.title, who: f.who, note: `They say: “${f.quote}”`, part_of: question.part_of, ...(isVideoLink(f.url) ? { from_s: f.fromS, to_s: f.toS } : {}) };
  const u = s.unheard.find((x) => x.url === which);
  return u ? { kind: isVideoLink(u.url) ? "clip" : "link", url: u.url, title: u.title, who: u.who, part_of: question.part_of } : null;
}

/** Why he can't be sent for this one, or null when he can. */
export function cantAsk(p: Pick<Piece, "kind" | "off_at" | "words"> | null, s: QuestionSearch | undefined, key: boolean): string | null {
  if (!p || p.kind !== "question" || p.off_at || !p.words.trim()) return "Scout is sent for a question. This isn’t one.";
  if (s?.state === "looking") return "Scout is already looking for that one.";
  return key ? null : "Scout runs on your own Claude key. Add it in Settings first.";
}
