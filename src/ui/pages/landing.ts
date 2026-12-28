/**
 * The signed-out site (decision 144). It opens on what the app does: a
 * sentence, and the cut it makes, with clips of a film made here. The owner
 * chose it from two rough directions on 28 Dec 2026; the page before it was
 * ported from "design/canvas/Front page.dc.html" (decision 62).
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

import { esc, noDevNotes } from "../shell.ts";
import { iconPause, iconPlay } from "../icons.ts";
import { FONT_CSS } from "../fontfaces.ts";
import { PLANS as PLANS_SOLD } from "../../plans.ts";
import { FREE_CAP_USD } from "../../spend.ts";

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


export const HERO_HEAD = "Say how you want it cut.";
export const HERO_SAYS = "Write the script and paste the clips you want to use. Aldershot cuts them together, and you change the film by telling it what to do.";

/**
 * SAID, AND WHAT IT DOES. Each sentence is one that works as it is written, in
 * the box under a film (src/film-edit.ts): test/landing.test.ts reads every
 * one of them the way the box does. Each clip is a stretch of a film made in
 * Aldershot, rendered by it, with nothing done to it since.
 */
export const SAID: Array<{ say: string; clip: string; does: string }> = [
  { say: "Freeze him there", clip: "freeze", does: "The picture stops where he had got to and the colour drains out of it, for as long as you’re talking." },
  { say: "Line their faces up", clip: "faces", does: "Every face lands in the same place on screen, whichever clip it came from." },
  { say: "Run back “exactly as you judge it”", clip: "back", does: "You hear those words of his again, straight away." },
  { say: "Put them side by side", clip: "beside", does: "Clips that played one after another are on together." },
  { say: "Put a ring round his face that says “Howard”", clip: "ring", does: "The ring finds his face and moves with it." },
  { say: "Make her stutter", clip: "stutter", does: "The clip catches on its first moment before it goes on." },
];
export const SAID_FROM = "Every clip here was cut in Aldershot, from films made around 1950, in the Prelinger Archives. They are in the public domain.";

/** What a free account gets, read from what enforces it (src/plans.ts). */
export const footageLine = (hours: number): string => `${hours} ${hours === 1 ? "hour" : "hours"} of footage read each month`;

/** ONE BOX, THREE DOORS (src/door.ts): what you start from, what the box is filled with, and what you get back. */
export const DOORS: Array<[string, string, string]> = [
  ["A subject", "A video essay about the Dust Bowl, and what caused it", "You get a researched essay, with a source beside every claim."],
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
setInterval(() => { if (near && !calm.matches && !document.hidden) step((k = (k + 1) % looks.length)); }, 1900);
</script>`;
}

const PAGE_CSS = `
html,body{margin:0;padding:0;background:#0E0E11;scroll-behavior:smooth}
*{box-sizing:border-box}
a{color:inherit;text-decoration:none}
button{font:inherit;color:inherit;border:none;cursor:pointer}
h1,h2,h3,p{margin:0}
[hidden]{display:none!important}
a:focus-visible,button:focus-visible,summary:focus-visible,input:focus-visible{outline:2px solid #ECECF1;outline-offset:3px}
@media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
.ln-w{max-width:1240px;margin:0 auto;padding:0 24px}
.ln-top{position:sticky;top:0;z-index:30;background:rgba(14,14,17,0.88);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.ln-bar{display:flex;align-items:center;gap:28px;height:64px;font-size:15px}
.nav-anchor{display:flex;gap:24px;color:rgba(236,236,241,0.66)}
.nav-anchor a:hover,.ln-foot a:hover{color:#ECECF1}
.go{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:10px;background:#ECECF1;color:#0E0E11;font-size:16px;font-weight:600;white-space:nowrap}
.go:hover{background:#FFFFFF}
h1{font-size:clamp(40px,5.6vw,72px);line-height:1.02;letter-spacing:-0.035em;font-weight:650;text-wrap:balance}
h2{font-size:clamp(29px,3.3vw,42px);line-height:1.1;letter-spacing:-0.028em;font-weight:650;text-wrap:balance}
h3{font-size:19px;line-height:1.3;letter-spacing:-0.01em;font-weight:600}
.ln-p{margin-top:14px;max-width:56ch;font-size:18px;line-height:1.55;color:rgba(236,236,241,0.74);text-wrap:pretty}
.ln-s{font-size:16px;line-height:1.5;color:rgba(236,236,241,0.68);text-wrap:pretty}
.ln-sec{padding-top:128px}
.ln-2{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:64px;align-items:center}
.hero{padding-top:34px}
.stage{display:grid;grid-template-columns:minmax(0,1fr) 344px;gap:16px;margin-top:26px}
.stage>*{min-width:0}
#clip-frame{position:relative;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#000 center/cover no-repeat}
#clip{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
#clip-play{position:absolute;right:12px;top:12px;width:40px;height:40px;border-radius:50%;background:rgba(12,12,15,0.6);display:grid;place-items:center;opacity:0;transition:opacity .2s}
#clip-frame:hover #clip-play,#clip-play:focus-visible,#clip-play[aria-pressed="false"]{opacity:1}
#clip-play span{display:flex}
[aria-pressed="true"] .i-off,[aria-pressed="false"] .i-on{display:none}
#clip-does{margin-top:14px;min-height:27px;font-size:17px;line-height:1.55}
.said{display:flex;flex-direction:column;gap:6px;align-self:start;aspect-ratio:auto;height:100%}
.said button{position:relative;flex:1;min-height:50px;padding:9px 16px;border-radius:12px;overflow:hidden;background:#17171C;color:rgba(236,236,241,0.72);font-size:16px;line-height:1.3;text-align:left;transition:background .2s,color .2s}
.said button:hover{color:#ECECF1;background:#1C1C21}
.said button[aria-pressed="true"]{background:rgba(111,140,255,0.2);color:#FFFFFF}
.said button::after{content:"";position:absolute;left:0;right:0;bottom:0;height:3px;background:#6F8CFF;transform:scaleX(var(--p,0));transform-origin:0 0}
.said button:not([aria-pressed="true"])::after{display:none}
.from-says{margin-top:30px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.55)}
.from-says a,.ln-s a{text-decoration:underline;text-underline-offset:3px}
#start{margin-top:20px;max-width:860px;scroll-margin-top:90px}
#say-form{position:relative;display:flex;gap:8px;align-items:center;padding:8px;border-radius:14px;background:#1A1A20;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.16)}
#say-form:focus-within{box-shadow:inset 0 0 0 1.5px #6F8CFF}
#say-form label{position:absolute;left:-9999px}
#say{flex:1;min-width:0;height:48px;padding:0 12px;border:none;outline:none;background:transparent;color:#ECECF1;font:inherit;font-size:18px}
.doors{display:flex;gap:8px 10px;align-items:center;flex-wrap:wrap;margin-top:14px;font-size:15px;color:rgba(236,236,241,0.6)}
.doors button{min-height:36px;padding:0 14px;border-radius:99px;background:#1C1C21;color:rgba(236,236,241,0.86);font-size:15px}
.doors button:hover{background:#232329}
.doors button[aria-pressed="true"]{background:rgba(111,140,255,0.2);color:#FFFFFF}
#say-note{margin-left:6px;line-height:1.5}
#sign-says{margin-bottom:14px;font-size:17px;line-height:1.5}
.chs{display:flex;flex-direction:column}
.ch{display:flex;gap:16px;align-items:center;min-height:52px;padding:8px 0;font-size:17px;line-height:1.4;opacity:.22;transition:opacity .35s}
.ch.on{opacity:1}
.ch span{flex:1}
.ch b{flex:none;padding:7px 13px;border-radius:8px;background:#232329;font-size:14px;font-weight:600}
#strip{position:relative;height:78px;margin-bottom:22px}
#strip i{position:absolute;top:0;height:100%;border-radius:8px;overflow:hidden;background:#000;transition:left .7s cubic-bezier(.3,.9,.25,1),opacity .4s}
#strip i::before{content:"";position:absolute;inset:0;background:var(--pic) center/cover;transform-origin:22% 38%;transition:transform .5s cubic-bezier(.3,.9,.25,1)}
#strip.near i:nth-child(3)::before{transform:scale(1.7)}
#strip i.hot{box-shadow:0 0 0 3px #6F8CFF}
#strip i.gone{opacity:0}
.ways{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px;margin-top:38px}
.ways h3{margin:18px 0 6px}
.way{position:relative;height:216px;border-radius:14px;overflow:hidden;background:#17171C;padding:18px;font-size:15px;line-height:1.45}
.way em{display:block;margin:2px 0 13px;font-style:normal;font-size:14px;color:#8FB4FF}
.way .typed{padding:12px 14px;border-radius:10px;background:#232329}
.way.pile div{position:absolute;max-width:80%;padding:9px 12px;border-radius:9px;background:#2A2A31;font-size:14px;box-shadow:0 8px 22px rgba(0,0,0,0.45)}
.way.long{display:flex;align-items:center;gap:2px}
.way.long i{flex:1;border-radius:2px;background:#3A3A45}
.way.long i.k{background:#6F8CFF}
.ph{display:block;width:100%;height:auto;border-radius:16px;background:#17171C}
.cap{margin-top:12px;font-size:15px;line-height:1.5;color:rgba(236,236,241,0.6)}
.lst{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:26px 40px}
.lst h3{margin-bottom:4px}
.fr{display:flex;flex-direction:column;gap:12px;font-size:17px;line-height:1.45}
.qs{border-top:1px solid rgba(255,255,255,0.09)}
.qs details{border-bottom:1px solid rgba(255,255,255,0.09)}
.qs summary{display:flex;justify-content:space-between;gap:16px;align-items:center;padding:18px 0;font-size:18px;font-weight:600;letter-spacing:-0.01em;list-style:none;cursor:pointer}
.qs summary::-webkit-details-marker{display:none}
.qs summary::after{content:"";flex:none;width:9px;height:9px;border-right:2px solid rgba(236,236,241,0.6);border-bottom:2px solid rgba(236,236,241,0.6);transform:translateY(-2px) rotate(45deg)}
.qs details[open] summary::after{transform:translateY(2px) rotate(225deg)}
.qs details p{padding:0 32px 20px 0;max-width:66ch;font-size:17px;line-height:1.6;color:rgba(236,236,241,0.74)}
.end{margin-top:140px;min-height:560px;display:grid;place-content:center;justify-items:center;text-align:center;padding:60px 24px;background:linear-gradient(180deg,#0E0E11 0%,rgba(14,14,17,0.35) 45%,rgba(14,14,17,0.55) 100%),url(/assets/dust-bowl/road.jpg) center/cover}
.end h2{font-size:clamp(34px,5vw,60px);line-height:1.05}
.end .go{margin-top:28px}
.ln-foot{display:flex;gap:10px 24px;flex-wrap:wrap;align-items:baseline;padding-top:28px;padding-bottom:44px;font-size:14px;line-height:1.5;color:rgba(236,236,241,0.6)}
@media (max-width:1020px){
.stage{grid-template-columns:minmax(0,1fr)}
.said{flex-flow:row wrap;height:auto}
.said button{flex:0 1 auto;min-height:44px}
.ways{grid-template-columns:repeat(2,minmax(0,1fr));gap:36px 24px}
.ln-2{grid-template-columns:minmax(0,1fr);gap:32px}
}
@media (max-width:760px){.nav-anchor{display:none}.ln-sec{padding-top:88px}.hero{padding-top:28px}.end{margin-top:96px;min-height:460px}}
@media (max-width:560px){
.ln-w{padding-left:18px;padding-right:18px}
.ln-bar{gap:14px}
.said{gap:8px}
.said button{padding:9px 13px;font-size:15px}
#clip-frame{margin:0 -18px;border-radius:0}
#clip-does{min-height:81px}
.go{padding:0 16px}
#say{padding:0 8px;font-size:16px}
.ways,.lst{grid-template-columns:minmax(0,1fr)}
#say-note{margin-left:0;flex-basis:100%}
}
`;

const PLAY = `<span class="i-off">${iconPlay(18)}</span><span class="i-on">${iconPause(18)}</span>`;
/** The shots the changes are played on: a still of each, and how many seconds it is on. */
const STRIP: Array<[string, number]> = [["faces", 3], ["ring", 2.6], ["closer", 3], ["freeze", 2.4], ["stutter", 2.6], ["morning", 2.4]];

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
<div id="top" style="background:#0E0E11;color:#ECECF1;font-family:'Instrument Sans',sans-serif;-webkit-font-smoothing:antialiased;overflow-x:clip">

  <div class="ln-top">
    <div class="ln-w ln-bar">
      <a href="#top" aria-label="Aldershot" style="display:inline-flex;align-items:baseline;gap:4px;font-weight:600;font-size:17px;letter-spacing:-0.01em">aldershot<span aria-hidden="true" style="display:inline-flex;align-items:flex-end;gap:2.5px;transform:translateY(-1px)"><span style="width:5.5px;height:11px;background:#ECECF1;border-radius:2px"></span><span style="width:5.5px;height:11px;background:#ECECF1;opacity:.5;border-radius:2px"></span><span style="width:5.5px;height:11px;background:#ECECF1;opacity:.22;border-radius:2px"></span></span></a>
      <nav class="nav-anchor"><a href="#how">How it works</a><a href="#pricing">Price</a><a href="/manual">Manual</a></nav>
      <div style="flex:1"></div>
      <a href="/signin" style="color:rgba(236,236,241,0.8);white-space:nowrap">Sign in</a>
      <a href="#start" class="go" style="min-height:40px;padding:0 15px;font-size:15px">Start a film</a>
    </div>
  </div>

  <div class="ln-w hero">
    <h1>${HERO_HEAD}</h1>
    <p class="ln-p">${HERO_SAYS}</p>
    <div class="stage">
      <div>
        <div id="clip-frame" style="background-image:url(/assets/said/${SAID[0].clip}.jpg)">
          <video id="clip" muted playsinline preload="metadata" poster="/assets/said/${SAID[0].clip}.jpg" src="/sample/said/${SAID[0].clip}.mp4" aria-label="${esc(`${SAID[0].say}. ${SAID[0].does}`)}"></video>
          <button type="button" id="clip-play" aria-pressed="false" aria-label="Play">${PLAY}</button>
        </div>
        <p id="clip-does">${SAID[0].does}</p>
      </div>
      <div class="said" role="group" aria-label="Things to say">
        ${SAID.map((s, i) => `<button type="button" data-said="${i}" aria-pressed="${i === 0}">${s.say}</button>`).join("\n        ")}
      </div>
    </div>
    <div id="start">
      ${startBox(d)}
    </div>
    <p class="from-says">${SAID_FROM} <a href="/manual">Everything you can say is in the manual</a>.</p>
  </div>

  <div id="how" class="ln-sec">
    <div class="ln-w ln-2">
      <div>
        <h2>You see every change it makes.</h2>
        <p class="ln-p">When you ask for something, each change plays on the shot it was made to. Keep the ones you like and undo the rest.</p>
      </div>
      <div>
        <div id="strip" aria-hidden="true">${STRIP.map(([pic, s]) => `<i data-s="${s}" style="--pic:url(/assets/said/${pic}-s.jpg);width:calc(${((s / long) * 100).toFixed(2)}% - 4px)"></i>`).join("")}</div>
        <div class="chs">${CHANGED.map((t) => `<div class="ch"><span>${t}</span><b>Undo</b></div>`).join("")}</div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w">
      <h2>Start with whatever you have.</h2>
      <div class="ways">
        <div>
          <div class="way"><div class="typed">The Dust Bowl, and what caused it</div><p style="margin-top:15px">Then came the plow.</p><em>3 sources back this</em><p>Then the rain stopped for eight years.</p><em>nothing backs this yet</em></div>
          <h3>A sentence</h3>
          <p class="ln-s">Say what it’s about. Aldershot researches it and writes the script with you.</p>
        </div>
        <div>
          <div class="way">The grass held the soil.<em>a clip of a field, 1936</em>Then came the plow.<em>find something for this</em>Wheat paid.</div>
          <h3>A script</h3>
          <p class="ln-s">Each paragraph becomes a shot, as long as it takes to say.</p>
        </div>
        <div>
          <div class="way pile"><div style="left:7%;top:10%">youtube.com, 12:04 to 12:19</div><div style="left:16%;top:32%">“I saw it coming across the field”</div><div style="left:7%;top:60%">Who took this photograph?</div><div style="left:38%;top:80%">farm prices, 1919</div></div>
          <h3>A pile of links and notes</h3>
          <p class="ln-s">Collect first. Write the script from it when you’re ready.</p>
        </div>
        <div>
          <div class="way long" aria-hidden="true">${Array.from({ length: 48 }, (_, i) => `<i${[8, 9, 10, 23, 24, 35, 36, 37, 38].includes(i) ? ' class="k"' : ""} style="height:${22 + Math.round(Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)) * 58)}%"></i>`).join("")}</div>
          <h3>A long recording</h3>
          <p class="ln-s">It finds the parts worth keeping and tells you why it picked each one.</p>
        </div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w ln-2">
      <div>
        <img class="ph" src="/assets/dust-bowl/fence.jpg" width="1600" height="1067" loading="lazy" alt="Sand drifted along a fence line, north of Dalhart, Texas, 1938">
        <p class="cap">Photograph by Dorothea Lange, 1938. Library of Congress.</p>
      </div>
      <div>
        <h2>It finds real footage, and keeps where it came from.</h2>
        <p class="ln-p">Scout looks through public archives, old films, the news and podcasts for what a line needs. The source stays with the shot, on screen and in the credits. When nothing backs a line, he says so.</p>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w ln-2" style="align-items:start">
      <div>
        <h2>Take the film with you.</h2>
        <p class="ln-p">Finish it here, or carry on in your own editor.</p>
      </div>
      <div class="lst">
        <div><h3>The video</h3><p class="ln-s">1080p, with captions if you want them.</p></div>
        <div><h3>The timeline</h3><p class="ln-s">Premiere and Resolve open it. Each shot has a marker with its source.</p></div>
        <div><h3>Captions and credits</h3><p class="ln-s">As files, ready to paste.</p></div>
        <div><h3>The sources</h3><p class="ln-s">A list of what backs each line.</p></div>
      </div>
    </div>
  </div>

  <div id="pricing" class="ln-sec">
    <div class="ln-w ln-2" style="align-items:start">
      <div>
        <h2>Free with your own Claude key.</h2>
        <p class="ln-p">You pay Anthropic for the thinking, at their price, and nothing to us. Plain changes to a film use no thinking and cost nothing.</p>
      </div>
      <div>
        <h3 style="margin-bottom:14px">A free account comes with</h3>
        <div class="fr">
          <span>${footageLine(PLANS_SOLD.free.footageHours)}</span>
          <span>About $${FREE_CAP_USD} of exporting each month, at 1080p</span>
          <span>Writing, directing and the conversation, on your key</span>
        </div>
        <a href="#start" class="go" style="margin-top:24px">Start a film</a>
        <p class="ln-s" style="margin-top:26px"><span>Credits</span> will buy more footage, more exporting and 4K. <span>Planned, not on sale yet</span>.</p>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w ln-2" style="align-items:start">
      <h2>What people ask first.</h2>
      <div class="qs">
        <details><summary>Do I have to be on camera?</summary><p>No. You choose how the film is told: with words on screen, with your voice over the pictures, or with you on camera.</p></details>
        <details><summary>Do I need to know how to edit?</summary><p>No. Say what you want in a sentence. If you do know how to edit, every shot also has its own page, with every setting on it.</p></details>
        <details><summary>What if I don’t have the footage?</summary><p>Scout looks for it. Until there is something real, a sketch stands in, so the film always plays from beginning to end.</p></details>
        <details><summary>Whose footage can I use?</summary><p>Your own, anything in the public domain or openly licensed, and other people’s clips by link and credit, the way commentary videos use them. You’re told when something isn’t cleared.</p></details>
        <details><summary>Can I work on it from Claude?</summary><p>Yes. Connect your own Claude chat and it can write a film, look at it and change it with you.</p></details>
        <details><summary>Can it publish to YouTube?</summary><p>Not yet. You export the video and upload it yourself.</p></details>
      </div>
    </div>
  </div>

  <div class="end">
    <h2>What’s your film about?</h2>
    <a href="#start" class="go">Start a film</a>
  </div>
  <div class="ln-w ln-foot"><span style="font-weight:600;color:rgba(236,236,241,0.85)">aldershot</span><a href="/signin">Sign in</a><a href="/manual">Manual</a><span style="flex:1 1 320px;text-align:right">Photographs by Dorothea Lange and Arthur Rothstein, 1936 to 1938, Library of Congress.</span></div>
</div>
${landingScript()}
</body></html>`);
}
