/**
 * THE THREE SAMPLE VLOGS — design/canvas/footage.js's, verbatim: the moments,
 * the four seed rules, the transcripts, and the stand-in meaning search.
 *
 * The Manual's two live examples run on these (src/ui/pages/manual.ts), as
 * the canvas's do: "the same engine as the Studio, running on the sample
 * vlogs". The cut is the build's own engine (src/rules.ts compute), so the
 * sample cut the Manual shows is the one test/rules.test.ts pins — 8 of 14
 * moments, 5:59, 4 spaces to camera.
 *
 * The search is the canvas's, not the product's: a word and its neighbours
 * found in the lines (its own comment: "the real index uses embeddings; this
 * stands in"). Three vlogs need no index, and the example has to answer on a
 * page nobody is signed in to.
 */
import type { Moment, Rule } from "./rules.ts";

export const SAMPLE_STRANDS = ["why leave", "what it costs", "the house", "what I'd miss", "landing it"];

export const SAMPLE_CLIPS: Moment[] = [
  { id: 1,  src: "A", ts: "0:00",  dur: 38, tags: ["chat"], text: "Okay is this— yeah it's recording. Hi. Give me a second, where was I." },
  { id: 2,  src: "A", ts: "6:40",  dur: 44, tags: ["core", "strong"], strand: "why leave", text: "I think the honest version is I don't like who I am here. Not the city. Me, in it." },
  { id: 3,  src: "A", ts: "14:12", dur: 31, tags: ["core"], strand: "why leave", text: "Every plan I make is a plan to be somewhere else in six months. That's been true for three years." },
  { id: 4,  src: "A", ts: "22:15", dur: 36, tags: ["hedge"], strand: "why leave", text: "But I mean, maybe that's just, I don't know, maybe everyone feels like that and it's fine." },
  { id: 5,  src: "B", ts: "3:05",  dur: 29, tags: ["chat"], text: "Sorry, the mic's on the dash — if it rattles, that's why." },
  { id: 6,  src: "B", ts: "11:48", dur: 47, tags: ["core"], strand: "what it costs", text: "If I leave, rent halves and I lose everyone I'd call at 2am. That's the actual trade. Say it plainly." },
  { id: 7,  src: "B", ts: "19:30", dur: 33, tags: ["core"], strand: "what it costs", text: "I keep pricing it in money because the other price is embarrassing to say out loud." },
  { id: 8,  src: "B", ts: "27:52", dur: 40, tags: ["core", "house"], strand: "the house", text: "The house has a room that gets sun until four. I've thought about that room more than I've thought about the job." },
  { id: 9,  src: "B", ts: "36:10", dur: 35, tags: ["core", "house"], strand: "the house", text: "Mum keeps sending photos of it like it's already mine." },
  { id: 10, src: "C", ts: "8:20",  dur: 42, tags: ["core"], strand: "what I'd miss", text: "Tuesday nights. Not the people exactly. The version of me that shows up on Tuesday nights." },
  { id: 11, src: "C", ts: "17:45", dur: 30, tags: ["hedge"], strand: "what I'd miss", text: "I don't know. I don't know. This is probably a bad idea to think about on camera." },
  { id: 12, src: "C", ts: "31:20", dur: 39, tags: ["core", "strong"], strand: "what I'd miss", text: "You can't keep a version of yourself alive by visiting it twice a year." },
  { id: 13, src: "C", ts: "44:02", dur: 46, tags: ["strong", "resolve"], strand: "landing it", text: "So I'm going. Not because it's better there. Because staying is the only decision I've never actually made." },
  { id: 14, src: "C", ts: "58:30", dur: 28, tags: ["chat"], text: "Okay that's— I'll stop there. I need to eat something." },
];

export const SAMPLE_SEED: Rule[] = [
  { id: 1, kind: "keep" as const, tag: "core", on: true, text: "Keep the parts where you're actually working something out." },
  { id: 2, kind: "drop" as const, tag: "chat", on: true, text: "Take out the hellos, the mic checks, the where-was-I." },
  { id: 3, kind: "order" as const, order: "strand" as const, on: true, text: "Run it one thread at a time." },
  { id: 4, kind: "gap" as const, on: true, text: "Leave me twelve seconds to camera at the end of each thread." },
];

/** Which day each vlog was, as the canvas names them. */
export const SAMPLE_DAY: Record<string, string> = { A: "Tuesday", B: "Thursday", C: "Sunday" };

export interface SampleLine { t: string; sp: string; m?: number; text: string }

/* Full transcripts (the read). Each line: t (timecode), sp (speaker), text, m (moment id if the line is a moment). */
export const SAMPLE_TRANSCRIPTS: Record<string, SampleLine[]> = {
  A: [
    { t: "0:00", sp: "You", m: 1, text: "Okay is this— yeah it's recording. Hi. Give me a second, where was I." },
    { t: "1:12", sp: "You", text: "So I've been putting this off. The flat's up for renewal in March and I have to tell them by Friday." },
    { t: "3:40", sp: "You", text: "I made a list last night. Pros, cons. The cons column was just the word Tuesday, three times." },
    { t: "6:40", sp: "You", m: 2, text: "I think the honest version is I don't like who I am here. Not the city. Me, in it." },
    { t: "9:05", sp: "You", text: "The job's fine. The job's genuinely fine. That's almost worse — there's nothing to blame." },
    { t: "14:12", sp: "You", m: 3, text: "Every plan I make is a plan to be somewhere else in six months. That's been true for three years." },
    { t: "18:30", sp: "You", text: "My sister thinks I'm romanticising the house. She might be right. She usually is." },
    { t: "22:15", sp: "You", m: 4, text: "But I mean, maybe that's just, I don't know, maybe everyone feels like that and it's fine." },
    { t: "27:48", sp: "You", text: "The rent went up again. Two hundred. I didn't even argue, I just paid it." },
    { t: "33:20", sp: "You", text: "I keep picturing the drive up there. The bit after the bridge where the signal goes." },
    { t: "39:50", sp: "You", text: "Okay. I'll do another one Thursday, in the car. Thinking's easier when I'm driving." },
  ],
  B: [
    { t: "0:40", sp: "You", text: "Right, we're moving. Rain's stopped at least." },
    { t: "3:05", sp: "You", m: 5, text: "Sorry, the mic's on the dash — if it rattles, that's why." },
    { t: "6:22", sp: "You", text: "I called the agent about the house. She said there's another family looking." },
    { t: "11:48", sp: "You", m: 6, text: "If I leave, rent halves and I lose everyone I'd call at 2am. That's the actual trade. Say it plainly." },
    { t: "15:10", sp: "You", text: "My mate Dev said I'd last six months. Then he said nine. Then he bought me a beer." },
    { t: "19:30", sp: "You", m: 7, text: "I keep pricing it in money because the other price is embarrassing to say out loud." },
    { t: "24:05", sp: "You", text: "Mum says the roof's fine. Mum also said the car was fine." },
    { t: "27:52", sp: "You", m: 8, text: "The house has a room that gets sun until four. I've thought about that room more than I've thought about the job." },
    { t: "32:40", sp: "You", text: "I don't know anyone up there under sixty. That's either a problem or the point." },
    { t: "36:10", sp: "You", m: 9, text: "Mum keeps sending photos of it like it's already mine." },
    { t: "44:15", sp: "You", text: "Signal's going. I'll pick this up on Sunday — I'm going to see it properly." },
  ],
  C: [
    { t: "2:10", sp: "You", text: "I'm here. I'm actually standing in it. It smells like the old place used to." },
    { t: "8:20", sp: "You", m: 10, text: "Tuesday nights. Not the people exactly. The version of me that shows up on Tuesday nights." },
    { t: "12:30", sp: "You", text: "The agent's in the kitchen on the phone. I can hear her saying serious buyer." },
    { t: "12:58", sp: "Agent", text: "Sorry — are you the gentleman from this morning? Take as long as you like." },
    { t: "17:45", sp: "You", m: 11, text: "I don't know. I don't know. This is probably a bad idea to think about on camera." },
    { t: "24:00", sp: "You", text: "There's a mark on the door frame where someone measured their kids. I didn't expect that to get me." },
    { t: "31:20", sp: "You", m: 12, text: "You can't keep a version of yourself alive by visiting it twice a year." },
    { t: "38:05", sp: "You", text: "I ran the numbers again in the car park. They work. They've always worked." },
    { t: "44:02", sp: "You", m: 13, text: "So I'm going. Not because it's better there. Because staying is the only decision I've never actually made." },
    { t: "51:10", sp: "You", text: "I'm going to ring her back before I lose my nerve." },
    { t: "58:30", sp: "You", m: 14, text: "Okay that's— I'll stop there. I need to eat something." },
  ],
};

/* Meaning search: a term expands to its neighbours. */
export const SAMPLE_SYN: Record<string, string[]> = { money: ["money", "rent", "cost", "pric", "pay", "numbers", "afford", "halves"], mum: ["mum", "mother", "sister", "family"], family: ["mum", "sister", "family", "kids"], leave: ["leave", "going", "move", "somewhere else", "city"], house: ["house", "room", "door", "roof", "agent", "photos"], friends: ["mate", "dev", "people", "anyone", "tuesday nights", "2am"], miss: ["miss", "tuesday", "version of me", "people"], decide: ["decid", "going", "decision", "made"], doubt: ["don't know", "maybe", "bad idea", "fine"] };

export interface SampleHit { src: string; line: SampleLine; score: number; pre: string; mid: string; post: string }

/**
 * footage.js's searchLines, with the transcripts and the neighbours passed
 * in, so the page can run it from its own source with nothing else in scope.
 * Your own words first, their neighbours after; transcript order within each.
 */
export function searchLines(transcripts: Record<string, SampleLine[]>, syn: Record<string, string[]>, q: string, mode: string): SampleHit[] {
  const L = String(q || "").trim().toLowerCase();
  if (!L) return [];
  let terms = mode === "exact" ? [L] : L.split(/\s+/).filter((w) => w.length > 2);
  const own = terms.slice();
  if (mode !== "exact") {
    const more: string[] = [];
    terms.forEach((w) => Object.keys(syn).forEach((k) => { if (k.indexOf(w) === 0 || w.indexOf(k) === 0 || syn[k].some((s) => s.indexOf(w) === 0)) more.push(...syn[k]); }));
    terms = Array.from(new Set([...terms, ...more]));
  }
  const hits: SampleHit[] = [];
  Object.keys(transcripts).forEach((src) => transcripts[src].forEach((line) => {
    const low = line.text.toLowerCase();
    const lit = own.find((w) => low.indexOf(w) >= 0), term = lit || terms.find((w) => low.indexOf(w) >= 0);
    if (term) { const i = low.indexOf(term); hits.push({ src, line, score: lit ? 2 : 1, pre: line.text.slice(0, i), mid: line.text.slice(i, i + term.length), post: line.text.slice(i + term.length) }); }
  }));
  return hits.map((h, i) => ({ h, i })).sort((a, b) => b.h.score - a.h.score || a.i - b.i).map((x) => x.h);
}
