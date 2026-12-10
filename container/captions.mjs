/**
 * CAPTIONS SHOWN A WORD AT A TIME: the part of it that is arithmetic, kept
 * apart from render.mjs so it can be run by a test without starting the
 * encoder's server.
 */

/**
 * One cue's words with their karaoke timings. Each word waits until it is
 * said: the time from the cue's start to the first word is a silent \\k, and
 * each word's own \\k runs to the next word's start (to its own end for the
 * last), so the highlight lands when the word does and stays lit after.
 * Hundredths of a second, as ASS counts; never negative.
 */
export function karaoke(cue, clean = (t) => String(t)) {
  const cs = (ms) => Math.max(0, Math.round(ms / 10));
  const words = cue.words.filter((x) => clean(x.w));
  let out = "";
  const lead = words.length ? cs(words[0].start_ms - cue.start_ms) : 0;
  if (lead > 0) out += `{\\k${lead}}`;
  words.forEach((x, i) => {
    const until = i + 1 < words.length ? words[i + 1].start_ms : x.end_ms;
    out += `{\\k${Math.max(1, cs(until - x.start_ms))}}${clean(x.w)}${i + 1 < words.length ? " " : ""}`;
  });
  return out;
}
