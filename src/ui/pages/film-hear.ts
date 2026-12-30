/**
 * LISTENING TO THE WORDS (src/film-hear.ts, decision 193): the film's lines in
 * order, played as voice and pauses with nothing to look at, and moved and
 * taken out here before there is anything to render.
 *
 * Nothing is saved until Save: an order is tried by listening to it, so what
 * plays is the list as it stands on the page.
 */
import { HEAR_PROBLEMS, type HearLine, type HearProblem } from "../../film-hear.ts";
import { fmt } from "../../rules.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const HEAR_TITLE = "Listen to the words";
export const HEAR_SAYS = "The whole film as voice and pauses, with nothing to look at. Move a line or take it out, and listen again. The film changes when you save, and every line that stays keeps its pictures and its recording.";
export const HEAR_PLAY = "Play it all", HEAR_PAUSE = "Pause", HEAR_SAVE = "Save this order", HEAR_UNDO = "Start over", HEAR_OUT = "Take it out", HEAR_IN = "Put it back", HEAR_NOT = "Not recorded yet", HEAR_WAITS = "A line you haven’t recorded is quiet for as long as it takes to say.", HEAR_SILENT = "Nothing is said", HEAR_THEIRS = "From their clip", HEAR_KEPT = "The film as it was is kept with its earlier versions.";

export interface HearPage { projectId: string; title: string; rev: string; lines: HearLine[]; problem?: HearProblem; /** Why the script couldn't be put this way round, in its own words. */ says?: string; saved?: boolean }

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
      <div class="hear-does" style="flex:none;display:flex;gap:6px"><button type="button" data-up aria-label="Move it up" title="Move it up" style="${small}">↑</button><button type="button" data-down aria-label="Move it down" title="Move it down" style="${small}">↓</button><button type="button" data-out style="${quiet}">${HEAR_OUT}</button></div>
    </li>`;
  };
  return `<style>
    .hear-line.on{background:${C.surface};box-shadow:inset 0 0 0 1px ${C.ink32}} .hear-line.gone .hear-text{text-decoration:line-through;opacity:.45} .hear-line.gone [data-up],.hear-line.gone [data-down],.hear-line.gone [data-play]{visibility:hidden}
    @media (max-width:640px){.hear-line{flex-wrap:wrap}.hear-line .hear-does{width:100%;padding-left:42px;box-sizing:border-box}}
  </style>
  <div style="max-width:820px">
    <a href="/p/${esc(d.projectId)}/film?lens=script" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the film</a>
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
    <ol id="hear-list" style="list-style:none;margin:0;padding:0">${d.lines.map(row).join("")}</ol>
  </div>
  <script>(${HEAR_JS})(${JSON.stringify({ play: HEAR_PLAY, pause: HEAR_PAUSE, out: HEAR_OUT, back: HEAR_IN })});</script>`;
}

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
