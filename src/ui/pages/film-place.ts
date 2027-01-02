/**
 * THE PLACES IN A VIDEO (src/film-place.ts, decision 235): its clips under the
 * place each looks to be, what is as good as the same picture twice, and what
 * is outside the few places somebody wants to keep to. Not in the canvas.
 * Nothing is looked at until it is asked for.
 */
import { fmt } from "../../rules.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const PLACES_HEAD = "Places", PLACES_TO = "See it by place", PLACES_SAYS = "Your clips, put together by where they look to have been filmed. The other side of the same room can look like somewhere else.",
  PLACES_GO = "Look at the clips", PLACES_MORE = "Look at the new ones", PLACES_ASK = "Nobody has looked at them yet. It takes a second or two a clip, and you can leave the page.", PLACES_GOING = "Looking at the clips now. This page fills in by itself.", PLACES_FAILED = "It stopped before it finished. Press it again and it goes on from there.",
  PLACES_NONE = "There are no clips or photos in this video yet.", PLACES_ONCE = "Seen once", PLACES_ALIKE = "Almost the same picture", PLACES_ALIKE_SAYS = "These come from different files, but somebody watching may think it is the same clip again.",
  PLACES_KEEP = "Keep to a few places", PLACES_KEEP_SAYS = "Pick how many, and these are the shots that are somewhere else.", PLACES_IN = "Every shot is in one of them.",
  PLACES_CUT = "Cut there instead", PLACES_CUT_DONE = "Done. Those sections cut in now. Each one’s shot page can put the dissolve back.";
export const KEEPS = [3, 4, 5] as const;

export interface PlaceShot { /** Its shot, as "section:i", its number and when it is on. */ at: string; n: number; startS: number; src: string; fromS: number; photo: boolean }
export interface PlacesData { projectId: string; of: number; left: number; going: boolean; failed: boolean; places: PlaceShot[][]; alike: PlaceShot[][]; /** Sections that dissolve in where the one before ended. */ still: PlaceShot[]; keep: number | null; cut: boolean }

const say = `font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`, small = `font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}`, h2 = `margin:32px 0 0;font-size:20px;font-weight:600;letter-spacing:-0.015em`;
const press = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;cursor:pointer;text-decoration:none;display:inline-block`;
const shots = (n: number): string => `${n} ${n === 1 ? "shot" : "shots"}`;

export function renderPlaces(d: PlacesData): string {
  const face = "display:block;width:100%;aspect-ratio:16/9;border-radius:8px;background:#000;object-fit:cover";
  const tile = (s: PlaceShot): string => `<a href="/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(s.at)}" style="display:block;min-width:0;color:${C.ink};text-decoration:none">${s.photo ? `<img loading="lazy" alt="" src="${esc(s.src)}" style="${face}">` : `<video muted playsinline preload="none" data-still="${esc(s.src)}#t=${s.fromS + 0.5}" style="${face}"></video>`}<span data-content style="display:block;margin-top:5px;${small}">Shot ${s.n}, ${fmt(s.startS)}</span></a>`;
  const grid = (x: string): string => `<div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(150px,44%),1fr));gap:14px 12px">${x}</div>`;
  const more = d.places.filter((p) => p.length > 1), once = d.places.filter((p) => p.length === 1).flat(), kept = d.keep ? d.places.slice(0, d.keep) : [], out = d.keep ? d.places.slice(d.keep).flat().sort((a, b) => a.n - b.n) : [];
  const go = d.left && !d.going ? `<form method="post" action="/p/${esc(d.projectId)}/film/places" style="margin:14px 0 0"><button type="submit" name="do" value="look" style="${press};background:${C.ink};color:${C.canvas}">${d.left === d.of ? PLACES_GO : PLACES_MORE}</button></form>` : "";
  return `<div id="places">
    <a href="/p/${esc(d.projectId)}/film?lens=rules" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to Style</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${PLACES_HEAD}</h1>
    <p style="margin:10px 0 0;max-width:640px;${say}">${PLACES_SAYS}</p>
    ${!d.of ? `<p style="margin:18px 0 0;${say}">${PLACES_NONE}</p>` : d.going ? `<div role="status" style="margin-top:14px;${say}">${PLACES_GOING} <span data-content>${d.of - d.left} of ${d.of} so far.</span></div>` : d.left ? `<div style="margin-top:14px;max-width:640px;${say}">${d.failed ? PLACES_FAILED : d.left === d.of ? PLACES_ASK : `<span data-content>${d.left} ${d.left === 1 ? "clip hasn’t" : "clips haven’t"} been looked at yet.</span>`}</div>${go}` : ""}
    ${d.cut ? `<div role="status" style="margin-top:14px;font-size:${SIZE.body}">${PLACES_CUT_DONE}</div>` : ""}
    ${d.alike.length ? `<h2 style="${h2}">${PLACES_ALIKE}</h2><p style="margin:6px 0 0;max-width:640px;${say}">${PLACES_ALIKE_SAYS}</p><div data-alike style="display:grid;gap:10px;margin-top:10px">${d.alike.map((g) => `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(150px,44%),200px));gap:12px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface}">${g.map(tile).join("")}</div>`).join("")}</div>` : ""}
    ${d.still.length ? `<div data-still-there style="margin-top:28px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}"><div data-content style="font-size:${SIZE.body};line-height:1.6">${d.still.length === 1 ? "One section dissolves in, and it is" : `${d.still.length} sections dissolve in, and they are`} still where the one before ended. A dissolve says you have gone somewhere else.</div><div data-content style="margin-top:4px;${small}">${d.still.map((s) => `Shot ${s.n}, ${fmt(s.startS)}`).join("; ")}</div><form method="post" action="/p/${esc(d.projectId)}/film/places" style="margin:12px 0 0"><button type="submit" name="do" value="cut" style="${press};background:${C.pill};color:${C.ink}">${PLACES_CUT}</button></form></div>` : ""}
    ${d.places.length > KEEPS[0] ? `<h2 style="${h2}">${PLACES_KEEP}</h2><p style="margin:6px 0 0;max-width:640px;${say}">${PLACES_KEEP_SAYS}</p><div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">${KEEPS.filter((k) => k < d.places.length).map((k) => `<a data-content href="/p/${esc(d.projectId)}/film/places?keep=${d.keep === k ? "" : k}#keep"${d.keep === k ? ' aria-current="true"' : ""} style="${press};background:${d.keep === k ? C.ink : C.pill};color:${d.keep === k ? C.canvas : C.ink}">${k} places</a>`).join("")}</div>
      <div id="keep" style="scroll-margin-top:calc(96px + var(--way-back,0px))">${d.keep ? `<div data-content style="margin-top:12px;${say}">${shots(kept.flat().length)} in the ${d.keep} used most, ${out.length} somewhere else.</div>${out.length ? grid(out.map(tile).join("")) : `<div style="margin-top:6px;${say}">${PLACES_IN}</div>`}` : ""}</div>` : ""}
    ${more.map((p, k) => `<h2 data-content style="${h2}">Place ${k + 1}, ${shots(p.length)}</h2>${grid(p.map(tile).join(""))}`).join("")}
    ${once.length ? `<details style="margin-top:32px"${more.length ? "" : " open"}><summary style="cursor:pointer;font-size:${SIZE.body};font-weight:600">${PLACES_ONCE}<span data-content style="font-weight:400;color:${C.ink70}"> ${once.length}</span></summary>${grid(once.map(tile).join(""))}</details>` : ""}
  </div>
<script type="module">
/* Each still is fetched when it is nearly on the screen: a long video has hundreds. */
const see = new IntersectionObserver((all) => { for (const x of all) if (x.isIntersecting) { const v = x.target; see.unobserve(v); v.preload = "metadata"; v.src = v.dataset.still; } }, { rootMargin: "300px" });
for (const v of document.querySelectorAll("#places video[data-still]")) see.observe(v);
</script>`;
}
