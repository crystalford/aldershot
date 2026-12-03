/**
 * WHAT A SENTENCE ASKS OF THE CUT, when the patterns don't say.
 *
 * The cut's conversation turns a sentence into rules with regexes
 * (src/rule-parse.ts), and a sentence they don't catch got "Nothing in that
 * changes the cut. What does: …" — however plainly it asked for something.
 * "Get rid of all the waffle", "no more than a minute and a half", "tell it
 * in the order it happened": all three are rules the engine already has, and
 * all three were refused because nobody had typed those words into a regex.
 *
 * rule-parse.ts's own header says what the answer is: "in production a model
 * is consulted only when this returns nothing — and then its output must be
 * a rule object in the closed schema, never a timeline edit." This is that,
 * and the film's conversation already does the same (src/film-route.ts).
 *
 * THE MODEL PICKS; THE PATTERNS MAKE THE RULE. The answer is a list of rule
 * choices in a closed schema — a kind, a tag from the four the moments
 * actually carry, an order from the three there are, a length from a short
 * list of named ones —
 * never a moment, never a time in the footage, never words to say to the
 * person (invariant 2). Each choice is turned back into the sentence the
 * patterns already answer ("lose the hedging", "keep it under 90 seconds",
 * "one thread at a time") and parsed again by rule-parse.ts. So a rule made
 * this way is character for character the rule the person would have got by
 * typing those words, and the rules pane shows a rule they can read and
 * switch off — which is what keeps a model out of the source of truth
 * (invariant 1).
 *
 * THE SAME SENTENCE, THE SAME RULE. rule-parse.ts keeps regexes for that
 * reason above all: a rule the system reads one way today and another
 * tomorrow makes the rules pane untrustworthy. So this capability runs at
 * temperature zero, and its answer is kept in the call cache under the
 * sentence (src/breaker.ts) — the second time those words are typed, the
 * stored answer is the answer.
 *
 * ONLY AFTER THE PATTERNS, and only for a sentence that would otherwise
 * change nothing. A question, a note, a stray word: `none`, and the honest
 * reply is said exactly as before.
 *
 * Measured before it is trusted: eval/cut-route.jsonl, run against the live
 * models by scripts/probe-cut-route.ts.
 */

import { assistantText } from "./grounding.ts";
import { jsonIn } from "./sketch-draw.ts";
import { parseRules, type Parsed } from "./rule-parse.ts";

export const CUT_ROUTE_VERSION = "cut-route-2";

/**
 * WHERE THE SENTENCE WAS SAID. `edit` is the cut's conversation: everything
 * in the sentence is about the cut. `brief` is the first sentence on the home
 * screen, which is mostly what the video is about — "the highlights from my
 * Lisbon trip" — and the subject is the search's job (src/assemble.ts
 * findMaterial), never a rule. Measured on its own set
 * (eval/brief-route.jsonl), half of it sentences that name only a subject,
 * several with a rule's word in the subject: "my rambling walk", "saying
 * goodbye to the old apartment", "my best friend's visit".
 */
export type Said = "edit" | "brief";
export const BRIEF_ROUTE_VERSION = "brief-route-3";

/** The tags a moment can carry (src/moment-tags.ts), and nothing else. */
export const TAGS = ["housekeeping", "hedge", "strong", "core"] as const;
export const ORDERS = ["time", "strand", "open"] as const;
export const KINDS = ["keep", "drop", "order", "cap"] as const;

/**
 * THE LENGTHS IT MAY CHOOSE, by name, and no number of its own. A model that
 * writes a number of seconds is a model writing a time (invariant 2 — the
 * `times` fidelity rule says so), and an exact length is something the
 * patterns already read off the sentence: "under 90 seconds" never gets
 * here. What does get here is "shorter", "keep it brief", "reel length" —
 * which mean one of a handful of lengths, so it picks one.
 */
export const LENGTHS = [
  ["half a minute", 30],
  ["45 seconds", 45],
  ["a minute", 60],
  ["90 seconds", 90],
  ["2 minutes", 120],
  ["3 minutes", 180],
  ["5 minutes", 300],
  ["10 minutes", 600],
  ["15 minutes", 900],
  ["20 minutes", 1200],
  ["30 minutes", 1800],
] as const;
export const lengthLabel = (secs: number): string | null => LENGTHS.find(([, s]) => s === secs)?.[0] ?? null;

export interface Choice {
  kind: (typeof KINDS)[number];
  tag?: (typeof TAGS)[number];
  order?: (typeof ORDERS)[number];
  seconds?: number;
}

export const CUT_ROUTE_SCHEMA = {
  name: "cut_rules",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["rules"],
    properties: {
      rules: {
        type: "array",
        maxItems: 4,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["kind", "tag", "order", "length"],
          properties: {
            kind: { type: "string", enum: [...KINDS] },
            tag: { type: ["string", "null"], enum: [...TAGS, null] },
            order: { type: ["string", "null"], enum: [...ORDERS, null] },
            length: { type: ["string", "null"], enum: [...LENGTHS.map(([l]) => l), null] },
          },
        },
      },
    },
  },
} as const;

export function cutRouteSystem(said: Said = "edit"): string {
  const opening =
    said === "brief"
      ? [
          "You read the first message a person types to ask for a video made of moments from their footage, and say which of the editor's rules it asks for. You never answer the person and never edit anything yourself.",
          "Most of the message names what the video is about: a subject, a trip, a person, a topic. That is found by a search, and it is never a rule — even when it uses a word below (\"my rambling walk\" is a walk, \"saying goodbye to the flat\" is a farewell, \"my best friend\" is a person). Only what it asks of the editing is a rule. A message that names only a subject is an empty list.",
          "What it asks of the editing still counts when it is said about the subject: \"the highlights of the trip\" asks for the strongest moments of the trip (keep strong), \"the trip start to finish\" asks for it as it happened (order time).",
          "The parts where they are working something out are kept already. Say keep core only when the message asks for nothing but the substance, and never alongside another way of choosing moments.",
        ]
      : ["You read one message from a person editing a video made of moments from their footage, and say which of the editor's rules it asks for. You never answer the person and never edit anything yourself."];
  return [
    ...opening,
    "Rules:",
    "- keep or drop a kind of moment. tag is one of:",
    "  housekeeping: hellos, goodbyes, mic checks, sponsor reads, intros, sign-offs, admin.",
    "  hedge: hedging, waffle, rambling, dithering, \"I don't know\"s, going round in circles.",
    "  strong: the hard lines, the best bits, the strongest and most quotable moments.",
    "  core: the substance, where they are working something out.",
    "- order: how the cut runs. order is one of time (as it happened, chronological), strand (one thread or topic at a time, grouped), open (start on the sharpest line, lead with the best).",
    `- cap: a length limit. length is the most the cut should run, one of: ${LENGTHS.map(([l]) => l).join(", ")}. ${said === "brief" ? '"Short", "quick", "tight" or "brief"' : '"Tighter", "shorter", "brief" or "too long"'} with no length is 3 minutes.`,
    "A message can ask for more than one rule. A message that asks for none of these — a question, a remark, a request for something else, a stray word — is an empty list.",
    "Use tag only with keep and drop, order only with order, length only with cap; otherwise null.",
    'Answer with JSON only: {"rules": [{"kind": ..., "tag": ..., "order": ..., "length": ...}]}.',
  ].join("\n");
}

export function cutRouteUser(text: string): string {
  return `Message: ${text}`;
}

/**
 * The model's answer as choices. Closed: a choice that doesn't fit its kind
 * is dropped, an answer that isn't the shape is null — "couldn't say", which
 * the conversation answers as it did before there was a model.
 */
export function readChoices(response: unknown): Choice[] | null {
  const text = assistantText(response) || (typeof response === "string" ? response : "");
  const given = response && typeof response === "object" && typeof (response as { response?: unknown }).response === "object" ? (response as { response: unknown }).response : null;
  const o = (text.trim() ? jsonIn(text) : given) as Record<string, unknown> | null;
  if (!o || !Array.isArray(o.rules)) return null;
  const out: Choice[] = [];
  for (const r of o.rules as Array<Record<string, unknown>>) {
    if (!r || typeof r !== "object") continue;
    const kind = String(r.kind);
    if ((kind === "keep" || kind === "drop") && (TAGS as readonly string[]).includes(String(r.tag))) out.push({ kind, tag: r.tag as Choice["tag"] });
    else if (kind === "order" && (ORDERS as readonly string[]).includes(String(r.order))) out.push({ kind, order: r.order as Choice["order"] });
    else if (kind === "cap") {
      const len = LENGTHS.find(([l]) => l === r.length);
      if (len) out.push({ kind, seconds: len[1] });
    }
  }
  /* Four at most, counted after what didn't fit is gone. */
  return out.slice(0, 4);
}

/** The words the patterns already answer, one per choice. */
const KEEP_SAID: Record<(typeof TAGS)[number], [string, string]> = {
  housekeeping: ["keep the hellos", "take out the hellos"],
  hedge: ["keep the hedging", "lose the hedging"],
  strong: ["keep the hard lines", "take out the hard lines"],
  core: ["keep the core", "take out the core"],
};
const ORDER_SAID: Record<(typeof ORDERS)[number], string> = {
  time: "as it happened",
  strand: "one thread at a time",
  open: "start on the sharpest line",
};

export function canonical(c: Choice): string {
  if (c.kind === "keep" || c.kind === "drop") return KEEP_SAID[c.tag!][c.kind === "keep" ? 0 : 1];
  if (c.kind === "order") return ORDER_SAID[c.order!];
  return `keep it under ${c.seconds} seconds`;
}

/**
 * The choices as rules, made by the patterns from their canonical words —
 * so a rule read by a model is the rule those words have always made. One
 * per kind and tag: a model that says "drop the hedging" and "keep the
 * hedging" in one breath has said nothing usable about the hedging, and both
 * go. One order, and one length.
 */
export function rulesFrom(choices: Choice[]): Parsed["rules"] {
  const said = choices.map(canonical);
  const rules = said.flatMap((s) => parseRules(s).rules);
  const clash = new Set(rules.filter((r) => r.tag && rules.some((x) => x.tag === r.tag && x.kind !== r.kind)).map((r) => r.tag));
  const out: Parsed["rules"] = [];
  for (const r of rules) {
    if (r.tag && clash.has(r.tag)) continue;
    if ((r.kind === "order" || r.kind === "cap") && out.some((x) => x.kind === r.kind)) continue;
    if (r.tag && out.some((x) => x.kind === r.kind && x.tag === r.tag)) continue;
    out.push(r);
  }
  return out;
}

// ── the call ─────────────────────────────────────────────────────────────

import { callRouted } from "./breaker.ts";
import { resolveFor } from "./models.ts";
import { usageTokens } from "./grounding.ts";
import { meter } from "./usage.ts";
import type { Env } from "./env.ts";

/**
 * Ask what rules a sentence means, and meter it. An empty list when it means
 * none or the model can't say — unreachable, cut off, outside the schema —
 * and the conversation answers as it did before there was a model.
 */
export async function routeCut(env: Env, userId: string, text: string, said: Said = "edit"): Promise<Parsed["rules"]> {
  try {
    const model = resolveFor("rules", env);
    const out = await callRouted(
      env,
      "rules",
      model,
      { system: cutRouteSystem(said), user: cutRouteUser(text), maxTokens: 2000, schema: CUT_ROUTE_SCHEMA as unknown as Record<string, unknown> },
      said === "brief" ? { promptVersion: BRIEF_ROUTE_VERSION, where: "brief-route" } : { promptVersion: CUT_ROUTE_VERSION, where: "cut-route" },
    );
    const used = usageTokens(out.raw);
    await meter(env.DB, { user_id: userId, job_type: "route", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: model.provider === "anthropic" ? "anthropic" : "workers-ai", outcome: "found" }).catch(() => undefined);
    return rulesFrom(readChoices(out.raw) ?? []);
  } catch {
    return [];
  }
}
