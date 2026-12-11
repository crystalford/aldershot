/**
 * CLAIMS, AND WHAT BACKS THEM — "Check the facts" (the canvas's first rule;
 * invariant 4: every claim keeps its receipt, and "nothing backs this" must
 * be a reachable answer).
 *
 * A CLAIM IS A LINE SOMEBODY MARKED AS ONE. Nothing here decides what a
 * claim is: the person says "this line claims something" on its shot, and
 * that is a rule. What CAN be done without deciding is pointing: a line
 * with a year, a figure, someone's words or a "first" in it is worth the
 * look, and `src/film-claim-looks.ts` offers those in To do with the reason
 * it offered them. Patterns, so it costs nothing and says why. It misses a
 * claim made in plain words ("the river used to run clear"); for those the
 * script can be read once by a model, on a press, which points and decides
 * nothing either (`src/film-claim-read.ts`).
 *
 * WHAT BACKS IT is a receipt: a link, the words in it that back the line,
 * and who or what it is. Two kinds, and the page says which:
 *
 *   - one of Scout's finds — he checked the words are there, at that moment
 *     (src/scout-*.ts); the receipt is the find's own quote and link;
 *   - a source of the person's — a link, or its name where it has none (a
 *     page of a book), and the words, as they gave them. Aldershot has not
 *     opened it, and says so: "your source, not checked".
 *
 * HOW A SOURCE STANDS is a third thing a receipt can say, in the canvas's
 * words: Confirmed, Secondary only, Attributed. The person says which, so
 * it never replaces the line about who checked.
 *
 * And a claim with nothing behind it says exactly that. It is listed, it is
 * counted, and while the film checks its facts its scene isn't done.
 *
 * A claim is a rule (kind "claim"), on a shot, the newest that is on being
 * where it stands; "not a claim" switches them off. Nothing is deleted.
 *
 * Claims follow the film: a claim on a shot the film no longer has, or on a
 * shot with no words, is not listed.
 */

import { STANDINGS, type ComputedFilm, type Receipt, type SectionRule, type Standing } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";
import type { Find } from "./film-crew.ts";

export interface Claim {
  ref: BlockRef;
  startS: number;
  /** The line that makes the claim. */
  line: string;
  scene: string;
  /** What backs it, or null: nothing does yet. */
  receipt: Receipt | null;
}

const key = (r: BlockRef) => `${r.section}:${r.i}`;

/** The film's claims, in film order, each with what backs it now. */
export function claimsOf(film: ComputedFilm, rules: SectionRule[]): Claim[] {
  const newest = new Map<string, SectionRule>();
  const on = rules.filter((r) => r.on && r.kind === "claim" && r.block !== undefined).map((r, k) => ({ r, k })).sort((a, b) => (a.r.at ?? 0) - (b.r.at ?? 0) || a.k - b.k);
  for (const { r } of on) newest.set(`${r.section}:${r.block}`, r);
  const out: Claim[] = [];
  for (const s of film.sections) {
    s.blocks.forEach((b, i) => {
      const r = newest.get(`${s.id}:${i}`);
      if (!r || (b.sound.mode !== "vo" && b.sound.mode !== "sync")) return;
      out.push({ ref: { section: s.id, i }, startS: b.startS, line: b.sound.text, scene: s.title, receipt: r.receipt ?? null });
    });
  }
  return out;
}

/** The shots whose claim has nothing behind it, as "section:index". */
export const unbacked = (claims: Claim[]): Set<string> => new Set(claims.filter((c) => !c.receipt).map((c) => key(c.ref)));

/** "3 claims · 2 sourced · 1 unsourced" — counted in things. */
export function claimStat(claims: Claim[]): string {
  const n = claims.length, u = claims.filter((c) => !c.receipt).length;
  return `${n} ${n === 1 ? "claim" : "claims"} · ${n - u} sourced · ${u} unsourced`;
}

/** How a receipt is said to have been checked: by Scout, or not by anyone here. A source with no link is one that came by name. */
export const receiptSays = (r: Receipt): string =>
  r.find ? "Scout checked the words are there." : r.url ? "Your source, not checked by Aldershot." : "Named with no link, not checked by Aldershot.";

/**
 * HOW A SOURCE STANDS TO ITS CLAIM — the canvas's verdicts, in its words.
 * A person says which when they give a source, so it is theirs to say and
 * the line under it still says nobody here checked. Unsourced is not one of
 * these: it is a claim with no receipt.
 */
export const STANDING_SAYS: Record<Standing, string> = { confirmed: "Confirmed", secondary: "Secondary only", attributed: "Attributed" };

/** What the person is asked, one line per standing, in the order offered. */
export const STANDING_ASKS: Record<Standing, string> = {
  confirmed: "The thing itself: the document, the recording, the data",
  secondary: "Someone else reporting it",
  attributed: "Only that somebody said so",
};

/** A standing as it came off a form, or nothing when it isn't one. */
export const standingOf = (v: unknown): Standing | undefined => (STANDINGS as readonly unknown[]).includes(v) ? (v as Standing) : undefined;

/** A find as a receipt: its own words, where they are, and whose they are. */
export function receiptFromFind(f: Find, href: string): Receipt {
  return { url: href, says: f.quote, from: [f.title, f.channel].filter(Boolean).join(" · "), find: f.ledgerId };
}

/** What a half-given source is told, by the name the page is sent back with. */
export const RECEIPT_PROBLEMS = {
  link: "A source needs its link, starting with http.",
  where: "Say where the source is: its link, or its name if it has no link.",
  words: "Say which words in the source back the line.",
} as const;
export const receiptProblem = (why: string | undefined): string | null => (why && Object.hasOwn(RECEIPT_PROBLEMS, why) ? RECEIPT_PROBLEMS[why as keyof typeof RECEIPT_PROBLEMS] : null);

/**
 * A receipt as the person typed it, or the sentence saying what is missing.
 * A link, or failing that a name: a page of a book is a source.
 */
export function readReceipt(v: { url?: string; says?: string; from?: string; standing?: string }): { receipt: Receipt } | { problem: string } | null {
  const url = (v.url ?? "").trim(), says = (v.says ?? "").replace(/\s+/g, " ").trim().slice(0, 600), from = (v.from ?? "").trim().slice(0, 200);
  if (!url && !says && !from) return null;
  if (url ? !/^https?:\/\/\S+$/i.test(url) : !from) return { problem: url ? RECEIPT_PROBLEMS.link : RECEIPT_PROBLEMS.where };
  if (!says) return { problem: RECEIPT_PROBLEMS.words };
  const standing = standingOf(v.standing);
  return { receipt: { url: url.slice(0, 2000), says, from, ...(standing ? { standing } : {}) } };
}
