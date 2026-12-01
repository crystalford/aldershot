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
 */
import { C, FONT, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { fmt } from "../../rules.ts";
import { drawingEngine, drawingSvg, emptyFrameSvg, stillAt, youSvg } from "../../sketch.ts";
import { shotAt, type PlayShot } from "../../film-player.ts";
import { atMoment } from "./look.ts";


/** A framed shot's inside: what it shows, and for a find, where it is. */
function framed(sh: PlayShot): string {
  const find = sh.find
    ? `<a href="${esc(atMoment(sh.find.url, sh.find.atS))}" target="_blank" rel="noopener" style="display:block;margin-top:1.4cqw;font-size:2.6cqw;color:rgba(236,236,241,0.7);text-decoration:none"><span data-content>${esc(sh.find.source)}</span> · Open it at <span data-content>${fmt(Math.floor(sh.find.atS))}</span> &nearr;</a>`
    : "";
  return `<div data-content style="font-size:3.4cqw;line-height:1.4;color:rgba(236,236,241,0.6)">${esc(sh.what)}</div>${find}`;
}

export function renderNow(projectId: string, shots: PlayShot[], totalS: number): string {
  if (!shots.length) return "";
  const first = shots[0];
  const words = first.sound.text;
  const poster = first.drawing ? drawingSvg(first.drawing, stillAt(first.dur), first.dur) : emptyFrameSvg();
  const button = (cls: string, title: string, label: string, primary = false) =>
    `<button type="button" class="${cls}" title="${esc(title)}" aria-label="${esc(title)}" style="flex:none;width:${primary ? 34 : 30}px;height:${primary ? 34 : 30}px;border-radius:${primary ? 7 : 6}px;border:none;background:${primary ? C.ink : "#17171B"};color:${primary ? C.canvas : C.ink};display:flex;align-items:center;justify-content:center;font-family:inherit;font-size:12px;cursor:pointer">${label}</button>`;
  return `<aside class="film-now" id="now" data-project="${esc(projectId)}">
    <div style="display:flex;gap:8px;align-items:baseline;font-size:10.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.45);white-space:nowrap;overflow:hidden">
      <span style="font-weight:600;font-size:12px;color:${C.ink}">Now</span>
      <span class="now-where" data-content style="color:rgba(236,236,241,0.62);overflow:hidden;text-overflow:ellipsis">${esc(first.sceneTitle)}</span>
      <span class="now-state">paused</span>
    </div>
    <div class="now-frame" style="margin-top:10px;position:relative;aspect-ratio:16/9;container-type:inline-size;overflow:hidden;border-radius:10px;background:#0B0B0E;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.08)">
      <div class="now-pic" style="position:absolute;inset:0;opacity:${first.faint ? 0.4 : 1}">
        <div class="now-draw"${first.look === "drawing" ? "" : " hidden"} style="position:absolute;inset:0">${poster}</div>
        ${youSvg("now-you", first.look !== "you")}
        <div class="now-framed"${first.look === "framed" || first.look === "ghost" || first.look === "hold" ? "" : " hidden"} style="position:absolute;left:14%;top:12%;width:72%;aspect-ratio:16/9;border-radius:1cqw;background:${first.look === "framed" ? "#121216" : "transparent"};border:1.5px ${first.look === "framed" ? "solid" : "dashed"} rgba(236,236,241,0.5);overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 6%;text-align:center">${framed(first)}</div>
      </div>
      <div class="now-label" data-content style="position:absolute;left:4%;top:5%;font-variant-numeric:tabular-nums;font-size:2.4cqw;color:rgba(236,236,241,0.75);text-shadow:0 1px 3px rgba(0,0,0,0.6)">${esc(first.label)}</div>
      <button type="button" class="now-big" title="Play" aria-label="Play" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:14cqw;height:14cqw;border-radius:50%;border:none;background:rgba(236,236,241,0.92);color:#101013;display:flex;align-items:center;justify-content:center;font-size:5cqw;cursor:pointer;padding-left:0.6cqw">▶</button>
    </div>
    <div style="margin-top:12px;min-height:64px">
      <div class="now-says" data-content style="font-size:${SIZE.meta};font-weight:600;color:rgba(236,236,241,0.7)">${esc(first.sound.says)}</div>
      <div style="margin-top:4px;font-size:${first.sound.mode === "vo" ? "17px" : "13.5px"};line-height:1.4" class="now-words"><span class="now-shown" data-content style="color:rgba(236,236,241,0.7)">${esc(words)}</span><span class="now-rest" style="color:rgba(236,236,241,0.25)"></span></div>
    </div>
    <div style="margin-top:12px;display:flex;align-items:center;gap:8px">
      ${button("now-prev", "Previous block", "‹")}${button("now-play", "Play (space)", "▶", true)}${button("now-next", "Next block", "›")}
      <span class="now-clock" data-content style="margin-left:auto;font-size:11.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">0:00 / ${fmt(Math.floor(totalS))}</span>
    </div>
    <div class="now-pos" data-content style="margin-top:10px;font-size:11px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.35)">Section ${first.sceneN} of ${new Set(shots.map((s) => s.section)).size}, block ${first.shot} of ${first.shots}</div>
    <script type="application/json" id="film-play">${JSON.stringify({ shots: shots.map((x) => (x.find ? { ...x, find: { ...x.find, href: atMoment(x.find.url, x.find.atS) } } : x)), totalS }).replace(/</g, "\\u003c")}</script>
  </aside>`;
}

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
const fmt = ${fmt.toString()};
const FONT = ${JSON.stringify(FONT.ui)};
const root = document.getElementById("now");
const dataEl = document.getElementById("film-play");
if (root && dataEl) {
  const { shots, totalS } = JSON.parse(dataEl.textContent);
  const q = (c) => root.querySelector("." + c);
  const el = { pic: q("now-pic"), draw: q("now-draw"), you: q("now-you"), framed: q("now-framed"), label: q("now-label"), big: q("now-big"), says: q("now-says"), words: q("now-words"), shown: q("now-shown"), rest: q("now-rest"), clock: q("now-clock"), pos: q("now-pos"), where: q("now-where"), state: q("now-state"), play: q("now-play") };
  const g = () => el.draw.querySelector("g[data-marks]");
  const scenes = new Set(shots.map((s) => s.section)).size;
  const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
  const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  let T = 0, playing = false, t0 = 0, T0 = 0, last = -1, audio = null;
  const audios = new Map();
  const stopAudio = () => { if (audio) { audio.pause(); audio = null; } };
  const startAudio = (sh, lt) => {
    stopAudio();
    if (!sh.sound.take) return;
    let a = audios.get(sh.sound.take);
    if (!a) { a = new Audio(sh.sound.take); a.preload = "auto"; audios.set(sh.sound.take, a); }
    audio = a;
    try { a.currentTime = Math.max(0, lt); } catch (e) {}
    a.play().catch(() => {});
  };
  const show = (k, sh) => {
    el.where.textContent = sh.sceneTitle;
    el.label.textContent = sh.label;
    el.says.textContent = sh.sound.says;
    el.words.style.fontSize = sh.sound.mode === "vo" ? "17px" : "13.5px";
    el.pos.textContent = "Section " + sh.sceneN + " of " + scenes + ", block " + sh.shot + " of " + sh.shots;
    el.draw.hidden = sh.look !== "drawing";
    el.you.hidden = sh.look !== "you";
    const isFramed = sh.look === "framed" || sh.look === "ghost" || sh.look === "hold";
    el.framed.hidden = !isFramed;
    if (isFramed) {
      el.framed.style.background = sh.look === "framed" ? "#121216" : "transparent";
      el.framed.style.borderStyle = sh.look === "framed" ? "solid" : "dashed";
      const find = sh.find ? '<a href="' + esc(sh.find.href) + '" target="_blank" rel="noopener" style="display:block;margin-top:1.4cqw;font-size:2.6cqw;color:rgba(236,236,241,0.7);text-decoration:none">' + esc(sh.find.source) + " · Open it at " + fmt(Math.floor(sh.find.atS)) + " &nearr;</a>" : "";
      el.framed.innerHTML = '<div style="font-size:3.4cqw;line-height:1.4;color:rgba(236,236,241,0.6)">' + esc(sh.what) + "</div>" + find;
    }
  };
  const render = () => {
    const k = shotAt(shots, T), sh = shots[k], lt = T - sh.startS;
    if (k !== last) { show(k, sh); if (playing) startAudio(sh, lt); last = k; }
    /* Paused at a shot's start, it shows the shot as it stands at its end,
       the way the walk-through does; playing, it draws itself in. */
    const at = !playing && lt < 0.05 ? Math.max(sh.dur, 6) - 0.01 : lt;
    if (sh.look === "drawing" && sh.drawing && g()) g().innerHTML = E.marks(sh.drawing.design, sh.drawing.words, at, sh.dur, FONT);
    if (sh.look === "you") for (const m of el.you.children) m.setAttribute("stroke-dashoffset", String(playing ? 1 - ease(lt / 1.4) : 0));
    el.pic.style.opacity = String((sh.faint ? 0.4 : 1) * (playing ? ease(lt / 0.35) : 1));
    const ws = String(sh.sound.text || "").split(/\\s+/).filter(Boolean);
    const n = sh.sound.mode === "vo" && playing ? Math.min(ws.length, Math.floor(lt * 2.6) + 1) : ws.length;
    el.shown.textContent = ws.slice(0, n).join(" ");
    el.shown.style.color = sh.sound.mode === "vo" && sh.sound.take ? "#ECECF1" : "rgba(236,236,241,0.7)";
    el.rest.textContent = n < ws.length ? " " + ws.slice(n).join(" ") : "";
    el.clock.textContent = fmt(Math.floor(T)) + " / " + fmt(Math.floor(totalS));
    el.state.textContent = playing ? "playing" : "paused";
    el.play.textContent = playing ? "❚❚" : "▶";
    el.play.title = playing ? "Pause (space)" : "Play (space)";
    el.big.hidden = playing || T >= 0.05;
  };
  const tick = (now) => {
    if (playing) {
      T = T0 + (now - t0) / 1000;
      if (T >= totalS) { T = totalS - 0.01; playing = false; stopAudio(); }
    }
    render();
    if (playing) requestAnimationFrame(tick);
  };
  const play = () => {
    if (T >= totalS - 0.05) T = 0;
    playing = true; T0 = T; t0 = performance.now(); last = -1;
    requestAnimationFrame(tick);
  };
  const pause = () => { playing = false; stopAudio(); render(); };
  const seek = (t) => { T = Math.max(0, Math.min(totalS - 0.01, t)); last = -1; if (playing) { T0 = T; t0 = performance.now(); } render(); };
  const toggle = () => (playing ? pause() : play());
  el.play.addEventListener("click", toggle);
  el.big.addEventListener("click", play);
  q("now-prev").addEventListener("click", () => { const k = shotAt(shots, T); seek(T - shots[k].startS > 1 ? shots[k].startS : shots[Math.max(0, k - 1)].startS); });
  q("now-next").addEventListener("click", () => { const k = shotAt(shots, T); if (k + 1 < shots.length) seek(shots[k + 1].startS); });
  document.addEventListener("keydown", (e) => {
    if (e.code !== "Space" || e.target.closest("input, textarea, button, a, select, [contenteditable]")) return;
    e.preventDefault();
    toggle();
  });
  /* "Watch it" on a scene: play from its start. */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-play-from]");
    if (!a) return;
    e.preventDefault();
    seek(Number(a.getAttribute("data-play-from")) + 0.01);
    if (!playing) play();
    if (getComputedStyle(root).position !== "sticky") root.scrollIntoView({ block: "start" });
  });
  const from = Number(new URL(location.href).searchParams.get("play"));
  if (from > 0) seek(from + 0.01);
  render();
}
</script>`;
}
