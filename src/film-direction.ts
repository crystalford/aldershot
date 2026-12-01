/**
 * A DIRECTION, TURNED INTO A PLAN — the Manual's second paragraph on the
 * conversation, and the canvas's `planDirection` (design/canvas Studio.dc.html).
 *
 *   "Give Aldershot a direction the way you'd give it to an editor — 'make
 *   act two feel like an old documentary, NASA footage wherever it exists' —
 *   and it answers with a plan: the steps, which shots, what it costs. Press
 *   Go and carry on with anything else while the crew works through it, with
 *   the list beside the conversation showing where it's up to."
 *
 * WHERE: the scene the conversation is about, an act the direction names
 * ("act two", "the second act"), or the whole film — in the canvas's order,
 * so naming an act or the whole film goes wider than the open scene.
 *
 * WHAT: read with the canvas's patterns, and only into steps the crew can
 * actually do here — Scout looking for the real shots ("NASA wherever it
 * exists", "like an old documentary"), and Sketch drawing the shots still
 * waiting for a picture ("draw", "diagram", or a direction that names
 * nothing else at all). Each step lists its shots, the ones Fill would
 * send in that place, so a direction never sends the crew for a shot that is
 * already done or already being worked on.
 *
 * A RULE IS A STEP TOO, as in the canvas: "with captions" switches captions
 * on for every spoken line, and an old-documentary look switches the
 * dissolves between sections on — each only when the rule isn't already
 * that way (src/film-wide.ts). Go switches them; nothing is sent anywhere.
 *
 * WHAT IT CAN'T DO YET IS SAID, never dropped. The canvas also reads a look
 * ("painted"), generated depictions and telling scenes another way (montage,
 * words that move) — none of which the product makes yet. A direction that asks for them gets a plan for the
 * rest and a sentence naming what was left out, rather than a plan that
 * quietly does less than it was asked.
 *
 * DETERMINISTIC FIRST, like the canvas: patterns over what was said, counts
 * over the computed film. No model is asked what a direction means. PURE.
 */

import type { ComputedFilm, ComputedSection } from "./film-plan.ts";
import { planFill, type BlockRef } from "./film-needs.ts";
import { WIDE_DEFAULT, type Wide, type WideRule } from "./film-wide.ts";

export type StepKind = "scout" | "sketch" | "rule";

export interface DirectionStep {
  kind: StepKind;
  label: string;
  /** The shots the crew is sent for. A rule step has none. */
  refs: BlockRef[];
  /** For a rule step: the film-wide rule, and where Go puts it. */
  rule?: { rule: WideRule; on: boolean };
}

export interface DirectionPlan {
  text: string;
  /** Where it applies, in words: “Scene”, Act 2, “Name”, or the whole film. */
  where: string;
  steps: DirectionStep[];
  /** What it asked for that isn't made here yet, as a phrase each. */
  leftOut: string[];
  /** The most it can cost: Scout's ceiling when he is sent, else nothing. */
  costUsd: number;
}

const plain = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").trim();
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Said like a direction rather than a question or a note: the canvas's `isDirection`. */
export function isDirection(text: string): boolean {
  const t = plain(text);
  return (
    /(feel like|look like|in the style|style of|wherever|everywhere|whole film|every (shot|scene|section)|all the (shots|scenes)|\bact (one|two|three|1|2|3)\b|(first|second|third) act|old documentary|newsreel|vintage|more energy|more dynamic|liven|direct)/.test(t) ||
    (/\b(make|give|turn|use|go)\b/.test(t) && /,| and /.test(t) && t.split(/\s+/).length > 7)
  );
}

const ACT_WORD: Record<string, number> = { one: 0, "1": 0, first: 0, two: 1, "2": 1, second: 1, three: 2, "3": 2, third: 2 };
const wholeFilm = (t: string) => /(whole film|the film|everything|all of it|every scene|everywhere)/.test(t);

/** The act a direction names, if the film has it. */
export function namedAct(text: string, film: ComputedFilm): number | null {
  const t = plain(text);
  const m = t.match(/\bact (one|two|three|1|2|3)\b/) ?? t.match(/\b(first|second|third) act\b/);
  if (!m) return null;
  const i = ACT_WORD[m[1]];
  return i < film.acts.length ? i : null;
}

/** "Act 2, “The bill”" — the canvas's way of naming an act. */
const actName = (film: ComputedFilm, i: number) => `Act ${i + 1}, “${film.acts[i].name}”`;

export function planDirection(film: ComputedFilm, text: string, scope: string | null, busy: ReadonlySet<string>, ceilingUsd: number, wide: Wide = WIDE_DEFAULT): DirectionPlan {
  const t = plain(text);
  const act = namedAct(text, film);
  const scene = scope ? film.sections.find((s) => s.id === scope) ?? null : null;
  const inScene = !!scene && act === null && !wholeFilm(t);
  const sections: ComputedSection[] = inScene ? [scene!] : act === null ? film.sections : film.sections.filter((s) => s.act === act);
  const where = inScene ? `“${scene!.title}”` : act === null ? "the whole film" : actName(film, act);

  /* Fill's own plan, held to where the direction applies. */
  const ids = new Set(sections.map((s) => s.id));
  const fill = planFill(film, null, busy);
  const within = (refs: BlockRef[]) => refs.filter((r) => ids.has(r.section));
  const scout = within(fill.scout);
  const drawn = within([...fill.draw, ...fill.moods]).sort((a, b) => film.sections.findIndex((s) => s.id === a.section) - film.sections.findIndex((s) => s.id === b.section) || a.i - b.i);

  const steps: DirectionStep[] = [];
  const leftOut: string[] = [];
  const look = /paint/.test(t) ? "painted" : /\bclay\b/.test(t) ? "clay" : /(paper|cut.?out|collage)/.test(t) ? "paper" : /abstract/.test(t) ? "abstract" : /(\bink\b|line art|hand.?drawn)/.test(t) ? "hand-drawn" : null;
  if (look) leftOut.push(`a ${look} look`);
  if (/(captions? on|add captions|with captions)/.test(t) && !wide.captions) steps.push({ kind: "rule", refs: [], rule: { rule: "captions", on: true }, label: "Captions on every spoken line" });

  const docLook = /(old|vintage|archiv|1960|1970|60s|70s|documentary|newsreel|film grain|period)/.test(t);
  const real = docLook || /(nasa|archive|real footage|news|found footage|wherever it exists|the real thing)/.test(t);
  if (real) {
    if (scout.length) steps.push({ kind: "scout", refs: scout, label: `Scout looks for ${plural(scout.length, "real shot", "real shots")} — NASA, the archives, the news` });
    if (docLook && !wide.dissolve) steps.push({ kind: "rule", refs: [], rule: { rule: "dissolve", on: true }, label: "Dissolve between sections, like a broadcast documentary" });
  }
  if (/(generat|depict|imagin|dream|simulat|recreat|show what|picture what)/.test(t)) leftOut.push("generated pictures");
  if (/(montage|energy|pace|faster|ways to tell|cut to music|dynamic|liven|less static|more visual)/.test(t)) leftOut.push("telling scenes another way, like a montage");
  /* Drawing when it's asked for, or — the canvas's fallback — when nothing in
     the direction names anything else. Not as a stand-in for something it
     asked for that isn't made here: "make it painted" isn't answered with
     line drawings, and neither is "real footage wherever it exists" in a
     film with nothing for Scout to look for. */
  if (/(draw|diagram|graphic|chart|animate|motion)/.test(t) || (!steps.length && !leftOut.length && !real && !/(captions|free|budget)/.test(t))) {
    if (drawn.length) steps.push({ kind: "sketch", refs: drawn, label: `Sketch draws ${plural(drawn.length, "shot", "shots")} still waiting for a picture` });
  }

  return { text, where, steps, leftOut, costUsd: steps.some((s) => s.kind === "scout") ? ceilingUsd : 0 };
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const listed = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** How many shots the plan sends the crew for. */
export const shotsIn = (p: DirectionPlan) => p.steps.reduce((n, s) => n + s.refs.length, 0);

/** What the conversation says about a plan: the canvas's sentence, and what it left out. */
export function planSays(p: DirectionPlan): string {
  const out = p.leftOut.length ? ` Left out, because they aren’t made here yet: ${listed(p.leftOut)}.` : "";
  if (!p.steps.length) {
    return p.leftOut.length
      ? `I couldn’t turn that into steps for ${p.where}: it asks for ${listed(p.leftOut)}, and ${p.leftOut.length === 1 ? "that isn’t" : "those aren’t"} made here yet.`
      : `I couldn’t turn that into steps for ${p.where} — nothing there is waiting on what you asked for. Try naming a source (“NASA wherever it exists”), asking for drawings, or naming a scene.`;
  }
  return `Here’s how I’d do that for ${p.where} — ${plural(p.steps.length, "step", "steps")}. You can keep working while it runs.${out}`;
}

/** The offer's head, as the canvas words it: the shots for the crew and what they can cost. */
export function planHead(p: DirectionPlan): string {
  const n = shotsIn(p);
  return `${n ? `${plural(n, "shot", "shots")} for the crew` : "Rule changes only"}${p.costUsd ? ` · up to ${usd(p.costUsd)}` : " · nothing to pay"}`;
}

/**
 * The plan as it stands when Go is pressed: each step keeps only the shots
 * still waiting for it — not filled since, and not already being worked on —
 * and a step with none left is dropped. Go never sends the crew twice.
 */
export function stillToDo(p: DirectionPlan, film: ComputedFilm, busy: ReadonlySet<string>, wide: Wide = WIDE_DEFAULT): DirectionStep[] {
  const fill = planFill(film, null, busy);
  const key = (r: BlockRef) => `${r.section}:${r.i}`;
  const open = { scout: new Set(fill.scout.map(key)), sketch: new Set([...fill.draw, ...fill.moods].map(key)) };
  return p.steps
    .map((s) => (s.kind === "rule" ? s : { ...s, refs: s.refs.filter((r) => open[s.kind as "scout" | "sketch"].has(key(r))) }))
    /* A rule step is still to do while the rule isn't where it would put it. */
    .filter((s) => (s.kind === "rule" ? !!s.rule && wide[s.rule.rule] !== s.rule.on : s.refs.length > 0));
}
