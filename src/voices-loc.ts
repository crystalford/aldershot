/**
 * THE LIBRARY OF CONGRESS'S RECORDINGS OF PEOPLE TALKING (decision 65).
 *
 * WHAT WAS MISSING. Scout finds people talking about a subject on YouTube,
 * in podcasts, on television and in articles. He had nowhere to find the
 * people who were there: Flora Robertson telling two men with a disc
 * recorder in a California migrant camp, in 1940, what a dust storm looked
 * like coming. The Library has hundreds of thousands of recordings like it,
 * searchable by anybody without a key.
 *
 * WHICH CAN BE USED. The Library writes a rights line on each record. "No
 * known restrictions on use or reproduction" is the only one taken as a yes,
 * and it is read again from the record itself before a byte is copied.
 * "Restrictions apply", "may be governed by copyright" and no line at all
 * are a no: those are listed with a link, and nothing here copies them
 * (invariant 9). The Library also says that a person's privacy can still
 * matter on a recording with no known restrictions, and the page says so.
 *
 * THE SEARCH WANTS EVERY WORD. Its search answers with records that hold all
 * the words it is given, so a sentence finds nothing. A search is cut to the
 * words that say what it is about, and asked again with fewer until
 * something comes back.
 *
 * PURE but for the calls passed in.
 */
import { tellingWords } from "./gdelt-turn.ts";

export type LocGet = (url: string, init?: { signal?: AbortSignal; method?: string }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; json(): Promise<unknown>; body?: ReadableStream<Uint8Array> | null }>;

export const LOC_SHOWN = 12;
/** Its search is slow: ten seconds is ordinary, and one took fifty-five (23 Dec). So no page waits on it (src/film-voices.ts). */
export const LOC_WAIT_MS = 75_000;
export const LOC_COPY_WAIT_MS = 300_000;
/** The largest recording copied in: three hours at the size the Library keeps them. */
export const LOC_MAX_BYTES = 200 * 1024 * 1024;
/** Where the Library keeps its files. An address anywhere else is not one of its recordings. */
export const LOC_FILES = "https://tile.loc.gov/";
export const LOC_LICENCE = "Library of Congress: no known restrictions on use or reproduction";

/** One recording, as its record describes it. */
export interface Recording {
  id: string;
  title: string;
  /** Who is speaking, where the record says. Never the person holding the microphone. */
  who: string | null;
  /** The year it was made, as said: "1940". */
  made: string | null;
  place: string | null;
  /** What the record says is on it. */
  about: string | null;
  url: string;
  /** Its record says there are no known restrictions on using it. */
  free: boolean;
  /** A picture the Library shows beside it, when it has one: most recordings have none. */
  thumb?: string;
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim());
const LOC_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$/;
export const isLocId = (id: string): boolean => LOC_ID.test(id);

/** The one rights line that is a yes. */
const FREE = /^no known restrictions on use or reproduction\.?$/i;
/** Free only when every rights line the record has says so, and there is one. */
export function isFree(item: Record<string, unknown>): boolean {
  const lines = list(item.rights_advisory);
  return lines.length > 0 && lines.every((l) => FREE.test(l)) && item.access_restricted !== true && item.rights_restricted !== true && item.download_restricted !== true;
}

const SPEAKS = /\b(interviewee|narrator|speaker|performer|storyteller|informant|lecturer|orator)\b/i;

/** "Robertson, Flora (Performer)" and "Harris, Eugene, 1926- interviewee", as a person's name. */
function named(entry: string): string | null {
  const bare = entry.replace(/\([^)]*\)/g, " ").replace(/\b(interviewee|narrator|speaker|performer|storyteller|informant|lecturer|orator)s?\b\.?/gi, " ").replace(/,?\s*\b(b\.\s*)?\d{4}\s*-?\s*(\d{4})?/g, " ").replace(/\s+/g, " ").trim().replace(/[,;]+$/, "");
  const [last, ...rest] = bare.split(",").map((x) => x.trim()).filter(Boolean);
  if (!last || !rest.length) return null;
  const first = rest[0]!;
  return /^[\p{L} .'’-]+$/u.test(first + last) ? `${first} ${last}` : null;
}

/**
 * WHO IS SPEAKING, from the roles the record gives. Only a role that speaks
 * counts: an interviewer, a collector and a sponsor are on the same list.
 * One or two names; more than that, or none, is left for the person to say,
 * because a wrong name on somebody's voice is worse than none.
 */
export function speakersOf(item: Record<string, unknown>): string | null {
  const names = [...new Set([...list(item.contributor_names), ...list(item.contributors)].filter((x) => SPEAKS.test(x)).map(named).filter((x): x is string => x !== null))];
  return names.length === 1 || names.length === 2 ? names.join(" and ") : null;
}

const clip = (t: string, most: number): string => (t.length <= most ? t : `${t.slice(0, most).replace(/\s+\S*$/, "")}…`);

function recordingOf(id: string, title: string, item: Record<string, unknown>): Recording {
  const made = /\b(1[89]\d\d|20\d\d)/.exec([...list(item.date), ...list(item.created_published)].join(" "))?.[1] ?? null;
  const place = list(item.location)[0]?.split(/\s*--\s*/).filter(Boolean).reverse().slice(0, 2).join(", ") ?? null;
  const about = list(item.summary)[0] ?? list(item.notes)[0] ?? list(item.description)[0] ?? null;
  return { id, title: clip(title, 180), who: speakersOf(item), made, place: place ? place.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : null, about: about ? clip(about.replace(/^Summary( of audio segment)?:\s*/i, ""), 320) : null, url: `https://www.loc.gov/item/${id}/`, free: isFree(item) };
}

const TALK = /interview|conversation|spoken word|narrative|oral histor|speech|lecture|story|storytelling|personal experience|\btalk/i;
const MUSIC = /\bsongs?\b|music|ballad|fiddle|hymn|dance tune|jukebox/i;
/** People talking, not a song: by what the record calls itself. A record that says neither is kept. */
export function isTalk(r: Record<string, unknown>): boolean {
  const item = (r.item ?? {}) as Record<string, unknown>;
  const says = [...list(r.title), ...list(r.subject), ...list(item.genre)].join(" | ");
  return TALK.test(says) || !MUSIC.test(`${says} | ${list(r.partof).join(" | ")}`);
}

/** The words to ask with, most first: three of them, then two, then one. */
export function locAsks(query: string): string[] {
  const words = tellingWords(query).slice(0, 3);
  if (!words.length) return query.trim() ? [query.trim().slice(0, 60)] : [];
  return words.map((_, k) => words.slice(0, words.length - k).join(" "));
}

/** The recordings in an answer from the Library: those that are people talking, the ones that can be used first, in its order. */
export function readLoc(v: unknown): Recording[] {
  const results = (v as { results?: unknown } | null)?.results;
  if (!Array.isArray(results)) throw new Error("the Library of Congress answered something that isn't a list of recordings");
  const out: Recording[] = [];
  for (const r of results as Array<Record<string, unknown>>) {
    const id = /loc\.gov\/item\/([^/]+)\/?$/.exec(typeof r.id === "string" ? r.id : "")?.[1];
    if (!id || !isLocId(id) || !list(r.online_format).includes("audio") || !isTalk(r) || out.some((x) => x.id === id)) continue;
    const item = { access_restricted: r.access_restricted, location: r.location, date: r.date, description: r.description, ...((r.item ?? {}) as Record<string, unknown>) };
    const thumb = list(r.image_url).find((u) => /^https:\/\/(tile|www)\.loc\.gov\/.+\.(jpe?g|png|gif)(#.*)?$/i.test(u));
    out.push({ ...recordingOf(id, list(r.title)[0] ?? id, item), ...(thumb ? { thumb } : {}) });
  }
  return [...out.filter((x) => x.free), ...out.filter((x) => !x.free)];
}

/**
 * LOOK FOR PEOPLE TALKING ABOUT SOMETHING. Asks with fewer words until
 * something comes back; `asked` is what was asked in the end, so the page
 * can say so. It throws when the Library can't be reached or says no: "found
 * nothing" is a different answer (invariant 7).
 */
export async function locSearch(get: LocGet, query: string, most = LOC_SHOWN): Promise<{ list: Recording[]; asked: string }> {
  let asked = "";
  for (const q of locAsks(query)) {
    asked = q;
    const u = new URL("https://www.loc.gov/audio/");
    for (const [k, x] of Object.entries({ q, fo: "json", c: "15", at: "results" })) u.searchParams.set(k, x);
    const res = await get(u.toString(), { signal: AbortSignal.timeout(LOC_WAIT_MS) });
    if (!res.ok) throw new Error(`the Library of Congress: HTTP ${res.status}`);
    const found = readLoc(await res.json());
    if (found.length) return { list: found.slice(0, most), asked };
  }
  return { list: [], asked };
}

export type LocProblem = "none" | "rights" | "file" | "big" | "down";

/** A recording's record, read again by its id, and where its sound is. Refused unless the record itself says it can be used. */
export async function locItem(get: LocGet, id: string): Promise<{ rec: Recording; sounds: string[] } | { problem: LocProblem }> {
  if (!isLocId(id)) return { problem: "none" };
  try {
    const res = await get(`https://www.loc.gov/item/${id}/?fo=json&at=item,resources`, { signal: AbortSignal.timeout(LOC_WAIT_MS) });
    if (!res.ok) return { problem: res.status === 404 ? "none" : "down" };
    const d = (await res.json()) as { item?: Record<string, unknown>; resources?: Array<Record<string, unknown>> };
    if (!d.item || typeof d.item !== "object") return { problem: "none" };
    const rec = recordingOf(id, list(d.item.title)[0] ?? id, d.item);
    if (!rec.free) return { problem: "rights" };
    const sounds = (Array.isArray(d.resources) ? d.resources : []).filter((r) => r.download_restricted !== true).map((r) => r.audio).filter((a): a is string => typeof a === "string" && a.startsWith(LOC_FILES) && /\.mp3$/i.test(a));
    return sounds.length ? { rec, sounds: [...new Set(sounds)] } : { problem: "file" };
  } catch {
    return { problem: "down" };
  }
}

/** The recording's file, opened to be copied: the first of its sounds that is there. */
export async function locOpen(get: LocGet, sounds: readonly string[], most = LOC_MAX_BYTES): Promise<{ body: ReadableStream<Uint8Array>; size: number } | { problem: LocProblem }> {
  let problem: LocProblem = "file";
  for (const url of sounds.slice(0, 4)) {
    try {
      const res = await get(url, { signal: AbortSignal.timeout(LOC_COPY_WAIT_MS) });
      const size = Number(res.headers.get("content-length"));
      if (!res.ok || !res.body || !Number.isInteger(size) || size <= 0) {
        await res.body?.cancel().catch(() => undefined);
        continue;
      }
      if (size > most) {
        problem = "big";
        await res.body.cancel().catch(() => undefined);
        continue;
      }
      return { body: res.body, size };
    } catch {
      problem = "down";
    }
  }
  return { problem };
}
