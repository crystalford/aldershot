/**
 * THE FILM, TAKEN AWAY — the page (src/film-export.ts makes what it shows).
 *
 * Before it goes out: the canvas's check, each line a sentence with a dot —
 * green is fine, blue is worth a look, red stops — and the one fix that
 * matters first, which goes to the shot, the booth, the claim or the rules.
 * Then the package: each file with what it is and a way to take it, and all
 * of it as one .zip.
 *
 * ONE THING TO PRESS, AT THE TOP (decision 280): the video file. Everything
 * else there is to take, or to do first, is under "More options".
 */
import { LEFT } from "./film-left.ts";
import { THUMB } from "./film-thumb.ts";
import type { YouTubeWords } from "../../film-youtube.ts";
import { HELD_SHORT } from "../../film-review.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { playerBar } from "../player-bar.ts";
import { SHORTER_LINK_HEAD, SHORTER_LINK_SAYS, SHORTER_TO } from "./film-shorter.ts";
import { SHORTS_LINK_HEAD, SHORTS_LINK_SAYS, SHORTS_TO } from "./film-shorts.ts";
import { esc } from "../shell.ts";
import type { Check, PackageFile } from "../../film-export.ts";
import type { FilmCheck, HeardFinding } from "../../film-check.ts";
import type { FilmRender, KeptRender } from "../../film-render.ts";

const WORK = "#6F8CFF";

/** What the top of the page says (decision 280). */
export const EXPORT = {
  go: "Export video", again: "Export the new version", retry: "Try again", get: "Download video",
  none: "Export your video", going: "Exporting your video", ready: "Your video is ready", moved: "Your video has changed since you last exported it", failed: "The export didn’t finish",
  now: "This is the video as it is now.", leave: "You can close this page. It carries on without you.",
  tell: "Email me when it’s done", told: "We’ll email you when it’s done.",
  old: "Earlier exports", oldNow: "The same as the video is now", oldWas: "An older version",
  more: "More options", moreSays: "Check it, one section, shorts, a copy each week, the YouTube description, files for Premiere",
} as const;
/** An export, as the page needs it. */
export interface ExportNow {
  /** The newest finished file isn't the video any more. */ moved?: boolean;
  /** About how long the next one takes, in words; and how long the one being made has left. */ takes?: string; left?: string; stage?: string;
  /** An email can be sent from here. */ canTell?: boolean;
}
/** When, for the page to put in the person's own time: the day in UTC until it has. */
const when = (ms: number): string => `<time data-content data-when="${ms}" datetime="${new Date(ms).toISOString()}">${keptDay(ms)}</time>`;
const MAIN = `display:inline-block;font:inherit;font-size:16px;font-weight:600;padding:13px 24px;border:0;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};cursor:pointer;text-decoration:none`;

/**
 * THE VIDEO FILE: one thing to press, and it says what pressing it gives
 * (decision 280). Nothing made yet: make it. Being made: how far along, and
 * about how long is left. Made, and still the video: download it. Made, and
 * the video has changed: make the new one, with the old one in the list
 * under it and nowhere else.
 */
function filmBlock(d: { projectId: string; render?: FilmRender | null; /** The newest finished one, where the newest isn't. */ lastGood?: FilmRender | null; renderLength?: string; /** What it takes, for somebody who pays by the credit: "about 15 credits". */ price?: string | null; held?: string | null; kept?: KeptRender[]; exp?: ExportNow }): string {
  const r = d.render ?? null, x = d.exp ?? {}, p = `/p/${esc(d.projectId)}/film`;
  const head = (t: string) => `<div style="font-size:20px;font-weight:600;letter-spacing:-0.015em;line-height:1.3">${t}</div>`, say = (t: string, top = 6) => `<div style="margin-top:${top}px;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${t}</div>`;
  /* Held by a rule of the film: the reason stands where the button would. */
  const button = (label: string) => d.held ? `<div data-held data-content style="margin-top:14px;font-size:${SIZE.body};line-height:1.5;color:${C.ink70}">${HELD_SHORT}</div>` : `<form method="post" action="${p}/render" style="margin:18px 0 0"><button type="submit" style="${MAIN}">${label}</button></form>`;
  const size = `<span data-content data-export-length>One video file (.mp4), ${esc(d.renderLength ?? "")} long.${x.takes ? ` It takes ${esc(x.takes)}${d.price ? `, and ${esc(d.price)}` : ""}.` : d.price ? ` It takes ${esc(d.price)}.` : ""}</span>`;
  const good = r?.state === "ready" && r.r2Key ? r : d.lastGood?.r2Key ? d.lastGood : null, going = Boolean(r && (r.state === "queued" || r.state === "running"));
  let body: string, shown: string | null = null;
  if (r && going) {
    const pct = Math.max(0, Math.min(100, Math.round(r.pct)));
    body = `<div id="exporting" data-at="${p}/exporting">${head(EXPORT.going)}
      <div role="progressbar" aria-label="${EXPORT.going}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" style="margin-top:18px;height:10px;border-radius:99px;background:${C.pill};overflow:hidden"><div data-export-bar style="width:${Math.max(2, pct)}%;height:100%;border-radius:99px;background:${C.ink};transition:width .6s"></div></div>
      <div style="margin-top:10px;display:flex;gap:12px;justify-content:space-between;font-size:${SIZE.body};font-variant-numeric:tabular-nums"><span data-content style="font-weight:600"><span data-export-pct>${pct}</span>%</span><span data-content data-export-left style="color:${C.ink70}">${esc(x.left ?? "")}</span></div>
      <div data-content data-export-stage style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink45}">${esc(x.stage ?? "")}</div>
      ${say(EXPORT.leave, 16)}
      ${r.tell ? say(EXPORT.told, 4) : x.canTell ? `<form method="post" action="${p}/export/tell" style="margin:12px 0 0"><button type="submit" style="font:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border:0;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};cursor:pointer">${EXPORT.tell}</button></form>` : ""}</div>`;
  } else if (r?.state === "failed") {
    body = `${head(EXPORT.failed)}<div data-content style="margin-top:6px;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${esc(r.error ?? "Nothing was said about why.")}</div>${button(EXPORT.retry)}${say(size, 12)}`;
  } else if (good && !x.moved) {
    shown = good.id;
    const src = `/media/${esc(good.r2Key ?? "")}`;
    /* The one player (client.ts, wirePlayer): the bar beside the video in the same wrapper, as on a source's page. */
    body = `${head(EXPORT.ready)}${say(`${EXPORT.now} Exported ${when(good.createdAt)}.`)}
      <div style="margin-top:18px"><a href="${src}?download=1" style="${MAIN}">${EXPORT.get}</a></div>
      <div style="margin-top:18px"><video playsinline preload="metadata" src="${src}" style="display:block;width:100%;aspect-ratio:16/9;border-radius:8px;background:#000"></video>${playerBar(d.renderLength ?? "0:00")}</div>`;
  } else if (good) {
    body = `${head(EXPORT.moved)}${say(`The last export, ${when(good.createdAt)}, is the old version. Export again to get the video as it is now.`)}${button(EXPORT.again)}${say(size, 12)}`;
  } else {
    body = `${head(EXPORT.none)}${say(size)}${button(EXPORT.go)}`;
  }
  return `<div id="film" style="margin-top:22px;padding:24px;border-radius:${RADIUS.card};background:${C.surface}">${body}</div>${keptList((d.kept ?? []).filter((k) => k.id !== shown), good && !x.moved ? good.id : null)}`;
}

/** What the page does by itself: days and times in the person's own, whatever the address points at opened, and an export followed while it is made. No backticks in it. */
const exportScript = (title: string): string => `<script type="module">{
  const name = ${JSON.stringify(title).replace(/</g, "\\u003c")};
  for (const t of document.querySelectorAll("time[data-when]")) { const d = new Date(Number(t.dataset.when)), same = d.toDateString() === new Date().toDateString(); t.textContent = same ? "today at " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) + " at " + d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  const open = () => { let at = null; try { at = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null; } catch (e) {} const more = at && at.closest("details"); if (more && !more.open) { more.open = true; at.scrollIntoView(); } };
  open(); addEventListener("hashchange", open);
  const KEY = "exported:" + location.pathname;
  /* Done while they were on another tab: its name says so until they come back to it. */
  try { const was = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); if (was && document.hidden) { const had = document.title; document.title = was + ": " + name; document.addEventListener("visibilitychange", () => { if (!document.hidden) document.title = had; }, { once: true }); } } catch (e) {}
  const box = document.getElementById("exporting"), began = Date.now();
  const ask = async () => {
    try {
      const r = await fetch(box.dataset.at), x = r.ok ? await r.json() : null;
      if (x && !x.going) { try { sessionStorage.setItem(KEY, x.state === "ready" ? "Ready" : "Didn’t finish"); } catch (e) {} location.reload(); return; }
      if (x) {
        box.querySelector("[data-export-bar]").style.width = Math.max(2, x.pct) + "%"; box.querySelector("[role=progressbar]").setAttribute("aria-valuenow", x.pct);
        box.querySelector("[data-export-pct]").textContent = x.pct; box.querySelector("[data-export-left]").textContent = x.left; box.querySelector("[data-export-stage]").textContent = x.stage;
        document.title = x.pct + "%: " + name;
      }
    } catch (e) {}
    if (Date.now() - began < 3 * 3600e3) setTimeout(ask, document.hidden ? 20000 : 4000);
  };
  if (box) setTimeout(ask, 2500);
}</script>`;

/** The small copy of the film, and what is wrong with how it sounds (src/film-check.ts). */
export type CheckSeen = FilmCheck & { /** It is of the film as it is now. */ same: boolean; wrong: Array<HeardFinding & { n: number }> | null };
export const CHECK_HEAD = "Check it first", CHECK_GO = "Check it", CHECK_AGAIN = "Check it again",
  CHECK_SAYS = "A small copy of the video is made and measured. It finds where there is nothing to hear, where somebody is cut off, where music covers a voice, where a clip was edited before you got it, and where one shakes or is too dark to see.",
  CHECK_GOOD = "Nobody is cut off, nothing covers a voice, there is no stretch with nothing to hear, no clip has somebody else’s cuts in it, and none shakes or is too dark to see.",
  CHECK_OLD = "The video has changed since this was checked.", CHECK_UNMEASURED = "It couldn’t be measured this time.", CHECK_MANY = "That is as many as can be made in a day. Try again tomorrow.";
/** How many things the check found are shown before the rest are folded away. */
export const CHECK_SHOWN = 12;
/** Sound first, then clips that were edited before they got here: a long film has many of those, and they are the less urgent. All of them are there, folded after the first dozen. */
function foundRows(wrong: ReadonlyArray<HeardFinding & { n: number }>, row: (w: HeardFinding & { n: number }) => string): string {
  const all = [...wrong.filter((w) => w.kind !== "edited"), ...wrong.filter((w) => w.kind === "edited")], over = all.length > CHECK_SHOWN + 3 ? all.slice(CHECK_SHOWN) : [];
  return all.slice(0, all.length - over.length).map(row).join("") + (over.length ? `<details><summary style="padding:9px 0;border-top:1px solid ${C.hairline};font-size:${SIZE.secondary};color:${C.ink70};cursor:pointer">${over.length} more</summary>${over.map(row).join("")}</details>` : "");
}
function checkBlock(projectId: string, c: CheckSeen | null, many: boolean): string {
  const small = `font-size:${SIZE.meta};line-height:1.55;color:${C.ink70}`, go = (label: string) => `<form method="post" action="/p/${esc(projectId)}/film/check" style="margin:12px 0 0"><button type="submit" style="font:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border:0;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};cursor:pointer">${label}</button></form>`;
  const says = (t: string) => `<div style="margin-top:6px;${small}">${t}</div>`;
  const list = c?.state === "ready" && c.wrong?.length ? `<div style="margin-top:10px;display:flex;flex-direction:column">${foundRows(c.wrong, (w) => `<a href="/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(w.ref)}" data-content style="display:flex;gap:12px;padding:9px 0;border-top:1px solid ${C.hairline};font-size:${SIZE.secondary};line-height:1.5;color:${C.ink};text-decoration:none"><span style="flex:none;width:58px;color:${C.ink45}">Shot ${w.n}</span><span style="flex:1;min-width:0">${esc(w.text)}</span></a>`)}</div>` : "";
  const body = !c || (c.state === "failed" && !c.same)
    ? `${says(CHECK_SAYS)}${go(CHECK_GO)}`
    : c.state === "making"
      ? `<div data-content style="margin-top:6px;${small}">Making the small copy, ${Math.max(0, Math.min(100, Math.round(c.pct)))}%.</div>`
      : c.state === "failed"
        ? `<div data-content style="margin-top:6px;${small}">It didn’t finish: ${esc(c.error ?? "nothing was said about why")}</div>${go(CHECK_AGAIN)}`
        : `${c.same ? "" : says(CHECK_OLD)}${c.wrong === null ? says(CHECK_UNMEASURED) : c.wrong.length ? list : says(CHECK_GOOD)}${c.same && c.wrong ? "" : go(CHECK_AGAIN)}`;
  return `<div id="sound" style="margin-top:14px;padding:14px 16px;border-radius:10px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);scroll-margin-top:calc(96px + var(--way-back,0px))">
      <div style="font-size:15px;font-weight:600">${CHECK_HEAD}</div>${many ? says(CHECK_MANY) : body}
    </div>`;
}

/** One section of the film, and what was last made of it by itself. */
export interface Piece { id: string; title: string; length: string; render?: FilmRender; check?: CheckSeen }
export const PIECE_HEAD = "One section at a time", PIECE_SAYS = "Export or check one section by itself. In a video over ten minutes, a section made here is used again when you export the whole video, so it isn’t made twice.", PIECE_EXPORT = "Export this section", PIECE_CHECK = "Check this section";
/** One section exported, or checked, by itself: pick it, press, and what came of it is listed under. */
function sectionsBlock(projectId: string, all: Piece[], picked: string | null, held: boolean): string {
  if (all.length < 2) return "";
  const small = `font-size:${SIZE.meta};line-height:1.55;color:${C.ink70}`, press = `font:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border:0;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};cursor:pointer`;
  const state = (x: Piece): string => {
    const r = x.render, k = x.check, out: string[] = [];
    if (r) out.push(r.state === "ready" && r.r2Key ? `<span style="display:inline-flex;gap:14px"><a href="/media/${esc(r.r2Key)}" target="_blank" rel="noopener" style="font-weight:600;color:${C.ink};text-decoration:none">Watch</a><a href="/media/${esc(r.r2Key)}?download=1" style="font-weight:600;color:${C.ink70};text-decoration:none">Download</a></span>` : r.state === "failed" ? `It didn’t finish: ${esc(r.error ?? "nothing was said about why")}` : `Exporting, ${Math.max(0, Math.min(100, Math.round(r.pct)))}%`);
    if (k) out.push(k.state === "making" ? `Checking, ${Math.max(0, Math.min(100, Math.round(k.pct)))}%` : k.state === "failed" ? `The check didn’t finish: ${esc(k.error ?? "nothing was said about why")}` : k.wrong === null ? CHECK_UNMEASURED : k.wrong.length ? foundRows(k.wrong, (w) => `<a href="/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(w.ref)}" style="display:block;color:${C.ink};text-decoration:none">Shot ${w.n}: ${esc(w.text)}</a>`) : CHECK_GOOD);
    return out.map((t) => `<div style="margin-top:4px">${t}</div>`).join("");
  };
  const made = all.filter((x) => x.render || x.check);
  return `<div id="sections" style="margin-top:14px;padding:14px 16px;border-radius:10px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);scroll-margin-top:calc(96px + var(--way-back,0px))">
      <div style="font-size:15px;font-weight:600">${PIECE_HEAD}</div>
      <div style="margin-top:6px;${small}">${PIECE_SAYS}</div>
      <form method="post" action="/p/${esc(projectId)}/film/section" style="margin:12px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <select name="section" aria-label="${PIECE_HEAD}" style="flex:1 1 220px;min-width:0;font:inherit;font-size:${SIZE.secondary};padding:8px 10px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink}">${all.map((x) => `<option data-content value="${esc(x.id)}"${x.id === picked ? " selected" : ""}>${esc(x.title || "No name")}, ${esc(x.length)}</option>`).join("")}</select>
        ${held ? "" : `<button type="submit" name="do" value="export" style="${press}">${PIECE_EXPORT}</button>`}<button type="submit" name="do" value="check" style="${press}">${PIECE_CHECK}</button>
      </form>
      ${made.length ? `<div style="margin-top:12px;display:flex;flex-direction:column">${made.map((x) => `<div data-content style="padding:9px 0;border-top:1px solid ${C.hairline};font-size:${SIZE.meta};line-height:1.55;color:${C.ink70}"><div style="font-size:${SIZE.secondary};color:${C.ink}">${esc(x.title || "No name")}<span style="color:${C.ink45}">, ${esc(x.length)}</span></div>${state(x)}</div>`).join("")}</div>` : ""}
    </div>`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A day as a person writes it: "9 Dec 2026". In UTC: the page has no clock of the person's to ask. */
export const keptDay = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
/** Every other file there is, newest first, with when it was made and whether it is still the video. */
function keptList(kept: KeptRender[], same: string | null): string {
  if (!kept.length) return "";
  return `<div id="kept" style="margin-top:28px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:15px;font-weight:600">${EXPORT.old}</div>
    <div style="margin-top:10px;display:flex;flex-direction:column">${kept
      .map(
        (k) => `<div data-kept="${esc(k.id)}" style="display:flex;gap:4px 14px;align-items:baseline;flex-wrap:wrap;padding:11px 0;border-top:1px solid ${C.hairline}">
        <span style="flex:1 1 190px;min-width:0;font-size:${SIZE.secondary}"><span style="font-weight:600">${when(k.createdAt)}</span><span data-content style="color:${C.ink45}">${k.durationS ? `, ${mmss(k.durationS)}` : ""}</span><span style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">${k.id === same ? EXPORT.oldNow : EXPORT.oldWas}</span></span>
        <a href="/media/${esc(k.r2Key)}" target="_blank" rel="noopener" style="flex:none;font-size:${SIZE.secondary};font-weight:600;color:${C.ink};text-decoration:none">Watch</a>
        <a href="/media/${esc(k.r2Key)}?download=1" style="flex:none;font-size:${SIZE.secondary};font-weight:600;color:${C.ink70};text-decoration:none">Download</a>
      </div>`,
      )
      .join("")}</div>
  </div>`;
}

/** What the weekly copy does, said beside its switch. */
export const KEEP_NAME = "Keep a copy each week";
export const KEEP_SAYS = "Once a week, if the video has changed since it was last exported, it is exported by itself and kept in the list. A week with no changes makes no copy.";

/** The switch for a kept copy each week (src/film-keep.ts): off until the person turns it on. */
function keepSwitch(projectId: string, on: boolean): string {
  return `<div id="keep" style="margin-top:14px;display:flex;gap:12px;align-items:flex-start;padding:13px 14px;border-radius:10px;background:#141418;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="flex:1;min-width:0">
      <div style="font-size:13.5px;font-weight:600;color:${on ? C.ink : C.ink45}">${KEEP_NAME}</div>
      <div style="margin-top:3px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${KEEP_SAYS}</div>
    </div>
    <form method="post" action="/p/${esc(projectId)}/film/keep" style="flex:none;margin:0">
      <input type="hidden" name="on" value="${on ? "0" : "1"}">
      <button type="submit" role="switch" aria-checked="${on}" aria-label="${KEEP_NAME}" title="${on ? "On — switch off" : "Off — switch on"}" style="display:block;width:36px;height:21px;border-radius:99px;border:none;padding:0;background:${on ? ACCENT.green : "rgba(255,255,255,0.16)"};position:relative;cursor:pointer"><span style="position:absolute;top:2.5px;left:${on ? "17.5px" : "2.5px"};width:16px;height:16px;border-radius:50%;background:#ECECF1"></span></button>
    </form>
  </div>`;
}

/** What goes under it on YouTube (src/film-youtube.ts, decision 170): to copy, below what the person says about it. */
export const YT_HEAD = "For the description on YouTube", YT_SAYS = "The chapters and every source, in the order they appear, as the video is now. Say what it is about above them.",
  YT_COPY = "Copy it", YT_NONE = "This video has no sections to make chapters of, and nothing in it has a link.";
function youtubeBlock(y: YouTubeWords): string {
  const small = `margin-top:6px;font-size:${SIZE.meta};line-height:1.55;color:${C.ink70}`;
  return `<div id="youtube" style="margin-top:28px;scroll-margin-top:calc(96px + var(--way-back,0px))">
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span style="font-size:15px;font-weight:600">${YT_HEAD}</span>${y.text ? `<button type="button" data-copy-youtube style="margin-left:auto;font:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border:0;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};cursor:pointer">${YT_COPY}</button>` : ""}</div>
      <div style="${small}">${y.text ? YT_SAYS : YT_NONE}</div>
      ${y.text && y.noChapters ? `<div style="${small}">${y.noChapters}</div>` : ""}${y.left ? `<div data-content style="${small}">YouTube takes 5,000 characters, so the last ${y.left} of ${y.sources.length} sources are left out here. All of them are in credits.md.</div>` : ""}
      ${y.text ? `<textarea data-content readonly rows="${Math.min(16, y.text.split("\n").length + 1)}" aria-label="${YT_HEAD}" style="display:block;width:100%;box-sizing:border-box;margin-top:10px;padding:12px 14px;border:none;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink70};font-family:inherit;font-size:${SIZE.secondary};line-height:1.6;resize:vertical">${esc(y.text)}</textarea>
      <script type="module">{ const b = document.querySelector("[data-copy-youtube]"), t = document.querySelector("#youtube textarea"); b.addEventListener("click", async () => { try { await navigator.clipboard.writeText(t.value); b.textContent = "Copied"; } catch { t.focus(); t.select(); b.textContent = "Select it"; } setTimeout(() => { b.textContent = "${YT_COPY}"; }, 2500); }); }</script>` : ""}
    </div>`;
}

/** Everything about it that isn't the video: what another editor opens, and the words. */
export const FINE_HEAD = "Already fine";
export const FILES_HEAD = "Files for Premiere and other editors", FILES_ALL = "Download all of them (.zip)", FILES_SAYS = "The edit itself for Premiere or Resolve, the captions, the script, the credits and where each claim comes from.";

export function renderFilmExport(d: { youtube?: YouTubeWords | null;  projectId: string; title: string; length: string; checks: Check[]; files: PackageFile[]; zipName: string; render?: FilmRender | null; lastGood?: FilmRender | null; renderLength?: string; /** What it takes, for somebody who pays by the credit: "about 15 credits". */ price?: string | null; now?: number; kept?: KeptRender[]; keeps?: boolean; held?: string | null; check?: CheckSeen | null; checkMany?: boolean; pieces?: Piece[]; picked?: string | null; exp?: ExportNow }): string {
  const p = `/p/${esc(d.projectId)}/film`;
  const at = (r: { section: string; i: number }) => encodeURIComponent(`${r.section}:${r.i}`);
  const href = (c: Check) => {
    const f = c.fix!;
    return f.to === "receipts" ? `/p/${esc(d.projectId)}/receipts` : f.to === "read" ? `${p}?lens=script&amp;read=1#read` : f.to === "names" ? `${p}/names` : f.to === "rules" ? `${p}?lens=rules` : f.to === "booth" ? `${p}/booth?line=${at(f.ref!)}` : f.to === "claim" ? `${p}/shot?at=${at(f.ref!)}#claim` : `${p}/shot?at=${at(f.ref!)}`;
  };
  const dot = (s: Check["state"]) => (s === "stop" ? ACCENT.red : s === "look" ? WORK : ACCENT.green);
  const stop = d.checks.filter((c) => c.state === "stop").length, look = d.checks.filter((c) => c.state === "look").length;
  const verdict = stop ? `${stop === 1 ? "One thing" : `${stop} things`} to fix before this goes out.` : look ? `Nothing stops it. ${look === 1 ? "One thing is" : `${look} things are`} worth a look first.` : "Nothing stops it.";
  const need = d.checks.filter((c) => c.state !== "ok"), small = `margin-top:4px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}`, pill = `margin-left:auto;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none`;
  const to = (head: string, says: string, where: string, label: string) => `<div style="margin-top:28px;display:flex;gap:6px 12px;align-items:center;flex-wrap:wrap"><span style="font-size:15px;font-weight:600">${head}</span><a href="${where}" style="${pill}">${label}</a></div><div style="${small}">${says}</div>`;
  const making = (x?: { state: string }) => x?.state === "making" || x?.state === "running" || x?.state === "queued";
  const open = Boolean(d.picked || d.checkMany || making(d.check ?? undefined) || d.pieces?.some((x) => making(x.render) || making(x.check)));
  const rows = (list: Check[]) => `<div style="margin-top:10px;display:flex;flex-direction:column">${list.map((c) => `<div style="display:flex;gap:6px 14px;align-items:baseline;flex-wrap:wrap;padding:11px 0;border-top:1px solid ${C.hairline}">
        <span style="width:7px;height:7px;border-radius:50%;background:${dot(c.state)};flex:none;align-self:center"></span>
        <span style="flex:1 1 220px;min-width:0;font-size:${SIZE.secondary};line-height:1.5"><span style="font-weight:600">${c.name}</span><span data-content style="display:block;color:${C.ink70}">${esc(c.line)}</span></span>
        ${c.fix ? `<a href="${href(c)}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:6px 12px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${c.fix.label}</a>` : ""}
      </div>`).join("")}</div>`, fine = d.checks.filter((c) => c.state === "ok");
  return `<div>
    <a href="${p}" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back</a>
    <div style="margin-top:10px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
      <span data-content style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${esc(d.title)}</span>
      <span data-content style="font-size:${SIZE.secondary};color:${C.ink45};font-variant-numeric:tabular-nums">${esc(d.renderLength ?? d.length)}</span>
    </div>
    ${filmBlock(d)}

    <div style="margin-top:28px;font-size:15px;font-weight:600">Before it goes out</div>
    <div data-content style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink70}">${verdict}</div>
    ${need.length ? rows(need) : ""}

    <details id="more" data-scene="export-more"${open ? " open" : ""} style="margin-top:32px;border-top:1px solid ${C.hairline}">
      <summary style="padding:18px 0;cursor:pointer;font-size:${SIZE.body};font-weight:600">${EXPORT.more}<span style="display:block;margin-top:2px;font-size:${SIZE.secondary};font-weight:400;line-height:1.5;color:${C.ink45}">${EXPORT.moreSays}</span></summary>
      ${checkBlock(d.projectId, d.check ?? null, d.checkMany === true)}
      ${sectionsBlock(d.projectId, d.pieces ?? [], d.picked ?? null, Boolean(d.held))}
      ${keepSwitch(d.projectId, d.keeps === true)}
      ${fine.length ? `<div style="margin-top:28px;font-size:15px;font-weight:600">${FINE_HEAD}</div>${rows(fine)}` : ""}
      ${to(SHORTS_LINK_HEAD, SHORTS_LINK_SAYS, `${p}/shorts`, SHORTS_TO)}
      ${to(SHORTER_LINK_HEAD, SHORTER_LINK_SAYS, `${p}/shorter`, SHORTER_TO)}
      <div style="margin-top:28px;display:flex;gap:8px;flex-wrap:wrap">${([["thumbnail", THUMB.head], ["left", LEFT.head]] as const).map(([at, says]) => `<a href="${p}/${at}" style="font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${says}</a>`).join("")}</div>
      ${d.youtube ? youtubeBlock(d.youtube) : ""}
      <div id="files" style="margin-top:28px;display:flex;gap:6px 12px;align-items:center;flex-wrap:wrap">
        <span style="font-size:15px;font-weight:600">${FILES_HEAD}</span>
        ${d.held ? "" : `<a href="${p}/export/${esc(d.zipName)}" download style="${pill}">${FILES_ALL}</a>`}
      </div>
      <div style="${small}">${FILES_SAYS}</div>
      ${d.held ? `<div data-held data-content style="margin-top:6px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${HELD_SHORT}</div>` : ""}
      <div style="margin-top:10px;display:flex;flex-direction:column">${d.files
        .map(
          (f) => `<div style="display:flex;gap:2px 12px;align-items:baseline;flex-wrap:wrap;padding:10px 0;border-top:1px solid ${C.hairline}">
        ${d.held ? `<span data-content style="flex:none;width:130px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink45}">${esc(f.name)}</span>` : `<a href="${p}/export/${esc(f.name)}" download data-content style="flex:none;width:130px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink};text-decoration:underline">${esc(f.name)}</a>`}
        <span data-content style="flex:1 1 200px;min-width:0;font-size:12.5px;line-height:1.5;color:${C.ink70}">${esc(f.what)}</span>
      </div>`,
        )
        .join("")}</div>
    </details>
  </div>${exportScript(d.title)}`;
}
