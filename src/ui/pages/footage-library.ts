/**
 * FOOTAGE AS A LIBRARY (src/footage-library.ts, decision 197).
 *
 * Down the side, everything it can be narrowed by, with how many there are
 * of each: groups, what it is, where it stands, films, channels. Over the
 * videos, one search box and, only once something is chosen, what is chosen,
 * each with a way to take it off. So nothing across the top looks like a tab
 * and no choice has to be remembered.
 *
 * Every card is on the page and the script hides, sorts and gathers them, so
 * a press answers at once; one the script never reached is still a page of
 * everything. Pictures load as they come near the screen.
 */
import type { Group, LibItem } from "../../footage-library.ts";
import { clock } from "../../footage-parts.ts";
import { dayOf } from "../../video-about.ts";
import { itemMenu } from "../item-menu.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";
import { pageHeading } from "./empty.ts";
import { FILE } from "./person-file.ts";
import type { SourceRow } from "./footage.ts";

export const LIB = {
  lines: "Your best lines",
  says: "Everything you have to make a video from.", search: "Search titles, channels and projects", add: "Add footage", upload: "Upload videos", record: "Record yourself or your screen", doc: "Add a document",
  link: "Or paste links to videos", linkSays: "One or many. They’re kept here with their title and channel, ready to use in any project.", keep: "Keep them",
  groups: "Groups", every: "Everything", fresh: "New group", name: "Name", words: "Names to look for", wordsSays: "With commas between them. Any video with one in its title or channel goes in by itself, now and later.", make: "Make the group", save: "Save", drop: "Delete the group", edit: "Edit this group",
  kind: "What it is", state: "Where it stands", films: "Projects", who: "Channels", more: "Also here", clear: "Clear all", none: "Nothing matches that.", noneSays: "Take something off, or look for the words in what’s said.",
  narrow: "Groups and filters", sort: "Sort", by: "Gather by", grid: "Grid", list: "List", said: "Look in what’s said", seen: "Look in the picture", offer: "Make a group", hand: "Nothing goes in by itself. Tick videos and put them in.",
} as const;
export const KIND_SAYS = { mine: "Your own videos", web: "From the web", photo: "Photos" } as const;
export const STATE_SAYS = { used: "Used in a project", unused: "Not used yet", coming: "On its way" } as const;
const SORTS = { added: "Recently added", up: "Newest video", old: "Oldest video", used: "Most used", long: "Longest", name: "Name" } as const;
const GATHER = { "": "Nothing", who: "Channel", film: "Project", year: "Year" } as const;
/** How many films and channels are listed before the rest are asked for. */
export const LIB_LISTS = 7;

export interface LibraryView { items: readonly LibItem[]; groups: readonly Group[]; sources: ReadonlyMap<string, SourceRow>; films: ReadonlyArray<{ id: string; title: string }>; offer: { word: string; n: number } | null; also: ReadonlyArray<{ name: string; n: number; href: string }>; says?: string; /** How many new ones from a channel that is watched, in each group. */ fresh?: ReadonlyMap<string, number> }

const usedN = (i: LibItem): number => i.films.reduce((n, f) => n + f.used, 0) + i.edits;
const FACE = "display:block;width:100%;height:100%;object-fit:cover";
const where = (i: LibItem): string => {
  const used = i.films.filter((f) => f.used).sort((a, b) => b.used - a.used), on = i.films.filter((f) => !f.used);
  const some = (f: LibItem["films"][number]): string => (i.kind === "photo" ? `Used ${f.used === 1 ? "once" : `${f.used} times`} in ${f.name}` : `${f.used} ${f.used === 1 ? "clip" : "clips"} in ${f.name}`);
  if (used.length) return used.length === 1 ? some(used[0]) : `${some(used[0])} and ${used.length - 1} more ${used.length === 2 ? "project" : "projects"}`;
  return on.length ? `${i.coming ? "Wanted for" : "Saved in"} ${on[0].name}` : "Not used yet";
};
/** What a video of theirs says over its picture while it can't be used. */
const READING: Partial<Record<SourceRow["transcript_state"], string>> = { unread: "Not read yet", pending: "Waiting to be read", running: "Being read", failed: "Couldn’t be read" };

export function libCard(i: LibItem, s?: SourceRow): string {
  const state = i.coming ? STATE_SAYS.coming : s ? READING[s.transcript_state] ?? "" : "", ready = !s || s.transcript_state === "ready";
  const href = s ? (s.edit_count || !ready ? `/sources/${esc(s.id)}` : `/sources/${esc(s.id)}/edit`) : `/footage/used?v=${encodeURIComponent(i.id)}`;
  const by = [i.who, i.dated ? dayOf(i.day) : i.day ? `${i.who ? "added" : "Added"} ${dayOf(i.day)}` : null].filter(Boolean).join(", ");
  const uses = s ? [s.clip_count ? `${s.clip_count} ${s.clip_count === 1 ? "clip" : "clips"} found` : "", s.edit_count ? `${s.edit_count} ${s.edit_count === 1 ? "edit" : "edits"}` : ""].filter(Boolean).join(", ") || (i.films.length ? where(i) : "Not used yet") : where(i);
  const pic = i.picture ? `<img src="${esc(i.picture)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="${FACE}">` : i.frame ? `<video data-thumb="/media/${esc(i.frame.key)}#t=${(i.frame.at + 0.5).toFixed(1)}" muted playsinline preload="none" tabindex="-1" aria-hidden="true" style="${FACE}"></video>` : "";
  return `<div class="lib-c" data-item-row data-i="${esc(i.id)}"><a href="${href}" class="lib-a"><span class="lib-p">${pic}${i.secs ? `<span data-content class="lib-len">${clock(i.secs)}</span>` : ""}${state ? `<span data-content class="lib-st">${esc(state)}${s?.pct ? ` ${s.pct}%` : ""}</span>` : ""}</span>
    <span class="lib-t"><span data-content class="lib-n">${esc(i.title)}</span><span data-content class="lib-by">${esc(by)}</span><span data-content class="lib-u">${esc(uses)}</span><span data-content class="lib-said" hidden></span></span></a>
    <label class="lib-tick"><input type="checkbox" class="lib-pick" aria-label="Pick this one"></label>${
    s
      ? `<div class="lib-do">${ready ? `<button type="button" class="source-go" data-source="${esc(s.id)}" data-brief="Cut shorts from it">Clip it</button><button type="button" class="source-go" data-source="${esc(s.id)}" data-brief="React to it">React to it</button>` : ""}<span style="margin-left:auto">${itemMenu("sources", s.id, s.title, "video")}</span></div>${
          s.shared ? `<div class="same-sound" title="${esc(`From ${s.shared.from} in “${s.shared.title}”`)}"><span>Shares</span> <span data-content>${esc(s.shared.length)}</span> <span>with</span> <a data-content href="/sources/${esc(s.shared.other)}">${esc(s.shared.title)}</a>${s.shared.more ? ` <span>and</span> <span data-content>${s.shared.more}</span> <span>more</span>` : ""}</div>` : ""}`
      : ""
  }</div>`;
}

const option = (f: string, v: string, name: string, n: number, off = false): string => `<button type="button" class="lib-o" data-f="${f}" data-v="${esc(v)}" aria-pressed="false"${off ? " data-rest hidden" : ""}><span data-content>${esc(name)}</span><span data-content class="lib-k">${n}</span></button>`;
function part(f: string, name: string, xs: ReadonlyArray<readonly [string, string, number]>): string {
  if (!xs.length) return "";
  /* Two more than fit aren't worth a press. */
  const most = xs.length <= LIB_LISTS + 2 ? xs.length : LIB_LISTS;
  return `<section class="lib-f" data-of="${f}"><h2>${name}</h2>${xs.map(([v, called, n], k) => option(f, v, called, n, k >= most)).join("")}${xs.length > most ? `<button type="button" class="lib-rest" data-content data-all="Show all ${xs.length}">Show all ${xs.length}</button>` : ""}</section>`;
}
const tally = <T>(xs: readonly T[], keys: (x: T) => ReadonlyArray<readonly [string, string]>): Array<readonly [string, string, number]> => {
  const by = new Map<string, [string, number]>();
  for (const x of xs) for (const [k, name] of keys(x)) { const h = by.get(k); if (h) h[1] += 1; else by.set(k, [name, 1]); }
  return [...by].map(([k, [name, n]]) => [k, name, n] as const).sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1]));
};
const box = `width:100%;box-sizing:border-box;padding:9px 11px;border-radius:${RADIUS.button};border:none;background:${C.canvas};color:${C.ink};font:inherit;font-size:${SIZE.body}`;
const white = `padding:9px 15px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};font:inherit;font-size:${SIZE.secondary};font-weight:600;cursor:pointer`;
const quiet = `padding:9px 13px;border-radius:${RADIUS.button};border:none;background:${C.active};color:${C.ink};font:inherit;font-size:${SIZE.secondary};font-weight:600;cursor:pointer`;
const groupForm = (g?: Group, name = ""): string => `<form method="post" action="/footage/group" class="lib-form">${g ? `<input type="hidden" name="id" value="${esc(g.id)}">` : ""}
    <label>${LIB.name}<input name="name" required maxlength="40" autocomplete="off" data-content value="${esc(g?.name ?? name)}" style="${box}"></label>
    <label>${LIB.words}<input name="words" autocomplete="off" data-content value="${esc((g?.words ?? (name ? [name] : [])).join(", "))}" style="${box}"></label>
    <p>${LIB.wordsSays}</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button name="do" value="${g ? "change" : "make"}" style="${white}">${g ? LIB.save : LIB.make}</button>${g ? `<button name="do" value="drop" formnovalidate style="${quiet}">${LIB.drop}</button>` : ""}</div></form>`;

export function renderLibrary(d: LibraryView): string {
  const { items, groups } = d;
  const add = `<details class="lib-add"><summary>${LIB.add}</summary><div class="lib-pop">
      <div style="display:flex;gap:8px;flex-wrap:wrap"><label style="${white};display:inline-block">${LIB.upload}<input type="file" accept="video/*" multiple id="footageUpload" style="display:none"></label><a href="/footage/record" style="${quiet};text-decoration:none">${LIB.record}</a><a href="/footage?tab=documents" style="${quiet};text-decoration:none">${LIB.doc}</a></div>
      <form method="post" action="/footage/link" class="lib-form" style="margin-top:16px"><label>${LIB.link}<textarea name="links" required rows="3" style="${box};resize:vertical"></textarea></label><p>${LIB.linkSays}</p><button style="${white}">${LIB.keep}</button></form></div></details>`;
  const head = `<div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap"><div style="flex:1 1 260px;min-width:0">${pageHeading("Footage", LIB.says)}</div>${items.some((i) => i.kind === "mine") ? `<a href="/footage/lines" style="${quiet};text-decoration:none">${LIB.lines}</a>` : ""}${add}</div>${d.says ? `<p role="status" data-content style="margin:14px 0 0;font-size:${SIZE.body}">${esc(d.says)}</p>` : ""}`;
  const kinds = tally(items, (i) => [[i.kind, KIND_SAYS[i.kind]]]), states = tally(items, (i) => [usedN(i) ? ["used", STATE_SAYS.used] : ["unused", STATE_SAYS.unused], ...(i.coming ? [["coming", STATE_SAYS.coming] as const] : [])]);
  const rail = `<details class="lib-rail" open><summary>${LIB.narrow}</summary><div class="lib-in">
    <section class="lib-f"><h2>${LIB.groups}</h2><button type="button" class="lib-o" data-every aria-pressed="true"><span>${LIB.every}</span><span data-content class="lib-k">${items.length}</span></button>${groups.map((g) => option("g", g.id, g.name, items.filter((i) => i.groups.includes(g.id)).length)).join("")}
      <details class="lib-new"><summary>${LIB.fresh}</summary>${groupForm()}</details></section>
    ${kinds.length > 1 ? part("k", LIB.kind, kinds) : ""}${states.length > 1 ? part("s", LIB.state, states) : ""}
    ${part("f", LIB.films, tally(items, (i) => i.films.map((f) => [f.id, f.name])))}${part("w", LIB.who, tally(items, (i) => (i.who ? [[i.who, i.who]] : [])))}
    ${d.also.length ? `<section class="lib-f"><h2>${LIB.more}</h2>${d.also.map((a) => `<a class="lib-o" href="${a.href}"><span data-content>${esc(a.name)}</span><span data-content class="lib-k">${a.n}</span></a>`).join("")}</section>` : ""}</div></details>`;
  const pick = (id: string, name: string, xs: Record<string, string>): string => `<label class="lib-sel"><span>${name}</span><select id="${id}">${Object.entries(xs).map(([v, says]) => `<option value="${v}">${says}</option>`).join("")}</select></label>`;
  const offer = d.offer ? `<form method="post" action="/footage/group" class="lib-offer"><input type="hidden" name="name" value="${esc(d.offer.word)}"><input type="hidden" name="words" value="${esc(d.offer.word)}"><span data-content>${esc(`“${d.offer.word}” is in the title of ${d.offer.n} videos from different channels.`)}</span><button name="do" value="make">${LIB.offer}</button></form>` : "";
  const main = `<div class="lib-main"><div class="lib-top"><input type="search" id="lib-q" placeholder="${LIB.search}" aria-label="${LIB.search}" autocomplete="off"><button type="button" id="lib-hear" hidden>${LIB.said}</button><button type="button" id="lib-see" hidden>${LIB.seen}</button></div>
    ${offer}${groups.map((g) => `<div class="lib-group" data-g="${esc(g.id)}" hidden><a href="/footage/file?g=${esc(g.id)}" style="display:inline-block;margin-bottom:10px;${quiet};text-decoration:none">${FILE.open}${d.fresh?.get(g.id) ? ` <strong data-content style="color:${C.ink}">${d.fresh.get(g.id)} new</strong>` : ""}</a><details><summary><span data-content>${esc(g.words.length ? `Anything with ${g.words.length > 1 ? `${g.words.slice(0, -1).join(", ")} or ${g.words.at(-1)}` : g.words[0]} in its title or channel goes in by itself.` : LIB.hand)}</span> <u>${LIB.edit}</u></summary>${groupForm(g)}</details></div>`).join("")}
    <div class="lib-bar"><span id="lib-n" role="status" data-content></span><span id="lib-on"></span><span style="flex:1"></span>${pick("lib-by", LIB.by, GATHER)}${pick("lib-sort", LIB.sort, SORTS)}<span class="lib-view" role="group" aria-label="View"><button type="button" data-view="grid" aria-pressed="true">${LIB.grid}</button><button type="button" data-view="list" aria-pressed="false">${LIB.list}</button></span></div>
    <div id="footage-grid"><div class="lib-g">${items.map((i) => libCard(i, i.kind === "mine" ? d.sources.get(i.id.slice(2)) : undefined)).join("")}</div></div>
    <div id="lib-none" hidden><b>${LIB.none}</b> <span>${LIB.noneSays}</span></div></div>`;
  const bar = `<div id="lib-picked" hidden><span id="lib-pn" data-content role="status"></span>
    <select id="lib-to" aria-label="Where to put them"><option value="">Put them in…</option><optgroup label="A group">${groups.map((g) => `<option value="g:${esc(g.id)}" data-content>${esc(g.name)}</option>`).join("")}<option value="g:+">A new group…</option></optgroup><optgroup label="A project">${d.films.map((f) => `<option value="f:${esc(f.id)}" data-content>${esc(f.title || "Untitled")}</option>`).join("")}</optgroup></select>
    <button type="button" id="lib-out" hidden>Take out of this group</button><button type="button" id="lib-del" hidden>Delete</button><button type="button" id="lib-un">Clear</button></div>`;
  const data = items.map((i) => ({ i: i.id, t: `${i.title} ${i.who ?? ""} ${i.films.map((f) => f.name).join(" ")}`.toLowerCase(), n: i.title, k: [i.kind], w: i.who ? [i.who] : [], f: i.films.map((f) => f.id), s: [usedN(i) ? "used" : "unused", ...(i.coming ? ["coming"] : [])], g: i.groups, d: i.day ?? "", a: i.added, l: i.secs ?? 0, u: usedN(i), y: (i.day ?? "").slice(0, 4), m: [...i.films].sort((a, b) => b.used - a.used)[0]?.name ?? "" }));
  return `${head}<div class="lib">${rail}${main}</div>${bar}<script type="application/json" id="lib-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>${LIB_CSS}${LIB_SCRIPT}`;
}

const LIB_CSS = `<style>
.lib{display:grid;grid-template-columns:216px minmax(0,1fr);gap:36px;margin-top:26px;align-items:start}
.lib [hidden]{display:none!important}
.lib-rail{position:sticky;top:calc(72px + var(--way-back,0px));max-height:calc(100vh - 88px - var(--way-back,0px));overflow-y:auto;scrollbar-width:thin}.lib-rail>summary{display:none}
.lib-f{margin-bottom:22px}.lib-f h2{margin:0 0 5px;padding:0 10px;font-size:${SIZE.meta};font-weight:500;color:${C.ink45}}
.lib-o{display:flex;width:100%;box-sizing:border-box;gap:10px;align-items:baseline;padding:6px 10px;border:none;border-radius:7px;background:none;color:${C.ink70};font:inherit;font-size:${SIZE.secondary};line-height:1.4;text-align:left;text-decoration:none;cursor:pointer}.lib-o>:first-child{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lib-o:hover{background:${C.surface};color:${C.ink}}.lib-o[aria-pressed=true]{background:${C.active};color:${C.ink};font-weight:600}.lib-k{flex:none;color:${C.ink45};font-weight:400;font-variant-numeric:tabular-nums}
.lib-rest,.lib-new>summary{padding:6px 10px;border:none;background:none;color:${C.ink45};font:inherit;font-size:${SIZE.secondary};cursor:pointer;list-style:none}.lib-rest:hover,.lib-new>summary:hover{color:${C.ink}}.lib-new[open]{border-radius:9px;background:${C.surface};padding:4px 0 12px}.lib-new .lib-form{padding:4px 10px 0}
.lib-form{display:grid;gap:10px}.lib-form label{display:grid;gap:5px;font-size:${SIZE.secondary};color:${C.ink70}}.lib-form p{margin:0;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}}.lib-form>button{justify-self:start}
.lib-add{position:relative}.lib-add>summary{list-style:none;padding:10px 17px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};font-size:${SIZE.body};font-weight:600;cursor:pointer}.lib summary::-webkit-details-marker,.lib-add>summary::-webkit-details-marker{display:none}
.lib-pop{position:absolute;right:0;top:calc(100% + 8px);z-index:30;width:min(360px,calc(100vw - 32px));box-sizing:border-box;padding:16px;border-radius:12px;background:#1F1F25;box-shadow:0 18px 44px rgba(0,0,0,.5),inset 0 0 0 1px ${C.hairline}}
.lib-top{display:flex;gap:8px}.lib-top input{flex:1;min-width:0;padding:12px 15px;border:none;border-radius:10px;background:${C.surface};color:${C.ink};font:inherit;font-size:15px}.lib-top button{flex:none;padding:0 16px;border:none;border-radius:10px;background:${C.active};color:${C.ink};font:inherit;font-size:${SIZE.secondary};font-weight:600;cursor:pointer}
.lib-offer{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:12px;font-size:${SIZE.secondary};color:${C.ink70}}.lib-offer button{padding:0;border:none;background:none;color:${C.ink};font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.lib-group{margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}}.lib-group summary{list-style:none;cursor:pointer}.lib-group u{color:${C.ink};text-underline-offset:3px;white-space:nowrap}.lib-group .lib-form{max-width:440px;margin-top:12px;padding:14px;border-radius:${RADIUS.card};background:${C.surface}}
.lib-bar{display:flex;gap:8px 12px;align-items:center;flex-wrap:wrap;margin:18px 0 16px;font-size:${SIZE.secondary};color:${C.ink70}}#lib-on{display:contents}
.lib-chip{display:inline-flex;gap:7px;align-items:center;max-width:240px;padding:5px 6px 5px 11px;border:none;border-radius:7px;background:${C.active};color:${C.ink};font:inherit;font-size:${SIZE.secondary};cursor:pointer}.lib-chip span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lib-chip::after{content:"×";font-size:15px;line-height:1;color:${C.ink45};padding:0 4px}.lib-chip:hover::after{color:${C.ink}}
#lib-clear{border:none;background:none;padding:0;color:${C.ink70};font:inherit;font-size:${SIZE.secondary};text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.lib-sel{display:inline-flex;gap:6px;align-items:center;color:${C.ink45}}.lib-sel select{padding:6px 8px;border:none;border-radius:7px;background:${C.surface};color:${C.ink};font:inherit;font-size:${SIZE.secondary}}
.lib-view{display:inline-flex;border-radius:7px;background:${C.surface};overflow:hidden}.lib-view button{padding:6px 11px;border:none;background:none;color:${C.ink45};font:inherit;font-size:${SIZE.secondary};cursor:pointer}.lib-view button[aria-pressed=true]{background:${C.active};color:${C.ink}}
.lib-h{display:flex;gap:9px;align-items:baseline;margin:30px 0 12px;font-size:16px;font-weight:600}.lib-h:first-child{margin-top:4px}.lib-h span{font-size:${SIZE.secondary};font-weight:400;color:${C.ink45}}
.lib-g{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(212px,100%),1fr));gap:26px 18px}
.lib-c{position:relative;min-width:0;content-visibility:auto;contain-intrinsic-size:auto 220px}.lib-a{display:block;color:${C.ink};text-decoration:none}
.lib-p{display:block;position:relative;aspect-ratio:16/9;border-radius:9px;overflow:hidden;background:#1C1C22}.lib-c:has(.lib-pick:checked) .lib-p{box-shadow:0 0 0 2px ${C.canvas},0 0 0 4px ${C.ink}}
.lib-c:has(.lib-pick:checked){contain:none;content-visibility:visible}
.lib-len,.lib-st{position:absolute;bottom:6px;padding:2px 6px;border-radius:5px;background:rgba(11,11,14,.8);color:${C.ink};font-size:11.5px;font-variant-numeric:tabular-nums}.lib-len{right:6px}.lib-st{left:6px}
.lib-t{display:block;margin-top:9px;min-width:0}.lib-n{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:${SIZE.body};font-weight:500;line-height:1.4;overflow-wrap:anywhere}.lib-by,.lib-u{display:block;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:${SIZE.secondary};line-height:1.45;color:${C.ink45}}.lib-u{color:${C.ink70}}
.lib-said{display:block;margin-top:6px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}}
.lib-tick{position:absolute;left:6px;top:6px;display:grid;place-items:center;width:28px;height:28px;border-radius:7px;background:rgba(11,11,14,.72);cursor:pointer;opacity:0}.lib-tick input{width:16px;height:16px;margin:0;accent-color:${C.ink};cursor:pointer}.lib-c:hover .lib-tick,.lib-tick:focus-within,.lib-tick:has(:checked),.lib-picking .lib-tick{opacity:1}@media (hover:none){.lib-tick{opacity:1}}
.lib-do{display:flex;gap:6px;align-items:center;margin-top:7px}.lib-do .source-go{padding:5px 10px;border:none;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink70};font:inherit;font-size:${SIZE.meta};cursor:pointer}.lib .same-sound{margin-top:5px;font-size:${SIZE.meta};color:${C.ink70};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.lib .same-sound a{color:inherit}
.lib-list .lib-g{display:block}.lib-list .lib-c{display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid ${C.hairline};contain-intrinsic-size:auto 70px}.lib-list .lib-a{flex:1;min-width:0;display:flex;gap:14px;align-items:center}.lib-list .lib-p{flex:none;width:96px}.lib-list .lib-t{flex:1;margin:0;display:grid;grid-template-columns:minmax(0,2.2fr) minmax(0,1.2fr) minmax(0,1.2fr);gap:0 18px;align-items:center}.lib-list .lib-by,.lib-list .lib-u{margin:0}.lib-list .lib-said{grid-column:1/-1}.lib-list .lib-tick{position:static;order:-1;background:none;opacity:1}.lib-list .lib-do{margin:0}.lib-list .lib .same-sound{display:none}
#lib-none{padding:26px 0;font-size:${SIZE.body};color:${C.ink70}}#lib-none b{color:${C.ink}}
#lib-picked{position:fixed;left:50%;bottom:20px;z-index:55;transform:translateX(-50%);display:flex;gap:12px;align-items:center;flex-wrap:wrap;max-width:calc(100vw - 24px);box-sizing:border-box;padding:11px 14px;border-radius:12px;background:#26262D;box-shadow:0 16px 40px rgba(0,0,0,.5);font-size:${SIZE.secondary}}#lib-picked[hidden]{display:none}#lib-picked select,#lib-picked button{padding:8px 11px;border:none;border-radius:8px;background:rgba(236,236,241,.1);color:${C.ink};font:inherit;font-size:${SIZE.secondary};cursor:pointer;max-width:200px}#lib-picked option,#lib-picked optgroup,.lib-sel option{background:#26262D;color:${C.ink}}
@media (max-width:860px){.lib{display:block}.lib-rail{position:static;max-height:none;margin-bottom:14px}.lib-rail>summary{display:block;list-style:none;padding:10px 14px;border-radius:9px;background:${C.surface};font-size:${SIZE.body};font-weight:600;cursor:pointer}.lib-in{padding-top:14px}.lib-g{grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:20px 12px}.lib-list .lib-t{display:block}.lib-top{flex-wrap:wrap}.lib-top input{flex:1 1 100%}.lib-top button{padding:10px 14px}}
</style>`;

const LIB_SCRIPT = `<script type="module">
(() => {
  const $ = (id) => document.getElementById(id), root = document.querySelector(".lib"), rail = root.querySelector(".lib-rail"), area = $("footage-grid"), all = JSON.parse($("lib-data").textContent);
  const cards = new Map([...area.querySelectorAll(".lib-c")].map((c) => [c.dataset.i, c])), KEYS = ["g", "k", "s", "f", "w"], opts = [...rail.querySelectorAll("[data-f]")];
  const on = Object.fromEntries(KEYS.map((k) => [k, new Set()])), q = $("lib-q"), sort = $("lib-sort"), by = $("lib-by"), hear = $("lib-hear"), see = $("lib-see"), picked = new Set(), hrefs = new Map([...cards].map(([i, c]) => [i, c.querySelector(".lib-a").getAttribute("href")]));
  let said = null;
  if (matchMedia("(max-width:860px)").matches) rail.open = false;
  const u = new URLSearchParams(location.search);
  for (const k of KEYS) for (const v of u.getAll(k)) if (opts.some((o) => o.dataset.f === k && o.dataset.v === v)) on[k].add(v);
  q.value = u.get("q") || "";
  if (u.get("sort") && [...sort.options].some((o) => o.value === u.get("sort"))) sort.value = u.get("sort");
  if (u.get("by") && [...by.options].some((o) => o.value === u.get("by"))) by.value = u.get("by");
  let view = "grid"; try { view = localStorage.getItem("footage-view") === "list" ? "list" : "grid"; } catch (e) {}
  const words = () => q.value.toLowerCase().split(/\\s+/).filter(Boolean);
  /* Any of what is chosen in one part of the side, and every part. "but" is left out, for how many there would be of each in it. */
  const fits = (x, ws, but) => (!said || said.has(x.i)) && (said || ws.every((w) => x.t.includes(w))) && KEYS.every((k) => k === but || !on[k].size || x[k].some((v) => on[k].has(v)));
  const ORDER = { added: (a, b) => b.a - a.a, up: (a, b) => b.d.localeCompare(a.d), old: (a, b) => a.d.localeCompare(b.d), used: (a, b) => b.u - a.u, long: (a, b) => b.l - a.l, name: (a, b) => a.n.localeCompare(b.n) };
  const many = (n) => n + (n === 1 ? " item" : " items");
  const draw = () => {
    const ws = words(), list = all.filter((x) => fits(x, ws)).sort(ORDER[sort.value]), parts = new Map();
    for (const x of list) { const k = by.value === "who" ? x.w[0] || "No channel" : by.value === "film" ? x.m || "Not in a project" : by.value === "year" ? x.y || "No date" : ""; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(x); }
    const out = [];
    for (const [k, xs] of parts) {
      if (k) { const h = document.createElement("h3"), n = document.createElement("span"); h.className = "lib-h"; h.textContent = k; n.textContent = xs.length; h.append(n); out.push(h); }
      const g = document.createElement("div"); g.className = "lib-g"; g.append(...xs.map((x) => cards.get(x.i))); out.push(g);
    }
    area.replaceChildren(...out);
    for (const [i, c] of cards) { const line = c.querySelector(".lib-said"), h = said && said.get(i); line.hidden = !h; line.textContent = h ? "“" + h.line + "”" + (h.more ? " and " + h.more + " more" : "") : ""; c.querySelector(".lib-a").href = hrefs.get(i) + (h ? (hrefs.get(i).includes("?") ? "&" : "?") + "t=" + h.atS : ""); }
    $("lib-none").hidden = list.length > 0;
    $("lib-n").textContent = list.length === all.length ? many(all.length) : list.length + " of " + many(all.length);
    for (const o of opts) {
      const k = o.dataset.f, v = o.dataset.v, is = on[k].has(v), n = all.filter((x) => x[k].includes(v) && fits(x, ws, k)).length;
      o.setAttribute("aria-pressed", is); o.querySelector(".lib-k").textContent = n;
      const sec = o.closest(".lib-f"); o.hidden = !is && ((o.hasAttribute("data-rest") && !sec.classList.contains("lib-open")) || (n === 0 && k !== "g"));
    }
    for (const s of rail.querySelectorAll("[data-of]")) s.hidden = ![...s.querySelectorAll("[data-f]")].some((o) => !o.hidden);
    rail.querySelector("[data-every]").setAttribute("aria-pressed", !KEYS.some((k) => on[k].size));
    const chips = [];
    for (const k of KEYS) for (const v of on[k]) { const b = document.createElement("button"), s = document.createElement("span"); b.type = "button"; b.className = "lib-chip"; b.title = "Take it off"; s.textContent = opts.find((o) => o.dataset.f === k && o.dataset.v === v).firstElementChild.textContent; b.append(s); b.onclick = () => { on[k].delete(v); draw(); }; chips.push(b); }
    if (chips.length || q.value) { const b = document.createElement("button"); b.type = "button"; b.id = "lib-clear"; b.textContent = "Clear all"; b.onclick = clear; chips.push(b); }
    $("lib-on").replaceChildren(...chips);
    const g = [...on.g][0];
    for (const d of root.querySelectorAll(".lib-group")) d.hidden = d.dataset.g !== g;
    $("lib-out").hidden = !g;
    hear.hidden = !q.value.trim() || !!said; see.hidden = !q.value.trim();
    root.classList.toggle("lib-list", view === "list");
    for (const b of root.querySelectorAll("[data-view]")) b.setAttribute("aria-pressed", b.dataset.view === view);
    const p = new URLSearchParams();
    for (const k of KEYS) for (const v of on[k]) p.append(k, v);
    if (q.value.trim()) p.set("q", q.value.trim());
    if (sort.value !== "added") p.set("sort", sort.value);
    if (by.value) p.set("by", by.value);
    const s = p.toString();
    history.replaceState(null, "", "/footage" + (s ? "?" + s : ""));
  };
  const clear = () => { for (const k of KEYS) on[k].clear(); q.value = ""; said = null; draw(); };
  rail.addEventListener("click", (e) => {
    const o = e.target.closest("[data-f]"), more = e.target.closest(".lib-rest");
    if (e.target.closest("[data-every]")) clear();
    else if (more) { const s = more.closest(".lib-f"), is = s.classList.toggle("lib-open"); more.textContent = is ? "Show fewer" : more.dataset.all; draw(); }
    /* A group is somewhere to be: one at a time. */
    else if (o) { const s = on[o.dataset.f], v = o.dataset.v, had = s.has(v); if (o.dataset.f === "g") s.clear(); if (had) s.delete(v); else s.add(v); draw(); }
  });
  q.addEventListener("input", () => { said = null; draw(); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter" && !hear.hidden) hear.click(); });
  sort.addEventListener("change", draw); by.addEventListener("change", draw);
  root.addEventListener("click", (e) => { const b = e.target.closest("[data-view]"); if (!b) return; view = b.dataset.view; try { localStorage.setItem("footage-view", view); } catch (x) {} draw(); });
  see.addEventListener("click", () => { location.href = "/footage/seen?q=" + encodeURIComponent(q.value.trim()); });
  hear.addEventListener("click", async () => {
    const asked = q.value.trim(), was = hear.textContent; hear.disabled = true; hear.textContent = "Looking…";
    try {
      const r = await fetch("/footage/said?q=" + encodeURIComponent(asked)), j = await r.json();
      if (!r.ok) throw new Error();
      if (q.value.trim() === asked) { said = new Map(j.hits.map((h) => [h.item, h])); draw(); $("lib-n").textContent = "Said in " + j.hits.length + " of the " + j.read + (j.read === 1 ? " video" : " videos") + " whose words have been read"; }
    } catch (e) { $("lib-n").textContent = "That didn’t go through. Try it again."; }
    hear.disabled = false; hear.textContent = was;
  });
  /* Picking several. */
  const bar = $("lib-picked"), to = $("lib-to");
  const pick = () => { bar.hidden = !picked.size; root.classList.toggle("lib-picking", picked.size > 0); $("lib-pn").textContent = picked.size + " picked"; $("lib-del").hidden = ![...picked].every((i) => i.startsWith("s:")); };
  area.addEventListener("change", (e) => { const c = e.target.closest(".lib-c"); if (!c || !e.target.classList.contains("lib-pick")) return; if (e.target.checked) picked.add(c.dataset.i); else picked.delete(c.dataset.i); pick(); });
  const un = () => { for (const i of picked) cards.get(i).querySelector(".lib-pick").checked = false; picked.clear(); pick(); };
  $("lib-un").addEventListener("click", un);
  const send = async (body) => { const r = await fetch("/footage/picked", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items: [...picked], ...body }) }), j = await r.json().catch(() => ({})); $("lib-pn").textContent = j.says || "That didn’t go through. Try it again."; return r.ok; };
  to.addEventListener("change", async () => {
    const [k, id] = to.value.split(":"); to.value = "";
    if (!k) return;
    if (k === "g" && id === "+") {
      const n = $("lib-new-name") || (() => { const x = document.createElement("input"); x.id = "lib-new-name"; x.placeholder = "What’s it called? Then press Enter"; x.maxLength = 40; x.style.cssText = "padding:8px 11px;border:none;border-radius:8px;background:rgba(0,0,0,.35);color:inherit;font:inherit"; x.addEventListener("keydown", async (e) => { if (e.key === "Enter" && x.value.trim() && (await send({ name: x.value.trim() }))) location.reload(); }); to.after(x); return x; })();
      n.focus(); return;
    }
    if (await send(k === "g" ? { group: id } : { film: id })) { if (k === "g") { for (const x of all) if (picked.has(x.i) && !x.g.includes(id)) x.g.push(id); } setTimeout(un, 1800); if (k === "g") draw(); }
  });
  $("lib-out").addEventListener("click", async () => { const id = [...on.g][0]; if (await send({ group: id, out: true })) { for (const x of all) if (picked.has(x.i)) x.g = x.g.filter((v) => v !== id); un(); draw(); } });
  $("lib-del").addEventListener("click", async () => {
    for (const i of [...picked]) { const r = await fetch("/api/sources/" + i.slice(2) + "/delete", { method: "POST" }).catch(() => null); if (r && r.ok) { picked.delete(i); cards.get(i).remove(); cards.delete(i); all.splice(all.findIndex((x) => x.i === i), 1); } }
    pick(); draw();
    $("lib-n").textContent = "Deleted. Settings keeps it for 30 days, under Storage.";
  });
  document.addEventListener("click", (e) => { const d = document.querySelector(".lib-add[open]"); if (d && !d.contains(e.target)) d.open = false; });
  draw();
})();
</script>`;
