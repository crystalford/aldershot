/**
 * A PASTED LINK, CHECKED — the canvas's "Linked at its source — Scout will
 * check it's the right second" and the landing's "Scout checks each one and
 * tells you if something isn't cleared".
 *
 * What can be checked without downloading anything (invariant 9), and is:
 * that the thing is there, what it is called and whose it is, how long it is
 * where the source says, so the moment you gave can be checked against it,
 * and the licence where the source states one. Read from what each place
 * publishes about itself — YouTube's oEmbed, the Internet Archive's metadata,
 * a page's own title — and never the video or the sound.
 *
 * What this does NOT check is the words: nothing here has read them. So a
 * pasted link still goes out as "Nobody checked this against the source"
 * wherever words are the question (src/film-receipts.ts), and a check says
 * only what it found.
 *
 * Three answers, kept apart (invariant 4's "couldn't check" is not "nothing
 * there"): it's there; the place says it isn't; or it couldn't be reached.
 */

import { ownFootage } from "./home-fetch.ts";
import { fmt } from "./rules.ts";

export interface LinkCheck {
  state: "there" | "gone" | "unreached";
  /** Where it is, as a person says it: "YouTube", "the Internet Archive", or the site's own name. */
  where: string;
  title: string | null;
  who: string | null;
  /** How long it is, where the source says; null when it doesn't. */
  lengthS: number | null;
  /** The moment you gave, and whether it is inside what's there. Null when either isn't known. */
  atS: number | null;
  inside: boolean | null;
  licence: string | null;
  /** The sentence the shot says about it. */
  says: string;
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** How long a check may take, in all. A paste waits for it. */
export const CHECK_MS = 6000;

const youtubeId = (u: URL): string | null => {
  const host = u.hostname.replace(/^www\.|^m\./, "");
  if (host === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
  if (host === "youtube.com") return u.searchParams.get("v") ?? (/^\/(?:shorts|live)\/([\w-]+)/.exec(u.pathname)?.[1] ?? null);
  return null;
};

/* An item's page, one of its files, or its player: all the same item, whose metadata says what it is. */
const archiveId = (u: URL): string | null =>
  u.hostname.replace(/^www\./, "") === "archive.org" ? (/^\/(?:details|download|embed)\/([^/?#]+)/.exec(u.pathname)?.[1] ?? null) : null;

/** A Creative Commons or public-domain URL, said by its name. */
export function licenceName(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)\/?([\d.]+)?/i.exec(url);
  if (!m) return null;
  /* The Archive writes the old Creative Commons public-domain dedication as licenses/publicdomain/. */
  if (m[1].toLowerCase() === "publicdomain" || m[2].toLowerCase() === "publicdomain") return m[2].toLowerCase() === "zero" ? "CC0, public domain" : "Public domain";
  return `CC ${m[2].toUpperCase()}${m[3] ? ` ${m[3]}` : ""}`;
}

/** "1:02:03", "62:03", "3723", "3723.5" — a length as the Internet Archive writes one. */
export function seconds(v: unknown): number | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const parts = s.split(":");
  if (parts.length < 2 || parts.length > 3 || !parts.every((p) => /^\d+(\.\d+)?$/.test(p))) return null;
  return parts.reduce((n, p) => n * 60 + Number(p), 0);
}

const decode = (t: string): string =>
  t.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

/** A page's own name for itself: og:title, then <title>. */
export function pageTitle(html: string): string | null {
  const og = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html) ?? /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i.exec(html);
  if (og) return decode(og[1]).slice(0, 200) || null;
  const t = /<title[^>]*>([^<]{1,400})<\/title>/i.exec(html);
  return t ? decode(t[1]).slice(0, 200) || null : null;
}

/** The sentence, from what was found. */
export function says(c: Omit<LinkCheck, "says">): string {
  if (c.state === "unreached") return "Couldn’t reach it to check. It stays linked as you pasted it.";
  if (c.state === "gone") return `Not there: ${c.where} says it doesn’t exist or isn’t public.`;
  const name = c.title ? `“${c.title}”${c.who ? `, ${c.who},` : ""} on ${c.where}` : `there, on ${c.where}`;
  const when =
    c.inside === false && c.atS !== null && c.lengthS !== null
      ? ` The moment you gave, ${fmt(Math.floor(c.atS))}, is past its end — it runs ${fmt(Math.floor(c.lengthS))}.`
      : c.inside && c.atS !== null && c.lengthS !== null
        ? ` ${fmt(Math.floor(c.atS))} is inside its ${fmt(Math.floor(c.lengthS))}.`
        : "";
  const lic = c.licence ? ` Its licence: ${c.licence}.` : "";
  return `Checked: it’s ${name}.${when}${lic}`;
}

const done = (c: Omit<LinkCheck, "says" | "inside">): LinkCheck => {
  const inside = c.lengthS !== null && c.atS !== null ? c.atS <= c.lengthS : null;
  return { ...c, inside, says: says({ ...c, inside }) };
};

/** The first `n` bytes of a page as text, and no more: a server that ignores the range doesn't get its whole page read. */
async function upTo(r: Response, n: number): Promise<string> {
  const reader = r.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let got = 0;
  while (got < n) {
    const { done: end, value } = await reader.read();
    if (end || !value) break;
    parts.push(value);
    got += value.length;
  }
  await reader.cancel().catch(() => undefined);
  const all = new Uint8Array(Math.min(got, n));
  let at = 0;
  for (const p of parts) {
    const take = p.subarray(0, Math.min(p.length, all.length - at));
    all.set(take, at);
    at += take.length;
    if (at >= all.length) break;
  }
  return new TextDecoder().decode(all);
}

/**
 * Check one link. Never throws: a place that won't answer is "unreached",
 * which says so, rather than a failure that loses the paste.
 */
export async function checkLink(url: string, atS: number | null, f: Fetch = fetch, ms = CHECK_MS): Promise<LinkCheck> {
  /* A page of their own Footage is signed in to, so a check of it from here would find a sign-in page. */
  if (ownFootage(url)) return { state: "there", where: "your Footage", title: null, who: null, lengthS: null, atS, inside: null, licence: null, says: "A video of yours, on Footage." };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return done({ state: "unreached", where: "the web", title: null, who: null, lengthS: null, atS, licence: null });
  }
  const signal = AbortSignal.timeout(ms);
  const yt = youtubeId(u), ia = archiveId(u);
  const where = yt ? "YouTube" : ia ? "the Internet Archive" : u.hostname.replace(/^www\./, "");
  const base = { where, title: null, who: null, lengthS: null, atS, licence: null };
  try {
    if (yt) {
      const r = await f(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${yt}`)}`, { signal });
      /* 400 is YouTube's answer for an id that isn't a video (measured, scripts/probe-links.ts). */
      if (r.status === 400 || r.status === 401 || r.status === 403 || r.status === 404) return done({ ...base, state: "gone" });
      if (!r.ok) return done({ ...base, state: "unreached" });
      const j = (await r.json()) as { title?: string; author_name?: string };
      return done({ ...base, state: "there", title: j.title?.trim() || null, who: j.author_name?.trim() || null });
    }
    if (ia) {
      const r = await f(`https://archive.org/metadata/${encodeURIComponent(ia)}`, { signal });
      if (!r.ok) return done({ ...base, state: "unreached" });
      const j = (await r.json()) as { metadata?: { title?: unknown; creator?: unknown; licenseurl?: unknown; runtime?: unknown }; files?: Array<{ length?: unknown }> };
      if (!j.metadata) return done({ ...base, state: "gone" });
      const one = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? "") : v === undefined || v === null ? "" : String(v)).trim() || null;
      const lengths = (j.files ?? []).map((x) => seconds(x.length)).filter((n): n is number => n !== null && n > 0);
      const lengthS = seconds(j.metadata.runtime) ?? (lengths.length ? Math.max(...lengths) : null);
      return done({ ...base, state: "there", title: one(j.metadata.title), who: one(j.metadata.creator), lengthS, licence: licenceName(one(j.metadata.licenseurl)) });
    }
    /* Anywhere else: ask what it is before reading anything, and read only a page — never a file. */
    const head = await f(u.toString(), { method: "HEAD", redirect: "follow", signal });
    if (head.status === 404 || head.status === 410) return done({ ...base, state: "gone" });
    const type = head.headers.get("content-type") ?? "";
    if (head.ok && !/text\/html/i.test(type)) return done({ ...base, state: "there" });
    /* Some sites refuse HEAD outright (405, 501) or turn it away as a robot (403, measured on jpl.nasa.gov); the page itself is asked once. */
    if (!head.ok && ![403, 405, 501].includes(head.status)) return done({ ...base, state: "unreached" });
    const page = await f(u.toString(), { headers: { range: "bytes=0-65535" }, redirect: "follow", signal });
    if (page.status === 404 || page.status === 410) return done({ ...base, state: "gone" });
    if (!page.ok) return done({ ...base, state: "unreached" });
    if (!/text\/html/i.test(page.headers.get("content-type") ?? "")) {
      await page.body?.cancel().catch(() => undefined);
      return done({ ...base, state: "there" });
    }
    return done({ ...base, state: "there", title: pageTitle(await upTo(page, 65536)) });
  } catch {
    return done({ ...base, state: "unreached" });
  }
}
