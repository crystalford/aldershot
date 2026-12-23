/**
 * SCENE BY SCENE — the page (src/film-scenes.ts works out what it shows).
 *
 * The canvas's Scenes.dc.html: the strip of every scene, the open scene's
 * title and question, the two players in step, a card per shot with the one
 * next thing, and the five steps with what's next. Every change is a link or
 * a form; the only script is the film's own player.
 */
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import { roughShots, sceneShots, type SceneView, type ShotAct, type ShotCard } from "../../film-scenes.ts";
import type { PlayShot } from "../../film-player.ts";
import { playerScript, renderNow } from "./film-player.ts";
import { fmt } from "../../rules.ts";
import { AIM_SAYS, AS_PLANNED, TELL_IT, type Pitch } from "../../film-pitch.ts";

const WORK = "#6F8CFF";
const at = (r: { section: string; i: number }) => encodeURIComponent(`${r.section}:${r.i}`);

function act(projectId: string, sid: string, card: ShotCard, a: ShotAct): string {
  const style = a.primary
    ? `background:rgba(111,140,255,0.16);color:#B9C6FF;box-shadow:inset 0 0 0 1px rgba(111,140,255,0.3)`
    : `background:rgba(236,236,241,0.07);color:rgba(236,236,241,0.85)`;
  const look = `font:inherit;font-size:12.5px;font-weight:600;padding:6px 12px;border:0;border-radius:7px;cursor:pointer;text-decoration:none;display:inline-block;${style}`;
  if (a.kind === "post") {
    return `<form method="post" action="/p/${esc(projectId)}/film/scenes" style="margin:0"><input type="hidden" name="scene" value="${esc(sid)}"><input type="hidden" name="section" value="${esc(card.ref.section)}"><input type="hidden" name="block" value="${card.ref.i}"><input type="hidden" name="do" value="${a.act}"><button type="submit"${a.title ? ` title="${esc(a.title)}"` : ""} style="${look}">${a.label}${a.price ? ` <span data-content>· ${esc(a.price)}</span>` : ""}</button></form>`;
  }
  /* Can't be had here: the canvas dims the button and says why under the pointer. This build shows no control that can't be pressed (the `conventions` check), so it is the sentence alone, where the button would be. */
  if (a.kind === "off") {
    return `<span class="scene-off" style="align-self:center;font-size:12px;color:rgba(236,236,241,0.5)">${esc(a.title)}.</span>`;
  }
  const p = `/p/${esc(projectId)}/film`;
  const href = a.href === "fill" ? `${p}/fill?scene=${encodeURIComponent(card.ref.section)}` : a.href === "booth" ? `${p}/booth?line=${at(card.ref)}` : a.href === "claim" ? `${p}/shot?at=${at(card.ref)}#claim` : `${p}/shot?at=${at(card.ref)}#link`;
  return `<a href="${href}" style="${look}">${a.label}</a>`;
}

function card(projectId: string, sid: string, c: ShotCard): string {
  const dot = c.dot === "done" ? `background:${ACCENT.green}` : c.dot === "work" ? `background:${WORK}` : `box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.3)`;
  return `<div style="padding:12px 16px;border-radius:10px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.05)">
    <div style="display:flex;gap:10px;align-items:center">
      <span style="flex:none;width:8px;height:8px;border-radius:50%;${dot}"></span>
      <span data-content style="flex:none;font-size:12px;color:rgba(236,236,241,0.45);font-variant-numeric:tabular-nums">${c.at}</span>
      <span data-content style="flex:1;min-width:0;font-size:12.5px;color:rgba(236,236,241,0.6)">${esc(c.state)}</span>
      <span data-content style="flex:none;font-size:12px;color:rgba(236,236,241,0.45);font-variant-numeric:tabular-nums">${c.dur}</span>
    </div>
    <a href="/p/${esc(projectId)}/film/shot?at=${at(c.ref)}" data-content style="display:block;margin-top:6px;font-size:14px;line-height:1.5;color:${C.ink};text-decoration:none;text-wrap:pretty">${esc(c.pic)}</a>
    ${
      c.line
        ? `<div data-content style="margin-top:8px;padding-left:10px;border-left:2px solid ${c.lineRecorded ? ACCENT.green : c.lineYours ? "rgba(236,236,241,0.25)" : "rgba(236,236,241,0.15)"};font-size:13px;line-height:1.55;color:${c.lineYours && !c.lineRecorded ? "rgba(236,236,241,0.6)" : C.ink}">${esc(c.line)}</div>`
        : ""
    }
    ${c.busy ? `<div data-content style="margin-top:8px;font-size:12px;color:#B9C6FF">${c.busy}</div>` : ""}
    ${
      c.acts.length || c.why
        ? `<div style="margin-top:10px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">${c.acts.map((a) => act(projectId, sid, c, a)).join("")}${c.why ? `<span data-content style="font-size:12px;color:rgba(236,236,241,0.45)">${esc(c.why)}</span>` : ""}</div>`
        : ""
    }
  </div>`;
}

/**
 * THE TWO PLAYERS, IN STEP: the rough on day one beside the scene as it
 * stands — the canvas's pair. One clock: play, pause or step either and both
 * go (src/ui/pages/film-player.ts, a shared `data-pair`).
 */
function pair(projectId: string, v: SceneView, shots: PlayShot[]): string {
  const now = sceneShots(shots, v.scene.id);
  if (!now.length) return "";
  const fin = !!v.finished;
  return `<div class="film-pair" style="margin-top:20px">
      ${renderNow(projectId, roughShots(now), v.scene.durS, { id: null, name: "Rough", sub: "day one — every gap a sketch", pair: "scene", scenes: v.scene.of })}
      ${renderNow(projectId, now, v.scene.durS, { scenes: v.scene.of, name: fin ? "Finished" : "Now", sub: fin ? "every shot real, every line in your voice" : `${v.made} of ${now.length} shots made`, pair: "scene", ring: fin ? "rgba(94,201,143,0.5)" : "rgba(111,140,255,0.3)" })}
    </div>
    ${playerScript()}`;
}

/**
 * WAYS TO TELL IT (src/film-pitch.ts): the scene's pitches, best fit first,
 * each with the shot it is about, the canvas's sentence for why, and one
 * press. A way the shot is already told is said so, with the way back.
 */
function waysBlock(projectId: string, sid: string, ways: Pitch[]): string {
  if (!ways.length) return "";
  const p = `/p/${esc(projectId)}/film`;
  const btn = `font-family:inherit;font-size:12.5px;font-weight:600;padding:6px 13px;border-radius:7px;border:none;cursor:pointer;white-space:nowrap`;
  return `<div id="ways" style="margin-top:28px;scroll-margin-top:96px">
    <div style="font-size:18px;font-weight:600">Ways to tell it</div>
    <div style="margin-top:4px;font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.5)">Each one changes how a single shot is told. It is a rule like any other, so you can take it back.</div>
    <div style="margin-top:12px;display:flex;flex-direction:column;gap:8px">${ways
      .map((w) => {
        const at = `${sid}:${w.i}`;
        return `<div data-way="${w.way}"${w.on ? " data-on" : ""} style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap;padding:13px 15px;border-radius:${RADIUS.card};background:${C.surface}${w.on ? `;box-shadow:inset 0 0 0 1px ${ACCENT.green}` : ""}">
          <span style="flex:1 1 280px;min-width:0">
            <span style="display:flex;gap:8px;align-items:baseline;flex-wrap:wrap"><span style="font-size:${SIZE.body};font-weight:600">${w.name}</span><a data-content href="${p}/shot?at=${encodeURIComponent(at)}" style="font-size:${SIZE.meta};color:rgba(236,236,241,0.5);text-decoration:none">Shot ${w.i + 1}</a>${w.on ? `<span style="font-size:${SIZE.meta};font-weight:600;color:${ACCENT.green}">Told this way</span>` : ""}</span>
            <span data-content style="display:block;margin-top:4px;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70};text-wrap:pretty">${esc(w.why)}</span>
            ${w.on && w.way !== "kinetic" && w.way !== "ramp" && w.way !== "montage" ? `<a data-aim href="${p}/shot?at=${encodeURIComponent(at)}#camera" style="display:block;margin-top:6px;font-size:${SIZE.meta};color:${C.ink};text-decoration:underline">${AIM_SAYS[w.way]}</a>` : ""}
          </span>
          <form method="post" action="${p}/tell" style="flex:none;margin:0"><input type="hidden" name="at" value="${esc(at)}"><input type="hidden" name="way" value="${w.way}"><input type="hidden" name="on" value="${w.on ? "0" : "1"}">
            <button type="submit" style="${btn};background:${w.on ? C.pill : C.ink};color:${w.on ? C.ink70 : C.canvas}">${w.on ? AS_PLANNED : TELL_IT}</button></form>
        </div>`;
      })
      .join("")}</div>
  </div>`;
}

export function renderScenes(d: { projectId: string; title: string; v: SceneView; shots?: PlayShot[]; today?: { line: string; dots: boolean[] }; ways?: Pitch[] }): string {
  const { v } = d;
  const p = `/p/${esc(d.projectId)}/film`;
  const s = v.scene;
  const go = (sid: string) => `${p}/scenes?scene=${encodeURIComponent(sid)}`;
  const arrow = (sid: string | null, label: string, title: string) =>
    sid
      ? `<a href="${go(sid)}" title="${title}" style="display:grid;place-items:center;width:34px;height:34px;border-radius:8px;background:rgba(236,236,241,0.07);color:${C.ink};text-decoration:none;font-size:16px">${label}</a>`
      : `<span style="display:grid;place-items:center;width:34px;height:34px;border-radius:8px;background:rgba(236,236,241,0.03);color:rgba(236,236,241,0.25);font-size:16px">${label}</span>`;
  /*
   * THE STRIP IS THE FILM'S TIMELINE: a rail of frames, a scene each, as wide
   * as the scene is long. A frame carries its number; how far the scene has
   * come is a line along its foot and a tint, and the open scene is the lit
   * one. It was a row of flat blocks, and the owner said of the same row on
   * the front page: "it looks like a palette, like a color palette… It looks
   * pretty basic, and I'm not sure if I can sign off on that… if that is
   * also in the system, then we have to change that too" (decision 59).
   */
  const FRAME: Record<string, { tint: string; foot: string }> = {
    finished: { tint: "rgba(94,201,143,0.16)", foot: ACCENT.green },
    "on its way": { tint: "rgba(111,140,255,0.16)", foot: WORK },
    rough: { tint: "rgba(236,236,241,0.05)", foot: "transparent" },
  };
  const strip = v.strip
    .map((x) => {
      const f = FRAME[x.state];
      return `<a class="scn-f" href="${go(x.id)}" title="${esc(`${x.n}. ${x.title} — ${x.state}`)}"${x.current ? ' aria-current="true"' : ""} style="position:relative;flex:${Math.max(1, Math.round(x.dur))} 1 0;min-width:6px;border-radius:5px;overflow:hidden;background:${x.current && x.state === "rough" ? "rgba(236,236,241,0.13)" : f.tint};box-shadow:${x.current ? `inset 0 0 0 1.5px ${C.ink}` : "none"};text-decoration:none"><span class="scn-n" data-content style="position:absolute;left:7px;top:6px;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;color:${x.current ? C.ink : "rgba(236,236,241,0.5)"}">${x.n}</span><span style="position:absolute;left:0;right:0;bottom:0;height:3px;background:${f.foot}"></span></a>`;
    })
    .join("");
  const filmS = v.strip.reduce((a, x) => a + x.dur, 0);
  const legend = (["rough", "on its way", "finished"] as const)
    .map((k) => `<span style="display:inline-flex;align-items:center;gap:6px"><span style="position:relative;width:17px;height:11px;border-radius:2.5px;overflow:hidden;background:${FRAME[k].tint};box-shadow:${k === "rough" ? "inset 0 0 0 1px rgba(236,236,241,0.2)" : "none"}"><span style="position:absolute;left:0;right:0;bottom:0;height:2px;background:${FRAME[k].foot}"></span></span>${k === "rough" ? "Rough" : k === "on its way" ? "On its way" : "Finished"}</span>`)
    .join("");
  const steps = v.steps
    .map((x, i) => {
      const cur = i === v.nextStep;
      const mark = x.done ? "✓" : String(i + 1);
      const bg = x.done ? ACCENT.green : cur ? WORK : "transparent";
      const ink = x.done || cur ? "#0E0E11" : "rgba(236,236,241,0.45)";
      return `<div style="display:flex;gap:10px;align-items:flex-start">
        <span style="flex:none;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:${bg};box-shadow:${x.done || cur ? "none" : "inset 0 0 0 1.5px rgba(236,236,241,0.22)"};color:${ink};font-size:11px;font-weight:700">${mark}</span>
        <div style="min-width:0"><div style="font-size:13.5px;font-weight:600;color:${x.done ? "rgba(236,236,241,0.7)" : cur ? C.ink : "rgba(236,236,241,0.5)"}">${x.name}</div><div data-content style="font-size:12.5px;color:rgba(236,236,241,0.5)">${esc(x.detail)}</div></div>
      </div>`;
    })
    .join("");
  return `<div>
    <div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap">
      <span data-content style="font-size:15px;font-weight:600">${esc(d.title)}</span>
      <span style="font-size:12.5px;color:rgba(236,236,241,0.45)">Scene by scene</span>
      <span data-content style="margin-left:auto;font-size:12.5px;color:rgba(236,236,241,0.6)">${esc(v.tally)}</span>
      <a href="${p}?scene=${encodeURIComponent(s.id)}" style="font-size:12.5px;font-weight:600;padding:7px 13px;border-radius:7px;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2);color:${C.ink};text-decoration:none">The whole film</a>
    </div>

    <div style="margin-top:22px;padding:5px;border-radius:10px;background:rgba(236,236,241,0.045);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.05)"><div style="display:flex;gap:3px;height:46px">${strip}</div></div>
    <div style="margin-top:9px;display:flex;gap:16px;flex-wrap:wrap;align-items:center;font-size:12px;color:rgba(236,236,241,0.5)">${legend}<span data-content style="margin-left:auto;font-variant-numeric:tabular-nums">${fmt(filmS)}</span></div>

    <div style="margin-top:30px;display:flex;gap:16px;align-items:flex-end;flex-wrap:wrap">
      <div style="flex:1 1 360px;min-width:0">
        <div style="display:flex;gap:14px;align-items:baseline;flex-wrap:wrap">
          <span data-content style="font-size:13px;color:rgba(236,236,241,0.5);font-variant-numeric:tabular-nums">${esc(s.where)}</span>
          <span data-content style="font-size:30px;font-weight:600;letter-spacing:-0.025em;line-height:1.15">${esc(s.title)}</span>
        </div>
        ${s.question ? `<div style="margin-top:10px;font-size:15px;line-height:1.5"><span style="font-weight:600;color:${s.question.kind === "Raises" ? "#B9C6FF" : ACCENT.green}">${s.question.kind}</span> <span data-content style="color:rgba(236,236,241,0.75)">${esc(s.question.text)}</span></div>` : ""}
      </div>
      <div style="flex:none;display:flex;gap:8px">${arrow(v.prev, "‹", "Previous scene")}${arrow(v.next, "›", "Next scene (→)")}</div>
    </div>

    ${d.shots ? pair(d.projectId, v, d.shots) : ""}
    <div style="margin-top:12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      ${d.shots ? `<button type="button" data-play-from="0" style="font:inherit;font-size:13px;font-weight:600;padding:8px 14px;border:0;border-radius:8px;background:${C.ink};color:${C.canvas};cursor:pointer">Play the scene</button>` : ""}
      <span data-content style="font-size:12.5px;color:rgba(236,236,241,0.5);font-variant-numeric:tabular-nums">${fmt(Math.round(s.durS))}</span>
    </div>

    <div style="margin-top:34px;display:flex;gap:28px;align-items:flex-start;flex-wrap:wrap">
      <div style="flex:1 1 480px;min-width:0">
        <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><span style="font-size:18px;font-weight:600">From rough to finished</span><span data-content style="font-size:12.5px;color:rgba(236,236,241,0.5)">${esc(v.shotsLine)}</span></div>
        <div style="margin-top:14px;display:flex;flex-direction:column;gap:8px">${v.shots.map((c) => card(d.projectId, s.id, c)).join("")}</div>
        ${waysBlock(d.projectId, s.id, d.ways ?? [])}
      </div>
      <div style="flex:0 1 320px;min-width:min(280px,100%);display:flex;flex-direction:column;gap:12px">
        ${
          v.finished
            ? `<div style="padding:16px 18px;border-radius:12px;background:rgba(94,201,143,0.08);box-shadow:inset 0 0 0 1px rgba(94,201,143,0.3)">
                <div data-content style="font-size:14px;font-weight:600">${esc(v.finished.head)}</div>
                <div data-content style="margin-top:4px;font-size:12.5px;color:rgba(236,236,241,0.6)">${esc(v.finished.sub)}</div>
                ${v.finished.next ? `<a href="${go(v.finished.next.id)}" data-content style="display:inline-block;margin-top:10px;font-size:12.5px;font-weight:600;color:${C.ink}">Next: “${esc(v.finished.next.title)}”</a>` : ""}
              </div>`
            : ""
        }
        <div style="padding:16px 18px;border-radius:12px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)">
          <div style="font-size:14px;font-weight:600">This scene</div>
          <div style="margin-top:12px;display:flex;flex-direction:column;gap:12px">${steps}</div>
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid ${C.hairline};font-size:12.5px;line-height:1.55;color:rgba(236,236,241,0.6)">${
            /* The canvas's sentence around the step's name, the name marked as the film's. */
            v.nextStep >= 0 && v.nextStep < 4
              ? `Next: <span data-content>${v.steps[v.nextStep].name.toLowerCase()}</span><span> — the first card on the left with a blue button.</span>`
              : esc(v.nextLine)
          }</div>
          ${
            v.watchNext
              ? `<form method="post" action="${p}/scenes/watched" style="margin:10px 0 0"><input type="hidden" name="scene" value="${esc(s.id)}"><button type="submit" style="font:inherit;font-size:12.5px;font-weight:600;padding:7px 13px;border:0;border-radius:${RADIUS.button};background:rgba(111,140,255,0.16);color:#B9C6FF;cursor:pointer">Watch it through</button></form>`
              : ""
          }
        </div>
        ${
          d.today
            ? `<div style="padding:14px 18px;border-radius:12px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)">
                <div style="font-size:13px;font-weight:600">Today</div>
                <div data-content style="margin-top:6px;font-size:12.5px;line-height:1.5;color:rgba(236,236,241,0.6)">${esc(d.today.line)}</div>
                <div style="margin-top:10px;display:flex;gap:3px;flex-wrap:wrap">${d.today.dots.map((on) => `<span style="width:12px;height:12px;border-radius:3px;background:${on ? ACCENT.green : "transparent"};box-shadow:${on ? "none" : "inset 0 0 0 1.5px rgba(236,236,241,0.2)"}"></span>`).join("")}</div>
              </div>`
            : ""
        }
        <a href="${p}?scene=${encodeURIComponent(s.id)}" style="font-size:${SIZE.secondary};color:rgba(236,236,241,0.6);text-decoration:underline">Other ways to tell this scene, in the Studio</a>
      </div>
    </div>
  </div>`;
}
