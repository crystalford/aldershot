/**
 * A SENTENCE INTO RULES, deterministically.
 *
 * "Keep it under three minutes." "Take out the hellos." "As it happened."
 * "The start drags." Each of those is a rule, and `04-RULE-ENGINE.md` lists
 * the patterns: threads and kinds of line, orders, lengths, landing, shorts,
 * feelings, sound.
 *
 * REGEXES, NOT A MODEL CALL, and the reason is not cost. A rule is the thing
 * the user can see and switch off, so it has to be the same rule every time
 * the same sentence is typed; a model that returns `cap` today and `len`
 * tomorrow makes the rules pane untrustworthy in a way no accuracy figure
 * fixes. The house rule is "if it can be a regex, a lint or a measurement, it
 * is not a model call", and in production a model is consulted only when this
 * returns nothing — and then its output must be a rule object in the closed
 * schema, never a timeline edit.
 *
 * FEELINGS ARE RULES. "The start drags" is not a complaint to be interpreted,
 * it is an order rule. "Hard to follow" is one thread at a time. "Tighter",
 * "punchier", "too long" are all a cap. This is the part that makes the
 * conversation an editing interface rather than a chat window, and it is the
 * part that has to be deterministic, because a feeling the system reads
 * differently on Tuesday is worse than one it cannot read at all.
 *
 * Nothing here guesses. A sentence that matches no pattern produces no rule
 * and `unparsed` names it, so the caller can say what DOES parse — an honest
 * reply listing what works, never a silent no-op.
 */

import { SAY_IT_ONCE, SAY_IT_ONCE_SAID } from "./retold.ts";
import { ONE_OF_EACH, ONE_OF_EACH_SAID } from "./kinds.ts";
import { CONFIRM_RULE } from "./confirm.ts";
import { orderText } from "./rules.ts";
import type { Rule, Order } from "./rules.ts";
import { targetFromBrief } from "./assemble.ts";
import { COPY_TAG, ONE_COPY_RULE } from "./copies.ts";

export interface Parsed {
  rules: Array<Omit<Rule, "id">>;
  /** The clauses that meant nothing to us, for the honest reply. */
  unparsed: string[];
}

/** What the user can be told parses, when nothing did. */
export const WHAT_PARSES = [
  "a length — “under three minutes”, “keep it to 90 seconds”",
  "an order — “as it happened”, “one thread at a time”, “start on the sharpest line”",
  "what to lose — “take out the hellos”, “lose the hedging”",
  /* Its second example was "end on where you land it", which nothing has ever read: said back to the conversation
     that had just suggested it, it got this list again. Every phrase here is said to the patterns by a test now. */
  "what to keep — “keep the hard lines”, “keep the hedging”",
  "how it feels — “the start drags”, “hard to follow”, “too long”",
  /*
   * THE SHORTS BRIEF'S OWN FOUR, added when src/brief.ts learned them.
   * This list is what somebody is told when nothing parsed, so a shape the
   * product understands and does not mention here is a shape nobody will
   * ever type again.
   */
  "a shorts brief — “hooks in 2s”, “20–40s”, “no politics”, “we need 8”",
];

/*
 * The tag each phrase names. Keyed by the tags src/moment-tags.ts derives, so
 * a sentence can only ever ask for something a moment can actually be.
 */
const TAG_PHRASES: Array<[RegExp, string]> = [
  /* "The bits about the video itself", "like and subscribe": the cut's own chip ("Cut the meta"), which is housekeeping by another name. */
  [/\b(the )?(hellos?|mic checks?|housekeeping|admin|sponsor( reads?)?|intros?|sign[- ]?offs?|meta|(bits?|parts?) about the video itself|like and subscribe)\b/i, "housekeeping"],
  /* "The tangents" and "the bits that go nowhere" are the cut's own chip ("Cut the tangents"): a product's button has
     to be a sentence its own patterns read, and until 11 Dec this one was answered "Nothing in that changes the cut"
     wherever no model was there to read it. A tangent is talk that isn't getting anywhere, which is what this tag marks. */
  [/\b(the )?(hedging|hedges|waffle|“?i don'?t know”?s?|umms?|dithering|tangents?|(bits?|parts?) that go(es)? nowhere)\b/i, "hedge"],
  [/\b(the )?(hard lines?|sharp(est)? lines?|best bits?|strongest bits?)\b/i, "strong"],
  [/\b(the )?(core|substance|where (you'?re|i'?m) working (it|something) out)\b/i, "core"],
  /* Not from a moment's words: the lesser copy of a moment another video in the cut has more of (src/copies.ts). */
  [/\b(the )?(duplicates?|dupes?|copies|repeats|repeated (moments?|clips?))\b/i, COPY_TAG],
];

/** The kind of moment a clause names, if it names one: "the hellos" is housekeeping, "politics" is nothing here. */
export const tagNamed = (clause: string): string | undefined => TAG_PHRASES.find(([re]) => re.test(clause))?.[1];

/*
 * THE SENTENCE COMES FROM ONE PLACE.
 *
 * These three labels were written out here AND produced by `orderName` in
 * src/rules.ts, which is two copies of the same three strings — and the
 * rules pane now offers them as alternatives you can press, so a third
 * copy was about to exist. orderText is the one, and a rule made by
 * parsing a sentence and a rule made by pressing a chip are now
 * character-for-character the same rule.
 */
const ORDER_PHRASES: Array<[RegExp, Order]> = [
  [/\bas it happened\b|\bchronologic(al|ally)\b|\bin order\b/i, "time"],
  [/\bone (thread|strand|topic) at a time\b|\bby (thread|strand|topic)\b|\bgroup(ed)? by (thread|topic)\b/i, "strand"],
  /* "Calmest first": the research's order (src/intensity.ts). Said as an order, or as what it does. */
  [/\bcalmest first\b|\bquietest first\b|\bcalm(est)? to (heated|angr(y|iest)|loud(est)?)\b|\bstart (calm|quiet) and build\b|\bbuild(s)? (up )?from (calm|quiet)\b|\bescalat(e|es|ing)\b/i, "calm"],
  /* "Put the strongest line first" is the cut's own chip ("Lead with the best line"), and was not read either. Only that
     wording is added: "lead with the strongest thing" stays the model's to read, and is in its eval set (eval/brief-route.jsonl). */
  [/\bstart on the (sharpest|hardest|best) line\b|\b(sharpest|strongest|best) line first\b|\bopen on the (sharpest|hardest|best)\b|\blead with the (sharpest|hardest|best)\b|\bput the (sharpest|hardest|best|strongest) (line|bit|moment) first\b/i, "open"],
];

/*
 * FEELINGS, each mapped to the rule that answers it.
 *
 * "The start drags" does not mean "shorten the start" — there is no such rule.
 * It means the cut opens on something that has to be earned, so the answer is
 * to open on the sharpest line instead. That mapping is a judgement, written
 * down where it can be argued with rather than left in a prompt.
 */
const FEELINGS: Array<[RegExp, Omit<Rule, "id">]> = [
  [
    /\b(the )?(start|opening|beginning) (drags|is slow|takes too long)\b|\bslow (start|opening)\b|\btakes a while to get going\b/i,
    { kind: "order", order: "open", on: true, text: "Start on the sharpest line." },
  ],
  [
    /\bhard to follow\b|\ball over the place\b|\bjumps around\b|\bconfusing\b|\bdoesn'?t flow\b/i,
    { kind: "order", order: "strand", on: true, text: "Run it one thread at a time." },
  ],
];

/** "tighter", "punchier", "too long" — a cap, at the length 04 specifies. */
const TIGHTEN = /\btighter\b|\bpunchier\b|\btoo long\b|\btighten (it|this)\b|\bcut it down\b|\btrim it\b/i;
const TIGHTEN_MS = 3 * 60_000;

/**
 * Turns a sentence into rules.
 *
 * `seconds` is what a length phrase resolved to; the caller passes
 * targetFromBrief's answer so the two cannot disagree about what "two minutes"
 * means.
 */
/**
 * WHAT A LENGTH RULE CALLS ITSELF.
 *
 * It must say what the rule DOES. "keep it under 30 seconds" produced a cap
 * of 30 seconds wearing the words "Keep it under 1 minute." — the rounding
 * went to whole minutes and the `|| 1` turned every sub-minute cap into one
 * minute. The rule was right and the sentence beside it in the rules pane
 * was wrong, which is the worst way round: invariant 1 says the rules are
 * the source of truth, and a person switching rules on and off reads the
 * words.
 *
 * Found by putting a rule in front of somebody to agree to — the composer's
 * Ask mode shows the rule's own text in the proposal, and "keep it under 30
 * seconds" came back asking to be allowed to keep it under a minute.
 *
 * Under a minute it says seconds. Over, it says minutes, and only when the
 * number is whole — 90 seconds is "a minute and a half" to a person and
 * "1 minute" to a rounder, so it stays in seconds rather than lie by five
 * per cent.
 */
export function capText(ms: number): string {
  const secs = Math.max(1, Math.round(ms / 1000));
  if (secs % 60 === 0 && secs >= 60) {
    const mins = secs / 60;
    return `Keep it under ${mins} minute${mins === 1 ? "" : "s"}.`;
  }
  return `Keep it under ${secs} second${secs === 1 ? "" : "s"}.`;
}

const CONFIRM_PHRASE = /\b(i(’|'| wi)?ll |i |let me |make me )?confirm (every|each) (clip|moment|one)\b|\bnothing goes out (unchecked|unconfirmed|until i)\b|\bcheck every (clip|moment) (myself|by hand|before)\b|\bthis is about a (named|real) person\b/i;

/** "Make it half as long", "halve it", "half the length": a length rule at half of what the cut runs now, made where the cut's length is known (the conversation's route). */
/** "Keep only the good bits", "only the best parts", "just the strong moments". */
export const ONLY_GOOD = /\b(only|just) the (good|best|strong|strongest) (bits|parts|moments|ones|stuff)\b/i;
export const ONLY_GOOD_TEXT = "Keep only the strong moments.";
/** "Cut where I asked", "cut the bits where I said to cut it", "cut the retakes". */
export const CUT_WHERE_ASKED = /\bcut (it )?where i (asked|said)\b|\bwhere i said to cut\b|\b(cut|lose|drop) the (retakes|redos|false starts)\b/i;
export const HALF_AS_LONG = /\b(half (as long|the length|the time)|halve (it|this|the cut|the video))\b/i;

export function parseRules(sentence: string): Parsed {
  const text = sentence.trim();
  const rules: Array<Omit<Rule, "id">> = [];
  const unparsed: string[] = [];
  if (!text) return { rules, unparsed };

  /* "I confirm every clip before it goes out": the duty for a cut about a named person (src/confirm.ts). */
  if (CONFIRM_PHRASE.test(text)) rules.push({ ...CONFIRM_RULE });

  /* A length, from the one parser that already knows how to read one. */
  const target = targetFromBrief(text);
  if (target.said) {
    rules.push({
      kind: "cap",
      secs: Math.round(target.ms / 1000),
      on: true,
      text: capText(target.ms),
    });
  }

  for (const [re, order] of ORDER_PHRASES) {
    if (re.test(text)) {
      rules.push({ kind: "order", order, on: true, text: orderText(order) });
      break;
    }
  }

  /*
   * LOSE versus KEEP, decided by the verb and not by the noun.
   *
   * "Keep the hedging" and "lose the hedging" name the same tag and mean
   * opposite things, so the tag alone cannot decide — and getting this
   * backwards silently inverts the cut. Each clause is read on its own,
   * because "keep the hard lines but take out the hellos" is one sentence
   * carrying both.
   */
  /* "Skip the intro" made no rule while "lead with the best bit" beside it
     did, so the sentence half-worked and nothing said which half. */
  const DROP_VERB = /\b(take out|lose|drop|cut|remove|bin|get rid of|no more|without|skip|ditch|scrap|leave out)\b/i;
  const KEEP_VERB = /\b(keep|leave in|stay on|hold on to|end on|land on)\b/i;

  for (const clause of text.split(/\b(?:but|and then|,|;|\.)\s*/i)) {
    const c = clause.trim();
    if (!c) continue;
    const tag = TAG_PHRASES.find(([re]) => re.test(c))?.[1];
    if (!tag) continue;
    if (DROP_VERB.test(c)) rules.push({ kind: "drop", tag, on: true, text: c });
    else if (KEEP_VERB.test(c)) rules.push({ kind: "keep", tag, on: true, text: c });
  }

  /* "Use one copy of each moment" has no verb the loop above reads, and is the rule's own sentence: said, it is that rule. */
  if (/\b(one|a single) copy of (each|every)\b/i.test(text) && !rules.some((r) => r.tag === COPY_TAG)) rules.push({ ...ONE_COPY_RULE });

  /* "End on the answer" / "land it on" — keep whatever resolves. */
  if (/\b(end|finish|land|close) (it )?on (the )?(answer|resolution|decision|point)\b/i.test(text)) {
    rules.push({ kind: "keep", tag: "strong", on: true, text: "End on where you land it." });
  }

  for (const [re, rule] of FEELINGS) {
    if (re.test(text) && !rules.some((r) => r.kind === rule.kind)) rules.push({ ...rule });
  }

  /* "Cut where I asked": the moments that hold a spoken instruction to cut (src/moment-tags.ts, REDO). */
  if (CUT_WHERE_ASKED.test(text)) rules.push({ kind: "drop", tag: "redo", on: true, text: "Cut where I said to cut it." });

  /* "One of each kind": the best moment of each kind and no second (src/kinds.ts). */
  if (ONE_OF_EACH_SAID.test(text)) rules.push({ ...ONE_OF_EACH });

  /* "Say it once": the best telling of each thing said more than once (src/retold.ts). */
  if (SAY_IT_ONCE_SAID.test(text)) rules.push({ ...SAY_IT_ONCE });

  /* "Keep only the good bits": the strong moments and no others, a rule you can switch off (decision 55). */
  if (ONLY_GOOD.test(text)) {
    rules.push({ kind: "about", tag: "strong", on: true, text: ONLY_GOOD_TEXT });
  }

  if (TIGHTEN.test(text) && !rules.some((r) => r.kind === "cap")) {
    rules.push({
      kind: "cap",
      secs: TIGHTEN_MS / 1000,
      on: true,
      text: "Keep it under three minutes.",
    });
  }

  /*
   * What meant nothing. Only reported when NOTHING parsed: a brief is mostly
   * subject matter ("the bits about the gym"), and listing every clause that
   * was not a rule would be noise on a sentence that worked.
   */
  if (!rules.length) unparsed.push(text);

  return { rules, unparsed };
}

/** The honest reply, when a sentence carried no rule at all. */
export function honestReply(unparsed: string[]): string | null {
  if (!unparsed.length) return null;
  return (
    `Nothing in that changes the cut. What does: ` +
    WHAT_PARSES.map((s) => s.replace(/^[a-z ]+ — /, "")).join("; ") +
    "."
  );
}
