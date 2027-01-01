/**
 * RECORDING, OVER THE FILM (decision 103; the owner, 27 Dec 2026: "you have to
 * go to another page (click record) and that page seems under developed, just
 * the whole flow of recording the voiceover needs to be improved for workflow
 * and style and fluidity"). It was a page of its own, src/ui/pages/booth.ts.
 *
 * Record on any line opens this over the film page, and nothing is loaded.
 * The film's own player is what is on screen: it is lent the film with the
 * line open (src/film-record.ts), so the clip before the line plays as the
 * count-in and the line's own picture runs while you read. Under it your
 * voice is drawn as it is heard, between the clip before and the clip after,
 * so the space being filled can be seen. The words light as you speak and
 * wait when you stop: by how long a voice has been heard, never by listening
 * for which word it is.
 *
 * YOU HEAR IT BEFORE YOU KEEP IT. A take is on this page only until Keep: the
 * player is lent the film with it in, cut the way the film will cut it. Kept,
 * it is sent while you go on, and one that didn't send says so and stays here.
 *
 * READ STRAIGHT THROUGH (decision 213; the owner: "it also needs to be easier
 * to just record all my voiceover stuff… press record the next line or
 * whatever, i just feel like its a bit chaotic"). One press, and then only
 * reading: when you finish a line it is kept and the next one is up, to the
 * end of the film. That you have finished is told from how much of the line
 * you have had a voice for, at your own pace, and how long you have been
 * quiet since: a breath in the middle of a line is waited through. Enter goes
 * on at once, and R takes the line again from its start.
 *
 * STOP IS STOP, AND IT IS SAID WHICH WAY YOU ARE READING (decision 246; the
 * owner, after recording a whole film in it: "it wouldn't really let me just
 * stop", "i didn't notice that until like way later"). The red button only
 * ever stops. The two ways are beside it before you start and in the corner all
 * the time, where they can be changed in the middle of a line ("I think it still
 * should be up in the corner. Like if I wanted to switch it during the
 * recording"), and it starts on one line at a time.
 * The words of a line are changed here, and a long one is made to fit.
 *
 * SOUND IS SENT AS WAV. A browser's own recording has no index, so it can't be
 * started on the first word; this can. Read to camera, the file is the
 * browser's video, since that is where the picture is.
 *
 * No backticks in the script body.
 */
import { ACCENT, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { montageCuts } from "../../film-montage.ts";
import { forReading, PLAIN_MIC, TAKE_ROOM, voiceEnds, withRough, withWords } from "../../film-record.ts";
import { TAKE_LAYOUT_FIRST, TAKE_LAYOUTS } from "../../film-takes.ts";
import { WORDS_PER_S } from "../../film-plan.ts";

/** How long the clip before the line plays before you start, in seconds. */
export const COUNT_S = 2.4;
/** The two ways to go through the lines. */
export const REC_WAYS = [["one", "One line at a time"], ["roll", "Read straight through"]] as const;
/** And the third, which needs nobody at the screen (src/ui/pages/film-straight.ts). */
const WHOLE_TO = "Bring in a recording";
/** Sound only, or you on camera as well. */
export const REC_MODES = [["mic", "Voice only"], ["cam", "On camera"]] as const;

const seg = (name: string, label: string, items: ReadonlyArray<readonly [string, string]>, on: string) =>
  `<span class="rr-seg" role="group" aria-label="${label}">${items.map(([k, n]) => `<button type="button" data-${name}="${k}" aria-pressed="${k === on}">${n}</button>`).join("")}</span>`;

export function renderRecorder(projectId: string): string {
  return `<style>
#rec-room[hidden]{display:none}
#rec-room{position:fixed;inset:0;z-index:80;background:#08080A;color:${C.ink};font-family:${FONT.ui};display:grid;grid-template-rows:auto minmax(0,1fr);overflow:hidden;outline:none;animation:rr-in .28s cubic-bezier(.2,.7,.2,1) both}
@keyframes rr-in{from{opacity:0}to{opacity:1}}
@keyframes rr-line{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
#rec-room button{font-family:inherit;cursor:pointer;border:none;color:${C.ink};background:${C.pill};border-radius:${RADIUS.input};font-size:${SIZE.body};font-weight:600;padding:10px 15px;white-space:nowrap}
#rec-room button:hover{background:${C.active}}
#rec-room button:focus-visible,#rec-room select:focus-visible{outline:2px solid ${ACCENT.gold};outline-offset:2px}
#rec-room .rr-main{background:${C.ink};color:${C.canvas}}
#rec-room .rr-main:hover{background:#fff}
#rec-room .rr-bare{background:none;color:${C.ink70};font-weight:500}
#rec-room .rr-bare:hover{color:${C.ink};background:rgba(236,236,241,0.07)}
.rr-open{scrollbar-gutter:auto!important}
.rr-glow{position:absolute;left:-10%;top:-14%;width:98%;height:92%;filter:blur(90px) saturate(1.2);opacity:.2;pointer-events:none;-webkit-mask-image:radial-gradient(closest-side,#000 40%,transparent);mask-image:radial-gradient(closest-side,#000 40%,transparent)}
.rr-top{position:relative;padding:16px clamp(16px,3vw,36px) 0}
.rr-seg{display:inline-flex;gap:2px;padding:2px;border-radius:${RADIUS.input};background:rgba(236,236,241,0.06)}
#rec-room .rr-seg button{background:none;color:${C.ink70};font-weight:500;font-size:${SIZE.secondary};padding:6px 11px;border-radius:${RADIUS.button}}
#rec-room .rr-seg button[aria-pressed=true]{background:rgba(236,236,241,0.14);color:${C.ink}}
[data-bring]{font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none;padding:6px 4px}
#rec-room[data-rolling] [data-bring]{display:none}
[data-bring]:hover{color:${C.ink}}
[data-bring]:focus-visible{outline:2px solid ${ACCENT.gold};outline-offset:2px}
.rr-bar{display:flex;align-items:center;gap:3px;margin-top:10px;height:16px}
#rec-room .rr-bar button{flex:1;min-width:2px;height:16px;padding:0;border-radius:2px;background:none;display:flex;align-items:center}
.rr-bar button::before{content:"";display:block;width:100%;height:4px;border-radius:2px;background:rgba(236,236,241,0.16);transition:height .2s,background .2s}
.rr-bar button[data-is=kept]::before{background:${ACCENT.gold}}
.rr-bar button[aria-current=true]::before{height:10px;background:${C.ink}}
.rr-bar button[data-first]{margin-left:7px}
.rr-body{position:relative;min-height:0;display:grid;grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1fr) minmax(240px,320px);gap:clamp(20px,3vw,48px);padding:14px clamp(16px,3vw,36px) 20px}
.rr-work{min-height:0;display:flex;flex-direction:column;align-items:center;--rr-w:min(100%,calc((100vh - 490px) * 1.7778))}
.rr-stage{position:relative;width:var(--rr-w);min-width:min(100%,300px);aspect-ratio:16/9;border-radius:12px;transition:box-shadow .12s linear}
.rr-stage .now-frame{margin:0!important;border-radius:12px!important;box-shadow:none!important}
.rr-stage .now-big,.rr-stage .now-bar,.rr-stage .now-label,.rr-stage .now-caps{display:none!important}
.rr-you{position:absolute;overflow:hidden;background:#15151A;pointer-events:none}
.rr-you video{display:block;width:100%;height:100%;object-fit:cover;transform:scaleX(-1)}
.rr-wave{display:block;width:var(--rr-w);min-width:min(100%,300px);height:74px;margin-top:10px}
.rr-line{width:min(100%,900px);margin:14px 0 0;flex:1 1 0;min-height:60px;overflow-y:auto;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.2) transparent;display:grid;place-items:center;align-content:safe center;text-align:center;font-size:clamp(20px,2.5vh + 6px,31px);line-height:1.34;font-weight:500;letter-spacing:-0.012em;text-wrap:balance}
.rr-line p{margin:0}
.rr-line textarea{display:block;box-sizing:border-box;width:100%;height:100%;min-height:60px;padding:12px 14px;border:none;border-radius:12px;background:${C.raised};color:${C.ink};font:inherit;letter-spacing:inherit;text-align:left;text-wrap:wrap;resize:none}
.rr-line textarea:focus-visible{outline:2px solid ${ACCENT.gold};outline-offset:-2px}
[data-tight] .rr-stage{min-width:0}
[data-tight] .rr-wave{display:none}
#rec-room[data-state=editing] .rr-line{font-size:20px;line-height:1.5;place-items:stretch;align-content:stretch}
#rec-room[data-state=editing] .rr-next{display:none}
.rr-ways{grid-column:1/-1;display:flex;justify-content:center}
#rec-room:not([data-state=ready]) .rr-ways{visibility:hidden}
.rr-stage,.rr-wave,.rr-next,.rr-dock{flex:none}
.rr-next{width:min(100%,760px);min-height:24px;margin-top:4px;text-align:center;font-size:${SIZE.body};line-height:1.5;color:${C.ink45};overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}
.rr-line span{transition:color .18s linear}
.rr-dock{padding-top:14px;width:min(100%,760px);display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:16px;min-height:88px}
.rr-left{display:flex;gap:8px;flex-wrap:wrap}
.rr-right{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}
.rr-ring{position:relative;width:74px;height:74px}
.rr-ring::before{content:"";position:absolute;inset:0;border-radius:50%;pointer-events:none;background:conic-gradient(${C.ink} calc(var(--full,0)*1turn),rgba(236,236,241,0.14) 0);-webkit-mask:radial-gradient(closest-side,transparent calc(100% - 3px),#000 calc(100% - 2px));mask:radial-gradient(closest-side,transparent calc(100% - 3px),#000 calc(100% - 2px))}
#rec-room .rr-go{position:absolute;inset:7px;width:60px;height:60px;border-radius:50%;padding:0;background:${ACCENT.red};color:#fff;display:grid;place-items:center;font-size:23px;font-variant-numeric:tabular-nums;transition:transform .12s ease-out,background .15s}
#rec-room .rr-go:hover{filter:brightness(1.08)}
#rec-room .rr-go:active{transform:scale(.94)}
.rr-dot{width:19px;height:19px;border-radius:50%;background:#fff;transition:border-radius .16s,width .16s,height .16s}
.rr-says{grid-column:1/-1;text-align:center;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};min-height:19px}
.rr-key{display:inline-block;margin-left:7px;padding:1px 5px;border-radius:4px;background:rgba(128,128,140,0.25);font-size:11px;font-weight:500;line-height:1.45}
.rr-side{min-height:0;display:flex;flex-direction:column;overflow:hidden}
.rr-lines{min-height:0;overflow-y:auto;margin-top:8px;display:flex;flex-direction:column;gap:2px;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.2) transparent}
#rec-room .rr-lines button{display:block;width:100%;text-align:left;background:none;font-weight:400;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink45};padding:9px 11px;white-space:normal}
#rec-room .rr-lines button:hover{background:rgba(236,236,241,0.05)}
#rec-room .rr-lines button[aria-current=true]{background:rgba(236,236,241,0.08);color:${C.ink}}
.rr-is{display:block;margin-top:3px;font-size:${SIZE.meta};color:${C.ink45}}
.rr-pick{max-width:210px;font-family:inherit;font-size:${SIZE.secondary};color:${C.ink70};background:rgba(236,236,241,0.06);border:none;border-radius:${RADIUS.input};padding:8px 9px}
.rr-pick option{background:${C.surface};color:${C.ink}}
@media (width<=1000px){.rr-body{grid-template-columns:minmax(0,1fr)}.rr-side{display:none}.rr-work{--rr-w:min(100%,calc((100vh - 490px) * 1.7778))}}
@media (width<=640px){.rr-top{padding-top:max(12px,env(safe-area-inset-top))}.rr-top>div:first-child>span:last-child{margin-left:0!important;width:100%}.rr-close{margin-left:auto}#rec-room .rr-seg button{padding:8px 8px}.rr-body{padding:12px 16px max(12px,env(safe-area-inset-bottom))}.rr-work{--rr-w:min(100%,calc(30dvh * 1.7778))}.rr-stage,.rr-wave{min-width:0;flex:none}.rr-line{flex:1 1 0;min-height:0;margin:8px 0;overflow-y:auto;align-content:safe center;place-items:center;font-size:clamp(21px,3.1dvh,28px)}.rr-next{flex:none}.rr-dock{flex:none;margin-top:0;padding-top:8px;min-height:0;grid-template-columns:1fr auto 1fr;gap:6px 10px}.rr-dock.done{display:flex;flex-direction:column}.rr-says{min-height:38px}.rr-key,.rr-pick{display:none}#rec-room[data-rolling] .rr-top>div:first-child>span:last-child [aria-label="What to record"]{display:none}#rec-room[data-rolling] .rr-top>div:first-child>span:last-child{width:auto;margin-left:auto!important}}
@media (width<=640px) and (height<=700px){.rr-wave{display:none}.rr-work{--rr-w:min(100%,calc(26dvh * 1.7778))}}
/* A phone on its side: the picture on the left, and what is read with its button beside it. */
@media (height<=500px) and (width>500px){[data-bring]{display:none}.rr-top{padding:10px max(16px,env(safe-area-inset-left)) 0}.rr-top>div:first-child{flex-wrap:nowrap!important}.rr-count{display:none}.rr-top>div:first-child>span:last-child{width:auto!important;margin-left:auto!important;flex-wrap:nowrap!important}.rr-bar{margin-top:4px}.rr-body{padding:8px max(16px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))}.rr-work{display:grid;grid-template-columns:minmax(0,42fr) minmax(0,58fr);grid-template-rows:minmax(0,1fr) auto;gap:0 20px;--rr-w:100%}.rr-stage{grid-row:1/-1;align-self:center;min-width:0}.rr-wave,.rr-next{display:none!important}.rr-line{margin:0;min-height:0;height:100%;align-self:stretch;overflow-y:auto;align-content:safe center;font-size:22px}.rr-dock{margin:0;padding:0;min-height:0;width:100%;gap:0 10px}.rr-dock.done{display:grid;flex-direction:initial}.rr-key,.rr-pick{display:none}}
@media (hover:none){.rr-key{display:none}}
@media (prefers-reduced-motion:reduce){#rec-room{animation:none}.rr-line{animation:none!important}.rr-dot,.rr-line span,.rr-stage{transition:none}}
</style>
<div id="rec-room" hidden role="dialog" aria-modal="true" aria-label="Recording your voice" tabindex="-1" data-project="${projectId}">
  <canvas class="rr-glow" width="48" height="27" aria-hidden="true"></canvas>
  <div class="rr-top">
    <div style="display:flex;gap:10px 14px;align-items:center;flex-wrap:wrap">
      <span class="rr-title" data-content style="font-size:16px;font-weight:600"></span>
      <span class="rr-count" data-content style="font-size:${SIZE.secondary};color:${C.ink70};font-variant-numeric:tabular-nums"></span>
      <span style="margin-left:auto;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><a data-bring href="/p/${projectId}/film/straight">${WHOLE_TO}</a>${seg("way", "How to go through the lines", REC_WAYS, "one")}${seg("mode", "What to record", REC_MODES, "mic")}<button type="button" class="rr-bare rr-close">Close</button></span>
    </div>
    <div class="rr-bar" role="group" aria-label="Every line"></div>
  </div>
  <div class="rr-body">
    <div class="rr-work">
      <div class="rr-stage"><div class="rr-you" hidden><video muted playsinline autoplay></video></div></div>
      <canvas class="rr-wave" role="img" aria-label="Your voice between the clip before and the clip after"></canvas>
      <div class="rr-line"><p data-content></p></div>
      <div class="rr-next" data-content></div>
      <div class="rr-dock">
        <div class="rr-left"></div>
        <div class="rr-ring"><button type="button" class="rr-go" aria-label="Record"><span class="rr-dot"></span></button></div>
        <div class="rr-right"></div>
        <div class="rr-says" data-content aria-live="polite"></div>
        <div class="rr-ways">${seg("way", "How to go through the lines", REC_WAYS, "one")}</div>
      </div>
    </div>
    <div class="rr-side">
      <span class="rr-seg rr-sits" role="group" aria-label="How it sits in the video" hidden style="align-self:flex-start;margin-bottom:12px;flex-wrap:wrap">${TAKE_LAYOUTS.map(([k, n]) => `<button type="button" data-sits="${k}" aria-pressed="${k === TAKE_LAYOUT_FIRST}">${n}</button>`).join("")}</span>
      <select class="rr-pick" aria-label="Microphone" hidden></select>
      <div class="rr-lines"></div>
    </div>
  </div>
</div>${recordScript()}`;
}

function recordScript(): string {
  return `<script type="module">
const __name = (f) => f;
const montageCuts = ${montageCuts.toString()};
const forReading = ${forReading.toString()};
const withRough = ${withRough.toString()};
const withWords = ${withWords.toString()};
const PLAIN = ${JSON.stringify(PLAIN_MIC)};
const voiceEnds = ${voiceEnds.toString()};
const ROOM = ${JSON.stringify(TAKE_ROOM)}, WPS = ${WORDS_PER_S}, COUNT_S = ${COUNT_S};
const INK = "${C.ink}", DIM = "rgba(236,236,241,0.34)", BLUE = "${ACCENT.gold}", RED = "${ACCENT.red}", GREEN = "${ACCENT.green}";
const room = document.getElementById("rec-room"), now = document.getElementById("now"), player = now && now.player;
if (room && player && navigator.mediaDevices && window.MediaRecorder) {
  const q = (c) => room.querySelector("." + c), make = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; return x; };
  const el = { title: q("rr-title"), count: q("rr-count"), bar: q("rr-bar"), stage: q("rr-stage"), you: q("rr-you"), wave: q("rr-wave"), line: q("rr-line"), next: q("rr-next"), dock: q("rr-dock"), left: q("rr-left"), right: q("rr-right"), go: q("rr-go"), dot: q("rr-dot"), says: q("rr-says"), lines: q("rr-lines"), glow: q("rr-glow"), pick: q("rr-pick"), sits: q("rr-sits"), ring: q("rr-ring") };
  const project = room.getAttribute("data-project"), still = matchMedia("(prefers-reduced-motion: reduce)").matches, KEY = matchMedia("(hover: none)").matches ? "the red button" : "Space";
  const keep = (k, v) => { try { localStorage.setItem("aldershot.record." + k, v); } catch (e) {} };
  const kept = (k) => { try { return localStorage.getItem("aldershot.record." + k); } catch (e) { return null; } };
  const theatre = now.querySelector(".now-theatre"), home = document.createElement("div"), page = document.querySelector(".film-room");

  /* Out to the page itself: inside the column it would sit under the bar at the top. */
  document.body.appendChild(room);
  /* state: off, ready, count, rolling, thinking, done, hearing. */
  let passed = 0, quietest = 1, state = "off", film = [], lines = [], at = 0, way = kept("way") === "roll" ? "roll" : "one", hush = 0, pace = Math.max(0.4, Math.min(1.3, Number(kept("pace")) || 0.75)), mode = kept("mode") === "cam" ? "cam" : "mic", sits = kept("sits") || "${TAKE_LAYOUT_FIRST}", back = null;
  let stream = null, ac = null, ear = null, buf = null, wants = 0, live = null, take = null, wave = [], spoke = 0, level = 0, frame = 0, last = 0, hearTo = 0, warned = false, changed = false, wide = 0, toTurn = false;
  /* What each line has now: its state, its take, and what was said about it once it was checked. */
  const has = new Map(), sending = [];

  const keyOf = (s) => s.section + ":" + (s.shot - 1);
  const readLines = () => film.map((s, k) => ({ s, k, key: keyOf(s), text: s.sound.text || "" })).filter((x) => x.s.sound.mode === "vo" && !x.s.voice && x.text.trim() && x.s.look !== "credits");
  /* Read, whether or not it has reached the server yet: one that couldn't be sent is still here to send. */
  const done = (x) => has.has(x.key) || Boolean(x.s.sound.take);
  /* The ring round the button: how much of it is lit, 0 to 1. */
  const ring = (v) => el.ring.style.setProperty("--full", Math.max(0, Math.min(1, v)).toFixed(3));
  const say = (t, color) => { el.says.textContent = t; el.says.style.color = color || ""; };

  /* ── the microphone, and the camera ─────────────────────────────── */
  /* A phone goes dark while you read: kept awake for as long as this is open. */
  let awake = null;
  const stayUp = async () => { try { if (state !== "off" && document.visibilityState === "visible") awake = await navigator.wakeLock.request("screen"); } catch (e) {} };
  document.addEventListener("visibilitychange", () => { if (state !== "off") void stayUp(); });
  /* THE PHONE TAKES THE MICROPHONE AWAY: a call, another app, the screen locked. The line it was in is not a take, and every one before it is kept. */
  const cutOff = (why) => {
    if (state !== "count" && state !== "rolling") return;
    const was = live; live = null;
    if (was) { clearTimeout(was.play); if (was.r.state !== "inactive") was.r.stop(); }
    letGo(); ready(why);
  };
  const TAKEN = "The recording was interrupted. Every line before this one is kept. Press " + KEY + " to carry on from here.";
  const watchMic = (track) => {
    track.addEventListener("ended", () => cutOff(TAKEN));
    /* Muted for a moment is not taken away. */
    track.addEventListener("mute", () => setTimeout(() => { if (track.muted) cutOff(TAKEN); }, 600));
  };
  /* A browser that holds sound back until it is touched. */
  room.addEventListener("pointerdown", () => { if (ac && ac.state === "suspended") ac.resume().catch(() => {}); });
  const letGo = () => { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; ear = null; if (ac) { ac.close().catch(() => {}); ac = null; } el.you.hidden = true; el.you.firstElementChild.srcObject = null; };
  const listen = async () => {
    const mine = ++wants, id = kept("mic");
    const sound = id ? { ...PLAIN, deviceId: { ideal: id } } : { ...PLAIN };
    letGo();
    let got = null;
    try { got = await navigator.mediaDevices.getUserMedia(mode === "cam" ? { audio: sound, video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } } : { audio: sound }); }
    catch (e) {
      if (mine !== wants) return false;
      if (mode === "cam") { mode = "mic"; press(); const ok = await listen(); if (ok) say("Couldn't reach your camera, so it is recording your voice only."); return ok; }
      say("Aldershot can't hear your microphone. Allow it for this site in your browser, then press Record again.", RED);
      return false;
    }
    if (mine !== wants || state === "off") { got.getTracks().forEach((t) => t.stop()); return false; }
    stream = got;
    got.getAudioTracks().forEach(watchMic);
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      ear = ac.createAnalyser(); ear.fftSize = 1024; ear.smoothingTimeConstant = 0;
      buf = new Float32Array(ear.fftSize);
      ac.createMediaStreamSource(stream).connect(ear);
      if (ac.state === "suspended") ac.resume().catch(() => {});
    } catch (e) { ear = null; }
    if (mode === "cam") { const v = el.you.firstElementChild; v.srcObject = stream; v.play().catch(() => {}); el.you.hidden = false; place(); }
    /* Which microphone, once the browser will name them, and only when there is a choice. */
    try {
      const mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput" && d.deviceId !== "communications");
      const on = stream && stream.getAudioTracks()[0] ? stream.getAudioTracks()[0].getSettings().deviceId : "";
      el.pick.replaceChildren(...mics.map((d, i) => { const o = make("option", "", d.label || "Microphone " + (i + 1)); o.value = d.deviceId; o.selected = d.deviceId === on; return o; }));
      el.pick.hidden = mics.length < 2;
    } catch (e) {}
    return true;
  };
  const YOU_AT = { full: "inset:0;border-radius:12px", corner: "right:2.2%;top:4%;width:30%;aspect-ratio:4/3;border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.12)", side: "right:0;top:0;bottom:0;width:50%;border-radius:0 12px 12px 0" };
  const place = () => { el.you.style.cssText = YOU_AT[sits] || YOU_AT.corner; };
  const hear = () => {
    if (!ear) return 0;
    ear.getFloatTimeDomainData(buf);
    let n = 0;
    for (let i = 0; i < buf.length; i++) n += buf[i] * buf[i];
    /* Loudness as a height: nothing at −56 dB, all of it at −10. */
    return Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(n / buf.length) + 1e-7) + 56) / 46));
  };

  /* ── the clips either side, drawn from their own sound ──────────── */
  const heardIn = new Map();
  const soundOf = (src) => {
    if (heardIn.has(src)) return heardIn.get(src);
    heardIn.set(src, null);
    (async () => {
      try {
        const size = Number((await fetch(src, { method: "HEAD" })).headers.get("content-length")) || 0;
        if (!size || size > 40e6) return;
        const bytes = await (await fetch(src)).arrayBuffer();
        const pcm = (await new OfflineAudioContext(1, 8000, 8000).decodeAudioData(bytes)).getChannelData(0), out = [];
        for (let i = 0; i < pcm.length; i += 320) { let n = 0; for (let k = i; k < Math.min(pcm.length, i + 320); k++) n += pcm[k] * pcm[k]; out.push(Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(n / 320) + 1e-7) + 50) / 42))); }
        heardIn.set(src, out);
      } catch (e) {}
    })();
    return null;
  };
  /* How loud the film is, t seconds before this line (below nothing) or after it. */
  const around = (t, len) => {
    const k = lines[at].k, s = film[k], shot = t < 0 ? film[k - 1] : film[k + 1];
    /* A clip in its own words, or a line of yours that is recorded. */
    const from = !shot ? null : shot.clip && shot.clip.sound ? [shot.clip.src, shot.clip.fromS] : shot.sound.take ? [shot.sound.take, shot.sound.from || 0, shot.sound.to] : null;
    if (!from) return 0;
    const into = t < 0 ? shot.dur + t : t - len;
    if (into < 0 || into > shot.dur || (from[2] && from[1] + into > from[2])) return 0;
    const w = soundOf(from[0]);
    return w ? w[Math.floor((from[1] + into) / 0.04)] || 0 : 0;
  };
  const BEFORE_S = 2.4, AFTER_S = 2.2;
  const draw = (t) => {
    const c = el.wave, by = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
    if (!W) return;
    if (c.width !== Math.round(W * by)) { c.width = Math.round(W * by); c.height = Math.round(H * by); }
    const x = c.getContext("2d"), sh = lines[at].s, planned = Math.max(1.5, lines[at].text.split(/\\s+/).length / WPS + 0.4);
    const mine = take ? take.to - take.from : state === "rolling" || state === "thinking" ? Math.max(planned, t + 0.8) : planned;
    const start = take ? take.from - take.cut : 0;
    /* The slot opens as a long read needs it, and doesn't jump. */
    wide = wide && !still ? wide + (mine - wide) * (1 - Math.pow(0.0005, passed)) : mine;
    const all = BEFORE_S + wide + AFTER_S, px = W / all, step = 5, mid = 33;
    x.setTransform(by, 0, 0, by, 0, 0); x.clearRect(0, 0, W, H);
    const head = state === "count" || state === "hearing" ? t : state === "rolling" ? t : null;
    for (let i = 0; i * step < W; i++) {
      const s = (i * step) / px - BEFORE_S;
      let v = 0, color = "rgba(236,236,241,0.20)";
      if (s < 0) { v = around(s, 0); if (head !== null && s <= head) color = "rgba(236,236,241,0.62)"; }
      else if (s >= wide) { v = around(s - wide + 0.0001, 0); if (state === "hearing" && s <= t) color = "rgba(236,236,241,0.62)"; }
      else {
        const j = Math.floor((s + start) / 0.04);
        v = wave[j] || 0;
        color = take ? (state === "hearing" && s > t ? "rgba(143,180,255,0.42)" : BLUE) : state === "rolling" && s <= t ? INK : "rgba(143,180,255,0.30)";
      }
      const h = Math.max(3, v * 54);
      x.fillStyle = color;
      x.beginPath(); if (x.roundRect) x.roundRect(i * step, mid - h / 2, 3, h, 1.5); else x.rect(i * step, mid - h / 2, 3, h); x.fill();
    }
    if (head !== null) { const p = Math.max(1, Math.min(W - 2, (head + BEFORE_S) * px)); x.fillStyle = state === "rolling" ? RED : INK; x.fillRect(p - 1, 0, 2, 64); }
    x.font = "500 11px ${FONT.ui.replace(/"/g, "'")}"; x.fillStyle = "rgba(236,236,241,0.5)"; x.textBaseline = "alphabetic";
    const k = lines[at].k, name = (s) => (!s || s.look === "credits" ? "" : s.sound.mode === "sync" ? "The clip" : s.sound.mode === "vo" ? "Your line" : "");
    const pre = name(film[k - 1]), post = name(film[k + 1]);
    x.textAlign = "left"; if (pre) x.fillText(pre + " before", 0, 70);
    x.textAlign = "right"; if (post) x.fillText(post + " after", W, 70);
    x.textAlign = "center"; x.fillStyle = take ? BLUE : "rgba(236,236,241,0.72)";
    const m = (BEFORE_S + wide / 2) * px;
    x.fillText(take ? "You, " + (take.to - take.from).toFixed(1) + " s" : state === "rolling" ? "You, " + Math.max(0, t).toFixed(1) + " s" : "You, about " + Math.round(planned) + " s", m, 70);
  };
  /* The light of the picture on the room round it. */
  let glowAt = 0;
  const glow = (t) => {
    if (t - glowAt < 160) return;
    glowAt = t;
    const x = el.glow.getContext("2d"), v = [...theatre.querySelectorAll("video.now-clip,img.now-img,canvas")].find((n) => !n.hidden && n.style.display !== "none" && (n.tagName !== "VIDEO" || n.readyState >= 2) && (n.tagName !== "IMG" || n.naturalWidth));
    x.globalAlpha = 0.3;
    if (v) { try { x.drawImage(v, 0, 0, 48, 27); return; } catch (e) {} }
    x.fillStyle = "#08080A"; x.fillRect(0, 0, 48, 27);
  };

  /* ── what is on the page ─────────────────────────────────────────── */
  const words = () => { const t = lines[at].text.trim().split(/\\s+/); el.line.firstElementChild.replaceChildren(...t.flatMap((w) => [make("span", "", w), document.createTextNode(" ")])); el.line.style.animation = "none"; void el.line.offsetWidth; el.line.style.animation = "rr-line .26s ease-out both"; const n = after(at); el.next.textContent = n < 0 ? "" : "Next: " + lines[n].text; };
  /* A LONG LINE FITS: between the picture and the button there is a set height, and the words are made to go in it. Smaller first, then the picture gives up room, and what still won't go is scrolled to as it is read. */
  const over = () => el.line.scrollHeight > el.line.clientHeight + 1;
  const fit = () => {
    const work = el.line.parentElement; el.line.style.fontSize = ""; work.style.removeProperty("--rr-w"); el.line.scrollTop = 0;
    const small = (on) => work.toggleAttribute("data-tight", on); small(state === "editing");
    if (state === "editing") { work.style.setProperty("--rr-w", "210px"); return; }
    let size = parseFloat(getComputedStyle(el.line).fontSize), w = el.stage.clientWidth;
    while (over() && size > 20) el.line.style.fontSize = --size + "px";
    const column = getComputedStyle(work).display === "flex";
    while (over() && w > 320 && column) work.style.setProperty("--rr-w", (w -= 24) + "px");
    if (over() && column) small(true);
    while (over() && w > 150 && column) work.style.setProperty("--rr-w", (w -= 24) + "px");
    while (over() && size > 17) el.line.style.fontSize = --size + "px";
  };
  window.addEventListener("resize", () => { if (state !== "off") fit(); });
  const light = (n) => { const w = el.line.querySelectorAll("span"); for (let i = 0; i < w.length; i++) w[i].style.color = n < 0 || i < n ? INK : DIM; if (n > 0 && w[n - 1] && over()) { const a = w[n - 1].getBoundingClientRect(), b = el.line.getBoundingClientRect(); if (a.bottom > b.bottom - 30) el.line.scrollTop += a.top - b.top - 12; } };
  const wordsAt = (s) => { const w = lines[at].text.trim().split(/\\s+/), all = w.join(" ").length + 1, by = (s * WPS) / w.length * all; let run = 0, n = 0; while (n < w.length && run <= by) { run += w[n].length + 1; n++; } return n; };
  const press = () => {
    for (const [n, v] of [["way", way], ["mode", mode], ["sits", sits]]) room.querySelectorAll("[data-" + n + "]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-" + n) === v)));
    el.sits.hidden = mode !== "cam" && !(lines[at] && filmed(lines[at]));
  };
  /* A line already read to camera, and how that take sits: the shot shows the take's own file. */
  const filmed = (x) => { const s = film[x.k]; return s.inset ? s.inset.layout : s.look === "clip" && s.clip && (s.clip.src === s.sound.take || (has.get(x.key) || {}).cam) ? "full" : null; };
  const saysOf = (x) => {
    const h = has.get(x.key);
    if (!h) return x.s.sound.take ? ["Recorded", GREEN] : ["To record", ""];
    if (h.is === "sending") return ["Saving", ""];
    if (h.is === "failed") return ["Didn't save. Press to try again", RED];
    if (h.check) return [h.check, RED];
    return ["Recorded, " + h.secs.toFixed(1) + " s", GREEN];
  };
  const list = () => {
    const here = lines[at], mine = lines.filter((x) => x.s.section === here.s.section), n = lines.filter(done).length;
    el.title.textContent = here.s.sceneTitle;
    el.count.textContent = "Line " + (mine.indexOf(here) + 1) + " of " + mine.length + " here. " + n + " of " + lines.length + " recorded in all";
    el.bar.replaceChildren(...lines.map((x, i) => { const b = make("button"); b.type = "button"; b.tabIndex = -1; b.title = x.s.sceneTitle + ": " + x.text; b.setAttribute("aria-label", "Line " + (i + 1)); if (done(x)) b.setAttribute("data-is", "kept"); if (i === at) b.setAttribute("aria-current", "true"); if (i && lines[i - 1].s.section !== x.s.section) b.setAttribute("data-first", ""); b.addEventListener("click", () => to(i)); return b; }));
    el.lines.replaceChildren(...mine.map((x) => {
      const b = make("button"), [t, c] = saysOf(x), is = make("span", "rr-is", t);
      b.type = "button"; b.append(document.createTextNode(x.text), is); if (c) is.style.color = c;
      b.setAttribute("aria-current", String(x === here));
      b.addEventListener("click", () => { const h = has.get(x.key); if (h && h.is === "failed") { h.is = "sending"; sending.push(h); void send(); list(); } to(lines.indexOf(x)); });
      return b;
    }));
    const on = el.lines.querySelector('[aria-current="true"]');
    if (on) on.scrollIntoView({ block: "nearest" });
  };
  const button = (text, key, fn, cls) => { const b = make("button", cls || "", text); b.type = "button"; if (key) b.append(make("span", "rr-key", key)); b.addEventListener("click", fn); return b; };
  const dock = () => {
    const ended = state === "done";
    room.setAttribute("data-state", state);
    el.dock.classList.toggle("done", ended);
    const busy = state === "count" || state === "rolling" || state === "hearing" || state === "thinking";
    el.ring.style.visibility = ended || state === "hearing" || state === "thinking" || state === "editing" ? "hidden" : "";
    el.go.setAttribute("aria-label", state === "rolling" ? "Stop" : state === "count" ? "Cancel" : "Record");
    if (state !== "count") { el.go.replaceChildren(el.dot); }
    const sq = state === "rolling";
    el.dot.style.borderRadius = sq ? "4px" : "50%";
    const x = lines[at], recorded = done(x) && !take;
    el.left.replaceChildren(...(state === "editing" ? [button("Cancel", "Esc", () => reword(false), "rr-bare")] : ended ? [button("Hear it in the video", "H", play), button("Again", "R", again), button("Change the words", "E", edit, "rr-bare")] : state === "hearing" ? [button("Stop", "Space", halt)] : state === "rolling" && way === "roll" ? [button("Say it again", "R", () => redo(at)), ...(at > 0 ? [button("Back one", "←", () => redo(at - 1), "rr-bare")] : [])] : busy ? [button("Cancel", "Esc", cancel, "rr-bare")] : [...(at > 0 ? [button("Back", "←", () => to(at - 1), "rr-bare")] : []), ...(recorded ? [button("Hear it", "H", play, "rr-bare")] : []), button("Change the words", "E", edit, "rr-bare")]));
    el.right.replaceChildren(...(state === "editing" ? [button("Save the words", "Enter", () => reword(true), "rr-main")] : ended ? [button(open(at) < 0 ? "Keep it" : "Keep, next line", "Enter", keepIt, "rr-main")] : busy ? (state === "rolling" && way === "roll" ? after(at) >= 0 ? [button("Next line", "Enter", () => stop(false))] : [] : []) : at < lines.length - 1 ? [button(recorded ? "Next" : "Skip", "→", () => to(at + 1), "rr-bare")] : []));
    fit();
  };
  /* The next to read on from a line, to the end of the film and no further. */
  const after = (i) => { for (let n = i + 1; n < lines.length; n++) if (!done(lines[n])) return n; return -1; };
  /* How long to be quiet before a line is over: less the more of it has been read, by your own pace. Under two fifths of it, it isn't. */
  const enough = () => { const need = Math.max(0.6, lines[at].text.trim().split(/\\s+/).length / WPS) * pace, share = spoke / need; return share < 0.4 ? Infinity : Math.max(1, Math.min(2.8, 1 + (0.85 - share) * 4)); };
  /* The next line with nothing recorded: on from this one, then from the top. */
  const open = (i) => { for (let n = 1; n < lines.length; n++) { const k = (i + n) % lines.length; if (!done(lines[k])) return k; } return -1; };
  const ready = (said) => {
    state = "ready"; take = null; wave = []; spoke = 0; warned = false;
    room.removeAttribute("data-rolling");
    player.lend(film, true); player.pause(); player.seek(lines[at].s.startS + 0.01);
    el.stage.style.boxShadow = ""; ring(0);
    words(); light(-1); list(); dock(); press();
    say(said || (done(lines[at]) ? "You have this one. Record it again and the new one is used." : way === "roll" ? "Press " + KEY + " and read. When you finish a line the next one starts by itself. Press it again to stop." : "Press " + KEY + ". You'll hear what comes before, then it's you."));
  };
  const to = (i) => {
    if (state === "count" || state === "rolling" || state === "thinking" || state === "editing" || i < 0 || i >= lines.length) return;
    if (state === "done" && !warned) { warned = true; say("This take isn't kept. Keep it, or press that again to leave it."); return; }
    if (state === "hearing") player.pause();
    if (lines[i].s.section !== lines[at].s.section || i !== at) wide = 0;
    at = i; ready();
  };

  /* ── the words of a line, changed where it is read ───────────────── */
  let box = null, before = null;
  const edit = () => {
    if (state !== "ready" && state !== "done") return;
    const h = has.get(lines[at].key);
    if (h && h.is === "sending") { say("Saving what you just recorded first. Press it again in a moment."); return; }
    before = { take, state }; player.pause(); state = "editing";
    box = make("textarea"); box.value = lines[at].text.trim(); box.maxLength = 2000; box.setAttribute("aria-label", "The words of this line");
    el.line.replaceChildren(box); dock(); say("Write it the way you would say it.");
    box.focus(); box.setSelectionRange(box.value.length, box.value.length);
  };
  const reword = async (save) => {
    if (state !== "editing" || box.disabled) return;
    const x = lines[at], text = box.value.replace(/\\s+/g, " ").trim(), was = x.text;
    const back = (said, color) => { el.line.replaceChildren(make("p")); el.line.firstElementChild.setAttribute("data-content", ""); box = null; if (before.take) { take = before.take; state = "done"; words(); light(-1); list(); dock(); press(); say(said || "", color); } else { state = "ready"; ready(said); } room.focus(); };
    if (!save || !text || text === was.trim()) return back(save && !text ? "A line needs words. This one is as it was." : "");
    box.disabled = true; say("Saving the words.");
    let why = "That didn't save. Press Save the words to try again.";
    try {
      const r = await fetch("/p/" + encodeURIComponent(project) + "/film/booth/words", { method: "POST", body: new URLSearchParams({ line: x.key, was: was, words: text }) }), j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) {
        const had = Boolean(x.s.sound.take) && !before.take;
        film = withWords(film, x.k, text, WPS); has.delete(x.key); changed = true; lines = readLines(); at = Math.max(0, lines.findIndex((l) => l.key === x.key));
        return back(before.take ? "The words are changed. Keep this take if it says them, or record it again." : had ? "The words are changed, so this line needs recording again." : "The words are changed.");
      }
      if (j.why) why = j.why;
    } catch (e) {}
    if (state === "editing") { box.disabled = false; box.focus(); say(why, RED); }
  };

  /* ── recording ───────────────────────────────────────────────────── */
  const TYPES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  const roll = (cut) => {
    const cam = mode === "cam" && stream.getVideoTracks().length > 0, type = cam ? TYPES.find((t) => MediaRecorder.isTypeSupported(t)) : null;
    const r = new MediaRecorder(stream, cam ? { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 2500000, audioBitsPerSecond: 160000 } : { audioBitsPerSecond: 192000 });
    const me = { r, bits: [], cam, began: performance.now(), cut, line: at, sits: sits, wave: [] };
    r.ondataavailable = (e) => { if (e.data.size) me.bits.push(e.data); };
    r.onstart = () => { me.began = performance.now(); };
    me.over = new Promise((ok) => { r.onstop = ok; });
    r.start();
    return me;
  };
  const start = async () => {
    if (state !== "ready") return;
    if (!stream || !stream.getAudioTracks().some((t) => t.readyState === "live")) { say("Opening your microphone."); if (!(await listen()) || state !== "ready") return; }
    if (ac && ac.state === "suspended") ac.resume().catch(() => {});
    take = null; wave = []; spoke = 0; hush = 0;
    const x = lines[at], from = Math.max(0, x.s.startS - COUNT_S), wait = COUNT_S - (x.s.startS - from);
    player.lend(forReading(film, x.k, x.s.dur + 600, montageCuts), true);
    player.pause(); player.seek(from + 0.001);
    const t0 = performance.now();
    live = roll(t0 + COUNT_S * 1000);
    state = "count"; light(0); dock(); say("Get ready.");
    live.play = setTimeout(() => { if (state === "count") player.play(); }, wait * 1000);
  };
  const cancel = () => {
    if (state !== "count" && state !== "rolling") return;
    const was = live; live = null;
    if (was) { clearTimeout(was.play); if (was.r.state !== "inactive") was.r.stop(); }
    ready("Nothing was kept.");
  };
  /* A take, once its file is whole: heard back into numbers, its ends found, and written out as a WAV. */
  const settle = async (me) => {
    if (me.r.state !== "inactive") me.r.stop();
    await me.over;
    const file = new Blob(me.bits, { type: String(me.r.mimeType || (me.cam ? "video/webm" : "audio/webm")).split(";")[0] });
    const pcm = (await new OfflineAudioContext(1, 48000, 48000).decodeAudioData(await file.arrayBuffer())).getChannelData(0);
    const step = 960, db = [], tall = [];
    let hot = 0;
    for (let i = 0; i + step <= pcm.length; i += step) { let n = 0; for (let k = i; k < i + step; k++) { n += pcm[k] * pcm[k]; if (Math.abs(pcm[k]) > 0.985) hot++; } db.push(20 * Math.log10(Math.sqrt(n / step) + 1e-7)); }
    const cut = Math.max(0, (me.cut - me.began) / 1000), ends = voiceEnds(db, 0.02, Math.max(0, cut - 0.15));
    if (!ends) return null;
    for (let i = 0; i < db.length; i += 2) tall.push(Math.max(0, Math.min(1, (Math.max(db[i], db[i + 1] ?? -99) + 52) / 42)));
    const secs = pcm.length / 48000, wav = new DataView(new ArrayBuffer(44 + pcm.length * 2)), put = (o, t) => { for (let i = 0; i < t.length; i++) wav.setUint8(o + i, t.charCodeAt(i)); };
    put(0, "RIFF"); wav.setUint32(4, 36 + pcm.length * 2, true); put(8, "WAVEfmt "); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true); wav.setUint32(24, 48000, true); wav.setUint32(28, 96000, true); wav.setUint16(32, 2, true); wav.setUint16(34, 16, true); put(36, "data"); wav.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); wav.setInt16(44 + i * 2, v < 0 ? v * 32768 : v * 32767, true); }
    const sound = new Blob([wav.buffer], { type: "audio/wav" }), src = URL.createObjectURL(sound);
    return { line: me.line, blob: me.cam ? file : sound, src, cam: me.cam, sits: me.sits, film: me.cam ? URL.createObjectURL(file) : null, secs, heard: ends, from: Math.max(0, ends.from - ROOM.edgeIn), to: Math.min(secs, ends.to + ROOM.edgeOut), cut: 0, wave: tall, low: ends.low, hot: hot > 40 };
  };
  const ALL = "That's every line. The whole thing is in your voice.";
  const NOTHING = "I couldn't hear you in that one. Check the microphone, then try again.";
  const stop = async (end) => {
    if (state !== "rolling") return;
    const me = live;
    /* STOP IS STOP (the owner, 1 Jan 2027: "it wouldn't really let me just stop. It goes to the next one"). Nothing said yet on the line that came up by itself is nothing to keep; anything said is a take like any other, to be heard, kept or done again. */
    if (way === "roll" && end && spoke < 0.35) {
      live = null; if (me.r.state !== "inactive") me.r.stop();
      const left = lines.filter((x) => !done(x)).length;
      ready(left ? "Stopped. " + (left === 1 ? "One line is left." : left + " lines are left.") : ALL);
      return;
    }
    if (way === "roll" && !end) {
      /* Straight on: the next line is being recorded before this one is even a file. */
      const saved = () => settle(me).then((t) => { if (t) hold(t); else { say(NOTHING); has.delete(lines[me.line].key); list(); } }).catch(() => { say(NOTHING, RED); });
      has.set(lines[me.line].key, { is: "sending", secs: (performance.now() - me.cut) / 1000, key: lines[me.line].key });
      const next = after(at);
      if (next < 0) {
        live = null; state = "thinking"; dock(); await saved();
        if (state === "off") return;
        const on = open(at), left = lines.filter((x) => !done(x)).length;
        if (on >= 0) at = on;
        wide = 0;
        ready(left ? "Stopped. " + (left === 1 ? "One line is left." : left + " lines are left.") + " Press " + KEY + " to carry on from here." : ALL);
        return;
      }
      at = next;
      live = roll(performance.now() + 60);
      saved();
      begin();
      return;
    }
    live = null; state = "thinking"; player.pause(); dock();
    let t = null;
    try { t = await settle(me); } catch (e) {}
    if (state !== "thinking") return;
    if (!t) { ready(NOTHING); return; }
    take = t; wave = t.wave; state = "done"; light(-1); el.stage.style.boxShadow = ""; dock();
    say(t.hot ? "It was loud enough to crackle. Move back a little, or keep it if it sounds right." : t.low ? "That came out quiet. Move closer, or keep it if it sounds right." : "Got it. " + (t.to - t.from).toFixed(1) + " seconds.");
  };
  /* The line that is up, from its start, with nothing said about it: its picture, and its words unlit. */
  const begin = () => {
    wave = []; spoke = 0; hush = 0; wide = 0;
    const x = lines[at];
    player.lend(forReading(film, x.k, x.s.dur + 600, montageCuts), true); player.seek(x.s.startS + 0.001); if (!player.isPlaying()) player.play();
    words(); light(0); list(); dock();
  };
  /* Said wrong: that line again, or the one before it, still recording. What was said is let go of. */
  const redo = (i) => {
    if (state !== "rolling" || way !== "roll" || i < 0) return;
    const was = live;
    at = i; live = roll(performance.now() + 60);
    if (was && was.r.state !== "inactive") was.r.stop();
    begin(); say("From the start of this line.");
  };
  const again = () => { if (state === "done" || state === "hearing") { player.pause(); ready(); void start(); } };
  const halt = () => { if (state !== "hearing") return; player.pause(); if (take) { state = "done"; light(-1); dock(); say("That is how it sits in the video."); } else ready(); };
  /* Heard in the film: what comes before, the line over its picture, what comes after. */
  const play = () => {
    const x = lines[at];
    if (state !== "done" && !(state === "ready" && done(x))) return;
    const cut = take ? withRough(film, x.k, rough(take), ROOM, montageCuts) : film;
    if (take) player.lend(cut, false); else player.lend(film, false);
    const s = cut[x.k];
    state = "hearing"; hearTo = Math.min(s.startS + s.dur + 2.2, cut[cut.length - 1].startS + cut[cut.length - 1].dur);
    player.seek(Math.max(0, s.startS - COUNT_S)); player.play(); light(0); dock(); say("");
  };
  const rough = (t) => ({ src: t.src, from: t.from, to: t.to, ...(t.cam ? { film: { src: t.film, layout: t.sits } } : {}) });

  /* ── keeping ─────────────────────────────────────────────────────── */
  const hold = (t) => {
    const x = lines[t.line], h = { is: "sending", secs: t.to - t.from, take: t, key: x.key, at: Date.now(), cam: t.cam };
    void onShelf("put", { id: shelfId(h), project, key: x.key, at: h.at, take: { blob: t.blob, secs: t.secs, heard: t.heard, from: t.from, to: t.to, cam: t.cam, sits: t.sits } });
    has.set(x.key, h); changed = true;
    /* The film here has it from now on, so the next line is heard after this one as it will be. */
    film = withRough(film, x.k, rough(t), ROOM, montageCuts);
    const own = lines[at].key;
    lines = readLines(); at = Math.max(0, lines.findIndex((l) => l.key === own));
    sending.push(h); void send(); list();
  };
  const keepIt = () => {
    if (state !== "done" || !take) return;
    const t = take; take = null; hold(t);
    const next = open(at);
    if (next >= 0) { if (lines[next].s.section !== lines[at].s.section) wide = 0; at = next; }
    ready(next < 0 ? ALL : undefined);
  };
  /* KEPT ON THIS DEVICE UNTIL IT HAS BEEN SENT: a phone with no signal, or one that closes the page by itself, loses nothing. Sent the next time the project is open. */
  const shelf = new Promise((ok) => { try { const r = indexedDB.open("aldershot-takes", 1); r.onupgradeneeded = () => r.result.createObjectStore("unsent", { keyPath: "id" }); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch (e) { ok(null); } });
  const onShelf = async (how, what) => { const d = await shelf; if (!d) return null; try { const r = d.transaction("unsent", how === "getAll" ? "readonly" : "readwrite").objectStore("unsent")[how](what); return await new Promise((ok) => { r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); }); } catch (e) { return null; } };
  const shelfId = (h) => project + "/" + h.key + "/" + h.at;
  const unsent = async () => {
    const all = (await onShelf("getAll")) || [], mine = all.filter((x) => x.project === project);
    for (const x of mine) { const h = { is: "sending", secs: x.take.to - x.take.from, take: x.take, key: x.key, at: x.at, cam: x.take.cam, late: true }; if (!has.has(x.key)) has.set(x.key, h); sending.push(h); }
    if (!mine.length) return;
    await send();
    if (state === "off" && mine.length) document.dispatchEvent(new CustomEvent("film-changed", { detail: { failed: () => {} } }));
  };
  let busy = false;
  const send = async () => {
    if (busy) return;
    busy = true;
    while (sending.length) {
      const h = sending.shift(), t = h.take;
      try {
        const r = await fetch("/api/films/" + encodeURIComponent(project) + "/takes?line=" + encodeURIComponent(h.key), { method: "POST", headers: { "content-type": t.blob.type || "audio/wav", "x-duration-ms": String(Math.round(t.secs * 1000)), "x-voice-in-ms": String(Math.round(t.heard.from * 1000)), "x-voice-out-ms": String(Math.round(t.heard.to * 1000)), ...(t.cam ? { "x-layout": t.sits } : {}) }, body: t.blob });
        if (r.status === 422) h.why = (await r.json()).error;
        if (!r.ok) throw new Error("no");
        h.why = ""; h.id = (await r.json()).id; h.is = "kept"; void onShelf("delete", shelfId(h));
      } catch (e) { h.is = "failed"; }
      if (state !== "off") { list(); if (h.is === "failed") say(h.why || "One line didn't save. It's still here: press it in the list to try again.", RED); }
    }
    busy = false; checkSoon();
  };
  /* What the take turned out to be, once it has been lined up with the words: said on its line, and only when something is off. */
  let checking = 0, asked = 0;
  const checkSoon = () => { if (!checking && asked < 40 && [...has.values()].some((h) => h.id && !h.checked)) checking = setTimeout(check, 5000); };
  const check = async () => {
    checking = 0; asked++;
    if (state === "off") return;
    try {
      const j = await (await fetch("/api/films/" + encodeURIComponent(project) + "/takes")).json();
      for (const h of has.values()) { const t = h.id && j.takes.find((x) => x.id === h.id); if (t && t.checked) { h.checked = true; h.check = t.says || ""; } }
      if (state !== "off") list();
    } catch (e) {}
    checkSoon();
  };

  /* ── every frame ─────────────────────────────────────────────────── */
  const tick = (ms) => {
    if (state === "off") return;
    const dt = Math.min(0.1, Math.max(0, (ms - last) / 1000)); last = ms; passed = dt;
    level += (hear() - level) * 0.45;
    let t = 0;
    if (live && (state === "count" || state === "rolling")) {
      t = (performance.now() - live.cut) / 1000;
      if (state === "count") {
        const left = Math.max(0, -t);
        ring(1 - left / COUNT_S);
        const n = String(Math.max(1, Math.ceil((left / COUNT_S) * 3)));
        if (el.go.textContent !== n) el.go.textContent = n;
        if (t >= 0) { state = "rolling"; room.setAttribute("data-rolling", ""); dock(); say(way === "roll" ? "You're on. Just read. Press " + KEY + " to stop." : "You're on. Press " + KEY + " when you're done."); }
      }
      if (state === "rolling") {
        const j = Math.floor(Math.max(0, t) / 0.04);
        while (wave.length < j) wave.push(level);
        wave[j] = Math.max(wave[j] || 0, level);
        /* A voice is what stands clear of the room it is in. */
        quietest = Math.min(level, quietest + dt * 0.03);
        if (level > Math.max(0.2, quietest + 0.17)) { spoke += dt; hush = 0; } else hush += dt;
        if (way === "roll" && hush >= enough()) {
          pace = Math.max(0.4, Math.min(1.3, pace * 0.7 + 0.3 * (spoke / Math.max(0.6, lines[at].text.trim().split(/\\s+/).length / WPS))));
          keep("pace", pace.toFixed(3));
          void stop(false);
        }
        light(wordsAt(spoke) + (spoke > 0 ? 0 : 1));
        ring(1);
        if (!still) el.stage.style.boxShadow = "0 0 0 2px rgba(224,106,106,0.85), 0 0 " + (22 + level * 70).toFixed(0) + "px rgba(224,106,106," + (0.10 + level * 0.32).toFixed(2) + ")";
        else el.stage.style.boxShadow = "0 0 0 2px rgba(224,106,106,0.85)";
      }
    } else if (state === "hearing") {
      const s = player.shots()[lines[at].k];
      t = player.at() - s.startS;
      light(t < 0 ? 0 : t >= s.dur ? -1 : wordsAt((t / Math.max(0.3, s.dur - (s.breath || 0))) * (lines[at].text.split(/\\s+/).length / WPS)));
      if (player.at() >= hearTo || !player.isPlaying()) halt();
    } else if (state === "ready") {
      /* The button answers your voice before anything is recorded, so a microphone that isn't working is seen here. */
      ring(level);
    }
    draw(t); glow(ms);
    frame = requestAnimationFrame(tick);
  };

  /* ── in and out ──────────────────────────────────────────────────── */
  const enter = (line, cam) => {
    if (state !== "off") return;
    /* "Film myself here" asks for the camera this time; which they like for the rest is as they left it. */
    if (cam) mode = "cam";
    player.stopReel(false); player.pause();
    film = player.shots(); lines = readLines();
    if (!lines.length) return;
    has.clear(); asked = 0; changed = false; wide = 0;
    back = document.activeElement;
    const i = line ? lines.findIndex((x) => x.key === line) : -1, first = lines.findIndex((x) => !done(x));
    at = i >= 0 ? i : Math.max(0, first);
    theatre.replaceWith(home); el.stage.prepend(theatre);
    if (page) page.inert = true;
    document.documentElement.classList.add("now-still", "rr-open");
    room.hidden = false; state = "ready"; press(); ready(); room.focus();
    last = performance.now(); frame = requestAnimationFrame(tick);
    void listen(); void stayUp();
  };
  const leave = () => {
    if (state === "count" || state === "rolling") { cancel(); return; }
    if (state === "editing") { void reword(false); return; }
    if (state === "done" && !warned) { warned = true; say("This take isn't kept. Keep it, or press Close again to leave it."); return; }
    state = "off"; if (awake) { awake.release().catch(() => {}); awake = null; } cancelAnimationFrame(frame); wants++; letGo(); clearTimeout(checking); checking = 0;
    player.pause(); player.giveBack();
    home.replaceWith(theatre); room.hidden = true;
    if (page) page.inert = false;
    document.documentElement.classList.remove("now-still", "rr-open");
    /* Opened from Your turn: back there, once everything kept is sent. */
    if (toTurn) { const home2 = () => { if (busy || sending.length) { setTimeout(home2, 200); return; } location.href = "/p/" + encodeURIComponent(project) + "/turn" + (toTurn === "again" ? "?on=again" : ""); }; home2(); return; }
    if (back && back.isConnected) back.focus({ preventScroll: true });
    if (!changed) return;
    /* The page under it is brought up to date where it stands, once everything kept has been sent. */
    const after = () => { if (busy || sending.length) { setTimeout(after, 250); return; } if (state === "off") document.dispatchEvent(new CustomEvent("film-changed", { detail: { failed: () => location.reload() } })); };
    after();
  };
  const go = () => { if (state === "ready") void start(); else if (state === "count") cancel(); else if (state === "rolling") void stop(true); else if (state === "hearing") halt(); };
  el.go.addEventListener("click", go);
  q("rr-close").addEventListener("click", leave);
  room.addEventListener("click", (e) => {
    const b = e.target.closest("[data-way],[data-mode],[data-sits]");
    if (!b) return;
    /* Which way you are reading is changed whenever you like, in the middle of a line too: that line goes on, and what happens at its end is what changes. */
    if (b.hasAttribute("data-way") && (state === "count" || state === "rolling")) {
      way = b.getAttribute("data-way"); keep("way", way); press(); hush = 0; const n = after(at); el.next.textContent = n < 0 ? "" : "Next: " + lines[n].text; dock();
      if (state === "rolling") say(way === "roll" ? "Going on by itself after this line. Press " + KEY + " to stop." : "Stopping after this line. Press " + KEY + " when you're done.");
      room.focus(); return;
    }
    if (state === "count" || state === "rolling" || state === "thinking" || state === "editing") return;
    if (b.hasAttribute("data-way")) { way = b.getAttribute("data-way"); keep("way", way); if (state === "ready") ready(); }
    else if (b.hasAttribute("data-mode")) { if (mode === b.getAttribute("data-mode")) return; mode = b.getAttribute("data-mode"); keep("mode", mode); void listen(); }
    else {
      sits = b.getAttribute("data-sits"); keep("sits", sits); place();
      /* On a line already read to camera it moves that take; nothing is recorded again. */
      const x = lines[at], was = state === "ready" ? filmed(x) : null, h = has.get(x.key);
      if (was && was !== sits && !(h && h.is !== "kept")) {
        changed = true;
        const to = sits;
        fetch("/p/" + encodeURIComponent(project) + "/film/booth/layout", { method: "POST", redirect: "manual", body: new URLSearchParams({ line: x.key, layout: to }) }).then((r) => { if (!r.ok && r.type !== "opaqueredirect") throw new Error("no"); if (state !== "off") say("That take sits that way in the video now."); }).catch(() => { if (state !== "off") say("That didn't save. Press it again.", RED); });
        return press();
      }
    }
    press();
  });
  el.pick.addEventListener("change", () => { keep("mic", el.pick.value); void listen(); });
  /* The keys are the recorder's while it is open: the film's own Space is under it. */
  document.addEventListener("keydown", (e) => {
    if (state === "off" || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest && e.target.closest("select")) return;
    /* Writing: the keys are the words', but for the two that end it. */
    if (state === "editing") { if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) { e.preventDefault(); e.stopImmediatePropagation(); void reword(e.key === "Enter"); } return; }
    const k = e.key, on = { " ": go, Escape: leave, Enter: state === "done" ? keepIt : state === "rolling" && way === "roll" && after(at) >= 0 ? () => void stop(false) : null, e: edit, E: edit, r: state === "rolling" ? () => redo(at) : again, R: state === "rolling" ? () => redo(at) : again, h: play, H: play, ArrowRight: () => (state === "rolling" ? (way === "roll" && after(at) >= 0 ? void stop(false) : null) : to(at + 1)), ArrowLeft: () => (state === "rolling" ? redo(at - 1) : to(at - 1)) }[k];
    if (!on) return;
    /* Enter on a button somebody has moved to is that button. */
    if (k === "Enter" && e.target.closest && e.target.closest("button") && e.target !== el.go) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) on();
  }, true);
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href*="/film/booth"]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    enter(new URL(a.href, location.href).searchParams.get("line"), a.hasAttribute("data-on-camera"));
  });
  document.addEventListener("film-record", (e) => enter(e.detail && e.detail.line));
  window.addEventListener("beforeunload", (e) => { if (state === "done" || state === "rolling" || busy || sending.length || [...has.values()].some((h) => h.is === "failed")) { e.preventDefault(); e.returnValue = ""; } });
  void unsent();
  window.addEventListener("online", () => { for (const h of has.values()) if (h.is === "failed" && !h.why) { h.is = "sending"; sending.push(h); } void send(); });
  /* Sent here from another page to record a line. */
  const here = new URL(location.href);
  if (here.searchParams.has("record")) { const line = here.searchParams.get("record"); toTurn = here.searchParams.has("turn") ? here.searchParams.get("turn") || "1" : false; here.searchParams.delete("record"); here.searchParams.delete("turn"); history.replaceState(null, "", here.pathname + here.search + here.hash); enter(line); }
}
</script>`;
}
