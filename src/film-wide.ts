/**
 * THE FILM-WIDE RULES — the canvas's Rules tab (design/canvas Studio.dc.html,
 * "RULES: how this film is made — every choice visible, every one
 * switchable").
 *
 * Five of the canvas's seven are here. Three are what the player obeys:
 *
 *   - credit every found shot on screen (on) — off, they are credited
 *     together at the end;
 *   - dissolve into each new section, cut within it (on);
 *   - captions on every spoken line (off).
 *
 * And "Check the facts" (off): on, lines can be marked as claims and traced
 * to a source, the Argument lens lists them, and a scene with a claim that
 * has nothing behind it isn't done (src/film-claims.ts).
 *
 * And "Generated pictures and the facts" (Depict): set to Strict, nothing
 * generated goes over a claim, or over a shot meant to show something real
 * — a shot chosen as generated there is back as it was planned, and comes
 * back generated if the film is set to Depict again (src/film-plan.ts,
 * `heldByStrict`).
 *
 * The other two wait for what they act on: "a breath after every claim" and
 * the look. A switch that changes nothing is not shown.
 *
 * THEY ARE RULES (invariant 1). Nothing about how a shot plays is stored on
 * the shot: the player's film is worked out from the plan, the section rules
 * and these, every time (src/film-player.ts). Switch one and the film plays
 * differently; switch it back and it plays as it did.
 *
 * NOTHING IS DELETED (invariant 6). A switch is a new row; the newest row for
 * a rule is where it stands, and every earlier one is still there to say what
 * it was and when.
 *
 * THE CONVERSATION SWITCHES THEM TOO — "captions on", "credit them at the
 * end", "no dissolves", "check the facts" — read with patterns, never by a model, and answered
 * with what changed (`wideAsk`, `wideSays`).
 */

import { isLook, LOOK_DEFAULT, type Look } from "./picture-look.ts";
import { countLabel } from "./film-count.ts";
import { type CapsLook, isCapsLook } from "./film-captions.ts";
import { signLabel } from "./film-sign.ts";
import { FINISH_DEFAULT, isFinish, setFinish, type FilmAsks, type FinishName } from "./film-finish.ts";
import { isRoom, type Room } from "./film-pace.ts";
import { ulid } from "./id.ts";

export const WIDE_RULES = ["voice", "camera", "house", "sections", "match", "score", "joins", "pace", "touches", "studio", "photos", "facts", "credits", "dates", "age", "dissolve", "captions", "loop", "strict", "read"] as const;
export type WideRule = (typeof WIDE_RULES)[number];
export type Wide = Record<WideRule, boolean> & { /** Which finish is over it (src/film-finish.ts). Absent is the house's. */ finish?: FinishName; /** How much room it leaves after what is said (src/film-pace.ts). Absent is the usual. */ room?: Room; /** What the running count counts (src/film-count.ts). Absent is no count. */ count?: string; /** How the captions look (src/film-captions.ts). Absent is the usual. */ caps?: CapsLook; /** The name in its corner (src/film-sign.ts). Absent is none. */ sign?: string; /** How generated pictures look (src/picture-look.ts). Absent is drawn. */ look?: Look; /** How its scenes should look and move, in the person's words (src/film-style.ts). Absent is nothing said. */ words?: string };

/** The canvas's defaults (`rule(id)`). */
export const WIDE_DEFAULT: Wide = { voice: true, camera: true, house: true, sections: true, match: false, score: true, joins: true, pace: true, touches: true, studio: true, photos: true, facts: false, credits: true, dates: false, age: false, dissolve: true, captions: false, strict: false, read: false, loop: false };

/** Each rule in the canvas's words (`RL`). */
export const WIDE_TEXT: Record<WideRule, { name: string; line: string }> = {
  match: {
    /* The first half of "one look over everything", on the owner's list of 27 Dec (decision 126; src/film-light.ts). */
    name: "Match the clips to each other",
    line: "Clips from different places are brought to about the same brightness, contrast and colour, so a dark one doesn’t cut to a washed-out one. Each is changed as little as it takes. Off by default.",
  },
  voice: {
    /* Not the canvas's: the owner's ask of 23 Dec, a film told with no voice (decision 61; src/film-plan.ts, `toldPlan`). */
    name: "Told in your voice",
    line: "You read the script and your reading sets the timing. Off, every line you would say is words on the picture instead, and nothing waits to be recorded.",
  },
  camera: {
    /* Not the canvas's: the owner's ask of 23 Dec, a film with no places kept for the person on camera (decision 61). */
    name: "You appear on camera",
    line: "The video keeps a place for each line you say to camera. Off, those shots are footage Scout looks for, and nothing waits for you to film it.",
  },
  house: {
    /* Not the canvas's: the owner's ask of 20 Dec, a look every film has from the start (src/house.ts). */
    name: "The house look",
    line: "A cool light and soft edges over every shot, a fine grain, a rush of air into each new section, and a quiet bed under the voice when there's no music. Off, the video is its shots and nothing over them.",
  },
  sections: {
    /* The owner's, 2 Jan 2027: "make the section titles their own on/off setting, and keep them off when I've turned them off" (decision 279). */
    name: "Section titles",
    line: "Each section opens with its number and its title, low on the left, for a few seconds. Choosing a finish doesn't change this.",
  },
  score: {
    /* Not the canvas's: the owner's ask of 22 Dec, "ambient and like cinematic sound track" (src/scene-score.ts). */
    /* And his ask of 26 Dec for a film of real clips: "sound effects music swell" (src/film-underscore.ts, decision 100). */
    name: "Music made for the video",
    line: "Low, dark synthesiser music written from the video itself, so a pause is never dead air. It comes up into a title, turns as a line starts, drops under your voice and stops while somebody in a clip is talking. Your own track takes its place. Off, the video is silent but for its voices.",
  },
  joins: {
    /* Not the canvas's: the owner's ask of 21 Dec, "each shot looked great … but the full video had no flow" (src/film-joins.ts). */
    /* And his of 26 Dec: "not have the end of another clip playing right before it gets cut off" (decision 100). */
    name: "Smooth the cuts",
    line: "A clip’s sound starts on its first word and stops as its last one ends. A title comes up over the next line’s picture, and that picture stays. A still drifts the way the shot before it was moving. Each shot’s page says what crosses its cuts. Off, every cut is clean.",
  },
  pace: {
    name: "Room to breathe",
    line: "The picture stays a moment after a line and after somebody’s own words, and longer at the end of a section. Where a line runs through several clips, each comes in where a phrase starts. Off, one thing follows the last with no pause, and clips under a line are all the same length.",
  },
  touches: {
    name: "Small sounds and slow moves",
    line: "A low hit as a title lands, air rising into it and into each new section, and a slow push in on clips nobody is heard in. Off, there are none.",
  },
  studio: {
    /* Not the canvas's: the owner's ask of 1 Jan 2027, after recording a whole video (src/film-studio.ts, decision 247). */
    name: "Studio sound",
    line: "Your recorded lines are cleaned up, so there’s no room, hiss or tinny edge in them, and every line and every clip is brought to about the same loudness, yours a little over theirs. What you recorded is kept. Off, you hear the recordings as they are.",
  },
  photos: {
    /* Not the canvas's: the owner's ask of 22 Dec, the look of design/look in every film (src/photo-table.ts). */
    name: "Film real photos like a documentary",
    line: "A photo or a scan lies on a table under a light, and the camera drifts over it, sharp where it’s looking, with dust in the air. Choose another camera on any shot’s page. Off, a photo fills the frame and pushes in slowly.",
  },
  facts: {
    name: "Check the facts",
    /* The canvas's line, whole: claims traced (src/film-claims.ts), a scene
       held open until they are (src/film-needs.ts), and the export saying
       what backs what (src/film-export.ts). */
    line: "For an essay that argues something: every claim is traced to a source, a scene isn’t done until its claims are backed, and the export says what backs what. Off, it’s just a video — nothing here asks about sources.",
  },
  credits: {
    name: "Credit every found shot on screen",
    line: "A small credit line, bottom right, for anything Scout found. Switch it off and the credits roll at the end instead.",
  },
  age: {
    /* On the owner's list, 1 Jan 2027 (decision 263; src/film-age.ts). */
    name: "Old clips look their age",
    line: "A clip from 2008 plays small and nearly square in the middle of the screen, the way it was watched. One from 2013 is wider and bigger, and from 2016 on a clip fills it. It goes by the day each video went up, so a clip whose day isn’t known fills the screen. Off by default.",
  },
  dates: {
    /* Not the canvas's: the owner's ask of 29 Dec (decision 167; src/video-about.ts). */
    name: "Say the channel and the day each clip was put up",
    line: "The credit on each clip gives the channel it is from and the date it was uploaded, as the video’s own page has them. They are filled in as clips are fetched by your computer. Off by default.",
  },
  dissolve: {
    name: "Dissolve into each new section; cut within it",
    line: "So a change of section feels like a turn, and the shots inside it run together.",
  },
  captions: {
    name: "Captions on every spoken line",
    /* The canvas goes on: "exports always carry a caption file either way".
       A film has no export yet, so that half waits for it. */
    line: "Burned into the picture as they’re said. Off by default.",
  },
  strict: {
    /* The canvas's `genfacts`, its name and its line. It is a choice of two, not a switch (`STRICT_CHOICES`). */
    name: "Generated pictures and the facts",
    line: "Depict: a generated picture can show what’s being talked about, even over a claim — it’s labelled “Depiction” on screen, and the claim keeps its receipt. Strict: nothing generated goes over a claim, for work that is all evidence.",
  },
  loop: {
    /* The owner's own rule for what goes on social media (25 Dec 2026, decision 83): his videos replay by themselves there, so "the ending flowing back into the start" with "breathing room at the end, not an abrupt stop". */
    name: "End by running back into the start",
    line: "For a video that replays by itself, the way a short does. The last picture holds for a breath, then turns into the video’s first frame, so the replay carries on from where the end left off. It adds two seconds. Off by default.",
  },
  read: {
    /* Not the canvas's: the choosing research's rule for a video about a named person (pass 4, the risk
       question), "Before this goes out, I confirm every line that says something about him". What tells
       that a line names someone, and what reading one is, are src/film-review.ts. */
    name: "Read every line that names someone before it goes out",
    line: "For a video about a real person: it can’t be rendered or exported until you have read each line that names someone, on the Script tab’s read-through. A line that changes has to be read again. Off by default.",
  },
};

/**
 * HOW A FILM IS TOLD, as the person chooses it when they start one (decision
 * 61): one of three, and each is two of the rules above, so it can be read
 * and changed under Rules like any other.
 */
export const TOLD_WAYS = ["words", "voice", "camera"] as const;
export type ToldWay = (typeof TOLD_WAYS)[number];
export const TOLD_TEXT: Record<ToldWay, { name: string; line: string }> = {
  words: { name: "Words on screen", line: "No voice and no camera. The script appears over the pictures, timed to the cuts." },
  voice: { name: "My voice", line: "You read the script through once. Your reading sets the timing of every cut." },
  camera: { name: "Me on camera", line: "It keeps a place for each line you say to camera and cuts the footage around it." },
};
/** What a new film is told with when nobody says: a voice over pictures, so nothing waits for the person to film themselves. */
export const TOLD_FIRST: ToldWay = "voice";
export const isToldWay = (v: unknown): v is ToldWay => typeof v === "string" && (TOLD_WAYS as readonly string[]).includes(v);
/** The two rules a way of telling is. */
export const toldRules = (way: ToldWay): { voice: boolean; camera: boolean } => ({ voice: way !== "words", camera: way === "camera" });
/** The way of telling the rules stand at. On camera with no voice isn't one of the three: it reads as words on screen, which is what plays. */
export const toldOf = (w: Pick<Wide, "voice" | "camera">): ToldWay => (!w.voice ? "words" : w.camera ? "camera" : "voice");

/** A new film told the way the person chose. Two switches, each a row like any other. */
export async function setTold(db: D1Database, projectId: string, way: ToldWay, now = Date.now()): Promise<void> {
  const r = toldRules(way);
  await setWide(db, projectId, "voice", r.voice, now);
  await setWide(db, projectId, "camera", r.camera, now + 1);
}

/** The choice as the two start screens draw it: three plain radio buttons and the chosen one's sentence. */
export function toldChoice(chosen: ToldWay = TOLD_FIRST): string {
  const opts = TOLD_WAYS.map(
    (w) =>
      `<label style="display:inline-flex;gap:7px;align-items:center;min-height:32px;cursor:pointer;white-space:nowrap"><input type="radio" name="told" value="${w}"${w === chosen ? " checked" : ""} title="${TOLD_TEXT[w].line}" style="margin:0;accent-color:#ECECF1">${TOLD_TEXT[w].name}</label>`,
  ).join("");
  return `<div role="radiogroup" aria-label="Told with" style="display:flex;gap:6px 16px;align-items:center;flex-wrap:wrap;font-size:13.5px;line-height:1.4;color:rgba(236,236,241,0.86)"><span style="color:rgba(236,236,241,0.55)">Told with</span>${opts}</div>`;
}

/** The two ways "Generated pictures and the facts" can stand, in the canvas's words: [not strict, strict]. */
export const STRICT_CHOICES = ["Depict it, labelled", "Strict"] as const;

export const isWideRule = (v: unknown): v is WideRule => typeof v === "string" && (WIDE_RULES as readonly string[]).includes(v);

/** Where the rules stand, from every switch there has been, oldest first: the newest of each wins. */
export function wideFrom(rows: Array<{ rule: string; on: boolean }>): Wide {
  const w: Wide = { ...WIDE_DEFAULT };
  for (const r of rows) if (isWideRule(r.rule)) w[r.rule] = r.on;
  /* A film from before the titles were a rule of their own: they came and went with the house look. */
  if (!rows.some((r) => r.rule === "sections")) w.sections = w.house;
  return w;
}

// ── said in the conversation ─────────────────────────────────────────────

const plain = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").trim();
const OFF = /\b(off|no|without|remove|hide|drop|stop|lose|don'?t|never)\b/;

/**
 * A rule asked for in the conversation, or null. Patterns over what was
 * said. A question about a rule ("are the captions on?") is not an ask.
 */
export function wideAsk(text: string): { rule: WideRule; on: boolean } | null {
  const t = plain(text);
  if (/\?$/.test(t) || /^(what|why|how|when|where|who|which|is|are|does|do|did|can|could|should|would)\b/.test(t)) return null;
  /* "Clean up my voice", "level the audio", "make the clips the same volume" — and "use my raw recording". */
  if (/\bstudio sound\b/.test(t) || /\b(clean|tidy)\b.{0,20}\b(up )?(the |my )?(voice|audio|recordings?|voiceover)\b/.test(t) || /\b(equali[sz]e|level|even out|balance|same (volume|loudness))\b.{0,30}\b(voices?|clips?|audio|volume|levels?|lines?|loudness)\b/.test(t) || /\b(voices?|clips?|lines?)\b.{0,24}\bsame (volume|loudness)\b/.test(t)) return { rule: "studio", on: !OFF.test(t) };
  if (/\b(raw|original|untouched) (recordings?|voice|audio)\b/.test(t)) return { rule: "studio", on: false };
  /* "Words on screen", "no voiceover", "I won't narrate it" — and "I'll narrate it", "use my voice". */
  if (/\bwords on (the )?(screen|picture)\b/.test(t) && !/\b(no|without|not|stop|drop|lose)\b.{0,12}\bwords on\b/.test(t)) return { rule: "voice", on: false };
  if (/\b(voice.?over|narrat\w*|my voice)\b/.test(t)) return { rule: "voice", on: !OFF.test(t) && !/\bwon'?t\b/.test(t) };
  /* "I won't be on camera", "no shots of me", "keep me off camera" — and "put me on camera". */
  if (/\b(on|to|off) camera\b/.test(t) || /\bshots? of me\b/.test(t)) return { rule: "camera", on: !OFF.test(t) && !/\b(won'?t|off camera|not)\b/.test(t) };
  /* "Check the facts", "trace my claims" — and "stop checking the facts". */
  if (/\b(check|checking|trace|tracing|source|sourcing)\b.{0,12}\b(facts?|claims?)\b/.test(t)) return { rule: "facts", on: !OFF.test(t) };
  if (/\b(captions?|subtitles?)\b/.test(t)) return { rule: "captions", on: !OFF.test(t) };
  if (/\bcredits?\b/.test(t)) {
    if (/(at the end|end credits|roll|together)/.test(t)) return { rule: "credits", on: false };
    if (/(on.?screen|each|every|as (it|they) appear)/.test(t)) return { rule: "credits", on: !OFF.test(t) };
    return null;
  }
  /* "Make it loop", "run the end back into the start", "loopable" — and "don't loop it", "no loop". */
  /* Asked for, not mentioned: "this section loops back on the last one" and "take me back to the start" are about something else. */
  if (/\b(no|don'?t|stop|without|never)\b.{0,16}\bloop(s|ed|ing)?\b/.test(t)) return { rule: "loop", on: false };
  if (/\bloopable\b/.test(t) || /^loop (it|this|the (film|video))\b/.test(t) || /\b(make|have|want|let|get|set)\b.{0,30}\bloop(s|ing)?\b/.test(t) || /\b(end|ending)\b.{0,40}\bback (in)?to the (start|beginning)\b/.test(t)) return { rule: "loop", on: true };
  if (/\bdissolv/.test(t)) return { rule: "dissolve", on: !OFF.test(t) };
  /* "Make it strict", "nothing generated over a claim" — and "depict it", "allow depictions". */
  if (/\bstrict\b/.test(t)) return { rule: "strict", on: !/\b(not|isn'?t|un)\s*strict\b/.test(t) && !/\b(off|drop|stop|lose|no more)\b.{0,12}\bstrict\b/.test(t) };
  if (/\b(nothing|no|never)\b.{0,20}\bgenerated\b.{0,24}\b(claims?|facts?)\b/.test(t)) return { rule: "strict", on: true };
  if (/\b(allow|let|use)\b.{0,24}\bdepictions?\b/.test(t) || /^depict\b/.test(t)) return { rule: "strict", on: false };
  /* "I read every line about him before it goes out", "nothing goes out unread" — and "stop making me read every line". */
  if (/\bread\b.{0,24}\b(every|each|all)\b.{0,24}\blines?\b/.test(t) || /\b(nothing|none of it)\b.{0,16}\bgoes out\b.{0,12}\bunread\b/.test(t)) return { rule: "read", on: !OFF.test(t) };
  if (/\b(hard cuts?|cut everywhere|cuts everywhere|straight cuts?)\b/.test(t)) return { rule: "dissolve", on: false };
  /* "J-cuts", "carry the sound across the cuts", "split edits" — and "clean cuts", "no J-cuts". */
  if (/\b(clean cuts?|cut clean)\b/.test(t)) return { rule: "joins", on: false };
  /* "Let it breathe", "more pauses" — and "no pauses", "stop pausing". One named place ("more space before the car wash") is a rule on that section (src/film-direction.ts). */
  if (/\b(let (it|the film|the video|this) breathe|room to breathe|(more|no|fewer|less|without) (pauses|breaths|breathing room))\b/.test(t)) return { rule: "pace", on: !/\b(no|fewer|less|without|don'?t|stop)\b/.test(t) };
  /* "No sound effects", "drop the whooshes" — and "add sound effects". */
  if (/\b(sound effects?|sfx|whoosh(es)?|the hits?)\b/.test(t)) return { rule: "touches", on: !OFF.test(t) };
  if (/\b([jl]-?cuts?|split edits?|the joins|sound bridges?|smooth (the )?cuts)\b/.test(t) || /\bcarry\b.{0,24}\b(sound|motion|movement)\b/.test(t)) return { rule: "joins", on: !OFF.test(t) };
  /* "Film my photos like a documentary", "photos on a table" — and "keep the photos flat". */
  if (/\b(photos?|pictures?|stills)\b.{0,24}\bflat\b/.test(t)) return { rule: "photos", on: OFF.test(t) };
  if (/\b(photos?|pictures?|stills)\b.{0,30}\b(on (a|the) table|like a documentary|documentary)\b/.test(t)) return { rule: "photos", on: !OFF.test(t) };
  /* "Turn the score off", "no soundtrack" — and "put the soundtrack back". */
  if (/\b(score|soundtrack)\b/.test(t) || /\b(no music|without music|(turn|switch|take|drop|lose|remove)\b.{0,16}\bmusic|music (off|back on|made for))\b/.test(t) || /\bmusic\b.{0,12}\bfrom the picture\b/.test(t)) return { rule: "score", on: !OFF.test(t) };
  /* "Make the old clips look old", "old footage should look its age", "make every clip the same size again". */
  if (/\b(old(?:er)?|early)\b.{0,20}\b(clips?|footage|videos?|uploads?)\b.{0,30}\b(look|play|seem|be|appear)\b.{0,20}\b(old(?:er)?|their age|its age|small(?:er)?|square|their time|its time|dated)\b/.test(t)) return { rule: "age", on: !/\b(don'?t|stop|no longer|never)\b/.test(t) };
  if (/\b(every|all)\b.{0,12}\b(clips?|videos?)\b.{0,20}\b(fill the (?:screen|frame)|full screen|the same size)\b/.test(t)) return { rule: "age", on: false };
  /* "Show the upload dates", "put the channel and date on each clip", "hide the dates". */
  if (/\b(upload(?:ed)?|clips?|videos?|channels?)\b.{0,30}\bdates?\b|\bdates?\b.{0,30}\b(clips?|videos?|channels?|uploaded|put up)\b|\bwhen (?:each|every|the) (?:clips?|videos?) (?:was|were) (?:uploaded|put up|posted)\b/.test(t) && /\b(show|put|say|add|give|hide|turn|switch|take|drop|lose|remove|no|with|without|stop)\b/.test(t)) return { rule: "dates", on: !OFF.test(t) && !/\b(hide|without)\b/.test(t) };
  /* "Match the clips", "make the colours match". */
  if (/\bmatch(ing|ed)?\b.{0,24}\b(clips?|colou?rs?|light|footage|shots)\b/.test(t) || /\b(clips?|colou?rs?|footage|shots)\b.{0,24}\bmatch(ing|ed)?\b/.test(t)) return { rule: "match", on: !OFF.test(t) };
  /* "Take the section titles off", "no chapter titles" — and "put the section titles back". */
  if (/\b(chapter|section) (marks?|titles?|cards?|numbers?|names?|headings?)\b/.test(t)) return { rule: "sections", on: !OFF.test(t) };
  /* "Drop the house look", "no grain" — and "put the house look back". */
  if (/\b(house look|house style|the look|grain)\b/.test(t)) return { rule: "house", on: !OFF.test(t) };
  return null;
}

const STANDS: Record<WideRule, [on: string, off: string]> = {
  match: ["The clips are matched to each other: about the same light and colour, wherever they are from.", "Every clip has the light and colour it came with."],
  voice: ["The video is told in your voice.", "The video is told with words on the picture. There is nothing to record."],
  camera: ["The video keeps a place for each line you say to camera.", "You are not on camera in this video. Those shots are footage Scout looks for."],
  house: ["The video has the house look: the light, the grain and the sound.", "The video has no house look: no light, no grain and no sound laid over it."],
  sections: ["Each section opens with its number and its title.", "No section titles."],
  score: ["The video has its own music, made for it.", "The video has no music of its own."],
  joins: ["A clip starts on its first word and stops as its last one ends, and a title shares its picture with the line after it.", "Every cut is clean: nothing carries across."],
  pace: ["The video has room to breathe: a pause after each line and clip, and clips that come in on a phrase.", "One thing follows the last with no pause."],
  touches: ["A title lands with a low hit, sections come in on air, and quiet clips are pushed in on slowly.", "No sounds on the cuts, and quiet clips hold still."],
  studio: ["Your recorded lines are cleaned up, and every voice in the video is at about the same loudness.", "Your lines and the clips are heard the way they were recorded."],
  photos: ["A real photo is filmed on a table: lit, with the camera drifting over it.", "A photo fills the frame and pushes in slowly."],
  facts: ["The video checks its facts: every claim is traced to a source.", "The video doesn’t ask about sources."],
  captions: ["Captions are on for every spoken line.", "Captions are off."],
  credits: ["Every found shot is credited on screen.", "Found shots are credited together at the end."],
  dates: ["Each clip’s credit has its channel and the day it was put up.", "Each clip is credited the way the script says it."],
  age: ["Old clips play as small as they were watched: small and square in 2008, wider in 2013, and the whole screen from 2016.", "Every clip fills the screen, whatever year it is from."],
  dissolve: ["The video dissolves into each new section and cuts within it.", "The video cuts everywhere, with no dissolves."],
  strict: ["The video is Strict: nothing generated goes over a claim.", "A generated picture can sit over a claim, labelled “Depiction”, and the claim keeps its receipt."],
  loop: ["The video ends by running back into its start: the last picture holds, then turns into the first frame.", "The video ends on its last shot."],
  read: ["The video can’t be rendered or exported until every line that names someone is read.", "The video goes out whether or not its lines are read."],
};

/** How the film stands on one rule, in a sentence. */
export const standsAs = (rule: WideRule, on: boolean): string => STANDS[rule][on ? 0 : 1];

/** What the conversation says once a rule is switched, or when it already stood that way. */
export function wideSays(rule: WideRule, on: boolean, already: boolean): string {
  const s = STANDS[rule][on ? 0 : 1];
  return already ? `${s} It was already that way.` : `${s} It’s a rule now, so you can switch it back under Rules.`;
}

// ── stored ───────────────────────────────────────────────────────────────

/** Where this film's rules stand. A film nobody has switched anything on stands on the defaults. */
export async function getWide(db: D1Database, projectId: string): Promise<Wide> {
  const { results } = await db
    .prepare("SELECT rule, on_, value FROM film_wide_rules WHERE project_id = ? ORDER BY created_at, rowid")
    .bind(projectId)
    .all<{ rule: string; on_: number; value: string | null }>();
  const finish = (results ?? []).filter((r) => r.rule === "finish" && isFinish(r.value)).at(-1)?.value as FinishName | undefined, room = (results ?? []).filter((r) => r.rule === "room" && isRoom(r.value)).at(-1)?.value as Room | undefined, count = (results ?? []).filter((r) => r.rule === "count").at(-1)?.value, sign = (results ?? []).filter((r) => r.rule === "sign").at(-1)?.value, caps = (results ?? []).filter((r) => r.rule === "caps").at(-1)?.value, look = (results ?? []).filter((r) => r.rule === "look" && isLook(r.value)).at(-1)?.value as Look | undefined, words = (results ?? []).filter((r) => r.rule === "style").at(-1)?.value;
  return { ...wideFrom((results ?? []).map((r) => ({ rule: r.rule, on: r.on_ === 1 }))), ...(finish && finish !== FINISH_DEFAULT ? { finish } : {}), ...(room && room !== "usual" ? { room } : {}), ...(count ? { count } : {}), ...(sign ? { sign } : {}), ...(isCapsLook(caps) && caps !== "usual" ? { caps } : {}), ...(look && look !== LOOK_DEFAULT ? { look } : {}), ...(words ? { words } : {}) };
}

/**
 * Switch a rule. A new row, never an update; a switch to where it already
 * stands writes nothing. True when it changed.
 */
export async function setWide(db: D1Database, projectId: string, rule: WideRule, on: boolean, now = Date.now()): Promise<boolean> {
  if (!isWideRule(rule)) return false;
  const stands = await getWide(db, projectId);
  if (stands[rule] === on) return false;
  /* The titles used to come and go with the house look, and a finish switches that on. Where they stand is written down before it moves, so it never moves them (decision 279). */
  if (rule === "house") await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, created_at) SELECT ?, ?, 'sections', ?, ? WHERE NOT EXISTS (SELECT 1 FROM film_wide_rules WHERE project_id = ? AND rule = 'sections')").bind(ulid(now), projectId, stands.sections ? 1 : 0, now, projectId).run();
  /* They are on the credits, so asking for them asks for those. */
  if (rule === "dates" && on && !stands.credits) await setWide(db, projectId, "credits", true, now);
  await db
    .prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(ulid(now), projectId, rule, on ? 1 : 0, now)
    .run();
  return true;
}

/** How much room the film leaves after each line: a row a time, the newest standing. The room is what "pace" lays, so asking for some of it puts that back on. */
export async function setRoom(db: D1Database, projectId: string, to: Room, now = Date.now()): Promise<boolean> {
  const w = await getWide(db, projectId), on = to === "usual" || w.pace ? false : await setWide(db, projectId, "pace", true, now);
  if ((w.room ?? "usual") === to) return on;
  await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'room', 1, ?, ?)").bind(ulid(now), projectId, to, now).run();
  return true;
}

/** How its captions look (src/film-captions.ts, decision 233). */
export async function setCaps(db: D1Database, projectId: string, to: CapsLook, now = Date.now()): Promise<boolean> {
  if (to === ((await getWide(db, projectId)).caps ?? "usual")) return false;
  await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'caps', 1, ?, ?)").bind(ulid(now), projectId, to, now).run();
  return true;
}

/** The name in the corner, or "" for none (src/film-sign.ts). It is part of the house look, so asking for one asks for that. */
export async function setSign(db: D1Database, projectId: string, to: string, now = Date.now()): Promise<boolean> {
  const label = signLabel(to), w = await getWide(db, projectId);
  if (label && !w.house) await setWide(db, projectId, "house", true, now);
  if (label === (w.sign ?? "")) return false;
  await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'sign', ?, ?, ?)").bind(ulid(now), projectId, label ? 1 : 0, label, now).run();
  return true;
}

/** What the running count counts, or "" for none (src/film-count.ts). */
export async function setCount(db: D1Database, projectId: string, to: string, now = Date.now()): Promise<boolean> {
  const label = countLabel(to);
  if (label === ((await getWide(db, projectId)).count ?? "")) return false;
  await db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, 'count', ?, ?, ?)").bind(ulid(now), projectId, label ? 1 : 0, label, now).run();
  return true;
}

/** What a script asks of the whole film (src/film-finish.ts, filmAsks), kept as its rules. */
export async function keepAsks(db: D1Database, projectId: string, a: FilmAsks, now = Date.now()): Promise<void> {
  if (a.room) await setRoom(db, projectId, a.room, now);
  if (a.loop) await setWide(db, projectId, "loop", true, now);
  if (a.dates) await setWide(db, projectId, "dates", true, now);
  if (a.count) await setCount(db, projectId, a.count, now);
  if (!a.finish && !a.match) return;
  const w = await getWide(db, projectId);
  if (a.finish) await setFinish(db, projectId, a.finish, w.finish ?? FINISH_DEFAULT, now);
  /* A finish is the house look's: one asked for by name is asked for with it. */
  if (a.finish && a.finish !== FINISH_DEFAULT && !w.house) await setWide(db, projectId, "house", true, now);
  if (a.match && !w.match) await setWide(db, projectId, "match", true, now);
}
