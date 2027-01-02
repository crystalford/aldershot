/**
 * HOW YOU READ IT (src/film-delivery.ts, decision 261): the lines that stand
 * out from the rest of his own readings, each to be played, with what stands
 * out in words; and where a line has been read more than once, the later
 * against the earlier. Nothing here has to be done.
 */
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const DELIVERY = {
  head: "How you read it", says: "Each line you recorded, against how you usually read in this video. These are the ones that stand out. That can be right for the line, so nothing here has to be done.",
  few: "There aren’t enough lines recorded yet to know how you usually read. It takes six.", none: "None of your lines stands out from the rest.", going: "Still listening to some of them. This fills in by itself.",
  again: "Record it again", play: "Play it", takes: "Lines you’ve read more than once", takesSays: "The newest is the one in the video.", take: "Take", back: "Back to Style",
} as const;

export interface Told { at: string; n: number; line: string; where: string; src: string; from: number; to: number | null; notes: string[]; /** Its readings, where there is more than one: each later one against the one before. */ takes: Array<{ n: number; src: string; from: number; to: number | null; says: string }> }
export interface DeliveryData { projectId: string; told: Told[]; enough: boolean; left: number }

const say = `font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`, h2 = "margin:36px 0 0;font-size:20px;font-weight:600;letter-spacing:-0.015em";
const press = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 13px;border-radius:${RADIUS.button};border:none;cursor:pointer;text-decoration:none;display:inline-block;background:${C.pill};color:${C.ink}`;
const hear = (x: { src: string; from: number; to: number | null }, says: string): string => `<button type="button" data-hear="${esc(x.src)}" data-from="${x.from.toFixed(2)}"${x.to === null ? "" : ` data-till="${x.to.toFixed(2)}"`} style="${press}">${says}</button>`;

export function renderDelivery(d: DeliveryData): string {
  const P = `/p/${esc(d.projectId)}`, out = d.told.filter((t) => t.notes.length), more = d.told.filter((t) => t.takes.length > 1);
  const row = (t: Told, inner: string, does: string): string => `<article style="padding:16px;border-radius:${RADIUS.card};background:${C.surface};min-width:0"><p data-content style="margin:0;font-size:15px;line-height:1.55;overflow-wrap:anywhere">${esc(t.line)}</p><p data-content style="margin:4px 0 0;font-size:${SIZE.secondary};color:${C.ink45}">Shot ${t.n}, ${esc(t.where)}</p>${inner}<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">${does}</div></article>`;
  const list = (rows: string[]): string => `<div style="display:grid;gap:10px;margin-top:16px;max-width:760px">${rows.join("")}</div>`;
  return `<div id="delivery"><a href="${P}/film?lens=rules" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ ${DELIVERY.back}</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${DELIVERY.head}</h1><p style="margin:10px 0 0;max-width:640px;${say}">${DELIVERY.says}</p>
    ${d.left ? `<p role="status" style="margin:14px 0 0;${say}">${DELIVERY.going}</p>` : ""}
    ${!d.enough ? (d.left ? "" : `<p style="margin:18px 0 0;${say}">${DELIVERY.few}</p>`) : out.length ? list(out.map((t) => row(t, `<ul style="margin:12px 0 0;padding:0;list-style:none;display:grid;gap:4px;font-size:${SIZE.body};line-height:1.55">${t.notes.map((n) => `<li data-content>${esc(n)}</li>`).join("")}</ul>`, `${hear(t, DELIVERY.play)}<a href="${P}/film/booth?line=${encodeURIComponent(t.at)}" style="${press}">${DELIVERY.again}</a>`))) : d.left ? "" : `<p style="margin:18px 0 0;${say}">${DELIVERY.none}</p>`}
    ${more.length ? `<h2 style="${h2}">${DELIVERY.takes}</h2><p style="margin:6px 0 0;${say}">${DELIVERY.takesSays}</p>${list(more.map((t) => row(t, `<ul style="margin:12px 0 0;padding:0;list-style:none;display:grid;gap:8px;font-size:${SIZE.body}">${t.takes.map((x) => `<li style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">${hear(x, `<span data-content>${DELIVERY.take} ${x.n}</span>`)}${x.says ? `<span data-content>${esc(x.says)}</span>` : ""}</li>`).join("")}</ul>`, "")))}` : ""}
  </div>
<script type="module">
/* One at a time, from his first word to his last. */
let a = null, on = null;
document.getElementById("delivery").addEventListener("click", (e) => {
  const b = e.target.closest("[data-hear]");
  if (!b) return;
  const same = on === b;
  if (a) { a.pause(); a = null; on = null; }
  if (same) return;
  a = new Audio(b.dataset.hear); on = b; a.currentTime = Number(b.dataset.from);
  const till = b.dataset.till === undefined ? Infinity : Number(b.dataset.till), me = a;
  a.addEventListener("timeupdate", () => { if (me.currentTime >= till) { me.pause(); if (on === b) { a = null; on = null; } } });
  a.play().catch(() => {});
});
</script>`;
}
