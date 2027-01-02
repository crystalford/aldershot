/**
 * THE FILM, TAKEN AWAY — the page (src/film-export.ts makes what it shows).
 *
 * Before it goes out: the canvas's check, each line a sentence with a dot —
 * green is fine, blue is worth a look, red stops — and the one fix that
 * matters first, which goes to the shot, the booth, the claim or the rules.
 * Then the package: each file with what it is and a way to take it, and all
 * of it as one .zip.
 *
 * The first thing it says is what it is not: the film as a video.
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

/** How long ago, said plainly. */
function ago(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} ${h === 1 ? "hour" : "hours"} ago` : `${Math.round(h / 24)} ${Math.round(h / 24) === 1 ? "day" : "days"} ago`;
}

/**
 * THE FILM ITSELF (src/film-render.ts): the canvas's "Render the film ·
 * 20:00", what a render is, where one is up to while it runs, and the video
 * when it's done — to watch here or take away.
 */
export const LAST_GOOD = "Here is the last one that finished.";
function filmBlock(d: { projectId: string; render?: FilmRender | null; /** The newest finished one, where the newest isn't. */ lastGood?: FilmRender | null; renderLength?: string; /** What it takes, for somebody who pays by the credit: "about 15 credits". */ price?: string | null; now?: number; held?: string | null }): string {
  const r = d.render ?? null;
  /* Held by a rule of the film: the reason stands where the button would. */
  const button = (label: string) => d.held ? `<span data-held data-content style="font-size:12.5px;line-height:1.5;color:${C.ink70}">${HELD_SHORT}</span>` : `<form method="post" action="/p/${esc(d.projectId)}/film/render" style="margin:0"><button type="submit" style="font:inherit;font-size:13px;font-weight:600;padding:9px 15px;border:0;border-radius:8px;background:rgba(111,140,255,0.14);color:#B9C6FF;cursor:pointer">${label}</button></form>`;
  /* The length in its own span: the words are the canvas's, the number is the film's. */
  const cost = d.price ? `<span data-content> · ${esc(d.price)}</span>` : "";
  const go = button(`Render the video · <span data-content>${esc(d.renderLength ?? "")}</span>${cost}`);
  const what = `<div style="margin-top:6px;font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.6)">Each shot as it stands, held for its length, with your recorded lines under it. Drawings move as they do in the player, a shot not made yet says so on screen, and someone else’s footage is a card with its credit: it’s linked, never downloaded.</div>`;
  /* A finished file, to watch here or take away. It stays while another is made, and when that one fails (decision 194): a render that stopped used to take the last good film off the page. */
  const finished = (f: FilmRender, again: string): string => {
    const src = `/media/${esc(f.r2Key ?? "")}`;
    /* The one player (client.ts, wirePlayer): the bar beside the video in the same wrapper, as on a source's page. */
    return `<div style="margin-top:10px">
      <video playsinline preload="metadata" src="${src}" style="display:block;width:100%;aspect-ratio:16/9;border-radius:8px;background:#000"></video>
      ${playerBar(d.renderLength ?? "0:00")}
    </div>
      <div style="margin-top:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <a href="${src}?download=1" style="font-size:13px;font-weight:600;padding:9px 15px;border-radius:8px;background:${C.ink};color:${C.canvas};text-decoration:none">Download the video (.mp4)</a>
        ${again}
      </div>
      <div data-content style="margin-top:6px;font-size:12.5px;color:rgba(236,236,241,0.6)">Rendered ${ago((d.now ?? Date.now()) - (f.aliveAt ?? f.createdAt))}, from the video as it stood then.</div>`;
  };
  const again = button(`Render it again · <span data-content>${esc(d.renderLength ?? "")}</span>${cost}`);
  const good = r?.state === "ready" && r.r2Key ? r : d.lastGood?.r2Key ? d.lastGood : null;
  let body: string;
  if (r && (r.state === "queued" || r.state === "running")) {
    body = `<div data-content style="margin-top:6px;font-size:${SIZE.secondary};color:${C.ink70}">Rendering — ${esc(r.stage ?? "waiting for a machine")}, ${Math.max(0, Math.min(100, r.pct))}%.</div><div style="margin-top:4px;font-size:12.5px;color:rgba(236,236,241,0.6)">It renders on our machines. This page shows the video when it’s ready, and you can close it until then.</div>${good ? `<div style="margin-top:14px;font-size:${SIZE.secondary};color:${C.ink70}">${LAST_GOOD}</div>${finished(good, "")}` : ""}`;
  } else if (r && r.state === "ready" && good) {
    body = finished(good, again);
  } else {
    const failed = r && r.state === "failed" ? `<div data-content style="margin-top:6px;font-size:${SIZE.secondary};color:${ACCENT.red}">The last render didn’t finish: ${esc(r.error ?? "nothing was said about why")}</div>` : "";
    body = good ? `${failed}<div style="margin-top:14px;font-size:${SIZE.secondary};color:${C.ink70}">${LAST_GOOD}</div>${finished(good, again)}` : `${failed}${what}<div style="margin-top:10px">${go}</div>`;
  }
  return `<div id="film" style="margin-top:22px;padding:14px 16px;border-radius:10px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)">
      <div style="font-size:15px;font-weight:600">The video</div>${body}
    </div>`;
}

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

/** What the list of a film's renders says above it. */
export const KEPT_SAYS = "Every render is kept. This is the video as it stood each time.";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** A day as a person writes it: "9 Dec 2026". In UTC: the page has no clock of the person's to ask. */
export const keptDay = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
/** What one render was: "41 of 64 shots made, 12 of 30 lines recorded". Nothing for a render made before that was counted. */
export const keptStood = (k: KeptRender): string =>
  k.stood ? `${k.stood.made} of ${k.stood.shots} ${k.stood.shots === 1 ? "shot" : "shots"} made${k.stood.lines ? `, ${k.stood.recorded} of ${k.stood.lines} ${k.stood.lines === 1 ? "line" : "lines"} recorded` : ""}` : "";

/**
 * The film so far: every finished render, newest first, once there is more
 * than one. One render is the card above; a list of one would say it twice.
 */
function keptList(kept: KeptRender[]): string {
  if (kept.length < 2) return "";
  return `<div id="kept" style="margin-top:26px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:15px;font-weight:600">The video so far</div>
    <div style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink70}">${KEPT_SAYS}</div>
    <div style="margin-top:12px;display:flex;flex-direction:column;gap:2px">${kept
      .map(
        (k, i) => `<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;padding:9px 12px;border-radius:8px;background:#141418">
        <span data-content style="flex:none;min-width:92px;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums">${keptDay(k.createdAt)}</span>
        <span data-content style="flex:none;font-size:12.5px;color:${C.ink70};font-variant-numeric:tabular-nums">${k.durationS ? mmss(k.durationS) : ""}</span>
        <span data-content style="flex:1;min-width:160px;font-size:12.5px;color:${C.ink45}">${keptStood(k)}${i === 0 ? `${k.stood ? " · " : ""}the newest` : ""}</span>
        <a href="/media/${esc(k.r2Key)}" target="_blank" rel="noopener" style="flex:none;font-size:12.5px;font-weight:600;color:${C.ink};text-decoration:none">Watch</a>
        <a href="/media/${esc(k.r2Key)}?download=1" style="flex:none;font-size:12.5px;font-weight:600;color:${C.ink70};text-decoration:none">Download</a>
      </div>`,
      )
      .join("")}</div>
  </div>`;
}

/** What the weekly copy does, said beside its switch. */
export const KEEP_NAME = "Keep a copy each week";
export const KEEP_SAYS = "Once a week, if the video has changed since it was last rendered, it is rendered by itself and kept here. A week with no changes makes no copy.";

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

export function renderFilmExport(d: { youtube?: YouTubeWords | null;  projectId: string; title: string; length: string; checks: Check[]; files: PackageFile[]; zipName: string; render?: FilmRender | null; lastGood?: FilmRender | null; renderLength?: string; /** What it takes, for somebody who pays by the credit: "about 15 credits". */ price?: string | null; now?: number; kept?: KeptRender[]; keeps?: boolean; held?: string | null; check?: CheckSeen | null; checkMany?: boolean; pieces?: Piece[]; picked?: string | null }): string {
  const p = `/p/${esc(d.projectId)}/film`;
  const at = (r: { section: string; i: number }) => encodeURIComponent(`${r.section}:${r.i}`);
  const href = (c: Check) => {
    const f = c.fix!;
    return f.to === "receipts" ? `/p/${esc(d.projectId)}/receipts` : f.to === "read" ? `${p}?lens=script&amp;read=1#read` : f.to === "names" ? `${p}/names` : f.to === "rules" ? `${p}?lens=rules` : f.to === "booth" ? `${p}/booth?line=${at(f.ref!)}` : f.to === "claim" ? `${p}/shot?at=${at(f.ref!)}#claim` : `${p}/shot?at=${at(f.ref!)}`;
  };
  const dot = (s: Check["state"]) => (s === "stop" ? ACCENT.red : s === "look" ? WORK : ACCENT.green);
  const stop = d.checks.filter((c) => c.state === "stop").length, look = d.checks.filter((c) => c.state === "look").length;
  const verdict = stop ? `${stop === 1 ? "One thing" : `${stop} things`} to fix before this goes out.` : look ? `Nothing stops it. ${look === 1 ? "One thing is" : `${look} things are`} worth a look first.` : "Nothing stops it.";
  return `<div>
    <a href="${p}" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back</a>
    <div style="margin-top:10px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
      <span data-content style="font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${esc(d.title)}</span>
      <span data-content style="font-size:${SIZE.secondary};color:${C.ink45};font-variant-numeric:tabular-nums">${esc(d.renderLength ?? d.length)}</span>
    </div>
    ${filmBlock(d)}
    ${checkBlock(d.projectId, d.check ?? null, d.checkMany === true)}
    ${sectionsBlock(d.projectId, d.pieces ?? [], d.picked ?? null, Boolean(d.held))}
    ${keepSwitch(d.projectId, d.keeps === true)}
    ${keptList(d.kept ?? [])}

    <div style="margin-top:26px;font-size:15px;font-weight:600">Before it goes out</div>
    <div data-content style="margin-top:4px;font-size:${SIZE.secondary};color:${C.ink70}">${verdict}</div>
    <div style="margin-top:12px;display:flex;flex-direction:column;gap:6px">${d.checks
      .map(
        (c) => `<div style="padding:10px 12px;border-radius:8px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)">
        <div style="display:flex;gap:8px;align-items:baseline"><span style="width:7px;height:7px;border-radius:50%;background:${dot(c.state)};flex:none"></span><span style="font-size:13px;font-weight:600">${c.name}</span>${
          c.fix ? `<a href="${href(c)}" style="margin-left:auto;flex:none;font-size:${SIZE.meta};font-weight:600;padding:4px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${c.fix.label}</a>` : ""
        }</div>
        <div data-content style="margin-top:3px;padding-left:15px;font-size:12.5px;line-height:1.5;color:rgba(236,236,241,0.6)">${esc(c.line)}</div>
      </div>`,
      )
      .join("")}</div>

    <div style="margin-top:28px;display:flex;gap:8px;flex-wrap:wrap">${([["thumbnail", THUMB.head], ["left", LEFT.head]] as const).map(([to, says]) => `<a href="/p/${esc(d.projectId)}/film/${to}" style="font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${says}</a>`).join("")}</div>
    ${d.youtube ? youtubeBlock(d.youtube) : ""}
    <div style="margin-top:28px;display:flex;gap:6px 12px;align-items:center;flex-wrap:wrap"><span style="font-size:15px;font-weight:600">${SHORTS_LINK_HEAD}</span><a href="${p}/shorts" style="margin-left:auto;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${SHORTS_TO}</a></div>
    <div style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${SHORTS_LINK_SAYS}</div>
    <div style="margin-top:28px;display:flex;gap:6px 12px;align-items:center;flex-wrap:wrap"><span style="font-size:15px;font-weight:600">${SHORTER_LINK_HEAD}</span><a href="${p}/shorter" style="margin-left:auto;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${SHORTER_TO}</a></div>
    <div style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${SHORTER_LINK_SAYS}</div>
    <div style="margin-top:28px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <span style="font-size:15px;font-weight:600">The package</span>
      ${d.held ? "" : `<a href="${p}/export/${esc(d.zipName)}" download style="margin-left:auto;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};text-decoration:none">Take all of it (.zip)</a>`}
    </div>
    ${d.held ? `<div data-held data-content style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink70}">${HELD_SHORT}</div>` : ""}
    <div style="margin-top:10px;display:flex;flex-direction:column">${d.files
      .map(
        (f) => `<div style="display:flex;gap:12px;align-items:baseline;padding:10px 0;border-top:1px solid ${C.hairline}">
        ${d.held ? `<span data-content style="flex:none;width:130px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink45}">${esc(f.name)}</span>` : `<a href="${p}/export/${esc(f.name)}" download data-content style="flex:none;width:130px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink};text-decoration:underline">${esc(f.name)}</a>`}
        <span data-content style="flex:1;min-width:0;font-size:12.5px;line-height:1.5;color:${C.ink70}">${esc(f.what)}</span>
      </div>`,
      )
      .join("")}</div>
  </div>`;
}
