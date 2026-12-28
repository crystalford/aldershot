/**
 * A SCENE'S OWN MUSIC, made from its picture, in code.
 *
 * WHY. A scene (src/scene.ts) was silent unless a person brought a track, and
 * a track knows nothing of the picture. The scene already says when a window
 * opens, when a thing comes up out of the distance, when it all comes apart
 * into numbers. This writes music to that: nothing to license, nothing to
 * pay for, and it is worked out again whenever a line's length changes.
 *
 * THE SOUND is the owner's ask of 22 Dec: ambient, cinematic, slow analogue
 * synthesisers — and, on hearing the first one, "below the surface": an
 * underscore, not a theme. So nothing in it is a tune and nothing strikes.
 * An organ and a string machine hold wide chords; what happens on screen
 * swells out of them and goes back; a very long room is around it all.
 *
 * NOTHING IN IT CAN CLASH. Everything above the bass is one of five notes
 * (D, F, G, A, C) with no semitone between any two, so a chord ringing on
 * under the next one, or a note from the picture over either, always sits.
 *
 * TWO HALVES. `scoreOf` reads the scene with its times in and says what
 * sounds and when, each with what it is for (`why`, an invariant 4 receipt:
 * no sound without something seen or a line starting). `scoreEngine` is the
 * instrument: it closes over nothing, so the page and the render machine run
 * the same source and make the same samples.
 *
 * IT GIVES WAY TO SPEECH: where a line has a recording, or a clip is heard,
 * the music is low; a line nobody has recorded yet leaves it up, so a film
 * is worth playing before it is read. A shot planned as silence is silent.
 *
 * It is the film's music only when the film has none: a person's own track
 * takes its place (src/film-music.ts).
 */
import type { PlayShot } from "./film-player.ts";
import type { Keyed, Layer, TimedScene } from "./scene.ts";
import type { Stage } from "./film-staged.ts";

export type ScoreSound = "open" | "close" | "flood" | "arrive" | "glass" | "numbers" | "turn" | "hit";
export interface ScoreEvent { at: number; sound: ScoreSound; /** How long, for the ones that last. */ dur: number; /** 0 to 1. */ gain: number; pan: number; /** What it is for. */ why: string }
export interface Score {
  dur: number;
  /** One after another, each until the next: the last is the first again, so a film that goes round doesn't jump. */
  chords: Array<{ at: number; notes: number[]; open: number; /** Where it stops, when that is before the next: the music goes over to something else. */ to?: number }>;
  /** Stretches of hold music (src/film-underscore.ts), and how worn the tape of it is, 0 to 1. */
  hold?: Array<{ at: number; to: number; wear: number }>;
  events: ScoreEvent[];
  /** How loud it is, as [from, level]: moved between, never stepped, but for one with a 1 after it, which is there at once. */
  levels: Array<[number, number, 1?]>;
  /** It goes round: what is still sounding at the end is carried on under the beginning. */
  loop?: boolean;
  /** Samples a second it is made at, when that is less than the film's. */
  rate?: number;
}
/** How long the end is let ring for, under the beginning, when it goes round. */
export const LOOP_TAIL_S = 9;

/** How loud the music is with nothing said, while somebody is heard, and in a silence. */
export const SCORE_FULL = 1, SCORE_UNDER = 0.26, SCORE_NONE = 0;
/** The least time a chord is held. */
export const CHORD_LEAST_S = 7;
/** The fewest seconds between two of the bigger swells: one means something, five in a row don't. */
export const APART_S = 5;

/* Slow and unresolved: the bass moves and the five notes above it barely do, so a change is felt as light moving. MIDI notes, low to high. */
const HOME = [38, 50, 57, 60, 65];
const TURNS = [[34, 50, 57, 60, 65], [31, 50, 57, 62, 65], [41, 48, 57, 60, 67], [36, 48, 55, 62, 65], [34, 53, 57, 62, 67], [29, 48, 57, 60, 65], [31, 50, 53, 60, 69]];

const keys = (k: Keyed | undefined): Array<[number, number]> => (Array.isArray(k) ? k.map((x) => [x[0], x[1]]) : []);
const r2 = (n: number): number => Math.round(n * 100) / 100;

/** What a layer does that can be heard. */
function heard(l: Layer, from: number, to: number): ScoreEvent[] {
  const out: ScoreEvent[] = [];
  const on = (t: number): boolean => t >= from - 0.5 && t <= to + 0.5;
  const put = (at: number, sound: ScoreSound, dur: number, gain: number, pan: number, why: string): void => { if (on(at)) out.push({ at: r2(Math.max(0, at)), sound, dur: r2(dur), gain: r2(gain), pan: r2(pan), why }); };
  const side = (x: Keyed): number => ((typeof x === "number" ? x : x[0][1]) - 960) / 1400;
  if (l.kind === "window") {
    const w = keys(l.w);
    let small = -1, wide = -1;
    w.forEach(([t, v], i) => {
      if (v <= 300) {
        if (wide >= 0) { put(w[wide][0], "close", t - w[wide][0], 0.6, 0, "the window closes to a point"); wide = -1; }
        small = i;
      } else if (v >= 700 && small >= 0) { put(w[small][0], "open", Math.max(0.6, t - w[small][0]), 0.8, 0, "a window opens"); small = -1; wide = i; }
      else if (v >= 700) wide = i;
      if (v >= 1990 && i && w[i - 1][1] < 1500) put(w[i - 1][0], "flood", t - w[i - 1][0], 1, 0, "the window opens over the whole frame");
    });
  } else if (l.kind === "body") {
    const far = keys(l.far);
    for (let i = 1; i < far.length; i++) if (far[i - 1][1] >= 8 && far[i][1] <= 2) put(far[i][0], "arrive", 5, 0.9, side(l.x) / 2, "a thing comes up out of the distance");
  } else if (l.kind === "rings") {
    l.at.forEach((t, i) => put(t, "glass", 4, i ? 0.55 : 0.8, side(l.x), "a ring goes out"));
  } else if (l.kind === "swarm") {
    const end = Math.min(to, l.into?.at ?? l.out ?? to);
    if (end - l.start > 0.5) put(l.start, "numbers", end - l.start, 0.7, 0, "it comes apart into numbers");
    if (l.into) put(l.into.at, "arrive", 5, 1, 0, "the numbers become a thing");
  } else if (l.kind === "road" && l.apart !== undefined) put(l.apart, "flood", 2, 0.8, 0, "the road comes apart");
  return out;
}

/** What the scene sounds like. `said` is each of its shots, on the scene's clock, with whether anything is heard on it. */
export function scoreOf(scene: TimedScene, said: Array<{ at: number; dur: number; heard: boolean; silent: boolean }>): Score {
  const levels: Array<[number, number]> = [];
  for (const s of said) {
    const level = s.silent ? SCORE_NONE : s.heard ? SCORE_UNDER : SCORE_FULL;
    if (levels.at(-1)?.[1] !== level) levels.push([r2(s.at), level]);
  }
  /* The chords turn where a line starts, once the last one has been held long enough, and are home again for the end. */
  const chords: Score["chords"] = [{ at: 0, notes: HOME, open: 0.5 }];
  const back = scene.dur - CHORD_LEAST_S;
  for (const l of scene.lines) {
    const at = l.words[0]?.t ?? 0;
    if (at - chords.at(-1)!.at < CHORD_LEAST_S || at > back - 2) continue;
    chords.push({ at: r2(Math.max(0, at - 0.6)), notes: TURNS[(chords.length - 1) % TURNS.length], open: 0.35 + 0.5 * (at / scene.dur) });
  }
  if (chords.length > 1) chords.push({ at: r2(Math.max(chords.at(-1)!.at + 2, back)), notes: HOME, open: 0.4 });
  const all: ScoreEvent[] = [];
  scene.views.forEach((v, i) => {
    const to = scene.views[i + 1]?.from ?? scene.dur;
    if ("layers" in v.view) for (const l of v.view.layers) all.push(...heard(l, v.from, to));
    if (i) all.push({ at: r2(v.from), sound: "turn", dur: r2(2 + (v.fade ?? 0)), gain: r2(Math.min(1, 0.5 + 0.17 * (v.fade ?? 0))), pan: 0, why: "the picture turns" });
  });
  all.sort((a, b) => a.at - b.at || b.gain - a.gain);
  /* The same thing kept over from the view before is one thing, and the big sounds stand apart. */
  const events: ScoreEvent[] = [];
  const BIG: ScoreSound[] = ["flood", "arrive"];
  for (const e of all) {
    const near = (kinds: ScoreSound[], s: number): boolean => events.some((x) => kinds.includes(x.sound) && Math.abs(x.at - e.at) < s);
    if (near([e.sound], e.sound === "glass" ? 0.15 : e.sound === "numbers" ? 3 : BIG.includes(e.sound) ? APART_S : 1)) continue;
    if (e.sound === "turn" && (near(["flood", "arrive", "open"], 2) || all.some((x) => BIG.includes(x.sound) && Math.abs(x.at - e.at) < 2))) continue;
    events.push(e);
  }
  return { dur: scene.dur, chords, events, levels };
}

/** The music of each of the film's scenes, by section, with when it starts in the film. A film that is one scene and nothing else goes round, as a feed plays it: its music has no beginning or end to hear. */
export function filmScores(shots: PlayShot[]): Record<string, { at: number; score: Score }> {
  const out: Record<string, { at: number; score: Score }> = {}, one = new Set(shots.map((s) => s.scene?.key ?? "")).size === 1;
  for (const s of shots) {
    /* The scene is on its section's first shot, which may itself be a shot the film cuts away to (src/film-staged.ts): the scene still starts where the section does. */
    if (!s.stage) continue;
    const own = shots.filter((x) => x.scene?.key === s.section);
    out[s.section] = { at: s.startS, score: { ...scoreOf((s.stage as Stage).scene, own.map((x) => ({ at: x.scene!.at, dur: x.dur, heard: Boolean(x.sound.take || x.clip?.sound), silent: x.sound.mode === "silence" }))), ...(one ? { loop: true } : {}) } };
  }
  return out;
}

export function scoreEngine() {
  const TAU = Math.PI * 2;
  const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
  const cl = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x));
  const ss = (x: number): number => { const u = cl(x); return u * u * (3 - 2 * u); };

  /** The samples, left and right. */
  function make(score: Score, rate: number): [Float32Array, Float32Array] {
    /* M is how long it is; N is with the ring-out of one that goes round, which is laid under its beginning at the end. */
    const M = Math.max(1, Math.round(score.dur * rate)), N = score.loop ? M + Math.round(Math.min(9 /* LOOP_TAIL_S: the instrument closes over nothing */, score.dur) * rate) : M;
    const dry = [new Float32Array(N), new Float32Array(N)], wet = [new Float32Array(N), new Float32Array(N)];
    /* Chance that is the same every time. */
    let seed = 20260 + Math.round(score.dur * 100);
    const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const noise = (): number => rnd() * 2 - 1;
    const sides = (pan: number): [number, number] => { const a = (cl(pan, -1, 1) + 1) * Math.PI / 4; return [Math.cos(a), Math.sin(a)]; };

    /** Pitch that wanders as an old oscillator's does: a slow walk between chance points, never a regular wobble. */
    const wander = (deep: number): ((t: number) => number) => {
      const pts = Array.from({ length: Math.ceil(score.dur / 1.7) + 8 }, noise);
      return (t) => { const x = Math.max(0, t / 1.7), i = Math.floor(x); return 1 + deep * (pts[i] + (pts[i + 1] - pts[i]) * ss(x - i)); };
    };
    /**
     * The string machine: three saws, each wandering on its own, through a
     * filter that opens slowly and closes again. It has no beginning you
     * could point at.
     */
    function strings(o: { at: number; dur: number; note: number; gain: number; pan: number; rise: number; fall: number; bright: number; sit?: number }): void {
      const i0 = Math.max(0, Math.floor(o.at * rate)), n = Math.min(N - i0, Math.floor((o.dur + o.fall) * rate));
      if (n <= 0) return;
      const f = hz(o.note), [gl, gr] = sides(o.pan), p = [rnd(), rnd(), rnd()], d = [0, 0, 0], off = [1, 1.0031, 0.9972], drift = [wander(0.0016), wander(0.0022), wander(0.0022)], light = wander(0.3);
      let g = 0, step = 0, cut = 0, lo = 0, ba = 0, lo2 = 0, ba2 = 0;
      for (let i = 0; i < n; i++) {
        if (i % 64 === 0) {
          const t = i / rate, up = ss(t / o.rise), down = 1 - ss((t - o.dur) / o.fall), want = up * down * o.gain * (o.sit === undefined ? 1 : o.sit + (1 - o.sit) * (1 - ss((t - o.rise) / 5)));
          step = (want - g) / 64;
          for (let k = 0; k < 3; k++) d[k] = (f * off[k] * drift[k](t)) / rate;
          cut = 2 * Math.sin(Math.PI * Math.min(0.14, (140 + (o.bright - 140) * up * (0.4 + 0.6 * down) * light(t)) / rate));
        }
        g += step;
        let L = 0, R = 0;
        for (let k = 0; k < 3; k++) {
          p[k] += d[k]; if (p[k] >= 1) p[k] -= 1;
          const x = p[k], dk = d[k];
          let v = 2 * x - 1;
          if (x < dk) { const u = x / dk; v -= u + u - u * u - 1; } else if (x > 1 - dk) { const u = (x - 1) / dk; v -= u * u + u + u + 1; }
          L += v * (k === 1 ? 0.18 : 0.42); R += v * (k === 2 ? 0.18 : 0.42);
        }
        lo += cut * ba; ba += cut * (L - lo - 1.05 * ba);
        lo2 += cut * ba2; ba2 += cut * (R - lo2 - 1.05 * ba2);
        const l = lo * g * gl, r = lo2 * g * gr, j = i0 + i;
        dry[0][j] += l * 0.4; dry[1][j] += r * 0.4; wet[0][j] += l * 0.6; wet[1][j] += r * 0.6;
      }
    }
    /** The organ: drawbars, and a speaker turning slowly in the room, so it leans from one side to the other. */
    function organ(o: { at: number; dur: number; note: number; gain: number; rise: number; fall: number; bars: number[]; turn?: number }): void {
      const i0 = Math.max(0, Math.floor(o.at * rate)), n = Math.min(N - i0, Math.floor((o.dur + o.fall) * rate));
      if (n <= 0) return;
      const f = hz(o.note), drift = wander(0.0007), ph = o.bars.map(() => rnd() * TAU), from = rnd() * TAU, at = o.turn ?? 0.62;
      /* A low note stays out of the room, which would hold on to some of them and not others. */
      const near = o.note < 48 ? 0.93 : 0.5;
      let g = 0, step = 0, inc = 0, a = 0.7, b = 0.7, da = 0, db = 0;
      for (let i = 0; i < n; i++) {
        if (i % 64 === 0) {
          const t = i / rate, th = from + TAU * at * t;
          step = (ss(t / o.rise) * (1 - ss((t - o.dur) / o.fall)) * o.gain - g) / 64;
          inc = (TAU * f * drift(t) * (1 + 0.0009 * Math.sin(th))) / rate;
          da = (0.72 + 0.2 * Math.cos(th) - a) / 64; db = (0.72 - 0.2 * Math.cos(th) - b) / 64;
        }
        g += step; a += da; b += db;
        let v = 0;
        for (let k = 0; k < ph.length; k++) { ph[k] += inc * (k + 1); if (ph[k] > TAU) ph[k] -= TAU; v += Math.sin(ph[k]) * o.bars[k]; }
        v *= g;
        const j = i0 + i;
        dry[0][j] += v * a * near; dry[1][j] += v * b * near; wet[0][j] += v * a * (1 - near); wet[1][j] += v * b * (1 - near);
      }
    }
    /** A soft light: one round note that comes up quickly rather than being struck, almost all of it in the room. */
    function bloom(at: number, note: number, gain: number, pan: number, ring: number): void {
      const i0 = Math.floor(at * rate), n = Math.min(N - i0, Math.floor(ring * 5 * rate)), f = hz(note), [gl, gr] = sides(pan);
      for (let i = 0; i < n; i++) {
        const t = i / rate, v = (Math.sin(TAU * f * t) + 0.16 * Math.sin(TAU * f * 2 * t) * Math.exp(-t / (ring * 0.4))) * ss(t / 0.09) * Math.exp(-t / ring) * gain;
        dry[0][i0 + i] += v * gl * 0.1; dry[1][i0 + i] += v * gr * 0.1; wet[0][i0 + i] += v * gl; wet[1][i0 + i] += v * gr;
      }
    }
    /** Air moving: noise through a band that rises or falls. */
    function air(at: number, dur: number, f0: number, f1: number, peak: number, gain: number): void {
      const i0 = Math.max(0, Math.floor(at * rate)), n = Math.min(N - i0, Math.floor(dur * rate));
      const lo = [0, 0], ba = [0, 0];
      for (let i = 0; i < n; i++) {
        const u = i / n, c = 2 * Math.sin((Math.PI * Math.min(rate * 0.14, f0 * Math.pow(f1 / f0, u))) / rate);
        const e = (u < peak ? Math.pow(u / peak, 2.2) : Math.pow((1 - u) / (1 - peak), 1.6)) * gain;
        for (let k = 0; k < 2; k++) {
          lo[k] += c * ba[k]; ba[k] += c * (noise() - lo[k] - 0.7 * ba[k]);
          dry[k][i0 + i] += ba[k] * e * 0.35; wet[k][i0 + i] += ba[k] * e * 0.8;
        }
      }
    }

    // ── the chords ───────────────────────────────────────────────────────
    const chordAt = (t: number): number[] => { let c = score.chords[0]?.notes ?? [38, 45, 50, 53, 57]; for (const x of score.chords) if (x.at <= t + 0.7) c = x.notes; return c; };
    score.chords.forEach((c, k) => {
      const hold = (c.to ?? score.chords[k + 1]?.at ?? score.dur) - c.at, rise = k ? 3.4 : score.loop ? 3 : 1.8;
      const [bass, ...rest] = c.notes;
      organ({ at: c.at, dur: hold, note: bass, gain: 0.085, rise, fall: 3, bars: [1, 0.34, 0.08], turn: 0.21 });
      rest.forEach((m, i) => {
        organ({ at: c.at + i * 0.22, dur: hold, note: m, gain: 0.034, rise, fall: 3.6, bars: [1, 0.42, 0.2, 0.07] });
        strings({ at: c.at + i * 0.3, dur: hold, note: m, gain: 0.05, pan: (i % 2 ? -1 : 1) * (0.2 + i * 0.16), rise: rise + 0.8, fall: 4, bright: 1100 + 2300 * c.open, sit: 0.6 });
      });
    });

    // ── what the picture does ────────────────────────────────────────────
    for (const e of score.events) {
      const c = chordAt(e.at), up = c.slice(1), top = up.at(-1)!;
      if (e.sound === "glass") bloom(e.at, up[Math.floor(rnd() * up.length)] + 12, 0.03 * e.gain, e.pan, 1.8);
      else if (e.sound === "open") air(e.at - 0.6, e.dur + 2, 220, 1300, 0.55, 0.035 * e.gain);
      else if (e.sound === "close") air(e.at, e.dur + 1, 1200, 180, 0.4, 0.035 * e.gain);
      else if (e.sound === "turn") air(e.at - 1.2, e.dur + 0.8, 240, 700, 0.45, 0.08 * e.gain * e.gain);
      else if (e.sound === "flood") {
        /* The floor comes up under it and the chord opens, over a second or so: felt, not struck. */
        air(e.at - 2, 3.6, 200, 1700, 0.62, 0.05 * e.gain);
        organ({ at: e.at - 0.7, dur: 2.2, note: c[0] < 36 ? c[0] + 12 : c[0], gain: 0.13 * e.gain, rise: 1.1, fall: 5, bars: [1, 0.2], turn: 0.1 });
        up.forEach((m, i) => strings({ at: e.at - 0.5, dur: 2.6, note: m + (i > 1 ? 12 : 0), gain: 0.05 * e.gain, pan: (i - 1.5) * 0.4, rise: 1.5, fall: 6, bright: 2600 }));
      } else if (e.sound === "hit") {
        /* A low, soft blow: a note that falls as it dies, the thump of it, and the room. Heard small speakers up by the note over it. */
        const i0 = Math.max(0, Math.floor(e.at * rate)), n = Math.min(N - i0, Math.floor(e.dur * 1.6 * rate));
        let ph = 0, lp = 0;
        for (let i = 0; i < n; i++) {
          const t = i / rate, f = 46 + 58 * Math.exp(-t / 0.07);
          ph += (TAU * f) / rate;
          lp += 0.05 * (noise() - lp);
          const body = (Math.sin(ph) + 0.35 * Math.sin(2 * ph) * Math.exp(-t / 0.5) + 0.12 * Math.sin(3 * ph) * Math.exp(-t / 0.25)) * Math.exp(-t / (e.dur * 0.33)), thump = lp * 2.4 * Math.exp(-t / 0.06);
          const v = (body * 0.34 + thump) * ss(t / 0.006) * e.gain;
          dry[0][i0 + i] += v * 0.8; dry[1][i0 + i] += v * 0.8; wet[0][i0 + i] += v * 0.22; wet[1][i0 + i] += v * 0.22;
        }
      } else if (e.sound === "arrive") {
        /* One long note over the chord, leaning in as the thing does. */
        strings({ at: e.at - 1.4, dur: 3.6, note: top, gain: 0.17 * e.gain, pan: e.pan, rise: 2.4, fall: 5, bright: 2100 });
        organ({ at: e.at - 1.2, dur: 3.4, note: top + 12, gain: 0.03 * e.gain, rise: 2.6, fall: 5, bars: [1, 0.2] });
      } else if (e.sound === "numbers") {
        /* Small lights, thickening as they fill the frame. */
        let t = e.at;
        while (t < e.at + e.dur) {
          const u = (t - e.at) / e.dur, now = chordAt(t).slice(1);
          bloom(t, now[Math.floor(rnd() * now.length)] + 12 + (rnd() < 0.5 ? 12 : 0), (0.005 + 0.008 * u) * e.gain, noise() * 0.9, 0.35 + 0.5 * rnd());
          t += (0.42 - 0.26 * u) * (0.5 + rnd());
        }
      }
    }

    // ── hold music: an electric piano, a small tune on it, a round bass and a brush, down a telephone ──
    /* The tune is written here, eight bars that go round. As its tape wears it is slower and lower, no two notes quite agree, and it sags. */
    for (const h of score.hold ?? []) {
      const i1 = Math.max(0, Math.floor(h.at * rate)), len = Math.min(N - i1, Math.floor((h.to - h.at + 0.4) * rate)), w = cl(h.wear);
      if (len <= 0) continue;
      const bus = new Float32Array(len), beat = 60 / (118 - 50 * w), secs = len / rate, tape = new Float64Array(len);
      for (let i = 0, p = 0; i < len; i++) {
        const t = i / rate, sag = Math.max(0, Math.sin(TAU * 0.071 * t - 0.6));
        p += (1 + (0.0012 + 0.013 * w) * Math.sin(TAU * 0.43 * t) + (0.0006 + 0.004 * w) * Math.sin(TAU * 5.1 * t + 1) - 0.035 * w * sag * sag * sag * sag * sag * sag) / rate;
        tape[i] = p;
      }
      const key = (at: number, m: number, dur: number, gain: number, kind: number): void => {
        const i0 = Math.round(at * rate), n = Math.min(len - i0, Math.round((dur + 0.5) * rate)), f = hz(m - 4 * w) * (1 + (rnd() - 0.5) * (0.001 + 0.016 * w));
        for (let i = 0; i < n; i++) {
          const t = i / rate, x = TAU * f * (tape[i0 + i] - tape[i0]);
          const v = kind === 0 ? (Math.sin(x) + 0.35 * Math.sin(2 * x) + 0.18 * Math.sin(3 * x)) * Math.exp(-t / 0.55)
            : kind === 1 ? Math.sin(x + 1.3 * Math.exp(-t / 0.25) * Math.sin(x)) * Math.exp(-t / 0.8)
            : Math.sin(x + 0.9 * Math.exp(-t / 0.18) * Math.sin(4 * x)) * Math.exp(-t / 0.9) + 0.2 * Math.sin(2 * x) * Math.exp(-t / 0.4);
          bus[i0 + i] += v * gain * Math.min(1, t / 0.004) * (t > dur ? Math.exp(-(t - dur) / 0.07) : 1);
        }
      };
      const brush = (at: number, gain: number, dur: number): void => {
        const i0 = Math.round(at * rate), n = Math.min(len - i0, Math.round(dur * 4 * rate));
        for (let i = 0, lp = 0; i < n; i++) { const x = noise(); lp += 0.35 * (x - lp); bus[i0 + i] += (x - lp) * gain * Math.exp(-i / rate / dur); }
      };
      const BARS: Array<[number, number[]]> = [[53, [57, 60, 64, 67]], [50, [57, 60, 65, 69]], [55, [58, 62, 65, 69]], [48, [58, 62, 64, 69]], [53, [57, 60, 64, 69]], [51, [55, 58, 62, 67]], [55, [58, 62, 65, 70]], [48, [58, 62, 64, 67]]];
      const TUNE = [[0, 72, 1], [1, 76, 0.5], [1.5, 77, 1.5], [3.5, 76, 0.5], [4, 74, 1.5], [5.5, 72, 0.5], [6, 69, 1.5], [8, 70, 1], [9, 74, 0.5], [9.5, 77, 1.5], [11.5, 74, 0.5], [12, 76, 1], [13, 74, 0.5], [13.5, 72, 2], [16, 81, 1], [17, 79, 0.5], [17.5, 77, 1.5], [19.5, 76, 0.5], [20, 79, 1.5], [21.5, 77, 0.5], [22, 74, 1.5], [24, 77, 0.5], [24.5, 74, 0.5], [25, 70, 0.5], [25.5, 74, 1.5], [27.5, 72, 0.5], [28, 76, 0.5], [28.5, 72, 0.5], [29, 70, 0.5], [29.5, 72, 2]];
      for (let round = 0; round * 32 * beat < secs; round++) {
        const on = (b: number): number => (round * 32 + b) * beat, play = (b: number, m: number, d: number, g: number, k: number): void => { if (on(b) < secs) key(on(b), m, d * beat, g, k); };
        BARS.forEach(([b, c], k) => {
          const B = k * 4;
          play(B, b - 12, 1.3, 0.3, 0); play(B + 1.5, b - 12, 0.4, 0.3, 0); play(B + 2, b - 5, 1.3, 0.3, 0); play(B + 3.5, b - 5, 0.4, 0.3, 0);
          for (const q of [0, 1.5, 3]) for (const m of c) play(B + q, m, q === 3 ? 0.45 : 0.9, 0.075, 1);
          for (let q = 0; q < 4; q += 0.5) if (on(B + q) < secs) brush(on(B + q), (q % 1 ? 0.06 : 0.035) * (1 - 0.4 * w), q === 1 || q === 3 ? 0.05 : 0.018);
        });
        for (const [b, m, d] of TUNE) play(b, m, d * 0.92, 0.2, 2);
      }
      /* The telephone: nothing low, nothing high, squeezed, and a little hiss. */
      const pass = (high: boolean, f: number, q: number): ((x: number) => number) => {
        const o = (TAU * f) / rate, a = Math.sin(o) / (2 * q), c = Math.cos(o), g = high ? (1 + c) / 2 : (1 - c) / 2;
        let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
        return (x) => { const y = (g * x + (high ? -2 : 2) * g * x1 + g * x2 + 2 * c * y1 - (1 - a) * y2) / (1 + a); x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
      };
      const lo1 = pass(true, 330 - 110 * w, 0.8), lo2 = pass(true, 330 - 110 * w, 0.7), hi1 = pass(false, 3200 - 1100 * w, 0.9), hi2 = pass(false, 3300 - 1100 * w, 0.7);
      for (let i = 0; i < len; i++) {
        const t = i / rate, x = hi2(hi1(Math.tanh(lo2(lo1(bus[i] * 1.9 + noise() * (0.004 + 0.008 * w))) * 1.7))) * 0.5 * ss(t / 0.35) * ss((secs - t) / 0.4);
        dry[0][i1 + i] += x; dry[1][i1 + i] += x;
      }
    }

    // ── the room: eight long echoes feeding one another, each stretching a little as it goes, which is what stops a room made of numbers ringing like a pipe ──
    const LEN = [1.487, 1.693, 1.871, 2.063, 2.309, 2.521, 2.777, 3.011].map((x) => Math.floor(x * 0.047 * rate)), T60 = 7.5, SWAY = Math.max(2, Math.round(0.00035 * rate));
    const line = LEN.map((n) => new Float32Array(n + SWAY * 2 + 2)), at = LEN.map(() => 0), sway = LEN.map(() => 0), damp = LEN.map(() => 0), back = LEN.map((n) => Math.pow(10, (-3 * n) / rate / T60));
    const PASS = [0.0047, 0.0083, 0.0131, 0.0197, 0.0291].map((x) => Math.floor(x * rate));
    const ap = [0, 1].map((k) => PASS.map((n) => ({ b: new Float32Array(n + k * 37), i: 0 })));
    const soak = (k: number, x: number): number => { for (const a of ap[k]) { const y = a.b[a.i], v = x - 0.62 * y; a.b[a.i] = v; if (++a.i >= a.b.length) a.i = 0; x = y + 0.62 * v; } return x; };
    const out: [Float32Array, Float32Array] = [new Float32Array(N), new Float32Array(N)], v = new Float64Array(8), hp = [0, 0], warm = [0, 0], soft = 1 - Math.exp((-TAU * Math.min(6500, rate * 0.4)) / rate);
    /* How loud, moving: down over the half second before a voice, and up again slowly after it. */
    const lv = score.levels.length ? score.levels : [[0, 1] as [number, number, 1?]];
    let want = 0, loud = lv[0][1];
    for (let i = 0; i < N; i++) {
      const t = i / rate, a = soak(0, wet[0][i]), b = soak(1, wet[1][i]);
      let sum = 0;
      if (i % 64 === 0) for (let k = 0; k < 8; k++) sway[k] = LEN[k] + SWAY * (1 + Math.sin(TAU * (0.11 + 0.037 * k) * t + k));
      for (let k = 0; k < 8; k++) {
        const L = line[k], n = L.length;
        let from = at[k] - sway[k]; if (from < 0) from += n;
        const j = Math.floor(from), f = from - j, x = L[j] + (L[j + 1 < n ? j + 1 : 0] - L[j]) * f;
        damp[k] += 0.36 * (x - damp[k]); v[k] = damp[k] * back[k]; sum += v[k];
      }
      sum *= 0.25;
      for (let k = 0; k < 8; k++) { line[k][at[k]] = v[k] - sum + (k % 2 ? b : a) * 0.5; if (++at[k] >= line[k].length) at[k] = 0; }
      while (want + 1 < lv.length && lv[want + 1][0] - (!lv[want + 1][2] && lv[want + 1][1] < lv[want][1] ? 0.5 : 0) <= t) want++;
      loud += (lv[want][1] - loud) / (rate * (lv[want][2] ? 0.004 : lv[want][1] < loud ? 0.18 : 0.9));
      const edge = (score.loop ? ss((N - i) / rate / 3) : ss(t / 0.5) * ss((score.dur - t) / 1.4)) * loud;
      /* Each side hears some of the other's room, so one small speaker doesn't cancel it. */
      const el = v[0] - v[2] + v[4] - v[6], er = v[1] - v[3] + v[5] - v[7];
      for (let k = 0; k < 2; k++) {
        const x = dry[k][i] + (k ? er * 0.72 + el * 0.36 : el * 0.72 + er * 0.36);
        hp[k] += 0.0032 * (x - hp[k]);
        /* The top rounded off, as tape does. */
        warm[k] += soft * (Math.tanh((x - hp[k]) * 1.2) - warm[k]);
        out[k][i] = warm[k] * 0.62 * edge;
      }
    }
    if (!score.loop) return out;
    /* Round again: the ring-out under the beginning, and a few thousandths of a second at the join so that a first play doesn't start on a tick. */
    const tick = Math.round(0.006 * rate);
    return [0, 1].map((k) => {
      const whole = out[k].slice(0, M);
      for (let i = M; i < N; i++) whole[i - M] += out[k][i];
      for (let i = 0; i < tick && i < M; i++) { const e = ss(i / tick); whole[i] *= e; whole[M - 1 - i] *= e; }
      return whole;
    }) as [Float32Array, Float32Array];
  }
  return { make };
}
