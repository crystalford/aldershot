/**
 * WHERE A PLACE IS (src/geo.ts, decision 202): asked of Wikipedia, which says
 * where each town, river and building it has a page on is, and is free to ask.
 *
 * NEVER A MODEL'S GUESS. Sketch names the places a shot is about and gives no
 * position; one he gave would be drawn as a fact. A name is looked up under
 * itself; where it says which state or country it is in, the answer has to be
 * there; and one that isn't found is left off the map and said to be.
 */
import { areaCalled, areasOf, mapLines, pinsOf, ringsOf, sizeLines } from "./geo.ts";
import { COMMONS_AGENT } from "./stock-commons.ts";
import type { Drawing } from "./sketch.ts";

/** What people call a city, where the plain name is a state's or something else's page. */
const CITY: Record<string, string> = { "new york": "New York City", washington: "Washington, D.C.", "washington dc": "Washington, D.C.", "vatican": "Vatican City" };
export const placeUrl = (title: string): string => `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", prop: "coordinates", coprimary: "primary", redirects: "1", titles: title })}`;

/** Whether a spot is in or close by a place: inside the box round it, with a degree to spare. */
function by(name: string, [lon, lat]: [number, number]): boolean {
  const a = areaCalled(name);
  if (!a) return true;
  return ringsOf(a.outline).some((r) => { const x = r.map((p) => p[0]), y = r.map((p) => p[1]); return lon > Math.min(...x) - 1 && lon < Math.max(...x) + 1 && lat > Math.min(...y) - 1 && lat < Math.max(...y) + 1; });
}
/** Longitude and latitude, or null. */
export async function whereIs(name: string, f: typeof fetch = fetch): Promise<[number, number] | null> {
  const [first, ...rest] = name.split(",").map((x) => x.trim()), inside = rest.join(", "), plain = name.toLowerCase().replace(/[^a-z ]/g, "").trim();
  const tries = [...new Set([CITY[plain] || name, ...(inside ? [`${first}, ${rest.at(-1)}`, first] : [])])];
  for (const t of tries) {
    try {
      const r = await f(placeUrl(t), { headers: { "user-agent": COMMONS_AGENT, "api-user-agent": COMMONS_AGENT }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) continue;
      const j = (await r.json()) as { query?: { pages?: Array<{ coordinates?: Array<{ lat?: unknown; lon?: unknown; globe?: unknown }> }> } }, c = j.query?.pages?.[0]?.coordinates?.[0];
      if (!c || typeof c.lat !== "number" || typeof c.lon !== "number" || (c.globe !== undefined && c.globe !== "earth")) continue;
      const at: [number, number] = [Math.round(c.lon * 1000) / 1000, Math.round(c.lat * 1000) / 1000];
      if (!inside || by(rest.at(-1)!, at)) return at;
    } catch { /* the next way of asking */ }
  }
  return null;
}

/** A map with its places found: "Dalhart, Texas" becomes "Dalhart, Texas = 36.06, -102.52". One already placed is left where it was put. */
export async function placed<T extends Drawing>(dr: T, f: typeof fetch = fetch): Promise<T> {
  if (dr.design !== "atlas") return dr;
  const pins = pinsOf(dr.words.places), at = await Promise.all(pins.map((p) => p.at ?? whereIs(p.name, f)));
  return { ...dr, words: { ...dr.words, places: pins.map((p, i) => (at[i] ? `${p.name} = ${at[i]![1]}, ${at[i]![0]}` : p.name)).join("\n") } };
}

const listed = (a: string[]): string => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
/** A shot's words for what it shows, with a map said outright put as somebody would say it. */
export function mapReads(what: string): string {
  const d = mapSaid(what);
  if (!d) return what;
  if (d.design === "scale") return `${d.words.a}${d.words.aLabel ? ` of ${d.words.aLabel}` : ""}, laid over ${d.words.b} at the same scale`;
  const lit = d.words.lit.split("\n").filter(Boolean), pins = pinsOf(d.words.places).map((p) => p.name.split(",")[0]);
  return `A map${lit.length ? ` with ${listed(lit)} filled in` : ""}${pins.length ? `${lit.length ? ", and" : " with"} ${listed(pins)} pinned${d.words.joined ? " and joined" : ""}` : ""}`;
}
export const NO_MAP = "None of those places could be found on a map. Give a country, a state or province, or a town with the state or country it’s in.";
export const NO_SIZE = "Those two can’t be drawn to scale. Give an area, like 5 million acres, and a country, state or province.";
/** Why a map can't be drawn, or null when it can. */
export function mapWhy(dr: Drawing): string | null {
  return dr.design === "atlas" ? (mapLines(dr.words) ? null : NO_MAP) : dr.design === "scale" ? (sizeLines(dr.words) ? null : NO_SIZE) : null;
}
/** What was asked for on a map and isn't on it. */
export const notOnMap = (dr: Drawing): string[] => (dr.design === "atlas" ? [...areasOf(dr.words.lit).filter((x) => !x.area).map((x) => x.said), ...pinsOf(dr.words.places).filter((p) => !p.at).map((p) => p.name)] : []);

/**
 * A MAP SAID OUTRIGHT IN THE SCRIPT, drawn with no model asked:
 *
 *   [map: fill Oklahoma; Kansas; Texas | places Boise City, Oklahoma; New York City | join | caption May 1934]
 *   [map: size 5 million acres | of grass plowed, 1925 to 1930 | New Jersey]
 *
 * Kept on its shot with "Map: " before it. Null for one described in words, which Sketch reads.
 */
/** How one is told from a drawing that happens to start with the same word ("fill a glass"): the shot is called a map. */
export const MAP_HEAD = "Map: ";
export function mapSaid(what: string): Drawing | null {
  if (!/^map:\s/i.test(what)) return null;
  const parts = what.replace(/^map:\s+/i, "").split("|").map((x) => x.trim()).filter(Boolean), w: Record<string, string> = {};
  const size = /^size:?\s+(.+)$/i.exec(parts[0] ?? "");
  if (size) {
    const rest = parts.slice(1), cap = rest.findIndex((x) => /^caption:?\s/i.test(x)), caption = cap >= 0 ? rest.splice(cap, 1)[0].replace(/^caption:?\s+/i, "") : "";
    if (!rest.length) return null;
    return { design: "scale", words: { a: size[1], aLabel: rest.length > 1 ? rest[0].replace(/^of\s+/i, "") : "", b: rest.at(-1)!, caption } };
  }
  for (const p of parts) {
    const m = /^(fill|places?|caption)(?::\s*|\s+)(.+)$/i.exec(p);
    if (m) w[m[1].toLowerCase()[0]] = m[1].toLowerCase() === "caption" ? m[2] : m[2].split(/\s*;\s*/).join("\n");
    else if (/^join(?:ed)?$/i.test(p)) w.j = "yes";
    else return null;
  }
  return w.f || w.p ? { design: "atlas", words: { lit: w.f ?? "", places: w.p ?? "", joined: w.j ?? "", caption: w.c ?? "" } } : null;
}
