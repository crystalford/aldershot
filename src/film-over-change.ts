/**
 * WHAT A SHOT'S PAGE DOES TO WHAT IS OVER ITS PICTURE (src/film-over.ts):
 * each press is what the script would say, kept the way the script keeps it.
 */
import type { Frame } from "./film-frame.ts";
import { intoOf } from "./film-cross.ts";
import { RANT_LEAST_S } from "./film-rant.ts";
import { BEHIND_LETTERS } from "./film-cutout.ts";
import { CLOSER_MOST, NOTE_LETTERS, OVER_LETTERS, OVER_WORDS_MOST, placeOf, type Over } from "./film-over.ts";
import { MARK_LETTERS, markOf, MARKS_MOST } from "./film-mark.ts";
import { holdAt } from "./face-lock.ts";
import { COUNT_BY_MOST } from "./film-count.ts";
import { mayCarry } from "./film-carry.ts";
import { canStutter, type PlayShot } from "./film-player.ts";
import { clipOf, isPhoto, toldLook } from "./film-clips.ts";
import type { FilmPlan } from "./film-plan.ts";
import { addFilmRule, filmNow, getFilmPlan, linkRule, overRule, setClipMark, setClipMe, type FilmNow } from "./film-store.ts";
import { ScriptError } from "./film-script.ts";
import { scriptsBefore, swapIn } from "./film-swap-store.ts";
import { COLD_OPEN } from "./film-cold-open.ts";
import { filmScript, withPart } from "./film-write.ts";
import { OVER_PROBLEMS, type OverOf } from "./ui/pages/over.ts";

type Ref = { section: string; i: number };
const blockAt = (now: Pick<FilmNow, "film">, ref: Ref) => now.film.sections.find((s) => s.id === ref.section)?.blocks[ref.i];
/** What is said on a shot: the clip's own words where it is heard, else the line. */
const saidOn = (b: NonNullable<ReturnType<typeof blockAt>>): string => (b.sound.mode === "sync" ? b.sound.said ?? b.sound.under ?? b.sound.text : ["vo", "words"].includes(b.sound.mode) ? b.sound.text : "");

/** What there is to go into in the shot before: its picture as it is at the end, or the clips that are side by side there. */
function intoWhat(was: PlayShot | undefined): Pick<OverOf, "before"> {
  if (!was || was.scene) return {};
  if (was.montage?.together) return { before: { screens: was.montage.cuts.length } };
  if (was.look === "picture" && was.image) return { before: { src: was.image, still: true } };
  const c = was.look === "clip" ? was.clip : null, v = c?.view;
  if (!c) return {};
  const at = c.fromS + (v?.drain ? 0 : (was.dur - 0.1) * (v?.rate ?? 1)), part = v?.hold ? holdAt(v.hold, at) : v?.box ?? [0, 0, 1, 1];
  return { before: { src: c.src, at: Math.round(at * 100) / 100, box: [...part], held: Boolean(v?.hold) } };
}
export function overAt(now: FilmNow, ref: Ref, problem?: string, shot?: PlayShot, /** The one before it. */ was?: PlayShot): OverOf | undefined {
  const b = blockAt(now, ref), clip = clipOf(now.clips, ref), find = now.finds.filter((f) => f.ref.section === ref.section && f.ref.i === ref.i).at(-1);
  if (!b) return undefined;
  const heard = Boolean(clip && !isPhoto(clip) && clip.ownSound && b.sound.mode === "sync");
  const c = shot?.look === "clip" ? shot.clip : null, v = c?.view;
  return { ...(now.film.sections.find((x) => x.blocks.length)?.id === ref.section && ref.i === 0 ? { first: true as const } : {}), ...(shot?.crossWhy ? { crossWhy: shot.crossWhy } : {}), ...(c ? { point: { src: c.src, from: c.fromS, len: Math.max(0.1, (c.tillS ?? c.fromS + shot!.dur * (v?.rate ?? 1)) - c.fromS), box: v?.hold ? holdAt(v.hold, c.fromS) : v?.box ?? [0, 0, 1, 1], held: Boolean(v?.hold), dur: shot!.dur, ...(shot!.seek ? { seek: true as const } : {}), ...(shot!.ring ? { ring: shot!.ring } : {}) } } : {}), over: b.own?.over ?? {}, ...intoWhat(was), ...((k) => (k ? { carry: k } : {}))(mayCarry(now, ref)), ...(now.wide.count ? { counts: { label: now.wide.count, ...(shot?.count?.length ? { n: shot.count.at(-1)!.n } : {}) } } : {}), ...(shot && canStutter(shot) ? { stutters: true as const } : {}), ...(shot?.cutWhy ? { cut: shot.cutWhy } : {}), ...(clip?.screen ? { screen: { whole: Boolean(toldLook(clip, find)?.whole) } } : {}), ...(clip?.me ? { me: toldLook(clip, find)?.me ?? "corner" } : {}), said: Boolean(saidOn(b).trim()), clip: Boolean(clip && !isPhoto(clip)), heard: heard ? { linger: Boolean(toldLook(clip!, find)?.linger), ...(shot?.rant || toldLook(clip!, find)?.rant || (shot?.dur ?? 0) >= RANT_LEAST_S ? { rant: toldLook(clip!, find)?.rant ? (shot?.rant ? (shot.rant.src ? "on" as const : "making" as const) : "short" as const) : "off" as const } : {}) } : null, ...(now.film.sections[0]?.title === COLD_OPEN ? { opens: true } : {}), ...(problem && problem in OVER_PROBLEMS ? { problem: OVER_PROBLEMS[problem] } : {}) };
}

/** One press. Null when it was done, or which problem it had. */
export async function changeOver(db: D1Database, project: { id: string; title: string | null }, plan: FilmPlan, ref: Ref, ask: { does: string; text: string; on: string; k: number; /** Where a ring or an arrow goes: across, down and how wide. */ place?: number[]; /** Words that go behind whoever is in the clip. */ behind?: boolean; /** With no word for it to come up on, how many seconds in it was pressed at. */ after?: number; /** What to go into in the shot before (src/film-cross.ts). */ into?: number[] }): Promise<string | null> {
  const now = await filmNow(db, project.id, plan), b = blockAt(now, ref);
  if (!b) return null;
  const clip = clipOf(now.clips, ref), had: Over = b.own?.over ?? {}, line = saidOn(b), words = had.words ?? [], closer = had.closer ?? [], marks = had.marks ?? [];
  const put = async (over: Over): Promise<null> => { await addFilmRule(db, project.id, overRule(plan, { ...ref, over }), plan.acts.length); return null; };
  if (ask.on && ask.does !== "back" && ask.does !== "cold" && placeOf(line, ask.on) === null) return "words";
  switch (ask.does) {
    case "words":
      if (!ask.text) return null;
      if (ask.text.length > OVER_LETTERS) return "long";
      if (words.length >= OVER_WORDS_MOST) return "many";
      if (ask.behind && ask.text.length > BEHIND_LETTERS) return "behind";
      return put({ ...had, words: [...words, { text: ask.text, ...(ask.on ? { on: ask.on } : {}), ...(ask.behind ? { behind: true as const } : {}) }] });
    case "words-off": return put({ ...had, words: words.filter((_, k) => k !== ask.k) });
    case "closer":
      if (!ask.on) return null;
      if (closer.length >= CLOSER_MOST) return "many";
      return put({ ...had, closer: [...closer, ask.on] });
    case "closer-off": return put({ ...had, closer: closer.filter((_, k) => k !== ask.k) });
    case "circle": case "arrow": case "face": case "label": case "label-face": {
      const face = ask.does === "face" || ask.does === "label-face", shape = ask.does === "arrow" ? "arrow" : ask.does.startsWith("label") ? "label" : "circle";
      if (ask.text.length > MARK_LETTERS) return "beside";
      if (shape === "label" && !ask.text) return "name";
      if (marks.length >= MARKS_MOST) return "many";
      const at = face ? "face" : (ask.place ?? [50, 50]).slice(0, shape === "circle" ? 3 : 2).map((n) => Math.round(n)), m = markOf({ shape, at, ...(ask.text ? { text: ask.text } : {}), ...(ask.on ? { on: ask.on } : ask.after && !face ? { after: ask.after } : {}) });
      return m ? put({ ...had, marks: [...marks, m] }) : null;
    }
    case "note": { const { note: _n, ...rest } = had, note = ask.text.slice(0, NOTE_LETTERS); return note === (had.note ?? "") ? null : put(note ? { ...rest, note } : rest); }
    case "sweep": case "sweep-off": { const { sweep: _s, ...more } = had, { cross: _c, into: _i, ...plain } = more, rest = ask.does === "sweep" ? plain : more; return put(ask.does === "sweep" ? { ...rest, sweep: true } : rest); }
    /* One way across a cut: light over a picture that is moving is neither. */
    case "whip": case "eye": case "cross-off": { const { cross: _c, into: _i, ...more } = had, { sweep: _s, ...plain } = more; return put(ask.does === "cross-off" ? more : { ...plain, cross: ask.does }); }
    case "into": { const { sweep: _s, ...plain } = had, into = intoOf(ask.into); return into ? put({ ...plain, cross: "frame", into }) : "into"; }
    case "stutter": case "stutter-off": { const { stutter: _s, ...rest } = had; return put(ask.does === "stutter" ? { ...rest, stutter: true } : rest); }
    case "grey": case "arrives": case "tone-off": { const { tone: _t, ...rest } = had; return put(ask.does === "tone-off" ? rest : { ...rest, tone: ask.does === "grey" ? { as: "grey" } : { as: "arrives", ...(ask.on ? { on: ask.on } : {}) } }); }
    case "soft-in": case "soft-out": case "soft-off": { const { soft: _s, ...rest } = had; return put(ask.does === "soft-off" ? rest : { ...rest, soft: { way: ask.does === "soft-in" ? "in" : "out", ...(ask.on ? { on: ask.on } : {}) } }); }
    case "layer-off": return put({ ...had, layers: (had.layers ?? []).filter((_, k) => k !== ask.k) });
    case "frame-window": case "frame-whole": case "frame-fill": case "frame-opens": case "frame-off": { const { frame: _f, ...rest } = had; return put(ask.does === "frame-off" ? rest : { ...rest, frame: { as: ask.does.slice(6) as Frame["as"], ...(ask.does === "frame-opens" && ask.on ? { on: ask.on } : {}) } }); }
    case "white": case "black": case "fade-off": { const { fade: _f, ...rest } = had; return put(ask.does === "fade-off" ? rest : { ...rest, fade: { to: ask.does, ...(ask.on ? { on: ask.on } : {}) } }); }
    case "keep": case "keep-off": { const { keep: _k, ...rest } = had; return put(ask.does === "keep" ? { ...rest, keep: true } : rest); }
    case "land": case "land-off": { const { land: _l, ...rest } = had; return line.trim() || ask.does === "land-off" ? put(ask.does === "land" ? { ...rest, land: true } : rest) : null; }
    case "colour": case "colour-off": { const { colour: _c, ...rest } = had; return put(ask.does === "colour" ? { ...rest, colour: true } : rest); }
    case "outline": case "lift": case "stretch": case "them-off": { const { them: _t, ...rest } = had; return put(ask.does === "them-off" ? rest : { ...rest, them: { as: ask.does as "outline" | "lift" | "stretch", ...(ask.on ? { on: ask.on } : {}) } }); }
    case "carry": case "carry-off": {
      const may = mayCarry(now, ref), rule = now.rules.filter((r) => r.on && r.kind === "link" && r.section === ref.section && r.block === ref.i).at(-1)?.link, at = now.finds.filter((f) => f.ref.section === ref.section && f.ref.i === ref.i).at(-1)?.startS ?? 0;
      if (!may || !rule || may.on === (ask.does === "carry")) return null;
      const { atS: _a, tillS: _t, look, ...rest } = rule, { carry: _c, ...plain } = look ?? {};
      /* Taken off, it stays where it had got to, and that is now its own time. */
      const next = may.on ? plain : { ...plain, carry: true as const };
      await addFilmRule(db, project.id, linkRule(plan, { ...ref, link: { ...rest, ...(may.on ? { atS: Math.round(at * 10) / 10 } : {}), ...(Object.keys(next).length ? { look: next } : {}) } }), plan.acts.length);
      return null;
    }
    case "count": case "count-off": { const { count: _n, ...rest } = had; return put(ask.does === "count" ? { ...rest, count: { ...(ask.k > 1 ? { by: Math.min(COUNT_BY_MOST, ask.k) } : {}), ...(ask.on ? { on: ask.on } : {}) } } : rest); }
    case "mark-off": return put({ ...had, marks: marks.filter((_, k) => k !== ask.k) });
    case "whole": case "whole-off": if (clip && clip.screen) await setClipMark(db, project.id, plan, ref, "whole", ask.does === "whole"); return null;
    case "me-corner": case "me-full": case "me-off": await setClipMe(db, project.id, plan, ref, ask.does === "me-full" ? "full" : ask.does === "me-off" ? "off" : null); return null;
    case "hold": case "hold-off": await setClipMark(db, project.id, plan, ref, "linger", ask.does === "hold"); return null;
    case "rant": case "rant-off": await setClipMark(db, project.id, plan, ref, "rant", ask.does === "rant"); return null;
    case "back": case "cold": {
      if (b.sound.mode !== "sync" || !line) return null;
      if (ask.on && placeOf(line, ask.on) === null) return "words";
      const was = withPart(now, ref, null)!.was;
      try {
        await swapIn(db, project.id, ask.does === "cold" ? `[cold open: "${ask.on || line}"]\n\n${filmScript(now)}` : withPart(now, ref, `${was}\n\n[run it back${ask.on ? `: "${ask.on}"` : ""}]`)!.script, project.title || "Untitled", Date.now(), true);
      } catch (e) {
        if (e instanceof ScriptError) return "own";
        throw e;
      }
      return null;
    }
    default: return null;
  }
}

/** A shot, out of the film. Where to go next: the shot that is now where it was, or the last one; and the script it was in, to be put back. */
export async function takeShotOut(db: D1Database, project: { id: string; title: string | null }, plan: FilmPlan, ref: Ref): Promise<{ at: string; id: string } | { at: string; why: "only" | "next" }> {
  const now = await filmNow(db, project.id, plan), here = `${ref.section}:${ref.i}`, all = now.film.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`)), k = all.indexOf(here), part = withPart(now, ref, "");
  if (k < 0 || !part) return { at: all[0] ?? here, why: "next" };
  if (all.length < 2) return { at: here, why: "only" };
  try {
    await swapIn(db, project.id, part.script, project.title || "Untitled", Date.now(), true);
  } catch (e) {
    if (e instanceof ScriptError) return { at: here, why: "next" };
    throw e;
  }
  const after = await filmNow(db, project.id, (await getFilmPlan(db, project.id))!), left = after.film.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`));
  return { at: left[Math.min(k, left.length - 1)], id: (await scriptsBefore(db, project.id))[0].id };
}
