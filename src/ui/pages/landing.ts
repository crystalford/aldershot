/**
 * The signed-out site (decision 168): what Aldershot is, whole. The owner, 29
 * Dec 2026: "it comes off as almost just like a feature page instead of like
 * the home page … of the entire system", and each new version had wiped "the
 * ones you deleted before". And of the first try at that: "this is public page,
 * not sure if like listing everything it can do necessarily makes sense", the
 * list of what it won't do "mostly confuses me", "the claim thing is way too
 * overly advertised", and "maybe cards instead of floating text like the parts
 * where you did do cards and show how it works is awesome". So:
 *
 * IT SHOWS THE THING WORKING, IN CARDS. What can be asked for first, then how a
 * film gets made, then what comes out. Everything else it does is the manual's
 * to say, by one link. How it checks itself is the app's business and isn't
 * sold here. Each card has a colour of its own, in what it shows and never as a
 * block of it, and they are the app's own (src/ui/tokens.ts): the owner asked
 * whether they were, 29 Dec 2026, and they weren't yet.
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
 * NOTHING IS SHOWN THAT DOESN'T WORK AS SHOWN. Every sentence at the top is
 * read by the box under a film as the edit beside it, and the changes further
 * down are in the words the app says them in; test/landing.test.ts does both.
 * Publishing to YouTube is named as not built.
 */

import { ACCENT } from "../tokens.ts";
import { esc, noDevNotes } from "../shell.ts";
import { iconPause, iconPlay } from "../icons.ts";
import { FONT_CSS } from "../fontfaces.ts";
import { PLANS as PLANS_SOLD } from "../../plans.ts";
import { ART } from "../../landing-art.ts";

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


export const HERO_HEAD = "From an idea to a finished film.";
export const HERO_SAYS = "Say what it’s about. Aldershot writes the script with you, finds real footage and cuts it together. You tell it what to change in plain words.";

/** The film at the top, and where each shot of it starts. It is made in Aldershot, from a script (scripts/landing-film.md). */
export const SAMPLE_SAYS = "The Dust Bowl, a short film cut in Aldershot from a 1936 film and a photograph, both in the public domain.";
export const SHOTS: ReadonlyArray<[at: number, secs: number]> = [
  [0, 3], [3, 2], [5, 2], [7, 2], [9, 1.5], [10.5, 2], [12.5, 1.8], [14.3, 3], [17.3, 2.5], [19.8, 2], [21.8, 2], [23.8, 3], [26.8, 2], [28.8, 2], [30.8, 2.7], [33.5, 4],
];
export const FILM_S = 37.5;

/**
 * SAID, AND WHAT IT DOES. Each sentence is one that works as it is written, in
 * the box under a film (src/film-edit.ts): test/landing.test.ts reads every
 * one of them the way the box does. Each clip is a stretch of a film made in
 * Aldershot, rendered by it, with nothing done to it since.
 */
export const SAID: Array<{ say: string; clip: string; does: string; hue: string }> = [
  { say: "Freeze him there", clip: "freeze", does: "The picture stops where he had got to and the colour drains out of it, for as long as you’re talking.", hue: ACCENT.gold },
  { say: "Line their faces up", clip: "faces", does: "Every face lands in the same place on screen, whichever clip it came from.", hue: ACCENT.violet },
  { say: "Run back “exactly as you judge it”", clip: "back", does: "You hear those words of his again, straight away.", hue: ACCENT.cyan },
  { say: "Put them side by side", clip: "beside", does: "Clips that played one after another are on together.", hue: ACCENT.green },
  { say: "Put a ring round his face that says “Howard”", clip: "ring", does: "The ring finds his face and moves with it.", hue: "#6F8CFF" },
  { say: "Make her stutter", clip: "stutter", does: "The clip catches on its first moment before it goes on.", hue: ACCENT.violet },
];
export const SAID_FROM = "Cut in Aldershot, from public domain films made around 1950 (Prelinger Archives).";

/** What a free account gets, read from what enforces it (src/plans.ts). */
export const footageLine = (hours: number): string => `${hours} ${hours === 1 ? "hour" : "hours"} of footage read each month`;

/** ONE BOX, THREE DOORS (src/door.ts): what you start from, what the box is filled with, and what you get back. */
export const DOORS: Array<[string, string, string]> = [
  ["A subject", "A video essay about the Dust Bowl, and what caused it", "You get a script, and a film of it you can play today."],
  ["A script", "", "Sign in and paste your script. You get a film you can play today, with real footage wherever Scout can find it."],
  ["A long video", "Find the ten best short clips in this recording", "Sign in and add the video. You get your ten best short clips, ranked, captioned and cut vertical."],
];
const BOX_NOTE = "Free with your own Claude key. No card.";

/** Three changes, in the words the page a film is on says them (src/film-watch.ts, filmChanges); test/landing.test.ts makes the changes and compares. */
export const CHANGED = ["Jumps in on “exactly”", "Moves “She has been on the telephone since dinner.” to after “This is Howard.”", "Takes out “Then it is morning.”"] as const;

/** The box: a sentence, and then the sign-in it needs. What the last sign-in answered is said here, where the redirect lands. */
function startBox(d: LandingData): string {
  const back = Boolean(d.sentTo || d.devLink || d.error);
  return `<div id="say-step"${back ? " hidden" : ""}>
        <form id="say-form" action="/signin" method="get">
          <label for="say">What is your film about?</label>
          <input id="say" maxlength="600" autocomplete="off" placeholder="What is your film about?">
          <button type="submit" class="go">Start a film</button>
        </form>
        <div class="doors">
          <span>Start from</span>
          ${DOORS.map(([label], i) => `<button type="button" data-start="${i}" aria-pressed="false">${label}</button>`).join("")}
          <span id="say-note" aria-live="polite">${BOX_NOTE}</span>
        </div>
      </div>
      <div id="sign-step"${back ? "" : " hidden"}>
        <div id="sign-says">Sign in and your film starts there.</div>
        ${signInForm("hero-form", "Email me a link", true, d.google, BOTH_WAYS, "", "flex-start")}
      </div>
      ${notice(d)}`;
}

/**
 * The page's one script. One clip plays at a time, and the next follows it.
 * Nothing plays by itself for a person who asked for less motion, or while the
 * clips are off the screen.
 */
function landingScript(): string {
  const data = JSON.stringify({ said: SAID, doors: DOORS, note: BOX_NOTE }).replace(/</g, "\\u003c");
  return `<script type="module">
const D = ${data};
const $ = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const pressed = (list, on) => list.forEach((b) => b.setAttribute("aria-pressed", b === on ? "true" : "false"));

/* the film at the top: its strip follows its clock, and it rests when it is off the screen */
const film0 = $("#film"), shots = all("#shots button"), filmBtn = $("#film-play");
let near0 = true, held = false;
const settle0 = () => { if (!held && near0 && !calm.matches && !document.hidden) { const p = film0.play(); if (p) p.catch(() => {}); } else if (!held || !near0 || document.hidden) film0.pause(); };
const follow = () => { let i = 0; shots.forEach((b, n) => { if (film0.currentTime >= Number(b.dataset.at) - 0.01) i = n; }); shots.forEach((b, n) => b.classList.toggle("on", n === i)); if (!film0.paused) requestAnimationFrame(follow); };
film0.addEventListener("play", () => { filmBtn.setAttribute("aria-pressed", "true"); filmBtn.setAttribute("aria-label", "Pause the film"); follow(); });
film0.addEventListener("pause", () => { filmBtn.setAttribute("aria-pressed", "false"); filmBtn.setAttribute("aria-label", "Play the film"); });
film0.addEventListener("seeked", follow);
filmBtn.addEventListener("click", () => { held = true; if (film0.paused) film0.play().catch(() => {}); else film0.pause(); });
shots.forEach((b) => b.addEventListener("click", () => { film0.currentTime = Number(b.dataset.at) + 0.02; }));
film0.muted = true;
calm.addEventListener("change", settle0);
document.addEventListener("visibilitychange", settle0);
if ("IntersectionObserver" in window) new IntersectionObserver((e) => { near0 = e[0].isIntersecting; settle0(); }, { threshold: 0.15 }).observe(film0);
settle0();

/* the sentences, and the clip of each */
const clip = $("#clip"), says = all("[data-said]"), playBtn = $("#clip-play"), frame = $("#clip-frame");
let at = 0, stopped = false, seen = true, asked = false;
const still = (i) => "/assets/said/" + D.said[i].clip + ".jpg", film = (i) => "/sample/said/" + D.said[i].clip + ".mp4";
const may = () => asked || (seen && !stopped && !calm.matches && !document.hidden);
const play = () => { const p = clip.play(); if (p) p.catch(() => {}); };
const settle = () => { if (may()) play(); else clip.pause(); };
const show = (i, byHand) => {
  at = i; asked = Boolean(byHand); if (byHand) stopped = false;
  pressed(says, says[i]);
  says.forEach((b) => b.style.setProperty("--p", 0));
  $("#clip-does").textContent = D.said[i].does;
  frame.style.backgroundImage = "url(" + still(i) + ")";
  clip.poster = still(i); clip.src = film(i); clip.setAttribute("aria-label", D.said[i].say + ". " + D.said[i].does);
  settle();
  new Image().src = still((i + 1) % D.said.length);
};
says.forEach((b, i) => b.addEventListener("click", () => show(i, true)));
clip.addEventListener("timeupdate", () => says[at].style.setProperty("--p", clip.duration ? clip.currentTime / clip.duration : 0));
clip.addEventListener("ended", () => { if (calm.matches) { asked = false; return; } show((at + 1) % D.said.length); });
clip.addEventListener("play", () => { playBtn.setAttribute("aria-pressed", "true"); playBtn.setAttribute("aria-label", "Pause"); });
clip.addEventListener("pause", () => { playBtn.setAttribute("aria-pressed", "false"); playBtn.setAttribute("aria-label", "Play"); });
playBtn.addEventListener("click", () => { if (clip.paused) { stopped = false; asked = true; play(); } else { stopped = true; asked = false; clip.pause(); } });
clip.muted = true;
calm.addEventListener("change", settle);
document.addEventListener("visibilitychange", settle);
if ("IntersectionObserver" in window) new IntersectionObserver((e) => { seen = e[0].isIntersecting; if (!seen) asked = false; settle(); }, { threshold: 0.15 }).observe(clip);
settle();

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

/* the changes, played on a strip of shots: each lands, says what it was, and can be undone */
const row = $("#strip"), tiles = [...row.children], steps = all(".ch"), secs = tiles.map((t) => Number(t.dataset.s));
const lay = (order, hot) => {
  const whole = secs.reduce((n, s) => n + s, 0);
  let x = 0;
  tiles.forEach((t, i) => { t.classList.toggle("gone", !order.includes(i)); t.classList.toggle("hot", i === hot); });
  for (const i of order) { tiles[i].style.left = (x / whole) * 100 + "%"; x += secs[i]; }
};
const all6 = tiles.map((_, i) => i), moved = [0, 1, 4, 2, 3, 5], out = [0, 1, 4, 2, 3];
const looks = [[all6, -1, 0], [all6, 2, 1], [moved, 4, 2], [out, -1, 3], [out, -1, 3]];
let k = 0;
const step = (n) => { const [order, hot, on] = looks[n]; lay(order, hot); row.classList.toggle("near", n >= 1); steps.forEach((s, i) => s.classList.toggle("on", i < on)); };
step(calm.matches ? 3 : 0);
let near = false;
if ("IntersectionObserver" in window) new IntersectionObserver((e) => { near = e[0].isIntersecting; }, { threshold: 0.4 }).observe(row);
/* the shorts: each plays while it is on the screen */
const ups = all("[data-up]");
if (!calm.matches && "IntersectionObserver" in window) { const w = new IntersectionObserver((es) => es.forEach((e) => { e.target.muted = true; if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: 0.3 }); ups.forEach((v) => w.observe(v)); }
setInterval(() => { if (near && !calm.matches && !document.hidden) step((k = (k + 1) % looks.length)); }, 1900);
</script>`;
}

const PAGE_CSS = `
html,body{margin:0;padding:0;background:#101013;scroll-behavior:smooth}
*{box-sizing:border-box}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;border:none;cursor:pointer}
h1,h2,h3,p{margin:0}
[hidden]{display:none!important}
a:focus-visible,button:focus-visible,summary:focus-visible,input:focus-visible{outline:2px solid #ECECF1;outline-offset:3px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
.ln-w{max-width:1240px;margin:0 auto;padding:0 24px}
.ln-top{position:sticky;top:0;z-index:30;background:rgba(16,16,19,0.88);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.ln-bar{display:flex;align-items:center;gap:28px;height:64px;font-size:15px}
.nav-anchor{display:flex;gap:24px;color:rgba(236,236,241,0.66)}
.nav-anchor a:hover,.ln-foot a:hover{color:#ECECF1}
.go{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:10px;background:#ECECF1;color:#101013;font-size:16px;font-weight:600;white-space:nowrap}
.go:hover{background:#FFFFFF}
h1{font-size:clamp(40px,5.6vw,72px);line-height:1.02;letter-spacing:-0.035em;font-weight:650;text-wrap:balance}
h2{font-size:clamp(29px,3.3vw,42px);line-height:1.1;letter-spacing:-0.028em;font-weight:650;text-wrap:balance}
h3{font-size:19px;line-height:1.3;letter-spacing:-0.01em;font-weight:600}
.ln-p{margin-top:14px;max-width:56ch;font-size:18px;line-height:1.55;color:rgba(236,236,241,0.74);text-wrap:pretty}
.ln-s{font-size:16px;line-height:1.5;color:rgba(236,236,241,0.68);text-wrap:pretty}
.ln-sec{padding-top:128px}
.ln-2{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:64px;align-items:center}
.hero{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:56px;align-items:center;padding-top:44px}
.hero h1{font-size:clamp(40px,4.7vw,62px)}
.lead{max-width:760px}
.fr16{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#000 center/cover no-repeat}
.fr16 video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.pp{position:absolute;right:12px;top:12px;width:40px;height:40px;border-radius:50%;background:rgba(12,12,15,0.6);display:grid;place-items:center;opacity:0;transition:opacity .2s}
.fr16:hover .pp,.pp:focus-visible,.pp[aria-pressed="false"]{opacity:1}
.pp span{display:flex}
#shots{--th:42px;--tw:calc(var(--th)*16/9);position:relative;display:flex;gap:3px;height:var(--th);margin-top:10px}
#shots button{min-width:3px;padding:0;border-radius:4px;opacity:.55;background-image:url(/assets/dust-bowl/shots.jpg);background-repeat:no-repeat;background-size:auto 100%;background-color:#0B0B0D;transition:opacity .2s}
#shots button:hover,#shots button.on{opacity:1}
#shots button.on{box-shadow:0 0 0 2px #ECECF1}
.sh{background:#0B0B0D url(/assets/dust-bowl/shots.jpg) no-repeat;background-size:1600% 100%}
.box{border-radius:16px;background:#17171B;overflow:hidden}
.ln-row{display:grid;grid-template-columns:132px minmax(0,1fr);gap:0 18px;align-items:center;padding:12px 16px}
.ln-row .sh{aspect-ratio:16/9;border-radius:8px}
.ln-row p{font-size:18px;line-height:1.35;font-weight:500}
.board{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:20px 14px;padding:20px 20px 4px}
.board .sc{position:relative;aspect-ratio:16/9;border-radius:10px;overflow:hidden}
.board .dr{background:radial-gradient(120% 100% at 50% 32%,#191732 0%,#0D0C18 58%,#09090F 100%)}
.board b{display:block;margin-top:9px;font-size:15px;line-height:1.35;font-weight:500}
.sk{fill:none;stroke:#B7AEE6;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.wipe{position:relative;flex:1;min-height:270px;margin:8px 8px 0;border-radius:14px;overflow:hidden;background:radial-gradient(120% 100% at 50% 32%,#191732 0%,#0D0C18 58%,#09090F 100%)}
.wipe>div{position:absolute;inset:0;background:url(/assets/dust-bowl/fence.jpg) center/cover;clip-path:inset(0 0 0 50%);animation:lnWipe 9s cubic-bezier(.65,0,.35,1) infinite}
.wipe>i{position:absolute;top:0;bottom:0;left:50%;width:2px;margin-left:-1px;background:#FFFFFF;animation:lnBar 9s cubic-bezier(.65,0,.35,1) infinite}
@keyframes lnWipe{0%,14%{clip-path:inset(0 0 0 100%)}44%,72%{clip-path:inset(0 0 0 0)}100%{clip-path:inset(0 0 0 100%)}}
@keyframes lnBar{0%,14%{left:100%}44%,72%{left:0%}100%{left:100%}}
.plan{display:grid;align-content:center;padding:20px 22px;font-size:16px;line-height:1.45}
.plan p{margin-bottom:14px;color:rgba(236,236,241,0.68)}
.plan div{display:flex;justify-content:space-between;gap:16px;padding:9px 0}
.plan div span:last-child{color:var(--h);white-space:nowrap}
.stage{display:grid;grid-template-columns:minmax(0,1fr) 344px;gap:16px;margin-top:26px}
.stage>*{min-width:0}
[aria-pressed="true"] .i-off,[aria-pressed="false"] .i-on{display:none}
#clip-does{margin-top:14px;min-height:27px;font-size:17px;line-height:1.55}
.said{display:flex;flex-direction:column;gap:6px;align-self:start;aspect-ratio:auto;height:100%}
.said button{position:relative;flex:1;min-height:50px;padding:9px 16px 9px 37px;border-radius:12px;overflow:hidden;background:#17171B;color:rgba(236,236,241,0.72);font-size:16px;line-height:1.3;text-align:left;transition:background .2s,color .2s}
.said button:hover{color:#ECECF1;background:#1C1C21}
.said button::before{content:"";position:absolute;left:16px;top:50%;width:9px;height:9px;margin-top:-4.5px;border-radius:50%;background:var(--h)}
.said button[aria-pressed="true"]{background:color-mix(in srgb,var(--h) 20%,#17171B);color:#FFFFFF}
.said button::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:var(--h);transform:scaleX(var(--p,0));transform-origin:0 0}
.said button:not([aria-pressed="true"])::after{display:none}
.from-says{margin-top:30px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.55)}
.from-says a,.ln-s a{text-decoration:underline;text-underline-offset:3px}
#start{margin-top:26px;scroll-margin-top:90px}
#say-form{position:relative;display:flex;gap:8px;align-items:center;padding:8px;border-radius:14px;background:#1A1A20;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.16)}
#say-form:focus-within{box-shadow:inset 0 0 0 1.5px #6F8CFF}
#say-form label{position:absolute;left:-9999px}
#say{flex:1;min-width:0;height:48px;padding:0 12px;border:none;outline:none;background:transparent;color:#ECECF1;font:inherit;font-size:18px}
.doors{display:flex;gap:8px 10px;align-items:center;flex-wrap:wrap;margin-top:14px;font-size:15px;color:rgba(236,236,241,0.6)}
.doors button{min-height:36px;padding:0 14px;border-radius:99px;background:#1C1C21;color:rgba(236,236,241,0.86);font-size:15px}
.doors button:hover{background:#232329}
.doors button[aria-pressed="true"]{background:rgba(111,140,255,0.2);color:#FFFFFF}
#say-note{flex-basis:100%;line-height:1.5}
#sign-says{margin-bottom:14px;font-size:17px;line-height:1.5}
.chs{display:flex;flex-direction:column}
.ch{display:flex;gap:16px;align-items:center;min-height:52px;padding:8px 0;font-size:17px;line-height:1.4;opacity:.22;transition:opacity .35s}
.ch.on{opacity:1}
.ch span{flex:1}
.ch b{flex:none;padding:7px 13px;border-radius:8px;background:color-mix(in srgb,var(--h) 22%,#17171B);font-size:14px;font-weight:600}
#strip{position:relative;height:70px;margin-bottom:14px}
#strip i{position:absolute;top:0;height:100%;border-radius:8px;overflow:hidden;background:#000;transition:left .7s cubic-bezier(.3,.9,.25,1),opacity .4s}
#strip i::before{content:"";position:absolute;inset:0;background:var(--pic) center/cover;transform-origin:22% 38%;transition:transform .5s cubic-bezier(.3,.9,.25,1)}
#strip.near i:nth-child(3)::before{transform:scale(1.7)}
#strip i.hot{box-shadow:0 0 0 3px var(--h)}
#strip i.gone{opacity:0}
.cards{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:16px;margin-top:36px}
.card{grid-column:span 6;display:flex;flex-direction:column;border-radius:20px;background:#17171B;overflow:hidden}
.c3{grid-column:span 3}.c4{grid-column:span 4}.c5{grid-column:span 5}.c7{grid-column:span 7}.c12{grid-column:span 12}
.card>.tx{padding:22px 24px 26px}
.card h3{font-size:21px;margin-bottom:6px;text-wrap:balance}
.show{position:relative;flex:1;min-height:216px;margin:8px 8px 0;border-radius:14px;overflow:hidden;background:radial-gradient(110% 120% at 50% 0%,color-mix(in srgb,var(--h) 34%,#121217) 0%,color-mix(in srgb,var(--h) 9%,#111116) 78%)}
.way{padding:18px;font-size:15px;line-height:1.45}
.way em{display:block;margin:2px 0 13px;font-style:normal;font-size:14px;color:var(--h)}
.dot{display:inline-flex;align-items:center;gap:7px;font-size:14px;line-height:1.4;color:rgba(236,236,241,0.66)}
.dot::before{content:"";flex:none;width:7px;height:7px;border-radius:50%;background:var(--h)}
.way .typed{padding:12px 14px;border-radius:10px;background:rgba(255,255,255,0.09)}
.way .typed::after{content:"";display:inline-block;width:2px;height:16px;margin-left:3px;vertical-align:-3px;background:var(--h)}
.way.pile div{position:absolute;max-width:80%;padding:9px 12px;border-radius:9px;background:#26262D;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--h) 35%,transparent);font-size:14px;box-shadow:0 8px 22px rgba(0,0,0,0.45)}
.way.long{display:flex;align-items:center;gap:2px}
.way.long i{flex:1;border-radius:2px;background:#3A3A45}
.way.long i.k{background:var(--h)}
.cap{margin-top:12px;font-size:15px;line-height:1.5;color:rgba(236,236,241,0.6)}
.c3>.tx{min-height:158px}.c5>.tx,.c7>.tx{min-height:134px}
.outs{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(0,1fr);gap:16px;align-items:center;padding:28px}
.outs .fr16{border-radius:12px}
.ups{display:flex;gap:12px}
.ups video{flex:1;min-width:0;width:0;aspect-ratio:9/16;border-radius:12px;background:#000;object-fit:cover}
.tl{position:absolute;inset:0;display:grid;align-content:center;gap:7px;padding:18px}
.tl div{display:flex;gap:4px;height:26px}
.tl i{border-radius:5px;background:color-mix(in srgb,var(--h) 62%,#101014)}
.tl .b i{--h:${ACCENT.gold}}.tl .c i{--h:${ACCENT.cyan}}
.yt{font-size:14.5px;line-height:1.7;color:rgba(236,236,241,0.78);font-variant-numeric:tabular-nums}
.yt b{display:inline-block;width:44px;font-weight:600;color:var(--h)}
.chat{display:flex;flex-direction:column;gap:9px;justify-content:center}
.chat p{max-width:86%;padding:10px 13px;border-radius:13px;background:#26262D;font-size:14.5px;line-height:1.4}
.chat p:nth-child(odd){align-self:flex-end;background:color-mix(in srgb,var(--h) 30%,#15151A)}
.caps{display:grid;place-content:center;text-align:center;font-size:19px;line-height:1.35;font-weight:600}
.caps mark{background:none;color:var(--h)}
.price{padding:28px 28px 30px;gap:0}
.price h3{font-size:25px}
.price ul{list-style:none;margin:20px 0 26px;padding:0;display:grid;gap:11px;font-size:17px;line-height:1.45}
.price li{display:flex;gap:11px}
.price li::before{content:"";flex:none;width:8px;height:8px;margin-top:8px;border-radius:50%;background:var(--h)}
.price .go{align-self:flex-start;margin-top:auto}
.soon{align-self:flex-start;margin-top:auto;padding:12px 16px;border-radius:10px;background:color-mix(in srgb,var(--h) 26%,#17171B);font-size:15px;font-weight:600}
.qs{padding:8px 24px;border-radius:20px;background:#17171B}
.qs details+details{border-top:1px solid rgba(255,255,255,0.08)}
.qs summary{display:flex;justify-content:space-between;gap:16px;align-items:center;padding:18px 0;font-size:18px;font-weight:600;letter-spacing:-0.01em;list-style:none;cursor:pointer}
.qs summary::-webkit-details-marker{display:none}
.qs summary::after{content:"";flex:none;width:9px;height:9px;border-right:2px solid rgba(236,236,241,0.6);border-bottom:2px solid rgba(236,236,241,0.6);transform:translateY(-2px) rotate(45deg)}
.qs details[open] summary::after{transform:translateY(2px) rotate(225deg)}
.qs details p{padding:0 32px 20px 0;max-width:66ch;font-size:17px;line-height:1.6;color:rgba(236,236,241,0.74)}
.end{margin-top:140px;min-height:560px;display:grid;place-content:center;justify-items:center;text-align:center;padding:60px 24px;background:linear-gradient(180deg,#101013 0%,rgba(16,16,19,0.35) 45%,rgba(16,16,19,0.55) 100%),url(/assets/dust-bowl/road.jpg) center/cover}
.end h2{font-size:clamp(34px,5vw,60px);line-height:1.05}
.end .go{margin-top:28px}
.ln-foot{display:flex;gap:10px 24px;flex-wrap:wrap;align-items:baseline;padding-top:28px;padding-bottom:44px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.6)}
@media (max-width:1020px){
.stage{grid-template-columns:minmax(0,1fr)}
.said{flex-flow:row wrap;height:auto}
.said button{flex:0 1 auto;min-height:44px}
.c3,.c4{grid-column:span 6}.c5,.c7{grid-column:span 12}
.outs{grid-template-columns:minmax(0,1fr)}
.ups{max-width:560px}
.ln-2,.hero{grid-template-columns:minmax(0,1fr);gap:36px}
}
@media (max-width:760px){.nav-anchor{display:none}.ln-sec{padding-top:88px}.hero{padding-top:28px}.end{margin-top:96px;min-height:460px}}
@media (max-width:560px){
.ln-w{padding-left:18px;padding-right:18px}
.ln-bar{gap:14px}
.said{gap:8px}
.said button{padding:9px 13px 9px 32px;font-size:15px}
.said button::before{left:13px}
#clip-frame{margin:0 -18px;border-radius:0}
#clip-does{min-height:81px}
.go{padding:0 16px}
#say{padding:0 8px;font-size:16px}
.cards{gap:12px}.card,.c3,.c4{grid-column:span 12}
.c3>.tx,.c5>.tx,.c7>.tx{min-height:0}
.board{grid-template-columns:repeat(2,minmax(0,1fr))}
.outs{padding:12px;gap:14px}.ups{gap:8px}
.price{padding:24px 20px 26px}.qs{padding:4px 18px}
.ln-row{grid-template-columns:104px minmax(0,1fr);gap:0 14px;padding:10px 12px}
#say-note{margin-left:0;flex-basis:100%}
}
`;

const PLAY = `<span class="i-off">${iconPlay(18)}</span><span class="i-on">${iconPause(18)}</span>`;
/** The shots the changes are played on: a still of each, and how many seconds it is on. */
const STRIP: Array<[string, number]> = [["faces", 3], ["ring", 2.6], ["closer", 3], ["freeze", 2.4], ["stutter", 2.6], ["morning", 2.4]];

/** A shot of the film at the top, by its number from 0: the stills are side by side in one picture. */
const still = (n: number): string => `background-position:${((n / (SHOTS.length - 1)) * 100).toFixed(2)}% 0`;
/** A script as it is written: the shot each line is on, the line, and what is seen under it. */
const LINES: Array<[shot: number, line: string, sees: string, hue: string]> = [
  [0, "The grass held the soil.", "Old film, 1936", ACCENT.cyan], [3, "Then came the plow.", "Old film, 1936", ACCENT.cyan],
  [5, "Wheat paid, so more grass was plowed under.", "Old film, 1936", ACCENT.cyan], [11, "Then the rain stopped.", "Photograph, 1936", ACCENT.gold],
];
/** A film the day it is started. A number is a shot of the film at the top; a name, a drawing that stands in. */
const BOARD: Array<[name: string, kind: string, pic: number | "wheat" | "states" | "fence"]> = [
  ["The grass", "Footage", 0], ["The plow", "Footage", 3], ["The price of wheat", "Drawn from the figures", "wheat"], ["Harvest at night", "Footage", 7], ["The rain stops", "Footage", 8], ["Five states", "A map", "states"],
  ["Black blizzards", "Footage", 9], ["The road", "Photograph", 11], ["The fence line", "Still looking", "fence"], ["Leaving", "Footage", 14],
];
const kindHue = (kind: string): string => (kind === "Footage" ? ACCENT.cyan : kind === "Photograph" ? ACCENT.gold : ACCENT.violet);
/** Shorts made in Aldershot by the page that makes them (src/film-shorts.ts, decision 175): what each is, for somebody who can't see it. */
export const UPRIGHT: Array<[clip: string, says: string]> = [
  ["up-one", "A boy asks a question and a man in a suit answers it"], ["up-two", "A girl and a boy at a fairground, with the words underneath"], ["up-three", "A boy hears what his friend thinks, with the words underneath"],
];
/** One thing asked for, and the plan it becomes. */
const PLAN = { ask: "Make act two slower, and use real photographs wherever they exist", steps: [["Look for 4 photographs in public archives", "Free"], ["Hold each picture longer in act two", "Free"], ["Keep a drawing on the 2 that have none", "Free"]] as Array<[string, string]> };
export function renderLanding(d: LandingData): string {
  const long = STRIP.reduce((n, [, s]) => n + s, 0);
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
<div id="top" style="background:#101013;color:#ECECF1;font-family:'Instrument Sans',sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip">

  <div class="ln-top">
    <div class="ln-w ln-bar">
      <a href="#top" aria-label="Aldershot" style="display:inline-flex;align-items:baseline;gap:4px;font-weight:600;font-size:17px;letter-spacing:-0.01em">aldershot<span aria-hidden="true" style="display:inline-flex;align-items:flex-end;gap:2.5px;transform:translateY(-1px)"><span style="width:5.5px;height:11px;background:#ECECF1;border-radius:2px"></span><span style="width:5.5px;height:11px;background:#ECECF1;opacity:.5;border-radius:2px"></span><span style="width:5.5px;height:11px;background:#ECECF1;opacity:.22;border-radius:2px"></span></span></a>
      <nav class="nav-anchor"><a href="#how">How it works</a><a href="#pricing">Pricing</a><a href="/manual">Help</a></nav>
      <div style="flex:1"></div>
      <a href="/signin" style="color:rgba(236,236,241,0.8);white-space:nowrap">Sign in</a>
      <a href="#start" class="go" style="min-height:40px;padding:0 15px;font-size:15px">Start a film</a>
    </div>
  </div>

  <div class="ln-w hero">
    <div>
      <h1>${HERO_HEAD}</h1>
      <p class="ln-p">${HERO_SAYS}</p>
      <div id="start">
        ${startBox(d)}
      </div>
    </div>
    <div>
      <div class="fr16" style="background-image:url(/assets/dust-bowl/poster.jpg)">
        <video id="film" muted loop playsinline preload="metadata" poster="/assets/dust-bowl/poster.jpg" src="/sample/dust-bowl/film.mp4" aria-label="A short film about the Dust Bowl, with a few words on screen"></video>
        <button type="button" id="film-play" class="pp" aria-pressed="false" aria-label="Play the film">${PLAY}</button>
      </div>
      <div id="shots">${SHOTS.map(([at, secs], i) => `<button type="button" data-at="${at}" tabindex="-1" aria-label="Shot ${i + 1}" style="flex:${secs};background-position:calc(50% - ${i - (SHOTS.length - 1) / 2} * var(--tw)) 0"></button>`).join("")}</div>
      <p class="cap">${SAMPLE_SAYS}</p>
    </div>
  </div>

  <div id="cutting" class="ln-sec">
    <div class="ln-w">
      <div class="lead"><h2>Say how you want it cut.</h2>
      <p class="ln-p">Type it the way you’d say it to an editor. These all work. Press one.</p></div>
    <div class="stage">
      <div>
        <div id="clip-frame" class="fr16" style="background-image:url(/assets/said/${SAID[0].clip}.jpg)">
          <video id="clip" muted playsinline preload="metadata" poster="/assets/said/${SAID[0].clip}.jpg" src="/sample/said/${SAID[0].clip}.mp4" aria-label="${esc(`${SAID[0].say}. ${SAID[0].does}`)}"></video>
          <button type="button" id="clip-play" class="pp" aria-pressed="false" aria-label="Play">${PLAY}</button>
        </div>
        <p id="clip-does">${SAID[0].does}</p>
      </div>
      <div class="said" role="group" aria-label="Things to say">
        ${SAID.map((s, i) => `<button type="button" data-said="${i}" aria-pressed="${i === 0}" style="--h:${s.hue}">${s.say}</button>`).join("\n        ")}
      </div>
    </div>
      <p class="from-says">${SAID_FROM} There’s a lot more you can say, and <a href="/manual">it’s all in the manual</a>.</p>
      <div class="cards">
        <div class="card" style="--h:${ACCENT.violet}">
          <div class="show" style="padding:20px 20px 12px"><div id="strip" aria-hidden="true">${STRIP.map(([pic, s]) => `<i data-s="${s}" style="--pic:url(/assets/said/${pic}-s.jpg);width:calc(${((s / long) * 100).toFixed(2)}% - 4px)"></i>`).join("")}</div>
          <div class="chs">${CHANGED.map((t) => `<div class="ch"><span>${t}</span><b>Undo</b></div>`).join("")}</div></div>
          <div class="tx"><h3>Every change is shown to you</h3><p class="ln-s">It plays on the shot it was made to. Keep the ones you like and undo the rest.</p></div>
        </div>
        <div class="card" style="--h:${ACCENT.cyan}">
          <div class="show plan"><p>“${PLAN.ask}”</p>${PLAN.steps.map(([t, n]) => `<div><span>${t}</span><span>${n}</span></div>`).join("")}</div>
          <div class="tx"><h3>Ask for something big and you see the plan first</h3><p class="ln-s">What it will do and what that costs. Say go, and it works through it while you do something else.</p></div>
        </div>
      </div>
    </div>
  </div>

  <div id="how" class="ln-sec">
    <div class="ln-w">
      <h2>Start with whatever you have.</h2>
      <div class="cards">
        <div class="card c3" style="--h:${ACCENT.gold}">
          <div class="show way"><div class="typed">The Dust Bowl</div><p style="margin-top:18px">The grass held the soil.</p><p style="margin-top:9px;opacity:.72">Then came the plow.</p><p style="margin-top:9px;opacity:.42">Wheat paid.</p></div>
          <div class="tx"><h3>An idea</h3><p class="ln-s">Say what it’s about. It looks into it and writes the script with you.</p></div>
        </div>
        <div class="card c3" style="--h:${ACCENT.cyan}">
          <div class="show way">The grass held the soil.<em>a clip of a field, 1936</em>Then came the plow.<em>find something for this</em>Wheat paid.</div>
          <div class="tx"><h3>A script</h3><p class="ln-s">Each paragraph becomes a shot, as long as it takes to say.</p></div>
        </div>
        <div class="card c3" style="--h:${ACCENT.green}">
          <div class="show way pile"><div style="left:7%;top:10%">youtube.com, 12:04 to 12:19</div><div style="left:16%;top:32%">“I saw it coming across the field”</div><div style="left:7%;top:57%">Who took this photograph?</div><div style="left:34%;top:77%">farm prices, 1919</div></div>
          <div class="tx"><h3>Links and notes</h3><p class="ln-s">Throw them in a pile. Turn it into a script when you’re ready.</p></div>
        </div>
        <div class="card c3" style="--h:${ACCENT.violet}">
          <div class="show way long" aria-hidden="true">${Array.from({ length: 42 }, (_, i) => `<i${[8, 9, 10, 21, 22, 31, 32, 33, 34].includes(i) ? ' class="k"' : ""} style="height:${22 + Math.round(Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)) * 58)}%"></i>`).join("")}</div>
          <div class="tx"><h3>A long recording</h3><p class="ln-s">It finds the parts worth keeping and tells you why it picked each one.</p></div>
        </div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w">
      <h2>Then watch it come together.</h2>
      <div class="cards">
        <div class="card c7" style="--h:${ACCENT.cyan}">
          <div class="show" style="padding:8px 0">
            ${LINES.map(([n, line, sees, hue]) => `<div class="ln-row"><div class="sh" style="${still(n)}"></div><div><p>${line}</p><span class="dot" style="--h:${hue}">${sees}</span></div></div>`).join("\n            ")}
          </div>
          <div class="tx"><h3>A script with its pictures beside it</h3><p class="ln-s">Change a line and the film changes with it. Tell it in words on screen, in your own voice, or on camera.</p></div>
        </div>
        <div class="card c5">
          <div class="wipe" role="img" aria-label="A drawing of a fence line, and the photograph that takes its place">${ART.sketchBig}<div></div><i></i></div>
          <div class="tx"><h3>Real footage, found for you</h3><p class="ln-s">It looks through public archives, old films, NASA’s library, the news and your own recordings. A drawing holds the place until the real thing turns up.</p></div>
        </div>
        <div class="card c12">
          <div class="board">
            ${BOARD.map(([name, kind, pic]) => `<div><div class="sc${typeof pic === "number" ? " sh" : " dr"}"${typeof pic === "number" ? ` style="${still(pic)}"` : ""}>${typeof pic === "number" ? "" : ART[pic]}</div><b>${name}</b><span class="dot" style="--h:${kindHue(kind)}">${kind}</span></div>`).join("\n            ")}
          </div>
          <div class="tx"><h3>The whole film, playable the day you start</h3><p class="ln-s">Every scene is in place from the beginning, so you’re always watching a film and never a list of things to do.</p></div>
        </div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w">
      <h2>One film, and the shorts that come out of it.</h2>
      <div class="cards">
        <div class="card c12">
          <div class="outs">
            <div class="fr16" role="img" aria-label="A girl at a fairground, filling a wide screen" style="background-image:url(/assets/said/up-wide.jpg)"></div>
            <div class="ups">${UPRIGHT.map(([clip, says]) => `<video data-up muted loop playsinline preload="none" poster="/assets/said/${clip}.jpg" src="/sample/said/${clip}.mp4" aria-label="${says}"></video>`).join("")}</div>
          </div>
          <div class="tx" style="padding-top:0"><h3>Ready for YouTube, and for a phone</h3><p class="ln-s" style="max-width:74ch">Export the film at any length. Then it finds the best exchanges in it and makes the ones you pick vertical: whoever is talking stays in the frame, and the words go underneath.</p></div>
        </div>
        <div class="card c3" style="--h:${ACCENT.gold}">
          <div class="show caps"><span>The words, <mark>as they’re</mark><br>said</span></div>
          <div class="tx"><h3>Captions</h3><p class="ln-s">On the film, or as a file of their own.</p></div>
        </div>
        <div class="card c3" style="--h:${ACCENT.green}">
          <div class="show way yt"><div><b>0:00</b>The grass</div><div><b>0:48</b>The plow</div><div><b>2:10</b>Black blizzards</div><div><b>4:35</b>Leaving</div><p style="margin-top:10px;opacity:.6">Footage: a 1936 film, public domain</p></div>
          <div class="tx"><h3>The description</h3><p class="ln-s">Chapters and credits, written out to paste under the video.</p></div>
        </div>
        <div class="card c3" style="--h:${ACCENT.violet}">
          <div class="show" aria-hidden="true"><div class="tl"><div><i style="flex:3"></i><i style="flex:2"></i><i style="flex:4"></i><i style="flex:2"></i></div><div class="b"><i style="flex:2;visibility:hidden"></i><i style="flex:3"></i><i style="flex:3;visibility:hidden"></i><i style="flex:3"></i></div><div class="c"><i style="flex:1"></i></div></div></div>
          <div class="tx"><h3>Your own editor</h3><p class="ln-s">Take the timeline into Premiere or Resolve and carry on there.</p></div>
        </div>
        <div class="card c3" style="--h:${ACCENT.cyan}">
          <div class="show way chat"><p>Look at my film and tell me where it drags</p><p>Shot 12 is on for nine seconds with nothing said. Shall I cut it to four?</p><p>Yes</p></div>
          <div class="tx"><h3>From Claude</h3><p class="ln-s">Connect your own Claude chat and work on the film from there.</p></div>
        </div>
      </div>
    </div>
  </div>

  <div id="pricing" class="ln-sec">
    <div class="ln-w">
      <h2>Pricing.</h2>
      <div class="cards">
        <div class="card price" style="--h:${ACCENT.cyan}">
          <h3>Free, with your own Claude key</h3>
          <p class="ln-s">You pay Anthropic for what Claude does, at their price, and nothing to us.</p>
          <ul><li>${footageLine(PLANS_SOLD.free.footageHours)}</li><li>Exports at 1080p, with a monthly limit</li><li>Plain edits cost nothing at all</li></ul>
          <a href="#start" class="go">Start a film</a>
        </div>
        <div class="card price" style="--h:${ACCENT.gold}">
          <h3>Credits, with nothing to set up</h3>
          <p class="ln-s">For anybody who would rather pay and get on with it. No key and no monthly plan.</p>
          <ul><li>Claude, the footage and the exports, all included</li><li>You see the price before anything runs</li><li>It stops when they run out, so there is never a bill</li></ul>
          <span class="soon">Coming next. Not on sale yet.</span>
        </div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w ln-2" style="align-items:start">
      <h2>What people ask first.</h2>
      <div class="qs">
        <details><summary>Do I need to know how to edit?</summary><p>No. Say what you want in a sentence. If you do know how to edit, every shot has its own page with every setting on it.</p></details>
        <details><summary>Do I have to be on camera?</summary><p>No. Tell it with words on screen, with your voice over the pictures, or on camera if you like.</p></details>
        <details><summary>How long does it take?</summary><p>You can watch a rough version of the whole film the day you start it. Finishing one is usually a week of short sittings.</p></details>
        <details><summary>What if I don’t have any footage?</summary><p>It looks for some. Until there is something real, a drawing stands in, so the film always plays from beginning to end.</p></details>
        <details><summary>Whose footage can I use?</summary><p>Your own, anything in the public domain or openly licensed, and other people’s clips with credit, the way commentary videos use them.</p></details>
        <details><summary>Can it publish to YouTube?</summary><p>Not yet. You export the video and upload it yourself.</p></details>
      </div>
    </div>
  </div>

  <div class="end">
    <h2>What’s your film about?</h2>
    <a href="#start" class="go">Start a film</a>
  </div>
  <div class="ln-w ln-foot"><span style="font-weight:600;color:rgba(236,236,241,0.85)">aldershot</span><a href="/signin">Sign in</a><a href="/manual">Help</a><span style="flex:1 1 320px;text-align:right">Photographs by Dorothea Lange and Arthur Rothstein, 1936 to 1938, Library of Congress.</span></div>
</div>
${landingScript()}
</body></html>`);
}
