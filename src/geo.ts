/**
 * REAL MAPS (decision 202). True coastlines and borders, places pinned where
 * they are, and two sizes held against each other at one scale.
 *
 * WHY. The map Sketch could draw was a grid with pins dropped wherever their
 * names happened to land, and said so: "a diagram, not to scale". In the first
 * film made the way a customer makes one, every map and the outline of New
 * Jersey had to be drawn outside the app from real shapes.
 *
 * The shapes are Natural Earth's, in the public domain (src/geo-data.ts):
 * every country, and the states and provinces of the United States and Canada.
 * They are laid out here, on the server, as lines on the film's frame, and the
 * drawing engine (src/sketch.ts) is handed the lines. So the page is sent only
 * what is on its map.
 *
 * EQUAL AREA, ALWAYS. A map of part of the world is Lambert's projection
 * about its own middle, and one of the whole of it is Equal Earth. On both, a
 * country twice the size is drawn twice the size, which is what a map in an
 * argument is usually for, and what the map everybody knows gets wrong.
 */
import { COUNTRIES, INSIDE, LAKES, type Outline } from "./geo-data.ts";

export const EARTH_KM = 6371.0088;
type P = [number, number];
const RAD = Math.PI / 180, r1 = (n: number): number => Math.round(n * 10) / 10;

const rings = new Map<string, P[][]>();
/** An outline read back: its rings, in degrees, the biggest part first. */
export function ringsOf(o: Outline): P[][] {
  let out = rings.get(o[2]);
  if (out) return out;
  out = o[2].split(" ").map((s) => {
    const pts: P[] = [];
    let i = 0, x = 0, y = 0;
    const next = (): number => { let n = 0, by = 0, b = 0; do { b = s.charCodeAt(i++) - 63; n |= (b & 0x1f) << by; by += 5; } while (b >= 0x20); return n & 1 ? ~(n >> 1) : n >> 1; };
    while (i < s.length) { x += next(); y += next(); pts.push([x / 100, y / 100]); }
    return pts;
  });
  rings.set(o[2], out);
  return out;
}

// ── by name ─────────────────────────────────────────────────────────────

export interface Area { name: string; km2: number; outline: Outline; in?: "US" | "CA" }
const flat = (s: string): string => s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z ]+/g, " ").replace(/\b(?:the|state of|province of|republic of|kingdom of)\b/g, " ").replace(/\s+/g, " ").trim();
const ALSO: Record<string, string> = { usa: "united states", us: "united states", "u s": "united states", "u s a": "united states", america: "united states", "united states of america": "united states", uk: "united kingdom", "u k": "united kingdom", britain: "united kingdom", "great britain": "united kingdom", england: "united kingdom", holland: "netherlands", "czech republic": "czechia", burma: "myanmar", swaziland: "eswatini", "ivory coast": "cote d ivoire", drc: "democratic congo", "democratic congo": "democratic congo", uae: "united arab emirates", newfoundland: "newfoundland and labrador", pei: "prince edward island", "washington state": "washington", "new york state": "new york", "south korea": "south korea", "north korea": "north korea", persia: "iran", turkiye: "turkey", "georgia us": "georgia us state", "democratic of congo": "democratic congo" };
const index = new Map<string, Area>();
for (const o of COUNTRIES) index.set(flat(o[0]), { name: o[0], km2: o[1], outline: o });
for (const o of INSIDE) { const at = o[0].slice(0, 2) as "US" | "CA", name = o[0].slice(3).replace(/ \(US state\)$/, ""); const k = flat(o[0].slice(3)); if (!index.has(k)) index.set(k, { name, km2: o[1], outline: o, in: at }); }
/** A country, a state or a province, by what somebody calls it. */
export function areaCalled(name: string): Area | null {
  const k = flat(name), was = index.get(k) ?? index.get(ALSO[k] ?? "");
  if (was) return was;
  /* "Ontario, Canada", "Georgia, USA": the first, where the second is where it is. */
  const [a, b] = name.split(","), inside = b ? areaCalled(b) : null;
  if (!inside) return null;
  const same = inside.name === "United States" ? index.get(`${flat(a)} us state`) ?? index.get(flat(a)) : index.get(flat(a));
  return same && same.in === (inside.name === "United States" ? "US" : inside.name === "Canada" ? "CA" : null) ? same : null;
}
/** The size of an area written out: "5 million acres" in square kilometres. */
export function kmOf(text: string): number | null {
  const m = /(\d[\d,]*(?:\.\d+)?)\s*(thousand|million|billion)?\s*(acres?|hectares?|ha\b|(?:square|sq\.?)\s*(?:miles?|mi\b|kilomet(?:er|re)s?|km\b|met(?:er|re)s?|m\b|feet|foot|ft\b)|km2|km²|mi2|mi²)/i.exec(text);
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, "")) * ({ thousand: 1e3, million: 1e6, billion: 1e9 }[(m[2] ?? "").toLowerCase()] ?? 1), u = m[3].toLowerCase();
  const each = /^acre/.test(u) ? 0.0040468564 : /^h/.test(u) ? 0.01 : /mi/.test(u) ? 2.589988 : /k/.test(u) ? 1 : /f/.test(u) ? 9.290304e-8 : 1e-6;
  return n > 0 ? n * each : null;
}

// ── onto the frame ──────────────────────────────────────────────────────

/** Lambert's equal-area projection about a point, in kilometres, down the frame. */
export function lambert(lon0: number, lat0: number): (p: P) => P {
  const s0 = Math.sin(lat0 * RAD), c0 = Math.cos(lat0 * RAD);
  return ([lon, lat]) => {
    const l = (lon - lon0) * RAD, s = Math.sin(lat * RAD), c = Math.cos(lat * RAD), k = Math.sqrt(2 / Math.max(0.12, 1 + s0 * s + c0 * c * Math.cos(l)));
    return [EARTH_KM * k * c * Math.sin(l), -EARTH_KM * k * (c0 * s - s0 * c * Math.cos(l))];
  };
}
/** Equal Earth (Šavrič, Patterson and Jenny, 2018), in kilometres. */
export function equalEarth([lon, lat]: P): P {
  const A = [1.340264, -0.081106, 0.000893, 0.003796], M = Math.sqrt(3) / 2, t = Math.asin(M * Math.sin(lat * RAD)), t2 = t * t, t6 = t2 ** 3;
  return [(EARTH_KM * lon * RAD * Math.cos(t)) / (M * (A[0] + 3 * A[1] * t2 + t6 * (7 * A[2] + 9 * A[3] * t2))), -EARTH_KM * t * (A[0] + A[1] * t2 + t6 * (A[2] + A[3] * t2))];
}
const turned = (r: readonly P[]): number => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const middle = (r: readonly P[]): P => { const a = turned(r); let x = 0, y = 0; if (!a) return r[0]; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const k = r[j][0] * r[i][1] - r[i][0] * r[j][1]; x += (r[j][0] + r[i][0]) * k; y += (r[j][1] + r[i][1]) * k; } return [x / (6 * a), y / (6 * a)]; };
/** A ring cut to a rectangle (Sutherland and Hodgman). */
function within(r: P[], x0: number, y0: number, x1: number, y1: number): P[] {
  const sides: Array<[0 | 1, number, 1 | -1]> = [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]];
  for (const [k, at, s] of sides) {
    const out: P[] = [];
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const a = r[j], b = r[i], ain = (a[k] - at) * s >= 0, bin = (b[k] - at) * s >= 0;
      if (ain !== bin) { const u = (at - a[k]) / (b[k] - a[k]); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
      if (bin) out.push(b);
    }
    r = out;
    if (!r.length) break;
  }
  return r;
}
const line = (r: P[], fine = 0.7): string => {
  /* A speck is left out of what is only behind the rest, and the rest of that needs no part of a pixel. */
  const n = fine > 2 ? Math.round : r1;
  if (fine > 2 && r.every((p) => Math.abs(p[0] - r[0][0]) < 2.5 && Math.abs(p[1] - r[0][1]) < 2.5)) return "";
  let d = "", x = Infinity, y = Infinity;
  for (const [a, b] of r) { if (d && Math.hypot(a - x, b - y) < fine) continue; d += `${d ? "L" : "M"}${n(a)} ${n(b)}`; x = a; y = b; }
  return d && `${d}Z`;
};
/** The parts of a place a map is fitted to: all but what is far smaller than the largest, so France is France and not Guiana as well. */
function mainRings(a: Area): P[][] {
  const all = ringsOf(a.outline), size = (r: P[]): number => Math.abs(turned(r)) * Math.cos(middle(r)[1] * RAD), most = Math.max(...all.map(size));
  return all.filter((r) => size(r) >= most * 0.2);
}

export interface Pin { name: string; at: P | null }
const NUM = String.raw`(-?\d{1,3}(?:\.\d+)?)`, AT = new RegExp(String.raw`^(.*?)\s*=\s*${NUM}\s*,\s*${NUM}\s*$`);
/** The places of a map, a line each: a name, and "= 36.06, -102.52" once it is known where it is. */
export function pinsOf(text: string): Pin[] {
  return String(text || "").split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 6).map((l) => {
    const m = AT.exec(l), lat = Number(m?.[2]), lon = Number(m?.[3]);
    return m && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { name: m[1].trim(), at: [lon, lat] as P } : { name: l.replace(/\s*=.*$/, ""), at: null };
  });
}
export const areasOf = (text: string): Array<{ said: string; area: Area | null }> => String(text || "").split(/\n|;/).map((x) => x.trim()).filter(Boolean).slice(0, 12).map((said) => ({ said, area: areaCalled(said) }));

/** What the engine is handed for a map, all of it on a frame 960 by 540. */
export interface MapLines { land: string; line: string; lake: string; lit: Array<{ n: string; d: string; x: number; y: number; w: number }>; pin: Array<{ n: string; x: number; y: number }> }
export function mapLines(w: { lit?: string; places?: string }): MapLines | null {
  const lit = areasOf(w.lit ?? "").flatMap((x) => (x.area ? [x.area] : [])), pins = pinsOf(w.places ?? "").filter((p): p is Pin & { at: P } => p.at !== null);
  const see: P[] = [...lit.flatMap((a) => mainRings(a).flat()), ...pins.map((p) => p.at)];
  if (!see.length) return null;
  /* The middle of what is to be seen, on the ball, and how far from it the farthest is. */
  const v = see.reduce((s, [lon, lat]) => [s[0] + Math.cos(lat * RAD) * Math.cos(lon * RAD), s[1] + Math.cos(lat * RAD) * Math.sin(lon * RAD), s[2] + Math.sin(lat * RAD)], [0, 0, 0]);
  const lon0 = Math.atan2(v[1], v[0]) / RAD, lat0 = Math.atan2(v[2], Math.hypot(v[0], v[1])) / RAD;
  const far = Math.max(...see.map(([lon, lat]) => Math.acos(Math.max(-1, Math.min(1, Math.sin(lat * RAD) * Math.sin(lat0 * RAD) + Math.cos(lat * RAD) * Math.cos(lat0 * RAD) * Math.cos((lon - lon0) * RAD)))) / RAD));
  const world = far > 65, flatOf = world ? equalEarth : lambert(lon0, lat0);
  const on = (world ? [[-180, 0], [180, 0], [0, 84], [0, -58]] as P[] : see).map(flatOf), xs = on.map((p) => p[0]), ys = on.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  /* The least a map shows is six hundred kilometres across, so a town is somewhere. */
  const k = world ? Math.min(940 / (x1 - x0), 500 / (y1 - y0)) : Math.min(720 / Math.max(600, x1 - x0), 340 / Math.max(300, y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const put = (p: P): P => { const [x, y] = flatOf(p); return [480 + (x - cx) * k, 255 + (y - cy) * k]; };
  /* The whole world has an edge, down the middle of the Pacific, and what crosses it is drawn on both sides. */
  const parts = (r: P[]): P[][] => {
    if (!world) return [r];
    let by = 0;
    const whole = r.map(([lon, lat], i): P => { if (i && Math.abs(lon - r[i - 1][0]) > 180) by += lon < r[i - 1][0] ? 360 : -360; return [lon + by, lat]; });
    return [0, 360, -360].map((s) => within(whole.map(([lon, lat]): P => [lon + s, lat]), -180, -90, 180, 90)).filter((q) => q.length > 2);
  };
  const shape = (o: Outline, fine = 2.4): string => ringsOf(o).flatMap(parts).map((r) => { const q = r.map(put); return q.some((p) => p[0] > -60 && p[0] < 1020 && p[1] > -60 && p[1] < 600) || within(q, -60, -60, 1020, 600).length > 2 ? line(within(q, -60, -60, 1020, 600), fine) : ""; }).join("");
  const wide = 960 / k;
  return {
    land: COUNTRIES.map((o) => shape(o)).join(""),
    line: wide < 9000 ? INSIDE.map((o) => shape(o)).join("") : "",
    lake: LAKES.map((o) => shape(o)).join(""),
    lit: lit.map((a) => {
      const big = mainRings(a).map((r) => r.map(put)).sort((p, q) => Math.abs(turned(q)) - Math.abs(turned(p)))[0], m = middle(big), px = big.map((p) => p[0]);
      return { n: a.name, d: shape(a.outline, 0.8), x: r1(m[0]), y: r1(m[1]), w: r1(Math.max(...px) - Math.min(...px)) };
    }),
    pin: pins.map((p) => { const [x, y] = put(p.at); const [short, ...rest] = p.name.split(","); return { n: rest.length && areaCalled(rest.join(",")) ? short.trim() : p.name, x: r1(x), y: r1(y) }; }),
  };
}

/** Two sizes at one scale: each an outline, or a square of the area said, about its own middle. */
export interface SizeLines { a: { d: string; h: number; w: number }; b: { d: string; h: number; w: number } }
export function sizeLines(w: { a?: string; b?: string }): SizeLines | null {
  const one = (t: string): P[][] | null => {
    const area = areaCalled(t.trim());
    if (area) {
      const main = mainRings(area), all = main.flat(), lon = (Math.min(...all.map((p) => p[0])) + Math.max(...all.map((p) => p[0]))) / 2, lat = (Math.min(...all.map((p) => p[1])) + Math.max(...all.map((p) => p[1]))) / 2, f = lambert(lon, lat);
      /* The islands that belong with it, and none half a world off. */
      return ringsOf(area.outline).map((r) => r.map(f)).filter((r) => main.some((m) => m.map(f).some((p) => Math.hypot(p[0] - r[0][0], p[1] - r[0][1]) < 900)));
    }
    const km2 = kmOf(t), s = km2 ? Math.sqrt(km2) / 2 : 0;
    return km2 ? [[[-s, -s], [s, -s], [s, s], [-s, s]]] : null;
  };
  const a = one(w.a ?? ""), b = one(w.b ?? "");
  if (!a || !b) return null;
  const box = (r: P[][]) => { const p = r.flat(), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]); return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };
  const A = box(a), B = box(b), k = Math.min(360 / Math.max(A.w, B.w), 300 / Math.max(A.h, B.h));
  const draw = (r: P[][], o: { x: number; y: number; w: number; h: number }) => ({ d: r.map((q) => line(q.map(([x, y]): P => [(x - o.x) * k, (y - o.y) * k]))).join(""), w: r1(o.w * k), h: r1(o.h * k) });
  return { a: draw(a, A), b: draw(b, B) };
}

const laid = new Map<string, string>();
/** A drawing with its map laid out, for the engine to draw. Anything that isn't a map is as it was. */
export function withGeo<T extends { design: string; words: Record<string, string> }>(dr: T): T {
  if ((dr.design !== "atlas" && dr.design !== "scale") || dr.words._geo !== undefined) return dr;
  const k = JSON.stringify([dr.design, dr.words]);
  let geo = laid.get(k);
  if (geo === undefined) {
    geo = JSON.stringify(dr.design === "atlas" ? mapLines(dr.words) : sizeLines(dr.words));
    if (laid.size > 40) laid.delete(laid.keys().next().value!);
    laid.set(k, geo);
  }
  return { ...dr, words: { ...dr.words, _geo: geo } };
}
