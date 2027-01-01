/**
 * LOOKING THROUGH WHAT CAME BACK — the walk-through, doc 22 row 9c.
 *
 * The canvas's review panel (design/canvas Studio.dc.html, `out.rq`) as its
 * own page: one shot, why it is here, and three answers. Keep it, ask for
 * another, or skip it. The words are the canvas's; the state is the page's
 * address (src/film-look.ts).
 *
 * WHY THE LINE IS SHORTER THAN THE CANVAS'S. The canvas says a find "stays
 * linked where it came from and is credited on screen", and that a drawing is
 * "in code, so the words in it can change later". A find Scout brought back
 * has a link — the ledger row, its quote and its time — so it says the first
 * half and shows the link. A status the plan arrived with (the sample film's
 * "found") carries no link, and a credit on screen isn't built, so that half
 * is left off. A drawing Sketch made is shown as itself — drawn here from its
 * design and words (src/sketch.ts) — and "the words in it can change later"
 * is left off until they can.
 *
 * THE DRAWING PLAYS, as the canvas plays it: from nothing when the shot
 * opens, looping over the shot's length. The page is sent the same drawing
 * code the server ran (`drawingMotion`). Until it runs, and for anyone who
 * asked for less motion, the drawing is the still of the shot's end.
 *
 * FORMS, NOT SCRIPT. Three submit buttons in one form, and Undo as a second
 * form. Every answer is a POST that redirects to the next shot, so nothing
 * here depends on client code; the drawing moving is the one thing a script
 * adds, and the page reads the same without it.
 */
import { hasWords } from "../../film-plan.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm } from "../../film-plan.ts";
import type { BlockRef } from "../../film-needs.ts";
import { findFrom, type Find } from "../../film-crew.ts";
import { drawingOf, pictureOf, pictureSrc, type FilmDrawing } from "../../film-drawings.ts";
import { MADE_LABEL } from "../../film-player.ts";
import { globeCanvas, globeStillScript } from "./globe-still.ts";
import { DEPICTION_LABEL } from "../../pictures.ts";
import { MAKERS, MAKER_TEXT, type Maker } from "../../picture-makers.ts";
import { DESIGNS, drawingMotion, drawingMotionData, drawingSvg, stillAt } from "../../sketch.ts";
import { lookPosition, lookQuery, lookQueue, lookSummary, type LookState } from "../../film-look.ts";
import { fmt } from "../../rules.ts";
import { isArticle, OPEN_ARTICLE } from "../../find-card.ts";

export interface LookPageData {
  projectId: string;
  film: ComputedFilm;
  state: LookState;
  /** The last decision, if it is still on — what Undo switches off. */
  undo: { ruleId: string; state: LookState } | null;
  /** What Scout brought back, so a find shows where it is and what is said there. */
  finds?: Find[];
  /** Sketch's drawings, so a drawing is shown rather than described. */
  drawings?: FilmDrawing[];
  /** The shots whose line is marked as a claim, as "section:i": a generated picture over one is a depiction. */
  claimed?: ReadonlySet<string>;
}

/**
 * At the moment, where the platform allows a link to say so. YouTube takes a
 * time on the link; anything else opens at the start and the time is said.
 */
export function atMoment(url: string, startS: number): string {
  let u: URL;
  try { u = new URL(url); } catch { return url; }
  if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) return u.toString();
  u.searchParams.set("t", `${Math.max(0, Math.floor(startS))}s`);
  return u.toString();
}

function source(f: Find): string {
  /* Scout's carries the words he checked; a link of yours carries none, and says nobody here has checked it. */
  const from = findFrom(f);
  return `<div style="margin-top:12px;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface}">
    ${f.quote ? `<div data-content style="font-size:${SIZE.body};line-height:1.6">“${esc(f.quote)}”</div>` : ""}
    <div style="margin-top:6px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
      <span data-content style="flex:1;min-width:0;font-size:${SIZE.meta};color:${C.ink45}">${esc(from || f.url)}</span>
      <a href="${esc(atMoment(f.url, f.startS))}" target="_blank" rel="noopener" style="flex:none;font-size:${SIZE.meta};font-weight:600;color:${ACCENT.cyan};text-decoration:none">${isArticle(f.adapter) ? OPEN_ARTICLE : `Open it at <span data-content>${fmt(Math.floor(f.startS))}</span>`} &nearr;</a>
    </div>
  </div>`;
}

const button = (primary: boolean) =>
  `font-family:inherit;font-size:${primary ? SIZE.body : SIZE.secondary};font-weight:${primary ? 600 : 500};padding:10px ${primary ? 18 : 16}px;border-radius:${RADIUS.card};border:none;cursor:pointer;` +
  (primary ? `background:${C.ink};color:${C.canvas}` : `background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32}`);

const back = (projectId: string) =>
  `<a href="/p/${esc(projectId)}/film" style="font-size:${SIZE.secondary};color:${C.ink45};text-decoration:none">‹ Back</a>`;

function undoForm(d: LookPageData): string {
  if (!d.undo) return "";
  return `<form method="post" action="/p/${esc(d.projectId)}/film/rules/${esc(d.undo.ruleId)}/off${esc(lookQuery(d.undo.state))}" style="margin:0">
    <button type="submit" style="font-family:inherit;font-size:${SIZE.meta};padding:4px 10px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink70};cursor:pointer">Undo</button>
  </form>`;
}

function shot(d: LookPageData, ref: BlockRef): string {
  const sec = d.film.sections.find((s) => s.id === ref.section)!;
  const b = sec.blocks[ref.i];
  const found = b.picture.status === "found";
  const find = found ? d.finds?.find((f) => f.ref.section === ref.section && f.ref.i === ref.i) : undefined;
  /* A generated shot's picture, under the label it carries wherever it plays. */
  const made = !found && b.picture.kind === "gen" ? pictureOf(d.drawings ?? [], ref) : null;
  const madeLabel = hasWords(b) && d.claimed?.has(`${ref.section}:${ref.i}`) ? DEPICTION_LABEL : MADE_LABEL;
  const madeBy = made && (MAKERS as readonly string[]).includes(made.maker) ? MAKER_TEXT[made.maker as Maker].modelName : "";
  const who = find?.yours ? "You linked this for" : found ? "Scout found this for" : made ? "Generated for" : "Sketch drew this for";
  const drawn = found || made ? null : drawingOf(d.drawings ?? [], ref)?.drawing ?? null;
  const { at, of } = lookPosition(d.film, d.state);
  const segs = Array.from({ length: of }, (_, k) =>
    `<span style="flex:1;height:3px;border-radius:2px;background:${k < at - 1 ? ACCENT.green : k === at - 1 ? C.ink : C.pill}"></span>`,
  ).join("");
  const hidden = (name: string, v: string | number | null) => (v === null || v === "" ? "" : `<input type="hidden" name="${name}" value="${esc(String(v))}">`);

  return `<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">
      <span style="font-size:${SIZE.body};font-weight:600">Looking through what came back</span>
      <span data-content style="font-size:${SIZE.meta};color:${C.ink45};font-variant-numeric:tabular-nums">${at} of ${of}</span>
      <span style="margin-left:auto">${undoForm(d)}</span>
    </div>
    <div style="margin-top:10px;display:flex;gap:3px">${segs}</div>

    ${
      made
        ? `<div style="margin-top:18px;position:relative;aspect-ratio:16/9;container-type:inline-size;border-radius:${RADIUS.card};overflow:hidden;background:${C.surface};box-shadow:inset 0 0 0 1px ${C.hairline}">
        ${b.shape === "globe" ? globeCanvas(pictureSrc(made), "look-globe") : `<img class="look-made" src="${esc(pictureSrc(made))}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">`}
        <div style="position:absolute;left:4%;top:5%;font-size:2.4cqw;color:#ECECF1;background:rgba(0,0,0,0.6);padding:0.4cqw 1.1cqw;border-radius:0.8cqw">${madeLabel}</div>
      </div>${b.shape === "globe" ? globeStillScript() : ""}
      <div style="margin-top:8px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc(madeBy)}</span>
        <span data-content style="flex:1;min-width:0;font-size:${SIZE.meta};color:${C.ink32}">${esc(b.picture.what)}</span>
      </div>`
        : drawn
        ? `<div class="film-drawing" data-drawing="${drawingMotionData(drawn, b.dur)}" style="margin-top:18px;border-radius:${RADIUS.card};overflow:hidden;box-shadow:inset 0 0 0 1px ${C.hairline}">${drawingSvg(drawn, stillAt(b.dur), b.dur)}</div>${drawingMotion()}
      <div style="margin-top:8px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
        <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">${esc(DESIGNS[drawn.design].name)}</span>
        <span data-content style="flex:1;min-width:0;font-size:${SIZE.meta};color:${C.ink32}">${esc(b.picture.what)}</span>
      </div>`
        : `<div style="margin-top:18px;aspect-ratio:16/9;border-radius:${RADIUS.card};background:${C.surface};box-shadow:inset 0 0 0 1px ${C.hairline};display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center">
      <div data-content style="max-width:440px;font-size:${SIZE.quote};line-height:1.5;color:${C.ink70};text-wrap:balance">${esc(b.picture.what)}</div>
      <div style="margin-top:10px;font-size:${SIZE.meta};color:${found ? ACCENT.cyan : C.ink45}">${find?.yours ? "Your link" : found ? "Scout’s find" : "Sketch"}</div>
    </div>`
    }

    <div style="margin-top:14px;display:flex;gap:12px;align-items:baseline">
      <span data-content style="flex:1;min-width:0;font-size:${SIZE.body};line-height:1.6;text-wrap:pretty">${esc(b.sound.text)}</span>
      <span data-content style="flex:none;font-size:${SIZE.meta};color:${C.ink45};font-variant-numeric:tabular-nums">${fmt(b.dur)}</span>
    </div>
    <div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${who} <span data-content>“${esc(sec.title)}”</span>.${find ? " It stays linked where it came from." : made ? " It’s labelled as made with AI wherever it plays." : ""}</div>
    ${find ? source(find) : ""}

    <form method="post" action="/p/${esc(d.projectId)}/film/look" style="margin:16px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      ${hidden("section", ref.section)}${hidden("block", ref.i)}
      ${hidden("scene", d.state.scene)}${hidden("skip", d.state.skip.join(","))}${hidden("kept", d.state.kept || null)}${hidden("again", d.state.again || null)}
      <button type="submit" name="do" value="keep" style="${button(true)}">Keep it</button>
      <button type="submit" name="do" value="again" style="${button(false)}">${found ? "Find another" : made ? "Generate another" : "Draw another"}</button>
      <button type="submit" name="do" value="skip" style="font-family:inherit;font-size:${SIZE.secondary};padding:10px 12px;border:none;background:transparent;color:${C.ink45};cursor:pointer">Skip</button>
    </form>`;
}

export function renderLook(d: LookPageData): string {
  const next = lookQueue(d.film, d.state)[0];
  const body = next
    ? shot(d, next)
    : `<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">
        <span style="font-size:${SIZE.body};font-weight:600">Looking through what came back</span>
        <span style="margin-left:auto">${undoForm(d)}</span>
      </div>
      <div data-content style="margin-top:14px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${esc(lookSummary(d.film, d.state))}</div>
      <div style="margin-top:18px"><a href="/p/${esc(d.projectId)}/film" style="display:inline-block;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};text-decoration:none">Back to the video</a></div>`;
  return `<div style="max-width:min(640px,100%)">
    <div style="margin-bottom:18px">${back(d.projectId)}</div>
    ${body}
  </div>`;
}
