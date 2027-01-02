/**
 * WHAT WAS DRAWN FROM SCRATCH, for the person (src/film-pieces.ts, decision
 * 274): each by the name it was given, what it is on, how it is going, and the
 * one press that takes it off and brings back what was there.
 */
import { allOf, FOR_SAYS, onceEach, type Pieces } from "../../film-pieces.ts";
import type { BlockRef } from "../../film-needs.ts";
import type { PlayShot } from "../../film-player.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const DRAWN = {
  title: "Made for this video",
  says: "Titles, graphics and looks written from scratch by your Claude, where you connected it. Ask it for anything: what you want it to feel like is enough.",
  onShot: "Made for this shot",
  off: "Take it off",
  ready: "It’s in.", soon: "Being drawn. Until then the shot is as it was.", none: "Nothing in the video uses it now.", wrong: "It couldn’t be drawn. Tell your Claude, and it can read what went wrong.",
} as const;
export interface DrawnRow { id: string; name: string; on: string; is: "ready" | "soon" | "none" | "wrong" }

/** The ones in the film, newest first; or those on one shot. A look is in as soon as anything uses it. */
export function drawnRows(pieces: Pieces | undefined, shots: readonly PlayShot[], ref?: BlockRef): DrawnRow[] {
  const at = ref ? shots.find((s) => s.section === ref.section && s.shot === ref.i + 1) : undefined, all = shots.flatMap((s) => s.pieces ?? []);
  const list = pieces?.list ?? [];
  return onceEach(ref ? list.filter((p) => at?.pieces?.some((x) => x.id === p.id)) : list).filter((p) => !ref || at?.pieces?.some((x) => x.id === p.id)).map((p): DrawnRow => {
    const on = p.for === "look" ? all : (at ? at.pieces! : all).filter((x) => allOf(list, p).some((q) => q.id === x.id)), where = p.ref ? shots.find((s) => s.section === p.ref!.section && s.shot === p.ref!.i + 1) : undefined;
    return { id: p.id, name: p.name, on: !where ? FOR_SAYS[p.for] : allOf(list, p).length > 1 ? `On ${allOf(list, p).length} shots` : `${FOR_SAYS[p.for]}: ${p.for === "cut" ? "into " : ""}${where.sceneTitle}, shot ${where.shot}`, is: !on.length ? "none" : on.every((x) => x.src) ? "ready" : on.some((x) => !x.src && pieces!.failed.has(x.mark)) ? "wrong" : "soon" };
  }).reverse();
}

export function drawnCard(projectId: string, rows: readonly DrawnRow[], /** The shot it is opened on, to come back to; none for the whole film. */ at?: string): string {
  if (at && !rows.length) return "";
  return `<section id="drawn" style="margin:0 0 14px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface};scroll-margin-top:calc(96px + var(--way-back,0px))">
  <div style="font-size:${SIZE.body};font-weight:600;color:${C.ink}">${at ? DRAWN.onShot : DRAWN.title}</div>
  ${at ? "" : `<div style="margin-top:4px;font-size:${SIZE.meta};line-height:1.55;color:${C.ink45}">${DRAWN.says}</div>`}
  ${rows.map((r) => `<div style="margin-top:12px;display:flex;gap:10px 14px;flex-wrap:wrap;align-items:center"><div style="flex:1 1 220px;min-width:0"><div data-content style="font-size:${SIZE.secondary};color:${C.ink};overflow-wrap:anywhere">${esc(r.name)}</div><div style="margin-top:2px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${at ? "" : `<span data-content>${esc(r.on)}</span>. `}<span>${DRAWN[r.is]}</span></div></div><form method="post" action="/p/${esc(projectId)}/film/drawn" style="margin:0"><input type="hidden" name="id" value="${esc(r.id)}">${at ? `<input type="hidden" name="at" value="${esc(at)}">` : ""}<button type="submit" style="font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:9px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.pill};color:${C.ink}">${DRAWN.off}</button></form></div>`).join("")}
</section>`;
}
