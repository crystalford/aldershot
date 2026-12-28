/**
 * A NEW SCRIPT IN A FILM THAT IS ALREADY THERE.
 *
 * In the person's terms: the script changes while the film is being made,
 * and what was already found, made and recorded for it shouldn't have to be
 * done again. Paste the new one; every line that is still in it keeps what
 * it has, wherever in the film it now is; a line that is worded differently
 * keeps its picture and is read again; a line that is gone is set aside with
 * everything it had. Nothing is deleted, and the script before can be put
 * back (src/film-swap-store.ts).
 *
 * By rule, with no model. The words are the person's own and are laid out as
 * a pasted script always is (src/film-script.ts, invariant 10); which line is
 * which is a comparison of words.
 *
 * WHICH LINE IS WHICH, in this order:
 *
 *   1. The same words. A run of whole sentences in one paragraph that says
 *      what a shot says is that shot, cut where the shot was cut, so a word
 *      added earlier in the paragraph doesn't move every cut after it.
 *      Capitals and punctuation don't count: a recording of the line is still
 *      a recording of it.
 *   2. Nearly the same words. Of the lines left, a new one and an old one
 *      that share enough of their words are the same line, reworded. Its
 *      picture is still a picture for it; a recording of it is not.
 *   3. A shot with nothing said (quiet, music, a clip whose words aren't in
 *      the script) goes with the line before it, or the one after when it
 *      opens a scene. A pasted script can't mention it, and leaving it out
 *      because of that would lose exactly what was done by hand.
 *
 * A SECTION THAT IS WHOLE STAYS THE SECTION IT IS: the same id, so everything
 * on it (its clips, its rules, the scene it was made into) is still on it
 * with nothing moved. Any other section is a new one, with a number no
 * section has had, and what its shots keep is copied to it. So the film as it
 * was is still all there under its own numbers, and putting it back is
 * putting its plan back.
 */

import type { Over } from "./film-over.ts";
import type { Told } from "./film-told.ts";
import { parseFilmPlan, type FilmPlan, type MusicHere, type PlanBlock, type PlanSection, WORDS_PER_S, MIN_BLOCK_S } from "./film-plan.ts";
import { withCue, type Cue } from "./film-cues.ts";
import { oneShot, scriptToPlan, sentences, shotsOf } from "./film-script.ts";

/** How much of two lines' words are shared, of all they have, for one to be the other reworded. */
export const REWORDED = 0.6;
/** Fewer words than this and sharing them says nothing. */
export const REWORDED_LEAST = 4;

export type Kept = "same" | "reworded" | "beside";
export interface Move { to: string; from: string; how: Kept }
export interface Swap {
  plan: FilmPlan;
  /** Every shot of the new plan that was a shot of the old one, "section:index" both, in the new film's order. */
  moves: Move[];
  /** Sections that are whole and keep their number. */
  whole: string[];
  /** Of a whole section, the lines that are worded differently now: "section:index" and the words. Written as an edit of the line, as a person would make it. */
  lines: Array<{ at: string; line: string }>;
  /** What the script itself says is seen on a shot (src/film-cues.ts), and whether the shot was already there. */
  cues: Array<{ at: string; cue: Cue; kept: boolean }>;
  /** What the script says the music does, by shot (decision 109). A shot it says nothing of isn't here. */
  music: Array<{ at: string; music: MusicHere }>;
  /** And what it says is on the screen over a shot. */
  over: Array<{ at: string; over: Over }>;
  /** And how it says a shot is told (src/film-told.ts). */
  told: Array<{ at: string; told: Told }>;
  /** Shots the new script has no place for, in the old film's order. */
  aside: string[];
}

const words = (t: string): string[] => t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘']/g, "").match(/[\p{L}\p{N}]+/gu) ?? [];
const same = (t: string): string => words(t).join(" ");
/** The words said over a shot, whoever says them. */
const said = (b: PlanBlock): string => (["vo", "words", "sync"].includes(b.sound.mode) ? b.sound.text.trim() : "");
const secsFor = (t: string): number => Math.max(MIN_BLOCK_S, Math.round(t.split(/\s+/).filter(Boolean).length / WORDS_PER_S));

interface Was { at: string; section: string; i: number; line: string; key: string; parts: string[] }

/**
 * The new plan, and where everything in it came from.
 *
 * `stored` is the plan as it is kept, `now` the same plan as the person sees
 * it, with their edits on it: a line is looked for as it reads now.
 * `past` is the highest number any section of this film has had.
 */
export function swapScript(stored: FilmPlan, now: FilmPlan, script: string, title: string, past: number, /** Sections that are in the film by a rule of their own and not by the plan: never whole, since that rule goes with the old script. */ byRule: ReadonlySet<string> = new Set(), /** The script is the film's own, read from it and changed: a quiet shot it hasn't got was taken out, even where it was the only one. */ own = false): Swap {
  const spoken: Was[] = [];
  for (const s of now.sections) s.blocks.forEach((b, i) => { const line = said(b); if (words(line).length) spoken.push({ at: `${s.id}:${i}`, section: s.id, i, line, key: same(line), parts: sentences(line).map(same) }); });
  const bySaid = new Map(spoken.map((w) => [w.at, w])), first = new Map<string, string>();
  for (const w of spoken) if (!first.has(w.section)) first.set(w.section, w.at);
  const starts = new Map<string, Was[]>();
  for (const w of spoken) starts.set(w.parts[0], [...(starts.get(w.parts[0]) ?? []), w]);

  /* 1. The same words, cut where they were cut. */
  const used = new Set<string>(), origin = new Map<PlanBlock, string>(), made: PlanBlock[] = [];
  let last = -1;
  const shots = (paragraph: string): PlanBlock[] => {
    const said = sentences(paragraph), keys = said.map(same), out: PlanBlock[] = [];
    let run: string[] = [];
    const flush = () => { out.push(...shotsOf(run)); run = []; };
    for (let k = 0; k < said.length; ) {
      const fits = (starts.get(keys[k]) ?? []).filter((w) => !used.has(w.at) && w.parts.every((p, n) => keys[k + n] === p));
      /* A line said twice in the film: the one that comes next where the last one was found, or else the first. The longest, where one line begins another. */
      const best = fits.sort((a, b) => b.parts.length - a.parts.length || Number(spoken.indexOf(b) > last) - Number(spoken.indexOf(a) > last) || spoken.indexOf(a) - spoken.indexOf(b))[0];
      if (!best) { run.push(said[k++]); continue; }
      flush();
      const line = said.slice(k, k + best.parts.length).join(" "), b = shotsOf([line])[0];
      const whole: PlanBlock = { ...b, sound: { ...b.sound, text: line } };
      origin.set(whole, best.at);
      out.push(whole);
      used.add(best.at);
      last = spoken.indexOf(best);
      k += best.parts.length;
    }
    flush();
    made.push(...out);
    return out;
  };
  const sectionOf = (b: PlanBlock | undefined): string | null => (b && origin.has(b) ? origin.get(b)!.split(":")[0] : null);
  const title0 = (id: string | null): string | null => now.sections.find((s) => s.id === id)?.title ?? null;
  /* A cue's words are one shot: the one that said exactly them, or a new one. One that is now to be heard from its clip isn't the line somebody was to read. */
  const sounds = new Map<PlanBlock, MusicHere>(), overs = new Map<PlanBlock, Over>(), tolds = new Map<PlanBlock, Told>();
  const cued = new Map<PlanBlock, Cue>(), stands = (at: string): PlanBlock => { const [s, i] = at.split(":"); return stored.sections.find((x) => x.id === s)!.blocks[Number(i)]; };
  const one = (line: string, cue: Cue): PlanBlock => {
    const was = spoken.find((w) => !used.has(w.at) && w.key === same(line) && (!cue.own || stands(w.at).sound.mode === "sync")), b = was ? oneShot(line) : withCue(oneShot(line), cue);
    if (was) { origin.set(b, was.at); used.add(was.at); last = spoken.indexOf(was); }
    cued.set(b, cue);
    made.push(b);
    return b;
  };
  /* A shot with nothing said is the one that showed the same thing, once each. */
  const silent = now.sections.flatMap((s) => s.blocks.flatMap((b, i) => (bySaid.has(`${s.id}:${i}`) ? [] : [{ at: `${s.id}:${i}`, what: same(b.picture.what) }])));
  let writesQuiet = own;
  const quiet = (b: PlanBlock, cue: Cue): PlanBlock => {
    writesQuiet = true;
    const was = silent.find((x) => !used.has(x.at) && x.what === same(b.picture.what));
    if (was) { origin.set(b, was.at); used.add(was.at); }
    cued.set(b, cue);
    made.push(b);
    return b;
  };
  const laid = scriptToPlan({ title, script }, {
    shots,
    one,
    quiet,
    music: (b, m) => { sounds.set(b, m); },
    over: (b, o) => { overs.set(b, o); },
    told: (b, t) => { tolds.set(b, t); },
    starts: (next, open) => {
      const at = sectionOf(next[0]);
      if (at && origin.get(next[0]) === first.get(at)) return true;
      /* Inside a scene that was already there, it is that scene's length. */
      return at && at === sectionOf(open.at(-1)) ? false : null;
    },
    title: (blocks) => { const at = sectionOf(blocks[0]); return at && origin.get(blocks[0]) === first.get(at) ? title0(at) : null; },
  });

  /* The plan is read back through its schema, so its shots are copies: the same shots, in the order they were made. */
  const from: Array<{ at: string; how: Kept } | null> = made.map((b) => (origin.has(b) ? { at: origin.get(b)!, how: "same" } : null));

  /* 2. Nearly the same words. */
  const flat = laid.sections.flatMap((s) => s.blocks), left = spoken.filter((w) => !used.has(w.at)), has = new Map<string, number[]>();
  const sets = left.map((w) => new Set(words(w.line)));
  sets.forEach((set, k) => set.forEach((w) => has.set(w, [...(has.get(w) ?? []), k])));
  const pairs: Array<{ n: number; k: number; score: number }> = [];
  flat.forEach((b, n) => {
    if (from[n] || !said(b)) return;
    const mine = new Set(words(b.sound.text)), shared = new Map<number, number>();
    if (mine.size < REWORDED_LEAST) return;
    for (const w of mine) for (const k of has.get(w) ?? []) shared.set(k, (shared.get(k) ?? 0) + 1);
    for (const [k, c] of shared) { const score = (2 * c) / (mine.size + sets[k].size); if (score >= REWORDED && (b.sound.mode !== "sync" || stands(left[k].at).sound.mode === "sync") && sets[k].size >= REWORDED_LEAST) pairs.push({ n, k, score }); }
  });
  for (const p of pairs.sort((a, b) => b.score - a.score || a.n - b.n || a.k - b.k)) {
    if (from[p.n] || used.has(left[p.k].at)) continue;
    from[p.n] = { at: left[p.k].at, how: "reworded" };
    used.add(left[p.k].at);
  }

  /* 3. The shots with nothing said, each with the line it stood beside. */
  const after = new Map<string, string[]>(), before = new Map<string, string[]>(), placed = new Set<string>();
  for (const s of now.sections) {
    let line: string | null = null, run: string[] = [];
    const settle = (next: string | null) => {
      if (run.length && line && used.has(line)) after.set(line, run);
      else if (run.length && next && used.has(next)) before.set(next, run);
      run = [];
    };
    s.blocks.forEach((_, i) => {
      const at = `${s.id}:${i}`;
      /* One the script asks for itself is where the script puts it. */
      if (!bySaid.has(at)) { if (!used.has(at)) run.push(at); return; }
      settle(at);
      line = at;
    });
    settle(null);
  }

  let n = 0, next = past;
  const cues: Swap["cues"] = [], music: Swap["music"] = [], over: Swap["over"] = [], told: Swap["told"] = [], moves: Move[] = [], whole: string[] = [], lines: Swap["lines"] = [], sections: PlanSection[] = [];
  let act = 0;
  const ownActs = laid.acts.length > 1 || laid.acts[0] !== title;
  for (const s of laid.sections) {
    const row: Array<{ at: string | null; how: Kept | null; line: string; fresh: PlanBlock; cue?: Cue; music?: MusicHere; over?: Over; told?: Told }> = [];
    /* A script that writes its own quiet shots says which there are: an old one it leaves out is out, not kept beside the line it stood by (decision 94). */
    const beside = (ats: string[] | undefined) => (writesQuiet ? [] : ats ?? []).forEach((at) => row.push({ at, how: "beside", line: "", fresh: stands(at) }));
    for (const b of s.blocks) {
      const cue = cued.get(made[n]), sound = sounds.get(made[n]), said = overs.get(made[n]), how = tolds.get(made[n]), o = from[n++];
      if (o) beside(before.get(o.at));
      row.push({ at: o?.at ?? null, how: o?.how ?? null, line: b.sound.text, fresh: b, cue, ...(sound ? { music: sound } : {}), ...(said ? { over: said } : {}), ...(how ? { told: how } : {}) });
      if (o) beside(after.get(o.at));
    }
    /* Whole: every shot the old section had, in its order, and nothing else. */
    const was = row[0].at?.split(":")[0], old = was ? stored.sections.find((x) => x.id === was) : undefined;
    const stays = Boolean(old && !byRule.has(old.id) && row.length === old.blocks.length && row.every((r, i) => r.at === `${old.id}:${i}`));
    /* The script's own acts, when it names any; otherwise the act each section came from, never going back. */
    const from0 = row.map((r) => r.at).find((at) => at !== null)?.split(":")[0];
    if (!ownActs) act = Math.max(act, stored.sections.find((x) => x.id === from0)?.act ?? act);
    const id = stays ? old!.id : `s${++next}`;
    const at = (i: number) => `${id}:${i}`;
    row.forEach((r, i) => { if (r.cue) cues.push({ at: at(i), cue: r.cue, kept: r.at !== null }); });
    row.forEach((r, i) => { if (r.music) music.push({ at: at(i), music: r.music }); if (r.over) over.push({ at: at(i), over: r.over }); if (r.told) told.push({ at: at(i), told: r.told }); });
    row.forEach((r, i) => { if (r.at) { moves.push({ to: at(i), from: r.at, how: r.how! }); placed.add(r.at); } });
    if (stays) {
      whole.push(id);
      /* Somebody else's words, put another way in the script: there is no recording of them to be told apart, and an edit of a line is of a line of the person's own, so they are changed in the plan. */
      const theirs = (i: number) => row[i].how === "reworded" && old!.blocks[i].sound.mode === "sync";
      row.forEach((r, i) => { if (r.how === "reworded" && !theirs(i)) lines.push({ at: at(i), line: r.line }); });
      /* A comma put right is put right, where nobody has edited the line since: its recording is still of those words. */
      const blocks = old!.blocks.map((b, i) => (theirs(i) || (row[i].how === "same" && b.sound.text === bySaid.get(row[i].at!)?.line) ? { ...b, sound: { ...b.sound, text: row[i].line } } : b));
      sections.push({ ...old!, title: s.title, act: ownActs ? s.act : act, blocks });
      continue;
    }
    sections.push({
      id,
      act: ownActs ? s.act : act,
      title: s.title,
      question: s.question,
      blocks: row.map((r): PlanBlock => {
        if (!r.at || r.how === "beside") return r.fresh;
        const b = stands(r.at);
        if (!said(b)) return b;
        return { ...b, dur: r.how === "same" ? b.dur : r.cue?.own && r.cue.secs ? r.cue.secs : secsFor(r.line), sound: { ...b.sound, text: r.line } };
      }),
    });
  }
  /* Only acts with something in them, in order. */
  const names = ownActs ? laid.acts : stored.acts, live = [...new Set(sections.map((s) => s.act))].sort((a, b) => a - b);
  const total = sections.reduce((k, s) => k + s.blocks.reduce((m, b) => m + b.dur, 0), 0);
  const plan = parseFilmPlan({
    claim: stored.claim,
    targetS: Math.max(60, Math.ceil(total / 60) * 60),
    acts: live.map((a) => names[a]),
    sections: sections.map((s) => ({ ...s, act: live.indexOf(s.act) })),
  });
  const aside = now.sections.flatMap((s) => s.blocks.map((_, i) => `${s.id}:${i}`)).filter((at) => !placed.has(at));
  return { plan, moves, whole, lines, aside, cues, music, over, told };
}
