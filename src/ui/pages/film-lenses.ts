/**
 * THE TO DO AND SCRIPT LENSES — the film page's middle column, two more ways
 * (design/canvas Studio.dc.html; doc 22, "What is left", 3). The
 * conversation and the player stay beside them, as in the canvas.
 *
 * TO DO is everything left as one list (src/film-todo.ts): each thing with
 * its time, what it is, where, and the one thing to press — which goes where
 * the film page's own buttons go: the booth at that line, the walk-through or
 * Fill for that scene. The time plays the film from there.
 *
 * SCRIPT is the whole film as sound: every line in order, by act and scene,
 * your words large, someone else's said to be theirs, a breath and a silence
 * small. Each line's time plays the film from there, and each opens its shot.
 *
 * No script of their own: the times are the player's `data-play-from` links.
 */
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { ComputedFilm } from "../../film-plan.ts";
import { scriptLine, scriptRec, todo, todoStat, type TodoGroup } from "../../film-todo.ts";
import { fmt } from "../../rules.ts";
import { claimStat, receiptSays, type Claim } from "../../film-claims.ts";

const at = (r: { section: string; i: number }) => encodeURIComponent(`${r.section}:${r.i}`);
/** A time that plays the film from there (src/ui/pages/film-player.ts). */
const playFrom = (projectId: string, lens: string, s: number) =>
  `<a data-play-from="${s}" href="/p/${esc(projectId)}/film?lens=${lens}&amp;play=${s}#now" title="Play from here" style="flex:none;width:44px;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45};text-decoration:none"><span data-content>${fmt(Math.floor(s))}</span></a>`;

/** Where an item's button goes: the same places the film page's buttons go. */
function actHref(projectId: string, g: TodoGroup, ref: { section: string; i: number }): string {
  const p = `/p/${esc(projectId)}/film`;
  if (g.kind === "record") return `${p}/booth?line=${at(ref)}`;
  if (g.kind === "fill") return `${p}/fill?scene=${encodeURIComponent(ref.section)}`;
  if (g.kind === "claim") return `${p}/shot?at=${at(ref)}#claim`;
  if (g.kind === "looking") return `${p}/shot?at=${at(ref)}#link`;
  return `${p}/look?scene=${encodeURIComponent(ref.section)}`;
}

const GROUP_COLOR: Record<TodoGroup["kind"], string> = { record: ACCENT.red, check: ACCENT.cyan, fill: C.ink, approve: C.ink, looking: ACCENT.cyan, drawing: C.ink, film: C.ink, claim: C.ink };

export function todoLens(projectId: string, film: ComputedFilm, busy: ReadonlySet<string>, unbacked: ReadonlySet<string> = new Set()): string {
  const groups = todo(film, busy, unbacked);
  const body = groups.length
    ? groups
        .map(
          (g) => `<div style="margin-top:24px">
        <div style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap">
          <span style="font-size:13px;font-weight:600;color:${GROUP_COLOR[g.kind]}">${g.name}</span>
          <span data-content style="font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink45}">${g.items.length}</span>
        </div>
        <div style="margin-top:3px;font-size:12px;line-height:1.5;color:${C.ink45}">${g.why}</div>
        <div style="margin-top:8px;display:flex;flex-direction:column">${g.items
          .map(
            (it) => `<div style="display:flex;gap:12px;align-items:baseline;padding:9px 0;border-top:1px solid ${C.hairline}">
            ${playFrom(projectId, "todo", it.startS)}
            <span style="flex:1;min-width:0">
              <a href="/p/${esc(projectId)}/film/shot?at=${at(it.ref)}" data-content style="display:block;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink};text-decoration:none;text-wrap:pretty">${esc(it.text)}</a>
              <span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">${esc(it.where)}</span>
            </span>
            ${g.action ? `<a href="${actHref(projectId, g, it.ref)}" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${g.action}</a>` : ""}
          </div>`,
          )
          .join("")}</div>
      </div>`,
        )
        .join("")
    : `<div style="margin-top:24px;font-size:14px;color:${ACCENT.green}">Nothing is waiting on you.</div>`;
  return `<div style="margin-top:22px;font-size:22px;font-weight:600;letter-spacing:-0.02em">To do</div>
    <div data-content style="margin-top:6px;font-size:12.5px;line-height:1.5;color:${C.ink45}">${esc(todoStat(film, groups, busy, unbacked))}</div>
    ${body}`;
}

/**
 * THE ARGUMENT — what the film stands on (the canvas's Argument lens; on the
 * bar only while the film checks its facts). Every line marked as a claim,
 * in film order, with what backs it: the words, where they are, and who
 * checked them — or that nothing backs it yet, which is said as plainly as
 * the rest (invariant 4).
 */
export function argumentLens(projectId: string, claims: Claim[]): string {
  const rows = claims
    .map((c) => {
      const r = c.receipt;
      return `<div style="padding:12px 0;border-top:1px solid ${C.hairline}">
        <div style="display:flex;gap:12px;align-items:baseline">
          ${playFrom(projectId, "argument", c.startS)}
          <span style="flex:1;min-width:0">
            <span data-content style="display:block;font-size:${SIZE.body};line-height:1.5;color:${C.ink};text-wrap:pretty">“${esc(c.line)}”</span>
            <span data-content style="display:block;margin-top:2px;font-size:${SIZE.meta};color:${C.ink45}">${esc(c.scene)}</span>
            ${
              r
                ? `<span style="display:block;margin-top:8px;padding-left:10px;border-left:2px solid ${ACCENT.green};font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}"><span data-content>“${esc(r.says)}”</span><br><a href="${esc(r.url)}" target="_blank" rel="noopener" style="color:${C.ink};text-decoration:underline"><span data-content>${esc(r.from || r.url)}</span> &nearr;</a><br><span style="font-size:${SIZE.meta};color:${C.ink45}">${receiptSays(r)}</span></span>`
                : `<span style="display:block;margin-top:8px;padding-left:10px;border-left:2px solid ${ACCENT.red};font-size:${SIZE.secondary};color:${C.ink}">Nothing backs this yet.</span>`
            }
          </span>
          <a href="/p/${esc(projectId)}/film/shot?at=${at(c.ref)}#claim" style="flex:none;font-size:${SIZE.meta};font-weight:600;padding:5px 11px;border-radius:${RADIUS.button};background:${C.pill};color:${C.ink};text-decoration:none">${r ? "Change" : "Back it"}</a>
        </div>
      </div>`;
    })
    .join("");
  return `<div style="margin-top:22px;display:flex;align-items:baseline;gap:12px;flex-wrap:wrap"><span style="font-size:15px;font-weight:600">The argument</span><span data-content style="font-size:11.5px;font-variant-numeric:tabular-nums;color:${C.ink45}">${esc(claimStat(claims))}</span></div>
    <div style="margin-top:6px;font-size:12.5px;line-height:1.55;color:${C.ink45}">What the film stands on.</div>
    ${claims.length ? `<div style="margin-top:14px">${rows}</div>` : `<div style="margin-top:22px;font-size:${SIZE.secondary};line-height:1.6;color:${C.ink70}">No line is marked as a claim yet. Open a shot and say its line claims something.</div>`}`;
}

export function scriptLens(projectId: string, film: ComputedFilm): string {
  const rec = scriptRec(film);
  let lastAct = -1;
  const scenes = film.sections
    .map((s) => {
      const head = s.act !== lastAct;
      lastAct = s.act;
      return `${head ? `<div data-content style="margin-top:26px;font-size:${SIZE.meta};color:${C.ink45}">Act ${s.act + 1}: ${esc(film.acts[s.act]?.name ?? "")}</div>` : ""}
      <div style="margin-top:14px;display:flex;gap:10px;align-items:baseline">
        <span data-content style="flex:none;width:22px;font-size:${SIZE.meta};font-variant-numeric:tabular-nums;color:${C.ink32}">${s.n}</span>
        <span data-content style="font-size:${SIZE.body};font-weight:600">${esc(s.title)}</span>
      </div>
      <div style="margin-top:4px;display:flex;flex-direction:column">${s.blocks
        .map((b, i) => {
          const m = b.sound.mode;
          const size = m === "vo" ? "17px" : m === "sync" ? "13.5px" : "11.5px";
          const color = m === "vo" ? (b.sound.status === "rec" ? C.ink : "rgba(236,236,241,0.85)") : m === "sync" ? "rgba(236,236,241,0.9)" : "rgba(236,236,241,0.4)";
          return `<div style="display:flex;gap:12px;align-items:baseline;padding:6px 0">
            ${playFrom(projectId, "script", b.startS)}
            <a href="/p/${esc(projectId)}/film/shot?at=${at({ section: s.id, i })}" data-content style="flex:1;min-width:0;font-size:${size};line-height:1.45;color:${color};text-decoration:none;text-wrap:pretty">${esc(scriptLine(b))}</a>
          </div>`;
        })
        .join("")}</div>`;
    })
    .join("");
  return `<div style="margin-top:22px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <div style="flex:1 1 260px;min-width:0">
        <div style="font-size:15px;font-weight:600">The script</div>
        <div style="margin-top:3px;font-size:11.5px;font-variant-numeric:tabular-nums;color:${C.ink45}">The whole film as sound. <span data-content>${esc(rec.label)}.</span></div>
      </div>
      <a href="/p/${esc(projectId)}/film/booth${rec.next ? `?line=${at(rec.next)}` : ""}" style="flex:none;display:flex;align-items:center;gap:8px;font-size:13px;font-weight:600;padding:8px 14px;border-radius:8px;background:rgba(239,91,79,0.14);color:#F6A79F;text-decoration:none"><span style="width:8px;height:8px;border-radius:50%;background:${ACCENT.red}"></span>${rec.btn}</a>
    </div>
    <div style="margin-top:10px;max-width:620px;font-size:12.5px;line-height:1.55;color:${C.ink45}">Recording the voice first is how animated films are made: the read sets the timing, and the pictures are cut to it.</div>
    ${scenes}`;
}
