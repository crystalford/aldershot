/**
 * RECORD YOURSELF, OR YOUR SCREEN (decision 217). One page and one red button.
 *
 * It is the person's own browser that records, and nothing is sent until they
 * keep it. Kept, it is a video of theirs on Footage like one they uploaded:
 * read once, and then made into a video a sentence at a time
 * (src/recorded-film.ts), where a recording of a screen goes in to where
 * things happen on it by itself (src/screen-zoom.ts).
 *
 * A PHONE'S BROWSER CAN'T RECORD ITS SCREEN, so a phone is offered the camera
 * and told how to bring a screen recording it made itself.
 *
 * No backticks in the script body.
 */
import { ACCENT, C, FONT, HUE, RADIUS, SIZE } from "../tokens.ts";
import { PLAIN_MIC } from "../../film-record.ts";

export const REC = {
  title: "Record",
  says: "Yourself, or your screen with your voice over it. Nothing is sent until you keep it.",
  cam: "Yourself", screen: "Your screen", both: "Your screen and you",
  camSays: "Your camera and your microphone.",
  screenSays: "Press the red button and choose a window, a tab or the whole screen. Talk while you work. In the video, it goes in close to where things happen, by itself.",
  bothSays: "Your screen, with you in the corner. You’re kept as a picture of your own, so in the video you can fill the screen with yourself on one shot and be left out of the next.",
  phone: "A phone’s browser can’t record its own screen. Use the phone’s screen recorder, then put the video on Footage.",
  name: "Name", keep: "Keep it", again: "Record again", footage: "Back to Footage",
} as const;

export function renderRecordPage(): string {
  const seg = `display:inline-flex;gap:2px;padding:3px;border-radius:${RADIUS.input};background:rgba(236,236,241,0.06)`;
  return `<style>
.rp{max-width:860px;margin:0 auto;padding:10px 0 60px;font-family:${FONT.ui}}
.rp [hidden]{display:none!important}
.rp button{font-family:inherit;border:none;cursor:pointer;color:${C.ink};background:${C.pill};border-radius:${RADIUS.button};font-size:${SIZE.body};font-weight:600;padding:11px 18px}
.rp button:hover{background:${C.active}}
.rp .rp-seg button{background:none;color:${C.ink70};font-weight:500;padding:8px 16px}
.rp .rp-seg button[aria-pressed=true]{background:rgba(236,236,241,0.14);color:${C.ink}}
.rp .rp-keep,.rp .rp-keep:hover{background:${C.ink};color:${C.canvas}}
.rp-stage{position:relative;margin-top:18px;aspect-ratio:16/9;max-height:50dvh;max-width:100%;border-radius:14px;overflow:hidden;background:${C.surface};display:grid;place-items:center}
.rp-stage video{width:100%;height:100%;object-fit:contain;display:block;background:#000;min-height:0}
.rp-stage.me video{transform:scaleX(-1);object-fit:cover}
.rp-me{position:absolute;right:3%;top:5%;width:26%;aspect-ratio:4/3;border-radius:10px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.5)}
.rp-stage .rp-me video{object-fit:cover}
.rp-me.live video{transform:scaleX(-1)}
.rp-tell{max-width:44ch;padding:20px;text-align:center;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}}
.rp-count{position:absolute;inset:0;display:grid;place-items:center;font-size:96px;font-weight:600;background:rgba(0,0,0,.45);font-variant-numeric:tabular-nums}
.rp-time{position:absolute;left:14px;top:12px;padding:5px 11px;border-radius:99px;background:rgba(0,0,0,.6);font-size:${SIZE.secondary};font-weight:600;font-variant-numeric:tabular-nums;display:flex;gap:8px;align-items:center}
.rp-time::before{content:"";width:8px;height:8px;border-radius:50%;background:${ACCENT.red}}
.rp-dock{margin-top:22px;display:flex;flex-direction:column;align-items:center;gap:12px}
.rp button.rp-go{width:78px;height:78px;border-radius:50%;padding:0;background:${HUE.red};box-shadow:0 0 0 4px ${C.canvas},0 0 0 7px ${C.ink};display:grid;place-items:center}
.rp button.rp-go i{width:0;height:0}
.rp button.rp-go.on i{width:26px;height:26px;border-radius:5px;background:#fff}
.rp-says{min-height:22px;text-align:center;font-size:${SIZE.body};line-height:1.5;color:${C.ink70}}
.rp-level{width:180px;height:4px;border-radius:2px;background:rgba(236,236,241,0.12);overflow:hidden}
.rp-level i{display:block;height:100%;width:100%;background:${C.ink};transform-origin:0 0;transform:scaleX(0)}
.rp select,.rp input{font-family:inherit;font-size:${SIZE.body};color:${C.ink};background:rgba(236,236,241,0.06);border:none;border-radius:${RADIUS.input};padding:10px 12px;max-width:100%}
.rp option{background:${C.surface}}
.rp-kept{margin-top:18px;display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.rp-kept input{flex:1 1 240px;min-width:0}
</style>
<div class="rp" data-record-page>
  <a href="/footage" style="font-size:${SIZE.secondary};color:${C.ink45}">‹ ${REC.footage}</a>
  <h1 style="margin:14px 0 6px;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${REC.title}</h1>
  <p style="margin:0 0 18px;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${REC.says}</p>
  <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center"><span class="rp-seg" role="group" aria-label="What to record" style="${seg}"><button type="button" data-what="screen" aria-pressed="true">${REC.screen}</button><button type="button" data-what="both" aria-pressed="false">${REC.both}</button><button type="button" data-what="camera" aria-pressed="false">${REC.cam}</button></span><select class="rp-mic" aria-label="Microphone" hidden></select></div>
  <p class="rp-phone" hidden style="margin:12px 0 0;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink45}">${REC.phone}</p>
  <div class="rp-stage"><div class="rp-tell" data-tell="screen">${REC.screenSays}</div><div class="rp-tell" data-tell="both" hidden>${REC.bothSays}</div><div class="rp-tell" data-tell="camera" hidden>${REC.camSays}</div><video playsinline hidden></video><div class="rp-me" hidden><video playsinline muted></video></div><div class="rp-count" data-content hidden></div><div class="rp-time" hidden><span data-content>0:00</span></div></div>
  <div class="rp-dock"><button type="button" class="rp-go" aria-label="Record"><i></i></button><div class="rp-level" aria-hidden="true"><i></i></div></div>
  <div class="rp-kept" hidden><input name="name" maxlength="120" aria-label="${REC.name}" autocomplete="off"><button type="button" class="rp-keep">${REC.keep}</button><button type="button" class="rp-again">${REC.again}</button></div>
  <div class="rp-says" data-content role="status" style="margin-top:14px"></div>
</div>
${SCRIPT}`;
}

const SCRIPT = `<script type="module">
const root = document.querySelector("[data-record-page]"), q = (s) => root.querySelector(s);
const stage = q(".rp-stage"), video = q("video"), go = q(".rp-go"), says = q(".rp-says"), count = q(".rp-count"), time = q(".rp-time"), kept = q(".rp-kept"), mic = q(".rp-mic"), level = q(".rp-level i"), name = q("[name=name]");
const canScreen = Boolean(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) && !matchMedia("(hover: none)").matches;
/* Them, beside the screen: a second recorder on their camera, started with the first, and how long after it that one began (src/screen-me.ts). */
const meBox = q(".rp-me"), meVideo = meBox.querySelector("video");
let meTrack = null, meRecorder = null, meBits = [], meFile = null, meSrc = "", meKept = "", at = [0, 0], late = 0, meWarn = "";
let what = canScreen ? "screen" : "camera", state = "ready", streams = [], recorder = null, bits = [], began = 0, secs = 0, file = null, src = "", ac = null, ear = null, clock = 0, turn = 0, awake = null;
const say = (t, bad) => { says.textContent = t; says.style.color = bad ? "${ACCENT.red}" : ""; };
const clockOf = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const PLAIN = ${JSON.stringify(PLAIN_MIC)};
const sound = () => (mic.value ? { ...PLAIN, deviceId: { ideal: mic.value } } : { ...PLAIN });
const letGo = () => { streams.forEach((s) => s.getTracks().forEach((t) => t.stop())); streams = []; ear = null; if (ac) { ac.close().catch(() => {}); ac = null; } if (awake) { awake.release().catch(() => {}); awake = null; } };
const show = () => {
  root.querySelectorAll("[data-what]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.what === what)));
  root.querySelectorAll("[data-tell]").forEach((d) => { d.hidden = d.dataset.tell !== what || !video.hidden; });
  q(".rp-seg").hidden = state !== "ready" || !canScreen; q(".rp-phone").hidden = canScreen || state !== "ready";
  go.parentElement.hidden = state === "done" || state === "sending"; kept.hidden = state !== "done";
  go.classList.toggle("on", state === "rolling"); go.setAttribute("aria-label", state === "rolling" ? "Stop" : "Record");
  time.hidden = state !== "rolling"; count.hidden = state !== "count";
  stage.classList.toggle("me", what === "camera" && state !== "done" && state !== "sending");
  meBox.hidden = !meVideo.srcObject && !meSrc; meBox.classList.toggle("live", Boolean(meVideo.srcObject));
  if (state !== "ready") mic.hidden = true;
};
const mics = async () => { try { const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "communications"), was = mic.value; mic.replaceChildren(...all.map((d, i) => { const o = document.createElement("option"); o.value = d.deviceId; o.textContent = d.label || "Microphone " + (i + 1); return o; })); if (was) mic.value = was; mic.hidden = all.length < 2 || !all[0].label || state !== "ready"; } catch (e) {} };
const open = async () => {
  let picture, voice = null;
  if (what === "camera") { picture = voice = await navigator.mediaDevices.getUserMedia({ audio: sound(), video: { width: { ideal: 1920 }, height: { ideal: 1080 }, facingMode: "user" } }); streams.push(picture); }
  else {
    /* Asked for first: a browser only lets a page ask for a screen right after a press. */
    picture = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 30 } }, audio: true }); streams.push(picture);
    meTrack = null; meWarn = "";
    if (what === "both") {
      try { voice = await navigator.mediaDevices.getUserMedia({ audio: sound(), video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } }); streams.push(voice); meTrack = voice.getVideoTracks()[0] || null; meVideo.srcObject = new MediaStream([meTrack]); void meVideo.play().catch(() => {}); }
      catch (e) { meWarn = " Your camera isn't on, so this is only your screen."; }
    }
    if (!voice) try { voice = await navigator.mediaDevices.getUserMedia({ audio: sound() }); streams.push(voice); } catch (e) { say("Your microphone isn't on, so this has no voice."); }
  }
  ac = new AudioContext();
  const out = ac.createMediaStreamDestination();
  for (const s of new Set([picture, voice])) if (s && s.getAudioTracks().length) { const n = ac.createMediaStreamSource(new MediaStream(s.getAudioTracks())); n.connect(out); if (s === voice) { ear = ac.createAnalyser(); ear.fftSize = 1024; n.connect(ear); } }
  const track = picture.getVideoTracks()[0];
  /* Stopped from the browser's own bar, which is where people stop a screen. */
  track.addEventListener("ended", () => { if (state === "rolling") stop(); else if (state === "count") back("Nothing was recorded."); });
  video.srcObject = new MediaStream([track]); video.muted = true; video.hidden = false; video.controls = false; await video.play().catch(() => {});
  return new MediaStream([track, ...out.stream.getAudioTracks()]);
};
const back = (t) => { letGo(); clearInterval(clock); state = "ready"; video.srcObject = null; video.removeAttribute("src"); video.hidden = true; video.controls = false; if (src) URL.revokeObjectURL(src); src = ""; file = null; meVideo.srcObject = null; meVideo.removeAttribute("src"); if (meSrc) URL.revokeObjectURL(meSrc); meSrc = ""; meFile = null; meBits = []; meTrack = null; meRecorder = null; meKept = ""; say(t || ""); show(); void mics(); };
const TYPES = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
const start = async () => {
  if (state !== "ready") return;
  state = "opening"; say(what !== "camera" ? "Choose what to record." : "");
  let stream;
  try { stream = await open(); } catch (e) { back(e && e.name === "NotAllowedError" ? (what !== "camera" ? "Nothing was chosen, so nothing was recorded." : "Aldershot can't reach your camera or microphone. Allow them for this site in your browser, then press the button again.") : "That couldn't be opened. Check nothing else is using it, and try again."); return; }
  say(""); state = "count"; show();
  const mine = ++turn;
  for (let n = 3; n > 0; n--) { count.textContent = n; await new Promise((r) => setTimeout(r, 800)); if (mine !== turn || state !== "count") return; }
  const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: what !== "camera" ? 8000000 : 6000000, audioBitsPerSecond: 160000 });
  bits = []; recorder.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
  at = [0, 0]; recorder.onstart = () => { at[0] = performance.now(); };
  if (meTrack && meTrack.readyState === "live") {
    meRecorder = new MediaRecorder(new MediaStream([meTrack]), { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 4000000 });
    meRecorder.ondataavailable = (e) => { if (e.data.size) meBits.push(e.data); };
    meRecorder.onstart = () => { at[1] = performance.now(); };
  }
  recorder.onstop = done; if (meRecorder) meRecorder.start(1000); recorder.start(1000); began = performance.now(); state = "rolling"; show();
  say(what !== "camera" ? "Recording." + meWarn + " Press Stop sharing, or come back here, when you're done." : "You're on.");
  try { awake = await navigator.wakeLock.request("screen"); } catch (e) {}
  clock = setInterval(() => { const t = clockOf((performance.now() - began) / 1000); time.firstElementChild.textContent = t; document.title = "● " + t; }, 500);
};
const stop = () => { if (state !== "rolling") return; secs = (performance.now() - began) / 1000; state = "stopping"; clearInterval(clock); document.title = "Record";
  /* Theirs first, so both are in hand when the screen's is made into a file. */
  if (meRecorder && meRecorder.state !== "inactive") { meRecorder.onstop = () => recorder.stop(); meRecorder.stop(); } else recorder.stop();
};
const done = () => {
  letGo(); meVideo.srcObject = null;
  const type = String(recorder.mimeType || "video/webm").split(";")[0], when = new Date(), label = (what !== "camera" ? "My screen, " : "Me, ") + when.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " + when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  file = new File(bits, "recording." + (type.includes("mp4") ? "mp4" : "webm"), { type }); bits = [];
  if (!file.size || secs < 1) { back("That was too short to keep."); return; }
  if (meBits.length) { meFile = new File(meBits, "me." + (type.includes("mp4") ? "mp4" : "webm"), { type }); meBits = []; late = at[0] && at[1] ? Math.round(at[1] - at[0]) : 0; meSrc = URL.createObjectURL(meFile); meVideo.src = meSrc; }
  state = "done"; name.value = label; src = URL.createObjectURL(file); video.srcObject = null; video.src = src; video.muted = false; video.controls = false; video.hidden = false;
  say(clockOf(secs) + " long. Press the picture to watch it."); show();
};
const keep = async () => {
  if (state !== "done") return;
  state = "sending"; video.pause(); show(); say("Sending it. 0%");
  const all = file.size + (meFile ? meFile.size : 0), sent = (f, from) => (pct) => say("Sending it. " + Math.floor((from + f.size * pct / 100) / all * 100) + "%");
  const open1 = async (f, title, as, more) => { const r = await fetch("/api/uploads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ filename: title + "." + f.name.split(".").pop(), contentType: f.type, bytes: f.size, durationS: secs, recorded: as, ...more }) }), got = await r.json(); if (!r.ok) throw new Error(got.error); return got; };
  try {
    const title = name.value.trim() || "Recording";
    /* Them first, and the screen says whose camera goes with it. Kept already, by a try that got that far, they aren't sent twice. */
    if (meFile && !meKept) meKept = (await window.uploadResumable(meFile, secs, sent(meFile, 0), await open1(meFile, title, "beside", {}))).source.id;
    const got = await window.uploadResumable(file, secs, sent(file, meFile ? meFile.size : 0), await open1(file, title, what === "camera" ? "camera" : "screen", meKept ? { me: meKept, late } : {}));
    file = null; location.href = "/sources/" + encodeURIComponent(got.source.id);
  } catch (e) { state = "done"; show(); say((e && e.message && !/fetch|part/i.test(e.message) ? e.message : "It couldn't be sent.") + " It's still here: press Keep it to try again.", true); }
};
go.addEventListener("click", () => { if (state === "rolling") stop(); else if (state === "count") { turn++; back("Nothing was recorded."); } else void start(); });
video.addEventListener("click", () => { if (state === "done") { if (video.paused) void video.play(); else video.pause(); } });
/* Watched back, they stay with the screen. */
for (const on of ["play", "pause", "seeked", "timeupdate"]) video.addEventListener(on, () => { if (!meSrc) return; const t = Math.max(0, video.currentTime - late / 1000); if (Math.abs(meVideo.currentTime - t) > 0.25) meVideo.currentTime = t; if (video.paused) meVideo.pause(); else void meVideo.play().catch(() => {}); });
q(".rp-keep").addEventListener("click", keep); q(".rp-again").addEventListener("click", () => back());
root.querySelectorAll("[data-what]").forEach((b) => b.addEventListener("click", () => { if (state !== "ready") return; what = b.dataset.what; say(""); show(); }));
addEventListener("beforeunload", (e) => { if (["rolling", "stopping", "done", "sending"].includes(state) && (file || bits.length)) { e.preventDefault(); e.returnValue = ""; } });
const buf = new Float32Array(1024);
setInterval(() => { let n = 0; if (ear) { ear.getFloatTimeDomainData(buf); for (const v of buf) n += v * v; n = Math.max(0, Math.min(1, (20 * Math.log10(Math.sqrt(n / 1024) + 1e-7) + 56) / 46)); } level.style.transform = "scaleX(" + n.toFixed(3) + ")"; }, 60);
if (!navigator.mediaDevices || !window.MediaRecorder) { go.disabled = true; say("This browser can't record. Use Chrome, Edge, Firefox or Safari."); }
show(); void mics();
</script>`;
