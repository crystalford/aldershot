/**
 * EVERYTHING IT CAN DO — /manual/all (decision 115): src/guide.ts as a page.
 * The Manual's other half, in the Manual's own look: its bar, a sticky list,
 * one column. Every word about what a thing does is src/guide.ts's, so this
 * page and what a connected chat reads can't disagree.
 *
 * It is for looking something up, so the first thing on it is a box to type
 * in, and an example can be copied with one press.
 */
import type { Ability, AbilityGroup } from "../../guide.ts";
import type { ToolDef } from "../../connect-mcp.ts";
import { FONT_CSS } from "../fontfaces.ts";
import { esc, noDevNotes, page } from "../shell.ts";

export const GUIDE_TITLE = "Everything it can do";
export const GUIDE_INTRO = "Each thing Aldershot can do, what it’s for, and what to write or press. Copy an example into a script and change it.";
export const GUIDE_CHAT = "A chat connected to your account can read all of this, and use it. Ask it what a video could do with.";
export const GUIDE_FIND = "Find something: faces, music, title…";
export const GUIDE_NONE = "Nothing here is called that. It may be something Aldershot can’t do yet.";

const INK = "#ECECF1";

const item = (a: Ability): string => `<article class="gd-item" id="${esc(a.id)}" data-find="${esc(`${a.name} ${a.what} ${a.when ?? ""}`.toLowerCase())}">
  <h3><a href="#${esc(a.id)}" data-content>${esc(a.name)}</a></h3>
  <div class="gd-in${a.see ? " gd-two" : ""}"><div>
    <p data-content>${esc(a.what)}</p>
    ${a.when ? `<p class="gd-dim"><b>When</b> <span data-content>${esc(a.when)}</span></p>` : ""}
    ${a.press ? `<p class="gd-dim"><b>Where</b> <span data-content>${esc(a.press)}</span></p>` : ""}
  </div>${a.see ? `<video class="gd-see" src="/sample/moves/${esc(a.see)}.mp4" poster="/assets/moves/${esc(a.see)}.jpg" muted loop playsinline preload="none" aria-label="${esc(a.name)}"></video>` : ""}</div>
  ${a.write ? `<div class="gd-write"><pre data-content>${esc(a.write)}</pre><button type="button" data-copy>Copy</button></div>` : ""}
</article>`;

const section = (g: AbilityGroup): string => `<section class="gd-group" id="${esc(g.id)}"><h2 data-content>${esc(g.name)}</h2><p class="gd-line" data-content>${esc(g.line)}</p>${g.items.map(item).join("")}</section>`;

export function renderGuide(d: { groups: readonly AbilityGroup[]; tools: readonly ToolDef[]; signedIn: boolean; /** Who, for the bar. */ email?: string | null }): string {
  const tools: AbilityGroup = { id: "chat", name: "From a connected chat", line: "Connect Claude or another chat in Settings and it can do these. It can’t delete, export, record, or run anything that costs money.", items: d.tools.map((t) => ({ id: `tool-${t.name}`, name: t.title, what: t.description })) };
  const groups = [...d.groups, tools];
  const css = `  html{scroll-behavior:smooth}
  @media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
  .gd-wrap a{color:${INK};text-decoration:none}
  a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid ${INK};outline-offset:2px}
  .gd-bar{display:flex;align-items:center;gap:18px;height:52px;padding:0 24px;border-bottom:1px solid rgba(255,255,255,0.06);font-size:13px;color:rgba(236,236,241,0.6)}
  .gd-wrap{${d.signedIn ? "" : "max-width:1440px;margin:0 auto;padding:clamp(28px,5vw,60px) clamp(16px,4vw,28px) 100px;"}display:grid;grid-template-columns:190px minmax(0,1fr);gap:56px}
  .gd-nav{margin-left:-10px;position:sticky;top:calc(24px + var(--way-back,0px));align-self:start;display:flex;flex-direction:column;gap:1px;font-size:13px}
  .gd-wrap .gd-nav a{padding:5px 10px;border-radius:6px;color:rgba(236,236,241,0.62)}
  .gd-nav a:hover{background:#18181D;color:${INK}}
  .gd-wrap h1{margin:0;font-weight:700;font-size:clamp(34px,5.4vw,52px);line-height:1.02;letter-spacing:-0.035em}
  .gd-find{width:100%;margin-top:22px;font:inherit;font-size:15px;padding:12px 15px;border-radius:10px;border:none;background:#18181D;color:${INK};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.12)}
  .gd-find::placeholder{color:rgba(236,236,241,0.6)}
  .gd-group{margin-top:56px;scroll-margin-top:20px}
  .gd-group h2{margin:0;font-size:26px;font-weight:700;letter-spacing:-0.025em}
  .gd-line{margin:8px 0 0;max-width:620px;font-size:14.5px;line-height:1.6;color:rgba(236,236,241,0.6)}
  .gd-item{margin-top:12px;padding:16px 18px;border-radius:12px;background:#141418;scroll-margin-top:20px}
  .gd-item:target{box-shadow:inset 0 0 0 1px rgba(236,236,241,0.28)}
  .gd-item h3{margin:0;font-size:16px;font-weight:600}
  .gd-item p{margin:7px 0 0;max-width:640px;font-size:14px;line-height:1.6;color:rgba(236,236,241,0.8)}
  .gd-item p.gd-dim{font-size:13px;color:rgba(236,236,241,0.58)}
  .gd-dim b{font-weight:600;color:rgba(236,236,241,0.8);margin-right:5px}
  .gd-two{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:20px;align-items:start}
  .gd-see{width:100%;aspect-ratio:16/9;border-radius:9px;background:#000;object-fit:cover;margin-top:7px}
  .gd-write{position:relative;margin-top:12px}
  .gd-write pre{margin:0;padding:12px 74px 12px 14px;border-radius:9px;background:#0E0E11;font-family:'IBM Plex Mono',monospace;font-size:12px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;color:rgba(236,236,241,0.82)}
  .gd-write button{position:absolute;top:8px;right:8px;font:inherit;font-size:12px;font-weight:600;padding:5px 10px;border-radius:6px;border:none;background:rgba(236,236,241,0.1);color:${INK};cursor:pointer}
  .gd-none{margin-top:26px;font-size:14px;color:rgba(236,236,241,0.6)}
  [hidden]{display:none!important}
  @media (max-width:900px){.gd-wrap{grid-template-columns:minmax(0,1fr);gap:0}.gd-nav{display:none}}
  @media (max-width:680px){.gd-two{grid-template-columns:minmax(0,1fr)}.gd-bar{padding:0 16px}}
`;
  const main = `<div class="gd-wrap">
  <nav class="gd-nav" aria-label="${GUIDE_TITLE}"><a href="/manual">How Aldershot works</a>${groups.map((g) => `<a href="#${esc(g.id)}" data-content>${esc(g.name)}</a>`).join("")}</nav>
  <main style="min-width:0">
    <h1>${GUIDE_TITLE}</h1>
    <p class="gd-line" style="font-size:16px;color:rgba(236,236,241,0.76)">${GUIDE_INTRO}</p>
    <p class="gd-line">${GUIDE_CHAT}</p>
    <input class="gd-find" type="search" aria-label="${GUIDE_FIND}" placeholder="${GUIDE_FIND}" autocomplete="off"/>
    <p class="gd-none" hidden>${GUIDE_NONE}</p>
    ${groups.map(section).join("")}
  </main>
</div>
<script type="module">
const all = [...document.querySelectorAll(".gd-item")], groups = [...document.querySelectorAll(".gd-group")], box = document.querySelector(".gd-find"), none = document.querySelector(".gd-none");
const find = () => {
  const words = box.value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  for (const a of all) a.hidden = !words.every((w) => a.dataset.find.includes(w));
  for (const g of groups) g.hidden = ![...g.querySelectorAll(".gd-item")].some((a) => !a.hidden);
  none.hidden = groups.some((g) => !g.hidden);
};
box.addEventListener("input", find);
document.addEventListener("click", async (e) => {
  const b = e.target.closest && e.target.closest("[data-copy]");
  if (!b) return;
  try { await navigator.clipboard.writeText(b.previousElementSibling.textContent); b.textContent = "Copied"; } catch { b.textContent = "Select it"; }
  setTimeout(() => { b.textContent = "Copy"; }, 1600);
});
/* A loop plays while it is on screen, and not for somebody who asked for less movement: then it has its controls. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches, see = new IntersectionObserver((es) => es.forEach((x) => (x.isIntersecting ? x.target.play().catch(() => {}) : x.target.pause())), { threshold: 0.4 });
document.querySelectorAll(".gd-see").forEach((v) => (still ? v.setAttribute("controls", "") : see.observe(v)));
</script>
`;
  /* Signed in, it is a page of the app like any other (decision 186). */
  if (d.signedIn) return page({ title: `${GUIDE_TITLE} · Aldershot`, view: "room", at: null, screenLabel: "Guide", email: d.email ?? null }, `<style>${css}</style>${main}`);
  return noDevNotes(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${GUIDE_TITLE} · Aldershot</title>
<meta name="description" content="${GUIDE_INTRO}"/>
<link rel="alternate" type="text/markdown" href="/manual/all.md"/>
<style>${FONT_CSS}</style>
<style>
  *,*::before,*::after{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#101013;color:${INK};font-family:'Instrument Sans',sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip}
  a{color:${INK};text-decoration:none}
${css}</style></head>
<body>
<div class="gd-bar"><a href="/" aria-label="Aldershot home" style="font-weight:600;font-size:15.5px;letter-spacing:-0.01em">aldershot</a>${d.signedIn ? `<a href="/">Projects</a><a href="/footage">Footage</a><a href="/make">New</a>` : `<span style="flex:1"></span><a href="/signin">Sign in</a>`}</div>
${main}</body></html>`);
}
