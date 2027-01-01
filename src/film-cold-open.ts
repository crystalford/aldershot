/**
 * THE COLD OPEN (decision 125): the film starts inside its strongest moment,
 * stops on it, and only then says what it is called.
 *
 * [cold open: "words"] at the top of a script is somebody heard later in the
 * film, for those words of theirs. It is read as the script that makes it,
 * before anything else reads the script: a section of its own with the same
 * clip and the title after it. So the film has it as shots like any other,
 * the script it writes back shows how it is made, and changing the clip later
 * in the film changes nothing at the front.
 *
 * ONLY WORDS THE FILM PLAYS AGAIN. A cold open that the film never comes back
 * to is a trick on whoever stayed for it, so one that isn't in the script is
 * refused, with why.
 *
 * PURE. A script in, a script out.
 */
import { placeOf } from "./film-over.ts";

/** What its section is called: how the title marks and the picture check know it. */
export const COLD_OPEN = "Cold open";
const ASKED = /\[\s*cold open\s*(?::\s*([^\]]*))?\]/gi, HEARD = /\|\s*(?:with )?(?:its |his |her |their )?own (?:sound|voice|words)\s*(?=[|\]])/i;
const bare = (t: string): string => t.trim().replace(/^["“”']+|["“”']+$/g, "").trim();
/** How long the title is up for. */
const TITLE_S = 4;

/** Somebody heard in a script: what they say, and the cue that plays it. */
export function heardIn(script: string): Array<{ words: string; cue: string }> {
  const out: Array<{ words: string; cue: string }> = [];
  for (const m of script.matchAll(/["“]([^"“”]{2,1200})["”]\s*(\[\s*(?:clip|video|footage|film)\s*:[^\]]*\])/gi)) if (HEARD.test(m[2])) out.push({ words: m[1].replace(/\s+/g, " ").trim(), cue: m[2].replace(/\s+/g, " ") });
  return out;
}

/** The script with its cold open written out, or what is wrong with the one it asks for. */
export function withColdOpen(script: string, title: string): { script: string } | { problem: string } {
  const all = [...script.matchAll(ASKED)];
  if (!all.length) return { script };
  if (all.length > 1) return { problem: "A video opens once. Leave one [cold open: …] in." };
  const want = bare(all[0][1] ?? ""), rest = script.replace(ASKED, "").replace(/^\s+/, "");
  if (!want) return { problem: "[cold open] needs the words it opens on, from somebody heard in the video: [cold open: \"their words\"]." };
  const from = heardIn(rest).find((h) => placeOf(h.words, want) !== null);
  if (!from) return { problem: `“${want.slice(0, 80)}” isn’t said by anybody in this script, so the video can’t open on it. Use words from a clip with own sound that is in the video.` };
  /* What is done to the clip where it comes again is for there. */
  const cue = from.cue.replace(/\|\s*hold(?:\s+[\d.]+)?\s*(?=[|\]])/i, "").replace(/\s*\]$/, "]"), headed = /^#/m.test(rest) ? rest : `# ${title}\n\n${rest}`, deep = /^##\s/m.test(rest) && /^#\s/m.test(rest) ? "##" : "#";
  /* The heading has to be one of the film's own scenes: under a first act where it has acts. */
  const block = `${deep} ${COLD_OPEN}\n\n"${want}"\n${cue}\n[no music]\n\n[title: ${title.replace(/[[\]|/]/g, " ").replace(/\s+/g, " ").trim()} | ${TITLE_S} seconds]\n[music up]\n\n`;
  if (deep === "#") return { script: `${block}${headed}` };
  const at = headed.search(/^#\s.*$/m), end = headed.indexOf("\n", at) + 1;
  return { script: `${headed.slice(0, end)}\n${block}${headed.slice(end).replace(/^\n+/, "")}` };
}
