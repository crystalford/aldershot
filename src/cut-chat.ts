/**
 * THE CUT'S CONVERSATION, ANSWERED IN WORDS (the upgrade list's sixth swing,
 * second part; the film's is src/film-chat.ts).
 *
 * The cut's box used to send every sentence to a pass: "what do you think of
 * the opening?" ran the model over the transcript as an instruction and came
 * back "no matches", after a page reload. Now what asks for a change still
 * runs as a pass, exactly as before, and what asks to talk it over is
 * answered in words, streamed as it is written (src/talk-stream.ts).
 *
 * Which is which is read here, in code, before any model is asked
 * (deterministic first): a request ("can you cut…") or a sentence with a
 * change verb in it is a change; a question or a remark without one is talk.
 * When in doubt it is a change, because that is what the box did before.
 *
 * A reply may quote the cut. Each quote is looked for, word for word, in the
 * cut's own transcript after the reply is written, and a quote that isn't
 * there is said not to be (invariant 4: "nothing backs this" is reachable).
 */
import type { TalkTurn } from "./talk-stream.ts";

/** About how much of the transcript the reply is shown. */
export const TRANSCRIPT_CHARS = 9000;
/** How many earlier turns of the conversation it hears. */
export const CUT_HISTORY = 10;

/* Asking for something to be done: "can you", "please", "let's". */
const REQUEST = /^(?:can|could|would|will) you\b|^please\b|^let'?s\b|^go ahead\b/i;
/* Starting with a change, as an instruction does, even with a question mark after it. */
const IMPERATIVE = /^(?:cut|remove|trim|keep|drop|delete|shorten|tighten|lose|swap|reorder|move|put|lead with|start with|end with|open with|close with|make|add|get rid of|speed up|slow down|split|join|mute|take out)\b/i;
/* A word that changes the cut. */
const CHANGE =
  /\b(?:cut|cuts|cutting|remove|trim|keep|drop|delete|shorten|tighten|lose|swap|reorder|move|put|lead with|start with|end with|open with|close with|make (?:it|this|the)|add|only|get rid of|speed (?:it )?up|slow (?:it )?down|split|join|mute|caption|reframe|half as long|shorter|longer)\b/i;
/* Asking a question, or for an opinion. */
const QUESTION = /\?\s*$|^(?:what|why|how|who|where|when|which|do|does|did|is|are|was|were|should|would it|could it|am i|have i|has)\b|\b(?:what do you (?:think|reckon)|thoughts on|your take|tell me|explain|honestly)\b/i;

/**
 * Whether what was said asks for a change (a pass) or to talk it over (a
 * reply in words). `understood` is whether the cut's own patterns read it as
 * a rule ("as it happened", "calmest first", "no swearing"): those were
 * always changes, whatever they look like as sentences, and stay so.
 */
export function talkOrChange(text: string, understood = false): "talk" | "change" {
  const t = text.trim();
  if (understood || REQUEST.test(t) || IMPERATIVE.test(t)) return "change";
  if (QUESTION.test(t)) return "talk";
  return CHANGE.test(t) ? "change" : "talk";
}

/** The words and buttons that change the cut here, as the box and its rows name them (src/ui/pages/cut.ts). */
export const CUT_CAN_SAY = [
  "“Remove “um” and “uh”” and “Tighten silences” — counted, and applied at once.",
  "“Start where I start”, “Keep only the good bits”, “Cut the tangents”, “Lead with the best line”.",
  "Any change in their own words in the box, like “cut the sponsor read” or “make it half as long” — it runs as a pass they can undo.",
  "Find, on the page, for a word in the cut.",
];

export interface CutChatFacts {
  title: string;
  brief: string | null;
  rules: string[];
  /** The kept lines, in order. */
  kept: string[];
  struck: number;
  runtimeS: number;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function cutChatSystem(f: CutChatFacts): string {
  let script = "";
  for (const [i, line] of f.kept.entries()) {
    const add = `${line}\n`;
    if (script.length + add.length > TRANSCRIPT_CHARS) {
      script += `… and ${f.kept.length - i} more lines.\n`;
      break;
    }
    script += add;
  }
  return [
    "You are Aldershot, talking with the person editing this cut, like a good editor beside them.",
    "Talk plainly and briefly: a few sentences, as a person would say them. No hype, no lists unless they ask, no headings.",
    "You can't change the cut in this reply. When they want something done, say the words or the button that do it here:",
    ...CUT_CAN_SAY.map((c) => `- ${c}`),
    "Never say something was done when it wasn't. When you quote the cut, quote its words exactly, in quotation marks, and only words that are in the transcript below. Don't invent what was said.",
    "",
    `The cut: “${f.title}”.${f.brief ? ` What they asked for: ${f.brief}.` : ""}`,
    `It runs ${mmss(f.runtimeS)}, ${f.kept.length} lines kept and ${f.struck} cut.${f.rules.length ? ` Its rules: ${f.rules.join("; ")}.` : ""}`,
    "What is kept, in order:",
    script.trim() || "(nothing kept yet)",
  ].join("\n");
}

/** One earlier turn: theirs, or the cut's — a pass's instruction and result count as a turn each. */
export interface CutTurn {
  who: "you" | "story";
  text: string;
  at: number;
}

/** The conversation so far as turns that alternate and start with theirs, ending with what they just said. */
export function cutTurns(earlier: CutTurn[], said: string): TalkTurn[] {
  const turns = [...earlier]
    .sort((a, b) => a.at - b.at)
    .filter((t) => t.text.trim())
    .slice(-CUT_HISTORY)
    .map((t) => ({ role: t.who === "you" ? ("user" as const) : ("assistant" as const), content: t.text.slice(0, 1200) }));
  const out: TalkTurn[] = [];
  for (const t of [...turns, { role: "user" as const, content: said }]) {
    const last = out[out.length - 1];
    if (last && last.role === t.role) last.content += `\n\n${t.content}`;
    else if (out.length || t.role === "user") out.push({ ...t });
  }
  return out;
}

/* Words, lower-cased, with the punctuation and curly quotes a transcript and a reply disagree on taken out. */
const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");

/** The quotes in a reply that the transcript doesn't have word for word. Short ones (under four words) aren't counted as quotes. */
export function quotesNotFound(reply: string, transcript: string[]): string[] {
  const hay = ` ${words(transcript.join(" "))} `;
  const quotes = [...reply.matchAll(/[“"]([^”"]{8,400})[”"]/g)].map((m) => m[1].trim());
  return quotes.filter((q) => words(q).split(" ").length >= 4 && !hay.includes(` ${words(q)} `));
}

/** What is added to a reply whose quote isn't in the cut, so it never passes as one. */
export const notFoundSays = (q: string[]) =>
  `\n\n(I couldn’t find ${q.map((x) => `“${x.length > 80 ? `${x.slice(0, 80)}…` : x}”`).join(" or ")} word for word in this cut, so don’t take ${q.length === 1 ? "it" : "them"} as a quote.)`;

/** The cut's own conversation lines, oldest first. */
export async function cutTalk(db: D1Database, projectId: string, limit = 30): Promise<CutTurn[]> {
  const r = await db
    .prepare("SELECT who, text, created_at AS at FROM cut_talk WHERE project_id = ? ORDER BY created_at DESC LIMIT ?")
    .bind(projectId, limit)
    .all<CutTurn>();
  return (r.results ?? []).reverse().map((t) => ({ who: t.who, text: t.text, at: t.at }));
}

/** What was said and the reply to it, kept as the conversation is. */
export async function addCutExchange(db: D1Database, projectId: string, said: string, reply: string, at = Date.now()): Promise<void> {
  const ins = db.prepare("INSERT INTO cut_talk (id, project_id, who, text, created_at) VALUES (?, ?, ?, ?, ?)");
  await db.batch([ins.bind(crypto.randomUUID(), projectId, "you", said.slice(0, 2000), at), ins.bind(crypto.randomUUID(), projectId, "story", reply.slice(0, 6000), at + 1)]);
}
