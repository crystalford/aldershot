/**
 * THE TREATMENT, ON ITS PAGE (src/film-treatment.ts, decision 285): what the
 * video is, read top to bottom like the one page it is, with one thing to
 * press, which is saying it's right. Any part opens to be changed where it
 * stands. Not in the canvas.
 *
 * With none, the page says what one is for and how one gets made, which is
 * by talking to Claude, or by writing the first line here.
 */
import { broken, MEASURES, momentsNow, NEEDS_MOST, type Kept, type Measure, type MomentNow, type MomentState, type Treatment } from "../../film-treatment.ts";
import type { FilmNow } from "../../film-store.ts";
import { esc } from "../shell.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";

export const TREAT = {
  head: "The plan for this video", says: "What it’s about, what has to happen in it, and what it never does. Claude reads this every time it works on the video.",
  none: "There is no plan yet", noneSays: "Ask Claude to work one out with you: “Let’s plan this video before we cut it.” Or start it here yourself.",
  agree: "This is the plan", agreed: "You agreed to this plan", changed: "It has changed since you last agreed to it.", fresh: "Read it through. If it’s right, say so.",
  about: "What it’s about", feel: "What the viewer feels", promise: "What the title and thumbnail promise", look: "How it looks", sound: "Music and sound", leave: "What it won’t use",
  moments: "What has to happen", rules: "Its rules", sets: "Designed sequences", dropped: "Already turned down", before: "Earlier plans",
  change: "Change", write: "Write this", save: "Save", take: "Take this out", back: "Use this one again",
  addMoment: "Add a moment", addRule: "Add a rule", addDropped: "Add something you turned down",
  name: "What to call it", one: "What is seen first", two: "What answers it", words: "Words, if the pictures need any", rule: "The rule", measure: "Checked by Aldershot", most: "How many", what: "What it was", why: "Why not",
  kept: "Kept", broken: "Broken", read: "Aldershot can’t check this one",
  moved: "The plan changed while this page was open. This is how it is now. Make your change again.", bad: "That couldn’t be saved as it was written.",
} as const;
const STATE: Record<MomentState, string> = { cut: "In the video", half: "Needs its second half", waiting: "Waiting for footage", lost: "Its shots have gone from the script", none: "Not in the video yet" };
const MEASURE: Record<Measure, string> = { no_section_titles: "No section titles", no_credits_on_screen: "No credits on the screen", no_captions: "No captions", longest_hold: "No picture longer than this many seconds", no_talking: "Nobody talks over some shots", nothing_twice: "No footage used twice", longest_video: "The video no longer than this many seconds", most_narration: "No more than this many words of narration" };
export const PARTS = ["about", "feel", "promise", "look", "sound", "leave"] as const;
export type Part = (typeof PARTS)[number];

const press = `font:inherit;font-size:${SIZE.secondary};font-weight:600;padding:9px 15px;border:0;border-radius:${RADIUS.button};cursor:pointer`, quiet = `${press};background:${C.pill};color:${C.ink}`, main = `${press};background:${C.ink};color:${C.canvas}`;
const field = `display:block;box-sizing:border-box;width:100%;margin-top:4px;padding:10px 12px;border:0;border-radius:${RADIUS.button};background:${C.raised};color:${C.ink};font:inherit;font-size:${SIZE.body};line-height:1.5`;
const opener = `display:inline-block;cursor:pointer;font-size:${SIZE.secondary};font-weight:600;color:${C.ink70}`, label = `display:block;margin-top:12px;font-size:${SIZE.secondary};color:${C.ink70}`;
const card = `padding:18px 20px;border-radius:${RADIUS.card};background:${C.surface}`;
const text = (t: string): string => `<div data-content style="margin-top:6px;font-size:16px;line-height:1.6;white-space:pre-line;overflow-wrap:anywhere">${esc(t)}</div>`;
const h2 = (t: string): string => `<h2 style="margin:34px 0 10px;font-size:18px;font-weight:600;letter-spacing:-0.01em">${t}</h2>`;

export function renderTreatment(d: { projectId: string; kept: Kept[]; now: FilmNow; problem?: "moved" | "bad" | string }): string {
  const k = d.kept[0] ?? null, t: Treatment | null = k?.t ?? null, at = `/p/${esc(d.projectId)}/film/treatment`;
  const form = (act: string, body: string, button: string, style: string = main): string => `<form method="post" action="${at}" style="margin:0"><input type="hidden" name="do" value="${act}"><input type="hidden" name="from" value="${esc(k?.id ?? "")}">${body}<button type="submit" style="margin-top:12px;${style}">${button}</button></form>`;
  const area = (name: string, was: string, rows = 3): string => `<textarea data-content name="${name}" rows="${rows}" maxlength="600" style="${field};resize:vertical">${esc(was)}</textarea>`;
  const opens = (head: string, body: string): string => `<details style="margin-top:12px"><summary style="${opener}">${head}</summary><div style="margin-top:10px">${body}</div></details>`;
  const part = (p: Part): string => { const v = t?.[p] ?? ""; return `<section data-part="${p}" style="${card}"><div style="font-size:${SIZE.secondary};color:${C.ink70}">${TREAT[p]}</div>${v ? text(v) : ""}${opens(v ? TREAT.change : TREAT.write, form("part", `<input type="hidden" name="part" value="${p}"><label><span class="sr" style="position:absolute;clip-path:inset(50%)">${TREAT[p]}</span>${area("text", v)}</label>`, TREAT.save))}</section>`; };
  const moment = (m: { name: string; one: string; two: string; words: string } | null): string => `<label style="${label}">${TREAT.name}<input name="name" required maxlength="160" value="${esc(m?.name ?? "")}" style="${field}"></label><label style="${label}">${TREAT.one}${area("one", m?.one ?? "", 2)}</label><label style="${label}">${TREAT.two}${area("two", m?.two ?? "", 2)}</label><label style="${label}">${TREAT.words}${area("words", m?.words ?? "", 2)}</label>`;
  const nth = (i: number): string => `<input type="hidden" name="n" value="${i}">`;
  const momentRow = (x: MomentNow, i: number): string => `<section data-moment style="${card};margin-top:8px">
      <div style="display:flex;gap:4px 14px;align-items:baseline;flex-wrap:wrap"><span data-content style="flex:1 1 220px;font-size:16px;font-weight:600">${esc(x.m.name)}</span><span style="display:inline-flex;gap:7px;align-items:center;font-size:${SIZE.secondary};color:${C.ink70}"><i aria-hidden="true" style="width:8px;height:8px;border-radius:50%;background:${x.state === "cut" ? ACCENT.green : x.state === "lost" ? ACCENT.red : C.ink45}"></i>${STATE[x.state]}</span></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:8px;margin-top:12px">${([[TREAT.one, x.m.one], [TREAT.two, x.m.two]] as const).map(([h, v]) => `<div style="padding:12px 14px;border-radius:${RADIUS.button};background:${C.raised}"><div style="font-size:${SIZE.secondary};color:${C.ink70}">${h}</div>${v ? `<div data-content style="margin-top:4px;font-size:${SIZE.body};line-height:1.5">${esc(v)}</div>` : `<div style="margin-top:4px;font-size:${SIZE.body};color:${C.ink45}">Not found yet</div>`}</div>`).join("")}</div>
      ${x.m.words ? `<div data-content style="margin-top:12px;font-size:${SIZE.body};line-height:1.55;color:${C.ink70}">${esc(x.m.words)}</div>` : ""}
      ${opens(TREAT.change, `${form("moment", nth(i) + moment(x.m), TREAT.save)}<div style="margin-top:8px">${form("moment-out", nth(i), TREAT.take, quiet)}</div>`)}
    </section>`;
  const bad = t ? broken(t, d.now) : [];
  const ruleRow = (r: Treatment["rules"][number], i: number): string => { const b = bad.filter((x) => x.rule === i), says = !r.measure ? TREAT.read : b.length ? TREAT.broken : TREAT.kept; return `<div data-rule style="display:flex;gap:6px 14px;align-items:baseline;flex-wrap:wrap;padding:12px 0;border-top:1px solid ${C.hairline}"><div style="flex:1 1 260px"><div data-content style="font-size:${SIZE.body};font-weight:600">${esc(r.says)}</div><div style="margin-top:3px;font-size:${SIZE.secondary};line-height:1.5;color:${b.length ? ACCENT.red : C.ink70}"><span>${says}</span>${b.length ? `<span data-content>: ${esc(b.map((x) => x.what).join("; "))}</span>` : ""}</div></div>${form("rule-out", nth(i), TREAT.take, `${quiet};margin:0;padding:6px 11px`)}</div>`; };
  const choice = MEASURES.filter((m) => m !== "no_talking").map((m) => `<option value="${m}">${MEASURE[m]}</option>`).join("");
  /* Side by side where there is room, so a line stays short enough to read. */
  const side = "grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr));align-items:start";
  const ms = t ? momentsNow(t, d.now) : [];
  return `<div id="treatment">
    <h1 style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${t ? TREAT.head : TREAT.none}</h1>
    <p style="margin:8px 0 0;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${t ? TREAT.says : TREAT.noneSays}</p>
    ${d.problem ? `<div role="alert" style="margin-top:14px;padding:12px 16px;border-radius:${RADIUS.card};background:${C.surface};font-size:${SIZE.body};line-height:1.5">${d.problem === "moved" ? TREAT.moved : d.problem === "bad" ? TREAT.bad : `<span data-content>${esc(d.problem)}</span>`}</div>` : ""}
    ${k ? `<div data-agree style="margin-top:20px;display:flex;gap:10px 16px;align-items:center;flex-wrap:wrap">${k.agreedAt ? `<span style="font-size:${SIZE.body};font-weight:600">${TREAT.agreed}</span>` : `${form("agree", "", TREAT.agree, `${main};margin:0;font-size:16px;padding:12px 22px`)}<span style="font-size:${SIZE.secondary};color:${C.ink70}">${d.kept.some((x) => x.agreedAt) ? TREAT.changed : TREAT.fresh}</span>`}</div>` : ""}
    <div style="display:grid;gap:8px;margin-top:20px;${side}">${part("about")}${t ? part("feel") + part("promise") : ""}</div>
    ${t ? `${h2(TREAT.moments)}${ms.map(momentRow).join("")}${opens(TREAT.addMoment, form("moment", moment(null), TREAT.save))}
    ${h2(TREAT.rules)}<div>${t.rules.map(ruleRow).join("")}</div>${opens(TREAT.addRule, form("rule", `<label style="${label}">${TREAT.rule}<input name="says" required maxlength="160" style="${field}"></label><label style="${label}">${TREAT.measure}<select name="measure" style="${field}"><option value="">${TREAT.read}</option>${choice}</select></label><label style="${label}">${TREAT.most}<input name="most" type="number" min="1" max="100000" step="any" style="${field}"></label>`, TREAT.save))}
    <div style="display:grid;gap:8px;margin-top:34px;${side}">${part("look")}${part("sound")}${part("leave")}</div>
    ${t.sets.length ? `${h2(TREAT.sets)}${t.sets.map((x) => `<section style="${card};margin-top:8px"><div data-content style="font-size:16px;font-weight:600">${esc(x.name)}</div>${text(x.shows)}</section>`).join("")}` : ""}
    ${h2(TREAT.dropped)}${t.dropped.map((x) => `<div style="padding:10px 0;border-top:1px solid ${C.hairline};font-size:${SIZE.body};line-height:1.5"><span data-content style="font-weight:600">${esc(x.what)}</span>${x.why ? `<span data-content style="display:block;color:${C.ink70}">${esc(x.why)}</span>` : ""}</div>`).join("")}${opens(TREAT.addDropped, form("dropped", `<label style="${label}">${TREAT.what}<input name="what" required maxlength="160" style="${field}"></label><label style="${label}">${TREAT.why}${area("why", "", 2)}</label>`, TREAT.save))}
    ${d.kept.length > 1 ? `<details style="margin-top:34px"><summary style="${opener}">${TREAT.before}</summary>${d.kept.slice(1).map((x) => `<div data-was style="display:flex;gap:6px 14px;align-items:baseline;flex-wrap:wrap;padding:12px 0;border-top:1px solid ${C.hairline}"><div data-content style="flex:1 1 260px;font-size:${SIZE.body};line-height:1.5">${esc(x.why || "Changed on this page")}<span data-content style="display:block;font-size:${SIZE.secondary};color:${C.ink70}">${new Date(x.at).toLocaleDateString("en-US", { day: "numeric", month: "long", timeZone: "UTC" })}, ${x.by === "person" ? "by you" : "by Claude"}${x.agreedAt ? ", and you agreed to it" : ""}</span></div>${form("back", `<input type="hidden" name="id" value="${esc(x.id)}">`, TREAT.back, `${quiet};margin:0;padding:6px 11px`)}</div>`).join("")}</details>` : ""}` : ""}
  </div>`;
}

/** What a press on the page makes of the plan, or why it can't. */
export function pressed(t: Treatment, f: Record<string, unknown>): Record<string, unknown> | null {
  const v = (k: string): string => (typeof f[k] === "string" ? (f[k] as string) : ""), n = Number(v("n")), at = v("n") !== "" && Number.isInteger(n);
  const kept = (m: Treatment["moments"][number]) => ({ ...m });
  switch (v("do")) {
    case "part": return (PARTS as readonly string[]).includes(v("part")) ? { ...t, [v("part")]: v("text").trim().slice(0, 600) } : null;
    case "moment": {
      const m = { name: v("name").trim().slice(0, 160), one: v("one").trim().slice(0, 600), two: v("two").trim().slice(0, 600), words: v("words").trim().slice(0, 600) };
      if (!m.name || (at && !t.moments[n]) || (!at && t.moments.length >= 16)) return null;
      return { ...t, moments: at ? t.moments.map((x, i) => (i === n ? { ...kept(x), ...m } : x)) : [...t.moments, { ...m, shots: [] }] };
    }
    case "moment-out": return at && t.moments[n] ? { ...t, moments: t.moments.filter((_, i) => i !== n) } : null;
    case "rule": {
      const says = v("says").trim().slice(0, 160), measure = (MEASURES as readonly string[]).includes(v("measure")) && v("measure") !== "no_talking" ? (v("measure") as Measure) : undefined, most = Number(v("most"));
      if (!says || t.rules.length >= 16 || (measure && NEEDS_MOST[measure] && !(most > 0))) return null;
      return { ...t, rules: [...t.rules, { says, ...(measure ? { measure } : {}), ...(measure && NEEDS_MOST[measure] ? { most } : {}) }] };
    }
    case "rule-out": return at && t.rules[n] ? { ...t, rules: t.rules.filter((_, i) => i !== n) } : null;
    case "dropped": return v("what").trim() ? { ...t, dropped: [...t.dropped, { what: v("what").trim().slice(0, 160), why: v("why").trim().slice(0, 600) }].slice(-40) } : null;
    default: return null;
  }
}
