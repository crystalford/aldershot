/**
 * WHERE THE WORDS SOMEBODY SAYS AGAIN ARE, BEFORE ANYBODY HAS LOOKED (decision
 * 150). "Run it back" on three words of a ten-second clip played all ten, for
 * as long as the words hadn't been found in the sound: the machine hadn't got
 * to it, or the person's computer was off and the clip wasn't here. Found by
 * the owner's other session, 28 Dec 2026, on a film of his.
 *
 * It needn't have been looked for at all. The clip it goes back over is the one
 * just heard, and where each of its words is said is known as soon as that one
 * has been cut on its words. Where it hasn't, the words are taken to be as far
 * into the clip as they are into the line, with a little room either side,
 * which is near, and is said to be a guess on the shot's page.
 */
import { ANY, cutKey, quoteWords } from "./clip-words.ts";
import { clipOf, isPhoto, type FilmClip } from "./film-clips.ts";
import type { FilmPlan } from "./film-plan.ts";
import { placeOf } from "./film-over.ts";

/** Room left either side of words that are only taken to be there, in seconds, and before and after ones that are. */
export const GUESS_ROOM_S = 0.6;
const BEFORE = 0.08, AFTER = 0.04;

/** Which of a line's words a part of it is: the first, and how many. Null when it isn't in it. */
function spanOf(line: string, part: string): { from: number; n: number; all: string[] } | null {
  const from = placeOf(line, part);
  return from === null ? null : { from, n: quoteWords(part).filter((w) => w !== ANY).length, all: quoteWords(line) };
}
/** How far into a line a part of it starts and ends, from 0 to 1, by its letters. */
export function shareOf(line: string, part: string): [number, number] | null {
  const s = spanOf(line, part);
  if (!s) return null;
  const len = (w: string): number => (w === ANY ? 6 : w.length + 1), sum = (ws: string[]): number => ws.reduce((k, w) => k + len(w), 0), all = sum(s.all);
  return [sum(s.all.slice(0, s.from)) / all, sum(s.all.slice(0, s.from + s.n)) / all];
}
/** About how long a part of a clip's words takes, in whole seconds, for a clip that isn't here yet: its share of the clip, and the room. Never more than all of it. */
export const againSecs = (line: string, part: string, secs: number): number => {
  const s = shareOf(line, part);
  return !s || s[1] - s[0] > 0.999 ? Math.max(1, Math.ceil(secs - 0.05)) : Math.max(1, Math.min(Math.ceil(secs - 0.05), Math.ceil((s[1] - s[0]) * secs + GUESS_ROOM_S * 2)));
};

const r3 = (n: number): number => Math.round(n * 1000) / 1000;
/** A film's clips, with each that is run back and hasn't been cut on its words put on them. */
export function againsPlaced(plan: Pick<FilmPlan, "sections">, clips: FilmClip[]): FilmClip[] {
  const put = new Map<string, FilmClip>();
  for (const s of plan.sections) s.blocks.forEach((b, i) => {
    const c = clipOf(clips, { section: s.id, i }), said = b.sound.text;
    if (!c || !c.look?.again || !c.ownSound || c.words || isPhoto(c) || !said.trim()) return;
    /* What it goes back over: the last thing heard before it from the same video. */
    let was: FilmClip | null = null, line = "", dur = 0;
    for (let k = i - 1; k >= 0 && !was; k--) { const x = clipOf(clips, { section: s.id, i: k }); if (x?.ownSound && !x.look?.again && x.stock?.url === c.stock?.url && s.blocks[k].sound.text.trim()) { was = x; line = s.blocks[k].sound.text; dur = s.blocks[k].dur; } }
    const at = was && spanOf(line, said);
    if (!was || !at) return;
    /* Both start where the link says, whichever file each of them is in. */
    const shift = (c.fromMs - (was.words?.toldMs ?? was.fromMs)) / 1000, told = { toldMs: c.fromMs, toldStop: c.look.stop ?? null }, heard = was.words?.heard, first = heard?.[at.from] ?? null;
    if (heard && first !== null) {
      const next = heard.slice(at.from + at.n).find((x) => x !== null) ?? null, end = next !== null ? next - AFTER : (was.fromMs / 1000 + (was.look?.stop ?? dur));
      if (end > first + 0.15) {
        const from = at.from === 0 ? was.fromMs / 1000 : first - BEFORE;
        put.set(c.id, { ...c, fromMs: Math.round((from + shift) * 1000), look: { ...c.look, stop: r3(end - from) }, lookedFor: cutKey(said, told.toldMs, told.toldStop), words: { at: was.words!.at, ...told, mid: next !== null || was.words!.mid, heard: heard.slice(at.from, at.from + at.n).map((x) => (x === null ? null : r3(x + shift))) } });
        return;
      }
    }
    if (at.n === at.all.length) return;
    const [a, z] = shareOf(line, said)!, long = was.words?.toldStop ?? was.look?.stop ?? dur, from = Math.max(0, a * long - GUESS_ROOM_S), till = Math.min(long, z * long + GUESS_ROOM_S);
    put.set(c.id, { ...c, fromMs: c.fromMs + Math.round(from * 1000), look: { ...c.look, stop: r3(till - from) }, words: { at: c.at, ...told, mid: true, guess: true } });
  });
  return put.size ? clips.map((c) => put.get(c.id) ?? c) : clips;
}
