/**
 * WHAT IS SEEN, WRITTEN IN THE SCRIPT (decision 77): the finished package.
 *
 * The owner, 25 Dec 2026: "for now i'm going to be doing most of the heavy
 * lifting with claude in those sessions… and then give the final script, with
 * all the links and everything already done". A script could only hold what is
 * said, so the clips that were found for it, and the second each one starts,
 * had to be put in again by hand, a shot at a time.
 *
 * A cue is a line in square brackets under the words it goes with:
 *
 *     He called the moon landing cheap science fiction.
 *     [clip: McLuhan at the lectern | https://… | 1:02-1:20 | CBC | needs permission]
 *
 * Read by rule, with no model: what it says is what the film has. The first
 * part is what is seen; the others are known by their shape, in any order. A
 * cue that can't be read is said, with its own words, and nothing is made
 * (invariant 7): it would otherwise be read out by the person as a line.
 *
 * A time in it is the person's, as one typed beside a link is, and never a
 * model's of this app's (invariant 2). Nothing is fetched here: a link is a
 * link (invariant 9).
 */
import { readLink } from "./film-crew.ts";
import { CLIPS_A_LINE, type Box, type PictureKind, type PlanBlock, type SectionRule } from "./film-plan.ts";

export type CueLink = NonNullable<SectionRule["link"]>;
export interface Cue {
  kind: Extract<PictureKind, "wanted" | "sketch" | "card" | "you">;
  what: string;
  link?: CueLink;
  /** Heard as well as seen: the words above it are the clip's own. */
  own?: true;
  /** How long it is, when it says: the stretch of the clip, or the seconds of quiet. */
  secs?: number;
}

/** What each word at the start of a cue means. Several a thing, since a person writes the one that comes. */
const KINDS: Record<string, Cue["kind"]> = {
  clip: "wanted", video: "wanted", footage: "wanted", film: "wanted", photo: "wanted", picture: "wanted", image: "wanted", archive: "wanted",
  draw: "sketch", drawing: "sketch", diagram: "sketch", map: "sketch", chart: "sketch", animation: "sketch",
  card: "card", title: "card", text: "card",
  me: "you", camera: "you",
};
const QUIET = new Set(["quiet", "silence", "pause", "music"]);
const CUE = /\[\s*([a-z]+(?: [a-z]+)?)\s*:\s*([^\]]*)\]/gi;
const TIME = /^(\d{1,2}(?::\d{1,2}){0,2})(?:\s*(?:-|–|—|to)\s*(\d{1,2}(?::\d{1,2}){0,2}))?$/i;
const SECS = /^(\d{1,3})\s*(?:s|secs?|seconds?)$/i;
const OWN = /^(?:with )?(?:its |his |her |their )?own (?:sound|voice|words)$/i;
/** "crop 0 12 74 88": the part of its frame to show, left, top, right and bottom, in hundredths of it. */
const CROP = /^crop\s+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})$/i;
const TERMS = /\b(?:public domain|free|cc[ -]|creative commons|permission|licen[cs]e|fair (?:use|dealing)|rights|unknown|not sure|to check|no known restrictions)\b/i;
/** The longest a shot told by one cue is. */
export const CUE_MOST_S = 120;
const clock = (t: string): number => t.split(":").reduce((n, p) => n * 60 + Number(p), 0);

/** One cue, read, or a sentence saying why it can't be. Null when it isn't one: a [check: …] is the script's own mark. */
function readCue(name: string, body: string, raw: string): (Cue & { quiet?: true; then?: true }) | { problem: string } | null {
  const word = name.toLowerCase().trim();
  if (word === "check") return null;
  /* Another clip under the words the one above it is under. */
  const then = word === "then";
  const quiet = QUIET.has(word), kind = then ? "wanted" as const : KINDS[word] ?? (quiet ? "sketch" : undefined), short = raw.length > 90 ? `${raw.slice(0, 89)}…` : raw;
  if (!kind) return { problem: `${short} starts with “${name.trim()}”, which isn’t something a script can ask for. Use clip, photo, draw, card, me or quiet.` };
  const [first, ...rest] = body.split("|").map((x) => x.trim());
  let crop: Box | undefined, url: string | undefined, from: number | undefined, till: number | undefined, secs: number | undefined, own = false;
  const who: string[] = [], terms: string[] = [];
  let what = first ?? "";
  /* What it shows can be left out where the link comes first. */
  const parts = /^https?:\/\//i.test(what) || SECS.test(what) ? [what, ...rest] : rest;
  if (parts.length > rest.length) what = "";
  for (const p of parts) {
    if (!p) continue;
    const t = TIME.exec(p), s = SECS.exec(p);
    if (/^https?:\/\//i.test(p)) {
      if (url) return { problem: `${short} has two links in it. Give each clip a line of its own.` };
      url = p;
    } else if (s) secs = Number(s[1]);
    else if (t) {
      from = clock(t[1]);
      if (t[2]) till = clock(t[2]);
      if (till !== undefined && till <= from) return { problem: `${short} ends before it starts.` };
      if ([t[1], t[2]].some((x) => x?.split(":").slice(1).some((n) => Number(n) > 59))) return { problem: `${short} has a time that isn’t one. Write minutes and seconds, like 2:13.` };
    } else if (CROP.test(p)) {
      const [l, t, r, b] = CROP.exec(p)!.slice(1).map((n) => Number(n) / 100);
      if (r > 1 || b > 1 || l >= r || t >= b) return { problem: `${short} has a crop that isn’t a part of the frame. Write left, top, right and bottom, like crop 0 10 70 90.` };
      crop = [l, t, r, b];
    } else if (OWN.test(p)) own = true;
    else (TERMS.test(p) ? terms : who).push(p);
  }
  /* A number with nothing round it is seconds of quiet, or where a clip starts. */
  if (quiet && from !== undefined && secs === undefined && !url) { secs = till === undefined ? from : till - from; from = undefined; }
  let link: CueLink | undefined;
  if (url) {
    const got = readLink({ url, when: "" });
    if (!got || "problem" in got) return { problem: `${short} has a link that can’t be read.` };
    if (kind !== "wanted" && !quiet) return { problem: `${short} has a link, and only a clip or a photo can have one.` };
    link = { ...got.link, ...(from !== undefined ? { atS: from } : {}), ...(till !== undefined ? { tillS: till } : {}), ...(who.length ? { who: who.join(", ").slice(0, 160) } : {}), ...(terms.length ? { terms: terms.join(", ").slice(0, 160) } : {}), ...(crop ? { crop } : {}) };
  }
  if (crop && !link) return { problem: `${short} has a crop and no link to a clip.` };
  if (then && !link) return { problem: `${short} needs a link: it is another clip under the same words.` };
  if (!what) what = link?.who ?? (url ? new URL(url).hostname.replace(/^www\./, "") : quiet ? "Quiet" : "");
  if (!what) return { problem: `${short} doesn’t say what is seen.` };
  /* A card or a drawing that says how many seconds it is on for is a shot of its own, with nothing said over it: a title, a date. It is never a share of the words above it (decision 94). */
  const stands = !quiet && !link && secs !== undefined && (kind === "card" || kind === "sketch");
  const long = secs ?? (till !== undefined && from !== undefined ? till - from : undefined);
  return { kind: quiet && link ? "wanted" : kind, what: what.slice(0, 400), ...(link ? { link } : {}), ...(own ? { own: true as const } : {}), ...(long ? { secs: Math.max(1, Math.min(CUE_MOST_S, long)) } : {}), ...(then ? { then: true as const } : {}), ...(quiet || stands ? { quiet: true as const } : {}) };
}

/** A crop as a script writes it. */
export const cropSays = (b: Box): string => `crop ${b.map((n) => Math.round(n * 100)).join(" ")}`;

export interface Said { words: string; cues: Cue[]; /** Its cues were all asked for with nothing said over them. */ quiet: Cue[] }
/**
 * A paragraph, as the words said and the cues under them, in order. Words with
 * no cue after them come last, on their own.
 */
export function cuesIn(paragraph: string): { parts: Said[]; problems: string[] } {
  const parts: Said[] = [], problems: string[] = [];
  let at = 0, open: Said | null = null;
  for (const m of paragraph.matchAll(CUE)) {
    const cue = readCue(m[1], m[2], m[0]);
    if (cue === null) continue;
    const words = paragraph.slice(at, m.index).trim();
    if (words || !open) parts.push((open = { words, cues: [], quiet: [] }));
    at = m.index + m[0].length;
    if ("problem" in cue) { problems.push(cue.problem); continue; }
    const { quiet, then, ...c } = cue;
    if (then) {
      /* Under the same words as the clip before it, and played after it. */
      const on = words ? undefined : open!.cues.at(-1) ?? open!.quiet.at(-1), next = c.link!;
      if (!on?.link) problems.push(`${m[0].length > 90 ? `${m[0].slice(0, 89)}…` : m[0]} has no clip above it to follow.`);
      else if ((on.link.then?.length ?? 0) >= CLIPS_A_LINE - 1) problems.push(`${on.what} has more than ${CLIPS_A_LINE} clips under one line.`);
      else on.link = { ...on.link, then: [...(on.link.then ?? []), next] };
      continue;
    }
    (quiet ? open.quiet : open.cues).push(c);
  }
  const rest = paragraph.slice(at).trim();
  if (rest || !parts.length) parts.push({ words: rest, cues: [], quiet: [] });
  return { parts, problems };
}

/** A shot of what a cue shows, with nothing said over it. */
export const QUIET_S = 4;
export const quietShot = (c: Cue): PlanBlock => ({
  dur: c.secs ?? QUIET_S,
  picture: pictureOfCue(c),
  sound: c.own ? { mode: "sync", text: c.what, status: "wanted" } : { mode: "breathe", text: c.what, status: "" },
});
export const pictureOfCue = (c: Cue): PlanBlock["picture"] => ({ kind: c.kind, what: c.what, status: c.kind === "wanted" || c.kind === "you" ? "wanted" : "have" });
/** The same words, seen as the cue says: and where they are the clip's own, heard from it, for as long as the clip says them. */
export const withCue = (b: PlanBlock, c: Cue): PlanBlock => ({
  ...b,
  picture: pictureOfCue(c),
  ...(c.own ? { dur: c.secs ?? b.dur, sound: { mode: "sync" as const, text: b.sound.text, status: "wanted" as const } } : {}),
});

/**
 * WHAT TO TELL CLAUDE. Pasted into the chat where the film was worked out, it
 * gets back the one thing this page reads. Kept beside what reads it, and a
 * test holds its example to that.
 */
export const HANDOFF = `Give me the finished film as one block of plain text I can paste into Aldershot. Use exactly this form:

# Name of the section
A paragraph of what I say, word for word.
[clip: what is seen in it | https://link | 1:02-1:20 | who owns it | public domain, or needs permission]

The next paragraph I say.
[draw: what the drawing or diagram should show]

"The words somebody says in the clip, word for word."
[clip: who is talking, and where | https://link | 0:48-1:05 | who owns it | needs permission | own sound]

[quiet: what is seen with nothing said | 5 seconds]

Rules:
- A cue in square brackets goes under the words it is seen over. One clip a cue. If two clips are seen over one paragraph, put each one straight after the words it goes with.
- The words that start a cue are clip, photo, draw, card, me or quiet. Use "me" when I'm on camera, and "card" for words on screen.
- To cut between several clips under one paragraph, put the first as a clip and each of the others straight under it as [then: what is seen | https://link | 1:02-1:05]. They share the paragraph equally, so about one for every three to five seconds of talking, and no more than eight.
- If a copy has somebody's logo or face round the edge, add the part to keep as left, top, right and bottom in hundredths of the frame: crop 0 10 70 90. Only if you've seen it.
- Give the start and end time of the part to use, as minutes and seconds. Leave the time out if you haven't checked it. Don't guess one.
- Real things first. Put a clip or a photo under every paragraph: the person, the place, the page, the post itself. After somebody speaks in a clip, let the same clip run on under what I say next.
- Keep every link you found. If you know what real thing belongs there and have no link for it, write the cue without one and I'll find it. If you don't, leave the cue out.
- Use draw only for a map, a chart or a timeline. A title or a date on its own is a title card with its seconds: [title: 29 October 2026 / Six days earlier | 3 seconds]. Write only the words that go on it. What comes after the slash is set smaller, under the title.
- Don't put anything else in the block: no notes, no table, no bold.
- After the block, separately, list what still needs checking.`;
