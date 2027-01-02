/**
 * A FILM FROM YOUR OWN SCRIPT — the first way to start a film that isn't the
 * sample (doc 22, "What is left", line 1).
 *
 * You paste the words you'll say; this lays them out as a film plan: acts,
 * scenes, and the two-column script of shots. By rule, with no model: the
 * script is the person's own words, and nothing here rewrites, summarises or
 * reorders them (invariant 10 — the user's own words win where they exist).
 * Every word pasted is a word of some shot's line, in the order it came, and
 * a test holds it to that.
 *
 * HOW IT IS LAID OUT.
 *
 *   - A SCENE is a heading and what is under it. With no headings, paragraphs
 *     are gathered into scenes of about a minute and a half, never splitting
 *     a paragraph, and a scene is named by its first few words.
 *   - AN ACT is a line that says so ("Act 2: The bill"), or a "#" heading
 *     when the script also has "##" headings under it. With neither, the film
 *     is one act, named after the film.
 *   - A SHOT is a few sentences that are said together: sentences are
 *     gathered up to about eighteen seconds, never across a paragraph.
 *   - A SHOT'S LENGTH is how long its words take to say at the plan's pace
 *     (WORDS_PER_S). A target the solver fits, never a place on a timeline
 *     (invariant 2); once the line is recorded, the take sets it.
 *   - THE PICTURE starts as a drawing still to be made — the canvas's shot
 *     ladder, "every shot starts as a sketch" — described only as being for
 *     its line, which is all that is known. Sketch reads the line when he
 *     draws it; what the shot shows can be said properly once a shot can be
 *     edited.
 *   - THE SCENE'S QUESTION is a question the scene itself asks, when it asks
 *     one. Otherwise it has none: nothing is invented to fill the field.
 *
 * PURE. src/film-store.ts keeps the plan it makes.
 */

import { countSaid } from "./film-count.ts";
import { videoKey } from "./video-about.ts";
import { againSecs } from "./film-again.ts";
import { filmAsks } from "./film-finish.ts";
import { withColdOpen } from "./film-cold-open.ts";
import { markSaid } from "./film-mark.ts";
import { placeOf, type Over } from "./film-over.ts";
import { fadeSaid } from "./film-fade.ts";
import { frameSaid, type Frame } from "./film-frame.ts";
import { layerSaid, type LayerCue } from "./film-layers.ts";
import { softSaid } from "./film-soft.ts";
import { toneSaid } from "./film-tone.ts";
import { BARE_CUE, cuesIn, MUSIC_WORDS, quietShot, withCue, type Cue, type CueLink } from "./film-cues.ts";
import { toldSaid, type Told } from "./film-told.ts";
import { MIN_BLOCK_S, ownLine, parseFilmPlan, WORDS_PER_S, type MusicHere, type FilmPlan, type PlanBlock, type PlanSection } from "./film-plan.ts";

/** The longest script taken in one go: about three hours of speech. */
export const SCRIPT_MAX = 200_000;
/** Paragraphs are gathered into a scene until it runs about this long. */
export const SCENE_S = 90;
/** Sentences are gathered into a shot until it runs about this long. */
export const SHOT_S = 18;

/** What a part added to a film is given before its first word and after its last. */
export const ROOM_IN_S = 4, ROOM_OUT_S = 5;

export class ScriptError extends Error {}

/**
 * A FACT STILL TO BE FOUND. A drafted script (src/film-draft.ts) writes
 * [check: what is needed] where its argument needs a figure, a date or
 * somebody's words, because the writer doesn't know them. One left in is a
 * line that would be recorded and rendered saying "check", so a script
 * with any cannot be laid out. A person's own script can use the same mark
 * for the same reason.
 */
const CHECK = /\[check:[^\]]*\]/gi;
/** The places a script still says [check: …], as written. */
export const uncheckedIn = (script: string): string[] => script.match(CHECK) ?? [];

const words = (t: string) => t.split(/\s+/).filter(Boolean);
const secsFor = (t: string) => Math.max(MIN_BLOCK_S, Math.round(words(t).length / WORDS_PER_S));

/** Titles and initials a full stop doesn't end a sentence after. */
const ABBR = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|etc|No|Fig|ca|c|e\.g|i\.e)|\b[A-Z])\.$/;

/** A paragraph's sentences, in order, every character of it kept. */
export function sentences(paragraph: string): string[] {
  const text = paragraph.replace(/\s+/g, " ").trim();
  if (!text) return [];
  const out: string[] = [];
  let from = 0;
  const end = /[.!?…]+["”’')\]]*\s+(?=["“‘'(\[]?[A-Z0-9])/g;
  for (let m = end.exec(text); m; m = end.exec(text)) {
    const upTo = m.index + m[0].length;
    const piece = text.slice(from, upTo).trim();
    if (ABBR.test(piece)) continue;
    out.push(piece);
    from = upTo;
  }
  const rest = text.slice(from).trim();
  if (rest) out.push(rest);
  return out;
}

type Line = { kind: "act" | "scene" | "para"; text: string; /** A quiet shot or a title with things of its own under it: a shot by itself, in the scene it is in. */ own?: true };

const HEADING = /^(#{1,6})\s+(.+?)\s*#*$/;
const ACT_LINE = /^act\s+(?:\d+|one|two|three|four|five|six|i{1,3}|iv|v)\b\s*[:.—–-]?\s*(.*)$/i;

/** The script as acts, scene names and paragraphs, in order. */
function read(text: string): Line[] {
  const paras = text
    .replace(/\r\n?/g, "\n")
    .split(/\n\s*\n/)
    .flatMap((p) => {
      /* A heading can sit straight on top of its paragraph, with no blank line. */
      const ls = p.split("\n").map((l) => l.trim()).filter(Boolean);
      const out: string[] = [];
      let run: string[] = [];
      for (const l of ls) {
        if (HEADING.test(l) || ACT_LINE.test(l)) {
          if (run.length) out.push(run.join(" "));
          run = [];
          out.push(l);
        } else run.push(l);
      }
      if (run.length) out.push(run.join(" "));
      return out;
    });
  const levels = new Set(paras.map((p) => HEADING.exec(p)?.[1].length).filter((n): n is number => !!n));
  const top = Math.min(...levels);
  /* "#" is an act only when there are deeper headings to be its scenes. */
  const twoLevels = levels.size > 1;
  return paras.map((p): Line => {
    const act = ACT_LINE.exec(p);
    if (act && words(p).length <= 12) return { kind: "act", text: act[1].trim() || p.trim() };
    const h = HEADING.exec(p);
    if (h) return { kind: twoLevels && h[1].length === top ? "act" : "scene", text: h[2].trim() };
    return { kind: "para", text: p };
  });
}

/** A scene with no heading is named by how it starts. */
function nameFrom(paragraph: string): string {
  const first = sentences(paragraph)[0] ?? paragraph;
  const ws = words(first);
  const short = ws.slice(0, 6).join(" ").replace(/[.,;:!?…—–-]+$/, "");
  return ws.length > 6 ? `${short}…` : short;
}

/** One paragraph as shots: its sentences, gathered up to about SHOT_S, in order. */
const shots = (paragraph: string): PlanBlock[] => shotsOf(sentences(paragraph));
export function shotsOf(said: string[]): PlanBlock[] {
  const out: string[] = [];
  let run = "";
  for (const s of said) {
    const next = run ? `${run} ${s}` : s;
    if (run && words(next).length / WORDS_PER_S > SHOT_S) {
      out.push(run);
      run = s;
    } else run = next;
  }
  if (run) out.push(run);
  return out.map((line) => {
    const ws = words(line);
    const start = ws.slice(0, 8).join(" ").replace(/[.,;:!?…—–-]+$/, "");
    return {
      dur: secsFor(line),
      picture: { kind: "sketch", what: `A drawing for “${start}${ws.length > 8 ? "…" : ""}”`, status: "have" },
      sound: { mode: "vo", text: line, status: "draft" },
    };
  });
}

/**
 * How a script is laid out over a film that is already there (src/film-swap.ts):
 * which shots a paragraph makes, where a scene with no heading over it
 * starts, and what it is called. Absent, it is laid out as if from nothing.
 */
export interface Guide {
  shots(paragraph: string): PlanBlock[];
  /** The words a cue goes with, which are one shot however long. */
  one(words: string, cue: Cue): PlanBlock;
  /** A shot a cue asks for with nothing said over it. */
  quiet(b: PlanBlock, cue: Cue): PlanBlock;
  /** Whether the paragraph just made into these shots starts a scene of its own. Null: the length decides. */
  starts(next: PlanBlock[], open: PlanBlock[]): boolean | null;
  title(blocks: PlanBlock[]): string | null;
  /** What the script says the music does on a shot just made. */
  music?(b: PlanBlock, m: MusicHere): void;
  /** And what it says is on the screen over it, and where it jumps in. */
  over?(b: PlanBlock, o: Over): void;
  /** And how it is told (src/film-told.ts). */
  told?(b: PlanBlock, t: Told): void;
}

export interface ScriptIn {
  title: string;
  /** What the film argues, in a sentence. The title stands in when it isn't given. */
  claim?: string;
  script: string;
  /** It is a part of a film there is more of. */
  more?: true;
}

/**
 * MORE OF THE FILM: a part pasted into one that is already under way, laid
 * out as a pasted script is and put after what is there. Nothing there
 * changes, not a line, a shot or its place, so every rule, take and scene
 * goes on meaning what it did. It goes in the last act, unless it brings
 * acts of its own.
 */
export function addToPlan(plan: FilmPlan, script: string, /** A number no section has had yet, where one the film no longer shows had a higher one than any it does (src/film-swap-store.ts). */ past = 0): FilmOf & { added: string[] } {
  const stand = "\u0000", { plan: more, links, music, over, told } = scriptToFilm({ title: stand, script, more: true }), own = more.acts[0] !== stand || more.acts.length > 1;
  const acts = own ? [...plan.acts, ...more.acts.map((a) => (a === stand ? plan.acts.at(-1)! : a))] : plan.acts, from = own ? plan.acts.length : plan.acts.length - 1;
  let n = Math.max(past, ...plan.sections.map((s) => Number(/^s(\d+)$/.exec(s.id)?.[1] ?? 0)));
  /*
   * A part arrives and leaves: a moment before anything is said and one after, for the picture to come up in and go. That is for plain writing, which
   * says nothing of what is seen. One that names its clips, its titles or its quiet is laid out as it says and has nothing put in it: in a film of clips
   * it was four seconds of nothing at the start of every section and five at the end (the owner, 29 Dec 2026).
   */
  const says = script.split(/\n/).some((l) => /^\s*\[(?!check:)/i.test(l)), first = says ? 0 : 1;
  const room = (dur: number, what: string): PlanBlock => ({ dur, picture: { kind: "sketch", what, status: "have" }, sound: { mode: "breathe", text: what, status: "" } });
  const sections = more.sections.map((s) => ({ ...s, id: `s${++n}`, act: from + s.act, blocks: says ? s.blocks : [room(ROOM_IN_S, "The picture comes up"), ...s.blocks, room(ROOM_OUT_S, "It holds, and goes")] }));
  const all = [...plan.sections, ...sections], total = all.reduce((k, s) => k + s.blocks.reduce((m, b) => m + b.dur, 0), 0);
  const moved = <T extends { section: string; i: number }>(l: T): T => ({ ...l, section: sections[more.sections.findIndex((s) => s.id === l.section)].id, i: l.i + first });
  return { plan: parseFilmPlan({ ...plan, acts, sections: all, targetS: Math.max(plan.targetS, Math.ceil(total / 60) * 60) }), added: sections.map((s) => s.id), /* Past the moment the part comes up in. */ links: links.map(moved), music: music.map(moved), over: over.map(moved), told: told.map(moved) };
}

/**
 * The plan for a pasted script, through the closed schema like any other.
 * Throws ScriptError, as a sentence the page can show, when there is nothing
 * to lay out.
 */
export const scriptToPlan = (input: ScriptIn, guide?: Guide): FilmPlan => scriptToFilm(input, guide).plan;

/** One shot of these words, whatever their length. */
export const oneShot = (words: string): PlanBlock => ({ ...shotsOf([words])[0], sound: { mode: "vo", text: words, status: "draft" } });

/** Half a second is all that is needed of a clip that is stopped. */
const FREEZE_S = 0.5;
/** The clip a freeze is of, stopped where it ends: the last one, where several were under one line. Null with none, or one that is a photo's page and has no time in it. */
export function frozenLink(l: CueLink | undefined): CueLink | null {
  if (!l) return null;
  const was = l.then?.at(-1) ?? l, end = was.look?.freeze ? was.atS : was.tillS;
  const from = end ?? was.atS ?? 0, { crop, who, terms } = was;
  return { url: was.url, atS: from, tillS: Math.round((from + FREEZE_S) * 100) / 100, ...(who ?? l.who ? { who: who ?? l.who } : {}), ...(terms ?? l.terms ? { terms: terms ?? l.terms } : {}), ...(crop ? { crop } : {}), look: { freeze: true } };
}

/** A paragraph that is a quiet shot or a title, and what is on it: one cue that makes a shot and at least one more that doesn't. */
const OWN_SHOT = /^\[(?:quiet|title)\b[^\]]*\]\s*\[(?!(?:quiet|title|then|clip)\b)/i;

/** What a section has had in it so far: its last clip, and what the music is to do on the next shot. */
interface Before { /** How the footage is framed, said straight under a heading: it is the next shot's. */ frame?: Frame; /** And what its music’s layers do, said there too. */ layers?: LayerCue[]; link?: CueLink; music?: Map<PlanBlock, MusicHere>; next?: MusicHere; over?: Map<PlanBlock, Over>; told?: Map<PlanBlock, Told>; /** The last clip that was heard, and what was said in it, for it to be run back. */ heard?: { link: CueLink; words: string } }
/** A paragraph as its shots: the words a cue is under are one, seen as it says; words with none are laid out as ever. Two cues under the same words share them out, a sentence at a time, and one left over is a shot with nothing said. */
function paraShots(text: string, guide: Guide | undefined, links: Map<PlanBlock, CueLink>, problems: string[], /** The last clip of the section so far, for a freeze to be of. */ before: Before = {}): PlanBlock[] {
  const read = cuesIn(text), out: PlanBlock[] = [];
  problems.push(...read.problems);
  const put = (b: PlanBlock, c: Cue): void => {
    for (const n of c.link?.then ?? []) if (n.look?.on && placeOf(b.sound.text, n.look.on) === null) problems.push(`“${n.look.on}” isn’t in the words above [then: ${n.what ?? n.who ?? "…"}].`);
    if (c.link) { links.set(b, c.link); before.link = c.link; } out.push(b); };
  /* A freeze is of the clip before it, from where that one ends. Settled before anything reads the cue, so what is asked for is a clip like any other. */
  for (const p of read.parts) for (const c of [...p.cues, ...p.quiet]) {
    if (!c.link) continue;
    if (c.link.look?.again && !c.link.url) {
      const was = before.heard;
      if (!was) { problems.push("[run it back] has nobody talking before it in its section: it needs a clip with own sound to go back over."); delete c.link; continue; }
      if (p.words && placeOf(was.words, p.words) === null) { problems.push(`“${p.words}” isn’t in what was just said, so it can’t be run back.`); delete c.link; continue; }
      const { linger: _l, stop: _s, bleep: _b, cutin: _c, again: _a, exact: _e, ...look } = was.link.look ?? {}, { then: _t, ...link } = was.link;
      p.words = p.words || was.words;
      c.what = p.words;
      c.link = { ...link, look: { ...look, again: true } };
      if (link.atS !== undefined && link.tillS !== undefined) c.secs = againSecs(was.words, p.words, link.tillS - link.atS);
      continue;
    }
    if (!c.link.url) {
      const got = frozenLink(before.link);
      if (!got) { problems.push("[freeze] has no clip before it in its section to stop."); delete c.link; continue; }
      c.link = { ...got, ...(c.link.then ? { then: c.link.then } : {}) };
    }
    before.link = c.link;
    if (c.own && p.words) before.heard = { link: c.link, words: unquoted(p.words.replace(/^(?:>\s*)+/, "")).trim() };
  }
  const still = (c: Cue): void => { const b = quietShot(c); put(guide ? guide.quiet(b, c) : b, c); };
  for (const { words: said, cues, quiet, music, over, told } of read.parts) {
    const from = out.length;
    settle(said, cues, quiet, Boolean(over?.voice));
    const mine = out.slice(from), first = mine[0];
    /* Straight under a heading there is no shot yet: it is the next one's. */
    if (first && before.next) { mark(first, before.next); delete before.next; }
    if (first && before.frame) { const f = before.frame; delete before.frame; before.over?.set(first, { ...before.over.get(first), frame: f }); guide?.over?.(first, { ...before.over?.get(first), frame: f }); if (over && !over.frame) over.frame = f; }
    if (first && before.layers) { const l = [...before.layers, ...(over?.layers ?? [])]; delete before.layers; if (over) over.layers = l; else { const o = { ...before.over?.get(first), layers: l }; before.over?.set(first, o); guide?.over?.(first, o); } }
    if (over?.layers && !first && over.layers.every((l) => !l.on)) { before.layers = [...(before.layers ?? []), ...over.layers]; delete over.layers; }
    if (over?.frame && !first && !over.frame.on) { before.frame = over.frame; delete over.frame; }
    if (over) {
      /* On the shot that says the words they are on; with none named, on the first. */
      const by = new Map<PlanBlock, Over>(), at = (on: string | undefined): PlanBlock | undefined => (on === undefined ? first : mine.find((b) => placeOf(b.sound.text, on) !== null));
      for (const w of over.words ?? []) { const b = at(w.on); if (b) by.set(b, { ...by.get(b), words: [...(by.get(b)?.words ?? []), w] }); else problems.push(`“${w.on}” isn’t in the words above [on screen: ${w.text}].`); }
      for (const w of over.closer ?? []) { const b = at(w); if (b) by.set(b, { ...by.get(b), closer: [...(by.get(b)?.closer ?? []), w] }); else problems.push(`“${w}” isn’t in the words above [closer: "${w}"].`); }
      for (const w of over.marks ?? []) { const b = at(w.on); if (b) by.set(b, { ...by.get(b), marks: [...(by.get(b)?.marks ?? []), w] }); else problems.push(`“${w.on}” isn’t in the words above ${markSaid(w)}.`); }
      if (over.them) { const w = over.them, b = at(w.on); if (b) by.set(b, { ...by.get(b), them: w }); else problems.push(`“${w.on}” isn’t in the words above [${w.as}: them].`); }
      if (over.note && first) by.set(first, { ...by.get(first), note: over.note });
      if (over.count) { const w = over.count, b = at(w.on); if (b) by.set(b, { ...by.get(b), count: w }); else problems.push(`“${w.on}” isn’t in the words above ${countSaid(w)}.`); }
      if (over.voice) {
        if (!first || !said) problems.push("[voice: …] has no words above it. Write what is said, then the voice under it.");
        else if (!ownLine(first)) problems.push("[voice: …] is under a clip that is heard. Take own sound off the clip, or take the voice out.");
        else if (cues.length > 1) problems.push("[voice: …] is under words with two clips of their own. Write the second as [then: …].");
        else by.set(first, { ...by.get(first), voice: over.voice });
      }
      if (over.sweep && first) by.set(first, { ...by.get(first), sweep: true });
      if (over.cross && first) by.set(first, { ...by.get(first), cross: over.cross, ...(over.into ? { into: over.into } : {}) });
      if (over.stutter && first) { if (first.sound.mode === "sync") problems.push("[stutter] is under a clip that is heard. It is for a quiet one: it would put their words out of step with their mouth."); else by.set(first, { ...by.get(first), stutter: true }); }
      if (over.tone) { const w = over.tone, b = at(w.on); if (b) { for (const x of w.on ? mine.slice(0, mine.indexOf(b)) : []) by.set(x, { ...by.get(x), tone: { as: "grey" } }); by.set(b, { ...by.get(b), tone: w }); if (w.as === "grey") for (const x of mine) by.set(x, { ...by.get(x), tone: w }); } else problems.push(`“${w.on}” isn’t in the words above ${toneSaid(w)}.`); }
      if (over.fade) { const w = over.fade, b = w.on ? at(w.on) : mine.at(-1); if (b) by.set(b, { ...by.get(b), fade: w }); else problems.push(w.on ? `“${w.on}” isn’t in the words above ${fadeSaid(w)}.` : `${fadeSaid(w)} has nothing above it to go.`); }
      if (over.soft) { const w = over.soft, b = w.on ? at(w.on) : w.way === "in" ? mine[0] : mine.at(-1); if (b) by.set(b, { ...by.get(b), soft: w }); else problems.push(w.on ? `“${w.on}” isn’t in the words above ${softSaid(w)}.` : `${softSaid(w)} has nothing above it to turn on.`); }
      if (over.frame) { const w = over.frame, b = at(w.on); if (b) by.set(b, { ...by.get(b), frame: w }); else problems.push(w.on ? `“${w.on}” isn’t in the words above ${frameSaid(w)}.` : `${frameSaid(w)} has nothing above it to start at.`); }
      for (const w of over.layers ?? []) { const b = at(w.on); if (b) by.set(b, { ...by.get(b), layers: [...(by.get(b)?.layers ?? []), w] }); else problems.push(w.on ? `“${w.on}” isn’t in the words above ${layerSaid(w)}.` : `${layerSaid(w)} has nothing above it to start at.`); }
      if (over.land) { const b = mine.filter((x) => x.sound.text.trim()).at(-1); if (b) by.set(b, { ...by.get(b), land: true }); else problems.push("[let it land] has no words above it. Put it straight under the line it is for."); }
      if (over.keep && first) by.set(first, { ...by.get(first), keep: true });
      if (over.colour && first) by.set(first, { ...by.get(first), colour: true });
      for (const [b, o] of by) { before.over?.set(b, o); guide?.over?.(b, o); }
    }
    if (told) {
      /* Words that move are the narrator's: whoever talks in a clip is watched. */
      if (!first) problems.push(`${toldSaid(told)} has no shot above it. Put it straight under the words it is for.`);
      else if (told.device === "kinetic" && !ownLine(first)) problems.push("[words that move] is for a line you say yourself. It has none of yours above it.");
      else { before.told?.set(first, told); guide?.told?.(first, told); }
    }
    if (!music) continue;
    if (!first) before.next = music;
    else for (const b of music === "hold" || music === "film" ? [first] : mine) mark(b, music);
  }
  return out;
  function mark(b: PlanBlock, m: MusicHere): void { before.music?.set(b, m); guide?.music?.(b, m); }
  function settle(said: string, cues: Cue[], quiet: Cue[], /** Said in one go, in a video: one shot however long it is, and its marks are not part of it. */ whole = false): void {
    /* A quotation marked as one is still the words. */
    const line = whole ? unquoted(said.replace(/^(?:>\s*)+/, "").trim()) : said.replace(/^(?:>\s*)+/, "").trim();
    if (!line) { [...cues, ...quiet].forEach(still); return; }
    if (!cues.length) out.push(...(whole ? [oneShot(line)] : guide ? guide.shots(line) : shots(line)));
    else {
      /* What somebody says in a clip is that clip's, whole: a clip after it is a shot of its own. */
      const all = cues[0].own ? [line] : sentences(line), n = Math.min(cues.length, all.length);
      for (let k = 0; k < n; k++) {
        const these = all.slice(Math.round((k * all.length) / n), Math.round(((k + 1) * all.length) / n)).join(" "), c = cues[k];
        /* Somebody's own words are shown as a quotation wherever they are, so the marks round them would be there twice. */
        const part = c.own ? unquoted(these) : these;
        put(guide ? guide.one(part, c) : withCue(oneShot(part), c), c);
      }
      cues.slice(n).forEach(still);
    }
    quiet.forEach(still);
  }
}

export interface FilmOf { plan: FilmPlan; /** The clips the script itself links to, by the shot each is on. */ links: Array<{ section: string; i: number; link: CueLink }>; /** And what it says the music does. */ music: Array<{ section: string; i: number; music: MusicHere }>; /** And what is on the screen over a shot (src/film-over.ts). */ over: Array<{ section: string; i: number; over: Over }>; /** And how a shot is told, where it is any way but held (src/film-told.ts). */ told: Array<{ section: string; i: number; told: Told }> }
/** The marks around somebody's own words taken off, and not the one that ends a quote inside them: "McLuhan: “Television is an x-ray.”" is said with both of its own. */
export function unquoted(t: string): string {
  const s = t.replace(/^["“”']+|["“”']+$/g, ""), end = /["“”']+$/.exec(t)?.[0].length ?? 0, count = (c: string): number => s.split(c).length;
  return end > 1 && count("“") > count("”") ? `${s}”` : s;
}

/** The plan for a pasted script, with the clips it names (src/film-cues.ts). */
export function scriptToFilm(input: ScriptIn, guide?: Guide): FilmOf {
  const title = input.title.trim();
  if (!title) throw new ScriptError("Give the video a name.");
  if (input.script.length > SCRIPT_MAX) throw new ScriptError("That’s longer than one video takes — about three hours of speech. Paste a shorter script.");
  const whole = filmAsks(input.script);
  if ("problem" in whole) throw new ScriptError(whole.problem);
  input = { ...input, script: whole.script };
  /* Its cold open is written out first, and read like the rest of it (src/film-cold-open.ts). */
  const opened = withColdOpen(input.script, title);
  if ("problem" in opened) throw new ScriptError(opened.problem);
  input = { ...input, script: opened.script };
  const open0 = uncheckedIn(input.script);
  if (open0.length) {
    throw new ScriptError(
      open0.length === 1
        ? `One place still says ${open0[0]}. Fill it in or take it out, then lay it out.`
        : `${open0.length} places still say [check: …], starting with ${open0[0]}. Fill each in or take it out, then lay it out.`,
    );
  }
  /* A cue with a blank line over it is still under the words above it. */
  const lines = read(input.script).reduce<Line[]>((out, l) => {
    const before = out.at(-1);
    /* Unless it is a shot of its own with something under it: a stutter written under a quiet street is the street's, and not the line's above it. */
    if (l.kind === "para" && before?.kind === "para" && OWN_SHOT.test(l.text)) out.push({ ...l, own: true });
    else if (l.kind === "para" && before?.kind === "para" && BARE_CUE.test(l.text)) before.text += ` ${l.text}`;
    else out.push({ ...l });
    return out;
  }, []);
  if (!lines.some((l) => l.kind === "para")) throw new ScriptError("There’s nothing to lay out yet. Paste the words you’ll say.");

  const acts: string[] = [], links = new Map<PlanBlock, CueLink>(), problems: string[] = [];
  const sections: PlanSection[] = [];
  const headed = lines.some((l) => l.kind === "scene");
  let open: { title: string | null; act: number; blocks: PlanBlock[] } | null = null;
  const close = () => {
    if (open && open.blocks.length) {
      /* One of the narrator's: what somebody in a clip asks is theirs. */
      const asked = open.blocks.flatMap((b) => (b.sound.mode === "vo" ? sentences(b.sound.text) : [])).find((s) => /\?["”’')\]]*$/.test(s));
      sections.push({
        id: `s${sections.length + 1}`,
        act: open.act,
        title: open.title ?? guide?.title(open.blocks) ?? nameFrom(open.blocks[0].sound.text),
        question: asked ? { kind: "raises", text: asked } : { kind: "answers", text: "" },
        blocks: open.blocks,
      });
    }
    open = null;
  };
  const act = () => {
    if (!acts.length) acts.push(title);
    return acts.length - 1;
  };
  const music = new Map<PlanBlock, MusicHere>(), over = new Map<PlanBlock, Over>(), told = new Map<PlanBlock, Told>();
  let before: Before = { music, over, told };
  const nothing = (): void => { if (before.next) problems.push(`[${MUSIC_WORDS[before.next as "hold"]}] has nothing after it.`); };
  for (const l of lines) {
    if (l.kind !== "para") { nothing(); before = { music, over, told }; }
    if (l.kind === "act") {
      close();
      /* Words before the first act line are an act of their own, named after the film. */
      acts.push(l.text);
    } else if (l.kind === "scene") {
      close();
      open = { title: l.text, act: act(), blocks: [] };
    } else {
      const made = paraShots(l.text, guide, links, problems, before);
      if (!made.length) continue;
      const starts = open && !headed && !l.own ? guide?.starts(made, open.blocks) ?? null : null;
      if (starts) close();
      /* Without headings a scene closes once it has run about SCENE_S; with
         them, only a heading closes it. */
      if (open && !headed && !l.own && starts === null && open.blocks.reduce((n, b) => n + b.dur, 0) >= SCENE_S) close();
      if (!open) open = { title: null, act: act(), blocks: [] };
      open.blocks.push(...made);
    }
  }
  nothing();
  close();
  /* One that carries on needs the video to have been on already, in this script or, in a part put on the end of a film, in what is there (src/film-carry.ts). */
  const been = new Set<string>();
  for (const l of links.values()) {
    if (l.look?.carry && !input.more && !been.has(videoKey(l.url))) problems.push(`${l.url} carries on, and nothing before it uses that clip. Give this one the time it starts at, like 2:14.`);
    for (const x of [l, ...(l.then ?? [])]) been.add(videoKey(x.url));
  }
  if (problems.length) throw new ScriptError(problems.length === 1 ? problems[0] : `${problems.length} cues can’t be read. The first: ${problems[0]}`);
  if (!sections.length) throw new ScriptError("There’s nothing to lay out yet. Paste the words you’ll say.");

  const total = sections.reduce((n, s) => n + s.blocks.reduce((m, b) => m + b.dur, 0), 0);
  /* An act line with nothing under it would be an act with no scenes; the
     plan keeps only acts that have one, in order. */
  const used = [...new Set(sections.map((s) => s.act))].sort((a, b) => a - b);
  const at = sections.flatMap((s) => s.blocks.flatMap((b, i) => (links.has(b) ? [{ section: s.id, i, link: links.get(b)! }] : [])));
  const sounds = sections.flatMap((s) => s.blocks.flatMap((b, i) => (music.has(b) ? [{ section: s.id, i, music: music.get(b)! }] : [])));
  const overs = sections.flatMap((s) => s.blocks.flatMap((b, i) => (over.has(b) ? [{ section: s.id, i, over: over.get(b)! }] : [])));
  const tolds = sections.flatMap((s) => s.blocks.flatMap((b, i) => (told.has(b) ? [{ section: s.id, i, told: told.get(b)! }] : [])));
  return { links: at, music: sounds, over: overs, told: tolds, plan: parseFilmPlan({
    claim: input.claim?.trim() || title,
    /* What was asked for is the script as written: its own length, to the minute above. */
    targetS: Math.max(60, Math.ceil(total / 60) * 60),
    acts: used.map((i) => acts[i]),
    sections: sections.map((s) => ({ ...s, act: used.indexOf(s.act) })),
  }) };
}
