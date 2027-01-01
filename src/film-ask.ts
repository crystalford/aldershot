/**
 * ASK THE FILM — a question in the film's conversation, answered with the
 * lines themselves, each with its receipt.
 *
 * The Manual, section 5: "you can ask it anything and it answers with the
 * lines themselves, timed, so you can jump straight to them. It searches by
 * meaning." CLAUDE.md names it as one of the two things the Manual weights
 * that were not built in the film's conversation.
 *
 * THREE PLACES A LINE CAN BE, and every line says which, with where:
 *
 *   - THE FILM: a line of your narration, at its scene, its shot and its
 *     time in the film;
 *   - SCOUT'S FINDS for this film: the words verified in a real source, with
 *     the source and the moment in it, linked there;
 *   - YOUR FOOTAGE: the person's own library, through the same retrieval Ask
 *     uses in the room (src/ask.ts), at its time in the video.
 *
 * ONE JUDGE FOR ALL THREE (src/ask.ts, `judgeAll`), so the film is held to
 * exactly Ask's rule: what backs the question comes first, what is only near
 * it is kept apart and labelled, and a judge that couldn't be reached is
 * "couldn't check", never "nothing says that" (invariant 4).
 *
 * NO PROSE, AND NO TIME FROM A MODEL (invariant 2). The answer is the lines.
 * The backing sentence is rebuilt from our own text by the judge's parse;
 * every time comes off the film's computed timing, the find's ledger row or
 * the moment's own span. The model is told neither and has nowhere to put one.
 *
 * FINDING THE FILM'S LINES: by words and by meaning, both, fused by rank —
 * the house rule for retrieval (06-FOOTAGE-SYSTEM.md, src/assemble.ts). A
 * film is a few dozen lines, so they are embedded with the question rather
 * than indexed; when the embedder doesn't answer, words alone.
 */

import { ownLine } from "./film-plan.ts";
import type { Env } from "./env.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { Find } from "./film-crew.ts";
import { findMaterial, fuseByRank } from "./assemble.ts";
import { bm25 } from "./bm25.ts";
import { embed } from "./embeddings.ts";
import { judge } from "./judge.ts";
import { judgeAll, PER_ASK } from "./ask.ts";

/** Where a line is: the receipt that goes with it. */
export type Receipt =
  | { kind: "film"; section: string; sceneTitle: string; shot: number; atS: number }
  | { kind: "find"; section: string; sceneTitle: string; shot: number; url: string; source: string; atS: number }
  | { kind: "footage"; sourceId: string; sourceTitle: string; atMs: number };

export interface Passage {
  id: string;
  quote: string;
  receipt: Receipt;
}

export interface FilmLine {
  /** The sentence that does the backing, rebuilt from our text; null for a line that is only near. */
  line: string | null;
  quote: string;
  /** The judge's one line on what it establishes. Never a quote. */
  why: string | null;
  receipt: Receipt;
}

export interface FilmAnswer {
  question: string;
  lines: FilmLine[];
  nearby: FilmLine[];
  /** The judge couldn't be reached: nothing was checked. */
  unchecked: boolean;
}

/** How many of the film's own lines the judge reads, beside the library's. */
export const FILM_PER_ASK = 6;

/** Every line said in the film, and every find's verified words, as passages with their receipts. */
export function filmPassages(film: ComputedFilm, finds: Find[]): Passage[] {
  const out: Passage[] = [];
  for (const s of film.sections) {
    s.blocks.forEach((b, i) => {
      /* Your narration only. A shot "in their words" carries a description
         of what the source says ("The broadcast commentary, 30 seconds")
         until Scout finds it, and a description is not a line anybody said;
         the words arrive with the find, below. */
      const said = ownLine(b) && b.sound.text.trim();
      if (said) out.push({ id: `line:${s.id}:${i}`, quote: b.sound.text.trim(), receipt: { kind: "film", section: s.id, sceneTitle: s.title, shot: i + 1, atS: b.startS } });
    });
  }
  for (const f of finds) {
    const s = film.sections.find((x) => x.id === f.ref.section);
    if (!s || !f.quote.trim()) continue;
    out.push({
      id: `find:${f.ledgerId}`,
      quote: f.quote.trim(),
      receipt: { kind: "find", section: s.id, sceneTitle: s.title, shot: f.ref.i + 1, url: f.url, source: [f.title, f.channel].filter(Boolean).join(" · ") || f.url, atS: f.startS },
    });
  }
  return out;
}

const cosine = (a: number[], b: number[]) => {
  let d = 0, x = 0, y = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; }
  return x && y ? d / Math.sqrt(x * y) : 0;
};

/**
 * The film's passages nearest the question: by words (BM25) and by meaning
 * (cosine against the question's embedding), each ranking its own, fused by
 * rank. `vectors` is the question's then each passage's, or null when the
 * embedder gave nothing — then words alone. PURE.
 */
export function rankPassages(question: string, passages: Passage[], vectors: number[][] | null, n = FILM_PER_ASK): Passage[] {
  const words = bm25(passages, question, (p) => `${p.quote} ${p.receipt.kind === "footage" ? p.receipt.sourceTitle : p.receipt.sceneTitle}`).map((r) => r.item);
  const lists = [words];
  if (vectors && vectors.length === passages.length + 1) {
    const [q, ...ps] = vectors;
    /* The nearest few, as the library's index returns its top few: no
       similarity floor is invented here, because the judge — not a number —
       decides what answers the question. */
    lists.push(passages.map((p, i) => ({ p, s: cosine(q, ps[i]) })).sort((a, b) => b.s - a.s).slice(0, n).map((x) => x.p));
  }
  return fuseByRank(lists.filter((l) => l.length), (p) => p.id).slice(0, n);
}

/** What ask needs from the world, passed in so a test can stand in for each. */
export interface AskDeps {
  embed: (env: Env, texts: string[]) => Promise<number[][] | null>;
  material: typeof findMaterial;
  judge: typeof judge;
}
const REAL: AskDeps = { embed, material: findMaterial, judge };

/** Answer a question from the film, its finds and the person's footage, in one judging call. */
export async function askFilm(env: Env, userId: string, film: ComputedFilm, finds: Find[], question: string, deps: AskDeps = REAL): Promise<FilmAnswer> {
  const q = question.trim();
  const none: FilmAnswer = { question: q, lines: [], nearby: [], unchecked: false };
  if (!q) return none;

  const passages = filmPassages(film, finds);
  const [vectors, found] = await Promise.all([
    passages.length ? deps.embed(env, [q, ...passages.map((p) => p.quote)]).catch(() => null) : Promise.resolve(null),
    deps.material(env, userId, q, PER_ASK).catch(() => ({ moments: [], how: "words" as const })),
  ]);
  const fromFilm = rankPassages(q, passages, vectors);
  /* The library's "recent" fallback is refused, as Ask refuses it: the most
     recent moments are what retrieval returns when nothing matched, and
     handing those back as an answer is the lie this is most able to tell. */
  const fromFootage: Passage[] = found.how === "recent" ? [] : found.moments.map((m) => ({
    id: `footage:${m.id}`,
    quote: m.quote,
    receipt: { kind: "footage", sourceId: m.source_id, sourceTitle: m.source_title || "Untitled", atMs: m.start_ms },
  }));
  const all = [...fromFilm, ...fromFootage];
  if (!all.length) return none;

  const judged = await judgeAll(env, q, all, deps.judge);
  const line = (p: Passage, j: { line: string | null; why: string | null } | undefined): FilmLine => ({ line: j?.line ?? null, quote: p.quote, why: j?.why ?? null, receipt: p.receipt });
  return {
    question: q,
    lines: judged.backs.map((x) => line(x.item, x.j)),
    nearby: judged.near.map((x) => line(x.item, x.j)),
    unchecked: judged.unchecked,
  };
}

/**
 * The sentence above the lines — the four states Ask has in the room
 * (src/ask.ts, answerLead), which read almost the same and mean different
 * things, so none of them may collapse into another. No score: invariant 3.
 */
export function filmAnswerLead(a: FilmAnswer): string {
  if (a.unchecked) {
    return a.nearby.length ? "Found these, but couldn’t check them against the question." : "Couldn’t check the video or your footage just now.";
  }
  if (a.lines.length) return a.lines.length === 1 ? "One line says it." : `${a.lines.length} lines say it.`;
  if (a.nearby.length) return "Nothing in the video or your footage says that. These are the nearest things to it.";
  return "Nothing in the video or your footage is about that.";
}
