/**
 * WHAT YOUR FILMS USE, on Footage (src/film-footage.ts, decision 188): a card
 * a video, with what it is called, whose it is, and the films it is in; and a
 * page for one of them, where it plays and each place it is used is listed.
 *
 * Every card is a picture. They were a video player each, two hundred opened
 * at once, and the page brought the browser to its knees.
 */
import type { FilmVideo } from "../../film-footage.ts";
import type { Passage } from "../../said-by-year.ts";
import { findEmbed } from "../../find-embed.ts";
import { clock } from "../../footage-parts.ts";
import { dayOf } from "../../video-about.ts";
import { esc } from "../shell.ts";
import { pageHeading } from "./empty.ts";
import { playerBar } from "../player-bar.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const IN_FILMS = { head: "In your films", says: "Every video and photo your films use, and which film each one is in.", none: "No clips or photos in a film yet.", every: "All films", shot: "Open this shot", where: "Where it’s used", said: "What’s said in it", saidHow: "Tick what you want. Parts next to each other become one clip.", find: "Find in this", unread: "Nobody has read what’s said in this one yet.", read: "Read it", reading: "Your computer is reading what’s said in it. It’s one of the things it asks YouTube for, so it takes its turn.", silent: "This one has no captions, so there are no words to show.", failed: "What’s said in it couldn’t be read. You can ask again.", film: "New film from these", keep: "Save them to", kept: "Saved. They’re in that film’s material, and your computer fetches the clips.", pick: "Tick a part first.", page: "Its page", play: "Play this part", more: "Show more" } as const;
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

/** What is known of what is said in it. */
export interface Words { state: "read" | "silent" | "waiting" | "failed" | "not" | "never"; passages: Passage[] }
const small = `padding:9px 15px;border-radius:${RADIUS.button};border:none;font:inherit;font-size:${SIZE.body};font-weight:600;cursor:pointer`;
/** Its words, a passage at a time, each to be played or picked; and what to do with the ones picked. */
function wordsPart(v: FilmVideo, w: Words, films: ReadonlyArray<{ id: string; title: string }>, says: string): string {
  const line = (t: string): string => `<p style="margin:8px 0 0;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${t}</p>`, head = `<h2 id="said" style="margin:0;font-size:${SIZE.body};font-weight:600;scroll-margin-top:80px">${IN_FILMS.said}</h2>`;
  if (w.state === "never") return "";
  const ask = (label: string): string => `<form method="post" action="/footage/used" style="margin-top:12px"><input type="hidden" name="v" value="${esc(v.id)}"><button name="do" value="read" style="${small};background:${C.ink};color:${C.canvas}">${label}</button></form>`;
  if (w.state !== "read") return `<section style="margin-top:44px">${head}${w.state === "silent" ? line(IN_FILMS.silent) : w.state === "waiting" ? line(IN_FILMS.reading) : w.state === "failed" ? line(IN_FILMS.failed) + ask("Try again") : line(IN_FILMS.unread) + ask(IN_FILMS.read)}</section>`;
  return `<section style="min-width:0"><div style="display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap"><div style="flex:1 1 280px">${head}${line(IN_FILMS.saidHow)}</div><input type="search" id="said-find" placeholder="${IN_FILMS.find}" aria-label="${IN_FILMS.find}" autocomplete="off" style="flex:0 1 200px;min-width:0;padding:10px 13px;border-radius:${RADIUS.button};border:none;background:${C.pill};color:${C.ink};font:inherit;font-size:${SIZE.body}"></div>
    ${says ? `<p role="status" data-content style="margin:14px 0 0;font-size:${SIZE.body};color:${C.ink}">${esc(says)}</p>` : ""}
    <form method="post" action="/footage/used" id="said-form"><input type="hidden" name="v" value="${esc(v.id)}">
      <div style="margin-top:14px;border-radius:${RADIUS.card};overflow:hidden;background:${C.surface}">${w.passages.map((p, i) => `<div class="said-row" style="${i ? `border-top:1px solid ${C.hairline}` : ""}"><label><input type="checkbox" name="part" value="${p.from}" data-secs="${Math.max(1, Math.round(p.to - p.from))}"><span data-content>${esc(p.text)}</span></label><button type="button" data-content data-at="${Math.floor(p.from)}" aria-label="Play from ${clock(p.from)}">${clock(p.from)}</button></div>`).join("")}</div>
      <div class="said-do"><span id="said-n" role="status" data-content></span><span style="flex:1"></span>
        ${films.length ? `<button name="do" value="keep" style="${small};background:${C.active};color:${C.ink}">${IN_FILMS.keep}</button><select name="film" aria-label="${IN_FILMS.keep}" style="max-width:min(260px,100%);padding:9px 11px;border-radius:${RADIUS.button};border:none;background:${C.active};color:${C.ink};font:inherit;font-size:${SIZE.body}">${films.map((f) => `<option value="${esc(f.id)}" data-content>${esc(f.title || "Untitled")}</option>`).join("")}</select>` : ""}
        <button name="do" value="film" style="${small};background:${C.ink};color:${C.canvas}">${IN_FILMS.film}</button></div>
    </form></section>
  <style>.said-row{display:flex;gap:14px;align-items:flex-start;padding:11px 14px;content-visibility:auto;contain-intrinsic-size:auto 62px}.said-row label{flex:1;min-width:0;display:flex;gap:12px;font-size:14.5px;line-height:1.55;color:${C.ink70};cursor:pointer;overflow-wrap:anywhere}.said-row input{flex:none;width:16px;height:16px;margin:4px 0 0;accent-color:${C.ink}}.said-row:has(input:checked){background:${C.active}}.said-row:has(input:checked) label{color:${C.ink}}.said-row button{flex:none;padding:3px 8px;border-radius:6px;border:none;background:transparent;color:${C.ink70};font:inherit;font-size:${SIZE.secondary};font-variant-numeric:tabular-nums;text-decoration:underline;text-underline-offset:3px;cursor:pointer}.said-row[hidden]{display:none}
  .said-do{position:sticky;bottom:0;z-index:2;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:12px 0;background:${C.canvas};font-size:${SIZE.body};color:${C.ink70}}</style>
  <script type="module">
  const form = document.getElementById("said-form"), n = document.getElementById("said-n"), box = document.getElementById("said-find"), rows = [...form.querySelectorAll(".said-row")], says = rows.map((r) => r.querySelector("label").textContent.toLowerCase());
  const long = (s) => (s >= 60 ? Math.floor(s / 60) + " min " : "") + (s % 60) + " s";
  const tell = (none) => { const on = [...form.querySelectorAll("input[name=part]:checked")], s = on.reduce((k, x) => k + Number(x.dataset.secs), 0); n.textContent = on.length ? on.length + (on.length === 1 ? " part, " : " parts, ") + long(s) : none ? ${JSON.stringify(IN_FILMS.pick)} : ""; return on.length; };
  form.addEventListener("change", () => tell());
  form.addEventListener("submit", (e) => { if (!tell(true)) e.preventDefault(); });
  /* What is typed keeps a passage by the words in it, in any order. */
  box.addEventListener("input", () => { const w = box.value.toLowerCase().split(/\\s+/).filter(Boolean); rows.forEach((r, i) => { r.hidden = !w.every((x) => says[i].includes(x)); }); });
  /* A time plays the whole video from there, in YouTube's own player: only the parts the films use are here as files. */
  const embed = ${JSON.stringify(v.url ? findEmbed(v.url, true) : null)}, place = document.querySelector(".used-play");
  form.addEventListener("click", (e) => {
    const b = e.target.closest("[data-at]");
    if (!b || !embed || !place) return;
    const file = document.getElementById("used-video");
    if (file) file.pause();
    let f = place.querySelector("iframe");
    if (!f) { f = document.createElement("iframe"); f.allow = "autoplay; encrypted-media; fullscreen"; f.title = "The whole video"; f.style.cssText = "display:block;width:100%;aspect-ratio:16/9;border:none;border-radius:10px;background:#000"; for (const x of place.children) x.hidden = true; for (const x of place.children) x.style.display = "none"; place.append(f); }
    const u = new URL(embed); u.searchParams.set("start", b.dataset.at); u.searchParams.set("autoplay", "1"); f.src = u.href;
    if (place.getBoundingClientRect().top < 0) place.scrollIntoView({ block: "start" });
  });
  tell();
  </script>`;
}

/** One video: it plays here, and every place it is used is under the film that uses it. */
export function renderUsed(v: FilmVideo, /** What a film has on one of its shots: its section, and what is said. */ on: (projectId: string, at: string) => { section: string; words: string } | null = () => null, more: { words?: Words; films?: ReadonlyArray<{ id: string; title: string }>; says?: string } = {}): string {
  const first = v.films[0].used[0], by = whose(v), src = (u: { key: string; fromS: number }): string => `/media/${esc(u.key)}${u.fromS ? `#t=${u.fromS.toFixed(1)}` : ""}`;
  const face = "display:block;width:100%;aspect-ratio:16/9;border-radius:10px;background:#000;object-fit:contain";
  const read = more.words?.state === "read", used = `<div style="min-width:0"><h2 style="margin:0;font-size:${SIZE.body};font-weight:600">${IN_FILMS.where}</h2>
      ${v.films.map((f) => `<section style="margin-top:16px"><div style="display:flex;gap:10px;align-items:baseline"><a data-content href="/p/${esc(f.projectId)}/film" style="font-size:${SIZE.body};font-weight:500;color:${C.ink};text-decoration:underline;text-underline-offset:3px;overflow-wrap:anywhere">${esc(f.film)}</a><span data-content style="font-size:${SIZE.secondary};color:${C.ink45};white-space:nowrap">${clips(f.used.length, v.photo)}</span></div>
        <div style="margin-top:8px;border-radius:${RADIUS.card};overflow:hidden;background:${C.surface}">${f.used.map((u, i) => `<div style="display:flex;gap:12px;align-items:center;padding:9px 12px;${i ? `border-top:1px solid ${C.hairline}` : ""}">
          ${place(on(f.projectId, u.at), u.note && u.note !== v.title ? u.note : "", i)}
          ${v.photo ? "" : `<button type="button" data-used="${src(u)}" style="flex:none;padding:6px 11px;border-radius:7px;border:none;background:${C.pill};color:${C.ink};font:inherit;font-size:${SIZE.secondary};font-weight:600;cursor:pointer">${IN_FILMS.play}</button>`}
          <a href="/p/${esc(f.projectId)}/film/shot?at=${encodeURIComponent(u.at)}" style="flex:none;padding:6px 4px;color:${C.ink};font-size:${SIZE.secondary};font-weight:600;text-decoration:underline;text-underline-offset:3px">${IN_FILMS.shot}</a></div>`).join("")}</div></section>`).join("")}
    </div>`;
  return `<a href="/footage?tab=films" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>${IN_FILMS.head}</span></a><div style="height:12px"></div>
  <div data-content>${pageHeading(v.title)}</div>
  <div style="margin-top:6px;font-size:${SIZE.body};color:${C.ink70}">${by ? `<span data-content>${esc(by)}</span>` : ""}${v.url && /^https?:\/\//.test(v.url) ? `${by ? ` <span style="color:${C.ink45}">|</span> ` : ""}<a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" style="color:${C.ink70};text-decoration:underline;text-underline-offset:3px">${IN_FILMS.page}</a>` : ""}</div>
  <div class="used-two${read ? " used-read" : ""}">
    <div class="used-left"><div class="used-play">${v.photo ? `<img src="/media/${esc(first.key)}" alt="" style="${face}">` : `<video id="used-video" src="${src(first)}" playsinline preload="metadata" style="${face}"></video>${playerBar("0:00")}`}</div>
    ${read ? used : ""}</div>
    ${read ? wordsPart(v, more.words!, more.films ?? [], more.says ?? "") : used}
  </div>
  ${more.words && !read ? wordsPart(v, more.words, more.films ?? [], more.says ?? "") : ""}
  <style>.used-two{margin-top:24px;display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:32px;align-items:start}.used-left{position:sticky;top:76px;min-width:0}.used-read{grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)}.used-read .used-left{max-height:calc(100vh - 92px);overflow-y:auto}.used-read .used-play+div{margin-top:26px}.used-play{scroll-margin-top:76px}@media (width<900px){.used-two,.used-read{grid-template-columns:minmax(0,1fr);gap:22px}.used-left{position:static}.used-read .used-left{max-height:none}.used-read .used-play{position:sticky;top:52px;z-index:3;padding:8px 0;background:${C.canvas}}}</style>
  <script type="module">
  const v = document.getElementById("used-video");
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-used]");
    if (!b || !v) return;
    /* Back from the whole video to the film's own part of it. */
    const whole = v.parentElement.querySelector("iframe");
    if (whole) { whole.remove(); for (const x of v.parentElement.children) x.style.display = x.classList.contains("player") ? "flex" : ""; v.style.display = "block"; }
    const [file, at] = b.dataset.used.split("#t=");
    if (v.getAttribute("src").split("#")[0] !== file) v.src = b.dataset.used; else v.currentTime = Number(at || 0);
    v.play().catch(() => {});
    if (v.getBoundingClientRect().top < 0) v.scrollIntoView({ block: "center" });
  });
  </script>`;
}
