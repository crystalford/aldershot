/**
 * START A FILM FROM YOUR OWN SCRIPT — the page (doc 22, "What is left", 1).
 *
 * A name, the words, one button. What it makes is src/film-script.ts's: the
 * script laid out as scenes and shots by rule, your words unchanged. A plain
 * form: it posts, and lands on the film.
 *
 * NOT IN THE CANVAS. The canvas's Home takes a sentence and opens its one
 * planned essay ("The prototype has one essay already planned, so this opens
 * that one"); making a plan from a sentence is a model's job and isn't built.
 * This is the part of it that needs no model, so the words here are new and
 * signed off in the strings check.
 *
 * What was typed comes back when it can't be laid out, with the reason, so
 * nothing pasted is lost to an error.
 */
import { TOLD_FIRST, toldChoice, type ToldWay } from "../../film-wide.ts";
import { C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { CUE_LIKE, CUE_SAYS, handoff, loose } from "./handoff.ts";

export interface FilmNewData {
  title?: string;
  claim?: string;
  script?: string;
  /** Why the last try couldn't be laid out, as a sentence. */
  problem?: string | null;
  /** The sentence a draft was asked for from, kept in its box. */
  topic?: string;
  /** Why a draft couldn't be written. */
  topicProblem?: string | null;
  /** The sentence came from Home, where there was no footage to plan an essay from: say why they are here. */
  fromHome?: boolean;
  /** What is said above a draft that has just been put in the script box (src/film-draft.ts). */
  drafted?: string | null;
  /** From the room's essay door (src/door.ts): the draft is asked for as the page opens. */
  drafting?: boolean;
  /** How the film is told, when it was chosen before this page (src/film-wide.ts, TOLD_WAYS). */
  told?: ToldWay;
  /** How many things in what was pasted aren't words to say (src/pile.ts, looseIn). */
  loose?: number;
}

/** The fold over the ways in for somebody with no script. */
export const NO_SCRIPT = "No script yet?";
export const LAY_AS_IS = "Lay it out as it is";

/** Said while the first draft is being written, from the essay door. */
export const DRAFTING = "Writing a first draft of the script from your sentence. It takes a few seconds, and you read it before anything is made.";
/** The choice under a script, to have it directed and filled as soon as it is laid out (src/film-crew-send.ts). */
export const MAKE_IT = "Then direct it and fill it: every shot is decided, Scout looks for the real things and Sketch draws the rest.";

export function renderFilmNew(d: FilmNewData = {}): string {
  const field = `width:100%;box-sizing:border-box;font-family:${FONT.ui};font-size:${SIZE.body};line-height:1.5;color:${C.ink};background:#141418;border:none;border-radius:8px;padding:10px 12px;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.1)`;
  const name = `display:block;margin:18px 0 6px;font-size:${SIZE.secondary};font-weight:600`;
  return `<div style="max-width:720px;margin:0 auto">
    <div style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">Start from your script</div>
    <div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">Paste the words you’ll say. They’re laid out as scenes and shots, each timed by how long it takes to say, and nothing in them is changed.</div>
    ${/* Folded, because the page is for the script somebody has: open when they came with a sentence instead. */""}<details class="film-no-script"${d.topic || d.fromHome || d.drafting || d.topicProblem ? " open" : ""} style="margin-top:14px">
    <summary style="cursor:pointer;font-size:${SIZE.secondary};font-weight:600;color:${C.ink}">${NO_SCRIPT}</summary>
    <form method="post" action="/film/draft" id="film-draft-form" style="margin:12px 0 0;padding:14px 16px;border-radius:10px;background:#141418">
      <label for="film-topic" style="display:block;font-size:${SIZE.secondary};font-weight:600">Start from a sentence</label>
      <div style="margin-top:4px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">Say what the film is about and a first draft of the script is written into the box below, for you to read and change. Nothing becomes a film until you lay it out.</div>
      ${d.fromHome ? `<div class="film-from-home" role="status" style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink}">There’s no footage in your library yet, so this starts as a film you write. Press Draft a script, or paste your own below.</div>` : ""}
      ${d.drafting ? `<div class="film-drafting" role="status" style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink}">${esc(DRAFTING)}</div>` : ""}
      ${d.topicProblem ? `<div data-content role="alert" style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink}">${esc(d.topicProblem)}</div>` : ""}
      <div style="margin-top:10px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <input type="hidden" name="told" value="${d.told ?? TOLD_FIRST}">
        <input id="film-topic" name="topic" type="text" required maxlength="600" value="${esc(d.topic ?? "")}" style="${field};flex:1 1 280px;width:auto;background:${C.canvas}">
        <button type="submit" style="flex:none;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer">Draft a script</button>
      </div>
    </form>
    <div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">Got notes, documents and links and no script yet? <a href="/pile" style="color:${C.ink}">Sort a pile into a film</a></div>
    </details>
    ${d.drafted ? `<div class="film-drafted" data-content role="status" style="margin-top:14px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink}">${esc(d.drafted)}</div>` : ""}
    ${d.problem ? `<div data-content role="alert" style="margin-top:14px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink}">${esc(d.problem)}</div>` : ""}
    ${d.loose ? loose(d.loose, "film-new-form", LAY_AS_IS) : ""}
    <form method="post" action="/film/new" id="film-new-form" style="margin:0">
      <label for="film-title" style="${name}">What it’s called</label>
      <input id="film-title" name="title" type="text" required maxlength="140" value="${esc(d.title ?? "")}" style="${field}">
      <label for="film-claim" style="${name}">What it argues, in a sentence <span style="font-weight:400;color:${C.ink45}">(you can leave this)</span></label>
      <input id="film-claim" name="claim" type="text" maxlength="300" value="${esc(d.claim ?? "")}" style="${field}">
      <label for="film-script" style="${name}">The script</label>
      <textarea id="film-script" name="script" required rows="18" style="${field};resize:vertical">${esc(d.script ?? "")}</textarea>
      <div style="margin-top:8px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">A line starting with # names a scene. A line like “Act 2: The bill” starts an act. With neither, scenes are made about a minute and a half long.</div>
      <div style="margin-top:6px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">${CUE_SAYS}<br><span style="color:${C.ink70}">${CUE_LIKE}</span></div>
      ${handoff()}
      <div class="film-told" style="margin-top:18px">${toldChoice(d.told ?? TOLD_FIRST)}
        <div style="margin-top:6px;font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}">You can change this later under Rules.</div>
      </div>
      <label style="margin-top:16px;display:flex;gap:9px;align-items:flex-start;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};cursor:pointer">
        <input type="checkbox" name="make" value="1"${d.drafted ? " checked" : ""} style="margin-top:3px">
        <span>${esc(MAKE_IT)}</span>
      </label>
      <div style="margin-top:18px;display:flex;gap:10px;align-items:center">
        <button type="submit" style="font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer">Lay it out</button>
        <a href="/" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">Back</a>
      </div>
    </form>
  </div>${
    /* The draft asked for as the page opens, once per sentence: coming back to this page doesn't ask again. */
    d.drafting
      ? `<script>(() => { const f = document.getElementById("film-draft-form"); const k = "drafted:" + (f.topic.value || ""); try { if (sessionStorage.getItem(k)) return; sessionStorage.setItem(k, "1"); } catch {} f.requestSubmit(); })();</script>`
      : ""
  }`;
}
