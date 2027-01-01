/**
 * THE CONVERSATION THAT FOLLOWS YOU — doc 22, row 9d.
 *
 * The Manual, word for word: "The conversation follows you. Open a scene, or
 * one of its shots, and what you say is about that scene: 'fill it', 'what
 * does this scene need?' … all stay inside it. A small tag above the box says
 * which scene you're talking about; close it, or say 'the whole film', to go
 * wider."
 *
 * WHAT IT ANSWERS, AND HOW. The canvas's `ask` (design/canvas
 * Studio.dc.html) reads what was said with patterns and answers from the film
 * as it stands, and so does this — deterministic first: every answer here is
 * a count or a time worked out from the computed film, and nothing in it is a
 * model's guess. In the canvas's order:
 *
 *   - "fill it" opens the Fill sheet, for the scene or for the whole film;
 *   - "what does this scene need?" says it, with the one thing to press;
 *   - "record the whole script" opens the booth at the next line;
 *   - "look through what came back" starts the walk-through;
 *   - "how much is left to record?" says the voice still to do;
 *   - "make it shorter" says how the film stands against its length;
 *   - a direction gets a plan, with Go;
 *   - a film-wide rule asked for ("captions on", "credit them at the end")
 *     is switched, and said (src/film-wide.ts);
 *   - any other question is asked of the film and your footage, and
 *     answered with the lines themselves (src/film-ask.ts);
 *   - anything else is pinned on the scene as a note, and said so.
 *
 * A DIRECTION ("make act two feel like an old documentary, NASA footage
 * wherever it exists") is answered with a plan of steps to approve, as the
 * canvas answers it: src/film-direction.ts makes the plan, and Go sends the
 * crew (src/film-direction-store.ts).
 *
 * WHAT IT LEAVES OUT, ON PURPOSE. The canvas promises, for a pinned note,
 * that Scout or Sketch will act on it and that it will be "folded in the next
 * time I pass over the film". Neither is built, so the reply says only what
 * happened: it was pinned. The canvas's two sample-only answers (McLuhan's
 * clip, the signal-delay clock) are about one film and are left out.
 *
 * ONE DEPARTURE. The canvas pins a note on the scene under the playhead even
 * when the conversation is about another scene. A note said about a scene
 * belongs to that scene, so here it is pinned on the scene in scope — or on
 * the film, when what was said was about the whole film, which is what the
 * reply says.
 *
 * PURE. No storage, no clock: src/film-talk-store.ts keeps the conversation,
 * and the routes in src/index.ts do what an answer says to do.
 */

import { FINISH_DEFAULT, finishAsk, finishSays, type FinishName } from "./film-finish.ts";
import type { Still } from "./film-pitch.ts";
import { EDITOR_SAY } from "./film-edit.ts";
import { isReal } from "./film-crew.ts";
import type { ComputedFilm, ComputedSection } from "./film-plan.ts";
import { pictureNeed, whoFills } from "./film-needs.ts";
import { fmt } from "./rules.ts";
import { isDirection, planDirection, planHead, planSays, type DirectionPlan, type GenRoom } from "./film-direction.ts";
import { ROOM_SAYS, roomAsk, spaceAsk, type Room } from "./film-pace.ts";
import { WIDE_DEFAULT, wideAsk, wideSays, type Wide, type WideRule } from "./film-wide.ts";

/** The longest thing a person can say in one go. */
export const SAY_MAX = 2000;

/** What a reply offers to do, one thing, with the one it recommends marked. */
export interface TalkOffer {
  kind: "look" | "fill" | "direction" | "note" | "away" | "scene";
  /** The scene it is about, or null for the whole film. */
  scene: string | null;
  head: string;
  yes: string;
  no: string;
  /** How much it covers, said small. */
  diff: string;
  /** For a direction: the plan Go carries out (src/film-direction.ts). */
  plan?: DirectionPlan;
  /** The shots a finished direction brought back, as "section:index": what "Watch what it did" plays (src/film-player.ts). */
  reel?: string[];
  /** For a scene to make again (src/film-style.ts): which parts, and what the person wants different in their words (nothing: to the film's style). */
  sections?: string[];
  note?: string;
  /** For "While you were away" (src/film-away.ts): a line a shot, of what landed on it. It asks nothing. */
  list?: string[];
}

/** Where an answer takes the person, when it is a page. */
export type TalkGo =
  /** Another video's rhythm (src/film-rhythm.ts), with its link where one was given. */
  | { to: "rhythm"; url: string | null }
  /** A name to be kept out of the film (src/film-names.ts), where one was said. */
  | { to: "names"; name: string | null }
  | { to: "fill"; scene: string | null }
  | { to: "look"; scene: string | null }
  | { to: "booth"; line: string | null };

export interface TalkAnswer {
  /** What the conversation says back. */
  says: string;
  offer: TalkOffer | null;
  /** A page to open straight away, as the canvas opens the sheet or the booth. */
  go: TalkGo | null;
  /** Keep what was said as a note, on the scene the answer is about. */
  pin: boolean;
  /** The scene the answer is about: the one in scope, or none once what was said widened it to the whole film. */
  about: string | null;
  /** A question the film and the person's footage answer, with the lines (src/film-ask.ts). */
  ask: boolean;
  /** A film-wide rule to switch (src/film-wide.ts). Absent when nothing is switched. */
  rule?: { rule: WideRule; on: boolean };
  /** Which finish goes over the film (src/film-finish.ts), and the one it had. */
  finish?: { to: FinishName; was: FinishName };
  /** How much room the film leaves after each line (src/film-pace.ts). */
  room?: Room;
  /** A second more, or less, before a section (src/film-pace.ts). */
  space?: { section: string; by: 1 | -1 };
  /** Nothing the patterns know matched: the note or "didn't follow" at the bottom. A model may read it (src/film-route.ts). */
  unrouted?: boolean;
}

/**
 * Something the person means to leave as a note: it says so ("note: …",
 * "remember …", "don't forget …"), or it is a remark of three words or more.
 * Patterns, never a model.
 */
export function isNote(text: string): boolean {
  const t = text.trim();
  if (/^(note|notes|note to self|remember|reminder|pin|todo|to do|don[’']?t forget)\b/i.test(t)) return true;
  return t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length >= 3;
}

/** Said as a question: a question mark, or a question word first. */
export function isQuestion(text: string): boolean {
  const t = plain(text);
  return /\?\s*$/.test(t) || /^(what|where|when|who|whom|whose|why|how|which|did|does|do|is|are|was|were|can|could|has|have|had|will|would|should)\b/.test(t);
}

const quote = (s: string) => `“${s}”`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** Straight apostrophes, so a pattern reads "what's" however it was typed. */
const plain = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").trim();

/** Said about the whole film, which widens a scoped conversation (the canvas's `saysWholeFilm`). */
export function saysWholeFilm(t: string): boolean {
  return /(whole (?:film|video)|the (?:film|video(?! (?:of|from|where|with|that|about|in shot|on shot|clip)))\b|everything|all of it|every scene|everywhere|\bact (one|two|three|1|2|3)\b|\b(first|second|third) act\b)/.test(plain(t));
}

/** A scene's state in the four counts the canvas answers with (`sceneNeed`). */
export function sceneCounts(s: ComputedSection, busy: ReadonlySet<string>) {
  const key = (i: number) => `${s.id}:${i}`;
  return {
    out: s.blocks.filter((b, i) => busy.has(key(i)) && pictureNeed(b) === "empty").length,
    waiting: s.blocks.filter((b) => pictureNeed(b) === "waiting").length,
    empty: s.blocks.filter((b, i) => pictureNeed(b) === "empty" && !busy.has(key(i)) && whoFills(b) !== "you").length,
    record: s.blocks.filter((b) => b.sound.mode === "vo" && b.sound.status !== "rec").length,
    yours: s.blocks.filter((b) => pictureNeed(b) === "empty" && whoFills(b) === "you").length,
  };
}

/** Every line not yet in your voice, in film order, as "section:index". */
function unrecorded(film: ComputedFilm, sceneId: string | null): string[] {
  return film.sections
    .filter((s) => !sceneId || s.id === sceneId)
    .flatMap((s) => s.blocks.map((b, i) => ({ b, ref: `${s.id}:${i}` })))
    .filter((x) => x.b.sound.mode === "vo" && x.b.sound.status !== "rec")
    .map((x) => x.ref);
}

/** The answer to "what does this scene need?" — the canvas's sentence, plus the crew's own shots it leaves out. */
export function sceneNeedAnswer(s: ComputedSection, busy: ReadonlySet<string>): { says: string; offer: TalkOffer | null } {
  const n = sceneCounts(s, busy);
  const bits = [
    n.out ? `the crew is on ${plural(n.out, "shot", "shots")}` : "",
    n.waiting ? `${n.waiting} ${n.waiting === 1 ? "shot is" : "shots are"} back from the crew for you to look at` : "",
    n.empty ? `${n.empty} ${n.empty === 1 ? "shot is" : "shots are"} still a sketch` : "",
    n.record ? `${n.record} ${n.record === 1 ? "line needs" : "lines need"} your voice` : "",
    n.yours ? `${n.yours} ${n.yours === 1 ? "shot is" : "shots are"} yours to film` : "",
  ].filter(Boolean);
  const says = bits.length
    ? `${quote(s.title)}: ${bits.join(", ")}.`
    : `${quote(s.title)} has everything it needs. Watch it once through and it’s done.`;
  const offer: TalkOffer | null = n.waiting
    ? { kind: "look", scene: s.id, head: "Look through what came back.", yes: "Walk me through (Recommended)", no: "Later", diff: plural(n.waiting, "shot", "shots") }
    : n.empty
      ? { kind: "fill", scene: s.id, head: `Fill ${quote(s.title)}.`, yes: "Show me the plan (Recommended)", no: "Not now", diff: plural(n.empty, "shot", "shots") }
      : null;
  return { says, offer };
}

/** "How much is left to record?" — the canvas's sentence, worked out. */
export function voiceLeft(film: ComputedFilm): string {
  const { recordedS, totalS } = film.voice;
  const left = Math.max(0, totalS - recordedS);
  if (!totalS) return `The video is ${fmt(film.totalS)}, and none of it is in your voice: there are no lines of yours in it.`;
  if (left < 0.5) return `The video is ${fmt(film.totalS)}. Every line is in your voice.`;
  const bySection = film.sections
    .map((s) => ({ title: s.title, s: s.blocks.filter((b) => b.sound.mode === "vo" && b.sound.status !== "rec").reduce((a, b) => a + b.dur, 0) }))
    .sort((a, b) => b.s - a.s)[0];
  /* "About", so to the nearest fifty, as the canvas says it. */
  const words = (Math.round(film.voice.wordsToGo / 50) * 50).toLocaleString("en-US");
  return `The video is ${fmt(film.totalS)}. Your voice: ${fmt(recordedS)} recorded of ${fmt(totalS)} — about ${words} words to go. The biggest stretch is ${quote(bySection.title)}, ${fmt(bySection.s)} of drafts.`;
}

/** "Make it shorter" — where the film stands against the length it was planned at. */
export function lengthAnswer(film: ComputedFilm, targetS: number): string {
  const d = film.totalS - targetS;
  if (Math.abs(d) < 1) return `It’s ${fmt(film.totalS)} on the nose, so nothing has to go.`;
  if (d < 0) return `It’s ${fmt(film.totalS)}, ${fmt(-d)} under the ${fmt(targetS)} it’s planned at, so nothing has to go.`;
  return `It’s ${fmt(film.totalS)}, ${fmt(d)} over the ${fmt(targetS)} it’s planned at.`;
}

/**
 * What the conversation says to `text`, said while `scope` was open. A scene
 * that isn't in the film any more is no scope at all.
 */
export function answer(film: ComputedFilm, targetS: number, text: string, scope: string | null, busy: ReadonlySet<string>, ceilingUsd: number, wide: Wide = WIDE_DEFAULT, force?: "direction" | "note", gen?: GenRoom | null, stills?: (s: ComputedSection) => Still): TalkAnswer {
  const t = plain(text);
  const sc = scope ? film.sections.find((s) => s.id === scope) ?? null : null;
  const scoped = !!sc && !saysWholeFilm(t);
  const here = scoped ? sc : null;
  const none = { offer: null, go: null, pin: false, about: here?.id ?? null, ask: false };

  if (/^(please )?(fill|finish|do) (it|this|this scene|them|the rest|the empty shots|what'?s left|everything|the (?:whole )?(?:film|video))\b|^fill\b/.test(t)) {
    return { ...none, says: here ? `Here’s what the crew would do for ${quote(here.title)}.` : "Here’s the plan for the whole video.", go: { to: "fill", scene: here?.id ?? null } };
  }
  if (here && /(what('?s| is| does)?.*(need|left|missing|to do)|where (are|am) (we|i)|is (it|this) done)/.test(t)) {
    const a = sceneNeedAnswer(here, busy);
    return { ...none, says: a.says, offer: a.offer };
  }
  if (/record (the |my )?(whole |entire )?script|read (it|the script) (all )?(the way )?through|radio cut|voice first|record (it )?all|record every(thing| line)/.test(t)) {
    const left = unrecorded(film, null);
    return {
      ...none,
      says: left.length
        ? `Opening the booth. ${left.length === 1 ? "One line is" : `${left.length} lines are`} left, in video order.`
        : "Every line is already in your voice. The booth is open if you want to redo any of them.",
      go: { to: "booth", line: left[0] ?? null },
    };
  }
  if (force === "note") return { ...none, pin: true, says: here ? `Noted in ${quote(here.title)} — it’s pinned on the scene.` : "Noted — it’s pinned on the video." };
  /* The film's finish, before it is read as work for the crew: "make the whole film black and white" is one choice, not a shot at a time. */
  const fin = force ? null : finishAsk(text), had = wide.finish ?? FINISH_DEFAULT;
  /* "Cut it like this one", with a link or without: it is measured on a page of its own (src/film-rhythm.ts). */
  const like = force ? undefined : rhythmAsk(text);
  if (like !== undefined) return { ...none, about: null, says: like ? "Measure it here first. Then it says what it would change." : "Give me the video on this page, and I’ll measure how it is cut.", go: { to: "rhythm", url: like } };
  /* A name kept out: found first, and each place it is answered for on its own page (src/film-names.ts). */
  const who = force ? undefined : nameAsk(text);
  if (who !== undefined) return { ...none, about: null, says: who ? `Look for “${who}” here. Nothing is bleeped or covered until you say yes to it.` : "Give me the name on this page, and I’ll find every place it is.", go: { to: "names", name: who } };
  /* How much room is left after each line (src/film-pace.ts): one choice too. */
  const to = force ? null : roomAsk(text);
  if (to) return { ...none, about: null, says: to === (wide.room ?? "usual") ? `${ROOM_SAYS[to]}: it is that way already.` : `Done. ${ROOM_SAYS[to]}, across the video. It is under Rules, where you can change it back.`, ...(to === (wide.room ?? "usual") ? {} : { room: to }) };
  if (fin) return { ...none, about: null, says: finishSays(fin, fin === had && wide.house), ...(fin === had ? {} : { finish: { to: fin, was: had } }), ...(wide.house ? {} : { rule: { rule: "house" as const, on: true } }) };
  if (force === "direction" || (isDirection(t) && !spaceAsk(text, film, scope))) {
    /* A direction answers with a plan, not a note — and goes wider than the
       open scene when it names an act or the whole film (src/film-direction.ts). */
    const p = planDirection(film, text, scope, busy, ceilingUsd, wide, gen, stills);
    const about = scoped && p.where === quote(here!.title) ? here!.id : null;
    if (!p.steps.length) {
      /* Nothing to send the crew for — so what was said is kept as a note,
         rather than answered and lost. */
      return { ...none, says: `${planSays(p)} ${about ? "It’s pinned on the scene." : "It’s pinned on the video."}`, pin: true, about };
    }
    const offer: TalkOffer = { kind: "direction", scene: scope, head: planHead(p), yes: "Go (Recommended)", no: "Not now", diff: plural(p.steps.length, "step", "steps"), plan: p };
    return { ...none, says: planSays(p), offer, about };
  }
  /* Space in one named place, before the film's rule about pauses, which it would otherwise read as. */
  const sp = spaceAsk(text, film, scope);
  if (sp) return { ...none, about: null, space: { section: sp.section, by: sp.by }, says: sp.by > 0 ? `${quote(sp.title)} now starts a second later, and the picture before it holds.` : `${quote(sp.title)} has a second less before it, if it had been given one.` };
  /* A film-wide rule, asked for in so many words: switched, and said. It is
     about the whole film whichever scene is open. */
  const w = wideAsk(text);
  if (w) {
    const already = wide[w.rule] === w.on;
    return { ...none, about: null, says: wideSays(w.rule, w.on, already), ...(already ? {} : { rule: w }) };
  }
  if (/^(look through|walk me through)\b/.test(t)) {
    const waiting = film.sections.filter((s) => !here || s.id === here.id).some((s) => s.blocks.some((b) => pictureNeed(b) === "waiting"));
    return waiting
      ? { ...none, says: "One at a time, then.", go: { to: "look", scene: here?.id ?? null } }
      : { ...none, says: "Nothing is waiting for your eye right now." };
  }
  if (/how long|how much|words|voice ?over|left to record/.test(t)) {
    return { ...none, says: voiceLeft(film) };
  }
  if (/shorter|trim|too long|cut (it|act)|tighten|drags/.test(t)) {
    return { ...none, says: lengthAnswer(film, targetS) };
  }
  /* A question none of the above answers is asked of the film and the
     person's footage, and answered with the lines (src/film-ask.ts). */
  /* Shaped like a question but matched by nothing: the model may yet read it
     as something else ("how's the Disney bit coming along" asks what the
     scene needs); if it says question, or can't say, it is asked. */
  if (isQuestion(t)) return { ...none, ask: true, says: "", unrouted: true };
  /* WHAT ISN'T UNDERSTOOD IS SAID NOT TO BE. A remark — a few words or more,
     or something that says it is a note — is kept as one, as the canvas keeps
     it. A word or two that matched nothing ("greag") is not a note anyone
     meant to leave: it gets the truth, and the offer to keep it anyway. */
  if (!isNote(text)) {
    const offer: TalkOffer = { kind: "note", scene: here?.id ?? null, head: here ? `Keep it as a note on ${quote(here.title)}?` : "Keep it as a note on the video?", yes: "Keep it as a note", no: "Leave it", diff: "" };
    return { ...none, says: `I didn’t follow ${quote(text.trim())}. Say what to change, ask about the video, or keep it as a note.`, offer, unrouted: true };
  }
  return { ...none, pin: true, says: here ? `Noted in ${quote(here.title)} — it’s pinned on the scene.` : "Noted — it’s pinned on the video.", unrouted: true };
}

/**
 * The suggestions under the conversation, as the canvas offers them: about
 * the scene when one is open, about the film when none is. Only the ones this
 * answers: "Give it more energy — montage where it fits" waits for scenes to
 * be told another way, which isn't built, rather than being offered and
 * answered with a plan that leaves it out.
 */
export function suggestions(film: ComputedFilm, scope: string | null, busy: ReadonlySet<string>, wide: Wide = WIDE_DEFAULT): string[] {
  const sc = scope ? film.sections.find((s) => s.id === scope) ?? null : null;
  /* A direction is offered only where it has steps to take: a suggestion
     that answers "I couldn't turn that into steps" is a dead end. */
  const doable = (t: string) => planDirection(film, t, scope, busy, 0, wide).steps.length > 0;
  if (sc) {
    const n = sceneCounts(sc, busy);
    const real = "Use real footage here wherever it exists";
    return [n.waiting ? "Look through what came back" : n.empty ? "Fill this scene" : "", "What does this scene need?", doable(real) ? real : ""].filter(Boolean);
  }
  const doc = "Make act two feel like an old documentary, NASA footage wherever it exists";
  /* Nothing empty, nothing to fill: it led to a page with nothing on it. */
  const gaps = film.sections.some((s) => sceneCounts(s, busy).empty);
  /* All there, and enough of it for an editor to have something to say about. */
  const pictured = film.sections.reduce((n, s) => n + s.blocks.filter((b) => isReal(b.picture.kind)).length, 0);
  return [gaps ? "Fill the video" : pictured >= EDITOR_FROM ? EDITOR_SAY : "", doable(doc) ? doc : "", film.voice.totalS ? "How much is left to record?" : ""].filter(Boolean);
}

/** How many shots of something real a film has before going over it is offered. */
const EDITOR_FROM = 4;

/** "Cut it like this one https://…": the link, null where there is none, and undefined where it isn't that. "Like a documentary" is somebody's words for a look and not a video. */
export function rhythmAsk(text: string): string | null | undefined {
  const url = /https?:\/\/\S+/i.exec(text)?.[0].replace(/[)\].,]+$/, "") ?? null, t = text.replace(/https?:\/\/\S+/gi, " that video ").replace(/\s+/g, " ").trim();
  if (t.length > 120 || !/\b(?:cut|edit|pace)\b.{0,24}\b(?:like|as)\b.{0,16}\b(?:this one|that one|(?:this|that|another|a different) video)\b|\b(?:same|the) (?:pace|pacing|rhythm|cutting) (?:as|of|from)\b.{0,16}\bvideo\b/i.test(t)) return undefined;
  return url;
}

/**
 * "Bleep Janice everywhere", "keep her name out", "take the name Janice out of the film": the name,
 * null where none was said, undefined where it isn't that. "Bleep that" is a
 * word on a shot and not a name, so it takes "name" or "everywhere" to be one.
 */
export function nameAsk(text: string): string | null | undefined {
  const t = text.replace(/\s+/g, " ").trim().replace(/[.!]+$/, ""), who = "([\\p{L}][\\p{L}\\p{N}'’_. ,-]{1,60}?)";
  if (t.length > 120) return undefined;
  const all = "(?: (?:everywhere|every time|throughout|all the way through|(?:(?:in|from|out of|across) )?(?:the )?(?:whole )?(?:film|video)))", m =
    new RegExp(`^(?:please )?(?:bleep|censor|mute|blur|cover|hide)(?: out)?(?: up)? (?:the |his |her |their )?name(?: of)? ${who}${all}*$`, "iu").exec(t)
    ?? new RegExp(`^(?:please )?(?:keep|leave|take|get) (?:the )?name ${who} out${all}*$`, "iu").exec(t)
    ?? new RegExp(`^(?:please )?(?:bleep|censor)(?: out)? ${who}${all}+$`, "iu").exec(t);
  if (m) return /^(?:it|that|this|him|her|them|everything|the swearing|swearing)$/i.test(m[1]) ? undefined : m[1].replace(/[ ,]+$/, "");
  return /^(?:please )?(?:bleep|censor|mute|blur|cover|hide|keep|leave|take)(?: out)? (?:a|the|his|her|their|someone[’']s|somebody[’']s) names?(?: out)?(?:(?: (?:everywhere|every time|throughout))|(?: (?:of|from|in|across) (?:the )?(?:whole )?(?:film|video)))*$/i.test(t) ? null : undefined;
}

/** Where an answer opens: the Fill sheet, the walk-through or the booth, for the scene it was about. */
export function talkHref(projectId: string, go: TalkGo): string {
  const scene = (id: string | null) => (id ? `?scene=${encodeURIComponent(id)}` : "");
  if (go.to === "fill") return `/p/${projectId}/film/fill${scene(go.scene)}`;
  if (go.to === "rhythm") return `/p/${projectId}/film/rhythm${go.url ? `?url=${encodeURIComponent(go.url)}` : ""}`;
  if (go.to === "names") return `/p/${projectId}/film/names${go.name ? `?name=${encodeURIComponent(go.name)}` : ""}`;
  if (go.to === "look") return `/p/${projectId}/film/look${scene(go.scene)}`;
  return `/p/${projectId}/film/booth${go.line ? `?line=${encodeURIComponent(go.line)}` : ""}`;
}

/** Back to the film, with the conversation still about the scene it was about. */
export const talkBack = (projectId: string, scene: string | null): string =>
  `/p/${projectId}/film${scene ? `?scene=${encodeURIComponent(scene)}` : ""}#talk`;
