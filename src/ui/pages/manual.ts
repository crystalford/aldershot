/**
 * THE MANUAL — design/canvas/Manual.dc.html, "How Aldershot works": how the
 * product explains itself to a person, chapter by chapter, with two of its
 * examples live on the three sample vlogs.
 *
 * Public, like the landing (`/manual`): it is where the landing's "Read how it
 * works" goes, and it is no use behind a sign-in to somebody deciding whether
 * to sign in. A full document rather than the app shell, as the canvas draws
 * it — its own bar, a sticky list of chapters, one column.
 *
 * THE TWO LIVE EXAMPLES:
 *   - Rules make the cut: the four seed rules over the fourteen moments,
 *     cut by src/rules.ts — the engine every cut in the product is made by —
 *     on the server, for all sixteen ways the four switches can be set. The
 *     page only picks which one to show, so it can't show a cut the engine
 *     wouldn't make. All on is the sample cut: 8 of 14, 5:59.
 *   - Ask what you said: the canvas's own stand-in search over the
 *     transcripts (src/sample-vlogs.ts), sent as its source.
 *
 * WHERE IT SAYS LESS THAN THE CANVAS, because the build doesn't do it yet,
 * every cut at a sentence or a list item (the `strings` check holds what is
 * left to the canvas's words, and SIGNED_OFF names each trimmed paragraph):
 *   - generated pictures: no price, no "could be generated" in a plan, no
 *     budgets card, a "Planned" way to fill a shot, no cue sheet;
 *   - Ways to tell a scene: the chapter is marked Planned — the devices the
 *     canvas pitches are not built here, except the two the player already
 *     plays (a held shot, words that move);
 *   - the package: no ledger of what was left out;
 *   - "a reel of what it did" at the end of a direction.
 */

import { esc, noDevNotes, page } from "../shell.ts";
import { GUIDE_TITLE } from "./guide.ts";
import { FONT_CSS } from "../fontfaces.ts";
import { compute, fmt, type Rule } from "../../rules.ts";
import { SAMPLE_CLIPS, SAMPLE_DAY, SAMPLE_SEED, SAMPLE_STRANDS, SAMPLE_SYN, SAMPLE_TRANSCRIPTS, searchLines } from "../../sample-vlogs.ts";

const INK = "#ECECF1";
const GREEN = "#5EC98F";
const WORK = "#6F8CFF";
const REC = "#EF5B4F";
const ROSE = "#E3A29B";
const SCOL: Record<string, string> = { A: "#D8CFB8", B: "#8FA3B8", C: "#9A8FD0" };

export interface ManualData {
  /** Who is signed in, for the bar. */
  email?: string | null;
  /** Signed in: the bar has the app's three places. Signed out: Sign in and Start a film. */
  signedIn: boolean;
  /** The person's monthly limit for generated things, in dollars; the default for a visitor. */
  limitUsd: number;
}

const CHAPTERS: Array<[string, string]> = [
  ["start", "Start with a sentence"], ["room", "One room"], ["direct", "Direct it"], ["rules", "Rules make the cut"], ["ask", "Ask what you said"],
  ["shots", "Every shot is a choice"], ["tell", "Ways to tell a scene"], ["scout", "Scout"], ["voice", "Your voice"], ["out", "Before it goes out"],
  ["cost", "What it costs"], ["promises", "What it promises"],
];

const KINDS: Array<[string, string, number]> = [
  ["Essay", "An argument, researched and planned as a video you can play from the first minute.", 1],
  ["Cut", "Your recordings, cut down by rules you can read.", 1],
  ["Shorts", "Vertical clips from the strongest moments, each with why.", 1],
  ["React", "Their video, your answers. Scout finds the original and links it.", 0.55],
  ["Story", "Built from what you’ve said across months of recordings.", 0.55],
  ["Supercut", "Every time you said a thing, in order.", 0.55],
];

const DIRECT_STEPS: Array<[string, string, string]> = [
  ["You say it", "One sentence, typed or said. A look, a source, a scene, a budget — or all of them at once.", "rgba(236,236,241,0.6)"],
  ["It plans", "The steps it would take, which shots each touches, and what it costs against your limit.", WORK],
  ["It works", "Scout finds and Sketch draws, while you keep going.", WORK],
  ["You look", "Approve what you like right in the video; redo the rest.", GREEN],
];

const WAYS: Array<[string, string, string, string]> = [
  ["Yours", "Free", "You on camera, from your phone, your own files and documents. Always first when you have it.", "rgba(236,236,241,0.6)"],
  ["Found", "Free", "Scout’s finds from archives and libraries — linked, credited, checked for use.", "rgba(236,236,241,0.6)"],
  ["Drawn", "On your Claude key", "Diagrams, counters, timelines and words on screen, drawn in code from real numbers.", "rgba(236,236,241,0.6)"],
  ["Generated", "Planned", "For moments made to be felt, or to depict what’s being said. Drawn, painted or photoreal, and always labelled. Over a claim, labelled a depiction.", "#B9C6FF"],
];

/* The canvas's devices. Built means built HERE: the player holds a shot, and tells a line in words that move. */
const DEVICES: Array<[string, boolean]> = [
  ["Held", true], ["Montage", true], ["Countdown", false], ["Glitch", false], ["Telemetry beeps", false], ["Words that move", true], ["Side by side", false],
  ["Archive reveal", false], ["Read it on screen", true], ["Speed ramp", true], ["Cut to music", true], ["Match cut", false], ["Cutaways", true], ["Let it breathe", true], ["One-frame flash", false],
];

const SCOUT: Array<[string, string, string, string, string]> = [
  ["Linked", GREEN, "none", "Found, checked, credited on screen when it plays. It plays from its own source.", ""],
  ["A ghost", "transparent", `inset 0 0 0 1.5px ${ROSE}`, "Found but not cleared, or not found yet. It sits in the video, visibly, and can’t go out until it’s settled.", ""],
  ["Traced", WORK, "none", "Followed back to where it first appeared — the programme, the paper, the date.", ""],
  ["Nothing backs this", ROSE, "none", "A real answer. The claim stays flagged on screen until something does, or you cut it.", ""],
];

const PKG: Array<[string, string]> = [
  ["The timeline", "A file Premiere and Resolve open: every shot in order, your voice under it, a marker on each."],
  ["The markers", "The same markers for Resolve, which imports them separately."],
  ["Captions", "A subtitle file timed to the words."],
  ["Credits", "Everyone whose footage it uses, in order."],
  ["Receipts", "Each claim and what backs it — for viewers too."],
];

const PROMISES: Array<[string, string]> = [
  ["It won’t leave old edits behind.", "Change a rule and the cut is rebuilt from scratch, so nothing from the old version hangs around."],
  ["AI doesn’t decide where cuts land.", "The AI suggests what should happen. Ordinary code works out the exact timing, and every edit is checked before you see it."],
  ["No scores or percentages.", "You get Strong, Worth a look or Long shot instead — with the reason."],
  ["It tells you when nothing backs a claim.", "If no source is found, it says so. It never swaps in something that’s only close."],
  ["Your footage is processed once.", "You pay to process a video once. Editing after that is free."],
  ["Deleting can be undone for 30 days.", "Rules switch off instead of disappearing, and anything you remove can be restored for 30 days."],
  ["It won’t hide a partial failure.", "If part of a job fails, it tells you which part. It never reports the job as done."],
  ["Your own pictures come first.", "Then your documents, then what Scout finds, then generated pictures, always labelled, and labelled as a depiction next to a claim."],
  ["It won’t download what it shouldn’t.", "Clips from other platforms are linked and credited, never downloaded or stored."],
  ["It writes in your voice.", "Picking a format like “documentary” shapes the structure, not how the lines sound. Where you’ve said something yourself, your wording is used."],
];

// ── the rules example ────────────────────────────────────────────────────

export interface RulesState {
  len: string;
  what: string;
  strip: Array<{ flex: string; bg: string; ring: string; title: string }>;
  rules: Array<{ effect: string; on: boolean }>;
  note: string;
}

/**
 * One setting of the four switches, cut by the product's engine. `off` has a
 * bit set for each rule switched off, in the seed's order.
 */
export function rulesState(off: number): RulesState {
  const rules: Rule[] = SAMPLE_SEED.map((r, i) => ({ ...r, on: !(off & (1 << i)) }));
  const R = compute(rules, { set: { CLIPS: SAMPLE_CLIPS, STRANDS: SAMPLE_STRANDS } });
  const kept = R.rows.filter((r) => r.kind === "clip"), gaps = R.rows.filter((r) => r.voice), outN = R.st.filter((c) => !c.in).length;
  return {
    len: fmt(R.secs),
    what: `${kept.length} of ${SAMPLE_CLIPS.length} moments${gaps.length ? ` · ${gaps.length} spaces to camera` : ""}`,
    strip: R.rows.map((r) => ({
      flex: String(r.secs),
      bg: r.voice ? "transparent" : SCOL[r.moment?.src ?? "A"],
      ring: r.voice ? `inset 0 0 0 1.5px ${REC}` : "none",
      title: r.voice ? "You, to camera" : `${SAMPLE_DAY[r.moment?.src ?? "A"]} ${r.moment?.ts ?? ""}`,
    })),
    rules: rules.map((r) => {
      let effect = "Off — doing nothing";
      if (r.on) {
        if (r.kind === "keep") effect = `Keeps ${R.st.filter((c) => c.in && c.byId === r.id).length} moments`;
        else if (r.kind === "drop") effect = `Takes out ${R.st.filter((c) => !c.in && c.dropId === r.id).length}`;
        else if (r.kind === "order") effect = "Runs one thread at a time";
        else if (r.kind === "gap") effect = gaps.length ? `${gaps.length} spaces for you` : "No spaces while it runs as it happened";
      }
      return { effect, on: r.on };
    }),
    note: `${outN} moments left out, each with the rule that left it out. ${off === 0 ? "Switch off the first rule and almost nothing is kept — it’s doing most of the choosing." : "The sample cut is unchanged — this only plays with a copy."}`,
  };
}

// ── the ask example ──────────────────────────────────────────────────────

const STOP = new Set("the a an and of to in on it my me i about what when where did do you your is was".split(" "));
/** The canvas's question, less the words that would match everything. */
export const askTerms = (q: string) => q.trim().split(/\s+/).filter((w) => !STOP.has(w.toLowerCase())).join(" ");

export function askAnswer(q: string): { line: string; hits: Array<{ when: string; pre: string; mid: string; post: string }> } {
  const t = askTerms(q), hits = t ? searchLines(SAMPLE_TRANSCRIPTS, SAMPLE_SYN, t, "meaning") : [];
  return {
    line: !q.trim() ? "Type anything you might have said." : hits.length ? `${hits.length === 1 ? "Once" : `${hits.length} times`} across the three vlogs:` : "Nothing close to that in the three vlogs.",
    hits: hits.slice(0, 6).map((h) => ({ when: `${SAMPLE_DAY[h.src]} ${h.line.t}`, pre: h.pre.length > 60 ? "…" + h.pre.slice(-60) : h.pre, mid: h.mid, post: h.post.length > 80 ? h.post.slice(0, 80) + "…" : h.post })),
  };
}

const hitRow = (h: { when: string; pre: string; mid: string; post: string }) =>
  `<div class="mn-row" style="display:flex;gap:14px;align-items:baseline;padding:8px 10px;border-radius:8px;animation:mnIn .2s ease both"><span data-content style="flex:none;width:96px;font-size:12px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">${esc(h.when)}</span><span style="flex:1;min-width:0;font-size:15px;line-height:1.45;color:rgba(236,236,241,0.75)"><span data-content>${esc(h.pre)}</span><span data-content style="color:${INK};background:rgba(111,140,255,0.2);border-radius:3px;padding:0 2px">${esc(h.mid)}</span><span data-content>${esc(h.post)}</span></span></div>`;

const stripCell = (b: RulesState["strip"][number]) =>
  `<div title="${esc(b.title)}" style="flex:${b.flex};min-width:3px;border-radius:2px;background:${b.bg};box-shadow:${b.ring};transition:flex .35s ease"></div>`;

/** The page's script: the sixteen cuts as data, the search as its own source. */
function manualScript(): string {
  const states = Array.from({ length: 1 << SAMPLE_SEED.length }, (_, off) => rulesState(off));
  const data = { states, transcripts: SAMPLE_TRANSCRIPTS, syn: SAMPLE_SYN, day: SAMPLE_DAY, stop: [...STOP], green: GREEN };
  return `<script type="application/json" id="mn-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script type="module">
const __name = (f) => f;
const D = JSON.parse(document.getElementById("mn-data").textContent);
const searchLines = ${searchLines.toString()};
const q = (s) => document.querySelector(s);
const esc = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/* Rules make the cut: a switch picks which of the sixteen cuts to show. */
let off = 0;
const paint = () => {
  const s = D.states[off];
  q("#mn-len").textContent = s.len;
  q("#mn-what").textContent = s.what;
  q("#mn-note").textContent = s.note;
  q("#mn-strip").innerHTML = s.strip.map((b) => '<div title="' + esc(b.title) + '" style="flex:' + b.flex + ';min-width:3px;border-radius:2px;background:' + b.bg + ';box-shadow:' + b.ring + ';transition:flex .35s ease"></div>').join("");
  document.querySelectorAll("[data-rule]").forEach((row) => {
    const i = Number(row.dataset.rule), r = s.rules[i];
    row.style.opacity = r.on ? "1" : "0.6";
    row.querySelector("[data-effect]").textContent = r.effect;
    const sw = row.querySelector("[data-switch]");
    sw.setAttribute("aria-checked", r.on ? "true" : "false");
    sw.style.background = r.on ? D.green : "rgba(236,236,241,0.16)";
    sw.firstElementChild.style.left = r.on ? "19px" : "3px";
  });
};
document.querySelectorAll("[data-switch]").forEach((sw) => sw.addEventListener("click", () => { off ^= 1 << Number(sw.closest("[data-rule]").dataset.rule); paint(); }));
/* Ask what you said. */
const input = q("#mn-q"), line = q("#mn-line"), hits = q("#mn-hits");
const stop = new Set(D.stop);
const ask = () => {
  const v = input.value, t = v.trim().split(/\\s+/).filter((w) => !stop.has(w.toLowerCase())).join(" ");
  const found = t ? searchLines(D.transcripts, D.syn, t, "meaning") : [];
  line.textContent = !v.trim() ? "Type anything you might have said." : found.length ? (found.length === 1 ? "Once" : found.length + " times") + " across the three vlogs:" : "Nothing close to that in the three vlogs.";
  hits.innerHTML = found.slice(0, 6).map((h) => {
    const pre = h.pre.length > 60 ? "…" + h.pre.slice(-60) : h.pre, post = h.post.length > 80 ? h.post.slice(0, 80) + "…" : h.post;
    return '<div class="mn-row" style="display:flex;gap:14px;align-items:baseline;padding:8px 10px;border-radius:8px;animation:mnIn .2s ease both"><span style="flex:none;width:96px;font-size:12px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">' + esc(D.day[h.src] + " " + h.line.t) + '</span><span style="flex:1;min-width:0;font-size:15px;line-height:1.45;color:rgba(236,236,241,0.75)">' + esc(pre) + '<span style="color:#ECECF1;background:rgba(111,140,255,0.2);border-radius:3px;padding:0 2px">' + esc(h.mid) + "</span>" + esc(post) + "</span></div>";
  }).join("");
};
input.addEventListener("input", ask);
document.querySelectorAll("[data-chip]").forEach((c) => c.addEventListener("click", () => { input.value = c.dataset.chip; ask(); }));
</script>`;
}

export function renderManual(d: ManualData): string {
  const demo = rulesState(0);
  const answer = askAnswer("money");
  const card = "border-radius:12px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)";
  const ch = (id: string, n: number, h: string, body: string, state = "") =>
    `<section id="${id}" class="mn-ch"><div class="mn-n">${n}</div><h2 class="mn-h">${h}</h2>${state ? `<div style="margin-top:8px;font-size:12.5px;font-weight:600;color:#B9C6FF">${state}</div>` : ""}${body}</section>`;
  const p = (t: string, style = "") => `<p class="mn-p"${style ? ` style="${style}"` : ""}>${t}</p>`;
  const quiet = "font-size:13.5px;color:rgba(236,236,241,0.6)";
  const button = (href: string, label: string, primary: boolean) =>
    `<a href="${href}" style="font-size:13px;font-weight:600;padding:9px 15px;border-radius:8px;${primary ? `background:${INK};color:#101013` : "box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2)"}">${label}</a>`;

  const css = `  html{scroll-behavior:smooth}
  .mn-wrap a{color:${INK};text-decoration:none}
  a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid ${INK};outline-offset:2px}
  input::placeholder{color:rgba(236,236,241,0.5)}
  @keyframes mnIn{from{opacity:0;transform:translateY(3px)}to{opacity:1;transform:none}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
  .mn-wrap{display:grid;grid-template-columns:190px minmax(0,1fr);gap:56px}
  .mn-nav{margin-left:-10px;position:sticky;top:calc(24px + var(--way-back,0px));align-self:start;display:flex;flex-direction:column;gap:1px}
  .mn-wrap .mn-nav a{display:flex;gap:8px;font-size:13px;padding:5px 10px;border-radius:6px;color:rgba(236,236,241,0.62)}
  .mn-nav a:hover{background:#18181D;color:${INK}}
  .mn-ch{margin-top:72px;scroll-margin-top:24px}
  .mn-n{font-size:12.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)}
  .mn-h{margin:6px 0 0;font-weight:700;font-size:clamp(26px,3.4vw,34px);line-height:1.1;letter-spacing:-0.03em}
  .mn-p{margin:14px 0 0;max-width:620px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.72)}
  .mn-try{display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:600;padding:3px 9px;border-radius:99px;background:rgba(111,140,255,0.14);color:#B9C6FF}
  .mn-cols{display:grid;grid-template-columns:1fr 1.6fr 1fr;gap:8px}
  .mn-ways{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
  .mn-row:hover{background:#18181D}
  @media (max-width:900px){.mn-wrap{grid-template-columns:1fr;gap:0}.mn-nav{display:none}}
  @media (max-width:680px){.mn-cols,.mn-ways{grid-template-columns:1fr}}
`;
  const main = `  <div style="${d.signedIn ? "" : "max-width:1440px;margin:0 auto;padding:clamp(32px,6vw,72px) clamp(16px,4vw,28px) 100px"}">
    <div class="mn-wrap">
      <nav class="mn-nav" aria-label="Chapters">
        <div style="font-size:12px;font-weight:600;color:rgba(236,236,241,0.6);padding:0 10px 8px">The manual</div>
        ${CHAPTERS.map(([id, name], i) => `<a href="#${id}"><span style="width:18px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">${i + 1}</span>${name}</a>`).join("")}
      </nav>
      <div style="min-width:0">
        <div style="font-size:13px;color:rgba(236,236,241,0.6)">The manual</div>
        <h1 style="margin:8px 0 0;font-weight:700;font-size:clamp(38px,6vw,60px);line-height:1;letter-spacing:-0.04em">How Aldershot works</h1>
        ${p("You say what you’re making. Aldershot plans the video, goes through the footage you have, finds what’s missing, and puts it together. You decide; it shows you why it did each thing. If it can check a fact, it checks it — and if it can’t find a source, it tells you.", "font-size:17px;max-width:640px;color:rgba(236,236,241,0.78)")}
        ${p("Two of the examples below are live — the same engine as the Studio, running on the sample vlogs.", "font-size:13.5px;color:rgba(236,236,241,0.6)")}

        <p style="margin:18px 0 0"><a href="/manual/all" style="display:inline-block;font-size:13.5px;font-weight:600;padding:9px 15px;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2)">${GUIDE_TITLE}</a></p>

        ${ch("start", 1, "Start with a sentence", `
          ${p("New is where you say what you want to make, in your own words — “a twenty-minute essay about NASA as a medium”, “cut my three vlogs about moving down to six minutes”. Aldershot reads it as one of six kinds and opens the right project. Attach footage and it reads that too.")}
          <div style="margin-top:20px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px">
            ${KINDS.map(([name, what, op]) => `<div style="${card};padding:14px 15px;opacity:${op}"><div style="font-size:14px;font-weight:600">${name}</div><div style="margin-top:4px;font-size:12.5px;line-height:1.5;color:rgba(236,236,241,0.6)">${what}</div></div>`).join("")}
          </div>`)}

        ${ch("room", 2, "One room, three columns", `
          ${p("A project opens in the Studio. Whatever you’re making, the room is the same: on the left you talk to it; in the middle is the work, top to bottom; on the right is what’s playing now — or a take, when you’re recording.")}
          <div class="mn-cols" style="margin-top:20px">
            <div style="${card};padding:14px"><div style="font-size:12px;font-weight:600;color:rgba(236,236,241,0.6)">Left</div><div style="margin-top:6px;font-size:14px;font-weight:600">The conversation</div><div style="margin-top:6px;font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.6)">Say a change or ask a question — typed, or held-mic. Aldershot proposes things here too, one at a time, with the one it recommends marked.</div></div>
            <div style="border-radius:12px;background:#141418;padding:14px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.18)"><div style="font-size:12px;font-weight:600;color:rgba(236,236,241,0.6)">Middle</div><div style="margin-top:6px;font-size:14px;font-weight:600">The work</div><div style="margin-top:6px;font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.6)">The video or the cut, top to bottom, with its tabs across the top. Click any picture to change that shot; click any moment to play from it.</div>
              <div style="margin-top:10px;display:flex;flex-direction:column;gap:4px"><div style="font-size:12px;line-height:1.5"><span style="font-weight:600">An essay:</span> <span style="color:rgba(236,236,241,0.6)">Video · To do · Script · Argument · Rules</span></div><div style="font-size:12px;line-height:1.5"><span style="font-weight:600">A cut:</span> <span style="color:rgba(236,236,241,0.6)">Cut · Words · Footage · Shorts · Rules</span></div></div></div>
            <div style="${card};padding:14px"><div style="font-size:12px;font-weight:600;color:rgba(236,236,241,0.6)">Right</div><div style="margin-top:6px;font-size:14px;font-weight:600">Now</div><div style="margin-top:6px;font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.6)">The player, with the words as they’re said. When you record, it becomes the take — the line to say, a countdown, and whether it fit.</div></div>
          </div>
          ${p("There is no timeline. Every shot is a picture and a sentence; cutting a word cuts the video.", quiet)}`)}

        ${ch("direct", 3, "Direct it, and let it work", `
          <!-- The canvas's paragraph without its second sentence, whose plan card lists "which moments could be generated and what that costs". -->
          ${p("The quickest way is one button: <b>Fill the video</b>. Say go, and keep working. When the crew is back, it walks you through what came back one shot at a time: <b>Keep it</b>, <b>Another</b>, or <b>Skip</b>. Each scene does the same on a smaller scale: it tells you the one thing it needs, with one button for it.")}
          ${p("The conversation follows you. Open a scene, or one of its shots, and what you say is about that scene: “fill it”, “what does this scene need?”, “make it painted, NASA footage wherever it exists” all stay inside it. A small tag above the box says which scene you’re talking about; close it, or say “the whole video”, to go wider.")}
          ${p("You don’t have to do it shot by shot. Give Aldershot a direction the way you’d give it to an editor — “make act two feel like an old documentary, NASA footage wherever it exists, a painted depiction for Kepler’s dream” — and it answers with a plan: the steps, which shots, what it costs. Press Go and carry on with anything else while the crew works through it, with the list beside the conversation showing where it’s up to.")}
          <div style="${card};margin-top:20px;padding:16px 18px">
            ${DIRECT_STEPS.map(([name, what, dot], i) => `<div style="display:flex;gap:12px;align-items:baseline;padding:8px 0;${i ? "border-top:1px solid rgba(255,255,255,0.05)" : ""}"><span style="flex:none;width:8px;height:8px;border-radius:50%;background:${dot};transform:translateY(-1px)"></span><span style="flex:none;width:110px;font-size:13.5px;font-weight:600">${name}</span><span style="flex:1;font-size:13px;line-height:1.5;color:rgba(236,236,241,0.65)">${what}</span></div>`).join("")}
          </div>`)}

        ${ch("rules", 4, "Rules make the cut", `
          ${p("A cut from your footage isn’t stored. It’s made fresh from a few plain sentences every time one changes. Switch one off and everything it did comes back; say a new one and it joins the list. When two disagree, the later one wins — and every moment says which rule put it there.")}
          <div style="${card};margin-top:20px;padding:18px">
            <div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap"><span class="mn-try">Try it · switch a rule</span><span id="mn-len" data-content style="margin-left:auto;font-size:26px;font-weight:600;font-variant-numeric:tabular-nums">${demo.len}</span><span id="mn-what" data-content style="font-size:13px;color:rgba(236,236,241,0.6)">${demo.what}</span></div>
            <div id="mn-strip" style="margin-top:12px;display:flex;gap:2px;height:12px">${demo.strip.map(stripCell).join("")}</div>
            <div style="margin-top:14px;display:flex;flex-direction:column;gap:6px">
              ${SAMPLE_SEED.map((r, i) => `<div data-rule="${i}" style="display:flex;gap:12px;align-items:center;padding:10px 12px;border-radius:9px;background:#1A1A1F;opacity:1">
                <span style="flex:none;font-size:12px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)">0${i + 1}</span>
                <div style="flex:1;min-width:0"><div data-content style="font-size:14px;line-height:1.4">${esc(r.text ?? "")}</div><div data-effect data-content style="margin-top:2px;font-size:12px;color:rgba(236,236,241,0.6)">${demo.rules[i].effect}</div></div>
                <button type="button" data-switch role="switch" aria-checked="true" aria-label="Switch it" title="Switch it" style="flex:none;width:38px;height:22px;border-radius:11px;border:none;padding:0;background:${GREEN};position:relative;cursor:pointer;transition:background .2s"><span style="position:absolute;top:3px;left:19px;width:16px;height:16px;border-radius:50%;background:#FFFFFF;transition:left .2s"></span></button>
              </div>`).join("")}
            </div>
            <div id="mn-note" data-content style="margin-top:12px;font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.6)">${demo.note}</div>
          </div>`)}

        ${ch("ask", 5, "Ask what you said", `
          ${p("Everything you bring in is read once — the words, who’s speaking, what’s on screen. After that you can ask it anything and it answers with the lines themselves, timed, so you can jump straight to them. It searches by meaning: “money” also finds the rent and the pricing.")}
          <div style="${card};margin-top:20px;padding:18px">
            <span class="mn-try">Try it · ask the three sample vlogs</span>
            <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><input id="mn-q" value="money" aria-label="Ask the three sample vlogs" placeholder="money, the house, Tuesday nights…" style="flex:1 1 260px;min-width:0;font-family:inherit;font-size:14px;padding:10px 13px;border-radius:9px;border:none;outline:none;background:#0E0E11;color:${INK};box-shadow:inset 0 0 0 1px rgba(236,236,241,0.14)"/></div>
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">${["money", "the house", "Tuesday nights", "mum"].map((t) => `<button type="button" data-chip="${t}" style="font:inherit;font-size:12px;padding:4px 9px;border-radius:5px;border:none;background:rgba(236,236,241,0.08);color:rgba(236,236,241,0.75);cursor:pointer">${t}</button>`).join("")}</div>
            <div id="mn-line" data-content style="margin-top:12px;font-size:12.5px;color:rgba(236,236,241,0.6)">${answer.line}</div>
            <div id="mn-hits" style="margin-top:6px;display:flex;flex-direction:column;gap:2px">${answer.hits.map(hitRow).join("")}</div>
          </div>`)}

        ${ch("shots", 6, "Every shot is a choice", `
          <!-- The canvas's paragraph without its last sentence: one rule for the whole video on what the pictures can cost is a choice among generated pictures, and nothing here generates one. -->
          ${p("Click any picture in the Studio and you see every way that shot could be filled, the one Aldershot recommends first and why.")}
          <div class="mn-ways" style="margin-top:20px">
            ${WAYS.map(([name, cost, what, color]) => `<div style="${card};padding:14px"><div style="display:flex;gap:8px;align-items:baseline"><span style="font-size:14px;font-weight:600">${name}</span><span style="margin-left:auto;font-size:11.5px;font-weight:600;color:${color}">${cost}</span></div><div style="margin-top:6px;font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.62)">${what}</div></div>`).join("")}
          </div>`)}

        ${ch("tell", 7, "Ways to tell a scene", `
          ${p("A shot can hold more than one picture. Open a scene and Aldershot pitches ways to tell it, made from what that scene contains — a countdown montage, the document read word by word, five months in fifteen seconds. Or describe it your way, in a sentence, and it becomes a shot list. <b>Ways to tell the video</b> does this across every scene at once, and never the same way twice in a row.")}
          <div style="margin-top:18px;display:flex;gap:6px;flex-wrap:wrap">${DEVICES.map(([name, built]) => `<span title="${built ? "Built" : "Designed, not built yet"}" style="font-size:12.5px;padding:5px 11px;border-radius:99px;background:${built ? "rgba(236,236,241,0.09)" : "transparent"};color:${built ? INK : "rgba(236,236,241,0.45)"}">${name}</span>`).join("")}</div>
          ${p("The model chooses the devices and the sources. Code places every cut — the model never sets a time.", quiet)}`, "Planned")}

        ${ch("scout", 8, "Scout finds what’s missing", `
          ${p("Scout is how a video gets better than your footage alone. It looks for what each part needs — the proof behind a claim, the other side, the original a clip came from, someone else making the same point — in archives, libraries, podcasts and the open web. It links what it finds and checks whether it can be used. It never downloads anything.")}
          <div style="${card};margin-top:18px">
            ${SCOUT.map(([name, dot, ring, what, state], i) => `<div style="display:flex;gap:14px;align-items:baseline;padding:12px 16px;${i ? "border-top:1px solid rgba(255,255,255,0.05)" : ""}"><span style="flex:none;width:9px;height:9px;border-radius:50%;background:${dot};box-shadow:${ring};transform:translateY(-1px)"></span><span style="flex:none;width:130px;font-size:13.5px;font-weight:600">${name}${state ? `<span style="display:block;font-size:11.5px;font-weight:600;color:#B9C6FF">${state}</span>` : ""}</span><span style="flex:1;font-size:13px;line-height:1.5;color:rgba(236,236,241,0.65)">${what}</span></div>`).join("")}
          </div>`)}

        ${ch("voice", 9, "Your voice, twenty minutes at a time", `
          ${p("The video plays from the first minute, with every line you haven’t recorded yet shown as words. <b>Today</b> picks a sitting — about twenty minutes, whole sections, so you finish things. Press Record on any line and the take opens with that line, a countdown, and whether it fit its space. Keep it or go again.")}
          ${p("Or record the whole script first. Open <b>Script</b> and choose <b>Record the whole script</b>: one line at a time, in video order, with the line before and after it on screen. Space starts and stops, Enter keeps the take and moves on. Each shot then follows your reading and keeps the pause it was planned with, so the pictures are cut to your voice rather than the other way round. If you say a line differently from how it’s written, it offers to change the line to what you said.")}
          ${p("Nothing is thrown away. Every take of a line is kept, and so is every picture a shot has had. Open a shot to see its earlier versions and takes, and pick one to put it back.")}
          ${p("<b>Scene by scene</b> is the same video, one scene at a time: its rough cut on the left, what it’s becoming on the right, and under them a card for every shot with the one thing to do next. Finish a scene and it says so, and offers the next.")}`)}

        ${ch("out", 10, "Before it goes out", `
          <!-- The canvas's check also lists "what was generated and how it's labelled": nothing is generated, so the check has no such line. -->
          ${p("Export opens a check, in plain sentences: what’s still a placeholder, which lines aren’t in your voice, any claim with nothing behind it, whose footage it uses and how it’s credited. Each comes with the fix that matters first. A rough cut can go out — labelled so nobody mistakes it for the finished video.")}
          <div style="margin-top:18px;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:6px">
            ${PKG.map(([name, what]) => `<div style="${card};padding:11px 13px"><div style="font-size:13px;font-weight:600">${name}</div><div style="margin-top:3px;font-size:12px;line-height:1.5;color:rgba(236,236,241,0.58)">${what}</div></div>`).join("")}
          </div>
          ${p("The package downloads as one file. The timeline opens in Premiere and Resolve, so you can always take the video somewhere else. Each shot arrives as a clip named for what it shows, with a marker saying where it came from, what it needs, and what backs any claim over it.", quiet)}`)}

        ${ch("cost", 11, "What it costs", `
          <!-- The canvas's paragraph less its prices for generated pictures (per second, per clip, per still), which nothing here makes yet. -->
          ${p("Footage is counted once, the first time it’s read. Every cut, short and change after that is free — so try things. One monthly limit covers it all, and you set it.")}
          <div style="${card};margin-top:18px;padding:16px 18px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span data-content style="font-size:26px;font-weight:600;font-variant-numeric:tabular-nums">${d.limitUsd ? `$${d.limitUsd}` : "None"}</span><span style="flex:1 1 220px;font-size:13px;line-height:1.5;color:rgba(236,236,241,0.62)">${d.limitUsd ? "Your monthly limit for generated pictures. The Studio stops recommending them as you get close." : "You’ve set no generated pictures at all. The Studio only recommends free ways."}</span><a href="${d.signedIn ? "/settings" : "/signin"}" style="font-size:12.5px;font-weight:600;padding:7px 13px;border-radius:7px;background:rgba(111,140,255,0.14);color:#B9C6FF">Change it in Settings</a></div>`)}

        ${ch("promises", 12, "What it promises", `
          <div style="margin-top:18px;display:flex;flex-direction:column">
            ${PROMISES.map(([say, why]) => `<div style="display:flex;gap:16px;align-items:baseline;padding:14px 0;border-top:1px solid rgba(255,255,255,0.06)"><span style="flex:none;width:7px;height:7px;border-radius:50%;background:${INK};opacity:.5;transform:translateY(-2px)"></span><div><div style="font-size:15px;font-weight:600;line-height:1.4">${say}</div><div style="margin-top:3px;font-size:13px;line-height:1.55;color:rgba(236,236,241,0.6)">${why}</div></div></div>`).join("")}
          </div>`)}

        <div style="margin-top:64px;display:flex;gap:10px;flex-wrap:wrap">
          ${d.signedIn ? button("/", "Start something", true) : button("/#start", "Start a video", true) + button("/signin", "Sign in", false)}
        </div>
      </div>
    </div>
  </div>
`;
  /* Signed in, it is a page of the app like any other: its bar, its width, its left edge (decision 186). */
  if (d.signedIn) return page({ title: "How Aldershot works", view: "room", at: null, screenLabel: "Manual", email: d.email ?? null }, `<style>${css}</style><div style="-webkit-font-smoothing:antialiased">${main}</div>${manualScript()}`);
  return noDevNotes(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>How Aldershot works</title>
<meta name="description" content="You say what you’re making. Aldershot plans the video, goes through the footage you have, finds what’s missing, and puts it together."/>
<style>${FONT_CSS}</style>
<style>
  *,*::before,*::after{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#101013;overflow-x:hidden;overflow-x:clip}
  a{color:${INK};text-decoration:none}
${css}</style>
</head>
<body>
<div style="min-height:100vh;background:#101013;color:${INK};font-family:'Instrument Sans',sans-serif;-webkit-font-smoothing:antialiased">
  <div style="display:flex;align-items:center;gap:22px;height:52px;padding:0 24px;border-bottom:1px solid rgba(255,255,255,0.06)">
    <a href="/" aria-label="Aldershot home" style="display:inline-flex;align-items:baseline;gap:4px;font-weight:600;font-size:15.5px;letter-spacing:-0.01em">aldershot<span aria-hidden="true" style="display:inline-flex;align-items:flex-end;gap:2.5px;transform:translateY(-1px)"><span style="width:5.5px;height:11px;background:${INK};border-radius:2px"></span><span style="width:5.5px;height:11px;background:${INK};opacity:.5;border-radius:2px"></span><span style="width:5.5px;height:11px;background:${INK};opacity:.22;border-radius:2px"></span></span></a>
    ${d.signedIn ? `<div style="display:flex;gap:18px;font-size:13px;color:rgba(236,236,241,0.6)"><a href="/">Projects</a><a href="/footage">Footage</a><a href="/make">New</a></div>` : ""}
    <div style="flex:1"></div>
    ${d.signedIn ? "" : `<a href="/signin" style="font-size:13px;color:rgba(236,236,241,0.7)">Sign in</a><a href="/#start" style="font-size:13px;font-weight:600;padding:7px 13px;border-radius:7px;background:${INK};color:#101013">Start a video</a>`}
  </div>

${main}</div>
${manualScript()}
</body></html>`);
}
