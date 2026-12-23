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
  /*
   * A SHOT IN THE STRIP IS A SMALL PICTURE OF ITSELF. The strip was a row of
   * flat blocks, one colour a kind, and the owner said of it: "it looks like
   * a palette, like a color palette that's just underneath the thumbnails…
   * It looks pretty basic, and I'm not sure if I can sign off on that"
   * (decision 59). So a made shot's frame is its own picture, very small:
   * the moon over trees, the Earth over the moon, the rocket, two lines of
   * words, the drawn lines. One not made yet is an empty frame.
   */
  const THUMB: Record<string, string> = {
    found: "radial-gradient(circle closest-side at 62% 40%, #6CC8FF 0 12%, #1A6CF0 34%, transparent 38%), linear-gradient(to bottom, #01020A 0%, #0A1A5C 70%, #B4B7C6 70%, #4A4D60 100%)",
    archive: "linear-gradient(90deg, transparent calc(50% - 1.5px), #F4F7FB calc(50% - 1.5px) calc(50% + 1.5px), transparent calc(50% + 1.5px)) 0 24%/100% 50% no-repeat, linear-gradient(to bottom, #7F9BDD 0%, #C2D3F0 72%, #86BA95 72%, #5F9C77 100%)",
    you: "radial-gradient(circle closest-side at 60% 36%, #F7FAFF 0 38%, transparent 42%), linear-gradient(to bottom, #0A47D6 0%, #86C6FF 66%, #35BD70 66%, #17884F 100%)",
    card: "linear-gradient(#ECECF1, #ECECF1) 50% 40%/56% 2px no-repeat, linear-gradient(rgba(236,236,241,0.5), rgba(236,236,241,0.5)) 50% 62%/32% 2px no-repeat, #1B1B21",
    sketch: "repeating-linear-gradient(108deg, transparent 0 6px, rgba(143,123,255,0.75) 6px 7px), #14104A",
    depict: "#2A2550",
  };
  const KIND: Record<string, string> = { found: "Scout found it · NASA archive", archive: "Your archive", you: "You, on camera", card: "Words on screen", sketch: "Drawn in code", depict: "Depiction · made with AI" };
  const EMPTY = "inset 0 0 0 1px rgba(236,236,241,0.2)";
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
   * Two things are drawn, both in code (invariant 8: graphics are code).
   *
   * The shots are the sample film's own subject. The landscape stood inside
   * the film's frame for an hour and the owner said "it doesn't match the
   * video… if you have the example as NASA, that doesn't really fit now,
   * does it?" So a shot of a film about NASA is the Earth over the moon's
   * horizon, a rocket on its pad, the moon in a daytime sky through your own
   * camera.
   *
   * The bay is the page's own picture, outside the film: a bay under a long
   * level ridge, the way Aldershot sits on Burlington Bay under the
   * escarpment, with a wooded shore between. A drawing of a kind of place
   * and a photograph of nowhere.
   *
   * They move by the page's own keyframes (clouds, light on the water,
   * stars, the Earth coming up), not by being drawn again, so a picture's
   * markup is the same for as long as its shot is up and the page writes it
   * once.
   */
  const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const SKY = ["#0A47D6", "#2A82FF", "#86C6FF", "#D6EEFF"];
  const DAY = { far: ["#7FC0DA", "#5AA3C2"], mid: ["#35BD70", "#1F9457"], midLit: "#6BDD8E", field: "#8BEA6C", near: ["#17884F", "#0E663A"], nearLit: "#3CC06C", pine: "#0B5632", water: ["#5AB0FF", "#1766DE", "#0A42AC"], fore: ["#35D872", "#0FA050"] };
  const grad = (id: string, n: string, stops: string[], at?: number[]) => '<linearGradient id="' + id + "-" + n + '" x1="0" y1="0" x2="0" y2="1">' + stops.map((c, i) => '<stop offset="' + (at ? at[i] : i / (stops.length - 1)) + '" stop-color="' + c + '"></stop>').join("") + "</linearGradient>";
  const edge = (id: string, op: number) => '<radialGradient id="' + id + '-edge" cx="0.5" cy="0.45" r="0.75"><stop offset="0.55" stop-color="#03060F" stop-opacity="0"></stop><stop offset="1" stop-color="#03060F" stop-opacity="' + op + '"></stop></radialGradient>';
  const soft = (id: string, n: string, dev: number) => '<filter id="' + id + "-" + n + '" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="' + dev + '"></feGaussianBlur></filter>';
  /* A cloud: a few rounded heaps, lit from above, drifting. */
  const cloud = (id: string, cx: number, cy: number, k: number, secs: number) => '<g fill="url(#' + id + '-cloud)" opacity="0.97" style="animation:lnDrift ' + secs + 's ease-in-out infinite alternate"><ellipse cx="' + cx + '" cy="' + cy + '" rx="' + r1(96 * k) + '" ry="' + r1(20 * k) + '"></ellipse><ellipse cx="' + r1(cx - 44 * k) + '" cy="' + r1(cy - 14 * k) + '" rx="' + r1(44 * k) + '" ry="' + r1(28 * k) + '"></ellipse><ellipse cx="' + r1(cx + 4 * k) + '" cy="' + r1(cy - 28 * k) + '" rx="' + r1(56 * k) + '" ry="' + r1(38 * k) + '"></ellipse><ellipse cx="' + r1(cx + 56 * k) + '" cy="' + r1(cy - 12 * k) + '" rx="' + r1(42 * k) + '" ry="' + r1(26 * k) + '"></ellipse></g>';
  const land = (f: (x: number) => number, bottom: number) => { let d = "M0 " + bottom + "L0 " + r1(f(0)); for (let x = 16; x <= 960; x += 16) d += "L" + x + " " + r1(f(x)); return d + "L960 " + bottom + "Z"; };
  /* The tops of trees along a line of land: what makes a hill a wooded one. */
  const crowns = (f: (x: number) => number, n: number, lo: number, hi: number, dx: number, dy: number, seed: number) => { let o = ""; for (let i = 0; i < n; i++) { const x = (i + rnd(seed + i) * 0.8) * (960 / n), r = lo + rnd(seed + 50 + i) * (hi - lo); o += '<circle cx="' + r1(x + dx) + '" cy="' + r1(f(x) + dy + r * 0.3) + '" r="' + r1(r) + '"></circle>'; } return o; };

  function bay(id: string): string {
    const C = DAY, u = (n: string) => "url(#" + id + "-" + n + ")";
    /* The ridge is long and level, as an escarpment is, and falls away at one end; the hills under it roll; the shore is low. */
    const far = (x: number) => 222 + 5 * Math.sin(x * 0.005 + 0.6) + 3 * Math.sin(x * 0.023 + 2) + (x > 700 ? Math.pow((x - 700) / 260, 2) * 46 : 0);
    const mid = (x: number) => 272 + 16 * Math.sin(x * 0.009 + 1.1) + 7 * Math.sin(x * 0.027);
    const near = (x: number) => 328 + 8 * Math.sin(x * 0.008 + 2.4) + 4 * Math.sin(x * 0.037 + 1);
    const lx = 770, ly = 112;
    let o = "<defs>" + grad(id, "sky", SKY, [0, 0.42, 0.8, 1]) + grad(id, "far", C.far) + grad(id, "mid", C.mid) + grad(id, "near", C.near) + grad(id, "water", C.water, [0, 0.45, 1]) + grad(id, "cloud", ["#FFFFFF", "#CFE6FF"]) +
      '<radialGradient id="' + id + '-halo"><stop offset="0" stop-color="#FFFDF0" stop-opacity="0.95"></stop><stop offset="0.3" stop-color="#FFFDF0" stop-opacity="0.4"></stop><stop offset="1" stop-color="#FFFDF0" stop-opacity="0"></stop></radialGradient>' +
      '<linearGradient id="' + id + '-refl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + C.near[1] + '" stop-opacity="0.7"></stop><stop offset="1" stop-color="' + C.near[1] + '" stop-opacity="0"></stop></linearGradient>' +
      edge(id, 0.3) + soft(id, "soft", 18) + "</defs>";
    o += '<rect width="960" height="540" fill="' + u("sky") + '"></rect><circle cx="' + lx + '" cy="' + ly + '" r="230" fill="' + u("halo") + '"></circle><circle cx="' + lx + '" cy="' + ly + '" r="36" fill="#FFFEF4"></circle>';
    o += cloud(id, 170, 118, 1, 46) + cloud(id, 470, 190, 0.7, 62) + cloud(id, 900, 214, 0.62, 54) + cloud(id, 330, 60, 0.45, 70);
    o += '<path d="' + land(far, 320) + '" fill="' + u("far") + '"></path><path d="' + land((x) => far(x) + 9, 320) + '" fill="' + C.far[1] + '" opacity="0.55"></path>';
    o += '<g fill="' + C.mid[0] + '">' + crowns(mid, 46, 9, 16, 0, 0, 7) + '</g><path d="' + land(mid, 362) + '" fill="' + u("mid") + '"></path><g fill="' + C.field + '" opacity="0.9"><ellipse cx="250" cy="318" rx="120" ry="13"></ellipse><ellipse cx="610" cy="308" rx="150" ry="11"></ellipse><ellipse cx="860" cy="322" rx="90" ry="9"></ellipse></g><g fill="' + C.midLit + '" opacity="0.75">' + crowns(mid, 30, 5, 9, -4, 4, 91) + "</g>";
    o += '<rect y="350" width="960" height="190" fill="' + u("water") + '"></rect>';
    o += '<g fill="' + C.near[0] + '">' + crowns(near, 38, 12, 22, 0, -2, 300) + '</g><path d="' + land(near, 362) + '" fill="' + u("near") + '"></path><g fill="' + C.nearLit + '" opacity="0.85">' + crowns(near, 26, 6, 11, -6, 2, 517) + "</g>";
    { let p = ""; for (let i = 0; i < 9; i++) { const x = 30 + rnd(i + 700) * 900, h = 30 + rnd(i + 720) * 22, y = near(x) + 8; p += '<path d="M' + r1(x) + " " + r1(y - h) + "L" + r1(x - h * 0.28) + " " + r1(y) + "L" + r1(x + h * 0.28) + " " + r1(y) + 'Z"></path>'; } o += '<g fill="' + C.pine + '">' + p + "</g>"; }
    o += '<rect y="362" width="960" height="60" fill="' + u("refl") + '"></rect>';
    /* The light on the water: short strokes that come and go, thickest under the sun. */
    { let g = ""; for (let i = 0; i < 34; i++) { const under = i < 16, y = 372 + rnd(i + 40) * 150, w = (under ? 26 : 16) + rnd(i + 60) * (under ? 70 : 44) * (0.5 + (y - 372) / 150), x = under ? lx - w / 2 + (rnd(i + 80) - 0.5) * (40 + (y - 372) * 0.9) : rnd(i + 100) * 960; g += '<rect x="' + r1(x) + '" y="' + r1(y) + '" width="' + r1(w) + '" height="' + (y > 470 ? 3.2 : 2.2) + '" rx="1.6" opacity="' + r1(under ? 0.85 : 0.5) + '" style="animation:lnGlint ' + r1(2.2 + (i % 6) * 0.5) + "s ease-in-out " + r1((i % 9) * 0.3) + 's infinite"></rect>'; } o += '<g fill="#FFFFFF">' + g + "</g>"; }
    o += '<g style="animation:lnDrift 38s ease-in-out infinite alternate"><path d="M262 408L262 368L290 404Z" fill="#FFFFFF"></path><path d="M258 408L258 378L240 404Z" fill="#E6F1FF"></path><path d="M236 410L296 410L288 418L244 418Z" fill="#0B2C66"></path><rect x="240" y="421" width="52" height="2.4" rx="1.2" fill="#FFFFFF" opacity="0.55"></rect></g>';
    /* Near the lens and out of focus: what gives it depth. */
    o += '<g filter="' + u("soft") + '"><ellipse cx="60" cy="560" rx="230" ry="80" fill="' + C.fore[0] + '"></ellipse><ellipse cx="930" cy="570" rx="210" ry="74" fill="' + C.fore[1] + '"></ellipse><ellipse cx="250" cy="585" rx="150" ry="52" fill="' + C.fore[1] + '"></ellipse></g>';
    return o + '<rect width="960" height="540" fill="' + u("edge") + '"></rect>';
  }

  /* A shot of the sample film, by what it is of: "earth", "pad" or "moon". */
  function shot(id: string, of: string): string {
    const u = (n: string) => "url(#" + id + "-" + n + ")";
    if (of === "earth") {
      /* The Earth coming up over the moon's horizon: the one vivid thing in a black sky. */
      const ex = 600, ey = 236, er = 108;
      let o = "<defs>" + grad(id, "sky", ["#01020A", "#040A2C", "#0A1A5C"], [0, 0.6, 1]) + grad(id, "ground", ["#D4D6E0", "#8A8EA2", "#3A3D4E"], [0, 0.35, 1]) + grad(id, "ridge", ["#4A4D60", "#14151E"]) +
        '<radialGradient id="' + id + '-sea" cx="0.36" cy="0.32" r="0.8"><stop offset="0" stop-color="#6CC8FF"></stop><stop offset="0.45" stop-color="#1A6CF0"></stop><stop offset="1" stop-color="#0A2C9C"></stop></radialGradient>' +
        '<radialGradient id="' + id + '-halo"><stop offset="0.42" stop-color="#4C9CFF" stop-opacity="0.55"></stop><stop offset="1" stop-color="#4C9CFF" stop-opacity="0"></stop></radialGradient>' +
        '<linearGradient id="' + id + '-shade" x1="0.2" y1="0.1" x2="0.9" y2="0.95"><stop offset="0.5" stop-color="#01020A" stop-opacity="0"></stop><stop offset="0.82" stop-color="#01020A" stop-opacity="0.9"></stop></linearGradient>' +
        '<clipPath id="' + id + '-globe"><circle cx="' + ex + '" cy="' + ey + '" r="' + er + '"></circle></clipPath>' + edge(id, 0.5) + "</defs>";
      o += '<rect width="960" height="540" fill="' + u("sky") + '"></rect>';
      { let st = ""; for (let i = 0; i < 100; i++) { const x = rnd(i) * 960, y = rnd(i + 200) * 400, r = 0.6 + rnd(i + 400) * 1.5; st += '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(r) + '" style="animation:lnTwinkle ' + (2.4 + (i % 5) * 0.7) + "s ease-in-out " + r1((i % 7) * 0.4) + 's infinite"></circle>'; } o += '<g fill="#FFFFFF">' + st + "</g>"; }
      o += '<g style="animation:lnRise 40s ease-in-out infinite alternate"><circle cx="' + ex + '" cy="' + ey + '" r="250" fill="' + u("halo") + '"></circle><circle cx="' + ex + '" cy="' + ey + '" r="' + er + '" fill="' + u("sea") + '"></circle><g clip-path="' + u("globe") + '">' +
        '<g fill="#2FC46A"><path d="M520 196q26-30 62-20 20 8 14 30-10 24 8 44 10 22-12 34-30 10-44-18-8-22-24-34-14-16-4-36z"></path><path d="M632 150q30-8 50 14 12 22-10 30-24 4-38-12-12-16-2-32z"></path><path d="M640 262q24-10 40 8 10 22-8 40-22 14-36-6-10-24 4-42z"></path></g>' +
        '<g fill="#8BEA6C" opacity="0.8"><ellipse cx="556" cy="212" rx="20" ry="10"></ellipse><ellipse cx="656" cy="166" rx="16" ry="7"></ellipse><ellipse cx="654" cy="284" rx="13" ry="9"></ellipse></g>' +
        '<g fill="#FFFFFF" opacity="0.92" style="animation:lnDrift 70s ease-in-out infinite alternate"><ellipse cx="540" cy="170" rx="54" ry="9" transform="rotate(-18 540 170)"></ellipse><ellipse cx="610" cy="232" rx="70" ry="10" transform="rotate(-12 610 232)"></ellipse><ellipse cx="664" cy="214" rx="34" ry="7" transform="rotate(-24 664 214)"></ellipse><ellipse cx="566" cy="290" rx="60" ry="9" transform="rotate(-8 566 290)"></ellipse><ellipse cx="630" cy="322" rx="40" ry="7"></ellipse><ellipse cx="600" cy="140" rx="30" ry="6"></ellipse></g>' +
        '<circle cx="' + ex + '" cy="' + ey + '" r="' + er + '" fill="' + u("shade") + '"></circle></g><circle cx="' + ex + '" cy="' + ey + '" r="' + er + '" fill="none" stroke="#A9DBFF" stroke-width="2.5" opacity="0.65"></circle></g>';
      /* The ground it rises over: pale where the sun is on it, with its craters, and a dark ridge near the lens. */
      o += '<path d="M0 404Q260 344 520 368T960 392L960 540L0 540Z" fill="' + u("ground") + '"></path>';
      { let c = ""; const at: Array<[number, number, number]> = [[150, 420, 46], [330, 392, 24], [470, 440, 62], [700, 410, 34], [840, 446, 52], [600, 396, 16], [240, 468, 30], [900, 404, 18]]; for (const [x, y, w] of at) c += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + w + '" ry="' + r1(w * 0.24) + '" fill="#3F4254" opacity="0.6"></ellipse><ellipse cx="' + x + '" cy="' + r1(y + w * 0.07) + '" rx="' + r1(w * 0.9) + '" ry="' + r1(w * 0.18) + '" fill="#EDEEF4" opacity="0.28"></ellipse>'; o += c; }
      o += '<path d="M0 486Q200 446 420 482T780 470T960 492L960 540L0 540Z" fill="' + u("ridge") + '"></path>';
      return o + '<rect width="960" height="540" fill="' + u("edge") + '"></rect>';
    }
    if (of === "pad") {
      /* A rocket on its pad on a clear morning: flat green coast, the sea behind, vapour coming off it. */
      const flat = (x: number) => 430 + 4 * Math.sin(x * 0.011 + 1) + 2 * Math.sin(x * 0.04);
      let o = "<defs>" + grad(id, "sky", SKY, [0, 0.42, 0.8, 1]) + grad(id, "mid", DAY.mid) + grad(id, "water", DAY.water, [0, 0.45, 1]) + grad(id, "cloud", ["#FFFFFF", "#CFE6FF"]) + grad(id, "hull", ["#FFFFFF", "#DCE6F2"]) +
        '<radialGradient id="' + id + '-halo"><stop offset="0" stop-color="#FFFDF0" stop-opacity="0.95"></stop><stop offset="0.3" stop-color="#FFFDF0" stop-opacity="0.4"></stop><stop offset="1" stop-color="#FFFDF0" stop-opacity="0"></stop></radialGradient>' + edge(id, 0.3) + soft(id, "soft", 9) + "</defs>";
      o += '<rect width="960" height="540" fill="' + u("sky") + '"></rect><circle cx="170" cy="120" r="230" fill="' + u("halo") + '"></circle><circle cx="170" cy="120" r="34" fill="#FFFEF4"></circle>';
      o += cloud(id, 760, 130, 0.9, 50) + cloud(id, 360, 210, 0.6, 64) + cloud(id, 900, 300, 0.5, 58);
      o += '<rect y="392" width="960" height="60" fill="' + u("water") + '"></rect><g fill="' + DAY.mid[0] + '">' + crowns(flat, 60, 6, 11, 0, -2, 31) + '</g><path d="' + land(flat, 540) + '" fill="' + u("mid") + '"></path><g fill="' + DAY.field + '" opacity="0.85"><ellipse cx="230" cy="470" rx="200" ry="14"></ellipse><ellipse cx="760" cy="486" rx="230" ry="16"></ellipse></g>';
      /* The tower beside it, a lattice, with the arms that hold the rocket until it goes. */
      { let t = '<rect x="408" y="150" width="34" height="290" fill="none" stroke="#E0483C" stroke-width="5"></rect>'; for (let y = 150; y < 440; y += 29) t += '<path d="M408 ' + y + "L442 " + (y + 29) + "M442 " + y + "L408 " + (y + 29) + '" stroke="#E0483C" stroke-width="3" fill="none"></path>'; for (const y of [196, 262, 340]) t += '<rect x="442" y="' + y + '" width="70" height="7" fill="#C23A30"></rect>'; o += t + '<path d="M425 150L425 104" stroke="#E0483C" stroke-width="4"></path>'; }
      o += '<path d="M512 150Q512 96 528 70Q544 96 544 150Z" fill="' + u("hull") + '"></path><path d="M528 70L528 40" stroke="#E8EEF6" stroke-width="3"></path><rect x="512" y="150" width="32" height="270" fill="' + u("hull") + '"></rect><rect x="512" y="196" width="32" height="14" fill="#12151F"></rect><rect x="512" y="300" width="32" height="20" fill="#12151F"></rect><rect x="512" y="392" width="32" height="10" fill="#12151F"></rect><path d="M512 396L494 440L512 440ZM544 396L562 440L544 440Z" fill="#DCE6F2"></path><rect x="536" y="150" width="8" height="270" fill="#9FB4CC" opacity="0.45"></rect>';
      o += '<path d="M440 440L600 440L628 470L412 470Z" fill="#6E7888"></path><rect x="412" y="468" width="216" height="8" fill="#4B5463"></rect>';
      o += '<g fill="#FFFFFF" filter="' + u("soft") + '" opacity="0.9"><ellipse cx="560" cy="428" rx="64" ry="18" style="animation:lnDrift 22s ease-in-out infinite alternate"></ellipse><ellipse cx="596" cy="396" rx="44" ry="15" style="animation:lnDrift 30s ease-in-out infinite alternate"></ellipse><ellipse cx="486" cy="436" rx="50" ry="13" style="animation:lnDrift 26s ease-in-out infinite alternate-reverse"></ellipse></g>';
      return o + '<rect width="960" height="540" fill="' + u("edge") + '"></rect>';
    }
    /* The moon in a daytime sky over the tops of trees: what your own camera has of it. */
    const hill = (x: number) => 436 + 18 * Math.sin(x * 0.007 + 0.4) + 7 * Math.sin(x * 0.024 + 1.3), front = (x: number) => 486 + 12 * Math.sin(x * 0.01 + 2.2) + 5 * Math.sin(x * 0.033);
    let o = "<defs>" + grad(id, "sky", SKY, [0, 0.42, 0.8, 1]) + grad(id, "mid", DAY.mid) + grad(id, "near", DAY.near) + grad(id, "cloud", ["#FFFFFF", "#CFE6FF"]) +
      '<radialGradient id="' + id + '-halo"><stop offset="0.3" stop-color="#FFFFFF" stop-opacity="0.5"></stop><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"></stop></radialGradient>' +
      '<clipPath id="' + id + '-disc"><circle cx="560" cy="196" r="86"></circle></clipPath>' + edge(id, 0.3) + soft(id, "soft", 18) + "</defs>";
    o += '<rect width="960" height="540" fill="' + u("sky") + '"></rect><circle cx="560" cy="196" r="190" fill="' + u("halo") + '"></circle><circle cx="560" cy="196" r="86" fill="#F7FAFF"></circle>';
    o += '<g clip-path="' + u("disc") + '" fill="#A9CBF5" opacity="0.6"><ellipse cx="530" cy="162" rx="34" ry="26"></ellipse><ellipse cx="588" cy="176" rx="26" ry="32"></ellipse><ellipse cx="548" cy="222" rx="30" ry="20"></ellipse><ellipse cx="604" cy="238" rx="18" ry="14"></ellipse><ellipse cx="500" cy="212" rx="12" ry="16"></ellipse><circle cx="574" cy="262" r="8"></circle></g>';
    o += cloud(id, 190, 150, 0.95, 48) + cloud(id, 820, 250, 0.7, 60) + cloud(id, 330, 300, 0.5, 72);
    o += '<g fill="' + DAY.mid[0] + '">' + crowns(hill, 34, 16, 28, 0, -4, 61) + '</g><path d="' + land(hill, 540) + '" fill="' + u("mid") + '"></path><g fill="' + DAY.midLit + '" opacity="0.8">' + crowns(hill, 24, 8, 13, -8, 0, 143) + "</g>";
    { let p = ""; for (let i = 0; i < 7; i++) { const x = 40 + rnd(i + 810) * 880, h = 70 + rnd(i + 830) * 50, y = front(x) + 14; p += '<path d="M' + r1(x) + " " + r1(y - h) + "L" + r1(x - h * 0.24) + " " + r1(y) + "L" + r1(x + h * 0.24) + " " + r1(y) + 'Z"></path>'; } o += '<g fill="' + DAY.pine + '">' + p + "</g>"; }
    o += '<g fill="' + DAY.near[0] + '">' + crowns(front, 28, 18, 30, 0, -4, 377) + '</g><path d="' + land(front, 540) + '" fill="' + u("near") + '"></path><g fill="' + DAY.nearLit + '" opacity="0.85">' + crowns(front, 20, 8, 14, -8, 2, 451) + "</g>";
    o += '<g filter="' + u("soft") + '"><ellipse cx="40" cy="560" rx="200" ry="70" fill="' + DAY.fore[0] + '"></ellipse><ellipse cx="940" cy="566" rx="190" ry="66" fill="' + DAY.fore[1] + '"></ellipse></g>';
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
      /* What Scout found in the open archive: the Earth over the moon, coming up out of the dark as a picture does when it arrives. */
      art = (id) => '<g style="animation:lnArrive 1.4s ease both">' + shot(id, "earth") + "</g>";
    } else if (kind === "archive") {
      /* An old clip of your own: the pad on a clear morning, its colour a little gone, and the scratches of film. */
      art = (id) => '<defs><filter id="' + id + '-old"><feColorMatrix type="saturate" values="0.62"></feColorMatrix><feComponentTransfer><feFuncR type="linear" slope="0.94" intercept="0.05"></feFuncR><feFuncG type="linear" slope="0.95" intercept="0.05"></feFuncG><feFuncB type="linear" slope="0.92" intercept="0.07"></feFuncB></feComponentTransfer></filter></defs><g filter="url(#' + id + '-old)">' + shot(id, "pad") + "</g>";
      for (let i = 0; i < 26; i++) rect((i * 97) % 960, (i * 53) % 540, 2, 46, "#FFFFFF", 0.1 + (i % 3) * 0.04);
    } else if (kind === "you") {
      /* Your own camera on the moon in daylight: the corners of a viewfinder and the dot that says it is recording. Nobody
         stands in front of it: the owner, of a head and shoulders there, "I don't like the silhouette of the person". */
      art = (id) => shot(id, "moon") + '<g fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.85"><path d="M48 104V60H92"></path><path d="M868 60H912V104"></path><path d="M912 436V480H868"></path><path d="M92 480H48V436"></path></g><circle cx="884" cy="88" r="9" fill="' + REC + '" style="animation:lnPulse 1.4s ease infinite"></circle>';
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
      tag: ghost ? "Waiting · " + (sh[1] === "you" ? "yours to shoot" : sh[1] === "found" ? "Scout is looking" : "a sketch for now") : KIND[sh[1]],
      tagColor: ghost ? "rgba(236,236,241,0.7)" : "#ECECF1",
      tagAnim: ghost ? "lnPulse 1.4s ease infinite" : "none",
      /* Where the player is, across the strip: a line that travels through the shot it is showing. */
      head: r1((SHOTS.slice(0, showI).reduce((a, x) => a + x[0], 0) + (((t / 2.6) % 1) * sh[0])) / SHOTS.reduce((a, x) => a + x[0], 0) * 100) + "%",
      strip: SHOTS.map((s, i) => {
        const dev = made(i), cur = i === showI;
        return { flex: String(s[0]), title: s[3], bg: dev ? THUMB[s[1]] : "transparent", ring: [dev ? "" : EMPTY, cur ? "0 0 0 1.5px #ECECF1" : ""].filter(Boolean).join(", ") || "none" };
      }),
    };
  }
  const LEGEND = [
    { name: "Not made yet — shows as a sketch", bg: "transparent", ring: EMPTY },
    { name: "Found", bg: THUMB.found, ring: "none" },
    { name: "Drawn", bg: THUMB.sketch, ring: "none" },
    { name: "Yours", bg: THUMB.you, ring: "none" },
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

  return { SHOTS, LEGEND, ASKS, MOVES, pic, markup, hero, moves, plan, esc, bay, shot };
}

/** The still a page shows before its script runs, and keeps when motion is turned down. */
export const LANDING_STILL_S = 5.3;
