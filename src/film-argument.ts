/**
 * THE FILM LAID AGAINST ITS CLAIMS — the canvas's Argument lens, the part
 * under the count: checks with no model in them (design/canvas
 * Studio.dc.html, `argChecks`).
 *
 * The canvas has three. Two are built here:
 *
 *   Scenes with no claim     a scene that says things and stands on nothing
 *   Resting on attribution   claims backed by somebody's say-so, or by
 *                            nothing at all
 *
 * The third, "Claims with no section", cannot happen in this build and is
 * left out rather than shown permanently green: the canvas keeps its claims
 * in a table beside the film, so a row can belong to no scene; here a claim
 * IS a line on a shot (src/film-claims.ts), so it always has one.
 *
 * Counted, never judged. Nothing here reads a source or decides whether one
 * is good: "attributed" is what the person said about their own source when
 * they gave it (STANDINGS), and "nothing" is the absence of a receipt.
 */

import type { ComputedFilm } from "./film-plan.ts";
import type { BlockRef } from "./film-needs.ts";
import type { Claim } from "./film-claims.ts";

export interface ArgItem {
  /** What the row says: a scene's number and title, or a claim's line. */
  label: string;
  /** The shot to open: where a scene's first spoken line can be marked a claim, or where a claim is backed. */
  ref: BlockRef;
  startS: number;
  /** Which of a check's kinds this row is, where the check has more than one. */
  note?: string;
}

/** The two ways a claim rests on attribution, as each row says it. */
export const WEAK_SAYS = { none: "Nothing yet", said: "Someone’s word" } as const;

export interface ArgCheck {
  kind: "bare" | "weak";
  name: string;
  /** ok: nothing to do. look: worth a look. stop: more than the film can carry. */
  state: "ok" | "look" | "stop";
  /** The sentence under the name. With items, it is what to do about them. */
  text: string;
  items: ArgItem[];
}

/** The longest a claim's line runs in a check's row before it is cut at a word. */
export const ARG_LINE_MAX = 90;

export function shortLine(line: string, max = ARG_LINE_MAX): string {
  const t = line.trim().replace(/\s+/g, " ");
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return (at > max * 0.6 ? cut.slice(0, at) : t.slice(0, max)).replace(/[\s,;:.—–-]+$/, "") + "…";
}

const spoken = (mode: string) => mode === "vo" || mode === "sync" || mode === "words";

/**
 * The checks, in the canvas's order. With no claims at all there is nothing
 * to lay the film against, and the lens says so itself: this returns none.
 */
export function argumentChecks(film: ComputedFilm, claims: Claim[]): ArgCheck[] {
  if (!claims.length) return [];
  const claimed = new Set(claims.map((c) => c.ref.section));
  /* A scene with no spoken line cannot carry a claim here, so it is not asked for one. */
  const bare: ArgItem[] = [];
  for (const s of film.sections) {
    if (claimed.has(s.id)) continue;
    const i = s.blocks.findIndex((b) => spoken(b.sound.mode) && b.sound.text.trim());
    if (i < 0) continue;
    bare.push({ label: `${s.n} · ${s.title}`, ref: { section: s.id, i }, startS: s.startS });
  }
  const weak: ArgItem[] = claims
    .filter((c) => !c.receipt || c.receipt.standing === "attributed")
    .map((c) => ({ label: shortLine(c.line), ref: c.ref, startS: c.startS, note: c.receipt ? WEAK_SAYS.said : WEAK_SAYS.none }));
  const none = claims.filter((c) => !c.receipt).length;
  const said = weak.length - none;
  return [
    {
      kind: "bare",
      name: "Parts that make no claim",
      /* The canvas's own bar: one is usually the thesis, which stands on the rest. More than one is a film saying things it doesn't back. */
      state: bare.length > 1 ? "stop" : bare.length ? "look" : "ok",
      text: !bare.length
        ? "None. Every scene with something said in it makes a claim."
        : bare.length === 1
          ? "One scene makes no claim. If it is your thesis, it stands on the others and that is fine."
          : "Say what each one proves, or let it go.",
      items: bare,
    },
    {
      kind: "weak",
      name: "Claims that need a better source",
      state: weak.length ? "look" : "ok",
      text: !weak.length
        ? "Nothing. Every claim has a source that is more than someone’s word."
        : [
            none ? `${none === 1 ? "1 has" : none + " have"} nothing behind ${none === 1 ? "it" : "them"}: send Scout, or give a source.` : "",
            said ? `${said === 1 ? "1 rests" : said + " rest"} on what someone said: find the thing itself if it exists.` : "",
          ]
            .filter(Boolean)
            .join(" "),
      items: weak,
    },
  ];
}
