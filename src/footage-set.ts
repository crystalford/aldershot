/**
 * A CUT'S FOOTAGE SET, BUILT IN ONE PLACE.
 *
 * "One footage set, one engine: everything in the room calls the same
 * compute()." The set is the pool's moments with two things read onto them
 * that the pool's rows don't carry: which are the lesser copy of another
 * (src/copies.ts), and how each sounds (src/moment-sound.ts). Six places
 * build a set; a place that built one without either would compute a
 * different cut from the same rules, and say nothing. So they all build it
 * here, and test/footage-set.test.ts reads src/ for a `toFootageSet` called
 * anywhere else.
 */

import type { Env } from "./env.ts";
import { copyRead, type CopyWhy } from "./copies.ts";
import type { MomentSound } from "./intensity.ts";
import { momentSounds } from "./moment-sound.ts";
import { RETOLD_TAG, retellings } from "./retold.ts";
import { toFootageSet, type FootageSet } from "./rules.ts";

export interface PoolMoment {
  id: string;
  source_id: string;
  start_ms: number;
  end_ms: number;
  quote: string;
  thread_name?: string | null;
  heat?: number | null;
}

export interface CutFootage {
  set: FootageSet;
  /** Why each lesser copy is one. */
  copies: Map<string, CopyWhy>;
  /** How many other videos of the pool each moment is also in. */
  shared: Map<string, number>;
  /** How each moment sounds, where its video's sound is measured. */
  sounds: Map<string, MomentSound>;
}

export async function footageSetFor(env: Pick<Env, "DB" | "MEDIA">, userId: string, pool: PoolMoment[]): Promise<CutFootage> {
  const copies = await copyRead(env.DB, userId, pool);
  const sounds = await momentSounds(env, pool);
  /* And which say again what a better telling says ("Say it once", src/retold.ts). */
  const retold = retellings(pool);
  const tags = retold.size ? (m: { id: string; quote: string; heat?: number | null }) => (retold.has(m.id) ? [...copies.tags(m), RETOLD_TAG] : copies.tags(m)) : copies.tags;
  return { set: toFootageSet(pool, tags, (id) => sounds.get(id)), copies: copies.why, shared: copies.shared, sounds };
}
