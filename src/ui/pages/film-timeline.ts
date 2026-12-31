/**
 * THE TIMELINE LENS (decision 70, the third of the three views the owner was
 * shown): the film along a line of time. A strip of its pictures, each as
 * wide as it is long, and under it the voice: a block where somebody
 * speaks, a gap where nobody does, with the playhead through both.
 *
 * WHY IT IS HERE AT ALL. The product began by saying the timeline is the
 * engine room and not the interface. The owner, 24 Dec 2026, looking at the
 * three views: "I know that we started off by saying the timeline gone, but
 * obviously that's something inescapable in a way. And some people are used
 * to that, so they probably want that view". It is one way of seeing the
 * film, beside the Storyboard and the Script. A press on it moves the
 * playhead; and since 28 Dec the shot that is on has edges to pull
 * (src/ui/pages/film-edges.ts, decision 147), each of them something the
 * script already says, so the film is still made from its script (invariant 1).
 *
 * THE SAME TWO THINGS as the Storyboard (src/ui/pages/film-board.ts). A
 * picture is a frame of the film; here a told section's picture is several
 * frames along its stretch, each the scene drawn at that moment, which is
 * what a filmstrip is. One that is missing is a dashed frame. A voice is its
 * strip: bars once recorded, a dotted rule with a red mark while it is not.
 *
 * The line that is on is said large beside the player, with its Record. One
 * panel a shot is on the page and the player shows the one that is on
 * (`data-now-for`, src/ui/pages/film-player.ts), as it lights the stretch
 * of the strip that is on (`.film-shot`).
 */
import { onScreenS } from "../../film-pace.ts";
import { C, HUE, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedBlock, ComputedFilm, ComputedSection } from "../../film-plan.ts";
import { pictureNeed } from "../../film-needs.ts";
import { fmt } from "../../rules.ts";
import { ADD_CLIP, ADD_PICTURE, A_RECORDING, CLIP_SOUND, IN_CLIP, NEEDS_CLIP, NEEDS_PICTURE, ON_SCREEN, cardsOf, isSaid, quietSays, sceneFrameAt, shotThumb, unvoiced, voiceStrip, shows } from "./film-board.ts";
import { wayTile } from "./film-arriving.ts";
import type { ScriptWith } from "./film-lenses.ts";
import { PX_PER_S, type Grip } from "../../film-edge.ts";
export { PX_PER_S };
import type { PlayShot } from "../../film-player.ts";
import { montageCuts } from "../../film-montage.ts";
import { edgeBar, edgeData } from "./film-edges.ts";

export const TIME_PICTURE = "Picture", TIME_VOICE = "Voice", RECORD_LINE = "Record this line", RECORD_AGAIN = "Record it again", NEXT_LINE = "Next line", NEXT_RECORDED = "Next line, already recorded";
/** A frame on the strip is this wide at the strip's height, and a strip is taken to be this wide when the frames a picture gets are counted. */
const FRAME_W = 139, STRIP_W = 1100;

interface Shot { s: ComputedSection; i: number; b: ComputedBlock; at: string }
const shotsOf = (film: ComputedFilm): Shot[] => film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, i, b, at: `${s.id}:${i}` })));
const part = (n: number, of: number): string => `${((n / Math.max(of, 0.001)) * 100).toFixed(3)}%`;

/** How many frames a picture this long gets on the strip: enough to fill its stretch at a frame's own shape, and one over, since the strip may be wider than it is taken to be. The last is cut by the stretch's edge, as on a strip of film. */
export const framesFor = (dur: number, total: number): number => Math.max(1, Math.min(14, Math.ceil((dur * Math.max(PX_PER_S, STRIP_W / Math.max(total, 1))) / FRAME_W) + 1));

/**
 * BESIDE THE PLAYER: the shot that is on, as its line. One panel a shot; the
 * player shows the one whose shot is on.
 */
export function timeSide(projectId: string, film: ComputedFilm, music: boolean, first: string): string {
  const all = shotsOf(film), lines = all.filter((x) => x.b.sound.mode === "vo" && x.b.sound.text.trim() && !x.b.sound.voiced);
  const small = `font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}`;
  return all
    .map((x, k) => {
      const { b, at } = x, mode = b.sound.mode, text = b.sound.text.trim(), said = isSaid(b), mine = lines.indexOf(x);
      const toRecord = unvoiced(b) && mine >= 0;
      const booth = `/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(at)}`;
      const where = mine >= 0 ? `Line ${mine + 1} of ${lines.length}, at ${fmt(Math.floor(b.startS))}` : said ? `${mode === "sync" ? IN_CLIP : A_RECORDING}, at ${fmt(Math.floor(b.startS))}` : mode === "words" ? `${ON_SCREEN}, at ${fmt(Math.floor(b.startS))}` : `At ${fmt(Math.floor(b.startS))}`;
      const next = all.slice(k + 1).find((y) => lines.includes(y));
      return `<div class="tl-line${at === first ? " is-now" : ""}" data-now-for="${esc(at)}">
        <div data-content style="${small}">${esc(where)}</div>
        ${said ? `<div class="tl-big" data-content${mine >= 0 ? "" : ` style="font-size:18px;line-height:1.45;font-weight:400;color:rgba(236,236,241,0.86)"`}>${mine >= 0 ? esc(text) : `“${esc(text)}”`}</div>` : `<div class="tl-big" data-content style="color:${C.ink45}">${esc(mode === "sync" ? CLIP_SOUND : quietSays(b.dur, mode, music))}</div>`}
        ${mine >= 0 ? `<div style="max-width:260px;color:${toRecord ? C.ink32 : HUE.voice}">${voiceStrip(text, !toRecord)}</div>` : ""}
        ${mine >= 0 ? `<div style="margin-top:14px">${toRecord
            ? `<a data-record href="${booth}" style="display:inline-flex;align-items:center;gap:10px;height:42px;padding:0 18px 0 15px;border-radius:999px;background:${C.surface};box-shadow:inset 0 0 0 1.5px rgba(245,70,81,0.7);font-size:${SIZE.body};font-weight:600;color:${C.ink};text-decoration:none"><span style="width:12px;height:12px;border-radius:50%;background:${HUE.red}"></span>${RECORD_LINE}</a>`
            : `<a data-record href="${booth}" style="display:inline-flex;align-items:center;height:34px;padding:0 14px;border-radius:999px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);font-size:${SIZE.secondary};font-weight:600;color:${C.ink};text-decoration:none">${RECORD_AGAIN}</a>`}</div>` : ""}
        ${next ? `<div style="margin-top:18px;padding-top:12px;border-top:1px solid ${C.hairline};${small}">${unvoiced(next.b) ? NEXT_LINE : NEXT_RECORDED}<div data-content style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.45;color:${C.ink70}">${esc(next.b.sound.text.trim())}</div></div>` : ""}
      </div>`;
    })
    .join("");
}

/** The ruler's marks: a tick every `tick` seconds and a time every `say`, by how long the film is. */
export const rulerOf = (total: number): { tick: number; say: number } => (total <= 300 ? { tick: 10, say: 30 } : total <= 1800 ? { tick: 30, say: 120 } : { tick: 60, say: 300 });

/** How many pictures the strip under the player has: the film at even moments, as a strip of film is, each about the shape of the film. */
export const STRIP_PICTURES = 10;
export const OPEN_TIMELINE = "Open the timeline";
/** THE WHOLE FILM UNDER THE PLAYER (decision 207): its pictures, a mark for each shot, and the playhead. Pressed, the film goes there. The Timeline is this with everything that can be pulled. */
export function filmStrip(film: ComputedFilm, playing: readonly PlayShot[], first: string): string {
  const total = Math.max(film.totalS, 1), shots = playing.filter((s) => s.section);
  if (!shots.length) return "";
  const at = (t: number): PlayShot => shots.filter((s) => s.startS <= t).at(-1) ?? shots[0];
  const pics = Array.from({ length: STRIP_PICTURES }, (_, k) => `<span class="fs-pic" data-content>${shotThumb(at(((k + 0.5) / STRIP_PICTURES) * total))}</span>`).join("");
  const marks = shotsOf(film).map(({ b, at: key }) => `<i data-now-for="${esc(key)}"${unvoiced(b) ? ' data-kind="line"' : ""}${key === first ? ' class="is-now"' : ""} style="left:${part(b.startS, total)};width:${part(onScreenS(b), total)}"></i>`).join("");
  return `<div class="film-strip" id="film-strip">
    <div class="tl-in" data-seek-total="${total}" title="Press to go there"><div class="fs-pics">${pics}</div><div class="fs-marks">${marks}</div><span class="tl-head" aria-hidden="true"></span></div>
  </div>`;
}

/** Several clips one after another under a line: each its own stretch of the tile, with its own picture. */
function cutsOf(p: PlayShot | undefined): string {
  if (!p?.montage || p.montage.together || p.scene || p.montage.cuts.length < 2) return "";
  const starts = montageCuts(p.dur, p.montage.cuts.length, p.montage.edges);
  return starts.map((s, k) => `<span class="tl-cut" style="left:${part(s, p.dur)};width:${part((starts[k + 1] ?? p.dur) - s, p.dur)}">${shotThumb({ ...p, montage: { ...p.montage!, cuts: [p.montage!.cuts[k]] } })}</span>`).join("");
}

/** UNDER THE PLAYER, the width of the page: the ruler, the strip of pictures, the voice, and the playhead. */
export function timeTracks(projectId: string, film: ComputedFilm, w: ScriptWith, first: string, grips: Grip[] = []): string {
  const total = Math.max(film.totalS, 1);
  const { tick, say } = rulerOf(total);
  let ruler = "";
  for (let s = 0; s <= total; s += tick) ruler += `<i style="left:${part(s, total)}"></i>${s % say === 0 ? `<span data-content style="left:${part(s, total)}${s > total * 0.95 ? ";transform:translateX(-100%);padding:0 5px 0 0" : ""}">${fmt(s)}</span>` : ""}`;
  const tiles = film.sections
    .flatMap((s) => cardsOf(s, w.shots).map((idx) => {
      const at = (i: number) => `${s.id}:${i}`;
      const firstB = s.blocks[idx[0]], p = w.shots.get(at(idx[0])), stage = w.shots.get(at(0))?.stage;
      const dur = idx.reduce((a, i) => a + onScreenS(s.blocks[i]), 0);
      const clipI = idx.find((i) => s.blocks[i].sound.mode === "sync"), lead = clipI ?? idx[0], leadB = s.blocks[lead], leadP = w.shots.get(at(lead));
      const frame = sceneFrameAt(stage, leadP), missing = pictureNeed(leadB) === "empty";
      const wants = leadB.sound.mode === "sync" ? frame?.empty ?? NEEDS_CLIP : leadB.picture.what.trim() || NEEDS_PICTURE;
      const n = framesFor(dur, total), way = w.ways?.get(at(lead));
      /* Its clip is on its way: the tile says where it is, as the storyboard's card does. */
      const coming = way?.clip && !shows(leadP) && !p?.scene ? way : undefined;
      const inner = coming
        ? wayTile(coming)
        : missing
        ? `<a data-add href="/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(at(lead))}" title="${esc(wants)}" style="font-size:${SIZE.meta};font-weight:600;padding:6px 11px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};text-decoration:none;white-space:nowrap">${leadB.sound.mode === "sync" ? ADD_CLIP : ADD_PICTURE}</a>`
        : `<span class="tl-under film-thumb" data-content>${idx.length === 1 ? cutsOf(leadP) || shotThumb(leadP, frame) : shotThumb(leadP, frame)}</span>${
            /* A told section's stretch of the strip is the scene at moments along it, drawn by the engine that plays it; a clip that is in shows itself (decision 87). */
            p?.scene && !(frame?.clip && leadP?.clip) ? `<span class="tl-frames">${Array.from({ length: n }, (_, k) => `<canvas data-scene-frame data-key="${esc(p.scene!.key)}" data-at="${(p.scene!.at + (dur * (k + 0.5)) / n).toFixed(2)}" width="320" height="180" hidden></canvas>`).join("")}</span>` : ""
          }`;
      /* Each shot's own stretch of the tile: what the player lights. */
      let t = 0;
      const marks = idx.map((i) => { const m = `<i class="film-shot" data-shot="${esc(at(i))}" style="left:${part(t, dur)};width:${part(onScreenS(s.blocks[i]), dur)}"></i>`; t += onScreenS(s.blocks[i]); return m; }).join("");
      return `<div class="tl-tile${coming ? " tl-way" : missing ? " tl-gap" : ""}"${coming ? ` title="${esc(coming.says)}"` : ""} style="left:${part(firstB.startS, total)};width:${part(dur, total)}">${inner}${marks}</div>`;
    }))
    .join("");
  const voice = shotsOf(film)
    .filter((x) => isSaid(x.b) || x.b.sound.mode === "sync")
    .map(({ b, at }) => {
      const mode = b.sound.mode, text = b.sound.text.trim();
      const kind = mode === "sync" ? "clip" : b.sound.voiced ? "recording" : unvoiced(b) ? "line" : "recorded";
      /* A clip that isn't in yet has no sound to draw. */
      const on = kind === "recorded" || kind === "recording" || (kind === "clip" && pictureNeed(b) === "done");
      return `<div class="tl-v${at === first ? " is-now" : ""}" data-now-for="${esc(at)}" data-kind="${kind}" title="${esc(text || CLIP_SOUND)}" style="left:${part(b.startS, total)};width:${part(b.dur, total)}">${voiceStrip(text, on)}</div>`;
    })
    .join("");
  return `<div class="tl" style="--s:${Math.round(total)}">
    ${edgeBar()}${edgeData(grips)}
    <div class="tl-scroll">
      <div class="tl-in" data-seek-total="${total}" style="min-width:${Math.round(total * PX_PER_S)}px">
        <div class="tl-ruler">${ruler}</div>
        <div class="tl-lab">${TIME_PICTURE}</div>
        <div class="tl-film">${tiles}</div>
        <div class="tl-lab">${TIME_VOICE}</div>
        <div class="tl-voice">${voice}</div>
        <span class="tl-head" aria-hidden="true"></span>
      </div>
    </div>
  </div>`;
}
