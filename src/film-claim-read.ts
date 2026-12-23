/**
 * THE SCRIPT, READ FOR CLAIMS SAID IN PLAIN WORDS.
 *
 * `src/film-claim-looks.ts` points at lines with a year, a figure, a
 * "first" or someone's words in them, by pattern, for nothing. Its header
 * says what that misses: "the river used to run clear" claims something
 * and has none of those. This is that half.
 *
 * WHAT IT DOES. On a press, the film's spoken lines go to a model once, in
 * order, numbered. It answers with the numbers of the lines that state
 * something about the world a viewer could check, and one of four kinds
 * for each. Those lines join "Might be claims" under To do, each with the
 * sentence for its kind. Nothing is marked: the person still says which
 * are claims, exactly as with the pattern's.
 *
 * WHAT HOLDS IT.
 *
 *   - Patterns first (CLAUDE.md): a line the patterns already point at is
 *     never asked about. It is in the prompt, because a claim is read in
 *     its place, and what the model says about it is thrown away.
 *   - A closed answer. Numbers that were sent, each once, each with a kind
 *     from the list; anything else and the whole answer is refused, nothing
 *     is recorded and the page says nothing came back. No words of the
 *     model's reach a person: the reason shown is ours, chosen by the kind
 *     (invariant 3: a reason, and never a score).
 *   - No time, no length (invariant 2): it answers with line numbers.
 *   - Read once (invariant 5). Every line asked about is written down with
 *     the words it had, a claim or not, so a second press reads only what
 *     is new or rewritten. A press with nothing to read calls nobody.
 *   - "Not a claim" holds as it does for the pattern's lines, and a line
 *     somebody has decided about is not asked about.
 *
 * WHAT NOTHING HOLDS IT TO. That it finds every claim, or that what it
 * points at is one. There is a small labelled set (eval/claim-read.jsonl)
 * that the first run reads on the real model and reports, and no gate on
 * it: a miss leaves the film where it was before this existed, and a wrong
 * pointer costs one press of "Not a claim". 12-DEFERRED has the argument.
 */

import { hasWords } from "./film-plan.ts";
import { wasTruncated } from "./llm.ts";
import type { Env } from "./env.ts";
import { callRouted } from "./breaker.ts";
import { assistantText, usageTokens } from "./grounding.ts";
import { resolveFor } from "./models.ts";
import { jsonIn } from "./sketch-draw.ts";
import { meter } from "./usage.ts";
import { claimLooks } from "./film-claim-looks.ts";
import type { ComputedFilm, SectionRule } from "./film-plan.ts";

export const CLAIM_READ_VERSION = "claim-read-1";

/** What a line can be said to claim, and the sentence the page gives for each. */
export const CLAIM_KINDS = ["happened", "is", "cause", "compare"] as const;
export type ClaimKind = (typeof CLAIM_KINDS)[number];
export const KIND_SAYS: Record<ClaimKind, string> = {
  happened: "It says something happened.",
  is: "It states how something is, as a fact.",
  cause: "It says one thing led to another.",
  compare: "It compares two things.",
};

/** The most lines sent in one call, and the most calls one press makes. A longer film is read over more presses, and the page says how many lines are left. */
export const READ_LINES = 150;
export const READ_CALLS = 3;
/** Rows written in one statement: six values each, under the database's hundred. */
export const WRITE_LOT = 16;
/** Room for an answer about a full call's lines, and for a model that thinks first. */
export const CLAIM_READ_TOKENS = 6000;

export const CLAIM_READ_SCHEMA = {
  name: "claim_read",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["claims"],
    properties: {
      claims: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["n", "kind"],
          properties: { n: { type: "integer" }, kind: { type: "string", enum: [...CLAIM_KINDS] } },
        },
      },
    },
  },
} as const;

export function claimReadSystem(): string {
  return [
    "You are given the lines of a script that one person will say aloud over pictures, numbered, in order.",
    "Point at the lines that state something about the world that a viewer could check and that could turn out to be wrong.",
    "For each, give one kind:",
    "  happened — something took place: an event, what someone or something did.",
    "  is       — how something is or was: a state of things, stated as fact.",
    "  cause    — one thing led to, caused or prevented another.",
    "  compare  — two things measured against each other: more, less, the same, better, worse.",
    "Do not point at:",
    "- what the speaker feels, likes, believes or hopes;",
    "- what the speaker did or saw themselves, which only they can know;",
    "- questions, instructions, greetings, and lines that only move the script along;",
    "- figures of speech and jokes.",
    "A line that mixes a checkable statement with any of those is pointed at.",
    "Judge each line where it stands: what came before can make it a statement about the world, or show that it is not one.",
    "Answer only for lines that qualify, each at most once. An empty list is a good answer when none do.",
    'Answer with JSON only: {"claims": [{"n": <line number>, "kind": "happened" | "is" | "cause" | "compare"}]}.',
  ].join("\n");
}

export function claimReadUser(lines: readonly string[]): string {
  return ["LINES:", ...lines.map((t, k) => `${k + 1}: ${t.replace(/\s+/g, " ").trim()}`)].join("\n");
}

/**
 * The model's answer, for `count` lines sent: the kind of each line it
 * pointed at, by the line's place from 0. Closed: an answer that isn't the
 * schema's, a number that wasn't sent, a number twice or a kind not on the
 * list refuses the whole answer (null).
 */
export function readClaimAnswer(response: unknown, count: number): Map<number, ClaimKind> | null {
  const text = assistantText(response) || (typeof response === "string" ? response : "");
  const given = response && typeof response === "object" && typeof (response as { response?: unknown }).response === "object" ? (response as { response: unknown }).response : null;
  const o = (text.trim() ? jsonIn(text) : given) as { claims?: unknown } | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.claims) || Object.keys(o).some((k) => k !== "claims")) return null;
  const out = new Map<number, ClaimKind>();
  for (const c of o.claims as Array<Record<string, unknown>>) {
    if (!c || typeof c !== "object" || Object.keys(c).some((k) => k !== "n" && k !== "kind")) return null;
    if (!Number.isInteger(c.n) || (c.n as number) < 1 || (c.n as number) > count) return null;
    if (!(CLAIM_KINDS as readonly unknown[]).includes(c.kind)) return null;
    if (out.has((c.n as number) - 1)) return null;
    out.set((c.n as number) - 1, c.kind as ClaimKind);
  }
  return out;
}

/** What has been read: by shot ("section:index"), the words the line had, and what was said of them — a kind, or null for not a claim. */
export type ClaimReads = ReadonlyMap<string, ReadonlyMap<string, ClaimKind | null>>;

export async function claimReads(db: D1Database, projectId: string): Promise<Map<string, Map<string, ClaimKind | null>>> {
  const { results } = await db.prepare("SELECT shot, said, kind FROM film_claim_reads WHERE project_id = ?").bind(projectId).all<{ shot: string; said: string; kind: string }>();
  const out = new Map<string, Map<string, ClaimKind | null>>();
  for (const r of results ?? []) (out.get(r.shot) ?? out.set(r.shot, new Map()).get(r.shot)!).set(r.said, (CLAIM_KINDS as readonly string[]).includes(r.kind) ? (r.kind as ClaimKind) : null);
  return out;
}

/** What was read, as "Might be claims" takes it: by shot and words, the sentence for the kind, or null for a line read as not a claim. */
export function readWhys(reads: ClaimReads): Map<string, Map<string, string | null>> {
  return new Map([...reads].map(([shot, by]) => [shot, new Map([...by].map(([said, kind]) => [said, kind ? KIND_SAYS[kind] : null]))]));
}

/** One spoken line of the film, in film order. */
interface Spoken {
  shot: string;
  text: string;
  /** Somebody has to be asked about it: nobody has decided, the patterns don't point at it, and it hasn't been read in these words. */
  ask: boolean;
}

/**
 * The film's spoken lines in order, each marked with whether it is still to
 * be read: not decided about (a claim rule of any kind on its shot), not
 * refused in these words, not pointed at by a pattern, and not read in
 * these words already.
 */
export function spokenLines(film: ComputedFilm, rules: SectionRule[], refused: ReadonlyMap<string, ReadonlySet<string>>, reads: ClaimReads): Spoken[] {
  const decided = new Set(rules.filter((r) => r.kind === "claim" && r.block !== undefined).map((r) => `${r.section}:${r.block}`));
  const out: Spoken[] = [];
  for (const s of film.sections)
    s.blocks.forEach((b, i) => {
      if (!hasWords(b) || !b.sound.text.trim()) return;
      const shot = `${s.id}:${i}`;
      const ask = !decided.has(shot) && !refused.get(shot)?.has(b.sound.text) && claimLooks(b.sound.text) === null && !reads.get(shot)?.has(b.sound.text);
      out.push({ shot, text: b.sound.text, ask });
    });
  return out;
}

/** How many lines are still to be read. */
export const unreadCount = (lines: readonly Spoken[]): number => lines.filter((l) => l.ask).length;

type Ask = (system: string, user: string) => Promise<unknown>;

export type ClaimReadDone = { read: number; found: number; left: number } | { problem: keyof typeof READ_PROBLEMS };

export const READ_PROBLEMS = {
  away: "The reader couldn’t be reached, so no line was read. Try again in a minute.",
  nothing: "Nothing usable came back, so no line was read. Try again.",
} as const;

/**
 * Read what is still to be read, the model as a function so it can be run
 * without one. The lines go in runs of `READ_LINES`, each run whole and in
 * order so a line is read where it stands; a run with nothing to ask about
 * is not sent. Each run that comes back is written down before the next is
 * sent, so a failure part-way keeps what was read. `write` is handed the
 * lines of one run that were asked about, each with its kind or null.
 */
export async function readClaimsWith(ask: Ask, lines: readonly Spoken[], write: (rows: Array<{ shot: string; said: string; kind: ClaimKind | null }>) => Promise<void>): Promise<ClaimReadDone> {
  let read = 0, found = 0, calls = 0;
  for (let from = 0; from < lines.length && calls < READ_CALLS; from += READ_LINES) {
    const run = lines.slice(from, from + READ_LINES);
    if (!run.some((l) => l.ask)) continue;
    calls++;
    let raw: unknown;
    try {
      raw = await ask(claimReadSystem(), claimReadUser(run.map((l) => l.text)));
    } catch {
      if (read) break;
      return { problem: "away" };
    }
    const kinds = readClaimAnswer(raw, run.length);
    if (!kinds) {
      if (read) break;
      return { problem: "nothing" };
    }
    const rows = run.map((l, k) => ({ l, k })).filter((x) => x.l.ask).map((x) => ({ shot: x.l.shot, said: x.l.text, kind: kinds.get(x.k) ?? null }));
    await write(rows);
    read += rows.length;
    found += rows.filter((r) => r.kind).length;
  }
  return { read, found, left: unreadCount(lines) - read };
}

/** Read a film's unread lines with the classifying model, metered, and write down what it said. */
export async function readClaims(env: Env, userId: string, projectId: string, lines: readonly Spoken[], now = Date.now()): Promise<ClaimReadDone> {
  const model = resolveFor("classify", env);
  return readClaimsWith(
    async (system, user) => {
      const ask = (room: number) => callRouted(env, "classify", model, { system, user, maxTokens: room, schema: CLAIM_READ_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: CLAIM_READ_VERSION, where: "claim-read" });
      let out = await ask(CLAIM_READ_TOKENS);
      /* CUT OFF BEFORE IT FINISHED: once more, with twice the room — what Sketch does (src/sketch-draw.ts). The real run on the models found this one in two of four runs: a model that thinks first spent the whole allowance thinking, and the press said the answer couldn't be read. A cut-off answer is never cached, so the second ask is a real one. */
      if (wasTruncated(usageTokens(out.raw).tokensOut, CLAIM_READ_TOKENS)) out = await ask(CLAIM_READ_TOKENS * 2);
      const used = usageTokens(out.raw);
      await meter(env.DB, { user_id: userId, job_type: "pass", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: model.provider === "anthropic" ? "anthropic" : "workers-ai", outcome: "found" }).catch(() => undefined);
      return out.raw;
    },
    lines,
    async (rows) => {
      /* In lots a statement's hundred values allow: six to a row, sixteen rows. */
      for (let k = 0; k < rows.length; k += WRITE_LOT) {
        const lot = rows.slice(k, k + WRITE_LOT);
        await env.DB.prepare(`INSERT OR REPLACE INTO film_claim_reads (project_id, shot, said, kind, model, at) VALUES ${lot.map(() => "(?, ?, ?, ?, ?, ?)").join(", ")}`)
          .bind(...lot.flatMap((r) => [projectId, r.shot, r.said, r.kind ?? "", `${model.id} ${CLAIM_READ_VERSION}`, now]))
          .run();
      }
    },
  );
}

/** A press's outcome as the address carries it back to the page ("12-3-0", or a problem's name), and read off it again. Anything else reads as nothing. */
export const doneParam = (d: ClaimReadDone): string => ("problem" in d ? d.problem : `${d.read}-${d.found}-${d.left}`);
export function doneFrom(v: string | undefined): { says: string; problem: boolean } | null {
  if (!v) return null;
  if (Object.hasOwn(READ_PROBLEMS, v)) return { says: READ_PROBLEMS[v as keyof typeof READ_PROBLEMS], problem: true };
  const m = /^(\d{1,4})-(\d{1,4})-(\d{1,5})$/.exec(v);
  return m && Number(m[2]) <= Number(m[1]) ? { says: readSays({ read: Number(m[1]), found: Number(m[2]), left: Number(m[3]) }), problem: false } : null;
}

/** What the page offers while lines are unread. */
export const READ_PRESS = "Read them for claims";
export const READ_WHAT = "A line can claim something in plain words, with none of those in it. Aldershot can read the script for them. It marks nothing: what it finds is listed here for you to mark or dismiss.";
export const unreadSays = (n: number): string => `${n} ${n === 1 ? "line hasn’t" : "lines haven’t"} been read.`;

/** What the page says after a press. */
export function readSays(d: { read: number; found: number; left: number }): string {
  if (!d.read) return "Every line has been read already.";
  const lines = `${d.read} ${d.read === 1 ? "line" : "lines"} read`;
  const found = d.found === 0 ? "none of them reads as a claim" : d.found === 1 ? "one might be a claim, and is listed here" : `${d.found} might be claims, and are listed here`;
  return `${lines}: ${found}.${d.left ? ` ${d.left} more ${d.left === 1 ? "is" : "are"} still to read.` : ""}`;
}
