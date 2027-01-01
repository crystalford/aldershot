/**
 * CHOOSING THE PART OF A PHOTO THAT FILLS THE FRAME, on the shot's page
 * (src/photo-frame.ts, decision 200): the whole photo behind a window the
 * film's shape, dragged and brought closer. The browser cuts the part out, so
 * what is saved is what was seen.
 */
import { wholeSrc, type FilmClip } from "../../film-clips.ts";
import { esc } from "../shell.ts";
import { C, SIZE } from "../tokens.ts";

export const FRAME_SAYS = "Drag the photo to choose the part that’s seen. The photo itself isn’t changed.", FRAME_NEAR = "Closer", FRAME_SAVE = "Use this part", FRAME_FIND = "Find the face", FRAME_LOOKING = "Looking for the face. This page will show it.";

export const PAGE_HEAD = "Words on this page", PAGE_SAYS = "If it’s a photo of a page, type some words that are on it, exactly as printed. The video goes in to them and lights them up as they’re said.", PAGE_FIND = "Find them", PAGE_OFF = "Take them off", PAGE_NONE = "Those words weren’t found on this page. Check them against it, a few words at a time.", PAGE_THERE = "Found. The video goes in to them.", PAGE_LOOKING = "Reading the page. This will show when it’s done.";
/** Words on a photo of a page: typed here, or said in the script. `there` is null until the page has been read. */
export function pageTool(projectId: string, at: string, clip: FilmClip, say: string | null, there: boolean | null, looking: boolean, quiet: string): string {
  const said = say === null ? PAGE_SAYS : there === null ? (looking ? PAGE_LOOKING : PAGE_SAYS) : there ? PAGE_THERE : PAGE_NONE;
  return `<form id="page-words" method="post" action="/p/${esc(projectId)}/film/shot/clip/page" style="margin:16px 0 0;max-width:560px"${say !== null && there === null && looking ? " data-looking" : ""}>
      <input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="clip" value="${esc(clip.id)}">
      <div style="font-size:${SIZE.secondary};font-weight:600">${PAGE_HEAD}</div>
      <div role="status" style="margin-top:4px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink70}">${said}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><input name="say" maxlength="240" value="${esc(say ?? "")}" aria-label="${PAGE_HEAD}" style="flex:1 1 240px;min-width:0;font-family:inherit;font-size:${SIZE.secondary};padding:8px 10px;border-radius:8px;background:${C.pill};color:${C.ink};border:none"><button type="submit" style="${quiet}">${PAGE_FIND}</button>${say !== null ? `<button type="submit" name="do" value="off" style="${quiet}">${PAGE_OFF}</button>` : ""}</div>
    </form>`;
}

export function frameTool(projectId: string, at: string, clip: FilmClip, looking: boolean, quiet: string): string {
  return `<div id="photo-frame" data-src="${esc(wholeSrc(clip))}" data-url="/api/films/${esc(projectId)}/frame?clip=${esc(clip.id)}"${clip.framed?.box ? ` data-box="${clip.framed.box.join(",")}"` : ""}${looking ? " data-looking" : ""} style="margin-top:10px;max-width:420px">
      <div class="pf-window" tabindex="0" role="img" aria-label="${FRAME_SAYS}" style="position:relative;overflow:hidden;width:100%;aspect-ratio:16/9;border-radius:8px;background:#000;cursor:grab;touch-action:none"><img alt="" draggable="false" src="${esc(wholeSrc(clip))}" style="position:absolute;max-width:none;user-select:none"></div>
      <label style="display:flex;gap:10px;align-items:center;margin-top:8px;font-size:${SIZE.meta};color:${C.ink70}">${FRAME_NEAR}<input id="pf-near" type="range" min="1" max="4" step="0.01" value="1" style="flex:1;min-width:0;accent-color:${C.ink}"></label>
      <div class="pf-says" role="status" style="margin-top:6px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${looking ? FRAME_LOOKING : FRAME_SAYS}</div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><button type="button" id="pf-save" style="${quiet}">${FRAME_SAVE}</button>
        <form method="post" action="/p/${esc(projectId)}/film/shot/clip/frame" style="margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="clip" value="${esc(clip.id)}"><button type="submit" style="${quiet}">${FRAME_FIND}</button></form></div>
    </div><script>(${FRAME_JS})();</script>`;
}

/** The page's own script, as text. No backticks inside. */
const FRAME_JS = String.raw`function photoFrame() {
    const root = document.getElementById("photo-frame"), win = root.querySelector(".pf-window"), img = win.querySelector("img"), near = document.getElementById("pf-near"), save = document.getElementById("pf-save"), says = root.querySelector(".pf-says"), R = 16 / 9;
    /* Nothing to keep until it is moved. */
    save.disabled = true; save.style.opacity = ".4";
    let W = 0, H = 0, x = 0, y = 0, touched = false;
    /* The part shown at the widest there is, and as close as it is brought: how wide and how tall, in parts of the photo. */
    const wide = () => (W / H < R ? [1, W / R / H] : [(H * R) / W, 1]);
    const size = () => { const z = Number(near.value); return wide().map((n) => n / z); };
    const draw = () => {
        const [w, h] = size();
        x = Math.max(0, Math.min(1 - w, x)); y = Math.max(0, Math.min(1 - h, y));
        img.style.width = 100 / w + "%"; img.style.height = 100 / h + "%"; img.style.left = (-x / w) * 100 + "%"; img.style.top = (-y / h) * 100 + "%";
    };
    const moved = () => { touched = true; save.disabled = false; save.style.opacity = "1"; draw(); };
    const ready = () => {
        W = img.naturalWidth; H = img.naturalHeight;
        if (!W || !H) return;
        const b = (root.dataset.box || "").split(",").map(Number);
        if (b.length === 4) { near.value = String(Math.max(1, wide()[0] / (b[2] - b[0]))); x = b[0]; y = b[1]; }
        else { const [w, h] = size(); x = (1 - w) / 2; y = (1 - h) / 2; }
        draw();
    };
    if (img.complete) ready(); else img.onload = ready;
    let from = null;
    win.onpointerdown = (e) => { from = [e.clientX, e.clientY, x, y]; win.setPointerCapture(e.pointerId); win.style.cursor = "grabbing"; };
    win.onpointermove = (e) => { if (!from || !W) return; const r = win.getBoundingClientRect(), [w, h] = size(); x = from[2] - ((e.clientX - from[0]) / r.width) * w; y = from[3] - ((e.clientY - from[1]) / r.height) * h; moved(); };
    win.onpointerup = win.onpointercancel = () => { from = null; win.style.cursor = "grab"; };
    win.onkeydown = (e) => { const by = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!by || !W) return; e.preventDefault(); x += by[0] * 0.02; y += by[1] * 0.02; moved(); };
    let had = size;
    near.onpointerdown = near.onfocus = () => { had = W ? size() : null; };
    near.oninput = () => { if (!W) return; const [w, h] = size(); if (Array.isArray(had)) { x += (had[0] - w) / 2; y += (had[1] - h) / 2; } had = [w, h]; moved(); };
    save.onclick = async () => {
        const [w, h] = size(), c = document.createElement("canvas");
        c.width = Math.max(2, Math.min(1920, Math.round(w * W))); c.height = Math.max(2, Math.round(c.width / R));
        c.getContext("2d").drawImage(img, x * W, y * H, w * W, h * H, 0, 0, c.width, c.height);
        save.disabled = true; says.textContent = "Saving…";
        try {
            const blob = await new Promise((done) => c.toBlob(done, "image/jpeg", 0.92));
            const r = await fetch(root.dataset.url + "&box=" + [x, y, x + w, y + h].map((n) => n.toFixed(4)).join(","), { method: "POST", headers: { "content-type": "image/jpeg" }, body: blob });
            if (r.ok) { location.hash = "clip"; location.reload(); return; }
            says.textContent = (await r.json()).error;
        } catch (e) { says.textContent = "That wasn’t saved. Try again in a minute."; }
        save.disabled = false;
    };
    if ("looking" in root.dataset || document.querySelector("#page-words[data-looking]")) setTimeout(() => { if (!touched) location.reload(); }, 4000);
}`;
