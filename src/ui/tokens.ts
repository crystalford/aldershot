/**
 * Design tokens — lifted verbatim from design/Aldershot.dc.html and cross-checked
 * against docs/archive/handoff-v2/02-DESIGN-SYSTEM.md.
 *
 * These are COPIED VALUES, not a derived palette. The previous build of this
 * product failed review because dozens of small substitutions (a rounded font
 * size, a near-miss grey, a library's icon set) accumulated into a different
 * product. See docs/archive/handoff-v2/PROMPTING-NOTES.md.
 *
 * Rule: if a hex code or px value appears in the built app, it must be
 * greppable back to the prototype. scripts/check-tokens.sh enforces that no
 * raw hex escapes into a page module without coming through here.
 */

/** Surface colours. */
export const C = {
  canvas: "#101013",
  surface: "#17171B",
  raised: "#1A1A1F",
  pill: "#232329",
  active: "#2E2E36",
  ink: "#ECECF1",
  /** Ink at reduced alpha. The prototype uses these exact three steps. */
  ink70: "rgba(236,236,241,0.7)",
  ink45: "rgba(236,236,241,0.45)",
  ink32: "rgba(236,236,241,0.32)",
  hairline: "rgba(255,255,255,0.06)",
} as const;



/**
 * Accents. Each means exactly one thing and is never decorative
 * (02-DESIGN-SYSTEM.md). Used for the composition bar, stage pills, and the
 * wordmark's lead bar.
 */
export const ACCENT = {
  /** your voice, progress, attention */
  gold: "#8FB4FF",
  /** clips, kept, success */
  green: "#5EC98F",
  /** another source, info */
  cyan: "#5EB8C9",
  /** generated / made for you */
  violet: "#B08CD4",
  /** record, error, destructive */
  red: "#E06A6A",
} as const;

export type AccentName = keyof typeof ACCENT;

/**
 * THE NEW COLOURS, ONE JOB EACH (decision 177). They come in a page at a
 * time; ACCENT above is what a page not yet moved still wears.
 *
 * Red, green, blue and yellow were the owner's. Their lightness is stepped on
 * purpose, so two of them side by side differ in more than hue: ACCENT's
 * blue, cyan and violet were a third as far apart. A colour says what a thing
 * IS. Whether it is done, chosen or next is said in words, white and grey.
 */
export const HUE = {
  /** What the person says. */
  voice: "#4F99F9",
  /** Any other sound: a clip's own, somebody's recording. */
  sound: "#3CDE93",
  /** Recording, or something wrong. */
  red: "#F54651",
  /** Words on the screen. A lemon, a long way from amber. */
  words: "#F1E84B",
} as const;

/**
 * What a surface becomes under the cursor.
 *
 * The prototype specifies 161 hover and focus states; the build had 14,
 * because the product is server-rendered INLINE styles and inline styles
 * cannot express :hover. They were not dropped by choice — they had nowhere
 * to live. So the whole product sat inert under the cursor, which is most of
 * why it read as less finished than the design it was built from.
 *
 * These are the prototype's own values, counted from it rather than chosen
 * here: `background:#2E2E36` appears 78 times, `color:#ECECF1` 65, the row
 * lift 18, the destructive red 10, the white 4. Six rules for the whole
 * product, which is why it feels like one thing.
 */
export const HOVER = {
  /** A pill or chip lifts. C.pill -> C.active, the prototype's commonest rule. */
  pill: C.active,
  /** Dim text goes to full ink. */
  ink: C.ink,
  /** A card or row, barely — between C.surface and C.raised, and neither. */
  surface: "#1C1C21",
  /** The one primary button on a page, at its brightest. */
  primary: "#FFFFFF",
  /** Delete, remove, sign out. */
  danger: ACCENT.red,
  /** Gold, brightened — "your voice", progress, attention. */
  gold: "#B9D0FF",
} as const;

/** Accent backgrounds are always the accent at 0.14 alpha with the accent as text. */
export function accentBg(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},0.14)`;
}

/**
 * The wordmark's lead-bar colour per surface, and therefore the only
 * per-surface theming in the product. Copied from the prototype's `markLead`
 * map (Aldershot.dc.html) — note `cut` and `projects` share green, `home` and
 * `essay` share gold.
 */
/**
 * THE WORDMARK'S THREE BARS: one colour at a time, fading from the first bar
 * to the last, a different one each visit and stepped on hover. It is the
 * product's one piece of play, not a status light, and it is never more than
 * three bars or more than one colour (the owner, 29 Dec: "the aldershot logo
 * should only be 3 … sometimes it would be greyscale, sometimes red,
 * sometimes blue etc (and they faded)").
 */
export const MARK_PALETTE = [C.ink, HUE.red, HUE.voice, HUE.sound, HUE.words] as const;

/** What the server paints before the client knows where the cycle is. */
export const MARK_LEAD_DEFAULT = MARK_PALETTE[0];

/** Radii. Tight — fully round pill buttons were explicitly rejected. */
export const RADIUS = {
  pill: "5px",
  button: "5px",
  input: "7px",
  card: "9px",
  composer: "12px",
} as const;

/** Type. No italics, no serif, anywhere. */
export const FONT = {
  ui: "'Instrument Sans',sans-serif",
  mono: "'IBM Plex Mono',monospace",
} as const;

/** The sizes actually used in the design. Do not round these. */
export const SIZE = {
  pageTitle: "24px",
  wordmark: "15.5px",
  /** A block's own words in the editor. The prototype sets its quote at this. */
  quote: "15.5px",
  body: "13.5px",
  secondary: "12.5px",
  meta: "11px",
  pill: "10.5px",
} as const;

/**
 * The 960px width law. Every surface, no exceptions — this was fixed after
 * pages drifted to different widths in the previous build.
 */
export const LAYOUT = {
  width: "min(960px,100%)",
  /*
   * THE ROOM IS WIDER, and it is the shell that says so.
   *
   * One Take is three columns — direction at 360, the thing itself, the
   * player at 300 — and 960 cannot hold them. The law is that a PAGE never
   * declares its own width, not that every surface is 960: the shell decides,
   * which is what stops six pages drifting to six measures. Every surface not
   * yet rebuilt still gets `width` above.
   */
  room: "min(1440px,100%)",
  gutter: "clamp(24px,5vw,40px)",
  pagePad: "40px 0 96px",
} as const;
