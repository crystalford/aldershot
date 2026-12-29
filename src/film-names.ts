/**
 * A NAME KEPT OUT OF A FILM (decision 166; the owner, 29 Dec 2026: "Bleep a
 * name everywhere. Give a name once, find every time it's said, bleep it,
 * cover it on screen, he approves each").
 *
 * The name is given once. Every clip in the film is gone through on our own
 * machine (container/names.mjs): its sound for the name's letters, and two
 * pictures a second for the name written down, in a chat or on a page. What is
 * found is a list, and nothing is touched until a person says yes to it. A yes
 * is kept against the clip's own file and the seconds in it, so it holds
 * wherever the clip goes in the film and however it is cut, and the player and
 * the export both work it out from there.
 *
 * WHAT IT CAN'T PROMISE. Neither the ear nor the eye is certain: a name said
 * under a shout or written at an angle can be missed, and "and" can sound like
 * "Ann". So it says how sure it is by the order it gives them in, the less
 * likely ones are folded and not dropped, and the page says to listen through.
 *
 * PURE. What the machine found, in; what is bleeped and covered, out.
 */
import { montageCuts } from "./film-montage.ts";
import { moved, onto, secondOf, type DrawnMark, type MarkedOn } from "./film-mark.ts";
import type { PlayShot } from "./film-player.ts";

/** A name, and the other ways it is said or written. */
export interface KeptOut { name: string; ways: string[] }
/** The most names in one film, the most ways to write one, and the longest of them. */
export const NAMES_MOST = 12, WAYS_MOST = 6, NAME_LETTERS = 40;

const letters = (t: string): string => t.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "");
const tidy = (t: string): string => t.normalize("NFC").replace(/[^\p{L}\p{N}\s'’_.-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, NAME_LETTERS).trim();

/** "Janice, Jan, Janice Weir": one person, every way they are called. Null when there is nothing in it to look for. */
export function readName(said: string): KeptOut | null {
  const seen = new Set<string>(), ways = said.split(/[,;/\n]+/).map(tidy).filter((w) => letters(w).length >= 2 && !seen.has(letters(w)) && Boolean(seen.add(letters(w)))).slice(0, WAYS_MOST);
  return ways.length ? { name: ways[0], ways } : null;
}

/** The name wherever it is in a piece of writing, as a word of its own or two. */
const pattern = (n: KeptOut): RegExp => new RegExp(`(?<![\\p{L}\\p{N}])(?:${[...n.ways].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['’]/g, "['’]").replace(/\s+/g, "\\s+")).join("|")})(?=(?:['’]?s)?(?![\\p{L}\\p{N}]))`, "giu");
export const saysName = (text: string, names: readonly KeptOut[]): boolean => names.some((n) => pattern(n).test(text));
/** What is written in its place where words go out with the film: captions, and the subtitle file. */
export const NAME_OUT = "[name]";
export const withoutNames = (text: string, names: readonly KeptOut[]): string => names.reduce((t, n) => t.replace(pattern(n), NAME_OUT), text);

/** What the machine says of one stretch of a clip. Seconds are the file's own; a place is parts of the whole picture. */
export interface NamesHeard { frames: number; tall: number; fps: number; seen: Array<{ at: number; n: number; box: [number, number, number, number]; text: string; sure: number }>; said: Array<{ n: number; from: number; till: number; cost: number }> }
/** Somewhere a name is, as kept. */
export interface NameHit {
  id: string; name: string; key: string; kind: "said" | "seen"; from: number; till: number;
  /** Not very: it is folded away under the ones that are. */
  unsure: boolean;
  /** For one that is shown: from when to when each place is covered, and where. */
  at?: Array<[number, number, number, number, number, number]>; /** How tall its file is for its width. */ tall?: number;
  /** What was written there, as it was read. */
  text?: string;
  answer: "yes" | "no" | null;
}
export type FoundHit = Omit<NameHit, "id" | "key" | "answer">;

/** How far from the name's own letters something heard may be, by how many letters there are: a short name is easily heard where it isn't. And what counts as sure. */
export const costMost = (n: number): number => (n <= 3 ? 0.35 : n === 4 ? 0.7 : 0.95);
export const COST_SURE = 0.6;
/** Bleeped a little either side: a name cut into is a name heard. */
export const BLEEP_BEFORE_S = 0.06, BLEEP_AFTER_S = 0.09;

const r3 = (n: number): number => Math.round(n * 1000) / 1000;

/** Each time it is said, whichever way it was spelled: two spellings over the same moment are one. */
export function saidHits(said: NamesHeard["said"], asked: ReadonlyArray<{ name: string; way: string }>): FoundHit[] {
  const out: Array<FoundHit & { cost: number }> = [];
  for (const s of [...said].sort((a, b) => a.cost - b.cost)) {
    const a = asked[s.n], long = a ? letters(a.way).length : 0;
    if (!a || !(s.till > s.from) || s.cost > costMost(long)) continue;
    const same = out.find((o) => o.name === a.name && s.from < o.till + 0.15 && s.till > o.from - 0.15);
    if (same) { same.from = Math.min(same.from, r3(s.from)); same.till = Math.max(same.till, r3(s.till)); continue; }
    out.push({ name: a.name, kind: "said", from: r3(s.from), till: r3(s.till), unsure: long < 4 ? s.cost > 0.15 : s.cost > COST_SURE, cost: s.cost });
  }
  return out.sort((a, b) => a.from - b.from).map(({ cost: _c, ...h }) => h);
}

type Seen = NamesHeard["seen"][number];
interface Place { from: number; till: number; box: [number, number, number, number]; last: number }
/** For as long as this something on the screen can go unread and still have been there. */
const UNREAD_S = 2;
/** Longer than this out of sight and it is another time it is shown. */
const APART_S = 3;
/**
 * Each time it is shown, and where it has to be covered while it is. It was
 * looked for twice a second, so a place is covered from the look before to the
 * look after. Something that has moved between two looks is covered from the one
 * place to the other: a bar too large for half a second, and never a gap.
 */
export function seenHits(h: Pick<NamesHeard, "seen" | "fps" | "tall">, asked: ReadonlyArray<{ name: string; way: string }>, from: number, till: number): FoundHit[] {
  const step = 1 / h.fps, by = new Map<string, NamesHeard["seen"]>(), out: FoundHit[] = [];
  for (const s of [...h.seen].sort((a, b) => a.at - b.at)) { const a = asked[s.n]; if (a) by.set(a.name, [...(by.get(a.name) ?? []), s]); }
  const mid = (b: readonly number[]): [number, number] => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], join = (a: readonly number[], b: readonly number[]): [number, number, number, number] => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
  for (const [name, all] of by) {
    const times: Array<NamesHeard["seen"]> = [];
    for (const s of all) { const was = times.at(-1); if (was && s.at - was.at(-1)!.at <= APART_S) was.push(s); else times.push([s]); }
    for (const one of times) {
      const stays = (a: Seen, b: Seen): boolean => { const tall = b.box[3] - b.box[1], [ax, ay] = mid(a.box), [bx, by] = mid(b.box); return Math.abs(ax - bx) < tall * h.tall * 0.8 && Math.abs(ay - by) < tall * 0.5; };
      /** Through its looks, one way in time or the other. `guessed` are places it wasn't read in and must have been, going by the rest. */
      const through = (seen: Seen[]): { places: Place[]; guessed: Place[] } => {
        const places: Place[] = [], guessed: Place[] = [], add = (to: Place[], a: number, b: number, box: Place["box"], last = Infinity): void => { to.push({ from: Math.min(a, b), till: Math.max(a, b), box, last }); };
        /* Seen, and not where it was in a later look; where it has got to, as far as is known. */
        let lost: Array<Seen & { since: number }> = [], last: Seen[] = [];
        for (const at of [...new Set(seen.map((s) => s.at))]) {
          const now = seen.filter((s) => s.at === at), fresh: Seen[] = [], went: Array<[number, number]> = [];
          for (const s of now) {
            const here = places.find((p) => Math.abs(at - p.last) <= UNREAD_S + 0.01 && stays({ ...s, box: p.box }, s));
            if (here) { here.from = Math.min(here.from, at - step); here.till = Math.max(here.till, at + step); here.last = at; here.box = join(here.box, s.box); } else fresh.push(s);
          }
          /* The same words a look or a few ago that aren't where they were: the nearest of them came here, one for one. A chat has the same name in it many times, and they all go up a line together; and one of them is sometimes not read for a second on the way. */
          lost = [...lost, ...last.map((o) => ({ ...o, since: o.at }))].filter((o) => Math.abs(at - o.since) <= UNREAD_S + 0.01 && !now.some((s) => stays(o, s)));
          last = now;
          for (const s of fresh) {
            const tall = s.box[3] - s.box[1], far = (o: Seen): number => Math.hypot((mid(o.box)[0] - mid(s.box)[0]) / h.tall, mid(o.box)[1] - mid(s.box)[1]) / tall;
            const alike = (o: Seen): boolean => { const w = (o.box[2] - o.box[0]) / (s.box[2] - s.box[0]); return w > 0.8 && w < 1.25; };
            const came = lost.filter((o) => alike(o) && far(o) < 4 + (4 * Math.abs(at - o.at)) / step).sort((a, b) => far(a) - far(b))[0];
            if (came) { lost.splice(lost.indexOf(came), 1); add(places, came.at, at, join(came.box, s.box)); if (Math.abs(at - came.at) < step * 1.4) went.push([s.box[0] - came.box[0], s.box[1] - came.box[1]]); }
            add(places, at - step, at + step, [...s.box], at);
          }
          /* One not read this time, while others of it stayed or went up a line, stayed or went with them. */
          const stayed = now.length - fresh.length, half = (k: 0 | 1): number => went.map((w) => w[k]).sort((a, b) => a - b)[went.length >> 1], by: [number, number] | null = went.length > stayed ? [half(0), half(1)] : stayed ? [0, 0] : null;
          if (by) lost = lost.map((o) => { const box: Place["box"] = [o.box[0] + by[0], o.box[1] + by[1], o.box[2] + by[0], o.box[3] + by[1]]; add(guessed, o.at, at, join(o.box, box)); add(guessed, at - step, at + step, box); return { ...o, at, box }; });
        }
        return { places, guessed };
      };
      const on = through(one), places = [...on.places, ...on.guessed, ...through([...one].reverse()).guessed].filter((p) => p.box[3] > 0 && p.box[1] < 1);
      const all = places.map((p) => [r3(Math.max(from, p.from)), r3(Math.min(till, p.till)), ...p.box.map((v) => Math.round(v * 1e4) / 1e4)] as [number, number, number, number, number, number]).filter((p) => p[1] > p[0]);
      /* One that is inside another for as long as it is there covers nothing. */
      const at = all.filter((p, i) => !all.some((q, k) => k !== i && q[0] <= p[0] && q[1] >= p[1] && q[2] <= p[2] && q[3] <= p[3] && q[4] >= p[4] && q[5] >= p[5] && (k < i || q.some((v, n) => v !== p[n]))));
      if (at.length) out.push({ name, kind: "seen", from: Math.min(...at.map((p) => p[0])), till: Math.max(...at.map((p) => p[1])), unsure: one.every((s) => s.sure < 1), at, tall: h.tall, text: one.reduce((a, b) => (b.sure > a.sure ? b : a)).text });
    }
  }
  return out.sort((a, b) => a.from - b.from);
}

/** Every clip on a shot that plays, with when it is on and how it is framed: what is needed to say where something in its file is on the screen. */
export function clipsPlaying(s: PlayShot): Array<{ key: string; from: number; o: MarkedOn; ends: number; /** When it is on the screen, where that isn't all of it. */ on?: Array<[number, number]> }> {
  const keyOf = (src: string): string => src.replace(/^\/media\//, "").replace(/\?.*$/, "");
  const on = (v: NonNullable<PlayShot["clip"]>["view"] | undefined, dur: number, at: number): MarkedOn => ({ dur, box: v?.box ?? [0, 0, 1, 1], push: v?.push ?? 0, closer: v?.closer ?? [], hold: v?.hold ?? null, ...(v?.place ? { place: v.place } : {}), from: at, rate: v?.rate ?? 1, still: Boolean(v?.drain) });
  if (s.montage) {
    const m = s.montage, starts = m.together ? m.cuts.map((c) => c.wait ?? 0) : montageCuts(s.dur, m.cuts.length, m.edges);
    return m.cuts.flatMap((c, k) => { const from = starts[k] ?? 0, dur = (m.together ? s.dur : starts[k + 1] ?? s.dur) - from; return c.video && dur > 0 ? [{ key: keyOf(c.image), from, o: on({ ...(c.view ?? { box: [0, 0, 1, 1], push: 0 }), ...(c.place ? { place: c.place } : {}) } as NonNullable<PlayShot["clip"]>["view"], dur, c.from ?? 0), ends: c.from !== undefined && c.durS ? c.from + c.durS : Infinity, ...(c.shown ? { on: c.shown } : {}) }] : []; });
  }
  return s.clip ? [{ key: keyOf(s.clip.src), from: 0, o: on(s.clip.view, s.dur, s.clip.fromS), ends: Math.min(s.clip.tillS ?? Infinity, s.clip.durS === null ? Infinity : s.clip.fromS + s.clip.durS) }] : [];
}

const W = 960, H = 540, FPS = 15;
/** The bars over one that is shown, on a shot its clip is on, in the shot's own seconds. */
export function barsOver(h: Pick<NameHit, "at" | "tall">, p: ReturnType<typeof clipsPlaying>[number], /** The picture on it doesn't run straight through: every place is covered for all of it. */ all = false): DrawnMark[] {
  const file = 1 / (h.tall || 0.5625), n = Math.max(2, Math.ceil(p.o.dur * FPS) + 1), r1 = (v: number): number => Math.round(v * 10) / 10;
  return (h.at ?? []).flatMap(([a, b, l, t, r, m]) => {
    const out: DrawnMark[] = [];
    let run: { from: number; path: number[]; rx: number; ry: number; up: number } | null = null;
    const close = (till: number): void => { if (run) { const q = run.path, still = q.every((v, i) => Math.abs(v - q[i % 3]) < (i % 3 === 2 ? 0.002 : 0.15)); out.push({ shape: "cover", at: r3(run.from + p.from), till: r3(till + p.from), fps: FPS, path: still ? q.slice(0, 3) : q, rx: r1(run.rx), ry: r1(run.ry), lines: [], side: [1, 1] }); } run = null; };
    for (let k = 0; k < n; k++) {
      /* A file that has run out stands on its last picture. */
      const at = Math.min(p.o.dur, k / FPS), s = Math.min(secondOf(p.o, at), p.ends - 0.04);
      if (!all && (s < a - 0.02 || s > b + 0.02)) { close(at); continue; }
      const [x, y, up] = onto(p.o, s, file, (l + r) / 2, (t + m) / 2), [px, py, z] = moved(p.o, at / Math.max(0.1, p.o.dur), x, y);
      if (!run) run = { from: at, path: [], up: up * z, /* A little over the edges of it: letters go below their line, and a place is known to within a little. */ rx: ((r - l) * file * up * z * H) / 2 + 5, ry: (((m - t) * up * z * H) / 2) * 1.25 + 4 };
      run.path.push(r1(px * W), r1(py * H), Math.round(((up * z) / run.up) * 1000) / 1000);
    }
    close(p.o.dur + 0.1);
    return out.flatMap((x) => (p.on ?? [[-1, Infinity]]).flatMap(([u, v]): DrawnMark[] => {
      const at = Math.max(x.at, u), till = Math.min(x.till, v), skip = Math.max(0, Math.round((at - x.at) * FPS));
      const path = x.path.length > 3 ? x.path.slice(Math.min(skip, x.path.length / 3 - 1) * 3) : x.path, grown = path[2] / x.path[2];
      return till > at ? [{ ...x, at, till, path, rx: r1(x.rx * grown), ry: r1(x.ry * grown) }] : [];
    }));
  });
}

/** The film with its names out of it: a tone over each that is said, a bar over each that is shown, where somebody said yes. Nothing else is changed. */
export function withNamesOut(all: PlayShot[], out: { names: readonly KeptOut[]; hits: readonly NameHit[] } | undefined): PlayShot[] {
  if (!out?.names.length) return all;
  /* Written out under a voice, or as the picture itself, it would be read where it was bleeped. */
  const shots = all.map((s) => ((s.captions || s.kinetic) && s.sound.text && saysName(s.sound.text, out.names) ? { ...s, sound: { ...s.sound, text: withoutNames(s.sound.text, out.names) } } : s)), yes = out.hits.filter((h) => h.answer === "yes");
  if (!yes.length) return shots;
  const by = new Map<string, NameHit[]>();
  for (const h of yes) by.set(h.key, [...(by.get(h.key) ?? []), h]);
  const heard = (key: string, a: number, b: number): NameHit[] => (by.get(key) ?? []).filter((h) => h.kind === "said" && h.from - BLEEP_BEFORE_S < b && h.till + BLEEP_AFTER_S > a);
  const shownIn = (key: string, a: number, b: number): boolean => (by.get(key) ?? []).some((h) => h.kind === "seen" && h.from < b + 0.1 && h.till > a - 0.1);
  return shots.map((s) => {
    let out = s;
    const on = clipsPlaying(s), odd = Boolean(s.stutter);
    const bars = on.flatMap((p) => (by.get(p.key) ?? []).filter((h) => h.kind === "seen").flatMap((h) => barsOver(h, p, odd && h.from < p.o.from + p.o.dur * p.o.rate && h.till > p.o.from)));
    /* Under everything else that is drawn: a ring or a title stays readable. */
    if (bars.length) out = { ...out, marks: [...bars, ...(out.marks ?? [])] };
    if (s.clip?.sound && on[0]) {
      const c = s.clip, key = on[0].key, from = c.fromS, mine = heard(key, from, from + s.dur).map((h): [number, number] => [r3(Math.max(0, h.from - BLEEP_BEFORE_S - from)), r3(Math.min(s.dur, h.till + BLEEP_AFTER_S - from))]).filter(([a, b]) => b > a);
      if (mine.length) out = { ...out, clip: { ...c, bleep: joined([...(c.bleep ?? []), ...mine]) } };
      /* Its sound under the shots either side can't be bleeped there, so it isn't carried where the name is in it. */
      if (s.lead && heard(key, from - s.lead, from).length) { const { lead: _l, ...rest } = out; out = rest as PlayShot; }
      if (s.tail && heard(key, from + s.dur, from + s.dur + s.tail).length) { const { tail: _t, under: _u, ...rest } = out; out = rest as PlayShot; }
    }
    /* Nor is the last shot's picture held or dissolved over this one's start, where its bar isn't. */
    if (s.mix && shownIn(s.mix.src.replace(/^\/media\//, "").replace(/\?.*$/, ""), s.mix.from, s.mix.from + s.mix.dur)) { const { mix: _m, ...rest } = out; out = rest as PlayShot; }
    return out;
  });
}
/** Moments that touch, made one: a tone doesn't start again in the middle of a word. */
export function joined(spans: ReadonlyArray<[number, number]>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const [a, b] of [...spans].sort((x, y) => x[0] - y[0])) { const was = out.at(-1); if (was && a <= was[1] + 0.02) was[1] = Math.max(was[1], b); else out.push([a, b]); }
  return out;
}

/** The name in what the person wrote themselves, which nothing here changes: their own lines, and words that are on the screen. */
export function namesWritten(shots: readonly PlayShot[], names: readonly KeptOut[]): Array<{ ref: string; n: number; how: "said" | "shown"; text: string }> {
  return shots.flatMap((s, k) => {
    const ref = `${s.section}:${s.shot - 1}`, on = [...(s.notes ?? []).map((n) => n.text), s.credit, s.speaker?.name, s.speaker?.sub, ...(s.marks ?? []).flatMap((m) => m.lines), ...(s.montage?.cuts ?? []).map((c) => c.credit), s.montage?.credits].filter((t): t is string => Boolean(t) && saysName(t!, names));
    return [...(s.sound.mode === "vo" && s.sound.text && (saysName(s.sound.text, names) || s.sound.text.includes(NAME_OUT)) ? [{ ref, n: k + 1, how: "said" as const, text: s.sound.text }] : []), ...[...new Set(on)].map((text) => ({ ref, n: k + 1, how: "shown" as const, text }))];
  });
}
