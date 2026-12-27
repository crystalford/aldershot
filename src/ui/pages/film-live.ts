/**
 * THE FILM PAGE, LIVE — the page's half (src/film-live.ts is the stamp).
 *
 * A marker carrying the stamp the page was drawn with, and a small script
 * that, while something is under way, asks for the stamp every few seconds
 * and loads the page again when it has changed.
 *
 * IT NEVER TAKES THE PAGE AWAY FROM YOU. While you are typing in the box, or
 * the film is playing, the page waits, and says that new work is in with a
 * link to show it. When it does load again it comes back where you were: the
 * scenes you had open are open, and the page is scrolled to the same place.
 *
 * IT STOPS. A hidden tab isn't asked about; a film with nothing under way
 * isn't asked about; and after half an hour it stops asking, whatever is
 * still said to be under way, so an abandoned tab costs nothing.
 *
 * No backticks in the script body.
 */
import { C, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";

/** How often it asks while something is under way, and when it slows and stops. */
export const LIVE = { everyMs: 5000, slowAfterMs: 120_000, slowMs: 15_000, stopAfterMs: 30 * 60_000 };

/** `way`: where the film's clips are (src/home-arriving.ts, arrivingStamp), only on the film's own page, which puts each in where it stands as it lands. */
export function liveMarker(projectId: string, stamp: string, waiting: boolean, way?: string): string {
  return liveMarkerAt(`/p/${projectId}/film/stamp`, stamp, waiting || Boolean(way), way);
}

/** The same marker for any page with a stamp of its own: the plan's loop, the Scout board (src/job-steps.ts). */
export function liveMarkerAt(url: string, stamp: string, waiting: boolean, way?: string): string {
  return `<div id="film-live" data-stamp="${esc(stamp)}" data-waiting="${waiting ? "1" : "0"}" data-url="${esc(url)}"${way === undefined ? "" : ` data-way="${esc(way)}"`} hidden style="margin-top:10px;font-size:${SIZE.secondary};color:${C.ink70}">New work is in. <a href="" class="film-live-show" style="color:${C.ink};text-decoration:underline">Show it</a></div>`;
}

/** A page of the film's own, live — the walk-through, Fill and the booth: the marker, the page, and the script that asks. */
export const livePage = (projectId: string, live: { stamp: string; waiting: boolean }, html: string): string => `${liveMarker(projectId, live.stamp, live.waiting)}${html}${liveScript()}`;

export function liveScript(): string {
  return `<script type="module">
let live = document.getElementById("film-live");
if (live) {
  /* The middle of the page can be redrawn in place (the conversation, src/ui/pages/film-talk.ts),
     which replaces this marker: always read the one on the page now. */
  const cur = () => (live = document.getElementById("film-live") || live);
  const KEY = "film-live:" + live.getAttribute("data-url");
  const cfg = ${JSON.stringify(LIVE)};
  /* Back where you were, after a load this script asked for. */
  try {
    const was = JSON.parse(sessionStorage.getItem(KEY) || "null");
    sessionStorage.removeItem(KEY);
    if (was) {
      for (const d of document.querySelectorAll("details[data-scene]")) if (was.open.includes(d.getAttribute("data-scene"))) d.open = true;
      addEventListener("load", () => scrollTo(0, was.y));
    }
  } catch (e) {}
  const reload = () => {
    try {
      const open = Array.from(document.querySelectorAll("details[data-scene]")).filter((d) => d.open).map((d) => d.getAttribute("data-scene"));
      sessionStorage.setItem(KEY, JSON.stringify({ open, y: scrollY }));
    } catch (e) {}
    location.reload();
  };
  /* Typing in the box, watching the film, recording a take, or anything typed into a box on the
     page: the page is yours until you stop. A reload in the middle of a take would lose it. */
  const busyHere = () => {
    const box = document.querySelector("form.film-say textarea");
    const state = document.querySelector(".now-state");
    const typed = Array.from(document.querySelectorAll("textarea, input[type=text], input[type=url], input:not([type])")).some((el) => el.value && el.value.trim() !== "" && el.defaultValue !== el.value);
    /* And a choice made on the page and not saved yet. */
    const chosen = Array.from(document.querySelectorAll("input[type=radio], input[type=checkbox]")).some((el) => el.checked !== el.defaultChecked);
    return chosen || (box && box.value.trim() !== "") || (state && state.textContent === "playing") || !!document.querySelector('.blk-rec[data-recording="1"], #rec-room:not([hidden])') || typed;
  };
  const started = Date.now();
  let changed = false, timer = 0, ways = !!live.getAttribute("data-way");
  /*
   * A CLIP LANDED, or the next one started: what says so is put right where
   * it stands, from the page the server draws, and nothing is loaded again.
   * The strip at the top, the cards whose clip has moved on, how many each
   * scene waits for, and what the player plays. With a clip a minute for an
   * hour, a page that loaded itself each time couldn't be read or watched.
   */
  const land = async (way) => {
    const r = await fetch(location.href);
    if (!r.ok) return;
    const doc = new DOMParser().parseFromString(await r.text(), "text/html");
    const strip = document.querySelector("[data-arriving]"), next = doc.querySelector("[data-arriving]");
    if (strip && next) strip.replaceWith(next);
    /* And where the film stands, which counts its pictures. */
    const sd = document.getElementById("stands"), ns = doc.getElementById("stands");
    if (sd && ns) sd.replaceWith(ns);
    for (const n of doc.querySelectorAll("[data-way-count]")) {
      const o = document.querySelector('[data-way-count="' + CSS.escape(n.getAttribute("data-way-count")) + '"]');
      if (o && o.textContent !== n.textContent) o.textContent = n.textContent;
    }
    /* A clip can make its shot longer, and every time after it later: then the whole film is brought up to date (src/ui/pages/film-talk.ts). */
    const play = document.getElementById("film-play"), np = doc.getElementById("film-play");
    const length = (el) => { try { return JSON.parse(el.textContent).totalS; } catch (e) { return null; } };
    if (play && np && length(play) !== length(np)) document.dispatchEvent(new CustomEvent("film-changed", { detail: { failed: () => { changed = true; act(); } } }));
    else {
      const cards = new Map(Array.from(doc.querySelectorAll(".sb-card[data-card]")).map((n) => [n.getAttribute("data-card"), n]));
      for (const o of document.querySelectorAll(".sb-card[data-card]")) {
        const n = cards.get(o.getAttribute("data-card"));
        if (n && (n.getAttribute("data-way") || "") !== (o.getAttribute("data-way") || "")) o.replaceWith(n);
      }
      if (play && np && play.textContent !== np.textContent) { play.textContent = np.textContent; document.dispatchEvent(new Event("film-play-changed")); }
    }
    cur().setAttribute("data-way", way);
  };
  /* How long a job has been at it (src/ui/pages/at-work.ts) is counted here, so a step that stalls doesn't keep saying "for 40 seconds". */
  const tick = () => {
    for (const el of document.querySelectorAll("[data-since]")) {
      const s = Math.max(0, Math.round((Date.now() - Number(el.getAttribute("data-since"))) / 1000));
      const m = Math.floor(s / 60);
      el.textContent = "(for " + (s < 60 ? s + " second" + (s === 1 ? "" : "s") : m + " minute" + (m === 1 ? "" : "s")) + ")";
    }
  };

  document.addEventListener("click", (e) => {
    if (!e.target.closest || !e.target.closest(".film-live-show")) return;
    e.preventDefault();
    reload();
  });
  const act = () => {
    if (!changed) return;
    if (busyHere()) cur().hidden = false;
    else reload();
  };
  const ask = async () => {
    timer = 0;
    if (document.hidden) return;
    tick();
    const age = Date.now() - started;
    if (age > cfg.stopAfterMs && !ways) return;
    let waiting = true;
    if (!changed) {
      try {
        const r = await fetch(live.getAttribute("data-url"), { headers: { accept: "application/json" } });
        if (r.ok) {
          const j = await r.json();
          waiting = !!j.waiting;
          if (j.stamp && j.stamp !== cur().getAttribute("data-stamp")) changed = true;
          else if (document.querySelector("#rec-room:not([hidden])")) { /* Somebody is recording over this page: what landed goes in when they are done. */ }
          else if (cur().hasAttribute("data-way") && (j.way || "") !== cur().getAttribute("data-way")) await land(j.way || "");
          ways = !!j.way;
        }
      } catch (e) {}
    }
    act();
    /* Once it has changed there is nothing more to ask; it only waits for you. */
    if (changed || waiting) timer = setTimeout(ask, changed ? 1000 : age > cfg.slowAfterMs ? cfg.slowMs : cfg.everyMs);
  };
  if (live.getAttribute("data-waiting") === "1") timer = setTimeout(ask, cfg.everyMs);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !timer && (changed || cur().getAttribute("data-waiting") === "1")) ask(); });
  /* Redrawn in place by the conversation: what is on the page is the newest,
     and if the crew has just been sent the page starts asking. */
  document.addEventListener("film-redrawn", () => {
    changed = false;
    if (!timer && cur().getAttribute("data-waiting") === "1") timer = setTimeout(ask, cfg.everyMs);
  });
}
</script>`;
}
