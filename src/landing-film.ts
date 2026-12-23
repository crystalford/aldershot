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
  const KIND: Record<string, [string, string]> = { found: ["Scout found it · NASA archive", "#4F5BE8"], archive: ["Your archive", "#35C46B"], you: ["You, on camera", "#7BE66B"], card: ["Words on screen", "#ECECF1"], sketch: ["Drawn in code", "#9A7BFF"], depict: ["Depiction · made with AI", "#6F8CFF"] };
  /* What can develop here. A generated picture can't yet, so that shot waits as a sketch. */
  const MADE = (kind: string) => kind !== "depict";

  type Rect = { x: number; y: number; w: number; h: number; fill: string; op: number; rx: number; stroke: string; sw: number; dash: string };
  type Circ = { cx: number; cy: number; r: number; fill: string; op: number; stroke: string; sw: number; filt: string };
  type Path = { d: string; stroke: string; sw: number; op: number; dash: string; off: number; fill: string };
  type Text = { text: string; l: string; t: string; fs: string; font: string; color: string; w: string; op: number };
  type Pic = { rects: Rect[]; circles: Circ[]; paths: Path[]; texts: Text[]; art?: (id: string) => string };

  /*
   * A PICTURE IN COLOUR (decision 58; the owner, 22 Dec: "I want to see some
   * color too, like some imagery… I don't want it to be, you know, blank… a
   * bright blue, like the sky, and some green, like a landscape shot. Vivid
   * colors. Perhaps animated too", and then, of a first try in pixels: "I
   * think the pixel will probably make it look bad instead of like high
   * fidelity… I was thinking of like Aldershot, like you know, the city, and
   * using that as like a landscape").
   *
   * Every picture on the page was dark grey on darker grey: a developed shot
   * looked like one still waiting. A shot that is made is in colour now, and
   * one that isn't stays the dark sketch it was, so colour means made.
   *
   * One place, drawn in code (invariant 8: graphics are code): a bay under a
   * long level ridge, the way Aldershot sits on Burlington Bay under the
   * escarpment, with a wooded shore between. By day for a shot of you, the
   * same view at night for one Scout found, and the day faded for an old
   * clip. It is a drawing of a kind of place and a photograph of nowhere.
   *
   * It moves by the page's own keyframes (clouds, light on the water, stars),
   * not by being drawn again, so its markup is the same for as long as a
   * shot is up and the page writes it once.
   */
  const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const DAY = { sky: ["#0A47D6", "#2A82FF", "#86C6FF", "#D6EEFF"], far: ["#7FC0DA", "#5AA3C2"], mid: ["#35BD70", "#1F9457"], midLit: "#6BDD8E", field: "#8BEA6C", near: ["#17884F", "#0E663A"], nearLit: "#3CC06C", pine: "#0B5632", water: ["#5AB0FF", "#1766DE", "#0A42AC"], glint: "#FFFFFF", fore: ["#35D872", "#0FA050"] };
  const NIGHT = { sky: ["#050B30", "#0C2080", "#2E4CCB", "#5B78F0"], far: ["#3154BE", "#2545A6"], mid: ["#1B3A96", "#132C7A"], midLit: "#3D62D0", field: "#2C4CB4", near: ["#0E2160", "#091648"], nearLit: "#1D3A8E", pine: "#060E2C", water: ["#2247B8", "#0B2274", "#050F44"], glint: "#D5DEFF", fore: ["#16308A", "#0A1A58"] };
  function bay(id: string, mode: string): string {
    const night = mode === "night", C = night ? NIGHT : DAY, u = (n: string) => "url(#" + id + "-" + n + ")";
    /* The ridge is long and level, as an escarpment is, and falls away at one end; the hills under it roll; the shore is low. */
    const far = (x: number) => 222 + 5 * Math.sin(x * 0.005 + 0.6) + 3 * Math.sin(x * 0.023 + 2) + (x > 700 ? Math.pow((x - 700) / 260, 2) * 46 : 0);
    const mid = (x: number) => 272 + 16 * Math.sin(x * 0.009 + 1.1) + 7 * Math.sin(x * 0.027);
    const near = (x: number) => 328 + 8 * Math.sin(x * 0.008 + 2.4) + 4 * Math.sin(x * 0.037 + 1);
    const land = (f: (x: number) => number, bottom: number) => { let d = "M0 " + bottom + "L0 " + r1(f(0)); for (let x = 16; x <= 960; x += 16) d += "L" + x + " " + r1(f(x)); return d + "L960 " + bottom + "Z"; };
    /* The tops of trees along a line of land: what makes a hill a wooded one. */
    const crowns = (f: (x: number) => number, n: number, lo: number, hi: number, dx: number, dy: number, seed: number) => { let o = ""; for (let i = 0; i < n; i++) { const x = (i + rnd(seed + i) * 0.8) * (960 / n), r = lo + rnd(seed + 50 + i) * (hi - lo); o += '<circle cx="' + r1(x + dx) + '" cy="' + r1(f(x) + dy + r * 0.3) + '" r="' + r1(r) + '"></circle>'; } return o; };
    const grad = (n: string, stops: string[], at?: number[]) => '<linearGradient id="' + id + "-" + n + '" x1="0" y1="0" x2="0" y2="1">' + stops.map((c, i) => '<stop offset="' + (at ? at[i] : i / (stops.length - 1)) + '" stop-color="' + c + '"></stop>').join("") + "</linearGradient>";
    const lx = night ? 690 : 770, ly = night ? 124 : 112;
    let o = "<defs>" + grad("sky", C.sky, [0, 0.42, 0.8, 1]) + grad("far", C.far) + grad("mid", C.mid) + grad("near", C.near) + grad("water", C.water, [0, 0.45, 1]) + grad("fore", C.fore) + grad("cloud", night ? ["#3A56C8", "#22379A"] : ["#FFFFFF", "#CFE6FF"]) +
      '<radialGradient id="' + id + '-halo"><stop offset="0" stop-color="' + (night ? "#C9D6FF" : "#FFFDF0") + '" stop-opacity="' + (night ? 0.6 : 0.95) + '"></stop><stop offset="0.3" stop-color="' + (night ? "#8FA6FF" : "#FFFDF0") + '" stop-opacity="' + (night ? 0.22 : 0.4) + '"></stop><stop offset="1" stop-color="' + (night ? "#8FA6FF" : "#FFFDF0") + '" stop-opacity="0"></stop></radialGradient>' +
      '<linearGradient id="' + id + '-refl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.near[1] + '" stop-opacity="0.7"></stop><stop offset="1" stop-color="' + C.near[1] + '" stop-opacity="0"></stop></linearGradient>' +
      '<radialGradient id="' + id + '-edge" cx="0.5" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#03060F" stop-opacity="0"></stop><stop offset="1" stop-color="#03060F" stop-opacity="' + (night ? 0.42 : 0.3) + '"></stop></radialGradient>' +
      '<filter id="' + id + '-soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"></feGaussianBlur></filter></defs>';
    o += '<rect width="960" height="540" fill="' + u("sky") + '"></rect>';
    if (night) {
      for (let i = 0; i < 90; i++) { const x = rnd(i) * 960, y = rnd(i + 200) * 250, r = 0.7 + rnd(i + 400) * 1.7; o += '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(r) + '" fill="#FFFFFF" style="animation:lnTwinkle ' + (2.4 + (i % 5) * 0.7) + "s ease-in-out " + r1((i % 7) * 0.4) + 's infinite"></circle>'; }
    }
    o += '<circle cx="' + lx + '" cy="' + ly + '" r="' + (night ? 190 : 230) + '" fill="' + u("halo") + '"></circle>';
    o += night
      ? '<circle cx="' + lx + '" cy="' + ly + '" r="44" fill="#F6F4E8"></circle><g fill="#DEDBCB" opacity="0.75"><circle cx="' + (lx - 14) + '" cy="' + (ly - 10) + '" r="8"></circle><circle cx="' + (lx + 12) + '" cy="' + (ly + 6) + '" r="11"></circle><circle cx="' + (lx - 6) + '" cy="' + (ly + 20) + '" r="6"></circle><circle cx="' + (lx + 20) + '" cy="' + (ly - 18) + '" r="5"></circle></g>'
      : '<circle cx="' + lx + '" cy="' + ly + '" r="36" fill="#FFFEF4"></circle>';
    /* Clouds: a few rounded heaps, lit from above, drifting. */
    const cloud = (cx: number, cy: number, k: number, secs: number) => '<g fill="' + u("cloud") + '" opacity="' + (night ? 0.5 : 0.97) + '" style="animation:lnDrift ' + secs + 's ease-in-out infinite alternate"><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r1(96 * k) + '" ry="' + r1(20 * k) + '"></ellipse><ellipse cx="' + r1(cx - 44 * k) + '" cy="' + r1(cy - 14 * k) + '" rx="' + r1(44 * k) + '" ry="' + r1(28 * k) + '"></ellipse><ellipse cx="' + r1(cx + 4 * k) + '" cy="' + r1(cy - 28 * k) + '" rx="' + r1(56 * k) + '" ry="' + r1(38 * k) + '"></ellipse><ellipse cx="' + r1(cx + 56 * k) + '" cy="' + r1(cy - 12 * k) + '" rx="' + r1(42 * k) + '" ry="' + r1(26 * k) + '"></ellipse></g>';
    o += cloud(170, 118, 1, 46) + cloud(470, 190, 0.7, 62) + cloud(900, 214, 0.62, 54) + (night ? "" : cloud(330, 60, 0.45, 70));
    o += '<path d="' + land(far, 320) + '" fill="' + u("far") + '"></path><path d="' + land((x) => far(x) + 9, 320) + '" fill="' + C.far[1] + '" opacity="0.55"></path>';
    o += '<g fill="' + C.mid[0] + '">' + crowns(mid, 46, 9, 16, 0, 0, 7) + '</g><path d="' + land(mid, 362) + '" fill="' + u("mid") + '"></path><g fill="' + C.field + '" opacity="' + (night ? 0.4 : 0.9) + '"><ellipse cx="250" cy="318" rx="120" ry="13"></ellipse><ellipse cx="610" cy="308" rx="150" ry="11"></ellipse><ellipse cx="860" cy="322" rx="90" ry="9"></ellipse></g><g fill="' + C.midLit + '" opacity="' + (night ? 0.5 : 0.75) + '">' + crowns(mid, 30, 5, 9, night ? 4 : -4, 4, 91) + "</g>";
    o += '<rect y="350" width="960" height="190" fill="' + u("water") + '"></rect>';
    if (night) { let l = ""; for (let i = 0; i < 26; i++) { const x = 40 + rnd(i + 900) * 880; l += '<circle cx="' + r1(x) + '" cy="' + r1(near(x) - 4 + rnd(i + 950) * 8) + '" r="5" opacity="0.22"></circle><circle cx="' + r1(x) + '" cy="' + r1(near(x) - 4 + rnd(i + 950) * 8) + '" r="1.7"></circle>'; } o += '<g fill="#FFF6DC">' + l + "</g>"; }
    o += '<g fill="' + C.near[0] + '">' + crowns(near, 38, 12, 22, 0, -2, 300) + '</g><path d="' + land(near, 362) + '" fill="' + u("near") + '"></path><g fill="' + C.nearLit + '" opacity="' + (night ? 0.55 : 0.85) + '">' + crowns(near, 26, 6, 11, night ? 6 : -6, 2, 517) + "</g>";
    { let p = ""; for (let i = 0; i < 9; i++) { const x = 30 + rnd(i + 700) * 900, h = 30 + rnd(i + 720) * 22, y = near(x) + 8; p += '<path d="M' + r1(x) + " " + r1(y - h) + "L" + r1(x - h * 0.28) + " " + r1(y) + "L" + r1(x + h * 0.28) + " " + r1(y) + 'Z"></path>'; } o += '<g fill="' + C.pine + '">' + p + "</g>"; }
    o += '<rect y="362" width="960" height="60" fill="' + u("refl") + '"></rect>';
    /* The light on the water: short strokes that come and go, thickest under the sun or the moon. */
    { let g = ""; for (let i = 0; i < 34; i++) { const under = i < 16, y = 372 + rnd(i + 40) * 150, w = (under ? 26 : 16) + rnd(i + 60) * (under ? 70 : 44) * (0.5 + (y - 372) / 150), x = under ? lx - w / 2 + (rnd(i + 80) - 0.5) * (40 + (y - 372) * 0.9) : rnd(i + 100) * 960; g += '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + (y > 470 ? 3.2 : 2.2) + '" rx="1.6" opacity="' + r1(under ? 0.85 : 0.5) + '" style="animation:lnGlint ' + r1(2.2 + (i % 6) * 0.5) + "s ease-in-out " + r1((i % 9) * 0.3) + 's infinite"></rect>'; } o += '<g fill="' + C.glint + '">' + g + "</g>"; }
    if (!night) o += '<g style="animation:lnDrift 38s ease-in-out infinite alternate"><path d="M262 408L262 368L290 404Z" fill="#FFFFFF"></path><path d="M258 408L258 378L240 404Z" fill="#E6F1FF"></path><path d="M236 410L296 410L288 418L244 418Z" fill="#0B2C66"></path><rect x="240" y="421" width="52" height="2.4" rx="1.2" fill="#FFFFFF" opacity="0.55"></rect></g>';
    /* Near the lens and out of focus: what gives it depth. */
    o += '<g filter="' + u("soft") + '"><ellipse cx="60" cy="560" rx="230" ry="80" fill="' + C.fore[0] + '"></ellipse><ellipse cx="930" cy="570" rx="210" ry="74" fill="' + C.fore[1] + '"></ellipse><ellipse cx="250" cy="585" rx="150" ry="52" fill="' + C.fore[1] + '"></ellipse></g>';
    return o + '<rect width="960" height="540" fill="' + u("edge") + '"></rect>';
  }

  function pic(kind: string, t: number, ghost: boolean, label: string): Pic {
    const R: Rect[] = [], C: Circ[] = [], P: Path[] = [], T: Text[] = [];
    let art: ((id: string) => string) | undefined;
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
      rect(0, 0, 960, 540, "#14104A");
      for (let i = 0; i < 9; i++) { const x = 120 + i * 90; path("M" + x + " 470 L" + (480 + (x - 480) * 0.25) + " 200", "#8F7BFF", 3, 0.75); }
      for (let i = 0; i < 26; i++) { const a = i * 2.4 + t * 0.6, rr = 60 + (i % 7) * 26; circ(480 + Math.cos(a) * rr * 1.6, 200 + Math.sin(a) * rr * 0.45, 5 + (i % 3), i % 4 === 0 ? "#6FE3FF" : "#D5CCFF", 0.6 + (i % 4) * 0.12); }
    } else if (kind === "found") {
      /* What Scout found: the same place at night, coming up out of the dark as a picture does when it arrives. */
      art = (id) => '<g style="animation:lnArrive 1.4s ease both">' + bay(id, "night") + "</g>";
    } else if (kind === "archive") {
      /* An old clip of it: the colour gone thin, and the scratches of film. */
      art = (id) => '<defs><filter id="' + id + '-old"><feColorMatrix type="saturate" values="0.38"></feColorMatrix><feComponentTransfer><feFuncR type="linear" slope="0.92" intercept="0.06"></feFuncR><feFuncG type="linear" slope="0.94" intercept="0.06"></feFuncG><feFuncB type="linear" slope="0.9" intercept="0.1"></feFuncB></feComponentTransfer></filter></defs><g filter="url(#' + id + '-old)">' + bay(id, "day") + "</g>";
      for (let i = 0; i < 26; i++) rect((i * 97) % 960, (i * 53) % 540, 2, 46, "#FFFFFF", 0.1 + (i % 3) * 0.04);
    } else if (kind === "you") {
      /* Your own camera on it: the corners of a viewfinder and the dot that says it is recording. Nobody stands in front
         of it: the owner, of a head and shoulders there, "I don't like the silhouette of the person with the landscape". */
      art = (id) => bay(id, "day") + '<g fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.85"><path d="M48 104V60H92"></path><path d="M868 60H912V104"></path><path d="M912 436V480H868"></path><path d="M92 480H48V436"></path></g><circle cx="884" cy="88" r="9" fill="' + REC + '" style="animation:lnPulse 1.4s ease infinite"></circle>';
    } else if (kind === "card") {
      rect(0, 0, 960, 540, "#0E0E11"); path("M200 330 L" + (200 + Math.min(1, (t % 4) / 1.2) * 300) + " 330", "rgba(236,236,241,0.35)", 2);
      text("NASA lives in the old visual space of Newton — purely rear-view mirror.", "50%", "42%", "4.4cqw", null, "#ECECF1", "70%"); text("McLuhan, in a letter, 1977", "50%", "70%", "2.2cqw", null, "rgba(236,236,241,0.55)");
    } else if (kind === "depict") {
      rect(0, 0, 960, 540, "#0E1020"); circ(300 + Math.sin(t * 0.5) * 30, 220, 160, "#3A4FA0", 0.55, null, 0, "blur"); circ(640, 330, 190, "#6F5AA8", 0.45, null, 0, "blur"); circ(520, 170, 70, "#E8E3D3", 0.85); circ(520, 170, 70, "none", 1, "#0E1020", 8); circ(250, 420, 120, "#2B6B5A", 0.5, null, 0, "blur"); path("M520 240 L520 300", "#E8E3D3", 3, 0.8);
    }
    return { rects: R, circles: C, paths: P, texts: T, ...(art ? { art } : {}) };
  }

  /* A picture as markup: the drawing, then its words over it. `id` names the picture's blur, so two pictures on a page don't share one. */
  function markup(g: Pic, id: string, box?: string): string {
    const blur = g.circles.some((q) => q.filt === "blur");
    const f = (q: Circ) => (q.filt === "blur" ? ' filter="url(#' + id + ')"' : "");
    /* `box` is the part of the picture to show, for one cut to a band across a page. */
    return '<svg viewBox="' + (box || "0 0 960 540") + '" style="position:absolute;inset:0;width:100%;height:100%" aria-hidden="true">' +
      (blur ? '<defs><filter id="' + id + '" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="38"></feGaussianBlur></filter></defs>' : "") +
      (g.art ? g.art(id) : "") +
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
  /* The third is the film's style, said in a person's own words (src/film-style.ts): kept as a rule, free, and what is already made is made again only if they say so. */
  const ASKS = ["Make act two feel like an old documentary, NASA footage wherever it exists", "Keep it free, and add captions", "Slower and darker, like the opening of Dune"];
  const PLANS: Array<[string, Array<[string, string]>, string]> = [
    ["Here’s the plan for act two — 3 steps.", [["Scout looks for 4 real shots — NASA, the archives, the news", "4"], ["Fade between sections, like a TV documentary", ""], ["Sketch draws the 2 shots still waiting", "2"]], "6 shots for the crew · nothing to pay"],
    ["Here’s the plan for the whole film — 3 steps.", [["Use only free pictures — drawings, archive footage and text", ""], ["Captions on every spoken line", ""], ["Sketch draws 11 shots still waiting for a picture", "11"]], "11 shots for the crew · nothing to pay"],
    ["That’s the film’s style now — in your words.", [["Kept as a rule you can read, change or clear", ""], ["Every scene made from here on is made to it", ""], ["The 2 scenes already made can be made again to it", "2"]], "Free to keep · making a scene again runs on your own Claude key"],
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

  return { SHOTS, LEGEND, ASKS, MOVES, pic, markup, hero, moves, plan, esc, bay };
}

/** The still a page shows before its script runs, and keeps when motion is turned down. */
export const LANDING_STILL_S = 5.3;
