/**
 * FILL — the plan and its price before anything is sent (doc 22, row 9c).
 *
 * The canvas's fill sheet (design/canvas Studio.dc.html, `out.fs`) as a page:
 * every empty shot sorted by who would fill it, one line each, and one button.
 * The owner's choice on 30 Nov: show the plan and the price first, spend
 * nothing until the button.
 *
 * WHAT IT SENDS. The real things go to Scout; drawings go to Sketch, in code
 * (src/film-drawings.ts); the shots only you can film are listed and left.
 *
 * THE MOMENTS MADE TO BE FELT are the one choice on the sheet, as in the
 * canvas: "Draw them", which is what happens unless the person picks
 * otherwise; or "Generated stills", at the price of that many pictures for
 * this account. The canvas's third, generated clips, isn't made here, and a
 * choice for something the product cannot do would be a promise it can't
 * keep. Picking generated stills is the person choosing a generated picture
 * for each of those shots — the press writes that as each shot's own rule,
 * so each can be put back — and when it can't be had (no maker for this
 * account, or more than the month's limit has left) the choice is shown,
 * can't be picked, and says why.
 *
 * A SHOT CHOSEN TO BE GENERATED is a row of its own: who makes this
 * account's pictures, where the month's limit stands, and the price of each
 * — or, when none can be made (no paid plan and no key, or the limit
 * reached), the sentence that says so, and those shots are not sent. The
 * button carries what the pictures come to, as the canvas's does.
 *
 * THE PRICE IS SCOUT'S CEILING, not a guess. A run stops by itself at its
 * spending budget (src/scout-stop.ts, spec 18 section 1: "shown before Run"),
 * so the number on the button is the most the press can cost.
 */
import { DRAW_PRICE, DRAW_SAYS, type Budget } from "../../film-budget.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { FillPlan } from "../../film-needs.ts";
import { huntMost } from "../../film-hunt-send.ts";
import { offerFits, type PictureOffer } from "../../film-drawings.ts";

export interface FillPageData {
  projectId: string;
  /** What the film's pictures may cost (src/film-budget.ts): which way for the moments made to be felt is recommended. Nothing, when it isn't said. */
  budget?: Budget;
  /** The scene this is for, or null for the whole film. */
  scene: { id: string; title: string } | null;
  plan: FillPlan;
  /** How many of the shots in scope the crew is already out for. */
  busy: number;
  /** Shots in scope, all kinds. */
  total: number;
  /** Most one run can spend, in dollars. */
  ceilingUsd: number;
  /** He looks on YouTube with the person's own computer (src/film-hunt-send.ts), priced a shot at a time. */
  youtube?: boolean;
  /**
   * For the shots chosen to be generated: who would make them, whether one
   * can be made right now, and the price of each (src/film-drawings.ts,
   * `pictureOffer`). Null when the plan has none.
   */
  gen?: PictureOffer | null;
}

const usd = (n: number) => `$${n.toFixed(2)}`;
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** `mine` marks the line as the account's own words (who makes their pictures, where their limit stands) rather than the product's. */
function row(dot: string, name: string, line: string, price: string, mine = false): string {
  return `<div style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid ${C.hairline}">
    <span style="flex:none;width:7px;height:7px;margin-top:7px;border-radius:50%;background:${dot}"></span>
    <div style="flex:1;min-width:0">
      <div data-content style="font-size:${SIZE.body};font-weight:600">${esc(name)}</div>
      ${line ? `<div${mine ? " data-content" : ""} style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${esc(line)}</div>` : ""}
    </div>
    ${price ? `<span data-content style="flex:none;font-size:${SIZE.secondary};color:${C.ink70}">${esc(price)}</span>` : ""}
  </div>`;
}

/** What he does there, on the page before the press. */
export const FILL_YOUTUBE = "Your computer searches, reads what is said in the likely videos and gets the part he picks.";

export function renderFill(d: FillPageData): string {
  const P = d.plan;
  const empty = P.scout.length + P.draw.length + P.moods.length + P.gen.length + P.yours.length;
  /* A generated shot is sent only when one can be made for this account right now; its row says why when it can't. */
  const genN = d.gen?.can ? P.gen.length : 0;
  const genUsd = genN * (d.gen?.eachUsd ?? 0);
  const sendN = P.scout.length + P.draw.length + P.moods.length + genN;
  const q = d.scene ? `?scene=${encodeURIComponent(d.scene.id)}` : "";

  /* The one choice: how the moments made to be felt are made. Generated stills
     are priced for all of them together, on top of any shots already chosen
     to be generated, and have to fit in what the limit has left. */
  const o = d.gen ?? null;
  const fits = o ? offerFits(o, P.moods.length + genN) : false;
  const stillsPrice = !o ? "" : !o.can ? "" : !fits ? "over your limit" : o.leftUsd === null ? o.price : usd(o.eachUsd * P.moods.length);
  /* What Aldershot recommends for them at this film's budget (src/film-budget.ts): generated stills when the film has a little to spend and they fit, drawings otherwise. It is the one chosen to begin with, and carries the canvas's dot. */
  const rec: "draw" | "still" = d.budget === "little" && fits ? "still" : "draw";
  const way = (id: "draw" | "still", name: string, price: string, can: boolean, why: string) =>
    `<label style="position:relative;display:flex;gap:10px;align-items:flex-start;padding:9px 11px;border-radius:8px;background:#141418;cursor:${can ? "pointer" : "default"}${can ? "" : ";opacity:.6"}">
      <input type="radio" name="moods" value="${id}"${id === rec ? " checked" : ""}${can ? "" : " disabled"} style="margin:3px 0 0;accent-color:${C.ink}">
      ${id === rec ? `<span class="fill-rec" title="Aldershot recommends this for your budget" style="position:absolute;left:3px;top:4px;width:6px;height:6px;border-radius:50%;background:#6F8CFF"></span>` : ""}
      <span style="flex:1;min-width:0"><span style="display:block;font-size:13px;font-weight:600">${name}</span>${why ? `<span data-content style="display:block;margin-top:2px;font-size:12px;line-height:1.5;color:${C.ink45}">${esc(why)}</span>` : ""}</span>
      ${price ? `<span data-content style="flex:none;font-size:${SIZE.secondary};color:${C.ink70}">${esc(price)}</span>` : ""}
    </label>`;
  const pick = P.moods.length
    ? `<div style="margin-top:14px;font-size:13px;font-weight:600">The moments made to be felt</div>
      <div style="margin-top:8px;display:flex;flex-direction:column;gap:2px">
        ${way("draw", "Draw them", "under 1¢ each", true, "")}
        ${way("still", "Generated stills", stillsPrice, fits, o ? o.says : "")}
      </div>`
    : "";

  const rows = [
    P.scout.length
      ? d.youtube
        ? row(ACCENT.cyan, `Scout looks for ${P.scout.length} ${plural(P.scout.length, "clip", "clips")} on YouTube`, FILL_YOUTUBE, `up to ${huntMost(P.scout.length)}`)
        : row(ACCENT.cyan, `Scout finds ${P.scout.length} real ${plural(P.scout.length, "thing", "things")}`, "Linked where they came from — nothing downloaded.", `up to ${usd(d.ceilingUsd)}`)
      : "",
    /* The canvas adds "so they can change later". Changing a drawing's words
       isn't built, so the line stops where it is true. */
    P.draw.length ? row(C.ink70, `Sketch draws ${P.draw.length}`, "Diagrams, maps and words on screen, in code.", DRAW_PRICE) : "",
    P.moods.length ? row(ACCENT.violet, `${P.moods.length} ${plural(P.moods.length, "moment", "moments")} made to be felt`, "Drawn by Sketch, like the rest.", P.draw.length ? "" : DRAW_PRICE) : "",
    /* The canvas's name for them (its fill sheet's "Generated stills"). Who makes them and the price are the account's. */
    P.gen.length ? row("#6F8CFF", P.gen.length === 1 ? "1 generated still" : `${P.gen.length} generated stills`, d.gen?.says ?? "", d.gen?.price ?? "", true) : "",
    P.yours.length ? row(ACCENT.red, `${P.yours.length} ${plural(P.yours.length, "shot only you can film", "shots only you can film")}`, "Left for you.", "") : "",
    d.busy ? row(C.ink45, d.busy === 1 ? "The crew is on one shot." : `The crew is on ${d.busy} shots.`, "", "") : "",
    P.waiting.length ? row(ACCENT.green, `${P.waiting.length} new ${plural(P.waiting.length, "picture", "pictures")} waiting for you to check`, "They’ll be first when we look through.", "") : "",
  ].join("");

  const buttons = `margin-top:18px;display:flex;gap:14px;align-items:center;flex-wrap:wrap`;
  const notNow = `<a href="/p/${esc(d.projectId)}/film" style="font-size:${SIZE.secondary};color:${C.ink45};text-decoration:none">${empty || P.waiting.length ? "Not now" : "Back to the video"}</a>`;
  /* The press is a form, and the one choice on the sheet is part of it. */
  const go = sendN
    ? `<form method="post" action="/p/${esc(d.projectId)}/film/fill${esc(q)}" style="margin:0">
        ${pick}
        <div style="${buttons}"><button type="submit" style="font-family:inherit;font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.card};border:none;background:${C.ink};color:${C.canvas};cursor:pointer">${sendN === 1 ? "Fill it" : "Fill them"}${genUsd ? ` <span data-content>· ${usd(genUsd)}</span>` : ""}</button>${notNow}</div>
      </form>`
    : `<div style="${buttons}">${P.waiting.length ? `<a href="/p/${esc(d.projectId)}/film/look${esc(q)}" style="display:inline-block;font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.card};background:${C.ink};color:${C.canvas};text-decoration:none">Look through them</a>` : ""}${notNow}</div>`;

  return `<div style="max-width:min(640px,100%)">
    <div style="margin-bottom:18px"><a href="/p/${esc(d.projectId)}/film" style="font-size:${SIZE.secondary};color:${C.ink45};text-decoration:none">‹ Back</a></div>
    <div style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${d.scene ? `Fill <span data-content>“${esc(d.scene.title)}”</span>` : "Fill the video"}</div>
    <div data-content style="margin-top:8px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${empty ? `${empty === 1 ? "One shot of " : `${empty} of `}${d.total}${d.total === 1 ? " is" : " are"} still a sketch. Here’s what the crew would do.` : "Every shot has its picture."}</div>
    <div style="margin-top:16px">${rows}</div>
    ${
      P.scout.length
        ? `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink45}">Nothing is spent until you press it. ${d.youtube ? `It runs on your own Claude key. He stops by himself at <span data-content>${huntMost(1)}</span> a clip` : `Scout stops by himself at <span data-content>${usd(d.ceilingUsd)}</span>`} and says what he couldn’t find.</div>`
        : sendN && !genUsd && !(P.moods.length && fits && o?.eachUsd)
          ? `<div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink45}">${P.draw.length + P.moods.length ? DRAW_SAYS : "Nothing here costs anything."}</div>`
          : ""
    }
    ${go}
    ${sendN ? `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink45}">Keep working while it runs; I’ll walk you through what comes back, one at a time.</div>` : ""}
  </div>`;
}
