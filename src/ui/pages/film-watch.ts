/**
 * WATCH THE EDIT HAPPEN, on the page (src/film-watch.ts, decision 141): what
 * was just done to the film, a step at a time, each on the picture and the
 * strip it was done to, with its own Undo.
 *
 * It opens over the film when the film has been changed by something asked
 * for under it or by a connected chat, and never for a person's own edits in
 * a shot. Switched off, the line at the foot of the page offers it instead.
 * What it shows is the film's own parts and pictures as the page has them;
 * nothing is asked of the server but an undo.
 *
 * While it is open and more is changed, what is new is played on the end of
 * what is there: somebody else editing is watched as they do it.
 *
 * No backticks in the script body.
 */
import { filmChanges, quoteLost, WATCH_MOST, type WatchFilm } from "../../film-watch.ts";
import type { SetNow } from "../../film-set.ts";
import { cssTone, FINISH } from "../../film-finish.ts";
import { reelView } from "../../film-player.ts";
import { esc } from "../shell.ts";

/** What the page keeps to compare with: in the part of it that is redrawn (src/ui/pages/film-talk.ts). `at` is when, and `chat` when a connected chat last changed the film. */
export const watchParts = (w: WatchFilm | undefined, at: number, chat: number): string =>
  w ? `<script type="application/json" id="film-parts" data-at="${at}" data-chat="${chat}">${JSON.stringify(w).replace(/</g, "\\u003c")}</script>` : "";

/** What Claude has changed and nobody has answered yet (src/film-set.ts, decision 212), at the top of the film's list until somebody does. */
export const SET_WORDS = { see: "See what changed", keep: "Keep it", back: "Put it all back", moved: "The video changed again while you were looking. Here is what is different now." } as const;
export function setBar(projectId: string, s: SetNow | null | undefined, moved = false): string {
  if (!s) return "";
  const p = `/p/${esc(projectId)}/film/set`, rest = s.n - s.says.length;
  return `<section id="film-set" class="fp-set" data-set="${esc(s.id)}" aria-label="What Claude changed">
    ${moved ? `<p role="alert">${SET_WORDS.moved}</p>` : ""}
    <h2 data-content>Claude changed ${s.n === 1 ? "one thing" : `${s.n} things`}</h2>
    <ul data-content>${s.says.map((x) => `<li>${esc(x)}</li>`).join("")}${rest > 0 ? `<li>And ${rest} more</li>` : ""}</ul>
    <form method="post" action="${p}"><input type="hidden" name="id" value="${esc(s.id)}"><input type="hidden" name="mark" value="${esc(s.mark)}">
      <button type="button" data-see-set>${SET_WORDS.see}</button><button type="submit" name="do" value="keep">${SET_WORDS.keep}</button><button type="submit" name="do" value="back">${SET_WORDS.back}</button></form>
  </section>`;
}

export function renderWatch(projectId: string): string {
  return `<dialog id="film-watch" class="fw" data-film="${esc(projectId)}" aria-labelledby="fw-head">
    <div class="fw-left">
      <h2 id="fw-head" tabindex="-1" autofocus>What changed</h2>
      <p class="fw-ask" data-content hidden></p>
      <ol class="fw-steps"></ol>
      <div class="fw-end"><button type="button" class="fw-keep">Keep it</button><button type="button" class="fw-before">See it before</button><button type="button" class="fw-back">Put it all back</button><button type="button" class="fw-again">Play this again</button></div>
      <label class="fw-auto"><input type="checkbox" checked> Open this when the video is changed</label>
    </div>
    <div class="fw-right">
      <div class="fw-pic"><div class="fw-face"></div><div class="fw-cap" data-content hidden><span></span></div></div>
      <div class="fw-row"><span class="fw-what" role="status" data-content></span><span class="fw-len" data-content></span></div>
      <div class="fw-strip" aria-hidden="true"></div>
    </div>
  </dialog>
  <script type="module">
const root = document.getElementById("film-watch");
if (root) {
  const __name = (f) => f;
  /* What each finish does to a picture, by the name a script has it by (src/film-finish.ts). */
  const TONES = ${JSON.stringify(Object.fromEntries(Object.values(FINISH).map((f) => [f.name.toLowerCase(), cssTone(f.tone)])))};
  const toneOf = (f) => { const a = f.film.asks.map((x) => /^\\[finish: (.+)\\]$/.exec(x)).find(Boolean); return (a && TONES[a[1]]) || "none"; };
  const quoteLost = ${quoteLost.toString()};
  const filmChanges = ${filmChanges.toString()};
  const reelView = ${reelView.toString()};
  const q = (s) => root.querySelector(s), id = root.getAttribute("data-film"), KEPT = "film-watch", AUTO = "film-watch-auto", MOST = ${WATCH_MOST}, SIDE = 6;
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), wait = (ms) => new Promise((r) => setTimeout(r, calm.matches ? 0 : ms));
  const clock = (n) => Math.floor(Math.round(n) / 60) + ":" + String(Math.round(n) % 60).padStart(2, "0");
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null"); localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} return null; };

  /* THE FILM AS THE PAGE HAS IT: each shot's part, what plays on it, and its card's picture for one that is drawn. */
  const read = () => {
    const el = document.getElementById("film-parts"), pl = document.getElementById("film-play");
    if (!el) return null;
    let film = null, shots = [];
    try { film = JSON.parse(el.textContent); shots = JSON.parse(pl.textContent).shots; } catch (e) {}
    if (!film) return null;
    const cards = new Map();
    for (const c of document.querySelectorAll(".sb-card, .fb")) {
      const f = c.querySelector(".sb-frame, .fb-pic:not(.fb-none)");
      if (f) for (const s of c.matches(".film-shot") ? [c] : c.querySelectorAll(".film-shot[data-shot]")) cards.set(s.getAttribute("data-shot"), f);
    }
    return { film, cards, on: new Map(shots.filter((p) => p.look !== "credits").map((p) => [p.section + ":" + (p.shot - 1), p])), at: Number(el.getAttribute("data-at")), chat: Number(el.getAttribute("data-chat")) };
  };
  /* The last five films, so one changed while its page was closed can say so. */
  const keep = (f) => {
    const all = (store(KEPT) || []).filter((x) => x && x.id !== id).slice(0, 4);
    store(KEPT, [{ id, at: f.at, film: f.film }].concat(all));
  };

  let last = read(), base = null, now = null, steps = [], from = [], run = 0, showing = -1, waiting = null, before = false;

  /* ---- PICTURES ---- */
  const wordsOf = (t) => t.split("\\n").filter((l) => l.trim() && l.trim()[0] !== "[").join(" ").trim();
  const playOf = (f, k) => {
    const p = f.on.get(k), cut = p && p.montage ? p.montage.cuts[0] : null;
    if (!p || p.scene) return null;
    if (p.clip && !p.montage) return { src: p.clip.src, from: p.clip.fromS || 0, part: p.clip.view && p.clip.view.box };
    if (cut) return cut.video ? { src: cut.image, from: cut.from || 0, part: cut.view && cut.view.box } : { img: cut.image };
    return p.image ? { img: p.image } : null;
  };
  const drawn = (f, k) => {
    const c = f.cards.get(k);
    /* Its clip is on the way: where it is in the line is no picture of it. */
    if (!c || (c.closest("[data-card]") && c.closest("[data-card]").hasAttribute("data-way"))) return null;
    const n = c.cloneNode(true), a = c.querySelectorAll("canvas"), b = n.querySelectorAll("canvas");
    b.forEach((x, i) => { try { x.getContext("2d").drawImage(a[i], 0, 0); } catch (e) {} });
    n.className = "fw-drawn";
    n.removeAttribute("data-play-from");
    n.removeAttribute("title");
    for (const x of n.querySelectorAll(".sb-len,.sb-in")) x.remove();
    return n;
  };
  const face = (f, k, text, big) => {
    const p = playOf(f, k);
    if (p && p.img) { const i = document.createElement("img"); i.src = p.img; i.alt = ""; return i; }
    if (p) {
      const v = document.createElement("video"), t = p.src + "#t=" + Math.max(0.1, p.from);
      v.muted = true; v.playsInline = true; v.tabIndex = -1;
      /* A frame of it the page already has. */
      const had = Array.from(document.querySelectorAll("video[data-thumb]")).find((x) => x.poster && x.getAttribute("data-thumb").split("#")[0] === p.src && Math.abs(Number((x.getAttribute("data-thumb").split("#t=")[1] || "0")) - Math.max(0.1, p.from)) < 0.2);
      if (had) v.poster = had.poster;
      if (!big) { v.preload = "none"; v.setAttribute("data-thumb", t); if (p.part) v.setAttribute("data-part", p.part.join(",")); return v; }
      const w = document.createElement("div");
      w.className = "fw-clip";
      if (had) { const i = document.createElement("img"); i.src = had.poster; i.alt = ""; w.append(i); v.poster = ""; }
      v.preload = "auto";
      v.style.opacity = "0";
      v.addEventListener("loadedmetadata", () => {
        const r = reelView(p.part || [0, 0, 1, 1], v.videoWidth / v.videoHeight, 16 / 9, 0, 0), W = r[2] - r[0], H = r[3] - r[1];
        v.style.width = 100 / W + "%"; v.style.height = 100 / H + "%"; v.style.left = -r[0] / W * 100 + "%"; v.style.top = -r[1] / H * 100 + "%";
        v.currentTime = p.from;
      });
      v.addEventListener("seeked", () => { v.style.opacity = "1"; if (!calm.matches && !v.dataset.still) v.play().catch(() => {}); }, { once: true });
      const len = Math.max(1, (f.on.get(k) || {}).dur || 4);
      v.addEventListener("timeupdate", () => { if (v.currentTime > p.from + len) v.currentTime = p.from; });
      v.src = p.src;
      w.append(v);
      return w;
    }
    const d = drawn(f, k);
    if (d) return d;
    const s = document.createElement("span");
    s.className = "fw-words";
    s.setAttribute("data-content", "");
    const w = wordsOf(text || ""), most = big ? 160 : 40;
    s.textContent = w.length > most ? w.slice(0, most).replace(/\\s+\\S*$/, "") + "…" : w;
    return s;
  };

  /* ---- THE FILM BETWEEN ONE STEP AND THE NEXT ---- */
  const start = () => { const to = new Map(); from.forEach((a, b) => { if (a >= 0) to.set(a, b); }); return base.film.shots.map((_, a) => ({ a, b: to.has(a) ? to.get(a) : -1, now: false })); };
  const idx = (f, k) => f.film.shots.findIndex((s) => s.k === k);
  const doStep = (list, s) => {
    const out = list.map((x) => ({ ...x })), b = s.now ? idx(now, s.now) : -1, put = (x) => { const n = b > 0 ? out.findIndex((y) => y.b === b - 1) + 1 : 0; out.splice(n, 0, x); };
    if (s.did === "out") { const a = idx(base, s.was); return out.filter((x) => x.a !== a); }
    if (s.did === "new") put({ a: -1, b, now: true });
    if (s.did === "moved") { const n = out.findIndex((x) => x.b === b); if (n >= 0) put(out.splice(n, 1)[0]); }
    if (s.did === "changed") { const x = out.find((y) => y.b === b); if (x) x.now = true; }
    return out;
  };
  const end = () => now.film.shots.map((_, b) => ({ a: from[b], b, now: true }));
  const live = () => steps.filter((s) => !s.off);
  /* How the film stands before a step, and after it. The last is the film as it is, whatever was left out of the list for length. */
  const upTo = (n) => live().slice(0, n).reduce(doStep, start());
  const shotOf = (x) => (x.now || x.a < 0 ? now.film.shots[x.b] : base.film.shots[x.a]);
  const idOf = (x) => (x.a >= 0 ? "a" + x.a : "b" + x.b);
  const total = (list) => list.reduce((n, x) => n + shotOf(x).d, 0);
  const tiles = new Map();
  /* The strip: the shots either side of the one it is about, each as wide as it is long. */
  const lay = (list, hot, tag, wide) => {
    const strip = q(".fw-strip"), W = strip.clientWidth || 600, h = Math.max(0, list.findIndex((x) => idOf(x) === hot)), lo = Math.max(0, Math.min(h - SIDE, list.length - SIDE * 2 - 1)), win = list.slice(lo, lo + SIDE * 2 + 1);
    const per = wide || W / Math.max(1, win.reduce((n, x) => n + Math.max(1, shotOf(x).d), 0)), seen = new Set();
    let at = 0;
    for (const x of win) {
      const s = shotOf(x), key = idOf(x), w = Math.max(1, s.d) * per, mine = (x.now || x.a < 0 ? "n" : "w") + s.k;
      let t = tiles.get(key);
      if (!t) { t = document.createElement("div"); t.className = "fw-tile fw-in"; t.style.left = at + "px"; strip.append(t); tiles.set(key, t); t.offsetWidth; }
      if (t.dataset.of !== mine) { t.dataset.of = mine; const l = t.querySelector(".fw-tag"); t.replaceChildren(face(x.now || x.a < 0 ? now : base, s.k, s.t)); if (l) l.remove(); }
      t.style.left = at + "px"; t.style.width = Math.max(6, w - 4) + "px";
      t.classList.remove("fw-in");
      t.classList.toggle("hot", key === hot); t.classList.toggle("dim", Boolean(hot) && key !== hot);
      const l = t.querySelector(".fw-tag");
      if (l) l.remove();
      if (key === hot && tag) { const g = document.createElement("span"); g.className = "fw-tag"; g.textContent = tag; t.append(g); }
      seen.add(key);
      at += w;
    }
    for (const [k, t] of tiles) if (!seen.has(k)) { tiles.delete(k); t.classList.add("fw-gone"); setTimeout(() => t.remove(), 450); }
    q(".fw-len").textContent = clock(total(list));
    return per;
  };
  const picture = (f, k, tag) => {
    const s = f.film.shots.find((x) => x.k === k), box = q(".fw-face"), n = face(f, k, s && s.t, true), v = n.querySelector && n.querySelector("video");
    box.className = "fw-face"; box.style.filter = toneOf(f);
    if (v && tag === "Stopped") { v.dataset.still = "1"; }
    box.replaceChildren(n);
    const w = wordsOf((s && s.t) || ""), cap = q(".fw-cap");
    cap.hidden = !w || n.className === "fw-words";
    cap.firstChild.textContent = w.length > 90 ? w.slice(0, 90).replace(/\\s+\\S*$/, "") + "…" : w;
    if (tag === "Closer") setTimeout(() => { if (box.firstChild === n) box.classList.add("in"); }, calm.matches ? 0 : 650);
  };

  /* ---- THE LIST ---- */
  /* Why it was done, where an editor went over the film: said of the shot as it was, and of a line run back by the shot before it. */
  const whys = {};
  const whyOf = (s) => {
    if (s.did === "film") return "";
    if (s.was) return whys[s.was] || "";
    const b = idx(now, s.now), a = b > 0 ? from[b - 1] : -1;
    return a >= 0 ? whys["after " + base.film.shots[a].k] || "" : "";
  };
  const rows = () => Array.from(q(".fw-steps").children);
  const says = (t) => { q(".fw-what").textContent = t; };
  const mark = (n) => rows().forEach((el, i) => { el.classList.toggle("here", i === n); });
  const list = (shown) => {
    q(".fw-steps").replaceChildren(...steps.map((s, i) => {
      const li = document.createElement("li"), b = document.createElement("button"), t = document.createElement("span"), m = document.createElement("span");
      li.className = "fw-step" + (s.off ? " off" : "") + (i < shown ? " on" : "");
      b.type = "button"; b.className = "fw-say"; b.setAttribute("data-content", "");
      t.textContent = s.says; m.className = "fw-more"; const w = whyOf(s); m.textContent = w && s.more ? w + " " + s.more + "." : w || s.more;
      b.append(t); if (m.textContent) b.append(m);
      b.addEventListener("click", () => { run++; list(steps.length); step(i); });
      li.append(b);
      if (s.did !== "film") {
        const u = document.createElement("button");
        u.type = "button"; u.className = "fw-undo"; u.textContent = s.off ? "Put back" : "Undo";
        u.setAttribute("aria-label", (s.off ? "Put back: " : "Undo: ") + s.says);
        u.addEventListener("click", () => undo(i));
        li.append(u);
      }
      return li;
    }));
    const any = live().length;
    q(".fw-back").hidden = !any; q(".fw-before").hidden = !any; q(".fw-again").hidden = !any;
    q(".fw-keep").textContent = any ? "Keep it" : "Close";
    q(".fw-end").classList.toggle("on", shown >= steps.length);
  };
  const tileOf = (s) => { if (s.did === "out") return "a" + idx(base, s.was); const b = idx(now, s.now); return b < 0 ? "" : from[b] >= 0 ? "a" + from[b] : "b" + b; };
  /* One step, where it was and then where it is. */
  const step = async (i) => {
    const me = ++run, s = steps[i];
    showing = i; before = false; q(".fw-before").textContent = "See it before";
    mark(i);
    const li = rows()[i];
    if (li) { li.classList.add("on"); if (li.scrollIntoView) li.scrollIntoView({ block: "nearest" }); }
    says(s.says);
    if (s.did === "film") {
      const pic = base.film.shots[0];
      if (pic) picture(base, pic.k);
      await wait(900);
      if (me !== run) return false;
      q(".fw-face").style.filter = q(".fw-strip").style.filter = toneOf(now);
      lay(live().length ? upTo(live().indexOf(s) + 1) : end(), ""); return me === run; }
    if (s.off) {
      /* As it was, found by its own part in the film as it is. */
      const b = now.film.shots.findIndex((x) => x.t === s.from), k = b < 0 ? null : now.film.shots[b].k;
      lay(end(), b < 0 ? "" : from[b] >= 0 ? "a" + from[b] : "b" + b, b < 0 ? "" : "As it was");
      if (k) picture(now, k);
      return me === run;
    }
    const n = live().indexOf(s), was = upTo(n), next = upTo(n + 1), hot = tileOf(s);
    if (s.was) picture(base, s.was);
    const per = lay(was, s.did === "new" ? "" : hot);
    await wait(620);
    if (me !== run) return false;
    lay(next, hot, s.tag, per);
    if (s.now) picture(now, s.now, s.tag);
    else {
      /* Taken out: what plays there now. */
      const a = was.findIndex((x) => idOf(x) === hot), x = next[Math.min(a, next.length - 1)];
      await wait(500);
      if (me !== run) return false;
      if (x) picture(x.now || x.a < 0 ? now : base, shotOf(x).k);
    }
    return me === run;
  };
  const rest = () => { q(".fw-face").style.filter = q(".fw-strip").style.filter = toneOf(now); showing = -1; mark(-1); lay(end(), ""); const n = live().length; says(n ? (n === 1 ? "One thing changed" : n + " things changed") : "The video is as it was"); };
  /* All of them, or the ones that are new. */
  const play = async (first) => {
    let me = ++run;
    list(first);
    if (!first) { q(".fw-strip").style.filter = toneOf(base); const s = live().find((x) => x.did !== "film"); lay(start(), s ? tileOf(s) : ""); says("The video as it was"); if (base.film.shots.length) picture(base, (s && s.was) || base.film.shots[0].k);
      /* Its small pictures first, for as long as that is quick. */
      for (let k = 0; k < 18 && me === run && Array.from(root.querySelectorAll(".fw-tile video")).some((v) => !v.poster); k++) await wait(100);
      await wait(700); }
    if (me !== run) return;
    for (let i = first; i < steps.length; i++) {
      if (steps[i].off) continue;
      if (!(await step(i))) return;
      me = run;
      await wait(1500);
      if (me !== run) return;
    }
    q(".fw-end").classList.add("on");
    rows().forEach((el) => el.classList.add("on"));
    rest();
  };

  /* ---- UNDONE, OR DONE AGAIN ---- */
  const ask = async (body, i) => {
    run++;
    root.setAttribute("data-busy", "1");
    says(i === undefined ? "Putting it all back…" : steps[i].off ? "Putting it back…" : "Undoing it…");
    const could = "That didn’t go through. Try it again.";
    let did = "";
    try {
      const r = await fetch("/p/" + encodeURIComponent(id) + "/film/watch", { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(body) });
      did = (await r.json()).did;
    } catch (e) {}
    if (did === "done") {
      for (const [k, s] of steps.entries()) if (s.did !== "film" ? i === undefined || k === i : i === undefined) s.off = i === undefined ? true : !s.off;
      await new Promise((done) => {
        document.addEventListener("film-redrawn", done, { once: true });
        document.dispatchEvent(new CustomEvent("film-changed", { detail: { why: "watch", failed: () => { location.reload(); } } }));
      });
    }
    root.removeAttribute("data-busy");
    list(steps.length);
    if (did !== "done") says(did === "gone" ? "That shot has been changed again since, so this one can’t be done by itself." : did === "moved" ? "The video was changed again while this was open. Look at what is new, then press it again." : could);
    else if (i === undefined || !steps[i]) rest();
    else step(i);
    if (did === "moved") document.dispatchEvent(new CustomEvent("film-changed", { detail: { why: "else", failed: () => {} } }));
  };
  const undo = (i) => {
    const s = steps[i];
    ask(s.off
      ? s.did === "changed" ? { do: "put", find: s.from, text: s.to, was: s.now } : s.did === "new" ? { do: "in", text: s.to, after: s.afterNow, was: s.now } : s.did === "out" ? { do: "out", find: s.from } : { do: "move", find: s.from, after: s.afterNow }
      : s.did === "changed" ? { do: "put", find: s.to, at: s.now, text: s.from, was: s.was, rec: s.rec } : s.did === "new" ? { do: "out", find: s.to, at: s.now } : s.did === "out" ? { do: "in", text: s.from, after: s.after, was: s.was, rec: s.rec } : { do: "move", find: s.to, at: s.now, after: s.after }, i);
  };

  /* ---- OPEN AND CLOSED ---- */
  const sig = (s) => [s.did, s.was, s.did === "new" ? s.to : "", s.did === "film" ? s.says : ""].join("|");
  /* What is different now from where it was opened, with what has been undone kept in its place. */
  const take = () => {
    Object.assign(whys, now.film.because);
    const d = filmChanges(base.film, now.film, MOST), had = new Set(d.steps.map(sig)), next = d.steps.slice();
    steps.forEach((s, i) => { if (s.off && !had.has(sig(s))) next.splice(Math.min(i, next.length), 0, s); });
    const was = steps.filter((s) => !s.off).map(sig);
    steps = next; from = d.from;
    return next.findIndex((s) => !s.off && !was.includes(sig(s)));
  };
  const auto = () => store(AUTO) !== false;
  const box = q(".fw-auto input");
  const setAuto = (on) => { box.checked = box.defaultChecked = on; };
  setAuto(auto());
  box.addEventListener("change", () => { store(AUTO, box.checked); setAuto(box.checked); });
  const open = (said) => {
    if (!waiting || root.open) return;
    const told = document.getElementById("film-told");
    if (told) told.remove();
    base = waiting.base; now = read() || last; steps = []; waiting = null;
    for (const k in whys) delete whys[k];
    take();
    if (!steps.length) return;
    const p = q(".fw-ask");
    p.hidden = !said; p.textContent = said || "";
    tiles.clear(); q(".fw-strip").replaceChildren(); q(".fw-face").replaceChildren();
    root.showModal();
    play(0);
  };
  /* CLAUDE'S SET (src/film-set.ts), looked at from before the first of it. Closed without an answer it stays on the page, and doesn't open by itself again. */
  let answering = "", left = "";
  const setOn = () => document.getElementById("film-set");
  const seeSet = async (said) => {
    const el = setOn();
    if (!el || root.open) return;
    try {
      const r = await fetch("/p/" + encodeURIComponent(id) + "/film/set", { headers: { accept: "application/json" } }), j = await r.json();
      if (!j.film || root.open) return;
      waiting = { base: { film: j.film, on: new Map(), cards: new Map(), at: j.at, chat: 0 }, at: Date.now() };
      open(said || "");
      if (root.open) answering = j.id;
    } catch (e) {}
  };
  const answer = async (how) => {
    const set = answering, mark = now && now.film.mark;
    answering = "";
    if (!set) return true;
    try {
      const r = await fetch("/p/" + encodeURIComponent(id) + "/film/set", { method: "POST", headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ do: how, id: set, mark: mark || "" }) });
      return (await r.json()).did === "done";
    } catch (e) { return false; }
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest ? e.target.closest("[data-see-set]") : null;
    if (b) { e.preventDefault(); seeSet(""); }
  });
  let toTurn = false;
  const shut = () => { if (toTurn) { location.href = "/p/" + encodeURIComponent(id) + "/turn"; return; } if (answering) left = answering; answering = ""; run++; q(".fw-face").replaceChildren(); last = read() || last; base = now = null; steps = []; };
  root.addEventListener("close", shut);
  /* The player answers to keys anywhere on the page; not to the ones pressed in here. */
  root.addEventListener("keydown", (e) => e.stopPropagation());
  root.addEventListener("click", (e) => { if (e.target === root) root.close(); });
  q(".fw-keep").addEventListener("click", async () => {
    if (!answering) { root.close(); return; }
    const ok = await answer("keep");
    root.close();
    /* Something came in as it was pressed: the page has the rest. */
    document.dispatchEvent(new CustomEvent("film-changed", { detail: { why: ok ? "watch" : "else", failed: () => { location.reload(); } } }));
  });
  q(".fw-again").addEventListener("click", () => { tiles.clear(); q(".fw-strip").replaceChildren(); play(0); });
  q(".fw-back").addEventListener("click", () => ask({ do: "all", film: { asks: base.film.asks, set: base.film.set, shots: base.film.shots }, mark: now.film.mark }));
  q(".fw-before").addEventListener("click", () => {
    run++; before = !before;
    q(".fw-before").textContent = before ? "See it after" : "See it before";
    rows().forEach((el) => el.classList.add("on"));
    const s = steps[showing] && !steps[showing].off ? steps[showing] : live().find((x) => x.did !== "film"), hot = s && s.did !== "film" ? tileOf(s) : "";
    q(".fw-face").style.filter = q(".fw-strip").style.filter = toneOf(before ? base : now);
    if (before) { lay(start(), hot && s.did !== "new" ? hot : "", ""); if (s && s.was) picture(base, s.was); says("The video as it was"); }
    else { lay(end(), s && s.did !== "out" ? hot : "", s && s.did !== "out" ? s.tag : ""); if (s && s.now) picture(now, s.now, s.tag); says("With the changes"); }
  });
  addEventListener("resize", () => { if (root.open && !before) { const s = steps[showing]; lay(end(), s && !s.off && s.did !== "film" ? tileOf(s) : "", s && !s.off ? s.tag : ""); } });

  /* Said at the foot of the page, where it hasn't opened by itself. */
  const toast = (text, said) => {
    const old = document.getElementById("film-told");
    if (old) old.remove();
    const n = document.createElement("div"), t = document.createElement("span"), b = document.createElement("button");
    n.id = "film-told"; n.setAttribute("role", "status"); n.setAttribute("data-content", "");
    t.textContent = text; b.type = "button"; b.textContent = "Watch it";
    b.addEventListener("click", () => open(said));
    n.append(t, b);
    document.body.append(n);
    setTimeout(() => n.remove(), 20000);
  };
  const many = (n) => (n === 1 ? "One thing is different." : n + " things are different.");

  document.addEventListener("film-redrawn", (e) => {
    const next = read(), d = e.detail || {};
    if (!next) return;
    keep(next);
    if (root.open) {
      now = next; last = next;
      const fresh = take();
      if (d.why === "watch") return;
      if (d.said) { const p = q(".fw-ask"); p.hidden = false; p.textContent = d.said; }
      if (fresh >= 0) play(fresh); else { list(steps.length); rest(); }
      return;
    }
    const was = last;
    last = next;
    if (d.why === "else" && setOn()) { waiting = null; if (auto() && setOn().getAttribute("data-set") !== left) seeSet(d.by ? "Claude just " + d.by.charAt(0).toLowerCase() + d.by.slice(1).replace(/ (?:of|to) “[^”]*”/, "") + "." : ""); return; }
    if (!was || (d.why !== "said" && d.why !== "else")) { waiting = null; return; }
    /* Several in a row and none of them watched: from before the first. */
    const from0 = waiting && Date.now() - waiting.at < 60000 ? waiting.base : was, n = filmChanges(from0.film, next.film, MOST).steps.length;
    if (!n) return;
    waiting = { base: from0, at: Date.now() };
    if (auto()) open(d.said || (d.by ? "Claude just " + d.by.charAt(0).toLowerCase() + d.by.slice(1).replace(/ (?:of|to) “[^”]*”/, "") + "." : ""));
    else if (d.why === "said") toast(many(n), d.said);
  });
  /* For the line that says who changed it (src/ui/pages/film-live.ts). */
  window.filmWatch = { waiting: () => Boolean(waiting), open: () => open(""), opened: () => root.open };

  /* Changed by a connected chat while this page was closed. */
  if (last) {
    const kept = (store(KEPT) || []).find((x) => x && x.id === id);
    if (kept && kept.film && last.chat > kept.at && !setOn()) {
      const n = filmChanges(kept.film, last.film, MOST).steps.length;
      if (n) { waiting = { base: { film: kept.film, on: new Map(), cards: new Map(), at: kept.at, chat: 0 }, at: Date.now() }; toast("Claude has changed this video since you last had it open. " + many(n), ""); }
    }
    /* Sent here to see what a page of its own has just done to the film (src/ui/pages/film-rhythm.ts). */
    const here = new URL(location.href);
    /* Sent here from Your turn to see what Claude changed, and back there after. */
    if (here.searchParams.get("set") === "see") {
      toTurn = here.searchParams.has("turn");
      here.searchParams.delete("set"); here.searchParams.delete("turn");
      history.replaceState(null, "", here.pathname + here.search + here.hash);
      seeSet("");
    }
    if (here.searchParams.has("watch")) {
      here.searchParams.delete("watch");
      history.replaceState(null, "", here.pathname + here.search + here.hash);
      if (kept && kept.film && filmChanges(kept.film, last.film, MOST).steps.length) { waiting = { base: { film: kept.film, on: new Map(), cards: new Map(), at: kept.at, chat: 0 }, at: Date.now() }; open(""); }
    }
    keep(last);
  }
}
</script>`;
}
