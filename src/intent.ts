/**
 * Reading the user's sentence.
 *
 * Home is one text field: "Say what you want out of your footage." What they
 * type decides where they land (01-PRODUCT.md §Home). The prototype does this
 * with regexes and it works well enough to ship as the fast path
 * (04-API-AND-JOBS.md §1) — an LLM call is the fallback, not the default,
 * because it is slower and costs money to answer a question a regex usually
 * gets right.
 *
 * Patterns and copy are copied from the prototype's `readIntent` and
 * `intentLabel`. Order matters: "react to this essay" is a reaction, not an
 * essay, so `react` is tested first.
 */

export type Intent = "extract" | "shorts" | "tighten" | "compose" | "react" | "essay";
export type IntentRead = Intent | "unclear";

const PATTERNS: Array<[IntentRead, RegExp]> = [
  ["react", /\b(react|reaction|respond|commentary|talk over)\b/],
  ["essay", /\b(essay|documentary|argument about|video about)\b/],
  ["shorts", /\b(shorts?|tiktok|reels?|vertical|9:16)\b/],
  ["tighten", /\b(tighten|tidy|clean ?up|polish|remove the ums?|dead air)\b/],
  ["compose", /\b(cut|supercut|trim|montage|assemble|version|down to)\b/],
  ["extract", /\b(clips?|grab|pull|isolate|find|get me|get the)\b/],
];

/** The fast path. Returns "unclear" when nothing matches — never a guess. */
export function readIntent(brief: string): IntentRead {
  const t = (brief || "").toLowerCase();
  if (!t.trim()) return "compose";
  for (const [kind, re] of PATTERNS) if (re.test(t)) return kind;
  return "unclear";
}

/**
 * What the app says it understood, shown under the composer before the user
 * commits. Copied verbatim — these lines are how the product explains itself.
 */
export function intentLabel(brief: string): string {
  switch (readIntent(brief)) {
    case "extract":
      return "Reads as a clip job — the clips land in Footage, tagged. Nothing to assemble.";
    case "shorts":
      return "Reads as a shorts run — an edit to cut down, and a short off any line in it.";
    case "react":
      return "Reads as a reaction — a project with room between the blocks for your voice.";
    case "essay":
      return "Reads as an essay — five acts, built out of footage you've already kept.";
    case "unclear":
      return "Could go two ways. Begin and it'll check before spending the time.";
    default:
      return "Reads as a cut — this becomes a project you can come back to.";
  }
}

/**
 * What an intent produces. `extract` deliberately makes no project — the clips
 * land in Footage and there is nothing to assemble (01-PRODUCT.md's table).
 */
/*
 * A shorts run makes a CUT, like any other edit.
 *
 * It used to make nothing: no project, a one-off batch job, and the results
 * waiting on a separate Clipping page. That page is gone, and the gesture it
 * existed for lives on every block in the editor. So asking for shorts now
 * opens an edit, and you make a short off whichever line earns one.
 */
export const INTENT_KIND: Record<Intent, "cut" | "reaction" | "essay" | null> = {
  extract: null,
  shorts: "cut",
  tighten: "cut",
  compose: "cut",
  react: "reaction",
  essay: "essay",
};

/* ── Asking, as against telling ─────────────────────────────────────────── */

/**
 * IS THIS A QUESTION ABOUT THE FOOTAGE, OR A THING TO DO TO IT?
 *
 * The composer used to make the person answer that, with an Ask button and a
 * Run it button side by side — which is asking somebody to do the
 * classifier's job before they are allowed to type. And the owner's own
 * reading of it: "either I should request that, or use the search tool in
 * the footage." Searching a library is Footage → Find. The composer is where
 * you say what you want.
 *
 * So one action, and this decides what it meant. A regex, not a model call,
 * for the reason the top of this file gives: it is slower and costs money to
 * answer a question a regex usually gets right.
 *
 * WHEN IN DOUBT IT RUNS, which is the opposite of the usual rule here and is
 * deliberate. src/classify.ts falls back to its most restrictive answer
 * because a wrong picture is hard to notice; this falls back to DOING the
 * thing because being answered when you wanted work done is the exact
 * frustration the two buttons caused, and because a pass is undoable —
 * src/begin.ts hands the previous state back so one undo puts it all back.
 * A wrong answer costs a sentence. A wrong refusal costs the feature.
 */
const ASKS = [
  /* The strongest signal there is, and the one a person can always add. */
  /\?\s*$/,
  /* Opening with a question word. "How" is in here and "how about" is not,
     because "how about we cut the hedges" is a suggestion. */
  /^\s*(what|where|when|who|whom|whose|why|which|how)\b(?!\s+about\b)/i,
  /* The ones that ask about the library without a question word. */
  /^\s*(do|did|does|have|has|is|are|was|were|can|could|should)\s+(i|we|there|any|it|that|this|my)\b/i,
];

/**
 * A polite imperative is an instruction wearing a question's clothes.
 *
 * "Can you make it shorter" opens like a question and is a thing to do, and
 * it is how a great many people talk to something that talks back. Checked
 * first, because the pattern above would otherwise catch every one of them.
 */
const POLITE_IMPERATIVE = /^\s*(please\b|(can|could|would|will)\s+(you|u)\b)/i;

/** Whether the composer should answer this rather than act on it. */
export function asksAQuestion(text: string): boolean {
  const t = (text || "").trim();
  if (!t) return false;
  if (POLITE_IMPERATIVE.test(t)) return false;
  return ASKS.some((re) => re.test(t));
}
