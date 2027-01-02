/**
 * THE ROOM. One surface, two states.
 *
 * Home and the Editor were two pages over the same object; One Take folds
 * them into one room with no project open and a project open
 * (`docs/handoff/02-SCREENS.md`). This is the no-project state — what used to
 * be Home, Footage and Projects, which were three pages describing one
 * library.
 *
 * THREE COLUMNS. Direction on the left at 360: what you can MAKE, and the
 * conversation under it. The thing itself in the centre: your footage, with
 * the archive summary, search across every transcript, and Videos ·
 * Highlights · Projects. The player on the right at 300 — only with a project
 * open, so it is not here yet.
 *
 * WHAT IS DELIBERATELY ABSENT. Scout, the podcast import and the storage
 * connections are drawn in the prototype and are not built, so they are not
 * rendered: the conventions check fails a permanently disabled control, and
 * it is right to. A verb that would open something real is here; one that
 * would apologise is not.
 */

import { STARTS as WAYS } from "./home-projects.ts";
import { ACCENT, C, FONT, RADIUS, SIZE, accentBg } from "../tokens.ts";
import { esc } from "../shell.ts";
import { composer, workingRow, type FinishedJob, type WorkingJob } from "./home.ts";
import { LINE, OUTSIDE_PREFS, PILL, type OutsidePref } from "../../outside.ts";
import { archiveSentence } from "../../archive.ts";
import type { MapMoment, MapThread } from "../../thread-map.ts";
import { closerQuote } from "../../closer.ts";
import { type AskMode } from "../../decide.ts";
import { type SwitchItem } from "../switcher.ts";

export type RoomTab = "videos" | "highlights" | "projects";

/** Whose footage the Highlights list is showing. The prototype's three. */
export const WHO = ["mine", "external", "all"] as const;
export type Who = (typeof WHO)[number];

export type Provenance = "mine" | "external";
/** Where an external moment is, which decides its badge and its colour. */
export type Acq = "linked" | "mission" | "verified";

export interface RoomData {
  /** The thread map under the archive sentence (src/thread-map.ts): each thread's typical moments and the one apart. */
  threadMap?: MapThread[];
  /** The person's saved recipes (src/recipe.ts), for the group under MAKE. And what opening one answered when it made no cut. */
  recipes?: Array<{ id: string; name: string; rules: number }>;
  recipeSaid?: string | null;
  /** The podcasts the person added (src/podcast-feeds.ts), on Videos, and what adding one just did. */
  podcasts?: Array<{ title: string; episodes: number }>;
  podcastSaid?: string | null;
  /**
   * Whether Scout may go outside, for the row at the foot of MAKE.
   *
   * Read rather than defaulted in the page, because the row's line and its
   * pill both change with it and a page that guessed would show one state
   * while the database held another.
   */
  outsidePref: OutsidePref;
  /** How much the assistant decides — the composer's dial. */
  askMode: AskMode;
  tab: RoomTab;
  /** The sources attached so far, by id. A cut started now is scoped to them. */
  attached: string[];
  /**
   * The EXTERNAL moments attached so far, by ledger id.
   *
   * A separate list because a ghost is not a source. `attached` becomes
   * `sourceIds` on the composer and is checked against the user's own
   * sources; a ledger id in that list would be dropped by the check, and if
   * it were not it would scope a cut to a video that is not here. These ride
   * as `ledgerIds` instead, and /api/begin turns them into missions.
   */
  ext: string[];
  /** What is being read or rendered right now. Empty when nothing is. */
  working: WorkingJob[];
  /** What stopped in the last day — the bell's one unique job, rehoused. */
  finished: FinishedJob[];
  /** What was searched for. */
  q: string;
  /** True when meaning search was asked for and could not answer. */
  meaningUnavailable: boolean;
  /** Which retriever was asked for. Both run; this is what the person chose. */
  mode: "meaning" | "exact";
  /** Every video read, newest first. */
  sources: Array<{
    id: string;
    title: string;
    poster_r2_key: string | null;
    /** The file a frame can be read from when there is no poster (its editing copy, or the original). */
    media_key?: string | null;
    transcript_state: string;
    duration_s: number | null;
    clips: number;
  }>;
  /**
   * WHOSE FOOTAGE IS SHOWN. Mine · External · All, from the prototype.
   *
   * It sits on Highlights alone, with the external count on its own chip,
   * because that is where the prototype puts it: a moment found outside your
   * footage is a MOMENT, in the same list as yours, and the filter is how you
   * stop it being lost among six hundred of your own.
   */
  who: Who;
  moments: Array<{
    id: string;
    quote: string;
    frame_r2_key: string;
    /** For a moment of your own: the file its own frame is read from, at `at_s`. Never set on an external moment (invariant 9: nothing of theirs is fetched). */
    media_key?: string | null;
    source_title: string;
    thread_name: string | null;
    /**
     * Yours, or found outside it.
     *
     * The prototype's own field, and doc 18's: "An external moment is
     * moment(provenance: external, acq: …), pointing at its ledger row. It
     * uses the same table and engine as the user's own moments."
     */
    provenance?: Provenance;
    /** Where it is: linked, out on a mission, or in hand. */
    acq?: Acq;
    /** Seconds into its source, for the timecode. Derived from word ids. */
    at_s?: number;
    /** How long it runs, for the chip in the corner of the frame. */
    dur_s?: number;
    /** The platform it was found on, which is the first thing the note says. */
    host?: string | null;
    attached?: boolean;
  }>;
  projects: Array<{ id: string; title: string; kind: string; updated_at: number }>;
  /** The same projects, as the switcher beside the title wants them. */
  switch: SwitchItem[];
  /** Totals for the summary line, counted rather than estimated. */
  /*
   * ONE PLACE A THREAD COUNT COMES FROM, which is `threads` below.
   *
   * It used to be here as well, and "a count that disagrees with its list is
   * a bug this product has already had twice" — three times, by the time the
   * Highlights tab was fixed. The number in the title row is now the length
   * of the list the paragraph names, so the two cannot come apart.
   */
  counts: { sources: number; moments: number; external: number };
  /**
   * The threads, biggest first, for the archive paragraph.
   *
   * Names AND counts: the paragraph says which one is returned to most, and
   * a list of names alone could not have told it.
   */
  threads: Array<{ name: string; moments: number }>;
}

/**
 * WHAT PRESSING A CARD PUTS IN THE BOX.
 *
 * The cards shipped as links to /?make=cut, which the server does not read —
 * six controls that looked like they started something and reloaded the page
 * unchanged. The conventions check missed it because they were links rather
 * than controls, which is a hole in the check as much as a bug in the cards.
 *
 * Each one now writes the sentence a person would have typed and leaves the
 * cursor in it. That is honestly what they do: One Take's cards start a
 * project outright, and starting one still needs the footage or the link that
 * only the next sentence can name. Filling the box is the true half of that,
 * and it is one mechanism with no special cases rather than four flows where
 * two would have to apologise.
 */
/** A way to start: what it is called, what it does in a sentence, and the words it puts in the box. */
export interface Start { name: string; what: string; say: string }
export const STARTS: Start[] = [
  { name: "A video essay", what: "Say what it argues. It plans the video and looks for what backs it.", say: "a video about " },
  { name: "Tighten a recording", what: "Takes the dead air, the repeats and the tangents out of one recording.", say: "tighten this" },
  { name: "Shorts from a long video", what: "Finds the clips that stand on their own, with the reason for each.", say: "find the bits that stand alone" },
  { name: "React to a video", what: "Somebody else's video, and your answers to it. Paste its link or add the file.", say: "react to " },
  { name: "What happened, in order", what: "A story from everything you've recorded, by when it happened.", say: "what happened, in order" },
  { name: "Every time I say…", what: "A supercut: every moment that matches a phrase, and nothing else.", say: "every time I mention " },
];
/* The ones that aren't a sentence are pages of their own, and are the same ones Projects offers (src/ui/pages/home-projects.ts): one list, so the two can't disagree about how you start. */

/**
 * THE WAYS TO START, as a row of chips under the box.
 *
 * They were ten cards in a column above it (MAKE, AS YOUR ARCHIVE GROWS, THE
 * SAMPLE FILM), each with a coloured tag and a line of small print, and the
 * box was under all of them. A chip is a name; what it does is its title and
 * is said under the box once it is pressed. Each still does the one true
 * thing the cards did: it writes the sentence a person would have typed and
 * leaves the cursor in it.
 */
const CHIP = `flex:none;font-family:inherit;font-size:${SIZE.secondary};font-weight:500;padding:7px 13px;border-radius:999px;background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.1);color:${C.ink70};border:none;cursor:pointer;text-decoration:none;white-space:nowrap`;
function starters(recipes: NonNullable<RoomData["recipes"]>, attached: string[], said: string | null): string {
  return `<div class="starters" style="margin-top:18px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center">
    ${WAYS.filter((v) => v.href !== "/make" && v.href !== "/footage").map((v) => `<a href="${v.href}" title="${esc(v.what)}" style="${CHIP}">${esc(v.name)}</a>`).join("")}
    ${STARTS.map((v) => `<button class="make-card" type="button" data-make="${esc(v.say)}" title="${esc(v.what)}" style="${CHIP}">${esc(v.name)}</button>`).join("")}
  </div>
  ${recipesGroup(recipes, attached, said)}`;
}

/** The Scout preference (src/outside.ts). On Settings since 22 Dec: it is a default, and it was a row on the screen for starting something. */
export function scoutRow(pref: OutsidePref): string {
  const states = OUTSIDE_PREFS.map(
    (p) => `data-pill-${p}="${esc(PILL[p])}" data-line-${p}="${esc(LINE[p])}"`,
  ).join(" ");
  return `<div id="scoutRow" tabindex="0" role="button" ${states} title="Scout is how a video gets better than your footage alone: he reads the cut, sees what it&rsquo;s missing, and goes looking &mdash; links, never downloads."
    style="margin-top:16px;display:flex;align-items:center;gap:11px;padding:9px 11px;border-radius:8px;background:#121216;box-shadow:inset 0 0 0 1px rgba(94,184,201,0.22);cursor:pointer">
    <div style="flex:1;min-width:0">
      <div style="font-size:${SIZE.secondary};font-weight:600">Scout makes it better</div>
      <div id="scoutRowLine" style="margin-top:1px;font-size:${SIZE.meta};color:${C.ink45};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(LINE[pref])}</div>
    </div>
    <span id="scoutPref" role="button" tabindex="0" data-pref="${esc(pref)}" style="flex:none;font-size:${SIZE.pill};font-weight:600;padding:3px 8px;border-radius:4px;background:rgba(94,184,201,0.14);color:${ACCENT.cyan};white-space:nowrap;cursor:pointer">${esc(PILL[pref])}</span>
  </div>`;
}

/** The heading over the person's recipes on Home, and what a row says under its name. */
export const RECIPES_LABEL = "Your recipes";
export const recipeLine = (rules: number, attached: number): string =>
  `${rules} ${rules === 1 ? "rule" : "rules"} · ${attached ? "opens a cut of what’s attached" : "attach a video below first"}`;

/**
 * YOUR RECIPES: sets of rules saved from a cut (the canvas: "Saved — it is
 * now a starting point on Home"). A row is a form, like the sample film's:
 * it opens a project. What it opens a cut OF is the footage attached on the
 * right, sent with it; with nothing attached the row says so and the route
 * answers the same. Absent when there are none, so the column is as the
 * canvas draws it until a recipe is saved.
 */
function recipesGroup(recipes: NonNullable<RoomData["recipes"]>, attached: string[], said: string | null): string {
  if (!recipes.length) return "";
  return `<div id="recipes" style="margin-top:14px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:center;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <span style="font-size:${SIZE.meta};color:${C.ink45}">${RECIPES_LABEL}</span>
    ${recipes
      .map(
        (r) => `<form method="post" action="/recipes/${esc(encodeURIComponent(r.id))}/use" style="margin:0">
        <input type="hidden" name="attach" value="${esc(attached.join(","))}">
        <button type="submit" data-content title="${esc(recipeLine(r.rules, attached.length))}" style="${CHIP}">${esc(r.name)}</button>
      </form>`,
      )
      .join("")}</div>
    ${said ? `<div data-content class="recipe-said" role="status" style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.5;color:${ACCENT.red};text-align:center">${esc(said)}</div>` : ""}`;
}

/**
 * WHAT'S IN YOUR ARCHIVE — a paragraph, as the prototype has it.
 *
 * It showed a count for as long as the room has existed, which CLAUDE.md
 * names as one of the three things a night of building from documents and
 * grepped strings got wrong: "the archive summary was a count where a
 * paragraph goes."
 *
 * The sentence itself is in src/archive.ts, with the argument for why it is
 * not the prototype's exact words and why it is not a model call. The short
 * version: it says the part that is counted, and the count is still what
 * comes back for an archive with no topic running through it yet.
 *
 * data-content, AND WHO CHECKS THE WORDS INSTEAD. The line is assembled from
 * the person's own thread names and their counts, so it is text the data
 * wrote and the strings rule cannot match it against a prototype that holds
 * a different library. That leaves the scaffolding — "threads run through",
 * "The one you come back to most is" — unchecked by the gate, so it is
 * pinned by exact string in test/archive.test.ts, which asserts the whole
 * sentence rather than a fragment of it for exactly this reason.
 */
/** The thread map's fold, and the line over each thread's one apart. */
export const THREAD_MAP_SAYS = "Each thread in four moments: three like it, and one that isn’t";
export const THREAD_APART = "The one unlike the rest:";

function archiveCard(d: RoomData): string {
  const line = archiveSentence({
    sources: d.counts.sources,
    moments: d.counts.moments,
    threads: d.threads,
  });
  if (!line) return "";
  return `<div style="padding:13px 15px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">${ARCHIVE_HEAD}</div>
    <div data-content style="margin-top:7px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${esc(line)}</div>
    ${mapOf(d.threadMap ?? [])}
  </div>`;
}

export const ARCHIVE_HEAD = "What’s in your footage";

/** Each thread as four things to play: three like it, and the one that isn't. Folded, so the sentence stays the card. */
function mapOf(threads: MapThread[]): string {
  const shown = threads.filter((t) => t.typical.length);
  if (!shown.length) return "";
  const play = (m: MapMoment) =>
    `<a href="/sources/${esc(m.sourceId)}?t=${m.atS}" data-content style="display:block;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70};text-decoration:none;text-wrap:pretty">“${esc(closerQuote(m.quote, 90))}”</a>`;
  return `<details data-thread-map style="margin-top:10px"><summary style="cursor:pointer;font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">${esc(THREAD_MAP_SAYS)}</summary>
    <div style="margin-top:8px;display:flex;flex-direction:column;gap:12px">${shown
      .map(
        (t) => `<div><div data-content style="font-size:${SIZE.secondary};font-weight:600;color:${C.ink}">${esc(t.name)} <span style="font-weight:400;color:${C.ink45}">· ${t.moments} moment${t.moments === 1 ? "" : "s"}</span></div>
      <div style="margin-top:4px;display:flex;flex-direction:column;gap:3px">${t.typical.map(play).join("")}</div>
      ${t.outlier ? `<div style="margin-top:5px;font-size:${SIZE.meta};color:${C.ink45}">${esc(THREAD_APART)}</div>${play(t.outlier)}` : ""}</div>`,
      )
      .join("")}</div></details>`;
}

const TABS: Array<[RoomTab, string]> = [
  ["videos", "Videos"],
  ["highlights", "Highlights"],
  ["projects", "Projects"],
];

function tabs(active: RoomTab, counts: RoomData["counts"], projects: number): string {
  const n = (t: RoomTab) => (t === "videos" ? counts.sources : t === "highlights" ? counts.moments : projects);
  /* Projects is on the bar now, on every page; here it was a third way to the same list, and pressing it left the room. */
  return `<div style="display:flex;gap:16px;align-items:baseline;flex-wrap:wrap">${TABS.filter(([t]) => t !== "projects").map(
    ([t, name]) =>
      `<a href="/?tab=${t}" style="font-size:${SIZE.body};text-decoration:none;color:${t === active ? C.ink : C.ink45};font-weight:${t === active ? 600 : 500}">${name}<span data-content style="margin-left:6px;font-size:${SIZE.meta};font-family:${FONT.mono};color:${C.ink32}">${n(t)}</span></a>`,
  ).join("")}</div>`;
}

/**
 * SEARCH ACROSS EVERY TRANSCRIPT, in one box.
 *
 * The thing the library exists for: "where do I talk about money" over
 * everything you have ever shot, rather than over one video at a time. It
 * runs the hybrid retrieval that now exists — meaning and exact words as
 * peers, fused by rank — so a proper name and a paraphrase both land.
 *
 * It says when it could not use the better half, in the same sentence the
 * Footage page uses, because it is the same fact and a second wording for it
 * would be a second thing to keep true.
 */
function searchBar(q: string, unavailable: boolean, mode: "meaning" | "exact"): string {
  return `<form method="get" action="/" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
    <input type="hidden" name="tab" value="highlights"/>
    <!-- Classless for the same reason the verb cards are: it is a real form
         that submits itself, so there is nothing for the client to wire, and
         a class would claim otherwise. -->
    <input type="search" name="q" value="${esc(q)}" autocomplete="off"
      placeholder="Search every transcript by meaning — “money”, “Mum”, “where I decide”"
      style="flex:1 1 240px;min-width:min(200px,100%);padding:10px 12px;border-radius:${RADIUS.card};background:${C.surface};border:none;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);color:${C.ink};font-family:inherit;font-size:${SIZE.body}"/>
    <!--
      BY MEANING OR EXACT WORDS, which the prototype offers and I had left
      out — the whole point of the two retrievers is that a person can ask
      for either. The mode parameter is read by the server, so the gate's
      rule about linked queries covers it. NO BACKTICKS IN HERE: this is
      inside a template literal and quoting a name with them ends it.
    -->
    <span style="flex:none;display:flex;gap:2px;align-items:center">
      <button type="submit" name="mode" value="meaning" style="font-size:${SIZE.meta};font-weight:600;padding:7px 11px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:inherit;background:${mode === "exact" ? "transparent" : C.raised};color:${mode === "exact" ? C.ink32 : C.ink}">By meaning</button>
      <button type="submit" name="mode" value="exact" style="font-size:${SIZE.meta};font-weight:600;padding:7px 11px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:inherit;background:${mode === "exact" ? C.raised : "transparent"};color:${mode === "exact" ? C.ink : C.ink32}">Exact words</button>
    </span>
    ${
      unavailable
        ? `<div style="flex:1 1 100%;padding:10px 12px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};color:${C.ink45}">Searching the words that were said. Meaning search isn't switched on yet.</div>`
        : ""
    }
  </form>`;
}

const empty = (text: string) =>
  `<div data-content style="margin-top:20px;font-size:${SIZE.secondary};color:${C.ink45}">${esc(text)}</div>`;

/**
 * ATTACHING IS A LINK, not a checkbox.
 *
 * The room is server-rendered and the selection has to survive a page load,
 * so it lives in the URL: ?attach=a,b. No client state to lose, no second
 * copy of the truth, and the gate can see all of it — its new rule about
 * links already demands that `attach` be a query the server reads.
 *
 * Toggling, because attaching the same video twice is a thing people do and
 * the second press should take it off rather than add it again.
 */
interface RoomState {
  tab: RoomTab;
  attached: string[];
  ext: string[];
  who: Who;
  q: string;
  mode: "meaning" | "exact";
}

/*
 * EVERY LINK IN THE ROOM CARRIES THE WHOLE ROOM.
 *
 * `/?tab=highlights` alone drops the attach list, which is how attaching two
 * videos and then switching to Mine threw the selection away. The state is
 * small and it is all in the URL, so one builder writes every link and
 * nothing can forget a field: a patch says what changed and the rest comes
 * along. Defaults are left off so the plain `/` stays plain.
 */
function roomHref(st: RoomState, patch: Partial<RoomState> = {}): string {
  const n = { ...st, ...patch };
  const p: string[] = [`tab=${n.tab}`];
  if (n.attached.length) p.push(`attach=${n.attached.map(encodeURIComponent).join(",")}`);
  if (n.ext.length) p.push(`ext=${n.ext.map(encodeURIComponent).join(",")}`);
  if (n.who !== "all") p.push(`who=${n.who}`);
  if (n.q) p.push(`q=${encodeURIComponent(n.q)}`);
  if (n.mode === "exact") p.push("mode=exact");
  return `/?${p.join("&")}`;
}

/** On, off. Attaching the same thing twice should take it off again. */
const toggle = (list: string[], id: string): string[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

function attachHref(st: RoomState, id: string): string {
  return roomHref(st, { attached: toggle(st.attached, id) });
}

/** The same toggle for a ghost, into the other list. */
function extHref(st: RoomState, id: string): string {
  return roomHref(st, { ext: toggle(st.ext, id) });
}

/** How far into a video its row's frame is read from when it has no poster: a second in, past a black first frame. */
export const FRAME_IN_MS = 1000;
/** A frame the page paints by seeking the file (client.ts, paintMoments: one at a time, only when in view). Empty until then, so what is under it shows. */
const frameCanvas = (mediaKey: string, atMs: number, w: number, h: number): string =>
  `<canvas class="short-frame" data-media="${esc(mediaKey)}" data-at="${Math.max(0, Math.round(atMs))}" width="${w}" height="${h}" style="position:absolute;inset:0;width:100%;height:100%;display:block"></canvas>`;

function videoRow(s: RoomData["sources"][number], st: RoomState): string {
  /* The four real states (src/sources.ts), not invented ones — an earlier
     version of this checked for "done" and "error", which the column never
     holds, so every video read as "reading" for ever. */
  const read =
    s.transcript_state === "ready" ? ""
    : s.transcript_state === "failed" ? "couldn't read it"
    : s.transcript_state === "running" ? "being read"
    : "waiting to be read";
  /*
   * TWO GESTURES, TWO CONTROLS. The row opens the transcript; the button
   * attaches. One control doing both could only ever do the wrong one half
   * the time. A span wraps them, because a browser will not nest a link in a
   * link.
   *
   * This function also closed with </button> while opening with <a>, from the
   * commit that turned the verb cards into buttons — that edit replaced every
   * matching close tag in the file rather than its own. Browsers are lenient
   * enough that nothing looked wrong, which is exactly why it survived.
   */
  const on = st.attached.includes(s.id);
  /* A video that has been read says nothing about it: that is the usual thing. One that is waiting, being read or couldn't be says so. (It wore a green READ · WORDS badge, the prototype's, which told nobody anything they could act on.) */
  const mins = s.duration_s ? `${Math.floor(s.duration_s / 60)}:${String(Math.round(s.duration_s % 60)).padStart(2, "0")}` : "";
  return `<span style="display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:${RADIUS.card};background:${C.surface}">
    <a href="/sources/${esc(s.id)}" style="display:flex;gap:12px;align-items:center;flex:1;min-width:0;text-decoration:none;color:inherit">
      <span style="flex:none;width:72px;aspect-ratio:16/9;border-radius:4px;overflow:hidden;background:${C.canvas};display:block;position:relative">${
        s.poster_r2_key
          ? `<img loading="lazy" src="/media/${esc(s.poster_r2_key)}" alt="" style="width:100%;height:100%;object-fit:cover"/>`
          : /* No poster was kept for it: its own frame, a second in, painted by the page (client.ts, paintMoments). */
            s.media_key
            ? frameCanvas(s.media_key, FRAME_IN_MS, 144, 81)
            : ""
      }</span>
      <span style="flex:1;min-width:0">
        <span data-content style="display:block;font-size:${SIZE.body};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}</span>
        <span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${s.transcript_state === "failed" ? ACCENT.red : C.ink45}">${esc(
        [mins, read, s.clips ? `${s.clips} moment${s.clips === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · "),
      )}</span>
      </span>
    </a>
    <a href="${esc(attachHref(st, s.id))}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 10px;border-radius:${RADIUS.button};background:${on ? accentBg(ACCENT.green) : C.pill};color:${on ? ACCENT.green : C.ink};text-decoration:none;white-space:nowrap">${on ? "Attached" : "Attach"}</a>
  </span>`;
}

/**
 * MINE · EXTERNAL · ALL, on Highlights only.
 *
 * The external chip carries its own count, which is the prototype's and is
 * the point of the control: the question a person has is "did Scout find
 * anything", and a filter that made them click to find out would answer it
 * one click too late.
 *
 * The title is the prototype's sentence, word for word. It is the only place
 * invariant 9 is explained to a person at the moment it matters — "linked,
 * never downloaded" beside the things that were linked.
 */
function whoFilter(st: RoomState, external: number): string {
  const label = (w: Who) => (w === "mine" ? "Mine" : w === "external" ? `External · ${external}` : "All");
  return (
    `<div title="External: found outside your footage or added (a podcast) — linked, never downloaded. ` +
    `They attach like anything else and ride into the cut as ghosts until you grab them." ` +
    `style="flex:none;display:flex;gap:2px;padding:2px;border-radius:${RADIUS.button};background:${C.surface}">` +
    WHO.map(
      (w) =>
        `<a href="${esc(roomHref(st, { tab: "highlights", who: w }))}" style="font-size:${SIZE.meta};` +
        `font-weight:600;padding:4px 9px;border-radius:3px;` +
        `background:${w === st.who ? C.active : "transparent"};` +
        `color:${w === st.who ? C.ink : C.ink45};text-decoration:none;white-space:nowrap">${esc(label(w))}</a>`,
    ).join("") +
    `</div>`
  );
}

/**
 * The badge an external moment wears, which is where it is rather than what
 * it is worth.
 *
 * `linked` and `mission` are both gold because both are something for the
 * user to do; `verified` and `Attached` are green because both are in hand.
 * The prototype's colours, and they carry the same meaning as the board's.
 */
function momentBadge(m: RoomData["moments"][number]): { text: string; bg: string } | null {
  if (m.attached) return { text: "Attached", bg: ACCENT.green };
  if (m.provenance !== "external") return null;
  if (m.acq === "verified") return { text: "External · acquired", bg: ACCENT.green };
  if (m.acq === "mission") return { text: "External · mission open", bg: ACCENT.gold };
  return { text: "External · linked", bg: ACCENT.gold };
}

/*
 * THE NOTE UNDER THE QUOTE, which is the prototype's line exactly:
 *
 *   note: (isExt ? (S.host || "outside") + " · " : "") + (m.strand || …)
 *
 * The platform comes FIRST for an external moment, before the thread, because
 * the first thing a person needs to know about a moment that is not theirs is
 * whose it is. "outside" when the host is not known, which is still true.
 */
function momentNote(m: RoomData["moments"][number]): string {
  const strand = m.thread_name ?? m.source_title;
  return m.provenance === "external" ? `${m.host || "outside"} · ${strand}` : strand;
}

/**
 * A MOMENT CARD IS A LINK NOW.
 *
 * "Click a moment to attach it" has been on this page since the room was
 * built, over a div that did nothing. An external moment toggles into `ext`
 * and a moment of your own into `attach`, so one card does both and the only
 * difference is which list it lands in.
 */
/**
 * WHAT THE HIGHLIGHTS TAB COUNTS.
 *
 * This file says twice that a count which disagrees with its list is a bug
 * this product has already had — and it had it a third time, because the tab
 * read the user's own moments while the list showed three of Scout's finds
 * beside them. A library with nothing of its own said 0 over three cards.
 *
 * It lives here rather than in the route because the rule belongs with the
 * list it describes, and because a rule in a route handler is a rule nothing
 * can test: removing it left every test in this repo green.
 */
export function momentsShown(who: Who, own: number, external: number): number {
  if (who === "mine") return own;
  if (who === "external") return external;
  return own + external;
}

/** m:ss, or h:mm:ss past the hour — a Twitch VOD is hours long. */
export function clock(s: number | undefined): string {
  if (s === undefined || !Number.isFinite(s)) return "";
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

function momentCard(m: RoomData["moments"][number], st: RoomState): string {
  const isExt = m.provenance === "external";
  const badge = momentBadge(m);
  const ring = m.attached
    ? `box-shadow:inset 0 0 0 1.5px ${ACCENT.green};`
    : "box-shadow:inset 0 0 0 1px rgba(255,255,255,0.05);";
  /*
   * A FRAMELESS CARD SAYS WHERE THE MOMENT IS INSTEAD.
   *
   * An external moment has no frame and must not: a still would be a thing
   * fetched and stored, which is the line invariant 9 draws. Rendering the
   * empty box was honest and looked broken — three black rectangles down a
   * grid of your own footage. The host and the timecode go in its place,
   * which is the one picture of an external moment we are entitled to.
   */
  /*
   * ITS OWN FRAME. `frame_r2_key` is the video's poster, so every moment of
   * one video wore the same picture, and a video with no poster gave its
   * moments none. A moment of your own is painted from its own second of
   * the file, over whatever is under it: the poster until the frame comes,
   * or the words when there is neither. The Footage page has done this
   * since its cards were rebuilt; this is the same painter.
   */
  const own = !isExt && m.media_key && m.at_s !== undefined ? frameCanvas(m.media_key, Math.round(m.at_s * 1000), 320, 180) : "";
  const picture = m.frame_r2_key
    ? `<img loading="lazy" src="/media/${esc(m.frame_r2_key)}" alt="" style="width:100%;height:100%;object-fit:cover"/>${own}`
    : /*
       * MARKED ON THE SPANS THAT HOLD THE DATA, not on the box around them.
       *
       * data-content was on the wrapper, which is a flex container with no
       * text of its own, and the two spans inside it — a video's title and a
       * timestamp — carried nothing. The strings rule reads text nodes, so it
       * read "Tuesday — the kitchen one" as UI copy and asked the prototype
       * for it. A mark on a parent exempts nothing; it has to sit where the
       * interpolation is.
       */
      `<span style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;font-family:${FONT.mono};color:${C.ink32}">` +
      `<span data-content style="font-size:${SIZE.secondary}">${esc(m.host || (isExt ? "outside" : m.source_title))}</span>` +
      (m.at_s === undefined ? "" : `<span data-content style="font-size:${SIZE.meta}">at ${esc(clock(m.at_s))}</span>`) +
      `</span>` + own;
  return `<a data-moment="${esc(m.id)}" href="${esc(isExt ? extHref(st, m.id) : attachHref(st, m.id))}" title="${m.attached ? "Detach" : "Attach"}" style="display:flex;flex-direction:column;border-radius:${RADIUS.card};background:${C.surface};overflow:hidden;${ring}text-decoration:none;color:inherit">
    <span style="position:relative;aspect-ratio:16/9;background:${C.canvas};display:block">${picture}${
      /* Top right, 10px, as the prototype has it. It was top LEFT in the
         first version, where the prototype puts the source letter. */
      badge
        ? `<span data-content style="position:absolute;right:6px;top:6px;font-size:${SIZE.meta};font-weight:600;padding:2px 6px;border-radius:3px;background:${badge.bg};color:#101013">${esc(badge.text)}</span>`
        : ""
    }${
      m.dur_s === undefined
        ? ""
        : `<span data-content style="position:absolute;right:6px;bottom:6px;font-size:${SIZE.meta};font-family:${FONT.mono};padding:2px 5px;border-radius:3px;background:rgba(11,11,13,0.8);color:${C.ink70}">${esc(clock(m.dur_s))}</span>`
    }</span>
    <span style="padding:10px 11px;display:block">
      <span data-content style="display:block;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${esc(m.quote.slice(0, 110))}</span>
      <span style="margin-top:5px;display:flex;align-items:center;gap:6px">
        <span data-content style="flex:1;min-width:0;font-size:${SIZE.meta};color:${C.ink32};font-family:${FONT.mono};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(momentNote(m))}</span>
        <span data-content style="flex:none;font-size:${SIZE.meta};color:${C.ink32};font-family:${FONT.mono}">${esc(clock(m.at_s))}</span>
      </span>
    </span>
  </a>`;
}


/*
 * A PODCAST, the canvas's Add footage row (Editor.dc.html): "A show's feed —
 * every episode becomes searchable by what was said. Lands under
 * Highlights → External." Here, the newest episodes that publish a
 * transcript, which is what can be read without paying to transcribe.
 */
export const PODCAST_HEAD = "Search a podcast’s episodes too";
export const PODCAST_LINE = "Paste a podcast’s feed address. Its newest episodes that publish a transcript become searchable by what was said, under Highlights. Nothing is downloaded.";
function podcastCard(d: RoomData): string {
  const shows = d.podcasts ?? [];
  /* Folded: it is one more place footage can come from, and it sat open in the middle of the page (the owner, 22 Dec: "i don't understand what the podcast thing is and why that's like in the center"). Open when it has just answered or has shows in it. */
  return `<details id="podcasts" ${d.podcastSaid || shows.length ? "open" : ""} style="margin-top:22px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <summary style="cursor:pointer;font-size:${SIZE.secondary};color:${C.ink45};list-style-position:inside">${PODCAST_HEAD}</summary>
    <div style="margin-top:10px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface}">
      <div style="font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70};max-width:620px">${PODCAST_LINE}</div>
      ${d.podcastSaid ? `<div data-content role="status" style="margin-top:9px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${esc(d.podcastSaid)}</div>` : ""}
      <form method="post" action="/podcasts" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">
        <input name="feed" required aria-label="The podcast's feed address" placeholder="https://…/feed.xml" style="flex:1 1 240px;min-width:0;background:${C.canvas};border:none;outline:none;color:${C.ink};font-size:${SIZE.secondary};font-family:inherit;padding:9px 12px;border-radius:${RADIUS.input};box-shadow:inset 0 0 0 1px rgba(255,255,255,0.07)"/>
        <button type="submit" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:8px 16px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer;font-family:inherit">Add it</button>
      </form>
      ${shows.length ? `<div style="margin-top:12px;display:flex;flex-direction:column;gap:4px">${shows.map((s) => `<div style="display:flex;gap:10px;font-size:${SIZE.meta}"><span data-content style="flex:1;min-width:0;color:${C.ink70};overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.title)}</span><span data-content style="flex:none;color:${C.ink45};font-family:${FONT.mono}">${s.episodes} episode${s.episodes === 1 ? "" : "s"}</span></div>`).join("")}</div>` : ""}
    </div>
  </details>`;
}

/** The centre column: your footage. */
/** Said where footage would be, to somebody with none. */
export const NO_FOOTAGE = { head: "Working from your own recordings?", line: "Add a video. It is read once, and every cut you make from it after that is free.", press: "Add a video" } as const;

function footage(d: RoomData): string {
  const st: RoomState = { tab: d.tab, attached: d.attached, ext: d.ext, who: d.who, q: d.q, mode: d.mode };
  /* Somebody with nothing yet is shown one thing to do, and none of the tabs, the search or the summary of an archive there isn't. */
  const any = d.counts.sources > 0 || d.counts.moments > 0 || d.counts.external > 0 || Boolean(d.q) || d.tab === "highlights";
  const add = (says: string, strong: boolean): string =>
    `<label for="filePick" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${strong ? C.ink : C.pill};color:${strong ? C.canvas : C.ink};cursor:pointer;white-space:nowrap">${says}</label>`;
  const head = `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <h2 style="margin:0;font-size:${SIZE.body};font-weight:600">Your footage</h2>
      ${d.counts.sources ? `<span data-content style="font-size:${SIZE.secondary};color:${C.ink45}">${d.counts.sources} ${d.counts.sources === 1 ? "video" : "videos"}</span>` : ""}
      <span style="flex:1"></span>
      ${any ? add("Add footage", false) : ""}
    </div>`;
  if (!any) {
    return `<section style="max-width:760px;margin:clamp(28px,5vh,44px) auto 0">
      <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:14px 16px;border-radius:${RADIUS.card};box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08)">
        <span style="flex:1 1 260px;min-width:0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink45}"><b style="font-weight:600;color:${C.ink}">${NO_FOOTAGE.head}</b><br>${NO_FOOTAGE.line}</span>
        ${add(NO_FOOTAGE.press, false)}
      </div>
      ${podcastCard(d)}
    </section>`;
  }
  let body: string;
  if (d.tab === "highlights") {
    body = d.moments.length
      ? `<div style="margin-top:14px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:14px">${d.moments.map((m) => momentCard(m, st)).join("")}</div>`
      /* The empty line depends on who is being asked about: "add a clip back" is nonsense under External, where Scout has either not run or found nothing. */
      : empty(
          d.q
            ? "No footage yet"
            : d.who === "external"
              ? "Nothing from outside yet — Scout finds and links; it never downloads."
              : "Nothing kept yet — add a clip back.",
        );
  } else {
    body = (d.sources.length
      ? `<div style="margin-top:14px;display:flex;flex-direction:column;gap:6px">${d.sources.map((v) => videoRow(v, st)).join("")}</div>`
      : empty("Nothing here yet — upload a video and it starts transcribing.")) + podcastCard(d);
  }
  return `<section style="margin-top:clamp(36px,7vh,64px);display:flex;flex-direction:column;gap:14px">
    ${head}
    <div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">
      ${tabs(d.tab, d.counts, d.projects.length)}
      ${d.tab === "highlights" ? whoFilter(st, d.counts.external) : ""}
      <span style="flex:1 1 200px;min-width:min(180px,100%);font-size:${SIZE.meta};color:${C.ink32};text-align:right">${ATTACH_SAYS}</span>
    </div>
    ${searchBar(d.q, d.meaningUnavailable, d.mode)}
    ${archiveCard(d)}
    ${body}
  </section>`;
}

/** Over the list, to somebody who has footage. */
export const ATTACH_SAYS = "Click a video or a moment to attach it to what you make.";
export const NEW_ASKS = "What do you want to make?";

export function renderRoom(d: RoomData): string {
  /*
   * THE BOX FIRST, in the middle, with nothing above it but the question.
   *
   * This was three columns: ten cards and then the box on the left, footage
   * in the middle, and a row across the top saying what had finished. The
   * owner, 22 Dec: "you actually have to scroll down to even type… all this
   * noise everywhere… it's all very confusing". What is running or has
   * failed still says so, under the ways to start; what merely finished is
   * on Projects, where it went.
   */
  const busy = d.working.length > 0 || d.finished.some((f) => f.failed);
  return `<div class="new-room">
    <div style="max-width:760px;margin:clamp(4px,6vh,64px) auto 0">
      <h1 style="margin:0 0 22px;font-size:clamp(24px,3.2vw,32px);font-weight:600;letter-spacing:-0.025em;text-align:center;text-wrap:balance">${NEW_ASKS}</h1>
      ${composer(d.attached, { room: true, ghosts: d.ext, noFootage: d.counts.moments === 0 })}
      ${starters(d.recipes ?? [], d.attached, d.recipeSaid ?? null)}
      ${busy ? workingRow(d.working, d.finished) : ""}
    </div>
    ${footage(d)}
  </div>`;
}
