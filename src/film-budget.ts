/**
 * WHAT THE PICTURES CAN COST — the canvas's budget (Studio.dc.html, the
 * Rules lens's card and `recFor`): how much the film may spend on pictures,
 * and from that, what Aldershot recommends for each shot.
 *
 * Two of the canvas's three are here. "Nothing": drawn in code, words on
 * screen, found and free; no generating at all. "A little": the same, plus
 * a generated still where a moment needs a mood. Its third, "Where it
 * shows", is generated video and licensed stock, and neither is made here,
 * so it isn't offered: a choice that changes nothing isn't shown.
 *
 * MONEY ONLY CHANGES THE SHOTS MADE TO BE FELT. That is the canvas's rule
 * and the whole of `recFor`: a shot of you is yours to film, something real
 * is Scout's to find, words are a card, and a drawing under a line is a
 * diagram at any budget. Only a drawing under a breath or a silence — a
 * moment made to be felt, with no claim on it — becomes a generated still,
 * and only when the film has a little to spend AND a picture can be had for
 * this account right now. When it can't — nobody makes them for the account,
 * or the month's limit is reached — the recommendation goes back to the
 * drawing and says why, which is how it eases off near the limit.
 *
 * WHAT IT CHANGES: which of Fill's two ways for those moments is marked and
 * chosen to begin with, the line on a shot's page that says what Aldershot
 * recommends and why, and the sum under the card. It never makes anything
 * by itself: Fill is still a press.
 *
 * Stored beside the film-wide switches, as a row that carries a value, like
 * the look (src/picture-look.ts).
 */
import type { ComputedBlock, ComputedFilm, FilmPlan } from "./film-plan.ts";
import type { PictureOffer } from "./film-drawings.ts";
import { hasPicture } from "./film-needs.ts";
import { ulid } from "./id.ts";

/** What one of Sketch's drawings takes, said short. It is Claude choosing a design and its words on the person's own key: nine came to four cents (30 Dec 2026, on a real film). Pages said "free". */
export const DRAW_PRICE = "under 1¢ each, on your Claude key", DRAW_SAYS = "Drawings are chosen by Claude on your own key, for under 1¢ each.";

export const BUDGETS = ["free", "little"] as const;
export type Budget = (typeof BUDGETS)[number];

/** A film spends nothing on pictures until someone says it may: the canvas's default. */
export const BUDGET_DEFAULT: Budget = "free";

export const isBudget = (v: unknown): v is Budget => typeof v === "string" && (BUDGETS as readonly string[]).includes(v);

/** The card's head, and each choice in the canvas's words. "A little" ends with what one costs for this account, which the page adds. */
export const BUDGET_HEAD = "What the pictures can cost";
export const BUDGET_TEXT: Record<Budget, { name: string; line: string }> = {
  free: { name: "Almost nothing", line: "Drawn in code on your own Claude key for under 1¢ each, words on screen, sound made visible, archives and free stock. No generating at all." },
  little: { name: "A little", line: "The same, plus a generated still with a slow push in where a moment needs a mood" },
};

/** What a direction's step says when it makes the film free: the canvas's label. */
export const BUDGET_FREE_SAYS = "Pictures cost next to nothing — drawn, found and words only";

/** A direction that asks for a film that spends nothing, in the canvas's own words for it. */
export const asksFree = (text: string): boolean => /\b(free|no budget|cheap|nothing generated|zero cost)\b/.test(text.toLowerCase());

/** The ways `recFor` can recommend, as the shot page names its ways. */
export type RecWay = "you" | "wanted" | "card" | "hold" | "sketch" | "gen";

/** What one generated still costs, said short: "7¢", or "on your key". */
export const stillPrice = (o: PictureOffer): string => (o.leftUsd === null ? "on your key" : `${Math.round(o.eachUsd * 100)}¢`);

/**
 * WHAT ALDERSHOT RECOMMENDS FOR A SHOT, and why — the canvas's `recFor`,
 * sentence for sentence, for the ways that are made here. `planned` is the
 * shot as the plan first had it: what it was meant to show decides, not
 * what someone has since made it. `claimed` is whether its line is marked
 * as a claim.
 */
export function recFor(planned: Pick<ComputedBlock, "picture" | "sound"> | { picture: { kind: string }; sound: { mode: string } }, budget: Budget, offer: PictureOffer | null, claimed = false): { way: RecWay; why: string } {
  const kind = planned.picture.kind, mode = planned.sound.mode;
  if (kind === "you") return { way: "you", why: "It’s you — nobody else can shoot it." };
  if (kind === "archive") return { way: "wanted", why: "It’s already in your archive." };
  if (kind === "found" || kind === "wanted") return { way: "wanted", why: "Something real goes here. The archives have it — free, and credited on screen." };
  if (kind === "card") return { way: "card", why: "Words on screen do this best, and they’re free." };
  if (kind === "hold") return { way: "hold", why: "A held frame gives the line room." };
  const spoken = mode === "vo" || mode === "sync" || mode === "words";
  const mood = kind === "sketch" && (mode === "breathe" || mode === "silence") && !(claimed && spoken);
  if (!mood) return { way: "sketch", why: claimed && spoken ? "It carries a claim — a diagram drawn from the facts says it best, for under a cent." : "A diagram says this best — drawn in code, for under a cent, at any budget." };
  if (budget === "free") return { way: "sketch", why: "On a video with no generated pictures: drawn in code, moving, for under a cent." };
  /* A little to spend, and no picture to be had for this account right now: the drawing, and the sentence that says why. */
  if (!offer?.can) return { way: "sketch", why: `Drawn in code, for under a cent. ${offer?.says ?? "Generated pictures aren’t set up here."}` };
  return { way: "gen", why: `A little budget: one generated picture with a slow push in — ${stillPrice(offer)}, and only because nothing here is claimed.` };
}

export interface BudgetView {
  /** "12 shots still to make. At this budget: about $0.14, and drawings at under 1¢ each on your Claude key." */
  sum: string;
  /** "9 × motion graphic", most first. */
  mix: string[];
  /** The canvas's note under it. */
  note: string;
  /** How many moments in the film are made to be felt. */
  moods: number;
}

const WAY_NAME: Record<RecWay, string> = { you: "On camera", wanted: "Found by Scout", card: "Title card", hold: "Hold the last frame", sketch: "Motion graphic", gen: "Generated still" };

/**
 * THE SUM UNDER THE CARD: the shots still to make, what Aldershot would make
 * each as at this budget, and what that comes to. `film` is the film as it
 * stands; `planned` the plan as first stored, shot for shot. A shot still to
 * make is one with no picture: something back and waiting for an eye is
 * made, and has been paid for.
 */
export function budgetView(film: ComputedFilm, planned: FilmPlan, budget: Budget, offer: PictureOffer | null, strict: boolean, claimed: ReadonlySet<string> = new Set()): BudgetView {
  const mix = new Map<RecWay, number>();
  let todo = 0, stills = 0, moods = 0, draws = 0;
  for (const s of film.sections) {
    const orig = planned.sections.find((x) => x.id === s.id);
    s.blocks.forEach((b, i) => {
      const was = orig?.blocks[i] ?? b;
      if (was.picture.kind === "sketch" && (was.sound.mode === "breathe" || was.sound.mode === "silence")) moods += 1;
      if (hasPicture(b)) return;
      todo += 1;
      const r = recFor(was, budget, offer, claimed.has(`${s.id}:${i}`));
      mix.set(r.way, (mix.get(r.way) ?? 0) + 1);
      if (r.way === "gen") stills += 1;
      if (r.way === "sketch") draws += 1;
    });
  }
  const cost = offer && offer.leftUsd !== null ? stills * offer.eachUsd : 0;
  const parts = [cost ? `about $${cost.toFixed(2)}` : stills && offer?.leftUsd === null ? `${stills === 1 ? "the generated still is" : `the ${stills} generated stills are`} on your own key` : "", draws ? `${draws === 1 ? "the drawing is" : `the ${draws} drawings are`} ${draws === 1 ? "under 1¢" : `under ${draws}¢ in all`}, on your Claude key` : ""].filter(Boolean);
  return {
    sum: !todo ? "Every shot is made, so there is nothing left to pay for." : `${todo} ${todo === 1 ? "shot" : "shots"} still to make. ${parts.length ? `${parts.join("; ").replace(/^./, (c) => c.toUpperCase())}.` : "At this budget they cost nothing."}`,
    mix: [...mix.entries()].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${n} × ${WAY_NAME[w].toLowerCase()}`),
    note: `Money only changes the shots made to be felt — ${moods} in this video. ${strict ? "Facts stay drawn or found at any budget — the video is set to Strict." : "Over a claim, a generated picture is labelled a depiction and the claim keeps its receipt."}`,
    moods,
  };
}

/** What this film's pictures may cost. */
export async function getBudget(db: D1Database, projectId: string): Promise<Budget> {
  const row = await db
    .prepare(`SELECT value FROM film_wide_rules WHERE project_id = ? AND rule = 'budget' AND value IN (${BUDGETS.map(() => "?").join(", ")}) ORDER BY created_at DESC, rowid DESC LIMIT 1`)
    .bind(projectId, ...BUDGETS)
    .first<{ value: string | null }>();
  return isBudget(row?.value) ? row.value : BUDGET_DEFAULT;
}

/** Set it. A new row, never an update; setting it to where it stands writes nothing. True when it changed. */
export async function setBudget(db: D1Database, projectId: string, budget: Budget, now = Date.now()): Promise<boolean> {
  if (!isBudget(budget)) return false;
  if ((await getBudget(db, projectId)) === budget) return false;
  await db
    .prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'budget', 1, ?, ?)")
    .bind(ulid(now), projectId, budget, now)
    .run();
  return true;
}
