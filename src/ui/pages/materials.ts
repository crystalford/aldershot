/**
 * /house, DRAWN (src/materials.ts, decision 82): the owner's own page. The
 * logo large, on dark and on light, with its files; how Aldershot explains
 * itself; the canvas, screen by screen; what is written down; and what it
 * can draw, read from the code that draws it so the list can't go stale.
 *
 * Flat cards, colour only on the mark (the owner, 25 Dec 2026: "the ones
 * with the left side corner accents that is not our design aesthetic").
 */
import { C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { DESIGNS } from "../../sketch.ts";
import { LOOKS, LOOK_NAME } from "../../picture-look.ts";
import { HOUSE_DOCS, KIT, KIT_ZIP, type CanvasScreen, type HouseDoc } from "../../materials.ts";

export const HOUSE = {
  head: "Our own materials",
  says: "The logo, how Aldershot explains itself, the design it was built from, and what we wrote down. Only you can open this page.",
  logo: "The logo",
  onDark: "For a dark ground",
  onLight: "For a light ground",
  sheet: "The print sheet",
  sheetSays: "Every lockup and mark, for capturing at high resolution.",
  kit: "For your channels and posts",
  kitSays: "Press a picture to open it at full size. The pictures in them are from public domain films, so they are free to use anywhere.",
  kitAll: "Download all of it",
  explains: "How it explains itself",
  canvas: "The design canvas",
  canvasSays: "The prototype the app was built from. Each screen opens as it was drawn.",
  written: "Written down",
  makes: "What it can draw",
  makesSays: "Every design a drawing can be, and every look a generated picture can have. This list is read from the code that draws them.",
  designs: "Drawing designs",
  looks: "Looks for a generated picture",
  back: "Our own materials",
} as const;

const PUBLIC: ReadonlyArray<[string, string, string]> = [
  ["/manual", "The Manual", "How Aldershot works, as a person reads it."],
  ["/landing", "The landing page", "The story told to a stranger."],
];
/* NOT HERE: /signin. It sends anyone signed in to their projects, and the only person who can open this page is signed in: on the live page the row went nowhere (found 25 Dec 2026, the day it shipped). The canvas has the screen as it was drawn. */

const h2 = (text: string, says = ""): string => `<h2 style="margin:44px 0 ${says ? "4px" : "12px"};font-size:${SIZE.body};font-weight:600">${text}</h2>${says ? `<div style="margin:0 0 12px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${says}</div>` : ""}`;
const card = `border-radius:${RADIUS.card};background:${C.surface};box-shadow:inset 0 0 0 1px ${C.hairline}`;
const row = (href: string, name: string, says: string, data = false): string =>
  `<a href="${esc(href)}" style="display:block;padding:12px 16px;${card};color:${C.ink};text-decoration:none"><span${data ? " data-content" : ""} style="display:block;font-size:${SIZE.body};font-weight:600">${data ? esc(name) : name}</span>${says ? `<span${data ? " data-content" : ""} style="display:block;margin-top:2px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${data ? esc(says) : says}</span>` : ""}</a>`;
const grid = (cells: string[], min = 240): string => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(${min}px,100%),1fr));gap:8px">${cells.join("")}</div>`;
const file = (href: string, label: string): string => `<a href="${href}" download style="display:inline-block;padding:6px 12px;border-radius:8px;background:${C.raised};box-shadow:inset 0 0 0 1px ${C.hairline};font-size:${SIZE.secondary};color:${C.ink};text-decoration:none">${label}</a>`;

function logo(name: string, ground: string, label: string): string {
  return `<div style="${card};overflow:hidden">
    <div style="display:flex;align-items:center;justify-content:center;padding:clamp(28px,7vw,64px) 20px;background:${ground}"><img src="/house/logo/${name}.svg" alt="aldershot" style="display:block;width:min(100%,560px);height:auto"></div>
    <div style="display:flex;gap:8px 12px;align-items:center;flex-wrap:wrap;padding:12px 16px"><span style="margin-right:auto;font-size:${SIZE.secondary};color:${C.ink70}">${label}</span>${file(`/house/logo/${name}.svg`, "SVG")}${file(`/house/logo/${name}.png`, "PNG")}</div>
  </div>`;
}

export function renderHouse(d: { screens: CanvasScreen[] }): string {
  const designs = Object.values(DESIGNS);
  return `<div style="max-width:1080px">
    <h1 style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${HOUSE.head}</h1>
    <div style="margin:8px 0 0;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${HOUSE.says}</div>

    ${h2(HOUSE.logo)}
    ${grid([logo("aldershot-for-dark", "#101013", HOUSE.onDark), logo("aldershot-for-light", C.ink, HOUSE.onLight)], 320)}
    <div style="margin-top:8px">${row("/house/sheet/Logo%20Print%20Sheet.dc.html", HOUSE.sheet, HOUSE.sheetSays)}</div>

    ${h2(HOUSE.kit, HOUSE.kitSays)}
    ${file(`/house/kit/${KIT_ZIP}`, HOUSE.kitAll)}
    <div id="house-kit">${KIT.map((g) => `<div data-content style="margin:20px 0 8px;font-size:${SIZE.secondary};color:${C.ink70}">${g.head}</div>${grid(g.files.map(([f, name]) => `<a href="/house/kit/${f}" target="_blank" rel="noopener" style="display:block;${card};overflow:hidden;color:${C.ink};text-decoration:none"><img src="/house/kit/${f}" alt="" loading="lazy" style="display:block;width:100%;height:150px;object-fit:contain;background:${C.raised}"><span data-content style="display:block;padding:8px 12px;font-size:${SIZE.secondary}">${name}</span></a>`), 200)}`).join("")}</div>

    ${h2(HOUSE.explains)}
    ${grid(PUBLIC.map(([href, name, says]) => row(href, name, says)))}

    ${d.screens.length ? `${h2(HOUSE.canvas, HOUSE.canvasSays)}
    <div id="house-canvas">${grid(d.screens.map((s) => row(`/house/canvas/${encodeURIComponent(s.file)}`, s.name, s.what, true)))}</div>` : ""}

    ${h2(HOUSE.written)}
    ${grid((Object.keys(HOUSE_DOCS) as HouseDoc[]).map((id) => row(`/house/read/${id}`, HOUSE_DOCS[id].name, HOUSE_DOCS[id].line)))}

    ${h2(HOUSE.makes, HOUSE.makesSays)}
    <div style="${card};padding:14px 16px">
      <div style="font-size:${SIZE.secondary};color:${C.ink45}"><span>${HOUSE.designs}</span> <span data-content>${designs.length}</span></div>
      <div id="house-designs" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:10px 24px;margin-top:10px">${designs.map((x) => `<div><span data-content style="font-size:${SIZE.body};font-weight:600">${esc(x.name)}</span><span data-content style="display:block;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${esc(x.line)}</span></div>`).join("")}</div>
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid ${C.hairline};font-size:${SIZE.secondary};color:${C.ink45}"><span>${HOUSE.looks}</span> <span data-content>${LOOKS.length}</span></div>
      <div data-content style="margin-top:6px;font-size:${SIZE.body}">${LOOKS.map((l) => esc(LOOK_NAME[l])).join(", ")}</div>
    </div>
  </div>`;
}

/** Every run of a document's words is the document's and none of it is the app's copy: each is marked as text the data wrote, which only an opening tag can say (scripts/check-fidelity.cjs, checkStrings). */
const marked = (html: string): string => html.replace(/>([^<>]+)(?=<)/g, (m, t: string) => (t.trim() ? `><span data-content>${t}</span>` : m));

/** A document of the house, read: its own words set as a page, with the way back. `html` is src/materials.ts's `mdHtml` of it, escaped there. */
export function renderHouseDoc(d: { doc: HouseDoc; html: string }): string {
  return `<div class="house-doc" style="max-width:860px">
    <a href="/house" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ ${HOUSE.back}</a>
    <style>
      .house-doc article{margin-top:14px;font-size:15px;line-height:1.65;color:${C.ink};overflow-wrap:anywhere}
      .house-doc h1{margin:0 0 12px;font-size:26px;line-height:1.25;font-weight:600;letter-spacing:-0.02em}
      .house-doc h2{margin:36px 0 10px;font-size:18px;font-weight:600}
      .house-doc h3,.house-doc h4{margin:26px 0 8px;font-size:15px;font-weight:600}
      .house-doc p,.house-doc li{color:${C.ink70}}
      .house-doc p{margin:0 0 12px}
      .house-doc ol,.house-doc ul{margin:0 0 12px;padding-left:2.2em}
      .house-doc li{margin-bottom:10px}
      .house-doc strong{color:${C.ink};font-weight:600}
      .house-doc code{padding:1px 5px;border-radius:4px;background:${C.raised};font-size:0.88em}
      .house-doc pre{margin:0 0 12px;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface};overflow-x:auto}
      .house-doc pre code{padding:0;background:none}
      .house-doc blockquote{margin:0 0 12px;padding:10px 14px;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink70}}
      .house-doc hr{margin:28px 0;border:0;border-top:1px solid ${C.hairline}}
      .house-doc article a{color:${C.ink};text-decoration:underline}
    </style>
    <article>${marked(d.html)}</article>
  </div>`;
}
