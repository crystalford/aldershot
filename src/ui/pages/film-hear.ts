/**
 * LISTENING TO THE WORDS (src/film-hear.ts, decision 193): the film's lines in
 * order, played as voice and pauses with nothing to look at, and moved and
 * taken out here before there is anything to render.
 *
 * Nothing is saved until Save: an order is tried by listening to it, so what
 * plays is the list as it stands on the page.
 */
import { AIRS, planTrim, WORTH_S } from "../../film-trim.ts";
import { HEAR_PROBLEMS, type HearLine, type HearProblem } from "../../film-hear.ts";
import { fmt } from "../../rules.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const HEAR_TITLE = "Listen to the words";
export const HEAR_SAYS = "The whole video as voice and pauses, with nothing to look at. Move a line or take it out, and listen again. The video changes when you save, and every line that stays keeps its pictures and its recording.";
export const HEAR_PLAY = "Play it all", HEAR_PAUSE = "Pause", HEAR_SAVE = "Save this order", HEAR_UNDO = "Start over", HEAR_OUT = "Take it out", HEAR_IN = "Put it back", HEAR_NOT = "Not recorded yet", HEAR_WAITS = "A line you haven’t recorded is quiet for as long as it takes to say.", HEAR_SILENT = "Nothing is said", HEAR_THEIRS = "From their clip", HEAR_KEPT = "The video as it was is kept with its earlier versions.";

/* Trimming a line (src/film-trim.ts, decision 225). */
export const TRIM = "Trim", TRIM_SAYS = "Press a word to take it out, and again to put it back. Nothing is lost: it’s always made from your whole recording.", TRIM_PAUSES = "Long pauses", TRIM_AS = "As they were", TRIM_HEAR = "Hear it", TRIM_STOP = "Stop", TRIM_DO = "Trim it", TRIM_BACK = "Put it all back", TRIM_SHUT = "Close", TRIM_ON = "It’s being trimmed. It comes in here when it’s done, in a few seconds.", TRIM_ORDER = "Save your new order first, or start over. Trimming opens the page again.", TRIM_NOT = "This can’t be played here before it’s made. Trim it, and listen after: you can put it all back.", TRIM_LOST = "That didn’t open. Check your connection and press Trim again.";
export const PAUSES_HEAD = "Shorten the long pauses", PAUSES_LINE = "In every line you’ve recorded. Short leaves a quarter of a second, Natural about half, Roomy a little more. Each line’s shot gets shorter with it.", PAUSES_DO = "Shorten them", PAUSES_PICK = "How much of each pause to leave";
export interface HearTrims { going: boolean; error?: string | null; /** What each choice would do to the whole video; `air` is "" for leaving them as they were. */ pauses: Array<{ air: string; lines: number; saves: number }> }

export interface HearPage { trims?: HearTrims; projectId: string; title: string; rev: string; lines: HearLine[]; problem?: HearProblem; /** Why the script couldn't be put this way round, in its own words. */ says?: string; saved?: boolean }

export function renderHear(d: HearPage): string {
  const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:7px 12px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32}`;
  const main = `font-family:inherit;font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}`;
  const small = `font-family:inherit;font-size:${SIZE.secondary};line-height:1;width:32px;height:32px;flex:none;padding:0;border:none;border-radius:8px;cursor:pointer;background:${C.surface};color:${C.ink}`;
  const row = (l: HearLine): string => {
    if (l.k.startsWith("#")) return `<li data-k="${esc(l.k)}" class="hear-head"><h2 data-content style="margin:26px 0 6px;font-size:${SIZE.body};font-weight:600;color:${C.ink70}">${esc(l.text)}</h2></li>`;
    const note = l.quiet ? HEAR_SILENT : l.theirs ? HEAR_THEIRS : l.src ? "" : HEAR_NOT;
    return `<li data-k="${esc(l.k)}" data-secs="${l.secs}"${l.src ? ` data-src="${esc(l.src)}" data-from="${l.from ?? 0}"${l.to === undefined ? "" : ` data-to="${l.to}"`}` : ""} class="hear-line" style="display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border-radius:${RADIUS.card}">
      <button type="button" data-play aria-label="Play from here" title="Play from here" style="${small}">▶</button>
      <div style="flex:1;min-width:0;padding-top:4px"><div data-content class="hear-text" style="font-size:${SIZE.body};line-height:1.55;color:${l.quiet ? C.ink45 : C.ink}">${esc(l.text)}</div>${note ? `<div style="margin-top:3px;font-size:${SIZE.meta};line-height:1.5;color:${C.ink45}">${note}</div>` : ""}</div>
      <div class="hear-does" style="flex:none;display:flex;gap:6px"><button type="button" data-up aria-label="Move it up" title="Move it up" style="${small}">↑</button><button type="button" data-down aria-label="Move it down" title="Move it down" style="${small}">↓</button><button type="button" data-out style="${quiet}">${HEAR_OUT}</button>${d.trims && l.src && !l.theirs && !l.quiet ? `<button type="button" data-trim aria-expanded="false" style="${quiet}">${TRIM}</button>` : ""}</div>
    </li>`;
  };
  const secsSay = (n: number): string => (n < 60 ? `${n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)} second${n === 1 ? "" : "s"}` : fmt(Math.round(n)));
  const t = d.trims, pauses = t?.pauses.filter((p) => p.lines) ?? [];
  const trims = !t ? "" : `${t.going ? `<div role="status" style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${TRIM_ON}</div>` : t.error ? `<div data-content role="alert" style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${esc(t.error)}</div>` : ""}${pauses.length && !t.going ? `<form method="post" action="/p/${esc(d.projectId)}/film/trim" class="hear-pauses" style="margin:16px 0 0;padding:13px 14px;border-radius:${RADIUS.card};background:${C.surface}"><input type="hidden" name="do" value="pauses"><div style="font-size:${SIZE.body};font-weight:600;color:${C.ink}">${PAUSES_HEAD}</div><div style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${PAUSES_LINE}</div>
      <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><select data-content name="air" aria-label="${PAUSES_PICK}" style="flex:1 1 260px;min-width:0;max-width:460px;box-sizing:border-box;font-family:inherit;font-size:16px;padding:8px 11px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.canvas};color:${C.ink}">${pauses.map((p) => `<option data-content value="${p.air}"${p.air === "0.45" ? " selected" : ""}>${esc(`${p.air ? AIRS.find(([x]) => x === p.air)![1] : TRIM_AS}: ${p.lines} ${p.lines === 1 ? "line" : "lines"}, ${secsSay(Math.abs(p.saves))} ${p.saves < 0 ? "longer" : "shorter"}`)}</option>`).join("")}</select><button type="submit" style="${quiet}">${PAUSES_DO}</button></div></form>` : ""}`;
  return `<style>
    .trim{flex-basis:100%;margin:12px 0 4px;padding:14px;border-radius:${RADIUS.card};background:${C.surface}} .trim-words{display:flex;flex-wrap:wrap;gap:4px 2px;align-items:center;touch-action:manipulation}
    .trim-words button{font-family:inherit;font-size:17px;line-height:1.3;padding:5px 6px;border:none;border-radius:6px;background:transparent;color:${C.ink};cursor:pointer;user-select:none} .trim-words button:hover{background:${C.active}} .trim-words button[aria-pressed="true"]{color:${C.ink45};text-decoration:line-through;background:${C.canvas}}
    .trim-words span{font-size:${SIZE.meta};color:${C.ink45};padding:0 5px;white-space:nowrap} .hear-line{flex-wrap:wrap}
    .hear-line.on{background:${C.surface};box-shadow:inset 0 0 0 1px ${C.ink32}} .hear-line.gone .hear-text{text-decoration:line-through;opacity:.45} .hear-line.gone [data-up],.hear-line.gone [data-down],.hear-line.gone [data-play]{visibility:hidden}
    @media (max-width:640px){.hear-line{flex-wrap:wrap}.hear-line .hear-does{width:100%;padding-left:42px;box-sizing:border-box}}
  </style>
  <div>
    <a href="/p/${esc(d.projectId)}/film?lens=script" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the video</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${HEAR_TITLE}</h1>
    <p style="margin:8px 0 0;max-width:640px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${HEAR_SAYS}${d.lines.some((l) => l.secs && !l.src && !l.quiet) ? ` <span>${HEAR_WAITS}</span>` : ""}</p>
    ${d.says ? `<div data-content role="alert" style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${esc(`Nothing was saved. ${d.says}`)}</div>` : d.problem ? `<div role="alert" style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${HEAR_PROBLEMS[d.problem]}</div>` : d.saved ? `<div role="status" style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}"><span>Saved.</span> <a href="/p/${esc(d.projectId)}/film/script#versions" style="color:${C.ink}">${HEAR_KEPT}</a></div>` : ""}
    <form id="hear" method="post" action="/p/${esc(d.projectId)}/film/hear" style="position:sticky;top:52px;z-index:3;margin:14px 0 0;padding:12px 0;background:${C.canvas};display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <input type="hidden" name="rev" value="${esc(d.rev)}"><input type="hidden" name="order" value="">
      <button type="button" id="hear-all" style="${main}">${HEAR_PLAY}</button>
      <span data-content id="hear-time" style="font-size:${SIZE.secondary};color:${C.ink70};font-variant-numeric:tabular-nums">${fmt(d.lines.reduce((n, l) => n + l.secs, 0))}</span>
      <span style="flex:1"></span>
      <button type="button" id="hear-undo" hidden style="${quiet}">${HEAR_UNDO}</button>
      <button type="submit" id="hear-save" disabled style="${quiet};opacity:.4">${HEAR_SAVE}</button>
    </form>
    ${trims}
    <ol id="hear-list" style="list-style:none;margin:0;padding:0">${d.lines.map(row).join("")}</ol>
  </div>
  <script>(${HEAR_JS})(${JSON.stringify({ play: HEAR_PLAY, pause: HEAR_PAUSE, out: HEAR_OUT, back: HEAR_IN })});
  (() => { const __name = (f) => f, planTrim = ${planTrim.toString()};
  (${TRIM_JS})(${JSON.stringify({ url: `/p/${d.projectId}/film/trim`, worth: WORTH_S, airs: [["", TRIM_AS], ...AIRS], says: TRIM_SAYS, pauses: TRIM_PAUSES, hear: TRIM_HEAR, stop: TRIM_STOP, go: TRIM_DO, back: TRIM_BACK, shut: TRIM_SHUT, order: TRIM_ORDER, not: TRIM_NOT, lost: TRIM_LOST, btn: quiet, main }).replace(/</g, "\\u003c")}, planTrim); })();</script>`;
}

/** Trimming a line, in the page: its words to press, what it will sound like, and sending it. No backticks inside. */
const TRIM_JS = String.raw`function trimPage(say, planTrim) {
    const list = document.getElementById("hear-list"), save = document.getElementById("hear-save"), all = document.getElementById("hear-all");
    let ctx = null, playing = null;
    const el = (tag, set, kids) => { const e = Object.assign(document.createElement(tag), set || {}); for (const k of kids || []) e.append(k); return e; };
    const quiet = () => { if (playing) { const p = playing; playing = null; for (const n of p.nodes) { try { n.stop(); } catch (e) {} } p.done(); } };
    const open = async (row, b) => {
        const had = row.querySelector(".trim");
        if (had) { quiet(); had.remove(); b.setAttribute("aria-expanded", "false"); return; }
        b.disabled = true;
        const d = await fetch(say.url + "?at=" + encodeURIComponent(row.dataset.k)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        b.disabled = false;
        if (row.querySelector(".trim")) return;
        const box = el("div", { className: "trim" });
        b.setAttribute("aria-expanded", "true");
        row.append(box);
        const note = el("div", { className: "trim-note" }); note.setAttribute("role", "status"); note.style.cssText = "margin-top:10px;font-size:14px;line-height:1.5;color:#ECECF1";
        if (!d || d.no) { note.style.marginTop = "0"; note.textContent = d ? d.no : say.lost; note.dataset.content = ""; box.append(note); return; }
        const gone = new Set(d.out), words = el("div", { className: "trim-words" }), air = el("select"), hear = el("button", { type: "button", textContent: say.hear }), go = el("button", { type: "button", textContent: say.go }), back = el("button", { type: "button", textContent: say.back }), less = el("span");
        words.dataset.content = ""; less.dataset.content = ""; less.style.cssText = "font-size:14px;color:#A9A9B4";
        for (const [v, t] of say.airs) air.append(el("option", { value: v, textContent: t, selected: String(d.air === null ? "" : d.air) === v }));
        air.style.cssText = "font-family:inherit;font-size:16px;padding:7px 10px;border-radius:8px;border:1px solid #33333d;background:#0B0B0F;color:#ECECF1";
        hear.style.cssText = say.btn; back.style.cssText = say.btn; go.style.cssText = say.main;
        const first = [...gone].join() + "|" + air.value;
        const airNow = () => (air.value === "" ? null : Number(air.value));
        const plan = () => planTrim(d.said, [...gone], airNow(), d.span, say.worth);
        const show = () => {
            for (const w of words.querySelectorAll("button")) w.setAttribute("aria-pressed", String(gone.has(Number(w.dataset.n))));
            const p = plan(), none = !p.parts.length, same = [...gone].sort((a, b) => a - b).join() + "|" + air.value === first;
            less.textContent = !none && p.saves >= 0.05 ? p.saves.toFixed(1) + " s shorter than you said it" : "";
            go.disabled = none || same; go.style.opacity = go.disabled ? ".4" : "1"; hear.disabled = none; back.hidden = !gone.size && air.value === "";
        };
        let before = null, drag = null, pressed = false;
        d.said.forEach((w, n) => {
            if (w.mark) { words.append(el("span", { textContent: w.t })); return; }
            if (before && w.s - before.e >= 0.5) words.append(el("span", { textContent: (w.s - before.e).toFixed(1) + " s pause" }));
            const k = el("button", { type: "button", textContent: w.t }); k.dataset.n = n; words.append(k); before = w;
        });
        const set = (k, out) => { const n = Number(k.dataset.n); if (out) gone.add(n); else gone.delete(n); quiet(); note.textContent = ""; show(); };
        /* A mouse can be drawn across several; a finger presses each, so the page still scrolls under it. */
        words.addEventListener("pointerdown", (e) => { const k = e.target.closest("button"); if (!k || e.pointerType !== "mouse" || e.button) return; drag = !gone.has(Number(k.dataset.n)); pressed = true; set(k, drag); });
        words.addEventListener("pointerover", (e) => { const k = e.target.closest("button"); if (k && drag !== null && e.buttons & 1) set(k, drag); });
        addEventListener("pointerup", () => { drag = null; });
        words.addEventListener("click", (e) => { const k = e.target.closest("button"); if (!k) return; if (pressed) { pressed = false; return; } set(k, !gone.has(Number(k.dataset.n))); });
        air.addEventListener("change", () => { quiet(); show(); });
        back.addEventListener("click", () => { quiet(); gone.clear(); air.value = ""; show(); });
        let sound = null;
        hear.addEventListener("click", async () => {
            if (playing) { quiet(); return; }
            if (all.textContent !== "Play it all") all.click();
            try {
                ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
                await ctx.resume();
                sound = sound || await ctx.decodeAudioData(await (await fetch(d.src)).arrayBuffer());
            } catch (e) { note.textContent = say.not; return; }
            /* As the machine joins them: a hundredth of a second of each over the next. */
            const X = 0.01, parts = plan().parts, nodes = []; let at = ctx.currentTime + 0.05;
            parts.forEach(([a, b], k) => {
                const s = ctx.createBufferSource(), g = ctx.createGain(), from = at - (k ? X : 0);
                s.buffer = sound; s.connect(g).connect(ctx.destination);
                if (k) { g.gain.setValueAtTime(0, from); g.gain.linearRampToValueAtTime(1, from + X); }
                if (k < parts.length - 1) { g.gain.setValueAtTime(1, from + b - a - X); g.gain.linearRampToValueAtTime(0, from + b - a); }
                s.start(from, a, b - a); nodes.push(s); at = from + b - a;
            });
            hear.textContent = say.stop;
            const mine = { nodes, done: () => { hear.textContent = say.hear; } };
            playing = mine; nodes[nodes.length - 1].onended = () => { if (playing === mine) { playing = null; mine.done(); } };
        });
        go.addEventListener("click", () => {
            quiet();
            if (!save.disabled) { note.textContent = say.order; return; }
            const f = el("form", { method: "post", action: say.url });
            for (const [n, v] of [["do", "line"], ["at", row.dataset.k], ["out", [...gone].join(",")], ["air", air.value]]) f.append(el("input", { type: "hidden", name: n, value: v }));
            document.body.append(f); go.disabled = true; f.submit();
        });
        const shut = el("button", { type: "button", textContent: say.shut }); shut.style.cssText = say.btn; shut.addEventListener("click", () => open(row, b));
        const line = el("div", {}, [el("label", {}, [say.pauses + " ", air]), less]), does = el("div", {}, [hear, go, back, shut]), says = el("div", { textContent: say.says });
        line.style.cssText = "margin-top:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:14px;color:#A9A9B4"; does.style.cssText = "margin-top:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"; says.style.cssText = "margin-bottom:10px;font-size:14px;line-height:1.5;color:#A9A9B4";
        box.append(says, words, line, does, note);
        show();
    };
    list.addEventListener("click", (e) => { const b = e.target.closest("[data-trim]"); if (b) open(b.closest("li"), b); });
    for (const f of document.querySelectorAll(".hear-pauses")) f.addEventListener("submit", (e) => { if (!save.disabled) { e.preventDefault(); let n = f.querySelector("[role=status]"); if (!n) { n = el("div"); n.setAttribute("role", "status"); n.style.cssText = "margin-top:10px;font-size:14px;color:#ECECF1"; f.append(n); } n.textContent = say.order; } });
}`;

/** The page's own script, as text: it runs in the browser and nothing here type-checks it. No backticks inside. */
const HEAR_JS = String.raw`function hearPage(say) {
    const list = document.getElementById("hear-list"), form = document.getElementById("hear"), all = document.getElementById("hear-all"), time = document.getElementById("hear-time"), save = document.getElementById("hear-save"), undo = document.getElementById("hear-undo");
    const was = [...list.children], first = was.map((r) => r.dataset.k).join(" ");
    /* Two players, so the next line is loaded while this one is heard. */
    const players = [new Audio(), new Audio()];
    let on = null, who = 0, began = 0, held = 0, playing = false, tick = 0, ends = Infinity;
    const rows = () => [...list.children].filter((r) => r.dataset.secs && !r.classList.contains("gone"));
    const secs = (r) => Number(r.dataset.secs);
    const clock = (n) => Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
    const total = () => rows().reduce((n, r) => n + secs(r), 0);
    const before = (r) => { let n = 0; for (const x of rows()) {
        if (x === r)
            break;
        n += secs(x);
    } return n; };
    const order = () => [...list.children].filter((r) => !r.classList.contains("gone")).map((r) => r.dataset.k);
    const changed = () => { const c = order().join(" ") !== first; save.disabled = !c; save.style.opacity = c ? "1" : ".4"; undo.hidden = !c; show(); };
    const past = () => (on ? held + (playing ? (performance.now() - began) / 1000 : 0) : 0);
    const show = () => { time.textContent = on ? clock(before(on) + Math.min(past(), secs(on))) + " / " + clock(total()) : clock(total()); };
    const load = (p, r) => { if (!r || !r.dataset.src)
        return; const src = r.dataset.src; if (p.dataset.src !== src) {
        p.dataset.src = src;
        p.preload = "auto";
        p.src = src;
    } const at = Number(r.dataset.from || 0); if (p.readyState)
        p.currentTime = at;
    else
        p.addEventListener("loadedmetadata", () => { p.currentTime = at; }, { once: true }); };
    const stop = () => { held = past(); playing = false; for (const p of players)
        p.pause(); clearInterval(tick); all.textContent = say.play; show(); };
    const start = (r, at = 0) => {
        for (const p of players)
            p.pause();
        on?.classList.remove("on");
        on = r;
        r.classList.add("on");
        const box = r.getBoundingClientRect();
        if (box.top < 140 || box.bottom > innerHeight - 40)
            r.scrollIntoView({ block: "center", behavior: "smooth" });
        held = at;
        began = performance.now();
        playing = true;
        all.textContent = say.pause;
        ends = Infinity;
        const p = players[who = 1 - who];
        if (r.dataset.src) {
            const from = Number(r.dataset.from || 0);
            ends = r.dataset.to ? Number(r.dataset.to) : Infinity;
            load(p, r);
            const go = () => { if (on !== r || !playing)
                return; p.currentTime = from + at; /* The clock starts when it is heard, and not while it is on its way. */ /* The clock starts when it is heard, and not while it is on its way. */ p.play().then(() => { if (on === r)
                began = performance.now(); }).catch(() => { }); };
            if (p.readyState)
                go();
            else {
                began = Infinity;
                p.addEventListener("loadedmetadata", go, { once: true });
                p.addEventListener("error", () => { if (on === r)
                    began = performance.now(); }, { once: true });
            }
        }
        const next = rows()[rows().indexOf(r) + 1];
        load(players[1 - who], next);
        clearInterval(tick);
        tick = window.setInterval(step, 40);
    };
    const step = () => {
        if (!on || !playing)
            return;
        const p = players[who];
        if (on.dataset.src && p.currentTime >= ends)
            p.pause();
        if (began !== Infinity && past() >= secs(on)) {
            const all2 = rows(), next = all2[all2.indexOf(on) + 1];
            if (next)
                start(next);
            else {
                stop();
                on.classList.remove("on");
                on = null;
                held = 0;
                show();
            }
            return;
        }
        show();
    };
    all.addEventListener("click", () => { if (playing)
        stop();
    else if (on && !on.classList.contains("gone"))
        start(on, Math.min(held, Math.max(0, secs(on) - 0.1)));
    else {
        const r = rows()[0];
        if (r)
            start(r);
    } });
    document.addEventListener("keydown", (e) => { if (e.code !== "Space" || /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(e.target.tagName))
        return; e.preventDefault(); all.click(); });
    list.addEventListener("click", (e) => {
        const b = e.target.closest("button"), r = b?.closest("li");
        if (!b || !r)
            return;
        if (b.dataset.play !== undefined) {
            if (on === r && playing)
                stop();
            else
                start(r);
            return;
        }
        if (b.dataset.out !== undefined) {
            const gone = r.classList.toggle("gone");
            b.textContent = gone ? say.back : say.out;
            if (gone && on === r) {
                const was2 = playing;
                stop();
                r.classList.remove("on");
                on = null;
                held = 0;
                void was2;
            }
        }
        /* A line goes past the one beside it, or past a heading into the next section. The first heading stays first. */
        else if (b.dataset.up !== undefined) {
            const p = r.previousElementSibling;
            if (p && p !== list.firstElementChild)
                list.insertBefore(r, p);
        }
        else if (b.dataset.down !== undefined) {
            const n = r.nextElementSibling;
            if (n)
                list.insertBefore(n, r);
        }
        changed();
        b.focus();
    });
    undo.addEventListener("click", () => { stop(); for (const r of was) {
        r.classList.remove("gone");
        const o = r.querySelector("[data-out]");
        if (o)
            o.textContent = say.out;
        list.appendChild(r);
    } on?.classList.remove("on"); on = null; held = 0; changed(); });
    form.addEventListener("submit", () => { stop(); form.elements.namedItem("order").value = order().join(" "); });
}`;
