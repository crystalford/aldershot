/**
 * READ IT ALL IN ONE GO (decision 241): the whole script on the page to read
 * from, one button to record it or a file to bring in, and then what came of
 * it: the lines it found, the ones it didn't, and what you said that isn't
 * written. Not in the canvas.
 *
 * What is recorded here is on this page only until it is sent, so if sending
 * fails it can be tried again or saved as a file. No backticks in the script.
 */
import { PLAIN_MIC } from "../../film-record.ts";
import { STRAIGHT_MIMES, STRAIGHT_MOST_BYTES, type StraightDone } from "../../film-straight-store.ts";
import { esc } from "../shell.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";

export const STRAIGHT = {
  to: "Read it all in one go", back: "‹ Back to the video", title: "Read it all in one go",
  says: "Read the script from start to end, the way you would tell it. If you trip, stop, and say that line again: the last time you say it is the one used. Skip a line if you like. When you're done, each line is found in the recording and put where it goes.",
  rec: "Record here", stop: "I'm done", bring: "Bring in a recording", bringSays: "One you made on your phone is fine: a voice memo, or a video, which is only listened to.",
  again: "Throw it away and start again", send: "Use this recording", save: "Save it as a file",
  going: "Your recording is being listened to. You can leave this page, and it fills in by itself.",
  found: "Found", twice: "Where you read a line more than once, the last one is used and the others are kept.", missed: "Not found", missedSays: "Skipped, or too far from what is written. Record these by themselves, or read them again in another recording.",
  asides: "You also said", asidesSays: "These aren't in the script. Listen to them: if one is better than what is written, write it in where you want it.",
  watch: "Watch it with your voice", one: "Record this line", none: "There are no lines of yours to read in this video yet.", play: "Hear it", stopPlay: "Stop", before: "Before the first line", after: "After:",
} as const;
export const STRAIGHT_BIG = "That recording is over 95 MB. Save it as an MP3 or an M4A, which is much smaller and sounds the same, and bring that in.";
export const STRAIGHT_ODD = "That isn't a recording this can open. An M4A, an MP3, a WAV or a video is.";

export interface StraightPage { projectId: string; sections: Array<{ title: string; lines: string[] }>; going: { pct: number; says: string | null } | null; failed: string | null; done: StraightDone | null }

const say = `font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`, h2 = `margin:32px 0 0;font-size:20px;font-weight:600;letter-spacing:-0.015em`;
const press = `font-family:inherit;font-size:${SIZE.body};font-weight:600;padding:11px 17px;border-radius:${RADIUS.button};border:none;cursor:pointer;text-decoration:none;display:inline-block`;
const quiet = `${press};background:${C.pill};color:${C.ink}`, main = `${press};background:${C.ink};color:${C.canvas}`;

export function renderStraight(d: StraightPage): string {
  const P = `/p/${esc(d.projectId)}/film`, lines = d.sections.reduce((n, s) => n + s.lines.length, 0);
  const hear = (key: string): string => `<button type="button" data-hear="/media/${esc(key)}" aria-pressed="false" style="flex:none;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:7px 12px;border:none;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};cursor:pointer">${STRAIGHT.play}</button>`;
  const row = (text: string, right: string, under = ""): string => `<div style="display:flex;gap:14px;align-items:flex-start;padding:11px 0;border-bottom:1px solid ${C.hairline}"><div style="flex:1;min-width:0"><div data-content style="font-size:${SIZE.body};line-height:1.55">${esc(text)}</div>${under ? `<div data-content style="margin-top:3px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${esc(under)}</div>` : ""}</div>${right}</div>`;
  const got = d.done && !d.going ? d.done : null, twice = got ? got.lines.filter((l) => l.keys.length > 1).length : 0;
  const result = got ? `<section id="straight-done" style="max-width:820px">
      <div data-content style="margin-top:22px;font-size:17px;font-weight:600">${got.lines.length} of ${got.lines.length + got.missed.length} lines found${twice ? `, ${twice} of them read more than once` : ""}</div>
      <div style="margin-top:12px"><a href="${P}" style="${main}">${STRAIGHT.watch}</a></div>
      ${got.missed.length ? `<h2 style="${h2}">${STRAIGHT.missed}</h2><p style="margin:6px 0 0;${say}">${STRAIGHT.missedSays}</p>${got.missed.map((m) => row(m.text, `<a href="${P}/booth?line=${encodeURIComponent(`${m.ref.section}:${m.ref.i}`)}" style="flex:none;font-size:${SIZE.secondary};font-weight:600;padding:7px 12px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${STRAIGHT.one}</a>`)).join("")}` : ""}
      ${got.asides.length ? `<h2 style="${h2}">${STRAIGHT.asides}</h2><p style="margin:6px 0 0;${say}">${STRAIGHT.asidesSays}</p>${got.asides.map((a) => row(a.text, hear(a.key), a.after ? `${STRAIGHT.after} ${a.after}` : STRAIGHT.before)).join("")}` : ""}
      <h2 style="${h2}">${STRAIGHT.found}</h2>${twice ? `<p style="margin:6px 0 0;${say}">${STRAIGHT.twice}</p>` : ""}${got.lines.map((l) => row(l.text, hear(l.keys.at(-1)!), l.keys.length > 1 ? `Read ${l.keys.length} times` : "")).join("")}
    </section>` : "";
  return `<div id="straight" data-project="${esc(d.projectId)}">
    <style>
#straight .st-text p{margin:0 0 18px}
#straight .st-text h3{margin:34px 0 14px;font-size:${SIZE.secondary};font-weight:600;color:${C.ink45}}
#straight .st-text h3:first-child{margin-top:0}
#straight .st-bar{position:sticky;bottom:0;z-index:5;margin-top:22px;padding:14px 0 calc(14px + env(safe-area-inset-bottom));background:${C.canvas};border-top:1px solid ${C.hairline};display:flex;gap:10px 12px;align-items:center;flex-wrap:wrap}
#straight .st-dot{width:10px;height:10px;border-radius:50%;background:${ACCENT.red};flex:none}
#straight .st-level{width:90px;height:6px;border-radius:3px;background:${C.pill};overflow:hidden;flex:none}
#straight .st-level i{display:block;height:100%;width:0;background:${ACCENT.green}}
#straight [hidden]{display:none!important}
#straight input[type=file]{position:absolute;width:1px;height:1px;opacity:0}
#straight label:focus-within{outline:2px solid ${ACCENT.gold};outline-offset:2px}
    </style>
    <a href="${P}" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">${STRAIGHT.back}</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${STRAIGHT.title}</h1>
    ${!lines ? `<p style="margin:14px 0 0;${say}">${STRAIGHT.none}</p></div>` : `${d.going ? `<div role="status" style="margin-top:14px;max-width:640px;${say}">${STRAIGHT.going}<div data-content style="margin-top:8px;color:${C.ink}">${esc(d.going.says ?? "waiting to start")}</div><div style="margin-top:10px;height:6px;border-radius:3px;background:${C.pill};overflow:hidden"><div style="height:100%;width:${Math.max(3, Math.min(100, Math.round(d.going.pct)))}%;background:${C.ink}"></div></div></div></div>` : `
    ${d.failed ? `<div role="status" data-content style="margin-top:14px;max-width:640px;font-size:${SIZE.body};line-height:1.6;color:${ACCENT.red}">${esc(d.failed)}</div>` : ""}
    ${result}
    <p style="margin:${got ? "40px" : "10px"} 0 0;max-width:640px;${say}">${STRAIGHT.says}</p>
    <p style="margin:8px 0 0;max-width:640px;${say}">${STRAIGHT.bringSays}</p>
    <div class="st-text" style="margin-top:26px;max-width:760px;font-size:clamp(20px,2.2vw,26px);line-height:1.5;letter-spacing:-0.008em">${d.sections.filter((s) => s.lines.length).map((s) => `<h3 data-content>${esc(s.title)}</h3>${s.lines.map((l) => `<p data-content>${esc(l)}</p>`).join("")}`).join("")}</div>
    <div class="st-bar">
      <span data-at="ready" style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" data-do="rec" style="${main}">${STRAIGHT.rec}</button><label style="${quiet};position:relative">${STRAIGHT.bring}<input type="file" accept="audio/*,video/*,.m4a,.mp3,.wav,.aac,.ogg,.flac,.amr"></label></span>
      <span data-at="rolling" hidden style="display:flex;gap:12px;align-items:center"><i class="st-dot"></i><span class="st-time" data-content style="font-variant-numeric:tabular-nums;font-size:${SIZE.body};min-width:44px"></span><span class="st-level" aria-hidden="true"><i></i></span><button type="button" data-do="stop" style="${main}">${STRAIGHT.stop}</button></span>
      <span data-at="have" hidden style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" data-do="send" style="${main}">${STRAIGHT.send}</button><button type="button" data-do="again" style="${quiet}">${STRAIGHT.again}</button><a data-do="save" style="${quiet}">${STRAIGHT.save}</a></span>
      <span class="st-says" data-content role="status" style="font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}"></span>
    </div>
  </div>${SCRIPT}`}`}`;
}

const SCRIPT = `<script type="module">
const root = document.getElementById("straight"), q = (s) => root.querySelector(s), says = q(".st-says"), P = "/p/" + root.dataset.project + "/film/straight";
const KINDS = ${JSON.stringify(Object.keys(STRAIGHT_MIMES))}, ENDS = ${JSON.stringify([...new Set(Object.values(STRAIGHT_MIMES))])}, MOST = ${STRAIGHT_MOST_BYTES};
let state = "ready", stream = null, ac = null, recorder = null, bits = [], began = 0, clock = 0, awake = null, file = null, src = "";
const say = (t, bad) => { says.textContent = t; says.style.color = bad ? "${ACCENT.red}" : ""; };
const show = (s) => { state = s; root.querySelectorAll("[data-at]").forEach((x) => { x.hidden = x.dataset.at !== s; }); };
const clockOf = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const letGo = () => { cancelAnimationFrame(clock); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; if (ac) ac.close().catch(() => {}); ac = null; if (awake) awake.release().catch(() => {}); awake = null; };
const stayUp = async () => { try { if (state === "rolling" && document.visibilityState === "visible") awake = await navigator.wakeLock.request("screen"); } catch (e) {} };
document.addEventListener("visibilitychange", () => void stayUp());
/* Left with a recording that hasn't been sent, the browser asks first. */
addEventListener("beforeunload", (e) => { if (state === "rolling" || state === "have" || state === "sending") e.preventDefault(); });
const record = async () => {
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: ${JSON.stringify(PLAIN_MIC)} }); } catch (e) { say("Aldershot can't reach your microphone. Allow it for this page in the browser, and press it again.", true); return; }
  const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 160000 });
  bits = []; recorder.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
  recorder.onstop = have; recorder.start(1000); began = performance.now(); show("rolling"); say("");
  /* A call, or another app, takes the microphone: what was said up to then is kept. */
  stream.getTracks()[0].addEventListener("ended", () => { if (state === "rolling") stop("The microphone was taken by something else. What you read up to then is here."); });
  ac = new AudioContext(); const ear = ac.createAnalyser(), buf = new Float32Array(1024); ear.fftSize = 1024; ac.createMediaStreamSource(stream).connect(ear);
  const bar = q(".st-level i"), time = q(".st-time");
  const tick = () => { ear.getFloatTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x)); bar.style.width = Math.round(Math.min(1, m * 1.6) * 100) + "%"; time.textContent = clockOf((performance.now() - began) / 1000); clock = requestAnimationFrame(tick); };
  tick(); void stayUp();
};
const stop = (why) => { if (state !== "rolling") return; show("stopping"); recorder.stop(); if (why) say(why, true); };
const have = () => {
  letGo();
  const type = String(recorder.mimeType || "audio/webm").split(";")[0], when = new Date();
  file = new File(bits, "my reading " + when.toISOString().slice(0, 10) + "." + (type.includes("mp4") ? "m4a" : "webm"), { type }); bits = [];
  if (file.size < 2000) { file = null; show("ready"); say("That was too short to use.", true); return; }
  keep();
};
const keep = () => { if (src) URL.revokeObjectURL(src); src = URL.createObjectURL(file); const a = q("[data-do=save]"); a.href = src; a.download = file.name; show("have"); };
const send = () => {
  if (!file) return;
  show("sending"); say("Sending it. Stay on this page until it's there.");
  const x = new XMLHttpRequest();
  x.open("PUT", P + "?name=" + encodeURIComponent(file.name)); x.setRequestHeader("content-type", file.type || "application/octet-stream");
  x.upload.onprogress = (e) => { if (e.lengthComputable) say("Sending it: " + Math.round((e.loaded / e.total) * 100) + "%. Stay on this page until it's there."); };
  const bad = (t) => { keep(); say(t || "It didn't send. It is still here: press it again, or save it as a file.", true); };
  x.onerror = () => bad(); x.ontimeout = () => bad();
  x.onload = () => { let r = {}; try { r = JSON.parse(x.responseText); } catch (e) {} if (x.status >= 200 && x.status < 300 && r.go) { show("sent"); location.assign(r.go); } else bad(r.error); };
  x.send(file);
};
const choose = (f) => {
  if (!f) return;
  const kind = (f.type || "").split(";")[0].toLowerCase(), end = (f.name.split(".").pop() || "").toLowerCase();
  if (!KINDS.includes(kind) && !ENDS.includes(end)) { say("${STRAIGHT_ODD}", true); return; }
  if (f.size > MOST) { say("${STRAIGHT_BIG}", true); return; }
  file = f; send();
};
q("input[type=file]").addEventListener("change", (e) => { choose(e.target.files[0]); e.target.value = ""; });
if (!navigator.mediaDevices || !window.MediaRecorder) q("[data-do=rec]").hidden = true;
const player = new Audio(); let on = null;
const quietly = () => { if (on) { on.setAttribute("aria-pressed", "false"); on.textContent = "${STRAIGHT.play}"; } on = null; };
player.addEventListener("ended", quietly);
root.addEventListener("click", (e) => {
  const h = e.target.closest("[data-hear]"), b = e.target.closest("[data-do]");
  if (h) { const same = on === h; player.pause(); quietly(); if (!same) { on = h; h.setAttribute("aria-pressed", "true"); h.textContent = "${STRAIGHT.stopPlay}"; player.src = h.dataset.hear; player.play().catch(quietly); } return; }
  if (!b) return;
  if (b.dataset.do === "rec") void record();
  if (b.dataset.do === "stop") stop();
  if (b.dataset.do === "send") send();
  if (b.dataset.do === "again") { file = null; show("ready"); say(""); }
});
</script>`;
