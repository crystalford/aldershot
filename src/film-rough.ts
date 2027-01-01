/** The shots a browser can only play roughly, by what is on them. The finished copy of each is src/film-looks.ts. Pure. */
import { montageCuts } from "./film-montage.ts";
import type { PlayShot } from "./film-player.ts";

/** Cuts nearer together than this land late in a browser. */
export const FAST_S = 1.6;

/** What on this shot the page can only play roughly, in a few words, or null where it plays it as it will come out. */
export function whyRough(s: PlayShot): string | null {
  if (s.scene || !s.section) return null;
  const m = s.montage, vids = m?.cuts.filter((c) => c.video) ?? [];
  if (m?.together && vids.length > 1) return "several clips at once";
  if (vids.length) { const at = [...montageCuts(s.dur, m!.cuts.length, m!.edges), s.dur]; if (at.slice(1).some((t, i) => t - at[i] < FAST_S)) return "fast cuts"; }
  const clip = s.look === "clip" ? s.clip : null;
  if ([clip?.view, ...vids.map((c) => c.view)].some((v) => v?.rate !== undefined && v.rate !== 1)) return "a change of speed";
  if (clip && s.stutter) return "a stutter";
  if (clip && s.rewind) return "a run back";
  if (clip && s.cutout) return "somebody cut out of their clip";
  const held = [clip?.view, ...vids.map((c) => c.view)].filter((v) => v?.hold);
  if (held.length) return held.every((v) => v!.hold!.z) ? "going in close" : "a face held still";
  return null;
}
