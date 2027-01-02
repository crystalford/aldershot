/**
 * THE CUT IN NUMBERS (decision 287): how often the picture changes, where one
 * stays too long, and what is used twice. All of it is worked out from the
 * cut, so it is there at once and nothing is made to find it.
 *
 * From the director upgrade, 2 Jan 2027: an AI says an edit worked nine times
 * in ten, and cuts slower than an editor does. It can't see that it has; it
 * can be told. These say what is, and never what it should be: how fast a
 * video moves is its treatment's to say (src/film-treatment.ts).
 */
import { layersSay } from "./film-layers.ts";
import { montageCuts } from "./film-montage.ts";
import { shotsNow } from "./film-player.ts";
import { numbered } from "./film-see.ts";
import type { FilmNow } from "./film-store.ts";
import { fmt } from "./rules.ts";

export interface Hold { n: number; title: string; /** Seconds the longest picture on it stays. */ hold: number; /** How many pictures it has, one after another. */ pictures: number; dur: number; /** Somebody is heard talking in it. */ talks: boolean }
/** Every shot, and how long a picture stays on it. Clips on at once are one picture. */
export function holdsIn(now: FilmNow): Hold[] {
  return numbered(now).flatMap(({ n, title, play }) => {
    if (!play) return [];
    const starts = play.montage && !play.montage.together ? montageCuts(play.dur, play.montage.cuts.length, play.montage.edges) : [0];
    return [{ n, title, hold: Math.max(...starts.map((a, k) => (starts[k + 1] ?? play.dur) - a)), pictures: starts.length, dur: play.dur, talks: play.sound.mode === "sync" }];
  });
}

/** Shots that play footage an earlier one has played: the same file, over the same stretch of it by more than half a second. Two parts of one speech are two things. */
export function twiceIn(now: FilmNow): Array<{ n: number; of: number }> {
  const used: Array<{ n: number; key: string; from: number; to: number }> = [], out: Array<{ n: number; of: number }> = [];
  for (const { n, section, i, play } of numbered(now)) {
    if (!play) continue;
    for (const c of now.clips.filter((x) => x.ref.section === section && x.ref.i === i)) {
      const from = c.fromMs / 1000, to = from + play.dur / (play.montage && !play.montage.together ? Math.max(1, play.montage.cuts.length) : 1);
      const had = used.find((u) => u.key === c.key && u.n !== n && Math.min(u.to, to) - Math.max(u.from, from) > 0.5);
      if (had && !out.some((x) => x.n === n)) out.push({ n, of: had.n });
      used.push({ n, key: c.key, from, to });
    }
  }
  return out;
}

const r1 = (n: number): number => Math.round(n * 10) / 10, each = (d: number, p: number): string => `${r1(d / p)} seconds`;
/** A section has to be this long before an average of it says anything. */
const SECTION_LEAST = 3;
/** Said to a connected chat, with what its music’s layers are waiting for (src/film-layers.ts). "" for a video with nothing much in it. */
export const numbersSay = (now: FilmNow): string => [cutSay(now), layersSay(shotsNow(now), now.layers ?? [])].filter(Boolean).join("\n");
function cutSay(now: FilmNow): string {
  const held = holdsIn(now), pictures = held.reduce((a, h) => a + h.pictures, 0), total = held.reduce((a, h) => a + h.dur, 0);
  if (pictures < 4 || !total) return "";
  const by = new Map<string, Hold[]>();
  for (const h of held) by.set(h.title, [...(by.get(h.title) ?? []), h]);
  const sections = [...by].filter(([, hs]) => hs.length >= SECTION_LEAST).map(([t, hs]) => ({ t, s: hs.reduce((a, h) => a + h.dur, 0), p: hs.reduce((a, h) => a + h.pictures, 0) })).sort((a, b) => b.s / b.p - a.s / a.p);
  const slow = sections[0], fast = sections.at(-1), long = [...held].sort((a, b) => b.hold - a.hold).slice(0, 3), twice = twiceIn(now);
  return [
    `The cut, measured: ${pictures} pictures in ${fmt(total)}, each on for ${each(total, pictures)} on average.`,
    slow && fast && slow !== fast && slow.s / slow.p > (fast.s / fast.p) * 1.2 ? `The slowest section is “${slow.t}”, ${each(slow.s, slow.p)} a picture; the quickest is “${fast.t}”, ${each(fast.s, fast.p)}.` : "",
    `The pictures that stay longest: ${long.map((h) => `shot ${h.n}, ${r1(h.hold)} seconds${h.talks ? " of somebody talking" : ""}`).join("; ")}.`,
    twice.length ? `The same footage is on ${twice.slice(0, 8).map((x) => `shot ${x.n} and shot ${x.of}`).join("; ")}.` : "",
    "These are numbers, and whether it works is for the person watching.",
  ].filter(Boolean).join(" ");
}
