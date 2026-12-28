/**
 * The signed-out site, ported from "design/canvas/Front page.dc.html" (decision
 * 62; the owner, 23 Dec: "that's really starting to come together", then "can
 * you update the landing page"). It opens on real footage playing, says how a
 * film comes together in five steps drawn with that footage, and lists what
 * the app does.
 *
 * `/` is this page when nobody is signed in and Home when they are
 * (10-ROUTES-AND-KEYS.md), so a shared link works for both.
 *
 * It renders as a full document rather than through the app shell: the shell's
 * nav assumes a signed-in user, and the landing site has its own.
 *
 * THE BOX IS A SENTENCE FIRST. What is typed is kept in this browser, the
 * sign-in is asked for, and the start screen opens with the sentence in its
 * box (src/ui/client.ts, SAID_BEFORE). Nothing typed here is sent to us
 * before there is an account to put it in.
 *
 * WHAT IT DOESN'T SAY, because nothing here does it yet: that Aldershot cut
 * the film at the top (it was cut by hand, and the page says so), a trailer,
 * a version history. Publishing to YouTube is named as not built.
 */

import { esc, noDevNotes } from "../shell.ts";
import { FONT_CSS } from "../fontfaces.ts";
import { PLANS as PLANS_SOLD } from "../../plans.ts";
import { FREE_CAP_USD } from "../../spend.ts";
import { ART } from "../../landing-art.ts";
import { TOLD_TEXT, TOLD_WAYS } from "../../film-wide.ts";

const GOLD = "#8FB4FF";
const MONO = "'IBM Plex Mono',monospace";
/** The wordmark: three bars at falling opacity, the same mark the app uses. */
function mark(size: number, gold = GOLD): string {
  const bar = (o: number) =>
    `<span style="width:${size === 15.5 ? 5.5 : 4.5}px;height:${size === 15.5 ? 11 : 10}px;background:${gold};opacity:${o};border-radius:2px"></span>`;
  return `<span style="display:inline-flex;align-items:flex-end;gap:${size === 15.5 ? 2.5 : 2}px;transform:translateY(-1px)">${bar(1)}${bar(0.5)}${bar(0.22)}</span>`;
}

/**
 * THE LINE UNDER THE BOX, in its two forms.
 *
 * Named here rather than written inline twice, because they are a pair and the
 * whole point is that they are opposites: whichever page you are on, the box
 * does both jobs, and the sentence tells you about the job you did not come
 * for.
 */
const BOTH_WAYS = "Already have an account? Use the same box. We email you a link.";
const EITHER_WAY = "No account yet? The same link makes one.";

/**
 * The sign-in form. Every CTA on the page targets it.
 *
 * It posts rather than opening the app, because there is no app to open until
 * a link has been followed — a "Start free" button that 302s to a login page
 * would be the same click with an extra step.
 */
function signInForm(
  id: string,
  buttonLabel: string,
  primary: boolean,
  google: boolean,
  /*
   * THE LINE UNDER THE BOX, which is not the same sentence everywhere.
   *
   * On the landing page the button says "Start a film" and the box is also the
   * only way back, so it has to say so. On /signin that sentence answers a
   * question nobody asked — they are already on the page about coming back —
   * and the useful line is the opposite one.
   */
  aside: string,
  /*
   * WHICH OF OUR TWO PAGES THIS FORM IS ON.
   *
   * /auth/start sends every outcome back to it, so a failure is explained
   * where it happened rather than on the marketing page. Unrecognised values
   * fall back to "/" server-side, so this cannot redirect anyone off-site.
   */
  from = "",
  /* Centred under a heading, or set to the left edge of the hero's column. */
  align: "center" | "flex-start" = "center",
): string {
  /*
   * Google leads. Most people editing footage for YouTube already have the
   * account, it needs no mail provider, and it cannot be lost to a spam
   * folder. The email link sits under it for anyone who would rather not.
   */
  const googleButton = google
    /*
     * Text only, no mark. A four-colour circle standing in for Google's logo
     * is an approximation of somebody else's trademark — the same class of
     * substitution this codebase refuses everywhere else, and the fidelity
     * check flagged its invented hexes immediately. Google's own guidelines
     * require their real asset or nothing; nothing is the honest option.
     */
    ? `<a href="/auth/google" style="display:inline-flex;align-items:center;justify-content:center;font-weight:600;padding:12px 26px;border-radius:8px;background:#ECECF1;color:#131316;white-space:nowrap">Continue with Google</a>
      <div style="font-size:14px;color:rgba(236,236,241,0.5);margin:14px 0 10px">or use your email</div>`
    : "";

  return `<div style="display:flex;flex-direction:column;align-items:${align}">
    ${googleButton}
    <form method="post" action="/auth/start" id="${id}" style="width:100%;max-width:460px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:${align}">
      ${from ? `<input type="hidden" name="from" value="${esc(from)}"/>` : ""}
      <input name="email" type="email" required placeholder="you@example.com" aria-label="Your email" style="flex:1 1 220px;min-width:min(220px,100%);background:#1A1A1F;border:none;outline:none;color:#ECECF1;font:inherit;padding:12px 14px;border-radius:8px;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.1)"/>
      <button type="submit" style="flex:none;font:inherit;font-weight:600;padding:12px 20px;border-radius:8px;background:${primary && !google ? "#ECECF1" : "#232329"};color:${primary && !google ? "#131316" : "#ECECF1"};white-space:nowrap;border:none;cursor:pointer">${google ? "Email me a link" : buttonLabel}</button>
    </form>
    <!--
      AND THE SAME BOX IS HOW YOU COME BACK.
      The button says "Start a film", which is true for a new account and
      actively misleading for an old one — there is no other way in, and
      somebody who has used this before would reasonably assume the signup
      field is not for them. One line, where the decision is made.
    -->
    <div style="font-size:14px;line-height:1.5;color:rgba(236,236,241,0.5);margin-top:12px">${esc(aside)}</div>
  </div>`;
}

/**
 * THE SIGN-IN PAGE, for somebody who already has an account.
 *
 * The header's "Sign in" used to jump to #start — the signup form, under a
 * button reading "Start free". The reasoning at the time was that the plumbing
 * is identical: the emailed link finds an existing account or creates one, so
 * there is no second route to build. That is true about the plumbing and wrong
 * about the person. Somebody who has used this before, told "Start free",
 * has not been answered; the owner clicked it and said so.
 *
 * Built like renderConfirm below rather than through the app shell: there is no
 * session yet, so there is no room to put a page in. Same three pieces
 * (noDevNotes, FONT_CSS, the wordmark), same flex-centred column, same palette.
 *
 * IT CARRIES THE NOTICES ITSELF. Every outcome of /auth/start used to redirect
 * to "/", so a failure on this page would have been explained on the marketing
 * page instead — including the one that matters most right now, that email
 * delivery is not configured. The form posts `from=signin` and the route sends
 * it back here.
 */
export function renderSignIn(d: LandingData): string {
  return noDevNotes(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Sign in to Aldershot</title>
<meta name="robots" content="noindex"/>
<style>${FONT_CSS}</style>
<!-- a{text-decoration:none} is in renderLanding's block and not in
     renderConfirm's, so it is stated here rather than assumed. -->
<style>*{box-sizing:border-box}body{margin:0}a{text-decoration:none}</style>
</head>
<body>
<div style="min-height:100vh;background:#101013;color:#ECECF1;font-family:'Instrument Sans',sans-serif;display:flex;align-items:center;justify-content:center;padding:24px">
  <div style="max-width:420px;width:100%;text-align:center">
    <a href="/" style="display:inline-flex;align-items:baseline;gap:4px;font-weight:600;font-size:15.5px;letter-spacing:-0.01em;color:#ECECF1">aldershot${mark(15.5)}</a>
    <h1 style="margin:26px 0 0;font-size:26px;font-weight:700;letter-spacing:-0.03em">Sign in</h1>
    <p style="margin:12px 0 0;font-size:14px;color:rgba(236,236,241,0.5);line-height:1.6">We email you a link. There is no password to remember.</p>
    <div style="margin-top:24px">${signInForm("signin-form", "Email me a link", true, d.google, EITHER_WAY, "signin")}</div>
    ${notice(d)}
  </div>
</div>
</body></html>`);
}

/**
 * The page a login link lands on.
 *
 * Deliberately a form, not an automatic sign-in: the token is spent by the
 * POST, so a mail scanner that fetches the URL cannot burn it. Nothing
 * automated submits a form.
 */
export function renderConfirm(token: string): string {
  return noDevNotes(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Sign in to Aldershot</title>
<meta name="robots" content="noindex"/>
<style>${FONT_CSS}</style>
<style>*{box-sizing:border-box}body{margin:0}</style>
</head>
<body>
<div style="min-height:100vh;background:#101013;color:#ECECF1;font-family:'Instrument Sans',sans-serif;display:flex;align-items:center;justify-content:center;padding:24px">
  <div style="max-width:420px;width:100%;text-align:center">
    <div style="display:inline-flex;align-items:baseline;gap:4px;font-weight:600;font-size:15.5px;letter-spacing:-0.01em">aldershot${mark(15.5)}</div>
    <h1 style="margin:26px 0 0;font-size:26px;font-weight:700;letter-spacing:-0.03em">One more tap.</h1>
    <p style="margin:12px 0 0;font-size:14px;color:rgba(236,236,241,0.5);line-height:1.6">Confirm it was you who asked for this link.</p>
    <form method="post" action="/auth/callback" style="margin-top:24px">
      <input type="hidden" name="token" value="${esc(token)}"/>
      <button type="submit" style="width:100%;font-size:14.5px;font-weight:600;padding:13px;border-radius:5px;background:#ECECF1;color:#131316;border:none;cursor:pointer;font-family:inherit">Sign in</button>
    </form>
    <p style="margin:18px 0 0;font-size:12px;color:rgba(236,236,241,0.3);line-height:1.6">If you didn't ask for this, close this page — nothing has happened yet.</p>
  </div>
</div>
</body></html>`);
}

/**
 * What happened to the last sign-in attempt.
 *
 * The devLink branch shows the link on screen, and the route only ever sets it
 * on a development machine. It shipped ungated for a few minutes and that was
 * an authentication bypass: type any address, get that account's link, become
 * them. In production a missing mail provider now says so instead — still not
 * claiming an email was sent, which is the point that mattered.
 */
function notice(d: LandingData): string {
  if (d.sentTo) {
    return `<div style="margin:20px auto 0;max-width:520px;padding:14px 16px;border-radius:9px;background:#141418;box-shadow:inset 0 0 0 1px rgba(94,201,143,0.28);font-size:13.5px;color:rgba(236,236,241,0.75);line-height:1.6">
      Check <strong data-content style="color:#ECECF1">${esc(d.sentTo)}</strong> &mdash; the link works once and expires in 20 minutes.
    </div>`;
  }
  if (d.devLink) {
    return `<div style="margin:20px auto 0;max-width:640px;padding:14px 16px;border-radius:9px;background:#141418;box-shadow:inset 0 0 0 1px rgba(143,180,255,0.3);font-size:13px;color:rgba(236,236,241,0.75);line-height:1.6">
      Development only — no mail provider is configured, so nothing was sent. Your link:
      <a href="${esc(d.devLink)}" style="display:block;margin-top:8px;color:${GOLD};font-family:${MONO};font-size:12px;word-break:break-all">${esc(d.devLink)}</a>
    </div>`;
  }
  if (d.error) {
    const message =
      d.error === "link"
        ? "That link has expired or has already been used. Ask for a new one."
        : d.error === "google"
          ? "That didn't complete. Try again, or use your email instead."
          : d.error === "nogoogle"
            ? "Google sign-in isn't configured yet. Use your email instead."
            : d.error === "nomail"
          ? "Sign-in isn't switched on yet — email delivery isn't configured. Nothing was sent."
          /* Without its own line this fell through to "that doesn't look like
             an email address", which is a lie about a perfectly good one. */
          : d.error === "toomany"
            ? "That's a few links already — check your inbox, or try again in a few minutes."
          : "That doesn't look like an email address.";
    return `<div style="margin:20px auto 0;max-width:520px;padding:14px 16px;border-radius:9px;background:#141418;box-shadow:inset 0 0 0 1px rgba(224,106,106,0.3);font-size:13.5px;color:rgba(236,236,241,0.75)">${message}</div>`;
  }
  return "";
}

export interface LandingData {
  /** The address a link was just sent to. */
  sentTo: string | null;
  /** The link itself, when no mail provider is configured. */
  devLink: string | null;
  error: string | null;
  /** Whether Google sign-in is configured. Absent, the email link stands alone. */
  google: boolean;
}


export const HERO_HEAD = "From one sentence to a film you can watch today.";
export const HERO_SAYS = "Say what your film is about. Aldershot writes the script with you, looks for real footage for every scene and cuts it together.";
/** Under the film: who made it. Aldershot cannot cut a montage yet, and a page that opened on one without saying so would be claiming it. */
export const SAMPLE_SAYS = "The opening of The Dust Bowl. We cut this sample by hand from public-domain footage. Aldershot can’t cut a montage like this by itself yet.";

/** What a free account gets, read from what enforces it (src/plans.ts). */
export const footageLine = (hours: number): string => `${hours} ${hours === 1 ? "hour" : "hours"} of footage read each month`;

/** ONE BOX, THREE DOORS (src/door.ts): what you start from, what the box is filled with, and what you get back. */
export const DOORS: Array<[string, string, string]> = [
  ["A subject", "A video essay about the Dust Bowl, and what caused it", "You get a researched essay, with a source beside every claim."],
  ["A script", "", "Sign in and paste your script. You get a film you can play today, with real footage wherever Scout can find it."],
  ["A long video", "Find the ten best short clips in this recording", "Sign in and add the video. You get your ten best short clips, ranked, captioned and cut vertical."],
];
const BOX_NOTE = "Free with your own Claude key. No card.";

/* THE FILM, SHOT BY SHOT: [starts at, seconds, where the shot comes from]. The cut list the film was made from. */
const PLOW = "The Plow That Broke the Plains, 1936. National Archives.";
export const SHOTS: Array<[number, number, string]> = [
  [0, 3, PLOW], [3, 2.25, PLOW], [5.25, 1.25, PLOW], [6.5, 1.25, PLOW], [7.75, 0.75, PLOW], [8.5, 0.75, PLOW], [9.25, 1.25, PLOW],
  [10.5, 0.75, PLOW], [11.25, 0.75, PLOW], [12, 1, PLOW], [13, 0.75, PLOW], [13.75, 0.75, "A beat of black before the drought."],
  [14.5, 2.5, PLOW], [17, 1.75, PLOW], [18.75, 2.25, PLOW],
  [21, 2.25, "Photograph by Arthur Rothstein, March 1936. Library of Congress."], [23.25, 1.25, PLOW],
  [24.5, 2.25, "Photograph by Arthur Rothstein, April 1936. Library of Congress."], [26.75, 2, PLOW], [28.75, 2.75, PLOW], [31.5, 3.25, PLOW],
];
export const FILM_S = 34.75;
const shotSays = (i: number): string => `Shot ${i + 1} of ${SHOTS.length}. ${SHOTS[i][2]}`;

/* DIRECTING: three asks and the plan each becomes. An example, run by the page. */
export const PLANS: Array<{ ask: string; head: string; steps: Array<[string, number]>; note: string }> = [
  { ask: "Make act two slower, and use real photographs wherever they exist", head: "Here’s the plan for act two. 3 steps.", steps: [["Scout looks for 4 photographs in public archives and the news", 4], ["Hold each picture for longer in act two", 0], ["Sketch draws the 2 shots that have no photograph", 2]], note: "6 shots for the crew. Nothing to pay." },
  { ask: "Keep it free, and add captions", head: "Here’s the plan for the whole film. 3 steps.", steps: [["Use only free pictures: drawings, archive footage and text", 0], ["Captions on every spoken line", 0], ["Sketch draws the 5 shots still waiting for a picture", 5]], note: "5 shots for the crew. Nothing to pay." },
  { ask: "Make every scene look like this still", head: "That’s the film’s look now.", steps: [["Kept as a rule you can read, change or clear", 0], ["Every scene made from here on follows it", 0], ["The 2 scenes already made can be made again to match", 2]], note: "Free to keep. Making a scene again runs on your own Claude key." },
];

/** The box: a sentence, and then the sign-in it needs. What the last sign-in answered is said here, where the redirect lands. */
function startBox(d: LandingData): string {
  const back = Boolean(d.sentTo || d.devLink || d.error);
  const chip = "font:inherit;cursor:pointer;min-height:36px;padding:0 14px;border-radius:99px;border:none;background:transparent;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.18);color:rgba(236,236,241,0.8)";
  return `<div id="say-step"${back ? " hidden" : ""}>
          <form id="say-form" action="/signin" method="get" style="display:flex;gap:8px;align-items:center;padding:8px;border-radius:14px;background:#151519;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.18),0 20px 70px rgba(70,90,220,0.22)">
            <label for="say" style="position:absolute;left:-9999px">What is your film about?</label>
            <input id="say" class="hf-in" maxlength="600" autocomplete="off" placeholder="What is your film about?" style="flex:1;min-width:0;height:48px;padding:0 12px;border:none;outline:none;background:transparent;color:#ECECF1;font:inherit;font-size:17px">
            <button type="submit" class="hf-go" style="flex:none;height:48px;padding:0 20px;border:none;border-radius:9px;background:#ECECF1;color:#0E0E11;font:inherit;font-size:15px;font-weight:600;cursor:pointer">Start a film</button>
          </form>
          <div style="margin-top:14px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:14px;color:rgba(236,236,241,0.55)">
            <span>Start from</span>
            ${DOORS.map(([label], i) => `<button type="button" data-start="${i}" aria-pressed="false" style="${chip}">${label}</button>`).join("")}
          </div>
          <div id="say-note" aria-live="polite" style="margin-top:14px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.55)">${BOX_NOTE}</div>
        </div>
        <div id="sign-step"${back ? "" : " hidden"}>
          <div id="sign-says" style="margin-bottom:14px;font-size:15px;line-height:1.5;color:rgba(236,236,241,0.78)">Sign in and your film starts there.</div>
          ${signInForm("hero-form", "Email me a link", true, d.google, BOTH_WAYS, "", "flex-start")}
        </div>
        ${notice(d)}`;
}

/** The strip under the film: a still of every shot, as wide as the shot is long. One image holds them all. */
function strip(): string {
  return SHOTS.map(
    ([at, s], i) => `<button type="button" class="hf-th ph-clean" data-shot="${i}" data-at="${at}" tabindex="-1" aria-label="Shot ${i + 1}" style="flex:${s};background-position:calc(50% - ${i - (SHOTS.length - 1) / 2} * var(--tw)) 0"></button>`,
  ).join("");
}

/** How a film is told, as the start screen asks it (src/film-wide.ts, TOLD_WAYS), in this page's person. */
const TOLD_HERE = { words: "Words on screen", voice: "Your voice", camera: "You on camera" } as const;
function toldChips(): string {
  return TOLD_WAYS.map((w, i) => `<button type="button" class="pick" data-told="${w}" aria-pressed="${i === 0}" style="font:inherit;font-size:14px;cursor:pointer;min-height:34px;padding:0 13px;border-radius:99px;border:none">${TOLD_HERE[w]}</button>`).join("");
}

function askButtons(): string {
  return PLANS.map((p, i) => `<button type="button" class="pick pick-ask" data-ask="${i}" aria-pressed="${i === 0}" style="font:inherit;text-align:left;border:none;cursor:pointer;padding:13px 16px;border-radius:11px;font-size:15px;line-height:1.45">“${p.ask}”</button>`).join("");
}

function planSteps(i: number): string {
  return PLANS[i].steps.map(
    ([label, n]) => `<div data-step="wait" style="display:flex;gap:12px;align-items:baseline;font-size:15px;line-height:1.45"><span class="st-dot"></span><span class="st-says" style="flex:1">${label}</span><span class="st-n" style="flex:none;font-size:14px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">${n ? `0 of ${n}` : ""}</span></div>`,
  ).join("");
}

/**
 * The page's one script. The film is a real video; the strip, the playhead and
 * the credit line follow its clock. Nothing plays by itself for a person who
 * asked for less motion, or while the film is off the screen.
 */
function landingScript(): string {
  const data = JSON.stringify({ shots: SHOTS, dur: FILM_S, plans: PLANS, doors: DOORS, note: BOX_NOTE, told: Object.fromEntries(TOLD_WAYS.map((w) => [w, TOLD_TEXT[w].line])) }).replace(/</g, "\\u003c");
  return `<script type="module">
const D = ${data};
const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const fmt = (s) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const pressed = (list, on) => list.forEach((b) => b.setAttribute("aria-pressed", b === on ? "true" : "false"));

/* the film */
const film = $("#film"), cells = all("[data-shot]"), head = $("#film-head"), playBtn = $("#film-play"), soundBtn = $("#film-sound");
let shown = -1, byHand = false, seen = true;
const follow = () => {
  const t = Math.min(D.dur - 0.01, film.currentTime);
  let i = 0; D.shots.forEach((s, n) => { if (t >= s[0]) i = n; });
  const c = cells[i];
  head.style.left = c.offsetLeft + c.offsetWidth * Math.min(1, (t - D.shots[i][0]) / D.shots[i][1]) + "px";
  $("#film-clock").textContent = fmt(t) + " / " + fmt(D.dur);
  if (i !== shown) {
    shown = i;
    cells.forEach((x, n) => x.classList.toggle("on", n === i));
    $("#film-says").textContent = "Shot " + (i + 1) + " of " + D.shots.length + ". " + D.shots[i][2];
  }
};
const play = () => { const p = film.play(); if (p) p.catch(() => {}); };
const settle = () => { if (byHand) return; if (seen && !calm.matches && !document.hidden) play(); else film.pause(); };
let ticking = false;
const tick = () => { follow(); if (film.paused) ticking = false; else requestAnimationFrame(tick); };
film.addEventListener("playing", () => { playBtn.setAttribute("aria-pressed", "true"); playBtn.setAttribute("aria-label", "Pause the film"); if (!ticking) { ticking = true; requestAnimationFrame(tick); } });
film.addEventListener("pause", () => { playBtn.setAttribute("aria-pressed", "false"); playBtn.setAttribute("aria-label", "Play the film"); });
film.addEventListener("seeked", follow);
playBtn.addEventListener("click", () => { byHand = true; if (film.paused) play(); else film.pause(); });
soundBtn.addEventListener("click", () => {
  film.muted = !film.muted;
  soundBtn.setAttribute("aria-pressed", film.muted ? "false" : "true");
  $("#film-sound-says").textContent = film.muted ? "Sound off" : "Sound on";
  if (!film.muted) { byHand = true; play(); }
});
cells.forEach((c) => c.addEventListener("click", () => { film.currentTime = Number(c.dataset.at) + 0.02; }));
film.muted = true;
calm.addEventListener("change", settle);
document.addEventListener("visibilitychange", settle);
if ("IntersectionObserver" in window) new IntersectionObserver((e) => { seen = e[0].isIntersecting; settle(); }, { threshold: 0.15 }).observe(film);
follow(); settle();
addEventListener("resize", follow);

/* the box: a sentence, kept in this browser until there is a start screen to put it in */
const say = $("#say"), note = $("#say-note"), starts = all("[data-start]");
starts.forEach((b, i) => b.addEventListener("click", () => {
  pressed(starts, b);
  say.value = D.doors[i][1]; note.textContent = D.doors[i][2]; say.focus();
}));
say.addEventListener("input", () => { pressed(starts, null); note.textContent = D.note; });
$("#say-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const text = say.value.trim();
  let kept = false;
  try { if (text) { localStorage.setItem("aldershot:said", JSON.stringify({ text, at: Date.now() })); kept = true; } else localStorage.removeItem("aldershot:said"); } catch {}
  $("#sign-says").textContent = kept ? "Your sentence is kept in this browser. Sign in here and your film starts from it." : "Sign in and your film starts there.";
  $("#say-step").hidden = true; $("#sign-step").hidden = false;
  ($("#sign-step a") || $("#sign-step input[type=email]")).focus();
});

/* told with */
const told = all("[data-told]");
told.forEach((b) => b.addEventListener("click", () => { pressed(told, b); $("#told-says").textContent = D.told[b.dataset.told]; }));

/* directing: an ask becomes a plan, and the plan runs */
const asks = all("[data-ask]"), steps = $("#plan-steps"), bar = $("#plan-bar"), go = $("#plan-btn");
let ask = 0, since = performance.now();
const lay = (i) => {
  const p = D.plans[i];
  $("#plan-ask").textContent = p.ask + "."; $("#plan-head").textContent = p.head; $("#plan-note").textContent = p.note;
  [...steps.children].forEach((row, n) => { row.querySelector(".st-says").textContent = p.steps[n][0]; });
};
let last = "";
const run = (t) => {
  const p = D.plans[ask], done = Math.min(p.steps.length, Math.max(0, Math.floor((t - 1.5) / 1.6) + 1)), on = t > 1.5, key = ask + ":" + (on ? done : "-");
  if (key === last) return;
  last = key;
  [...steps.children].forEach((row, n) => {
    const d = on && n < done, c = p.steps[n][1];
    row.dataset.step = d ? "done" : on && n === done ? "work" : "wait";
    row.querySelector(".st-n").textContent = c ? (d ? c : 0) + " of " + c : d ? "done" : "";
  });
  bar.style.width = on ? (done / p.steps.length) * 100 + "%" : "0%";
  bar.style.background = done === p.steps.length && on ? "#5EC98F" : "#6F8CFF";
  const full = on && done === p.steps.length;
  go.textContent = !on ? "Go (Recommended)" : full ? "Watch what it did" : "Working on it";
  go.style.background = !on ? "rgba(111,140,255,0.16)" : full ? "#ECECF1" : "rgba(236,236,241,0.08)";
  go.style.color = !on ? "#B9C6FF" : full ? "#0E0E11" : "rgba(236,236,241,0.7)";
};
asks.forEach((b, i) => b.addEventListener("click", () => { ask = i; since = performance.now(); pressed(asks, b); lay(i); run(calm.matches ? 8.5 : 0); }));
if (calm.matches) run(8.5);
setInterval(() => { if (!calm.matches && !document.hidden) run(((performance.now() - since) / 1000) % 9); }, 200);
</script>`;
}

const PAGE_CSS = `
html,body{margin:0;padding:0;background:#0E0E11;scroll-behavior:smooth}
*{box-sizing:border-box}
a{color:inherit;text-decoration:none}
a:focus-visible,button:focus-visible,summary:focus-visible,input:focus-visible{outline:2px solid #ECECF1;outline-offset:3px;border-radius:6px}
@keyframes lnIn{from{opacity:0;transform:translateY(8px)}}
@keyframes lnPulse{50%{opacity:.3}}
@keyframes lnDash{to{stroke-dashoffset:-1}}
@keyframes lnWipe{0%,14%{clip-path:inset(0 0 0 100%)}44%,72%{clip-path:inset(0 0 0 0)}100%{clip-path:inset(0 0 0 100%)}}
@keyframes lnWipeBar{0%,14%{left:100%}44%,72%{left:0%}100%{left:100%}}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
.ln-w{max-width:1280px;margin:0 auto;padding:0 clamp(20px,4vw,32px)}
.ln-sec{padding:clamp(66px,6.8vw,88px) 0;border-top:1px solid rgba(255,255,255,0.06)}
.ln-k{font-size:14px;line-height:1.4;color:rgba(236,236,241,0.55)}
.ln-h2{margin:12px 0 0;font-size:clamp(30px,4.2vw,50px);line-height:1.04;font-weight:700;letter-spacing:-0.038em;max-width:860px;text-wrap:balance}
.ln-p{margin:20px 0 0;max-width:600px;font-size:17px;line-height:1.6;color:rgba(236,236,241,0.72)}
.ln-card{border-radius:16px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06),inset 0 1px 0 rgba(255,255,255,0.04)}
.ln-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(28px,5vw,72px);align-items:center}
.ln-rules{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px;background:rgba(255,255,255,0.06);border-radius:16px;overflow:hidden}
.ln-rules>div{background:#121216;padding:20px 24px}
.nav-anchor a:hover{color:#ECECF1}
.ln-ground{background:radial-gradient(120% 100% at 50% 32%,#191732 0%,#0D0C18 58%,#09090F 100%)}
.ln-say{min-height:20px}
.nav-anchor{display:flex;gap:26px}
.ln-bar{gap:28px}
@media (max-width:420px){.ln-bar{gap:12px}}
[hidden]{display:none!important}
.hf{display:grid;grid-template-columns:minmax(0,468px) minmax(0,1fr);gap:clamp(32px,4vw,56px);align-items:start;padding-top:clamp(36px,4.6vw,60px);padding-bottom:clamp(60px,6.4vw,84px)}
.hf-frame{position:relative;aspect-ratio:16/9;overflow:hidden;background:#000000;border-radius:16px;box-shadow:0 0 0 1px rgba(255,255,255,0.08),0 40px 120px rgba(0,0,0,0.6)}
.hf-strip{--th:clamp(34px,3.3vw,46px);--tw:calc(var(--th)*16/9);position:relative;display:flex;gap:3px;height:var(--th)}
.hf-th{min-width:3px;padding:0;border:none;border-radius:4px;cursor:pointer;transition:opacity .2s ease}
.hf-th:hover{opacity:1!important}
.hf-btn{display:inline-flex;gap:8px;align-items:center;height:36px;padding:0 14px;border:none;border-radius:99px;cursor:pointer;font:inherit;font-size:14px;font-weight:600;color:#ECECF1;background:rgba(12,12,15,0.55);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.2)}
.hf-btn:hover{background:rgba(12,12,15,0.82)}
.hw{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:12px}
.hw-5{grid-column:span 5}
.hw-7{grid-column:span 7}
.hw-12{grid-column:span 12}
.hw-card{padding:26px 26px 28px;display:flex;flex-direction:column}
.hw-num{flex:none;width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700;color:#0E0E11;background:#ECECF1}
.hw-t{font-size:20px;font-weight:600;letter-spacing:-0.02em}
.hw-p{margin:12px 0 0;max-width:580px;font-size:15px;line-height:1.6;color:rgba(236,236,241,0.7)}
.hw-in{margin-top:22px;border-radius:14px;background:#0E0E12;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.08)}
.hw-chip{display:inline-flex;align-items:center;min-height:34px;padding:0 13px;border-radius:99px;font-size:14px;color:rgba(236,236,241,0.72);box-shadow:inset 0 0 0 1px rgba(236,236,241,0.16)}
.hw-row{display:grid;grid-template-columns:104px minmax(0,1fr);gap:0 16px;align-items:center;padding:11px 16px;border-top:1px solid rgba(255,255,255,0.06)}
.hw-board{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:18px 12px}
.hw-fr{position:relative;aspect-ratio:16/9;border-radius:8px;overflow:hidden}
.hw-name{margin-top:10px;display:flex;gap:8px;align-items:baseline;font-size:14px;line-height:1.35;color:#ECECF1}
.hw-kind{margin-top:3px;display:flex;gap:7px;align-items:center;font-size:14px;line-height:1.35;color:rgba(236,236,241,0.58)}
.hw-dot{flex:none;width:8px;height:8px;border-radius:50%}
.hw-ways{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 24px}
.ft{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:1px;background:rgba(255,255,255,0.06);border-radius:16px;overflow:hidden}
.ft>div{background:#121216;padding:22px 22px 24px}
.ft-t{margin-top:14px;font-size:17px;font-weight:600;letter-spacing:-0.01em}
.ft-p{margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)}
.ic{width:22px;height:22px;fill:none;stroke:#B9C6FF;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ph{background-size:cover;background-position:center;background-repeat:no-repeat;background-color:#17171C}
.ph-panhandle{background-image:url(/assets/dust-bowl/road.jpg)}
.ph-fence{background-image:url(/assets/dust-bowl/fence.jpg)}
.ph-clean{background-image:url(/assets/dust-bowl/shots.jpg);background-repeat:no-repeat;background-size:2100% 100%;background-color:#0B0B0D}
.hf-th.ph-clean{background-size:auto 100%}
.sk{fill:none;stroke:#B7AEE6;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
details summary{list-style:none;cursor:pointer}
details summary::-webkit-details-marker{display:none}
details[open] .ln-chev{transform:rotate(90deg)}
@media (max-width:1100px){.ft{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:960px){
.ln-2{grid-template-columns:minmax(0,1fr)}
.nav-anchor{display:none}
.ln-say{min-height:40px}
.hf{grid-template-columns:minmax(0,1fr)}
.hw-5,.hw-7{grid-column:span 12}
.hw-board{grid-template-columns:repeat(3,minmax(0,1fr))}
.ft{grid-template-columns:repeat(2,minmax(0,1fr))}
}
@media (max-width:480px){.hf-in{font-size:16px!important;padding:0 8px!important}.hf-go{padding:0 14px!important}}
@media (max-width:620px){
.ln-rules,.ft,.hw-ways{grid-template-columns:1fr}
.hw-board{grid-template-columns:repeat(2,minmax(0,1fr))}
.hw-card{padding:22px 20px 24px}
.hw-row{grid-template-columns:84px minmax(0,1fr);gap:0 12px;padding:11px 14px}
}
.i-on,[aria-pressed="true"] .i-off{opacity:0}
[aria-pressed="true"] .i-on{opacity:1}
.hf-th{opacity:.6}
.hf-th.on{opacity:1;box-shadow:0 0 0 2px #ECECF1}
.pick{background:transparent;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.16);color:rgba(236,236,241,0.72)}
.pick-ask{background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)}
.pick[aria-pressed="true"]{background:rgba(111,140,255,0.16);box-shadow:inset 0 0 0 1px rgba(111,140,255,0.5);color:#DCE2FF}
[data-start][aria-pressed="true"]{background:rgba(111,140,255,0.16)!important;box-shadow:inset 0 0 0 1px rgba(111,140,255,0.5)!important;color:#DCE2FF!important}
.st-dot{flex:none;width:9px;height:9px;border-radius:50%;transform:translateY(-1px);box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.3)}
[data-step="work"] .st-dot{background:#6F8CFF;box-shadow:none;animation:lnPulse 1s ease infinite}
[data-step="done"] .st-dot{background:#5EC98F;box-shadow:none}
[data-step="done"] .st-says{color:rgba(236,236,241,0.62)}
#say-form:focus-within{box-shadow:inset 0 0 0 1.5px rgba(111,140,255,0.7),0 20px 70px rgba(70,90,220,0.3)!important}
#say:focus-visible{outline:none}
`;

export function renderLanding(d: LandingData): string {
  return noDevNotes(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Aldershot</title>
<meta name="description" content="${esc(HERO_SAYS)}"/>
<style>${FONT_CSS}</style>
<style>${PAGE_CSS}</style>
</head>
<body>
<div id="top" style="background:#0E0E11;color:#ECECF1;font-family:'Instrument Sans',sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip">

  <div style="position:sticky;top:0;z-index:30;background:rgba(14,14,17,0.82);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid rgba(255,255,255,0.05)">
    <div class="ln-w ln-bar" style="display:flex;align-items:center;height:64px">
      <a href="#top" aria-label="Aldershot" style="display:inline-flex;align-items:baseline;gap:4px;font-weight:600;font-size:17px;letter-spacing:-0.01em">aldershot<span aria-hidden="true" style="display:inline-flex;align-items:flex-end;gap:2.5px;transform:translateY(-1px)"><span style="width:5.5px;height:11px;background:#ECECF1;border-radius:2px"></span><span style="width:5.5px;height:11px;background:#ECECF1;opacity:.5;border-radius:2px"></span><span style="width:5.5px;height:11px;background:#ECECF1;opacity:.22;border-radius:2px"></span></span></a>
      <nav class="nav-anchor" style="font-size:14px;color:rgba(236,236,241,0.62)"><a href="#how">How it works</a><a href="#direct">Directing</a><a href="#scout">Scout</a><a href="#room">Features</a><a href="#promises">Promises</a><a href="#pricing">Pricing</a></nav>
      <div style="flex:1"></div>
      <a href="/signin" style="font-size:14px;color:rgba(236,236,241,0.72);white-space:nowrap">Sign in</a>
      <a href="#start" style="white-space:nowrap;font-size:14px;font-weight:600;padding:9px 16px;border-radius:9px;background:#ECECF1;color:#0E0E11">Start a film</a>
    </div>
  </div>

  <div class="ln-w hf">
    <div class="hf-copy" style="animation:lnIn .6s ease both">
      <div class="ln-k">For video essays and documentaries</div>
      <h1 style="margin:16px 0 0;font-size:clamp(38px,3.75vw,54px);line-height:1.02;font-weight:700;letter-spacing:-0.045em;text-wrap:balance">${HERO_HEAD}</h1>
      <p style="margin:22px 0 0;max-width:470px;font-size:17px;line-height:1.55;color:rgba(236,236,241,0.74)">${HERO_SAYS}</p>

      <div id="start" style="margin-top:28px;max-width:470px">
        ${startBox(d)}
      </div>
    </div>

    <div style="position:relative;min-width:0;animation:lnIn .8s .1s ease both">
      <div aria-hidden="true" style="position:absolute;inset:-14% -4% -20% -12%;background:radial-gradient(50% 50% at 44% 48%,rgba(111,140,255,0.22),rgba(111,140,255,0) 72%);pointer-events:none"></div>
      <div class="hf-frame">
        <video id="film" muted loop playsinline preload="metadata" poster="/assets/dust-bowl/poster.jpg" aria-label="The opening of a short film about the Dust Bowl, cut from 1936 archive footage, with a few words on screen" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"><source src="/sample/film.webm" type="video/webm"><source src="/sample/film.mp4" type="video/mp4"></video>
        <div style="position:absolute;right:12px;top:12px;display:flex;gap:8px">
          <button class="hf-btn" type="button" id="film-sound" aria-pressed="false">${ART.sound}<span id="film-sound-says">Sound off</span></button>
          <button class="hf-btn" type="button" id="film-play" aria-pressed="false" aria-label="Play the film" style="width:36px;padding:0;justify-content:center">${ART.play}</button>
        </div>
      </div>
      <div style="position:relative;margin-top:12px">
        <div class="hf-strip">
          ${strip()}
          <div id="film-head" aria-hidden="true" style="position:absolute;top:-5px;bottom:-5px;left:0;width:2px;margin-left:-1px;border-radius:1px;background:#FFFFFF;box-shadow:0 0 12px rgba(255,255,255,0.7);transition:left .1s linear;pointer-events:none"></div>
        </div>
        <div class="ln-say hf-text" style="margin-top:12px;display:flex;gap:10px;align-items:baseline;font-size:14px;line-height:1.4;color:rgba(236,236,241,0.78)">
          <span aria-hidden="true" style="flex:none;width:8px;height:8px;border-radius:50%;background:#5EC98F"></span>
          <span id="film-says" style="flex:1;min-width:0">${esc(shotSays(0))}</span>
          <span id="film-clock" style="flex:none;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">0:00 / 0:34</span>
        </div>
        <div class="hf-text" style="margin-top:6px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.5)">${SAMPLE_SAYS}</div>
      </div>
    </div>
  </div>

  <div id="how" class="ln-sec">
    <div class="ln-w">
      <div class="ln-k">How it works</div>
      <h2 class="ln-h2">How a film comes together.</h2>
      <p class="ln-p">Five steps take you from one sentence to a file you can publish. Aldershot does most of the work in each step and shows you what it did.</p>

      <div class="hw" style="margin-top:44px">

        <div class="ln-card hw-card hw-5">
          <div style="display:flex;gap:12px;align-items:center"><span class="hw-num">1</span><span class="hw-t">Say what it’s about</span></div>
          <p class="hw-p">One sentence is enough. You can also paste a script or attach a long recording. Then choose how the film is told.</p>
          <div class="hw-in" style="padding:14px;flex:1">
            <div style="font-size:14px;color:rgba(236,236,241,0.55)">Start from</div>
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
              <span class="hw-chip" style="background:rgba(111,140,255,0.16);box-shadow:inset 0 0 0 1px rgba(111,140,255,0.5);color:#DCE2FF">A subject</span><span class="hw-chip">A script</span><span class="hw-chip">A long video</span>
            </div>
            <div style="margin-top:14px;display:flex;gap:10px;align-items:center;min-height:46px;padding:6px 6px 6px 14px;border-radius:10px;background:#151519;box-shadow:inset 0 0 0 1.5px rgba(111,140,255,0.7),0 0 0 4px rgba(111,140,255,0.12)">
              <span style="flex:1;min-width:0;font-size:15px;line-height:1.35">The Dust Bowl, and what caused it</span>
              <span style="flex:none;font-size:14px;font-weight:600;padding:7px 13px;border-radius:8px;background:#ECECF1;color:#0E0E11">Start</span>
            </div>
            <div style="margin-top:16px;font-size:14px;color:rgba(236,236,241,0.55)">Kind of video</div>
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
              <span class="hw-chip" style="background:rgba(111,140,255,0.16);box-shadow:inset 0 0 0 1px rgba(111,140,255,0.5);color:#DCE2FF">Essay</span><span class="hw-chip">Cut</span><span class="hw-chip">Shorts</span><span class="hw-chip">React</span>
            </div>
            <div style="margin-top:16px;font-size:14px;color:rgba(236,236,241,0.55)">Told with</div>
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
              ${toldChips()}
            </div>
            <div style="margin-top:12px;min-height:42px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.72)" id="told-says">${TOLD_TEXT.words.line}</div>
          </div>
        </div>

        <div class="ln-card hw-card hw-7">
          <div style="display:flex;gap:12px;align-items:center"><span class="hw-num">2</span><span class="hw-t">It writes the script with you</span></div>
          <p class="hw-p">Each line sits beside the picture that goes with it. Each claim is checked against a source, and Aldershot tells you when nothing backs one.</p>
          <div class="hw-in" style="overflow:hidden;flex:1">
            <div class="hw-row" style="border-top:none;font-size:14px;color:rgba(236,236,241,0.5)"><span>Picture</span><span>Words</span></div>
            <div class="hw-row">
              <div class="ph-clean" role="img" aria-label="Tall grass against the sky" style="aspect-ratio:16/9;border-radius:6px;background-position:0% 0"></div>
              <div><div style="font-size:16px;line-height:1.35;font-weight:500">The grass held the soil.</div><div style="margin-top:4px;display:flex;gap:7px;align-items:center;font-size:14px;color:#8FDDB0"><span class="hw-dot" style="background:#5EC98F"></span>2 sources back this</div></div>
            </div>
            <div class="hw-row">
              <div class="ph-clean" role="img" aria-label="A plow cutting into grassland" style="aspect-ratio:16/9;border-radius:6px;background-position:15% 0"></div>
              <div><div style="font-size:16px;line-height:1.35;font-weight:500">Then came the plow.</div><div style="margin-top:4px;display:flex;gap:7px;align-items:center;font-size:14px;color:#8FDDB0"><span class="hw-dot" style="background:#5EC98F"></span>3 sources back this</div></div>
            </div>
            <div class="hw-row">
              <div class="ph-clean" role="img" aria-label="A newspaper headline: Wheat Prices Soar" style="aspect-ratio:16/9;border-radius:6px;background-position:25% 0"></div>
              <div><div style="font-size:16px;line-height:1.35;font-weight:500">Wheat paid, so more grass was plowed under.</div><div style="margin-top:4px;display:flex;gap:7px;align-items:center;font-size:14px;color:#8FDDB0"><span class="hw-dot" style="background:#5EC98F"></span>2 sources back this</div></div>
            </div>
            <div class="hw-row">
              <div class="ph-clean" role="img" aria-label="A farmer shading his eyes and looking at the sky" style="aspect-ratio:16/9;border-radius:6px;background-position:60% 0"></div>
              <div><div style="font-size:16px;line-height:1.35;font-weight:500">Then the rain stopped for eight years.</div><div style="margin-top:4px;display:flex;gap:7px;align-items:center;font-size:14px;color:#E3A29B"><span class="hw-dot" style="box-shadow:inset 0 0 0 1.5px #E3A29B"></span>Nothing backs “eight years” yet</div></div>
            </div>
          </div>
        </div>

        <div class="ln-card hw-card hw-12">
          <div style="display:flex;gap:12px;align-items:center"><span class="hw-num">3</span><span class="hw-t">You watch the whole film the same day</span></div>
          <p class="hw-p">Every scene is in place from the start. Where there is footage, you see the footage. Where there isn’t yet, a sketch stands in, so the film always plays from beginning to end.</p>
          <div class="hw-board" style="margin-top:24px">

            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="Tall grass against the sky" style="background-position:0% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">01</span><span>The grass</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="A plow cutting into grassland" style="background-position:15% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">02</span><span>The plow</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>
            <div>
              <div class="hw-fr ln-ground">
                ${ART.wheat}
              </div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">03</span><span>The price of wheat</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#B7AEE6"></span>Drawn in code</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="Disc plows throwing up dust" style="background-position:40% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">04</span><span>The great plow-up</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="A combine harvesting at night" style="background-position:45% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">05</span><span>Harvest at night</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="A farmer shading his eyes and looking at the sky" style="background-position:60% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">06</span><span>The rain stops</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>
            <div>
              <div class="hw-fr ln-ground">
                ${ART.states}
              </div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">07</span><span>Five states</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#B7AEE6"></span>Drawn in code</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="A dust cloud rolling over the plains" style="background-position:70% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">08</span><span>Black blizzards</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="A black cloud of dust over a road in the Texas Panhandle" style="background-position:75% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">09</span><span>The road</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Photograph</div>
            </div>
            <div>
              <div class="hw-fr ln-ground" style="outline:1.5px dashed rgba(227,162,155,0.7);outline-offset:-1.5px">
                ${ART.fence}
                <div style="position:absolute;left:6px;top:6px;font-size:12px;font-weight:600;padding:3px 8px;border-radius:5px;background:rgba(8,8,10,0.72);color:#E3A29B">Sketch</div>
              </div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">10</span><span>The fence line</span></div>
              <div class="hw-kind"><span class="hw-dot" style="box-shadow:inset 0 0 0 1.5px #E3A29B;animation:lnPulse 1.4s ease infinite"></span>Scout is looking</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="Farm buildings buried in drifted sand" style="background-position:90% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">11</span><span>Buried farms</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>
            <div>
              <div class="hw-fr ph-clean" role="img" aria-label="A loaded truck driving away across bare land" style="background-position:95% 0"></div>
              <div class="hw-name"><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.4)">12</span><span>Leaving</span></div>
              <div class="hw-kind"><span class="hw-dot" style="background:#5EC98F"></span>Footage</div>
            </div>

          </div>
          <div style="margin-top:22px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.55)">An example with 12 scenes. 9 have footage, 2 are drawn in code, and 1 is a sketch while Scout looks for the real thing.</div>
        </div>

        <div class="ln-card hw-card hw-7">
          <div style="display:flex;gap:12px;align-items:center"><span class="hw-num">4</span><span class="hw-t">Each sketch becomes the real thing</span></div>
          <p class="hw-p">For each missing shot, Aldershot recommends a way to fill it and says why. Scout looks in public archives and your own library first.</p>
          <div class="ln-ground" style="position:relative;margin-top:22px;aspect-ratio:2/1;border-radius:12px;overflow:hidden">
            ${ART.sketchBig}
            <div style="position:absolute;left:12px;bottom:12px;font-size:13px;font-weight:600;padding:5px 10px;border-radius:6px;background:rgba(8,8,10,0.72);color:#B7AEE6">The sketch</div>
            <div style="position:absolute;inset:0;clip-path:inset(0 0 0 50%);animation:lnWipe 9s cubic-bezier(.65,0,.35,1) infinite">
              <div class="ph ph-fence" role="img" aria-label="Sand drifted along a fence line, north of Dalhart, Texas, 1938" style="position:absolute;inset:0"></div>
              <div style="position:absolute;right:12px;bottom:12px;display:flex;gap:7px;align-items:center;font-size:13px;font-weight:600;padding:5px 10px;border-radius:6px;background:rgba(8,8,10,0.72);color:#ECECF1"><span class="hw-dot" style="background:#5EC98F"></span>Found. Dorothea Lange, 1938</div>
            </div>
            <div aria-hidden="true" style="position:absolute;top:0;bottom:0;left:50%;width:2px;margin-left:-1px;background:#FFFFFF;box-shadow:0 0 14px rgba(255,255,255,0.8);animation:lnWipeBar 9s cubic-bezier(.65,0,.35,1) infinite"></div>
          </div>
          <div class="hw-ways" style="margin-top:22px">
            <div style="display:flex;gap:10px;align-items:baseline"><span class="hw-dot" style="background:#5EC98F;transform:translateY(-1px)"></span><div><div style="font-size:15px;font-weight:600">Scout finds real footage</div><div style="margin-top:2px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.62)">Linked to the original and credited.</div></div></div>
            <div style="display:flex;gap:10px;align-items:baseline"><span class="hw-dot" style="background:#EF5B4F;transform:translateY(-1px)"></span><div><div style="font-size:15px;font-weight:600">You record it</div><div style="margin-top:2px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.62)">On camera, or just your voice.</div></div></div>
            <div style="display:flex;gap:10px;align-items:baseline"><span class="hw-dot" style="background:#B7AEE6;transform:translateY(-1px)"></span><div><div style="font-size:15px;font-weight:600">It’s drawn in code</div><div style="margin-top:2px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.62)">Maps, charts, timelines and titles.</div></div></div>
            <div style="display:flex;gap:10px;align-items:baseline"><span class="hw-dot" style="box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.4);transform:translateY(-1px)"></span><div><div style="font-size:15px;font-weight:600">A generated picture</div><div style="margin-top:2px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.62)">Planned. Never photorealistic, always labelled.</div></div></div>
          </div>
        </div>

        <div class="ln-card hw-card hw-5">
          <div style="display:flex;gap:12px;align-items:center"><span class="hw-num">5</span><span class="hw-t">It goes out with its receipts</span></div>
          <p class="hw-p">Aldershot checks the film before it exports and tells you what is still open.</p>
          <div class="hw-in" style="padding:6px 18px;flex:1">
            <div style="padding:12px 0 4px;font-size:14px;color:rgba(236,236,241,0.5)">Before it goes out</div>
            <div style="display:flex;gap:10px;align-items:baseline;padding:9px 0;font-size:15px;line-height:1.4">${ART.tick}<span style="flex:1">Every shot is made</span><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">12 of 12</span></div>
            <div style="display:flex;gap:10px;align-items:baseline;padding:9px 0;font-size:15px;line-height:1.4;border-top:1px solid rgba(255,255,255,0.06)">${ART.tick}<span style="flex:1">Every claim has a source</span><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">9 of 9</span></div>
            <div style="display:flex;gap:10px;align-items:baseline;padding:9px 0;font-size:15px;line-height:1.4;border-top:1px solid rgba(255,255,255,0.06)">${ART.tick}<span style="flex:1">Every clip is cleared to use</span><span style="font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.5)">14 of 14</span></div>
            <div style="padding:16px 0 4px;font-size:14px;color:rgba(236,236,241,0.5);border-top:1px solid rgba(255,255,255,0.06)">What you get</div>
            <div style="padding:7px 0;font-size:15px;line-height:1.4">The film, at 1080p</div>
            <div style="padding:7px 0;font-size:15px;line-height:1.4;border-top:1px solid rgba(255,255,255,0.06)">A timeline Premiere and Resolve open</div>
            <div style="padding:7px 0;font-size:15px;line-height:1.4;border-top:1px solid rgba(255,255,255,0.06)">Captions and credits</div>
            <div style="padding:7px 0;font-size:15px;line-height:1.4;border-top:1px solid rgba(255,255,255,0.06)">A list of every source</div>
            <div style="margin:14px 0 12px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span style="font-size:14px;font-weight:600;padding:9px 16px;border-radius:8px;background:#ECECF1;color:#0E0E11">Export</span><span style="font-size:14px;color:rgba(236,236,241,0.55)">Nothing is open.</span></div>
          </div>
        </div>

      </div>
    </div>
  </div>

  <div id="direct" class="ln-sec">
    <div class="ln-w ln-2">
      <div>
        <div class="ln-k">Directing</div>
        <h2 class="ln-h2">Tell it what you want, then get on with something else.</h2>
        <p class="ln-p">Describe a change the way you would say it to an editor. Aldershot shows the steps it will take, the shots they affect and what they will cost. When you say go, it works through them while you do other things.</p>
        <div style="margin-top:26px;font-size:14px;color:rgba(236,236,241,0.55)">Try one</div>
        <div style="margin-top:10px;display:flex;flex-direction:column;gap:8px;max-width:520px">
          ${askButtons()}
        </div>
      </div>
      <div class="ln-card" style="padding:24px 24px 26px;border-radius:18px">
        <div style="margin-left:auto;width:fit-content;max-width:88%;padding:12px 16px;border-radius:14px 14px 4px 14px;background:rgba(111,140,255,0.14);font-size:15px;line-height:1.45;color:#ECECF1" id="plan-ask">${PLANS[0].ask}.</div>
        <div style="margin-top:22px;display:flex;gap:11px;align-items:flex-start"><span aria-hidden="true" style="flex:none;margin-top:6px;display:inline-flex;align-items:flex-end;gap:2px;height:12px"><span style="width:3.5px;height:12px;border-radius:1.5px;background:#ECECF1"></span><span style="width:3.5px;height:12px;border-radius:1.5px;background:#ECECF1;opacity:.5"></span><span style="width:3.5px;height:12px;border-radius:1.5px;background:#ECECF1;opacity:.22"></span></span><div id="plan-head" style="font-size:16px;line-height:1.5;color:#ECECF1">${PLANS[0].head}</div></div>
        <div style="margin-top:16px;display:flex;flex-direction:column;gap:12px" id="plan-steps">
          ${planSteps(0)}
        </div>
        <div style="margin-top:20px;height:4px;border-radius:2px;background:rgba(236,236,241,0.07);overflow:hidden"><div id="plan-bar" style="height:100%;width:0%;background:#6F8CFF;border-radius:2px;transition:width .5s ease"></div></div>
        <div style="margin-top:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span id="plan-btn" style="font-size:14px;font-weight:600;padding:8px 14px;border-radius:8px;background:rgba(111,140,255,0.16);color:#B9C6FF">Go (Recommended)</span><span id="plan-note" style="font-size:14px;color:rgba(236,236,241,0.55)">${PLANS[0].note}</span></div>
      </div>
    </div>
  </div>

  <div id="scout" class="ln-sec">
    <div class="ln-w ln-2">
      <div>
        <div class="ln-k">Scout</div>
        <h2 class="ln-h2">Scout finds what your footage is missing.</h2>
        <p class="ln-p">Scout looks for evidence for your claims, the other side of the argument, and where a clip first came from. It searches NASA’s library, public archives, podcasts, the news and your own recordings. It links to what it finds, credits it, and checks whether you are allowed to use it.</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="ln-card" style="padding:14px;border-radius:18px;display:flex;gap:16px;align-items:center;flex-wrap:wrap">
          <div class="ph-clean" role="img" aria-label="A dust cloud rolling over the plains, from a 1936 film" style="flex:none;width:168px;aspect-ratio:16/9;border-radius:9px;background-position:70% 0"></div>
          <div style="flex:1 1 240px;min-width:0">
            <div style="font-size:16px;font-weight:600;line-height:1.35;letter-spacing:-0.01em">The Plow That Broke the Plains</div>
            <div style="margin-top:4px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.62)">1936, U.S. Resettlement Administration. Internet Archive, from the National Archives. Public domain.</div>
            <div style="margin-top:8px;display:flex;gap:8px;align-items:center;font-size:14px;color:#8FDDB0"><span style="width:8px;height:8px;border-radius:50%;background:#5EC98F"></span>Linked</div>
          </div>
        </div>
        <div class="ln-card" style="overflow:hidden;border-radius:18px">
          <div style="display:flex;gap:16px;align-items:baseline;padding:16px 24px"><span style="flex:none;width:11px;height:11px;border-radius:50%;background:#5EC98F;transform:translateY(-1px)"></span><div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">Linked</div><div style="margin-top:4px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">Found and checked. It is credited on screen and plays from the original.</div></div></div>
          <div style="display:flex;gap:16px;align-items:baseline;padding:16px 24px;border-top:1px solid rgba(255,255,255,0.06)"><span style="flex:none;width:11px;height:11px;border-radius:50%;box-shadow:inset 0 0 0 1.5px #E3A29B;transform:translateY(-1px)"></span><div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">A ghost</div><div style="margin-top:4px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">Not cleared yet, or not found yet. It shows in the film, but the film can’t be exported until it is sorted out.</div></div></div>
          <div style="display:flex;gap:16px;align-items:baseline;padding:16px 24px;border-top:1px solid rgba(255,255,255,0.06)"><span style="flex:none;width:11px;height:11px;border-radius:50%;background:#6F8CFF;transform:translateY(-1px)"></span><div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">Traced</div><div style="margin-top:4px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">The original source has been found: the programme, the publication, the date.</div></div></div>
          <div style="display:flex;gap:16px;align-items:baseline;padding:16px 24px;border-top:1px solid rgba(255,255,255,0.06)"><span style="flex:none;width:11px;height:11px;border-radius:50%;background:#E3A29B;transform:translateY(-1px)"></span><div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">Nothing backs this</div><div style="margin-top:4px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">No source was found. The claim stays marked on screen until one is found or you take the claim out.</div></div></div>
        </div>
      </div>
    </div>
  </div>

  <div id="room" class="ln-sec">
    <div class="ln-w">
      <div class="ln-k">Features</div>
      <h2 class="ln-h2">Everything else it does.</h2>
      <p class="ln-p">One place holds the whole film, from the first sentence to the export.</p>
      <div class="ft" style="margin-top:40px">
        <div>${ART.kinds}<div class="ft-t">Four kinds of video</div><div class="ft-p">An essay, a tighter cut of a recording, shorts, or a reaction to somebody else’s video.</div></div>
        <div>${ART.readOnce}<div class="ft-t">Footage is read once</div><div class="ft-p">It notes what is said, who says it and what is on screen. Search it by meaning or by exact words.</div></div>
        <div>${ART.voice}<div class="ft-t">Your voice sets the timing</div><div class="ft-p">Read the script through once. The cuts follow your reading.</div></div>
        <div>${ART.charts}<div class="ft-t">Graphics are drawn in code</div><div class="ft-p">Maps, charts, timelines and titles. They change when the script changes.</div></div>
        <div>${ART.shorts}<div class="ft-t">Shorts from a long video</div><div class="ft-p">It finds the moments worth clipping and gives a reason for each: Strong, Worth a look or Long shot.</div></div>
        <div>${ART.today}<div class="ft-t">A short list each day</div><div class="ft-p">It suggests a few scenes you can finish in about twenty minutes.</div></div>
        <div>${ART.rules}<div class="ft-t">Rules you can switch off</div><div class="ft-p">Every edit comes from a rule you can read. Turn one off and the cut is rebuilt.</div></div>
        <div>${ART.kept}<div class="ft-t">Nothing is thrown away</div><div class="ft-p">A change to a film is a rule you can switch back. What you delete is kept for 30 days.</div></div>
        <div>${ART.music}<div class="ft-t">Music that makes room</div><div class="ft-p">The music drops when someone speaks and comes back when they stop.</div></div>
        <div>${ART.timeline}<div class="ft-t">A timeline for your editor</div><div class="ft-p">Premiere and Resolve open it. Each shot carries a marker with its source.</div></div>
        <div>${ART.limit}<div class="ft-t">Spending has a limit</div><div class="ft-p">Every account has a monthly limit, and jobs stop when it is reached. Your keys stay sealed.</div></div>
        <div>${ART.facts}<div class="ft-t">Check the facts</div><div class="ft-p">Switch it on and every claim is traced to a source, and the export says what backs what.</div></div>
        <div>${ART.moves}<div class="ft-t">Moves an editor makes</div><div class="ft-p">Stop somebody mid-word, land every face in the same place, run a line back, cut to the answer. <a href="/manual" style="color:inherit;text-decoration:underline;text-underline-offset:3px">See each one</a>.</div></div>
        <div>${ART.chat}<div class="ft-t">Work on it from Claude</div><div class="ft-p">Connect your own Claude chat. It can write a film, look at it, and change it with you.</div></div>
        <div>${ART.watch}<div class="ft-t">Watch what changed</div><div class="ft-p">Each change plays back on the shot it was made to, with its own Undo.</div></div>
        <div>${ART.look}<div class="ft-t">One look over the whole film</div><div class="ft-p">Six finishes, from black and white to old print. Clips from different places are matched to each other.</div></div>
      </div>
      <div style="margin-top:18px;display:flex;gap:10px 22px;flex-wrap:wrap;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.55)"><span style="color:rgba(236,236,241,0.8)">Not built yet</span><span>Publishing to YouTube (planned)</span></div>
    </div>
  </div>

  <div id="promises" class="ln-sec">
    <div class="ln-w">
      <div class="ln-k">What it promises</div>
      <h2 class="ln-h2">Ten things it won’t do.</h2>
      <p class="ln-p">Each of these is checked by an automatic test. If a change to Aldershot breaks one, the change doesn’t ship.</p>
      <div class="ln-rules" style="margin-top:40px">
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">It won’t leave old edits behind.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">Change a rule and the cut is rebuilt from scratch.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">AI doesn’t decide where cuts land.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">The AI suggests. Ordinary code works out the timing, and every edit is checked before you see it.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">No scores or percentages.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">You get Strong, Worth a look or Long shot, with the reason.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">It tells you when nothing backs a claim.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">It never swaps in a source that is only close.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">Your footage is processed once.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">Editing after that is free.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">Deleting can be undone for 30 days.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">Rules switch off. They don’t disappear.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">It won’t hide a partial failure.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">If part of a job fails, it tells you which part.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">No fake footage.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">A generated picture is never photorealistic and is always labelled.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">It won’t download what it shouldn’t.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">Clips from other platforms are linked and credited.</div></div>
        <div><div style="font-size:17px;font-weight:600;letter-spacing:-0.01em">It writes in your voice.</div><div style="margin-top:6px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.66)">Where you have said something yourself, your wording is used.</div></div>
      </div>
    </div>
  </div>

  <div id="pricing" class="ln-sec">
    <div class="ln-w ln-2" style="align-items:start">
      <div>
        <div class="ln-k">Pricing</div>
        <h2 class="ln-h2">Free with your own Claude key.</h2>
        <p class="ln-p">You pay Anthropic for the thinking, at their price, and nothing to us. Reading footage and exporting run on our machines, and a free account includes some of both each month. Changing a cut never costs anything.</p>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="ln-card" style="padding:26px 26px 28px;background:#16161D;box-shadow:inset 0 0 0 1px rgba(111,140,255,0.45)">
          <div style="display:flex;gap:10px;align-items:baseline"><span style="font-size:18px;font-weight:600">Free</span><span style="font-size:14px;color:#B9C6FF">on your own Claude key</span></div>
          <div style="margin-top:18px;display:flex;flex-direction:column;gap:10px;font-size:15px;line-height:1.45;color:rgba(236,236,241,0.8)">
            <div style="display:flex;gap:10px;align-items:baseline">${ART.tick}<span>Directing, scenes and the conversation run on your key</span></div>
            <div style="display:flex;gap:10px;align-items:baseline">${ART.tick}<span>${footageLine(PLANS_SOLD.free.footageHours)}</span></div>
            <div style="display:flex;gap:10px;align-items:baseline">${ART.tick}<span>About $${FREE_CAP_USD} of exporting each month, at 1080p</span></div>
          </div>
          <a href="#start" style="display:block;margin-top:22px;text-align:center;font-size:15px;font-weight:600;padding:13px 16px;border-radius:10px;background:#ECECF1;color:#0E0E11">Start a film</a>
        </div>
        <div class="ln-card" style="padding:22px 26px 24px">
          <div style="display:flex;gap:10px;align-items:baseline"><span style="font-size:18px;font-weight:600">Credits</span><span style="font-size:14px;color:rgba(236,236,241,0.55)">Planned, not on sale yet</span></div>
          <div style="margin-top:10px;font-size:15px;line-height:1.55;color:rgba(236,236,241,0.68)">You buy an amount once and each job draws it down, for more footage, more exporting and 4K. Nothing runs when it reaches zero.</div>
        </div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w ln-2" style="align-items:start">
      <div>
        <div class="ln-k">Fair questions</div>
        <h2 class="ln-h2">What people ask first.</h2>
      </div>
      <div>
        <details style="border-bottom:1px solid rgba(255,255,255,0.07);padding:16px 0">
          <summary style="display:flex;gap:12px;align-items:center;font-size:17px;font-weight:600;letter-spacing:-0.01em">${ART.chevron}Do I have to be on camera?</summary>
          <p style="margin:10px 0 0 24px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.68)">No. When you start a film you choose how it is told: with words on screen, with your voice over the pictures, or with you on camera. The sample at the top of this page is told with words on screen.</p>
        </details>
        <details style="border-bottom:1px solid rgba(255,255,255,0.07);padding:16px 0">
          <summary style="display:flex;gap:12px;align-items:center;font-size:17px;font-weight:600;letter-spacing:-0.01em">${ART.chevron}Do I need to know how to edit?</summary>
          <p style="margin:10px 0 0 24px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.68)">No. There is no timeline to learn. You say what you want and the film changes. When you want to adjust something yourself, click the shot. You can export to Resolve or Premiere at any point.</p>
        </details>
        <details style="border-bottom:1px solid rgba(255,255,255,0.07);padding:16px 0">
          <summary style="display:flex;gap:12px;align-items:center;font-size:17px;font-weight:600;letter-spacing:-0.01em">${ART.chevron}How long does it take?</summary>
          <p style="margin:10px 0 0 24px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.68)">You can watch a rough version of the whole film on the first day. Finishing it usually takes a week of short sessions, about twenty minutes each.</p>
        </details>
        <details style="border-bottom:1px solid rgba(255,255,255,0.07);padding:16px 0">
          <summary style="display:flex;gap:12px;align-items:center;font-size:17px;font-weight:600;letter-spacing:-0.01em">${ART.chevron}What if I don’t have the footage?</summary>
          <p style="margin:10px 0 0 24px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.68)">The film still plays. A sketch stands in for any shot that is missing, and Scout looks for real footage to replace it. Any shot can also stay as a drawing.</p>
        </details>
        <details style="border-bottom:1px solid rgba(255,255,255,0.07);padding:16px 0">
          <summary style="display:flex;gap:12px;align-items:center;font-size:17px;font-weight:600;letter-spacing:-0.01em">${ART.chevron}Whose footage can I use?</summary>
          <p style="margin:10px 0 0 24px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.68)">Your own, anything public domain or openly licensed, and other people’s clips by link and credit, the way commentary videos use them. Scout checks each one and tells you if something isn’t cleared.</p>
        </details>
        <details style="border-bottom:1px solid rgba(255,255,255,0.07);padding:16px 0">
          <summary style="display:flex;gap:12px;align-items:center;font-size:17px;font-weight:600;letter-spacing:-0.01em">${ART.chevron}What does reading footage mean?</summary>
          <p style="margin:10px 0 0 24px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.68)">Aldershot reads a recording once: what is said, who says it and what is on screen. That is the only step that is counted. Every edit after it is free.</p>
        </details>
        <details style="border-bottom:1px solid rgba(255,255,255,0.07);padding:16px 0">
          <summary style="display:flex;gap:12px;align-items:center;font-size:17px;font-weight:600;letter-spacing:-0.01em">${ART.chevron}Can I finish it somewhere else?</summary>
          <p style="margin:10px 0 0 24px;font-size:15px;line-height:1.65;color:rgba(236,236,241,0.68)">Yes. Export the timeline as a file Premiere and Resolve open. Each shot has a marker with its source, and captions and credits come with it.</p>
        </details>
      </div>
    </div>
  </div>

  <div style="position:relative;overflow:hidden;border-top:1px solid rgba(255,255,255,0.06);text-align:center">
    <div class="ph ph-panhandle" aria-hidden="true" style="position:absolute;inset:0;background-position:50% 78%"></div>
    <div aria-hidden="true" style="position:absolute;inset:0;background:linear-gradient(180deg,#0E0E11 0%,rgba(14,14,17,0.72) 24%,rgba(14,14,17,0.3) 62%,rgba(14,14,17,0.5) 100%)"></div>
    <div class="ln-w" style="position:relative;padding:clamp(84px,9vw,124px) clamp(20px,4vw,32px) clamp(130px,15vw,214px)">
      <div style="font-size:clamp(32px,4.8vw,58px);line-height:1.04;font-weight:700;letter-spacing:-0.04em;text-shadow:0 2px 30px rgba(0,0,0,0.5)">Say what your film is about.<br>Watch it come together.</div>
      <div style="margin-top:32px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><a href="#start" style="font-size:16px;font-weight:600;padding:14px 24px;border-radius:10px;background:#ECECF1;color:#0E0E11">Start a film</a><a href="/manual" style="font-size:16px;font-weight:600;padding:14px 22px;border-radius:10px;background:rgba(14,14,17,0.55);box-shadow:inset 0 0 0 1px rgba(236,236,241,0.28);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)">Read how it works</a></div>
    </div>
  </div>
  <div style="border-top:1px solid rgba(255,255,255,0.06)"><div class="ln-w" style="display:flex;gap:12px 24px;flex-wrap:wrap;align-items:baseline;padding:28px clamp(20px,4vw,32px) 44px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.55)"><span style="font-weight:600;color:rgba(236,236,241,0.8)">aldershot</span><a href="/signin">Sign in</a><span style="flex:1 1 420px;text-align:right">Film footage from The Plow That Broke the Plains, 1936, U.S. Resettlement Administration, National Archives. Photographs by Arthur Rothstein and Dorothea Lange, 1936 to 1938, Farm Security Administration collection, Library of Congress.</span></div></div>
</div>
${landingScript()}
</body></html>`);
}
