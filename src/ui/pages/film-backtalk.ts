/**
 * TALK BACK TO IT (src/film-backtalk.ts, decision 266): the clip, one button
 * that stops it and listens, and lets it go on when it is pressed again. What
 * was said is listed with where, and can be taken out before it is sent.
 */
import { PLAIN_MIC } from "../../film-record.ts";
import type { BackDone } from "../../film-backtalk.ts";
import type { Box } from "../../film-plan.ts";
import { esc } from "../shell.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";

export const BACK = {
  head: "Talk back to it", to: "Talk back to it", says: "Play the clip. When you’ve got something to say, press the button or the space bar: it stops, and you’re being recorded. Press it again and the clip goes on. Each thing you say becomes a line of yours, right there in the clip.",
  start: "Play it", talk: "Say something", on: "Done, go on", finish: "Put it in the video", again: "Start over", none: "You haven’t said anything yet.", ended: "That’s the end of the clip. You can still say something.", sending: "Sending it. Stay on this page until it’s there.",
  nomic: "Aldershot can’t reach your microphone. Allow it for this page in the browser, and press it again.", bad: "It didn’t send. It’s still here: press it again.", going: "Listening to what you said and putting it in. This takes about a minute, and you can leave the page.", done: "It’s in the video.", see: "See it in the video",
  words: "These are the words that were heard. Change any of them in the video, like any line.", silent: "Nothing could be heard at some of your stops, so those were left out.", drop: "Take it out", back: "Back to the shot", unfound: "The words of this clip haven’t been found yet, so what you say goes after it and not inside it.", undo: "Everything this does is one change, and it can be undone on the video’s page.",
} as const;
export interface BackPage { projectId: string; at: string; clip: { src: string; from: number; to: number; box: Box | null }; quote: string; found: boolean; going: boolean; failed: string | null; done: BackDone | null }

export function renderBack(d: BackPage): string {
  const P = `/p/${esc(d.projectId)}`, shot = `${P}/film/shot?at=${encodeURIComponent(d.at)}`, say = `font-size:${SIZE.body};line-height:1.6;color:${C.ink70}`, btn = `font:inherit;font-size:${SIZE.body};font-weight:600;padding:13px 22px;border:none;border-radius:${RADIUS.button};cursor:pointer`;
  const b = d.clip.box, w = b ? b[2] - b[0] : 1, h = b ? b[3] - b[1] : 1, at = b ? `position:absolute;width:${(100 / w).toFixed(2)}%;height:${(100 / h).toFixed(2)}%;left:${((-b[0] / w) * 100).toFixed(2)}%;top:${((-b[1] / h) * 100).toFixed(2)}%;object-fit:fill` : "width:100%;height:100%;object-fit:contain";
  const top = `<a href="${shot}" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>${BACK.back}</span></a><h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${BACK.head}</h1>`;
  if (d.going) return `<div>${top}<p role="status" style="margin:14px 0 0;max-width:640px;${say}">${BACK.going}</p></div>`;
  const did = d.done ? `<section role="status" style="margin-top:18px;max-width:760px;padding:16px;border-radius:${RADIUS.card};background:${C.surface}"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><b style="flex:1 1 200px;font-size:15px">${BACK.done}</b><a href="${P}/film?lens=todo&amp;play=${Math.max(0, d.done.play - 3).toFixed(1)}#now" style="${btn};padding:9px 15px;background:${C.ink};color:${C.canvas};text-decoration:none">${BACK.see}</a></div><ul style="margin:12px 0 0;padding:0;list-style:none;display:grid;gap:8px;font-size:${SIZE.body};line-height:1.55">${d.done.lines.map((l) => `<li data-content>${esc(l)}</li>`).join("")}</ul><p style="margin:12px 0 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${BACK.words}${d.done.silent ? ` ${BACK.silent}` : ""}</p></section>` : "";
  return `<div id="back" data-from="${d.clip.from.toFixed(3)}" data-to="${d.clip.to.toFixed(3)}" data-post="${P}/film/back?at=${encodeURIComponent(d.at)}">${top}${did}${d.failed ? `<p role="alert" data-content style="margin:14px 0 0;max-width:640px;font-size:${SIZE.body};line-height:1.6">${esc(d.failed)}</p>` : ""}
    <p style="margin:12px 0 0;max-width:640px;${say}">${BACK.says}${d.found ? "" : ` ${BACK.unfound}`}</p>
    <div class="bk"><div style="min-width:0"><div class="bk-v"><video src="${esc(d.clip.src)}#t=${d.clip.from.toFixed(2)}" playsinline preload="auto" style="${at}"></video><span class="bk-live" hidden><i></i><span data-content></span></span></div>
      <div style="height:4px;margin-top:8px;border-radius:2px;background:${C.pill};overflow:hidden"><div class="bk-bar" style="height:100%;width:0;background:${C.ink}"></div></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button type="button" data-main style="${btn};min-width:180px;background:${C.ink};color:${C.canvas}">${BACK.start}</button><button type="button" data-finish hidden style="${btn};background:${C.active};color:${C.ink}">${BACK.finish}</button><button type="button" data-again hidden style="${btn};background:none;color:${C.ink70}">${BACK.again}</button></div>
      <p class="bk-says" role="status" data-content style="margin:12px 0 0;min-height:22px;${say}"></p></div>
      <div style="min-width:0"><p data-content style="margin:0;font-size:16px;line-height:1.6;color:${C.ink70};overflow-wrap:anywhere">“${esc(d.quote)}”</p><ol class="bk-list"></ol><p style="margin:18px 0 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink45}">${BACK.undo}</p></div></div>
  </div>
  <style>.bk{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:32px;margin-top:22px;align-items:start}@media (width<860px){.bk{grid-template-columns:minmax(0,1fr);gap:22px}}
  .bk-v{position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:${RADIUS.card};background:#000}.bk-v video{display:block;transition:opacity .2s}.bk-on .bk-v video{opacity:.35}.bk-live{position:absolute;left:14px;top:14px;display:flex;gap:9px;align-items:center;font-size:15px;font-weight:600;font-variant-numeric:tabular-nums}.bk-live[hidden]{display:none}.bk-live i{width:11px;height:11px;border-radius:50%;background:${ACCENT.red}}
  .bk-list{margin:18px 0 0;padding:0;list-style:none;display:grid;gap:6px;font-size:${SIZE.body}}.bk-list li{display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:9px;background:${C.surface}}.bk-list li span{flex:1}.bk-list button{padding:0;border:none;background:none;color:${C.ink70};font:inherit;font-size:${SIZE.secondary};text-decoration:underline;text-underline-offset:3px;cursor:pointer}</style>
  <script type="module">
  const root = document.getElementById("back"), q = (s) => root.querySelector(s), v = q("video"), main = q("[data-main]"), fin = q("[data-finish]"), again = q("[data-again]"), says = q(".bk-says"), live = q(".bk-live"), list = q(".bk-list"), FROM = Number(root.dataset.from), TO = Number(root.dataset.to);
  let state = "ready", stream = null, rec = null, bits = [], said = [], ran = 0, began = 0, at = 0, clock = 0;
  const say = (t) => { says.textContent = t; }, secs = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const show = (s) => { state = s; root.classList.toggle("bk-on", s === "talking"); live.hidden = s !== "talking"; main.textContent = s === "ready" ? ${JSON.stringify(BACK.start)} : s === "talking" ? ${JSON.stringify(BACK.on)} : ${JSON.stringify(BACK.talk)}; fin.hidden = !said.length || s === "talking"; again.hidden = s === "ready"; main.hidden = fin.disabled = s === "sending"; if (s === "sending") again.hidden = true; };
  const rows = () => { list.replaceChildren(...said.map((r, k) => { const li = document.createElement("li"), t = document.createElement("span"), b = document.createElement("button"); t.textContent = "At " + secs(r.at - FROM) + ", for " + Math.max(1, Math.round(r.to - r.from)) + (Math.round(r.to - r.from) > 1 ? " seconds" : " second"); b.type = "button"; b.textContent = ${JSON.stringify(BACK.drop)}; b.onclick = () => { said.splice(k, 1); rows(); show(state); }; li.append(t, b); return li; })); };
  const tick = () => { q(".bk-bar").style.width = Math.max(0, Math.min(100, ((v.currentTime - FROM) / Math.max(0.1, TO - FROM)) * 100)) + "%"; if (state === "talking") live.querySelector("span").textContent = secs((performance.now() - began) / 1000); if (state === "playing" && v.currentTime >= TO) { v.pause(); say(${JSON.stringify(BACK.ended)}); } clock = requestAnimationFrame(tick); };
  const mic = async () => {
    if (rec) return true;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: ${JSON.stringify(PLAIN_MIC)} }); } catch (e) { say(${JSON.stringify(BACK.nomic)}); return false; }
    const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
    rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 160000 }); bits = []; rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
    /* One recording for all of it, stopped while the clip plays. How far into it each thing is, is how long it has run. */
    rec.start(); rec.pause(); ran = 0; return true;
  };
  const play = () => { show("playing"); say(""); v.play().catch(() => {}); };
  const talk = () => { v.pause(); at = Math.min(TO, v.currentTime); rec.resume(); began = performance.now(); show("talking"); say(""); };
  const stopTalk = () => { const long = (performance.now() - began) / 1000; rec.pause(); if (long >= 0.5) said.push({ at, from: ran, to: ran + long }); ran += long; said.sort((a, b) => a.from - b.from); rows(); };
  const press = async () => {
    if (state === "ready") { if (await mic()) { v.currentTime = FROM; play(); } }
    else if (state === "playing") talk();
    else if (state === "talking") { stopTalk(); if (v.currentTime < TO - 0.1) { v.currentTime = Math.max(FROM, v.currentTime - 0.3); play(); } else { show("playing"); say(${JSON.stringify(BACK.ended)}); } }
  };
  main.addEventListener("click", () => void press());
  addEventListener("keydown", (e) => { if (e.code !== "Space" || e.repeat || /^(?:INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName) && e.target !== main) return; if (e.target === main) return; e.preventDefault(); void press(); });
  again.addEventListener("click", () => { if (rec) { rec.onstop = null; if (rec.state !== "inactive") rec.stop(); } if (stream) stream.getTracks().forEach((t) => t.stop()); rec = stream = null; said = []; v.pause(); v.currentTime = FROM; rows(); say(""); show("ready"); });
  addEventListener("beforeunload", (e) => { if (said.length && state !== "sent") e.preventDefault(); });
  let blob = null;
  const send = async () => {
    show("sending"); say(${JSON.stringify(BACK.sending)}); v.pause();
    if (!blob) blob = await new Promise((ok) => { rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); ok(new Blob(bits, { type: String(rec.mimeType || "audio/webm").split(";")[0] })); }; rec.stop(); });
    try { const r = await fetch(root.dataset.post, { method: "PUT", headers: { "content-type": blob.type, "x-said": JSON.stringify(said.map((x) => ({ at: +x.at.toFixed(3), from: +x.from.toFixed(3), to: +x.to.toFixed(3) }))) }, body: blob }), j = await r.json().catch(() => ({})); if (r.ok && j.go) { state = "sent"; location.assign(j.go); return; } say(j.error || ${JSON.stringify(BACK.bad)}); } catch (e) { say(${JSON.stringify(BACK.bad)}); }
    main.hidden = true; fin.hidden = false; fin.disabled = false; again.hidden = false; state = "have";
  };
  fin.addEventListener("click", () => void send());
  rows(); show("ready"); tick();
  </script>`;
}
