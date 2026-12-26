/**
 * CLIPS ON THEIR WAY, on the film's page (src/home-arriving.ts, decision 96):
 * how many are in, which is coming down now, how long is left, and what
 * didn't come. The page brings it up to date by itself as each one lands
 * (src/ui/pages/film-live.ts).
 */
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { Arriving, OnItsWay } from "../../home-arriving.ts";
import { forHowLong, WORK } from "./at-work.ts";

export const TRY_AGAIN = "Try them again";

const dot = (colour: string, moving: boolean) => `<span aria-hidden="true"${moving ? ` class="way-dot"` : ""} style="flex:none;display:inline-block;width:7px;height:7px;border-radius:50%;background:${colour}"></span>`;

export function arrivingStrip(projectId: string, a: Arriving | null, now: number): string {
  if (!a) return `<div data-arriving hidden></div>`;
  const short = (t: string) => (t.length > 90 ? `${t.slice(0, 88).replace(/\s+\S*$/, "")}…` : t);
  const doing = a.now
    ? `${a.now.sending ? "Coming in now" : "Downloading now"}: ${short(a.now.what)}${a.now.from ? `, from ${a.now.from}` : ""}`
    : a.stalled ?? (a.first ? `Your computer is getting ${a.first} clip${a.first === 1 ? "" : "s"} for something else first.` : a.waiting ? "Your computer asks for the next one within a minute." : "");
  return `<div data-arriving role="status" style="margin-top:16px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface}">
    <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
      ${dot(a.waiting && !a.stalled ? WORK : a.stalled ? C.ink45 : ACCENT.red, Boolean(a.waiting && !a.stalled))}
      <span data-content style="flex:1 1 200px;font-size:${SIZE.body};font-weight:600">${a.waiting ? `Getting your clips: ${a.in} of ${a.of} are in` : `${a.in} of ${a.of} clips are in`}</span>
      ${a.left ? `<span data-content style="flex:none;font-size:${SIZE.meta};color:${C.ink45}">${esc(a.left)}</span>` : ""}
    </div>
    <div style="margin-top:10px;height:4px;border-radius:2px;background:${C.pill};overflow:hidden"><span style="display:block;height:100%;width:${Math.round((a.in / Math.max(1, a.of)) * 100)}%;background:${WORK}"></span></div>
    ${doing ? `<div data-content style="margin-top:10px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${esc(doing)}${a.now ? ` <span data-since="${a.now.since}" style="color:${C.ink45}">(${forHowLong(a.now.since, now)})</span>` : ""}</div>` : ""}
    ${
      a.failed
        ? `<div style="margin-top:10px;display:flex;gap:8px 14px;align-items:center;flex-wrap:wrap;font-size:${SIZE.secondary};color:${C.ink70}"><span data-content>${a.failed === 1 ? "1 clip didn’t come." : `${a.failed} clips didn’t come.`}</span>
        ${a.firstFailed ? `<a data-content href="/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(a.firstFailed)}" style="color:${C.ink};text-decoration:underline">${a.failed === 1 ? "See why" : "See why the first didn’t"}</a>` : ""}
        <form method="post" action="/p/${esc(projectId)}/film/clips/again" style="margin:0"><button type="submit" style="font-family:${FONT.ui};font-size:${SIZE.secondary};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer">${TRY_AGAIN}</button></form></div>`
        : ""
    }
  </div>`;
}

/** One card's own line: where its clip is. */
export const wayLine = (w: OnItsWay): string =>
  `<div data-content style="margin-top:7px;display:flex;gap:7px;align-items:baseline;font-size:${SIZE.meta};line-height:1.45;color:${w.state === "failed" ? ACCENT.red : w.state === "now" ? C.ink : C.ink45}">${dot(w.state === "failed" ? ACCENT.red : w.state === "now" ? WORK : C.ink32, w.state === "now")}<span>${esc(w.says)}</span></div>`;

/** A scene's row: how many of its clips are still coming. */
export const wayCount = (n: number): string => (n ? `${n} clip${n === 1 ? "" : "s"} on the way` : "");
