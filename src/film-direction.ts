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

import { postAt } from "./film-post-at.ts";
import { pitchFilm, tellLabel, toldThisWay, type Still, type Way } from "./film-pitch.ts";
import type { ComputedFilm, ComputedSection } from "./film-plan.ts";
import { pictureNeed, planFill, type BlockRef } from "./film-needs.ts";
import { LOOK_DEFAULT, lookAsked, lookSays, type Look } from "./picture-look.ts";
import { asksFree, BUDGET_DEFAULT, BUDGET_FREE_SAYS, type Budget } from "./film-budget.ts";
import { offerFits, type PictureOffer } from "./film-drawings.ts";
import { WIDE_DEFAULT, type Wide, type WideRule } from "./film-wide.ts";

export type StepKind = "scout" | "sketch" | "gen" | "rule";

/**
 * What a direction needs to know to plan generated pictures: what one would
 * take for this account (src/film-drawings.ts, `pictureOffer`), the shots a
 * strict film keeps them off, and the shots whose line is marked as a claim
 * — which are the last a direction reaches for. Absent, a direction doesn't
 * plan them, and names them as left out.
 */
export interface GenRoom {
  offer: PictureOffer;
  off: ReadonlySet<string>;
  claimed: ReadonlySet<string>;
  /** The look the film's generated pictures are made in (src/picture-look.ts). Drawn when it isn't said. */
  look?: Look;
  /** What the film's pictures may cost (src/film-budget.ts). Nothing when it isn't said. */
  budget?: Budget;
}

/** The most shots one direction sends to be generated, as the canvas has it. */
export const GEN_AT_ONCE = 3;

export interface DirectionStep {
  kind: StepKind;
  label: string;
  /** The shots the crew is sent for. A rule step has none. */
  refs: BlockRef[];
  /** For a rule step: the film-wide rule, and where Go puts it. */
  rule?: { rule: WideRule; on: boolean };
  /** For a rule step that tells scenes another way (src/film-pitch.ts): each shot and the way it is to be told. Go writes each as that shot's own rule. */
  tell?: Array<{ ref: BlockRef; way: Way }>;
  /**
   * A look (src/picture-look.ts). On a rule step it is the look Go sets for
   * the whole film; on a generated step it is the look of those shots alone,
   * each by its own rule — what a look asked for inside one scene means.
   */
  look?: Look;
  /** For a rule step: what the film's pictures may cost from now on (src/film-budget.ts). */
  budget?: Budget;
  /** For a generated step: what its pictures come to against the month's limit, in dollars. */
  usd?: number;
}

export interface DirectionPlan {
  text: string;
  /** Where it applies, in words: “Scene”, Act 2, “Name”, or the whole film. */
  where: string;
  steps: DirectionStep[];
  /** What it asked for that isn't made here yet, as a phrase each. */
  leftOut: string[];
  /** The most it can cost: Scout's ceiling when he is sent, and what its generated pictures come to. */
  costUsd: number;
  /** What it asked for that can't be had right now, each as its own sentence: generated pictures with no maker for the account, or past the limit. */
  cant?: string[];
}

const plain = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").trim();
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Said like a direction rather than a question or a note: the canvas's `isDirection`. */
export function isDirection(text: string): boolean {
  const t = plain(text);
  return (
    /(feel like|look like|in the style|style of|wherever|everywhere|whole (?:film|video)|every (shot|scene|section)|all the (shots|scenes)|\bact (one|two|three|1|2|3)\b|(first|second|third) act|old documentary|newsreel|vintage|more energy|more dynamic|liven|direct)/.test(t) ||
    (/\b(make|give|turn|use|go)\b/.test(t) && /,| and /.test(t) && t.split(/\s+/).length > 7) ||
    /* Beyond the canvas's test: asking for generated pictures in so many words is a direction, however short — "generate a picture for this", "a depiction here". Never a question. */
    (/\b(generate|depict|depiction|depictions)\b/.test(t) && !/\?\s*$/.test(t) && !/^(what|why|how|when|where|who|which|is|are|does|do|did|can|could|should|would)\b/.test(t)) ||
    /* And asking for photoreal pictures (decision 210), which is said in three words. */
    (lookAsked(t) === "photo" && !/\?\s*$/.test(t))
  );
}

const ACT_WORD: Record<string, number> = { one: 0, "1": 0, first: 0, two: 1, "2": 1, second: 1, three: 2, "3": 2, third: 2 };
const wholeFilm = (t: string) => /(whole (?:film|video)|the (?:film|video(?! (?:of|from|where|with|that|about|in shot|on shot|clip)))\b|everything|all of it|every scene|everywhere)/.test(t);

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

export function planDirection(film: ComputedFilm, text: string, scope: string | null, busy: ReadonlySet<string>, ceilingUsd: number, wide: Wide = WIDE_DEFAULT, gen?: GenRoom | null, stills: (s: ComputedSection) => Still = () => () => false): DirectionPlan {
  const t = plain(text);
  const act = namedAct(text, film);
  const scene = scope ? film.sections.find((s) => s.id === scope) ?? null : null;
  const inScene = !!scene && act === null && !wholeFilm(t);
  const sections: ComputedSection[] = inScene ? [scene!] : act === null ? film.sections : film.sections.filter((s) => s.act === act);
  const where = inScene ? `“${scene!.title}”` : act === null ? "the whole video" : actName(film, act);

  /* Fill's own plan, held to where the direction applies. */
  const ids = new Set(sections.map((s) => s.id));
  const fill = planFill(film, null, busy);
  const within = (refs: BlockRef[]) => refs.filter((r) => ids.has(r.section));
  const scout = within(fill.scout);
  const drawn = within([...fill.draw, ...fill.moods]).sort((a, b) => film.sections.findIndex((s) => s.id === a.section) - film.sections.findIndex((s) => s.id === b.section) || a.i - b.i);

  const steps: DirectionStep[] = [];
  const leftOut: string[] = [];
  /* A LOOK, when it names one (the canvas's patterns, src/picture-look.ts). For the whole film it is the film's rule from now on, a step of its own. Inside one scene the film's rule is left alone and the look goes with the shots this direction generates there. */
  const look = lookAsked(t), filmLook = gen?.look ?? LOOK_DEFAULT;
  if (look && look !== filmLook && !inScene) steps.push({ kind: "rule", refs: [], look, label: lookSays(look) });
  /* A film that spends nothing on pictures, asked for in the canvas's words for it, when it is spending now. */
  if (asksFree(t) && (gen?.budget ?? BUDGET_DEFAULT) !== "free" && !inScene) steps.push({ kind: "rule", refs: [], budget: "free", label: BUDGET_FREE_SAYS });
  if (/(captions? on|add captions|with captions)/.test(t) && !wide.captions) steps.push({ kind: "rule", refs: [], rule: { rule: "captions", on: true }, label: "Captions on every spoken line" });

  const docLook = /(old|vintage|archiv|1960|1970|60s|70s|documentary|newsreel|film grain|period)/.test(t);
  const real = docLook || /(nasa|archive|real footage|news|found footage|wherever it exists|the real thing)/.test(t);
  if (real) {
    if (scout.length) steps.push({ kind: "scout", refs: scout, label: `Scout looks for ${plural(scout.length, "real shot", "real shots")} — NASA, the archives, the news` });
    if (docLook && !wide.dissolve) steps.push({ kind: "rule", refs: [], rule: { rule: "dissolve", on: true }, label: "Dissolve between sections, like a broadcast documentary" });
  }
  /*
   * GENERATED PICTURES, when it asks for them — the canvas's step. Its
   * shots: drawings in scope that aren't with the crew, and shots already
   * chosen as generated and not made; never where a strict film keeps them
   * off. The moments made to be felt first, lines marked as claims last,
   * and at most three at once. As many as the month's limit has room for.
   * Asking for them is the person choosing a generated picture for those
   * shots: Go writes that as each shot's own rule.
   */
  const cant: string[] = [];
  let genUsd = 0;
  if (/(generat|depict|imagin|dream|simulat|recreat|show what|picture what)/.test(t)) {
    if (!gen) leftOut.push("generated pictures");
    else if (!gen.offer.can) cant.push(gen.offer.says);
    else {
      const rank = (b: ComputedSection["blocks"][number], k: string) => (b.sound.mode === "breathe" || b.sound.mode === "silence" ? 0 : 2) + (gen.claimed.has(k) ? 1 : 0);
      const tg = sections
        .flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i } as BlockRef, k: `${s.id}:${i}` })))
        .filter((x) => !busy.has(x.k) && !gen.off.has(x.k) && ((x.b.picture.kind === "sketch" && !postAt(x.b.picture.what)) || (x.b.picture.kind === "gen" && pictureNeed(x.b) === "empty")))
        .map((x, n) => ({ ...x, n, r: rank(x.b, x.k) }))
        .sort((a, b) => a.r - b.r || a.n - b.n)
        .slice(0, GEN_AT_ONCE);
      let n = tg.length;
      while (n > 0 && !offerFits(gen.offer, n)) n -= 1;
      if (tg.length && !n) cant.push(`Generated pictures would go over your limit. ${gen.offer.says}`);
      if (n) {
        genUsd = n * gen.offer.eachUsd;
        steps.push({
          kind: "gen",
          refs: tg.slice(0, n).map((x) => x.ref),
          usd: genUsd,
          /* The canvas names the look they will be made in: the one asked for, or the film's. */
          label: `Generate ${n === 1 ? `a ${look ?? filmLook} still` : `${n} ${look ?? filmLook} stills`} with a slow push in for ${inScene ? where : plural(n, "shot", "shots")}`,
          ...(look && inScene && look !== filmLook ? { look } : {}),
        });
      }
    }
  }
  /* A look asked for inside one scene goes with what is generated there. With nothing there to generate it changes nothing, and that is said, with where the film's look is set. */
  if (look && inScene && !steps.some((x) => x.kind === "gen")) cant.push(`Nothing in ${where} is waiting to be generated, so there is nothing to make ${look}. For every generated picture from now on, set the look under Rules.`);
  /* Telling scenes another way — the canvas's "treat" step, from the same words. The ways that exist are pitched across
     the scenes it applies to (src/film-pitch.ts, `pitchFilm`); the ones that cut between several pictures aren't built, and
     asking for one by name says so. */
  if (/(montage|energy|pace|faster|ways to tell|cut to music|dynamic|liven|less static|more visual)/.test(t)) {
    const picks = pitchFilm(sections, stills);
    if (picks.length) steps.push({ kind: "rule", refs: [], tell: picks.map((x) => ({ ref: { section: x.section, i: x.pitch.i }, way: x.pitch.way })), label: tellLabel(picks) });
    if (/(montage|cut to music)/.test(t)) leftOut.push("a montage or a cut to music, which need a shot that can hold several pictures");
    else if (!picks.length) leftOut.push("telling scenes another way: no scene here is offered one it isn’t already told");
  }
  /* Drawing when it's asked for, or — the canvas's fallback — when nothing in
     the direction names anything else. Not as a stand-in for something it
     asked for that isn't made here: "make it painted" isn't answered with
     line drawings, and neither is "real footage wherever it exists" in a
     film with nothing for Scout to look for. */
  if (/(draw|diagram|graphic|chart|animate|motion)/.test(t) || (!steps.length && !leftOut.length && !cant.length && !real && !/(captions|free|budget)/.test(t))) {
    /* A shot this plan sends to be generated isn't also Sketch's: it would be made twice, and paid for twice. */
    const taken = new Set(steps.filter((s) => s.kind === "gen").flatMap((s) => s.refs.map((r) => `${r.section}:${r.i}`)));
    const mine = drawn.filter((r) => !taken.has(`${r.section}:${r.i}`));
    if (mine.length) steps.push({ kind: "sketch", refs: mine, label: `Sketch draws ${plural(mine.length, "shot", "shots")} still waiting for a picture` });
  }

  return { text, where, steps, leftOut, costUsd: (steps.some((s) => s.kind === "scout") ? ceilingUsd : 0) + genUsd, ...(cant.length ? { cant } : {}) };
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const listed = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

/** How many shots the plan sends the crew for. */
export const shotsIn = (p: DirectionPlan) => p.steps.reduce((n, s) => n + s.refs.length, 0);

/** What the conversation says about a plan: the canvas's sentence, and what it left out. */
export function planSays(p: DirectionPlan): string {
  const out = `${p.leftOut.length ? ` Left out, because they aren’t made here yet: ${listed(p.leftOut)}.` : ""}${p.cant?.length ? ` ${p.cant.join(" ")}` : ""}`;
  if (!p.steps.length) {
    /* It asked only for what can't be had right now: that is the answer. */
    if (p.cant?.length && !p.leftOut.length) return `I couldn’t turn that into steps for ${p.where}. ${p.cant.join(" ")}`;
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
export function stillToDo(p: DirectionPlan, film: ComputedFilm, busy: ReadonlySet<string>, wide: Wide = WIDE_DEFAULT, look: Look = LOOK_DEFAULT, budget: Budget = BUDGET_DEFAULT): DirectionStep[] {
  const fill = planFill(film, null, busy);
  const key = (r: BlockRef) => `${r.section}:${r.i}`;
  /* A generated step's shots are still its to do while each is a drawing, or generated and not made, and not with the crew. */
  const genOpen = new Set(
    film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, k: `${s.id}:${i}` }))).filter((x) => !busy.has(x.k) && ((x.b.picture.kind === "sketch" && !postAt(x.b.picture.what)) || (x.b.picture.kind === "gen" && pictureNeed(x.b) === "empty"))).map((x) => x.k),
  );
  const open = { scout: new Set(fill.scout.map(key)), sketch: new Set([...fill.draw, ...fill.moods].map(key)), gen: genOpen };
  return p.steps
    .map((s) => (s.kind === "rule" ? s : { ...s, refs: s.refs.filter((r) => open[s.kind as "scout" | "sketch" | "gen"].has(key(r))) }))
    /* A rule step is still to do while the rule isn't where it would put it. */
    /* A step that tells scenes another way keeps the shots not yet told that way, and is done when none is left. */
    .map((s) => (s.tell ? { ...s, tell: s.tell.filter((x) => ((b) => !!b && !toldThisWay(b, x.way))(film.sections.find((sec) => sec.id === x.ref.section)?.blocks[x.ref.i])) } : s))
    .filter((s) => (s.kind === "rule" ? (s.tell ? s.tell.length > 0 : s.rule ? wide[s.rule.rule] !== s.rule.on : s.look ? s.look !== look : !!s.budget && s.budget !== budget) : s.refs.length > 0));
}
