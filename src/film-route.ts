/**
 * WHAT WAS MEANT — a model behind the film's conversation, for what the
 * patterns don't catch (the live site, 1 Dec 2026: ordinary sentences were
 * answered "I didn't follow" or pinned as notes).
 *
 * THE MODEL DIRECTS; THE FILM ACTS (invariant 2, and "the model will propose
 * timeline edits if you let it" in CLAUDE.md). It returns one of the
 * conversation's existing actions in a closed schema — never an edit, never
 * a time, never words to say to the person. The action is turned back into
 * the canonical words the pattern router already answers ("captions on",
 * "fill it", "what does this scene need"), and src/film-talk.ts answers
 * those exactly as it always has. So everything the conversation can do, it
 * still does one way, and everything it says is still its own sentence.
 *
 * ONLY AFTER THE PATTERNS. A sentence the patterns understand never reaches
 * a model: it is instant and free, as before. Only what would have been
 * "I didn't follow" or a pinned note is asked about.
 *
 * Measured before it shipped (scripts/probe-models.ts, the routing set).
 */

import type { ComputedFilm } from "./film-plan.ts";
import { assistantText } from "./grounding.ts";
import { jsonIn } from "./sketch-draw.ts";

export const ROUTE_VERSION = "route-2";

export const INTENTS = ["fill", "needs", "record_all", "direction", "rule", "look_through", "voice_left", "too_long", "question", "talk", "note", "unclear"] as const;
export type Intent = (typeof INTENTS)[number];
export const RULES = ["captions", "credits_on_screen", "credits_at_end", "dissolve", "facts"] as const;

export interface Route {
  intent: Intent;
  /** For a rule: which, and on or off. */
  rule?: (typeof RULES)[number];
  on?: boolean;
  /** The scene it is about, when it names one: a section id from the film. */
  scene?: string | null;
}

export const ROUTE_SCHEMA = {
  name: "route",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["intent", "rule", "on", "scene"],
    properties: {
      intent: { type: "string", enum: [...INTENTS] },
      rule: { type: ["string", "null"], enum: [...RULES, null] },
      on: { type: ["boolean", "null"] },
      scene: { type: ["string", "null"] },
    },
  },
} as const;

export function routeSystem(): string {
  return [
    "You route one message from a person editing a video essay to the one action it asks for. You never answer the person and never edit anything yourself.",
    "Actions:",
    "- fill: fill the empty shots (send the crew) for the film or a scene.",
    "- needs: ask what a scene still needs, or whether it is done.",
    "- record_all: record the whole script in their own voice in one go.",
    "- direction: a creative change to how the film or a scene looks or feels (mood, era, style, real footage, pacing of pictures).",
    "- rule: switch a film-wide rule. rule is one of captions, credits_on_screen, credits_at_end, dissolve, facts (check the facts / trace claims); on is true or false.",
    "- look_through: look through what came back from the crew.",
    "- voice_left: how much is left to record.",
    "- too_long: the film or a part is too long, should be shorter or tighter.",
    "- question: a question about what the footage or the sources say — a fact in the material (who said what, when, whether we have it).",
    "- talk: wanting to talk it over — an opinion, advice, a worry, how to approach something, whether a part works — that asks for no action now.",
    "- note: a remark to keep for later that asks for no action now.",
    "- unclear: nothing here is a request (typos, a stray word, gibberish).",
    "scene: if the message names a scene, the id of that scene from the list; otherwise null. Use rule and on only for the rule action, otherwise null.",
    'Answer with JSON only: {"intent": ..., "rule": ..., "on": ..., "scene": ...}.',
  ].join("\n");
}

export function routeUser(text: string, film: ComputedFilm, scope: string | null): string {
  const scenes = film.sections.map((s) => `${s.id}: ${s.title}`).join("\n");
  return `Scenes:\n${scenes}\n\nThe conversation is about: ${scope ? scope : "the whole film"}\n\nMessage: ${text}`;
}

/** The model's answer as a route, or null when it isn't one. Closed: anything outside the schema is no route. */
export function readRoute(response: unknown, film: ComputedFilm): Route | null {
  const text = assistantText(response) || (typeof response === "string" ? response : "");
  const given = response && typeof response === "object" && typeof (response as { response?: unknown }).response === "object" ? (response as { response: unknown }).response : null;
  const o = (text.trim() ? jsonIn(text) : given) as Record<string, unknown> | null;
  if (!o || !(INTENTS as readonly string[]).includes(String(o.intent))) return null;
  const intent = o.intent as Intent;
  const scene = typeof o.scene === "string" && film.sections.some((s) => s.id === o.scene) ? o.scene : null;
  if (intent === "rule") {
    if (!(RULES as readonly string[]).includes(String(o.rule)) || typeof o.on !== "boolean") return null;
    return { intent, rule: o.rule as Route["rule"], on: o.on, scene };
  }
  return { intent, scene };
}

/**
 * The route as the words the conversation already answers. `null` means
 * answer the person's own words as they are (a question goes to ask; a note
 * is pinned; a direction is planned from what they said).
 */
export function canonical(r: Route): string | null {
  switch (r.intent) {
    case "fill": return "fill it";
    case "needs": return "what does this scene need";
    case "record_all": return "record the whole script";
    case "look_through": return "look through";
    case "voice_left": return "how much is left to record";
    case "too_long": return "it's too long";
    case "rule":
      if (r.rule === "captions") return r.on ? "captions on" : "captions off";
      if (r.rule === "credits_at_end") return r.on ? "credit them at the end" : "credit every found shot on screen";
      if (r.rule === "credits_on_screen") return r.on ? "credit every found shot on screen" : "credit them at the end";
      if (r.rule === "dissolve") return r.on ? "dissolve between sections" : "no dissolves";
      if (r.rule === "facts") return r.on ? "check the facts" : "stop checking the facts";
      return null;
    default: return null;
  }
}

// ── the call ─────────────────────────────────────────────────────────────

import { callRouted } from "./breaker.ts";
import { resolveFor } from "./models.ts";
import { usageTokens } from "./grounding.ts";
import { meter } from "./usage.ts";
import type { Env } from "./env.ts";

/**
 * Ask the model what was meant, and meter it. Null when it can't say —
 * unreachable, cut off, or an answer outside the schema — and the
 * conversation answers as it did before there was a model.
 */
export async function routeFilm(env: Env, userId: string, film: ComputedFilm, text: string, scope: string | null): Promise<Route | null> {
  const model = resolveFor("route", env);
  const out = await callRouted(env, "route", model, { system: routeSystem(), user: routeUser(text, film, scope), maxTokens: 2000, schema: ROUTE_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: ROUTE_VERSION });
  const used = usageTokens(out.raw);
  await meter(env.DB, { user_id: userId, job_type: "route", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: model.provider === "anthropic" ? "anthropic" : "workers-ai", outcome: "found" }).catch(() => undefined);
  return readRoute(out.raw, film);
}
