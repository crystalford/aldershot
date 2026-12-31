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
import { assistantText, usageTokens } from "./grounding.ts";
import { wasTruncated } from "./llm.ts";
import { DESIGNS, DrawingShapeError, parseDrawing, SKETCH_PICKS, type Drawing } from "./sketch.ts";

/* draw-2: the first version's answers were cut off at 800 tokens and stored;
   a new version leaves every one of them behind. */
export const DRAW_VERSION = "draw-4";

/**
 * ROOM FOR THE THINKING AS WELL AS THE ANSWER. The answer is a design and a
 * few words — a hundred tokens. The model that gives it thinks first, and
 * the thinking is spent from the same budget (src/llm.ts, "SAY SO WHEN IT
 * HAPPENS": naming at 32, the judge at 2000, then 5300). The first version
 * gave this call 800, sized for the answer, and on the live site every shot
 * came back cut off: no answer at all, or half of one. This is the fourth
 * time. When it is still not enough the call is made once more with twice
 * the room, and after that the person is told it ran out — never a guess.
 */
export const DRAW_ROOM = 6000;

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
    "- A post, a headline or a document's passage shows words as somebody wrote them. Use one only when the shot or its line gives those words, and copy them as given.",
    "- Anything about where something is or was, or how far it went, is a real map. Fill in the countries, states or provinces it is about, one a line, by their plain names. Pin towns and cities one a line, each with the state or country it is in: Dalhart, Texas. Give no coordinates; they are looked up. Only join the places when something went from one to the next.",
    "- An amount of land against a place, or one place's size against another's, is true size: the area as a number and a unit, or a place, on one side, and a country, state or province on the other.",
    "- Two numbers needs a figure on each side. With only one figure, use a counter and put what it is as big as in the caption.",
    "- Water, oil, gas or anything else stored below the land is under the ground.",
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
  /* A number the shot says in words backs the same number in digits: the
     line says "four and a half percent" and the drawing writes "4.5". Found
     on the live models, 1 Dec 2026: every model drew that shot correctly and
     the guard refused all of them. */
  const have = new Set([s.what, s.line, s.scene].flatMap((t) => [...digits(t), ...wordNumbers(t)]).flatMap((n) => [norm(n), ...norm(n).split(":")]));
  /* "The passport costs nothing" backs a 0 beside it in a chart. Found on
     the first real run, 9 Dec 2026: the model drew rent 400, a van 60 and
     the passport 0, every number the line's own, and the guard refused it. */
  if ([s.what, s.line, s.scene].some((t) => /\b(nothing|none|nil)\b/i.test(t))) have.add("0");
  /* `stretch` on a print-out is how much too wide the picture is drawn, a
     setting of the drawing rather than a fact on screen. */
  const said = Object.entries(dr.words).filter(([k]) => k !== "stretch").flatMap(([, v]) => digits(v));
  /* A clock time is backed by its parts: "11:22" where the shot says 11
     minutes 22 seconds. Only a colon splits — "1.5" is not backed by a 1 and
     a 5 somewhere else in the sentence. */
  const backed = (n: string) => have.has(norm(n)) || (n.includes(":") && n.split(":").every((x) => have.has(x)));
  return [...new Set(said.filter((n) => !backed(n)))];
}

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const SCALES: Record<string, number> = { hundred: 100, thousand: 1_000, million: 1_000_000, billion: 1_000_000_000 };

/**
 * Every number a text says in words, as digits: "four and a half" → 4.5,
 * "twenty-three" → 23, "three hundred" → 300, "a dozen" → 12, "half" → 0.5.
 * Rules, never a model. A word that is part of a number keeps a run going;
 * anything else ends it.
 */
export function wordNumbers(text: string): string[] {
  const out: string[] = [];
  /* Words, and the punctuation that ends a number: "one. two" is two numbers. */
  const ws = text.toLowerCase().replace(/[‐-―-]/g, " ").match(/[a-z]+|[.,;:!?]/g) ?? [];
  let total = 0, cur = 0, any = false, half = false;
  const end = () => {
    if (any) out.push(String(total + cur + (half ? 0.5 : 0)));
    total = 0; cur = 0; any = false; half = false;
  };
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (w in UNITS) { cur += UNITS[w]; any = true; }
    else if (w in TENS) { cur += TENS[w]; any = true; }
    else if (w === "dozen") { cur = (cur || 1) * 12; any = true; }
    else if (w in SCALES) { const n = (cur || 1) * SCALES[w]; if (SCALES[w] >= 1000) { total += n; cur = 0; } else cur = n; any = true; }
    else if (w === "half" || w === "halves") { if (any) half = true; else { cur = 0.5; any = true; } }
    else if (w === "and" && any) continue;
    else if (w === "a" && (ws[i + 1] === "half" || ws[i + 1] === "dozen" || ws[i + 1] in SCALES)) continue;
    else end();
  }
  end();
  return out;
}

/**
 * WORDS THAT READ AS SOMEBODY'S, BACKED THE SAME WAY NUMBERS ARE.
 *
 * A post's text, a headline and a document's passage are on screen as what
 * somebody wrote — a quote, with a name and a date beside it. Made up, they
 * are a fabricated quote with a byline, which is worse than a made-up number
 * (invariant 4). So the words of those three fields must already be in the
 * shot, its line or its scene: at least QUOTE_BACKED of them, compared as
 * plain lowercase words, so a dropped "the" or a changed comma passes and a
 * sentence of Sketch's own does not.
 */
export const QUOTE_FIELDS: Partial<Record<Drawing["design"], string>> = { post: "text", headline: "headline", document: "passage" };
export const QUOTE_BACKED = 0.8;
export function unbackedQuote(dr: Drawing, s: ShotBrief): string | null {
  const field = QUOTE_FIELDS[dr.design];
  const said = field ? (dr.words[field] ?? "").trim() : "";
  if (!said) return null;
  const words = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
  const have = new Set([s.what, s.line, s.scene].flatMap(words));
  const used = words(said);
  return used.filter((w) => have.has(w)).length >= QUOTE_BACKED * used.length ? null : said;
}

/** Why a drawing that came back can't be used, in a sentence, or null when it can. */
export function refuseDrawing(dr: Drawing, s: ShotBrief): string | null {
  if (!Object.values(dr.words).some((v) => v.trim())) return "Sketch came back with a drawing that has no words in it.";
  const extra = unbackedNumbers(dr, s);
  if (extra.length) return `Sketch put ${extra.length === 1 ? "a number" : "numbers"} in the drawing that the shot doesn't have: ${extra.join(", ")}.`;
  if (unbackedQuote(dr, s)) return "Sketch wrote words as if somebody had posted or printed them, and the shot doesn't have those words.";
  return null;
}

/**
 * The JSON object in a model's answer, wherever it is: the answer itself,
 * inside a fence, or inside a sentence or two the model wrote around it.
 * Null when there is none.
 */
export function jsonIn(text: string): unknown | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const tries = [fenced ? fenced[1] : text];
  const from = text.indexOf("{"), to = text.lastIndexOf("}");
  if (from >= 0 && to > from) tries.push(text.slice(from, to + 1));
  for (const t of tries) {
    try {
      const v = JSON.parse(t);
      if (v && typeof v === "object") return v;
    } catch {
      /* the next way of finding it */
    }
  }
  return null;
}

/** Read the model's answer into a drawing, or say why it isn't one. */
export function readDrawing(response: unknown, s: ShotBrief): { drawing: Drawing } | { why: string } {
  const text = assistantText(response) || (typeof response === "string" ? response : "");
  /* Some providers hand a schema'd answer back already parsed, as `response`. */
  const given = response && typeof response === "object" && typeof (response as { response?: unknown }).response === "object" ? (response as { response: unknown }).response : null;
  /* Nothing came back to read: said as that, never as a design called "undefined". */
  if (!text.trim() && !given && !(response && typeof response === "object" && "design" in (response as object))) return { why: "Sketch came back with no answer." };
  const parsed: unknown = text.trim() ? jsonIn(text) : given ?? response;
  if (!parsed) return { why: "Sketch's answer wasn't a drawing." };
  const o = parsed as { design?: unknown; fields?: unknown };
  if (o.design === undefined || o.design === null) return { why: "Sketch's answer didn't say which design." };
  if (!(SKETCH_PICKS as string[]).includes(String(o.design))) return { why: `Sketch picked a design he doesn't draw: ${String(o.design)}.` };
  if (!Array.isArray(o.fields)) return { why: "Sketch's answer had no words." };
  const words: Record<string, string> = {};
  for (const w of o.fields as Array<Record<string, unknown>>) {
    const k = String(w?.field ?? "");
    if (k in words) return { why: `Sketch wrote the ${k} field twice.` };
    words[k] = String(w?.text ?? "").trim();
  }
  /* Two numbers with only one number in it is that number, counted, with the rest said under it: "about the same area" was set as big as a figure, over the figure beside it. */
  const sides = [words.left ?? "", words.right ?? ""], figure = sides.findIndex((x) => /\d/.test(x));
  const one = o.design === "versus" && figure >= 0 && !/\d/.test(sides[1 - figure]);
  const told = one ? { number: sides[figure], unit: (figure ? words.rightLabel : words.leftLabel) ?? "", caption: [sides[1 - figure], figure ? words.leftLabel : words.rightLabel].filter(Boolean).join(": ") || words.caption || "" } : words;
  let drawing: Drawing;
  try {
    drawing = parseDrawing({ design: one ? "count" : o.design, words: told });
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
  const ask = (room: number) => callRouted(env, "draw", model, { system: drawSystem(), user: drawUser(s), maxTokens: room, schema: DRAW_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: DRAW_VERSION });
  const cut = (raw: unknown, room: number) => wasTruncated(usageTokens(raw).tokensOut, room);
  let room = DRAW_ROOM;
  let out = await ask(room);
  let read = readDrawing(out.raw, s);
  /* Cut off before it finished: once more, with twice the room. Once — a
     model that can't answer in that is a bill, not a drawing. */
  if (!("drawing" in read) && cut(out.raw, room)) {
    room *= 2;
    out = await ask(room);
    read = readDrawing(out.raw, s);
  }
  if (!("drawing" in read) && cut(out.raw, room)) return { why: "Sketch ran out of room before he finished the drawing.", model: model.id };
  return { ...read, model: model.id };
}
