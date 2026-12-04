/**
 * WHERE A GHOST SITS IN THE CUT — the canvas's Cut lens, where a clip from
 * outside is a row of its thread (design/canvas/footage.js: an EXT clip
 * carries a `strand`, and compute() runs it with that strand's moments, after
 * them, before the space to camera that closes the thread).
 *
 * The canvas's finds are sample data and each names its strand. Here a find
 * is a row of Scout's ledger: its words, checked against the source, and
 * nothing that says which of the person's threads it belongs with. So the
 * thread is worked out, each time the cut is read, from the one thing both
 * sides have — what is said:
 *
 *   a find sits in the thread of the cut that says the most of what it says.
 *
 * Measured by the words retriever the library is searched with (src/bm25.ts),
 * over the cut's threads as its documents: a thread's name and the lines of
 * it that are in the cut. Rarity counts the way it does there, so "kettle"
 * decides and a word every thread says doesn't. The words the two share come
 * back as the reason, which the row says — reasons, not scores (invariant 3).
 *
 * WHEN IT DOESN'T KNOW, IT DOESN'T PLACE. No thread says any of the find's
 * words, or two say them equally: the ghost stays after the cut, where every
 * ghost stood before this, rather than in a thread picked by the order the
 * threads happen to come in. And only a cut that runs by thread has a place
 * to give — in recorded order the canvas groups by video, and a find's video
 * is its own, at the end.
 *
 * DERIVED, NEVER STORED (invariant 1). A ghost's durable record is its
 * mission row (src/scout-external.ts); its place is a reading of the cut as
 * it stands, so a rule that reshapes the cut moves the ghost with its thread
 * and nothing has to be rewritten. That is also why it is not a beat: a
 * cut's beats are deleted and written again on every change (putBeats), and
 * a ghost kept there would be an outcome every one of those writers had to
 * remember to carry.
 *
 * It says the same words as the thread; it may not make the same point. A
 * find that makes the point in other words stays after the cut until
 * placement can read meaning (12-DEFERRED.md).
 */
import { bm25, tokens } from "./bm25.ts";
import type { BlockLike, PoolMoment } from "./cut-threads.ts";
import type { Order } from "./rules.ts";

export interface GhostPlace {
  /** The index of the block the ghost comes after: the last line of its thread in the cut. */
  after: number;
  /** The thread's name, as the person's library has it. */
  thread: string;
  /** Up to three words the find and the thread both say, in the find's order. */
  says: string[];
}

/** Where each ghost sits, by ledger id. A ghost with no entry stays after the cut. */
export function placeGhosts(
  blocks: Array<BlockLike & { text: string }>,
  momentOf: Map<string, PoolMoment>,
  ghosts: Array<{ ledgerId: string; quote: string }>,
  ord: Order,
): Record<string, GhostPlace> {
  if (!ghosts.length || (ord !== "strand" && ord !== "open")) return {};

  /* The cut's threads: what each says in this cut, and its last line here. */
  const threads = new Map<string, { name: string; text: string[]; last: number }>();
  blocks.forEach((b, i) => {
    if (b.origin !== "footage" || b.struck) return;
    const name = momentOf.get(b.id)?.thread_name?.trim();
    if (!name) return;
    const t = threads.get(name) ?? { name, text: [name], last: i };
    t.text.push(b.text);
    t.last = i;
    threads.set(name, t);
  });
  const docs = [...threads.values()];
  if (!docs.length) return {};

  const out: Record<string, GhostPlace> = {};
  for (const g of ghosts) {
    const ranked = bm25(docs, g.quote, (d) => d.text.join(" "));
    if (!ranked.length) continue;
    /* Two threads say it equally: nothing here can choose between them. */
    if (ranked.length > 1 && ranked[0].score === ranked[1].score) continue;
    const said = new Set(ranked[0].matched);
    out[g.ledgerId] = {
      after: ranked[0].item.last,
      thread: ranked[0].item.name,
      says: [...new Set(tokens(g.quote))].filter((t) => said.has(t)).slice(0, 3),
    };
  }
  return out;
}
