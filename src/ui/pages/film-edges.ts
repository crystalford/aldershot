/**
 * TAKING HOLD OF AN EDGE ON THE TIMELINE (src/film-edge.ts, decision 147).
 * The shot that is on has its edges to pull: the start, the end, the joins
 * between the clips under its line, and the clip itself, to slide it. What
 * can't be pulled has no handle; where a handle stops, what stops it is said.
 *
 * While it is pulled, the player shows the frame the edge is on and the rest
 * of the strip moves with it. Let go, and the film is made again from its
 * script and drawn where it stands. Undo is beside the strip, and the keys
 * for it are the ones they always are.
 *
 * Not in the prototype: its timeline is only looked at.
 */
import type { Grip } from "../../film-edge.ts";
import { CARD_MOST_S, PX_PER_S } from "../../film-edge.ts";
import { C } from "../tokens.ts";

export const EDGES_HINT = "Press a shot, then pull its edges.", EDGES_UNDO = "Undo", EDGES_CLOSER = "See the strip closer", EDGES_WIDER = "See more of the strip";
/** The nearest the strip is seen: this wide to a second, where a word is about an inch. */
export const NEAREST = 200;
/** And from this near, a line's words can be read where they are said. */
export const WORDS_AT = 80;

/** Over the strip: what an edge just did, Undo, and how near it is seen. */
export function edgeBar(): string {
  const b = `min-height:32px;border:none;border-radius:8px;background:${C.pill};color:${C.ink};font-family:inherit;font-size:13px;font-weight:600;cursor:pointer`;
  return `<div class="tl-bar"><span id="tl-says" role="status">${EDGES_HINT}</span><button type="button" id="tl-undo" hidden style="${b};padding:0 13px">${EDGES_UNDO}</button><span class="tl-zoom"><button type="button" data-tl-zoom="-1" aria-label="${EDGES_WIDER}" title="${EDGES_WIDER}" style="${b};width:34px;padding:0">−</button><button type="button" data-tl-zoom="1" aria-label="${EDGES_CLOSER}" title="${EDGES_CLOSER}" style="${b};width:34px;padding:0">+</button></span></div>`;
}
/** What the page's code reads, beside the strip it is of, so both are drawn again together. */
export const edgeData = (grips: Grip[]): string => `<script type="application/json" id="tl-grips">${JSON.stringify(grips).replace(/</g, "\\u003c")}</script>`;

export function edgeScript(projectId: string): string {
  return `<script type="module">
{
  const id = ${JSON.stringify(projectId)}, LEAST = ${PX_PER_S}, NEAREST = ${NEAREST}, WORDS_AT = ${WORDS_AT}, CARD_MOST = ${CARD_MOST_S}, HINT = ${JSON.stringify(EDGES_HINT)}, KEY = "aldershot:tl-zoom:" + id;
  const q = (s) => document.querySelector(s), lane = () => q(".tl-in[data-seek-total]"), total = () => Number(lane().getAttribute("data-seek-total")) || 1;
  const perS = () => lane().getBoundingClientRect().width / total(), r1 = (n) => Math.round(n * 10) / 10, clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const secs = (n) => { const r = r1(Math.abs(n)); return r + (r === 1 ? " second" : " seconds"); };
  const says = (t) => { const s = q("#tl-says"); if (s) s.textContent = t; };
  let grips = new Map(), on = "", pull = null, busy = false, last = HINT;
  const undos = [];
  const read = () => { grips = new Map(); try { for (const g of JSON.parse(q("#tl-grips").textContent)) grips.set(g.at, g); } catch (e) {} };
  const state = () => { const s = q("#now .now-state"); return s ? s.textContent : ""; };

  /* HOW NEAR: twice as near with each press, from the whole of it (or as much as can be made out) to about a word. The moment the playhead is on stays where it is on the screen. */
  const zoom = () => { let z = 0; try { z = Number(sessionStorage.getItem(KEY)) || 0; } catch (e) {} return Math.max(0, z); };
  const zoomed = (z, keep) => {
    const l = lane(), side = l && l.closest(".tl-scroll");
    if (!l) return;
    const css = getComputedStyle(side), base = Math.max(LEAST, (side.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)) / total());
    while (z > 0 && base * Math.pow(2, z) > NEAREST) z--;
    const at = Number(document.body.dataset.filmAt) || 0, was = keep ? at * perS() - side.scrollLeft : 0;
    l.style.minWidth = Math.round(total() * base * Math.pow(2, z)) + "px";
    if (keep) { try { sessionStorage.setItem(KEY, String(z)); } catch (e) {} side.scrollLeft = at * perS() - clamp(was, 40, Math.max(40, side.clientWidth - 120)); }
    for (const b of document.querySelectorAll("[data-tl-zoom]")) { b.disabled = Number(b.getAttribute("data-tl-zoom")) < 0 ? z === 0 : base * Math.pow(2, z + 1) > NEAREST; b.style.opacity = b.disabled ? "0.4" : "1"; }
    worded();
    place();
  };
  const step = (by) => zoomed(Math.max(0, zoom() + by), true);

  /* Near enough, the words are where they are said, to cut on. */
  const worded = () => {
    const l = lane(), voice = l && l.querySelector(".tl-voice"), px = l ? perS() : 0;
    if (!voice) return;
    for (const el of voice.querySelectorAll(".tl-word")) el.remove();
    for (const el of voice.querySelectorAll(".tl-v")) el.classList.toggle("tl-worded", px >= WORDS_AT && Boolean((grips.get(el.getAttribute("data-now-for")) || {}).words));
    if (px < WORDS_AT) return;
    for (const g of grips.values()) for (const [t, w] of g.words || []) {
      voice.insertAdjacentHTML("beforeend", '<span class="tl-word" data-content></span>');
      const el = voice.lastElementChild;
      el.textContent = w.split(" ")[0]; el.style.left = ((g.s + t) / total()) * 100 + "%";
    }
  };

  /* THE HANDLES, on the shot that is on. */
  const NAMES = { start: "Start of the shot", end: "End of the shot", join: "Where the next clip comes in" };
  const place = () => {
    const l = lane();
    if (!l || pull) return;
    let box = l.querySelector(".tl-pull");
    const g = grips.get(on);
    if (!g || busy || state() === "playing") { if (box) box.hidden = true; return; }
    if (!box) { box = document.createElement("div"); box.className = "tl-pull"; l.querySelector(".tl-film").append(box); }
    const held = document.activeElement && box.contains(document.activeElement) ? document.activeElement.getAttribute("data-edge") + document.activeElement.getAttribute("data-k") : "";
    box.hidden = false;
    box.style.left = (g.s / total()) * 100 + "%";
    box.style.width = (g.d / total()) * 100 + "%";
    box.replaceChildren();
    if (g.slides) box.insertAdjacentHTML("beforeend", '<div class="tl-slide" title="Slide it to show another part of the clip"></div>');
    const handle = (edge, at, k) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-edge", edge); b.setAttribute("data-k", String(k));
      b.setAttribute("role", "slider"); b.setAttribute("aria-label", NAMES[edge]); b.setAttribute("aria-valuenow", String(r1(at))); b.setAttribute("aria-valuetext", secs(at) + " in");
      b.setAttribute("aria-valuemin", "0"); b.setAttribute("aria-valuemax", String(Math.ceil(edge === "end" ? g.end.most : g.d)));
      b.style.left = (at / g.d) * 100 + "%";
      box.append(b);
      if (held === edge + k) b.focus({ preventScroll: true });
    };
    if (g.start) handle("start", 0, 0);
    (g.joins || []).forEach((t, k) => { if (k) handle("join", t, k); });
    if (g.end) handle("end", g.d, 0);
  };
  document.addEventListener("film-shot-now", (e) => { if (e.detail.root.id !== "now") return; on = e.detail.at; place(); });
  const stateEl = q("#now .now-state");
  if (stateEl) new MutationObserver(place).observe(stateEl, { childList: true, characterData: true, subtree: true });

  /* THE FRAME IT IS ON, in the player, while it is pulled. */
  let peek = null, want = null;
  const look = (src, at) => {
    const frame = q("#now .now-frame") || q("#now .now-clip")?.parentElement;
    if (!frame || !src) return;
    if (!peek) { peek = document.createElement("video"); peek.className = "tl-peek"; peek.muted = true; peek.playsInline = true; peek.preload = "auto"; peek.addEventListener("seeked", () => { if (want !== null && Math.abs(peek.currentTime - want) > 0.03) peek.currentTime = want; }); }
    if (peek.parentElement !== frame) frame.append(peek);
    if (peek.getAttribute("src") !== src) peek.src = src;
    want = Math.max(0, at);
    if (!peek.seeking) { try { peek.currentTime = want; } catch (e) {} }
  };
  const unlook = () => { if (peek) { peek.remove(); peek.removeAttribute("src"); peek.load(); peek = null; } want = null; };

  const near = (words, t) => words.reduce((b, w) => (Math.abs(w[0] - t) < Math.abs(b[0] - t) ? w : b), words[0]);
  /* What letting go here would do: the pull to send, where the edge is drawn, and what is said of it. */
  const FILE = "That is all there is of this clip here.", LINE = "A line takes as long as it takes to say.";
  const would = (p, by) => {
    const g = p.g, w = g.words || [], file = p.edge === "slide" ? g.slides[p.k] : g.file;
    if (p.edge === "join") {
      const lo = g.joins[p.k - 1] + 0.4, hi = (g.joins[p.k + 1] === undefined ? g.d : g.joins[p.k + 1]) - 0.4, fit = w.filter((x) => x[0] >= lo && x[0] <= hi);
      if (!fit.length) return { at: g.joins[p.k], says: "There is no other word to cut on.", send: null };
      const x = near(fit, g.joins[p.k] + by);
      return { at: x[0], says: "on \\u201C" + x[1] + "\\u201D", did: "It cuts on \\u201C" + x[1] + "\\u201D now.", send: Math.abs(x[0] - g.joins[p.k]) < 0.03 ? null : { edge: "join", k: p.k, on: x[1] } };
    }
    if (p.edge === "slide") {
      const n = r1(clamp(by, -file.back, file.on)), more = r1(by) !== n ? FILE : "";
      return { at: null, says: more || (n ? secs(n) + (n > 0 ? " later" : " earlier") + " in the clip" : "The same part of the clip"), did: "It shows " + secs(n) + (n > 0 ? " later" : " earlier") + " in the clip.", send: n ? { edge: "slide", k: file.k, by: n } : null, look: [file.src, file.from + n] };
    }
    if (p.edge === "start") {
      if (g.start.by === "words") {
        const x = near(w, Math.max(0, by));
        return { at: x[0], says: "starts on \\u201C" + x[1] + "\\u201D", did: "It starts on \\u201C" + x[1] + "\\u201D now.", send: x === w[0] ? null : { edge: "start", by: x[0] } };
      }
      const n = r1(clamp(by, -g.start.back, g.start.on));
      return { at: n, says: r1(by) < n ? FILE : n ? "starts " + secs(n) + (n > 0 ? " later" : " earlier") : "Where it was", did: "It starts " + secs(n) + (n > 0 ? " later" : " earlier") + ", and is on for " + secs(g.end.len - n) + ".", send: n ? { edge: "start", by: n } : null, look: file ? [file.src, file.from + n] : null };
    }
    const e = g.end;
    if (e.by === "words") {
      const to = g.d + by;
      /* Between the last word and half a second after it there is nothing to choose: it is the room every line has. */
      if (to >= e.len + 0.5) { const n = r1(Math.min(to, e.most) - e.len); return { at: e.len + n, says: "stays " + secs(n) + (to > e.most + 0.1 ? ", the most it can" : ""), did: "It stays on this for " + secs(n) + " after the last word.", send: { edge: "end", to: e.len + n } }; }
      const back = g.d > e.len + 0.5;
      if (e.least < e.len && to < e.len - 0.15 && w.length > 1) {
        const x = near(w.slice(1), to), i = w.indexOf(x), before = w[i - 1][1];
        return { at: x[0], says: "stops after \\u201C" + before + "\\u201D", did: "It stops after \\u201C" + before + "\\u201D now.", send: { edge: "end", to: x[0] } };
      }
      return { at: Math.max(to, e.len), says: to < e.len - 0.15 ? LINE : "No longer than it takes to say", did: "It goes on straight after the last word.", send: back ? { edge: "end", to: e.len } : null };
    }
    const whole = e.by === "secs", raw = e.len + by, n = whole ? Math.round(clamp(raw, e.least, e.most)) : r1(clamp(raw, e.least, e.most));
    return { at: g.d + (n - e.len), says: raw > e.most + 0.1 && e.most < CARD_MOST ? FILE : secs(n), did: "It is on for " + secs(n) + ".", send: n === r1(e.len) ? null : { edge: "end", to: n }, look: file && !whole ? [file.src, file.from + n - 0.05] : null };
  };
  const show = (p, by) => {
    const w = would(p, by), box = lane().querySelector(".tl-pull"), px = perS(), tip = box.querySelector(".tl-tip") || box.appendChild(Object.assign(document.createElement("span"), { className: "tl-tip" }));
    tip.textContent = w.says;
    const at = w.at === null ? p.from : w.at;
    if (p.handle) p.handle.style.left = (at / p.g.d) * 100 + "%";
    tip.style.left = clamp(at * px, 90 - p.g.s * px, (total() - p.g.s) * px - 90) + "px";
    /* Its own stretch is as long as it would be, and all that comes after it goes along. */
    if (p.edge === "end" || p.edge === "start") {
      const long = p.edge === "end" ? at : p.g.d - at, off = (long - p.g.d) * px;
      for (const [el, was] of p.mine) { /* Past the last word there is only picture. */ if (p.edge === "end" && p.g.end.by === "words" && off > 0 && el.classList.contains("tl-v")) continue; el.style.width = Math.max(2, was.w + (p.edge === "end" ? off : -at * px)) + "px"; if (p.edge === "start") el.style.transform = "translateX(" + at * px + "px)"; }
      if (p.edge === "end") for (const el of p.after) el.style.transform = "translateX(" + off + "px)";
    }
    if (p.edge === "join") for (const [el, k] of p.cuts) { const a = k === p.k ? at : p.g.joins[k], b = k + 1 === p.k ? at : p.g.joins[k + 1] === undefined ? p.g.d : p.g.joins[k + 1]; el.style.left = (a / p.g.d) * 100 + "%"; el.style.width = ((b - a) / p.g.d) * 100 + "%"; }
    if (w.look) look(w.look[0], w.look[1]);
    p.would = w;
    return w;
  };
  const begin = (edge, k, handle, x) => {
    const g = grips.get(on), l = lane();
    if (!g || busy) return null;
    const box = l.getBoundingClientRect(), px = perS(), end = g.s + g.d, starts = (el) => (el.getBoundingClientRect().left - box.left) / px;
    const all = [...l.querySelectorAll(".tl-tile, .tl-v")], own = (el) => el.getAttribute("data-now-for") === on || !!el.querySelector('.film-shot[data-shot="' + on + '"]');
    const mine = all.filter(own).map((el) => [el, { w: el.getBoundingClientRect().width }]);
    const cuts = mine.flatMap(([el]) => [...el.querySelectorAll(".tl-cut")]).map((el, i) => [el, i]);
    pull = { g, edge, k, handle, x, mine, cuts, after: all.filter((el) => !own(el) && starts(el) >= end - 0.05), from: edge === "end" ? g.d : edge === "join" ? g.joins[k] : 0, would: null };
    pull.drawn = [...mine.map((m) => m[0]), ...pull.after, ...cuts.map((c) => c[0])].map((el) => [el, el.getAttribute("style") || ""]);
    document.body.classList.add("tl-pulling");
    document.body.dataset.pulling = "1";
    return pull;
  };
  const drop = () => {
    const p = pull;
    if (!p) return null;
    pull = null;
    document.body.classList.remove("tl-pulling");
    delete document.body.dataset.pulling;
    const tip = lane().querySelector(".tl-tip");
    if (tip) tip.remove();
    return p;
  };
  const redraw = () => new Promise((done) => {
    const to = setTimeout(done, 15000), then = () => { clearTimeout(to); done(); };
    document.addEventListener("film-redrawn", then, { once: true });
    document.dispatchEvent(new CustomEvent("film-changed", { detail: { why: "watch", failed: () => location.reload() } }));
  });
  const send = async (body) => {
    busy = true;
    /* The page asks every few seconds whether somebody else has changed the film (src/ui/pages/film-live.ts), and this is nobody else. */
    document.body.dataset.pulling = "1";
    lane().style.opacity = "0.7";
    let out = {};
    try { out = await (await fetch("/p/" + encodeURIComponent(id) + "/film/edge", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) })).json(); } catch (e) {}
    if (out.did === "done") await redraw();
    busy = false;
    delete document.body.dataset.pulling;
    if (lane()) lane().style.opacity = "";
    unlook();
    return out;
  };
  const undoing = () => { const b = q("#tl-undo"); if (b) b.hidden = !undos.length; };
  const let_go = async () => {
    const p = drop();
    if (!p) return;
    const w = p.would;
    if (!w || !w.send) { unlook(); back(p); last = w && w.says ? w.says.charAt(0).toUpperCase() + w.says.slice(1) + (/[.]$/.test(w.says) ? "" : ".") : last; says(last); place(); return; }
    says("Cutting…");
    const out = await send({ at: p.g.at, pull: w.send });
    if (out.did === "done") { undos.push({ at: out.at, find: out.now, put: out.was }); last = w.did; seekTo(out.at, p.edge); }
    else { back(p); last = out.did === "same" ? "That is where it was." : "That didn\\u2019t go through. Try it again."; }
    says(last); undoing(); place();
  };
  /* Nothing was changed: the pieces go back to where the page drew them. */
  const back = (p) => { for (const [el, was] of p.drawn) el.setAttribute("style", was); };
  const seekTo = (at, edge) => {
    const g = grips.get(at), now = q("#now");
    if (!g || !now || !now.player) return;
    /* Where the edge now is: play goes over it. */
    now.player.seek(edge === "end" ? Math.max(g.s, g.s + g.d - 1.2) : g.s + 0.01);
  };
  const undo = async () => {
    const u = undos.pop();
    if (!u || busy) return;
    says("Putting it back…");
    const out = await send(u);
    last = out.did === "done" ? "Put back." : "That shot has been changed again since, so this can\\u2019t be put back by itself.";
    if (out.did === "done") seekTo(out.at, "start");
    says(last); undoing(); place();
  };

  document.addEventListener("pointerdown", (e) => {
    if (e.button || !e.target.closest) return;
    const h = e.target.closest(".tl-pull button"), s = h ? null : e.target.closest(".tl-slide");
    if (!h && (!s || e.pointerType === "touch")) return;
    const g = grips.get(on), l = lane();
    if (!g) return;
    let k = h ? Number(h.getAttribute("data-k")) : 0;
    if (s) {
      const t = (e.clientX - l.getBoundingClientRect().left) / perS() - g.s, joins = g.joins || [0], here = joins.filter((x) => x <= t).length - 1, slide = g.slides.findIndex((x) => x.k === Math.max(0, here));
      if (slide < 0) return;
      k = slide;
    }
    const edge = h ? h.getAttribute("data-edge") : "slide", x0 = e.clientX;
    let p = null;
    const start = () => { p = begin(edge, k, h, x0); };
    if (h) { e.preventDefault(); start(); if (!p) return; show(p, 0); }
    const secsOf = (x) => ((x - x0) / perS()) * (edge === "slide" ? -1 : 1);
    const move = (m) => { if (!p) { if (Math.abs(m.clientX - x0) < 4) return; start(); if (!p) return end(); } show(p, secsOf(m.clientX)); };
    const end = (u) => {
      removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); removeEventListener("keydown", esc, true);
      if (!p) return;
      /* The press that ends a slide isn't a press on the strip. */
      if (edge === "slide") { const eat = (c) => { c.stopPropagation(); c.preventDefault(); }; addEventListener("click", eat, { capture: true, once: true }); setTimeout(() => removeEventListener("click", eat, true), 50); }
      if (u && u.type === "pointercancel") p.would = null;
      let_go();
    };
    const esc = (k) => { if (k.key !== "Escape" || !p) return; k.preventDefault(); k.stopPropagation(); p.would = null; end(); };
    addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end); addEventListener("keydown", esc, true);
  });

  /* BY THE KEYS: a tenth of a second or a word at a time, with Shift a second. Done when they stop. */
  let keyed = null, timer = 0;
  document.addEventListener("keydown", (e) => {
    const typing = e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z" && !typing && undos.length && lane()) { e.preventDefault(); undo(); return; }
    const h = e.target.closest && e.target.closest(".tl-pull button");
    if (!h || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const way = e.key === "ArrowRight" ? 1 : -1, edge = h.getAttribute("data-edge");
    if (!keyed) { const p = begin(edge, Number(h.getAttribute("data-k")), h, 0); if (!p) return; keyed = { p, by: 0 }; }
    const g = keyed.p.g, words = (edge === "join" || (edge === "start" && g.start.by === "words")) && g.words;
    if (words) { const here = keyed.p.from + keyed.by, next = way > 0 ? words.find((w) => w[0] > here + 0.02) : [...words].reverse().find((w) => w[0] < here - 0.02); if (next) keyed.by = next[0] - keyed.p.from; }
    else keyed.by += way * (e.shiftKey || (edge === "end" && g.end.by === "secs") ? 1 : 0.1);
    show(keyed.p, keyed.by);
    clearTimeout(timer);
    timer = setTimeout(() => { keyed = null; let_go(); }, 700);
  });

  document.addEventListener("click", (e) => {
    const z = e.target.closest && e.target.closest("[data-tl-zoom]");
    if (z) { step(Number(z.getAttribute("data-tl-zoom"))); return; }
    if (e.target.closest && e.target.closest("#tl-undo")) undo();
  });
  const drawn = () => { if (!lane()) return; read(); says(last); undoing(); zoomed(zoom(), false); };
  document.addEventListener("film-redrawn", drawn);
  on = document.body.dataset.filmShot || (q(".tl-line.is-now") || q(".tl-line") || document.body).getAttribute("data-now-for") || "";
  drawn();
}
</script>`;
}
