/**
 * THE TREATMENT: what a video is, before what is in it (decision 285).
 *
 * The owner, 2 Jan 2027, on what comes out now: "right now I think we can
 * make like pretty much just like decent slop video essays". A script says
 * what is said and a cue says what is seen, and nothing said what the video
 * was: what it is about, which two pictures make each moment, how it looks,
 * what it never does. So nothing chose. docs/research/PASS-4-BRIEF.md had
 * named the same gap: no object for a video that could be made.
 *
 * ONE A VIDEO, KEPT WHOLE EACH TIME IT CHANGES. Finding footage changes what
 * a video can be, so a treatment is meant to change; every one before is kept
 * with what changed it and who did, and any can be put back (invariant 6).
 * Agreeing to it is the person's own, and a change asks for it again.
 *
 * A RULE THAT CAN BE MEASURED IS MEASURED. Written advice to a model makes no
 * difference that anybody could measure, so a rule is more than a sentence
 * where it can be: "no section titles" is looked at on the video as it
 * stands, and a change that breaks it says so. One that can't be measured is
 * there to be read, and is never said to have been checked.
 *
 * A MOMENT NAMES ITS SHOTS by what is said and seen on them, so lines put in
 * above don't move it onto another one.
 */
import { shotIs } from "./file-drop.ts";
import { montageCuts } from "./film-montage.ts";
import { numbered } from "./film-see.ts";
import { hasPicture } from "./film-needs.ts";
import type { FilmNow } from "./film-store.ts";
import { ulid } from "./id.ts";
import { fmt } from "./rules.ts";

export interface ShotKey { section: string; i: number; is: string }
export interface Moment { name: string; /** The two things that make it happen. */ one: string; two: string; /** Only what the pictures can't carry. */ words: string; shots: ShotKey[] }
export const MEASURES = ["no_section_titles", "no_credits_on_screen", "no_captions", "longest_hold", "no_talking", "nothing_twice", "longest_video", "most_narration"] as const;
export type Measure = (typeof MEASURES)[number];
export interface Rule { says: string; measure?: Measure; /** Seconds for a hold or a length, words for narration. */ most?: number; /** Where it holds: the whole video when none are named. */ shots?: ShotKey[] }
export interface Treatment {
  about: string; feel: string; moments: Moment[]; look: string; sound: string;
  sets: Array<{ name: string; shows: string }>; rules: Rule[]; leave: string;
  /** What the title and the thumbnail say will be in it. */ promise: string;
  /** Tried, and not wanted: so it isn't suggested again. */ dropped: Array<{ what: string; why: string }>;
}
export const EMPTY: Treatment = { about: "", feel: "", moments: [], look: "", sound: "", sets: [], rules: [], leave: "", promise: "", dropped: [] };
export interface Kept { id: string; t: Treatment; why: string; by: "claude" | "person"; at: number; agreedAt: number | null }

/** The most there can be of each: a plan somebody can hold in their head. */
export const MOST = { words: 600, short: 160, moments: 16, sets: 8, rules: 16, dropped: 40, shots: 40 } as const;
/** The rules that need to be told how much, and what of. */
export const NEEDS_MOST: Partial<Record<Measure, string>> = { longest_hold: "seconds", longest_video: "seconds", most_narration: "words" };

const s = (v: unknown, most: number): string => (typeof v === "string" ? v.replace(/[^\S\n]+/g, " ").trim().slice(0, most) : "");
const list = (v: unknown): Array<Record<string, unknown>> => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x)) : []);

/**
 * What was sent, read over what there was: a part that is given takes the
 * place of that part, and one that isn't given stays. `dropped` is added to,
 * since what was turned down yesterday was still turned down.
 */
export function readTreatment(a: Record<string, unknown>, was: Treatment, shot: (n: number) => ShotKey | null): { t: Treatment } | { problem: string } {
  const t: Treatment = { ...was };
  for (const k of ["about", "feel", "look", "sound", "leave", "promise"] as const) if (k in a) t[k] = s(a[k], MOST.words);
  const shots = (v: unknown): ShotKey[] | string => {
    const out: ShotKey[] = [];
    for (const n of Array.isArray(v) ? v.slice(0, MOST.shots) : []) {
      const k = shot(Number(n));
      if (!k) return `There is no shot ${Number(n) || 0}. look_at_film has every shot by its number.`;
      out.push(k);
    }
    return out;
  };
  const many = (k: keyof typeof MOST, n: number): string | null => (n > MOST[k] ? `That is ${n} ${k}, and ${MOST[k]} is the most. A treatment is short enough to hold in your head.` : null);
  if ("moments" in a) {
    const given = list(a.moments), over = many("moments", given.length);
    if (over) return { problem: over };
    t.moments = [];
    for (const m of given) {
      const name = s(m.name, MOST.short), got = "shots" in m ? shots(m.shots) : was.moments.find((x) => x.name === name)?.shots ?? [];
      if (!name) return { problem: "Every moment needs a name, so the person can talk about it." };
      if (typeof got === "string") return { problem: got };
      t.moments.push({ name, one: s(m.one, MOST.words), two: s(m.two, MOST.words), words: s(m.words, MOST.words), shots: got });
    }
  }
  if ("set_pieces" in a) {
    const given = list(a.set_pieces), over = many("sets", given.length);
    if (over) return { problem: over };
    t.sets = given.map((x) => ({ name: s(x.name, MOST.short), shows: s(x.shows, MOST.words) })).filter((x) => x.name);
  }
  if ("rules" in a) {
    const given = list(a.rules), over = many("rules", given.length);
    if (over) return { problem: over };
    t.rules = [];
    for (const r of given) {
      const says = s(r.says, MOST.short), measure = (MEASURES as readonly unknown[]).includes(r.measure) ? (r.measure as Measure) : undefined, most = Number(r.most), got = shots(r.shots);
      if (!says) return { problem: "Every rule needs saying in a sentence." };
      if (r.measure && !measure) return { problem: `“${String(r.measure).slice(0, 40)}” isn't something that can be measured. These are: ${MEASURES.join(", ")}. Leave it out for a rule to be read.` };
      if (typeof got === "string") return { problem: got };
      if (measure && NEEDS_MOST[measure] && !(most > 0)) return { problem: `“${says}” needs most: how many ${NEEDS_MOST[measure]}.` };
      if (measure === "no_talking" && !got.length) return { problem: `“${says}” needs the shots nobody talks over.` };
      t.rules.push({ says, ...(measure ? { measure } : {}), ...(measure && NEEDS_MOST[measure] ? { most } : {}), ...(got.length ? { shots: got } : {}) });
    }
  }
  if ("dropped" in a) {
    const given = list(a.dropped).map((x) => ({ what: s(x.what, MOST.short), why: s(x.why, MOST.words) })).filter((x) => x.what);
    t.dropped = [...was.dropped.filter((x) => !given.some((y) => y.what.toLowerCase() === x.what.toLowerCase())), ...given].slice(-MOST.dropped);
  }
  return { t };
}

/** A stored one, whatever wrote it: a part that isn't there is empty. */
function parse(text: string): Treatment {
  let v: Partial<Treatment> = {};
  try { v = JSON.parse(text) as Partial<Treatment>; } catch { /* as good as empty */ }
  return { ...EMPTY, ...v };
}

export async function treatments(db: D1Database, projectId: string, most = 30): Promise<Kept[]> {
  const { results } = await db.prepare("SELECT id, body, why, made_by, created_at, agreed_at FROM film_treatments WHERE project_id = ? ORDER BY created_at DESC, id DESC LIMIT ?").bind(projectId, most).all<{ id: string; body: string; why: string; made_by: string; created_at: number; agreed_at: number | null }>();
  return (results ?? []).map((r) => ({ id: r.id, t: parse(r.body), why: r.why, by: r.made_by === "person" ? "person" : "claude", at: r.created_at, agreedAt: r.agreed_at ?? null }));
}
export const treatmentOf = async (db: D1Database, projectId: string): Promise<Kept | null> => (await treatments(db, projectId, 1))[0] ?? null;

/** Another one, over the last. Says nothing was written when it says the same: agreeing isn't lost to a save that changed nothing. */
export async function saveTreatment(db: D1Database, projectId: string, t: Treatment, by: Kept["by"], why: string, /** The one it was made from: somebody else's change since isn't written over. */ from: string | null, now = Date.now()): Promise<"saved" | "same" | "moved"> {
  const last = await treatmentOf(db, projectId);
  if (last && last.id === from && JSON.stringify(last.t) === JSON.stringify(t)) return "same";
  const r = await db
    .prepare("INSERT INTO film_treatments (id, project_id, body, why, made_by, created_at, agreed_at) SELECT ?1, ?2, ?3, ?4, ?5, ?6, NULL WHERE COALESCE((SELECT id FROM film_treatments WHERE project_id = ?2 ORDER BY created_at DESC, id DESC LIMIT 1), '') = ?7")
    .bind(ulid(now), projectId, JSON.stringify(t), s(why, MOST.words), by, now, from ?? "")
    .run();
  return r.meta?.changes ? "saved" : "moved";
}
/** "This is the plan": the person's own say, on the one they were looking at. */
export async function agree(db: D1Database, projectId: string, id: string, now = Date.now()): Promise<boolean> {
  const r = await db.prepare("UPDATE film_treatments SET agreed_at = ?1 WHERE id = ?2 AND project_id = ?3 AND agreed_at IS NULL AND id = (SELECT id FROM film_treatments WHERE project_id = ?3 ORDER BY created_at DESC, id DESC LIMIT 1)").bind(now, id, projectId).run();
  return Boolean(r.meta?.changes);
}

/** Every shot by its key, and where each key is now. */
export function shotsOf(now: Pick<FilmNow, "film">): { key: (n: number) => ShotKey | null; find: (k: ShotKey) => number | null } {
  const all = now.film.sections.flatMap((x) => x.blocks.map((b, i) => ({ section: x.id, i, is: shotIs(b) })));
  return {
    key: (n) => all[n - 1] ?? null,
    find: (k) => {
      const same = all.flatMap((x, at) => (x.is === k.is ? [at] : [])), here = same.find((at) => all[at]!.section === k.section && all[at]!.i === k.i) ?? (same.length === 1 ? same[0] : undefined);
      return here === undefined ? null : here + 1;
    },
  };
}

export interface Broken { rule: number; says: string; what: string }
const TALKS = ["vo", "words"];
const secs = (n: number): string => { const x = Math.round(n * 10) / 10; return `${x} ${x === 1 ? "second" : "seconds"}`; };
const some = (ns: number[]): string => `${ns.length === 1 ? "shot" : "shots"} ${ns.length > 1 ? `${ns.slice(0, 8).slice(0, -1).join(", ")}${ns.length > 8 ? `, ${ns[7]} and ${ns.length - 8} more` : ` and ${ns.at(-1)}`}` : ns[0]}`;

/** What the video as it stands does that its treatment says it doesn't. Only what was measured. */
export function broken(t: Treatment, now: FilmNow): Broken[] {
  if (!t.rules.some((r) => r.measure)) return [];
  const at = shotsOf(now), nums = numbered(now), out: Broken[] = [];
  const blocks = now.film.sections.flatMap((x) => x.blocks);
  t.rules.forEach((r, rule) => {
    const say = (what: string): void => void out.push({ rule, says: r.says, what });
    const named = r.shots?.map(at.find).filter((n): n is number => n !== null) ?? null, on = (n: number): boolean => !named || named.includes(n);
    if (r.measure === "no_section_titles" && now.wide.sections) say("section titles are on");
    if (r.measure === "no_credits_on_screen" && now.wide.credits) say("credits are on");
    if (r.measure === "no_captions" && now.wide.captions) say("captions are on");
    if (r.measure === "longest_video" && now.film.totalS > r.most! + 0.5) say(`it runs ${fmt(now.film.totalS)}, and the most is ${fmt(r.most!)}`);
    if (r.measure === "most_narration") {
      const n = blocks.reduce((a, b) => a + (b.sound.mode === "vo" ? b.sound.text.split(/\s+/).filter(Boolean).length : 0), 0);
      if (n > r.most!) say(`there are ${n} words of narration, and the most is ${r.most}`);
    }
    if (r.measure === "no_talking") {
      const over = (named ?? []).filter((n) => TALKS.includes(blocks[n - 1]!.sound.mode) && blocks[n - 1]!.sound.text.trim());
      if (over.length) say(`somebody talks over ${some(over)}`);
    }
    if (r.measure === "longest_hold") {
      const long = nums.flatMap(({ n, play }) => {
        if (!play || !on(n)) return [];
        const starts = play.montage && !play.montage.together ? montageCuts(play.dur, play.montage.cuts.length, play.montage.edges) : [0], hold = Math.max(...starts.map((a, k) => (starts[k + 1] ?? play.dur) - a));
        return hold > r.most! + 0.05 ? [{ n, hold }] : [];
      });
      const worst = [...long].sort((a, b) => b.hold - a.hold)[0];
      if (worst) say(`${long.length === 1 ? `shot ${worst.n} holds` : `${long.length} shots hold`} longer than ${secs(r.most!)}${long.length === 1 ? ` (${secs(worst.hold)})` : `. The longest is shot ${worst.n}, ${secs(worst.hold)}`}`);
    }
    if (r.measure === "nothing_twice") {
      /* By where in which video each plays, so the same minute under two links' names is one thing and two halves of a speech are two. */
      const used: Array<{ n: number; key: string; from: number; to: number }> = [], twice: number[] = [];
      for (const { n, section, i, play } of nums) {
        const mine = now.clips.filter((c) => c.ref.section === section && c.ref.i === i);
        for (const c of play ? mine : []) {
          const from = c.fromMs / 1000, to = from + play!.dur / (play!.montage && !play!.montage.together ? Math.max(1, play!.montage.cuts.length) : 1), key = c.key;
          const had = used.find((u) => u.key === key && u.n !== n && Math.min(u.to, to) - Math.max(u.from, from) > 0.5);
          if (had && on(n)) twice.push(n);
          used.push({ n, key, from, to });
        }
      }
      if (twice.length) say(`the same footage is on ${some([...new Set(twice)])} and on an earlier shot`);
    }
  });
  return out;
}

/** The same asked of a script before it goes in, for what a script can answer: a line written over a shot nobody talks over, and how much is said. */
export function wouldBreak(t: Treatment, blocks: ReadonlyArray<{ sound: { mode: string; text: string }; picture: { kind: string; what: string } }>): Broken[] {
  const seen = (is: string): string => is.split("\n").slice(1).join("\n"), said = blocks.reduce((a, b) => a + (b.sound.mode === "vo" ? b.sound.text.split(/\s+/).filter(Boolean).length : 0), 0);
  return t.rules.flatMap((r, rule) => {
    if (r.measure === "most_narration" && said > r.most!) return [{ rule, says: r.says, what: `there would be ${said} words of narration, and the most is ${r.most}` }];
    const over = r.measure === "no_talking" ? blocks.flatMap((b, i) => (TALKS.includes(b.sound.mode) && b.sound.text.trim() && r.shots!.some((k) => seen(k.is) === seen(shotIs(b))) ? [i + 1] : [])) : [];
    return over.length ? [{ rule, says: r.says, what: `somebody would talk over ${some(over)}` }] : [];
  });
}

export type MomentState = "cut" | "waiting" | "half" | "lost" | "none";
export interface MomentNow { m: Moment; state: MomentState; shots: number[]; missing: number[] }
/** Where each moment is: its shots there with pictures on them, there without, gone from the script, or never chosen. */
export function momentsNow(t: Treatment, now: FilmNow): MomentNow[] {
  const at = shotsOf(now), blocks = now.film.sections.flatMap((x) => x.blocks.map((b, i) => ({ b, section: x.id, i })));
  return t.moments.map((m) => {
    const shots = m.shots.map(at.find).filter((n): n is number => n !== null);
    const missing = shots.filter((n) => { const x = blocks[n - 1]!; return !hasPicture(x.b) && !now.clips.some((c) => c.ref.section === x.section && c.ref.i === x.i) && !now.pieces?.list.some((p) => p.ref?.section === x.section && p.ref.i === x.i); });
    return { m, shots, missing, state: !m.shots.length ? "none" : !shots.length ? "lost" : m.one && !m.two ? "half" : missing.length ? "waiting" : "cut" };
  });
}

/** What is most worth doing next, three at most, each naming what to do it with. */
export function nextSteps(t: Treatment, now: FilmNow): string[] {
  const out: string[] = [], ms = momentsNow(t, now);
  if (!t.about) out.push("It doesn't say what the video is about yet. Work that out with the person first.");
  else if (!t.moments.length) out.push("It has no moments yet: what has to happen in the video, and the two things that make each one happen.");
  for (const b of broken(t, now)) out.push(`“${b.says}” is broken: ${b.what}.`);
  for (const x of ms) {
    if (x.m.one && !x.m.two) out.push(`“${x.m.name}” has no second half. Look for what answers “${x.m.one}” with find_by_picture, read_material and search_archives.`);
    else if (x.state === "lost") out.push(`The shots of “${x.m.name}” aren't in the script any more. Say which are its shots now with write_treatment, or take the moment out.`);
    else if (x.state === "waiting") out.push(`“${x.m.name}” is waiting for what is seen on ${some(x.missing)}.`);
    else if (x.state === "none") out.push(`“${x.m.name}” isn't cut yet.`);
  }
  return out.slice(0, 3);
}

const line = (k: string, v: string): string => (v ? `${k}: ${v}` : "");
const STATE: Record<MomentState, string> = { cut: "cut", half: "no second half yet", waiting: "waiting for footage", lost: "its shots have gone from the script", none: "not cut yet" };
const day = (ms: number): string => new Date(ms).toLocaleDateString("en-US", { day: "numeric", month: "long", timeZone: "UTC" });

/** What a chat is given every time it opens a video: short, so it costs next to nothing and is always there. */
export function treatmentShort(k: Kept | null, now: FilmNow): string {
  if (!k) return "It has no treatment yet: nothing says what this video is, what has to happen in it, or what it never does. Before writing or changing more of it, work one out with the person and keep it with write_treatment.";
  const { t } = k, ms = momentsNow(t, now), cut = ms.filter((m) => m.state === "cut").length, next = nextSteps(t, now);
  return [
    `THE TREATMENT (${k.agreedAt ? `agreed ${day(k.agreedAt)}` : "not agreed by the person yet"}; last changed ${day(k.at)} by ${k.by === "person" ? "the person" : "a connected chat"}${k.why ? `: ${k.why.slice(0, 160)}` : ""}). Everything you change serves it.`,
    line("About", t.about.slice(0, 400)),
    ms.length ? `Moments, ${cut} of ${ms.length} cut:\n${ms.map((x) => `- ${x.m.name}: ${STATE[x.state]}${x.shots.length ? ` (${some(x.shots)})` : ""}`).join("\n")}` : "",
    t.rules.length ? `It always or never:\n${t.rules.map((r) => `- ${r.says}`).join("\n")}` : "",
    line("Left out", t.leave.slice(0, 300)),
    t.dropped.length ? `Turned down already, so don't suggest again: ${t.dropped.slice(-6).map((x) => x.what).join("; ")}.` : "",
    next.length ? `Worth doing next:\n${next.map((x, i) => `${i + 1}. ${x}`).join("\n")}` : "",
    "read_treatment has all of it.",
  ].filter(Boolean).join("\n");
}

/** All of it. */
export function treatmentWhole(k: Kept, now: FilmNow): string {
  const { t } = k, ms = momentsNow(t, now), bad = broken(t, now);
  return [
    treatmentShort(k, now).split("\n")[0]!,
    line("About", t.about), line("What the viewer feels", t.feel), line("What the title and thumbnail promise", t.promise),
    ms.length ? `The moments:\n${ms.map((x) => `- ${x.m.name} (${STATE[x.state]}${x.shots.length ? `, ${some(x.shots)}` : ""})\n  One: ${x.m.one || "not said"}\n  Two: ${x.m.two || "not found yet"}\n  Words: ${x.m.words || "none"}`).join("\n")}` : "",
    line("The look", t.look), line("The sound", t.sound),
    t.sets.length ? `Set pieces:\n${t.sets.map((x) => `- ${x.name}: ${x.shows}`).join("\n")}` : "",
    t.rules.length ? `The rules:\n${t.rules.map((r, i) => `- ${r.says} ${r.measure ? (bad.some((b) => b.rule === i) ? `(broken: ${bad.filter((b) => b.rule === i).map((b) => b.what).join("; ")})` : "(measured, and kept)") : "(can't be measured: look for yourself)"}`).join("\n")}` : "",
    line("Left out", t.leave),
    t.dropped.length ? `Turned down already:\n${t.dropped.map((x) => `- ${x.what}${x.why ? `: ${x.why}` : ""}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

/** After a change: what it broke. "" when nothing. */
export const brokenSays = (t: Treatment | null, now: FilmNow): string => {
  const b = t ? broken(t, now) : [];
  return b.length ? `The treatment says otherwise about ${b.length === 1 ? "one thing" : `${b.length} things`}:\n${b.map((x) => `- “${x.says}”: ${x.what}.`).join("\n")}\nPut it right, or ask the person whether the treatment should change.` : "";
};
