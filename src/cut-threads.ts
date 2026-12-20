/**
 * THE CUT, BY THREAD — the canvas's Cut lens (design/canvas/Cut.dc.html,
 * `out.groups`): when the cut runs one thread at a time, each thread opens
 * with its name, how many moments it has, and where it sits in the cut —
 * "Thread 1  Why leave  2 moments · 0:00 to 1:27".
 *
 * The canvas's cut is a list of moments. This build's cut is a list of
 * blocks — lines of transcript, and the recordings between them — so the
 * thread a block belongs to is the thread of the moment it carries:
 *   - a block from another video is a beat, and a beat names its moment
 *     (beats.clip_id), so that join is exact;
 *   - a block of this project's own video is a segment of its transcript,
 *     and the moment is the one whose midpoint falls inside it — the join
 *     the rule chips already use (src/index.ts, "AND THE SAME JOIN FOR A CUT
 *     OF ONE VIDEO").
 * A recording, or a line no moment covers, belongs to the thread it sits in.
 *
 * Headings only when they say something: the cut is in thread order (or
 * opens on one moment first, which the canvas calls "Opens on"), there are
 * at least two groups, and no thread comes round twice. That last is not a
 * nicety: a cut of one video with no rules keeps its transcript's order (its
 * blocks are the transcript's segments, moved only by hand —
 * project.block_order), and numbering "Thread 3 · The kettle" after
 * "Thread 1 · The kettle" would be the page agreeing with a rule instead of
 * with the cut. One whose rules make it is its moments in the engine's order
 * (decision 53), joined by the beat as any library cut's are, so its headings
 * show; the kitchen fixture is one. A cut in recorded order is grouped by video in
 * the canvas; here it has no headings yet, and nor does an order given by
 * hand, whose threads can come round more than once.
 *
 * Pure, so the page and the slices a long cut loads as you scroll
 * (renderBlockSlice) put the same heading over the same line.
 */
import { fmt, type Order } from "./rules.ts";

export interface ThreadHead {
  /** "Thread 2", "Opens on", or "" for what was put back by hand. */
  kicker: string;
  name: string;
  /** "2 moments · 0:00 to 1:27" — positions in the cut, not in the recording. */
  meta: string;
}

export interface PoolMoment {
  id: string;
  source_id: string;
  start_ms: number;
  end_ms: number;
  thread_name: string | null;
}

export interface BlockLike {
  id: string;
  origin: string;
  start_ms: number;
  end_ms: number;
  struck: boolean;
}

/** Which moment each block carries, by the two joins above. */
export function momentsOfBlocks(
  blocks: BlockLike[],
  pool: PoolMoment[],
  beatClip: Record<string, string>,
  ownSource: string | null,
): Map<string, PoolMoment> {
  const byId = new Map(pool.map((m) => [String(m.id), m]));
  const own = ownSource ? pool.filter((m) => m.source_id === ownSource) : [];
  const out = new Map<string, PoolMoment>();
  for (const b of blocks) {
    if (b.origin !== "footage") continue;
    const clip = beatClip[b.id];
    if (clip !== undefined) {
      const m = byId.get(String(clip));
      if (m) out.set(b.id, m);
      continue;
    }
    if (!b.id.startsWith("s:")) continue;
    const m = own.find((x) => {
      const mid = (x.start_ms + x.end_ms) / 2;
      return b.start_ms <= mid && mid <= b.end_ms;
    });
    if (m) out.set(b.id, m);
  }
  return out;
}

const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The heading over each block that starts a thread, keyed by the block's index in the cut. */
export function threadHeads(blocks: BlockLike[], momentOf: Map<string, PoolMoment>, ord: Order): Record<number, ThreadHead> {
  if (ord !== "strand" && ord !== "open") return {};
  type Group = { start: number; key: string | null; moments: Set<string>; at: number; secs: number };
  const groups: Group[] = [];
  let at = 0;
  blocks.forEach((b, i) => {
    const m = b.origin === "footage" ? momentOf.get(b.id) : undefined;
    const cur = groups[groups.length - 1];
    const key = m ? (m.thread_name?.trim() || "hand") : cur ? cur.key : null;
    let g = cur;
    if (!g || g.key !== key) {
      g = { start: i, key, moments: new Set(), at, secs: 0 };
      groups.push(g);
    }
    if (m && !b.struck) g.moments.add(String(m.id));
    const secs = b.struck ? 0 : Math.max(0, b.end_ms - b.start_ms) / 1000;
    g.secs += secs;
    at += secs;
  });
  const named = groups.filter((g) => g.key !== null);
  if (named.length < 2) return {};
  /* A thread that comes round again means the cut isn't one thread at a time, whatever the rule says. */
  if (new Set(named.map((g) => g.key)).size < named.length) return {};
  const out: Record<number, ThreadHead> = {};
  let n = 0;
  named.forEach((g, gi) => {
    const opens = ord === "open" && gi === 0;
    const hand = g.key === "hand";
    if (!opens && !hand) n += 1;
    const k = g.moments.size;
    out[g.start] = {
      kicker: opens ? "Opens on" : hand ? "" : `Thread ${n}`,
      name: hand ? "Put back by hand" : cap1(g.key!),
      meta: `${k} ${k === 1 ? "moment" : "moments"} · ${fmt(g.at)} to ${fmt(g.at + g.secs)}`,
    };
  });
  return out;
}
