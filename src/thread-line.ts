/**
 * A LINE FOR A SPACE TO CAMERA — what a thread adds up to, written to fit.
 *
 * The engine leaves twelve seconds to camera after each thread
 * (src/rules.ts, step 9), and until now that space arrived with an
 * instruction and nothing to say. The canvas's cut says what goes there:
 * "twelve seconds each, saying what a thread adds up to". This writes one,
 * when the person asks for it.
 *
 * HOW, which is the research's mechanism (src/line-gates.ts has the why):
 *
 *   1. code works out the most words the space holds;
 *   2. the model writes five lines, text only — it is never told a time and
 *      never gives one (invariant 2);
 *   3. code gates each, and the first that passes is the line;
 *   4. if none pass, the model is asked once more with what failed named;
 *   5. a second failure is "needs you": nothing is written, and the person
 *      is told what kept failing.
 *
 * WHAT THE WRITER IS GIVEN: what the video is about in the person's own
 * words with any genre word taken out (invariant 10, src/register.ts), the
 * thread's name, and what the thread's moments say. Nothing else — it does
 * not see the rest of the cut, so it cannot summarise a video it wasn't
 * asked about.
 *
 * WHAT IT IS NOT. Nothing checks that the footage backs the line (the
 * judge's gate isn't built), so the line is put in the box for the person
 * to read, change and say. It is theirs once they record it, and not
 * before.
 */

import type { Env } from "./env.ts";
import { callRouted } from "./breaker.ts";
import { assistantText, usageTokens } from "./grounding.ts";
import { resolveFor } from "./models.ts";
import { jsonIn } from "./sketch-draw.ts";
import { plainRegister } from "./register.ts";
import { meter } from "./usage.ts";
import { pickLine, wordBudget, whatFailed, type GateContext } from "./line-gates.ts";

export const THREAD_LINE_VERSION = "thread-line-1";
export const CANDIDATES = 5;
/** Room for the answer, and for a model that thinks first: at 8000, one thread in five was still cut off (scripts/probe-writers.ts, 10 Dec). */
export const THREAD_LINE_TOKENS = 16000;

export const THREAD_LINE_SCHEMA = {
  name: "thread_lines",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["lines"],
    properties: { lines: { type: "array", minItems: CANDIDATES, maxItems: CANDIDATES, items: { type: "string" } } },
  },
} as const;

export interface ThreadLineInput {
  /** What the video is about, as the person said it. */
  about: string;
  /** The thread's name, or "" when the cut's threads have none. */
  thread: string;
  /** What the thread's moments say, in the cut's order. */
  moments: string[];
  ctx: GateContext;
}

export function threadLineSystem(maxWords: number): string {
  return [
    "You write one thing for a person to say to their own camera, in their own video, at the end of a run of moments from their footage. It says what those moments add up to: the point they make together, which none of them says outright.",
    `Write ${CANDIDATES} different lines to choose from. Each is one or two plain spoken sentences, ${maxWords} words at most, in the first person where a person is needed.`,
    "Say it the way someone talking would. No questions left hanging, no promise of what comes next, no address to the viewer.",
    "Do not reuse the footage's own phrases: the viewer has just heard them. Do not start two lines the same way.",
    "Say only what the moments support. Add no fact, name, number or date that is not in them.",
    `Answer with JSON only: {"lines": [${CANDIDATES} strings]}.`,
  ].join("\n");
}

export function threadLineUser(input: ThreadLineInput, failed: string[] = []): string {
  const about = plainRegister(input.about).said.trim();
  return [
    about ? `The video is about: ${about}` : "",
    input.thread ? `This run of moments is the thread: ${input.thread}` : "",
    "The moments, in order:",
    ...input.moments.map((m, i) => `${i + 1}. ${m}`),
    /* What is already said to camera in this video, so a new line is a different one — and so asking again for the same space is a different question, with a different answer. */
    input.ctx.others.length ? `\nLines already in the video, which yours must not sound like:\n${input.ctx.others.map((o) => `- ${o}`).join("\n")}` : "",
    failed.length ? `\nYour last ${CANDIDATES} lines were all turned down. What was wrong: ${failed.join("; ")}. Write ${CANDIDATES} new ones that avoid it.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The model's answer as lines. Closed: anything that isn't a list of strings is none. */
export function readLines(response: unknown): string[] {
  const text = assistantText(response) || (typeof response === "string" ? response : "");
  const given = response && typeof response === "object" && typeof (response as { response?: unknown }).response === "object" ? (response as { response: unknown }).response : null;
  const o = (text.trim() ? jsonIn(text) : given) as { lines?: unknown } | null;
  if (!o || !Array.isArray(o.lines)) return [];
  return o.lines.filter((l): l is string => typeof l === "string" && l.trim().length > 0).slice(0, CANDIDATES);
}

export type ThreadLine =
  | { line: string; reason: string; tries: number }
  /** Two goes, nothing passed. What kept failing, for the person. */
  | { needsYou: string[] }
  /** The writer couldn't be reached or answered with nothing. */
  | { unreachable: true };

/** The sentence a person reads when a line couldn't be written to fit. */
export const NEEDS_YOU = "Nothing written fitted this space, so this one is yours to write.";
export const WRITER_AWAY = "The writer couldn't be reached. Try again in a minute.";
export const NOTHING_TO_GO_ON = "There are no moments before this space to say anything about.";

/** A block of the cut, as much of it as placing a line needs (src/blocks.ts). */
export interface BlockLike {
  id: string;
  origin: string;
  text: string;
  struck: boolean;
  end_ms: number;
  start_ms: number;
}

/** The space the engine leaves is twelve seconds (src/rules.ts, step 9). */
export const SPACE_S = 12;
/** The most moments a line is written about: a cut with no space before this one would otherwise hand the writer the whole video. */
export const THREAD_MOST = 8;
/** What the engine writes in a space it leaves: an instruction, with the thread's name in it. Not a line anybody says. */
const INSTRUCTION = /^What “(.+)” adds up to — twelve seconds, you, to camera\.$/;
/** A space's words when they are something to say, or "" when they are the engine's instruction or nothing. */
export const saidIn = (text: string | null): string => (text && !INSTRUCTION.test(text.trim()) ? text.trim() : "");

/**
 * What a line for this space is about, read off the cut's blocks as the
 * page shows them (so a cut of one video and a cut from the library are the
 * same question): what the footage says since the last space to camera, the
 * thread's name where the engine wrote one, how long the space is, and what
 * is already said to camera elsewhere — this space's own words among them,
 * so that asking again gets a different line. Footage that is struck isn't
 * in the cut and isn't read. Null when the block isn't a space to camera.
 */
export function spaceFor(blocks: BlockLike[], blockId: string): { moments: string[]; thread: string; slotS: number; others: string[] } | null {
  const at = blocks.findIndex((b) => b.id === blockId);
  if (at < 0 || blocks[at].origin !== "voice") return null;
  const moments: string[] = [];
  for (let i = at - 1; i >= 0 && blocks[i].origin === "footage" && moments.length < THREAD_MOST; i--) {
    if (!blocks[i].struck && blocks[i].text.trim()) moments.unshift(blocks[i].text.trim());
  }
  const me = blocks[at];
  const len = me.end_ms - me.start_ms;
  return {
    moments,
    thread: INSTRUCTION.exec(me.text.trim())?.[1] ?? "",
    slotS: len > 0 ? len / 1000 : SPACE_S,
    others: blocks.filter((b) => b.origin === "voice" && !b.struck).map((b) => saidIn(b.text)).filter(Boolean),
  };
}

type Ask = (system: string, user: string) => Promise<unknown>;

/** The loop, with the model as a function so it can be run without one. */
export async function writeThreadLineWith(ask: Ask, input: ThreadLineInput): Promise<ThreadLine> {
  const system = threadLineSystem(wordBudget(input.ctx.slotS, input.ctx.wpm));
  let failed: string[] = [];
  for (let tries = 1; tries <= 2; tries++) {
    const lines = readLines(await ask(system, threadLineUser(input, failed)));
    if (!lines.length) return { unreachable: true };
    const picked = pickLine(lines, input.ctx);
    if ("line" in picked) return { ...picked, tries };
    failed = whatFailed(picked.failures);
  }
  return { needsYou: failed };
}

/** Ask the director model, metered as a pass over the cut. Never throws: a model that fails is the writer being away. */
export async function writeThreadLine(env: Env, userId: string, input: ThreadLineInput): Promise<ThreadLine> {
  try {
    const model = resolveFor("direct", env);
    return await writeThreadLineWith(async (system, user) => {
      /*
       * ROOM TO THINK, NOT 2000. Asked for real for the first time (scripts/probe-writers.ts,
       * 10 Dec), the model spent all 2000 on thinking and every answer came back
       * cut off: five threads, five times "the writer couldn't be reached". The
       * answer is five short lines; the room is for a model that reasons before
       * it writes them. The same lesson src/plan.ts wrote down about 4000.
       */
      const out = await callRouted(env, "direct", model, { system, user, maxTokens: THREAD_LINE_TOKENS, schema: THREAD_LINE_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: THREAD_LINE_VERSION, where: "thread-line" });
      const used = usageTokens(out.raw);
      await meter(env.DB, { user_id: userId, job_type: "pass", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: model.provider === "anthropic" ? "anthropic" : "workers-ai", outcome: "found" }).catch(() => undefined);
      return out.raw;
    }, input);
  } catch {
    return { unreachable: true };
  }
}
