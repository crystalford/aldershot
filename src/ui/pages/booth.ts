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
 *
 * THE CAMERA (18 Dec). "Camera + mic" beside Record shows you before you
 * record, with the count over the picture and the line under it as a
 * prompter. The take is then video, and it is the shot's picture
 * (src/film-player.ts), with the same file as the voice.
 */
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm, FilmPlan } from "../../film-plan.ts";
import type { BlockRef } from "../../film-needs.ts";
import { fitSays, lineKey, linesOf, takesOf, type FilmTake } from "../../film-takes.ts";
import { fmt } from "../../rules.ts";
import { WORDS_PER_S } from "../../film-plan.ts";
import { isFilmed, TAKE_LAYOUT_FIRST, TAKE_LAYOUTS, type TakeLayout } from "../../film-takes.ts";
import { clipBar } from "./film-shot.ts";

/** The two ways to record a line, as the canvas names them (Editor.dc.html, `recModes`). */
export const REC_MODES = [
  ["cam", "Camera + mic"],
  ["mic", "Mic only"],
] as const;
/** Under the camera's picture when nothing is written to read: the canvas's words for a beat with no script. A film's line always has words, so this is for a line emptied after it was planned. */
export const PROMPTER_EMPTY = "Nothing written — go off the cuff. The script is only for you; it isn't burned in.";
/** Said under a filmed take once it is kept. */
export const FILMED_SAYS = "Filmed. This is the shot's picture now.";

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

/**
 * THE CAMERA (the canvas's recording view, Editor.dc.html: `camRef`,
 * `recPrompter`, `recCount`). Off until "Camera + mic" is chosen, and that
 * choice is kept by the browser, so the next line opens with the camera on.
 * The picture is mirrored, as a camera pointed at you always is; the take is
 * not. The count-in is drawn over it, the line runs under it as a prompter,
 * lighting at the film's pace, and a red mark says it is recording.
 */
function camera(text: string): string {
  return `<div class="booth-cam" hidden style="position:relative;margin-bottom:12px;aspect-ratio:16/9;border-radius:${RADIUS.card};overflow:hidden;background:#000">
    <video class="booth-cam-v" muted playsinline autoplay style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)"></video>
    <div class="booth-cam-count" hidden style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(8,8,10,0.55)"><span data-content style="font-size:72px;font-weight:600;letter-spacing:-0.04em;color:${C.ink};font-variant-numeric:tabular-nums"></span></div>
    <div class="booth-cam-rec" hidden style="position:absolute;top:12px;left:12px;display:flex;align-items:center;gap:7px;padding:4px 9px;border-radius:99px;background:rgba(0,0,0,0.55)">
      <span style="width:7px;height:7px;border-radius:50%;background:${ACCENT.red};animation:blip 1.1s ease-in-out infinite"></span>
      <span style="font-size:${SIZE.meta};font-weight:600;color:${C.ink};font-variant-numeric:tabular-nums">REC <span class="booth-cam-clock" data-content>0:00</span></span>
    </div>
    <div style="position:absolute;left:0;right:0;bottom:0;padding:22px 18px 14px;background:linear-gradient(180deg,rgba(0,0,0,0),rgba(0,0,0,0.72))">
      <div class="booth-prompter" style="font-size:15.5px;line-height:1.5;font-weight:500;color:${C.ink};text-wrap:pretty;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${text.trim() ? boothWords(text) : `<span data-content>${esc(PROMPTER_EMPTY)}</span>`}</div>
    </div>
  </div>`;
}

/**
 * HOW IT SITS IN THE CUT (the canvas's recording view, `recLayouts`): under
 * the controls once the camera is on, or when the line has a filmed take.
 * On a line with one, pressing a way changes that take (a form, so it works
 * without the page's script); otherwise it is how the next take will sit, and
 * the browser keeps it. The camera's picture moves to show it.
 */
function layoutPicker(projectId: string, line: BlockRef, sits: TakeLayout | null): string {
  const on = sits ?? TAKE_LAYOUT_FIRST;
  return `<div class="booth-layout" data-has-take="${sits ? 1 : 0}"${sits ? "" : " hidden"} style="margin-top:14px">
    <div style="font-size:10.5px;font-weight:600;letter-spacing:.09em;color:${C.ink45}">HOW IT SITS IN THE CUT</div>
    <form method="post" action="/p/${esc(projectId)}/film/booth/layout" style="margin-top:8px;display:flex;gap:5px;flex-wrap:wrap">
      <input type="hidden" name="line" value="${esc(lineKey(line))}">
      ${TAKE_LAYOUTS.map(([k, n]) => `<button type="submit" name="layout" value="${k}" class="rec-layout" data-layout="${k}" aria-pressed="${k === on}" style="font-size:11.5px;font-weight:500;padding:5px 11px;border-radius:5px;border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap;background:${k === on ? "rgba(236,236,241,0.14)" : "#1A1A1F"};color:${k === on ? C.ink : "rgba(236,236,241,0.6)"}">${esc(n)}</button>`).join("")}
    </form>
  </div>`;
}

function recorder(projectId: string, line: BlockRef, recorded: boolean, text: string, sits: TakeLayout | null): string {
  const bar = `<div class="rec-bar" style="width:3px;height:3px;border-radius:99px;background:rgba(236,236,241,0.5);flex:none"></div>`;
  const mode = (k: string, name: string) =>
    `<button type="button" class="rec-mode" data-mode="${k}" aria-pressed="${k === "mic"}" style="font-size:${SIZE.meta};padding:5px 10px;border-radius:${RADIUS.button};border:none;cursor:pointer;font-family:${FONT.ui};background:${k === "mic" ? C.pill : "transparent"};color:${k === "mic" ? C.ink : C.ink45}">${esc(name)}</button>`;
  return `<div class="blk-rec film-rec" data-count-in="${COUNT_IN}" data-wps="${WORDS_PER_S}" data-record-to="/api/films/${esc(projectId)}/takes?line=${encodeURIComponent(lineKey(line))}" style="margin-top:18px">
    ${camera(text)}
    <div class="rec-idle" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <button class="blk-record" style="font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.card};background:${recorded ? C.pill : C.ink};color:${recorded ? C.ink : C.canvas};border:none;cursor:pointer;font-family:${FONT.ui};white-space:nowrap">${recorded ? "Another take" : "Record it"}</button>
      <span role="group" aria-label="What to record" style="display:inline-flex;gap:2px;padding:2px;border-radius:${RADIUS.button};background:${C.surface}">${REC_MODES.map(([k, n]) => mode(k, n)).join("")}</span>
    </div>
    ${layoutPicker(projectId, line, sits)}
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
      mine.length && isFilmed(mine[0])
        ? `<div class="clip-player booth-filmed" style="margin-top:18px;max-width:420px">
            <video playsinline preload="metadata" src="/media/${esc(mine[0].r2Key)}" style="display:block;width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:${RADIUS.card};background:#000"></video>
            ${clipBar(mine[0].durMs ? fmt(mine[0].durMs / 1000) : "0:00")}
          </div>
          <div style="margin-top:8px;font-size:${SIZE.meta};color:${ACCENT.green}">${esc(FILMED_SAYS)}</div>${heard(mine[0])}`
        : mine.length
        ? `<div style="margin-top:18px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <span style="font-size:${SIZE.meta};color:${ACCENT.green}">Recorded</span>
            <audio controls preload="none" src="/media/${esc(mine[0].r2Key)}" style="flex:1 1 220px;min-width:min(200px,100%);height:32px"></audio>
          </div>${heard(mine[0])}`
        : ""
    }
    ${recorder(d.projectId, line.ref, recorded, line.block.sound.text, mine.length && isFilmed(mine[0]) ? mine[0].layout ?? "full" : null)}
  </div>`;
}
