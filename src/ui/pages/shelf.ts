/**
 * THE SHELF ON A PAGE (src/shelf.ts, decision 118): what a person keeps, in
 * Footage; keeping what is on a shot, and using something kept, on the shot's
 * own page.
 */
import type { Kept } from "../../shelf.ts";
import { C, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";

export const SHELF_HEAD = "On your shelf";
export const SHELF_WHAT = "Clips and moves you kept. Use one in any video by writing its name, or from a shot’s page.";
export const SHELF_NAME = "Its name", SHELF_RENAME = "Rename", SHELF_OFF = "Take it off", SHELF_COPY = "Copy";
export const KEEP_IT = "Keep it", KEEP_SAID = "Keep this on your shelf, with everything done to it, to use in any video. Give it a name.";
export const KEPT_SAID = "Kept. It’s on your shelf in Footage.";
export const USE_HEAD = "Use something from your shelf", USE_IT = "Use it here";

const box = `min-width:0;font-family:inherit;font-size:13px;padding:7px 10px;border-radius:7px;border:1px solid ${C.hairline};background:transparent;color:${C.ink}`;
const press = `font-family:inherit;font-size:12.5px;font-weight:600;padding:7px 12px;border-radius:7px;border:none;background:rgba(236,236,241,0.09);color:${C.ink};cursor:pointer;white-space:nowrap`;
/** What is on a kept thing's first frame. */
const picture = (k: Kept): string => {
  const f = k.files[0], cut = (f?.wordCut as { in?: number | null } | null)?.in, at = f ? (typeof cut === "number" ? cut : f.startMs / 1000) : 0;
  return `<span style="display:block;position:relative;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#0B0B0E">${f ? `<video data-thumb="/media/${esc(f.key)}#t=${(at + 0.2).toFixed(1)}" muted playsinline preload="none" style="display:block;width:100%;height:100%;object-fit:cover"></video>` : ""}${k.files.length > 1 ? `<span data-content style="position:absolute;right:7px;bottom:7px;font-size:11px;font-weight:600;padding:2px 7px;border-radius:5px;background:rgba(10,10,12,0.72);color:${C.ink}">${k.files.length} clips</span>` : ""}</span>`;
};

/** Everything kept, as Footage shows it. */
export function shelfCards(shelf: readonly Kept[], problem = ""): string {
  if (!shelf.length) return "";
  return `<section id="shelf" data-kind="shelf" style="margin-top:38px;scroll-margin-top:80px"><h2 style="margin:0;font-size:${SIZE.body};font-weight:600">${SHELF_HEAD}</h2><div style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink45}">${SHELF_WHAT}</div>${problem ? `<div data-content role="alert" style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink}">${esc(problem)}</div>` : ""}
  <div style="margin-top:14px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:22px 16px">${shelf
    .map(
      (k) => `<div class="shelf-one" style="min-width:0">${picture(k)}
      <form method="post" action="/kept/${esc(k.id)}/name" style="margin:9px 0 0;display:flex;gap:6px"><input data-content name="name" value="${esc(k.name)}" aria-label="${SHELF_NAME}" maxlength="60" autocomplete="off" style="${box};flex:1 1 60px"><button type="submit" style="${press}">${SHELF_RENAME}</button></form>
      <div data-content style="margin-top:7px;font-size:${SIZE.meta};line-height:1.45;color:${C.ink45};overflow-wrap:anywhere">${esc(k.what)}</div>
      <div style="margin-top:8px;display:flex;gap:6px;align-items:center;flex-wrap:wrap"><code data-content style="flex:1 1 90px;min-width:0;font-size:11.5px;overflow-wrap:anywhere;color:${C.ink70}">[kept: ${esc(k.name)}]</code><button type="button" data-copy-kept="[kept: ${esc(k.name)}]" style="${press}">${SHELF_COPY}</button><form method="post" action="/kept/${esc(k.id)}/off" style="margin:0"><button type="submit" style="${press}">${SHELF_OFF}</button></form></div>
    </div>`,
    )
    .join("")}</div>
  <script type="module">document.querySelectorAll("[data-copy-kept]").forEach((b) => b.addEventListener("click", async () => { const was = b.textContent; try { await navigator.clipboard.writeText(b.dataset.copyKept); b.textContent = "Copied"; } catch { b.textContent = "Select it"; } setTimeout(() => { b.textContent = was; }, 1500); }));</script></section>`;
}

/** On a shot with a clip: keep it. */
export const keepForm = (projectId: string, at: string, name: string, says: { kept?: boolean; problem?: string }): string => `<div id="keep" style="margin-top:14px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${KEEP_SAID}</div>
    <form method="post" action="/p/${esc(projectId)}/film/shot/keep" style="margin:7px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><input type="hidden" name="at" value="${esc(at)}"><input data-content name="name" value="${esc(name)}" aria-label="${SHELF_NAME}" placeholder="${SHELF_NAME}" maxlength="60" autocomplete="off" style="${box};flex:0 1 230px"><button type="submit" style="${press}">${KEEP_IT}</button>${says.kept ? `<span role="status" style="font-size:${SIZE.meta};color:${C.ink70}">${KEPT_SAID}</span>` : says.problem ? `<span data-content role="alert" style="font-size:${SIZE.meta};color:${C.ink}">${esc(says.problem)}</span>` : ""}</form>
  </div>`;

/** On any shot something real can be on: use something kept. */
export function useKept(projectId: string, at: string, shelf: readonly Kept[]): string {
  if (!shelf.length) return "";
  return `<div id="way-shelf" style="margin-top:22px;padding-top:18px;border-top:1px solid ${C.hairline};scroll-margin-top:calc(96px + var(--way-back,0px))"><div style="font-size:13px;font-weight:600">${USE_HEAD}</div>
    <div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(150px,100%),1fr));gap:14px 12px">${shelf
      .slice(0, 12)
      .map((k) => `<form method="post" action="/p/${esc(projectId)}/film/shot/kept" style="margin:0;min-width:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="id" value="${esc(k.id)}">${picture(k)}<div data-content style="margin-top:7px;font-size:${SIZE.secondary};line-height:1.35;overflow-wrap:anywhere">${esc(k.name)}</div><button type="submit" style="${press};margin-top:7px">${USE_IT}</button></form>`)
      .join("")}</div></div>`;
}
