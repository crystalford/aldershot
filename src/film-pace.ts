/**
 * ROOM TO BREATHE, AND CUTS THAT FOLLOW THE WORDS (decision 100).
 *
 * The owner, 26 Dec 2026, on the first film cut from real clips: "the pacing
 * needs to be a bit better … it sorta cuts from the first clip goes to silent
 * on the title card then immediately into a 3 second clip then a bunch of
 * clips". Every shot had been given exactly as long as its words take, one
 * against the next, and the clips under a line were cut into equal lengths
 * whatever was being said.
 *
 * TWO THINGS, BOTH WORKED OUT FROM THE FILM AS IT STANDS and never stored
 * (invariant 1), and switched off together by the film-wide rule "pace":
 *
 *   a breath   after a line, after somebody's own words, and at a section's
 *              end, the picture stays a moment with nobody talking. How long
 *              follows what is on either side of it (`breathAfter`). A line
 *              already recorded has room after its last word (src/film-takes.ts,
 *              fitSecs), so it is given less;
 *   a phrase   where a line runs through several clips, each comes in where
 *              one of its phrases starts (`phraseStarts`), so the lengths
 *              follow the sentence and are not the same.
 *
 * And SPACE SOMEBODY ASKED FOR ("more space before the car wash"): a rule on
 * a section, which holds the end of the one before it that much longer.
 */
import type { ComputedBlock, ComputedFilm, SectionRule } from "./film-plan.ts";
import { quoteWords } from "./clip-words.ts";
import { placeOf } from "./film-over.ts";

export const BREATH = {
  /** A line that ends a sentence, and one that runs on into the next. */
  line: 0.4, runOn: 0.1,
  /** Before somebody else starts talking. */
  before: 0.1,
  /** After somebody's own words, before a voice, which starts while they are still on screen (src/film-joins.ts, HANDOFF); before another clip or a card. */
  after: 0.25, afterQuiet: 0.3,
  /** Before a line cut in to answer somebody, and after it: it lands on the last word, and so does whoever goes on. */
  cutIn: 0.05, cutBack: 0.1,
  /** The end of a section. */
  section: 0.5,
  /** What is kept of these after a line that is recorded, which has room of its own. */
  recorded: 0.25,
} as const;

/** HOW MUCH ROOM a film leaves after what is said (decision 146): all of the above, times this. */
export const ROOMS = ["tight", "usual", "loose"] as const;
export type Room = (typeof ROOMS)[number];
export const ROOM_OF: Record<Room, number> = { tight: 0.35, usual: 1, loose: 2 };
export const ROOM_SAYS: Record<Room, string> = { tight: "Less room after each line", usual: "The usual room after each line", loose: "More room after each line" };
export const isRoom = (v: unknown): v is Room => (ROOMS as readonly unknown[]).includes(v);
/** Asked for in words: "less room after each line". Null when it isn't. */
export function roomAsk(text: string): Room | null {
  const m = /\b(less|no|tighter|more|usual|normal|the usual)\b.{0,6}\b(?:room|space|gaps?|air|quiet)\b.{0,4}\b(?:after|between)\b.{0,8}\b(?:lines?|sentences?)\b/i.exec(text);
  return !m || text.length > 90 ? null : /less|no\b|tighter/i.test(m[1]) ? "tight" : /more/i.test(m[1]) ? "loose" : "usual";
}

/** How long there is nothing at all before a line everything stops dead for (src/film-music.ts, stopsDead). */
export const DEAD_S = 0.9;
/**
 * LET IT LAND (decision 206): one line with nothing under it. Everything stops
 * before it, as it does for "stops dead"; it is said into the quiet; and the
 * picture stays this long after its last word, with nothing cut to and no
 * music, until the next shot starts.
 */
export const LAND_S = 2.4;
/** Everything stops dead before it: said so, or a line that is left to land. */
const quietly = (b: ComputedBlock | undefined): boolean => b?.own?.music === "out" || Boolean(b?.own?.over?.land);
/** How long the picture takes to run back to where somebody is heard again from. */
export const BACK_S = 0.5;
const r2 = (n: number): number => Math.round(n * 100) / 100;
/* Somebody is heard: a voice, or a clip in its own words. Words on the picture are read, and need no breath. */
const HEARD = new Set(["vo", "sync"]);
const said = (b: ComputedBlock): boolean => HEARD.has(b.sound.mode) && (b.sound.mode === "sync" || Boolean(b.sound.text.trim()));
const ownWords = (b: ComputedBlock): boolean => b.sound.mode === "sync";
/** A line that doesn't finish its sentence: it ends on a comma, a dash, or nothing. */
const runsOn = (text: string): boolean => !/[.!?…]["”’')\]]*$/.test(text.trim());

/** How long the picture stays after the last word of a shot, given what comes after it in its section (null at the section's end). `toTheWord`: the shot ends on that word, with no room of its own after it. */
export function breathAfter(b: ComputedBlock, next: ComputedBlock | null, toTheWord = false, /** Which of the two is a line cut in (decision 116). */ cut: { this?: boolean; next?: boolean; /** The next runs what is heard here back, and this is how long it stays after its last word (decisions 122, 123). */ again?: boolean; linger?: number } = {}): number {
  if (!said(b)) return 0;
  if (b.own?.over?.land) return r2(LAND_S + (cut.again ? BACK_S : 0) + (next ? 0 : BREATH.section));
  if (ownWords(b) && (cut.linger || cut.again)) return r2((cut.linger ?? BREATH.afterQuiet) + (cut.again ? BACK_S : 0) + (next ? 0 : BREATH.section));
  /* A line of the narrator's whose picture stays after it (decision 147). */
  if (cut.linger) return r2(cut.linger + (next ? 0 : BREATH.section));
  if (cut.this) return r2(BREATH.cutBack + (next ? 0 : BREATH.section));
  if (cut.next && next) return BREATH.cutIn;
  if (ownWords(b)) return r2((next && said(next) && !ownWords(next) ? BREATH.after : BREATH.afterQuiet) + (next ? 0 : BREATH.section));
  const full = (runsOn(b.sound.text) && next ? BREATH.runOn : BREATH.line) + (next && ownWords(next) ? BREATH.before : 0) + (next ? 0 : BREATH.section);
  return r2(b.sound.status === "rec" && !toTheWord ? full * BREATH.recorded : full);
}

/** Colour that comes in on one of the last words of a line, or a picture that goes to black on one, isn't done when the line is over: the picture stays until it is. So does the last shot there is, which is where most of them are. */
const COLOUR_S = 1.6;
const colouring = (b: ComputedBlock): boolean => { const on = b.own?.over?.tone?.on ?? b.own?.over?.fade?.on ?? (b.own?.over?.soft?.way === "out" ? b.own.over.soft.on : undefined), at = on ? placeOf(b.sound.text, on) : null; return at !== null && at >= quoteWords(b.sound.text).length - 4; };

/** Before one of those the picture stays a little longer than a breath: long enough to notice there is nothing. */
const dead = (next: ComputedBlock | undefined, b: ComputedBlock, own: number): number => Math.max(own, quietly(next) && said(b) ? DEAD_S : 0, colouring(b) ? COLOUR_S : 0);

/** How long a shot is on screen: its own length and its breath. */
export const onScreenS = (b: Pick<ComputedBlock, "dur" | "breath">): number => r2(b.dur + (b.breath ?? 0));

/** How long a clip is heard for, told to a part of a second, and which video it is from. */
export interface Exact { s: number; from: string; /** It is a line cut in: on for its words, however much of the video was given to find them in (decision 116). */ line?: true }
/**
 * The clips heard for exactly so long, by shot ("section:i"). A shot is whole
 * seconds, so a stretch of 4.6 was given 5, and then its breath: up to a
 * second and a third of nobody talking after every one of them, which the
 * owner heard as "a problem with pacing, timing, flow from narration to phil
 * talking" (27 Dec). A shot somebody gave a length of its own keeps it.
 *
 * And a clip nobody talks over, whose part ends on a tenth of a second: an
 * edge pulled to where it looks right (src/film-edge.ts) stays there.
 */
export function exactIn(film: ComputedFilm, heardFor: (section: string, i: number) => Exact | null): Map<string, Exact> {
  const out = new Map<string, Exact>();
  for (const s of film.sections) s.blocks.forEach((b, i) => {
    const e = b.sound.mode === "sync" || b.sound.mode === "breathe" || b.sound.mode === "silence" ? heardFor(s.id, i) : null;
    if (e && b.dur >= e.s - 0.06 && (e.line || b.dur - e.s < 1)) out.set(`${s.id}:${i}`, e);
  });
  return out;
}

/** The most space a person can ask for before a section, in seconds. */
export const SPACE_MOST_S = 6;
/** How much space each section was asked to have before it: the newest rule on each. */
export function spaces(rules: readonly SectionRule[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rules) if (r.on && r.kind === "space" && Number.isFinite(r.secs)) out.set(r.section, Math.max(0, Math.min(SPACE_MOST_S, r.secs as number)));
  return out;
}

/**
 * The film with its breaths in: each shot keeps the length it was given (what
 * its page shows, and what a person sets), its breath comes after it, and
 * everything is timed again end to end, so a shot ends its length and its
 * breath after it starts. A section told as one
 * scene is timed by its scene and is left alone, but for space asked for.
 */
export function breathe(film: ComputedFilm, o: { on: boolean; /** How much of the usual room (ROOM_OF). */ room?: number; scenes?: ReadonlySet<string>; rules?: readonly SectionRule[]; /** Clips heard for exactly so long, by shot (`exactIn`). */ exact?: ReadonlyMap<string, Exact>; /** The shots that are a line cut in, by shot. */ cutIns?: ReadonlySet<string>; /** The shots that run the one before them back, and how long others stay on somebody. */ agains?: ReadonlySet<string>; lingers?: ReadonlyMap<string, number>; /** Recorded lines, by shot, and how long each is read for (src/film-takes.ts, `readsIn`). */ reads?: ReadonlyMap<string, number>; /** Shots whose clips each say how long they are on, and how long that comes to (decision 286): on for that and nothing more, whatever room the video leaves. */ lists?: ReadonlyMap<string, number> }): ComputedFilm {
  const asked = spaces(o.rules ?? []);
  if (!o.on && !asked.size && !o.lists?.size) return film;
  /* Somebody held on, run back or answered is timed to the words there, and not by how much room the film leaves. */
  const roomy = (here: string, next: string, land = false) => (n: number): number => (land || o.room === undefined || o.room === 1 || o.lingers?.has(here) || o.agains?.has(next) || o.cutIns?.has(here) || o.cutIns?.has(next) ? n : r2(n * o.room));
  let at = 0;
  const sections = film.sections.map((s, k) => {
    const startS = at, last = s.blocks.length - 1, after = film.sections[k + 1];
    const extra = after ? asked.get(after.id) ?? 0 : 0, scene = o.scenes?.has(s.id) ?? false;
    const blocks = s.blocks.map((b, i) => {
      const read = o.on && !scene && b.sound.mode === "vo" ? o.reads?.get(`${s.id}:${i}`) : undefined;
      const own = o.on && !scene && !(k === film.sections.length - 1 && i === last && !b.own?.over?.land && !colouring(b)) ? dead(s.blocks[i + 1], b, roomy(`${s.id}:${i}`, `${s.id}:${i + 1}`, Boolean(b.own?.over?.land))(breathAfter(b, s.blocks[i + 1] ?? null, read !== undefined, { this: o.cutIns?.has(`${s.id}:${i}`), next: o.cutIns?.has(`${s.id}:${i + 1}`), again: o.agains?.has(`${s.id}:${i + 1}`), linger: o.lingers?.get(`${s.id}:${i}`) }))) : o.on && !scene && o.lingers?.has(`${s.id}:${i}`) ? o.lingers.get(`${s.id}:${i}`)! : read !== undefined ? BREATH.section : 0;
      /* A clip that stops exactly where the script says is on for that long and not the whole second it was rounded up to; and one cut straight to another piece of the same video has nothing between them. */
      const told = o.on && !scene ? o.exact?.get(`${s.id}:${i}`) : undefined, then = o.exact?.get(`${s.id}:${i + 1}`);
      /* A recorded line is on from its first word to its last, whatever the shot was planned as (decision 103). */
      const over = told ? r2(told.s - b.dur) : read !== undefined ? r2(read - b.dur) : 0, rest = told && then && then.from === told.from && !o.agains?.has(`${s.id}:${i + 1}`) && !o.lingers?.has(`${s.id}:${i}`) && !quietly(s.blocks[i + 1]) && !b.own?.over?.land ? 0 : own;
      /* A scene's last picture isn't stretched: its clock is its own. The space goes nowhere rather than out of step. */
      const list = scene ? undefined : o.lists?.get(`${s.id}:${i}`);
      const breath = r2((list === undefined ? over + rest : list - b.dur) + (i === last && !scene ? extra : 0));
      const c = { ...b, startS: r2(at), endS: r2(at + b.dur + breath), ...(breath ? { breath } : {}), ...(read !== undefined ? { readS: read } : {}) };
      at = r2(at + b.dur + breath);
      return c;
    });
    return { ...s, blocks, startS: r2(startS), endS: at, durS: r2(at - startS) };
  });
  const target = film.totalS - film.overS;
  return {
    ...film,
    sections,
    totalS: at,
    overS: r2(at - target),
    acts: film.acts.map((a, i) => {
      const mine = sections.filter((s) => s.act === i);
      return { ...a, startS: mine[0]?.startS ?? 0, endS: mine.at(-1)?.endS ?? 0 };
    }),
  };
}

/** The least a clip is on screen when a line is cut by its phrases. */
export const PHRASE_LEAST_S = 1.6;
const TURN = /^(but|and|so|because|while|who|which|that|when|where|until|unless|then|or|if|as|for|with|from)$/i;

/**
 * When each of `n` clips under a line comes in, in seconds from the line's
 * start: where a phrase starts, as near to even as the sentence allows. After
 * a full stop, a comma or a dash first; before a word that turns the sentence
 * next; between any two words only when there is nothing better. The words
 * are given time by their length, as they are lit in the player, or by where
 * they are in the recording once that is known (`sayAt`). Null when
 * there isn't room for every clip to be seen, or fewer words than clips.
 */
export function phraseStarts(text: string, sayS: number, n: number, sayAt: ((share: number) => number) | null = null): number[] | null {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (n < 2 || words.length < n || sayS < n * PHRASE_LEAST_S) return null;
  const letters = words.map((w) => w.length + 1), all = letters.reduce((a, b) => a + b, 0);
  let run = 0;
  /* Every place a clip could come in: how far in, and how much worse than a real pause it is, in seconds. */
  const spots = words.flatMap((w, i) => {
    if (i === 0) { run += letters[0]; return []; }
    const t = sayAt ? sayAt(run / all) : (run / all) * sayS, before = words[i - 1];
    run += letters[i];
    return [{ t, cost: /[.!?…;:—–,]["”’')\]]*$/.test(before) || before === "—" ? 0 : TURN.test(w) && !TURN.test(before) ? 0.8 : 2.5 }];
  });
  const each = sayS / n;
  /* The best place for the k-th cut given where the one before it is: tried whole, a line is short. */
  let best = spots.map((s, i) => ({ i, cost: s.t >= PHRASE_LEAST_S ? Math.abs(s.t - each) + s.cost : Infinity, path: [i] }));
  for (let k = 2; k < n; k++) {
    best = spots.map((s, i) => {
      let top = { i, cost: Infinity, path: [] as number[] };
      for (const b of best) if (b.i < i && s.t - spots[b.i].t >= PHRASE_LEAST_S && b.cost < top.cost) top = { i, cost: b.cost, path: [...b.path, i] };
      return { ...top, cost: top.cost + Math.abs(s.t - each * k) + s.cost };
    });
  }
  let end: { cost: number; path: number[] } | null = null;
  for (const b of best) if (Number.isFinite(b.cost) && sayS - spots[b.i].t >= PHRASE_LEAST_S && (!end || b.cost < end.cost)) end = b;
  return end ? [0, ...end.path.map((i) => r2(spots[i].t))] : null;
}

/** The least a clip is on when somebody chose the word it is cut to on. */
export const WORD_LEAST_S = 0.4;
/**
 * The cuts under a line with the ones somebody put on a word moved to it
 * (decision 147). `on` is when each clip's word is said, null for one that is
 * cut where a phrase starts. Those are left where they were unless a word is
 * in their way, and then share the room there is. A word out of order, or too
 * near the one before, has no cut: the clip comes in as if nobody had said.
 */
export function cutsOnWords(starts: number[] | null, on: ReadonlyArray<number | null>, whole: number): number[] | null {
  const n = on.length, held = new Map<number, number>([[0, 0], [n, whole]]);
  let last = 0, k0 = 0;
  for (let k = 1; k < n; k++) {
    const t = on[k];
    if (t === null || t < last + WORD_LEAST_S * (k - k0) || t > whole - WORD_LEAST_S * (n - k)) continue;
    held.set(k, t); last = t; k0 = k;
  }
  if (held.size < 3) return starts;
  const was = starts && starts.length === n ? starts : Array.from({ length: n }, (_, k) => (k * whole) / n), out = [0];
  for (let k = 1; k < n; k++) {
    if (held.has(k)) { out.push(r2(held.get(k)!)); continue; }
    let e = k + 1;
    while (!held.has(e)) e++;
    const to = held.get(e)!, rest = e - k, least = Math.min(WORD_LEAST_S, (to - out[k - 1]) / (rest + 1));
    out.push(was[k] >= out[k - 1] + least && was[k] <= to - least * rest ? was[k] : r2(out[k - 1] + (to - out[k - 1]) / (rest + 1)));
  }
  return out;
}

/**
 * SPACE ASKED FOR IN THE CONVERSATION: "more space before the car wash",
 * "leave a longer pause after the opening", "less air before the ending".
 * Read with patterns, never by a model. It names a section by its title, or
 * is about the one that is open. Null when it isn't an ask, or names a place
 * no space can go (before the first section, after the last).
 */
export function spaceAsk(text: string, film: Pick<ComputedFilm, "sections">, open: string | null): { section: string; title: string; by: 1 | -1 } | null {
  const plain = (t: string): string => t.toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, " ").replace(/\s+/g, " ").trim();
  const t = plain(text);
  if (/\?\s*$/.test(text)) return null;
  const m = /\b(more|longer|extra|bigger|less|shorter|smaller)\b.{0,16}\b(space|room|air|pause|gap|silence|breath|breather|breathing room)\b.{0,16}\b(before|after)\b (.+)$/.exec(t) ?? /\b(add|put|leave)\b.{0,10}\b(space|room|air|pause|gap|silence|breath|breather)\b.{0,16}\b(before|after)\b (.+)$/.exec(t);
  if (!m) return null;
  const list = film.sections, said = m[4].replace(/^(the|this|that) /, "").replace(/ (section|scene|part|bit)$/, "");
  const name = (s: { title: string }): string => plain(s.title).replace(/^(the|a|an) /, "");
  const at = /^(it|section|scene|part|bit)$/.test(said) ? list.findIndex((s) => s.id === open) : list.findIndex((s) => name(s) && (name(s) === said || said.startsWith(`${name(s)} `) || (said.length >= 4 && ` ${name(s)} `.includes(` ${said} `))));
  if (at < 0) return null;
  const to = m[3] === "after" ? at + 1 : at;
  if (to < 1 || to >= list.length) return null;
  return { section: list[to].id, title: list[to].title, by: /^(less|shorter|smaller)$/.test(m[1]) ? -1 : 1 };
}
