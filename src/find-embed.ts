/**
 * A CLEARED FIND PLAYS FROM WHERE IT IS.
 *
 * A find is a link (invariant 9: Scout finds and links; nothing here
 * downloads audiovisual content from a platform that forbids it). So a
 * found shot with no file of the person's has been a card with a link on
 * it: the cut says "there is footage here" and shows none of it.
 *
 * The platform's own player is the way to show it without taking it. While
 * the film plays, a found shot that has been cleared shows its find in the
 * platform's embed, started at the find's moment and for the shot's
 * length. Nothing is fetched or kept by Aldershot; the person's browser
 * asks the platform, the way it would if they followed the link.
 *
 * Three rules follow from whose player it is:
 *   - only while the film is playing, and only on that shot: a page that is
 *     merely open asks the platform for nothing;
 *   - nothing of ours is drawn in front of it (the platform's terms for an
 *     embedded player), so it sits above the label, credit and captions;
 *   - it is a preview. The made film can't contain it: for that the shot
 *     takes a file (src/film-clips.ts).
 *
 * YouTube only, because its embed is the one whose address and parameters
 * are known here. Any other link stays the card with the link on it.
 */

/** The privacy-enhanced host: no cookies until the player plays. */
export const EMBED_HOST = "https://www.youtube-nocookie.com";

/** A YouTube video's id from any of the shapes its links take, or null. */
export function youtubeId(url: string): string | null {
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  const ok = (id: string | null | undefined): string | null => (id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null);
  if (host === "youtu.be") return ok(u.pathname.split("/")[1]);
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
  if (u.pathname === "/watch") return ok(u.searchParams.get("v"));
  const m = /^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(u.pathname);
  return m ? ok(m[1]) : null;
}

/**
 * Where the player reads a find's embed from, without its start and end:
 * the page adds those when the shot comes up, because where it starts
 * depends on where in the shot the film is. `heard`: the find's own words
 * are the shot's sound; otherwise it plays muted under the person's voice.
 */
export function findEmbed(url: string, heard: boolean): string | null {
  const id = youtubeId(url);
  if (!id) return null;
  return `${EMBED_HOST}/embed/${id}?autoplay=1&playsinline=1&rel=0&mute=${heard ? 0 : 1}`;
}
