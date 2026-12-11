/**
 * THE CLOSER — the research's last step in choosing a Pattern cut
 * (docs/research/raw/pass-4-choosing-and-composing.md, Question 1):
 *
 *   "I found no study on choosing a closing instance that reframes a
 *    sequence. The product should propose candidates and ask."
 *
 * The order decides where every moment goes; the last one is what people
 * leave with, and no measure here knows which moment reframes the rest.
 * So the cut asks. The person's choice is a rule (kind "close",
 * src/rules.ts): that moment goes last whatever the order makes of the
 * others, it reads as a sentence in the rules pane, and switched off the
 * order decides again.
 *
 * It moves a moment that is in the cut and keeps nothing: a closer the
 * rules have since taken out is a rule doing nothing, and this says so
 * instead of ending the cut on something else in silence.
 *
 * Not built: the research's three proposals (the instance furthest from
 * every kind, the latest by date, one where another voice answers). They
 * need kinds, a date for each video and who is speaking, and the cut room
 * has none of the three. The person chooses from the cut's own moments.
 */

import { ruleKey, type Rule } from "./rules.ts";

/** A quote, short enough to be a rule's sentence. */
export function closerQuote(quote: string, max = 60): string {
  const t = quote.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : t.slice(0, max)).replace(/[\s,;:.—–-]+$/, "")}…`;
}

/** The rule a choice makes. One a cut: a second choice replaces the first (applyRule). */
export function closerRule(m: { id: string | number; quote: string }): Rule {
  const r: Omit<Rule, "id"> = { kind: "close", on: true, cid: m.id, text: `End on “${closerQuote(m.quote)}”.` };
  return { ...r, id: ruleKey(r) };
}

export interface CloserView {
  /** chosen: the cut ends on it. gone: chosen, and not in the cut now. none: nobody has chosen. */
  state: "chosen" | "gone" | "none";
  says: string;
  /** The moments that can be chosen: the cut's own, as it runs. */
  choices: Array<{ id: string; quote: string }>;
}

export const CLOSER_ASKS = "Choose the moment it ends on.";
export const CLOSER_WHY = "The order places everything else. The last moment is the one people leave with, and nothing measured here knows which it should be.";

/**
 * @param rules the cut's rules as stored.
 * @param cut the moments in the cut, in the order it runs.
 * @param quoteOf any moment's words, for a closer that is no longer in the cut.
 */
export function closerView(rules: Rule[], cut: Array<{ id: string; quote: string }>, quoteOf: (id: string) => string | undefined): CloserView | null {
  const rule = rules.find((r) => r.kind === "close" && r.on && r.cid !== undefined);
  const choices = cut.map((m) => ({ id: m.id, quote: closerQuote(m.quote, 80) }));
  if (rule) {
    const id = String(rule.cid);
    const here = cut.find((m) => m.id === id);
    if (here) return { state: "chosen", says: `It ends on “${closerQuote(here.quote, 100)}”.`, choices: choices.filter((c) => c.id !== id) };
    const was = quoteOf(id);
    return { state: "gone", says: `You chose “${closerQuote(was ?? "a moment", 100)}” to end on, and it isn’t in the cut now. Keep it, or choose another.`, choices };
  }
  /* One moment ends the cut whatever anybody chooses. */
  if (cut.length < 2) return null;
  return { state: "none", says: CLOSER_ASKS, choices };
}
