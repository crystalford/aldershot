/**
 * AN OLD FILM'S SHOTS (src/film-reels.ts): every shot found in it, as
 * pictures, with why each is Strong, Worth a look or a Long shot, and a press
 * that puts one on the film's shot this was opened for.
 *
 * Not in the canvas, which has Scout's finds and no way into a film he
 * found. It keeps the canvas's words for how good something is and its way of
 * saying so: the reason on the card, never a number.
 *
 * ONE PLAYER, AT THE TOP. A press on a still plays that shot in it, from its
 * best moment to its end, so a shot is looked at before it is used and two
 * hundred videos aren't opened to show two hundred stills.
 */
import { C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { fmt } from "../../rules.ts";
import type { Pick, Seen } from "../../film-reel-see.ts";
import { BAND_TEXT, BANDS, judgeShots, reelNow, reelStart, type Band, type JudgedShot, type Reel } from "../../film-reels.ts";

export const REEL_WAIT = "This is copying the whole video in and going through it. A half-hour video takes a few minutes. You can leave this page: it carries on.";
export const REEL_NONE = "No shots were found in it. It may be one long picture, or black all the way through.";
export const REEL_AGAIN = "Try again";
export const REEL_USE = "Use this shot";
export const REEL_USED = "On your shot";
export const REEL_PLAY = "Press a picture to play that shot.";
export const REEL_KNOWS = "Nothing here knows what a shot is of. This sorts them by how they will hold up on screen: how long, how sharp and how steady they are, and how they move.";
export const REEL_CUT = "Only the first ninety minutes were gone through.";
export const REEL_MONTAGE = "Cut through them as a montage";
export const REEL_LONG_ASK = "Show the long shots";

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export interface ReelPageData {
  projectId: string;
  /** The film's shot this was opened for, as "section:index", and how long it wants. */
  at: string;
  shotS: number;
  shotName: string;
  reel: Reel;
  step: string | null;
  /** The shots of this film already on that shot, by where they start and end in it. */
  used: ReadonlySet<number>;
  /** How many files are on the shot: two or more can be told as a montage. */
  onShot: number;
  now?: number;
  /** What each shot shows, and what was picked for each line (src/film-reel-see.ts). */
  see?: {
    /** There is a Claude key to do it on. */
    can: boolean;
    running: boolean;
    step: string | null;
    /** Why the last one stopped, when it did. */
    stopped: string | null;
    cents: number;
    seen: Readonly<Record<string, Seen>>;
    usd: number;
    /** How many of this line's picks aren't on it yet, and how many lines with nothing on them have some. */
    use?: { line: number; film: number };
    /** For this shot's line: null when nothing has been picked for it as it reads now. */
    picks: Pick[] | null;
    said: string;
    lines: Array<{ at: string; said: string; picks: number | null }>;
  };
}

export const SEE_DO = "Look at every shot and pick for each line";
export const SEE_MORE = "Pick again";
export const SEE_SAYS = "Claude looks at one still from each shot, says what is in it, and picks some for each line of your video. Nothing goes in the video until you press it.";
export const SEE_KEY = "Aldershot can look at every shot and pick some for each line. It runs on your own Claude key.";
export const SEE_KEY_ADD = "Add your key in Settings";
export const SEE_PICKED = "Picked for this line";
export const USE_ONE = "Use it", USE_LINE = "Use these, cut to in this order", USE_FILM = "Put every line’s shots on the video";
export const USE_FILM_SAYS = "Only on lines with no picture yet. Where a line has two or more, it cuts from one to the next.";
export const SEE_NONE = "Nothing in this video fits this line.";
export const SEE_LINES = "Every line";
export const SEE_FIND = "Find a shot: dust, tractor, close";
export const SEE_KNOWS = "The description is Claude’s, from one still. The rest is measured: how long, how sharp and how steady a shot is.";

export function renderReel(d: ReelPageData): string {
  const { reel } = d;
  const at = reelNow(reel, d.now);
  const back = `/p/${esc(d.projectId)}/film/shot?at=${encodeURIComponent(d.at)}`;
  const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:7px 12px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32}`;
  const head = `<a href="${back}" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the shot</a>
    <h1 data-content style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${esc(reel.title)}</h1>
    <div style="margin-top:6px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}"><span data-content>Credit: ${esc(reel.credit)} · ${esc(reel.licence.split(" (")[0])}</span> · <a href="${esc(reel.url)}" rel="noreferrer" style="color:${C.ink70}">its page on the Internet Archive</a></div>`;
  const wrap = (inner: string) => `<div style="max-width:1080px">${head}${inner}</div>`;

  if (at.state === "working")
    return wrap(`<div id="reel-wait" role="status" style="margin-top:26px;max-width:560px;padding:16px 18px;border-radius:${RADIUS.card};background:${C.surface}">
      <div data-content style="font-size:${SIZE.body};font-weight:600">${esc(d.step ? d.step[0].toUpperCase() + d.step.slice(1) : "Waiting to start")}…</div>
      <div style="margin-top:6px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${REEL_WAIT}</div>
    </div>`);
  if (at.state === "failed")
    return wrap(`<div role="status" style="margin-top:26px;max-width:560px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink}">${esc(at.why ?? "")}</div>
      <form method="post" action="/p/${esc(d.projectId)}/film/reel" style="margin:12px 0 0"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="aid" value="${esc(reel.itemId)}"><button type="submit" style="${quiet}">${REEL_AGAIN}</button></form>`);
  const shots = judgeShots(reel.shots ?? []);
  if (!shots.length) return wrap(`<div role="status" style="margin-top:26px;font-size:${SIZE.secondary};color:${C.ink70}">${REEL_NONE}</div>`);

  const src = `/media/${esc(reel.key ?? "")}`;
  const card = (s: JudgedShot, pick?: Pick): string => {
    const start = reelStart(s, d.shotS), on = d.used.has(Math.round(s.to * 1000));
    const short = s.to - s.from < d.shotS - 0.25;
    const seen = d.see?.seen[String(s.from)];
    return `<div class="reel-card" ${pick ? "" : `id="shot-${s.n}" data-find="${esc(`${seen ? `${seen.says} ${seen.size}${seen.words ? " writing" : ""}` : ""} ${s.why}`.toLowerCase())}" `}style="scroll-margin-top:300px;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:${C.surface}">
      <button type="button" class="reel-play" data-from="${start}" data-to="${s.to}" aria-label="Play shot ${s.n}" style="position:relative;display:block;padding:0;border:none;border-radius:6px;overflow:hidden;background:#000;cursor:pointer;aspect-ratio:16/10;width:100%">
        ${s.still ? `<img alt="" loading="lazy" src="/p/${esc(d.projectId)}/film/reel/${esc(reel.id)}/still?from=${s.from}" style="display:block;width:100%;height:100%;object-fit:cover">` : ""}
        <span data-content style="position:absolute;right:6px;bottom:6px;padding:1px 6px;border-radius:4px;background:rgba(0,0,0,0.6);font-size:${SIZE.meta};font-family:${FONT.mono};color:${C.ink}">${fmt(s.from)}</span>
      </button>
      ${seen ? `<div data-content style="font-size:${SIZE.secondary};line-height:1.45;color:${C.ink}">${esc(seen.says)}</div>` : ""}
      <div data-content style="font-size:${SIZE.meta};line-height:1.45;color:${pick || !seen ? C.ink70 : C.ink45}">${esc(pick ? pick.why : s.why)}</div>
      ${short ? `<div style="font-size:${SIZE.meta};line-height:1.45;color:${C.ink45}">Shorter than your shot: its last frame holds.</div>` : ""}
      ${
        on
          ? `<div style="margin-top:auto;padding:7px 0;font-size:${SIZE.secondary};color:${C.ink45}">${REEL_USED}</div>`
          : `<form method="post" action="/p/${esc(d.projectId)}/film/reel/use" style="margin:auto 0 0"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="reel" value="${esc(reel.id)}"><input type="hidden" name="from" value="${s.from}"><button type="submit" style="${quiet};width:100%">${REEL_USE}</button></form>`
      }
    </div>`;
  };
  /* The player opens on a picture and not on a black box: the first Strong shot's. */
  const lead = shots.find((s) => s.band === "strong" && s.still);
  const by = (b: Band) => shots.filter((s) => s.band === b);
  const grid = (list: JudgedShot[]) => `<div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px">${list.map((s) => card(s)).join("")}</div>`;
  const group = (b: Band): string => {
    const list = by(b);
    if (!list.length) return "";
    const name = `<span style="font-size:${SIZE.body};font-weight:600">${BAND_TEXT[b]}</span> <span data-content style="font-size:${SIZE.secondary};color:${C.ink45}">${count(list.length, "shot", "shots")}</span>`;
    return b === "long"
      ? `<details class="reel-group" style="margin-top:28px"><summary style="cursor:pointer">${name} <span style="font-size:${SIZE.secondary};color:${C.ink70}">${REEL_LONG_ASK}</span></summary>${grid(list)}</details>`
      : `<section class="reel-group" style="margin-top:28px"><div>${name}</div>${grid(list)}</section>`;
  };
  const see = d.see, anySeen = see && Object.keys(see.seen).length > 0;
  const seeing = !see
    ? ""
    : see.running
      ? `<div id="reel-wait" role="status" style="margin-top:14px;max-width:640px;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};line-height:1.5"><span data-content>${esc(see.step ? see.step[0].toUpperCase() + see.step.slice(1) : "Waiting to start")}…</span></div>`
      : `<div style="margin-top:14px;max-width:640px;padding:12px 14px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">
          ${see.stopped ? `<div data-content role="status" style="margin-bottom:6px;color:${C.ink}">${esc(see.stopped)}</div>` : ""}
          ${
            see.can
              ? `<div>${SEE_SAYS}</div>
          <form method="post" action="/p/${esc(d.projectId)}/film/reel/see" style="margin:10px 0 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="reel" value="${esc(reel.id)}"><button type="submit" style="${quiet}">${anySeen && !see.stopped ? SEE_MORE : SEE_DO}</button><span data-content style="font-size:${SIZE.meta};color:${C.ink45}">About ${see.cents}¢ on your Claude key.${see.usd ? ` It has cost ${Math.max(1, Math.round(see.usd * 100))}¢ so far.` : ""}</span></form>`
              : `<div>${SEE_KEY}</div><a href="/settings#claude-key" style="display:inline-block;margin-top:6px;color:${C.ink}">${SEE_KEY_ADD}</a>`
          }
        </div>`;
  const byFrom = new Map(shots.map((s) => [s.from, s]));
  const picked = !see?.picks
    ? ""
    : `<section style="margin-top:22px"><div style="font-size:${SIZE.body};font-weight:600">${SEE_PICKED}</div><div data-content style="margin-top:3px;font-size:${SIZE.secondary};color:${C.ink70}">“${esc(see.said)}”</div>${
        see.picks.length
          ? `<div style="margin-top:10px;display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px">${see.picks.flatMap((p) => { const s = byFrom.get(p.from); return s ? [card(s, p)] : []; }).join("")}</div>`
          : `<div style="margin-top:8px;font-size:${SIZE.secondary};color:${C.ink70}">${SEE_NONE}</div>`
      }${see.use?.line ? usePress(d, false, see.use.line > 1 ? USE_LINE : USE_ONE, quiet) : ""}${see.use?.film ? `${usePress(d, true, USE_FILM, quiet)}<div style="margin-top:6px;font-size:${SIZE.meta};color:${C.ink45}"><span data-content>${count(see.use.film, "line is", "lines are")} waiting.</span> <span>${USE_FILM_SAYS}</span></div>` : ""}
      <details style="margin-top:12px"><summary style="cursor:pointer;font-size:${SIZE.secondary};color:${C.ink70}">${SEE_LINES}</summary><div style="margin-top:6px;display:flex;flex-direction:column;gap:4px;max-width:640px">${see.lines
        .map((l) => `<a data-content href="/p/${esc(d.projectId)}/film/reel?id=${esc(reel.id)}&at=${encodeURIComponent(l.at)}" style="padding:7px 10px;border-radius:8px;background:${l.at === d.at ? C.surface : "transparent"};font-size:${SIZE.secondary};color:${C.ink};text-decoration:none">${esc(l.said)} <span data-content style="color:${C.ink45}">${l.picks === null ? "not picked for yet" : count(l.picks, "shot", "shots")}</span></a>`)
        .join("")}</div></details></section>`;
  const find = anySeen ? `<input id="reel-find" type="search" aria-label="Find a shot" placeholder="${SEE_FIND}" style="display:block;margin-top:26px;width:min(100%,340px);box-sizing:border-box;padding:9px 12px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};font-family:inherit;font-size:${SIZE.secondary}">` : "";
  return wrap(`
    <div style="margin-top:14px;max-width:640px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}"><span data-content>${count(shots.length, "shot", "shots")} in ${fmt(Math.round(reel.seconds ?? 0))}.</span> <span>${d.see && Object.keys(d.see.seen).length ? SEE_KNOWS : REEL_KNOWS}</span>${reel.cut ? ` <span>${REEL_CUT}</span>` : ""}</div>${seeing}
    <div style="position:sticky;top:calc(52px + var(--way-back,0px));z-index:3;margin-top:14px;padding:10px 0;background:${C.canvas};display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap">
      <video id="reel-video" playsinline muted preload="none"${lead ? ` poster="/p/${esc(d.projectId)}/film/reel/${esc(reel.id)}/still?from=${lead.from}"` : ""} src="${src}" style="display:block;width:min(100%,340px);aspect-ratio:16/9;border-radius:8px;background:#000;object-fit:contain"></video>
      <div style="flex:1 1 200px;min-width:0;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">
        <div>${REEL_PLAY}</div>
        <div data-content>For “${esc(d.shotName)}”, which runs ${count(Math.round(d.shotS), "second", "seconds")}.</div>
        ${d.onShot ? `<div style="margin-top:4px"><span data-content>${count(d.onShot, "file is", "files are")} on it.</span> <a href="${back}#clip" style="color:${C.ink}">See the shot</a></div>` : ""}
        ${d.onShot > 1 ? `<form method="post" action="/p/${esc(d.projectId)}/film/shot" style="margin:8px 0 0"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="device" value="montage"><button type="submit" style="${quiet}">${REEL_MONTAGE}</button></form>` : ""}
      </div>
    </div>
    ${picked}${find}${BANDS.map(group).join("")}`);
}

const usePress = (d: { projectId: string; at: string; reel: Reel }, all: boolean, says: string, style: string): string =>
  `<form method="post" action="/p/${esc(d.projectId)}/film/reel/picked" style="margin:12px 0 0"><input type="hidden" name="at" value="${esc(d.at)}"><input type="hidden" name="reel" value="${esc(d.reel.id)}">${all ? `<input type="hidden" name="all" value="1">` : ""}<button type="submit" style="${style}">${says}</button></form>`;

/** The films gone through for this one, on a shot's page: a way back to each. */
export const REELS_HEAD = "Old films you’ve gone through";
export function reelLinks(projectId: string, at: string, reels: readonly Reel[], now = Date.now()): string {
  if (!reels.length) return "";
  return `<div id="reels" style="margin-top:18px;scroll-margin-top:calc(96px + var(--way-back,0px))">
    <div style="font-size:13px;font-weight:600">${REELS_HEAD}</div>
    <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${reels
      .map((r) => {
        const s = reelNow(r, now);
        const says = s.state === "ready" ? count(judgeShots(r.shots ?? []).length, "shot", "shots") : s.state === "working" ? "Being gone through…" : s.state === "none" ? "No shots found" : "It stopped";
        return `<a href="/p/${esc(projectId)}/film/reel?id=${esc(r.id)}&at=${encodeURIComponent(at)}" style="display:flex;gap:10px;justify-content:space-between;padding:9px 11px;border-radius:8px;background:${C.surface};font-size:${SIZE.secondary};color:${C.ink};text-decoration:none"><span data-content style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.title)}</span><span${s.state === "ready" ? " data-content" : ""} style="flex:none;color:${C.ink45}">${esc(says)}</span></a>`;
      })
      .join("")}</div>
  </div>`;
}
