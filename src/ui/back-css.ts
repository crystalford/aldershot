/** What the shell needs of the way back (back-bar.ts, decision 278). Apart from it, because that file reads the shell. */
import { C, RADIUS, SIZE } from "./tokens.ts";

/** Where the button goes, in the shell's own bar. An element and not a comment: the shell takes comments out. */
export const BACK_MARK = '<i data-way-back hidden></i>';
/** As tall as the button and the room under it. What sticks under the bar, or is scrolled to, stops this much lower while it is there. */
export const BACK_TALL = 50;
export const BACK_CSS = `
html:has([data-to-video]){--way-back:${BACK_TALL}px}
.to-video{margin:0 auto;padding:0 0 10px;display:flex}
.to-video a{display:inline-flex;align-items:center;gap:8px;max-width:100%;box-sizing:border-box;min-height:40px;padding:8px 18px 8px 12px;border-radius:${RADIUS.button};background:${C.ink};color:${C.canvas};font-size:${SIZE.body};font-weight:500;text-decoration:none}
.to-video a:hover{background:#fff}
.to-video i{flex:none;font-style:normal;font-size:24px;line-height:16px;height:20px}
.to-video span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.to-video b{font-weight:700}
`;
