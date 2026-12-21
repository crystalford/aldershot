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

/** Exported for the page's own reading of the box (src/door.ts, DOOR_SCRIPT), so the two read the same words. */
export const INTENT_PATTERNS: Array<[IntentRead, RegExp]> = [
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
  for (const [kind, re] of INTENT_PATTERNS) if (re.test(t)) return kind;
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
