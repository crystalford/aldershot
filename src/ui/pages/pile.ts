/**
 * A PILE, SORTED (src/pile.ts, decision 78): two pages.
 *
 * The first takes everything somebody has. The second is one pile: what is in
 * it, what sorting it costs before it is asked for, and then the script on the
 * left to change, with everything that isn't in it on the right. Cards are
 * flat, as on the page for changing a script; a kind's colour is on its count
 * and nowhere else (the owner, 25 Dec: "the ones with the left side corner
 * accents that is not our design aesthetic"). Every passage of the pile is on that page somewhere.
 *
 * Not in the canvas, which starts from a sentence, footage or a script.
 */
import { ACCENT, accentBg, C, FONT, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { centsSay } from "../../said-find.ts";
import { cueLine, cutPile, putOf, sortCost, writeCost, type Clip, type Cut, type Passage } from "../../pile.ts";
import { finished, pileBeside, pileCut, pileOn, PILE_PROBLEMS, scriptOfPile, working, type Pile, type PileCard, type PileWork } from "../../pile-store.ts";
import { PILE_ACCEPT } from "../../pile-read.ts";
import { TOLD_FIRST } from "../../film-wide.ts";
import { whenSays } from "./home-projects.ts";

export const PILE = {
  head: "Sort a pile into a film",
  says: "Put in everything you have for one film: research, notes, old drafts, a storyboard, a list of links. Claude sorts it into a script, with each clip on the line it goes with, and keeps the rest beside it.",
  drop: "Drop files here",
  choose: "Choose files",
  kinds: "Word, PDF, text, web pages and spreadsheets",
  paste: "Or paste anything",
  start: "Put it in the pile",
  more: "Add more",
  before: "Your piles",
  sort: "Sort it",
  sortSays: "Your words stay as you wrote them. Claude only says where each piece goes. Anything it can’t place is shown to you.",
  key: "Sorting runs on your own Claude key, and there isn’t one on your account yet.",
  keyGo: "Add it in Settings",
  done: "This one is already a finished script:",
  doneSays: "It can be used as it is. There’s nothing to sort and nothing to pay.",
  doneGo: "Use it as it is",
  sorting: "Claude is sorting it",
  writing: "Claude is writing a first draft",
  wait: "A big pile takes a few minutes. You can close this page and come back.",
  script: "The script",
  none: "There’s no script in here yet, only notes",
  noneSays: "Claude can write a first draft from them, for you to change. It uses what’s in your notes and nothing else, and marks what still needs checking.",
  write: "Write a first draft",
  again: "Write a new draft from the notes instead",
  againSays: "Your own words stay here too, and you can switch between the two.",
  yours: "Your own words",
  draft: "Claude’s draft",
  draftSays: "Claude wrote this from your notes. Anything marked [check: …] isn’t in them. Fix or remove each mark before you make the film.",
  make: "Make it a film",
  title: "What it’s called",
  into: "Or put it into a film you have",
  intoGo: "See what changes",
  empty: "Everything in the pile is in the script.",
  put: "Add to the script",
  putDone: "Added",
  same: "Start again with the same pile",
  sameSays: "Makes a new pile with the same things in it, so you can add to it or sort it again. This one stays.",
  away: "Put this pile away",
  back: "Put away. Bring it back",
  off: "Leave out",
  on: "Put back",
  rests: "What each paragraph comes from",
  restsNot: "Nothing in your notes",
} as const;
export const PILE_GROUPS = {
  check: { name: "To check", says: "Your notes say these need checking, or two of them disagree.", tint: ACCENT.red },
  left: { name: "Not placed", says: "Claude couldn’t tell where these go.", tint: null },
  clips: { name: "Clips without a line", says: "Add one, then move it under the words it goes with.", tint: ACCENT.cyan },
  sources: { name: "Facts and sources", says: "Where things in the film come from.", tint: ACCENT.green },
  notes: { name: "Your plans", says: "Notes on how to make it. None of this is said in the film.", tint: ACCENT.violet },
  same: { name: "Other versions", says: "Earlier wording of lines that are in the script.", tint: null },
} as const;
export const PILE_STATES: Record<PileCard["state"], string> = { waiting: "Not sorted yet", working: "Being sorted", sorted: "Sorted", written: "Draft written" };

const say = `font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}`, small = `font-size:${SIZE.meta};line-height:1.6;color:${C.ink45}`;
const strong = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:10px 17px;border-radius:${RADIUS.button};border:none;background:${C.ink};color:${C.canvas};cursor:pointer`;
const quiet = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border-radius:${RADIUS.button};border:none;background:transparent;color:${C.ink};box-shadow:inset 0 0 0 1px ${C.ink32};cursor:pointer`;
const link = `font-family:inherit;font-size:${SIZE.secondary};padding:4px 0;border:none;background:none;color:${C.ink70};text-decoration:underline;text-underline-offset:3px;cursor:pointer`;
const field = `display:block;box-sizing:border-box;width:100%;padding:12px 14px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.surface};color:${C.ink};font-family:inherit;font-size:16px;line-height:1.6`;
const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const wordsIn = (t: string): number => t.split(/\s+/).filter(Boolean).length;
const post = (id: string, what: string, inner: string, style = ""): string => `<form method="post" action="/pile/${esc(id)}" style="margin:0;${style}"><input type="hidden" name="do" value="${what}">${inner}</form>`;

/** Files dropped or chosen, or words pasted: one box, the same on both pages. */
function box(action: string, hidden: string, button: string, rows: number): string {
  return `<form method="post" action="${action}" enctype="multipart/form-data" id="pile-box" style="margin:0">${hidden}
    <label id="pile-drop" style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:${rows > 5 ? "40px 20px" : "22px 20px"};border-radius:${RADIUS.card};border:1.5px dashed ${C.ink32};background:${C.surface};text-align:center;cursor:pointer">
      <span style="font-size:${rows > 5 ? "20px" : SIZE.body};font-weight:600">${PILE.drop}</span>
      <span style="${say}">or <span style="color:${C.ink};text-decoration:underline;text-underline-offset:3px">${PILE.choose.toLowerCase()}</span></span>
      <span style="${small}">${PILE.kinds}</span>
      <input type="file" name="files" id="pile-files" multiple accept="${PILE_ACCEPT}" style="position:absolute;width:1px;height:1px;opacity:0">
      <span id="pile-names" data-content style="font-size:${SIZE.secondary};line-height:1.6;color:${ACCENT.cyan};overflow-wrap:anywhere"></span>
    </label>
    <label for="pile-paste" style="display:block;margin:16px 0 6px;font-size:${SIZE.secondary};font-weight:600">${PILE.paste}</label>
    <textarea id="pile-paste" name="text" rows="${rows}" style="${field};resize:vertical"></textarea>
    <button type="submit" style="${strong};margin-top:12px">${button}</button>
  </form>${BOX_SCRIPT}`;
}
/* Files dropped anywhere on the box are chosen. A paste out of a chat or a web page keeps its links and headings, which a plain box would drop. */
const BOX_SCRIPT = `<script>(() => {
  const drop = document.getElementById("pile-drop"), files = document.getElementById("pile-files"), names = document.getElementById("pile-names"), paste = document.getElementById("pile-paste");
  const show = () => { names.textContent = [...files.files].map((f) => f.name).join(", "); };
  files.addEventListener("change", show);
  for (const e of ["dragenter", "dragover"]) drop.addEventListener(e, (v) => { v.preventDefault(); drop.style.borderColor = "${ACCENT.cyan}"; });
  for (const e of ["dragleave", "drop"]) drop.addEventListener(e, (v) => { v.preventDefault(); drop.style.borderColor = ""; });
  drop.addEventListener("drop", (v) => { if (!v.dataTransfer.files.length) return; const t = new DataTransfer(); for (const f of [...files.files, ...v.dataTransfer.files]) t.items.add(f); files.files = t.files; show(); });
  const block = /^(P|DIV|H[1-6]|LI|UL|OL|TABLE|TR|BLOCKQUOTE|PRE|HR|SECTION|ARTICLE)$/;
  const words = (n) => {
    if (n.nodeType === 3) return n.nodeValue.replace(/\\s+/g, " ");
    if (n.nodeType !== 1 || /^(STYLE|SCRIPT|BUTTON|SVG)$/i.test(n.tagName)) return "";
    if (n.tagName === "BR") return "\\n";
    if (n.tagName === "TABLE") { const rows = [...n.querySelectorAll("tr")].map((r) => "| " + [...r.children].map((c) => [...c.childNodes].map(words).join("").replace(/\\s+/g, " ").replace(/\\|/g, "/").trim()).join(" | ") + " |"); return "\\n\\n" + rows.join("\\n") + "\\n\\n"; }
    const inside = [...n.childNodes].map(words).join("");
    if (n.tagName === "A" && /^https?:/i.test(n.href)) return inside.trim() && inside.trim() !== n.href ? "[" + inside.trim() + "](" + n.href + ")" : n.href;
    if (n.tagName === "LI") return "\\n- " + inside.trim();
    if (/^H[1-6]$/.test(n.tagName)) return "\\n\\n" + "#".repeat(Number(n.tagName[1])) + " " + inside.trim() + "\\n\\n";
    return block.test(n.tagName) ? "\\n\\n" + inside.trim() + "\\n\\n" : inside;
  };
  paste.addEventListener("paste", (e) => {
    const html = e.clipboardData.getData("text/html");
    if (!/<a\\s|<table|<h[1-6]/i.test(html)) return;
    const t = words(new DOMParser().parseFromString(html, "text/html").body).replace(/[ \\t]+\\n/g, "\\n").replace(/\\n{3,}/g, "\\n\\n").trim();
    if (!t) return;
    e.preventDefault();
    paste.setRangeText(t, paste.selectionStart, paste.selectionEnd, "end");
  });
})();</script>`;

export function renderPiles(d: { piles: PileCard[]; problems?: string[]; text?: string; into?: { id: string; title: string } | null }): string {
  return `<div class="piles" style="max-width:760px;margin:0 auto">
    <h1 style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${PILE.head}</h1>
    <div style="margin:8px 0 22px;${say}">${PILE.says}</div>
    ${problems(d.problems)}
    ${box("/pile", d.into ? `<input type="hidden" name="for" value="${esc(d.into.id)}">` : "", PILE.start, 8)}
    ${d.piles.length ? `<section style="margin-top:44px"><h2 style="margin:0 0 12px;font-size:${SIZE.body};font-weight:600">${PILE.before}</h2>${d.piles.map((p) => `<a href="/pile/${esc(p.id)}" style="display:flex;gap:14px;align-items:baseline;justify-content:space-between;flex-wrap:wrap;padding:14px 16px;margin-top:8px;border-radius:${RADIUS.card};background:${C.surface};color:${C.ink};text-decoration:none"><span data-content style="font-size:${SIZE.body};font-weight:600;overflow-wrap:anywhere">${esc(p.title)}</span><span style="${small}"><span style="color:${p.state === "waiting" ? C.ink45 : p.state === "working" ? ACCENT.cyan : ACCENT.green}">${PILE_STATES[p.state]}</span><span data-content>, ${count(p.things, "thing")} in it, ${esc(whenSays(p.at))}</span></span></a>`).join("")}</section>` : ""}
  </div>`;
}
const problems = (p: string[] = []): string => (p.length ? `<div data-content role="alert" class="pile-problems" style="margin:0 0 16px;padding:12px 16px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.secondary};line-height:1.6">${p.map((x) => `<div data-content>${esc(x)}</div>`).join("")}</div>` : "");

export interface PilePageData { pile: Pile; key: boolean; films: Array<{ id: string; title: string }>; view: PileWork | null; problems?: string[]; away?: boolean; now?: number }

const cost = (c: { about: number; most: number }): string => `${centsSay(c.about)[0].toUpperCase()}${centsSay(c.about).slice(1)} on your Claude key, and never more than ${centsSay(c.most).replace(/^about /, "")}.`;
const button = (d: PilePageData, work: PileWork, label: string, style: string, price: string): string =>
  d.key ? post(d.pile.id, work, `<div style="display:flex;gap:12px 16px;align-items:center;flex-wrap:wrap"><button type="submit" style="${style}">${label}</button><span data-content class="pile-cost" style="${say}">${price}</span></div>`) : `<div style="${say}">${PILE.key} <a href="/settings" style="color:${C.ink}">${PILE.keyGo}</a></div>`;

export function renderPile(d: PilePageData): string {
  const p = d.pile, at = d.now ?? Date.now();
  const top = `<a href="/pile" style="font-size:${SIZE.secondary};color:${C.ink70}">‹ ${PILE.before}</a>
    <h1 data-content style="margin:14px 0 0;font-size:26px;line-height:1.25;font-weight:600;overflow-wrap:anywhere">${esc(p.title)}</h1>`;
  const foot = `<div style="margin-top:44px;padding-top:18px;border-top:1px solid ${C.hairline}">${p.sorted || p.written ? `${post(p.id, "same", `<button type="submit" style="${link}">${PILE.same}</button>`)}<div style="${small};margin-bottom:10px">${PILE.sameSays}</div>` : ""}${post(p.id, d.away ? "back" : "away", `<button type="submit" style="${link}">${d.away ? PILE.back : PILE.away}</button>`)}</div>`;
  const why = problems([...(p.why ? [p.why] : []), ...(p.doing && !working(p, at) ? [PILE_PROBLEMS.stopped] : []), ...(d.problems ?? [])]);
  const spent = p.usd ? `<div data-content class="pile-spent" style="${small};margin-top:6px">This has cost ${esc(centsSay(p.usd))} so far, on your Claude key.</div>` : "";
  if (working(p, at)) {
    const m = Math.floor((at - (p.askedAt ?? at)) / 60_000);
    return `<div class="pile" style="max-width:760px;margin:0 auto">${top}<div role="status" id="pile-working" style="margin-top:26px;padding:26px 24px;border-radius:${RADIUS.card};background:${C.surface}"><div style="display:flex;align-items:center;gap:10px;font-size:20px;font-weight:600"><span style="flex:none;width:8px;height:8px;border-radius:50%;background:${ACCENT.cyan};animation:blip 1.1s ease-in-out infinite"></span>${p.doing === "write" ? PILE.writing : PILE.sorting}</div><div style="margin-top:6px;${say}">${PILE.wait}</div>${m ? `<div data-content style="margin-top:6px;${small}">${count(m, "minute")} so far</div>` : ""}</div><script>setTimeout(() => location.reload(), 5000);</script></div>`;
  }
  if (!p.sorted && !p.written && p.scripts.sort === undefined) return `<div class="pile" style="max-width:760px;margin:0 auto">${top}<div style="height:18px"></div>${why}${spent}${unsorted(d)}${foot}</div>`;
  return sorted(d, top, why, spent, foot);
}

function unsorted(d: PilePageData): string {
  const p = d.pile, on = pileOn(p), cut = cutPile(on), whole = finished(p);
  const things = p.docs.map((x, i) => {
    const n = cutPile([x]).links.length;
    return `<div class="pile-doc" style="display:flex;gap:14px;align-items:center;justify-content:space-between;padding:12px 0;border-top:1px solid ${C.hairline};opacity:${x.off ? 0.5 : 1}"><div style="min-width:0"><div data-content style="font-size:${SIZE.body};line-height:1.5;overflow-wrap:anywhere">${esc(x.name)}</div><div data-content style="${small}">${[count(wordsIn(x.text), "word"), n ? count(n, "link") : ""].filter(Boolean).join(", ")}</div></div>${post(p.id, x.off ? "on" : "off", `<input type="hidden" name="i" value="${i}"><button type="submit" style="${link};white-space:nowrap">${x.off ? PILE.on : PILE.off}</button>`, "flex:none")}</div>`;
  });
  return `${whole ? `<div class="pile-whole" style="margin:16px 0;padding:18px 20px;border-radius:${RADIUS.card};background:${C.surface}"><div style="font-size:${SIZE.body};line-height:1.5">${PILE.done} <span data-content style="font-weight:600">${esc(whole.name)}</span></div><div style="margin:4px 0 12px;${say}">${PILE.doneSays}</div>${post(p.id, "asis", `<button type="submit" style="${strong}">${PILE.doneGo}</button>`)}</div>` : ""}
    <div style="padding:2px 18px;border-radius:${RADIUS.card};background:${C.surface}">${things.join("").replace(`border-top:1px solid ${C.hairline};`, "")}</div>
    ${on.length ? `<div style="margin-top:20px">${button(d, "sort", PILE.sort, whole ? quiet : strong, esc(cost(sortCost(on, cut))))}<div style="margin-top:10px;${small}">${PILE.sortSays}</div></div>` : ""}
    <details style="margin-top:30px"><summary style="cursor:pointer;font-size:${SIZE.secondary};font-weight:600">${PILE.more}</summary><div style="margin-top:12px">${box(`/pile/${esc(p.id)}`, `<input type="hidden" name="do" value="add">`, PILE.start, 5)}</div></details>`;
}

/** One thing beside the script: its words, where it was, and a press that puts it in. */
function item(words: string, from: string, put: string | null, more = ""): string {
  return `<div class="pile-item" style="padding:11px 0;border-top:1px solid ${C.hairline}"><div data-content style="font-size:${SIZE.secondary};line-height:1.55;overflow-wrap:anywhere;white-space:pre-line">${esc(words)}</div>${more}<div style="display:flex;gap:10px;justify-content:space-between;align-items:baseline;margin-top:3px"><span data-content style="${small};overflow-wrap:anywhere">${esc(from)}</span>${put ? `<button type="button" data-put="${esc(put)}" style="${link};flex:none;font-size:${SIZE.meta}">${PILE.put}</button>` : ""}</div></div>`;
}
/** A count, as the app's badge: the kind's colour as its text on that colour faint, or plain. */
const badge = (n: number, tint: string | null): string => `<span data-content style="flex:none;padding:2px 7px;border-radius:${RADIUS.pill};font-family:${FONT.mono};font-size:${SIZE.meta};font-weight:500;background:${tint ? accentBg(tint) : C.pill};color:${tint ?? C.ink70}">${n}</span>`;
const group = (k: keyof typeof PILE_GROUPS, rows: string[], open = false): string => (rows.length ? `<details class="pile-group" data-group="${k}"${open ? " open" : ""} style="margin-top:10px;padding:0 18px;border-radius:${RADIUS.card};background:${C.surface}"><summary style="list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 0;font-size:${SIZE.body};font-weight:600"><span>${PILE_GROUPS[k].name}</span>${badge(rows.length, PILE_GROUPS[k].tint)}</summary><div style="${small};margin:-6px 0 10px">${PILE_GROUPS[k].says}</div>${rows.join("")}</details>` : "");

function sorted(d: PilePageData, top: string, why: string, spent: string, foot: string): string {
  const p = d.pile, cut: Cut = pileCut(p), docs = pileOn(p), view: PileWork = d.view === "sort" && (p.sorted || p.scripts.sort !== undefined) ? "sort" : p.written ? "write" : "sort", script = scriptOfPile(p, view), beside = pileBeside(p);
  const from = (x: Passage): string => [docs[x.doc]?.name ?? "", x.under].filter(Boolean).join(", ");
  const by = (id: string): Passage => cut.passages[Number(id.slice(1)) - 1];
  const put = (v: string): string | null => (script.trim() ? v : null), plainRow = (x: Passage): string => item(x.text, from(x), put(putOf(x, cut)));
  const clip = (c: Clip): string => item(`${c.what}${c.link === null ? "" : `\n${cut.links[c.link]}`}`, from(by(c.from)), put(cueLine(c, cut)));
  const groups = beside
    ? [
        group("check", beside.check.map((c) => item(c.p.text, from(c.p), null, c.why ? `<div data-content style="margin-top:4px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${esc(c.why)}</div>` : "")), true),
        group("left", beside.left.map(plainRow), true),
        group("clips", beside.clips.map(clip), true),
        group("sources", beside.sources.map(plainRow)),
        group("notes", beside.notes.map(plainRow)),
        group("same", beside.same.map((x) => item(x.p.text, from(x.p), put(putOf(x.p, cut))))),
      ].join("")
    : "";
  const rests = view === "write" && p.written ? `<details class="pile-rests" style="margin-top:10px;padding:0 16px;border-radius:${RADIUS.card};background:${C.surface}"><summary style="cursor:pointer;padding:13px 0;font-size:${SIZE.secondary};font-weight:600">${PILE.rests}</summary>${p.written.scenes.flatMap((s) => s.paragraphs).map((x) => `<div style="padding:11px 0;border-top:1px solid ${C.hairline}"><div data-content style="font-size:${SIZE.secondary};line-height:1.55">${esc(x.text.length > 160 ? `${x.text.slice(0, 159)}…` : x.text)}</div>${x.from.length ? x.from.map((id) => `<div data-content style="${small};margin-top:5px;padding-left:12px;color:${C.ink45}">${esc(by(id).text.length > 220 ? `${by(id).text.slice(0, 219)}…` : by(id).text)}</div>`).join("") : `<div style="font-size:${SIZE.meta};margin-top:5px;color:${C.ink45}">${PILE.restsNot}</div>`}</div>`).join("")}</details>` : "";
  const both = p.written && (p.sorted?.sections.length || p.scripts.sort) ? `<div style="display:flex;gap:18px;margin:14px 0 0">${(["sort", "write"] as const).map((v) => `<a href="/pile/${esc(p.id)}?v=${v}" ${v === view ? 'aria-current="page"' : ""} style="font-size:${SIZE.secondary};padding-bottom:5px;text-decoration:none;color:${v === view ? C.ink : C.ink45};${v === view ? `box-shadow:0 2px 0 ${C.ink}` : ""}">${v === "sort" ? PILE.yours : PILE.draft}</a>`).join("")}</div>` : "";
  const money = esc(cost(writeCost(docs, cut)));
  if (!script.trim()) {
    return `<div class="pile" style="max-width:760px;margin:0 auto">${top}${spent}<div style="height:18px"></div>${why}
      <div class="pile-none" style="padding:20px;border-radius:${RADIUS.card};background:${C.surface}"><div style="font-size:20px;font-weight:600">${PILE.none}</div><div style="margin:6px 0 14px;${say}">${PILE.noneSays}</div>${button(d, "write", PILE.write, strong, money)}</div>
      <div style="margin-top:22px">${groups}</div>${foot}</div>`;
  }
  const name = `display:block;margin:16px 0 6px;font-size:${SIZE.secondary};font-weight:600`, claim = (view === "write" ? p.written?.claim : p.sorted?.claim) ?? "";
  const n = p.sorted && view === "sort" ? p.sorted.sections.reduce((a, s) => ({ l: a.l + s.lines.length, c: a.c + s.lines.reduce((m, x) => m + x.clips.length, 0) }), { l: 0, c: 0 }) : null;
  return `<div class="pile" style="max-width:1080px;margin:0 auto">${top}
    ${n ? `<div data-content class="pile-says" style="margin-top:8px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${count(n.l, "passage")} of yours in the script, in ${count(p.sorted!.sections.length, "part")}, with ${count(n.c, "clip")}.</div>` : ""}${spent}${both}
    <div style="height:16px"></div>${why}
    <div style="display:flex;gap:28px;flex-wrap:wrap;align-items:flex-start">
      <div style="flex:1 1 440px;min-width:0">
        ${view === "write" ? `<div style="${say};margin-bottom:12px">${PILE.draftSays}</div>` : ""}
        <form method="post" action="/film/new" id="pile-film" style="margin:0"><input type="hidden" name="pile" value="${esc(p.id)}"><input type="hidden" name="which" value="${view}"><input type="hidden" name="told" value="${TOLD_FIRST}"><input type="hidden" name="claim" value="${esc(claim)}">
          <label for="pile-script" style="${name};margin-top:0">${PILE.script}</label>
          <textarea id="pile-script" name="script" data-content required rows="26" style="${field};resize:vertical">${esc(script)}</textarea>
          <label for="pile-title" style="${name}">${PILE.title}</label>
          <input id="pile-title" name="title" type="text" data-content required maxlength="140" value="${esc(p.title)}" style="${field}">
          <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin-top:16px"><button type="submit" style="${strong}">${PILE.make}</button></div>
          ${d.films.length ? `<div style="margin-top:20px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label for="pile-into" style="${say}">${PILE.into}</label><select id="pile-into" name="into" data-content style="flex:1 1 180px;min-width:0;max-width:100%;font-family:inherit;font-size:16px;padding:8px 10px;border-radius:${RADIUS.button};border:1px solid ${C.hairline};background:${C.canvas};color:${C.ink}">${d.films.map((f) => `<option data-content value="${esc(f.id)}"${f.id === p.projectId ? " selected" : ""}>${esc(f.title)}</option>`).join("")}</select><button type="submit" formaction="/pile/${esc(p.id)}" name="do" value="into" style="${quiet}">${PILE.intoGo}</button></div>` : ""}
        </form>
      </div>
      <div style="flex:1 1 340px;min-width:0">${groups || (beside ? `<div style="${say}">${PILE.empty}</div>` : "")}${rests}
        ${!p.written && p.sorted ? `<div style="margin-top:26px"><div style="font-size:${SIZE.secondary};font-weight:600;margin-bottom:4px">${PILE.again}</div><div style="${small};margin-bottom:10px">${PILE.againSays}</div>${button(d, "write", PILE.write, quiet, money)}</div>` : ""}
      </div>
    </div>${foot}</div>${WORK_SCRIPT.replace("PILE_ID", esc(p.id)).replace("PILE_WHICH", view)}`;
}
/* The script kept as it is changed, and a thing beside it put in where the cursor is, on a line of its own. */
const WORK_SCRIPT = `<script>(() => {
  const box = document.getElementById("pile-script"); let t = 0;
  const keep = () => { clearTimeout(t); t = 0; const f = new FormData(); f.set("do", "save"); f.set("which", "PILE_WHICH"); f.set("script", box.value); return fetch("/pile/PILE_ID", { method: "POST", body: f, keepalive: box.value.length < 20000 }); };
  box.addEventListener("input", () => { clearTimeout(t); t = setTimeout(keep, 900); });
  addEventListener("pagehide", () => { if (t) keep(); });
  for (const b of document.querySelectorAll("[data-put]")) b.addEventListener("click", () => {
    const v = box.value, at = box.selectionStart || v.length, next = v.indexOf("\\n\\n", at), end = next < 0 ? v.length : next, cue = b.dataset.put.startsWith("[");
    box.setRangeText((cue ? "\\n" : "\\n\\n") + b.dataset.put, end, end, "select");
    box.focus(); b.textContent = "${PILE.putDone}"; b.disabled = true; keep();
  });
})();</script>`;
