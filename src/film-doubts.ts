/**
 * THE DOUBTER'S PATTERNS — the canvas's Argument lens, under the checks
 * (design/canvas Studio.dc.html, PATTERNS): what someone who doesn't believe
 * the film would say, the claims that answer it, and how it stands.
 *
 * The canvas's three ways a doubt can stand, in its words:
 *
 *   Holds up          the doubt is right, and the film says so
 *                     ("Space travel was fiction first")
 *   Has a point       looked at closely, it points the other way
 *                     ("Orbital mechanics is too convenient")
 *   Can't be settled  nothing could show it either way
 *                     ("Every independent check is part of the template")
 *
 * SAID, NOT JUDGED — the same bargain as a source's standing
 * (src/film-claims.ts). The person writes the doubt, says which claims
 * answer it and says how it stands. Nothing here reads a claim against a
 * doubt. What the build does is count: a doubt said to hold up or turn
 * around with no claim answering it is a thing the film asserts and does
 * not show, and one answered by claims with nothing behind them is standing
 * on air. Both are said on the row.
 *
 * A doubt names its claims by where they are ("section:shot"). A claim the
 * film no longer has stops counting and is said to be gone; it is not
 * silently dropped from what the doubt names, so if the line comes back so
 * does the answer.
 *
 * Nothing is deleted (invariant 6): a doubt is set aside, and brought back.
 */

import type { Claim } from "./film-claims.ts";

export const STANDS = ["holds", "turns", "open"] as const;
export type Stands = (typeof STANDS)[number];

export const STANDS_SAYS: Record<Stands, string> = { holds: "Holds up", turns: "Has a point", open: "Can’t be settled" };
/** The same three as a choice, each saying what it means. */
export const STANDS_ASKS: Record<Stands, string> = {
  holds: "Holds up: the doubt is right, and the video says so",
  turns: "Has a point: looked at closely, it points the other way",
  open: "Can’t be settled: nothing could show it either way",
};
export const standsOf = (v: unknown): Stands | undefined => ((STANDS as readonly unknown[]).includes(v) ? (v as Stands) : undefined);

export const DOUBT_MAX = 200;
/** The most claims one doubt names. The canvas's fullest has five. */
export const DOUBT_CLAIMS_MAX = 24;

export interface Doubt {
  id: string;
  text: string;
  stands: Stands;
  /** The claims said to answer it, each as "section:shot". */
  claims: string[];
  on: boolean;
  at: number;
}

export const DOUBT_PROBLEMS = {
  words: "Say the doubt in a sentence.",
  long: `Keep the doubt under ${DOUBT_MAX} characters.`,
  stands: "Say how the doubt stands.",
} as const;
export const doubtProblem = (why: string | undefined): string | null => (why && Object.hasOwn(DOUBT_PROBLEMS, why) ? DOUBT_PROBLEMS[why as keyof typeof DOUBT_PROBLEMS] : null);

const CLAIM_KEY = /^[A-Za-z0-9_-]{1,40}:\d{1,3}$/;

/** A doubt as the form sent it: clean, or the reason it isn't. */
export function readDoubt(v: { text?: string; stands?: string; claims?: string[] }): { doubt: Pick<Doubt, "text" | "stands" | "claims"> } | { why: keyof typeof DOUBT_PROBLEMS } {
  const text = (v.text ?? "").trim().replace(/\s+/g, " ");
  if (!text) return { why: "words" };
  if (text.length > DOUBT_MAX) return { why: "long" };
  const stands = standsOf(v.stands);
  if (!stands) return { why: "stands" };
  const claims = [...new Set((v.claims ?? []).filter((k) => CLAIM_KEY.test(k)))].slice(0, DOUBT_CLAIMS_MAX);
  return { doubt: { text, stands, claims } };
}

export interface DoubtRow {
  doubt: Doubt;
  /** The claims it names that the film still has, in film order. */
  answers: Claim[];
  /** How many it names that the film no longer has. */
  gone: number;
  /** What the count comes to, as the row says it. */
  says: string;
  /** True when the film asserts how this stands and shows nothing for it. */
  bare: boolean;
}

const key = (c: Claim) => `${c.ref.section}:${c.ref.i}`;
const n = (k: number, one: string, many: string) => (k === 1 ? `1 ${one}` : `${k} ${many}`);

/** "Answered by 3 claims · 1 has nothing behind it", or that nothing answers it. */
export function answersSay(stands: Stands, answers: Claim[], gone: number): string {
  const air = answers.filter((c) => !c.receipt).length;
  const parts = [
    answers.length
      ? `Answered by ${n(answers.length, "claim", "claims")}`
      : stands === "open"
        ? "No claim answers it, and none could"
        : "No claim in the video answers it",
    air ? `${air === 1 ? "1 has" : air + " have"} nothing behind ${air === 1 ? "it" : "them"}` : "",
    gone ? `${n(gone, "claim", "claims")} it named ${gone === 1 ? "is" : "are"} no longer in the video` : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

/** The doubts that are on, in the order they were written, each laid against the film's claims. */
export function doubtRows(doubts: Doubt[], claims: Claim[]): DoubtRow[] {
  const have = new Map(claims.map((c) => [key(c), c]));
  return doubts
    .filter((d) => d.on)
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
    .map((d) => {
      const named = new Set(d.claims);
      const answers = claims.filter((c) => named.has(key(c)));
      const gone = d.claims.filter((k) => !have.has(k)).length;
      return { doubt: d, answers, gone, says: answersSay(d.stands, answers, gone), bare: d.stands !== "open" && !answers.length };
    });
}

/** "8 doubts · 4 hold up · 3 have a point · 1 can’t be settled" — counted in things, and only the kinds there are. */
export function doubtStat(rows: DoubtRow[]): string {
  const k = (s: Stands) => rows.filter((r) => r.doubt.stands === s).length;
  const h = k("holds"), t = k("turns"), o = k("open");
  return [n(rows.length, "doubt", "doubts"), h ? `${h} ${h === 1 ? "holds" : "hold"} up` : "", t ? `${t} ${t === 1 ? "has" : "have"} a point` : "", o ? `${o} can’t be settled` : ""].filter(Boolean).join(" · ");
}
