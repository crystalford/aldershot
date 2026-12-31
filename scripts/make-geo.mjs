/**
 * THE SHAPES OF PLACES, MADE FOR src/geo-data.ts. Run by hand, once:
 *
 *   mkdir /tmp/geo && cd /tmp/geo && npm i world-atlas@2 us-atlas@3 sane-topojson@4 topojson-client topojson-simplify d3-geo
 *   node <repo>/scripts/make-geo.mjs /tmp/geo > <repo>/src/geo-data.ts
 *
 * Natural Earth's shapes (naturalearthdata.com): every country at 1:50m,
 * Canada's provinces, and the largest lakes. The United States' own Census
 * Bureau's: its states, at 1:10m. Both are in the public domain. Thinned with borders
 * kept shared, so two neighbours still meet, and written as strings: each
 * ring is steps of a hundredth of a degree, the way Google writes a route.
 */
import { createRequire } from "node:module";
const from = createRequire(`${process.argv[2]}/x.js`);
const topo = from("topojson-client"), simp = from("topojson-simplify"), geo = from("d3-geo");
const R2 = 6371.0088 ** 2, STEP = 100;
const NAMES = { AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador", NS: "Nova Scotia", NT: "Northwest Territories", NU: "Nunavut", ON: "Ontario", PE: "Prince Edward Island", QC: "Quebec", SK: "Saskatchewan", YT: "Yukon", AK: "Alaska", AL: "Alabama", AR: "Arkansas", AZ: "Arizona", CA: "California", CO: "Colorado", CT: "Connecticut", DC: "District of Columbia", DE: "Delaware", FL: "Florida", GA: "Georgia (US state)", HI: "Hawaii", IA: "Iowa", ID: "Idaho", IL: "Illinois", IN: "Indiana", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", MA: "Massachusetts", MD: "Maryland", ME: "Maine", MI: "Michigan", MN: "Minnesota", MO: "Missouri", MS: "Mississippi", MT: "Montana", NC: "North Carolina", ND: "North Dakota", NE: "Nebraska", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NV: "Nevada", NY: "New York", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VA: "Virginia", VT: "Vermont", WA: "Washington", WI: "Wisconsin", WV: "West Virginia", WY: "Wyoming" };
const full = { "United States of America": "United States", "Dem. Rep. Congo": "Democratic Republic of the Congo", "Dominican Rep.": "Dominican Republic", "Central African Rep.": "Central African Republic", "Eq. Guinea": "Equatorial Guinea", "S. Sudan": "South Sudan", "Bosnia and Herz.": "Bosnia and Herzegovina", "W. Sahara": "Western Sahara", "Solomon Is.": "Solomon Islands", "Falkland Is.": "Falkland Islands", "N. Cyprus": "Northern Cyprus", "Fr. Polynesia": "French Polynesia", "Marshall Is.": "Marshall Islands", "St. Kitts and Nevis": "Saint Kitts and Nevis", "St. Vin. and Gren.": "Saint Vincent and the Grenadines", "Antigua and Barb.": "Antigua and Barbuda", "Cayman Is.": "Cayman Islands", "Faeroe Is.": "Faroe Islands", "São Tomé and Principe": "São Tomé and Príncipe", Macedonia: "North Macedonia", eSwatini: "Eswatini", "Turks and Caicos Is.": "Turks and Caicos Islands", "U.S. Virgin Is.": "US Virgin Islands", "British Virgin Is.": "British Virgin Islands", "N. Mariana Is.": "Northern Mariana Islands", "Fr. S. Antarctic Lands": "French Southern Lands" };

function num(v) { v = v < 0 ? ~(v << 1) : v << 1; let s = ""; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); }
function ring(pts) {
  let x = 0, y = 0, s = "", n = 0;
  for (const [lon, lat] of pts) { const a = Math.round(lon * STEP), b = Math.round(lat * STEP); if (n && a === x && b === y) continue; s += num(a - x) + num(b - y); x = a; y = b; n++; }
  return n >= 4 ? s : null;
}
const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []);
/** `least`: the smallest island kept, in square kilometres, unless it is most of the place. */
function shapes(topology, object, tol, least, name) {
  const whole = topo.feature(topology, topology.objects[object]).features;
  const t = simp.simplify(simp.presimplify(JSON.parse(JSON.stringify(topology)), simp.sphericalTriangleArea), tol), thin = topo.feature(t, t.objects[object]).features;
  return whole.flatMap((f, i) => {
    const n = name(f); if (!n) return [];
    const km2 = geo.geoArea(f) * R2, size = (p) => geo.geoArea({ type: "Polygon", coordinates: p }) * R2;
    /* A place too small to survive the thinning is kept as it was. */
    const take = (g) => polys(g).filter((p) => p[0].length > 3).map((p) => ({ p, a: Math.min(size(p), 4 * Math.PI * R2 - size(p)) }));
    let ps = take(thin[i].geometry ?? { type: "x" }); if (!ps.length || ps.reduce((s, x) => s + x.a, 0) < km2 * 0.8) ps = take(f.geometry);
    const most = Math.max(...ps.map((x) => x.a)), rings = ps.filter((x) => x.a >= least || x.a >= most * 0.2).sort((a, b) => b.a - a.a).flatMap((x) => x.p.map(ring).filter(Boolean));
    return rings.length ? [[n, Math.round(km2), rings.join(" ")]] : [];
  });
}
const world = from("world-atlas/countries-50m.json"), na = from("sane-topojson/dist/north-america_50m.json");
const countries = shapes(world, "countries", 6e-7, 700, (f) => (f.properties.name === "Antarctica" ? null : full[f.properties.name] ?? f.properties.name));
const states = new Set(Object.values(NAMES));
const inside = [
  ...shapes(na, "subunits", 1.2e-7, 200, (f) => (f.properties.gu === "CAN" && NAMES[f.id] ? `CA:${NAMES[f.id]}` : null)),
  ...shapes(from("us-atlas/states-10m.json"), "states", 4e-8, 60, (f) => { const n = f.properties.name === "Georgia" ? "Georgia (US state)" : f.properties.name; return states.has(n) ? `US:${n}` : null; }),
];
const lakes = shapes(na, "lakes", 4e-7, 3500, (f) => "lake").filter((x) => x[1] >= 3500);
const rows = (a) => a.sort((x, y) => (x[0] < y[0] ? -1 : 1)).map((r) => JSON.stringify(r)).join(",\n");
console.log(`/* Made by scripts/make-geo.mjs from Natural Earth's shapes and the US Census Bureau's (both public domain). Name, square kilometres, outline. */
export type Outline = [string, number, string];
export const COUNTRIES: Outline[] = [\n${rows(countries)}];
export const INSIDE: Outline[] = [\n${rows(inside)}];
export const LAKES: Outline[] = [\n${rows(lakes)}];`);
