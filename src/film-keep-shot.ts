/**
 * KEEP THIS (decision 219). Somebody is happy with a shot, and then asks for
 * something else, and the shot they were happy with has changed too. So one
 * can be kept: its words, its clips and everything done to it stay as they
 * are, whoever is asked to change the rest. It can still be moved, and the
 * person can still change it by hand on its own page.
 *
 * IT IS IN THE SCRIPT, as [keep this] under the shot, so a connected chat sees
 * it where it reads everything else. And it isn't left to the chat: a change
 * that would touch one is refused here, and nothing is changed.
 */
import { KEEP_CUE } from "./film-over.ts";
import { partsOf } from "./film-write.ts";
import type { FilmNow } from "./film-store.ts";

const flat = (t: string): string => t.replace(/\s+/g, " ").trim();
export const isKept = (part: string): boolean => part.split("\n").some((l) => l.trim().toLowerCase() === KEEP_CUE);
const saidOf = (part: string): string => { const t = flat(part.replace(/\[[^\]]*\]/g, " ")) || flat(part.replace(/^\[\w+:\s*|\|[\s\S]*$/g, "")); return t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t; };

/** The kept shots a new script doesn't have just as they are, by what is said on them. */
export function keptTouched(now: Pick<FilmNow, "film" | "rules">, script: string): string[] {
  const left = flat(script), had = new Map<string, number>();
  const out: string[] = [];
  for (const p of partsOf(now)) {
    if (!isKept(p.text)) continue;
    /* The same shot kept twice has to be there twice. */
    const t = flat(p.text), n = (had.get(t) ?? 0) + 1;
    had.set(t, n);
    if (left.split(t).length - 1 < n) out.push(saidOf(p.text));
  }
  return out;
}
export const keptSays = (touched: readonly string[]): string => `They have asked for ${touched.length === 1 ? "this shot" : "these shots"} to be kept as ${touched.length === 1 ? "it is" : "they are"}, so nothing was changed: ${touched.map((t) => `“${t}”`).join(", ")}. Leave ${touched.length === 1 ? "its part" : "their parts"} of the script word for word, [keep this] included. If it has to change, ask them: they can press Let it change on its page.`;
