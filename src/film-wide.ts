/**
 * THE FILM-WIDE RULES — the canvas's Rules tab (design/canvas Studio.dc.html,
 * "RULES: how this film is made — every choice visible, every one
 * switchable").
 *
 * Five of the canvas's seven are here. Three are what the player obeys:
 *
 *   - credit every found shot on screen (on) — off, they are credited
 *     together at the end;
 *   - dissolve into each new section, cut within it (on);
 *   - captions on every spoken line (off).
 *
 * And "Check the facts" (off): on, lines can be marked as claims and traced
 * to a source, the Argument lens lists them, and a scene with a claim that
 * has nothing behind it isn't done (src/film-claims.ts).
 *
 * And "Generated pictures and the facts" (Depict): set to Strict, nothing
 * generated goes over a claim, or over a shot meant to show something real
 * — a shot chosen as generated there is back as it was planned, and comes
 * back generated if the film is set to Depict again (src/film-plan.ts,
 * `heldByStrict`).
 *
 * The other two wait for what they act on: "a breath after every claim" and
 * the look. A switch that changes nothing is not shown.
 *
 * THEY ARE RULES (invariant 1). Nothing about how a shot plays is stored on
 * the shot: the player's film is worked out from the plan, the section rules
 * and these, every time (src/film-player.ts). Switch one and the film plays
 * differently; switch it back and it plays as it did.
 *
 * NOTHING IS DELETED (invariant 6). A switch is a new row; the newest row for
 * a rule is where it stands, and every earlier one is still there to say what
 * it was and when.
 *
 * THE CONVERSATION SWITCHES THEM TOO — "captions on", "credit them at the
 * end", "no dissolves", "check the facts" — read with patterns, never by a model, and answered
 * with what changed (`wideAsk`, `wideSays`).
 */

import { ulid } from "./id.ts";

export const WIDE_RULES = ["house", "score", "joins", "photos", "facts", "credits", "dissolve", "captions", "strict", "read"] as const;
export type WideRule = (typeof WIDE_RULES)[number];
export type Wide = Record<WideRule, boolean>;

/** The canvas's defaults (`rule(id)`). */
export const WIDE_DEFAULT: Wide = { house: true, score: true, joins: true, photos: true, facts: false, credits: true, dissolve: true, captions: false, strict: false, read: false };

/** Each rule in the canvas's words (`RL`). */
export const WIDE_TEXT: Record<WideRule, { name: string; line: string }> = {
  house: {
    /* Not the canvas's: the owner's ask of 20 Dec, a look every film has from the start (src/house.ts). */
    name: "The house look",
    line: "A cool light and soft edges over every shot, a fine grain, each section opening with its number and title, a rush of air into each new section, and a quiet bed under the voice when there's no music. Off, the film is its shots and nothing over them.",
  },
  score: {
    /* Not the canvas's: the owner's ask of 22 Dec, "ambient and like cinematic sound track" (src/scene-score.ts). */
    name: "Music made from the picture",
    line: "A section told as one scene gets its own quiet synthesiser music under it, written from what is on screen: a chord turns as a line starts, and what arrives or opens out swells up from it and goes back. It drops under your voice and under a clip. Your own track takes its place. Off, the scene is silent but for its voices.",
  },
  joins: {
    /* Not the canvas's: the owner's ask of 21 Dec, "each shot looked great … but the full video had no flow" (src/film-joins.ts). */
    name: "Carry sound and motion across the cuts",
    line: "A clip’s own sound comes in a moment before its picture and runs on a moment after it, fading, and a still drifts the way the shot before it was moving. Each shot’s page says what crosses its cuts. Off, every cut is clean.",
  },
  photos: {
    /* Not the canvas's: the owner's ask of 22 Dec, the look of design/look in every film (src/photo-table.ts). */
    name: "Film real photos like a documentary",
    line: "A photo or a scan lies on a table under a light, and the camera drifts over it, sharp where it’s looking, with dust in the air. Choose another camera on any shot’s page. Off, a photo fills the frame and pushes in slowly.",
  },
  facts: {
    name: "Check the facts",
    /* The canvas's line, whole: claims traced (src/film-claims.ts), a scene
       held open until they are (src/film-needs.ts), and the export saying
       what backs what (src/film-export.ts). */
    line: "For an essay that argues something: every claim is traced to a source, a scene isn’t done until its claims are backed, and the export says what backs what. Off, it’s just a film — nothing here asks about sources.",
  },
  credits: {
    name: "Credit every found shot on screen",
    line: "A small credit line, bottom right, for anything Scout found. Switch it off and the credits roll at the end instead.",
  },
  dissolve: {
    name: "Dissolve into each new section; cut within it",
    line: "So a change of section feels like a turn, and the shots inside it run together.",
  },
  captions: {
    name: "Captions on every spoken line",
    /* The canvas goes on: "exports always carry a caption file either way".
       A film has no export yet, so that half waits for it. */
    line: "Burned into the picture as they’re said. Off by default.",
  },
  strict: {
    /* The canvas's `genfacts`, its name and its line. It is a choice of two, not a switch (`STRICT_CHOICES`). */
    name: "Generated pictures and the facts",
    line: "Depict: a generated picture can show what’s being talked about, even over a claim — it’s labelled “Depiction” on screen, and the claim keeps its receipt. Strict: nothing generated goes over a claim, for work that is all evidence.",
  },
  read: {
    /* Not the canvas's: the choosing research's rule for a video about a named person (pass 4, the risk
       question), "Before this goes out, I confirm every line that says something about him". What tells
       that a line names someone, and what reading one is, are src/film-review.ts. */
    name: "Read every line that names someone before it goes out",
    line: "For a film about a real person: it can’t be rendered or exported until you have read each line that names someone, on the Script tab’s read-through. A line that changes has to be read again. Off by default.",
  },
};

/** The two ways "Generated pictures and the facts" can stand, in the canvas's words: [not strict, strict]. */
export const STRICT_CHOICES = ["Depict it, labelled", "Strict"] as const;

export const isWideRule = (v: unknown): v is WideRule => typeof v === "string" && (WIDE_RULES as readonly string[]).includes(v);

/** Where the rules stand, from every switch there has been, oldest first: the newest of each wins. */
export function wideFrom(rows: Array<{ rule: string; on: boolean }>): Wide {
  const w: Wide = { ...WIDE_DEFAULT };
  for (const r of rows) if (isWideRule(r.rule)) w[r.rule] = r.on;
  return w;
}

// ── said in the conversation ─────────────────────────────────────────────

const plain = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").trim();
const OFF = /\b(off|no|without|remove|hide|drop|stop|lose|don'?t|never)\b/;

/**
 * A rule asked for in the conversation, or null. Patterns over what was
 * said. A question about a rule ("are the captions on?") is not an ask.
 */
export function wideAsk(text: string): { rule: WideRule; on: boolean } | null {
  const t = plain(text);
  if (/\?$/.test(t) || /^(what|why|how|when|where|who|which|is|are|does|do|did|can|could|should|would)\b/.test(t)) return null;
  /* "Check the facts", "trace my claims" — and "stop checking the facts". */
  if (/\b(check|checking|trace|tracing|source|sourcing)\b.{0,12}\b(facts?|claims?)\b/.test(t)) return { rule: "facts", on: !OFF.test(t) };
  if (/\b(captions?|subtitles?)\b/.test(t)) return { rule: "captions", on: !OFF.test(t) };
  if (/\bcredits?\b/.test(t)) {
    if (/(at the end|end credits|roll|together)/.test(t)) return { rule: "credits", on: false };
    if (/(on.?screen|each|every|as (it|they) appear)/.test(t)) return { rule: "credits", on: !OFF.test(t) };
    return null;
  }
  if (/\bdissolv/.test(t)) return { rule: "dissolve", on: !OFF.test(t) };
  /* "Make it strict", "nothing generated over a claim" — and "depict it", "allow depictions". */
  if (/\bstrict\b/.test(t)) return { rule: "strict", on: !/\b(not|isn'?t|un)\s*strict\b/.test(t) && !/\b(off|drop|stop|lose|no more)\b.{0,12}\bstrict\b/.test(t) };
  if (/\b(nothing|no|never)\b.{0,20}\bgenerated\b.{0,24}\b(claims?|facts?)\b/.test(t)) return { rule: "strict", on: true };
  if (/\b(allow|let|use)\b.{0,24}\bdepictions?\b/.test(t) || /^depict\b/.test(t)) return { rule: "strict", on: false };
  /* "I read every line about him before it goes out", "nothing goes out unread" — and "stop making me read every line". */
  if (/\bread\b.{0,24}\b(every|each|all)\b.{0,24}\blines?\b/.test(t) || /\b(nothing|none of it)\b.{0,16}\bgoes out\b.{0,12}\bunread\b/.test(t)) return { rule: "read", on: !OFF.test(t) };
  if (/\b(hard cuts?|cut everywhere|cuts everywhere|straight cuts?)\b/.test(t)) return { rule: "dissolve", on: false };
  /* "J-cuts", "carry the sound across the cuts", "split edits" — and "clean cuts", "no J-cuts". */
  if (/\b(clean cuts?|cut clean)\b/.test(t)) return { rule: "joins", on: false };
  if (/\b([jl]-?cuts?|split edits?|the joins|sound bridges?)\b/.test(t) || /\bcarry\b.{0,24}\b(sound|motion|movement)\b/.test(t)) return { rule: "joins", on: !OFF.test(t) };
  /* "Film my photos like a documentary", "photos on a table" — and "keep the photos flat". */
  if (/\b(photos?|pictures?|stills)\b.{0,24}\bflat\b/.test(t)) return { rule: "photos", on: OFF.test(t) };
  if (/\b(photos?|pictures?|stills)\b.{0,30}\b(on (a|the) table|like a documentary|documentary)\b/.test(t)) return { rule: "photos", on: !OFF.test(t) };
  /* "Turn the score off", "no soundtrack" — and "put the soundtrack back". */
  if (/\b(score|soundtrack)\b/.test(t) || /\bmusic\b.{0,12}\bfrom the picture\b/.test(t)) return { rule: "score", on: !OFF.test(t) };
  /* "Drop the house look", "no grain", "take the chapter titles off" — and "put the house look back". */
  if (/\b(house look|house style|the look|grain|chapter (marks?|titles?|cards?))\b/.test(t)) return { rule: "house", on: !OFF.test(t) };
  return null;
}

const STANDS: Record<WideRule, [on: string, off: string]> = {
  house: ["The film has the house look: the light, the grain, the chapter marks and the sound.", "The film is its shots, with nothing laid over them."],
  score: ["A scene has its own music, made from its picture.", "A scene has no music of its own."],
  joins: ["A clip’s own sound comes in before its picture and runs on after it, and a still keeps drifting the way the last shot moved.", "Every cut is clean: nothing carries across."],
  photos: ["A real photo is filmed on a table: lit, with the camera drifting over it.", "A photo fills the frame and pushes in slowly."],
  facts: ["The film checks its facts: every claim is traced to a source.", "The film doesn’t ask about sources."],
  captions: ["Captions are on for every spoken line.", "Captions are off."],
  credits: ["Every found shot is credited on screen.", "Found shots are credited together at the end."],
  dissolve: ["The film dissolves into each new section and cuts within it.", "The film cuts everywhere, with no dissolves."],
  strict: ["The film is Strict: nothing generated goes over a claim.", "A generated picture can sit over a claim, labelled “Depiction”, and the claim keeps its receipt."],
  read: ["The film can’t be rendered or exported until every line that names someone is read.", "The film goes out whether or not its lines are read."],
};

/** What the conversation says once a rule is switched, or when it already stood that way. */
export function wideSays(rule: WideRule, on: boolean, already: boolean): string {
  const s = STANDS[rule][on ? 0 : 1];
  return already ? `${s} It was already that way.` : `${s} It’s a rule now, so you can switch it back under Rules.`;
}

// ── stored ───────────────────────────────────────────────────────────────

/** Where this film's rules stand. A film nobody has switched anything on stands on the defaults. */
export async function getWide(db: D1Database, projectId: string): Promise<Wide> {
  const { results } = await db
    .prepare("SELECT rule, on_ FROM film_wide_rules WHERE project_id = ? ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ rule: string; on_: number }>();
  return wideFrom((results ?? []).map((r) => ({ rule: r.rule, on: r.on_ === 1 })));
}

/**
 * Switch a rule. A new row, never an update; a switch to where it already
 * stands writes nothing. True when it changed.
 */
export async function setWide(db: D1Database, projectId: string, rule: WideRule, on: boolean, now = Date.now()): Promise<boolean> {
  if (!isWideRule(rule)) return false;
  const stands = await getWide(db, projectId);
  if (stands[rule] === on) return false;
  await db
    .prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(ulid(now), projectId, rule, on ? 1 : 0, now)
    .run();
  return true;
}
