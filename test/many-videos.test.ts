/**
 * MANY VIDEOS ON A PAGE ARE PICTURES (decision 188). A browser holds a few
 * open videos, and Footage opened two hundred. A list of clips draws each as
 * `data-thumb`, which the client opens a few at a time and lets go; only a
 * page's one player has a `src` of its own.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

/** Pages whose open videos are players somebody presses, and how many each has written in it. A new one is a decision: is it the page's player, or one of a list? */
const PLAYERS: Record<string, number> = { "film-export.ts": 1, "film-shorts.ts": 1, "film-shot.ts": 1, "footage-films.ts": 1, "over.ts": 1, "turn.ts": 1, "material.ts": 1, "source.ts": 1, "cut.ts": 1, "landing.ts": 2, "film-player.ts": 2 };
test("a page's list of clips never opens them all: a video with preload is the page's own player", () => {
  const dir = "src/ui/pages/", seen: Record<string, number> = {};
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".ts"))) { const n = (readFileSync(dir + f, "utf8").match(/<video\b[^>]*?preload="metadata"/g) ?? []).length; if (n) seen[f] = n; }
  assert.deepEqual(seen, Object.fromEntries(Object.entries(PLAYERS).sort(([a], [b]) => (a < b ? -1 : 1))));
});
