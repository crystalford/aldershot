/**
 * A REPLY THAT STREAMS: the conversation answering in words as they're
 * written, the way people expect a chat to.
 *
 * The upgrade list's sixth swing, first part. The film's conversation
 * answered what it recognised — a rule, a direction, a question about the
 * footage, each with its own careful path — and everything else with a
 * template, after a page reload. Those paths stay: they act, and what they
 * say comes with receipts. What they don't catch is now answered in
 * conversation, streamed: this file turns a model's stream, from either
 * provider, into one stream of text for the page.
 *
 * IT TALKS; IT DOESN'T ACT. The reply can say what the person could do and
 * the words that do it; it changes nothing (invariant 2's spirit: the model
 * never edits). And it is told the film as it stands, so it talks about the
 * person's film rather than films in general.
 */

import type { Env } from "./env.ts";
import { REASON_UPGRADE } from "./models.ts";
import { ANTHROPIC_VERSION } from "./llm.ts";

/** Claude for talking: quick enough to start at once, and good at it. */
export const ANTHROPIC_TALK = "claude-sonnet-5-5";
export const TALK_TOKENS = 900;
/**
 * The platform's model for talking: the quick one. The first real run talked
 * on the reasoning default (inkling) and the reply took 250 seconds to finish,
 * spent thinking where nobody sees it; glm-5.3 answered the drawing trial in
 * 1.9 s (src/models.ts). Thinking kept low, so a reply starts at once.
 */
export const TALK_PLATFORM = REASON_UPGRADE.id;
/** How long the stream may go quiet before the reply is called stopped. */
export const QUIET_MS = 30_000;

export interface TalkTurn {
  role: "user" | "assistant";
  content: string;
}

/** Text out of one line of a provider's event stream, or "" when the line carries none. */
export function deltaOf(line: string): string {
  const l = line.trim();
  if (!l.startsWith("data:")) return "";
  const body = l.slice(5).trim();
  if (!body || body === "[DONE]") return "";
  try {
    const j = JSON.parse(body) as Record<string, unknown>;
    /* Anthropic: a content block's text, a piece at a time. Its thinking is not shown. */
    if (j.type === "content_block_delta") {
      const d = j.delta as { type?: string; text?: string } | undefined;
      return d?.type === "text_delta" && typeof d.text === "string" ? d.text : "";
    }
    /* Workers AI: `response`, or the OpenAI shape some of its models use. A model's reasoning is not shown. */
    if (typeof j.response === "string") return j.response;
    const c = (j.choices as Array<{ delta?: { content?: unknown } }> | undefined)?.[0]?.delta?.content;
    return typeof c === "string" ? c : "";
  } catch {
    return "";
  }
}

/**
 * Whether one line of the stream says the reply was cut off at its budget:
 * Anthropic's `max_tokens` stop, or `length` in the OpenAI shape. A reply
 * that ran out is said to have, so it never passes for a finished one.
 */
export function stopOf(line: string): boolean {
  const l = line.trim();
  if (!l.startsWith("data:")) return false;
  try {
    const j = JSON.parse(l.slice(5).trim()) as Record<string, unknown>;
    if (j.type === "message_delta") return (j.delta as { stop_reason?: string } | undefined)?.stop_reason === "max_tokens";
    const f = (j.choices as Array<{ finish_reason?: unknown }> | undefined)?.[0]?.finish_reason;
    return f === "length";
  } catch {
    return false;
  }
}

/**
 * WHICH MODEL ANSWERED, when it wasn't Claude (bring your own key). Shown
 * under a reply the open model wrote, and not kept with it: it is about this
 * account now, and a key added later makes it untrue.
 */
export const OPEN_SAYS = "The open model answered this. With your own Claude key in Settings, Claude answers.";
export const answeredOpen = (env: Env) => talkModel(env).provider === "workers-ai";

/** What is added to a reply that ran out, so it reads as cut off. */
export const CUT_SAYS = "… (That ran long and stopped there. Say “go on” for the rest.)";

/** Which provider and model talk for this account: Claude on a key, the platform's model otherwise. */
export function talkModel(env: Pick<Env, "ANTHROPIC_API_KEY" | "OWN_ANTHROPIC_KEY">): { provider: "anthropic"; id: string; key: string } | { provider: "workers-ai"; id: string } {
  const key = env.OWN_ANTHROPIC_KEY?.trim() || env.ANTHROPIC_API_KEY?.trim();
  return key ? { provider: "anthropic", id: ANTHROPIC_TALK, key } : { provider: "workers-ai", id: TALK_PLATFORM };
}

/** The provider's raw event stream for a reply. */
async function providerStream(env: Env, system: string, turns: TalkTurn[]): Promise<ReadableStream<Uint8Array>> {
  const m = talkModel(env);
  if (m.provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": m.key, "anthropic-version": ANTHROPIC_VERSION, "content-type": "application/json" },
      body: JSON.stringify({ model: m.id, max_tokens: TALK_TOKENS, stream: true, system, messages: turns }),
    });
    if (!res.ok || !res.body) throw new Error(`the model answered ${res.status}`);
    return res.body;
  }
  const out = (await (env.AI as unknown as { run(model: string, input: Record<string, unknown>): Promise<unknown> }).run(m.id, {
    messages: [{ role: "system", content: system }, ...turns],
    max_tokens: TALK_TOKENS,
    reasoning_effort: "low",
    stream: true,
  })) as ReadableStream<Uint8Array>;
  if (!out || typeof (out as { getReader?: unknown }).getReader !== "function") throw new Error("the model sent no stream");
  return out;
}

/**
 * The reply as a stream of text pieces, as the model writes them. The caller
 * keeps what arrived. When the model ran out of budget, a last piece says so
 * (CUT_SAYS): a cut-off reply never reads as a finished one.
 */
export async function streamText(env: Env, system: string, turns: TalkTurn[]): Promise<{ pieces: AsyncIterable<string> }> {
  const raw = await providerStream(env, system, turns);
  const reader = raw.getReader();
  const dec = new TextDecoder();
  async function* pieces() {
    let held = "";
    let cut = false;
    for (;;) {
      let quiet: ReturnType<typeof setTimeout> | undefined;
      const { done, value } = await Promise.race([
        reader.read(),
        new Promise<never>((_, no) => (quiet = setTimeout(() => no(new Error(`the model went quiet for ${QUIET_MS / 1000} seconds`)), QUIET_MS))),
      ]).finally(() => clearTimeout(quiet));
      if (done) break;
      held += dec.decode(value, { stream: true });
      const lines = held.split("\n");
      held = lines.pop() ?? "";
      for (const l of lines) {
        if (stopOf(l)) cut = true;
        const t = deltaOf(l);
        if (t) yield t;
      }
    }
    if (stopOf(held)) cut = true;
    const t = deltaOf(held);
    if (t) yield t;
    if (cut) yield CUT_SAYS;
  }
  return { pieces: pieces() };
}

/** One event for the page: a piece of text, the end, or that it stopped. */
export const sse = (o: { t?: string; done?: true; error?: string; note?: string }): string => `data: ${JSON.stringify(o)}\n\n`;
