/**
 * THE LANDING'S MOVING PICTURES — design/canvas/Landing.dc.html's `pic`,
 * its hero (the sample film developing, shot by shot), the four ways a shot
 * can go, and the directing card working through a plan.
 *
 * One engine, run twice: the server draws the still a page without script
 * shows (and the one a person who asked for less motion keeps), and the
 * page's script draws every frame after, from this function's own source
 * (src/ui/pages/landing.ts sends `landingEngine.toString()`), the way the
 * film player sends the drawing engine. So the page can't move in a way the
 * server would not draw.
 *
 * WHERE IT DEPARTS FROM THE CANVAS, both for the same reason — nothing here
 * makes a generated picture yet:
 *   - the hero's painted Kepler (`depict`) never develops: it stays a sketch
 *     of what goes there, and the legend has no Depiction square;
 *   - the directing card has the canvas's first and third asks, not the
 *     second ("Generate a painted picture…"), whose plan is a generation and
 *     editing devices this build has no step for.
 *
 * Everything inside the factory is self-contained — no imports, nothing
 * from the module — because it is sent to the browser as text.
 */
export function landingEngine() {
  const REC = "#EF5B4F", GREEN = "#5EC98F", WORK = "#6F8CFF";
  const fmt = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
  const esc = (v: unknown) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  /* The sample film's opening, as a strip: [seconds, kind, the line under it, what stands in until it's real]. */
  const SHOTS: Array<[number, string, string, string]> = [
    [20, "found", "No voice. Just the picture arriving.", "Mariner 4’s first picture, coloured by hand"],
    [25, "archive", "“Eighteenth-century types… never been through the real course.”", "McLuhan, on camera"],
    [30, "you", "He said it like a throwaway. The first time I heard it, I heard “never been there.”", "You, on camera"],
    [20, "card", "NASA lives in the old visual space of Newton — purely rear-view mirror.", "His 1977 letter"],
    [30, "sketch", "NASA thought of space as a road with places on it.", "A road dissolving into signals"],
    [30, "depict", "The man who wrote the maths also wrote the dream.", "Kepler’s dream, painted"],
    [20, "found", "The countdown reaches zero.", "Frau im Mond, 1929"],
    [28, "sketch", "It began with a sound: one watt, on frequencies any radio could hear.", "Rings spreading from Sputnik"],
    [40, "archive", "America watched Ranger 9 fall into a crater, live.", "Ranger 9’s last frames"],
    [24, "you", "The probe was the camera, and the climax was its death.", "You, on camera"],
  ];
  const KIND: Record<string, [string, string]> = { found: ["Scout found it · NASA archive", "#8FA3B8"], archive: ["Your archive", "#D8CFB8"], you: ["You, on camera", "#ECECF1"], card: ["Words on screen", "#C9C2D8"], sketch: ["Drawn in code", "#9A8FD0"], depict: ["Depiction · made with AI", "#6F8CFF"] };
  /* What can develop here. A generated picture can't yet, so that shot waits as a sketch. */
  const MADE = (kind: string) => kind !== "depict";

  type Rect = { x: number; y: number; w: number; h: number; fill: string; op: number; rx: number; stroke: string; sw: number; dash: string };
  type Circ = { cx: number; cy: number; r: number; fill: string; op: number; stroke: string; sw: number; filt: string };
  type Path = { d: string; stroke: string; sw: number; op: number; dash: string; off: number; fill: string };
  type Text = { text: string; l: string; t: string; fs: string; font: string; color: string; w: string; op: number };
  type Pic = { rects: Rect[]; circles: Circ[]; paths: Path[]; texts: Text[] };

  function pic(kind: string, t: number, ghost: boolean, label: string): Pic {
    const R: Rect[] = [], C: Circ[] = [], P: Path[] = [], T: Text[] = [];
    const rect = (x: number, y: number, w: number, h: number, fill: string, op?: number, rx?: number, stroke?: string, sw?: number, dash?: string) => R.push({ x, y, w, h, fill, op: op == null ? 1 : op, rx: rx || 0, stroke: stroke || "none", sw: sw || 0, dash: dash || "none" });
    const circ = (cx: number, cy: number, r: number, fill: string, op?: number, stroke?: string | null, sw?: number, filt?: string) => C.push({ cx, cy, r, fill, op: op == null ? 1 : op, stroke: stroke || "none", sw: sw || 0, filt: filt || "none" });
    const path = (d: string, stroke: string | null, sw: number, op?: number, dash?: string | null, off?: number, fill?: string) => P.push({ d, stroke: stroke || "none", sw: sw || 0, op: op == null ? 1 : op, dash: dash || "none", off: off || 0, fill: fill || "none" });
    const text = (text: string, l: string, tp: string, fs: string, font?: string | null, color?: string, w?: string, op?: number) => T.push({ text, l, t: tp, fs, font: font || "'Instrument Sans',sans-serif", color: color || "#ECECF1", w: w || "80%", op: op == null ? 1 : op });
    if (ghost) {
      rect(0, 0, 960, 540, "#0B0B0E"); rect(70, 60, 820, 420, "none", 1, 18, "rgba(236,236,241,0.28)", 3, "14 12");
      path("M320 330 Q480 " + (180 + Math.sin(t * 1.6) * 30) + " 640 300", "rgba(236,236,241,0.4)", 4, 1, "0.6 0.4", -(t * 0.3) % 1);
      circ(320, 330, 9, "rgba(236,236,241,0.5)"); circ(640, 300, 9, "rgba(236,236,241,0.5)");
      text("A sketch of what goes here", "50%", "28%", "3.4cqw", null, "rgba(236,236,241,0.6)"); text(label, "50%", "73%", "2.8cqw", null, "rgba(236,236,241,0.45)");
      return { rects: R, circles: C, paths: P, texts: T };
    }
    if (kind === "sketch") {
      rect(0, 0, 960, 540, "#0E0D14");
      for (let i = 0; i < 9; i++) { const x = 120 + i * 90; path("M" + x + " 470 L" + (480 + (x - 480) * 0.25) + " 200", "rgba(154,143,208,0.5)", 2.5, 0.6); }
      for (let i = 0; i < 26; i++) { const a = i * 2.4 + t * 0.6, rr = 60 + (i % 7) * 26; circ(480 + Math.cos(a) * rr * 1.6, 200 + Math.sin(a) * rr * 0.45, 4 + (i % 3), "#B7AEE6", 0.4 + (i % 4) * 0.12); }
    } else if (kind === "found") {
      rect(0, 0, 960, 540, "#0C0C0D");
      for (let y = 0; y < 18; y++) for (let x = 0; x < 30; x++) { const v = (Math.sin(x * 0.7 + y * 1.3) + Math.sin(x * 0.23 - y * 0.4 + t * 0.4)) * 0.25 + 0.5, show = (x + y * 30) < ((t * 120) % 700); rect(120 + x * 24, 60 + y * 24, 22, 22, show ? "rgb(" + Math.round(180 * v + 40) + "," + Math.round(140 * v + 50) + "," + Math.round(110 * v + 60) + ")" : "#141416", 0.9); }
      text("NASA · 1965", "86%", "92%", "2.2cqw", null, "rgba(236,236,241,0.7)", "20%");
    } else if (kind === "archive") {
      rect(0, 0, 960, 540, "#1A1814"); rect(0, 0, 960, 540, "#000", 0.25); circ(480, 230, 92, "#0C0B09"); rect(330, 310, 300, 260, "#0C0B09", 1, 120);
      for (let i = 0; i < 40; i++) rect((i * 97 + Math.floor(t * 12) * 37) % 960, (i * 53) % 540, 2, 40, "#E8E0CC", 0.07);
      text("Your clip · programme unknown", "50%", "92%", "2.2cqw", null, "rgba(236,236,241,0.6)", "60%");
    } else if (kind === "you") {
      rect(0, 0, 960, 540, "#1D1C22"); circ(700, 120, 260, "#ECECF1", 0.04); const b = Math.sin(t * 6) * 2; circ(480, 236 + b, 66, "#0D0C10"); rect(334, 306 + b, 292, 300, "#0D0C10", 1, 126); circ(68, 52, 9, REC, 0.5 + 0.5 * Math.abs(Math.sin(t * 2)));
    } else if (kind === "card") {
      rect(0, 0, 960, 540, "#0E0E11"); path("M200 330 L" + (200 + Math.min(1, (t % 4) / 1.2) * 300) + " 330", "rgba(236,236,241,0.35)", 2);
      text("NASA lives in the old visual space of Newton — purely rear-view mirror.", "50%", "42%", "4.4cqw", null, "#ECECF1", "70%"); text("McLuhan, in a letter, 1977", "50%", "70%", "2.2cqw", null, "rgba(236,236,241,0.55)");
    } else if (kind === "depict") {
      rect(0, 0, 960, 540, "#0E1020"); circ(300 + Math.sin(t * 0.5) * 30, 220, 160, "#3A4FA0", 0.55, null, 0, "blur"); circ(640, 330, 190, "#6F5AA8", 0.45, null, 0, "blur"); circ(520, 170, 70, "#E8E3D3", 0.85); circ(520, 170, 70, "none", 1, "#0E1020", 8); circ(250, 420, 120, "#2B6B5A", 0.5, null, 0, "blur"); path("M520 240 L520 300", "#E8E3D3", 3, 0.8);
    }
    return { rects: R, circles: C, paths: P, texts: T };
  }

  /* A picture as markup: the drawing, then its words over it. `id` names the picture's blur, so two pictures on a page don't share one. */
  function markup(g: Pic, id: string): string {
    const blur = g.circles.some((q) => q.filt === "blur");
    const f = (q: Circ) => (q.filt === "blur" ? ' filter="url(#' + id + ')"' : "");
    return '<svg viewBox="0 0 960 540" style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true">' +
      (blur ? '<defs><filter id="' + id + '" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="38"></feGaussianBlur></filter></defs>' : "") +
      g.rects.map((q) => '<rect x="' + q.x + '" y="' + q.y + '" width="' + q.w + '" height="' + q.h + '" rx="' + q.rx + '" fill="' + q.fill + '" stroke="' + q.stroke + '" stroke-width="' + q.sw + '" stroke-dasharray="' + q.dash + '" opacity="' + q.op + '"></rect>').join("") +
      g.circles.map((q) => '<circle cx="' + q.cx + '" cy="' + q.cy + '" r="' + q.r + '" fill="' + q.fill + '" stroke="' + q.stroke + '" stroke-width="' + q.sw + '" opacity="' + q.op + '"' + f(q) + "></circle>").join("") +
      g.paths.map((q) => '<path d="' + q.d + '" fill="' + q.fill + '" stroke="' + q.stroke + '" stroke-width="' + q.sw + '" stroke-linecap="round" pathLength="1" stroke-dasharray="' + q.dash + '" stroke-dashoffset="' + q.off + '" opacity="' + q.op + '"></path>').join("") +
      "</svg>" +
      g.texts.map((x) => '<div data-content style="position:absolute;left:' + x.l + ";top:" + x.t + ";width:" + x.w + ";transform:translate(-50%,-50%);text-align:center;font-family:" + x.font + ";font-size:" + x.fs + ";line-height:1.25;color:" + x.color + ";opacity:" + x.op + '">' + esc(x.text) + "</div>").join("");
  }

  /* The hero: the film develops a shot every two seconds, and the player walks through it a shot every 2.6. */
  function hero(t: number) {
    const CYCLE = 26, ct = t % CYCLE, devN = Math.min(SHOTS.length, Math.floor(ct / 2) + 1), total = 1200;
    const made = (i: number) => i < devN && MADE(SHOTS[i][1]);
    const showI = Math.floor(t / 2.6) % SHOTS.length, sh = SHOTS[showI], ghost = !made(showI);
    const devSecs = 284 + SHOTS.reduce((a, s, i) => a + (made(i) ? s[0] : 0), 0) * 1.2;
    return {
      pic: markup(pic(sh[1], t, ghost, sh[3]), "ln-hero-blur"),
      clock: fmt(Math.min(total, devSecs)) + " of 20:00 developed",
      line: sh[2],
      tag: ghost ? "Waiting · " + (sh[1] === "you" ? "yours to shoot" : sh[1] === "found" ? "Scout is looking" : "a sketch for now") : KIND[sh[1]][0],
      tagColor: ghost ? "rgba(236,236,241,0.7)" : "#ECECF1",
      tagAnim: ghost ? "lnPulse 1.4s ease infinite" : "none",
      strip: SHOTS.map((s, i) => {
        const dev = made(i), cur = i === showI;
        return { flex: String(s[0]), title: s[3], bg: dev ? KIND[s[1]][1] : "transparent", ring: (dev ? "" : "inset 0 0 0 1.5px rgba(236,236,241,0.25)") + (cur ? (dev ? "" : ", ") + "0 0 0 2px #ECECF1" : "") || "none" };
      }),
    };
  }
  const LEGEND = [
    { name: "Not made yet — shows as a sketch", bg: "transparent", ring: "inset 0 0 0 1.5px rgba(236,236,241,0.3)" },
    { name: "Found", bg: KIND.found[1], ring: "none" },
    { name: "Drawn", bg: KIND.sketch[1], ring: "none" },
    { name: "Yours", bg: KIND.archive[1], ring: "none" },
  ];

  /* The four ways a shot can go, each a little picture of itself. */
  const MOVES: Array<[string, string, string, string]> = [
    ["Keep the sketch", "free", "Drawn in code from real numbers. It updates as you type.", "sketch"],
    ["Find real footage", "free", "Scout finds it, links to the original and credits it.", "found"],
    ["Use your own", "free", "You on camera, a clip, a photo or a document.", "you"],
    ["Generate a picture", "Planned", "Based on the sketch. Drawn or painted, and labelled.", "depict"],
  ];
  const moves = (t: number) => MOVES.map((m, i) => markup(pic(m[3], t + i * 3, false, ""), "ln-move-blur-" + i));

  /* Directing: say a change, see the plan, and watch it worked through. */
  const ASKS = ["Make act two feel like an old documentary, NASA footage wherever it exists", "Keep it free, and add captions"];
  const PLANS: Array<[string, Array<[string, string]>, string]> = [
    ["Here’s the plan for act two — 3 steps.", [["Scout looks for 4 real shots — NASA, the archives, the news", "4"], ["Fade between sections, like a TV documentary", ""], ["Sketch draws the 2 shots still waiting", "2"]], "6 shots for the crew · nothing to pay"],
    ["Here’s the plan for the whole film — 3 steps.", [["Use only free pictures — drawings, archive footage and text", ""], ["Captions on every spoken line", ""], ["Sketch draws 11 shots still waiting for a picture", "11"]], "11 shots for the crew · nothing to pay"],
  ];
  function plan(ask: number, since: number) {
    const P = PLANS[ask] || PLANS[0], pt = since % 9, doneN = Math.min(P[1].length, Math.max(0, Math.floor((pt - 1.5) / 1.6) + 1)), running = pt > 1.5, all = doneN === P[1].length;
    const steps = P[1].map(([label, n], i) => {
      const d = running && i < doneN, w = running && i === doneN;
      return '<div style="display:flex;gap:11px;align-items:baseline;font-size:13.5px;line-height:1.45"><span style="flex:none;width:8px;height:8px;border-radius:50%;background:' + (d ? GREEN : w ? WORK : "transparent") + ";box-shadow:" + (d || w ? "none" : "inset 0 0 0 1.5px rgba(236,236,241,0.3)") + ";transform:translateY(-1px);animation:" + (w ? "lnPulse 1s ease infinite" : "none") + '"></span><span data-content style="flex:1;color:' + (d ? "rgba(236,236,241,0.6)" : "#ECECF1") + '">' + esc(label) + '</span><span data-content style="flex:none;font-size:12px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.45)">' + (n ? (d ? n + "/" + n : "0/" + n) : d ? "✓" : "") + "</span></div>";
    }).join("");
    return {
      head: P[0], steps, note: P[2],
      w: running ? (doneN / P[1].length) * 100 + "%" : "0%",
      bar: all ? GREEN : WORK,
      btn: !running ? "Go (Recommended)" : all ? "Watch what it did" : "Working on it",
      btnBg: !running ? "rgba(111,140,255,0.16)" : all ? "#ECECF1" : "rgba(236,236,241,0.08)",
      btnInk: !running ? "#B9C6FF" : all ? "#0E0E11" : "rgba(236,236,241,0.7)",
    };
  }

  return { SHOTS, LEGEND, ASKS, MOVES, pic, markup, hero, moves, plan, esc };
}

/** The still a page shows before its script runs, and keeps when motion is turned down. */
export const LANDING_STILL_S = 7.9;
