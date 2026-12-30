/**
 * One piece of material, drawn (src/material.ts): its picture, its name, and
 * the row it is offered in. Shared by the Material page and a shot's own page,
 * so a piece looks the same wherever it is offered.
 */
import { C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { FetchJob } from "../../home-fetch.ts";
import { youtubeId } from "../../find-embed.ts";
import { drawingSvg, stillAt } from "../../sketch.ts";
import { clockSays, fileOf, graphicOf, type Piece, type PieceKind } from "../../material.ts";

export const KIND_SAYS: Record<PieceKind, string> = { quote: "Quote", clip: "Clip", link: "Link", photo: "Photo", figures: "Figures", note: "Note", question: "Question" };

export const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};
/** What a piece looks like, or null for one that is only words. */
export function face(p: Piece, j: FetchJob | undefined): string | null {
  const g = graphicOf(p);
  if (g && "drawing" in g) return drawingSvg(g.drawing, stillAt(8), 8);
  if (p.kind === "photo" && p.r2_key) return `<img src="/media/${esc(p.r2_key)}" alt="" loading="lazy" decoding="async">`;
  if (p.kind !== "clip") return null;
  const file = fileOf(p, j);
  if (file) return `<video data-thumb="/media/${esc(file.key)}#t=${Math.max(0, (p.from_s ?? 0) - file.startsAt + 0.5).toFixed(1)}" preload="none" muted playsinline tabindex="-1"></video>`;
  const yt = p.url ? youtubeId(p.url) : null;
  return yt ? `<img src="https://i.ytimg.com/vi/${yt}/hqdefault.jpg" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.parentElement.remove()">` : null;
}

/** A piece's name on its card: its own words where it has them, and its page's name where it is a link. */
export const headOf = (p: Piece): string => (p.kind === "clip" || p.kind === "link" ? p.title || p.note || (p.url ? hostOf(p.url) : "A clip") : p.kind === "photo" ? p.note || "A photo" : p.kind === "figures" ? p.who || p.words.split("\n")[0] : p.words);


/** A piece offered for a line: what it looks like, what it is, and the press that puts it there. `extra` is what the form carries besides the piece and the line. */
export function offerRow(o: { projectId: string; at: string; p: Piece; job: FetchJob | undefined; from?: "shot"; swap?: boolean }): string {
  const { p } = o, pic = face(p, o.job), part = p.kind === "clip" && p.from_s !== null ? ` ${clockSays(p.from_s)}${p.to_s !== null ? ` to ${clockSays(p.to_s)}` : ""}` : "";
  return `<form class="mat-offer" method="post" action="/p/${esc(o.projectId)}/material"${o.swap ? " data-swap" : ""} style="margin:0"><input type="hidden" name="do" value="use"><input type="hidden" name="piece" value="${esc(p.id)}"><input type="hidden" name="at" value="${esc(o.at)}">${o.from ? `<input type="hidden" name="from" value="${o.from}">` : ""}
    <span class="mat-mini" aria-hidden="true">${pic ?? ""}</span>
    <span style="flex:1;min-width:0"><span data-content class="mat-offer-name">${esc(headOf(p))}</span><span style="display:block;font-size:${SIZE.meta};color:${C.ink45}">${KIND_SAYS[p.kind]}<span data-content>${part}</span></span></span>
    <button type="submit" aria-label="${esc(`Use “${headOf(p).slice(0, 80)}” here`)}" style="flex:none;font-family:inherit;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};cursor:pointer">Use</button></form>`;
}
