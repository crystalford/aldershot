/**
 * MILESTONES AND TODAY'S SITTING — the top of the canvas's To do
 * (design/canvas/Studio.dc.html: `MS`, `planSitting`, `sectionTodo`,
 * `sitDone`): "Today's sitting, milestones, and everything left".
 *
 * MILESTONES say what the film can do so far, counted in things and never
 * percentages (invariant 3): it plays; every line is in your voice; every
 * shot has a picture; it is safe to publish.
 *
 * TODAY'S SITTING is about twenty minutes of work, no more than eight
 * things, made of whole scenes, the ones nearest done first — "finishing
 * three beats nudging twelve (effort rises near a goal)" — and always one
 * line to say out loud, because your voice is the part nobody else can do.
 *
 * It is a PLAN, made once and kept (src/film-store.ts, saveSitting): so it
 * can be ticked off as you go, and says "3 of 7 done", rather than redrawn
 * shorter every time something is finished. "Plan a different one" makes a
 * new one; the old one is kept (invariant 6).
 *
 * One thing the canvas has that this does not, because nothing here records
 * it yet: Scout tracing a claim. A claim with nothing behind it is "Back the
 * claim" instead, which is what the build can do about it. "Watched" — a
 * scene played through — is recorded (film_watched, src/film-scenes.ts), and
 * is the canvas's "Watch it through" item.
 *
 * PURE. The film page reads the plan and draws it (src/ui/pages/film-lenses.ts).
 */

import type { ComputedBlock, ComputedFilm, ComputedSection } from "./film-plan.ts";
import { hasPicture, pictureNeed, whoFills, type BlockRef } from "./film-needs.ts";

export interface Milestone {
  name: string;
  /** Counted in things: "12 of 30 lines". */
  count: string;
  done: boolean;
  /** "Done", "Next" — the first not done — or "Later". */
  state: "Done" | "Next" | "Later";
  /** The one button, where the canvas has one, while it isn't done. */
  go: { label: string; to: "booth" } | null;
}

const isLine = (b: ComputedBlock) => b.sound.mode === "vo";
const recorded = (b: ComputedBlock) => b.sound.status === "rec";

/** The canvas's four, from the film as it stands. */
export function milestones(film: ComputedFilm, unbacked: ReadonlySet<string> = new Set()): Milestone[] {
  const blocks = film.sections.flatMap((s) => s.blocks);
  const lines = blocks.filter(isLine), voN = lines.filter(recorded).length;
  const picN = blocks.filter(hasPicture).length;
  const unchecked = blocks.filter((b) => pictureNeed(b) === "waiting").length;
  const unsourced = unbacked.size;
  const ms: Array<Omit<Milestone, "state">> = [
    { name: "The whole video plays", count: "From start to finish, with your words where a picture is missing.", done: true, go: null },
    { name: "Every line is recorded", count: `${voN} of ${lines.length} lines`, done: voN === lines.length, go: { label: voN ? "Record the rest" : "Record the script", to: "booth" } },
    { name: "Every shot has a picture", count: `${picN} of ${blocks.length} shots`, done: picN === blocks.length, go: null },
    {
      name: "Safe to publish",
      count:
        unsourced || unchecked
          ? [unsourced ? `${unsourced} ${unsourced === 1 ? "claim" : "claims"} with nothing behind ${unsourced === 1 ? "it" : "them"}` : "", unchecked ? `${unchecked} ${unchecked === 1 ? "find or drawing" : "finds and drawings"} to check` : ""].filter(Boolean).join(" · ")
          : "Every claim backed, every find checked",
      done: !unsourced && !unchecked && picN === blocks.length,
      go: null,
    },
  ];
  const next = ms.findIndex((m) => !m.done);
  return ms.map((m, i) => ({ ...m, go: m.done ? null : m.go, state: m.done ? "Done" : i === next ? "Next" : "Later" }));
}

// ── today's sitting ──────────────────────────────────────────────────────

export type SitKind = "record" | "fill" | "check" | "approve" | "claim" | "watch";

export interface SitItem {
  kind: SitKind;
  ref: BlockRef;
  /** Minutes, as the canvas reckons them. */
  m: number;
  label: string;
  /** Watching the whole film, and not one section of it. */
  all?: true;
}

/** About twenty minutes; never more than eight things. The canvas's. */
export const SIT_MINUTES = 20, SIT_MAX = 8;

const key = (r: BlockRef) => `${r.section}:${r.i}`;
const firstWords = (t: string) => t.split(/\s+/).filter(Boolean).slice(0, 7).join(" ");

/** A line to record, and how long it takes: about four times the line, at least a minute. */
function recItem(s: ComputedSection, i: number): SitItem {
  const b = s.blocks[i];
  return { kind: "record", ref: { section: s.id, i }, m: Math.max(1, Math.round((b.dur * 4) / 60)), label: `Record: “${firstWords(b.sound.text)}…”` };
}

/**
 * A scene's steps (the canvas's `stepsOf`): voiced, pictured, watched, and —
 * while the film checks its facts — proven. Written is always done.
 */
function steps(s: ComputedSection, busy: ReadonlySet<string>, unbacked: ReadonlySet<string>, facts: boolean, watchedSet: ReadonlySet<string>): { voiced: boolean; pictured: boolean; proven: boolean; watched: boolean; doneN: number; next: boolean } {
  const voiced = s.blocks.filter(isLine).every(recorded);
  const pictured = s.blocks.every((b, i) => pictureNeed(b) === "done" || busy.has(`${s.id}:${i}`));
  const proven = !facts || !s.blocks.some((_, i) => unbacked.has(`${s.id}:${i}`));
  const watched = watchedSet.has(s.id);
  const all = [true, voiced, pictured, watched, ...(facts ? [proven] : [])];
  return { voiced, pictured, proven, watched, doneN: all.filter(Boolean).length, next: !all.every(Boolean) };
}

/** What a scene still needs, as sitting items, step by step (the canvas's `sectionTodo`). */
function sceneTodo(s: ComputedSection, busy: ReadonlySet<string>, unbacked: ReadonlySet<string>, facts: boolean, watched: ReadonlySet<string>): SitItem[] {
  const st = steps(s, busy, unbacked, facts, watched);
  const out: SitItem[] = [];
  if (!st.proven) {
    s.blocks.forEach((b, i) => {
      if (unbacked.has(`${s.id}:${i}`)) out.push({ kind: "claim", ref: { section: s.id, i }, m: 2, label: `Back the claim: “${firstWords(b.sound.text)}…”` });
    });
  }
  if (!st.pictured) {
    s.blocks.forEach((b, i) => {
      if (busy.has(`${s.id}:${i}`)) return;
      const need = pictureNeed(b);
      const ref = { section: s.id, i };
      if (b.picture.status === "found" && need !== "coming") out.push({ kind: "check", ref, m: 1, label: `Check Scout’s find: ${b.picture.what}` });
      else if (b.picture.status === "drafted") out.push({ kind: "approve", ref, m: 1, label: `Approve the drawing: ${b.picture.what}` });
      else if (b.picture.status === "figures") out.push({ kind: "approve", ref, m: 1, label: `Check the figures: ${b.picture.what}` });
      else if (need === "empty" && whoFills(b) !== "you") out.push({ kind: "fill", ref, m: 2, label: `Fill: ${b.picture.what}` });
    });
  }
  if (!st.voiced) s.blocks.forEach((b, i) => { if (isLine(b) && !recorded(b)) out.push(recItem(s, i)); });
  /* The canvas's last step: play it once, start to finish — a minute a minute of scene. */
  if (!st.watched) out.push({ kind: "watch", ref: { section: s.id, i: 0 }, m: Math.max(1, Math.ceil(s.durS / 60)), label: "Watch it through" });
  return out;
}

/**
 * The canvas's `planSitting`: whole scenes, nearest done first, while the
 * minutes stay inside twenty and the count inside eight — and one line to
 * record if none made it in. Nothing to do is an empty plan, which the page
 * says as the rest of the film being done.
 */
export function planSitting(film: ComputedFilm, busy: ReadonlySet<string> = new Set(), unbacked: ReadonlySet<string> = new Set(), facts = false, watched: ReadonlySet<string> = new Set()): SitItem[] {
  const order = film.sections
    .map((s) => ({ s, st: steps(s, busy, unbacked, facts, watched) }))
    .filter((x) => x.st.next)
    .sort((a, b) => b.st.doneN - a.st.doneN || a.s.n - b.s.n);
  const items: SitItem[] = [];
  let mins = 0;
  for (const { s } of order) {
    const todo = sceneTodo(s, busy, unbacked, facts, watched);
    const m = todo.reduce((a, x) => a + x.m, 0);
    if (todo.length && mins + m <= SIT_MINUTES && items.length + todo.length <= SIT_MAX - 1) {
      items.push(...todo);
      mins += m;
    }
  }
  if (!items.length && order.length) items.push(...sceneTodo(order[0].s, busy, unbacked, facts, watched).slice(0, SIT_MAX));
  /* Nothing left anywhere but watching it: once, from the start, and not a section at a time (decision 194). */
  if (order.length > 1 && order.length === film.sections.length && order.every(({ s, st }) => !st.watched && st.pictured && st.voiced && st.proven && s.blocks.length)) return [{ kind: "watch", ref: { section: film.sections[0].id, i: 0 }, m: Math.max(1, Math.ceil(film.totalS / 60)), label: "Watch the whole video", all: true }];
  /* One line to say out loud, if any are left. */
  if (!items.some((it) => it.kind === "record")) {
    for (const { s } of order) {
      const i = s.blocks.findIndex((b) => isLine(b) && !recorded(b));
      if (i >= 0) {
        if (items.length >= SIT_MAX) items.pop();
        items.push(recItem(s, i));
        break;
      }
    }
  }
  return items;
}

/** Whether a sitting's item is done, from the film as it stands now (the canvas's `sitDone`). */
export function sitDone(it: SitItem, film: ComputedFilm, busy: ReadonlySet<string> = new Set(), unbacked: ReadonlySet<string> = new Set(), watched: ReadonlySet<string> = new Set()): boolean {
  if (it.kind === "watch" && it.all) return film.sections.every((s) => watched.has(s.id));
  if (it.kind === "watch") return watched.has(it.ref.section) || !film.sections.some((s) => s.id === it.ref.section);
  const b = film.sections.find((s) => s.id === it.ref.section)?.blocks[it.ref.i];
  /* A shot the film no longer has can't be done, and can't be left hanging either. */
  if (!b) return true;
  if (it.kind === "record") return recorded(b);
  if (it.kind === "check") return b.picture.status !== "found";
  if (it.kind === "approve") return b.picture.status !== "drafted" && b.picture.status !== "figures";
  if (it.kind === "fill") return busy.has(key(it.ref)) || pictureNeed(b) !== "empty";
  return !unbacked.has(key(it.ref));
}

/** A sitting as the page says it. */
export interface SittingView {
  items: Array<SitItem & { done: boolean; current: boolean; where: string }>;
  minutes: number;
  doneN: number;
  /** "Mostly “A”, “B” and a little more. Start at the top and only look at the next line." */
  plan: string;
  /** Every item done: what was done, and how many of its scenes were finished outright. */
  doneLine: string | null;
}

const quoted = (t: string) => (/^[“"]/.test(t) ? t : `“${t}”`);

export function sittingView(items: SitItem[], film: ComputedFilm, busy: ReadonlySet<string> = new Set(), unbacked: ReadonlySet<string> = new Set(), facts = false, watched: ReadonlySet<string> = new Set()): SittingView {
  const title = (sid: string) => film.sections.find((s) => s.id === sid)?.title ?? "";
  const state = items.map((it) => ({ ...it, done: sitDone(it, film, busy, unbacked, watched), where: quoted(title(it.ref.section)) }));
  const cur = state.findIndex((x) => !x.done);
  const minutes = items.reduce((a, it) => a + it.m, 0);
  const scenes = [...new Set(items.map((it) => it.ref.section))];
  const finished = scenes.filter((sid) => {
    const s = film.sections.find((x) => x.id === sid);
    return s && !steps(s, busy, unbacked, facts, watched).next;
  }).length;
  return {
    items: state.map((x, k) => ({ ...x, current: k === cur })),
    minutes,
    doneN: state.filter((x) => x.done).length,
    plan: !items.length
      ? "Nothing left that a sitting can do — the rest of the video is done."
      : `Mostly ${scenes.slice(0, 3).map((sid) => quoted(title(sid))).join(", ")}${scenes.length > 3 ? " and a little more" : ""}. Start at the top and only look at the next line.`,
    doneLine: items.length && cur === -1 ? `Done — ${items.length} ${items.length === 1 ? "thing" : "things"}, about ${minutes} ${minutes === 1 ? "minute" : "minutes"} of work. ${finished} of ${scenes.length} sections finished outright.` : null,
  };
}

/** Read a stored plan back, keeping only what is a sitting item. */
export function readSitting(json: string): SitItem[] {
  try {
    const v = JSON.parse(json) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter(
      (x): x is SitItem =>
        !!x && typeof x === "object" && ["record", "fill", "check", "approve", "claim", "watch"].includes((x as SitItem).kind) &&
        typeof (x as SitItem).ref?.section === "string" && Number.isInteger((x as SitItem).ref?.i) && typeof (x as SitItem).label === "string" && Number.isFinite((x as SitItem).m),
    );
  } catch {
    return [];
  }
}
