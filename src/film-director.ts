/**
 * THE DIRECTOR: one pass over the whole script that decides what is on
 * screen, shot by shot.
 *
 * The upgrade list's third swing. A film laid out from a script starts with
 * every shot "a drawing for" its line (src/film-script.ts) — which is
 * honest, and means a film filled as it stands is drawings from start to
 * finish. A video essay isn't made like that: something real where the line
 * names something that happened, a graphic where it explains, a depiction
 * where it asks you to imagine, and now and then the words themselves, big.
 *
 * So the director reads every line at once — the order matters, because
 * rhythm is what one shot does beside the next — and says for each shot one
 * of four things and what is seen:
 *
 *   draw    a graphic Sketch draws (src/sketch.ts, the essay kit among them)
 *   find    something real Scout goes out for (a "wanted" shot)
 *   depict  a generated picture, labelled — only where the film may have one
 *   words   the line itself, big and moving over the picture ("kinetic")
 *
 * THE MODEL CHOOSES; CODE DECIDES (invariant 2's spirit: it directs, a
 * deterministic pass places). `rhythm` then holds the choices to rules a
 * person could check by eye: words only for a short line, once a section at
 * most, never two in a row; a depiction only where the film allows one, at
 * most one shot in four; something to find at most one shot in three, since
 * an unfound shot is a gap until it is found. A description that puts words
 * in somebody's mouth — a quote the line doesn't have — is dropped.
 *
 * ONLY SHOTS NOBODY HAS TOUCHED. A shot is directed while it is still the
 * script's "A drawing for …": anything the person changed, or a rule made,
 * is theirs and left alone. Every change is written as the shot's page
 * writes it (`editShot`), so it is a rule like any other, on the Rules lens,
 * and switched off there.
 */

import { ownLine } from "./film-plan.ts";
import type { Env } from "./env.ts";
import { resolveFor } from "./models.ts";
import { callRouted } from "./breaker.ts";
import { assistantText, usageTokens } from "./grounding.ts";
import { wasTruncated } from "./llm.ts";
import { jsonIn } from "./sketch-draw.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";

export const SHOWS = ["draw", "find", "depict", "words"] as const;
export type Show = (typeof SHOWS)[number];

/** A shot the director may decide: still the script's own "A drawing for …". */
export const UNTOUCHED = /^A drawing for “/;

export interface Directed {
  ref: BlockRef;
  show: Show;
  /** What is seen, in a sentence. */
  what: string;
}

/** A word count under which a line can be its own picture. */
export const WORDS_MAX = 16;
/** At most one depiction in this many shots, and one shot to find in this many. */
export const DEPICT_EVERY = 4;
export const FIND_EVERY = 3;
/** The most shots sent in one call; a longer film is directed in parts, each told what came before. */
export const STAGE_AT_ONCE = 40;
export const STAGE_VERSION = "stage-1";
export const STAGE_ROOM = 8000;

export const STAGE_SCHEMA = {
  type: "object",
  properties: {
    shots: {
      type: "array",
      items: {
        type: "object",
        properties: { shot: { type: "string" }, show: { type: "string", enum: [...SHOWS] }, what: { type: "string" } },
        required: ["shot", "show", "what"],
      },
    },
  },
  required: ["shots"],
} as const;

export function stageSystem(depict: boolean): string {
  return [
    "You direct a documentary video essay. For each shot you are given its spoken line. Decide what is on screen while it is said.",
    "",
    "For each shot choose one:",
    "- draw: a motion graphic. Good for explaining, numbers, comparisons, timelines, a place, a person's name card, or a post, headline or document that the line itself quotes.",
    "- find: real footage or a real photo of something that happened or exists: an event, a speech, a launch, a place as it looked. Use only when the line names a specific real thing.",
    depict
      ? "- depict: a generated illustration, clearly labelled as one. Good for what can't be filmed: the past, an idea, a scene the line asks you to imagine. Never for evidence."
      : "- depict: not available for this film. Don't use it.",
    "- words: the spoken line itself, big on screen. Only for a short, striking line, and rarely.",
    "",
    "Write `what` as one plain sentence saying what is seen, specific to the line, under 25 words.",
    "Don't invent facts, names, numbers or quotes. If you show what someone posted or printed, copy only words the line gives.",
    "Vary it: a film that shows the same kind of thing shot after shot is dull. Follow the line's meaning first.",
    "",
    "Answer with JSON: {\"shots\": [{\"shot\": \"r1\", \"show\": \"draw\", \"what\": \"…\"}, …]}, one entry per shot you were asked about.",
  ].join("\n");
}

export interface StageShot {
  id: string;
  ref: BlockRef;
  scene: string;
  line: string;
  /** Asked about: still untouched. The rest are context. */
  ask: boolean;
}

/** The film's shots in order, with short ids — r1, r2 — the model copies easily. */
export function stageShots(film: ComputedFilm): StageShot[] {
  let n = 0;
  return film.sections.flatMap((s) =>
    s.blocks.map((b, i) => ({
      id: `r${++n}`,
      ref: { section: s.id, i },
      scene: s.title,
      line: ownLine(b) ? b.sound.text : "",
      ask: b.picture.kind === "sketch" && UNTOUCHED.test(b.picture.what) && ownLine(b) && Boolean(b.sound.text.trim()),
    })),
  );
}

export function stageUser(part: StageShot[], before: string[]): string {
  return [
    before.length ? `Earlier in the film, already decided:\n${before.slice(-8).join("\n")}\n` : "",
    "Shots:",
    ...part.map((s) => `${s.id} [${s.scene}]${s.ask ? "" : " (already set — for context only)"}: ${s.line || "(no words)"}`),
  ].join("\n");
}

const words = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];

/** A description that quotes somebody — words in quotation marks — must quote the line. */
export function quotesBacked(what: string, line: string): boolean {
  const have = new Set(words(line));
  for (const m of what.matchAll(/[“"]([^”"]{8,})[”"]/g)) {
    const used = words(m[1]);
    if (used.filter((w) => have.has(w)).length < 0.8 * used.length) return false;
  }
  return true;
}

/** The model's answer read closed: known ids it was asked about, a known show, a sentence. Anything else is dropped and counted. */
export function readStage(raw: unknown, asked: StageShot[]): { directed: Map<string, { show: Show; what: string }>; dropped: number } {
  const text = assistantText(raw) || (typeof raw === "string" ? raw : "");
  const given = raw && typeof raw === "object" && typeof (raw as { response?: unknown }).response === "object" ? (raw as { response: unknown }).response : null;
  const parsed = (text.trim() ? jsonIn(text) : given ?? raw) as { shots?: unknown } | null;
  const byId = new Map(asked.filter((s) => s.ask).map((s) => [s.id, s]));
  const directed = new Map<string, { show: Show; what: string }>();
  let dropped = 0;
  for (const o of Array.isArray(parsed?.shots) ? (parsed!.shots as Array<Record<string, unknown>>) : []) {
    const s = byId.get(String(o?.shot ?? "").trim());
    const show = String(o?.show ?? "") as Show;
    const what = String(o?.what ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
    if (!s || !(SHOWS as readonly string[]).includes(show) || !what || directed.has(s.id) || !quotesBacked(what, s.line)) {
      dropped += 1;
      continue;
    }
    directed.set(s.id, { show, what });
  }
  return { directed, dropped };
}

/**
 * THE RULES ON TOP, applied in film order. What breaks one becomes a drawing
 * of the same thing, which is always possible and never a gap.
 */
export function rhythm(shots: StageShot[], chosen: Map<string, { show: Show; what: string }>, o: { depict: boolean }): Directed[] {
  const out: Directed[] = [];
  const wordsIn = new Set<string>();
  let lastShow: Show | null = null;
  let depicts = 0, finds = 0, seen = 0;
  for (const s of shots) {
    const c = chosen.get(s.id);
    if (!c) {
      lastShow = null;
      continue;
    }
    seen += 1;
    let show = c.show;
    if (show === "words" && (words(s.line).length > WORDS_MAX || wordsIn.has(s.ref.section) || lastShow === "words")) show = "draw";
    if (show === "depict" && (!o.depict || (depicts + 1) * DEPICT_EVERY > seen + DEPICT_EVERY - 1)) show = "draw";
    if (show === "find" && (finds + 1) * FIND_EVERY > seen + FIND_EVERY - 1) show = "draw";
    if (show === "words") wordsIn.add(s.ref.section);
    if (show === "depict") depicts += 1;
    if (show === "find") finds += 1;
    lastShow = show;
    out.push({ ref: s.ref, show, what: c.what });
  }
  return out;
}

/** What a decision writes to its shot, as the shot's page would (src/film-store.ts, editShot). */
export function shotEdit(d: Directed): { kind: string; what: string; device?: string } {
  if (d.show === "find") return { kind: "wanted", what: d.what };
  if (d.show === "depict") return { kind: "gen", what: d.what };
  if (d.show === "words") return { kind: "sketch", what: d.what, device: "kinetic" };
  return { kind: "sketch", what: d.what };
}

/** What the director did, in a sentence for the page. */
export function stageSays(done: Directed[], dropped: number): string {
  if (!done.length) return "Every shot already has its picture decided, so there was nothing to direct.";
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const count = (s: Show) => done.filter((d) => d.show === s).length;
  const parts = [
    count("draw") ? n(count("draw"), "graphic", "graphics") : "",
    count("find") ? `${n(count("find"), "thing", "things")} to find` : "",
    count("depict") ? n(count("depict"), "depiction", "depictions") : "",
    count("words") ? `${n(count("words"), "line", "lines")} shown as words` : "",
  ].filter(Boolean);
  return `Directed ${n(done.length, "shot", "shots")}: ${parts.join(", ")}. Fill the film to make them.${dropped ? ` ${n(dropped, "answer was", "answers were")} left out because ${dropped === 1 ? "it" : "they"} didn't fit.` : ""}`;
}

/**
 * Directs a film: every untouched shot, in parts of STAGE_AT_ONCE, each told
 * what the parts before it decided. `apply` writes one decision (editShot,
 * passed in so a test can stand in for the store).
 */
/** Asks the director about one part: the model's raw answer. A test stands in for it. */
export type StageAsk = (system: string, user: string) => Promise<unknown>;

export function stageAsk(env: Env): StageAsk {
  const model = resolveFor("stage", env);
  return async (system, user) => {
    const call = (room: number) => callRouted(env, "stage", model, { system, user, maxTokens: room, schema: STAGE_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: STAGE_VERSION });
    let out = await call(STAGE_ROOM);
    /* Cut off before it finished: once more, with twice the room. */
    if (wasTruncated(usageTokens(out.raw).tokensOut, STAGE_ROOM)) out = await call(STAGE_ROOM * 2);
    return out.raw;
  };
}

export async function directFilm(
  ask: StageAsk,
  film: ComputedFilm,
  o: { depict: boolean },
  apply: (d: Directed) => Promise<void>,
  /** Told before each part is read and as the choices are placed, with the shots done of the shots asked (src/job-steps.ts). */
  say?: (step: "reading" | "placing", done: number, total: number) => Promise<void>,
): Promise<{ done: Directed[]; dropped: number }> {
  const shots = stageShots(film);
  const asked = shots.filter((s) => s.ask);
  if (!asked.length) return { done: [], dropped: 0 };
  const chosen = new Map<string, { show: Show; what: string }>();
  let dropped = 0;
  const before: string[] = [];
  let readSoFar = 0;
  for (let from = 0; from < shots.length; from += STAGE_AT_ONCE) {
    const part = shots.slice(from, from + STAGE_AT_ONCE);
    if (!part.some((s) => s.ask)) continue;
    await say?.("reading", readSoFar, asked.length);
    readSoFar += part.filter((s) => s.ask).length;
    const read = readStage(await ask(stageSystem(o.depict), stageUser(part, before)), part);
    /* Left out: an answer that didn't fit, and a shot asked about that no answer was for. */
    dropped += part.filter((s) => s.ask && !read.directed.has(s.id)).length;
    for (const [id, c] of read.directed) {
      chosen.set(id, c);
      before.push(`${id}: ${c.show} — ${c.what}`);
    }
  }
  const done = rhythm(shots, chosen, o);
  let placed = 0;
  for (const d of done) {
    await apply(d);
    placed += 1;
    if (placed % 10 === 0 || placed === done.length) await say?.("placing", placed, done.length);
  }
  return { done, dropped };
}
