/**
 * GDELT TV — TELEVISION NEWS, SEARCHED BY WHAT WAS SAID.
 *
 * Spec 18's sixth source: "the one legitimately word-searchable news source;
 * quote and link; one test call first (live status unconfirmed in 2026)".
 * GDELT's TV API reads the closed captions of the Internet Archive's TV News
 * Archive, so a phrase finds the broadcasts that said it, and each answer is
 * a link into the Archive at the second it was said.
 *
 * LINK ONLY (invariant 9). Nothing here is downloaded. What comes back with
 * each clip is the broadcast's own captions for about thirty-five seconds
 * around the words, with where they start and end in the broadcast. That is a
 * transcript of that stretch, published by the broadcaster, so the source is
 * `transcript: "native"` and its address is the stretch itself
 * (`snippetUrl`): the scan reads it for quotes and the check reads it again,
 * as they read a podcast's VTT (`transcriptText`). Its words are timed the
 * way a VTT cue's are, spread across the stretch, which places a quote to
 * within the stretch and no closer; reading it first (decision 54) is how a
 * find gets its real second.
 *
 * Tested once against the live API from CI on 20 Dec 2026
 * (scripts/probe-gdelt.ts): 37 clips for "climate change", 45 for "interest
 * rates", in this shape.
 */

import type { AdapterName, Family, Quota, ScoutAdapter, SourceCandidate } from "./scout-adapters.ts";
import { ARTICLE, readArticle } from "./scout-news.ts";
import { gdeltTurn, gdeltWords } from "./gdelt-turn.ts";

/** No key and no published cap. A search is a GET of public data. */
export const GDELT_QUOTA: Quota = {
  daily: 0,
  scope: "none",
  perSearch: 0,
  perMetadata: 0,
  unit: "search",
};

/** The kinds of query television news can answer: the subject in its own words, the words around it, and its counter. */
export const NEWS_FAMILIES: readonly Family[] = ["direct", "vocab", "counter"];

export const GDELT_TV_API = "https://api.gdeltproject.org/api/v2/tv/tv";

/** The stations searched when the query names none: the national news channels the archive keeps. */
export const GDELT_STATIONS = ["CNN", "FOXNEWS", "MSNBC", "BBCNEWS"] as const;

/** How many clips one search asks for. */
export const GDELT_ASKED = 50;

/** The address of one search: the words as a phrase, over the stations, as a gallery of clips. */
export function gdeltUrl(query: string, asked = GDELT_ASKED): string {
  const stations = GDELT_STATIONS.map((s) => `station:${s}`).join(" OR ");
  const q = `${gdeltWords(query)} (${stations})`;
  const u = new URL(GDELT_TV_API);
  u.searchParams.set("query", q);
  u.searchParams.set("mode", "clipgallery");
  u.searchParams.set("format", "json");
  u.searchParams.set("maxrecords", String(asked));
  u.searchParams.set("timespan", "FULL");
  return u.toString();
}

interface Clip {
  preview_url?: unknown;
  ia_show_id?: unknown;
  ia_show_offset?: unknown;
  date?: unknown;
  station?: unknown;
  show?: unknown;
  snippet?: unknown;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Where in the broadcast the words were said, in seconds: the API's offset, or the Archive link's own `#start/`. */
function offsetOf(c: Clip): number | null {
  const n = Number(c.ia_show_offset);
  if (Number.isFinite(n) && n >= 0) return Math.round(n);
  const m = /#start\/(\d+(?:\.\d+)?)/.exec(str(c.preview_url));
  return m ? Math.round(Number(m[1])) : null;
}

/** GDELT writes dates as 20240314T120000Z or as ISO; either becomes milliseconds, anything else nothing. */
function dateOf(v: unknown): number | undefined {
  const s = str(v);
  const compact = /^(\d{4})(\d{2})(\d{2})T?(\d{2})(\d{2})(\d{2})Z?$/.exec(s);
  const t = compact ? Date.UTC(+compact[1], +compact[2] - 1, +compact[3], +compact[4], +compact[5], +compact[6]) : Date.parse(s);
  return Number.isFinite(t) ? t : undefined;
}

/**
 * The API's answer, as candidates. A clip with no Archive link or no show id
 * is dropped: it is nothing a person could go to. An answer that isn't the
 * documented shape throws, saying what it was, so a changed API fails
 * visibly instead of finding nothing forever.
 */
export function parseClips(body: string): SourceCandidate[] {
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    throw new Error(`GDELT TV answered with something that isn't JSON: ${body.slice(0, 160).replace(/\s+/g, " ")}`);
  }
  const clips = (json as { clips?: unknown }).clips;
  if (clips === undefined && json && typeof json === "object" && !Object.keys(json).length) return [];
  if (!Array.isArray(clips)) throw new Error(`GDELT TV answered without a list of clips: keys ${Object.keys((json as object) ?? {}).join(", ") || "none"}`);
  const out: SourceCandidate[] = [];
  for (const c of clips as Clip[]) {
    const show = str(c.ia_show_id);
    const link = str(c.preview_url);
    if (!show || !/^https:\/\/archive\.org\//.test(link)) continue;
    const at = offsetOf(c);
    const end = /\/end\/(\d+(?:\.\d+)?)/.exec(link);
    const said = str(c.snippet);
    const readable = at !== null && end && Number(end[1]) > at && said;
    out.push({
      adapter: "gdelt_tv",
      externalId: at === null ? show : `${show}@${at}`,
      url: link,
      title: str(c.show) || show,
      ...(str(c.station) ? { channel: str(c.station) } : {}),
      ...(said ? { description: said } : {}),
      ...(dateOf(c.date) !== undefined ? { publishedAt: dateOf(c.date) } : {}),
      kind: "news",
      ...(readable ? { transcript: "native" as const, transcriptUrl: snippetUrl(at, Math.round(Number(end[1])), said) } : { transcript: "none" as const }),
    });
  }
  return out;
}

/**
 * A clip's captions as an address the scan and the check can both read: the
 * stretch's start and end in the broadcast, and its words. Nothing is fetched
 * for it; `transcriptText` reads it back as one VTT cue.
 */
export const SNIPPET = "gdelt-snippet:";
export function snippetUrl(fromS: number, toS: number, words: string): string {
  return `${SNIPPET}${fromS}:${toS}:${encodeURIComponent(words)}`;
}

const stamp = (s: number) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${x.toFixed(3).padStart(6, "0")}`;
};

/** A stretch's captions as VTT, or null when the address isn't one. */
export function snippetVtt(url: string): string | null {
  const m = new RegExp(`^${SNIPPET}(\\d+):(\\d+):(.+)$`).exec(url);
  if (!m || Number(m[2]) <= Number(m[1])) return null;
  let words: string;
  try {
    words = decodeURIComponent(m[3]).replace(/\s+/g, " ").trim();
  } catch {
    return null;
  }
  return words ? `WEBVTT\n\n${stamp(Number(m[1]))} --> ${stamp(Number(m[2]))}\n${words}\n` : null;
}

/**
 * A source's transcript, as text: a clip's captions read from its address,
 * anything else fetched. The one way the scan and the check ask, so the two
 * can't read a source differently.
 */
export async function transcriptText(url: string, get: typeof fetch = fetch): Promise<{ ok: boolean; status: number; text: string }> {
  /* An article is read from its page, as VTT (src/scout-news.ts). */
  if (url.startsWith(ARTICLE)) return readArticle(url.slice(ARTICLE.length), get);
  const vtt = snippetVtt(url);
  if (url.startsWith(SNIPPET)) return vtt ? { ok: true, status: 200, text: vtt } : { ok: false, status: 400, text: "" };
  const res = await get(url, { signal: AbortSignal.timeout(30_000) });
  return { ok: res.ok, status: res.status, text: res.ok ? await res.text() : "" };
}

export interface GdeltOptions {
  fetch?: typeof fetch;
  /** The shared turn's clock, for the tests. */
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

export function gdeltAdapter(opts: GdeltOptions = {}): ScoutAdapter {
  const get = opts.fetch ?? fetch;
  const name: AdapterName = "gdelt_tv";
  return {
    name,
    quota: GDELT_QUOTA,
    async search(query: string, _family: Family): Promise<SourceCandidate[]> {
      if (!query.trim()) return [];
      await gdeltTurn(opts);
      const res = await get(gdeltUrl(query), { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) throw new Error(`GDELT TV: HTTP ${res.status}`);
      return parseClips(await res.text());
    },
  };
}
