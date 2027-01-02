/**
 * THE WAY BACK TO THE VIDEO (decision 278). The owner, 2 Jan 2027: "when it
 * tells me to do something, it's hard to know how to get back to the main
 * project… it's small, and some pages I don't think have this back thing…
 * from every page you can go to, it should be easy to go back."
 *
 * ONE BUTTON, ONE PLACE. Under the bar at the top, with the video's name on
 * it, and it stays there as the page is scrolled. Put on here, for every page
 * at once, so a page made later has it without anybody remembering to. A page
 * of the video knows which video it is from its address. Footage, Settings and
 * the rest know which one was open last, until Home or the list of projects is
 * opened, which is being done with it.
 *
 * The small links that said the same thing each in its own way go. One that
 * led to the place in the video the page was about is where the button leads.
 * One that leads somewhere else (Back to Style) stays.
 */
import { esc } from "./shell.ts";
import { BACK_MARK } from "./back-css.ts";

export const LAST_VIDEO = "last_video";
export const BACK_SAYS = "Back to";

/** The video a page belongs to, by its address. `main` is the video's own page, which has nothing to go back to. */
export function videoOf(url: URL): { id: string; main: boolean } | null {
  const m = /^\/p\/([A-Za-z0-9_-]+)(\/.*)?$/.exec(url.pathname);
  return m ? { id: m[1]!, main: m[2] === "/film" && !url.searchParams.get("lens") } : null;
}
/** A page that is the end of working on one: what was open last is forgotten. */
export const isHome = (path: string): boolean => path === "/" || path === "/projects";

/** The page with the button on it, and no second way of saying it. */
export function withBack(html: string, v: { id: string; title: string }): string {
  if (!html.includes(BACK_MARK)) return html;
  const home = `/p/${v.id}/film`, small = new RegExp(`<a\\b[^>]*href="(${home.replace(/[/-]/g, "\\$&")}(?:\\?(?:scene|at)=[^"]*)?)"[^>]*>‹[^<]*</a>`, "g");
  let to = home;
  const body = html.replace(small, (_, href: string) => { if (to === home) to = href; return ""; });
  return body.replace(BACK_MARK, () => `<div class="to-video"><a href="${to}" data-to-video><i aria-hidden="true">‹</i><span>${BACK_SAYS} <b data-content>${esc(v.title || "Untitled")}</b></span></a></div>`);
}
