/**
 * NOTHING AT THIS ADDRESS.
 *
 * A wrong address, a project that has been deleted and a link to somebody
 * else's work all answered with the words "404 Not Found" in the browser's
 * own type on a white page: the one screen in the product nobody had drawn.
 * Found photographing every screen (the owner, 22 Dec: "audit it… ready as
 * an SaaS").
 *
 * It says the same thing for all three, on purpose: a page that told a
 * stranger "this exists and isn't yours" would be telling them it exists.
 */
import { C, RADIUS, SIZE } from "../tokens.ts";

export const NOT_FOUND = {
  title: "There’s nothing at this address.",
  why: "The link may be wrong, or what it led to has been deleted.",
  home: "Your projects",
  start: "Back to the start",
} as const;

export function renderNotFound(signedIn: boolean): string {
  return `<div style="max-width:520px;margin:12vh 0 0">
    <h1 style="margin:0;font-size:${SIZE.pageTitle};font-weight:600;letter-spacing:-0.022em">${NOT_FOUND.title}</h1>
    <div style="margin-top:10px;font-size:${SIZE.body};line-height:1.6;color:${C.ink70}">${NOT_FOUND.why}</div>
    <div style="margin-top:22px"><a href="/" style="display:inline-block;font-size:${SIZE.secondary};font-weight:600;padding:9px 16px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};text-decoration:none">${signedIn ? NOT_FOUND.home : NOT_FOUND.start}</a></div>
  </div>`;
}
