/**
 * THE FILM, ON SCREEN — doc 22, row 9b.
 *
 * The Studio led by a script, as the canvas draws its Film tab (design/canvas
 * Studio.dc.html, changelog 32): how much of the film is developed, then the
 * acts, then one card per scene that says the one thing it needs. Open a card
 * and the scene's question and its shots are underneath.
 *
 * EVERY NEED HAS ITS BUTTON NOW (the booth landed after Look through and
 * Fill), with one exception kept on purpose below: a scene whose empty
 * shots are all Sketch's.
 *
 * HOW IT GOT HERE. The canvas puts a button on each need — Fill them,
 * Look through them, Record the next line. Look through is built (the
 * walk-through, src/ui/pages/look.ts); Fill and Record send Scout and open the
 * booth, which are still to come, so those needs are said and not offered,
 * because a button that does nothing is the failure this codebase keeps
 * catching.
 *
 * WHO CHECKS THE WORDS. The scene's need, the voice line and "of 20:00
 * developed" are sentences assembled around numbers, and the canvas assembles
 * them the same way, so the strings rule can match neither against the other
 * and they are marked data-content. The wording is pinned instead: whole
 * sentences in test/film-needs.test.ts and test/film-room.test.ts, and every
 * fixed piece of them found in design/canvas/Studio.dc.html by the last test
 * in film-room — the same arrangement as the archive paragraph in room.ts.
 *
 * Everything on this page is computed from the stored plan on every render:
 * the times, the totals and the needs (src/film-plan.ts, src/film-needs.ts).
 * Scenes open with <details>, which needs no client code — the client is one
 * String.raw template and nothing here is worth the risk of a backtick.
 *
 * THE CONVERSATION sits beside the film (row 9d, src/ui/pages/film-talk.ts),
 * and follows the open scene: a scene in the address opens and is the one
 * talked about, and with the page's own small script, opening a card scopes
 * the conversation to it. A note pinned from the conversation shows on its
 * scene, under the scene's question, the way the canvas marks one on a block.
 *
 * THE LENSES. The canvas's Studio has five (Film, To do, Script, Argument,
 * Rules), on the bar beside the film's name; the conversation and the player
 * stay where they are and the middle column changes. Four are built — Film,
 * To do, Script (src/ui/pages/film-lenses.ts) and Rules — and only those are
 * on the bar. Rules is the film-wide rules
 * (src/film-wide.ts), each with its switch — a plain form, so it works with
 * no script — and the player beside it plays the film as the rules now stand.
 */
import { layersMissing, type LayerFile } from "../../film-layers.ts";
import { drawnCard, type DrawnRow } from "./drawn.ts";
import { LEFT } from "./film-left.ts";
import { DELIVERY } from "./film-delivery.ts";
import { CAPS_LOOKS, CAPS_NAME, type CapsLook } from "../../film-captions.ts";
import { SIGN_LETTERS } from "../../film-sign.ts";
import type { Offer } from "../../own-style.ts";
import { offerRows, type OWN_SAID, ownSaid } from "./own-style.ts";
import type { Abouts } from "../../video-about.ts";
import { NAMES_TO } from "./film-names.ts";
import { PLACES_TO } from "./film-place.ts";
import { MATCH_TO } from "./film-same-pose.ts";
import { renderWatch, setBar, watchParts } from "./film-watch.ts";
import type { SetNow } from "../../film-set.ts";
import type { WatchFilm } from "../../film-watch.ts";
import { ROOMS, type Room } from "../../film-pace.ts";
import { COUNT_LETTERS } from "../../film-count.ts";
import { FINISH, FINISH_DEFAULT, FINISHES, finishStill, type FinishName } from "../../film-finish.ts";
import type { Arriving, OnItsWay } from "../../home-arriving.ts";
import { arrivingStrip, wayCount } from "./film-arriving.ts";
import { hasWords } from "../../film-plan.ts";
import type { FilmScene } from "../../film-staged.ts";
import type { JobNow } from "../../job-steps.ts";
import { workLine } from "./at-work.ts";
import { stageShots } from "../../film-director.ts";
import { maybeClaims } from "../../film-claim-looks.ts";
import { readWhys, spokenLines, unreadCount, type ClaimReads } from "../../film-claim-read.ts";
import type { ClaimSearch } from "../../claim-scout.ts";
import { arrivedSays, toListen, type ClipMoment, type FilmClip } from "../../film-clips.ts";
import { SCENE_AGAIN, SCENE_ASK, SCENE_KEY, SCENE_KEY_ADD, SCENE_MAKE, SCENE_OFF, sceneSays } from "../../scene-write.ts";
import { musicSays, musicSrc, type FilmMusic } from "../../film-music.ts";
import { beatOf, tempoNow, tempoSays } from "../../film-tempo.ts";
import { milestones, sittingView, type SitItem } from "../../film-sitting.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedBlock, ComputedFilm, ComputedSection, FilmPlan, SectionRule } from "../../film-plan.ts";
import { STOCK_Q_MAX } from "../../stock-nasa.ts";
import { whoFills, pictureNeed, planFill, sectionNeed, type BlockRef } from "../../film-needs.ts";
import type { Find } from "../../film-crew.ts";
import type { FilmTake } from "../../film-takes.ts";
import type { FilmDrawing } from "../../film-drawings.ts";
import { filmFrom } from "../../film-store.ts";
import type { TalkLine } from "../../film-talk-store.ts";
import { LOOK_SCRIPT, renderTalk, TALK_SCRIPT, type DirectionShown } from "./film-talk.ts";
import { playerScript, renderNow } from "./film-player.ts";
import { renderRecorder } from "./film-record.ts";
import { argumentLens, readLens, scriptLens, todoLens } from "./film-lenses.ts";
import { card, cardsOf, type Findable, unvoiced } from "./film-board.ts";
import { filmStrip, timeSide, timeTracks } from "./film-timeline.ts";
import type { Piece } from "../../material.ts";
import { blocksList, fixList, libraryList, PAGE_SCRIPT, PAGE_WORDS, pageTop, wholeFilm, type PageParts, type PageView } from "./film-page.ts";
import { PLAYER_SMALLER, PLAYER_BIGGER, ROOM_COOKIE } from "../film-room.ts";
import { edgeScript } from "./film-edges.ts";
import type { Grip } from "../../film-edge.ts";
export * from "./film-board.ts";
import { heldSays, reviewQueue, unreadNames } from "../../film-review.ts";
import { scriptLints, voiceLints } from "../../film-lints.ts";
import { claimsOf, unbacked } from "../../film-claims.ts";
import { argumentChecks } from "../../film-argument.ts";
import type { Doubt } from "../../film-doubts.ts";
import { liveMarker, liveScript } from "./film-live.ts";
import { quietScript } from "./film-quiet.ts";
import { shotsNow, type PlayShot } from "../../film-player.ts";
import { LEVELS, standing, type Move, type MoveKind, type Standing } from "../../film-standing.ts";
import { fmt } from "../../rules.ts";
import { STRICT_CHOICES, WIDE_DEFAULT, WIDE_RULES, WIDE_TEXT, type Wide } from "../../film-wide.ts";
import { LOOK_DEFAULT, LOOK_NAME, LOOK_RULE, LOOKS, type Look } from "../../picture-look.ts";
import { REF_MIMES, REF_PROBLEMS, REF_RULE, STYLE_MAX, STYLE_RULE } from "../../film-style.ts";
import { BUDGET_HEAD, BUDGET_TEXT, BUDGETS, type Budget, type BudgetView } from "../../film-budget.ts";

/** Developed means nothing left to do to it: pictured, and in your voice if it's your line. */
export const developedS = (blocks: ComputedBlock[]): number =>
  blocks.filter((b) => pictureNeed(b) === "done" && !unvoiced(b)).reduce((a, b) => a + b.dur, 0);

export const waitingS = (blocks: ComputedBlock[]): number =>
  blocks.filter((b) => pictureNeed(b) === "waiting").reduce((a, b) => a + b.dur, 0);

/** The scene's first line not yet in your voice, as "section:index". */
const firstUnrecorded = (s: ComputedSection) => {
  const i = s.blocks.findIndex((b) => b.sound.mode === "vo" && b.sound.status !== "rec");
  return `${s.id}:${Math.max(i, 0)}`;
};

/** A note the person pinned, as the canvas marks one on its block: a diamond, their words, and "Note". */
const note = (n: TalkLine) =>
  `<div style="margin-top:6px;display:flex;gap:8px;align-items:baseline;font-size:${SIZE.meta};color:${C.ink70}"><span style="flex:none;color:${C.ink}">◆</span><span data-content style="min-width:0">“${esc(n.text)}”</span><span style="flex:none;font-weight:600;color:rgba(236,236,241,0.6)">Note</span></div>`;

function scene(s: ComputedSection, open: boolean, projectId: string, busy: ReadonlySet<string>, findable: Findable, notes: TalkLine[], claimsOpen: ReadonlySet<string>, making = "", shots: ReadonlyMap<string, PlayShot> = new Map(), music = false, ways: ReadonlyMap<string, OnItsWay> = new Map()): string {
  const need = sectionNeed(s, busy, claimsOpen);
  const firstClaim = s.blocks.findIndex((_, i) => claimsOpen.has(`${s.id}:${i}`));
  /* Look through and Fill have buttons. Fill only when Scout has something
     in the scene to look for: Sketch's drawings aren't built, and a scene of
     those says its need without offering a press that sends nothing. Record
     waits for the booth. */
  const chip = (href: string, label: string) =>
    `<a href="${href}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${esc(label)}</a>`;
  const q = `?scene=${encodeURIComponent(s.id)}`;
  const look =
    need.kind === "look" && need.action ? chip(`/p/${esc(projectId)}/film/look${q}`, need.action)
    : need.kind === "fill" && need.action && findable.size ? chip(`/p/${esc(projectId)}/film/fill${q}`, need.action)
    : need.kind === "record" && need.action ? chip(`/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(firstUnrecorded(s))}`, need.action)
    /* A claim with nothing behind it: its shot, where it is backed or said not to be one. */
    : need.kind === "claims" && need.action ? chip(`/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(`${s.id}:${firstClaim}`)}#claim`, need.action)
    /* Watch it plays the scene in the player beside the film, from its start. */
    : need.kind === "done" && need.action ? chip(`/p/${esc(projectId)}/film?play=${s.startS}#now`, need.action).replace("<a ", `<a data-play-from="${s.startS}" `)
    : "";
  return `<details data-scene="${esc(s.id)}"${open ? " open" : ""} style="scroll-margin-top:calc(96px + var(--way-back,0px));border-top:1px solid ${C.hairline}">
    <summary id="${esc(s.id)}" style="scroll-margin-top:calc(96px + var(--way-back,0px));list-style:none;cursor:pointer;display:flex;gap:14px;align-items:center;padding:14px 0">
      <span data-content style="flex:none;width:22px;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink32}">${s.n}</span>
      <span style="flex:1;min-width:0">
        <span data-content style="display:block;font-size:${SIZE.body};font-weight:600">${esc(s.title)}</span>
        <span style="display:flex;gap:10px;align-items:center;margin-top:6px;flex-wrap:wrap">
          <span data-content style="font-size:${SIZE.meta};color:${need.kind === "done" ? ACCENT.green : C.ink45}">${esc(need.says)}</span>
          <span data-content data-way-count="${esc(s.id)}" style="font-size:${SIZE.meta};color:${C.ink70}">${wayCount(s.blocks.filter((_, i) => { const w = ways.get(`${s.id}:${i}`); return w && w.state !== "failed"; }).length)}</span>
        </span>
      </span>
      ${look}
      <span data-content style="flex:none;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(s.durS)}</span>
    </summary>
    <div style="padding:0 0 12px">
      ${
        /* A scene laid out from a pasted script has a question only when it asks one (src/film-script.ts), and that is one of its lines: it isn't said again above them, by itself. */
        s.question.text && !s.blocks.some((b) => `${b.sound.text} ${b.sound.said ?? ""}`.includes(s.question.text)) ? `<div data-content style="font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70};padding-bottom:10px">${esc(s.question.text)}</div>` : ""
      }
      ${notes.length ? `<div style="padding-bottom:10px">${notes.map(note).join("")}</div>` : ""}
      <div class="sb">${cardsOf(s, shots).map((idx) => card(s, idx, projectId, shots, music, findable, ways)).join("")}</div>
      ${making}
    </div>
  </details>`;
}

/** THE WHOLE SCRIPT, changed for another (src/ui/pages/film-swap.ts). */
export const SCRIPT_CHANGE = "Change the script", SCRIPT_CHANGE_SAYS = "Edit all of it at once, or paste a new one. Every line that’s still there keeps its clip, its picture and its recording.";
/** THE NEXT PART: more of the film's words, pasted under what is there and laid out as the next section. */
export const ADD_PART = "Add the next part", ADD_WHAT = "Paste more of what you’ll say. It’s laid out as the next section, and nothing already in the video changes. Start it with a line like “# The novel” to name it.", ADD_GO = "Add it";
const addPart = (projectId: string, script = "", open = false): string =>
  `<details class="film-add"${open ? " open" : ""} style="border-radius:${RADIUS.card};background:${C.surface}"><summary style="list-style:none;cursor:pointer;padding:14px 16px;font-size:${SIZE.body};font-weight:600">${ADD_PART}</summary>
    <form method="post" action="/p/${esc(projectId)}/film/add" style="margin:0;padding:0 16px 16px"><div style="font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">${ADD_WHAT}</div>
      <textarea name="script" required rows="8" aria-label="${ADD_PART}" style="display:block;box-sizing:border-box;width:100%;margin-top:10px;padding:12px 13px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.canvas};color:${C.ink};font-family:inherit;font-size:16px;line-height:1.55;resize:vertical">${esc(script)}</textarea>
      <button type="submit" style="margin-top:10px;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer">${ADD_GO}</button></form></details>`;
/** The same box on a page of its own, when what was pasted can't be laid out: the words kept, and why. */
export const renderAddPart = (d: { projectId: string; title: string; script: string; problem: string }): string =>
  `<div><a href="/p/${esc(d.projectId)}/film" style="font-size:${SIZE.secondary};color:${C.ink70}">${esc(d.title)}</a><div data-content role="alert" style="margin:18px 0 12px;font-size:${SIZE.body};line-height:1.6">${esc(d.problem)}</div>${addPart(d.projectId, d.script, true)}</div>`;

/**
 * "MAKE THIS A SCENE" on a section (src/scene-write.ts): the press with what it does and costs; for one that has a scene, what should be
 * different and the way back. Not on a section with nothing said, and with no Claude key the way to add one.
 */
function sceneMaker(d: FilmPageData, s: ComputedSection): string {
  const m = d.sceneMaking;
  if (!m || !s.blocks.some((b) => hasWords(b) && b.sound.text.trim())) return "";
  const has = (d.scenes ?? []).some((x) => x.section === s.id), quiet = `flex:none;font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer`;
  const says = (t: string, ink: string = C.ink45): string => `<div data-content style="margin-top:7px;font-size:${SIZE.meta};line-height:1.5;color:${ink}">${esc(t)}</div>`;
  const wrap = (inner: string): string => `<div class="scene-make" style="margin:2px 0 12px;padding:12px 14px;border-radius:10px;background:${C.canvas}">${inner}</div>`;
  const post = (inner: string): string => `<form method="post" action="/p/${esc(d.projectId)}/film/scene" style="margin:0;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><input type="hidden" name="section" value="${esc(s.id)}">${inner}</form>`;
  const off = has ? `<div style="margin-top:8px">${post(`<input type="hidden" name="do" value="off"><button type="submit" style="${quiet};padding-left:0;background:transparent;color:${C.ink45}">${SCENE_OFF}</button>`)}</div>` : "";
  if (m.job.running) return wrap(says(m.job.step ?? "Waiting to start.", C.ink70).replace("margin-top:7px;", ""));
  if (!m.can) return wrap(`${says(SCENE_KEY).replace("margin-top:7px;", "")}<a href="/settings#claude-key" style="display:inline-block;margin-top:7px;font-size:${SIZE.meta};font-weight:600;color:${C.ink}">${SCENE_KEY_ADD}</a>${off}`);
  const press = `<button type="submit" style="${quiet};background:${C.ink};color:${C.canvas}">${has ? SCENE_AGAIN : SCENE_MAKE}</button>`;
  return wrap(`${post(has ? `<input name="note" maxlength="600" autocomplete="off" placeholder="${esc(SCENE_ASK)}" aria-label="${esc(SCENE_ASK)}" style="flex:1 1 240px;min-width:0;font-family:inherit;font-size:16px;padding:8px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}">${press}` : press)}${says(sceneSays())}${m.job.failed ? says(m.job.failed, C.ink) : ""}${off}`);
}

export interface FilmPageData {
  /** The day each clip's video was put up, for the check on a film told by date. */
  abouts?: Abouts;
  /** What Claude changed and nobody has answered (src/film-set.ts), and whether an answer came too late. */
  set?: SetNow | null; setMoved?: boolean;
  /** What the checks found and the person left as it is, and how many things are waiting for them (src/turn.ts). */
  left?: Parameters<typeof standing>[3]; turn?: number; /** Recordings to do again (src/film-redo.ts). */ again?: number;
  /** The film a shot at a time, and when a connected chat last changed it, for watching what was changed (src/ui/pages/film-watch.ts). */
  watch?: WatchFilm; chatAt?: number;
  /** What can be pulled on each shot (src/film-edge.ts). Worked out for the Timeline only. */
  grips?: Grip[];
  projectId: string;
  /** The project's own colour (src/project-tint.ts), beside its name. */
  tint?: string;
  /** Which film the page was drawn from (src/film-rev.ts): a shot open beside the film says its own, and when they differ the page is made again. */
  rev?: string;
  /** Today's sitting, as planned and kept (src/film-sitting.ts). Null or absent: no plan yet. */
  sitting?: SitItem[] | null;
  /** Empty shots a moment already in the library fits, as "section:index" (src/film-clips.ts, footageFits). Worked out for the To do lens only. */
  /** The film's music, when it has one (src/film-music.ts). */
  music?: FilmMusic | null;
  layers?: readonly LayerFile[];
  /** Scout looks on YouTube with the person's own computer (src/film-hunt-send.ts). */
  youtube?: boolean;
  /** The sections told as one scene (src/film-staged.ts). */
  scenes?: FilmScene[];
  /** The shots as every other page and the export have them: with the names kept out, the clip dates, and whatever is next. Worked out here only for a page that is given a film and nothing else. */
  playing?: PlayShot[];
  /** The time the page is drawn at, for a test that needs a listening to have gone stale. */
  now?: number;
  fits?: ReadonlyMap<string, ClipMoment & { more?: number }>;
  /** Which of those arrived since To do was last opened (`newFits`). */
  fresh?: ReadonlySet<string>;
  /** Lines the person said aren't claims, by shot (src/film-claim-looks.ts). */
  notClaims?: ReadonlyMap<string, ReadonlySet<string>>;
  /** While the film checks its facts, on To do: what a reading of the script said of each line (src/film-claim-read.ts), and what the press just made said. */
  claimReads?: ClaimReads;
  claimReadDone?: { says: string; problem: boolean } | null;
  /** Where sending Scout to source each claim stands, by "section:index" (src/claim-scout.ts). Loaded for the Argument lens. */
  searches?: ReadonlyMap<string, ClaimSearch>;
  /** The film's doubts, on and set aside (src/film-doubts.ts). Loaded for the Argument lens. */
  doubts?: Doubt[];
  /** Why the doubt form came back, as a sentence, when it did. */
  doubtWhy?: string | null;
  /** The Script lens: what the person last read of each line (src/film-review.ts) … */
  reads?: ReadonlyMap<string, string>;
  /** … and whether it is the read-through that is open. */
  reading?: boolean;
  /** The scenes watched through (film_watched): the sitting's "Watch it through" ticks off from these. */
  watched?: ReadonlySet<string>;
  title: string;
  plan: FilmPlan;
  /** Every rule the film has had, on and off. computeFilm applies the ones that are on. */
  rules: SectionRule[];
  /** What the crew has brought back (src/film-crew.ts), applied among the rules by time. */
  finds?: Find[];
  /** Shots the crew is out for, as "section:index". */
  busy?: ReadonlySet<string>;
  /** The newest fill run failed. */
  failed?: boolean;
  /** Shots the newest finished run came back without. */
  missed?: BlockRef[];
  /** Every take of every line; a line with one is recorded. */
  takes?: FilmTake[];
  /** Sketch's drawings: a drawn shot without one is a ghost. */
  drawings?: FilmDrawing[];
  /** Clips of the person's own on shots: a shot with one plays it (src/film-clips.ts). */
  clips?: FilmClip[];
  /** Shots whose newest drawing failed, and why. */
  drawFailed?: Array<{ ref: BlockRef; why: string }>;
  /** The conversation, newest last (src/film-talk-store.ts). */
  talk?: TalkLine[];
  /** Everything pinned as a note, each on its scene or on the film. */
  notes?: TalkLine[];
  /** The scene the conversation is about: it opens, and the conversation says so. */
  scope?: string | null;
  /** Who is at work on the film and the step each is on (src/job-steps.ts), said under the film's progress. */
  atWork?: Array<{ lead: string; job: JobNow }>;
  /** Whether this person can have a scene made (a Claude key of their own), and the one being made or why the last wasn't (src/scene-write.ts). */
  sceneMaking?: { can: boolean; job: JobNow };
  /** Now, for how long each has been at it. */
  at?: number;
  /** The direction under way, shown beside the conversation. */
  direction?: DirectionShown | null;
  /** Where the film-wide rules stand (src/film-wide.ts). */
  wide?: Wide;
  /** Whether the director is at work on the film, and why the last time stopped (src/film-direct-run.ts). */
  stage?: { running: boolean; failed: string | null };
  /** The look the film's generated pictures are made in (src/picture-look.ts). */
  look?: Look;
  /** The film's style in the person's words (src/film-style.ts), on Rules. Absent: the card isn't drawn (a film with no part told as a scene). */
  style?: string | null;
  /** The picture to go by, as where it is served from, or "" for none (src/film-style.ts): drawn in the style's card. */
  styleRef?: string;
  /** The person's other videos, to take the style of (src/film-style-from.ts), and what was just taken from which. */
  /** What was noticed across their videos, asked on this page (src/own-style.ts). */
  own?: { offers: Offer[]; said?: keyof typeof OWN_SAID };
  cleaned?: string;
  /** What was made for it from scratch (src/film-pieces.ts). */
  drawn?: DrawnRow[];
  styleFrom?: { films: Array<{ id: string; title: string }>; took?: { title: string; names: string[]; was: string } };
  /** Why the last picture given wasn't taken, when it wasn't. */
  refWhy?: keyof typeof REF_PROBLEMS | null;
  /** Whether the conversation takes a picture of the look: where a scene can be made to it. */
  takesLook?: boolean;
  /** What the pictures can cost, for the card at the top of Rules (src/film-budget.ts). */
  money?: BudgetCard;
  /** The film's stamp as drawn, and whether anything is under way: the page keeps itself up to date (src/film-live.ts). */
  live?: { stamp: string; waiting: boolean; way?: string };
  /** Something was saved to a shot that isn't in the film any more (src/film-moved.ts). */
  gone?: boolean;
  /** Clips the home downloader is getting for the film, and where each is (src/home-arriving.ts). */
  arriving?: Arriving | null;
  /** The new page (src/ui/pages/film-page.ts), and which of its own views is open. Absent: the page before it. */
  page?: boolean;
  view?: PageView | null;
  /** What was collected for the film and isn't in it, for its library: the pieces, which are used, and where a photo is served from. */
  pieces?: Piece[];
  used?: ReadonlySet<string>;
  pieceFiles?: ReadonlyMap<string, string>;
  /** The player is the big one (src/ui/film-room.ts), unless they asked for the list wide. */
  big?: boolean;
  /** Which lens the middle column shows. */
  lens?: Lens;
}

/** The canvas's lens bar: the built lenses, the open one filled in. */
/** The lenses that are built, in the canvas's order (its fifth, Argument, waits for claims). */
export const LENSES = ["film", "todo", "script", "timeline", "argument", "rules"] as const;
export type Lens = (typeof LENSES)[number];
export const isLens = (v: unknown): v is Lens => typeof v === "string" && (LENSES as readonly string[]).includes(v);
const LENS_TEXT: Record<Lens, [name: string, title: string]> = {
  film: ["Storyboard", "Every picture, with what is said over it"],
  todo: ["To do", "Everything left"],
  script: ["Script", "The whole video as words"],
  timeline: ["Timeline", "The video along a line of time"],
  argument: ["Argument", "What the video stands on"],
  rules: ["Rules", "How the video is made"],
};
/** The three ways of seeing the film itself carry a small drawing of how they lay it out: pictures with lines beside them, lines with pictures beside them, and a strip of pictures over a strip of voice. */
const drawn = (boxes: Array<[x: number, y: number, w: number, h: number, r: number]>): string =>
  `<span aria-hidden="true" style="position:relative;flex:none;display:inline-block;width:20px;height:14px">${boxes.map(([x, y, w, h, r]) => `<i style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px;background:currentColor"></i>`).join("")}</span>`;
const LENS_GLYPH: Partial<Record<Lens, string>> = {
  film: drawn([[0, 0, 9, 6, 1.5], [11, 1, 9, 1.6, 0.8], [11, 3.8, 6, 1.6, 0.8], [0, 8, 9, 6, 1.5], [11, 9, 9, 1.6, 0.8], [11, 11.8, 5, 1.6, 0.8]]),
  timeline: drawn([[0, 0, 5, 7, 1.4], [6, 0, 9, 7, 1.4], [16, 0, 4, 7, 1.4], [0, 9.5, 3, 3, 1], [4, 9.5, 7, 3, 1], [13, 9.5, 5, 3, 1]]),
  script: drawn([[0, 0, 13, 1.8, 0.9], [0, 4, 13, 1.8, 0.9], [0, 8, 13, 1.8, 0.9], [0, 12, 8, 1.8, 0.9], [15, 0, 5, 5.8, 1.3], [15, 8, 5, 5.8, 1.3]]),
};
const LENS_ORDER: Lens[] = ["film", "script", "timeline", "todo", "argument", "rules"];

/** The press that goes between the two, kept in this browser. */
const ROOM_SCRIPT = `<script type="module">
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest(".film-size");
  if (!b) return;
  const room = document.querySelector(".film-room"), big = room.classList.toggle("film-big");
  document.cookie = "${ROOM_COOKIE}=" + (big ? "player" : "list") + "; path=/; max-age=31536000; samesite=lax";
  scrollTo(0, 0);
});
</script>`;

function lensBar(projectId: string, open: Lens, facts: boolean): string {
  const one = (id: Lens) =>
    `<a href="/p/${esc(projectId)}/film${id === "film" ? "" : `?lens=${id}`}" title="${LENS_TEXT[id][1]}"${id === open ? ' aria-current="page"' : ""} style="display:inline-flex;align-items:center;gap:8px;height:32px;font-size:${SIZE.secondary};font-weight:${id === open ? 600 : 500};padding:0 12px;border-radius:8px;background:${id === open ? C.active : "transparent"};color:${id === open ? C.ink : C.ink45};${id === open ? "box-shadow:inset 0 1px 0 rgba(255,255,255,0.06),0 4px 14px rgba(0,0,0,0.35);" : ""}text-decoration:none;white-space:nowrap">${LENS_GLYPH[id] ?? ""}${LENS_TEXT[id][0]}</a>`;
  return `<div class="film-lenses" style="flex:none;max-width:100%;display:flex;gap:2px;padding:3px;border-radius:11px;background:${C.surface};box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)">${LENS_ORDER.filter((l) => l !== "argument" || facts).map(one).join("")}<a href="/p/${esc(projectId)}/material" title="What this video is made from, in no order" style="display:inline-flex;align-items:center;height:32px;font-size:${SIZE.secondary};font-weight:500;padding:0 12px;border-radius:8px;color:${C.ink45};text-decoration:none;white-space:nowrap">Material</a></div>`;
}

/**
 * The Rules lens: each film-wide rule in the canvas's words, with its switch.
 * The switch is a form that posts where the rule should stand next.
 */
/**
 * WHAT THE PICTURES CAN COST — the canvas's card at the top of Rules
 * (src/film-budget.ts): the choices, each a press; under them the shots
 * still to make and what they come to at this budget, what Aldershot would
 * make each as, and the canvas's note on what money changes.
 */
export interface BudgetCard { budget: Budget; view: BudgetView; /** What one generated still costs for this account ("7¢", "on your key"), or null when none can be had. */ price: string | null }
function budgetCard(projectId: string, m: BudgetCard): string {
  const pick = (id: Budget) => {
    const on = m.budget === id;
    return `<button type="submit" name="budget" value="${id}" aria-pressed="${on}" style="display:flex;gap:12px;align-items:flex-start;width:100%;text-align:left;font-family:inherit;color:inherit;padding:10px 12px;border-radius:9px;border:none;cursor:pointer;background:${on ? "rgba(236,236,241,0.06)" : "transparent"};box-shadow:${on ? "inset 0 0 0 1.5px #ECECF1" : "none"}">
      <span style="flex:none;margin-top:3px;width:12px;height:12px;border-radius:50%;box-shadow:${on ? "inset 0 0 0 4px #ECECF1" : "inset 0 0 0 1.5px rgba(236,236,241,0.35)"}"></span>
      <span style="flex:1;min-width:0"><span style="display:block;font-size:13.5px;font-weight:600">${BUDGET_TEXT[id].name}</span><span style="display:block;margin-top:2px;font-size:12.5px;line-height:1.5;color:rgba(236,236,241,0.6)">${BUDGET_TEXT[id].line}${id === "little" ? (m.price ? ` <span data-content>— ${esc(m.price)}${m.price === "on your key" ? "" : " each"}.</span>` : ".") : ""}</span></span>
    </button>`;
  };
  return `<div id="budget" style="margin-top:22px;padding:14px;border-radius:10px;background:#141418">
      <div style="font-size:14.5px;font-weight:600">${BUDGET_HEAD}</div>
      <form method="post" action="/p/${esc(projectId)}/film/budget" style="margin:10px 0 0;display:flex;flex-direction:column;gap:6px">${BUDGETS.map(pick).join("")}</form>
      <div data-content style="margin-top:14px;font-size:13px;line-height:1.6;color:rgba(236,236,241,0.8)">${esc(m.view.sum)}</div>
      <div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px">${m.view.mix.map((x) => `<span data-content style="font-size:12px;padding:4px 10px;border-radius:99px;background:#1C1C22;color:rgba(236,236,241,0.8)">${esc(x)}</span>`).join("")}</div>
      <div data-content style="margin-top:10px;font-size:12px;line-height:1.5;color:rgba(236,236,241,0.6)">${esc(m.view.note)}</div>
    </div>`;
}

/** What the Rules page says before a film has music. */
export const MUSIC_ASK = "Upload music";
export const MUSIC_NONE = "One track of your own, under the whole video. It carries the shots with no words, plays low under every line, and stops for a shot planned as silence.";
export const MUSIC_LIMIT = "An audio file, up to 40 MB, that you’re allowed to use.";
const mmss = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/**
 * The film's music, on Rules: it is how the film is made, like the rules
 * beside it. Not in the canvas, whose film has music in its plan and no
 * track; the words are ours and say what the track will do before it is
 * chosen, and what it is doing once it is there (src/film-music.ts).
 */
/*
 * DIRECT THE FILM (src/film-director.ts): beside Fill, while any shot is
 * still the script's "A drawing for …". It decides what each of those shows;
 * Fill then makes them. While it works, the button says so; when it stopped,
 * the reason is said under it.
 */
/*
 * THE OTHER WAYS TO WORK ON A FILM, under its next move: each a quiet press
 * with a line saying what it does. They were three or four buttons in a row,
 * one of them solid, and nothing said how they differ. The next move is the
 * one solid button now (src/film-standing.ts).
 */
export const SHOT_GONE = "That shot isn’t in the video any more. Its script was changed, so nothing was saved to it. This is the video as it is now.";
export const WAYS_HEAD = "Other ways to work on this video";
export const LOOK_WHY = "See what Scout and Sketch brought back, and keep or pass on each.";
export const FILL_WHY = "Aldershot finds or draws a picture for every shot that has none.";
export const SCENES_WHY = "One section at a time: the rough cut beside what it’s becoming.";
export const PLAN_WHY = "What it’s about, what has to happen in it, and what it never does. Claude reads it every time.";
const wayPress = `flex:none;display:inline-block;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:7px 14px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);text-decoration:none;cursor:pointer`;
const way = (press: string, says: string): string =>
  `<div class="film-way" style="margin-top:8px;display:flex;gap:6px 12px;align-items:center;flex-wrap:wrap">${press}${says ? `<span style="flex:1 1 220px;min-width:0;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${says}</span>` : ""}</div>`;
export const DIRECT_PRESS = "Direct the video";
export const DIRECT_WHY = "Decides what’s on screen for every shot you haven’t changed: a graphic, something real to find, a depiction, or the words themselves.";
export const DIRECTING = "Directing the video.";
function directButton(d: FilmPageData, film: ComputedFilm): string {
  const left = stageShots(film).filter((s) => s.ask).length;
  if (d.stage?.running) return `<span id="direct" data-content style="display:inline-block;font-size:${SIZE.secondary};padding:9px 4px;color:${C.ink70}">${DIRECTING}</span>`;
  if (!left) return "";
  return `<form id="direct" method="post" action="/p/${esc(d.projectId)}/film/direct" style="margin:0;display:inline-block"><button type="submit" title="${esc(DIRECT_WHY)}" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32};cursor:pointer">${DIRECT_PRESS}</button></form>${d.stage?.failed ? `<span data-content style="font-size:${SIZE.meta};color:${ACCENT.red};align-self:center">${esc(d.stage.failed)}</span>` : ""}`;
}

/** The press that listens for a track's beat again. */
export const TEMPO_AGAIN = "Listen for its beat";
/** The music's layers (src/film-layers.ts): each that is here or that the script calls for. */
const LAYERS_HEAD = "Its layers", LAYERS_SAYS = "Parts of the music with a name each. The script says on which word each comes in and goes, so they move when you record.", LAYER_WANTED = "The script calls for it, and there is no file yet.", LAYER_IDLE = "Nothing in the script brings it in yet.";
function musicCard(projectId: string, music: FilmMusic | null, shots: PlayShot[], layers: readonly LayerFile[] = [], now = Date.now()): string {
  const quiet = `font-family:inherit;font-size:12px;font-weight:600;padding:6px 12px;border-radius:99px;border:1px solid ${C.hairline};background:transparent;color:${C.ink};cursor:pointer`;
  const pick = (label: string) =>
    `<label style="${quiet};display:inline-block">${label}<input class="music-file" type="file" accept="audio/*" data-project="${esc(projectId)}" hidden></label>`;
  const state = (t = "") => `<span class="music-state" role="status" style="font-size:${SIZE.meta};color:${C.ink45}">${t}</span>`;
  const called = new Set(shots.flatMap((s) => (s.layered ?? []).map((c) => c.name))), rows = [...layers.map((l) => ({ name: l.name, file: l })), ...layersMissing(shots, layers).map((name) => ({ name, file: null }))];
  const layerRows = rows.length ? `<div id="layers" style="margin-top:16px"><div style="font-size:13px;font-weight:600">${LAYERS_HEAD}</div><div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${LAYERS_SAYS}</div>${rows.map(({ name, file }) => `<div style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="flex:1 1 200px;min-width:0"><span data-content style="font-size:13px;color:${C.ink}">${esc(name)}</span>${file?.durMs ? `<span data-content style="font-size:12.5px;color:${C.ink45}"> ${mmss(file.durMs)}</span>` : ""}${!file || !called.has(name) ? `<div style="margin-top:2px;font-size:12.5px;line-height:1.45;color:${C.ink45}">${file ? LAYER_IDLE : LAYER_WANTED}</div>` : ""}</div><div style="display:flex;gap:8px;flex-wrap:wrap"><label style="${quiet}">${file ? "Upload another" : "Upload it"}<input class="music-file" type="file" accept="audio/*" data-project="${esc(projectId)}" data-layer="${esc(name)}" hidden></label>${file ? `<form method="post" action="/p/${esc(projectId)}/film/music/layer/off" style="margin:0"><input type="hidden" name="name" value="${esc(name)}"><button type="submit" style="${quiet}">Take it off</button></form>` : ""}</div></div>`).join("")}</div>` : "";
  return `<div id="music" style="margin-top:2px;padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13.5px;font-weight:600;color:${music ? C.ink : C.ink45}">Music</div>
    ${
      music
        ? `<div data-content style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${esc(music.name || "Your track")}${music.durMs ? ` · ${mmss(music.durMs)}` : ""}</div>
           <div data-content style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${musicSays(shots)}</div>
           <div id="tempo" data-content role="status" style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${tempoNow(music.tempo, now).state === "failed" ? C.ink : C.ink45}">${esc(tempoSays(tempoNow(music.tempo, now)))}</div>
           <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
             ${["failed", "unasked"].includes(tempoNow(music.tempo, now).state) ? `<form method="post" action="/p/${esc(projectId)}/film/music/tempo" style="margin:0"><button type="submit" style="${quiet}">${TEMPO_AGAIN}</button></form>` : ""}
             ${pick("Upload another")}
             <form method="post" action="/p/${esc(projectId)}/film/music/off" style="margin:0"><button type="submit" style="${quiet}">Take it off</button></form>
             ${state()}
           </div>`
        : `<div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${MUSIC_NONE}</div>
           <div style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${pick(MUSIC_ASK)}${state(MUSIC_LIMIT)}</div>`
    }${layerRows}
  </div>`;
}

/** The picture to go by, under the words: what is there, and the one control that gives or changes it. The page's script (LOOK_SCRIPT) makes it small and sends it; without a script the form sends it as it is. */
function refRow(projectId: string, ref: string, why: keyof typeof REF_PROBLEMS | null): string {
  const quiet = `flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 6px;border:none;cursor:pointer;background:transparent;color:${C.ink45}`;
  return `<div style="margin-top:14px;padding-top:13px;border-top:1px solid ${C.hairline}">
        <div style="font-size:13px;font-weight:600;color:${C.ink}">${REF_RULE.name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${REF_RULE.line}</div>
        <div style="margin-top:10px;display:flex;gap:12px;flex-wrap:wrap;align-items:center">
          ${ref ? `<img data-look-shown src="${esc(ref)}" alt="${REF_RULE.shown}" style="flex:none;display:block;width:168px;max-width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:6px;background:${C.surface}">` : ""}
          <form method="post" enctype="multipart/form-data" action="/p/${esc(projectId)}/film/style/picture" style="margin:0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <label style="position:relative;flex:none;font-size:12.5px;font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};cursor:pointer;${ref ? `box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);color:${C.ink}` : `background:${C.ink};color:${C.canvas}`}">${ref ? REF_RULE.change : REF_RULE.add}<input type="file" name="picture" accept="${REF_MIMES.join(",")}" data-look-pick="rules" data-look-to="/p/${esc(projectId)}/film/style/picture" aria-label="${ref ? REF_RULE.change : REF_RULE.add}" style="position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer"></label>
            <noscript><button type="submit" style="${quiet};color:${C.ink}">Send it</button></noscript>
            ${ref ? `<button type="submit" name="do" value="clear" style="${quiet}">${REF_RULE.clear}</button>` : ""}
          </form>
          <span data-look-says data-content role="status" style="flex:1 1 200px;min-width:0;font-size:12.5px;line-height:1.5;color:${C.ink70}">${why ? REF_PROBLEMS[why] : ""}</span>
        </div>
      </div>`;
}

/**
 * The film's style, at the top of Rules (src/film-style.ts): what the person
 * said about how the scenes should look and move, to read, change or clear.
 * It is also said in the conversation; this is where it can be seen.
 */
function styleCard(projectId: string, style: string, ref = "", why: keyof typeof REF_PROBLEMS | null = null): string {
  return `<div id="style-rule" style="padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:calc(96px + var(--way-back,0px))">
      <div style="font-size:13.5px;font-weight:600;color:${C.ink}">${STYLE_RULE.name}</div>
      <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${STYLE_RULE.line}</div>
      <form method="post" action="/p/${esc(projectId)}/film/style" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start">
        <textarea name="style" rows="2" maxlength="${STYLE_MAX}" aria-label="${STYLE_RULE.name}" placeholder="${esc(STYLE_RULE.placeholder)}" style="flex:1 1 280px;min-width:0;box-sizing:border-box;resize:vertical;font-family:inherit;font-size:16px;line-height:1.5;padding:9px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}">${esc(style)}</textarea>
        <button type="submit" style="flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}">${STYLE_RULE.save}</button>
        ${style ? `<button type="submit" name="do" value="clear" style="flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 6px;border:none;cursor:pointer;background:transparent;color:${C.ink45}">${STYLE_RULE.clear}</button>` : ""}
      </form>
      ${refRow(projectId, ref, why)}
    </div>`;
}

/** How much room after each line, under the rule that lays it, and the way to take it from another video (decision 146). */
export const ROOM_HEAD = "How much room after each line", RHYTHM_TO = "Cut it like another video";
const ROOM_NAME: Record<Room, string> = { tight: "Tight", usual: "Usual", loose: "Loose" };
function roomRow(projectId: string, on: Room | null): string {
  return `<div id="room" style="padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:80px"><div style="font-size:13.5px;font-weight:600;color:${C.ink}">${ROOM_HEAD}</div>
    <form method="post" action="/p/${esc(projectId)}/film/room" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">${ROOMS.map((r) => `<button type="submit" name="room" value="${r}" aria-pressed="${r === on}" style="min-height:34px;padding:0 14px;border:none;border-radius:8px;font-family:inherit;font-size:13px;font-weight:500;cursor:pointer;background:${r === on ? C.ink : C.pill};color:${r === on ? C.canvas : C.ink}">${ROOM_NAME[r]}</button>`).join("")}</form>
    <a href="/p/${esc(projectId)}/film/rhythm" style="display:inline-block;margin-top:12px;font-size:13px;color:${C.ink70};text-decoration:underline;text-underline-offset:3px">${RHYTHM_TO}</a></div>
    <a href="/p/${esc(projectId)}/film/names" style="display:block;margin-top:10px;padding:13px 14px;border-radius:10px;background:#141418;font-size:13.5px;font-weight:600;color:${C.ink};text-decoration:none">${NAMES_TO}</a>
    <a href="/p/${esc(projectId)}/film/places" style="display:block;margin-top:2px;padding:13px 14px;border-radius:10px;background:${C.surface};font-size:13.5px;font-weight:600;color:${C.ink};text-decoration:none">${PLACES_TO}</a>
    <a href="/p/${esc(projectId)}/film/match" style="display:block;margin-top:2px;padding:13px 14px;border-radius:10px;background:${C.surface};font-size:13.5px;font-weight:600;color:${C.ink};text-decoration:none">${MATCH_TO}</a>
    <a href="/p/${esc(projectId)}/film/delivery" style="display:block;margin-top:2px;padding:13px 14px;border-radius:10px;background:${C.surface};font-size:13.5px;font-weight:600;color:${C.ink};text-decoration:none">${DELIVERY.head}</a>
    <a href="/p/${esc(projectId)}/film/left" style="display:block;margin-top:2px;padding:13px 14px;border-radius:10px;background:${C.surface};font-size:13.5px;font-weight:600;color:${C.ink};text-decoration:none">${LEFT.head}</a>`;
}

/** How the captions look (src/film-captions.ts, decision 233). */
export const CAPS_HEAD = "How the captions look";
function capsRow(projectId: string, on: CapsLook): string {
  return `<div id="caps" style="padding:13px 14px;border-radius:10px;background:${C.surface};scroll-margin-top:80px"><div style="font-size:13.5px;font-weight:600;color:${C.ink}">${CAPS_HEAD}</div>
    <form method="post" action="/p/${esc(projectId)}/film/caps" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">${CAPS_LOOKS.map((r) => `<button type="submit" name="caps" value="${r}" aria-pressed="${r === on}" style="min-height:34px;padding:0 14px;border:none;border-radius:${RADIUS.button};font-family:inherit;font-size:${SIZE.secondary};font-weight:500;cursor:pointer;background:${r === on ? C.ink : C.pill};color:${r === on ? C.canvas : C.ink}">${CAPS_NAME[r]}</button>`).join("")}</form></div>`;
}

/** What the running count counts, and the way to take it off (src/film-count.ts, decision 171). */
export const COUNT_HEAD = "A running count", COUNT_LINE = "A number in the corner through the whole video. It starts at 0 and goes up on the shots you choose, on each shot’s own page under Over the picture.",
  COUNT_BOX = "Times his story changes", COUNT_SAVE = "Show it", COUNT_CHANGE = "Change it", COUNT_CLEAR = "Take it off";
function countRow(projectId: string, label: string): string {
  return `<div id="count" style="padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:80px"><div style="font-size:13.5px;font-weight:600;color:${C.ink}">${COUNT_HEAD}</div><div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${COUNT_LINE}</div>
    <form method="post" action="/p/${esc(projectId)}/film/count" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">
      <input data-content name="count" maxlength="${COUNT_LETTERS}" autocomplete="off" aria-label="What it counts" placeholder="${COUNT_BOX}" value="${esc(label)}" style="flex:1 1 220px;min-width:0;box-sizing:border-box;font-family:inherit;font-size:16px;padding:8px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}">
      <button type="submit" style="flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}">${label ? COUNT_CHANGE : COUNT_SAVE}</button>
      ${label ? `<button type="submit" name="do" value="clear" style="flex:none;font-family:inherit;font-size:12.5px;font-weight:600;padding:9px 6px;border:none;cursor:pointer;background:transparent;color:${C.ink45}">${COUNT_CLEAR}</button>` : ""}
    </form></div>`;
}

/** A name in the corner of the whole video (src/film-sign.ts), and whether every new one starts with it. */
export const SIGN_HEAD = "Your name in the corner", SIGN_LINE = "Small and faint, at the bottom right, over the whole video.", SIGN_BOX = "Your name, or your channel’s", SIGN_ALL = "On every new video too", SIGN_SAVE = "Put it on", SIGN_CHANGE = "Change it", SIGN_CLEAR = "Take it off";
function signRow(projectId: string, label: string): string {
  const btn = `flex:none;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer`;
  return `<div id="sign" style="padding:13px 14px;border-radius:10px;background:${C.surface};scroll-margin-top:80px"><div style="font-size:13.5px;font-weight:600;color:${C.ink}">${SIGN_HEAD}</div><div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${SIGN_LINE}</div>
    <form method="post" action="/p/${esc(projectId)}/film/sign" style="margin:10px 0 0;display:flex;gap:8px 12px;flex-wrap:wrap;align-items:center"><input data-content name="sign" maxlength="${SIGN_LETTERS}" autocomplete="off" aria-label="${SIGN_HEAD}" placeholder="${SIGN_BOX}" value="${esc(label)}" style="flex:1 1 220px;min-width:0;box-sizing:border-box;font-family:inherit;font-size:16px;padding:8px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}"><button type="submit" style="${btn};background:${C.ink};color:${C.canvas}">${label ? SIGN_CHANGE : SIGN_SAVE}</button>${label ? `<button type="submit" name="do" value="clear" style="${btn};background:${C.pill};color:${C.ink}">${SIGN_CLEAR}</button>` : ""}
      <label style="flex:1 1 100%;display:flex;gap:8px;align-items:center;font-size:${SIZE.secondary};color:${C.ink70};cursor:pointer"><input type="checkbox" name="all" value="1" style="width:16px;height:16px;margin:0;accent-color:${C.ink}">${SIGN_ALL}</label></form></div>`;
}

/** The six finishes, each a small picture of what it does to one frame, under the house look they are of. */
function finishRow(projectId: string, on: FinishName): string {
  return `<div id="finish" style="padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:80px"><div style="font-size:13.5px;font-weight:600;color:${C.ink}">${FINISH_HEAD}</div><div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${FINISH_LINE}</div>
    <form method="post" action="/p/${esc(projectId)}/film/finish" style="margin:12px 0 0;display:grid;align-items:start;grid-template-columns:repeat(auto-fill,minmax(min(132px,100%),1fr));gap:16px 12px">${FINISHES.map((k) => { const f = FINISH[k]; return `<button type="submit" name="finish" value="${k}" aria-pressed="${k === on}" style="display:block;min-width:0;padding:0;border:none;background:none;text-align:left;font-family:inherit;cursor:pointer;color:${C.ink}"><span style="display:block;position:relative;aspect-ratio:16/9;border-radius:8px;overflow:hidden;${k === on ? `box-shadow:0 0 0 2px ${C.ink}` : ""}"><img src="${finishStill(k)}" alt="" loading="lazy" style="display:block;width:100%;height:100%;object-fit:cover"></span><span style="display:block;margin-top:7px;font-size:12.5px;font-weight:600">${f.name}${k === on ? `<span style="font-weight:400;color:${C.ink45}"> ${FINISH_ON}</span>` : ""}</span><span style="display:block;margin-top:2px;font-size:11.5px;line-height:1.45;color:${C.ink45}">${f.says}</span></button>`; }).join("")}</form></div>`;
}
export const FINISH_HEAD = "The finish", FINISH_LINE = "One look over the whole video: its light, colour, glow and grain. The same in the player and in the file.", FINISH_ON = "on this video";

/** Cut and looking like another video of theirs (src/film-style-from.ts, decision 224), and the way back. */
export const FROM_HEAD = "Use the style of another video", FROM_LINE = "Its captions, credits, music, pacing, colour and finish, all at once. What each video is about stays its own. You can still change any of them after.", FROM_PRESS = "Use its style", FROM_PICK = "Which video", FROM_BACK = "Put it back as it was";
function fromRow(projectId: string, f: NonNullable<FilmPageData["styleFrom"]>): string {
  const box = `font-family:inherit;font-size:13.5px;font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer`, t = f.took;
  return `<div id="style-from" style="margin-top:22px;padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:calc(96px + var(--way-back,0px))"><div style="font-size:13.5px;font-weight:600;color:${C.ink}">${FROM_HEAD}</div>
    <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${FROM_LINE}</div>
    ${t ? `<div role="status" style="margin-top:12px;font-size:13.5px;line-height:1.55;color:${C.ink}"><span data-content>${esc(t.names.length ? `Now like “${t.title}”. Changed: ${t.names.join("; ")}.` : `It was already like “${t.title}”, so nothing changed.`)}</span>${t.names.length ? `<form method="post" action="/p/${esc(projectId)}/film/style/from" style="margin:10px 0 0"><input type="hidden" name="was" value="${esc(t.was)}"><button type="submit" style="${box};background:${C.pill};color:${C.ink}">${FROM_BACK}</button></form>` : ""}</div>` : ""}
    <form method="post" action="/p/${esc(projectId)}/film/style/from" style="margin:12px 0 0;display:flex;gap:8px;flex-wrap:wrap"><select data-content name="from" required aria-label="${FROM_PICK}" style="flex:1 1 220px;min-width:0;box-sizing:border-box;font-family:inherit;font-size:16px;padding:8px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}">${f.films.map((x) => `<option data-content value="${esc(x.id)}">${esc(x.title)}</option>`).join("")}</select><button type="submit" style="flex:none;${box};background:${C.ink};color:${C.canvas}">${FROM_PRESS}</button></form></div>`;
}

function rulesLens(projectId: string, wide: Wide, look: Look, money: BudgetCard | null, music = "", style: string | null = null, ref = "", why: keyof typeof REF_PROBLEMS | null = null, head = "Rules", from?: FilmPageData["styleFrom"], own?: FilmPageData["own"], /** How far its recordings have been cleaned up (src/film-studio.ts). */ cleaned = ""): string {
  const rows = WIDE_RULES.map((id) => {
    const on = wide[id];
    /* "Generated pictures and the facts" is a choice of two in the canvas, not something that is on or off: two buttons, the one it stands on marked. */
    if (id === "strict") {
      const pick = (strict: boolean) =>
        `<button type="submit" name="on" value="${strict ? "1" : "0"}" aria-pressed="${on === strict}" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 12px;border-radius:99px;border:none;cursor:pointer;background:${on === strict ? C.ink : "transparent"};color:${on === strict ? C.canvas : C.ink70};box-shadow:${on === strict ? "none" : "inset 0 0 0 1px rgba(236,236,241,0.2)"}">${STRICT_CHOICES[strict ? 1 : 0]}</button>`;
      /* And under it the canvas's next rule, which is a choice of five: how anything generated looks (src/picture-look.ts). */
      const style = (l: Look) =>
        `<button type="submit" name="look" value="${l}" aria-pressed="${look === l}" style="font-family:inherit;font-size:12px;font-weight:600;padding:6px 12px;border-radius:99px;border:none;cursor:pointer;background:${look === l ? C.ink : "transparent"};color:${look === l ? C.canvas : C.ink70};box-shadow:${look === l ? "none" : "inset 0 0 0 1px rgba(236,236,241,0.2)"}">${LOOK_NAME[l]}</button>`;
      return `<div style="padding:13px 14px;border-radius:10px;background:#141418">
        <div style="font-size:13.5px;font-weight:600;color:${C.ink}">${WIDE_TEXT[id].name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${WIDE_TEXT[id].line}</div>
        <form method="post" action="/p/${esc(projectId)}/film/wide/${id}" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">${pick(false)}${pick(true)}</form>
      </div>
      <div id="look-rule" style="padding:13px 14px;border-radius:10px;background:#141418">
        <div style="font-size:13.5px;font-weight:600;color:${C.ink}">${LOOK_RULE.name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${LOOK_RULE.line}</div>
        <form method="post" action="/p/${esc(projectId)}/film/look-rule" style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap">${LOOKS.map(style).join("")}</form>
      </div>`;
    }
    return `<div style="display:flex;gap:12px;align-items:flex-start;padding:13px 14px;border-radius:10px;background:#141418">
      <div style="flex:1;min-width:0">
        <div style="font-size:13.5px;font-weight:600;color:${on ? C.ink : C.ink45}">${WIDE_TEXT[id].name}</div>
        <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${WIDE_TEXT[id].line}</div>${id === "studio" && on && cleaned ? `<div data-content style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${esc(cleaned)}</div>` : ""}
      </div>
      <form method="post" action="/p/${esc(projectId)}/film/wide/${id}" style="flex:none;margin:0">
        <input type="hidden" name="on" value="${on ? "0" : "1"}">
        <button type="submit" role="switch" aria-checked="${on}" aria-label="${WIDE_TEXT[id].name}" title="${on ? "On — switch off" : "Off — switch on"}" style="display:block;width:36px;height:21px;border-radius:99px;border:none;padding:0;background:${on ? ACCENT.green : "rgba(236,236,241,0.18)"};position:relative;cursor:pointer"><span style="position:absolute;top:2.5px;left:${on ? "17.5px" : "2.5px"};width:16px;height:16px;border-radius:50%;background:#FFFFFF"></span></button>
      </form>
    </div>${id === "house" ? finishRow(projectId, on ? wide.finish ?? FINISH_DEFAULT : "house") + signRow(projectId, on ? wide.sign ?? "" : "") : id === "pace" ? roomRow(projectId, on ? wide.room ?? "usual" : null) : id === "captions" ? capsRow(projectId, wide.caps ?? "usual") + countRow(projectId, wide.count ?? "") : ""}`;
  }).join("");
  return `<div style="margin-top:22px;font-size:22px;font-weight:600;letter-spacing:-0.02em">${head}</div>
    <div style="margin-top:6px;max-width:620px;font-size:13px;line-height:1.55;color:${C.ink45}">How this video is made. Change one and the video changes with it.</div>
    ${own && (own.offers.length || own.said) ? `<div id="own-style" style="margin-top:22px;scroll-margin-top:calc(96px + var(--way-back,0px))">${ownSaid(own.said)}${offerRows(own.offers, projectId)}</div>` : ""}
    ${from && (from.films.length || from.took) ? fromRow(projectId, from) : ""}
    ${style !== null ? `<div style="margin-top:22px">${styleCard(projectId, style, ref, why)}</div>` : ""}
    ${money ? budgetCard(projectId, money) : ""}
    <div style="margin-top:22px;display:flex;flex-direction:column;gap:2px">${rows}${music}</div>`;
}

/**
 * STANDING IN WHERE SCOUT FOUND NOTHING (the upgrade list's fourth swing,
 * second half). Under "Scout came back without…", each shot he came back
 * without, and the two ways it can still have a picture: a library's — its
 * page, with the search already made from what the shot shows, NASA's, the
 * Archive's and Pixabay's on your key — or a drawing, the shot turned into
 * one (a rule like any other), which its page or Fill draws. A generated
 * depiction is chosen on the shot's page and labelled there; nothing here
 * picks one, or any picture, for you.
 */
export const MISSED_WAYS = "You can look in the free libraries, or have it drawn.";
export const LOOK_IN_LIBRARIES = "Look in the libraries";
export const DRAW_INSTEAD = "Draw it instead";
export const MISSED_MOST = 6;

function missedWays(d: FilmPageData, film: ComputedFilm): string {
  const refs = d.missed ?? [];
  const rows = refs.slice(0, MISSED_MOST).map((ref) => {
    const sec = film.sections.find((s) => s.id === ref.section);
    const b = sec?.blocks[ref.i];
    if (!sec || !b) return "";
    const at = `${ref.section}:${ref.i}`;
    return `<li data-missed="${esc(at)}" style="margin-top:6px"><span data-content>“${esc(sec.title)}”, shot ${ref.i + 1}: ${esc(b.picture.what)}</span>
      <span style="display:inline-flex;gap:12px;margin-left:6px;white-space:nowrap"><a href="/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(at)}&amp;stock=${encodeURIComponent(b.picture.what.slice(0, STOCK_Q_MAX))}#stock" style="color:${C.ink};text-decoration:underline">${LOOK_IN_LIBRARIES}</a><form method="post" action="/p/${esc(d.projectId)}/film/shot" style="display:inline;margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="kind" value="sketch"><input type="hidden" name="what" value="${esc(b.picture.what)}"><button type="submit" style="background:none;border:0;padding:0;font:inherit;color:${C.ink};text-decoration:underline;cursor:pointer">${DRAW_INSTEAD}</button></form></span></li>`;
  });
  if (!rows.some(Boolean)) return "";
  const more = refs.length - MISSED_MOST;
  return `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${MISSED_WAYS}<ul style="margin:4px 0 0;padding-left:16px">${rows.join("")}${more > 0 ? `<li data-content style="margin-top:6px">${more === 1 ? "One more is on the board." : `${more} more are on the board.`}</li>` : ""}</ul></div>`;
}

/**
 * WHERE THE FILM STANDS, under the player (src/film-standing.ts): the three
 * levels as three stops with the film's own lit, why it is there, and the
 * moves left, each a press, the one that does the most first. A move's
 * small drawing is the thing it is about: the lines, a mark each, green for
 * the ones recorded; or a frame, dashed while it is missing.
 */
function standsOf(st: Standing, film: ComputedFilm, hrefOf: (k: MoveKind) => string, playHref: (startS: number) => string): string {
  const lines = film.sections.flatMap((x) => x.blocks).filter((b) => b.sound.mode === "vo").map((b) => b.sound.status === "rec");
  const meter = lines.length <= 12
    ? `<span class="sb-pips">${lines.map((on) => `<i style="${on ? `background:${ACCENT.green}` : "box-shadow:inset 0 0 0 1px rgba(224,106,106,0.75)"}"></i>`).join("")}</span>`
    : `<span style="display:block;width:44px;height:6px;border-radius:3px;background:rgba(224,106,106,0.3);overflow:hidden"><span style="display:block;height:100%;width:${Math.round((st.counts.recorded / Math.max(st.counts.lines, 1)) * 44)}px;background:${ACCENT.green}"></span></span>`;
  const mini = (line: string) => `<span style="display:block;width:44px;height:26px;border-radius:5px;${line}"></span>`;
  const drawn: Record<MoveKind, string> = { record: meter, fill: mini("border:1.5px dashed rgba(236,236,241,0.34)"), clip: mini("border:1.5px dashed rgba(236,236,241,0.34)"), look: mini(`box-shadow:inset 0 0 0 1.5px ${ACCENT.cyan}`), footage: mini(`background:${C.active}`) };
  const press = (m: Move) => `<a href="${esc(hrefOf(m.kind))}" data-move="${m.kind}" style="display:grid;grid-template-columns:44px minmax(0,1fr) auto;align-items:center;gap:12px;padding:10px 12px;border-radius:10px;background:${C.raised};box-shadow:inset 0 0 0 1px ${C.hairline};color:${C.ink};text-decoration:none">${drawn[m.kind]}<span style="min-width:0"><span data-content style="display:block;font-size:${SIZE.secondary};font-weight:600;line-height:1.35">${esc(m.says)}</span><span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};line-height:1.4;color:${C.ink45}">${esc(m.worth)}</span></span><span aria-hidden="true" style="color:${C.ink32}">›</span></a>`;
  const at = LEVELS.indexOf(st.level);
  return `<section id="stands" data-level="${st.level}" class="sb-stands">
    <div class="sb-ladder">${LEVELS.map((l, i) => `<span${i === at ? ' class="on"' : i < at ? ' class="past"' : ""}>${l}</span>`).join("")}</div>
    <div data-content style="font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${esc(st.why)}</div>
    ${st.moves.slice(0, 2).map((m, i) => (i === 0 ? `<div id="next-move" data-move="${m.kind}" style="margin-top:12px">${press(m)}</div>` : `<div style="margin-top:8px">${press(m)}</div>`)).join("")}
    ${st.findings.length ? `<div id="picture-checks" style="margin-top:16px;padding-top:14px;border-top:1px solid ${C.hairline}">
      <div style="font-size:${SIZE.meta};color:${C.ink45}">How it looks</div>
      ${st.findings.map((f) => `<div data-finding="${f.kind}" style="margin-top:12px">
        <div style="font-size:${SIZE.body};font-weight:600">${esc(f.name)}</div>
        <div data-content style="margin-top:2px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${esc(f.text)}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">${f.items.map((it) => `<a href="${esc(playHref(it.startS))}" data-play-from="${it.startS}" data-content style="display:inline-block;max-width:100%;padding:5px 10px;border-radius:8px;background:${C.raised};box-shadow:inset 0 0 0 1px ${C.hairline};font-size:${SIZE.meta};line-height:1.4;color:${C.ink};text-decoration:none">${esc(it.label)}<span data-content style="margin-left:8px;color:${C.ink45}">${esc(it.note)}</span></a>`).join("")}</div>
      </div>`).join("")}
    </div>` : ""}
  </section>`;
}

export function renderFilm(d: FilmPageData): string {
  const film = filmFrom(d.plan, d);
  const busy = d.busy ?? new Set<string>();
  const fill = planFill(film, null, busy);
  /* What is being done about each shot: its clip on the way (src/home-arriving.ts), or somebody out for it. */
  const ways = new Map<string, OnItsWay>(d.arriving?.shots ?? []);
  for (const s of film.sections) s.blocks.forEach((b, i) => {
    const at = `${s.id}:${i}`;
    if (busy.has(at) && !ways.has(at)) ways.set(at, { state: "now", ahead: 0, says: whoFills(b) === "scout" ? "Scout is looking for this" : "Sketch is making this" });
  });
  /* Where Fill has something to send: Scout's shots and Sketch's. */
  const sendable = [...fill.scout, ...fill.draw, ...fill.moods, ...fill.gen];
  const all = film.sections.flatMap((s) => s.blocks);
  const wait = waitingS(all);
  const minutes = Math.round(d.plan.targetS / 60);

  /* The scene the conversation is about opens. Otherwise the first scene with
     something to do opens, so the page starts on work rather than on a wall
     of closed cards — without scoping the conversation to it, which only
     opening a scene yourself does. */
  const scope = d.scope && film.sections.some((s) => s.id === d.scope) ? d.scope : null;
  const wide = d.wide ?? WIDE_DEFAULT;
  /* The Argument lens is the film's only while it checks its facts, as in the canvas. */
  const lens: Lens = isLens(d.lens) && (d.lens !== "argument" || wide.facts) ? d.lens : "film";
  const claims = wide.facts ? claimsOf(film, d.rules) : [];
  const open = unbacked(claims);
  const firstOpen = scope ?? film.sections.find((s) => sectionNeed(s, busy, open).kind !== "done")?.id;
  const notesOf = (id: string | null) => (d.notes ?? []).filter((n) => n.scene === id);

  const playing = d.playing ?? shotsNow({ film, rules: d.rules, drawings: d.drawings, finds: d.finds, takes: d.takes, clips: d.clips, wide, beat: beatOf(d.music ?? null), scenes: d.scenes });
  /* Each shot as the film plays it, by where it is: its row in the list shows its frame. */
  const shotAt = new Map(playing.filter((x) => x.look !== "credits").map((x) => [`${x.section}:${x.shot - 1}`, x]));
  const acts = film.acts
    .map((a, i) => {
      const mine = film.sections.filter((s) => s.act === i);
      if (!mine.length) return "";
      return `<div style="margin-top:26px">
        <div${film.acts.filter((_, k) => film.sections.some((s) => s.act === k)).length < 2 ? " hidden" : ""} style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap;margin-bottom:10px">
          <span style="font-size:${SIZE.meta};color:${C.ink45}">Act <span data-content>${i + 1}</span></span>
          <span data-content style="font-size:${SIZE.body};font-weight:600">${esc(a.name)}</span>
          <span data-content style="margin-left:auto;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${fmt(a.startS)} to ${fmt(a.endS)}</span>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">${mine.map((s) => scene(s, s.id === firstOpen, d.projectId, busy, Object.assign(new Set(sendable.filter((r) => r.section === s.id).map((r) => `${r.section}:${r.i}`)), { youtube: Boolean(d.youtube) }), notesOf(s.id), open, sceneMaker(d, s), shotAt, Boolean(d.music), ways)).join("")}</div>
      </div>`;
    })
    .join("");

  /* Where the film stands (src/film-standing.ts): how finished, how strong and why, and the move that does the most. */
  const stands = standing(film, playing, d.abouts, d.left);
  const unrecIn = film.sections.find((x) => x.blocks.some((b) => b.sound.mode === "vo" && b.sound.status !== "rec"));
  const noClip = film.sections.flatMap((x) => x.blocks.map((b, i) => ({ b, at: `${x.id}:${i}` }))).find((x) => pictureNeed(x.b) === "empty" && x.b.sound.mode === "sync");
  const moveHref = (k: MoveKind): string => k === "look" ? `/p/${d.projectId}/film/look` : k === "fill" ? `/p/${d.projectId}/film/fill` : k === "footage" ? "/footage" : k === "clip" ? `/p/${d.projectId}/film/shot?at=${encodeURIComponent(noClip?.at ?? "")}` : `/p/${d.projectId}/film/booth?line=${encodeURIComponent(unrecIn ? firstUnrecorded(unrecIn) : "")}`;
  const standsCard = standsOf(stands, film, moveHref, (s) => `/p/${d.projectId}/film?play=${s}#now`);
  /* The Script lens is the storyboard's cards laid out words first (src/ui/pages/film-lenses.ts), with what they are drawn from; reading the script through is a list of its own. */
  const big = d.big === false ? "" : " film-big";
  const scriptOpen = lens === "script" && !(d.reading && d.reads);
  const firstAt = playing[0] && playing[0].look !== "credits" ? `${playing[0].section}:${playing[0].shot - 1}` : "";
  const scriptWith = { shots: shotAt, music: Boolean(d.music) || wide.score, findable: Object.assign(new Set(sendable.map((r) => `${r.section}:${r.i}`)), { youtube: Boolean(d.youtube) }), ways };
  const filmNotes = notesOf(null);
  /* Two rows: the film's name with Export at its end, then what it is with the ways of looking at it. They were one row that wrapped wherever the name's length put the break, and Export was usually alone on the second line. */
  const top = `<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <h1 data-content style="flex:1 1 200px;min-width:0;margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em;text-wrap:balance">${esc(d.title)}</h1>
      <a href="/p/${esc(d.projectId)}/film/export" style="flex:none;font-size:12.5px;font-weight:600;padding:7px 14px;border-radius:5px;background:${C.ink};color:${C.canvas};text-decoration:none;white-space:nowrap">Export</a>
      <button type="button" class="film-size"><span>${PLAYER_BIGGER}</span><span>${PLAYER_SMALLER}</span></button>
    </div>
    <div class="film-views" style="margin-top:10px;display:flex;gap:10px 12px;align-items:center;flex-wrap:wrap">
      <span${minutes === 1 ? " data-content" : ""} style="flex:1 1 auto;font-size:${SIZE.secondary};color:${C.ink45}">Video essay, ${minutes} ${minutes === 1 ? "minute" : "minutes"}</span>
      ${lensBar(d.projectId, lens, wide.facts)}
    </div>
    ${d.live ? liveMarker(d.projectId, d.live.stamp, d.live.waiting, d.live.way) : ""}
    ${d.gone ? `<div role="alert" style="margin-top:14px;padding:12px 16px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};line-height:1.5">${SHOT_GONE}</div>` : ""}
    ${watchParts(d.watch, d.at ?? Date.now(), d.chatAt ?? 0)}
    ${arrivingStrip(d.projectId, d.arriving ?? null, d.at ?? Date.now())}
    ${
      /* Footage arrived that fits: said on every lens but To do, which is where it is shown. Opening To do is what stops it being said. */
      lens !== "todo" && d.fresh?.size
        ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}"><span data-content>${arrivedSays(d.fresh.size)}</span> <a href="/p/${esc(d.projectId)}/film?lens=todo" style="font-weight:600;color:${C.ink};text-decoration:none">See them in To do</a></div>`
        : ""
    }`;
  const player = (under: string): string => renderNow(d.projectId, playing, film.totalS, { under, music: d.music ? musicSrc(d.music) : null, house: wide.house, sections: wide.sections, finish: wide.finish, sign: wide.house ? wide.sign : undefined, caps: wide.caps, loop: wide.loop, score: wide.score && !d.music, touches: wide.touches });
  /* What the open way of seeing the film shows, where it isn't the film's own list. The same on both pages. */
  const panelOf = (): string => lens === "rules" ? drawnCard(d.projectId, d.drawn ?? []) + rulesLens(d.projectId, wide, d.look ?? LOOK_DEFAULT, d.money ?? null, musicCard(d.projectId, d.music ?? null, playing, d.layers, d.now), d.style ?? null, d.styleRef ?? "", d.refWhy ?? null, d.page ? PAGE_WORDS.style : undefined, d.styleFrom, d.own, d.cleaned) : lens === "todo" ? todoLens(d.projectId, film, busy, open, { miles: milestones(film, open), sitting: d.sitting ? sittingView(d.sitting, film, busy, open, wide.facts, d.watched) : null }, d.fits, d.fresh, wide.facts ? maybeClaims(film, d.rules, d.notClaims, readWhys(d.claimReads ?? new Map())) : [], d.searches, wide.facts ? { unread: unreadCount(spokenLines(film, d.rules, d.notClaims ?? new Map(), d.claimReads ?? new Map())), done: d.claimReadDone ?? null } : null) : lens === "argument" ? argumentLens(d.projectId, claims, d.searches, argumentChecks(film, claims), { all: d.doubts ?? [], why: d.doubtWhy ?? null }) : d.reading && d.reads ? readLens(d.projectId, reviewQueue(film, claims, d.rules, d.reads), claims, wide.read && unreadNames(reviewQueue(film, claims, d.rules, d.reads)) ? heldSays(unreadNames(reviewQueue(film, claims, d.rules, d.reads))) : null) : scriptLens(d.projectId, film, d.reads ? reviewQueue(film, claims, d.rules, d.reads) : undefined, [...voiceLints(film, new Set((d.takes ?? []).filter((t) => t.voice).map((t) => `${t.ref.section}:${t.ref.i}`))), ...scriptLints(film)], scriptWith);
  /* Under the last part: adding to the film, and what can be done to all of it. */
  const foot = `<div style="margin-top:26px">${addPart(d.projectId)}<a href="/p/${esc(d.projectId)}/film/script" data-script style="display:block;margin-top:10px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink};text-decoration:none"><span style="display:block;font-size:${SIZE.body};font-weight:600">${SCRIPT_CHANGE}</span><span style="display:block;margin-top:4px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">${SCRIPT_CHANGE_SAYS}</span></a></div>
    <div id="ways" style="margin-top:26px">
      <div style="font-size:${SIZE.meta};font-weight:600;color:${C.ink45}">${WAYS_HEAD}</div>
      ${[
        wait ? way(`<a href="/p/${esc(d.projectId)}/film/look" style="${wayPress}">Check the new pictures</a>`, LOOK_WHY) : "",
        sendable.length ? way(`<a href="/p/${esc(d.projectId)}/film/fill" style="${wayPress}">Find pictures for every shot</a>`, FILL_WHY) : "",
        ((b) => (b ? way(b, d.stage?.running ? "" : DIRECT_WHY) : ""))(directButton(d, film)),
        way(`<a href="/p/${esc(d.projectId)}/film/treatment" style="${wayPress}">The plan for this video</a>`, PLAN_WHY),
        way(`<a href="/p/${esc(d.projectId)}/film/scenes" style="${wayPress}">Scene by scene</a>`, SCENES_WHY),
      ].join("")}
    </div>`;
  const tail = `${ROOM_SCRIPT}
  ${TALK_SCRIPT}
  ${LOOK_SCRIPT}
  ${playerScript()}
  ${renderRecorder(d.projectId)}
  ${d.watch ? renderWatch(d.projectId) : ""}${d.live ? liveScript() : ""}${quietScript(d.projectId, toListen(film, d.clips ?? []))}`;
  /* The film's page (decision 209, src/ui/pages/film-page.ts). What is under here is the page before it. */
  if (d.page) {
    const takes = new Map<string, number>();
    for (const t of d.takes ?? []) if (!t.voice) takes.set(`${t.ref.section}:${t.ref.i}`, (takes.get(`${t.ref.section}:${t.ref.i}`) ?? 0) + 1);
    const secOf = (x: BlockRef): string => film.sections.find((q) => q.id === x.section)?.title ?? x.section;
    const parts: PageParts = {
      again: d.again ?? 0,
      projectId: d.projectId, title: d.title, film, shots: shotAt, music: Boolean(d.music) || wide.score, findable: scriptWith.findable, ways, takes, findings: stands.findings, waiting: stands.counts.waiting, turn: d.turn ?? 0, fits: new Set([...(d.fits ?? d.fresh ?? new Map()).keys()]), facts: wide.facts,
      news: [d.failed ? "Scout’s last look failed before he finished. Send him again and he starts where he stopped." : "", d.missed?.length ? `Scout couldn’t find ${d.missed.length === 1 ? "a picture for one block" : `pictures for ${d.missed.length} blocks`}.` : "", ...(d.drawFailed ?? []).map((x) => `Sketch couldn’t draw a block in “${secOf(x.ref)}”: ${x.why}`), ...film.problems].filter(Boolean),
    };
    const view = d.view ?? null, own = lens === "film" || (lens === "script" && !(d.reading && d.reads)), on = view ?? (lens === "rules" ? "rules" : own || lens === "timeline" ? "" : "other");
    const says = `${d.live ? liveMarker(d.projectId, d.live.stamp, d.live.waiting, d.live.way) : ""}${d.gone ? `<div role="alert" class="fp-say">${SHOT_GONE}</div>` : ""}${watchParts(d.watch, d.at ?? Date.now(), d.chatAt ?? 0)}${setBar(d.projectId, d.set, d.setMoved)}${arrivingStrip(d.projectId, d.arriving ?? null, d.at ?? Date.now())}`;
    const inner = view === "whole" ? wholeFilm(parts) : view === "fix" ? fixList(parts) : view === "library" ? libraryList(parts, d.pieces ?? [], d.used ?? new Set(), d.pieceFiles ?? new Map()) : own ? `${filmNotes.length ? `<div class="fp-say">${filmNotes.map(note).join("")}</div>` : ""}${blocksList(parts, `<div class="fp-foot">${foot}</div>`)}` : `<a class="fp-back" href="/p/${esc(d.projectId)}/film">‹ ${PAGE_WORDS.back}</a>${panelOf()}`;
    const talk = renderTalk({ projectId: d.projectId, film, busy, talk: d.talk ?? [], scope, direction: d.direction ?? null, wide, takesLook: d.takesLook ?? false });
    const time = lens === "timeline" && !view;
    return `<div class="film-room film-big fp${time ? " film-time" : ""}${view === "whole" ? " fp-whole" : ""}"${d.rev ? ` data-film-rev="${esc(d.rev)}"` : ""}>
  ${pageTop(parts, on)}
  ${talk}
  ${player(time ? `<div class="tl-side">${timeSide(d.projectId, film, Boolean(d.music), firstAt)}</div>` : filmStrip(film, playing, firstAt))}
  <div class="film-main">${says}${(d.atWork ?? []).map((w) => workLine(w.lead, w.job, d.at ?? Date.now(), "data-at-work")).join("")}${time ? `<a class="fp-back" href="/p/${esc(d.projectId)}/film">‹ ${PAGE_WORDS.back}</a>` : inner}</div>
  ${time ? `<div class="film-tracks">${timeTracks(d.projectId, film, scriptWith, firstAt, d.grips)}</div>` : ""}
  </div>
  ${time ? edgeScript(d.projectId) : ""}
  ${tail}
  ${PAGE_SCRIPT}`;
  }
  const now = player(lens !== "timeline" ? `${filmStrip(film, playing, firstAt)}${lens === "film" || scriptOpen ? standsCard : ""}` : lens === "timeline" ? `<div class="tl-side">${timeSide(d.projectId, film, Boolean(d.music), firstAt)}${standsCard}</div>` : "");
  /* The Timeline lens has a room of its own: the film's name and the ways of seeing it, then the player with the line that is on beside it, then the strip the width of the page (src/ui/pages/film-timeline.ts). */
  if (lens === "timeline") {
    return `<div class="film-room film-time${big}">
  ${renderTalk({ projectId: d.projectId, film, busy, talk: d.talk ?? [], scope, direction: d.direction ?? null, wide, takesLook: d.takesLook ?? false })}
  ${now}
  <div class="film-main">
    ${top}
  </div>
  <div class="film-tracks">${timeTracks(d.projectId, film, scriptWith, firstAt, d.grips)}</div>
  </div>
  ${edgeScript(d.projectId)}
  ${ROOM_SCRIPT}
  ${TALK_SCRIPT}
  ${LOOK_SCRIPT}
  ${playerScript()}
  ${renderRecorder(d.projectId)}
  ${d.watch ? renderWatch(d.projectId) : ""}${d.live ? liveScript() : ""}${quietScript(d.projectId, toListen(film, d.clips ?? []))}`;
  }
  if (lens !== "film") {
    return `<div class="film-room${scriptOpen ? " film-board" : ""}${big}"${d.rev ? ` data-film-rev="${esc(d.rev)}"` : ""}>
  ${renderTalk({ projectId: d.projectId, film, busy, talk: d.talk ?? [], scope, direction: d.direction ?? null, wide, takesLook: d.takesLook ?? false })}
  ${now}
  <div class="film-main">
    ${top}
    ${panelOf()}
  </div>
  </div>
  ${ROOM_SCRIPT}
  ${TALK_SCRIPT}
  ${LOOK_SCRIPT}
  ${playerScript()}
  ${renderRecorder(d.projectId)}
  ${d.watch ? renderWatch(d.projectId) : ""}${d.live ? liveScript() : ""}${quietScript(d.projectId, toListen(film, d.clips ?? []))}`;
  }
  return `<div class="film-room film-board${big}"${d.rev ? ` data-film-rev="${esc(d.rev)}"` : ""}>
  ${renderTalk({ projectId: d.projectId, film, busy, talk: d.talk ?? [], scope, direction: d.direction ?? null, wide, takesLook: d.takesLook ?? false })}
  ${now}
  <div class="film-main">
    ${top}

    ${(d.atWork ?? []).map((w) => workLine(w.lead, w.job, d.at ?? Date.now(), "data-at-work")).join("")}
    ${
      /* The crew's news, never silent: a run that failed, and shots a
         finished run came back without (the board says what he tried). */
      d.failed || d.missed?.length
        ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${
            d.failed ? "Scout’s last look failed before he finished. Fill again to send him back." : ""
          }${d.failed && d.missed?.length ? " " : ""}${
            d.missed?.length ? `<span data-content>${d.missed.length === 1 ? "Scout couldn’t find a picture for one shot." : `Scout couldn’t find pictures for ${d.missed.length} shots.`}</span> <a href="/p/${esc(d.projectId)}/scout" style="color:${C.ink};text-decoration:underline">See where he looked</a>` : ""
          }</div>${missedWays(d, film)}`
        : ""
    }
    ${
      /* Sketch's news, never silent either: each shot he couldn't draw, and
         why, in his own sentence. Fill again sends him back. */
      d.drawFailed?.length
        ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}"><span data-content>${d.drawFailed.length === 1 ? "Sketch couldn’t draw one shot." : `Sketch couldn’t draw ${d.drawFailed.length} shots.`}</span> Fill again to send him back.<ul style="margin:6px 0 0;padding-left:16px">${d.drawFailed
            .map((x) => {
              const sec = film.sections.find((q) => q.id === x.ref.section);
              return `<li><span data-content>“${esc(sec?.title ?? x.ref.section)}”, shot ${x.ref.i + 1}: ${esc(x.why)}</span></li>`;
            })
            .join("")}</ul></div>`
        : ""
    }
    ${
      /* A rule that can't apply says so (computeFilm never drops one silently). */
      film.problems.length
        ? `<ul style="margin:14px 0 0;padding-left:16px;font-size:${SIZE.secondary};line-height:1.6;color:${ACCENT.red}">${film.problems.map((p) => `<li data-content>${esc(p)}</li>`).join("")}</ul>`
        : ""
    }

    ${filmNotes.length ? `<div style="margin-top:14px">${filmNotes.map(note).join("")}</div>` : ""}

    ${acts}
    ${foot}
  </div>
  </div>
  ${ROOM_SCRIPT}
  ${TALK_SCRIPT}
  ${LOOK_SCRIPT}
  ${playerScript()}
  ${renderRecorder(d.projectId)}
  ${d.watch ? renderWatch(d.projectId) : ""}${d.live ? liveScript() : ""}${quietScript(d.projectId, toListen(film, d.clips ?? []))}`;
}
