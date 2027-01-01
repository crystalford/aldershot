/**
 * A LINE AS CAPTIONS (decision 135), the same in the player, the file and the
 * subtitle file, which each asks this.
 *
 * A sentence is a caption, and one too long for that is shared out evenly over
 * as few as it takes, turning where it pauses if it can. Filling each one to
 * its end left a word by itself on the picture: "They were too sad, or too
 * late, or too", and then "angry."
 */
export interface Cue { a: number; b: number; text: string }

/**
 * HOW THEY LOOK (decision 233). The usual are big, on a dark bar, for a phone
 * with the sound off. Quiet ones are small and low with nothing behind them,
 * for a video to be listened to, whose words are there if somebody needs them.
 */
export const CAPS_LOOKS = ["usual", "quiet"] as const;
export type CapsLook = (typeof CAPS_LOOKS)[number];
export const isCapsLook = (v: unknown): v is CapsLook => (CAPS_LOOKS as readonly unknown[]).includes(v);
export const CAPS_NAME: Record<CapsLook, string> = { usual: "Big, on a dark bar", quiet: "Small and low" };
/** The size of a letter and how far up they are, as shares of the picture's width and height: the page's and the encoder's (container/render.mjs, writeAssFile). */
export const CAPS_AT: Record<CapsLook, { size: number; up: number }> = { usual: { size: 0.031, up: 0.09 }, quiet: { size: 0.02, up: 0.055 } };

/** The most letters in one caption. */
export const CAPTION_LETTERS = 42;
/** What a turn at a comma is worth, against captions of uneven length. */
const PAUSE_WORTH = 100;

/** One sentence in as few captions as it takes, as even as they come. A word longer than a caption is one of its own. */
export function captionLines(sentence: string): string[] {
  const ws = sentence.split(" ").filter(Boolean), long = (i: number, j: number) => ws.slice(i, j).join(" ").length, takes = (i: number, j: number) => j === i + 1 || long(i, j) <= CAPTION_LETTERS;
  let n = 0;
  for (let i = 0; i < ws.length; n++) { let j = i + 1; while (j < ws.length && takes(i, j + 1)) j++; i = j; }
  if (n < 2) return ws.length ? [ws.join(" ")] : [];
  const even = (long(0, ws.length) - (n - 1)) / n;
  /* best[j]: the words up to j in k captions, what that costs and where the last of them starts. */
  let best = new Map<number, { cost: number; from: number[] }>([[0, { cost: 0, from: [] }]]);
  for (let k = 0; k < n; k++) {
    const next = new Map<number, { cost: number; from: number[] }>();
    for (const [i, b] of best)
      for (let j = i + 1; j <= ws.length && takes(i, j); j++) {
        const cost = b.cost + (long(i, j) - even) ** 2 - (j < ws.length && /[,;:—–]["”’)]*$/.test(ws[j - 1]) ? PAUSE_WORTH : 0), had = next.get(j);
        if (!had || cost < had.cost) next.set(j, { cost, from: [...b.from, i] });
      }
    best = next;
  }
  const from = best.get(ws.length)!.from;
  return from.map((i, k) => ws.slice(i, from[k + 1] ?? ws.length).join(" "));
}

/** One line as captions between `a` and `b` seconds: a sentence at a time, each timed by its share of the characters. */
export function cues(text: string, a: number, b: number): Cue[] {
  const chunks = String(text).replace(/\s+/g, " ").trim().split(/(?<=[.?!…])\s+/).flatMap(captionLines);
  const total = chunks.reduce((n, c) => n + c.length, 0) || 1;
  let t = a;
  return chunks.map((c) => { const d = ((b - a) * c.length) / total, cue = { a: t, b: t + d, text: c }; t += d; return cue; });
}

/** A shot's captions, counted from its start: over by its last word, and never on into the next shot (a line cut into can have a breath of less than nothing). */
export const shotCues = (s: { captions: boolean; dur: number; breath?: number; sound: { text: string } }): Cue[] =>
  s.captions && s.sound.text.trim() ? cues(s.sound.text, 0, s.dur - Math.max(0, s.breath ?? 0)) : [];
