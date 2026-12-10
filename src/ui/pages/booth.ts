/**
 * THE BOOTH — recording the script one line at a time (canvas changelog 29;
 * design/canvas Studio.dc.html, `out.bo`).
 *
 * The line you're on in large type, the one before and after it small, how
 * much of the script is in your voice, and a recorder. Keeping a take moves
 * you to the next line not yet recorded, so the whole script can be read in
 * one sitting without choosing anything between lines.
 *
 * THE RECORDER IS THE CUT'S OWN (src/ui/client.ts, `record`). Same markup
 * classes, same microphone meter, Stop & keep and Cancel, and nothing reaches
 * the server until you keep a take. The only difference is where it sends
 * the take, which the panel says in `data-record-to`.
 *
 * ONCE A TAKE IS MEASURED (src/film-take-run.ts) the booth says what the
 * canvas says after a take: how long the read was and what it did to the
 * shot ("4.2s — the shot tightens to 9s around it."), and, when it isn't a
 * clean reading of the line, why.
 *
 * THE COUNT-IN AND THE WORDS (the canvas's, built 9 Dec). Record counts
 * three beats before the take starts, so the first word isn't clipped by
 * the press. While the take runs, the line's words light up at the pace
 * the film plans with (`WORDS_PER_S`), so there is something to read
 * along to. It is a pace, shown; nothing listens for where the voice is.
 */
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm, FilmPlan } from "../../film-plan.ts";
import type { BlockRef } from "../../film-needs.ts";
import { fitSays, lineKey, linesOf, takesOf, type FilmTake } from "../../film-takes.ts";
import { fmt } from "../../rules.ts";
import { WORDS_PER_S } from "../../film-plan.ts";

/** Beats counted before a take starts. */
export const COUNT_IN = 3;

export interface BoothPageData {
  projectId: string;
  film: ComputedFilm;
  /** The line on the page, or null when the film has no lines of yours. */
  line: BlockRef | null;
  takes: FilmTake[];
  /** The plan as written, for each line's planned length: what a take is fitted against. */
  plan: FilmPlan;
}

const href = (projectId: string, r: BlockRef) => `/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(lineKey(r))}`;

function recorder(projectId: string, line: BlockRef, recorded: boolean): string {
  const bar = `<div class="rec-bar" style="width:3px;height:3px;border-radius:99px;background:rgba(236,236,241,0.5);flex:none"></div>`;
  return `<div class="blk-rec film-rec" data-count-in="${COUNT_IN}" data-wps="${WORDS_PER_S}" data-record-to="/api/films/${esc(projectId)}/takes?line=${encodeURIComponent(lineKey(line))}" style="margin-top:18px">
    <div class="rec-idle" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <button class="blk-record" style="font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.card};background:${recorded ? C.pill : C.ink};color:${recorded ? C.ink : C.canvas};border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap">${recorded ? "Another take" : "Record it"}</button>
      <span style="font-size:${SIZE.meta};color:${C.ink32}">Sound only &mdash; no camera yet</span>
    </div>
    <div class="rec-live" hidden style="padding:11px 13px;border-radius:8px;background:${C.surface};display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <span style="width:8px;height:8px;border-radius:50%;background:${ACCENT.red};animation:blip 1.1s ease-in-out infinite;flex:none"></span>
      <span class="rec-count" data-content hidden aria-live="assertive" style="flex:none;min-width:1ch;font-size:22px;font-weight:600;line-height:1;font-variant-numeric:tabular-nums;color:${C.ink}"></span>
      <div class="rec-wave" style="flex:1 1 120px;min-width:min(110px,100%);display:flex;gap:3px;align-items:center;height:18px;overflow:hidden">${bar.repeat(24)}</div>
      <span class="rec-clock" data-content style="flex:none;font-size:${SIZE.meta};color:${C.ink70};font-variant-numeric:tabular-nums">0:00</span>
      <button class="rec-stop" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:6px 14px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap">Stop &amp; keep</button>
      <button class="rec-cancel" style="flex:none;font-size:${SIZE.secondary};color:${C.ink45};background:none;border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap">Cancel</button>
    </div>
  </div>`;
}

/** The line, a word at a time, so the page can light each as the take runs (client.ts, record). The words and the spaces are the line's own. */
export function boothWords(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `<span class="booth-word" data-content style="transition:opacity .18s">${esc(w)}</span>`)
    .join(" ");
}

export function renderBooth(d: BoothPageData): string {
  const lines = linesOf(d.film);
  const back = `<div style="margin-bottom:18px"><a href="/p/${esc(d.projectId)}/film" style="font-size:${SIZE.secondary};color:${C.ink45};text-decoration:none">‹ Back</a></div>`;
  if (!d.line || !lines.length) {
    return `<div style="max-width:min(680px,100%)">${back}<div style="font-size:${SIZE.body};color:${C.ink70}">Nothing in this film is in your voice.</div></div>`;
  }
  const at = lines.findIndex((l) => lineKey(l.ref) === lineKey(d.line!));
  const line = lines[at];
  const recN = lines.filter((l) => l.block.sound.status === "rec").length;
  const voiceS = lines.filter((l) => l.block.sound.status === "rec").reduce((n, l) => n + l.block.dur, 0);
  const all = recN === lines.length;
  const mine = takesOf(d.takes, line.ref);
  const recorded = line.block.sound.status === "rec";
  /* What the newest take turned out to be, once it is measured: how long,
     what that did to the shot, and — when it isn't a clean reading — why.
     Nothing until then; the take is already in use. */
  const planned = d.plan.sections.find((s) => s.id === line.ref.section)?.blocks[line.ref.i];
  const heard = (t: FilmTake) => {
    const fit = planned ? fitSays(planned.dur, t, planned.sound.text) : null;
    const why = t.verdict && t.verdict !== "matches" && t.reason ? t.reason.charAt(0).toUpperCase() + t.reason.slice(1) + "." : "";
    if (!fit && !why) return "";
    return `<div style="margin-top:8px;font-size:${SIZE.secondary};line-height:1.55">${
      fit ? `<span data-content style="color:${ACCENT.green}">${esc(fit)}</span>` : ""
    }${fit && why ? " " : ""}${why ? `<span data-content style="color:${C.ink70}">${esc(why)}</span>` : ""}</div>`;
  };

  const segs = lines
    .map((l, k) => {
      const here = k === at;
      const bg = here ? C.ink : l.block.sound.status === "rec" ? ACCENT.green : C.pill;
      return `<a href="${href(d.projectId, l.ref)}" title="${esc(l.sectionTitle)}" style="flex:1;min-width:2px;height:${here ? 8 : 5}px;border-radius:2px;background:${bg}"></a>`;
    })
    .join("");

  const near = (k: number, label: string) => {
    const l = lines[k];
    if (!l) return "";
    return `<a href="${href(d.projectId, l.ref)}" style="display:block;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink45};text-decoration:none">${label} <span data-content>${esc(l.block.sound.text)}</span>${l.block.sound.status === "rec" ? ` <span style="color:${ACCENT.green}">✓</span>` : ""}</a>`;
  };

  return `<div style="max-width:min(680px,100%)">
    ${back}
    <div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">
      <span style="font-size:${SIZE.body};font-weight:600">${all ? "The whole script is in your voice" : "Recording the script"}</span>
      <span data-content style="font-size:${SIZE.meta};color:${C.ink45};font-variant-numeric:tabular-nums">${recN} of ${lines.length} lines · ${fmt(voiceS)} of your voice</span>
    </div>
    <div style="margin-top:10px;display:flex;gap:2px;align-items:center">${segs}</div>

    <div style="margin-top:22px;display:flex;gap:10px;align-items:baseline;flex-wrap:wrap">
      <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">Act ${line.act + 1} · ${esc(line.sectionTitle)}</span>
      <span data-content style="font-size:${SIZE.meta};color:${C.ink32}">line ${line.inSection + 1} of ${line.ofSection} in this section</span>
      <span data-content style="margin-left:auto;font-size:${SIZE.meta};color:${C.ink45};font-variant-numeric:tabular-nums">shot ${line.block.dur}s</span>
    </div>

    <div style="margin-top:14px">${near(at - 1, "‹")}</div>
    <div class="booth-line" style="margin:14px 0;font-size:26px;line-height:1.45;font-weight:500;letter-spacing:-0.01em;text-wrap:pretty">${boothWords(line.block.sound.text)}</div>
    <div>${near(at + 1, "›")}</div>

    ${
      mine.length
        ? `<div style="margin-top:18px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <span style="font-size:${SIZE.meta};color:${ACCENT.green}">Recorded</span>
            <audio controls preload="none" src="/media/${esc(mine[0].r2Key)}" style="flex:1 1 220px;min-width:min(200px,100%);height:32px"></audio>
          </div>${heard(mine[0])}`
        : ""
    }
    ${recorder(d.projectId, line.ref, recorded)}
  </div>`;
}
