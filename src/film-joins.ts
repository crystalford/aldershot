/**
 * THE JOINS — what happens across a cut (the upgrade list's twelfth swing).
 *
 * Every shot was chosen on its own, and nothing designed the cut between
 * two of them: each shot looked right and the film had no flow. An editor
 * carries sound and motion across a cut. These are the ones the film can
 * carry by rule, worked out from the shots alone, the same every time
 * (invariant 1), and switched off together with the film-wide rule "joins"
 * (src/film-wide.ts):
 *
 *   a J-cut   a clip's own sound comes in before its picture, rising under
 *             the end of the shot before, so its first words are already
 *             in the air when it cuts in. The labs' Exhibit (docs/labs/
 *             Essay to video.dc.html): "its audio leads the cut by 1.5 s".
 *             It needs the clip's sound from before where it comes in, so
 *             a clip that comes in at its very start has none;
 *   an L-cut  a clip's own sound runs on past its picture, falling away
 *             under the next shot — briefly under a voice, longer under
 *             a picture with nothing said over it;
 *   motion    a still with no camera of its own drifts the way the shot
 *             before it was drifting, so the eye keeps moving the same way
 *             across the cut (done where the shot's camera is worked out,
 *             src/film-player.ts).
 *
 * Every join is said on the shot's own page, in a sentence (`joinSays`):
 * reasons, not scores (invariant 3). The player and the render carry the
 * same sound from the same file at the same moments (`soundCarries`).
 */

import { settled } from "./film-over.ts";
import { endsAt, GOING_S, startsAt } from "./clip-quiet.ts";
import type { PlayShot } from "./film-player.ts";

/** How far a clip's own sound leads its picture: the labs' Exhibit. */
export const LEAD_S = 1.5;
/** How long a clip's own sound runs on under a shot with nothing said over it. */
export const TAIL_S = 0.8;
/** And under a voice: long enough to be heard going, short enough to be gone before the first words land. */
export const TAIL_UNDER_VOICE_S = 0.4;
/** Less than this is not a join anyone hears; the cut is left clean. */
export const CARRY_LEAST_S = 0.25;
/** No join takes more than this share of the shot it crosses into. */
export const CARRY_SHARE = 0.5;

const round = (s: number) => Math.round(s * 1000) / 1000;

/** A shot heard in its clip's own sound, from a file here. */
const ownSound = (s: PlayShot | undefined): s is PlayShot & { clip: NonNullable<PlayShot["clip"]> } => Boolean(s && s.look === "clip" && s.clip && s.clip.sound);
const voiced = (s: PlayShot) => Boolean(s.sound.take) || s.sound.mode === "vo" || s.sound.mode === "sync";

/** How long a clip's own sound takes to go once its last word is out, and to come in. */
export const HUSH_S = GOING_S, WAKE_S = 0.12;
/** The most of a clip's room heard before its first word. */
export const ROOM_LEAD_S = 0.5;

/**
 * SOMEBODY TALKING (decision 100). Where the clip has gaps in it it is words,
 * and what is either side of the stretch the film uses is more words: a lead
 * of a second and a half was the end of his last sentence, and a tail the
 * start of his next. So its sound comes in where its first word does and
 * stops where its last one ends, by the gaps measured in its file
 * (src/clip-quiet.ts), fading over what is left of the shot. A file not
 * measured yet is faded at both ends of the stretch and lends nothing.
 */
function words(s: PlayShot & { clip: NonNullable<PlayShot["clip"]> }, before: PlayShot | undefined, after: PlayShot | undefined): PlayShot {
  const { quiet, ...clip } = s.clip;
  const said = s.dur - (s.breath ?? 0), room = quiet ?? [];
  const out: PlayShot = { ...s, clip };
  const start = startsAt(room, clip.fromS) ?? clip.fromS, stop = endsAt(room, clip.fromS + said) ?? { at: clip.fromS + said, by: clip.fromS + said + HUSH_S }, end = Math.max(start + 0.2, stop.at), going = Math.max(0.06, Math.min(HUSH_S, stop.by - end));
  const mayLead = before && before.look !== "credits" && !ownSound(before), mayRun = after && after.look !== "credits" && !ownSound(after);
  const lead = round(Math.min(ROOM_LEAD_S + 0.3, clip.fromS - start, (before?.dur ?? 0) * CARRY_SHARE));
  if (mayLead && lead >= 0.05) out.lead = lead;
  /* Heard from: nothing to add when its sound was already coming in under the shot before. */
  out.heard = { from: round(Math.max(0, out.lead ? 0 : start - clip.fromS)), to: round(Math.min(s.dur, end - clip.fromS)) };
  /* Gone by the gap's end, in this shot or over the next one's first moment. */
  const past = round(end + going - clip.fromS - s.dur);
  out.heard.come = out.lead ? 0 : WAKE_S;
  /* Never cut off: where it is heard to the shot's end and not past it, its last moments are the fade. */
  if (!(mayRun && past >= 0.05)) { out.heard.go = round(Math.max(0.06, Math.min(going, s.dur - out.heard.to))); out.heard.to = round(Math.min(out.heard.to, s.dur - out.heard.go)); }
  if (mayRun && past >= 0.05) out.tail = round(Math.min(past, after.dur * CARRY_SHARE, (clip.durS ?? Infinity) - clip.fromS - s.dur));
  return out;
}

/** How long a sound told exactly where to stop takes to go, and to come: enough that it doesn't click. */
const EDGE_S = 0.06;
/** The same where it is cut between two words (src/clip-words.ts): any longer and it is heard in the first letter of one or the last of the other. */
export const WORD_EDGE_S = 0.02;
/**
 * HEARD FOR EXACTLY AS LONG AS IT WAS TOLD. Where he runs one sentence into
 * the next there is no gap to stop in, and the rule above let the start of
 * the next one be heard ("…for that day off, but in"). A script that says
 * 1:18-1:31.5 has said where, so nothing is looked for, and all that crosses
 * into the next shot is what a recorded voice covers (HANDOFF).
 */
function exactly(s: PlayShot & { clip: NonNullable<PlayShot["clip"]> }, stop: number): PlayShot {
  const { quiet: _gaps, stop: _told, words, ...clip } = s.clip, to = Math.min(stop, s.dur), edge = words ? WORD_EDGE_S : EDGE_S;
  return { ...s, clip, heard: { from: 0, to: round(Math.max(0.1, to - edge)), come: edge, go: edge } };
}

/**
 * THE HANDOFF. Somebody finishes, and the voice starts while they are still on
 * screen; then the picture goes to what the voice is about. Until this, both
 * changed at once and the owner's film took turns: "it kind of seems to have a
 * problem with … flow from narration to phil talking" (27 Dec). Where the line
 * is recorded their own sound goes on low under it and away; where it isn't
 * yet there is no voice to be under, and what they say next would be heard
 * and cut off, so only the picture stays.
 */
export const HANDOFF = {
  /** How long they stay, the most of the next picture's time that may take, and the least that is worth it. */
  s: 1.2, share: 0.4, least: 0.5,
  /** How loud they are under the voice. */
  under: 0.14,
} as const;
function handoff(was: PlayShot, s: PlayShot, own: number): { mix: NonNullable<PlayShot["mix"]> } | null {
  const c = was.clip;
  if (!c || c.cutin || c.linger || was.rewind || was.section !== s.section || was.over || was.scene || c.tillS || c.view?.place) return null;
  if (s.sound.mode !== "vo" || s.title || s.scene || s.over || s.mix) return null;
  const cut = s.montage?.cuts[0];
  if (cut?.view?.drain || s.clip?.view?.drain) return null;
  if (s.montage ? !cut?.video || cut.place || cut.corner || cut.cover : s.look !== "clip" || !s.clip) return null;
  const first = s.montage ? s.montage.edges?.[1] ?? s.dur / s.montage.cuts.length : s.dur;
  const from = c.fromS + own, dur = round(Math.min(HANDOFF.s, first * HANDOFF.share, (c.durS ?? 0) - from - 0.05));
  return dur >= HANDOFF.least ? { mix: { src: c.src, from: round(from), dur, hold: true, ...(c.view ? { view: c.view.closer && !c.view.hold ? { box: settled({ ...c.view, push: 0 }), push: 0, ...(c.view.tone ? { tone: c.view.tone } : {}) } : c.view } : {}) } } : null;
}

/**
 * The shots with their sound joins: `lead` on a shot whose own sound comes
 * in before it, `tail` on one whose own sound runs on after it. A cut
 * between two clips that both have their own sound is left clean: two
 * voices over each other is not a join. Nothing crosses into the credits.
 * A sound that never lets up — a crowd, a sea, a song — has no words to cut
 * into, and is carried further than somebody talking is.
 */
export function withJoins(shots: PlayShot[]): PlayShot[] {
  /* One cut in the middle of him talking has nothing of its own to run on with: it would be the start of what he says next. */
  const joined = joinsOf(shots), told = new Set(shots.flatMap((s, k) => (ownSound(s) && s.clip.stop !== undefined && s.clip.words !== "mid" ? [k] : [])));
  return joined.map((s, k) => {
    /* The one before it stays, and is heard low under a voice that is there to be under. */
    const by = k && ownSound(shots[k - 1]) ? handoff(joined[k - 1], s, joined[k - 1].dur) : null;
    if (by) return { ...s, ...by };
    const after = joined[k + 1], to = told.has(k) && after?.sound.take ? handoff(s, after, s.dur) : null;
    return to ? { ...s, tail: to.mix.dur, under: HANDOFF.under } : s;
  });
}
function joinsOf(shots: PlayShot[]): PlayShot[] {
  return shots.map((s, k) => {
    if (!ownSound(s)) return s;
    const before = shots[k - 1];
    const after = shots[k + 1];
    if (s.clip.stop !== undefined) return exactly(s, s.clip.stop);
    /* A line cut in to answer somebody is on and gone: nothing of it is heard outside its own shot. */
    if (s.clip.cutin) return s;
    if (!s.clip.quiet || s.clip.quiet.length) return words(s, before, after);
    const { quiet: _none, ...clip } = s.clip;
    const out: PlayShot = { ...s, clip };
    if (before && before.look !== "credits" && !ownSound(before)) {
      const lead = round(Math.min(LEAD_S, s.clip.fromS, before.dur * CARRY_SHARE));
      if (lead >= CARRY_LEAST_S) out.lead = lead;
    }
    if (after && after.look !== "credits" && !ownSound(after)) {
      /* What the file has after the shot; a file of unknown length has none to give. */
      const left = (s.clip.durS ?? 0) - (s.clip.fromS + s.dur);
      const tail = round(Math.min(voiced(after) ? TAIL_UNDER_VOICE_S : TAIL_S, left, after.dur * CARRY_SHARE));
      if (tail >= CARRY_LEAST_S) out.tail = tail;
    }
    return out;
  });
}

/**
 * A stretch of a clip's own sound heard outside its shot: from `from`
 * seconds into the file, laid at `at` in the film for `dur`, rising from
 * nothing to full (a lead) or falling from full to nothing (a tail), so it
 * meets the shot's own sound at the cut at the level the shot has.
 */
export interface SoundCarry {
  /** Which shot's clip, by its place in the film. */
  shot: number;
  src: string;
  from: number;
  at: number;
  dur: number;
  fade: "in" | "out";
  /** How loud it is, when it isn't full. */
  gain?: number;
}

export function soundCarries(shots: PlayShot[]): SoundCarry[] {
  const out: SoundCarry[] = [];
  shots.forEach((s, k) => {
    if (!s.clip) return;
    if (s.lead) out.push({ shot: k, src: s.clip.src, from: round(s.clip.fromS - s.lead), at: round(s.startS - s.lead), dur: s.lead, fade: "in" });
    if (s.tail) out.push({ shot: k, src: s.clip.src, from: round(s.clip.fromS + s.dur), at: round(s.startS + s.dur), dur: s.tail, fade: "out", ...(s.under ? { gain: s.under } : {}) });
  });
  return out;
}

const secs = (s: number) => `${Number(s.toFixed(1))} second${Number(s.toFixed(1)) === 1 ? "" : "s"}`;
const way = { left: "left", right: "right" } as const;

/** What crosses this shot's cuts, a sentence each, for its page. Nothing, when its cuts are clean. */
export function joinSays(s: PlayShot): string[] {
  const out: string[] = [];
  if (s.lead) out.push(`Its own sound comes in ${secs(s.lead)} early, under the shot before.`);
  if (s.tail && s.under) out.push(`Its own sound goes on low for ${secs(s.tail)} under the voice after it.`);
  else if (s.tail) out.push(`Its own sound runs on ${secs(s.tail)} into the next shot as it fades.`);
  if (s.heard && s.heard.to < s.dur - 0.05) out.push(`Its sound stops as the last word ends, and the picture stays ${secs(s.dur - s.heard.to)} longer.`);
  if (s.mix?.hold) out.push(`The clip before it stays on screen for ${secs(s.mix.dur)} as the line starts.`);
  else if (s.mix) out.push(`The shot before it dissolves into it over ${secs(s.mix.dur)}.`);
  if (s.carried) out.push(`It drifts ${way[s.carried]}, the way the shot before it was moving.`);
  return out;
}
