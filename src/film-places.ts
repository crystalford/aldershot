/**
 * THE SOUND OF A PLACE: wind, rain, the sea, a room, a street, a night, a
 * fire, low under a shot so a silent picture of somewhere sounds like
 * somewhere (decision 213).
 *
 * Made from noise and a few sine waves, as the film's music is
 * (src/scene-score.ts): nothing to license and nothing to pay, and it can go
 * on for as long as the shot does without ever coming round again. Voices,
 * birds, traffic horns and anything else a person would know for a particular
 * thing are not here: those want a recording.
 *
 * `placeEngine` is written into the player and the encoder as it stands, so
 * it is one function that needs nothing. No backticks.
 */
export const PLACES = ["wind", "rain", "sea", "room", "street", "night", "fire"] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_NAME: Record<Place, string> = { wind: "Wind", rain: "Rain", sea: "The sea", room: "A quiet room", street: "A street", night: "Night", fire: "A fire" };

export function placeEngine() {
  const TAU = Math.PI * 2;

  /** The samples, left and right, at about the same loudness whichever place it is. The same every time for the same length. */
  function make(place: Place, secs: number, rate: number): [Float32Array, Float32Array] {
    const N = Math.max(1, Math.round(secs * rate)), out: [Float32Array, Float32Array] = [new Float32Array(N), new Float32Array(N)];
    let seed = 977;
    for (let i = 0; i < place.length; i++) seed = (seed * 131 + place.charCodeAt(i)) >>> 0;
    const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const noise = (): number => rnd() * 2 - 1;
    const ss = (x: number): number => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
    /** A slow walk between chance points, 0 to 1, a new one every `every` seconds. */
    const walk = (every: number): ((t: number) => number) => {
      const p = Array.from({ length: Math.ceil(secs / every) + 3 }, rnd);
      return (t) => { const x = t / every, i = Math.floor(x); return p[i] + (p[i + 1] - p[i]) * ss(x - i); };
    };
    /** Noise that has more low in it than high, as wind and water have. */
    const pink = (): (() => number) => {
      let a = 0, b = 0, c = 0;
      return () => { const w = noise(); a = 0.99765 * a + w * 0.099046; b = 0.963 * b + w * 0.2965164; c = 0.57 * c + w * 1.0526913; return (a + b + c + w * 0.1848) * 0.16; };
    };
    /** Everything under a pitch, twice over. The pitch can move. */
    const low = (): ((x: number, hz: number) => number) => {
      let a = 0, b = 0;
      return (x, hz) => { const k = 1 - Math.exp((-TAU * hz) / rate); a += k * (x - a); b += k * (a - b); return b; };
    };
    /** What is round a pitch. `q` is how narrow. */
    const band = (): ((x: number, hz: number, q: number) => number) => {
      let l = 0, b = 0;
      return (x, hz, q) => { const g = Math.tan((Math.PI * Math.min(hz, rate * 0.45)) / rate), k = 1 / q, d = 1 / (1 + g * (g + k)), v = d * (b + g * (x - l)), y = l + g * v; b = 2 * v - b; l = 2 * y - l; return v * k; };
    };
    /** Something small and short, set down where it happens. */
    const put = (at: number, len: number, pan: number, f: (t: number) => number): void => {
      const i0 = Math.floor(at * rate), n = Math.min(N - i0, Math.floor(len * rate)), a = ((pan + 1) * Math.PI) / 4, l = Math.cos(a), r = Math.sin(a);
      for (let i = 0; i < n; i++) { const v = f(i / rate); out[0][i0 + i] += v * l; out[1][i0 + i] += v * r; }
    };
    const every = (f: (t: number, k: number) => number): void => { for (let i = 0; i < N; i++) { const t = i / rate; out[0][i] += f(t, 0); out[1][i] += f(t, 1); } };

    if (place === "wind") {
      /* Gusts: a slow swell and a quicker one on it, and the pitch of it goes up as it blows harder. */
      const g1 = walk(3.7), g2 = walk(1.1), side = walk(5), src = [pink(), pink()], lo = [low(), low()], b1 = [band(), band()], b2 = [band(), band()], w = [band(), band()];
      every((t, k) => {
        const gust = Math.pow(0.25 + 0.55 * g1(t) + 0.2 * g2(t), 1.7), x = src[k](), lean = 1 + (k ? 0.35 : -0.35) * (side(t) * 2 - 1);
        return (lo[k](x, 130) * 0.4 * (0.5 + gust) + b1[k](x, 190 + 330 * gust, 1.3) * 1.9 * gust + b2[k](x, 430 + 620 * gust, 1.8) * 1.1 * gust * gust + w[k](x, 880 + 520 * gust, 14) * 0.55 * Math.pow(gust, 4)) * lean;
      });
    } else if (place === "rain") {
      const heavy = walk(4.5), hiss = [band(), band()], body = [band(), band()], far = [low(), low()];
      every((t, k) => { const x = noise(), h = 0.8 + 0.4 * heavy(t); return (hiss[k](x, 4300, 0.5) * 0.15 + body[k](x, 1300, 0.5) * 0.17 + far[k](x, 420) * 0.3) * h; });
      /* And the drops near enough to hear one at a time, on something hard and on something wet. */
      for (let t = 0; t < secs; t += -Math.log(1 - rnd()) / 46) {
        const f = rnd() < 0.3 ? 900 + 900 * rnd() : 2300 + 3800 * rnd(), d = f < 1900 ? 0.012 : 0.0035 + 0.004 * rnd(), g = 0.03 + 0.12 * Math.pow(rnd(), 3), p = rnd() * TAU, bend = f < 1900 ? 1 + 0.5 * rnd() : 1;
        put(t, d * 7, noise() * 0.9, (s) => Math.sin(p + TAU * f * s * (1 + (bend - 1) * Math.min(1, s / d / 4))) * Math.exp(-s / d) * Math.min(1, s / 0.0006) * g);
      }
    } else if (place === "sea") {
      /* Each wave: a long gathering, the break, and the water drawing back over stones. They overlap, and no two are the same. */
      const src = [pink(), pink()], bed = [low(), low()], open = [low(), low()], hiss = [band(), band()], waves: Array<{ at: number; up: number; down: number; big: number; pan: number }> = [];
      for (let t = -6 * rnd(); t < secs + 4; t += 5.2 + 4.2 * rnd()) waves.push({ at: t + 3, up: 2.2 + 1.6 * rnd(), down: 3.4 + 2.2 * rnd(), big: 0.55 + 0.45 * rnd(), pan: noise() * 0.5 });
      every((t, k) => {
        let e = 0, back = 0;
        for (const w of waves) {
          const d = t - w.at, lean = 1 + (k ? w.pan : -w.pan);
          if (d < -w.up || d > w.down + 3) continue;
          e += (d < 0 ? Math.pow(1 + d / w.up, 2.6) : Math.exp((-2.4 * d) / w.down)) * w.big * lean * (d > w.down ? 1 - ss((d - w.down) / 3) : 1);
          back += d > 0.3 ? Math.exp(-Math.pow((d - 2) / 1.5, 2)) * w.big * lean : 0;
        }
        const x = src[k](), n = noise();
        return bed[k](x, 200) * 0.6 + open[k](x, 260 + 3600 * Math.min(1.2, e * e)) * 1.35 * e + hiss[k](n, 4600, 0.7) * 0.16 * back;
      });
    } else if (place === "room") {
      /* A room with nobody in it: air, a building a long way down, and the least of a hum. */
      const src = [pink(), pink()], lo = [low(), low()], air = [band(), band()], breath = walk(6);
      every((t, k) => { const x = src[k](); return lo[k](x, 200) * 1.1 + air[k](x, 380, 0.5) * 0.42 * (0.85 + 0.3 * breath(t)) + 0.006 * Math.sin(TAU * 60 * t) + 0.009 * Math.sin(TAU * 120 * t + 1) + 0.003 * Math.sin(TAU * 180 * t + k); });
    } else if (place === "street") {
      /* A town from an open window: a low roar that never stops, and cars that come and go, tyres before engine. */
      const src = [pink(), pink()], roar = [low(), low()], mid = [band(), band()], tyre = [band(), band()], hum = [low(), low()], swell = walk(4), cars: Array<{ at: number; wide: number; near: number; way: number; note: number }> = [];
      for (let t = 1 + 2 * rnd(); t < secs + 3; t += 3.2 + 5.5 * rnd()) cars.push({ at: t, wide: 0.9 + 1.1 * rnd(), near: 0.35 + 0.65 * rnd(), way: rnd() < 0.5 ? -1 : 1, note: 52 + 26 * rnd() });
      every((t, k) => {
        let a = 0, bright = 0, eng = 0;
        for (const c of cars) {
          const d = (t - c.at) / c.wide;
          if (d < -4 || d > 4) continue;
          const e = (c.near / (1 + d * d * 2.2)) * (1 - ss((Math.abs(d) - 2.5) / 1.5)), where = Math.tanh(d * 0.9) * c.way, lean = 1 + (k ? where : -where) * 0.75;
          a += e * lean; bright = Math.max(bright, e);
          eng += e * lean * Math.sin(TAU * c.note * (1 - 0.035 * Math.tanh(d * 1.4)) * t) * 0.5;
        }
        const x = src[k]();
        return roar[k](x, 190) * 0.75 * (0.8 + 0.4 * swell(t)) + mid[k](x, 480, 0.6) * 0.5 + tyre[k](x, 700 + 700 * bright, 0.65) * 1.5 * a + hum[k](eng, 160) * 0.09;
      });
    } else if (place === "night") {
      /* Still air, and crickets: each at its own pitch, in its own place, keeping its own time and now and then stopping. */
      const src = [pink(), pink()], lo = [low(), low()], air = [band(), band()];
      every((_t, k) => { const x = src[k](); return lo[k](x, 220) * 0.1 + air[k](x, 900, 0.5) * 0.06; });
      for (const [f, beat, pan, g, pulses] of [[4380, 0.62, -0.7, 0.05, 3], [4710, 0.71, 0.55, 0.032, 4], [4130, 0.55, 0.1, 0.014, 3], [5020, 0.83, 0.85, 0.016, 2]] as const) {
        let on = true, till = 4 + 7 * rnd();
        for (let t = beat * rnd(); t < secs; t += beat * (0.97 + 0.06 * rnd())) {
          if (t > till) { on = !on; till = t + (on ? 5 + 9 * rnd() : 0.8 + 2 * rnd()); }
          if (on) for (let p = 0; p < pulses; p++) { const h = f * (0.997 + 0.006 * rnd()), v = g * (0.75 + 0.35 * (p / pulses)); put(t + p * 0.031, 0.019, pan, (s) => Math.sin(TAU * h * s) * Math.sin((Math.PI * s) / 0.019) * v); }
        }
      }
    } else {
      /* The body of it breathing, and the wood: ticks nearly all the time, in flurries, and a crack now and then. */
      const src = [pink(), pink()], lo = [low(), low()], mid = [band(), band()], flick = walk(0.13), slow = walk(2.4), busy = walk(1.6);
      every((t, k) => { const x = src[k](), e = 0.55 + 0.3 * flick(t) + 0.35 * slow(t); return lo[k](x, 200) * 0.55 * e + mid[k](x, 620, 0.6) * 0.3 * e * e; });
      for (let t = 0; t < secs; t += -Math.log(1 - rnd()) / (4 + 34 * Math.pow(busy(t), 2.5))) {
        const crack = rnd() < 0.06, g = crack ? 0.5 + 0.5 * rnd() : 0.05 + 0.4 * Math.pow(rnd(), 2.4), d = crack ? 0.006 + 0.008 * rnd() : 0.0008 + 0.003 * rnd(), b = band(), f = crack ? 900 + 1300 * rnd() : 1800 + 4200 * rnd();
        put(t, d * 9, noise() * 0.6, (s) => b(noise(), f, 1.4) * Math.exp(-s / d) * g * 2.6);
      }
    }

    /* To one loudness, by what is there and not by a number for each: nobody should have to turn the rain down because it isn't the wind. */
    /* The bottom is taken off first: a small speaker can't play it and a big one only booms. And what is measured leans to the top, as ears do. */
    let sum = 0;
    const kh = 1 - Math.exp((-TAU * 75) / rate), kt = 1 - Math.exp((-TAU * 1500) / rate);
    for (const c of out) for (let i = 0, a = 0, b = 0, m = 0; i < N; i++) { a += kh * (c[i] - a); const y = c[i] - a; b += kh * (y - b); const x = y - b; c[i] = x; m += kt * (x - m); const w = m + (x - m) * 1.58; sum += w * w; }
    const to = 0.07 / Math.max(1e-6, Math.sqrt(sum / (2 * N)));
    for (const c of out) for (let i = 0; i < N; i++) c[i] = Math.tanh(c[i] * to);
    return out;
  }
  return { make };
}
