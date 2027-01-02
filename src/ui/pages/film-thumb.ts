/**
 * THE THUMBNAIL AND THE TITLE (src/film-thumb.ts, decision 265): the picture as
 * big as it is made, and as small as it is seen; frames of the video to choose
 * from; a few words on it; and the title beside it, counted. The picture is
 * put together on this page, out of files that are his, and saved from it.
 */
import { type Frame, titleNotes } from "../../film-thumb.ts";
import { clock } from "../../footage-parts.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const THUMB = {
  head: "Thumbnail and title", back: "Back to the export", says: "Every picture here is a real frame of this video. Drag it to move it.", none: "There’s no clip or photo in this video yet to take a frame from.",
  words: "Words on it", side: "Where", left: "Left", right: "Right", bottom: "Bottom", size: "Size of the words", plate: "On a white block", zoom: "Closer", dark: "Darker", two: "Two pictures side by side", second: "The next one you press goes on the right.", save: "Save the picture", small: "On a phone",
  title: "Title", lines: "Lines of yours that could be one", look: "Look for faces and hands worth using", looking: "Your footage is being looked at. Come back in a few minutes for the best of it.", frames: "Frames",
} as const;
export interface ThumbPage { projectId: string; title: string; frames: Frame[]; titles: string[]; /** His footage hasn't all been looked at. */ unseen: boolean; going: boolean }
const press = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;cursor:pointer`;
const box = `width:100%;box-sizing:border-box;padding:10px 12px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};font:inherit;font-size:16px`;

export function renderThumb(d: ThumbPage): string {
  const P = `/p/${esc(d.projectId)}`, lab = `display:grid;gap:6px;font-size:${SIZE.secondary};color:${C.ink70}`;
  if (!d.frames.length) return `<div><a href="${P}/film/export" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>${THUMB.back}</span></a><h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${THUMB.head}</h1><p style="margin:14px 0 0;font-size:${SIZE.body};color:${C.ink70}">${THUMB.none}</p></div>`;
  const slide = (id: string, name: string, min: number, max: number, at: number, step = 1): string => `<label style="${lab}">${name}<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${at}" style="width:100%;accent-color:${C.ink}"></label>`;
  return `<div id="thumb"><a href="${P}/film/export" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ <span>${THUMB.back}</span></a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${THUMB.head}</h1><p style="margin:8px 0 0;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${THUMB.says}</p>
    <div class="th">
      <div style="min-width:0"><canvas id="th-big" width="1280" height="720" aria-label="The thumbnail" style="display:block;width:100%;border-radius:${RADIUS.card};background:#000;touch-action:none;cursor:grab"></canvas>
        <div class="th-small"><span style="font-size:${SIZE.meta};color:${C.ink45}">${THUMB.small}</span><div style="display:flex;gap:12px;margin-top:8px"><canvas id="th-little" width="336" height="189" aria-hidden="true" style="flex:none;width:168px;height:94.5px;border-radius:8px;background:#000"></canvas><p id="th-seen" data-content style="margin:0;max-width:210px;font-size:14px;line-height:1.35;font-weight:500;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere">${esc(d.title)}</p></div></div>
        <label style="${lab};margin-top:22px">${THUMB.title}<input id="th-title" maxlength="140" autocomplete="off" data-content value="${esc(d.title)}" style="${box}"></label><p id="th-notes" role="status" data-content style="margin:8px 0 0;font-size:${SIZE.body};line-height:1.5;color:${C.ink70};white-space:pre-line">${esc(titleNotes(d.title, "").join("\n"))}</p>
        ${d.titles.length ? `<p style="margin:16px 0 0;font-size:${SIZE.secondary};color:${C.ink45}">${THUMB.lines}</p><div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px">${d.titles.map((t) => `<button type="button" data-title data-content style="padding:8px 12px;border:none;border-radius:${RADIUS.button};background:${C.surface};color:${C.ink};font:inherit;font-size:${SIZE.body};line-height:1.4;text-align:left;cursor:pointer">${esc(t)}</button>`).join("")}</div>` : ""}</div>
      <div style="display:grid;gap:16px;align-content:start;min-width:0"><label style="${lab}">${THUMB.words}<input id="th-words" maxlength="60" autocomplete="off" style="${box}"></label>
        <div style="display:grid;gap:6px;font-size:${SIZE.secondary};color:${C.ink70}"><span>${THUMB.side}</span><div role="group" aria-label="${THUMB.side}" style="display:flex;gap:6px">${(["left", "right", "bottom"] as const).map((k, i) => `<button type="button" data-side="${k}" aria-pressed="${!i}" style="${press};background:${C.pill};color:${C.ink}">${THUMB[k]}</button>`).join("")}</div></div>
        ${slide("th-size", THUMB.size, 60, 220, 130)}<label style="display:flex;gap:10px;align-items:center;font-size:${SIZE.body}"><input type="checkbox" id="th-plate" style="width:17px;height:17px;margin:0;accent-color:${C.ink}">${THUMB.plate}</label>
        ${slide("th-zoom", THUMB.zoom, 100, 300, 100)}${slide("th-dark", THUMB.dark, 0, 70, 0)}
        <div><label style="display:flex;gap:10px;align-items:center;font-size:${SIZE.body}"><input type="checkbox" id="th-two" style="width:17px;height:17px;margin:0;accent-color:${C.ink}">${THUMB.two}</label><p id="th-next" hidden style="margin:6px 0 0;font-size:${SIZE.secondary};color:${C.ink70}">${THUMB.second}</p></div>
        <button type="button" id="th-save" style="${press};justify-self:start;padding:12px 20px;font-size:${SIZE.body};background:${C.ink};color:${C.canvas}">${THUMB.save}</button></div>
    </div>
    <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:34px"><h2 style="margin:0;font-size:20px;font-weight:600;letter-spacing:-0.015em">${THUMB.frames}</h2>${d.going ? `<span role="status" style="font-size:${SIZE.secondary};color:${C.ink70}">${THUMB.looking}</span>` : d.unseen ? `<form method="post" action="${P}/film/thumbnail"><button name="do" value="look" style="${press};background:${C.pill};color:${C.ink}">${THUMB.look}</button></form>` : ""}</div>
    <div class="th-frames">${d.frames.map((f, i) => `<button type="button" data-frame="${i}" data-src="${esc(f.src)}"${f.at === null ? "" : ` data-at="${f.at.toFixed(2)}"`}${f.box ? ` data-box="${f.box.join(",")}"` : ""} aria-pressed="${!i}"><span class="th-p">${f.at === null ? `<img src="${esc(f.src)}" alt="" loading="lazy">` : `<video muted playsinline preload="none" data-still="${esc(f.src)}#t=${f.at.toFixed(2)}"></video>`}</span><span data-content>${esc(f.why)}</span>${f.at === null ? "" : `<span data-content style="color:${C.ink45}">${clock(f.at)}</span>`}</button>`).join("")}</div>
  </div>
  <style>.th{display:grid;grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);gap:32px;margin-top:20px;align-items:start}@media (width<900px){.th{grid-template-columns:minmax(0,1fr)}}.th-small{margin-top:18px}
  .th-frames{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(170px,45%),1fr));gap:16px 12px;margin-top:14px}.th-frames button{min-width:0;padding:0;border:none;background:none;color:${C.ink};font:inherit;font-size:${SIZE.secondary};text-align:left;cursor:pointer}.th-frames button>span+span{margin-right:8px}.th-p{display:block;aspect-ratio:16/9;margin-bottom:6px;border-radius:8px;overflow:hidden;background:#000}.th-p video,.th-p img{display:block;width:100%;height:100%;object-fit:cover}.th-frames button[aria-pressed=true] .th-p{box-shadow:0 0 0 2px ${C.canvas},0 0 0 4px ${C.ink}}
  #thumb [data-side][aria-pressed=true]{background:${C.ink}!important;color:${C.canvas}!important}</style>
  <script type="module">
  const $ = (id) => document.getElementById(id), big = $("th-big"), g = big.getContext("2d"), little = $("th-little").getContext("2d"), W = 1280, H = 720, KEY = "thumb-" + ${JSON.stringify(d.projectId)};
  const see = new IntersectionObserver((all) => { for (const x of all) if (x.isIntersecting) { const v = x.target; see.unobserve(v); v.preload = "metadata"; v.src = v.dataset.still; } }, { rootMargin: "300px" });
  for (const v of document.querySelectorAll(".th-p video")) see.observe(v);
  const frames = [...document.querySelectorAll("[data-frame]")], got = new Map();
  /* What is on it: one picture or two, each with where it has been dragged to. */
  const s = { on: [{ k: 0, x: 0, y: 0 }, { k: Math.min(1, frames.length - 1), x: 0, y: 0 }], two: false, side: "left", next: 0 };
  /* A frame as a picture of its own, so a slide is drawn as fast as it is moved. */
  const picture = (k) => { if (!got.has(k)) got.set(k, new Promise((ok) => {
    const b = frames[k], box = b.dataset.box ? b.dataset.box.split(",").map(Number) : [0, 0, 1, 1];
    const keep = (el, w, h) => { const c = document.createElement("canvas"), l = box[0] * w, t = box[1] * h, cw = (box[2] - box[0]) * w, ch = (box[3] - box[1]) * h; c.width = Math.max(1, Math.round(cw)); c.height = Math.max(1, Math.round(ch)); c.getContext("2d").drawImage(el, l, t, cw, ch, 0, 0, c.width, c.height); ok(c); };
    if (b.dataset.at === undefined) { const i = new Image(); i.onload = () => keep(i, i.naturalWidth, i.naturalHeight); i.onerror = () => ok(null); i.src = b.dataset.src; return; }
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.onerror = () => ok(null);
    v.onloadeddata = () => { v.currentTime = Math.min(Number(b.dataset.at), Math.max(0, (v.duration || 1e9) - 0.1)); }; v.onseeked = () => keep(v, v.videoWidth, v.videoHeight); v.src = b.dataset.src;
  })); return got.get(k); };
  let turn = 0;
  async function draw() {
    const me = ++turn, parts = s.two ? 2 : 1, pics = await Promise.all(s.on.slice(0, parts).map((o) => picture(o.k)));
    if (me !== turn) return;
    g.fillStyle = "#000"; g.fillRect(0, 0, W, H);
    pics.forEach((p, i) => {
      if (!p) return;
      const o = s.on[i], w = W / parts, x0 = i * w, z = Math.max(w / p.width, H / p.height) * (Number($("th-zoom").value) / 100), pw = p.width * z, ph = p.height * z, mx = (pw - w) / 2, my = (ph - H) / 2;
      o.x = Math.max(-mx, Math.min(mx, o.x)); o.y = Math.max(-my, Math.min(my, o.y));
      g.save(); g.beginPath(); g.rect(x0, 0, w, H); g.clip(); g.imageSmoothingQuality = "high"; g.drawImage(p, x0 + (w - pw) / 2 + o.x, (H - ph) / 2 + o.y, pw, ph); g.restore();
    });
    if (s.two) { g.fillStyle = "#000"; g.fillRect(W / 2 - 5, 0, 10, H); }
    const dark = Number($("th-dark").value) / 100; if (dark) { g.fillStyle = "rgba(0,0,0," + dark + ")"; g.fillRect(0, 0, W, H); }
    words();
    little.imageSmoothingQuality = "high"; little.drawImage(big, 0, 0, 336, 189);
  }
  function words() {
    const t = $("th-words").value.trim(); if (!t) return;
    const plate = $("th-plate").checked, wide = s.side === "bottom" ? W - 120 : W * 0.56; let px = Number($("th-size").value), lines = [];
    /* As big as was asked, and smaller only until it fits. */
    for (; px > 30; px -= 4) {
      g.font = "800 " + px + "px 'Instrument Sans', system-ui, sans-serif"; lines = [""];
      for (const w of t.split(/\\s+/)) { const more = (lines.at(-1) + " " + w).trim(); if (g.measureText(more).width > wide && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = more; }
      if (lines.every((l) => g.measureText(l).width <= wide) && lines.length * px * 1.06 <= (s.side === "bottom" ? H * 0.5 : H - 90)) break;
    }
    const lh = px * (plate ? 1.2 : 1.04), all = lines.length * lh, y0 = s.side === "bottom" ? H - 50 - all : (H - all) / 2;
    g.textBaseline = "middle"; g.textAlign = s.side === "right" ? "right" : s.side === "bottom" ? "center" : "left";
    const x = s.side === "right" ? W - 64 : s.side === "bottom" ? W / 2 : 64;
    /* The bottom right corner is under the site's own clock. */
    lines.forEach((l, i) => {
      const y = y0 + lh * (i + 0.5), w = g.measureText(l).width;
      if (plate) { const pad = px * 0.2, l0 = s.side === "right" ? x - w - pad : s.side === "bottom" ? x - w / 2 - pad : x - pad; g.fillStyle = "#fff"; g.fillRect(l0, y - lh / 2, w + pad * 2, lh + 1); g.fillStyle = "#000"; g.fillText(l, x, y + px * 0.04); }
      else { g.save(); g.shadowColor = "rgba(0,0,0,.75)"; g.shadowBlur = px * 0.22; g.shadowOffsetY = px * 0.03; g.fillStyle = "#fff"; g.fillText(l, x, y); g.shadowBlur = px * 0.06; g.fillText(l, x, y); g.restore(); }
    });
  }
  const ids = ["th-words", "th-size", "th-zoom", "th-dark", "th-title"], ticks = ["th-plate", "th-two"];
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ v: Object.fromEntries(ids.map((i) => [i, $(i).value])), t: ticks.filter((i) => $(i).checked), side: s.side, on: s.on.map((o) => ({ ...o, src: frames[o.k].dataset.src, at: frames[o.k].dataset.at })) })); } catch (e) {} };
  const __name = (f) => f, titleNotes = ${titleNotes.toString()};
  const tell = () => { $("th-seen").textContent = $("th-title").value; $("th-notes").textContent = titleNotes($("th-title").value, $("th-words").value).join("\\n"); };
  const marks = () => { frames.forEach((b, k) => b.setAttribute("aria-pressed", s.on[0].k === k || (s.two && s.on[1].k === k))); for (const b of document.querySelectorAll("[data-side]")) b.setAttribute("aria-pressed", b.dataset.side === s.side); $("th-next").hidden = !s.two; };
  const all = () => { marks(); tell(); draw(); keep(); };
  try { const was = JSON.parse(localStorage.getItem(KEY) || "null"); if (was) { for (const i of ids) if (was.v[i] !== undefined) $(i).value = was.v[i]; for (const i of ticks) $(i).checked = was.t.includes(i); s.two = $("th-two").checked; s.side = was.side; was.on.forEach((o, i) => { const k = frames.findIndex((b) => b.dataset.src === o.src && b.dataset.at === o.at); if (k >= 0) s.on[i] = { k, x: o.x, y: o.y }; }); } } catch (e) {}
  for (const i of ids) $(i).addEventListener("input", all);
  $("th-plate").addEventListener("change", all);
  $("th-two").addEventListener("change", () => { s.two = $("th-two").checked; s.next = s.two ? 1 : 0; all(); });
  for (const b of document.querySelectorAll("[data-side]")) b.addEventListener("click", () => { s.side = b.dataset.side; all(); });
  for (const b of document.querySelectorAll("[data-title]")) b.addEventListener("click", () => { $("th-title").value = b.textContent; all(); });
  frames.forEach((b, k) => b.addEventListener("click", () => { s.on[s.two ? s.next : 0] = { k, x: 0, y: 0 }; if (s.two) s.next = 1 - s.next; all(); big.scrollIntoView({ block: "nearest", behavior: "smooth" }); }));
  let drag = null;
  big.addEventListener("pointerdown", (e) => { const r = big.getBoundingClientRect(), o = s.on[s.two && e.clientX > r.left + r.width / 2 ? 1 : 0]; drag = { o, x: e.clientX, y: e.clientY, ox: o.x, oy: o.y, k: W / r.width }; big.setPointerCapture(e.pointerId); });
  big.addEventListener("pointermove", (e) => { if (!drag) return; drag.o.x = drag.ox + (e.clientX - drag.x) * drag.k; drag.o.y = drag.oy + (e.clientY - drag.y) * drag.k; draw(); });
  for (const n of ["pointerup", "pointercancel"]) big.addEventListener(n, () => { if (drag) { drag = null; keep(); } });
  $("th-save").addEventListener("click", async () => { await draw(); big.toBlob((b) => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = ((($("th-title").value || "thumbnail").replace(/[^\\p{L}\\p{N} _.-]+/gu, "").trim().slice(0, 60)) || "thumbnail") + ".jpg"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }, "image/jpeg", 0.92); });
  /* The words are set in the page's own font, which may still be on its way. */
  all(); if (document.fonts) document.fonts.load("800 130px 'Instrument Sans'").then(draw, () => {});
  </script>`;
}
