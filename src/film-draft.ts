/**
 * A FILM FROM A SENTENCE — a first draft of the script, for the person to
 * read before anything is a film.
 *
 * Doc 22 left this as "a model's job (`Direct`)". The canvas's Home takes a
 * sentence; here it gets as far as a script: the model writes scenes of
 * narration from what the person said, and the draft is put in the same box
 * a pasted script goes in (`/film/new`). They read it, change it, and press
 * the same "Lay it out", which is src/film-script.ts and no model at all.
 *
 * WHY IT STOPS AT THE BOX. A film made straight from a model's text would
 * be a film nobody has read, saying things nobody has checked, in the
 * person's voice. In the box it is a draft: it costs a read, it is theirs
 * once they have changed it, and the layout that follows cannot alter a
 * word of it.
 *
 * WHAT THE WRITER MAY NOT DO, and what holds it to that:
 *
 *   - It never gives a time or a length in seconds (invariant 2). It writes
 *     scenes and paragraphs; how long they run is counted from the words.
 *   - It never sees a genre word (invariant 10, src/register.ts): "a video
 *     essay about X" reaches it as "X".
 *   - It may not supply a figure, a date or somebody's words of its own.
 *     Where the argument needs one it writes [check: what is needed], and a
 *     script with one of those still in it cannot be laid out
 *     (`uncheckedIn`, enforced in src/film-script.ts). So "nothing backs
 *     this" is something the person has to meet, not something smoothed
 *     over (invariant 4).
 *   - A sentence carrying a teaser (src/register.ts) is taken out of the
 *     draft by code, and the person is told how many were.
 *
 * WHAT NOTHING HOLDS IT TO. That the draft is true, or good. A plain
 * statement with no number in it is not marked and not checked; "Check the
 * facts" on the film is where that is looked at, afterwards. And there is
 * no eval set for this call: doc 22 asked for one first, and 12-DEFERRED
 * has the argument for shipping the draft-in-a-box without it.
 */

import { ownBrief } from "./own-style.ts";
import type { Env } from "./env.ts";
import { callRouted } from "./breaker.ts";
import { assistantText, usageTokens } from "./grounding.ts";
import { resolveFor } from "./models.ts";
import { plainRegister, teaserMarkers } from "./register.ts";
import { jsonIn } from "./sketch-draw.ts";
import { uncheckedIn } from "./film-script.ts";
import { meter } from "./usage.ts";

export const FILM_DRAFT_VERSION = "film-draft-1";
/** The least and most scenes a draft has, and paragraphs a scene. */
export const SCENES = [3, 10] as const;
export const PARAGRAPHS = [1, 5] as const;
/** The longest sentence taken to draft from. */
export const TOPIC_MAX = 600;
/**
 * Room for a draft, and for a model that thinks first. It was 8000: asked
 * for real (scripts/probe-writers.ts, 10 Dec) one draft in three spent all
 * of it and came back cut off, which the person saw as "nothing usable".
 */
export const FILM_DRAFT_TOKENS = 16000;

export const FILM_DRAFT_SCHEMA = {
  name: "film_draft",
  strict: true,
  schema: {
    type: "object",
    additionalProperties: false,
    required: ["title", "claim", "scenes"],
    properties: {
      title: { type: "string" },
      claim: { type: "string" },
      scenes: {
        type: "array",
        minItems: SCENES[0],
        maxItems: SCENES[1],
        items: {
          type: "object",
          additionalProperties: false,
          required: ["name", "paragraphs"],
          properties: { name: { type: "string" }, paragraphs: { type: "array", minItems: PARAGRAPHS[0], maxItems: PARAGRAPHS[1], items: { type: "string" } } },
        },
      },
    },
  },
} as const;

export interface FilmDraft {
  title: string;
  claim: string;
  scenes: Array<{ name: string; paragraphs: string[] }>;
}

export function filmDraftSystem(): string {
  return [
    "You write the first draft of a script that one person will read aloud, in their own voice, over pictures. They gave you what it is about. They will rewrite your draft before using it.",
    `Write ${SCENES[0]} to ${SCENES[1]} scenes. Each scene has a short plain name and ${PARAGRAPHS[0]} to ${PARAGRAPHS[1]} paragraphs of what is said. Each scene makes one step of the argument, and the last one says where the argument lands.`,
    "Write the way a person talks when they are explaining something they have thought about: plain sentences, first person where a person is needed, nothing addressed to the viewer, no questions left hanging, no promise of what is coming.",
    "Give a title of a few words that names the subject, and a claim: one sentence saying what the whole thing argues.",
    "You do not know the facts. Do not supply any figure, date, name of a study, or anybody's words. Where the argument needs one, write [check: what is needed] in its place, for example [check: the year the law passed]. Use what the person's own sentence states as given.",
    "Do not say how long anything runs.",
    'Answer with JSON only: {"title": ..., "claim": ..., "scenes": [{"name": ..., "paragraphs": [...]}]}.',
  ].join("\n");
}

export function filmDraftUser(topic: string): string {
  return `It is about: ${plainRegister(topic).said.trim()}`;
}

const tidy = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/**
 * The model's answer as a draft, with every teaser sentence taken out.
 * Closed: a shape that isn't the schema's, or too few scenes with anything
 * in them, is null.
 */
export function readDraft(response: unknown): { draft: FilmDraft; removed: number } | null {
  const text = assistantText(response) || (typeof response === "string" ? response : "");
  const given = response && typeof response === "object" && typeof (response as { response?: unknown }).response === "object" ? (response as { response: unknown }).response : null;
  const o = (text.trim() ? jsonIn(text) : given) as { title?: unknown; claim?: unknown; scenes?: unknown } | null;
  if (!o || !Array.isArray(o.scenes)) return null;
  let removed = 0;
  const scenes: FilmDraft["scenes"] = [];
  for (const s of o.scenes.slice(0, SCENES[1]) as Array<{ name?: unknown; paragraphs?: unknown }>) {
    if (!s || typeof s !== "object" || !Array.isArray(s.paragraphs)) continue;
    const paragraphs: string[] = [];
    for (const p of s.paragraphs.slice(0, PARAGRAPHS[1])) {
      let para = tidy(p, 4000);
      for (const m of teaserMarkers(para)) {
        if (!para.includes(m.sentence)) continue;
        para = para.replace(m.sentence, "").replace(/\s+/g, " ").trim();
        removed++;
      }
      if (para) paragraphs.push(para);
    }
    /* A heading is one line and starts no markup of its own. */
    const name = tidy(s.name, 80).replace(/^[#\s]+/, "").replace(/^Act\s+\d+\s*[:.]\s*/i, "");
    if (name && paragraphs.length) scenes.push({ name, paragraphs });
  }
  if (scenes.length < SCENES[0]) return null;
  return { draft: { title: tidy(o.title, 140), claim: tidy(o.claim, 300), scenes }, removed };
}

/** The draft as a script the layout reads: a "#" line a scene, a blank line between paragraphs. */
export function draftToScript(d: FilmDraft): string {
  return d.scenes.map((s) => [`# ${s.name}`, ...s.paragraphs].join("\n\n")).join("\n\n");
}

export type Drafted = { title: string; claim: string; script: string; removed: number; unchecked: number } | { problem: string };

export const DRAFT_PROBLEMS = {
  empty: "Say what the video is about, in a sentence.",
  away: "The writer couldn't be reached. Try again in a minute, or paste a script of your own.",
  nothing: "Nothing usable came back from that sentence. Say a little more about what it argues, or paste a script of your own.",
} as const;

type Ask = (system: string, user: string) => Promise<unknown>;

/** The draft, with the model as a function so it can be run without one. */
export async function draftFilmWith(ask: Ask, topic: string): Promise<Drafted> {
  const said = topic.replace(/\s+/g, " ").trim().slice(0, TOPIC_MAX);
  if (!plainRegister(said).said.trim()) return { problem: DRAFT_PROBLEMS.empty };
  let raw: unknown;
  try {
    raw = await ask(filmDraftSystem(), filmDraftUser(said));
  } catch {
    return { problem: DRAFT_PROBLEMS.away };
  }
  const read = readDraft(raw);
  if (!read) return { problem: DRAFT_PROBLEMS.nothing };
  const script = draftToScript(read.draft);
  return { title: read.draft.title, claim: read.draft.claim, script, removed: read.removed, unchecked: uncheckedIn(script).length };
}

/** Ask the director model, metered. */
export async function draftFilm(env: Env, userId: string, topic: string): Promise<Drafted> {
  const own = await ownBrief(env.DB, userId);
  return draftFilmWith(async (system, user) => {
    const model = resolveFor("direct", env);
    const out = await callRouted(env, "direct", model, { system: own ? `${system}\n\n${own}` : system, user, maxTokens: FILM_DRAFT_TOKENS, schema: FILM_DRAFT_SCHEMA as unknown as Record<string, unknown> }, { promptVersion: FILM_DRAFT_VERSION, where: "film-draft" });
    const used = usageTokens(out.raw);
    await meter(env.DB, { user_id: userId, job_type: "pass", tokens_in: used.tokensIn, tokens_out: used.tokensOut, provider: model.provider === "anthropic" ? "anthropic" : "workers-ai", outcome: "found" }).catch(() => undefined);
    return out.raw;
  }, topic);
}

/** What the page says above a draft it has just put in the box. */
export function draftNote(d: { removed: number; unchecked: number }): string {
  const parts = ["A first draft, written from your sentence. Nothing in it has been checked. Read it and change it before you lay it out."];
  if (d.unchecked) parts.push(`${d.unchecked === 1 ? "One place says" : `${d.unchecked} places say`} [check: …] where a fact is needed. Fill ${d.unchecked === 1 ? "it" : "each"} in or take ${d.unchecked === 1 ? "it" : "them"} out: a script can't be laid out with one left.`);
  if (d.removed) parts.push(`${d.removed === 1 ? "One sentence was" : `${d.removed} sentences were`} taken out for sounding like a trailer.`);
  return parts.join(" ");
}
