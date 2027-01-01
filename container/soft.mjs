/**
 * INTO FOCUS, AND OUT OF IT (src/film-soft.ts, decision 231), as the encoder
 * does it: one blur whose strength is told to it again for each frame, by a
 * file of commands. Both of its directions are told: the up-and-down one stays
 * where it started otherwise.
 */
const num = (n) => typeof n === "number" && Number.isFinite(n);
/** The same sum as src/film-soft.ts, softnessAt. */
export const softnessAt = (t, s) => {
  const x = Math.max(0, Math.min(1, (t - s.from) / Math.max(0.01, s.till - s.from))), e = x * x * (3 - 2 * x);
  return s.way === "in" ? 1 - e : e;
};
/** Read off the plan, or null where it isn't one. */
export const softAsk = (v) => (v && typeof v === "object" && (v.way === "in" || v.way === "out") && num(v.from) && num(v.till) && v.from >= 0 && v.till > v.from ? { way: v.way, from: v.from, till: v.till, wide: num(v.wide) ? Math.max(0.001, Math.min(0.05, v.wide)) : 0.016 } : null);
/** What the blur is told and when, at `fps` for a picture `w` wide, until it is done turning; and the strength it starts at. */
export function softCommands(s, fps, w, wide) {
  const frames = Math.ceil(s.till * fps) + 2, least = 0.05, at = (k) => Math.max(least, softnessAt((k + 0.5) / fps, s) * w * wide);
  let was = at(0);
  const lines = [], first = was;
  for (let k = 1; k < frames; k++) {
    const now = at(k);
    /* Half a frame early, so a time rounded down still lands on its frame. */
    if (Math.abs(now - was) > 0.01) { const t = ((k - 0.5) / fps).toFixed(4), v = now.toFixed(3); lines.push(`${t} gblur sigma ${v}, gblur sigmaV ${v};`); was = now; }
  }
  return { first: first.toFixed(3), text: lines.join("\n") };
}
