/**
 * THE SPEED RAMP — the canvas's fourth drawn way to tell a scene
 * (design/canvas/Home.dc.html, DEVICES and `beatDraw`): "Long footage
 * compressed — months into seconds — then slowed to normal on the moment
 * that matters."
 *
 * What the canvas draws, number for number: for the first seven tenths of
 * the shot a clock races through the stretch of time the shot stands for (a
 * date when it is given a day to start on, hours minutes and seconds when
 * it isn't), a "×" figure beside it says how fast, lines streak across the
 * picture, and the plate says what is being waited through. Then it stops:
 * the clock holds on the end, the figure reads "real time", and the plate
 * says the line.
 *
 * It is a graphic, and graphics are code (invariant 8): nothing here
 * changes the speed of anybody's footage, and no file is touched.
 *
 * ONE FUNCTION DRAWS IT EVERYWHERE. `rampMarks` answers the marks of a
 * moment as SVG text, in the frame's own units (960 × 540). The player puts
 * that text in an overlay; the render ships the function's own source to
 * the encoder as the shot's `push` (src/film-render.ts), which already
 * draws a frame's moving middle thirty times a second from a function it
 * is sent. So the encoder needed no change, and the film and its file
 * cannot drift. It is self-contained for that reason: everything it uses is
 * inside it or handed to it.
 *
 * HOW LONG THE STRETCH IS comes from the person, in words ("five months",
 * "11 minutes 22 seconds"), read by `spanIn`. The same reader finds a
 * stretch of time in a scene's own lines, which is when the way is pitched
 * (src/film-pitch.ts).
 */

import { ACCENT, FONT } from "./ui/tokens.ts";

/** A speed ramp's inks and face, the same in the player and the file: the frame's white and its dim, the green that says it is running at real time, and the dark it veils the picture with. */
export const RAMP_LOOK = { ink: "#ECECF1", dim: "rgba(236,236,241,0.6)", go: ACCENT.green, veil: "#0E0E11", font: FONT.ui } as const;

/** The stretch of time a ramp stands for, and the day it starts on when its clock is a date. */
export interface Ramp {
  /** Seconds compressed into the shot. */
  span: number;
  /** UTC milliseconds: the clock runs as a date from here. Absent: it counts hours, minutes and seconds. */
  from?: number;
}

/**
 * The shots a speed ramp can be told with: a generated still or someone
 * else's shot, which it is drawn over; and a motion graphic, which it
 * takes the place of — a ramp is a graphic, and a film made from a script
 * starts as nothing else. Not a shot that plays a video of the person's
 * own, a globe, a title card or a shot of them.
 * Asked by the shot's page (what to offer), by the save (what to write) and
 * by the player (what to draw), so the three can't disagree.
 */
export const rampable = (b: { picture: { kind: string }; shape?: string }, video = false): boolean => !video && b.shape !== "globe" && ["gen", "sketch", "found", "wanted", "archive"].includes(b.picture.kind);

/** The shortest shot a ramp is taken on: under this the clock races for two seconds and is gone. A shorter shot is made this long by the rule that makes it a ramp. */
export const RAMP_LEAST_S = 8;

/** The shortest and longest stretch worth racing through: a minute, a century. */
export const RAMP_MIN_S = 60;
export const RAMP_MAX_S = 100 * 365.25 * 86400;

const NUMBER: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100,
};
const UNIT: Array<[RegExp, number, string]> = [
  [/^sec(ond)?s?$/, 1, "second"],
  [/^min(ute)?s?$/, 60, "minute"],
  [/^(hours?|hrs?)$/, 3600, "hour"],
  [/^days?$/, 86400, "day"],
  [/^weeks?$/, 7 * 86400, "week"],
  [/^months?$/, 30.4375 * 86400, "month"],
  [/^years?$/, 365.25 * 86400, "year"],
  [/^decades?$/, 3652.5 * 86400, "decade"],
];
const TENS = "twenty|thirty|forty|fifty|sixty|ninety", ONES = "one|two|three|four|five|six|seven|eight|nine";
/* The longer names first, so "twenty-five" is read whole and "an" isn't read as "a". */
const STRETCH = new RegExp(String.raw`\b(\d+(?:\.\d+)?|(?:${TENS})[ -](?:${ONES})|${Object.keys(NUMBER).sort((a, b) => b.length - a.length).join("|")})[ -]+(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|decades?)\b`, "gi");

/**
 * The first stretch of time said in these words, in seconds, with the words
 * it was said in: "five months", "11 minutes 22 seconds" (parts said one
 * after another add up). Null when none is said, or what is said is under a
 * minute or over a century.
 */
export function spanIn(text: string): { secs: number; said: string } | null {
  const found = [...String(text || "").matchAll(STRETCH)];
  for (let k = 0; k < found.length; k++) {
    let secs = 0, end = k;
    const start = found[k]!.index ?? 0;
    for (let j = k; j < found.length; j++) {
      const m = found[j]!;
      /* The next part has to follow straight on ("11 minutes 22 seconds", "2 hours and 5 minutes"). */
      if (j > k) {
        const prev = found[j - 1]!;
        const between = text.slice((prev.index ?? 0) + prev[0].length, m.index ?? 0);
        if (!/^(\s*,?\s*(and\s+)?)$/i.test(between)) break;
      }
      const n = /^\d/.test(m[1]!) ? Number(m[1]) : m[1]!.toLowerCase().split(/[ -]/).reduce((sum, w) => sum + (NUMBER[w] ?? 0), 0);
      const unit = UNIT.find(([re]) => re.test(m[2]!.toLowerCase()));
      if (!unit || !(n > 0)) break;
      secs += n * unit[1];
      end = j;
    }
    const last = found[end]!;
    if (secs >= RAMP_MIN_S && secs <= RAMP_MAX_S) return { secs: Math.round(secs), said: text.slice(start, (last.index ?? 0) + last[0].length) };
  }
  return null;
}

/** A stretch of time, said back the way a person would: "5 months", "11 minutes 22 seconds", "about 3 years". */
export function spanSays(secs: number): string {
  const n = (k: number, one: string) => `${k} ${one}${k === 1 ? "" : "s"}`;
  const s = Math.max(0, Math.round(secs));
  if (s < 3600) return [Math.floor(s / 60) ? n(Math.floor(s / 60), "minute") : "", s % 60 ? n(s % 60, "second") : ""].filter(Boolean).join(" ") || "0 seconds";
  if (s < 86400) return [n(Math.floor(s / 3600), "hour"), Math.floor((s % 3600) / 60) ? n(Math.floor((s % 3600) / 60), "minute") : ""].filter(Boolean).join(" ");
  const days = s / 86400;
  if (days < 14) return n(Math.round(days), "day");
  if (days < 60) return n(Math.round(days / 7), "week");
  if (days < 730) return n(Math.round(days / 30.4375), "month");
  return n(Math.round(days / 365.25), "year");
}

/** A day typed as 2023-11-14, as UTC milliseconds; null when it isn't one. */
export function dayOf(typed: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(typed || "").trim());
  if (!m) return null;
  const at = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const back = new Date(at);
  return back.getUTCFullYear() === Number(m[1]) && back.getUTCMonth() === Number(m[2]) - 1 && back.getUTCDate() === Number(m[3]) ? at : null;
}

/** A day, said: "14 Nov 2023". And as a date field holds it: "2023-11-14". */
export function daySays(at: number): string {
  const d = new Date(at);
  return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export const dayField = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** What a ramp is asked for with, read: the stretch in words, and the day it starts on if one was given. Null when no stretch can be read. */
export function readRamp(typed: { span?: string; from?: string }): Ramp | null {
  const span = spanIn(typed.span ?? "");
  if (!span) return null;
  const from = dayOf(typed.from ?? "");
  return { span: span.secs, ...(from !== null ? { from } : {}) };
}

/** A ramp as a stored rule may hold it: a whole number of seconds in range, and a real day if any. */
export function rampOf(v: unknown): Ramp | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.span !== "number" || !Number.isFinite(o.span) || o.span < RAMP_MIN_S || o.span > RAMP_MAX_S) return null;
  if (o.from !== undefined && (typeof o.from !== "number" || !Number.isFinite(o.from))) return null;
  return { span: Math.round(o.span), ...(typeof o.from === "number" ? { from: o.from } : {}) };
}

/** The picture the player draws a ramp's marks into, over the stage and the size of it: empty and out of sight until a ramp shot plays. */
export const rampStage = (cls: string): string => `<svg class="${cls}" viewBox="0 0 960 540" preserveAspectRatio="none" aria-hidden="true" style="display:none;position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></svg>`;

/** What the marks are drawn from: the ramp, the shot's length, its two plates, and the inks and face the frame uses. */
export interface RampShot extends Ramp {
  dur: number;
  /** What is being waited through: on the plate while the clock races. */
  label: string;
  /** The moment it stops on: on the plate once it has. */
  moment: string;
  ink: string;
  dim: string;
  go: string;
  veil: string;
  /** Nothing under it worth seeing through to (words where a picture will be): the veil is the whole background. */
  solid?: boolean;
  font: string;
}

/**
 * THE MARKS OF A MOMENT, `lt` seconds into the shot: SVG text in the
 * frame's units. Self-contained, because its source is what the encoder is
 * sent: it names nothing outside itself.
 */
export function rampMarks(m: RampShot, lt: number): string {
  const W = 960, H = 540;
  const esc = (t: string) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const hash = (k: number) => {
    const x = Math.sin(k * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  const d = Math.max(0.1, Number(m.dur) || 0.1), span = Math.max(1, Number(m.span) || 1);
  const rampEnd = Math.max(2, d * 0.7), u = Math.max(0, Math.min(1, lt / rampEnd)), held = lt >= rampEnd;
  const speed = held ? 1 : Math.max(1, Math.round((span / rampEnd) * (1 - u * 0.9)));
  const at = span * (held ? 1 : u * u);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  let clock: string;
  if (typeof m.from === "number") {
    const dt = new Date(m.from + at * 1000);
    clock = dt.getUTCDate() + " " + MON[dt.getUTCMonth()] + " " + dt.getUTCFullYear();
  } else {
    const s = Math.round(at), days = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), mi = Math.floor((s % 3600) / 60);
    const two = (v: number) => String(v).padStart(2, "0");
    clock = days ? days + (days === 1 ? " day" : " days") + (held && !h ? "" : " " + two(h) + "h") : (h ? h + "h " : "") + (h ? two(mi) : String(mi)) + "m " + two(s % 60) + "s";
  }
  const parts: string[] = [];
  parts.push('<rect width="' + W + '" height="' + H + '" fill="' + m.veil + '" opacity="' + (m.solid ? "1" : held ? "0.5" : "0.62") + '"/>');
  if (!held) {
    for (let k = 0; k < 14; k++) {
      const y = 60 + hash(k + 3) * 420;
      const x = ((lt * (300 + hash(k) * 900) + hash(k + 9) * W) % 1100) - 120;
      parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (60 + hash(k + 1) * 140).toFixed(1) + '" height="2" fill="' + m.ink + '" opacity="0.25"/>');
    }
  }
  /* The plate: what is waited through, then the moment. Wrapped by hand, since SVG text doesn't wrap. */
  const words = String(held ? m.moment || m.label : m.label || "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && (line + " " + w).length > 38) {
      lines.push(line);
      line = w;
    } else line = line ? line + " " + w : w;
  }
  if (line) lines.push(line);
  const shown = lines.slice(0, 4);
  if (lines.length > 4) shown[3] = shown[3] + "…";
  const size = held ? 34 : 26, gap = size * 1.3, top = H / 2 - ((shown.length - 1) * gap) / 2 + 12;
  shown.forEach((t, i) => {
    parts.push('<text x="' + W / 2 + '" y="' + (top + i * gap).toFixed(1) + '" text-anchor="middle" font-family="' + esc(m.font) + '" font-size="' + size + '" font-weight="' + (held ? 600 : 400) + '" fill="' + (held ? m.ink : m.dim) + '">' + esc(t) + "</text>");
  });
  parts.push('<text x="80" y="96" font-family="' + esc(m.font) + '" font-size="30" font-weight="600" fill="' + m.ink + '">' + esc(clock) + "</text>");
  parts.push('<text x="880" y="96" text-anchor="end" font-family="' + esc(m.font) + '" font-size="22" font-weight="600" fill="' + (held ? m.go : m.dim) + '">' + (held ? "real time" : "×" + speed.toLocaleString("en")) + "</text>");
  return parts.join("");
}
