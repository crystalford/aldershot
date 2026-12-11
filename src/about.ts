/**
 * WHAT A CUT IS ABOUT — the subject of its sentence, as a rule.
 *
 * A cut is first made from what the sentence's search found
 * (src/assemble.ts, findMaterial): "the kettle" finds two moments. Until 11
 * Dec 2026 nothing kept that. The subject was "the search's job, never a
 * rule" (src/cut-route.ts), so the first cut was the search's two moments
 * and every re-make of it (any press: an order, a moment, the closer) was
 * all of its footage through its rules: eight moments about everything.
 * Invariant 1 says a cut is re-produced from rules and moments; this one
 * could not be, because what chose its moments was written down nowhere.
 *
 * So what the search found is a rule: "Only what's about “the kettle”.",
 * naming the moments. The engine takes everything else in the cut's
 * footage out by it (src/rules.ts, step 4b). It reads as a sentence in the
 * rules pane, each moment it took out says so on its Footage row, and
 * switched off the cut is its whole footage through the other rules.
 *
 * WHAT cut-route.ts STILL MEANS. A model must not turn a subject into a
 * keep or a drop of a kind of moment ("my rambling walk" is not "lose the
 * rambling"). That stands. This rule is made by code from what retrieval
 * returned; no model writes it.
 *
 * NAMED MOMENTS, NOT WORDS. Rule.words exists for a subject said in words
 * ("no politics"), and its comment warns that a list of ids goes stale as
 * footage is read. Here the list is the point: the search may have gone by
 * meaning, which words cannot re-produce, and re-running a search on every
 * press would charge for editing (invariant 5). Footage read later is not
 * in the list, shows on the Footage tab as out by this rule, and is one
 * press from being kept.
 *
 * NOT MADE when the search narrowed nothing (it found all of the cut's
 * footage), or found nothing and fell back to the most recent: a rule
 * about nothing is a line in the pane that reads as a promise.
 */

import { ruleKey, type Rule } from "./rules.ts";

/** The sentence, short enough to sit inside a rule's. */
export function aboutWords(brief: string, max = 60): string {
  const t = brief.trim().replace(/\s+/g, " ").replace(/[“”"]/g, "");
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : t.slice(0, max)).replace(/[\s,;:.—–-]+$/, "")}…`;
}

/**
 * The rule for what a sentence's search found, or null when it narrowed nothing.
 *
 * @param footage every moment the cut could be made from.
 * @param found the ones the search returned, of those.
 * @param how how the search went; "recent" is no search at all.
 */
export function aboutRule(brief: string, footage: Array<{ id: string }>, found: Array<{ id: string }>, how: "meaning" | "words" | "recent"): Rule | null {
  if (how === "recent" || !found.length) return null;
  const ids = new Set(found.map((m) => m.id));
  if (!footage.some((m) => !ids.has(m.id))) return null;
  const r: Omit<Rule, "id"> = { kind: "about", on: true, cids: found.map((m) => m.id), text: `Only what’s about “${aboutWords(brief)}”.` };
  return { ...r, id: ruleKey(r) };
}

/** Every moment a cut's rules name, on or off: they are part of its footage wherever in the library they are. */
export function namedBy(rules: Rule[]): string[] {
  const out = new Set<string>();
  for (const r of rules) {
    if (r.cid !== undefined) out.add(String(r.cid));
    for (const id of r.cids ?? []) out.add(String(id));
  }
  return [...out];
}
