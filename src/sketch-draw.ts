/**
 * SKETCH CHOOSES A DRAWING — the one model call behind "Sketch draws it".
 *
 * A shot's plan says what it shows in a sentence ("Radio rings spreading from
 * a small sphere over a dark globe"). Sketch's job is to turn that into a
 * drawing (src/sketch.ts): which of his designs, and the few words in it.
 * The drawing itself is code; only the choosing is a model's.
 *
 * WHAT COMES BACK IS CHECKED THREE WAYS before anyone sees it, and a drawing
 * that fails any of them is a failure the person is told about, never a
 * quiet substitute:
 *
 *   1. Its SHAPE: a closed schema, then `parseDrawing` — a design Sketch may
 *      pick, and only that design's fields.
 *   2. Its WORDS: at least one field says something. A drawing with no words
 *      is a picture of nothing in particular.
 *   3. Its NUMBERS: every number in the words is one the shot, its line or
 *      its scene already has (`unbackedNumbers`). Words on screen read as
 *      fact, and a date or a figure Sketch made up is a claim with no receipt
 *      (invariant 4). Deterministic, so it is a check and not a request.
 *
 * Cards are never sent here: a title card's words are its own (`cardDrawing`).
 */

import type { Env } from "./env.ts";
import { resolveFor } from "./models.ts";
import { callRouted } from "./breaker.ts";
import { assistantText } from "./grounding.ts";
import { DESIGNS, DrawingShapeError, parseDrawing, SKETCH_PICKS, type Drawing } from "./sketch.ts";

export const DRAW_VERSION = "draw-1";

/** What Sketch is told about one shot. */
export interface ShotBrief {
  /** What the plan says the shot shows. */
  what: string;
  /** The words heard over it, if any. */
  line: string;
  /** The scene it's in. */
  scene: string;
  /** Drawings of this shot already made — "Draw another" asks for something else. */
  tried?: Drawing[];
}

const FIELD_IDS = [...new Set(SKETCH_PICKS.flatMap((d) => DESIGNS[d].fields.map((x) => x.id)))];

export const DRAW_SCHEMA = {
  type: "object",
  properties: {
    design: { type: "string", enum: [...SKETCH_PICKS] },
    /* "fields", not "words": a drawing's few words on screen, by field.
       Named so nothing reads it as a span of word ids — this call places
       nothing in time. */
    fields: {
      type: "array",
      items: {
        type: "object",
        properties: { field: { type: "string", enum: FIELD_IDS }, text: { type: "string" } },
        required: ["field", "text"],
      },
    },
  },
  required: ["design", "fields"],
} as const;

export function drawSystem(): string {
  const designs = SKETCH_PICKS.map((id) => {
    const d = DESIGNS[id];
    return `- ${id}: ${d.line} Fields: ${d.fields.map((x) => `${x.id} (${x.label})`).join(", ")}.`;
  }).join("\n");
  return [
    "You choose a motion graphic for one shot of a documentary film. The graphic is drawn in code from a design and a few words.",
    "Pick the design that best shows what the shot describes, and write its fields.",
    "",
    "Designs:",
    designs,
    "",
    "Rules for the words:",
    "- Use only what the shot, its spoken line and its scene already say. Add no facts, names, dates or numbers of your own.",
    "- Keep each field short: a few words, as they would sit on screen. A caption is one line.",
    "- For a timeline or a chart, put one item per line in the items field, as `year: what` or `label: number`.",
    "- A chart's unit is a symbol or one word, like % or km: it sits after every number.",
    "- Fill every field the design needs. Leave a field out rather than invent something for it.",
    "",
    "Answer with the design and its words as JSON.",
  ].join("\n");
}

export function drawUser(s: ShotBrief): string {
  const tried = (s.tried ?? []).map((d) => `- ${d.design}: ${Object.entries(d.words).filter(([, v]) => v).map(([k, v]) => `${k} "${v}"`).join(", ")}`);
  return [
    `Scene: ${s.scene}`,
    `The shot shows: ${s.what}`,
    s.line ? `Heard over it: ${s.line}` : "Nothing is said over it.",
    ...(tried.length ? ["", "Already tried, and the person asked for another. Draw it a different way:", ...tried] : []),
  ].join("\n");
}

/**
 * Every number written in the words that the shot's own text doesn't have.
 * "1999" and "11:22" and "2.5" are numbers; a number counts as backed when
 * the same digits appear in the shot, its line or its scene title.
 */
export function unbackedNumbers(dr: Drawing, s: ShotBrief): string[] {
  const digits = (t: string) => t.match(/\d+(?:[.,:]\d+)*/g) ?? [];
  const norm = (n: string) => n.replace(/,/g, "");
  const have = new Set([s.what, s.line, s.scene].flatMap(digits).flatMap((n) => [norm(n), ...norm(n).split(":")]));
  /* `stretch` on a print-out is how much too wide the picture is drawn, a
     setting of the drawing rather than a fact on screen. */
  const said = Object.entries(dr.words).filter(([k]) => k !== "stretch").flatMap(([, v]) => digits(v));
  /* A clock time is backed by its parts: "11:22" where the shot says 11
     minutes 22 seconds. Only a colon splits — "1.5" is not backed by a 1 and
     a 5 somewhere else in the sentence. */
  const backed = (n: string) => have.has(norm(n)) || (n.includes(":") && n.split(":").every((x) => have.has(x)));
  return [...new Set(said.filter((n) => !backed(n)))];
}

/** Why a drawing that came back can't be used, in a sentence, or null when it can. */
export function refuseDrawing(dr: Drawing, s: ShotBrief): string | null {
  if (!Object.values(dr.words).some((v) => v.trim())) return "Sketch came back with a drawing that has no words in it.";
  const extra = unbackedNumbers(dr, s);
  if (extra.length) return `Sketch put ${extra.length === 1 ? "a number" : "numbers"} in the drawing that the shot doesn't have: ${extra.join(", ")}.`;
  return null;
}

/** Read the model's answer into a drawing, or say why it isn't one. */
export function readDrawing(response: unknown, s: ShotBrief): { drawing: Drawing } | { why: string } {
  const text = assistantText(response) || (typeof response === "string" ? response : "");
  let parsed: unknown = response;
  if (text) {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    try {
      parsed = JSON.parse(fenced ? fenced[1] : text);
    } catch {
      return { why: "Sketch's answer wasn't a drawing." };
    }
  }
  const o = (parsed ?? {}) as { design?: unknown; fields?: unknown };
  if (!(SKETCH_PICKS as string[]).includes(String(o.design))) return { why: `Sketch picked a design he doesn't draw: ${String(o.design)}.` };
  if (!Array.isArray(o.fields)) return { why: "Sketch's answer had no words." };
  const words: Record<string, string> = {};
  for (const w of o.fields as Array<Record<string, unknown>>) {
    const k = String(w?.field ?? "");
    if (k in words) return { why: `Sketch wrote the ${k} field twice.` };
    words[k] = String(w?.text ?? "").trim();
  }
  let drawing: Drawing;
  try {
    drawing = parseDrawing({ design: o.design, words });
  } catch (e) {
    if (e instanceof DrawingShapeError) return { why: `Sketch's drawing doesn't fit its design: ${e.message}.` };
    throw e;
  }
  const no = refuseDrawing(drawing, s);
  return no ? { why: no } : { drawing };
}

/** One shot, drawn. The call is cached on its prompt: the same shot asks once. */
export async function chooseDrawing(env: Env, s: ShotBrief): Promise<{ drawing: Drawing; model: string } | { why: string; model: string }> {
  const model = resolveFor("draw", env);
  const out = await callRouted(env, "draw", model, { system: drawSystem(), user: drawUser(s), maxTokens: 800, schema: DRAW_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: DRAW_VERSION });
  const read = readDrawing(out.raw, s);
  return { ...read, model: model.id };
}
