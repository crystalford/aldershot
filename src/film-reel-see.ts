/**
 * WHAT EACH SHOT OF AN OLD FILM SHOWS, AND WHICH SUIT EACH LINE
 * (decision 64 in docs/handoff/13-DECISIONS.md).
 *
 * WHAT WAS MISSING. Everything in the product that picks footage picks it by
 * words: a person's own by what was said in it, Scout's by a transcript or
 * an article, an archive's by its title. The shots of an old film
 * (src/film-reels.ts) have none. They were sorted by how sharp and steady
 * they are, and a perfect dust cloud looked like any other sharp shot.
 *
 * TWO STEPS, ONE PRESS, on the person's own Claude key.
 *
 *   SEEING. One still a shot, in lots, each answered with a plain line of
 *   what is in it, how close it is, and whether there is writing on it. Kept
 *   with the film: a shot is looked at once (invariant 5).
 *
 *   CHOOSING. The film's lines, in order, against those descriptions: up to
 *   a few shots for each, in the order they would cut, and why each. No
 *   picture is sent again. A line nothing fits gets nothing, and the page
 *   says so (invariant 4).
 *
 * NOTHING IS PUT IN THE FILM. A pick is an offer with its reason beside it
 * and the same "Use this shot" as every other one.
 *
 * WHAT HOLDS IT. It answers with the numbers it was sent, never a time
 * (invariant 2): where a shot starts was measured. The answers are closed:
 * a number that wasn't sent refuses that lot, and a shot is picked for one
 * line only. It is told to say what is there and never who.
 *
 * TWO WAYS IT COULD HAVE GONE WRONG QUIETLY, and why this doesn't go through
 * src/breaker.ts. The call cache's address is the words of a call and leaves
 * its pictures out, so two lots of stills under one set of words would share
 * an answer. And a provider that is down is swapped there for another, which
 * here is a model that can't see. This asks Claude or nobody.
 *
 * WHAT IT CAN SPEND is held by the ledger and not by a guess: before each lot
 * the job adds up what its calls have cost, and stops at SEE_MOST_USD.
 */
import type { Env } from "./env.ts";
import { hasWords, type ComputedFilm } from "./film-plan.ts";
import { judgeShots, type JudgedShot, type ReelShot } from "./film-reels.ts";
import { assistantText, usageTokens } from "./grounding.ts";
import { callReason, ModelCallFailed } from "./llm.ts";
import { resolveFor } from "./models.ts";
import { jsonIn } from "./sketch-draw.ts";
import { meter, PRICES } from "./usage.ts";
import { keepError } from "./site-errors.ts";

/** Stills in one call. */
export const SEE_LOT = 30;
/** What one press may spend looking before it stops, in dollars: the lot that crosses it is the last. */
export const SEE_MOST_USD = 0.6;
const SEE_ROOM = 5000, PICK_ROOM = 9000;
/** The most shots offered for a line, and how long each needs on screen. */
export const PICKS_MOST = 4, PICK_LEAST_S = 1.25;
const SAYS_MOST = 160;

export const SIZES = ["wide", "middle", "close"] as const;
export type Size = (typeof SIZES)[number];
export interface Seen {
  says: string;
  size: Size;
  /** There is writing on it: a title, a sign, a headline. */
  words: boolean;
}
export interface Pick {
  /** The shot, by where it starts in the film. */
  from: number;
  why: string;
}
/** What is kept with the film: what each shot shows, by where it starts; what was picked for each of the film's shots, with the line it was picked for; and what the looking cost. */
export interface ReelSeen {
  seen: Record<string, Seen>;
  picks: Record<string, { said: string; picks: Pick[] }> | null;
  usd: number;
}
export const NOT_SEEN: ReelSeen = { seen: {}, picks: null, usd: 0 };

// ── seeing ──────────────────────────────────────────────────────────────

export const SEE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["shots"],
  properties: {
    shots: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["n", "sees", "size", "writing"],
        properties: { n: { type: "integer" }, sees: { type: "string" }, size: { type: "string", enum: [...SIZES] }, writing: { type: "boolean" } },
      },
    },
  },
} as const;

export function seeSystem(): string {
  return [
    "You are logging the shots of an old film for an editor who can't see them. You are given one still from each shot, each with its number.",
    "For each, say what is in it in one plain line of at most 18 words, the way an editor would search for it: the thing itself first, then what it is doing, then where.",
    "  sees    — what a viewer would see. Name things exactly: a horse-drawn plough, a boarded-up shop, a wall of dust over a farmhouse.",
    "  size    — wide: a place, with anything in it small. middle: a person, animal or machine, whole or nearly. close: a part of something.",
    "  writing — true when there are words to read in it: a title, a sign, a headline. Then say in the line what they read, if they can be read.",
    "Say only what is there. Where you can't tell, say what it looks like and that it isn't clear: \"a dark field, unclear\".",
    "Never say who a person is, or guess at it, their health, or what they feel. A man, a woman, a child, a crowd is enough, with what they are doing.",
    "Don't say what film it is, what year, or what it stands for. The editor decides that.",
    "Answer for every number you were given, once.",
  ].join("\n");
}

/** What came back for one lot: by number. Closed: a number that wasn't sent, a number twice or anything not in the schema refuses the lot. A number left out is a shot not seen yet. */
export function readSees(raw: unknown, sent: readonly number[]): Map<number, Seen> | null {
  const text = assistantText(raw);
  const o = (text.trim() ? jsonIn(text) : null) as { shots?: unknown } | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.shots)) return null;
  const out = new Map<number, Seen>();
  for (const s of o.shots as Array<Record<string, unknown>>) {
    if (!s || typeof s !== "object" || !sent.includes(s.n as number) || out.has(s.n as number)) return null;
    if (typeof s.sees !== "string" || !(SIZES as readonly unknown[]).includes(s.size) || typeof s.writing !== "boolean") return null;
    const says = plain(s.sees);
    if (says) out.set(s.n as number, { says, size: s.size as Size, words: s.writing });
  }
  return out;
}
const plain = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, SAYS_MOST);

// ── choosing ────────────────────────────────────────────────────────────

/** One spoken or written line of the film, and how long it is up for. */
export interface PickLine {
  /** The film's shot, "section:index". */
  at: string;
  said: string;
  secs: number;
}
export const linesOf = (film: ComputedFilm): PickLine[] =>
  film.sections.flatMap((s) => s.blocks.map((b, i) => ({ at: `${s.id}:${i}`, said: b.sound.text.trim(), secs: b.dur, has: hasWords(b) })).filter((l) => l.has && l.said)).map(({ at, said, secs }) => ({ at, said, secs }));
export const roomFor = (secs: number): number => Math.max(1, Math.min(PICKS_MOST, Math.floor(secs / PICK_LEAST_S)));

export const PICK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lines"],
  properties: {
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["line", "shots"],
        properties: {
          line: { type: "integer" },
          shots: { type: "array", items: { type: "object", additionalProperties: false, required: ["n", "why"], properties: { n: { type: "integer" }, why: { type: "string" } } } },
        },
      },
    },
  },
} as const;

export function pickSystem(): string {
  return [
    "You are the editor of a short film. You have its lines, in order, each with how many seconds it lasts and how many shots there is room for. And you have the log of an old film: every usable shot, by number, with what is in it, how close it is, how long it runs and how it moves.",
    "Choose the shots for each line, in the order they should cut.",
    "How to choose:",
    "- Read all the lines first. The shots have to tell the story in order with the sound off: how things were, what changed, what it did.",
    "- A shot is there for what it adds. Showing the very thing the line names is often right and often flat. A line about something being held can want the thing that was about to be lost; a line about people leaving can want the empty place.",
    "- Next to each other, shots should differ: a wide after a close, a still one after a moving one, unless the likeness is the point. Building up, let them get closer or busier. After something large, hold one long shot.",
    "- Give a strong image room. One shot on a line that needs weight is better than three.",
    "- Prefer a shot that moves, or that something moves in. Use a shot with writing only when the writing says something the line needs.",
    "- Never stretch. If nothing in the log fits a line, give it an empty list: something else will be put there. A loosely related shot is worse than none.",
    "- Use a shot once in the whole film.",
    "For each shot say why it is there in one plain sentence of at most 20 words, about what the viewer sees and what it does next to the line. No praise.",
    "Answer for every line, by its number.",
  ].join("\n");
}

const moveWord = (s: JudgedShot): string => (/view moves/.test(s.why) ? "the view moves" : /lot of movement/.test(s.why) ? "a lot moves" : /something moves/.test(s.why) ? "something moves" : "still");
export function pickUser(lines: readonly PickLine[], shots: ReadonlyArray<JudgedShot & { seen: Seen }>): string {
  return [
    "THE LINES:",
    ...lines.map((l, i) => `${i + 1}. (${l.secs.toFixed(1)}s, room for ${roomFor(l.secs)}) ${l.said.replace(/\s+/g, " ")}`),
    "",
    "THE LOG:",
    ...shots.map((s) => `${s.n}: ${s.seen.says} [${s.seen.size}, ${s.secs.toFixed(1)}s, ${moveWord(s)}${s.seen.words ? ", has writing" : ""}${s.band === "long" ? ", poor quality" : ""}]`),
  ].join("\n");
}

/** What was picked, by line from 0. Closed as the seeing is: a line or a shot that wasn't sent refuses it. More than there is room for is cut to it, and a shot picked twice stays where it was picked first. */
export function readPicks(raw: unknown, lines: readonly PickLine[], shots: ReadonlyArray<{ n: number; from: number }>): Array<Pick[]> | null {
  const text = assistantText(raw);
  const o = (text.trim() ? jsonIn(text) : null) as { lines?: unknown } | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.lines)) return null;
  const by = new Map(shots.map((s) => [s.n, s.from])), used = new Set<number>(), out: Array<Pick[] | null> = lines.map(() => null);
  for (const l of o.lines as Array<Record<string, unknown>>) {
    const i = (l?.line as number) - 1;
    if (!Number.isInteger(i) || i < 0 || i >= lines.length || out[i] || !Array.isArray(l.shots)) return null;
    const picks: Pick[] = [];
    for (const s of l.shots as Array<Record<string, unknown>>) {
      if (!s || !by.has(s.n as number) || typeof s.why !== "string") return null;
      if (used.has(s.n as number) || picks.length >= roomFor(lines[i].secs)) continue;
      used.add(s.n as number);
      picks.push({ from: by.get(s.n as number)!, why: plain(s.why) });
    }
    out[i] = picks;
  }
  /* Every line has to have been answered: a line it forgot is not a line nothing fits. */
  return out.every((x) => x !== null) ? (out as Array<Pick[]>) : null;
}

// ── the job ─────────────────────────────────────────────────────────────

export class NoSee extends Error {}
export const SEE_PROBLEMS = {
  key: "This runs on your own Claude key, and there isn’t one connected.",
  gone: "That film isn’t here any more.",
  nothing: "Claude’s answer couldn’t be used. What was seen before that is kept. Press it again to go on.",
  picks: "Every shot was looked at. Claude’s picks couldn’t be used. Press it again to pick.",
  lines: "This film has no lines to pick for yet.",
} as const;
export const seeSpent = (seen: number, all: number): string => `It stopped at its spending limit with ${seen} of ${all} shots looked at. Press it again to go on.`;

/** About what a press costs, in cents, said before it is pressed: rounded up to the next five. */
export function seeCents(toSee: number, all: number): number {
  const usd = (toSee * 150 * PRICES.usd_per_m_anthropic_in + toSee * 50 * PRICES.usd_per_m_anthropic_out + (all * 32 + 1500) * PRICES.usd_per_m_anthropic_in + 4500 * PRICES.usd_per_m_anthropic_out) / 1e6;
  return Math.max(5, Math.ceil((usd * 100) / 5) * 5);
}

export type SeeAsk = (what: "see" | "pick", system: string, user: string, images?: Array<{ name: string; mime: string; base64: string }>) => Promise<unknown>;

export function readSeen(json: string | null): ReelSeen {
  if (!json) return NOT_SEEN;
  try {
    return { ...NOT_SEEN, ...(JSON.parse(json) as ReelSeen) };
  } catch {
    return NOT_SEEN;
  }
}
/** What was picked for one of the film's shots, while its line still says what it was picked for: null when nothing has been, or the line has changed. */
export function picksFor(r: ReelSeen, at: string, said: string): Pick[] | null {
  const p = r.picks?.[at];
  return p && p.said === said.trim() ? p.picks : null;
}

const base64 = (b: Uint8Array): string => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Every shot not looked at yet, looked at; then shots picked for each line. What is learned is written down after each lot, so a stop part-way keeps it. */
export async function runSee(env: Env, userId: string, projectId: string, reelId: string, film: ComputedFilm, jobId: string, say: (what: string, done: number, of: number) => Promise<void> = async () => undefined, asks?: SeeAsk): Promise<void> {
  const db = env.DB;
  const row = await db
    .prepare("SELECT r.shots, r.sees, r.stills_key FROM film_reels r JOIN v2_projects p ON p.id = r.project_id WHERE r.id = ? AND r.project_id = ? AND p.user_id = ? AND p.deleted_at IS NULL")
    .bind(reelId, projectId, userId)
    .first<{ shots: string | null; sees: string | null; stills_key: string | null }>();
  if (!row?.shots || !row.stills_key) throw new NoSee(SEE_PROBLEMS.gone);
  if (!asks && !env.OWN_ANTHROPIC_KEY?.trim()) throw new NoSee(SEE_PROBLEMS.key);
  const ask: SeeAsk = asks ?? (async (what, system, user, images) => {
    /* Looking is many small answers, on the working model with little thinking; choosing is one judgement over all of it, on the best there is. */
    const at = resolveFor(what === "see" ? "stage" : "scene", env), model = what === "see" && at.provider === "anthropic" ? { ...at, effort: "low" as const } : at;
    if (model.provider !== "anthropic") throw new NoSee(SEE_PROBLEMS.key);
    const out = await callReason(env as never, model, { system, user, maxTokens: what === "see" ? SEE_ROOM : PICK_ROOM, schema: (what === "see" ? SEE_SCHEMA : PICK_SCHEMA) as unknown as Record<string, unknown>, ...(images?.length ? { images } : {}) }, { where: `reel-${what}` });
    const used = usageTokens(out.raw);
    await meter(db, { user_id: userId, job_type: "pass", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: "anthropic", outcome: "found" }).catch(() => undefined);
    return out.raw;
  });
  const shots = judgeShots(JSON.parse(row.shots) as ReelShot[]);
  const kept: ReelSeen = structuredClone(readSeen(row.sees)), before = kept.usd;
  const spent = async (): Promise<number> => (await db.prepare("SELECT SUM(cost_usd) AS usd FROM model_calls WHERE job_id = ?").bind(jobId).first<{ usd: number | null }>().catch(() => null))?.usd ?? 0;
  const write = async (): Promise<void> => {
    kept.usd = Math.round((before + (await spent())) * 10000) / 10000;
    await db.prepare("UPDATE film_reels SET sees = ? WHERE id = ?").bind(JSON.stringify(kept), reelId).run();
  };
  const refuse = async (what: string, raw: unknown, says: string): Promise<never> => {
    await keepError(db, { where: `job film-reel-${what}`, message: `an answer that couldn't be used: ${assistantText(raw).slice(0, 200)}`, userId });
    throw new NoSee(says);
  };

  const todo = shots.filter((s) => s.still && !kept.seen[String(s.from)]);
  if (todo.length) {
    const file = await env.MEDIA.get(row.stills_key);
    if (!file) throw new NoSee(SEE_PROBLEMS.gone);
    const bytes = new Uint8Array(await file.arrayBuffer());
    for (let i = 0; i < todo.length; i += SEE_LOT) {
      if ((await spent()) >= SEE_MOST_USD) throw new NoSee(seeSpent(shots.length - todo.length + i, shots.length));
      const lot = todo.slice(i, i + SEE_LOT);
      await say(`looking at the shots, ${Math.min(todo.length, i + 1)} of ${todo.length}`, i, todo.length + SEE_LOT);
      const raw = await ask("see", seeSystem(), `The numbers: ${lot.map((s) => s.n).join(", ")}.`, lot.map((s) => ({ name: `Shot ${s.n}`, mime: "image/jpeg", base64: base64(bytes.subarray(s.still![0], s.still![0] + s.still![1])) })));
      const got = readSees(raw, lot.map((s) => s.n));
      if (!got) return refuse("see", raw, SEE_PROBLEMS.nothing);
      for (const s of lot) { const v = got.get(s.n); if (v) kept.seen[String(s.from)] = v; }
      await write();
    }
  }

  const lines = linesOf(film);
  if (!lines.length) throw new NoSee(SEE_PROBLEMS.lines);
  await say("picking shots for each line", todo.length, todo.length + SEE_LOT);
  const log = shots.flatMap((s) => (kept.seen[String(s.from)] ? [{ ...s, seen: kept.seen[String(s.from)] }] : []));
  const raw = await ask("pick", pickSystem(), pickUser(lines, log));
  const picks = readPicks(raw, lines, log);
  if (!picks) { await write(); return refuse("pick", raw, SEE_PROBLEMS.picks); }
  kept.picks = Object.fromEntries(lines.map((l, i) => [l.at, { said: l.said, picks: picks[i] }]));
  await write();
}

/** What a stopped job says: its own sentence, or the provider's. */
export const seeStopped = (e: unknown): string => (e instanceof NoSee || e instanceof ModelCallFailed ? e.message : "Looking at the shots stopped before it finished. What was seen is kept. Press it again to go on.");
