/**
 * YOUR NAME IN THE CORNER (decision 228): a faint mark over the whole video,
 * set once. On the owner's list, 30 Dec 2026: "signature: a faint mark, set
 * once". His branding is meant to be quiet, so it is small, low, and hardly
 * there: no address, no "follow", nothing that asks for anything.
 *
 * It is part of what is laid over every frame by the house look (src/house.ts),
 * so it costs an export nothing, and the page draws the same letters in the
 * same place. With the house look off there is none.
 */
import { FONT } from "./ui/tokens.ts";

export const SIGN_LETTERS = 32;
/** How much of it is there. Any more and it is a badge. */
export const SIGN_OVER = 0.46;
export const signLabel = (s: string): string => s.replace(/\s+/g, " ").trim().slice(0, SIGN_LETTERS).trim();
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** The letters, on a frame of 960 by 540: bottom right, under where captions go and across from a clip's credit. */
export const signText = (label: string): string =>
  label ? `<g font-family="${esc(FONT.ui)}" font-size="13" font-weight="600" text-anchor="end"><text x="937" y="525" fill="#000" fill-opacity="${SIGN_OVER}">${esc(label)}</text><text x="936" y="524" fill="#EEF0F6" fill-opacity="${SIGN_OVER}">${esc(label)}</text></g>` : "";
export const signSvg = (label: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="100%" height="100%" style="display:block">${signText(label)}</svg>`;
