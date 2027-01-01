/**
 * HAVING A VOICE READ A FILM (src/film-voiced.ts, decision 199): who reads it,
 * how its names are said, and the lines, each to be heard and read over again.
 */
import { refOf, type ReadLine, type Say } from "../../film-voiced.ts";
import { AURA, nameOf, type Reader, type VoiceOffered } from "../../voice-makers.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const READ_TITLE = "Have a voice read it", READ_SAYS = "Every line you haven’t recorded, read out. Put right how the names are said first, since a name said wrong is wrong in every line it’s in. Lines you’ve recorded stay as they are unless you ask for the voice there, and your recording can always be put back.";
export const READ_WHO = "Who reads it", READ_TRY = "Hear it", READ_TRY_LINE = "This is how I would read your video.";
export const READ_NAMES = "How to say the names", READ_NAMES_SAYS = "These are the names in your script. Listen to each, and where it’s wrong, write it the way it sounds. Coble might be “KOH-bull”. Only the voice sees what you write here: the words on screen stay as they are.";
export const READ_NO_NAMES = "There are no names in this script. Add any word the voice gets wrong.", READ_ADD = "Another word it gets wrong", READ_SAVE = "Save the voice and the names", READ_HOW = "Say it like";
export const READ_LINES = "The lines", READ_AGAIN = "Read it again", READ_USE = "Use this voice", READ_BACK = "Put my recording back", READ_ALL_BACK = "Put all my recordings back", READ_NO_KEY = "You can also use a voice from your own ElevenLabs account, your own cloned voice among them.", READ_KEY = "Add your key in Settings";
export const READ_IS = { none: "Not read yet", old: "Read before you changed the line, the voice or a name", read: "Read", yours: "Your recording" } as const;
export const everyButton = (n: number): string => (n === 1 ? "Use this voice for the 1 line left" : `Use this voice for all ${n} lines`);
export const readButton = (n: number): string => (n === 1 ? "Read 1 line" : `Read ${n} lines`);

export interface ReadPage {
  projectId: string; reader: Reader; voices: VoiceOffered[]; hasKey: boolean; /** Their voices couldn't be asked for, and why. */ voicesWhy?: string;
  names: Array<{ word: string; lines: number }>; says: Say[]; lines: ReadLine[]; left: number; /** What reading them comes to, in words. */ price: string | null; /** Having the voice on the lines they recorded as well. */ every?: { n: number; price: string | null } | null; going: string | null; failed: string | null; problem?: string;
}

export function renderRead(d: ReadPage): string {
  const quiet = `flex:none;font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:7px 12px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.pill};color:${C.ink}`;
  const main = `font-family:inherit;font-size:${SIZE.body};font-weight:600;padding:10px 18px;border-radius:${RADIUS.button};border:none;cursor:pointer;background:${C.ink};color:${C.canvas}`;
  const field = `min-width:0;font-family:inherit;font-size:${SIZE.secondary};padding:8px 10px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};border:none`;
  const at = `/p/${esc(d.projectId)}/film/voiced`, h2 = (t: string) => `<h2 style="margin:34px 0 0;font-size:${SIZE.body};font-weight:600">${t}</h2>`, p = (t: string) => `<p style="margin:6px 0 0;max-width:640px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">${t}</p>`;
  const opt = (v: string, name: string, sample = "") => { const on = `${d.reader.maker}|${d.reader.voice}` === v; return `<option data-content value="${esc(v)}"${sample ? ` data-sample="${esc(sample)}"` : ""}${on ? " selected" : ""}>${esc(name)}</option>`; };
  const missing = d.reader.maker === "elevenlabs" && !d.voices.some((v) => v.id === d.reader.voice);
  const known = new Map(d.says.map((s) => [s.word.toLowerCase(), s.how])), named = new Set(d.names.map((n) => n.word.toLowerCase()));
  const words = [...d.names, ...d.says.filter((s) => !named.has(s.word.toLowerCase())).map((s) => ({ word: s.word, lines: 0 }))];
  const word = (w: { word: string; lines: number }): string => `<li class="say-row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid ${C.hairline}">
      <input type="hidden" name="word" value="${esc(w.word)}">
      <span style="flex:1 1 180px;min-width:0"><span data-content style="font-size:${SIZE.body}">${esc(w.word)}</span>${w.lines > 1 ? ` <span data-content style="font-size:${SIZE.meta};color:${C.ink45}">in ${w.lines} lines</span>` : ""}</span>
      <input name="how" maxlength="80" value="${esc(known.get(w.word.toLowerCase()) ?? "")}" placeholder="${READ_HOW}" aria-label="${READ_HOW}" style="${field};flex:1 1 180px">
      <button type="button" data-hear="${esc(w.word)}" style="${quiet}">${READ_TRY}</button></li>`;
  const line = (l: ReadLine): string => `<li style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid ${C.hairline}">
      <div style="flex:1 1 300px;min-width:0"><div data-content style="font-size:${SIZE.body};line-height:1.55">${esc(l.text)}</div><div style="margin-top:3px;font-size:${SIZE.meta};color:${C.ink45}">${READ_IS[l.is]}</div></div>
      ${l.src ? `<button type="button" data-src="${esc(l.src)}" style="${quiet}">${READ_TRY}</button>` : ""}
      ${l.is === "read" && !d.going ? `<button type="submit" name="line" value="${esc(refOf(l))}" style="${quiet}">${READ_AGAIN}</button>` : ""}${l.is === "yours" && !d.going ? `<button type="submit" name="line" value="${esc(refOf(l))}" style="${quiet}">${READ_USE}</button>` : ""}${l.under && !d.going ? `<button type="submit" name="back" value="${esc(refOf(l))}" style="${quiet}">${READ_BACK}</button>` : ""}</li>`;
  return `<div>
    <a href="/p/${esc(d.projectId)}/film?lens=script" style="font-size:${SIZE.secondary};color:${C.ink70};text-decoration:none">‹ Back to the video</a>
    <h1 style="margin:10px 0 0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${READ_TITLE}</h1>
    ${p(READ_SAYS)}
    ${d.problem ?? d.failed ? `<div data-content role="alert" style="margin-top:12px;max-width:640px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}">${esc((d.problem ?? d.failed)!)}</div>` : ""}
    <p id="read-said" role="status" style="margin:0;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink}"></p>

    <form method="post" action="${at}" style="margin:0">
    ${h2(READ_WHO)}
    <div style="margin:10px 0 0;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <select id="read-voice" name="voice" aria-label="${READ_WHO}" style="${field};flex:0 1 320px">
        <optgroup label="Aldershot">${AURA.map((v) => opt(`aldershot|${v}`, nameOf(v))).join("")}</optgroup>
        ${d.voices.length || missing ? `<optgroup label="Your ElevenLabs">${missing ? opt(`elevenlabs|${d.reader.voice}`, d.reader.name) : ""}${d.voices.map((v) => opt(`elevenlabs|${v.id}`, v.name, v.sample ?? "")).join("")}</optgroup>` : ""}
      </select>
      <button type="button" id="read-try" style="${quiet}">${READ_TRY}</button>
    </div>
    ${d.voicesWhy ? p(`<span data-content>${esc(d.voicesWhy)}</span>`) : !d.hasKey ? p(`${READ_NO_KEY} <a href="/settings#sk-elevenlabs" style="color:${C.ink}">${READ_KEY}</a>`) : ""}

    ${h2(READ_NAMES)}
    ${p(words.length ? READ_NAMES_SAYS : READ_NO_NAMES)}
      <ul style="list-style:none;margin:8px 0 0;padding:0">${words.map(word).join("")}
        <li class="say-row" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 0"><input name="word" maxlength="80" placeholder="${READ_ADD}" aria-label="${READ_ADD}" style="${field};flex:1 1 180px"><input name="how" maxlength="80" placeholder="${READ_HOW}" aria-label="${READ_HOW}" style="${field};flex:1 1 180px"><button type="button" data-hear="" style="${quiet}">${READ_TRY}</button></li></ul>
      <button type="submit" name="do" value="save" style="${quiet};margin-top:6px">${READ_SAVE}</button>

    ${h2(READ_LINES)}
    ${d.going ? p(`<span data-content>${esc(d.going)}</span>`) : d.left ? `<div style="margin:12px 0 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><button type="submit" name="do" value="read" style="${main}"><span data-content>${readButton(d.left)}</span></button><span data-content style="font-size:${SIZE.secondary};color:${C.ink70}">${esc(`${d.reader.name}${d.price ? `, ${d.price}` : ""}`)}</span></div>` : ""}
    ${!d.going && (d.every || d.lines.some((l) => l.under)) ? `<div style="margin:12px 0 0;display:flex;gap:12px;align-items:center;flex-wrap:wrap">${d.every ? `<button type="submit" name="do" value="every" style="${quiet}"><span data-content>${everyButton(d.every.n)}</span></button>${d.every.price ? `<span data-content style="font-size:${SIZE.secondary};color:${C.ink70}">${esc(d.every.price)}</span>` : ""}` : ""}${d.lines.some((l) => l.under) ? `<button type="submit" name="do" value="back" style="${quiet}">${READ_ALL_BACK}</button>` : ""}</div>` : ""}
    <ul style="list-style:none;margin:8px 0 0;padding:0">${d.lines.map(line).join("")}</ul>
    </form>
  </div>
  <script>(${READ_JS})(${JSON.stringify({ url: `/p/${d.projectId}/film/voiced/hear`, line: READ_TRY_LINE })});</script>`;
}

/** Hearing a voice, a name or a line. The page's own script, as text. No backticks inside. */
const READ_JS = String.raw`function readPage(cfg) {
    const player = new Audio(), said = document.getElementById("read-said"), pick = document.getElementById("read-voice");
    const play = async (b, get) => {
        const was = b.textContent;
        b.disabled = true;
        b.textContent = "One moment…";
        said.textContent = "";
        /* The page brings itself up to date while lines come in (film-live.ts), and not under something being listened to. */
        document.body.dataset.pulling = "1";
        const over = () => { delete document.body.dataset.pulling; };
        player.onended = player.onpause = player.onerror = over;
        try {
            const src = await get();
            if (src) { player.src = src; await player.play(); } else over();
        } catch (e) { over(); said.textContent = "It couldn’t be played. Try again in a minute."; }
        b.disabled = false;
        b.textContent = was;
    };
    const ask = async (text) => {
        const r = await fetch(cfg.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: text, voice: pick.value, name: pick.selectedOptions[0].textContent }) });
        const j = await r.json();
        if (!j.src) said.textContent = j.error || "It couldn’t be played. Try again in a minute.";
        return j.src;
    };
    document.getElementById("read-try").onclick = (e) => play(e.currentTarget, async () => pick.selectedOptions[0].dataset.sample || ask(cfg.line));
    for (const b of document.querySelectorAll("[data-hear]")) b.onclick = () => {
        const row = b.closest(".say-row"), text = row.querySelector("[name=how]").value.trim() || row.querySelector("[name=word]").value.trim();
        if (text) play(b, () => ask(text));
    };
    for (const b of document.querySelectorAll("[data-src]")) b.onclick = () => play(b, async () => b.dataset.src);
}`;
