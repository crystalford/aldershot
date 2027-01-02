/* WHAT A DRAWING IS WRITTEN AGAINST (src/film-pieces.ts says it in words for whoever writes one). Runs in a browser with nothing to reach but this machine. */
(() => {
  const { film, files } = window.__asked, W = film.w, H = film.h;
  /* The same every time: a frame is drawn by whichever page gets it, and drawn again when the words move. */
  let seed = 1;
  Math.random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), f = window.f = {
    ...film, clamp,
    mix: (a, b, k) => a + (b - a) * k,
    /** From 0 to 1 over `len` seconds from `from`, by an easing. */
    over: (t, from, len, ease = "out") => f.ease[ease](clamp((t - from) / Math.max(1e-6, len))),
    ease: { line: (x) => x, in: (x) => x ** 3, out: (x) => 1 - (1 - x) ** 3, both: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), snap: (x) => 1 - (1 - x) ** 6, back: (x) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2, bounce: (x) => { const n = 7.5625, d = 2.75; return x < 1 / d ? n * x * x : x < 2 / d ? n * (x -= 1.5 / d) * x + 0.75 : x < 2.5 / d ? n * (x -= 2.25 / d) * x + 0.9375 : n * (x -= 2.625 / d) * x + 0.984375; } },
    rand: (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); },
    noise: (x, y = 0) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), r = (i, j) => f.rand(i * 1.7 + j * 57.3); return f.mix(f.mix(r(X, Y), r(X + 1, Y), a), f.mix(r(X, Y + 1), r(X + 1, Y + 1), a), b); },
    /** When a word or a few words of the line are said, in seconds from the start; nothing if they aren't in it. */
    at: (words) => { const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}' ]/gu, "").trim(), want = plain(words).split(/\s+/); for (let i = 0; i + want.length <= f.words.length; i++) if (want.every((w, k) => plain(f.words[i + k].say) === w)) return f.words[i].from; return null; },
    canvas: (w = W, h = H, on = true) => { const c = document.createElement("canvas"); c.width = w; c.height = h; c.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px`; if (on) f.stage.append(c); return c; },
    el: (html, css = "") => { const d = document.createElement("div"); d.style.cssText = "position:absolute;" + css; d.innerHTML = html; f.stage.append(d); return d; },
    /** The largest size at which some words fit a width, in a font given without one: "900 {} Archivo". */
    fit: (words, font, wide, most = 1000) => { const x = (f.fit.x ??= document.createElement("canvas").getContext("2d")); x.font = font.replace("{}", "100px"); return Math.min(most, (wide / Math.max(1, ...String(words).split("\n").map((l) => x.measureText(l).width))) * 100); },
  };
  window.__ready = (async () => {
    f.stage = document.getElementById("stage");
    for (const k of files.fonts) { const face = new FontFace(k.family, `url(${k.at})`, { weight: k.weight, style: k.style, ...(k.stretch ? { stretch: k.stretch } : {}), ...(k.range ? { unicodeRange: k.range } : {}) }); document.fonts.add(await face.load()); }
    f.clips = files.clips.map((c) => Object.assign(f.canvas(c.w, c.h, false), { frames: c.frames, secs: c.secs, lead: c.lead, at: c.at }));
    f.pictures = await Promise.all(files.pictures.map(async (at) => { const i = new Image(); i.src = at; await i.decode(); return i; }));
    if (files.three) { const T = await import("/three.js"); window.THREE = f.THREE = T; }
    f.look = {};
    if (files.look) f.look = await import("/look.js");
    const mine = await import("/piece.js");
    if (typeof mine.draw !== "function") throw new Error("There is no draw. The code has to export it: export function draw(t, f) { … }");
    if (f.look.setup) await f.look.setup(f);
    if (mine.setup) await mine.setup(f);
    let last = [];
    window.__frame = async (t) => {
      seed = 1;
      await Promise.all(f.clips.map(async (c, k) => { const n = Math.max(0, Math.min(c.frames - 1, Math.round((mine.clipTime ? mine.clipTime(t, k, f) : t - c.lead) * 30))); if (last[k] === n) return; last[k] = n; const i = new Image(); i.src = `${c.at}/${n + 1}.jpg`; await i.decode(); c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); }));
      await mine.draw(t, f);
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = t * 1000; }
    };
  })();
})();
