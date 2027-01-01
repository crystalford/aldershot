/**
 * A RECORDING, MADE INTO A VIDEO (decision 217): you recorded yourself or your
 * screen, and it is laid out by what you said, a sentence or two to a shot, so
 * it is edited like anything else here: take a shot out, trim it, put words
 * on it. Nothing is rewritten and nothing is added.
 *
 * OF YOU, a pause longer than a breath is left out. OF YOUR SCREEN, it isn't:
 * something may be happening in it, so it is a shot of its own, and the zoom
 * goes to where (src/screen-zoom.ts).
 */
import { CUE_MOST_S, tenths } from "./film-cues.ts";

export interface Heard { from: number; to: number; text: string }

/** A shot goes on to the end of a sentence once it is this long, and no longer than the second whatever is being said. */
const ENOUGH_S = 5, LONG_S = 16;
/** A pause longer than this is left out of a recording of you; and how much is kept either side of it. */
const PAUSE_S = 1.2, IN_S = 0.2, OUT_S = 0.35;
/** A quiet stretch of a screen this long is a shot of its own. */
const QUIET_S = 3;

const plain = (t: string): string => t.replace(/["\u201c\u201d]/g, "'").replace(/[[\]|]/g, " ").replace(/\s+/g, " ").trim();

export function recordedScript(r: { title: string; url: string; kind: "camera" | "screen"; secs: number; heard: readonly Heard[] }): string {
  const name = plain(r.title).slice(0, 100) || "Recording", what = r.kind === "screen" ? "My screen" : "Me", out: string[] = [`# ${name}`];
  /* A quiet shot is whole seconds. What is left over goes to the words after it, so nothing is lost or shown twice. Answers where it got to. */
  const quiet = (a: number, b: number): number => {
    let s = a;
    while (b - s >= 1) { const n = Math.min(CUE_MOST_S, Math.floor(b - s + 0.001)); out.push(`[quiet: ${what} | ${r.url} | ${tenths(s)}-${tenths(s + n)} | me | free | own sound | ${n} seconds]`); s += n; }
    return s;
  };
  const groups: Heard[] = [];
  for (const h of r.heard) {
    const text = plain(h.text);
    if (!text || !(h.to > h.from)) continue;
    const g = groups.at(-1), long = g ? g.to - g.from : 0;
    if (g && h.from - g.to <= PAUSE_S && !(long >= ENOUGH_S && /[.!?…]$/.test(g.text)) && h.to - g.from <= LONG_S) { g.to = h.to; g.text += ` ${text}`; }
    else groups.push({ from: h.from, to: h.to, text });
  }
  let at = 0;
  groups.forEach((g, k) => {
    const next = groups[k + 1]?.from ?? r.secs, before = g.from - at;
    let from = g.from;
    if (r.kind === "screen") from = before >= QUIET_S ? quiet(at, g.from) : at;
    else from = Math.max(at, g.from - IN_S);
    const to = r.kind === "screen" ? (next - g.to >= QUIET_S ? g.to : next) : next - g.to <= PAUSE_S ? next : Math.min(next, g.to + OUT_S);
    out.push(`"${g.text}"\n[clip: ${what} | ${r.url} | ${tenths(from)}-${tenths(to)} | me | free | own sound]`);
    at = to;
  });
  if (r.kind === "screen" ? r.secs - at >= QUIET_S : !groups.length) quiet(at, r.secs);
  return out.join("\n\n");
}
