/**
 * THE PLAYER — the canvas's Now column (design/canvas Studio.dc.html): what's
 * playing, the picture, what you hear as words, and the controls. The film,
 * start to finish, so a scene's last need — "Play it once, start to finish" —
 * has a way to be met.
 *
 * WHAT IT PLAYS is src/film-player.ts's, built on the server from the
 * computed film and handed over as data. The page's script moves a clock
 * through it and shows whichever shot the clock is in. The drawings are
 * drawn by the drawing code the server uses (src/sketch.ts, drawingEngine),
 * and the shot at a time is found by the same function the server tests
 * (`shotAt`) — both sent as their own source, as the walk-through's moving
 * drawing is (sketch.ts, drawingMotion), so the page can't play a film the
 * server would not.
 *
 * WITHOUT THE SCRIPT, the first shot is shown, still, as it stands at its
 * end. The controls need the script; everything else on the page doesn't.
 *
 * SOUND: your take plays under its shot, from where the clock is in it; a
 * line not yet recorded shows its words arriving at the canvas's pace and
 * plays nothing. Autoplay rules mean nothing sounds until Play is pressed.
 *
 * ON TOP OF THE PICTURE, by the film-wide rules (src/film-wide.ts), each as
 * the canvas draws it (`overlayVals`): the credit line bottom right; the
 * captions, as the file has them; and the dissolve,
 * black over the picture that clears in 0.8 seconds, on the first shot of a
 * section. Within a section a shot cuts in. The server says which shots get
 * which (src/film-player.ts); the script only draws them.
 */
import { pageMarks } from "../../film-page.ts";
import { whyRough } from "../../film-rough.ts";
import { goneBack, PICKED, picked } from "../../film-cutout.ts";
import { markSvg, MARK_FONT } from "../../film-mark.ts";
import { volAt } from "../../film-layers.ts";
import { MUSIC_OUT_S, MUSIC_RAMP_S, musicLevel } from "../../film-music.ts";
import { C, FONT, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { fmt } from "../../rules.ts";
import { drawingEngine, drawingSvg, emptyFrameSvg, stillAt, youSvg } from "../../sketch.ts";
import { REEL_MOST_S, reelItems, reelNext, reelSeconds, isGenerated, kineticAt, playTotal, READ_BAND, READ_DIM, stillMove, reelView, shotAt, type PlayShot, DISSOLVE_DEPTH, DISSOLVE_S, LOOP_HOLD_S, LOOP_TURN_S } from "../../film-player.ts";
import { holdAt } from "../../face-lock.ts";
import { RAMP_LOOK, rampMarks, rampStage } from "../../film-ramp.ts";
import { BEEP_HZ, BEEP_LEVEL, BEEP_S, MONTAGE_LOOK, montageCuts, montageMarks } from "../../film-montage.ts";
import { GLOBE_PAGE, globeEngine } from "../../globe.ts";
import { DEPTH_PAGE, depthEngine } from "../../depth-move.ts";
import { TABLE_PAGE, tableEngine } from "../../photo-table.ts";
import { sceneEngine } from "../../scene.ts";
import { scoreEngine } from "../../scene-score.ts";
import { filmSounds } from "../../film-underscore.ts";
import { SCENE_FACES } from "../../film-staged.ts";
import { FILM_FONT_CSS } from "../fontfaces.ts";
import { CAPS_AT, type CapsLook, shotCues } from "../../film-captions.ts";
import { SMEAR, crossAt } from "../../film-cross.ts";
import { STUTTER_FRAMES, STUTTER_PLAYS, stutterAt } from "../../film-stutter.ts";
import { goneAt } from "../../film-fade.ts";
import { SOFT_WIDE, softnessAt } from "../../film-soft.ts";
import { FILLS_FROM, fitPlace } from "../../film-frame.ts";
import { colourAt } from "../../film-tone.ts";
import { BIG_FROM } from "../film-room.ts";
import { OPEN_TIMELINE, RECORD_AGAIN, RECORD_LINE } from "./film-timeline.ts";
import { atMoment } from "./look.ts";
import { phoneChain, PHONE_HZ } from "../../phone-speaker.ts";
import { dataWords, OVER_OPEN } from "../../film-title.ts";
import type { FinishName } from "../../film-finish.ts";
import { signSvg } from "../../film-sign.ts";
import { GRAIN_SVG, houseAsks, housePlan, type HousePlan } from "../../house.ts";



/** A framed shot's inside: what it shows, and for a find, where it is. */
function framed(sh: PlayShot): string {
  const find = sh.find
    ? `<a href="${esc(atMoment(sh.find.url, sh.find.atS))}" target="_blank" rel="noopener" style="display:block;margin-top:1.4cqw;font-size:2.6cqw;color:rgba(236,236,241,0.7);text-decoration:none"><span data-content>${esc(sh.find.source)}</span> · Open it at <span data-content>${fmt(Math.floor(sh.find.atS))}</span> &nearr;</a>`
    : "";
  return `<div data-content style="font-size:3.4cqw;line-height:1.4;color:rgba(236,236,241,0.6)">${esc(sh.what)}</div>${find}`;
}


/** What a finish that isn't the house's lays over the stage: the glow, a blurred and brighter copy of what is under it, and the tint, which is added to the dark and hardly at all to the light. The encoder's are the same two sums (container/render.mjs). */
function finishLayers(h: HousePlan): string {
  const { u, v } = h.shadows, c = [1.402 * v, -0.344 * u - 0.714 * v, 1.772 * u].map((n) => Math.max(0, Math.round(n))), over = "position:absolute;inset:0;pointer-events:none";
  return `${h.glow ? `<div class="now-glow" aria-hidden="true" style="${over};-webkit-backdrop-filter:blur(1.6cqw) brightness(${h.glow.light});backdrop-filter:blur(1.6cqw) brightness(${h.glow.light});opacity:${h.glow.over}"></div>` : ""}${c.some(Boolean) ? `<div class="now-tint" aria-hidden="true" style="${over};mix-blend-mode:screen;background:rgb(${c.join(",")})"></div>` : ""}`;
}

/**
 * One player. The film page's is the only one on its page (`#now`); Scene by
 * scene puts two side by side, named for what they show and sharing a
 * `pair`, so they play in step (src/ui/pages/film-scenes.ts).
 */
/** A line of the narrator's that can be recorded: said, and not lent by a video of theirs. The same as the recorder reads through. */
const sayable = (s: PlayShot): boolean => s.look !== "credits" && s.sound.mode === "vo" && !s.voice && Boolean((s.sound.text || "").trim());
export function renderNow(projectId: string, shots: PlayShot[], filmS: number, o: { id?: string | null; name?: string; sub?: string; pair?: string; ring?: string; scenes?: number; music?: string | null; house?: boolean; /** Each section's title, a rule of its own (decision 279). Absent goes with the house look. */ sections?: boolean; /** Which finish the house look is in (src/film-finish.ts). */ finish?: FinishName; /** How the captions look (src/film-captions.ts). */ caps?: CapsLook; /** The name in the corner (src/film-sign.ts). */ sign?: string; /** The music made for the film, and the sounds of its cuts (src/film-underscore.ts). */ score?: boolean; touches?: boolean; /** The film ends by running back into its start (the loop rule): the player holds at the end and plays again. */ loop?: boolean; /** Something of the page's own under the player, which stays beside the film with it. */ under?: string } = {}): string {
  const id = o.id === undefined ? "now" : o.id;
  /* How many scenes the film has, for "Section N of M": the shots' own, unless a player shows only some of them. */
  const scenes = o.scenes ?? new Set(shots.filter((s) => s.section).map((s) => s.section)).size;
  if (!shots.length) return "";
  /* The credits at the end play after the film's last shot. */
  const totalS = Math.max(filmS, playTotal(shots));
  const first = shots[0];
  const words = first.sound.text;
  /* The house look (src/house.ts), the same SVG the encoder lays over the file: the finish over the stage, a grain, and each section's chapter mark. */
  const asks = houseAsks({ house: o.house, sections: o.sections ?? o.house, finish: o.finish }), house = asks ? housePlan(shots, { music: Boolean(o.music), font: FONT.ui, ...asks }) : null;
  const sounds = o.score || o.touches ? filmSounds(shots, { score: Boolean(o.score), track: Boolean(o.music), touches: Boolean(o.touches) }) : {};
  /* The film has shots a browser can only play roughly (src/film-looks.ts), and this is its own player. */
  const rough = id === "now" && shots.some((x) => whyRough(x));
  const poster = first.drawing ? drawingSvg(first.drawing, stillAt(first.dur), first.dur) : emptyFrameSvg();
  const button = (cls: string, title: string, label: string, primary = false) =>
    `<button type="button" class="${cls}" title="${esc(title)}" aria-label="${esc(title)}" style="flex:none;width:${primary ? 34 : 30}px;height:${primary ? 34 : 30}px;border-radius:${primary ? 7 : 6}px;border:none;background:${primary ? C.ink : "#17171B"};color:${primary ? C.canvas : C.ink};display:flex;align-items:center;justify-content:center;font-family:inherit;font-size:12px;cursor:pointer">${label}</button>`;
  return `<aside class="film-now"${id ? ` id="${esc(id)}"` : ""}${o.pair ? ` data-pair="${esc(o.pair)}"` : ""} data-project="${esc(projectId)}">
    <div class="now-top" style="display:flex;gap:8px;align-items:baseline;font-size:10.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6);white-space:nowrap;overflow:hidden">
      <span style="font-weight:600;font-size:12px;color:${C.ink}">${esc(o.name ?? "Now")}</span>${o.sub ? `<span data-content style="color:rgba(236,236,241,0.6)">${esc(o.sub)}</span>` : ""}
      <span class="now-where" data-content style="color:rgba(236,236,241,0.62);overflow:hidden;text-overflow:ellipsis">${esc(first.sceneTitle)}</span>
      <span class="now-state">paused</span>
    </div>
    <div class="now-theatre">
    <div class="now-frame" style="margin-top:10px;position:relative;aspect-ratio:16/9;container-type:inline-size;overflow:hidden;border-radius:10px;background:#0B0B0E;box-shadow:inset 0 0 0 1px ${o.ring ?? "rgba(255,255,255,0.08)"}">
      <div class="now-pic" style="position:absolute;inset:0;opacity:${first.faint ? 0.4 : 1}${o.house && house && o.finish ? `;filter:${house.css}` : ""}">
        <div class="now-draw"${first.look === "drawing" ? "" : " hidden"} style="position:absolute;inset:0">${poster}</div>
        <img class="now-img" alt=""${first.look === "picture" && first.image ? ` src="${esc(first.image)}"` : " hidden"} style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform-origin:50% 50%">
        <canvas class="now-globe" width="${GLOBE_PAGE.w}" height="${GLOBE_PAGE.h}"${first.look === "globe" ? "" : " hidden"} style="position:absolute;inset:0;width:100%;height:100%"></canvas>
        <canvas class="now-deep" width="${DEPTH_PAGE.w}" height="${DEPTH_PAGE.h}" hidden style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></canvas>
        <video class="now-clip" muted playsinline preload="metadata"${first.look === "clip" && first.clip ? ` src="${esc(first.clip.src)}"` : " hidden"} style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000"></video>
        <video class="now-spare" muted playsinline preload="auto" hidden style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000"></video>
        <div class="now-tiles" hidden style="position:absolute;inset:0;overflow:hidden;background:#000"></div>
        <canvas class="now-back" width="640" height="360" hidden style="position:absolute;inset:0;width:100%;height:100%"></canvas>
        ${CUT_STAGE}
        <div class="now-title"${first.title || first.over ? "" : " hidden"} style="position:absolute;inset:0;z-index:2;pointer-events:none">${dataWords(first.title ?? (first.over ? OVER_OPEN + first.over + "</svg>" : ""))}</div>
        ${shots.some((x) => x.stage) ? `<style>${FILM_FONT_CSS}</style><canvas class="now-scene" width="960" height="540" hidden style="position:absolute;inset:0;z-index:1;width:100%;height:100%;object-fit:cover"></canvas>` : ""}
        ${youSvg("now-you", first.look !== "you")}
        <div class="now-framed"${first.look === "framed" || ((first.look === "ghost" || first.look === "hold") && !first.kinetic) ? "" : " hidden"} style="position:absolute;left:14%;top:12%;width:72%;aspect-ratio:16/9;border-radius:1cqw;background:${first.look === "framed" ? "#121216" : "transparent"};border:1.5px ${first.look === "framed" ? "solid" : "dashed"} rgba(236,236,241,0.5);overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 6%;text-align:center">${framed(first)}</div>
        <div class="now-soft" hidden style="position:absolute;inset:0;z-index:1;pointer-events:none"></div>
        <div class="now-gone" hidden style="position:absolute;inset:0;z-index:1;pointer-events:none"></div>
      </div>
      ${shots.some((x) => x.leave || x.enter) ? `<canvas class="now-inside" width="960" height="540" hidden style="position:absolute;inset:0;z-index:1;width:100%;height:100%;pointer-events:none"></canvas>${SMEAR}` : ""}
      <div class="now-inset" hidden style="position:absolute;overflow:hidden;background:#15151A;pointer-events:none"><video muted playsinline preload="metadata" style="display:block;width:100%;height:100%;object-fit:cover"></video></div>
      <div class="now-roll" data-content hidden style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1cqw;padding:0 10%;text-align:center;font-size:3cqw;line-height:1.4;color:rgba(236,236,241,0.8)"></div>
      <div class="now-credit" data-content${first.credit ? "" : " hidden"} style="position:absolute;right:3%;bottom:4%;max-width:60%;font-size:2.2cqw;color:rgba(236,236,241,0.8);text-shadow:0 1px 3px rgba(0,0,0,0.9);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none">${esc(first.credit ?? "")}</div>
      <div class="now-who" data-content${first.speaker ? "" : " hidden"} style="position:absolute;left:0;right:0;bottom:0;padding:9% 5.8% ${first.speaker?.up ? "26%" : "15%"};background:linear-gradient(transparent,rgba(0,0,0,0.7));color:#ECECF1;pointer-events:none"><div style="font-size:2.9cqw;font-weight:600;line-height:1.25">${esc(first.speaker?.name ?? "")}</div><div style="font-size:1.7cqw;line-height:1.4;opacity:0.8">${esc(first.speaker?.sub ?? "")}</div></div>
      ${shots.some((x) => x.pieces?.length) ? `<div class="now-drawn" hidden style="position:absolute;inset:0;pointer-events:none"></div>` : ""}
      <div class="now-caps" data-up="${CAPS_AT[o.caps ?? "usual"].up * 100}%"${first.captions ? "" : " hidden"} style="position:absolute;left:10%;right:10%;bottom:${CAPS_AT[o.caps ?? "usual"].up * 100}%;text-align:center;pointer-events:none"><span data-content style="font-size:${CAPS_AT[o.caps ?? "usual"].size * 100}cqw;line-height:1.3;color:#FFFFFF;${o.caps === "quiet" ? "font-weight:400;opacity:0.88;text-shadow:0 0.1cqw 0.3cqw rgba(0,0,0,0.7)" : "font-weight:600;background:rgba(0,0,0,0.6);padding:0.3cqw 1cqw;box-decoration-break:clone;-webkit-box-decoration-break:clone"}">${esc(shotCues(first)[0]?.text ?? "")}</span></div>
      <div class="now-mark" data-content hidden style="position:absolute;inset:0;pointer-events:none"></div>
      <div class="now-note" data-content hidden style="position:absolute;inset:0;pointer-events:none"></div>
      ${rampStage("now-ramp")}
      <div class="now-kin" hidden style="position:absolute;inset:0;background:rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;padding:0 8%;text-align:center;pointer-events:none"><span data-content style="display:inline-block;font-size:6.4cqw;font-weight:600;line-height:1.2;letter-spacing:-0.02em;text-wrap:balance;color:#FFFFFF"></span></div>
      <div class="now-read-a" hidden style="position:absolute;left:0;right:0;top:0;background:rgba(0,0,0,${READ_DIM});pointer-events:none"></div>
      <div class="now-read-b" hidden style="position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,${READ_DIM});pointer-events:none"></div>
      <div class="now-black" style="position:absolute;inset:0;background:#000;opacity:0;pointer-events:none"></div>
      ${o.house && house && o.finish ? finishLayers(house) : ""}
      ${o.house && house ? `<div class="now-finish" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;background:url(&quot;data:image/svg+xml,${esc(encodeURIComponent(house.finish))}&quot;) center/100% 100% no-repeat"></div>${o.sign ? `<div data-sign aria-hidden="true" style="position:absolute;inset:0;pointer-events:none">${signSvg(o.sign)}</div>` : ""}<div class="now-grain" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;opacity:${o.finish ? Math.min(0.24, house.grain * 0.014).toFixed(3) : "0.07"};mix-blend-mode:overlay;background:url(&quot;data:image/svg+xml,${esc(encodeURIComponent(GRAIN_SVG))}&quot;)"></div>` : ""}${house ? `<div class="now-chapter" aria-hidden="true" style="position:absolute;inset:0;pointer-events:none;opacity:0"></div>` : ""}
      ${rough ? `<video class="now-done" muted playsinline preload="auto" hidden style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000"></video>`.repeat(2) : ""}
      <div class="now-label" data-content style="position:absolute;left:4%;top:5%;font-variant-numeric:tabular-nums;font-size:2.4cqw;color:${isGenerated(first) ? "#ECECF1" : "rgba(236,236,241,0.75)"};text-shadow:0 1px 3px rgba(0,0,0,0.6)${isGenerated(first) ? ";background:rgba(0,0,0,0.6);padding:0.4cqw 1.1cqw;border-radius:0.8cqw" : ""}">${esc(first.label)}</div>
      <button type="button" class="now-big" title="Play" aria-label="Play" style="position:absolute;right:4%;bottom:6%;width:10cqw;height:10cqw;border-radius:50%;border:none;background:rgba(236,236,241,0.92);color:#101013;display:flex;align-items:center;justify-content:center;font-size:3.6cqw;cursor:pointer;padding-left:0.5cqw">▶</button>
      <div class="now-embed" hidden style="position:absolute;inset:0;z-index:5;background:#000"></div>
    </div>
    <form class="now-say" hidden><textarea rows="2" maxlength="600" aria-label="What’s wrong here" placeholder="What’s wrong here? It goes on this shot."></textarea><div><button type="button" class="now-say-mic">Speak</button><span class="now-say-n" data-content></span><button type="button" class="now-say-no">Cancel</button><button type="submit" class="now-say-ok">Add it and go on</button></div></form>
    <div class="now-bar" hidden>
      <button type="button" class="now-bar-play" title="Play" aria-label="Play">▶</button>
      <input class="now-bar-at" type="range" min="0" max="${Math.round(totalS * 10) / 10}" step="0.1" value="0" aria-label="Where in the video">
      <span class="now-bar-clock" data-content>0:00 / ${fmt(Math.floor(totalS))}</span>
      <button type="button" class="now-bar-say">Say what’s wrong</button>
      <button type="button" class="now-bar-close">Close</button>
    </div>
    </div>
    <div class="now-saying" style="margin-top:12px;min-height:64px">
      <div class="now-says" data-content style="font-size:${SIZE.meta};font-weight:600;color:rgba(236,236,241,0.7)">${esc(first.sound.says)}</div>
      <div style="margin-top:4px;font-size:${first.sound.mode === "vo" ? "17px" : "13.5px"};line-height:1.4" class="now-words"><span class="now-shown" data-content style="color:rgba(236,236,241,0.7)">${esc(words)}</span><span class="now-rest" style="color:rgba(236,236,241,0.5)"></span></div>
    </div>
    <div class="now-keys" style="margin-top:12px;display:flex;align-items:center;gap:8px">
      ${button("now-prev", "Previous shot", "‹")}${button("now-play", "Play (space)", "▶", true)}${button("now-next", "Next shot", "›")}
      <button type="button" class="now-full" style="flex:none;height:30px;padding:0 11px;border-radius:6px;border:none;background:#17171B;color:${C.ink};font-family:inherit;font-size:12px;font-weight:600;cursor:pointer">Full screen</button>
      <button type="button" class="now-phone" aria-pressed="false" title="Plays it the way the small speaker in a phone would" style="flex:none;height:30px;padding:0 6px;border:none;background:none;color:${C.ink70};font-family:inherit;font-size:12px;font-weight:600;cursor:pointer">Hear it on a phone</button>
      <span class="now-clock" data-content style="margin-left:auto;font-size:11.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">0:00 / ${fmt(Math.floor(totalS))}</span>
    </div>
    ${rough ? `<div class="now-how" role="status" style="margin-top:10px;min-height:19px;font-size:13px;line-height:1.4;color:rgba(236,236,241,0.7)"><span class="now-how-says" data-content></span><button type="button" class="now-how-again" hidden style="margin-left:8px;padding:0;border:none;background:none;color:${C.ink};font:inherit;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer">See it finished</button></div>` : ""}
    <div class="now-place" style="margin-top:10px;display:flex;gap:10px;align-items:baseline">
    <div class="now-pos" data-content style="font-size:11px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">Section ${first.sceneN} of ${scenes}, shot ${first.shot} of ${first.shots}</div>
      <span style="margin-left:auto"></span>${id === "now" ? `<a data-lane href="/p/${esc(projectId)}/film?lens=timeline">${OPEN_TIMELINE}</a><a class="now-rec" href="/p/${esc(projectId)}/film/booth?line=${encodeURIComponent(`${first.section}:${first.shot - 1}`)}"${sayable(first) ? "" : " hidden"}>${first.sound.take ? RECORD_AGAIN : RECORD_LINE}</a>` : ""}
      <a class="now-edit" href="/p/${esc(projectId)}/film/shot?at=${encodeURIComponent(`${first.section}:${first.shot - 1}`)}" style="font-size:12px;font-weight:600;color:rgba(236,236,241,0.7);text-decoration:none">Edit this shot</a>
    </div>
    <script type="application/json" class="film-play"${id === "now" ? ' id="film-play"' : ""}>${JSON.stringify({ shots: shots.map((x) => ({ ...x, ...(x.find ? { find: { ...x.find, href: atMoment(x.find.url, x.find.atS) } } : {}), ...(x.captions ? { caps: shotCues(x) } : {}), ...(rough && whyRough(x) ? { rough: whyRough(x) } : {}) })), totalS, scenes, ...(o.music ? { music: { src: o.music, levels: shots.map(musicLevel), ramp: MUSIC_RAMP_S, out: MUSIC_OUT_S } } : {}), ...(Object.keys(sounds).length ? { scores: sounds } : {}), ...(house ? { house: { chapters: house.chapters, chapterS: house.chapterS, fadeS: house.fadeS } } : {}), ...(o.loop ? { loop: { hold: LOOP_HOLD_S, turn: LOOP_TURN_S } } : {}) }).replace(/</g, "\\u003c")}</script>
    ${o.under ?? ""}
  </aside>`;
}

/**
 * WHOEVER IS IN A CLIP, CUT OUT OF IT (src/film-cutout.ts): the clip again from
 * the cut-out video, then the words behind them, then them. All of it from one
 * video, so a moving arm and its edge are never a frame apart; the clip under
 * it keeps the time and the sound.
 */
const CUT_STAGE = `<video class="now-cut" muted playsinline preload="auto" style="position:absolute;width:1px;height:1px;opacity:0;pointer-events:none"></video><canvas class="now-round" hidden style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none"></canvas><div class="now-behind" data-content hidden style="position:absolute;inset:0;pointer-events:none"></div><canvas class="now-them" hidden style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none"></canvas>`;

/**
 * The player's script: the drawing engine and `shotAt` as their own source,
 * then a clock. No backticks inside the script body, and nothing
 * interpolated but those two functions and the font.
 */
export function playerScript(): string {
  return `<script type="module">
const __name = (f) => f;
const E = (${drawingEngine.toString()})();
const shotAt = ${shotAt.toString()};
const reelItems = ${reelItems.toString()};
const reelSeconds = ${reelSeconds.toString()};
const reelNext = ${reelNext.toString()};
const REEL_MOST_S = ${REEL_MOST_S};
const kineticAt = ${kineticAt.toString()};
const rampMarks = ${rampMarks.toString()};
const RAMP_LOOK = ${JSON.stringify(RAMP_LOOK)};
const montageMarks = ${montageMarks.toString()};
const pageMarks = ${pageMarks.toString()};
const MONTAGE_LOOK = ${JSON.stringify(MONTAGE_LOOK)};
let montageWas = "";
const montageCuts = ${montageCuts.toString()};
const crossAt = ${crossAt.toString()};
const sayable = ${sayable.toString()}, colourAt = ${colourAt.toString()}, goneAt = ${goneAt.toString()}, softnessAt = ${softnessAt.toString()}, SOFT_WIDE = ${SOFT_WIDE}, stutterAt = ${stutterAt.toString()}, STUTTER_FRAMES = ${STUTTER_FRAMES}, STUTTER_PLAYS = ${STUTTER_PLAYS};
const BEEP = ${JSON.stringify({ hz: BEEP_HZ, len: BEEP_S, level: BEEP_LEVEL })};
/* HEARD AS A PHONE PLAYS IT (src/phone-speaker.ts). Nothing goes through it until it is first asked for. From then whatever is played goes through one place, where it is the speaker or nothing at all. */
const phoneChain = ${phoneChain.toString()}, PHONE_HZ = ${JSON.stringify(PHONE_HZ)};
let phoneOn = false, phoneBus = null, phoneAll = false;
const wires = new WeakMap();
/* The one place sound goes through, once anything has to. */
const soundBus = () => {
  if (phoneBus) return phoneBus;
  const ctx = new (window.AudioContext || window.webkitAudioContext)(), into = ctx.createGain(), plain = ctx.createGain(), small = ctx.createGain(), phone = phoneChain(ctx, PHONE_HZ);
  into.connect(plain).connect(ctx.destination);
  into.connect(phone.in); phone.out.connect(small).connect(ctx.destination);
  small.gain.value = 0;
  return phoneBus = { ctx, into, plain, small };
};
/* A video or a recording put through it, with a turn of its own. One from another site can't be listened to by a page: it is left to play as it does. */
const wire = (el) => {
  const had = wires.get(el), u = el.currentSrc || el.src;
  if (had || !u || !(/^blob:/.test(u) || new URL(u, location.href).origin === location.origin)) return had || null;
  const g = phoneBus.ctx.createGain();
  phoneBus.ctx.createMediaElementSource(el).connect(g).connect(phoneBus.into);
  wires.set(el, g);
  return g;
};
/* HOW LOUD ONE IS PLAYED, from dB (src/film-studio.ts), by a share of it for a fade. A page turns a sound down by itself. To turn one up it has to go through the place above, which a browser only opens once Play has been pressed: until then it is as loud as it came. */
const loudly = (el, db, by) => {
  const up = db > 0 ? Math.pow(10, db / 20) : 1, v = Math.max(0, Math.min(1, by * (db < 0 ? Math.pow(10, db / 20) : 1)));
  let g = wires.get(el);
  if (up > 1 && !g && phoneBus && phoneBus.ctx.state === "running") { try { g = wire(el); } catch (e) {} }
  if (g && g.gain.value !== up) g.gain.value = up;
  if (el.volume !== v) el.volume = v;
};
const phoneTo = (on) => {
  soundBus();
  if (on && !phoneAll) {
    phoneAll = true;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      try { wire(this); if (phoneBus.ctx.state !== "running") phoneBus.ctx.resume(); } catch (e) {}
      return play.call(this);
    };
  }
  phoneOn = on;
  phoneBus.plain.gain.value = on ? 0 : 1; phoneBus.small.gain.value = on ? 1 : 0; phoneBus.ctx.resume();
};
/* The telemetry beeps (src/film-montage.ts): a short tone as each cut of a montage that asks for them lands, while playing. The sound is made only after Play is pressed, as a browser asks. */
let beepCtx = null, beepWas = "";
const beep = () => {
  try {
    if (!beepCtx) beepCtx = new (window.AudioContext || window.webkitAudioContext)();
    const o = beepCtx.createOscillator(), g = beepCtx.createGain(), at = beepCtx.currentTime;
    o.frequency.value = BEEP.hz;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(BEEP.level, at + BEEP.len / 2);
    g.gain.linearRampToValueAtTime(0, at + BEEP.len);
    o.connect(g).connect(beepCtx.destination);
    o.start(at); o.stop(at + BEEP.len + 0.02);
  } catch (e) {}
};
/* A word bleeped (src/film-plan.ts, ClipLook): the clip is silent for that moment and this is heard in its place, for as long as it lasts. */
let tone = null;
const bleeping = (on) => {
  if (!on && !tone) return;
  try {
    if (!beepCtx) beepCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (!tone) { const o = beepCtx.createOscillator(); tone = beepCtx.createGain(); tone.gain.value = 0; o.frequency.value = 1000; o.connect(tone).connect(beepCtx.destination); o.start(); }
    const to = on ? 0.12 : 0;
    if (tone.__to !== to) { tone.__to = to; tone.gain.setTargetAtTime(to, beepCtx.currentTime, 0.005); }
  } catch (e) {}
};
const stillMove = ${stillMove.toString()};
const reelView = ${reelView.toString()};
const fitPlace = ${fitPlace.toString()};
const holdAt = ${holdAt.toString()};
const PICKED = ${JSON.stringify(PICKED)}, picked = ${picked.toString()}, goneBack = ${goneBack.toString()};
const markSvg = ${markSvg.toString()}, MARK_FONT = ${JSON.stringify(MARK_FONT)};
const OVER_OPEN = ${JSON.stringify(OVER_OPEN).replace(/</g, "\\u003c")};
/* A shot of an old film fills the frame (reelView): the part of the file to show is stretched over the whole stage. Anything else is the file as it is. */
const frameClip = (v, view, u) => {
  /* Kept, so the frame is put right the moment the file says what shape it is: before that there is nothing to work it out from, and a paused film isn't drawn again. */
  v.__view = [view, u];
  if (!v.__framed) {
    v.__framed = true;
    v.addEventListener("loadedmetadata", () => frameClip(v, v.__view[0], v.__view[1]));
    /* A held face is framed for the frame that is on screen, which is a little behind the clock: asked of the browser as each one goes up. Framed by the clock instead, a head that moves shivers. */
    if (v.requestVideoFrameCallback) { const up = (_n, m) => { v.__at = m.mediaTime; if (v.__view[0] && v.__view[0].hold) frameClip(v, v.__view[0], v.__view[1]); v.requestVideoFrameCallback(up); }; v.requestVideoFrameCallback(up); }
  }
  const rate = (view && view.rate) || 1;
  if (v.playbackRate !== rate) v.playbackRate = rate;
  /* Stopped, and the colour going out of it (decision 108): back the moment the next clip is on. */
  const d = view && view.drain ? Math.min(1, u / view.drain) : 0, e = d * d * (3 - 2 * d), f = d ? "saturate(" + (1 - 0.88 * e).toFixed(3) + ") brightness(" + (1 - 0.2 * e).toFixed(3) + ")" : "";
  /* Its light brought to the rest of the film's first (src/film-light.ts), as the encoder does it. */
  const tn = view && view.tone, all = (tn ? "brightness(" + tn.gain + ") contrast(" + tn.contrast + ") saturate(" + tn.colour + ")" : "") + (tn && f ? " " : "") + f;
  if (v.style.filter !== all) v.style.filter = all;
  /* Black behind a picture that doesn't reach the edges: in a window, at its own shape, or taller than it is wide, which the file shows whole as well (container/render.mjs, fillFor). */
  const tall = !view && v.videoWidth && v.videoWidth / v.videoHeight < ${FILLS_FROM}, stage = v.className === "now-clip" && v.closest(".now-frame"), back = tall || (view && (view.fit || view.cut)) ? "#000" : "#0B0B0E";
  if (stage && stage.__back !== back) { stage.__back = back; stage.style.backgroundColor = back; }
  if (!view || !v.videoWidth || !v.videoHeight) { const how = tall ? "contain" : "cover"; if (v.style.transform || v.style.objectFit !== how) { v.style.transform = ""; v.style.objectFit = how; if (!v.__tile) v.style.clipPath = ""; } return; }
  /* All of the stage, or the part of a black screen it is in; the black is laid over it (src/film-montage.ts). */
  const p = view.fit ? fitPlace(view.box, v.videoWidth / v.videoHeight) : view.place || [0, 0, 1, 1], pw = p[2] - p[0], ph = p[3] - p[1];
  const r = view.hold ? holdAt(view.hold, v.__at === undefined || Math.abs(v.__at - v.currentTime) > 0.25 ? v.currentTime : v.__at) : reelView(view.box, v.videoWidth / v.videoHeight, (16 * pw) / (9 * ph), u, view.push, view.closer || []);
  /* A held face jumped in on: closer about the same point a clip that isn't held is. */
  if (view.hold && view.closer) { const n = view.closer.filter((c) => u >= c).length, k = 0.5 / Math.pow(1.18, n), cx = (r[0] + r[2]) / 2, rw = r[2] - r[0], rh = r[3] - r[1]; if (n) { r[0] = cx - rw * k; r[2] = cx + rw * k; r[1] = r[1] + rh * (1 - 2 * k) * 0.25; r[3] = r[1] + rh * 2 * k; } }
  v.__part = r;
  v.style.objectFit = "fill";
  v.style.transformOrigin = "0 0";
  /* One of several on at once is cut to its own part, so the rest of its picture isn't over its neighbour. */
  if (v.__tile || view.fit || view.cut) v.style.clipPath = "inset(" + (r[1] * 100).toFixed(3) + "% " + ((1 - r[2]) * 100).toFixed(3) + "% " + ((1 - r[3]) * 100).toFixed(3) + "% " + (r[0] * 100).toFixed(3) + "%)";
  else if (v.style.clipPath) v.style.clipPath = "";
  v.style.transform = (view.place || view.fit ? "translate(" + (p[0] * 100).toFixed(4) + "%," + (p[1] * 100).toFixed(4) + "%) " : "") + "scale(" + (pw / (r[2] - r[0])).toFixed(5) + "," + (ph / (r[3] - r[1])).toFixed(5) + ") translate(" + (-r[0] * 100).toFixed(4) + "%," + (-r[1] * 100).toFixed(4) + "%)";
};
const READ_BAND = ${READ_BAND};
const G = (${globeEngine.toString()})();
const GLOBE_W = ${GLOBE_PAGE.w}, GLOBE_H = ${GLOBE_PAGE.h};
const D = (${depthEngine.toString()})();
const DEEP_W = ${DEPTH_PAGE.w}, DEEP_H = ${DEPTH_PAGE.h};
const TB = (${tableEngine.toString()})();
const SC = (${sceneEngine.toString()})();
const SCORE = ${JSON.stringify(scoreEngine.toString()).replace(/</g, "\\u003c")}, SCORE_RATE = 48000;
const SCENE_FACES = ${JSON.stringify(SCENE_FACES)};
const TABLE_W = ${TABLE_PAGE.w}, TABLE_H = ${TABLE_PAGE.h};
/* A picture's pixels, read out of it once: a globe's surface for the engine to wrap, a still and its depth for the engine to move. Asked for again while it loads, it answers null; when it arrives, every player draws again. */
const surfaces = new Map();
const surface = (src, then, most) => {
  const have = surfaces.get(src);
  if (have) return have.data ? have : null;
  surfaces.set(src, { data: null });
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement("canvas");
      /* A photograph can be four thousand pixels across, and a phone can't hold several read out whole: no wider than was asked for. */
      const by = most && img.naturalWidth > most ? most / img.naturalWidth : 1;
      c.width = Math.round(img.naturalWidth * by); c.height = Math.round(img.naturalHeight * by);
      const x = c.getContext("2d");
      x.drawImage(img, 0, 0, c.width, c.height);
      surfaces.set(src, { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data });
      then();
    } catch (e) { console.error("a picture couldn't be read", e); }
  };
  img.src = src;
  return null;
};
const fmt = ${fmt.toString()};
const FONT = ${JSON.stringify(FONT.ui)};
const DISSOLVE_S = ${DISSOLVE_S}, DISSOLVE_DEPTH = ${DISSOLVE_DEPTH};
/* Every player on the page — the film page has one; Scene by scene has two
   in step, the rough and the video as it stands, which share a data-pair and
   play, pause and seek together. */
function mount(root, dataEl, drive) {
  let { shots, totalS, scenes: told, music, house, scores, loop } = JSON.parse(dataEl.textContent);
  const chapterEl = root.querySelector(".now-chapter");
  /* The sections told as one scene (src/scene.ts): each with its pictures, asked for once, and what the engine draws with. */
  const sceneEl = root.querySelector(".now-scene");
  const stages = {};
  const stageOf = (key) => {
    if (stages[key]) return stages[key];
    const st = (shots.find((s) => s.section === key && s.stage) || {}).stage;
    if (!st) return null;
    const have = {}, read = {};
    for (const name of Object.keys(st.pictures)) {
      const im = new Image();
      im.onload = () => { have[name] = im; render(); board(); };
      im.src = st.pictures[name];
    }
    if (document.fonts && document.fonts.load) Promise.all(["500 62px " + SCENE_FACES.say, "400 40px " + SCENE_FACES.say, "400 90px " + SCENE_FACES.quote].map((f) => document.fonts.load(f))).then(() => { render(); board(); }, () => {});
    /* Its lines' clips: a player each, whose moment is drawn into the scene's window. */
    const clips = {};
    for (const line of Object.keys(st.clips || {})) {
      const v = document.createElement("video");
      v.playsInline = true; v.muted = true; v.preload = "auto";
      v.addEventListener("loadeddata", () => render()); v.addEventListener("seeked", () => { if (!playing) render(); });
      v.src = st.clips[line].src;
      clips[line] = { v: v, c: st.clips[line] };
    }
    return (stages[key] = {
      scene: st.scene, clips,
      kit: {
        canvas: (w, h) => { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); return c; },
        table: TB, faces: SCENE_FACES,
        image: (name) => have[name] || null,
        clip: (line) => { const x = clips[line]; return x ? { image: x.v, width: x.v.readyState >= 2 ? x.v.videoWidth : 0, height: x.v.videoHeight } : null; },
        pixels: (name) => {
          const im = have[name];
          if (read[name] || !im) return read[name] || null;
          const c = document.createElement("canvas"), by = Math.min(1, 2048 / im.naturalWidth);
          c.width = Math.round(im.naturalWidth * by); c.height = Math.round(im.naturalHeight * by);
          const x = c.getContext("2d");
          x.drawImage(im, 0, 0, c.width, c.height);
          return (read[name] = { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height).data });
        },
      },
    });
  };
  /* THE STORYBOARD'S FRAMES (src/ui/pages/film.ts): each picture of a told section is that section drawn at its moment, by the engine that plays it, and drawn again as its pictures and faces arrive. Only the film's own player draws them; until one is drawn, what the page put under it shows. */
  const board = () => {
    if (root.id !== "now") return;
    document.querySelectorAll("canvas[data-scene-frame]").forEach((c) => {
      const st = stageOf(c.getAttribute("data-key"));
      if (!st) return;
      try { SC.draw(c, st.scene, Number(c.getAttribute("data-at")), st.kit, true); c.hidden = false; } catch (e) {}
    });
  };
  let head = null, headS = 1;
  /* Looked for again when the film is drawn again: the strip is new then. */
  const strips = () => { const strip = root.id === "now" && document.querySelector ? document.querySelector(".tl-in[data-seek-total]") : null; head = strip ? strip.querySelector(".tl-head") : null; headS = strip ? Number(strip.getAttribute("data-seek-total")) || 1 : 1; };
  strips();
  const q = (c) => root.querySelector("." + c);
  const el = { pic: q("now-pic"), img: q("now-img"), globe: q("now-globe"), deep: q("now-deep"), draw: q("now-draw"), you: q("now-you"), framed: q("now-framed"), label: q("now-label"), who: q("now-who"), big: q("now-big"), says: q("now-says"), words: q("now-words"), shown: q("now-shown"), rest: q("now-rest"), clock: q("now-clock"), pos: q("now-pos"), where: q("now-where"), state: q("now-state"), play: q("now-play"), roll: q("now-roll"), credit: q("now-credit"), caps: q("now-caps"), black: q("now-black"), edit: q("now-edit"), kin: q("now-kin"), ramp: q("now-ramp") };
  const g = () => el.draw.querySelector("g[data-marks]");
  const scenes = told || new Set(shots.filter((s) => s.section).map((s) => s.section)).size;
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  /* The recorder has the player (src/ui/pages/film-record.ts): the shots it was lent, over the film's own, and whether the film's music is off while somebody reads. */
  let lent = false, hushed = false;
  let T = 0, playing = false, t0 = 0, T0 = 0, last = -1, audio = null;
  const audios = new Map();
  const titleEl = q("now-title"), noteEl = q("now-note"), markEl = q("now-mark");
  let noteWas = "", markWas = "";
  /* THE CLIP AFTER THIS ONE, OPENED BEFORE ITS CUT. One player was given each file as its cut arrived, and the frame was
     black until the file had opened: under a line that runs three clips, black in the middle of a sentence (26 Dec, seen
     on the owner's film). There are two, and while one plays the other opens the next file and stands on its first frame;
     at the cut they change places, and the names with them, so "now-clip" is always the one on screen. */
  let clipEl = q("now-clip"), spareEl = q("now-spare");
  /* A title dissolves out of the shot before it (src/film-title.ts): the player going off stays a moment, over the one coming on, and fades. */
  let mixing = null;
  const endMix = () => { if (!mixing) return; const v = mixing; mixing = null; v.pause(); v.hidden = true; v.style.opacity = ""; v.style.zIndex = ""; };
  /* Which cut the player on screen is for, and which the one waiting was opened for. Two cuts can be two moments of ONE
     file (a story cut down to its best lines), and moving the player on screen is a jump you can see and hear: the other
     one is standing on that moment already, so they change places, as for another file. Where the file only runs on, it does. */
  let clipFor = "", spareFor = "";
  const near = (v, at) => Math.abs((v.currentTime || 0) - at) <= 0.35;
  const onClip = (src, mix, at, key) => {
    const same = clipEl.getAttribute("src") === src;
    if (same && (key === clipFor || near(clipEl, at))) { clipFor = key; return; }
    const waiting = spareEl && spareEl.getAttribute("src") === src && (!same || near(spareEl, at));
    clipFor = key;
    if (same && !waiting) return;
    endMix();
    if (!waiting) { clipEl.setAttribute("src", src); return; }
    spareFor = "";
    const was = clipEl;
    clipEl = spareEl; spareEl = was;
    was.muted = true;
    if (mix && playing && !was.hidden && was.getAttribute("src") === mix.src) { mixing = was; was.style.zIndex = "1"; /* A new shot stops everything; this one goes on moving. */ if (was.paused) was.play().catch(() => {}); }
    else { was.pause(); was.hidden = true; }
    was.className = "now-spare"; clipEl.className = "now-clip";
  };
  /* How loud a clip's own sound is, so far into its shot: in on its first word and out as its last one ends (src/film-joins.ts, heard), as the export lays it. */
  const heardAt = (h, lt) => {
    if (!h) return 1;
    const up = h.come ? (lt - h.from) / h.come : 1, down = h.go ? 1 - (lt - h.to) / h.go : 1;
    return Math.max(0, Math.min(1, up, down));
  };
  /* SIDE BY SIDE (src/film-montage.ts, tilesFor): every clip under the line on at once, a player each, opened while the shot before them is still on. */
  const tilesEl = q("now-tiles");
  let tilesFor = "";
  const openTiles = (sh) => {
    const want = sh.section + ":" + sh.shot + " " + sh.montage.cuts.map((c) => c.image + "@" + (c.from || 0)).join(" ");
    if (!tilesEl || tilesFor === want) return;
    tilesFor = want;
    const vids = sh.montage.cuts.filter((c) => c.video);
    while (tilesEl.children.length < vids.length) {
      const v = document.createElement("video");
      v.muted = true; v.playsInline = true; v.preload = "auto"; v.tabIndex = -1; v.__tile = true;
      v.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover";
      tilesEl.append(v);
    }
    while (tilesEl.children.length > vids.length) tilesEl.lastElementChild.remove();
    vids.forEach((c, i) => {
      const v = tilesEl.children[i];
      if (v.getAttribute("src") !== c.image) v.setAttribute("src", c.image);
      try { v.currentTime = c.from || 0; } catch (e) {}
      frameClip(v, c.view, 0);
    });
  };
  const stopTiles = () => { if (!tilesEl || tilesEl.hidden) return; tilesEl.hidden = true; for (const v of tilesEl.children) v.pause(); };
  const playTiles = (sh, lt) => {
    if (!tilesEl) return;
    openTiles(sh);
    tilesEl.hidden = false;
    sh.montage.cuts.filter((c) => c.video).forEach((c, i) => {
      const v = tilesEl.children[i], far = Math.max(0, lt - (c.wait || 0)) * ((c.view && c.view.rate) || 1), end = Math.min(c.durS ? Math.max(0, c.durS - (c.from || 0) - 0.05) : Infinity, c.till ? Math.max(0, c.till - (c.from || 0) - 0.05) : Infinity);
      const want = (c.from || 0) + Math.min(far, end), off = Math.abs((v.currentTime || 0) - want);
      frameClip(v, c.view, lt / Math.max(0.1, sh.dur));
      /* Not there yet, or not its turn. */
      const on = !c.shown || c.shown.some((x) => lt >= x[0] && lt < x[1]);
      if ((v.style.visibility !== "hidden") !== on) v.style.visibility = on ? "" : "hidden";
      if (playing && far < end && lt >= (c.wait || 0)) {
        if (off > 0.35) { try { v.currentTime = want; } catch (e) {} }
        if (v.paused) v.play().catch(() => {});
      } else {
        if (!v.paused) v.pause();
        if (off > 0.05) { try { v.currentTime = want; } catch (e) {} }
      }
    });
  };
  /* THE PICTURE RUNNING BACK (src/film-player.ts, runBack). A browser can't play a video backwards, so what is wanted is kept as it goes by, a small picture every so often, and shown in the other order at the end. Come to without having been watched, there is nothing kept and the last frame stands. */
  const backEl = q("now-back"), BACK_N = 14;
  let kept = [], keptFor = "";
  /* What is on the clip now, in that place in what is kept. */
  const keep = (k) => {
    if (!playing || !clipEl || clipEl.readyState < 2 || kept[k]) return;
    const c = document.createElement("canvas"), r = clipEl.__part || [0, 0, 1, 1], vw = clipEl.videoWidth, vh = clipEl.videoHeight;
    c.width = 640; c.height = 360;
    try { c.getContext("2d").drawImage(clipEl, r[0] * vw, r[1] * vh, (r[2] - r[0]) * vw, (r[3] - r[1]) * vh, 0, 0, 640, 360); kept[k] = c; } catch (e) {}
  };
  const running = (sh, lt) => {
    if (!backEl) return;
    const w = sh.rewind, key = sh.section + ":" + sh.shot;
    /* A stutter (src/film-stutter.ts): its first frames are kept as they go by, and are what is seen while the clip waits. Come to without having been watched, the clip just waits. */
    if (sh.stutter && !sh.scene) {
      if (keptFor !== key) { keptFor = key; kept = []; }
      const st = stutterAt(lt, STUTTER_FRAMES, STUTTER_PLAYS);
      if (lt < STUTTER_FRAMES / 30) keep(Math.floor(lt * 30));
      const c = st.again < 0 ? null : kept[st.again] || kept.slice(0, st.again).filter(Boolean).pop();
      backEl.hidden = !c;
      if (c) backEl.getContext("2d").drawImage(c, 0, 0);
      return;
    }
    if (!w || sh.scene) { backEl.hidden = true; return; }
    if (keptFor !== key) { keptFor = key; kept = []; }
    if (lt < w.at) {
      backEl.hidden = true;
      const t = clipEl ? clipEl.currentTime : 0, k = Math.floor(((t - w.to) / (w.from - w.to)) * BACK_N);
      if (k >= 0 && k < BACK_N) keep(k);
      return;
    }
    const all = kept.filter(Boolean), at = Math.min(0.999, (lt - w.at) / Math.max(0.05, sh.dur - w.at)), c = all[all.length - 1 - Math.floor(at * all.length)];
    backEl.hidden = !c;
    if (c) backEl.getContext("2d").drawImage(c, 0, 0);
  };
  /* WHOEVER IS IN THE CLIP, CUT OUT OF IT (src/film-cutout.ts). The video of it has the picture in its top half and where they are in its bottom half: the first goes on one canvas, grey where it is asked for, the words over that, and them on another, by a small program for the graphics card. Both are framed as the clip is, from the clip's own style, and the clip goes on under them for its sound and its time. Until the first frame of it is there, and on a machine that can't, the clip is what is seen. */
  const cutEl = q("now-cut"), roundEl = q("now-round"), behindEl = q("now-behind"), themEl = q("now-them");
  let gl = null, glBroke = false, behindWas = "", cutAt = -1, cutDraw = null, lineWas = -1;
  const glOf = () => {
    if (gl || glBroke) return gl;
    try {
      const g = themEl.getContext("webgl", { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
      const make = (kind, src) => { const s = g.createShader(kind); g.shaderSource(s, src); g.compileShader(s); return s; };
      const V = "attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}", F = "precision highp float;varying vec2 v;uniform sampler2D t;";
      const prog = (src) => { const p = g.createProgram(); g.attachShader(p, make(g.VERTEX_SHADER, V)); g.attachShader(p, make(g.FRAGMENT_SHADER, F + src)); g.bindAttribLocation(p, 0, "a"); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error("no program"); return p; };
      /* Where they are, small, each of its pixels the mean of the ones it stands for: the line is found in this, and in the video's own it came out in steps. */
      const small = prog("void main(){float s=0.;for(int i=0;i<4;i++)for(int j=0;j<4;j++)s+=texture2D(t,vec2(v.x+(float(i)-1.5)*.25/160.,.501+clamp(1.-v.y+(float(j)-1.5)*.25/90.,0.,1.)*.498)).g;gl_FragColor=vec4(s/16.);}");
      const p = prog("uniform sampler2D e;uniform vec4 line;uniform float wide,edge;void main(){float m=texture2D(t,vec2(v.x,.501+v.y*.498)).g;m=clamp((m-edge)/(.94-edge),0.,1.);vec4 who=vec4(texture2D(t,vec2(v.x,v.y*.499)).rgb*m,m);if(line.x>0.&&v.y>1.-line.w){float s=0.,n=0.;for(int i=-4;i<=4;i++)for(int j=-4;j<=4;j++){vec2 o=vec2(float(i),float(j))*.6;float k=exp(-.5*dot(o,o));vec2 q=v+vec2(o.x,o.y*wide)*line.x;s+=k*texture2D(e,q).r;n+=k;}float a=clamp((line.z*1.35-abs(s/n-line.y))/(line.z*.7),0.,1.);who=vec4(vec3(a),a)+who*(1.-a);}gl_FragColor=who;}");
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), g.STATIC_DRAW);
      g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      const tex = (unit) => { const x = g.createTexture(); g.activeTexture(unit); g.bindTexture(g.TEXTURE_2D, x); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); return x; };
      const e = tex(g.TEXTURE1); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 160, 90, 0, g.RGBA, g.UNSIGNED_BYTE, null);
      const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, e, 0); g.bindFramebuffer(g.FRAMEBUFFER, null);
      tex(g.TEXTURE0);
      const at = Object.fromEntries(["t", "e", "line", "wide", "edge"].map((k) => [k, g.getUniformLocation(p, k)]));
      /* One frame of it: them, and round them the line, as far up as it has got. */
      cutDraw = (line, lifted) => {
        g.texImage2D(g.TEXTURE_2D, 0, g.RGB, g.RGB, g.UNSIGNED_BYTE, cutEl);
        if (line) { g.useProgram(small); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.viewport(0, 0, 160, 90); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, null); g.activeTexture(g.TEXTURE0); g.drawArrays(g.TRIANGLE_STRIP, 0, 4); g.bindFramebuffer(g.FRAMEBUFFER, null); }
        g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, e); g.activeTexture(g.TEXTURE0);
        g.useProgram(p); g.viewport(0, 0, themEl.width, themEl.height);
        g.uniform1i(at.t, 0); g.uniform1i(at.e, 1); g.uniform4f(at.line, line ? PICKED.outline.soft : 0, PICKED.outline.level, PICKED.outline.half, line); g.uniform1f(at.wide, themEl.width / themEl.height); g.uniform1f(at.edge, lifted ? PICKED.lift.edge : 0.06);
        g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
      };
      gl = g;
    } catch (e) { glBroke = true; }
    return gl;
  };
  const cutOpen = (c) => {
    if (cutEl.getAttribute("src") === c.src) return;
    cutEl.setAttribute("src", c.src); cutAt = -1; roundEl.width = themEl.width = c.w; roundEl.height = themEl.height = c.h;
  };
  if (cutEl) for (const x of ["loadeddata", "seeked"]) cutEl.addEventListener(x, () => { if (!playing) render(); });
  /* Says whether the words that go behind them are left to this: where it can't be done at all, they go over the picture. */
  const cutOut = (k, sh, lt, want, moving) => {
    if (!cutEl) return false;
    const c = sh.look === "clip" && !sh.scene ? sh.cutout : null;
    const off = () => { roundEl.hidden = themEl.hidden = behindEl.hidden = true; behindWas = ""; return !glBroke; };
    if (!c || glBroke) {
      if (!cutEl.paused) cutEl.pause();
      /* The next shot's is opened while this one plays, so it starts with it. */
      const next = !c && shots[k + 1], n = next && next.look === "clip" && !next.scene && next.cutout;
      if (n && !glBroke) { cutOpen(n); const to = Math.max(0, next.clip.fromS - n.from); if (cutEl.readyState >= 1 && !cutEl.seeking && Math.abs(cutEl.currentTime - to) > 0.02) { try { cutEl.currentTime = to; } catch (e) {} } }
      return off();
    }
    cutOpen(c);
    /* What is run back, and what a title is coming out of, are pictures of their own. */
    if ((sh.rewind && lt >= sh.rewind.at) || (sh.mix && playing && lt < sh.mix.dur)) return off();
    /* In step with the clip and not with the clock: it is the clip it has to agree with. */
    const at = Math.max(0, (moving && !clipEl.seeking && clipEl.readyState >= 2 ? clipEl.currentTime : want) - c.from), rate = clipEl.playbackRate || 1, far = (cutEl.currentTime || 0) - at;
    if (moving && !clipEl.paused) {
      if (Math.abs(far) > 0.25) { try { cutEl.currentTime = at; } catch (e) {} }
      /* A little out is brought back by going a little faster or slower: a jump would show. */
      const pace = rate * (Math.abs(far) > 0.02 ? 1 - Math.max(-0.12, Math.min(0.12, far)) : 1);
      if (Math.abs(cutEl.playbackRate - pace) > 0.005) cutEl.playbackRate = pace;
      if (cutEl.paused) cutEl.play().catch(() => {});
    } else {
      if (!cutEl.paused) cutEl.pause();
      if (Math.abs(far) > 0.02 && !cutEl.seeking) { try { cutEl.currentTime = at; } catch (e) {} }
    }
    if (cutEl.readyState < 2 || (cutEl.seeking && cutAt < 0)) return off();
    /* Picked out of the picture (src/film-cutout.ts, PICKED): how far that has come, and by which way. */
    const th = c.them, room = th && th.as === "stretch", come = th ? (room ? 1 : picked(lt - th.at)) : 0, line = th && th.as === "outline" ? come : 0;
    const fine = line ? 2 : 1;
    if (themEl.width !== c.w * fine) { themEl.width = c.w * fine; themEl.height = c.h * fine; cutAt = -1; }
    if ((cutAt !== cutEl.currentTime || lineWas !== line) && !cutEl.seeking) {
      const g = glOf();
      if (!g) return off();
      try {
        roundEl.getContext("2d").drawImage(cutEl, 0, 0, cutEl.videoWidth, cutEl.videoHeight / 2, 0, 0, roundEl.width, roundEl.height);
        cutDraw(line, Boolean(th && th.as !== "outline" && come));
      } catch (e) { glBroke = true; return off(); }
      cutAt = cutEl.currentTime; lineWas = line;
    }
    for (const x of [roundEl, themEl]) { x.style.transform = clipEl.style.transform; x.style.transformOrigin = "0 0"; x.style.objectFit = clipEl.style.objectFit || "cover"; x.hidden = false; }
    themEl.style.filter = clipEl.style.filter;
    roundEl.style.filter = (clipEl.style.filter + (c.colour ? " grayscale(1)" : "")).trim();
    if (room) {
      /* Both closer from the start, and the room goes back to where it was: from the foot of the frame, on the line up the middle of them. */
      const by = PICKED.stretch.close, at = (th.x * 100).toFixed(2), to = (z) => "translate(" + at + "%,100%) scale(" + z.toFixed(4) + ") translate(-" + at + "%,-100%) " + clipEl.style.transform;
      roundEl.style.transform = to(by - (by - 1) * goneBack(lt - th.at, th.comes)); themEl.style.transform = to(by);
    } else if (come) {
      const by = PICKED[th.as], to = (v) => 1 - (1 - v) * come;
      roundEl.style.filter += (th.as === "lift" ? " blur(" + (by.soft * 100 * come).toFixed(3) + "cqw) saturate(" + to(by.colour).toFixed(3) + ")" : "") + " brightness(" + to(by.dim).toFixed(3) + ")";
      if (th.as === "lift") {
        const z = 1 + by.by * come;
        themEl.style.filter = (clipEl.style.filter + " drop-shadow(0 " + (by.down * 100).toFixed(2) + "cqw " + (by.shadowSoft * 200).toFixed(2) + "cqw rgba(0,0,0," + (by.shadow * come).toFixed(3) + "))").trim();
        /* From the foot of the frame, over however the clip itself is framed. */
        themEl.style.transform = "translate(50%,100%) scale(" + z.toFixed(4) + ") translate(-50%,-100%) " + clipEl.style.transform;
      }
    }
    const n = (sh.notes || []).find((x) => x.behind && lt >= x.at && lt < x.till), svg = n ? n.svg : "";
    if (svg !== behindWas) { behindWas = svg; behindEl.innerHTML = svg; const s = behindEl.firstElementChild; if (s) { s.setAttribute("width", "100%"); s.setAttribute("height", "100%"); s.style.display = "block"; } }
    behindEl.hidden = !svg;
    return true;
  };
  /* What plays after what is on: the next cut under this line, or what the next shot opens on. Null when that is no clip. */
  const clipAfter = (k, lt) => {
    const sh = shots[k], next = shots[k + 1], of = (c) => (c && c.video ? { src: c.image, at: c.from || 0, view: c.view } : null);
    if (sh.montage && !sh.montage.together) {
      const starts = montageCuts(sh.dur, sh.montage.cuts.length, sh.montage.edges);
      for (let i = 0; i < starts.length; i++) if (starts[i] > lt) return Object.assign({ wait: starts[i] - lt }, of(sh.montage.cuts[i]));
    }
    if (!next || next.scene || (next.montage && next.montage.together)) return null;
    const wait = sh.dur - lt;
    if (next.montage) return Object.assign({ wait: wait }, of(next.montage.cuts[0]));
    return next.look === "clip" && next.clip ? { src: next.clip.src, at: next.clip.fromS || 0, view: next.clip.view, wait: wait } : null;
  };
  const openNext = (k, lt) => {
    const after = shots[k + 1];
    if (after && !after.scene && after.montage && after.montage.together && !(shots[k].montage && shots[k].montage.together)) openTiles(after);
    if (!spareEl || mixing) return;
    const c = clipAfter(k, lt);
    if (!c || !c.src) return;
    const want = c.src + "@" + c.at;
    if (spareFor === want && spareEl.getAttribute("src") === c.src) return;
    /* The same file, running on into the next cut: nothing to open. */
    if (clipEl.getAttribute("src") === c.src && Math.abs((clipEl.currentTime || 0) + c.wait - c.at) <= 0.4) return;
    spareFor = want;
    if (spareEl.getAttribute("src") !== c.src) spareEl.setAttribute("src", c.src);
    try { spareEl.currentTime = c.at; } catch (e) {}
    frameClip(spareEl, c.view, 0);
  };
  /* A CUT GOT ACROSS BY MOVING THE PICTURE (src/film-cross.ts): the shot's picture, and what is on it, put where the sum says for this moment, as the encoder puts it. What is inside an eye is the first frame of the next shot, which is open and waiting by then; if it isn't, the eye goes dark and it is a cut. */
  const insideEl = q("now-inside"), smear = q("now-smear");
  let crossOn = false, insideWas = "", insideCan = null;
  if (smear) smear.firstElementChild.id = "smear" + Math.random().toString(36).slice(2, 8);
  const picPlain = el.pic.style.filter || "", rampPlain = el.ramp.style.filter || "";
  let picFilter = picPlain;
  /* BLACK AND WHITE, OR UNTIL THE COLOUR COMES IN (src/film-tone.ts): on the picture, before the film's own look, and not on what is over it. */
  const tones = (sh, lt) => {
    const f = sh.tone ? "saturate(" + colourAt(lt, sh.tone).toFixed(3) + ")" : "", next = (f + " " + picPlain).trim();
    if (next !== picFilter) { picFilter = next; el.pic.style.filter = next; el.ramp.style.filter = (f + " " + rampPlain).trim(); if (insetBox) insetBox.style.filter = f; }
  };
  /* INTO FOCUS, AND OUT OF IT (src/film-soft.ts): what is under it, blurred, edge to edge. */
  const softEl = q("now-soft");
  const soft = (sh, lt) => {
    if (!softEl) return;
    const d = sh.soft ? softnessAt(lt, sh.soft) : 0, by = d > 0.003 ? "blur(" + (d * SOFT_WIDE * 100).toFixed(3) + "cqw)" : "";
    if (softEl.hidden !== !by) softEl.hidden = !by;
    if (softEl.style.backdropFilter !== by) softEl.style.backdropFilter = by;
    if (insetBox && (by || softWas)) insetBox.style.filter = by;
    softWas = by;
  };
  let softWas = "";
  /* TO WHITE OR TO BLACK (src/film-fade.ts): over the picture, and under what is written on it. Inside the picture, so the film's own look is over it too, as it is in the file. */
  const goneEl = q("now-gone");
  const gone = (sh, lt) => { if (!goneEl) return; const d = sh.fade ? goneAt(lt, sh.fade) : 0; if (goneEl.hidden !== !d) goneEl.hidden = !d; if (d) { goneEl.style.background = sh.fade.to === "white" ? "#fff" : "#000"; goneEl.style.opacity = d.toFixed(3); } if (insetBox) insetBox.style.opacity = d ? (1 - d).toFixed(3) : ""; };
  const insideOf = (next) => {
    const key = next.src + "@" + next.from;
    if (insideWas === key && insideCan) return insideCan;
    const c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = 960; c.height = 540;
    if (next.still) {
      const s = surface(next.src, () => render(), 1600);
      if (!s) return null;
      const i = document.createElement("canvas"); i.width = s.w; i.height = s.h; i.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(s.data), s.w, s.h), 0, 0);
      const k = Math.max(960 / s.w, 540 / s.h);
      x.drawImage(i, (960 - s.w * k) / 2, (540 - s.h * k) / 2, s.w * k, s.h * k);
    } else {
      const v = spareEl;
      if (!v || v.getAttribute("src") !== next.src || v.readyState < 2 || v.seeking || Math.abs(v.currentTime - next.from) > 0.3) return null;
      const w = v.videoWidth, h = v.videoHeight, k = Math.min(1, w / h / (16 / 9)), j = Math.min(1, (16 / 9) / (w / h)), r = next.view && v.__part ? v.__part : [(1 - j) / 2, (1 - k) / 2, (1 + j) / 2, (1 + k) / 2];
      try { x.filter = v.style.filter || "none"; x.drawImage(v, r[0] * w, r[1] * h, (r[2] - r[0]) * w, (r[3] - r[1]) * h, 0, 0, 960, 540); } catch (e) { return null; }
    }
    insideWas = key; insideCan = c;
    return c;
  };
  const crossing = (sh, lt) => {
    if (!insideEl) return;
    const go = sh.leave && lt > sh.dur - sh.leave.s ? sh.leave : null, come = !go && sh.enter && lt < sh.enter.s ? sh.enter : null, on = playing && (go || come);
    const goes = [el.pic, insetBox, el.credit, el.who, q("now-mark"), q("now-note"), el.ramp, el.kin].filter(Boolean);
    if (!on) {
      if (!crossOn) return;
      crossOn = false;
      for (const x of goes) { if (x !== el.pic || !sh.kinetic) x.style.transform = ""; x.style.transformOrigin = ""; }
      el.pic.style.filter = picFilter; insideEl.hidden = true;
      return;
    }
    crossOn = true;
    const f = crossAt(on.as, Boolean(go), go ? (lt - (sh.dur - go.s)) / go.s : lt / come.s, go && go.eye ? go.eye : null, go && go.box ? go.box : null, Boolean(go && go.round)), W = insideEl.clientWidth, H = insideEl.clientHeight;
    /* Everything moves about the frame's own corner, wherever in the frame it is. */
    for (const x of goes) {
      const own = x === el.pic && sh.kinetic && /^scale\(([\d.]+)\)$/.exec(x.style.transform || ""), k = own ? Number(own[1]) : 1;
      x.style.transformOrigin = -(x.offsetLeft || 0) + "px " + -(x.offsetTop || 0) + "px";
      x.style.transform = "translate(" + (f.bx * W).toFixed(2) + "px," + (f.by * H).toFixed(2) + "px) scale(" + f.ax.toFixed(5) + "," + f.ay.toFixed(5) + ")" + (own ? " translate(" + (50 * (1 - k)).toFixed(3) + "%," + (50 * (1 - k)).toFixed(3) + "%) scale(" + k + ")" : "");
    }
    const b = f.blur * W * 0.29;
    if (b >= 0.3) smear.querySelector("feGaussianBlur").setAttribute("stdDeviation", b.toFixed(2) + " 0");
    el.pic.style.filter = (picFilter + (b >= 0.3 ? " url(#" + smear.firstElementChild.id + ")" : "") + (f.lit < 1 ? " brightness(" + f.lit.toFixed(3) + ")" : "")).trim();
    const c = (f.hole || f.box) && go.next ? insideOf(go.next) : null;
    insideEl.hidden = !c || !((f.box ? f.box[4] : f.hole[3]) > 0);
    if (!insideEl.hidden) {
      const x = insideEl.getContext("2d"), z = f.behind;
      x.fillStyle = "#000"; x.fillRect(0, 0, 960, 540);
      x.drawImage(c, (z[1] - z[0] / 2) * 960, (z[2] - z[0] / 2) * 540, z[0] * 960, z[0] * 540);
      insideEl.style.clipPath = f.box ? "inset(" + (f.box[1] * 100).toFixed(3) + "% " + ((1 - f.box[2]) * 100).toFixed(3) + "% " + ((1 - f.box[3]) * 100).toFixed(3) + "% " + (f.box[0] * 100).toFixed(3) + "%" + (f.box[5] ? " round " + (f.box[5] * W).toFixed(1) + "px" : "") + ")" : "";
      if (f.box) { insideEl.style.webkitMaskImage = insideEl.style.maskImage = ""; insideEl.style.opacity = f.box[4].toFixed(3); return; }
      const r = f.ax * f.hole[2] * W, m = "radial-gradient(circle at " + ((f.ax * f.hole[0] + f.bx) * W).toFixed(1) + "px " + ((f.ay * f.hole[1] + f.by) * H).toFixed(1) + "px,#000 " + (r * 0.8).toFixed(1) + "px,transparent " + r.toFixed(1) + "px)";
      insideEl.style.webkitMaskImage = m; insideEl.style.maskImage = m;
      insideEl.style.opacity = f.hole[3].toFixed(3);
    }
  };
  /* A take read to camera over the shot's picture (src/film-takes.ts, TAKE_LAYOUTS): boxed in the top right corner as the
     canvas boxes it, or the right half with the picture squeezed into the left. Quiet: its sound is the shot's voice. */
  const insetBox = q("now-inset");
  const insetEl = insetBox ? insetBox.querySelector("video") : null;
  const INSET_AT = {
    corner: "right:2.2cqw;top:2.2cqw;left:auto;bottom:auto;width:30%;height:auto;aspect-ratio:4/3;border-radius:0.8cqw;box-shadow:0 6px 24px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.12)",
    side: "right:0;top:0;bottom:0;left:auto;width:50%;height:auto;aspect-ratio:auto;border-radius:0;box-shadow:none",
    full: "inset:0;width:100%;height:100%;aspect-ratio:auto;border-radius:0;box-shadow:none",
  };
  /* WHAT WAS DRAWN FOR A SHOT FROM SCRATCH (src/film-pieces.ts): a file each, in order, over whatever is there. One that is seen
     through has its picture in its top half and how much of it is there in its bottom half, and the two are put together here as
     the encoder puts them. A file that hasn't loaded leaves the shot as it was. */
  const drawnBox = q("now-drawn"), drawnOn = [];
  const SEE = ["attribute vec2 p;varying vec2 u;void main(){u=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}", "precision mediump float;varying vec2 u;uniform sampler2D s;void main(){vec3 c=texture2D(s,vec2(u.x,u.y*.5)).rgb;float a=texture2D(s,vec2(u.x,.5+u.y*.5)).r;gl_FragColor=vec4(min(c,vec3(a)),a);}"];
  const seeThrough = (c) => {
    const g = c.getContext("webgl", { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true });
    if (!g) return null;
    const pr = g.createProgram();
    SEE.forEach((t, i) => { const h = g.createShader(i ? g.FRAGMENT_SHADER : g.VERTEX_SHADER); g.shaderSource(h, t); g.compileShader(h); g.attachShader(pr, h); });
    g.linkProgram(pr); g.useProgram(pr);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const at = g.getAttribLocation(pr, "p"); g.enableVertexAttribArray(at); g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    return (v) => { if (v.readyState < 2) return false; g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, v); g.drawArrays(g.TRIANGLES, 0, 3); return true; };
  };
  const drawnOf = (sh) => (sh ? (sh.pieces || []).filter((x) => x.src) : []);
  const drawnAt = (sh, lt, next) => {
    if (!drawnBox) return;
    const all = drawnOf(sh), soon = drawnOf(next).filter((x) => !all.some((y) => y.src === x.src)), free = [...drawnOn];
    drawnBox.hidden = !all.length;
    /* The one that has a file already keeps it: a way from one shot to the next goes on over the cut. What the next shot needs is got ready under this one, so it is there when it is wanted. */
    const take = (x) => {
      let k = free.findIndex((d) => d.src === x.src);
      if (k < 0) k = free.findIndex((d) => !all.some((y) => y.src === d.src) && !soon.some((y) => y.src === d.src));
      if (k >= 0) return free.splice(k, 1)[0];
      const v = document.createElement("video"), c = document.createElement("canvas"), d = { v, c, put: null, src: "" };
      v.muted = true; v.playsInline = true; v.preload = "auto"; c.width = 1280; c.height = 720;
      for (const e of [v, c]) { e.style.cssText = "position:absolute;inset:0;width:100%;height:100%"; e.hidden = true; drawnBox.append(e); }
      /* Standing still, the picture comes a moment after it is asked for. */
      for (const on of ["seeked", "loadeddata"]) v.addEventListener(on, () => { if (!playing) render(); });
      drawnOn.push(d);
      return d;
    };
    const has = (d, x) => { if (d.src !== x.src) { d.src = x.src; d.v.setAttribute("src", x.src); } }, off = (d) => { if (!d.v.paused) d.v.pause(); d.v.hidden = d.c.hidden = true; };
    const go = (d, s) => { if (d.v.readyState > 0 && Math.abs(d.v.currentTime - s) > 0.03 && !d.v.seeking) { try { d.v.currentTime = s; } catch (e) {} } };
    all.forEach((x, i) => {
      const d = take(x);
      has(d, x); d.v.style.zIndex = d.c.style.zIndex = String(i);
      /* The way from one shot to the next is on for its part of each. */
      if (x.till !== undefined && (lt < x.at || lt >= x.till)) { off(d); if (x.at > lt) go(d, x.from); return; }
      const end = d.v.duration ? d.v.duration - 0.03 : Infinity, want = Math.min(lt - (x.at || 0) + (x.from || 0), end), by = Math.abs((d.v.currentTime || 0) - want);
      if (playing && want < end) { if (by > 0.25) { try { d.v.currentTime = want; } catch (e) {} } if (d.v.paused) d.v.play().catch(() => {}); }
      else { if (!d.v.paused) d.v.pause(); go(d, want); }
      if (!x.through) { d.c.hidden = true; d.v.hidden = d.v.readyState < 2; return; }
      if (!d.put) d.put = seeThrough(d.c);
      if (d.put && d.put(d.v)) d.c.hidden = false;
    });
    soon.forEach((x) => { const d = take(x); has(d, x); off(d); go(d, x.from || 0); });
    free.forEach(off);
  };
  const readA = q("now-read-a"), readB = q("now-read-b");
  /* The film's music (src/film-music.ts): one track on the film's clock, coming round again if the film outlasts it,
     at the level each shot was given, moved toward and never stepped to. */
  const tune = music ? new Audio(music.src) : null;
  let tuneAt = 0;
  if (tune) { tune.preload = "auto"; tune.loop = true; tune.volume = 0; }
  const tuneTo = (t) => { if (!tune) return; const d = tune.duration; try { tune.currentTime = d && isFinite(d) ? t % d : t; } catch (e) {} };
  const tuneStep = (k, now) => {
    if (!tune) return;
    /* It stops dead before a line said into nothing (src/film-music.ts): there and then, and not over half a second. */
    if (!hushed && shots[k].dead !== undefined && T - shots[k].startS >= shots[k].dead) { tune.volume = 0; tuneAt = now; return; }
    const want = hushed ? 0 : (music.levels[k] || 0) * Math.max(0, Math.min(1, (totalS - T) / (music.out || 2)));
    const dt = Math.max(0, (now - tuneAt) / 1000); tuneAt = now;
    const step = dt / (music.ramp || 0.5);
    const v = tune.volume;
    tune.volume = Math.max(0, Math.min(1, v < want ? Math.min(want, v + step) : Math.max(want, v - step)));
  };
  /* The music stops when the film stops, and not when a shot's own sound does: a new shot ends the last one's take, and the track runs on under both. */
  const stopTune = () => { if (tune) tune.pause(); stopAirs(); };
  /* THE SCENES' OWN MUSIC (src/scene-score.ts): made here, off to one side in a worker, as a file the browser plays on
     the video's clock. Made again when the video changes under the player and what it should sound like did too. */
  const airs = {};
  const airMade = (key, buf) => {
    const a = airs[key];
    if (!a || !buf) return;
    a.el = new Audio(URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
    a.el.preload = "auto"; a.going = false;
    root.setAttribute("data-score", "ready");
  };
  const makeAir = (src, score, rate) => {
    const [l, r] = new Function("__name", "return (" + src + ")()")((f) => f).make(score, rate);
    const n = l.length, v = new DataView(new ArrayBuffer(44 + n * 4)), s = (at, t) => { for (let i = 0; i < t.length; i++) v.setUint8(at + i, t.charCodeAt(i)); };
    s(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); s(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, "data"); v.setUint32(40, n * 4, true);
    for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, l[i] * 32767, true); v.setInt16(46 + i * 4, r[i] * 32767, true); }
    return v.buffer;
  };
  const makeAirs = () => {
    for (const key of Object.keys(airs)) if (!airs[key].file && (!scores || !scores[key])) { if (airs[key].el) airs[key].el.pause(); delete airs[key]; }
    for (const key of Object.keys(scores || {})) {
      const is = JSON.stringify(scores[key].score);
      if (airs[key] && airs[key].is === is) { airs[key].at = scores[key].at; continue; }
      if (airs[key]) letGo(airs[key]);
      airs[key] = { is: is, at: scores[key].at, dur: scores[key].score.dur, el: null, late: Boolean(scores[key].score.rate) };
      if (!airs[key].late) startAir(key);
    }
    airNear();
  };
  /* A SECTION'S MUSIC IS MADE AS THE FILM COMES NEAR IT, one at a time, and let go again behind it: a twenty-minute film of it at once is a quarter of a gigabyte, and a page that is only looked at needs the part it is on. A drawn scene's is made at once, as it always was. */
  const NEAR_S = 45, FAR_S = 90;
  const letGo = (a) => { if (a.el) { a.el.pause(); try { URL.revokeObjectURL(a.el.src); } catch (e) {} a.el = null; } };
  const airNear = () => {
    let going = Object.keys(airs).some((k) => airs[k].late && airs[k].going);
    for (const key of Object.keys(airs)) {
      const a = airs[key], from = a.at - T, past = T - (a.at + a.dur);
      if (!a.late) continue;
      if (a.el && (from > FAR_S || past > FAR_S)) letGo(a);
      if (!a.el && !a.going && !going && from < NEAR_S && past < 0) { going = true; startAir(key); }
    }
  };
  const startAir = (key) => {
      const mine = airs[key], rate = scores[key].score.rate || SCORE_RATE;
      mine.going = true;
      const here = () => setTimeout(() => { if (airs[key] === mine) airMade(key, makeAir(SCORE, scores[key].score, rate)); }, 0);
      try {
        const u = URL.createObjectURL(new Blob(["const make = " + makeAir.toString() + "; onmessage = (e) => { const b = make(e.data.src, e.data.score, e.data.rate); postMessage(b, [b]); };"], { type: "text/javascript" }));
        const w = new Worker(u);
        w.onmessage = (e) => { if (airs[key] === mine) airMade(key, e.data); w.terminate(); URL.revokeObjectURL(u); };
        w.onerror = () => { w.terminate(); here(); };
        w.postMessage({ src: SCORE, score: scores[key].score, rate: rate });
      } catch (e) { here(); }
  };
  /* Each on its own stretch of the film; one that has drifted, or was sought past, is put back in step. */
  let airAt = 0;
  const airStep = () => {
    if (hushed) { stopAirs(); return; }
    if (Math.abs(T - airAt) > 1) { airAt = T; airNear(); }
    for (const key of Object.keys(airs)) {
      const a = airs[key], t = T - a.at;
      if (!a.el) continue;
      if (t < 0 || t >= a.dur - 0.02) { if (!a.el.paused) a.el.pause(); continue; }
      if (a.vol) a.el.volume = Math.max(0, Math.min(1, volAt(a.vol, t)));
      /* A layer starts from a place in its file, goes round if it was told to, and is over when its file is. */
      const long = a.el.duration, known = long && isFinite(long), to = a.from ? a.from + t : t, spot = a.el.loop && known ? to % long : to;
      if (a.vol && known && !a.el.loop && spot >= long - 0.05) { if (!a.el.paused) a.el.pause(); continue; }
      if (Math.abs(a.el.currentTime - spot) > 0.25) { try { a.el.currentTime = spot; } catch (e) {} }
      if (a.el.paused) a.el.play().catch(() => {});
    }
  };
  const stopAirs = () => { for (const key of Object.keys(airs)) if (airs[key].el) airs[key].el.pause(); };
  /* WHAT SOMEBODY SAID, AS THE MUSIC AFTER THEM (src/film-rant.ts): a file, on its own stretch of the film as a section's music is, and already as loud as it should be. */
  /* And the music's layers (src/film-layers.ts), each with how loud it is at every moment of it. */
  const volAt = ${volAt.toString()};
  const rantAirs = () => {
    const want = Object.fromEntries(shots.filter((s) => s.rant && s.rant.src).map((s) => ["rant " + s.rant.mark, s.rant]));
    shots.forEach((s) => (s.layers || []).forEach((l) => { want["layer " + l.src + (want["layer " + l.src] ? " " + s.startS : "")] = Object.assign({}, l, { at: s.startS + l.at }); }));
    for (const key of Object.keys(airs)) if (airs[key].file && !want[key]) { if (airs[key].el) airs[key].el.pause(); delete airs[key]; }
    for (const key of Object.keys(want)) {
      if (airs[key]) { const w = want[key]; Object.assign(airs[key], { at: w.at, dur: w.dur, from: w.from || 0, vol: w.vol || null }); continue; }
      const el = new Audio(want[key].src);
      if (want[key].vol) { el.volume = 0; el.loop = Boolean(want[key].round); }
      el.preload = "auto";
      airs[key] = { file: true, at: want[key].at, dur: want[key].dur, from: want[key].from || 0, vol: want[key].vol || null, el: el, late: false };
    }
  };
  if (scores && typeof Worker === "function") makeAirs();
  rantAirs();
  /* A cleared find, in the platform's own player (src/find-embed.ts): made when its shot comes up while the film plays, and
     taken away when the shot ends or the video stops, so a paused page asks the platform for nothing. Above everything on the
     stage: nothing of ours is drawn in front of somebody else's player. */
  const embedEl = q("now-embed");
  let embedFor = -1;
  const stopEmbed = () => { if (embedEl && embedFor !== -1) { embedEl.innerHTML = ""; embedEl.hidden = true; embedFor = -1; } };
  const startEmbed = (k, sh, lt) => {
    stopEmbed();
    if (!embedEl || !sh.embed || !sh.find) return;
    const from = Math.max(0, Math.floor(sh.find.atS + Math.max(0, lt)));
    const f = document.createElement("iframe");
    f.src = sh.embed + "&start=" + from + "&end=" + Math.ceil(sh.find.atS + sh.dur);
    f.allow = "autoplay; encrypted-media; picture-in-picture";
    f.referrerPolicy = "strict-origin-when-cross-origin";
    f.title = sh.find.source;
    f.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0";
    embedEl.appendChild(f); embedEl.hidden = false; embedFor = k;
  };
  /* THE JOINS (src/film-joins.ts): a clip's own sound heard across a cut — rising under the shot before it from where
     its file is that much earlier, or falling away under the shot after it — from its own file, on the video's clock,
     as the render lays it. One at a time; anything else stops it. */
  const carries = new Map();
  let carrying = null;
  const stopCarry = () => { if (carrying) { carrying.pause(); carrying = null; } };
  const carryNow = () => {
    const k = shotAt(shots, T), sh = shots[k], next = shots[k + 1], prev = shots[k - 1];
    if (next && next.lead && next.clip && T >= next.startS - next.lead) {
      const left = next.startS - T;
      return { src: next.clip.src, at: next.clip.fromS - left, vol: 1 - left / next.lead };
    }
    if (prev && prev.tail && prev.clip && T < sh.startS + prev.tail) {
      const gone = T - sh.startS;
      return { src: prev.clip.src, at: prev.clip.fromS + prev.dur + gone, vol: (1 - gone / prev.tail) * (prev.under || 1) };
    }
    return null;
  };
  const carryStep = () => {
    const want = playing ? carryNow() : null;
    if (!want) { stopCarry(); return; }
    let a = carries.get(want.src);
    if (!a) { a = new Audio(want.src); a.preload = "auto"; carries.set(want.src, a); }
    if (carrying && carrying !== a) carrying.pause();
    carrying = a;
    a.volume = Math.max(0, Math.min(1, want.vol));
    if (Math.abs((a.currentTime || 0) - want.at) > 0.3) { try { a.currentTime = Math.max(0, want.at); } catch (e) {} }
    if (a.paused) a.play().catch(() => {});
  };
  /* A scene's clips keep the film's clock, each on its own shot's stretch: playing there, and still on its first or last moment outside it. */
  const stopSceneClips = () => { for (const k of Object.keys(stages)) for (const l of Object.keys(stages[k].clips)) stages[k].clips[l].v.pause(); };
  const sceneClips = (st, t) => {
    for (const l of Object.keys(st.clips)) {
      const v = st.clips[l].v, c = st.clips[l].c, lt = t - c.at, end = Math.min(c.dur, c.durS ? Math.max(0, c.durS - 0.05) : Infinity);
      const want = (c.fromS || 0) + Math.max(0, Math.min(lt, end)), off = Math.abs((v.currentTime || 0) - want);
      if (playing && lt >= 0 && lt < end) {
        v.muted = !c.sound;
        if (off > 0.35) { try { v.currentTime = want; } catch (e) {} }
        /* A browser that won't start it with its sound on still shows it. */
        if (v.paused) v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
      } else {
        if (!v.paused) v.pause();
        if (off > 0.05 && !v.seeking) { try { v.currentTime = want; } catch (e) {} }
      }
    }
  };
  const stopAudio = () => { if (audio) { audio.pause(); audio = null; } stopSceneClips(); if (clipEl) clipEl.pause(); if (insetEl) insetEl.pause(); for (const d of drawnOn) d.v.pause(); stopEmbed(); stopCarry(); };
  const startAudio = (sh, lt) => {
    stopAudio();
    if (!sh.sound.take) return;
    let a = audios.get(sh.sound.take);
    if (!a) { a = new Audio(sh.sound.take); a.preload = "auto"; audios.set(sh.sound.take, a); }
    audio = a;
    /* From the voice's first word, wherever in the recording that is (src/film-takes.ts, takeSpan). */
    try { a.currentTime = Math.max(0, lt) + (sh.sound.from || 0); } catch (e) {}
    if (sh.sound.to && a.currentTime >= sh.sound.to) return;
    /* His own recording is one channel, and a browser plays that at full on both speakers, 3 dB over what it is in the file. */
    loudly(a, sh.sound.level || 0, /\.(?:wav|flac)$/.test(sh.sound.take) ? Math.SQRT1_2 : 1);
    a.play().catch(() => {});
  };
  const show = (k, sh) => {
    el.where.textContent = sh.sceneTitle;
    el.label.textContent = sh.label;
    /* Over a generated picture the label sits on a dark plate: it has to be read whatever the picture is. */
    el.label.style.background = (sh.look === "picture" || sh.look === "globe") ? "rgba(0,0,0,0.6)" : "";
    el.label.style.padding = (sh.look === "picture" || sh.look === "globe") ? "0.4cqw 1.1cqw" : "";
    el.label.style.borderRadius = (sh.look === "picture" || sh.look === "globe") ? "0.8cqw" : "";
    el.label.style.color = (sh.look === "picture" || sh.look === "globe") ? "#ECECF1" : "rgba(236,236,241,0.75)";
    el.says.textContent = sh.sound.says;
    el.words.style.fontSize = sh.sound.mode === "vo" ? "17px" : "13.5px";
    el.pos.textContent = sh.look === "credits" ? "After the video" : "Section " + sh.sceneN + " of " + scenes + ", shot " + sh.shot + " of " + sh.shots;
    /* The film's list lights the row of the shot that is on, and brings it into view (the script under this one). */
    if (sh.look !== "credits") document.dispatchEvent(new CustomEvent("film-shot-now", { detail: { at: sh.section + ":" + (sh.shot - 1), root: root } }));
    /* The shot playing is the one "Edit this shot" opens; the credits are not a shot. */
    el.edit.hidden = sh.look === "credits";
    const rec = q("now-rec");
    if (rec) {
      rec.hidden = !sayable(sh);
      rec.href = "/p/" + encodeURIComponent(root.getAttribute("data-project")) + "/film/booth?line=" + encodeURIComponent(sh.section + ":" + (sh.shot - 1));
      rec.textContent = sh.sound.take ? "${RECORD_AGAIN}" : "${RECORD_LINE}";
    }
    el.edit.href = "/p/" + encodeURIComponent(root.getAttribute("data-project")) + "/film/shot?at=" + encodeURIComponent(sh.section + ":" + (sh.shot - 1));
    el.roll.hidden = sh.look !== "credits";
    if (sh.look === "credits") el.roll.innerHTML = (sh.roll || []).map((c) => "<div>" + esc(c) + "</div>").join("");
    el.credit.hidden = !sh.credit;
    el.credit.textContent = sh.credit || "";
    if (el.who) el.who.hidden = !sh.speaker;
    if (el.who && sh.speaker) { el.who.children[0].textContent = sh.speaker.name; el.who.children[1].textContent = sh.speaker.sub; el.who.style.paddingBottom = sh.speaker.up ? "26%" : "15%"; }
    el.caps.hidden = !sh.captions;
    el.kin.hidden = !sh.kinetic;
    if (insetBox && insetEl) {
      const ins = sh.inset;
      insetBox.hidden = !ins;
      if (ins) {
        insetBox.style.cssText = "position:absolute;overflow:hidden;background:#15151A;pointer-events:none;" + (INSET_AT[ins.layout] || INSET_AT.corner);
        if (insetEl.getAttribute("src") !== ins.src) insetEl.setAttribute("src", ins.src);
      } else insetEl.pause();
      /* Side by side, the shot's own picture keeps the left half; otherwise all of it. Put back to nothing, the picture has no right edge and is no width at all: from 19 to 22 December every film's preview was blank. */
      el.pic.style.right = ins && ins.layout === "side" ? "50%" : "0";
    }
    /* An SVG has no "hidden" of its own to set. */
    el.ramp.style.display = sh.ramp || sh.montage || sh.page ? "block" : "none";
    if (!sh.kinetic) el.pic.style.transform = "";
    /* A motion graphic told as a speed ramp is the ramp. */
    el.draw.hidden = sh.look !== "drawing" || Boolean(sh.ramp);
    /* A generated picture: the file, from the media route. Set only when it changes, so a shot isn't fetched again each time it comes round. */
    /* A title card over a clip: its words, eased in as it starts (src/film-title.ts). */
    /* A title card's words, or what is laid over a clip in a part of the screen or with a year in its corner. */
    const laidOver = sh.title || (sh.over ? OVER_OPEN + sh.over + "</svg>" : "");
    if (titleEl) { titleEl.hidden = !laidOver; if (laidOver) titleEl.innerHTML = laidOver; }
    el.img.hidden = sh.look !== "picture";
    el.globe.hidden = sh.look !== "globe";
    /* A still moved with its depth is drawn into its own canvas, shown once its two pictures have arrived (below). */
    el.deep.hidden = true;
    if (sh.look === "picture" && sh.image && el.img.getAttribute("src") !== sh.image) el.img.setAttribute("src", sh.image);
    el.you.hidden = sh.look !== "you";
    /* A clip of the person's own: the file, from the media route, set when it changes. Leaving the shot stops it. */
    if (clipEl) {
      /* In a scene, the clip is the scene's. */
      const plain = sh.look === "clip" && !sh.scene;
      if (plain && sh.clip) onClip(sh.clip.src, sh.mix, sh.clip.fromS || 0, sh.section + ":" + sh.shot);
      /* Clips cut together open their own first one below, over whoever is still on. */
      if (!sh.montage) { clipEl.hidden = !plain; if (!plain) clipEl.pause(); }
      /* Heard only where the shot's sound is the clip's own ("Use its own sound"). */
      clipEl.muted = !(plain && sh.clip && sh.clip.sound);
    }
    /* What an unmade shot will show is said in words, and not under words already on the picture. */
    const isFramed = sh.look === "framed" || ((sh.look === "ghost" || sh.look === "hold") && !sh.kinetic);
    el.framed.hidden = !isFramed;
    if (isFramed) {
      el.framed.style.background = sh.look === "framed" ? "#121216" : "transparent";
      el.framed.style.borderStyle = sh.look === "framed" ? "solid" : "dashed";
      const find = sh.find ? '<a href="' + esc(sh.find.href) + '" target="_blank" rel="noopener" style="display:block;margin-top:1.4cqw;font-size:2.6cqw;color:rgba(236,236,241,0.7);text-decoration:none">' + esc(sh.find.source) + " · Open it at " + fmt(Math.floor(sh.find.atS)) + " &nearr;</a>" : "";
      el.framed.innerHTML = '<div style="font-size:3.4cqw;line-height:1.4;color:rgba(236,236,241,0.6)">' + esc(sh.what) + "</div>" + find;
    }
  };
  /*
   * THE FINISHED COPY OF A SHOT (src/film-looks.ts): on a shot this page can only play roughly, that shot as the export
   * makes it, over everything the page draws, in step with the clock. The sound goes on being the page's own. Which it is
   * playing is said under the player. Made when somebody presses for it and never by itself: each is a machine's time.
   */
  const doneEls = root.querySelectorAll ? [...root.querySelectorAll(".now-done")] : [], howEl = q("now-how-says"), howAgain = q("now-how-again");
  let looks = {}, looksNo = 0, lookFull = false, lookBusy = false, howWas = "", doneOn = null;
  const lookAt = (s) => s.section + ":" + (s.shot - 1);
  const doneFor = (src, not) => {
    const have = doneEls.find((v) => v.getAttribute("src") === src);
    if (have) return have;
    const v = doneEls.find((x) => x !== not);
    v.setAttribute("src", src);
    v.onloadeddata = v.onseeked = () => { if (!playing) render(); };
    return v;
  };
  const doneStep = (k, sh, lt) => {
    if (!doneEls.length) return false;
    const l = lent || !sh.rough ? null : looks[lookAt(sh)] || null, v = l && l.src ? doneFor(l.src, null) : null;
    let on = false;
    if (v) {
      const want = Math.min(lt, Math.max(0, (v.duration || sh.dur) - 0.05)), off = Math.abs((v.currentTime || 0) - want);
      if (off > (playing ? 0.2 : 0.04)) { try { v.currentTime = want; } catch (e) {} }
      if (playing && want === lt) { if (v.paused) v.play().catch(() => {}); } else if (!v.paused) v.pause();
      on = v.readyState >= 2 && (v === doneOn || off < 0.5);
    }
    for (const x of doneEls) { const show = on && x === v; if (x.hidden === show) x.hidden = !show; if (x !== v && !x.paused) x.pause(); }
    doneOn = on ? v : null;
    /* The next one is opened before its cut, on the other player. */
    const nx = playing && sh.startS + sh.dur - T < 3 ? shots[k + 1] : null, nl = nx && nx.rough ? looks[lookAt(nx)] : null;
    if (nl && nl.src && nl.src !== (l && l.src)) { const w = doneFor(nl.src, v); if (w !== v && w.currentTime > 0.05) { try { w.currentTime = 0; } catch (e) {} } }
    const says = !sh.rough || lent ? "" : on ? "Finished look: this is how the shot will come out." : "This shot is a rough look here, because of " + sh.rough + "." + (l && l.state === "failed" ? " The finished one couldn’t be made." : l && l.state === "making" ? " The finished one is being made. It takes about a minute." : l && l.state === "ready" ? " The finished one is opening." : lookFull ? " No more finished ones can be made today." : lookBusy ? " Another shot is being finished first. Press again in a minute." : "");
    /* Said again when what there is to press changes, though the words are the same. */
    const how = says + "|" + (l ? l.state : "");
    if (howEl && how !== howWas) { howWas = how; howEl.textContent = says; howAgain.textContent = l && l.state === "failed" ? "Try again" : "See it finished"; howAgain.hidden = on || lookFull || !l || (l.state !== "failed" && l.state !== "none"); }
    return on;
  };
  const looksGet = async () => {
    const no = ++looksNo;
    try {
      const r = await fetch("/p/" + encodeURIComponent(root.getAttribute("data-project")) + "/film/looks");
      if (!r.ok || no !== looksNo) return;
      const got = await r.json();
      if (no !== looksNo) return;
      looks = Object.fromEntries(got.looks.map((x) => [x.at, x]));
      if (!playing) render();
    } catch (e) {}
  };
  const lookAsk = async (at, again) => {
    const no = looksNo;
    try {
      const r = await fetch("/p/" + encodeURIComponent(root.getAttribute("data-project")) + "/film/looks?at=" + encodeURIComponent(at) + (again ? "&again=1" : ""), { method: "POST" });
      if (!r.ok || no !== looksNo) return;
      const s = (await r.json()).state;
      if (s === "many") lookFull = true;
      else if (s === "busy") { lookBusy = true; howWas = ""; }
      else if (looks[at]) { if (s === "ready") await looksGet(); else looks[at].state = s; }
      if (!playing) render();
    } catch (e) {}
  };
  const looksGo = async () => {
    if (!lent && !document.hidden && shots.some((s) => s.rough)) {
      if (Object.values(looks).some((x) => x.state === "making")) await looksGet();
    }
    setTimeout(looksGo, 4000);
  };
  if (howAgain) howAgain.addEventListener("click", () => { const s = shots[shotAt(shots, T)]; howWas = ""; const l = looks[lookAt(s)]; lookBusy = false; void lookAsk(lookAt(s), Boolean(l && l.state === "failed")); });
  if (doneEls.length) looksGet().then(looksGo);
  const render = () => {
    const k = shotAt(shots, T), sh = shots[k], lt = T - sh.startS;
    const done = doneStep(k, sh, lt);
    if (k !== last) { show(k, sh); if (playing) { startAudio(sh, lt); startEmbed(k, sh, lt); } else stopEmbed(); last = k; }
    /* Paused at a shot's start, it shows the shot as it stands at its end,
       the way the walk-through does; playing, it draws itself in. */
    const at = !playing && lt < 0.05 ? Math.max(sh.dur, 6) - 0.01 : lt;
    drawnAt(sh, Math.min(at, Math.max(0, sh.dur - 0.05)), shots[k + 1]);
    if (sh.look === "drawing" && sh.drawing && !sh.ramp && g()) g().innerHTML = E.marks(sh.drawing.design, sh.drawing.words, at, sh.dur, FONT);
    /* A section told as one scene: this moment of it, over whatever the shot would have shown. */
    if (sceneEl) {
      const st = sh.scene ? stageOf(sh.scene.key) : null;
      sceneEl.hidden = !st;
      if (st) sceneClips(st, sh.scene.at + lt);
      if (st) SC.draw(sceneEl, st.scene, sh.scene.at + lt, st.kit, true);
    }
    /* The camera on a still: where its move has it at this moment. Words that move push the whole picture themselves. */
    if (sh.look === "picture") {
      const c = sh.camera || { move: "in", x: 0.5, y: 0.5 };
      /* Parallax and a rack focus: this moment of the still, drawn by the engine from the picture and its depth — the code the render draws it with. Until both have arrived the picture pushes in, as it does when its depth was never read. */
      const tex = sh.depth && sh.image && !sh.kinetic ? surface(sh.image, () => render()) : null;
      const dep = tex ? surface(sh.depth, () => render()) : null;
      if (tex && dep) {
        const x = el.deep.getContext("2d"), im = x.createImageData(DEEP_W, DEEP_H);
        D.frame(tex, dep, DEEP_W, DEEP_H, lt, sh.dur, c, im.data);
        x.putImageData(im, 0, 0);
      }
      /* A photo on a table: this moment of it, drawn by the engine the render draws it with, on the same canvas. */
      const laid = c.move === "table" && sh.image && !sh.kinetic ? surface(sh.image, () => render(), TABLE_W * 2) : null;
      if (laid) {
        const x = el.deep.getContext("2d"), im = x.createImageData(TABLE_W, TABLE_H);
        TB.frame(laid, TABLE_W, TABLE_H, lt, sh.dur, c, im.data);
        x.putImageData(im, 0, 0);
      }
      el.deep.hidden = !(tex && dep) && !laid;
      /* A montage draws its own pictures, in the picture over the stage. */
      el.img.hidden = Boolean(tex && dep) || Boolean(laid) || Boolean(sh.montage) || Boolean(sh.page);
      /* Under the canvas while the two arrive, the picture pushes in: a move stillMove doesn't know is the slow push. */
      const m = stillMove(c.move, c.x, c.y, lt, sh.dur);
      el.img.style.transform = sh.kinetic ? "" : "translate(" + (m.x * 100).toFixed(3) + "%," + (m.y * 100).toFixed(3) + "%) scale(" + m.k.toFixed(4) + ")";
    }
    /* Read it: the band over the passage, as the render dims it (src/film-player.ts, readBand). */
    const reading = sh.look === "picture" && sh.camera && sh.camera.move === "read" && !sh.kinetic && !sh.page;
    if (readA && readB) readA.hidden = readB.hidden = !reading;
    if (reading && readA && readB) {
      const top = Math.max(0, Math.min(1 - READ_BAND, sh.camera.y - READ_BAND / 2));
      readA.style.height = (top * 100).toFixed(2) + "%";
      readB.style.height = ((1 - top - READ_BAND) * 100).toFixed(2) + "%";
    }
    /* A globe: this moment of it, drawn by the engine from its picture — the code the render draws it with. */
    if (sh.look === "globe" && sh.image) {
      const tex = surface(sh.image, () => render());
      if (tex) {
        const x = el.globe.getContext("2d"), im = x.createImageData(GLOBE_W, GLOBE_H);
        G.frame(tex, GLOBE_W, GLOBE_H, lt, sh.dur, im.data);
        x.putImageData(im, 0, 0);
      }
    }
    /* A clip plays from its start for the shot's length, in step with the film's clock: put back where the clock
       says when it has drifted, and left on its last frame when it is shorter than the shot. Paused, it stands on
       the moment the clock is at. */
    /* By where the clip itself has got to: it may run up to a third of a second off the film's clock before it is put back, which is most of a word. */
    const said = sh.clip && clipEl && clipEl.getAttribute("src") === sh.clip.src ? (clipEl.currentTime || 0) - (sh.clip.fromS || 0) : lt;
    const over = Boolean(sh.clip && sh.clip.sound && sh.clip.bleep && !sh.scene && sh.clip.bleep.some((x) => said >= x[0] && said < x[1]));
    bleeping(playing && over);
    let cut = false;
    if (sh.look === "clip" && clipEl && sh.clip && !sh.scene) {
      /* A shot of an old film stops where that shot does: its file goes on into the next one. */
      const end = Math.min(sh.clip.durS ? Math.max(0, sh.clip.durS - 0.05) : Infinity, sh.clip.tillS ? Math.max(0, sh.clip.tillS - sh.clip.fromS - 0.05) : Infinity);
      /* From where it comes in: the start of an upload, the moment's start in a video from the library. */
      const speed = (sh.clip.view && sh.clip.view.rate) || 1, st = sh.stutter ? stutterAt(lt, STUTTER_FRAMES, STUTTER_PLAYS) : null, far = (st ? st.far : lt) * speed;
      const want = (sh.clip.fromS || 0) + Math.min(far, end);
      const again = Boolean(st && st.again >= 0);
      frameClip(clipEl, sh.clip.view, lt / Math.max(0.1, sh.dur));
      if (over || !sh.clip.sound) { const loud = over ? 0 : 1; if (clipEl.volume !== loud) clipEl.volume = loud; } else loudly(clipEl, sh.clip.level || 0, heardAt(sh.heard, lt));
      const off = Math.abs((clipEl.currentTime || 0) - want);
      if (playing && far < end && !(st && st.again >= 0)) {
        if (off > 0.35) { try { clipEl.currentTime = want; } catch (e) {} }
        if (clipEl.paused) clipEl.play().catch(() => {});
      } else {
        if (!clipEl.paused) clipEl.pause();
        if (off > 0.05) { try { clipEl.currentTime = want; } catch (e) {} }
      }
      if (cutEl) cut = cutOut(k, sh, lt, again ? (sh.clip.fromS || 0) + st.again / 30 : want, playing && far < end && !again);
    } else if (cutEl) cut = cutOut(k, sh, lt, 0, false);
    /* The take over the picture runs on the same clock, from its own start, and holds its last frame if the shot is longer. */
    if (sh.inset && insetEl) {
      const end = sh.inset.durS ? Math.max(0, sh.inset.durS - 0.05) : Infinity;
      const want = Math.min(lt + (sh.inset.fromS || 0), end);
      const off = Math.abs((insetEl.currentTime || 0) - want);
      if (playing && want < end) {
        if (off > 0.35) { try { insetEl.currentTime = want; } catch (e) {} }
        if (insetEl.paused) insetEl.play().catch(() => {});
      } else {
        if (!insetEl.paused) insetEl.pause();
        if (off > 0.05) { try { insetEl.currentTime = want; } catch (e) {} }
      }
    }
    /* And stops on its last: what the microphone heard after it is not the film's. */
    if (audio && sh.sound.to && !audio.paused && audio.currentTime >= sh.sound.to) audio.pause();
    if (sh.look === "you") for (const m of el.you.children) m.setAttribute("stroke-dashoffset", String(playing ? 1 - ease(lt / 1.4) : 0));
    /* A cut is a cut. The first shot of a section dissolves in when the rule
       says so: black over the picture, clearing as the canvas clears it. */
    el.pic.style.opacity = String(sh.faint ? 0.4 : 1);
    el.black.style.opacity = String(playing && sh.tin === "dissolve" ? ((1 - ease(lt / DISSOLVE_S)) * DISSOLVE_DEPTH).toFixed(3) : 0);
    /* The house look's chapter mark (src/house.ts): the section's number and title, faded in and out over its first seconds, as the encoder lays it. Paused inside those seconds, it stands. */
    if (chapterEl && house) {
      const c = house.chapters.find((x) => T >= x.start && T < x.start + house.chapterS);
      if (!c) chapterEl.style.opacity = "0";
      else {
        if (chapterEl.dataset.at !== String(c.start)) { chapterEl.innerHTML = c.svg; chapterEl.dataset.at = String(c.start); const sv = chapterEl.firstElementChild; if (sv) { sv.setAttribute("width", "100%"); sv.setAttribute("height", "100%"); } }
        const into = T - c.start, f = house.fadeS;
        chapterEl.style.opacity = String(playing ? Math.max(0, Math.min(1, into / f, (house.chapterS - into) / f)).toFixed(3) : 1);
      }
    }
    const ws = String(sh.sound.text || "").split(/\\s+/).filter(Boolean);
    if (sh.kinetic) {
      /* Words that move: the sentence being said, whole, each word brighter once it is reached; paused, all of it stands lit. */
      const k = kineticAt(sh.sound.text, lt, sh.dur), w = el.kin.firstElementChild;
      w.innerHTML = playing ? esc(k.said) + '<span style="opacity:0.42">' + esc(k.rest) + "</span>" : esc(k.chunk);
      w.style.fontSize = k.size.toFixed(2) + "cqw";
      w.style.opacity = String(playing ? k.op.toFixed(3) : 1);
      w.style.transform = playing ? "scale(" + k.scale.toFixed(3) + ")" : "";
      el.pic.style.transform = "scale(" + (playing ? k.push : 1).toFixed(3) + ")";
    }
    /* A speed ramp: the clock where the film's clock has it, playing or stopped. */
    /* A real page (src/film-page.ts). Its photo is one element, moved: made again thirty times a second it would be read again thirty times a second. */
    if (sh.page && !sh.ramp && !sh.montage) {
      const drawn = pageMarks(Object.assign({ dur: sh.dur, image: sh.image }, sh.page), lt), end = drawn.indexOf("/>", drawn.indexOf("<image")) + 2, had = el.ramp.querySelector("image[data-page]");
      if (!had || had.getAttribute("data-page") !== sh.image) el.ramp.innerHTML = drawn.slice(0, end).replace("<image ", '<image data-page="' + sh.image.replace(/"/g, "") + '" ') + "<g>" + drawn.slice(end) + "</g>";
      else { for (const [, k, v] of drawn.slice(drawn.indexOf("<image"), end).matchAll(/ (x|y|width|height)="([^"]*)"/g)) had.setAttribute(k, v); el.ramp.querySelector("g").innerHTML = drawn.slice(end); }
    }
    if (sh.ramp) el.ramp.innerHTML = rampMarks(Object.assign({ dur: sh.dur }, sh.ramp, RAMP_LOOK), lt);
    running(sh, lt);
    /* A ring or an arrow on what is on (src/film-mark.ts), drawn on and then going where the thing goes. */
    if (markEl) {
      const svg = sh.marks ? markSvg(sh.marks, lt, MARK_FONT) : "";
      if (svg !== markWas) { markWas = svg; markEl.innerHTML = svg; markEl.hidden = !svg; const s = markEl.firstElementChild; if (s) { s.setAttribute("width", "100%"); s.setAttribute("height", "100%"); s.style.display = "block"; } }
    }
    /* Words on the screen over what is on (src/film-over.ts), each from its moment. */
    if (noteEl) {
      const n = (sh.notes || []).find((x) => !(x.behind && cut) && lt >= x.at && lt < x.till), up = (sh.count || []).find((x) => lt >= x.at && lt < x.till), svg = (n ? n.svg : "") + (up ? up.svg : "");
      /* The words and the running count (src/film-count.ts), each a picture over the whole of it. */
      if (svg !== noteWas) { noteWas = svg; noteEl.innerHTML = svg; noteEl.hidden = !svg; for (const s of noteEl.children) { s.setAttribute("width", "100%"); s.setAttribute("height", "100%"); s.style.cssText = "display:block;position:absolute;inset:0"; } }
    }
    /* A montage: the picture that is on, redrawn only when what is drawn changes, so a picture isn't set again thirty times a second. */
    if (!(sh.montage && sh.montage.together) || sh.scene) stopTiles();
    if (sh.montage) {
      const drawn = montageMarks(Object.assign({ dur: sh.dur }, sh.montage, MONTAGE_LOOK), lt);
      if (drawn !== montageWas) el.ramp.innerHTML = montageWas = drawn;
      const starts = montageCuts(sh.dur, sh.montage.cuts.length, sh.montage.edges);
      let on = 0;
      for (let k = 0; k < starts.length; k++) if (lt >= starts[k]) on = k;
      /* A video cut plays under the marks, from where it comes in, in step with the clock as a clip does; a still cut hides it. */
      const cut = sh.montage.cuts[on];
      if (sh.montage.together) {
        if (clipEl) { clipEl.hidden = true; if (!clipEl.paused) clipEl.pause(); }
        /* Under a finished copy they would be played for nobody, and it is they that a browser is slow with. */
        if (done) stopTiles(); else playTiles(sh, lt);
      } else if (clipEl && done) { if (!clipEl.paused) clipEl.pause(); }
      else if (clipEl) {
        const vid = Boolean(cut && cut.video);
        if (vid) onClip(cut.image, on ? null : sh.mix, cut.from || 0, sh.section + ":" + sh.shot + "." + on);
        clipEl.hidden = !vid;
        clipEl.muted = true;
        if (vid) {
          frameClip(clipEl, cut.view, cut.view ? (lt - starts[on]) / Math.max(0.1, (starts[on + 1] || sh.dur) - starts[on]) : 0);
          const stop = cut.till ? Math.max(0, cut.till - (cut.from || 0) - 0.05) : Infinity;
          const want = (cut.from || 0) + Math.min(stop, Math.max(0, lt - starts[on]) * ((cut.view && cut.view.rate) || 1));
          const off = Math.abs((clipEl.currentTime || 0) - want);
          if (playing && lt - starts[on] < stop) {
            if (off > 0.35) { try { clipEl.currentTime = want; } catch (e) {} }
            if (clipEl.paused) clipEl.play().catch(() => {});
          } else {
            if (!clipEl.paused) clipEl.pause();
            if (off > 0.05) { try { clipEl.currentTime = want; } catch (e) {} }
          }
        } else if (!clipEl.paused) clipEl.pause();
      }
      if (sh.montage.beeps) {
        const key = sh.section + ":" + sh.shot + ":" + on;
        if (playing && key !== beepWas && lt - starts[on] < 0.25) beep();
        beepWas = key;
      }
    } else { montageWas = ""; beepWas = ""; }
    /* Only while the film plays: a page that is only looked at opens nothing ahead. */
    if (mixing) { if (playing && sh.mix && lt < sh.mix.dur) mixing.style.opacity = sh.mix.hold ? "1" : (1 - lt / sh.mix.dur).toFixed(3); else endMix(); }
    if (playing && clipEl) openNext(k, lt);
    soft(sh, lt);
    gone(sh, lt);
    tones(sh, lt);
    crossing(sh, lt);
    if (sh.captions) {
      /* Over a section's title while that is up (src/house.ts), and the same captions the file has (src/film-captions.ts). */
      const up = house && house.chapters.some((x) => T >= x.start && T < x.start + house.chapterS) ? "26%" : el.caps.getAttribute("data-up");
      if (el.caps.style.bottom !== up) el.caps.style.bottom = up;
      const c = (sh.caps || []).find((x) => lt >= x.a && lt < x.b);
      el.caps.hidden = !c;
      if (c) el.caps.firstElementChild.textContent = c.text;
    }
    const n = sh.sound.mode === "vo" && playing ? Math.min(ws.length, Math.floor(lt * 2.6) + 1) : ws.length;
    el.shown.textContent = ws.slice(0, n).join(" ");
    el.shown.style.color = sh.sound.mode === "vo" && sh.sound.take ? "#ECECF1" : "rgba(236,236,241,0.7)";
    el.rest.textContent = n < ws.length ? " " + ws.slice(n).join(" ") : "";
    el.clock.textContent = fmt(Math.floor(T)) + " / " + fmt(Math.floor(totalS));
    /* The Timeline lens's playhead (src/ui/pages/film-timeline.ts): where the film is, along the strip. */
    if (head) head.style.left = Math.min(100, (T / headS) * 100).toFixed(3) + "%";
    /* Where the playhead is, for the conversation's Talk (src/ui/pages/film-talk.ts): what is said there lands in this scene. */
    if (document.body) {
      document.body.dataset.filmAt = String(Math.floor(T));
      document.body.dataset.filmScene = sh.section;
      /* And in this shot: "him" and "this", said under the film, are what is on it (src/film-edit.ts). */
      document.body.dataset.filmShot = sh.section + ":" + (sh.shot - 1);
    }
    el.state.textContent = playing ? "playing" : "paused";
    el.play.textContent = playing ? "❚❚" : "▶";
    el.play.title = playing ? "Pause (space)" : "Play (space)";
    el.big.hidden = playing || T >= 0.05;
  };
  /* The reel: stretches of the film played one after another, then a stop. Anything else the person presses ends it. */
  let reel = null;
  const stopReel = (finished) => { if (!reel) return; const done = reel.done; reel = null; done(!!finished); };
  /* THE END RUNS BACK INTO THE START (the loop rule, src/film-wide.ts): at the end the last frame holds, as long as the file holds and turns, and then the film plays again from its first frame. The file crosses from one picture to the other; the page cuts, after the same wait. When the wait began, or 0. */
  let tailAt = 0;
  const tick = (now) => {
    if (playing) {
      T = T0 + (now - t0) / 1000;
      if (T >= totalS && loop && !reel) {
        if (!tailAt) { tailAt = now; stopAudio(); stopTune(); }
        if (now - tailAt >= (loop.hold + loop.turn) * 1000) { tailAt = 0; T = 0; T0 = 0; t0 = now; last = -1; beepWas = ""; if (tune) { tuneTo(0); tuneAt = now; tune.volume = 0; tune.play().catch(() => {}); } }
        else T = totalS - 0.01;
      }
      else if (T >= totalS) { T = totalS - 0.01; playing = false; stopAudio(); stopTune(); }
    }
    if (playing && reel) {
      const nx = reelNext(reel.items, reel.idx, T);
      if (nx === "end") { T = reel.items[reel.idx].until - 0.01; playing = false; stopAudio(); stopTune(); stopReel(true); }
      else if (nx !== null) { reel.idx = nx; T = reel.items[nx].from + 0.01; T0 = T; t0 = now; last = -1; tuneTo(T); reel.step(nx); }
    }
    render();
    carryStep();
    if (playing) { tuneStep(shotAt(shots, T), now); airStep(); }
    if (playing) requestAnimationFrame(tick);
  };
  const play = () => {
    if (T >= totalS - 0.05) T = 0;
    /* A beep heard on pressing Play belongs to no cut: start counting from the cut the clock is already in. */
    beepWas = ""; tailAt = 0;
    /* Opened on the press, as a browser asks, where anything has to be turned up. */
    if (shots.some((s) => (s.clip && s.clip.sound && s.clip.level > 0) || s.sound.level > 0)) { try { soundBus().ctx.resume(); } catch (e) {} }
    playing = true; T0 = T; t0 = performance.now(); last = -1;
    /* Opened on the press itself, so a browser that asks for a press before a video is heard counts this one for both. */
    if (spareEl && spareEl.load && !spareEl.getAttribute("src")) spareEl.load();
    if (tune) { tuneTo(T); tuneAt = t0; tune.volume = 0; tune.play().catch(() => {}); }
    requestAnimationFrame(tick);
  };
  const pause = () => { playing = false; stopAudio(); stopTune(); render(); };
  const seek = (t) => { T = Math.max(0, Math.min(totalS - 0.01, t)); last = -1; tailAt = 0; if (playing) { T0 = T; t0 = performance.now(); tuneTo(T); } render(); };
  /* The film changed under the player (the conversation switched a rule, a
     shot was edited): the page puts the new shots in #film-play and says so,
     and the player carries on from where it is, without a reload. */
  const lend = (list, quiet) => { lent = true; hushed = Boolean(quiet); shots = list; totalS = list[list.length - 1].startS + list[list.length - 1].dur; last = -1; if (hushed) stopAirs(); render(); };
  const giveBack = () => { if (!lent) return; lent = false; hushed = false; pause(); reload(); };
  const reload = () => {
    /* Lent: what is on the page now is read when it comes back. */
    if (lent) return;
    try {
      const next = JSON.parse(dataEl.textContent);
      shots = next.shots; totalS = next.totalS; last = -1;
      /* A copy is of the shot as it was: none is shown until it is known which still are. */
      if (doneEls.length) { looks = {}; looksGet(); }
      strips();
      if (house && next.house) house = next.house;
      if (music && next.music) music.levels = next.music.levels;
      scores = next.scores;
      loop = next.loop || null;
      if (typeof Worker === "function") makeAirs();
      rantAirs();
      T = Math.min(T, Math.max(0, totalS - 0.01));
      render();
    } catch (e) {}
  };
  /* The buttons drive every player in step with this one (just this one, unpaired). */
  el.play.addEventListener("click", () => drive("toggle"));
  el.big.addEventListener("click", () => drive("play"));
  const phoneB = q("now-phone");
  /* Stopped and started again, so what is already playing goes through it too. */
  if (phoneB) phoneB.addEventListener("click", () => {
    const was = playing;
    if (was) drive("toggle");
    phoneTo(!phoneOn);
    phoneB.setAttribute("aria-pressed", String(phoneOn)); phoneB.textContent = phoneOn ? "Phone speaker, on" : "Hear it on a phone";
    if (was) drive("toggle");
  });
  q("now-prev").addEventListener("click", () => { const k = shotAt(shots, T); drive("seek", T - shots[k].startS > 1 ? shots[k].startS : shots[Math.max(0, k - 1)].startS); });
  q("now-next").addEventListener("click", () => { const k = shotAt(shots, T); if (k + 1 < shots.length) drive("seek", shots[k + 1].startS); });
  /* FULL SCREEN: the whole film, big, with its sound, and nothing to export first. The frame goes over the page, and into
     the browser's own full screen where there is one; an iPhone has none for anything but a bare video, so there it is the
     whole of the page. A scene is drawn at the size it is shown, up to 1280 across, which a laptop keeps up with. */
  const theatre = q("now-theatre"), bar = q("now-bar"), full = q("now-full");
  if (theatre && bar && full) {
    const at = q("now-bar-at"), barPlay = q("now-bar-play"), barClock = q("now-bar-clock"), frame = q("now-frame");
    let wide = false, seen = 0, step = 0;
    const home = document.createElement("div");
    const size = (w) => { if (sceneEl && sceneEl.width !== w) { sceneEl.width = w; sceneEl.height = Math.round((w * 9) / 16); } };
    const still = () => { if (wide) theatre.classList.toggle("now-idle", playing && performance.now() - seen > 2600); };
    const stirred = () => { seen = performance.now(); still(); };
    const follow = () => {
      if (!wide) return;
      if (document.activeElement !== at || playing) at.value = String(T);
      barPlay.textContent = playing ? "❚❚" : "▶"; barPlay.title = playing ? "Pause" : "Play"; barPlay.setAttribute("aria-label", barPlay.title);
      barClock.textContent = fmt(Math.floor(T)) + " / " + fmt(Math.floor(totalS));
      still(); step = requestAnimationFrame(follow);
    };
    const close = () => {
      if (!wide) return;
      wide = false; cancelAnimationFrame(step);
      theatre.classList.remove("now-idle", "now-wide"); home.replaceWith(theatre); document.documentElement.classList.remove("now-still"); bar.hidden = true; size(960); render();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      full.focus();
      if (root.handRemarks) root.handRemarks();
    };
    full.addEventListener("click", () => {
      wide = true; theatre.classList.add("now-wide");
      /* Out to the page itself while it is big: inside the column it would sit under whatever the page puts on top. */
      theatre.replaceWith(home); document.body.appendChild(theatre); document.documentElement.classList.add("now-still"); bar.hidden = false; at.max = String(totalS);
      const on = () => { size(Math.max(960, Math.min(1280, Math.round((frame.clientWidth * (window.devicePixelRatio || 1)) / 16) * 16))); render(); };
      if (theatre.requestFullscreen) theatre.requestFullscreen().then(on, on); else on();
      stirred(); follow(); barPlay.focus(); drive("play");
    });
    /* TALKED BACK TO (src/film-remarks.ts): stopped where something is wrong, said, and on again. Kept on this device until it is sent, so closing the page loses none of it. */
    const sayBox = q("now-say"), sayBtn = q("now-bar-say"), pid = root.getAttribute("data-project");
    if (sayBox && sayBtn && pid) {
      const words = sayBox.querySelector("textarea"), micB = sayBox.querySelector(".now-say-mic"), count = sayBox.querySelector(".now-say-n"), KEY = "aldershot.said." + pid;
      let said = [], spot = null, rec = null;
      try { said = JSON.parse(localStorage.getItem(KEY) || "[]"); if (!Array.isArray(said)) said = []; } catch (e) {}
      const keep = () => { try { if (said.length) localStorage.setItem(KEY, JSON.stringify(said)); else localStorage.removeItem(KEY); } catch (e) {} sayBtn.textContent = said.length ? "Say what\u2019s wrong (" + said.length + ")" : "Say what\u2019s wrong"; };
      const shut = (on) => { if (rec) { rec.onstop = null; rec.stop(); rec.stream.getTracks().forEach((t) => t.stop()); rec = null; } sayBox.hidden = true; spot = null; words.value = ""; micB.textContent = "Speak"; if (on) drive("play"); };
      const ask = () => { if (!sayBox.hidden) return; const k = shotAt(shots, T), s = shots[Math.min(k, shots.length - 1)]; if (!s || !s.section) return; if (playing) drive("toggle"); spot = { at: s.section + ":" + (s.shot - 1), s: Math.round(T * 10) / 10 }; count.textContent = ""; sayBox.hidden = false; words.focus(); };
      sayBtn.addEventListener("click", ask);
      sayBox.querySelector(".now-say-no").addEventListener("click", () => shut(true));
      const add = () => { const t = words.value.trim(); if (t && spot) { said.push({ ...spot, text: t }); keep(); } shut(true); barPlay.focus(); };
      sayBox.addEventListener("submit", (e) => { e.preventDefault(); add(); });
      words.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); add(); } else if (e.key === "Escape") { e.preventDefault(); shut(true); } });
      micB.addEventListener("click", async () => {
        if (rec) { rec.stop(); return; }
        let st;
        try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { count.textContent = "Your microphone can\u2019t be reached. Type it instead."; return; }
        const bits = [];
        rec = new MediaRecorder(st); rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
        rec.onstop = async () => {
          st.getTracks().forEach((t) => t.stop()); rec = null; micB.textContent = "Hearing it"; micB.disabled = true;
          try { const b = new Blob(bits, { type: bits[0] ? bits[0].type : "audio/webm" }), r = await fetch("/api/dictate", { method: "POST", headers: { "content-type": b.type || "audio/webm" }, body: b }), j = await r.json(); if (!r.ok || !j.text) throw new Error(j.error || ""); words.value = (words.value.trim() ? words.value.trim() + " " : "") + j.text; count.textContent = ""; }
          catch (e) { count.textContent = "I didn\u2019t catch that. Try again, or type it."; }
          micB.disabled = false; micB.textContent = "Speak"; words.focus();
        };
        rec.start(); micB.textContent = "Listening. Press when done";
      });
      document.addEventListener("keydown", (e) => { if (wide && sayBox.hidden && (e.key === "n" || e.key === "N") && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); ask(); } });
      const tell = (t) => { if (window.toast) window.toast(t); };
      const hand = async () => {
        if (!said.length) return;
        const all = said; said = []; keep();
        try {
          const r = await fetch("/p/" + encodeURIComponent(pid) + "/film/remarks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ said: all }) }), j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || "");
          tell(j.says);
          if (j.done) document.dispatchEvent(new CustomEvent("film-changed", { detail: { why: "said", said: j.says, failed: () => location.reload() } }));
        } catch (e) { said = all.concat(said); keep(); tell("What you said couldn\u2019t be sent. It\u2019s kept here: open full screen and close it to try again."); }
      };
      root.handRemarks = () => { if (!sayBox.hidden) shut(false); void hand(); };
      keep();
    }
    q("now-bar-close").addEventListener("click", close);
    barPlay.addEventListener("click", () => { stirred(); drive("toggle"); });
    at.addEventListener("input", () => { stirred(); drive("seek", Number(at.value)); });
    /* A press on the picture stops and starts it, as anywhere; on a phone the first one only brings the controls back. */
    frame.addEventListener("click", (e) => { if (!wide || e.target.closest("button, a")) return; const hid = theatre.classList.contains("now-idle"); stirred(); if (!hid) drive("toggle"); });
    for (const k of ["pointermove", "keydown"]) theatre.addEventListener(k, stirred);
    document.addEventListener("fullscreenchange", () => { if (wide && !document.fullscreenElement && theatre.requestFullscreen) close(); });
    document.addEventListener("keydown", (e) => { if (wide && e.key === "Escape" && !e.defaultPrevented) close(); });
  }
  render();
  board();
  const watch = (items, step, done) => { stopReel(false); pause(); reel = { items, idx: 0, step, done }; seek(items[0].from + 0.01); step(0); play(); };
  return { root, pair: root.getAttribute("data-pair"), play, pause, seek, reload, isPlaying: () => playing, shots: () => shots, at: () => T, lend, giveBack, watch, stopReel };
}

const found = typeof document.querySelectorAll === "function" ? [...document.querySelectorAll(".film-now")] : [];
const roots = found.length ? found : [document.getElementById("now")].filter(Boolean);
const players = [];
const groupOf = (p) => (p.pair ? players.filter((x) => x.pair === p.pair) : [p]);
const act = (group, op, arg) => {
  /* A press on the player is the person taking over: the reel is finished with. */
  players.forEach((x) => x.stopReel(false));
  /* Two videos on one page that aren't in step (src/ui/pages/film-beside.ts): one starting stops the other. */
  if (op !== "seek") players.forEach((x) => { if (!group.includes(x)) x.pause(); });
  if (op === "toggle") { const any = group.some((x) => x.isPlaying()); group.forEach((x) => (any ? x.pause() : x.play())); }
  else if (op === "play") group.forEach((x) => { if (!x.isPlaying()) x.play(); });
  else if (op === "seek") group.forEach((x) => x.seek(arg));
};
for (const root of roots) {
  const dataEl = root.querySelector("script.film-play") || document.getElementById("film-play");
  if (!dataEl) continue;
  const me = mount(root, dataEl, (op, arg) => act(groupOf(me), op, arg));
  players.push(me);
  root.player = me;
}
if (players.length) {
  const first = players[0];
  document.addEventListener("film-play-changed", () => players.forEach((x) => x.reload()));
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || e.target.closest("input, textarea, button, a, select, [contenteditable]")) return;
    e.preventDefault();
    act(groupOf(first), "toggle");
  });
  /* A press on the Timeline's strip puts the film at that moment. It moves the playhead and nothing else: what can be pulled on it has handles of its own (src/ui/pages/film-edges.ts). */
  document.addEventListener("click", (e) => {
    const lane = e.target.closest && e.target.closest(".tl-in[data-seek-total]");
    if (!lane || e.target.closest("a, button")) return;
    const r = lane.getBoundingClientRect(), total = Number(lane.getAttribute("data-seek-total")) || 0;
    if (!(r.width > 0) || !(total > 0)) return;
    e.preventDefault();
    /* Past either end is that end: seeking keeps to the film. */
    act(groupOf(first), "seek", ((e.clientX - r.left) / r.width) * total);
  });
  /* Whether the list and the player are side by side, so neither has to be brought back to see the other: the list has a scroll of its own (src/ui/film-room.ts), or the player is held in place beside it. */
  const besideList = () => { const l = document.querySelector(".film-main"); return getComputedStyle(first.root).position === "sticky" || Boolean(l && getComputedStyle(l).position === "sticky"); };
  /* A block opened in the list: the film goes to it, and doesn't start by itself (src/ui/pages/film-page.ts). */
  document.addEventListener("film-go", (e) => { if (!first.isPlaying()) act(groupOf(first), "seek", e.detail.s + 0.01); });
  /* The shot open beside the film, for the handlers above its own code: which it is, and the way to open another. */
  const shotPanel = { at: () => "", open: (href) => {} };
  /* "Watch it" on a scene: play from its start. */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-play-from]");
    if (!a) return;
    /* A shot's row is a press, and so is the Edit inside it: that one goes where it says. */
    const inner = e.target.closest("a, button, input, textarea, select, label");
    if (inner && inner !== a && a.contains(inner)) return;
    e.preventDefault();
    act(groupOf(first), "seek", Number(a.getAttribute("data-play-from")) + 0.01);
    act(groupOf(first), "play");
    /* With a shot open beside the film, the shot pressed is the one that is open. */
    const pressed = a.getAttribute("data-shot");
    if (pressed && shotPanel.at() && shotPanel.at() !== pressed) shotPanel.open("/p/" + encodeURIComponent(first.root.getAttribute("data-project")) + "/film/shot?at=" + encodeURIComponent(pressed));
    if (!besideList()) first.root.scrollIntoView({ block: "start" });
  });
  /*
   * A SHOT OPENS BESIDE THE FILM (decision 72). A press on a shot's way in
   * (its Edit, "Add the clip", a line in To do) opens the shot's own page in
   * a panel under the player, with the storyboard still beside it, where
   * the window is wide enough for both; narrower, the link goes where it
   * says. The player goes to that shot, so the picture over the panel is the
   * film's. The panel says which film it was drawn from (src/film-rev.ts):
   * when something sent from it has changed the film, this page is made
   * again from the film as it now is, and the panel comes back where it was.
   */
  const room = document.querySelector(".film-room:not(.film-time)");
  const SHOT_KEY = "aldershot:shot-open:" + first.root.getAttribute("data-project");
  const roomy = () => typeof matchMedia === "function" && matchMedia("(min-width:1180px)").matches;
  let drawer = null, frame = null, full = null, shotLoads = 0, shotMarks = [], shotAt = "";
  /* THE CONVERSATION STAYS WITH AN OPEN SHOT (decision 84): under the player where the panel has a column of its own, and in the panel, behind its own switch, where it hasn't. The column itself is moved, never copied, so what is typed in it and what it is saying go with it; its place is held for when the shot closes. */
  const talkCol = document.getElementById("talk");
  let talkWas = null, typed = false;
  const talkHome = () => { if (talkWas && talkCol) { talkWas.replaceWith(talkCol); talkWas = null; } };
  const markShot = (at) => {
    shotMarks.forEach((x) => x.classList.remove("shot-on"));
    const row = at ? document.querySelector('.film-shot[data-shot="' + at + '"]') : null;
    const card = row ? row.closest(".sb-card") : null;
    shotMarks = [row, card].filter(Boolean);
    if (row) row.classList.add("shot-on");
    if (card) { card.classList.add("shot-on"); const sec = card.closest("details"); if (sec) sec.open = true; if (card.scrollIntoView) card.scrollIntoView({ block: "nearest" }); }
    return row;
  };
  const closeShot = () => {
    if (!drawer) return;
    talkHome();
    drawer.remove(); drawer = frame = full = null; shotAt = "";
    room.classList.remove("shot-open", "shot-wide", "shot-big");
    markShot(null);
  };
  const onShotLoad = () => {
    let loc = null, doc = null;
    try { loc = frame.contentWindow.location; doc = frame.contentDocument; } catch (e) { return; }
    if (!loc || !doc || loc.href === "about:blank") return;
    /* The panel was sent on to something that isn't a shot: that is a page of its own. */
    if (!/\\/film\\/shot$/.test(loc.pathname)) { location.href = loc.href; return; }
    const q = new URLSearchParams(loc.search), at = q.get("at") || "";
    q.delete("panel");
    const here = loc.pathname + "?" + q.toString() + loc.hash;
    full.href = here;
    shotAt = at;
    typed = false;
    doc.addEventListener("input", () => { typed = true; });
    /* Escape closes it from inside as well, and never over something typed there that hasn't been sent. */
    doc.addEventListener("keydown", (e) => { if (e.key === "Escape" && !e.defaultPrevented && !typed) closeShot(); });
    shotLoads += 1;
    const theirs = doc.querySelector("[data-film-rev]"), mine = room.getAttribute("data-film-rev");
    /* Never on the panel's first page: a page made again opens the panel again, and that one is drawn from the same film. */
    if (shotLoads > 1 && theirs && mine && theirs.getAttribute("data-film-rev") !== mine) {
      /* The film beside it is brought up to date where it stands (src/ui/pages/film-talk.ts, redraw). Only if that can't be done is the page made again. */
      const again = () => { try { sessionStorage.setItem(SHOT_KEY, here); } catch (e) {} location.reload(); };
      if (talkCol) document.dispatchEvent(new CustomEvent("film-changed", { detail: { failed: again } }));
      else { again(); return; }
    }
    /* Record, on the shot open beside the film, records here over the film and not inside the panel (src/ui/pages/film-record.ts). */
    doc.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest('a[href*="/film/booth"]');
      if (!a || !document.getElementById("rec-room")) return;
      e.preventDefault();
      document.dispatchEvent(new CustomEvent("film-record", { detail: { line: new URL(a.href).searchParams.get("line") } }));
    });
    const row = markShot(at);
    if (row && row.hasAttribute("data-play-from") && !first.isPlaying()) act(groupOf(first), "seek", Number(row.getAttribute("data-play-from")) + 0.01);
  };
  const openShot = (href) => {
    if (!drawer) {
      drawer = document.createElement("div");
      drawer.className = "shot-drawer";
      const bar = document.createElement("div");
      bar.className = "shot-drawer-bar";
      const name = document.createElement("span");
      name.textContent = "This shot";
      full = document.createElement("a");
      full.textContent = "Open as a full page";
      full.setAttribute("data-shot-full", "");
      const shut = document.createElement("button");
      shut.type = "button";
      shut.textContent = "Close";
      shut.setAttribute("data-shot-close", "");
      shut.addEventListener("click", closeShot);
      frame = document.createElement("iframe");
      frame.title = "This shot";
      frame.addEventListener("load", onShotLoad);
      bar.append(name, full, shut);
      drawer.append(bar, frame);
      /* Room for three: the panel has a column to itself, the whole height of the window, and the player keeps its place. Less: it goes under the player. Chosen as it opens; a frame moved in the page loads again. */
      const three = matchMedia("(min-width:1500px)").matches;
      /* Where the player is the big one, the shot takes the list's place and nothing else moves (src/ui/film-room.ts). */
      const big = room.classList.contains("film-big") && matchMedia("(min-width:${BIG_FROM}px)").matches;
      if (big) { room.appendChild(drawer); room.classList.add("shot-big"); }
      else {
      if (talkCol) { talkWas = document.createComment("talk"); talkCol.replaceWith(talkWas); }
      (three ? room : first.root).appendChild(drawer);
      room.classList.add("shot-open");
      if (three) room.classList.add("shot-wide");
      if (talkCol && three) first.root.appendChild(talkCol);
      else if (talkCol) {
        drawer.appendChild(talkCol);
        const tabs = ["This shot", "Conversation"].map((label, k) => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = label;
          b.setAttribute("data-shot-tab", k ? "talk" : "shot");
          b.setAttribute("aria-pressed", k ? "false" : "true");
          b.addEventListener("click", () => { drawer.classList.toggle("talk-on", !!k); tabs.forEach((x) => x.setAttribute("aria-pressed", String(x === b))); });
          return b;
        });
        const pair = document.createElement("div");
        pair.className = "shot-tabs";
        pair.append(...tabs);
        name.replaceWith(pair);
      }
      }
    }
    shotLoads = 0;
    const u = new URL(href, location.href);
    u.searchParams.set("panel", "1");
    frame.src = u.pathname + u.search + u.hash;
  };
  if (room) {
    shotPanel.at = () => (drawer ? shotAt : "");
    shotPanel.open = openShot;
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest('a[href*="/film/shot?at="]');
      if (!a || a.hasAttribute("data-shot-full") || (a.target && a.target !== "_self") || !roomy() || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openShot(a.getAttribute("href"));
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer) closeShot(); });
    /* Something said beside an open shot can change the film: its row is marked again, and the panel is drawn again from the film as it now is, unless something is typed in it that hasn't been sent. */
    document.addEventListener("film-redrawn", () => {
      if (!drawer) return;
      markShot(shotAt);
      let theirs = null;
      try { theirs = frame.contentDocument.querySelector("[data-film-rev]"); } catch (e) {}
      if (!typed && theirs && theirs.getAttribute("data-film-rev") !== room.getAttribute("data-film-rev")) { shotLoads = 0; frame.contentWindow.location.reload(); }
    });
    if (typeof matchMedia === "function") matchMedia("(min-width:1180px)").addEventListener("change", () => { if (!roomy()) closeShot(); });
    /* Only the page that made itself again for the panel opens it again, once: a visit later is a film with no shot open. */
    try { const was = sessionStorage.getItem(SHOT_KEY); sessionStorage.removeItem(SHOT_KEY); if (was && roomy()) openShot(was); } catch (e) {}
  }
  /* THE LIST FOLLOWS THE FILM. The row of the shot that is on is lit; its section is opened and the row brought into view, unless the person is reading somewhere else in the list by hand. */
  let lit = null, scrolledAt = 0;
  ["wheel", "touchmove"].forEach((k) => document.addEventListener(k, () => { scrolledAt = Date.now(); }, { passive: true, capture: true }));
  const light = (at, follow) => {
    const row = [...document.querySelectorAll(".film-shot")].find((r) => r.getAttribute("data-shot") === at);
    if (row === lit) return;
    /* What a page shows only for the shot that is on (the Timeline's line beside the player, and its block of the voice). */
    document.querySelectorAll("[data-now-for]").forEach((x) => x.classList.toggle("is-now", x.getAttribute("data-now-for") === at));
    if (lit) lit.classList.remove("now");
    lit = row || null;
    if (!row) return;
    row.classList.add("now");
    /* On a strip that scrolls sideways, the stretch that is on is kept in it. */
    const side = row.closest(".tl-scroll");
    if (side && follow) { const a = row.getBoundingClientRect(), b = side.getBoundingClientRect(); if (a.left < b.left || a.right > b.right) side.scrollLeft += a.left - b.left - b.width / 3; }
    const sec = row.closest("details");
    if (follow && sec && !sec.open) sec.open = true;
    const r = row.getBoundingClientRect();
    const seen = r.top >= 90 && r.bottom <= (typeof innerHeight === "number" ? innerHeight : 800) - 20;
    /* On a phone the player is above the list: bringing the row up would take the picture off the screen. */
    const beside = besideList();
    if (follow && !seen && beside && Date.now() - scrolledAt > 2500) row.scrollIntoView({ block: "center", behavior: "smooth" });
  };
  document.addEventListener("film-shot-now", (e) => { if (e.detail.root === first.root) light(e.detail.at, true); });
  /* The shot the page opened on is lit where it is; nothing is moved for it. */
  const open0 = first.root.querySelector(".now-edit");
  if (open0) light(decodeURIComponent(String(open0.href || "").split("at=")[1] || ""), false);
  /* WHERE YOU LEFT OFF: the shot last opened from this list is marked when the list is shown again, and its section is open. Kept in this browser only; a browser that keeps nothing marks nothing. */
  const hereKey = "aldershot-here-" + first.root.getAttribute("data-project");
  try {
    const was = localStorage.getItem(hereKey);
    const row = was ? [...document.querySelectorAll(".film-shot")].find((r) => r.getAttribute("data-shot") === was) : null;
    const line = row ? row.querySelector(".film-shot-says") : null;
    if (line) {
      const tag = document.createElement("span");
      tag.className = "film-here";
      tag.textContent = "You were here";
      line.appendChild(tag);
      const sec = row.closest("details");
      if (sec) sec.open = true;
    }
  } catch (e) {}
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="/film/shot?at="]');
    /* "You were here" is for coming back from a shot's own page: a shot opened beside the film is nobody leaving. */
    if (!a || e.defaultPrevented) return;
    try { localStorage.setItem(hereKey, decodeURIComponent(String(a.getAttribute("href")).split("at=")[1].split("#")[0].split("&")[0])); } catch (e2) {}
  });
  /* "Watch what it did": the shots a direction brought back, one after another. */
  const fmtS = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const startReel = (a) => {
    const items = reelItems(first.shots(), a.getAttribute("data-reel").split(","), REEL_MOST_S);
    if (!items.length) return;
    const say = a.querySelector(".reel-say"), len = a.querySelector(".reel-len"), end = a.parentNode.querySelector(".reel-end");
    const was = say.getAttribute("data-was") || say.textContent;
    say.setAttribute("data-was", was);
    if (end) end.hidden = true;
    first.watch(items, (i) => { say.textContent = "Watching — " + (i + 1) + " of " + items.length; if (len) len.hidden = true; }, (finished) => { say.textContent = was; if (len) len.hidden = false; if (end) end.hidden = !finished; });
    if (!besideList()) first.root.scrollIntoView({ block: "start" });
  };
  const reels = typeof document.querySelectorAll === "function" ? [...document.querySelectorAll(".talk-reel")] : [];
  for (const a of reels) {
    const items = reelItems(first.shots(), a.getAttribute("data-reel").split(","), REEL_MOST_S);
    if (!items.length) { a.parentNode.hidden = true; continue; }
    const len = a.querySelector(".reel-len");
    if (len) len.textContent = " · " + fmtS(reelSeconds(items));
  }
  document.addEventListener("click", (e) => {
    const a = e.target.closest(".talk-reel");
    if (!a) return;
    e.preventDefault();
    startReel(a);
  });
  const asked = new URL(location.href).searchParams.get("reel");
  const askedFor = asked ? reels.find((a) => a.getAttribute("data-reel") === asked) : null;
  if (askedFor) startReel(askedFor);
  const from = Number(new URL(location.href).searchParams.get("play"));
  if (from > 0) players.forEach((x) => x.seek(from + 0.01));
}
</script>`;
}
