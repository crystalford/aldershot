/**
 * ONE BOX, THREE DOORS (the upgrade list's eighth swing; the owner chose
 * "one box that reads what you bring" over clipping as the only front door).
 *
 * What you bring decides what is made, and the box says which before you
 * press anything:
 *   a video with nothing typed (or "shorts", "tiktok", "reels") → shorts
 *   a script pasted in                                        → a film
 *   a subject ("an essay about…", "a video about…")           → an essay
 *   anything else                                             → a cut, as before
 *
 * Read in code (deterministic first): the shorts and essay words are the
 * intent patterns /api/begin already reads (src/intent.ts), and a script is
 * a measurement of what was pasted. The page runs the same reading as you
 * type (DOOR_SCRIPT, built from the same constants), so the line under the
 * box and what the server does can't disagree.
 */
import { readIntent, INTENT_PATTERNS } from "./intent.ts";

export type Door = "shorts" | "film" | "essay" | "ask" | "cut";

/** A sentence that ends in a question mark is asked of the footage, not made into anything. The box had a second button for that (Ask, beside Run it); the owner, 22 Dec: "you have +video, recommend, say it, ask, run it.. like ? wtf". */
export const ASKS = /\?\s*$/;

/** Pasted text this long is a script, whatever else it is. */
export const SCRIPT_LONG = 600;
/** Or three paragraphs or more, at least this long together. */
export const SCRIPT_PARAS = 3;
export const SCRIPT_PARAS_LEAST = 250;
/** Or a heading ("# The launch") over at least this much. */
export const SCRIPT_HEADED_LEAST = 150;

/** Whether pasted text reads as a script: long, in paragraphs, or under headings. */
export function looksLikeScript(text: string): boolean {
  const t = text.trim();
  if (t.length >= SCRIPT_LONG) return true;
  const paras = t.split(/\n\s*\n/).filter((p) => p.trim()).length;
  if (paras >= SCRIPT_PARAS && t.length >= SCRIPT_PARAS_LEAST) return true;
  return /^#{1,3} \S/m.test(t) && t.length >= SCRIPT_HEADED_LEAST;
}

/** `empty`: nothing in the library. A sentence that names no kind of thing is then a subject, since there is nothing to cut. */
export function doorOf(o: { text: string; video: boolean; empty?: boolean }): Door {
  const t = o.text.trim();
  const intent = readIntent(t);
  if (o.video) return !t || intent === "shorts" ? "shorts" : "cut";
  if (!t) return "cut";
  if (looksLikeScript(t)) return "film";
  if (ASKS.test(t)) return "ask";
  return intent === "essay" || (o.empty && intent === "unclear") ? "essay" : "cut";
}

/** What the box says it will make, before anything is pressed. */
export const DOOR_SAYS: Record<Door, string> = {
  shorts: "A video, nothing typed: once it’s read, this finds your ten best shorts.",
  film: "A script: this becomes a video, scene by scene, in your words.",
  essay: "A subject: this plans an essay and looks for what backs it.",
  ask: "A question: this answers with the lines in your footage that say it, and when.",
  cut: "",
};

/** The film's name from a pasted script: its first heading or first line, short. */
export function scriptTitle(script: string): string {
  const head = /^#{1,3} (.+)$/m.exec(script)?.[1];
  const first = (head ?? script.trim().split("\n")[0] ?? "").replace(/^#+\s*/, "").trim();
  const words = first.split(/\s+/).slice(0, 10).join(" ");
  return (words.length > 80 ? `${words.slice(0, 79)}…` : words) || "Untitled video";
}

/**
 * The same reading for the page, as a script that defines `window.doorOf`
 * and `window.DOOR_SAYS`. Built from the constants and patterns above, so
 * the two can't drift; test/door.test.ts runs it beside doorOf.
 */
export const DOOR_SCRIPT = `<script>
(() => {
  const PATTERNS = ${JSON.stringify(INTENT_PATTERNS.map(([k, re]) => [k, re.source, re.flags]))}.map(([k, s, f]) => [k, new RegExp(s, f)]);
  const intent = (t) => { const l = t.toLowerCase(); if (!l.trim()) return "compose"; for (const [k, re] of PATTERNS) if (re.test(l)) return k; return "unclear"; };
  const script = (text) => {
    const t = text.trim();
    if (t.length >= ${SCRIPT_LONG}) return true;
    const paras = t.split(/\\n\\s*\\n/).filter((p) => p.trim()).length;
    if (paras >= ${SCRIPT_PARAS} && t.length >= ${SCRIPT_PARAS_LEAST}) return true;
    return /^#{1,3} \\S/m.test(t) && t.length >= ${SCRIPT_HEADED_LEAST};
  };
  window.doorOf = (o) => {
    const t = (o.text || "").trim();
    const i = intent(t);
    if (o.video) return !t || i === "shorts" ? "shorts" : "cut";
    if (!t) return "cut";
    if (script(t)) return "film";
    if (/${ASKS.source}/.test(t)) return "ask";
    return i === "essay" || (o.empty && i === "unclear") ? "essay" : "cut";
  };
  window.DOOR_SAYS = ${JSON.stringify(DOOR_SAYS)};
})();
</script>`;
