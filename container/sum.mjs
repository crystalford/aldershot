/**
 * A LONG SUM, WRITTEN SO FFMPEG WILL READ IT.
 *
 * ffmpeg reads `a+b+c+d` as ((a+b)+c)+d: one step deeper for every term. The
 * one in Debian since its last security update gives up at a hundred deep, and
 * says "Cannot allocate memory", which is not what happened. A face held still
 * for ten seconds is a hundred and fifty terms. It failed on the owner's own
 * video every time it was tried, on a machine with eight gigabytes free (1 Jan
 * 2027); the older ffmpeg this is developed on reads it without a word.
 *
 * So the terms are added in pairs, and the pairs in pairs: a thousand of them
 * are ten deep.
 */
export const DEEPEST = 100;
export function sum(terms) {
  let t = terms.map(String);
  if (!t.length) return "0";
  while (t.length > 1) t = Array.from({ length: Math.ceil(t.length / 2) }, (_, i) => (2 * i + 1 < t.length ? `(${t[2 * i]}+${t[2 * i + 1]})` : t[2 * i]));
  return t[0];
}

/** Which of a run of expressions is in force at `t`: each but the last until its `till`. Halved and halved again, for the same reason as the sums. */
export function choose(runs) {
  if (runs.length === 1) return runs[0].is;
  const m = Math.floor(runs.length / 2);
  return `if(lt(t,${runs[m - 1].till}),${choose(runs.slice(0, m))},${choose(runs.slice(m))})`;
}

/** How deep ffmpeg would find an expression, as its own reader nests it (libavutil/eval.c): for the tests, since the ffmpeg they run on may not mind. */
export function depthOf(expr) {
  let i = 0;
  const s = expr.replace(/\s+/g, "").replace(/\\,/g, ","), two = (a, b) => Math.max(a, b) + 1;
  const chain = (next, ops) => () => { let d = next(); while (ops.includes(s[i]) && i < s.length) { i++; d = two(d, next()); } return d; };
  const primary = () => {
    if ("+-".includes(s[i])) { i++; return primary(); }
    if (s[i] === "(") { i++; const d = seq(); i++; return d; }
    const word = /^[\w.]+/.exec(s.slice(i))?.[0];
    if (!word) throw new Error(`not read at ${i}: ${s.slice(i, i + 20)}`);
    i += word.length;
    if (s[i] !== "(") return 1;
    let d = 0;
    do { i++; d = Math.max(d, seq()); } while (s[i] === ",");
    i++;
    return d + 1;
  };
  const power = chain(primary, "^"), term = chain(power, "*/"), add = chain(term, "+-"), seq = chain(add, ";"), d = seq();
  if (i < s.length) throw new Error(`not read at ${i}: ${s.slice(i, i + 20)}`);
  return d;
}
