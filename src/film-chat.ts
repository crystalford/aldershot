/**
 * WHAT THE FILM'S CONVERSATION IS TOLD before it answers in words
 * (src/talk-stream.ts): who it is, how to talk, what saying something here
 * can do, and the film as it stands — its claim, its scenes and their lines,
 * how much is made and recorded, and the conversation so far.
 *
 * The things it can point to are the conversation's own, each phrased the
 * way the conversation catches it (src/film-talk.ts, src/film-wide.ts), so a
 * person who says what it suggests gets it done.
 */

import { ownLine } from "./film-plan.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { TalkLine } from "./film-talk-store.ts";
import type { TalkTurn } from "./talk-stream.ts";
import { fmt } from "./rules.ts";

/** About how much of the script it is shown: enough for a feature-length essay's scene titles and the start of each line. */
export const SCRIPT_CHARS = 9000;
/** How many earlier lines of the conversation it hears. */
export const HISTORY = 10;

export const CAN_SAY = [
  "An edit, in plain words, done at once and played back with an Undo: “freeze him there”, “run back what he said”, “go closer on “never””, “cut the bit about the door”, “tighten the middle”, “move this to the start”. “Him” and “this” are the shot the player is on.",
  "“Fill the video” — Scout finds the real things, Sketch draws the rest.",
  "“Direct the video” (the button beside Fill) — decides what every untouched shot shows.",
  "“What does this scene need?” with a scene open.",
  "“How much is left to record?”",
  "A question about their footage — answered with the lines that say it, timed.",
  "Film-wide rules: “captions on”, “credits at the end”, “cut everywhere”, “make it strict”, “check the facts”, “drop the house look”.",
  "A direction in plain words, like “make act two feel like an old documentary” — it is planned as steps to approve.",
  "In a video whose parts are told as scenes: how it should look and move, in their own words (“slower and darker, like the opening of Dune”). With no scene open it is kept as the video’s style and every scene made afterwards is made to it; with a scene open it offers to make that scene again that way, which costs about fifty cents on their own Claude key.",
  "A picture of how the video should look, in the same videos: given with the plus beside this box, pasted into it, or under Rules. Whoever writes the scenes looks at it for the light, the colour and how much is on screen; it is never shown in the video. You can’t see pictures yourself, so don’t describe one.",
];

export function filmChatSystem(o: { title: string; claim: string; film: ComputedFilm; made: number; shots: number }): string {
  const f = o.film;
  let script = "";
  for (const s of f.sections) {
    const lines = s.blocks.map((b) => (ownLine(b) ? b.sound.text : `[${b.picture.what}]`).slice(0, 160)).join(" / ");
    const add = `${s.n}. ${s.title} — ${lines}\n`;
    if (script.length + add.length > SCRIPT_CHARS) {
      script += `… and ${f.sections.length - s.n + 1} more scenes.\n`;
      break;
    }
    script += add;
  }
  return [
    "You are Aldershot, talking with the person making this video, like a good editor beside them.",
    "Talk plainly and briefly: a few sentences, as a person would say them. No hype, no lists unless they ask, no headings.",
    "This reply doesn't change the video: an edit is done when it is said as one. When they want something done, say the words or the button that do it here:",
    ...CAN_SAY.map((c) => `- ${c}`),
    "Never say something was done when it wasn't. Don't invent facts about their footage or their sources: if they ask what their footage says, tell them to ask it as a question here, and it will answer with the lines.",
    "",
    `The video: “${o.title}”. What it argues: ${o.claim || "not said yet"}.`,
    `It runs ${fmt(f.totalS)}. ${o.made} of ${o.shots} shots are made. Their voice: ${fmt(f.voice.recordedS)} recorded of ${fmt(f.voice.totalS)}.`,
    "Its scenes and lines:",
    script.trim(),
  ].join("\n");
}

/** The conversation so far, as turns: theirs and the film's, oldest first, ending with what they just said. */
export function chatTurns(talk: TalkLine[], said: string): TalkTurn[] {
  const turns: TalkTurn[] = talk
    .filter((l) => l.text.trim())
    .slice(-HISTORY)
    .map((l) => ({ role: l.who === "you" ? "user" : "assistant", content: l.text.slice(0, 1200) }));
  /* Turns alternate, and start with theirs: neighbours from one side are joined, and a leading reply is dropped. */
  const out: TalkTurn[] = [];
  for (const t of [...turns, { role: "user" as const, content: said }]) {
    const last = out[out.length - 1];
    if (last && last.role === t.role) last.content += `\n\n${t.content}`;
    else if (out.length || t.role === "user") out.push({ ...t });
  }
  return out;
}
