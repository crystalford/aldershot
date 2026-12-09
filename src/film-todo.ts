/**
 * EVERYTHING LEFT, AS ONE LIST — the canvas's To do lens (design/canvas
 * Studio.dc.html, "TO DO: milestones, today, and everything else — one
 * list"), the "Everything else" half of it.
 *
 * One thing per shot, the first that applies, in the canvas's order
 * (`actionFor`): a shot with no picture is to fill; then your line is to
 * record; then a find is to check; then a drawing is to approve. A shot the
 * crew is out for is theirs until they're back, and a shot only you can film
 * is said to be yours. Grouped as the canvas groups them, in its order and
 * under its names.
 *
 * Counted in things, never percentages (invariant 3): "N small things
 * between you and the whole film · R of S sections ready".
 *
 * NOT HERE: the canvas's milestones and "Today's sitting" (a planned
 * session of a few things). Neither is built.
 *
 * PURE. Worked out from the computed film and who is busy, every time.
 */

import type { ComputedBlock, ComputedFilm } from "./film-plan.ts";
import { pictureNeed, sectionNeed, whoFills, type BlockRef } from "./film-needs.ts";

export type TodoKind = "fits" | "record" | "check" | "fill" | "approve" | "looking" | "drawing" | "film" | "claim";

export interface TodoItem {
  ref: BlockRef;
  startS: number;
  /** Your line, in quotes, when it's to record; otherwise what the shot shows. */
  text: string;
  /** "Scene, N seconds". */
  where: string;
  /** For a shot your footage already fits: the moment, as "“its words” — Video · 0:12". */
  fit?: string;
  /** That moment's id, so the list can be told "Not this". */
  fitId?: string;
  /** That moment arrived since To do was last opened. */
  fresh?: boolean;
  /** How many other moments fit the same shot, when any do. */
  more?: number;
}

export interface TodoGroup {
  kind: TodoKind;
  name: string;
  why: string;
  /** The one thing to press on each item, or null when there is nothing to press. */
  action: "Record" | "Check it" | "Fill" | "Approve" | "Back it" | "Paste a link" | "Look" | "Upload a take" | null;
  items: TodoItem[];
}

/** The canvas's groups, in its order (`groups`), then the two it folds into Fill that the crew can't do. */
const GROUPS: Array<Omit<TodoGroup, "items">> = [
  /* Not the canvas's: footage already read that says what an empty shot says (src/film-clips.ts, footageFits). First, because it is the one thing here that is already done and only needs a yes. */
  { kind: "fits", name: "Already in your footage", why: "Empty shots, and a moment you already have that says the same thing. Look, and use it if it’s right.", action: "Look" },
  { kind: "record", name: "Yours to record", why: "Your lines, sized to their shot. Phone, mic or the car.", action: "Record" },
  { kind: "check", name: "Scout found, yours to check", why: "Previews until you check them; then the real thing comes in, credited.", action: "Check it" },
  { kind: "fill", name: "To fill", why: "Empty shots. Or let “Fill the film” do the lot.", action: "Fill" },
  { kind: "approve", name: "Yours to approve", why: "Sketch’s drawings and figures to check against their source.", action: "Approve" },
  /* The canvas's words and its button: a link of yours waits for your eye like any find (src/film-crew.ts, linkFinds). */
  { kind: "looking", name: "Wanted, Scout’s looking", why: "If you already know where one is, paste the link — it stays at its source.", action: "Paste a link" },
  { kind: "drawing", name: "Sketch is drawing", why: "These come back to approve.", action: null },
  { kind: "film", name: "Yours to film", why: "Shots of you. Nobody else can make them.", action: "Upload a take" },
  { kind: "claim", name: "Claims with nothing behind them", why: "Lines you marked as claims. Give each its source, or say it isn’t one.", action: "Back it" },
];

/** The one thing a shot needs, or null when it needs nothing. */
export function todoFor(b: ComputedBlock, at: string, busy: ReadonlySet<string>, unbacked: ReadonlySet<string> = new Set(), fits: ReadonlySet<string> = new Set()): TodoKind | null {
  const need = pictureNeed(b);
  if (need === "empty") {
    /* Footage already here comes before filming it again, sending Scout, or drawing it. Not while the crew is out for the shot: they're about to answer. */
    if (fits.has(at) && !busy.has(at)) return "fits";
    const who = whoFills(b);
    if (who === "you") return "film";
    if (busy.has(at)) return who === "scout" ? "looking" : "drawing";
    return "fill";
  }
  if (b.sound.mode === "vo" && b.sound.status !== "rec") return "record";
  if (b.picture.status === "found") return "check";
  if (need === "waiting") return "approve";
  /* Everything else in: a claim with nothing behind it is what the shot still needs. */
  if (unbacked.has(at)) return "claim";
  return null;
}

/** Under a fit, when the shot has other moments to choose from. */
export const moreSays = (n: number): string => `and ${n} more to choose from`;

/** A moment as the list names it under its shot. */
export const fitLine = (m: { quote: string; source_title: string; start_ms: number }): string => {
  const q = m.quote.trim();
  return `“${q.length > 90 ? `${q.slice(0, 89).trimEnd()}…` : q}” — ${m.source_title} · ${Math.floor(m.start_ms / 60000)}:${String(Math.floor(m.start_ms / 1000) % 60).padStart(2, "0")}`;
};

export function todo(
  film: ComputedFilm,
  busy: ReadonlySet<string> = new Set(),
  unbacked: ReadonlySet<string> = new Set(),
  fits: ReadonlyMap<string, { id?: string; quote: string; source_title: string; start_ms: number; more?: number }> = new Map(),
  fresh: ReadonlySet<string> = new Set(),
): TodoGroup[] {
  const fitAt = new Set(fits.keys());
  const by = new Map<TodoKind, TodoItem[]>();
  for (const s of film.sections) {
    s.blocks.forEach((b, i) => {
      const kind = todoFor(b, `${s.id}:${i}`, busy, unbacked, fitAt);
      if (!kind) return;
      const item: TodoItem = {
        ref: { section: s.id, i },
        startS: b.startS,
        text: kind === "record" || kind === "claim" ? `“${b.sound.text}”` : b.picture.what,
        where: `${s.title}, ${b.dur} ${b.dur === 1 ? "second" : "seconds"}`,
        ...(kind === "fits" ? { fit: fitLine(fits.get(`${s.id}:${i}`)!), ...(fits.get(`${s.id}:${i}`)!.id ? { fitId: fits.get(`${s.id}:${i}`)!.id } : {}), ...(fresh.has(`${s.id}:${i}`) ? { fresh: true } : {}), ...((fits.get(`${s.id}:${i}`)!.more ?? 0) > 0 ? { more: fits.get(`${s.id}:${i}`)!.more } : {}) } : {}),
      };
      by.set(kind, [...(by.get(kind) ?? []), item]);
    });
  }
  return GROUPS.filter((g) => by.has(g.kind)).map((g) => ({ ...g, items: by.get(g.kind)! }));
}

/** "N small things between you and the whole film · R of S sections ready" — the canvas's `needsStat`. */
export function todoStat(film: ComputedFilm, groups: TodoGroup[], busy: ReadonlySet<string> = new Set(), unbacked: ReadonlySet<string> = new Set()): string {
  const n = groups.reduce((a, g) => a + g.items.length, 0);
  const ready = film.sections.filter((s) => sectionNeed(s, busy, unbacked).kind === "done").length;
  return `${n} small ${n === 1 ? "thing" : "things"} between you and the whole film · ${ready} of ${film.sections.length} sections ready`;
}

// ── the script ───────────────────────────────────────────────────────────

/** The whole film as sound: how much of it is in your voice, and the button for the rest (the canvas's `scriptRec`). */
export function scriptRec(film: ComputedFilm): { label: string; btn: string; next: BlockRef | null } {
  const vo = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ b, ref: { section: s.id, i } }))).filter((x) => x.b.sound.mode === "vo");
  const rec = vo.filter((x) => x.b.sound.status === "rec").length;
  return {
    label: rec === vo.length ? "Every line is in your voice" : `${rec} of ${vo.length} lines in your voice`,
    btn: rec === vo.length ? "Open the booth" : rec ? "Record the rest" : "Record the whole script",
    next: vo.find((x) => x.b.sound.status !== "rec")?.ref ?? null,
  };
}

/** One line of the script as the canvas writes it: your words as they are, and everything else said to be what it is. */
export function scriptLine(b: Pick<ComputedBlock, "sound">): string {
  const m = b.sound.mode;
  return m === "vo" ? b.sound.text : m === "sync" ? `In their words: ${b.sound.text}` : m === "breathe" ? `♪ ${b.sound.text}` : "— silence —";
}
