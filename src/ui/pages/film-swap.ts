/**
 * THE WHOLE SCRIPT, CHANGED (src/film-swap.ts): one page, three things.
 *
 * The box, with the script as it now reads in it, to change or paste over.
 * What that would do, before it does it: what has no place first, since that
 * is what a person would want to know, then the film a section at a time.
 * And, after, the way back and the clips the new script had no place for.
 *
 * Not in the canvas, whose film has one script for good. Laid out as the
 * page for a new script is (src/ui/pages/film-new.ts).
 */
import type { Version } from "../../film-versions.ts";
import { OVER_SAYS } from "../../film-over.ts";
import { toldSays } from "../../film-told.ts";
import { MUSIC_SAYS } from "../../film-store.ts";
import { agoWords } from "../../home-fetch.ts";
import { C, ACCENT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm } from "../../film-plan.ts";
import { hasWords } from "../../film-plan.ts";
import type { FilmClip } from "../../film-clips.ts";
import { isPhoto } from "../../film-clips.ts";
import type { Has, Line, ScriptBefore, SwapSeen } from "../../film-swap-store.ts";
import { fmt } from "../../rules.ts";
import { handoff, loose } from "./handoff.ts";
import { touched } from "./projects.ts";

export const SWAP_HEAD = "Change the script";
export const SWAP_SAYS = "This is the script as it is now. Change it here, or paste a new one over it. You’ll see what it does to the video before anything changes.";
export const SWAP_SEE = "See what changes";
export const SWAP_AS_IS = "See what changes as it is";
export const SWAP_USE = "Use this script";
export const SWAP_EDIT = "Back to the script";
export const SWAP_SAFE = "Nothing is deleted. You can put the old script back with one press.";
export const SWAP_SAME = "That’s the script the video has now. Nothing would change.";
export const SWAP_ASIDE = "Set aside";
export const SWAP_ASIDE_SAYS = "The new script has no place for these. They’re kept, and their clips can go on another shot.";
export const SWAP_WHOLE = "Nothing changes here";
export const SWAP_SCENES = "Told as one scene until now, and not any more, because its lines changed. It goes back to separate shots, and you can make it a scene again:";
export const SWAP_TAG = { fresh: "New", reworded: "Reworded" } as const;
export const SWAP_CLIP = "New clip";
export const SWAP_READ = "Record it again";
export const SWAP_FACES = "Face Lock on", SWAP_NO_FACES = "Face Lock off", SWAP_STAYS = "It holds on them after", SWAP_NO_STAY = "It no longer holds on them", SWAP_BESIDE = "Its clips side by side", SWAP_NOT_BESIDE = "Its clips one after another";
export const SWAP_BEST = "Its clips on the best of their face", SWAP_NO_BEST = "Its clips where they were told to start";
export const SWAP_HAS = { clip: "clip", photo: "photo", picture: "picture", take: "recording", find: "link", claim: "source" } as const;
export const BACK_HEAD = "Earlier versions";
export const BACK_GO = "Go back to it";
export const BACK_SAYS = "The video as it was before each change of its script, with the clips and pictures that were on it. The video as it is now is kept too, so you can come back to it.";
export const VERSION_SEE = "See it beside this one", VERSION_COPY = "Make a separate video of it", VERSION_SCRIPT = "Its script", VERSION_MORE = "Older ones", VERSION_LATEST = "Before the last change";
export const LEFT_HEAD = "Clips set aside";
export const LEFT_SAYS = "These were on lines the script no longer has. Put one on a shot and it plays there.";
export const LEFT_ON = "Put it on";

const field = `display:block;box-sizing:border-box;width:100%;padding:14px 15px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink};font-family:inherit;font-size:16px;line-height:1.6;resize:vertical`;
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:10px 17px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer`;
const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32};cursor:pointer`;
const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`;

export interface SwapPageData {
  projectId: string;
  title: string;
  script: string;
  film: ComputedFilm;
  /** The newest change of script, to put the one before it back. */
  before: ScriptBefore | null;
  /** Every version before this one, newest first (src/film-versions.ts). */
  versions?: Version[];
  aside: Array<{ clip: FilmClip; words: string; what: string; section: string }>;
  /** The film's words as they are now, for the page to send back with what is saved (src/film-live.ts, saidOf). */
  on?: string;
  /** The film was changed after the script in the box was opened, and by whom, where a connected chat did it. */
  since?: { by: { says: string; at: number } | null };
  /** What the script in the box would do. */
  seen: SwapSeen | null;
  problem?: string;
  /** How many things in what was pasted aren't words to say (src/pile.ts, looseIn). */
  loose?: number;
  put?: boolean;
}

const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** What a line brings with it, in the order it matters. */
const has = (h: Has, says = "Keeps its"): string => {
  const out = [h.clip ? (h.photo ? SWAP_HAS.photo : SWAP_HAS.clip) : h.picture ? SWAP_HAS.picture : "", h.take ? SWAP_HAS.take : "", !h.clip && h.find ? SWAP_HAS.find : "", h.claim ? SWAP_HAS.claim : ""].filter(Boolean);
  return out.length ? `${says} ${out.length === 1 ? out[0] : `${out.slice(0, -1).join(", ")} and ${out.at(-1)}`}` : "";
};
const thumb = (c: FilmClip): string => (isPhoto(c) ? `<img src="/media/${esc(c.key)}" alt="" loading="lazy" style="display:block;width:100%;height:100%;object-fit:cover">` : `<video data-thumb="/media/${esc(c.key)}#t=${((c.fromMs + 400) / 1000).toFixed(1)}" muted playsinline preload="none" style="display:block;width:100%;height:100%;object-fit:cover"></video>`);

/** What changes, counted: only the lines somebody says. */
export function swapCounts(s: SwapSeen): { stay: number; reworded: number; fresh: number; clips: number; aside: number } {
  const lines = s.sections.flatMap((x) => x.lines).filter((l) => l.words);
  return { stay: lines.filter((l) => l.how === "same").length, reworded: lines.filter((l) => l.how === "reworded").length, fresh: lines.filter((l) => l.how === null).length, clips: s.sections.flatMap((x) => x.lines).filter((l) => l.link).length, aside: s.aside.filter((l) => l.words || l.has.clip).length };
}
/** Whether it is, line for line, the film there already is. */
export const swapSame = (s: SwapSeen): boolean => !s.changes && s.sections.every((x) => x.whole) && !s.swap.lines.length && !s.aside.length && s.sections.map((x) => x.id).join() === s.was.join();

/** A clip the script links to: where it is, and the part to use. */
const linkSays = (l: NonNullable<Line["link"]>): string => `from ${l.who ?? new URL(l.url).hostname.replace(/^www\./, "")}${l.atS !== undefined ? `, ${fmt(l.atS)}${l.tillS !== undefined ? ` to ${fmt(l.tillS)}` : ""}` : ""}`;
/** The clip itself, small, so a line is known by its picture. */
const small = (h: Has): string => (h.clip ? `<div style="flex:none;width:80px;height:45px;border-radius:5px;overflow:hidden;background:${C.canvas}">${thumb(h.clip)}</div>` : "");
function lineRow(l: Line): string {
  const fresh = l.how === null, re = l.how === "reworded", keeps = has(l.has);
  const tag = fresh ? `<span style="color:${ACCENT.green}">${SWAP_TAG.fresh}</span>` : re ? `<span style="color:${ACCENT.cyan}">${SWAP_TAG.reworded}</span>` : "";
  const note = [tag, keeps ? `<span data-content>${keeps}</span>` : "", l.link ? `<span style="color:${ACCENT.cyan}">${SWAP_CLIP}</span> <span data-content>${esc(linkSays(l.link))}</span>` : "", l.best !== undefined ? `<span>${l.best ? SWAP_BEST : SWAP_NO_BEST}</span>` : "", l.stays !== undefined ? `<span>${l.stays ? SWAP_STAYS : SWAP_NO_STAY}</span>` : "", l.over ? `<span data-content>${esc(OVER_SAYS(l.over))}</span>` : "", l.told !== undefined ? `<span>${esc(toldSays(l.told).replace(/^is (.)/, (_, c: string) => c.toUpperCase()))}</span>` : "", l.beside !== undefined ? `<span>${l.beside ? SWAP_BESIDE : SWAP_NOT_BESIDE}</span>` : "", l.faces !== undefined ? `<span>${l.faces ? SWAP_FACES : SWAP_NO_FACES}</span>` : "", l.music ? `<span>The music ${esc(MUSIC_SAYS[l.music])}</span>` : "", l.again ? `<span>${SWAP_READ}</span>` : ""].filter(Boolean).join(`<span aria-hidden="true" style="color:${C.ink32}"> · </span>`);
  return `<div class="swap-line" data-how="${l.how ?? "new"}" style="display:flex;gap:14px;align-items:flex-start;padding:10px 0;border-top:1px solid ${C.hairline}"><div style="flex:1;min-width:0">
    <div data-content style="font-size:${SIZE.body};line-height:1.55;color:${fresh || re ? C.ink : C.ink70}">${l.words ? esc(l.words) : `<span style="color:${C.ink45}">${esc(l.what)}</span>`}</div>
    ${note ? `<div style="margin-top:4px;font-size:${SIZE.meta};color:${C.ink45}">${note}</div>` : ""}</div>${small(l.has)}
  </div>`;
}

/** The film moved on while this script was open: what would be undone, and the way to start from the one there is. */
export const SINCE_HEAD = "The video has changed since you opened this", SINCE_NOW = "See the script as it is now";
const sinceSays = (d: SwapPageData): string => `<div role="alert" class="swap-since" style="margin-top:18px;padding:14px 16px;border-radius:${RADIUS.card};background:${C.surface}">
      <div style="font-size:${SIZE.body};font-weight:600">${SINCE_HEAD}</div>
      <div data-content style="margin-top:4px;${say}">${d.since!.by ? `Claude, ${agoWords(d.since!.by.at)}: ${esc(d.since!.by.says)}. ` : ""}Nothing has been saved yet. Using your script puts it in place of the one there now, that change included.</div>
      <a href="/p/${esc(d.projectId)}/film/script" target="_blank" rel="noopener" style="display:inline-block;margin-top:8px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink}">${SINCE_NOW}</a>
    </div>`;

function preview(d: SwapPageData, s: SwapSeen): string {
  const n = swapCounts(s), same = swapSame(s);
  const go = `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:18px">
      ${same ? "" : `<form method="post" action="/p/${esc(d.projectId)}/film/script" style="margin:0"><input type="hidden" name="do" value="use"><input type="hidden" name="on" value="${esc(d.on ?? "")}"><textarea name="script" data-content hidden>${esc(d.script)}</textarea><button type="submit" style="${strong}">${SWAP_USE}</button></form>`}
      <form method="post" action="/p/${esc(d.projectId)}/film/script" style="margin:0"><input type="hidden" name="do" value="edit"><input type="hidden" name="on" value="${esc(d.on ?? "")}"><textarea name="script" data-content hidden>${esc(d.script)}</textarea><button type="submit" style="${quiet}">${SWAP_EDIT}</button></form>
    </div>`;
  if (same) return `<div style="margin-top:22px;font-size:${SIZE.body}">${SWAP_SAME}</div>${go}`;
  const says = [`${count(n.stay, "line")} ${n.stay === 1 ? "stays" : "stay"} as ${n.stay === 1 ? "it is" : "they are"}`, n.reworded ? `${n.reworded} ${n.reworded === 1 ? "is" : "are"} reworded` : "", n.fresh ? `${n.fresh} ${n.fresh === 1 ? "is" : "are"} new` : "", n.aside ? `${n.aside} ${n.aside === 1 ? "is" : "are"} no longer in it` : "", n.clips ? `there ${n.clips === 1 ? "is" : "are"} ${count(n.clips, "new clip")}` : ""].filter(Boolean);
  const aside = s.aside.filter((l) => l.words || l.has.clip);
  return `<div class="swap-says" data-content style="margin-top:22px;font-size:20px;line-height:1.5;font-weight:600">${says.length > 1 ? `${says.slice(0, -1).join(", ")} and ${says.at(-1)}` : says[0]}.</div>
    <div style="margin-top:6px;${say}">${SWAP_SAFE}</div>${go}
    ${aside.length ? `<section class="swap-aside" style="margin-top:30px;padding:16px 18px 6px;border-radius:${RADIUS.card};background:${C.surface}"><div style="font-size:${SIZE.body};font-weight:600">${SWAP_ASIDE}</div><div style="margin:4px 0 10px;${say}">${SWAP_ASIDE_SAYS}</div>${aside.map((l) => `<div style="display:flex;gap:14px;align-items:flex-start;padding:10px 0;border-top:1px solid ${C.hairline}"><div style="flex:1;min-width:0"><div data-content style="font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${esc(l.words || l.what)}</div><div data-content style="margin-top:4px;font-size:${SIZE.meta};color:${C.ink45}">${esc([l.section, has(l.has, "With its")].filter(Boolean).join(" · "))}</div></div>${small(l.has)}</div>`).join("")}</section>` : ""}
    ${s.film.length ? `<div data-content style="margin-top:18px;${say}">${esc(s.film.join(" "))}</div>` : ""}
    ${s.scenes.length ? `<div style="margin-top:18px;${say}">${SWAP_SCENES} <span data-content>${s.scenes.map((t) => `“${esc(t)}”`).join(", ")}</span></div>` : ""}
    <div style="margin-top:26px">${s.sections
      .map((x) => {
        const quietly = x.whole && x.lines.every((l) => l.how !== "reworded" && !l.link && !l.music && l.faces === undefined && l.best === undefined && l.beside === undefined && !l.over && l.told === undefined && l.stays === undefined);
        return `<details class="swap-section"${quietly ? "" : " open"} style="margin-top:10px;padding:0 18px;border-radius:${RADIUS.card};background:${C.surface}"><summary style="list-style:none;cursor:pointer;display:flex;gap:12px;align-items:baseline;justify-content:space-between;flex-wrap:wrap;padding:14px 0"><span data-content style="font-size:${SIZE.body};font-weight:600">${esc(x.title)}</span>${quietly ? `<span style="font-size:${SIZE.meta};color:${C.ink45}">${SWAP_WHOLE}</span>` : ""}</summary>${x.lines.filter((l) => l.words || l.has.clip || l.has.picture || l.link).map(lineRow).join("")}</details>`;
      })
      .join("")}</div>${go}`;
}

/** Every shot of the film, to put a clip on: its words, or what it shows. */
const shotsOf = (film: ComputedFilm): string => film.sections.map((s) => `<optgroup label="${esc(s.title)}">${s.blocks.map((b, i) => { const t = hasWords(b) && b.sound.text ? b.sound.text : b.picture.what; return `<option value="${esc(s.id)}:${i}">${esc(t.length > 70 ? `${t.slice(0, 69)}…` : t)}</option>`; }).join("")}</optgroup>`).join("");

const LIST_SHOWS = 5;
const versionPost = (projectId: string, does: string, id: string, newest: string, label: string, style = quiet): string => `<form method="post" action="/p/${esc(projectId)}/film/script" style="margin:0"><input type="hidden" name="do" value="${does}"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="newest" value="${esc(newest)}"><button type="submit" style="${style}">${label}</button></form>`;
/** What a version was: when, how long, and how much is in it. */
const versionSays = (v: Version): string => `About ${fmt(v.secs)}, ${count(v.lines, "line")} in ${count(v.sections, "section")}${v.from === null ? ". The first one" : ""}.`;
/** The film as it was, each time its script was changed. */
function versions(d: SwapPageData): string {
  const all = d.versions ?? [], newest = d.before?.id;
  if (!newest || !all.length) return "";
  const row = (v: Version, k: number): string => `<div class="swap-version" style="display:flex;gap:10px 16px;align-items:center;flex-wrap:wrap;padding:14px 0${k ? `;border-top:1px solid ${C.hairline}` : ""}"><div style="flex:1 1 240px;min-width:0"><div data-content style="font-size:${SIZE.body};font-weight:600">${v.id === newest ? VERSION_LATEST : `Until ${touched(v.till)}`}</div><div data-content style="margin-top:3px;${say}">${v.id === newest ? `Until ${touched(v.till)}. ` : ""}${versionSays(v)}</div></div><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><a href="/p/${esc(d.projectId)}/film/script/${esc(v.id)}" style="${quiet};text-decoration:none">${VERSION_SEE}</a>${versionPost(d.projectId, "version", v.id, newest, BACK_GO)}</div></div>`;
  return `<section id="versions" class="swap-before" style="margin-top:38px;padding:16px 18px 6px;border-radius:${RADIUS.card};background:${C.surface};scroll-margin-top:calc(96px + var(--way-back,0px))"><div style="font-size:${SIZE.body};font-weight:600">${BACK_HEAD}</div><div style="margin:4px 0 6px;${say}">${BACK_SAYS}</div>${all.slice(0, LIST_SHOWS).map(row).join("")}${all.length > LIST_SHOWS ? `<details><summary style="cursor:pointer;padding:12px 0;font-size:${SIZE.secondary};color:${C.ink70}">${VERSION_MORE}</summary>${all.slice(LIST_SHOWS).map(row).join("")}</details>` : ""}</section>`;
}
/** One version, to be read, gone back to, or made a film of its own. */
export function renderVersion(d: { projectId: string; title: string; version: Version; newest: string; script: string; /** The two of them, to play (src/ui/pages/film-beside.ts). */ beside?: string }): string {
  return `<div class="swap"><a href="/p/${esc(d.projectId)}/film/script#versions" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ Back to the script</a>
    <h1 style="margin:14px 0 0;font-size:26px;line-height:1.25;font-weight:600">The video until <span data-content>${touched(d.version.till)}</span></h1>
    <div data-content style="margin-top:8px;${say}">${versionSays(d.version)}</div>
    <div style="margin-top:14px;display:flex;gap:8px;flex-wrap:wrap">${versionPost(d.projectId, "version", d.version.id, d.newest, BACK_GO, strong)}${versionPost(d.projectId, "copy", d.version.id, d.newest, VERSION_COPY)}</div>
    ${d.beside ?? ""}
    <h2 style="margin:28px 0 0;font-size:${SIZE.body};font-weight:600">${VERSION_SCRIPT}</h2>
    <pre data-content style="margin:10px 0 0;padding:18px;border-radius:${RADIUS.card};background:${C.surface};white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit;font-size:${SIZE.body};line-height:1.65">${esc(d.script)}</pre></div>`;
}

export function renderSwap(d: SwapPageData): string {
  const head = `<a href="/p/${esc(d.projectId)}/film" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ Back to the video</a>
    <h1 style="margin:14px 0 0;font-size:26px;line-height:1.25;font-weight:600">${SWAP_HEAD}</h1>`;
  if (d.seen) return `<div class="swap">${head}${d.since ? sinceSays(d) : ""}${preview(d, d.seen)}</div>`;
  const post = (inner: string, id = ""): string => `<form method="post" action="/p/${esc(d.projectId)}/film/script"${id ? ` id="${id}"` : ""} style="margin:0">${inner}</form>`;
  return `<div class="swap">${head}
    <div style="margin-top:8px;${say}">${SWAP_SAYS}</div>
    ${d.problem ? `<div data-content role="alert" style="margin-top:16px;font-size:${SIZE.body};line-height:1.6">${esc(d.problem)}</div>` : ""}
    ${d.loose ? loose(d.loose, "swap-form", SWAP_AS_IS, `<input type="hidden" form="swap-form" name="for" value="${esc(d.projectId)}"><input type="hidden" form="swap-form" name="title" value="${esc(d.title)}">`) : ""}
    ${d.since ? sinceSays(d) : ""}
    ${post(`<input type="hidden" name="on" value="${esc(d.on ?? "")}"><textarea name="script" data-content required rows="22" aria-label="${SWAP_HEAD}" style="${field};margin-top:16px">${esc(d.script)}</textarea><button type="submit" style="${strong};margin-top:12px">${SWAP_SEE}</button>`, "swap-form")}
    ${handoff()}
    <div style="margin-top:12px;${say}">Got more notes, documents and links for it? <a href="/pile?for=${esc(d.projectId)}" style="color:${C.ink}">Sort them into a script first</a></div>
    ${
      d.aside.length
        ? `<section id="aside" style="margin-top:38px;scroll-margin-top:calc(96px + var(--way-back,0px))"><div style="font-size:${SIZE.body};font-weight:600">${LEFT_HEAD}</div><div style="margin-top:4px;${say}">${LEFT_SAYS}</div>${d.aside
            .map(
              (x) => `<div class="swap-left" style="display:flex;gap:14px;flex-wrap:wrap;margin-top:12px;padding:12px;border-radius:${RADIUS.card};background:${C.surface}">
        <div style="flex:none;width:128px;height:72px;border-radius:6px;overflow:hidden;background:${C.canvas}">${thumb(x.clip)}</div>
        <div style="flex:1 1 220px;min-width:0"><div data-content style="font-size:${SIZE.secondary};line-height:1.5;overflow-wrap:anywhere">${esc(x.what || x.words)}</div>${x.words && x.what ? `<div data-content style="margin-top:3px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(x.words)}</div>` : ""}
          ${post(`<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input type="hidden" name="do" value="clip"><input type="hidden" name="clip" value="${esc(x.clip.id)}"><select name="at" data-content aria-label="${LEFT_ON}" style="flex:1 1 180px;min-width:0;max-width:100%;font-family:inherit;font-size:16px;padding:8px 10px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.canvas};color:${C.ink}">${shotsOf(d.film)}</select><button type="submit" style="${quiet}">${LEFT_ON}</button></div>`)}</div>
      </div>`,
            )
            .join("")}</section>`
        : ""
    }
    ${versions(d)}
  </div>`;
}
