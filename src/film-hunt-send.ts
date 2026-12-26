/**
 * SENDING SCOUT TO YOUTUBE ON THE PERSON'S OWN COMPUTER (decision 98,
 * src/film-hunt.ts): who can, and the press. Fill's press and a shot's own
 * both come here first; the search of the archives and the news
 * (src/film-crew-send.ts) is what is sent when this can't be.
 */
import type { Env } from "./env.ts";
import { HUNT_MAX_USD } from "./film-hunt.ts";
import { HUNT_NONE, huntNow, type Hunt, type HuntSaw, startHunts } from "./film-hunt-run.ts";
import type { BlockRef } from "./film-needs.ts";
import { fetcherStatus, mayFetch, online, waitingSays } from "./home-fetch.ts";
import type { Result } from "./home-look.ts";
import { createJob } from "./jobs.ts";
import { dispatch } from "./queue.ts";

/** It needs the home downloader (the owner's alone for now, decision 51) and a Claude key of their own. */
export async function canHunt(env: Pick<Env, "DB"> & { OWN_ANTHROPIC_KEY?: string }, user: { id: string; is_owner?: number | boolean | null }): Promise<boolean> {
  return mayFetch(user) && Boolean(env.OWN_ANTHROPIC_KEY?.trim()) && (await fetcherStatus(env.DB, user.id)).on;
}

export async function sendHunts(env: Env, ctx: ExecutionContext, userId: string, projectId: string, refs: BlockRef[]): Promise<string[]> {
  const ids = await startHunts(env.DB, userId, projectId, refs);
  for (const id of ids) {
    const job = await createJob(env.DB, { user_id: userId, type: "hunt", ref_id: projectId });
    await dispatch(env, ctx, { type: "film-hunt", jobId: job.id, userId, projectId, id, starting: true });
  }
  return ids;
}

const cents = (usd: number): string => (usd < 1 ? `${Math.max(1, Math.round(usd * 100))}¢` : `$${usd.toFixed(2)}`);
/** What looking for this many can come to at the most: he stops at it, a shot at a time. */
export const huntMost = (n: number): string => cents(n * HUNT_MAX_USD);
export const FIND_ON_YOUTUBE = `Find it on YouTube · up to ${huntMost(1)}`;
export const LOOK_AGAIN = `Look again · up to ${huntMost(1)}`;
export const LOOK_WIDER = "Search the archives and the news instead";

/** Where he is with one shot, as somebody would say it: what is happening now, or what he did and why there is nothing. */
export function huntSays(h: Hunt, seenAt: number | null, now = Date.now()): string {
  const s = huntNow(h, now), saw = JSON.parse(h.asks ?? "null") as HuntSaw | null, reads = JSON.parse(h.reads ?? "[]") as Result[];
  const n = reads.length, off = (s.state === "searching" || s.state === "reading") && !online(seenAt, now);
  const quoted = (xs: string[]) => xs.map((x) => `“${x}”`).join(" and ");
  if (off) return `Scout needs your computer for this. ${waitingSays(seenAt, now)}`;
  if (s.state === "asking") return "Scout is working out what to search for.";
  if (s.state === "searching") return `Your computer is searching YouTube for ${quoted(saw?.searches ?? [])}.`;
  if (s.state === "choosing") return "Scout is choosing which videos to read.";
  if (s.state === "reading") return n === 1 ? "Your computer is getting what is said in one video." : `Your computer is getting what is said in ${n} videos.`;
  if (s.state === "picking") return "Scout is reading them and choosing the part to use.";
  if (s.state === "failed") return `Scout couldn’t finish. ${s.why ?? ""}`.trim();
  if (s.state === "done") return s.why ?? "";
  const searched = saw?.searches.length ? ` He searched YouTube for ${quoted(saw.searches)}${n ? ` and read ${n === 1 ? "one video" : `${n} videos`}` : ""}.` : "";
  const unsaid = saw && !saw.said && s.why !== HUNT_NONE.empty ? " This looks like something to see more than something said, and he can only read what is said so far." : "";
  return `Scout looked and came back without it. ${s.why ?? ""}${searched}${unsaid}`.replace(/\s+/g, " ").trim();
}
/** The videos he read and passed on, to open and look at. */
export const huntRead = (h: Hunt, now = Date.now()): Array<{ id: string; title: string; channel: string | null }> => (huntNow(h, now).state === "none" ? (JSON.parse(h.reads ?? "[]") as Result[]) : []);
