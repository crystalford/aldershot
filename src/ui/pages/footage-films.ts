/**
 * WHAT YOUR FILMS USE, on Footage (src/film-footage.ts, decision 188): a card
 * a video, with what it is called, whose it is, and the films it is in; and a
 * page for one of them, where it plays and each place it is used is listed.
 *
 * Every card is a picture. They were a video player each, two hundred opened
 * at once, and the page brought the browser to its knees.
 */
import type { FilmVideo } from "../../film-footage.ts";
import { dayOf } from "../../video-about.ts";
import { esc } from "../shell.ts";
import { pageHeading } from "./empty.ts";
import { playerBar } from "../player-bar.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const IN_FILMS = { head: "In your films", says: "Every video and photo your films use, and which film each one is in.", none: "No clips or photos in a film yet.", every: "All films", shot: "Open this shot", where: "Where it’s used", page: "Its page", play: "Play this part", more: "Show more" } as const;
/** How many a page of them has before it leads on. */
export const VIDEOS_SHOWN = 60;
const clips = (n: number, photo: boolean): string => (photo ? (n === 1 ? "Once" : `${n} times`) : `${n} ${n === 1 ? "clip" : "clips"}`);
const FACE = "display:block;width:100%;height:100%;object-fit:cover";
const still = (key: string, at: number): string => `<video data-thumb="/media/${esc(key)}#t=${(at + 0.5).toFixed(1)}" muted playsinline preload="none" tabindex="-1" aria-hidden="true" style="${FACE}"></video>`;
const whose = (v: FilmVideo): string => [v.who, dayOf(v.up)].filter(Boolean).join(", ");

export function videoCard(v: FilmVideo): string {
  const u = v.films[0].used[0], by = whose(v), more = v.films.length - 2;
  return `<a href="/footage/used?v=${encodeURIComponent(v.id)}" style="display:block;min-width:0;color:${C.ink};text-decoration:none">
    <span style="display:block;aspect-ratio:16/9;border-radius:8px;overflow:hidden;background:#0B0B0E">${v.picture ? `<img src="${esc(v.picture)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="${FACE}">` : still(u.key, u.fromS)}</span>
    <span data-content style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:9px;font-size:${SIZE.body};font-weight:500;line-height:1.4;overflow-wrap:anywhere">${esc(v.title)}</span>
    ${by ? `<span data-content style="display:block;margin-top:3px;font-size:${SIZE.secondary};line-height:1.45;color:${C.ink45};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(by)}</span>` : ""}
    <span style="display:block;margin-top:5px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${v.films.slice(0, 2).map((f) => `<span data-content style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${clips(f.used.length, v.photo)} in ${esc(f.film)}</span>`).join("")}${more > 0 ? `<span data-content style="display:block">and ${more} more ${more === 1 ? "film" : "films"}</span>` : ""}</span>
  </a>`;
}
export const videoWall = (vs: readonly FilmVideo[]): string => `<div style="margin-top:18px;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr));gap:26px 18px">${vs.map(videoCard).join("")}</div>`;

/** All of them, or one film's, a page's worth at a time. */
export function filmsTab(all: readonly FilmVideo[], film: string | null, shown = VIDEOS_SHOWN): string {
  const films = new Map<string, { name: string; n: number }>();
  for (const v of all) for (const f of v.films) films.set(f.projectId, { name: f.film, n: (films.get(f.projectId)?.n ?? 0) + 1 });
  const on = film && films.has(film) ? film : null, list = on ? all.filter((v) => v.films.some((f) => f.projectId === on)).map((v) => ({ ...v, films: [...v.films].sort((a, b) => Number(b.projectId === on) - Number(a.projectId === on)) })) : all;
  const chip = (href: string, name: string, n: number, is: boolean): string => `<a href="${href}"${is ? ' aria-current="page"' : ""} style="padding:7px 13px;border-radius:${RADIUS.button};font-size:${SIZE.secondary};font-weight:500;text-decoration:none;background:${is ? C.active : C.pill};color:${is ? C.ink : C.ink70}"><span data-content>${esc(name)}</span> <span data-content style="color:${C.ink45}">${n}</span></a>`;
  const q = on ? `&film=${encodeURIComponent(on)}` : "";
  return `<p style="margin:6px 0 0;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${IN_FILMS.says}</p>
    ${films.size > 1 ? `<div style="margin-top:18px;display:flex;gap:7px;flex-wrap:wrap">${chip("/footage?tab=films", IN_FILMS.every, all.length, !on)}${[...films].map(([id, f]) => chip(`/footage?tab=films&film=${encodeURIComponent(id)}`, f.name, f.n, id === on)).join("")}</div>` : ""}
    ${videoWall(list.slice(0, shown))}
    ${list.length > shown ? `<div style="margin-top:30px;text-align:center"><a href="/footage?tab=films${q}&n=${shown + VIDEOS_SHOWN}#more" id="more" style="display:inline-block;padding:10px 18px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};font-size:${SIZE.body};font-weight:600;text-decoration:none">${IN_FILMS.more}</a></div>` : ""}`;
}

/** A shot by what is said on it and the section it is in. The shot's own label is what is left when nothing is said. */
function place(o: { section: string; words: string } | null, note: string, i: number): string {
  const words = o?.words.replace(/\s+/g, " ").trim() ?? "", main = words || note || `Number ${i + 1}`, under = [o?.section, words ? note : ""].filter(Boolean).join(", ");
  return `<span style="flex:1;min-width:0;line-height:1.45"><span data-content style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:${SIZE.body};overflow-wrap:anywhere">${esc(main)}</span>${under ? `<span data-content style="display:block;font-size:${SIZE.meta};color:${C.ink45};white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(under)}</span>` : ""}</span>`;
}

/** One video: it plays here, and every place it is used is under the film that uses it. */
export function renderUsed(v: FilmVideo, /** What a film has on one of its shots: its section, and what is said. */ on: (projectId: string, at: string) => { section: string; words: string } | null = () => null): string {
  const first = v.films[0].used[0], by = whose(v), src = (u: { key: string; fromS: number }): string => `/media/${esc(u.key)}${u.fromS ? `#t=${u.fromS.toFixed(1)}` : ""}`;
  const face = "display:block;width:100%;aspect-ratio:16/9;border-radius:10px;background:#000;object-fit:contain";
  return `<a href="/footage?tab=films" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>${IN_FILMS.head}</span></a><div style="height:12px"></div>
  <div data-content>${pageHeading(v.title)}</div>
  <div style="margin-top:6px;font-size:${SIZE.body};color:${C.ink70}">${by ? `<span data-content>${esc(by)}</span>` : ""}${v.url && /^https?:\/\//.test(v.url) ? `${by ? ` <span style="color:${C.ink45}">|</span> ` : ""}<a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" style="color:${C.ink70};text-decoration:underline;text-underline-offset:3px">${IN_FILMS.page}</a>` : ""}</div>
  <div class="used-two">
    <div class="used-play">${v.photo ? `<img src="/media/${esc(first.key)}" alt="" style="${face}">` : `<video id="used-video" src="${src(first)}" playsinline preload="metadata" style="${face}"></video>${playerBar("0:00")}`}</div>
    <div style="min-width:0"><h2 style="margin:0;font-size:${SIZE.body};font-weight:600">${IN_FILMS.where}</h2>
      ${v.films.map((f) => `<section style="margin-top:16px"><div style="display:flex;gap:10px;align-items:baseline"><a data-content href="/p/${esc(f.projectId)}/film" style="font-size:${SIZE.body};font-weight:500;color:${C.ink};text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere">${esc(f.film)}</a><span data-content style="font-size:${SIZE.secondary};color:${C.ink45};white-space:nowrap">${clips(f.used.length, v.photo)}</span></div>
        <div style="margin-top:8px;border-radius:${RADIUS.card};overflow:hidden;background:${C.surface}">${f.used.map((u, i) => `<div style="display:flex;gap:12px;align-items:center;padding:9px 12px;${i ? `border-top:1px solid ${C.hairline}` : ""}">
          ${place(on(f.projectId, u.at), u.note && u.note !== v.title ? u.note : "", i)}
          ${v.photo ? "" : `<button type="button" data-used="${src(u)}" style="flex:none;padding:6px 11px;border-radius:7px;border:none;background:${C.pill};color:${C.ink};font:inherit;font-size:${SIZE.secondary};font-weight:600;cursor:pointer">${IN_FILMS.play}</button>`}
          <a href="/p/${esc(f.projectId)}/film/shot?at=${encodeURIComponent(u.at)}" style="flex:none;padding:6px 4px;color:${C.ink};font-size:${SIZE.secondary};font-weight:600;text-decoration:underline;text-underline-offset:3px">${IN_FILMS.shot}</a></div>`).join("")}</div></section>`).join("")}
    </div>
  </div>
  <style>.used-two{margin-top:24px;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:32px;align-items:start}.used-play{position:sticky;top:76px}@media (width<900px){.used-two{grid-template-columns:minmax(0,1fr);gap:22px}.used-play{position:static}}</style>
  <script type="module">
  const v = document.getElementById("used-video");
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-used]");
    if (!b || !v) return;
    const [file, at] = b.dataset.used.split("#t=");
    if (v.getAttribute("src").split("#")[0] !== file) v.src = b.dataset.used; else v.currentTime = Number(at || 0);
    v.play().catch(() => {});
    if (v.getBoundingClientRect().top < 0) v.scrollIntoView({ block: "center" });
  });
  </script>`;
}
