/**
 * MAKE A SHORTER ONE (src/film-shorter.ts, decision 229): the lengths, then
 * every line with a tick, what was left out saying why, and how long it would
 * be as the ticks change. Not in the canvas. One choice first (how long), and
 * the rest is already done for somebody who wants it decided.
 */
import type { Length, Thought } from "../../film-shorter.ts";
import { fmt } from "../../rules.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const SHORTER_HEAD = "Make a shorter one", SHORTER_TO = "Make a shorter one", SHORTER_LINK_HEAD = "A shorter one", SHORTER_LINK_SAYS = "The same video with fewer lines. Pick a length and it chooses what stays.",
  SHORTER_SAYS = "Pick a length. It keeps the start, the end and the lines closest to what the video is about. Tick or untick any line, then make it.",
  SHORTER_HOW = "It is made as a new video, with your recordings and clips still on their lines. This one isn’t changed.",
  SHORTER_GO = "Make this one", SHORTER_BRIEF = "This video is too short to make a shorter one of.", SHORTER_NONE = "Keep at least one line.", SHORTER_ALL = "That is every line, so it would be the same video. Leave something out first.", SHORTER_BAD = "It couldn’t be made with those lines left out. Nothing was changed.", SHORTER_QUIET = "Nothing said here", SHORTER_CLIP = "In the clip";
export const SHORTER_WHY = { none: SHORTER_NONE, all: SHORTER_ALL, bad: SHORTER_BAD } as const;

export interface ShorterData { projectId: string; total: number; lengths: Length[]; on: string; all: Thought[]; keep: boolean[]; why: string[]; problem?: keyof typeof SHORTER_WHY }
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`, small = `font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}`;
const press = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;cursor:pointer;text-decoration:none;display:inline-block`;

export function renderShorter(d: ShorterData): string {
  const has = d.all.reduce((n, t, i) => n + (d.keep[i] ? t.secs : 0), 0);
  let head = "";
  const rows = d.all.map((t, i) => {
    const under = t.head && t.head !== head ? `<h2 data-content style="margin:24px 0 8px;font-size:${SIZE.body};font-weight:600">${esc(t.head.replace(/^#+\s*/, ""))}</h2>` : "";
    head = t.head;
    return `${under}<label data-thought style="display:flex;gap:14px;align-items:flex-start;padding:12px 16px;margin-bottom:6px;border-radius:${RADIUS.card};background:${C.surface};cursor:pointer"><input type="checkbox" name="keep" value="${esc(t.at[0])}" data-secs="${t.secs}"${d.keep[i] ? " checked" : ""} style="flex:none;width:18px;height:18px;margin:2px 0 0;accent-color:${C.ink}"><span data-words style="flex:1;min-width:0">${t.said.length ? t.said.map((s) => `<span data-content style="display:block;font-size:${SIZE.body};line-height:1.55;overflow-wrap:anywhere">${s.theirs ? `<span style="${small}">${SHORTER_CLIP}: </span>` : ""}${esc(s.text)}</span>`).join("") : `<span style="${say}">${SHORTER_QUIET}</span>`}${d.why[i] ? `<span data-why data-content style="display:block;margin-top:3px;${small}">${esc(d.why[i])}</span>` : ""}</span><span data-content style="flex:none;${small};font-variant-numeric:tabular-nums">${fmt(t.secs)}</span></label>`;
  }).join("");
  return `<div id="shorter"><style>#shorter [data-thought]:has(input:not(:checked)) [data-words]>span:not([data-why]){opacity:.5}#shorter [data-thought]:has(input:checked) [data-why]{display:none!important}</style>
    <a href="/p/${esc(d.projectId)}/film/export" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the export</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${SHORTER_HEAD}</h1>
    ${d.lengths.length ? `<p style="margin:10px 0 0;max-width:640px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${SHORTER_SAYS} ${SHORTER_HOW}</p>
    ${d.problem ? `<div role="alert" style="margin-top:14px;font-size:${SIZE.body}">${SHORTER_WHY[d.problem]}</div>` : ""}
    <div style="margin-top:18px;display:flex;gap:8px;flex-wrap:wrap">${d.lengths.map((l) => `<a data-content href="/p/${esc(d.projectId)}/film/shorter?to=${l.id}"${l.id === d.on ? ' aria-current="true"' : ""} style="${press};background:${l.id === d.on ? C.ink : C.pill};color:${l.id === d.on ? C.canvas : C.ink}">${esc(l.name)}</a>`).join("")}</div>
    <form method="post" action="/p/${esc(d.projectId)}/film/shorter" style="margin:0"><input type="hidden" name="to" value="${esc(d.on)}">
      <div style="position:sticky;top:calc(52px + var(--way-back,0px));z-index:2;margin:14px 0 0;padding:12px 0;display:flex;gap:14px;align-items:center;flex-wrap:wrap;background:${C.canvas}"><span data-content data-long style="flex:1;min-width:0;font-size:${SIZE.body};font-weight:600">${fmt(has)} of ${fmt(d.total)}</span><button type="submit" style="${press};background:${C.ink};color:${C.canvas}">${SHORTER_GO}</button></div>
      ${rows}</form>` : `<p style="margin:10px 0 0;font-size:${SIZE.body};color:${C.ink70}">${SHORTER_BRIEF}</p>`}
  </div>
<script type="module">
const box = document.getElementById("shorter"), long = box.querySelector("[data-long]"), of = ${JSON.stringify(fmt(d.total))};
const say = (n) => Math.floor(Math.round(n) / 60) + ":" + String(Math.round(n) % 60).padStart(2, "0");
box.addEventListener("change", () => { let n = 0; for (const x of box.querySelectorAll("input[name=keep]:checked")) n += Number(x.dataset.secs); long.textContent = say(n) + " of " + of; });
</script>`;
}
