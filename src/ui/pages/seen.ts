/**
 * FIND IT BY WHAT'S SEEN (src/seen.ts, decision 262): the moments that look
 * like what was asked for, each playing from there when it is pressed. What
 * isn't close is under its own heading, and nothing looking like it is said.
 */
import type { Placed, Word } from "../../seen.ts";
import { clock } from "../../footage-parts.ts";
import { esc } from "../shell.ts";
import { C, SIZE } from "../tokens.ts";
import { pageHeading } from "./empty.ts";

export const SEEN = {
  head: "Find it by what’s seen", says: "Say what’s in the picture, like somebody laughing or holding up a card. It looks at the clips and photos in your projects and at your own videos.", box: "What you’re looking for", go: "Look",
  none: "Nothing looks like that.", noneYet: "Nothing looks like that in what’s been looked at so far.", failed: "That couldn’t be looked for just now. Try again in a minute.", empty: "There’s nothing here to look at yet. It needs clips in a project, or a video of yours.",
  links: "A video you’ve only kept the link of isn’t here to be looked at.", play: "Play from here", open: "Open the video", first: "Your footage has to be looked at once before it can be searched this way. It happens by itself from your first search, and it costs nothing.",
} as const;
export const WORD_SAYS: Record<Word, string> = { strong: "Strong", worth: "Worth a look", long: "Long shot" };
const LONG_HEAD = "Long shots";

export interface SeenView { q: string; finds: Placed[]; done: number; of: number; going: boolean; problem?: boolean }
export function renderSeen(d: SeenView): string {
  const say = `font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`, near = d.finds.filter((f) => f.word !== "long"), far = d.finds.filter((f) => f.word === "long");
  const card = (f: Placed): string => { const src = `/media/${esc(f.key)}`, u = f.used[0]; return `<article class="sn-c"><div class="sn-p">${f.still ? `<img src="${src}" alt="" loading="lazy" decoding="async">` : `<video data-still="${src}#t=${f.atS.toFixed(1)}" data-at="${f.atS.toFixed(1)}" muted playsinline preload="none"></video><button type="button" aria-label="${SEEN.play}" title="${SEEN.play}"></button><span data-content>${clock(f.wholeS ?? f.atS)}</span>`}</div>
    <p class="sn-w">${WORD_SAYS[f.word]}</p><p class="sn-t" data-content>${esc(f.title)}</p>${u ? `<p class="sn-u"><a data-content href="/p/${esc(u.projectId)}/film/shot?at=${encodeURIComponent(u.at)}">${esc(u.film)}</a></p>` : ""}<p class="sn-u"><a href="${esc(f.href)}">${SEEN.open}</a></p></article>`; };
  const grid = (xs: Placed[]): string => `<div class="sn-g">${xs.map(card).join("")}</div>`, left = d.of - d.done;
  return `<a href="/footage" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>Footage</span></a><div style="height:12px"></div>${pageHeading(SEEN.head, SEEN.says)}
  <div class="sn-f"><form action="/footage/seen"><input type="search" name="q" value="${esc(d.q)}" data-content placeholder="${SEEN.box}" aria-label="${SEEN.box}" autocomplete="off" maxlength="120"${d.q ? "" : " autofocus"}><button>${SEEN.go}</button></form></div>
  ${!d.of ? `<p style="margin:18px 0 0;${say}">${SEEN.empty}</p>` : left > 0 ? `<p role="status" style="margin:16px 0 0;${say}">${d.going || d.q ? `<span data-content>Looked at ${d.done} of ${d.of} so far.</span> ${d.going ? "The rest are being looked at now, and this fills in by itself." : ""}` : SEEN.first}</p>` : ""}
  ${d.problem ? `<p role="status" style="margin:22px 0 0;${say}">${SEEN.failed}</p>` : d.q && d.of ? `${near.length ? grid(near) : `<p style="margin:22px 0 0;font-size:${SIZE.body}">${left > 0 ? SEEN.noneYet : SEEN.none}</p>`}${far.length ? `<h2 class="sn-h">${LONG_HEAD}</h2>${grid(far)}` : ""}` : ""}
  <p style="margin:34px 0 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink45}">${SEEN.links}</p>
  <style>.sn-f form{display:flex;gap:8px;margin-top:22px;max-width:640px}.sn-f input{flex:1;min-width:0;padding:12px 15px;border:none;border-radius:10px;background:${C.surface};color:${C.ink};font:inherit;font-size:15px}.sn-f button{flex:none;padding:0 20px;border:none;border-radius:10px;background:${C.ink};color:${C.canvas};font:inherit;font-size:${SIZE.body};font-weight:600;cursor:pointer}
  .sn-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:26px 18px;margin-top:24px}.sn-c{min-width:0}.sn-c p{margin:0}.sn-h{margin:40px 0 0;font-size:16px;font-weight:600}
  .sn-p{position:relative;aspect-ratio:16/9;border-radius:9px;overflow:hidden;background:#000}.sn-p video,.sn-p img{display:block;width:100%;height:100%;object-fit:contain}.sn-p button{position:absolute;inset:0;width:100%;border:none;background:none;cursor:pointer}.sn-p button::after{content:"";position:absolute;left:10px;bottom:10px;border:solid transparent;border-width:7px 0 7px 12px;border-left-color:#fff;filter:drop-shadow(0 1px 3px rgba(0,0,0,.8))}.sn-on button::after{display:none}.sn-p span{position:absolute;right:6px;bottom:6px;padding:2px 6px;border-radius:5px;background:rgba(11,11,14,.8);font-size:11.5px;font-variant-numeric:tabular-nums;pointer-events:none}
  .sn-c .sn-w{margin-top:9px;font-size:${SIZE.secondary};font-weight:600}.sn-t{margin-top:2px!important;font-size:${SIZE.body};line-height:1.4;overflow-wrap:anywhere}.sn-u{margin-top:3px!important;font-size:${SIZE.secondary}}.sn-u a{color:${C.ink70};text-decoration:underline;text-underline-offset:3px}</style>
  <script type="module">
  const near = new IntersectionObserver((all) => { for (const x of all) if (x.isIntersecting) { const v = x.target; near.unobserve(v); v.preload = "metadata"; v.src = v.dataset.still; } }, { rootMargin: "400px" });
  for (const v of document.querySelectorAll(".sn-p video")) near.observe(v);
  /* One at a time, six seconds from the moment that was found; pressed again, it stops. */
  let on = null;
  const stop = () => { if (!on) return; const v = on; on = null; v.pause(); v.muted = true; v.parentElement.classList.remove("sn-on"); v.currentTime = Number(v.dataset.at); };
  for (const b of document.querySelectorAll(".sn-p button")) b.addEventListener("click", () => {
    const v = b.parentElement.querySelector("video"), was = on === v;
    stop();
    if (was) return;
    on = v; v.parentElement.classList.add("sn-on"); if (!v.src) v.src = v.dataset.still; v.muted = false; v.currentTime = Number(v.dataset.at); v.play().catch(() => {});
    v.ontimeupdate = () => { if (on === v && v.currentTime > Number(v.dataset.at) + 6) stop(); };
  });
  </script>`;
}
