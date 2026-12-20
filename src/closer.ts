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
 * And it proposes (20 Dec), two of the research's three: the moment
 * furthest from every kind (src/kinds.ts: the one least like any other in
 * the footage, when it is its own kind), and the latest by when its video
 * was recorded, when the cut's videos were recorded on more than one day.
 * Each with its reason, and each a press away; the person still chooses.
 * The third, one where another voice answers, needs who is speaking, which
 * a read doesn't keep for most videos.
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
  /** What it proposes to end on, each with why: at most two, never the one it ends on already. */
  proposals?: Array<{ id: string; quote: string; why: string }>;
}

/** A cut moment, for proposing: how like the rest of the footage it is at most, its kind's name, and when its video was recorded. */
export interface CloserCandidate {
  id: string;
  quote: string;
  nearest: number | null;
  kind: string | null;
  recordedAt: number | null;
}

/** The research's proposals that can be made here: the one unlike the rest, and the latest. */
export function closerProposals(cut: CloserCandidate[], unlike: number, endsOn: string | null): Array<{ id: string; quote: string; why: string }> {
  const out: Array<{ id: string; quote: string; why: string }> = [];
  const open = cut.filter((m) => m.id !== endsOn);
  const lone = open.filter((m) => m.nearest !== null && m.nearest < unlike).sort((a, b) => (a.nearest ?? 0) - (b.nearest ?? 0))[0];
  if (lone && cut.length >= 3) out.push({ id: lone.id, quote: closerQuote(lone.quote, 80), why: lone.kind ? `It’s unlike the rest: the only one about ${lone.kind}.` : "It’s unlike the rest of the footage." });
  const dated = cut.filter((m) => m.recordedAt !== null);
  const days = new Set(dated.map((m) => new Date(m.recordedAt!).toISOString().slice(0, 10)));
  if (days.size > 1) {
    const last = open.filter((m) => m.recordedAt !== null).sort((a, b) => b.recordedAt! - a.recordedAt!)[0];
    const latest = Math.max(...dated.map((m) => m.recordedAt!));
    if (last && last.recordedAt === latest && !out.some((p) => p.id === last.id)) {
      out.push({ id: last.id, quote: closerQuote(last.quote, 80), why: `It’s the latest: recorded ${new Date(last.recordedAt!).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.` });
    }
  }
  return out;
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
