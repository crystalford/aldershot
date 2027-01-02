/**
 * WATCH THE EDIT HAPPEN (decision 141): what is different about a film since
 * it was last looked at, a step at a time, in the words somebody would use.
 *
 * The owner approved a mock of it, 28 Dec 2026: you ask for a change, and
 * each thing that was done plays out on the film in front of you, with its
 * own Undo.
 *
 * READ FROM THE FILM AND NOT FROM WHO CHANGED IT. A connected chat, a line
 * typed under the film and another tab all end in the same place, so what is
 * compared is the film before with the film after: each shot's part of the
 * script (src/film-write.ts), which says everything a script can. Nobody is
 * taken at their word for what they did.
 *
 * `filmChanges` is written into the page as it stands and runs there
 * (src/ui/pages/film-watch.ts), so it is one function that needs nothing.
 */
import { asksWritten } from "./film-finish.ts";
import { partsOf } from "./film-write.ts";
import type { FilmNow } from "./film-store.ts";
import { markOf } from "./film-rev.ts";
import { standsAs, WIDE_RULES, type Wide } from "./film-wide.ts";
import { LOOK_DEFAULT, LOOK_NAME } from "./picture-look.ts";

/** A shot, as a page keeps it: where it is, its part of the script, how long it is on, and the headings it is the first under. */
export interface WatchShot { k: string; t: string; d: number; h?: string; /** Its line is recorded. */ r?: 1 }
/** A setting for the whole film that a script can't say: its name, how it stands, and that in a sentence. */
export type WatchSetting = [key: string, value: boolean | string, says: string];
export interface WatchFilm { /** What the script asks of the whole film. */ asks: string[]; /** And the rest of what is set for it (decision 212). */ set?: WatchSetting[]; shots: WatchShot[]; /** Which film it is, for putting all of it back over that one and no other. */ mark?: string; /** Why an editor going over it did each thing, by the shot as it was (src/film-edit.ts, becauseOf). */ because?: Record<string, string> }
/** One thing that was done. `now` is the shot in the film as it is, `was` as it was; `did` is what an undo is of. */
export interface WatchStep {
  did: "changed" | "new" | "out" | "moved" | "film";
  says: string; more: string; tag: string;
  was: string | null; now: string | null;
  /** The parts, for an undo to find the shot by, wherever it has got to since. */
  from: string | null; to: string | null;
  /** The part it goes behind: put back, and as it is now. */
  after: string | null; afterNow: string | null;
  /** Its line was recorded, as it was. */
  rec?: boolean;
}
export const WATCH_MOST = 12;

/** The settings a script says by itself, so they are told as that and not twice. */
const IN_SCRIPT = ["match", "loop", "dates"];
export const watchSettings = (w: Wide): WatchSetting[] => [
  ...WIDE_RULES.filter((r) => !IN_SCRIPT.includes(r)).map((r): WatchSetting => [r, w[r], standsAs(r, w[r])]),
  ["look", w.look ?? LOOK_DEFAULT, `Generated pictures are ${LOOK_NAME[w.look ?? LOOK_DEFAULT].toLowerCase()}.`],
  ["words", w.words ?? "", w.words ? `Its scenes should look like this: “${w.words}”` : "Nothing is said about how its scenes should look."],
];

export const watchFilm = (now: Pick<FilmNow, "film" | "rules" | "takes"> & { wide?: Wide }, because?: Record<string, string> | null): WatchFilm => {
  const rec = new Set(now.takes.map((t) => `${t.ref.section}:${t.ref.i}`)), long = new Map(now.film.sections.flatMap((s) => s.blocks.map((b, i) => [`${s.id}:${i}`, b.dur] as const)));
  const asks = now.wide ? asksWritten(now.wide) : [], shots = partsOf(now).map(({ section, i, text, head }) => ({ k: `${section}:${i}`, t: text, d: Math.round((long.get(`${section}:${i}`) ?? 0) * 100) / 100, ...(head ? { h: head } : {}), ...(rec.has(`${section}:${i}`) ? { r: 1 as const } : {}) }));
  const set = now.wide ? watchSettings(now.wide) : undefined;
  return { asks, ...(set ? { set } : {}), shots, mark: markOf(JSON.stringify([asks, shots.map((s) => [s.h, s.t]), set?.map((x) => x[1])])), ...(because ? { because } : {}) };
};

/** The film's script as it was, from what a page kept of it. */
export const watchScript = (f: WatchFilm): string => [...f.asks, ...f.shots.flatMap((s) => [s.h ?? "", s.t])].filter(Boolean).join("\n\n");

/**
 * WHAT A QUOTE HAS LOST (decision 256), in the words as they were written:
 * the parts of something somebody said that no quote has any more. Said in
 * two pieces, nothing is lost. Empty where it is all there, and null where
 * none of it is, which is a quote taken out and not one cut short. A browser
 * runs it too, so it leans on nothing outside itself.
 */
export function quoteLost(was: string, now: string[]): string[] | null {
  const clean = (t: string) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ""), all = was.replace(/^["\u201C\s]+|["\u201D\s]+$/g, "").split(/\s+/).filter((w) => clean(w)), a = all.map(clean), on = a.map(() => false);
  for (const t of now) {
    const b = t.split(/\s+/).map(clean).filter(Boolean);
    /* The longest run of one that is in the other, and then the next, so a word put right in the middle doesn't lose the rest. */
    for (let go = 0; go < 12; go++) {
      let best = 0, at = 0, from = 0;
      for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) { let n = 0; while (i + n < a.length && j + n < b.length && !on[i + n] && b[j + n] && a[i + n] === b[j + n]) n++; if (n > best) { best = n; at = i; from = j; } }
      if (!best || (best < 3 && best < b.filter(Boolean).length && go === 0)) break;
      for (let k = 0; k < best; k++) { on[at + k] = true; b[from + k] = ""; }
    }
  }
  if (!on.some(Boolean)) return null;
  const out: string[] = [];
  for (let i = 0; i < a.length; i++) { if (on[i]) continue; let e = i; while (e + 1 < a.length && !on[e + 1]) e++; out.push(all.slice(i, e + 1).join(" ")); i = e; }
  return out;
}

/** What was done to get from one to the other, in the film's order, the most telling first where a shot had several. No more than `most`, and the last says how many are left. */
export function filmChanges(was: WatchFilm, now: WatchFilm, most: number): { steps: WatchStep[]; /** For each shot now, which it was, or -1. */ from: number[] } {
  const lines = (t: string) => t.split("\n").map((l) => l.trim()).filter(Boolean);
  /* What a clip's own line says of how it plays is each a thing by itself, as when it is written under it: “hold 1.5” there is a hold. */
  const PLAYS = /^(?:freeze|face lock|side by side|best face(?: \d)?|hold(?: [\d.]+)?|slow \d+|becomes the music)$/i;
  const cues = (t: string) => {
    const out: string[] = [];
    for (const l of lines(t).filter((x) => x[0] === "[")) {
      const p = l.replace(/^\[|\]$/g, "").split("|").map((x) => x.trim()), plays = l.indexOf("http") < 0 ? [] : p.filter((x) => PLAYS.test(x));
      out.push(plays.length ? "[" + p.filter((x) => plays.indexOf(x) < 0).join(" | ") + "]" : l);
      for (const x of plays) if (out.indexOf("[" + x + "]") < 0) out.push("[" + x + "]");
    }
    return out;
  };
  const head = (c: string) => c.slice(1).split(/[:\]]/)[0].trim().toLowerCase().replace(/^(hold|slow|best face) [\d.]+$/, "$1");
  const body = (c: string) => (c.indexOf(":") < 0 ? "" : c.slice(c.indexOf(":") + 1).replace(/\]$/, "").trim());
  const words = (t: string) => {
    const own = cues(t).map((c) => (head(c) === "cut in" ? body(c).split("|")[0] : head(c) === "run it back" ? body(c) : "")).filter(Boolean);
    return lines(t).filter((l) => l[0] !== "[").concat(own).join(" ").replace(/^["\u201C\s]+|["\u201D\s]+$/g, "").trim();
  };
  const flat = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const short = (t: string, n: number) => (t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, "") + "\u2026");
  const quote = (t: string, n: number) => "\u201C" + short(t.replace(/^["\u201C]+|["\u201D]+$/g, ""), n) + "\u201D";
  const link = (t: string) => { const c = cues(t).find((x) => /^(clip|quiet|cut in|post)$/.test(head(x)) && /https?:\/\//.test(x)); return c ? (/https?:\/\/[^\s|\]]+/.exec(c) || [""])[0] : ""; };
  const span = (t: string) => { const c = cues(t).find((x) => /https?:\/\//.test(x)); return c ? (/\|\s*(\d+:[\d:.]+(?:-\d+:[\d:.]+)?)\s*(?:\||\])/.exec(c) || ["", ""])[1] : ""; };
  /* What a shot is called: its words, or what is seen on it. */
  const name = (t: string, n: number) => { const w = words(t); if (w) return quote(w, n); const c = cues(t)[0]; const what = c ? body(c).split("|")[0].trim() : ""; return what && !/^https?:/.test(what) ? quote(what, n) : "a shot"; };

  /* Somebody heard saying it: their own words, which are not the writer's to say another way. */
  const theirs = (t: string) => /^\s*["\u201C]/.test(t) && /\|\s*own sound\b/i.test(t);

  /* WHICH SHOT IS WHICH: the same part, then the same words, then the same clip, then most of the same words, each the nearest in order. */
  const A = was.shots, B = now.shots, toB: number[] = A.map(() => -1), toA: number[] = B.map(() => -1);
  const pair = (same: (a: WatchShot, b: WatchShot) => boolean) => {
    for (let j = 0; j < B.length; j++) {
      if (toA[j] >= 0) continue;
      let best = -1;
      for (let i = 0; i < A.length; i++) if (toB[i] < 0 && same(A[i], B[j]) && (best < 0 || Math.abs(i - j) < Math.abs(best - j))) best = i;
      if (best >= 0) { toA[j] = best; toB[best] = j; }
    }
  };
  pair((a, b) => a.t === b.t);
  pair((a, b) => { const x = flat(words(a.t)); return Boolean(x) && x === flat(words(b.t)); });
  /* One nobody speaks on and with no link, a title or a drawing: the same picture. */
  pair((a, b) => { const x = cues(a.t)[0], y = cues(b.t)[0], s = (c: string) => head(c) + ":" + flat(body(c).split("|")[0]); return Boolean(x && y) && !words(a.t) && !words(b.t) && !link(a.t) && !link(b.t) && Boolean(flat(body(x).split("|")[0])) && s(x) === s(y); });
  pair((a, b) => { const x = link(a.t); return Boolean(x) && x === link(b.t) && !words(a.t) === !words(b.t) && (span(a.t) === span(b.t) || flat(words(a.t)).slice(0, 12) === flat(words(b.t)).slice(0, 12)); });
  pair((a, b) => {
    const x = flat(words(a.t)).split(" "), y = flat(words(b.t)).split(" ");
    if (x.length < 3 || y.length < 3) return false;
    const all = new Set(y), n = x.filter((w) => all.has(w)).length;
    return n / Math.max(x.length, y.length) >= 0.6;
  });

  /* WHAT MOVED: everything outside the longest run that kept its order. Of two that changed places, the one that is first now. */
  const kept = B.map((_, j) => j).filter((j) => toA[j] >= 0), len = kept.map(() => 1), prev = kept.map(() => -1);
  let end = -1;
  for (let x = 0; x < kept.length; x++) {
    for (let y = 0; y < x; y++) if (toA[kept[y]] < toA[kept[x]] && len[y] + 1 >= len[x]) { len[x] = len[y] + 1; prev[x] = y; }
    if (end < 0 || len[x] > len[end]) end = x;
  }
  const still = new Set<number>();
  for (let x = end; x >= 0; x = prev[x]) still.add(kept[x]);

  /* WHAT EACH CUE DOES, said when it comes and when it goes. */
  const secs = (n: number) => { const r = Math.round(Math.abs(n) * 10) / 10; return r + (r === 1 ? " second" : " seconds"); };
  const says = (h: string, c: string): [string, string, string] | null => {
    const v = body(c), first = v.split("|")[0].trim(), on = /\|\s*on\s*["\u201C]([^"\u201D]+)/.exec(v), at = on ? "On \u201C" + on[1] + "\u201D" : "";
    if (h === "closer") return ["Jumps in on " + quote(first, 40), "No longer jumps in on " + quote(first, 40), "Closer"];
    if (h === "on screen") return ["Puts " + quote(first, 60) + (/\|\s*behind\b/i.test(v) ? " behind them" : " on the screen"), "Takes " + quote(first, 60) + " off the screen", "Words"];
    if (h === "circle") return ["Puts a ring round " + (/^[\d\s]+$/.test(first) ? "a place in it" : first), "Takes the ring off", "Ring"];
    if (h === "arrow") return ["Points an arrow at " + (/^[\d\s]+$/.test(first) ? "a place in it" : first), "Takes the arrow off", "Arrow"];
    if (h === "label") return ["Names " + (/^[\d\s]+$/.test(first) ? "a place in it" : first) + (v.indexOf("|") > 0 ? ", " + quote(v.split("|")[1].trim().replace(/^["\u201C]|["\u201D]$/g, ""), 40) : ""), "Takes the name off", "Name"];
    if (h === "outline") return ["Draws a line round them", "Takes the line off them", "Line"];
    if (h === "stretch") return ["The room pulls away behind them", "The room behind them stays where it is", "Room"];
    if (h === "lift") return ["Lifts them off the picture", "Puts them back in the picture", "Lifted"];
    if (h === "count up") return ["The count goes up on it", "The count no longer goes up on it", "Count"];
    if (h === "light sweep") return ["Light goes across the cut into it", "Takes the light off the cut", "Light"];
    if (h === "whip pan") return ["Whips across from the shot before", "No longer whips across to it", "Whip pan"];
    if (h === "through the eye") return ["Goes in through the eye of whoever is on before it", "No longer goes in through their eye", "Through the eye"];
    if (h === "through the frame") return ["The shot before goes into a frame in it, and this is inside", "No longer goes in through a frame", "Into a frame"];
    if (h === "them in colour" || h === "them in color") return ["Only they are in colour", "Everything is in colour again", "In colour"];
    if (h === "black and white") return ["In black and white", "Back in colour", "Black and white"];
    if (h === "colour arrives" || h === "color arrives") return ["The colour comes in" + (first ? " on " + quote(first.replace(/^on /i, "").replace(/^["\u201C]|["\u201D]$/g, ""), 40) : " slowly"), "In colour from the start", "Colour"];
    if (h === "into focus" || h === "out of focus") return [(h === "into focus" ? "Comes into focus" : "Goes out of focus") + (first ? " on " + quote(first.replace(/^on /i, "").replace(/^["\u201C]|["\u201D]$/g, ""), 40) : h === "into focus" ? " as it starts" : " at the end"), "The picture no longer " + (h === "into focus" ? "comes " : "goes ") + h, h === "into focus" ? "Into focus" : "Out of focus"];
    if (h === "to white" || h === "to black") return [(h === "to white" ? "Brightens to white" : "Sinks to black") + (first ? " on " + quote(first.replace(/^on /i, "").replace(/^["\u201C]|["\u201D]$/g, ""), 40) : " at the end"), "The picture no longer goes " + h, h === "to white" ? "To white" : "To black"];
    if (h === "let it land") return ["Said into the quiet, and the picture stays after it", "No longer left to land", "Let it land"];
    if (h === "keep this") return ["Kept as it is from now on", "No longer kept as it is", "Kept"];
    if (h === "words that move") return ["The words move as they are said", "The words no longer move", "Words"];
    if (h === "speed ramp") return ["Races through " + first + " on a clock", "Takes the clock off", "Speed ramp"];
    if (h === "montage") return ["Cuts through its clips on a beat", "No longer a montage", "Montage"];
    if (h === "stutter") return ["Catches as it starts", "No longer catches as it starts", "Stutter"];
    if (h === "hold") return ["Stays on them after they finish", "Cuts away when they finish", "Hold"];
    if (h === "becomes the music") return ["What they say becomes the music", "It no longer becomes the music", "Music"];
    if (h === "slow") return ["Slows the clip down", "Plays the clip at its own speed", "Slower"];
    if (h === "freeze") return ["Stops the picture under your line", "The picture is no longer stopped", "Stopped"];
    if (h === "face lock") return ["Holds the faces in one place", "Lets the faces move again", "Face Lock"];
    if (h === "best face") return ["Starts where their eyes are open and they face you", "Starts where it was told to again", "Best face"];
    if (h === "side by side") return ["Puts the clips on at once", "Plays the clips one after another", "Side by side"];
    if (h === "old screens") return ["Its clips are on old screens in a dark room", "No longer on old screens", "Old screens"];
    if (h === "swing") return ["Goes from one clip to the other and back", "No longer goes back and forth", "Swing"];
    if (h === "sound out") return ["The music stops dead", "The music no longer stops", "Sound"];
    if (h === "no music") return ["Takes the music out", "Brings the music back", "Sound"];
    if (h === "music up" || h === "music down" || h === "music back" || h === "hold music") return [({ "music up": "Turns the music up", "music down": "Turns the music down", "music back": "Brings the video\u2019s music back", "hold music": "Puts hold music on" } as Record<string, string>)[h], "The music is as it was", "Sound"];
    return at || h ? null : null;
  };
  const SMALL = ["becomes the music", "slow", "closer", "on screen", "circle", "arrow", "label", "outline", "lift", "stretch", "light sweep", "whip pan", "through the eye", "through the frame", "count up", "stutter", "black and white", "colour arrives", "color arrives", "to white", "to black", "into focus", "out of focus", "let it land", "words that move", "speed ramp", "montage", "them in colour", "them in color", "hold", "freeze", "face lock", "best face", "side by side", "swing", "sound out", "no music", "music up", "music down", "music back", "hold music"];
  const timeless = (c: string): string => c.replace(/\|\s*[\d.]+ seconds?\s*(?=[|\]])/, ""), starts = (t: string): string => span(t).split(/[-\u2013]/)[0].trim();
  const change = (a: WatchShot, b: WatchShot): Array<[string, string, string]> => {
    const out: Array<[string, string, string]> = [], ca = cues(a.t), cb = cues(b.t), wa = words(a.t), wb = words(b.t), gone = ca.filter((c) => cb.indexOf(c) < 0), come = cb.filter((c) => ca.indexOf(c) < 0);
    const lost = wa && wb && theirs(a.t) && theirs(b.t) && flat(wa) !== flat(wb) ? quoteLost(wa, now.shots.filter((s) => theirs(s.t)).map((s) => words(s.t))) : null;
    if (lost && lost.length) out.push(["Cuts what they say short", "Left out: " + lost.map((t) => quote(t, 160)).join(" and "), "Shorter quote"]);
    else if (flat(wa) !== flat(wb)) out.push(wa ? (wb ? ["Says it another way", "It was " + quote(wa, 70), "New words"] : ["Takes the words off it", "They were " + quote(wa, 70), "No words"]) : ["Says " + quote(wb, 60) + " over it", "", "New words"]);
    const la = link(a.t), lb = link(b.t), big = (c: string) => SMALL.indexOf(head(c)) < 0 && head(c) !== "note";
    const ga = gone.filter(big), gb = come.filter(big);
    /* A freeze has no clip of its own, so one coming or going isn't a clip taken off or put on. */
    const froze = [come, gone].some((l) => l.some((c) => head(c) === "freeze"));
    if (la !== lb && froze) { /* said below */ }
    else if (la !== lb) out.push(lb ? [la ? "Puts another clip on it" : "Puts a clip on it", ((c) => { const w = c ? body(c).split("|")[0].trim() : ""; return w && !/^https?:/.test(w) ? short(w, 60) : ""; })(cb.find((c) => c.indexOf(lb) >= 0)), "New clip"] : ["Takes the clip off it", "", "No clip"]);
    /* The same picture for less time, or for more, is said as that and not as another picture. */
    else if (Math.abs(b.d - a.d) >= 0.3 && (la ? span(a.t) !== span(b.t) && starts(a.t) === starts(b.t) : ga.length === 1 && gb.length === 1 && timeless(ga[0]) === timeless(gb[0]))) out.push([b.d < a.d ? "Cut shorter" : "Stays longer", secs(b.d) + ", it was " + secs(a.d), b.d < a.d ? "Shorter" : "Longer"]);
    else if (la && span(a.t) !== span(b.t)) out.push(["Uses another part of the clip", span(b.t) + (span(a.t) ? ", it was " + span(a.t) : ""), "New part"]);
    else if (ga.length || gb.length) {
      const t = (l: string[]) => l.filter((c) => head(c) === "then").length;
      out.push(t(gb) > t(ga) ? ["Adds a clip under it", "", "New clip"] : t(gb) < t(ga) ? ["Takes one of its clips off", "", "Fewer"] : la ? ["Shows the clip another way", "", "Framing"] : ["Changes its picture", ((c) => (c ? short(body(c).split("|")[0].trim(), 60) : ""))(gb[0]), "Picture"]);
    }
    for (const c of come) { const s = says(head(c), c); if (s) out.push([s[0], "", s[2]]); }
    for (const c of gone) { const s = says(head(c), c); if (s && !come.some((x) => head(x) === head(c))) out.push([s[1], "", s[2]]); }
    const by = Math.round((b.d - a.d) * 10) / 10, longer = Math.abs(by) >= 0.3 ? secs(by) + (by < 0 ? " shorter" : " longer") : "";
    if (longer && out.length && !out[0][1]) out[0][1] = longer;
    return out;
  };

  const steps: WatchStep[] = [], /* What it goes behind when it is put back: the nearest before it that is still in the film and in its place, as that reads now. */
    prevA = (i: number) => { for (let k = i - 1; k >= 0; k--) if (toB[k] >= 0 && still.has(toB[k])) return B[toB[k]].t; return null; }, prevB = (j: number) => (j > 0 ? B[j - 1].t : null);
  for (const x of now.asks.filter((y) => was.asks.indexOf(y) < 0)) {
    const h = head(x);
    steps.push({ did: "film", says: h === "finish" ? "Puts the " + body(x) + " finish on the video" : h === "match the clips" ? "Matches the clips to each other" : h === "loop the video" ? "Ends by running back into the start" : h === "clip dates" ? "Says each clip’s channel and the day it was put up" : h === "running count" ? "Keeps a count on the screen: " + quote(body(x), 50) : h === "room after lines" ? (body(x) === "tight" ? "Less room after each line" : "More room after each line") : "Changes the whole video", more: "The whole video", tag: "", was: null, now: null, from: null, to: null, after: null, afterNow: null });
  }
  for (const x of was.asks.filter((y) => !now.asks.some((z) => head(z) === head(y)))) steps.push({ did: "film", says: head(x) === "finish" ? "Takes the " + body(x) + " finish off the video" : head(x) === "room after lines" ? "The usual room after each line" : head(x) === "loop the video" ? "Ends on its last shot" : head(x) === "clip dates" ? "Credits each clip the way the script says it" : head(x) === "running count" ? "Takes the count off the screen" : "No longer matches the clips to each other", more: "The whole video", tag: "", was: null, now: null, from: null, to: null, after: null, afterNow: null });
  for (const x of now.set || []) {
    const y = (was.set || []).find((z) => z[0] === x[0]);
    if (y && y[1] !== x[1]) steps.push({ did: "film", says: x[2].replace(/\.$/, ""), more: "Before: " + y[2].replace(/\.$/, ""), tag: "", was: null, now: null, from: null, to: null, after: null, afterNow: null });
  }
  /* The ones that went, where they were; then each of the film's own as it comes. */
  const outs = A.map((_, i) => i).filter((i) => toB[i] < 0);
  let o = 0;
  const go = (before: number) => { while (o < outs.length && outs[o] < before) { const i = outs[o++], a = A[i]; steps.push({ did: "out", says: "Takes out " + name(a.t, 56), more: secs(a.d) + " shorter", tag: "Out", was: a.k, now: null, from: a.t, to: null, after: prevA(i), afterNow: null, rec: Boolean(a.r) }); } };
  for (let j = 0; j < B.length; j++) {
    const i = toA[j], b = B[j];
    if (i < 0) { steps.push({ did: "new", says: "A new shot, " + name(b.t, 56), more: secs(b.d) + " longer", tag: "New", was: null, now: b.k, from: null, to: b.t, after: null, afterNow: prevB(j) }); continue; }
    if (still.has(j)) go(i);
    const a = A[i];
    if (!still.has(j)) steps.push({ did: "moved", says: "Moves " + name(b.t, 50) + (j > 0 ? " to after " + name(B[j - 1].t, 34) : " to the start"), more: "", tag: "Moved", was: a.k, now: b.k, from: b.t, to: b.t, after: prevA(i), afterNow: prevB(j) });
    if (a.t === b.t) continue;
    const all = change(a, b);
    if (all.length) steps.push({ did: "changed", says: all[0][0], more: [all[0][1]].concat(all.slice(1).map((x) => x[0])).filter(Boolean).join(". "), tag: all[0][2], was: a.k, now: b.k, from: a.t, to: b.t, after: prevA(i), afterNow: prevB(j), rec: Boolean(a.r) });
  }
  go(Infinity);
  if (steps.length <= most) return { steps, from: toA };
  const left = steps.length - most + 1;
  return { from: toA, steps: steps.slice(0, most - 1).concat({ did: "film", says: "And " + left + " more", more: "", tag: "", was: null, now: null, from: null, to: null, after: null, afterNow: null }) };
}
