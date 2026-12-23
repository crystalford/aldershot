/**
 * The signed-out site, ported from design/canvas/Landing.dc.html (doc 22,
 * row 12): the film product — a sentence to a whole rough film on day one,
 * directed in sentences, made scene by scene, every shot a sketch until it's
 * real, Scout, the ten promises, pricing, fair questions.
 *
 * `/` is this page when nobody is signed in and Home when they are
 * (10-ROUTES-AND-KEYS.md), so a shared link works for both.
 *
 * It renders as a full document rather than through the app shell: the shell's
 * nav assumes a signed-in user, and the landing site has its own — anchors
 * plus a sign-in form, not four surfaces.
 *
 * Every "Start a film" in the canvas opens the app. Here it is the sign-in
 * box, because reaching the app requires a link in your inbox; the box sits
 * where the canvas's first button does, so the page reads the same.
 *
 * WHAT IT DOESN'T SAY, because nothing here does it yet: generated pictures
 * (a "Planned" move, the hero's painted shot left a sketch, the canvas's
 * second ask and its per-second prices left out). Scout's "Traced" is built
 * (src/scout-trace.ts). "Read how it works" opens
 * the Manual (src/ui/pages/manual.ts). The rules demo
 * this page used to carry — a council meeting cut by four switches — is the
 * old product's pitch; the canvas has no place for it.
 */

import { esc, noDevNotes } from "../shell.ts";
import { FONT_CSS } from "../fontfaces.ts";
import { PLANS } from "../../plans.ts";
import { FREE_CAP_USD } from "../../spend.ts";
import { landingEngine, LANDING_STILL_S } from "../../landing-film.ts";

const GOLD = "#D9B36A";
const GREEN = "#5EC98F";
const MONO = "'IBM Plex Mono',monospace";
const INK = "#ECECF1";

/*
 * THE PAGE'S WORDS (decision 60; the owner, 22 Dec: "the landing page is
 * actually a mess. There's so much text and small text and then fine print
 * and then other text and big text… Let's do better", and then "i think the
 * copy needs work too"). A heading names its subject or states one plain
 * fact. A paragraph is sentences a person would say, one thing each, with no
 * line that needs the next one to decode it.
 */
export const HERO_HEAD = "Say what your film is about. Aldershot builds it with you.";
export const HERO_SAYS = "For video essays and documentaries. You get the whole film on the first day as a rough version you can play, then replace its sketches with real footage, one scene at a time.";
export const DOORS_HEAD = "What you can start with";
export const ROUGH_HEAD = "You can watch the whole film on the first day.";
export const ROUGH_SAYS = "Most AI video tools give you a short clip. Aldershot gives you the whole film as a rough version: every line is in place, and a sketch stands in wherever a picture is missing. Each sketch can then go one of four ways.";
export const DIRECT_HEAD = "You ask for a change in a sentence.";
export const DIRECT_SAYS = "Write the change the way you would say it to an editor. Aldershot lists the steps and what they will cost, then does the work while you do something else.";
/** Under Directing: the look can be shown as well as said (src/film-style.ts, a picture to go by). */
export const SHOW_IT = "You can also show it. Give the conversation a still from a film you like, and the scenes it makes take their light and colour from it.";
export const SCOUT_HEAD = "Scout finds the footage and sources you don’t have.";
export const SCOUT_SAYS = "Scout searches NASA’s library, public archives, podcasts, the news and your own recordings. It looks for evidence for each claim and for where a clip first came from. It links to what it finds, credits it, and checks whether you are allowed to use it.";
export const PROMISES_HEAD = "Ten things Aldershot will not do";
export const PROMISES_SAYS = "Each one is checked by an automatic test. A change to Aldershot that breaks one does not ship.";
export const FAQ_HEAD = "Questions people ask";
export const CLOSE_HEAD = "Start with one sentence about your film.";
/*
 * FREE ON YOUR OWN KEYS, CREDITS FOR THE REST (decision 58, after 57; the
 * owner, 22 Dec: "Maybe the free is just BYOK… it's got to be prepaid too,
 * just like Claude"). What a free account gets is what src/spend.ts and
 * src/plans.ts enforce, read from them; credits are named as planned,
 * because they are.
 */
export const PRICE_HEAD = "What it costs";
export const PRICE_LINE = "Aldershot is free to use with your own Claude key. You pay Anthropic for the thinking and nothing to us. Reading footage and exporting run on our machines, and a free account includes a set amount of both each month. Changing a cut never costs anything.";
export const PRICE_FREE = { name: "Free", tag: "On your own keys", btn: "Start free", what: (hours: number, usd: number): string[] => [
  "Directing, scenes and the conversation run on your own Claude key",
  `${hours} ${hours === 1 ? "hour" : "hours"} of footage read each month`,
  `About $${usd} of exporting each month on our machines`,
  "Export at 1080p",
] } as const;
export const PRICE_CREDITS = { name: "Credits", tag: "Planned, not on sale yet", what: [
  "You buy an amount once, and each job draws it down. Nothing runs when it reaches zero.",
  "For more footage, more exporting and 4K",
  "For voices and pictures made on our account",
] } as const;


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
    return `<div style="margin:20px auto 0;max-width:640px;padding:14px 16px;border-radius:9px;background:#141418;box-shadow:inset 0 0 0 1px rgba(217,179,106,0.3);font-size:13px;color:rgba(236,236,241,0.75);line-height:1.6">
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

/*
 * THE CANVAS'S SECTIONS, in its words. Each list is the canvas's `out.*`
 * (design/canvas/Landing.dc.html, renderVals), cut where the build doesn't
 * do the thing yet — the comment at the top of this file says where.
 */
const SCOUT: Array<[string, string, string, string]> = [
  ["Linked", GREEN, "none", "Found and checked. It’s credited on screen and plays from the original."],
  ["A ghost", "transparent", "inset 0 0 0 1.5px #E3A29B", "Not cleared yet, or not found yet. It shows in the film, but the film can’t be exported until it’s sorted out."],
  ["Traced", "#6F8CFF", "none", "The original source has been found: the programme, the publication, the date."],
  ["Nothing backs this", "#E3A29B", "none", "No source was found. The claim stays marked on screen until one is found or you take the claim out."],
];

const PROMISES: Array<[string, string, string]> = [
  ["It won’t leave old edits behind.", "Change a rule and the cut is rebuilt from scratch, so nothing from the old version hangs around.", "Tested by rebuilding the cut from its rules alone."],
  ["AI doesn’t decide where cuts land.", "The AI suggests what should happen. Ordinary code works out the exact timing, and every edit is checked before you see it.", "Tested against every kind of answer the AI can give."],
  ["No scores or percentages.", "You get Strong, Worth a look or Long shot, with the reason for it.", "Tested by failing on any percentage in the app."],
  ["It tells you when nothing backs a claim.", "If no source is found, it says so. It never swaps in something that’s only close.", "Tested by checking near misses are never treated as matches."],
  ["Your footage is processed once.", "You pay to process a video once. Editing after that is free.", "Tested by a guard on the only route that processes footage."],
  ["Deleting can be undone for 30 days.", "Rules switch off instead of disappearing, and anything you remove can be restored for 30 days.", "Tested by deleting, restoring and comparing."],
  ["It won’t hide a partial failure.", "If part of a job fails, it tells you which part. It never reports the job as done.", "Tested against the app’s own status page."],
  ["No fake footage.", "Generated pictures are never photorealistic and always labelled. Next to a claim, they’re labelled as a depiction.", "Tested whenever a film is exported."],
  ["It won’t download what it shouldn’t.", "Clips from other platforms are linked and credited, never downloaded or stored.", "Tested by failing on any download from those platforms."],
  ["It writes in your voice.", "Picking a format like “documentary” shapes the structure, not how the lines sound. Where you’ve said something yourself, your wording is used.", "Tested by failing if the format name reaches the script writer."],
];

/*
 * THE CANVAS'S SIX QUESTIONS. One answer stops early: "What if I don't have
 * the footage?" goes on to say a generated picture can fill in, and nothing
 * here generates one yet.
 */
const FAQ: Array<[string, string]> = [
  ["Do I need to know how to edit?", "No. There’s no timeline to learn. You say what you want and the film changes. When you want to adjust something yourself, click the shot. And you can export to Resolve or Premiere at any point."],
  ["How long does it take?", "You can watch a rough version of the whole film on the first day. Finishing it usually takes a week of short sessions, about twenty minutes each."],
  ["What if I don’t have the footage?", "The film still plays: anything missing shows as a sketch."],
  ["Whose footage can I use?", "Your own, anything public domain or openly licensed, and other people’s clips by link and credit, the way commentary videos use them. Scout checks each one and tells you if something isn’t cleared."],
  ["What’s a footage-hour?", "One hour of video, processed once — what’s said, who says it, and what’s on screen. Every edit after that is free."],
  ["Can I finish it somewhere else?", "Yes. Export the timeline as a file Premiere and Resolve open. Each shot has a marker with its source and the receipt for any claim, and captions and credits come with it."],
];

/** The page's one script: the engine as its own source, then a clock that redraws what moves. */
function landingScript(): string {
  return `<script type="module">
const __name = (f) => f;
const L = (${landingEngine.toString()})();
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const q = (s) => document.querySelector(s);
const heroPic = q("#ln-hero-pic"), tag = q("#ln-hero-tag"), dot = q("#ln-hero-dot"), line = q("#ln-hero-line"), clock = q("#ln-hero-clock");
const cells = [...document.querySelectorAll("[data-strip]")];
const head = q("#ln-hero-head");
const movePics = [...document.querySelectorAll("[data-move-pic]")];
const asks = [...document.querySelectorAll("[data-ask]")];
let ask = 0, askT = 0, T = ${LANDING_STILL_S};
const drawPlan = (since) => {
  const p = L.plan(ask, since);
  q("#ln-plan-head").textContent = p.head;
  q("#ln-plan-steps").innerHTML = p.steps;
  q("#ln-plan-bar").style.width = p.w;
  q("#ln-plan-bar").style.background = p.bar;
  const b = q("#ln-plan-btn");
  b.textContent = p.btn; b.style.background = p.btnBg; b.style.color = p.btnInk;
  q("#ln-plan-note").textContent = p.note;
};
asks.forEach((a) => a.addEventListener("click", () => {
  ask = Number(a.dataset.ask); askT = T;
  asks.forEach((b, i) => {
    const on = i === ask;
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.style.background = on ? "rgba(111,140,255,0.12)" : "#141418";
    b.style.boxShadow = on ? "inset 0 0 0 1px rgba(111,140,255,0.4)" : "inset 0 0 0 1px rgba(255,255,255,0.06)";
    b.style.color = on ? "#ECECF1" : "rgba(236,236,241,0.7)";
  });
  if (still) drawPlan(9 - 0.01);
}));
/* A picture is drawn again only when it has changed: the pictures in colour move by the page's keyframes (src/landing-film.ts), so their markup is the same for as long as a shot is up, and writing it again would start their motion over sixty times a second. */
const drawn = new Map();
const put = (el, html) => { if (drawn.get(el) !== html) { drawn.set(el, html); el.innerHTML = html; } };
const frame = (t) => {
  T = t;
  const h = L.hero(t);
  put(heroPic, h.pic);
  tag.textContent = h.tag; tag.parentNode.style.color = h.tagColor; dot.style.background = h.tagColor; dot.style.animation = h.tagAnim;
  line.textContent = h.line; clock.textContent = h.clock;
  h.strip.forEach((s, i) => { const c = cells[i]; if (c && c.dataset.bg !== s.bg) { c.dataset.bg = s.bg; c.style.background = s.bg; } if (c) c.style.boxShadow = s.ring; });
  if (head) head.style.left = h.head;
  const m = L.moves(t);
  movePics.forEach((el, i) => put(el, m[i]));
  drawPlan(t - askT);
};
if (!still) {
  const t0 = performance.now() - ${LANDING_STILL_S} * 1000;
  const loop = (now) => { if (!document.hidden) frame((now - t0) / 1000); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
</script>`;
}

/*
 * THE NAV NAMES THE CANVAS'S SECTIONS: The rough cut, Directing, Scout,
 * Promises, Pricing. Sign in is a page (/signin), and the one control a
 * phone keeps beside the wordmark and Start a film.
 *
 * The explanation lives here rather than beside the markup because the
 * markup is inside a template literal. An HTML comment in there ships to
 * the browser unless noDevNotes takes it out, and a backtick in there ends
 * the literal.
 */

/**
 * ONE BOX, THREE DOORS, on the front page (src/door.ts; the owner's choice
 * of 21 Dec). The room's box reads what you bring; this says so before
 * anyone is signed in, in the same three lines, so a person who came for
 * shorts sees their door beside the films. Plain rows: what you bring, and
 * what comes back.
 */
export const DOORS: Array<[string, string]> = [
  ["A long video", "your ten best shorts, ranked, captioned and vertical"],
  ["A script", "a film, filled and directed scene by scene"],
  ["A subject", "a researched essay, with its sources"],
];

export function renderLanding(d: LandingData): string {
  const L = landingEngine();
  const h = L.hero(LANDING_STILL_S);
  const moves = L.moves(LANDING_STILL_S);
  const plan = L.plan(0, 0);
  /* The page's own picture, outside the film: the bay under the ridge, cut to a band across the page before it asks. */
  const place = L.markup({ rects: [], circles: [], paths: [], texts: [], art: (id: string) => L.bay(id) }, "ln-place", "0 150 960 300");
  const card = "border-radius:14px;background:#141418;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)";
  const line = "1px solid rgba(255,255,255,0.07)";
  const feat = (t: string) => `<div style="display:flex;gap:10px"><span style="flex:none;color:${GREEN}">✓</span><span>${t}</span></div>`;
  const fold = (q: string, a: string, strong: boolean) => `<details style="border-bottom:${line};padding:16px 0;break-inside:avoid">
          <summary${strong ? ' class="ln-t"' : ` style="color:${INK}"`}><span style="display:flex;gap:12px;align-items:baseline"><span class="ln-chev ln-s" aria-hidden="true" style="display:inline-block;transition:transform .2s">▶</span><span>${q}</span></span></summary>
          <p${strong ? "" : ' class="ln-s"'} style="margin:10px 0 0 26px">${a}</p>
        </details>`;

  return noDevNotes(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Aldershot</title>
<meta name="description" content="${esc(HERO_SAYS)}"/>
<style>${FONT_CSS}</style>
<style>
  *,*::before,*::after{box-sizing:border-box}
  /* The background belongs on body as well as the page: without it any
     horizontal overflow shows the browser's white beyond the page's edge. */
  html,body{margin:0;padding:0;background:#0E0E11;overflow-x:hidden;overflow-x:clip}
  html{scroll-behavior:smooth}
  a{color:inherit;text-decoration:none}
  a:focus-visible,button:focus-visible,summary:focus-visible{outline:2px solid ${INK};outline-offset:3px;border-radius:4px}
  @keyframes lnIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
  @keyframes lnPulse{0%,100%{opacity:1}50%{opacity:.3}}
  /* What moves in the pictures in colour (src/landing-film.ts): clouds and a boat, the light on the water, the stars, a picture arriving. */
  @keyframes lnDrift{from{transform:translateX(-22px)}to{transform:translateX(22px)}}
  @keyframes lnGlint{0%,100%{opacity:.12}50%{opacity:1}}
  @keyframes lnTwinkle{0%,100%{opacity:1}50%{opacity:.25}}
  @keyframes lnArrive{from{opacity:0}to{opacity:1}}
  @keyframes lnRise{from{transform:translateY(30px)}to{transform:translateY(-8px)}}
  @media (prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}html{scroll-behavior:auto}}
  /* THE PAGE'S TYPE, ALL OF IT (decision 60): two headings, one size to read, one small. Nothing on the page sets a size of its own. */
  .ln-page{font-size:clamp(16.5px,1.3vw,18px);line-height:1.6;color:rgba(236,236,241,0.72)}
  .ln-h1{margin:0;font-size:clamp(38px,4.8vw,64px);line-height:1.02;font-weight:700;letter-spacing:-0.04em;color:${INK}}
  .ln-h2{margin:0;font-size:clamp(28px,3.6vw,44px);line-height:1.08;font-weight:700;letter-spacing:-0.035em;color:${INK};max-width:18em}
  .ln-s{font-size:14px;line-height:1.5;color:rgba(236,236,241,0.5)}
  .ln-t{font-weight:600;color:${INK}}
  .ln-p{margin:20px 0 0;max-width:34em}
  .ln-w{max-width:1160px;margin:0 auto;padding:0 clamp(16px,4vw,32px)}
  .ln-sec{padding:clamp(56px,8vw,104px) 0;border-top:${line}}
  .ln-hero{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(28px,5vw,64px);align-items:center}
  .ln-2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(24px,4vw,64px);align-items:start}
  .ln-4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(12px,2vw,24px)}
  .ln-cols{columns:2;column-gap:clamp(24px,4vw,64px)}
  /* Its display is here and not on the element: an inline one outranked the rule below that takes it off a phone, so it never left, and Sign in and Start a film were pushed off the side of the screen. */
  .nav-anchor{display:flex;gap:24px}
  .nav-anchor a:hover{color:${INK}}
  .ln-legend{display:flex;gap:14px;flex-wrap:wrap}
  details summary{list-style:none;cursor:pointer}
  details summary::-webkit-details-marker{display:none}
  details[open] .ln-chev{transform:rotate(90deg)}
  /* The section anchors are what a phone needs least: the page is one
     scroll. Sign in and Start a film stay — Sign in is not in this class,
     and test/sign-in-link.test.ts holds it to that. The film's card keeps
     its picture and its strip there, and loses the key to the strip. */
  @media (max-width:960px){.ln-hero,.ln-2{grid-template-columns:1fr}.ln-4{grid-template-columns:repeat(2,minmax(0,1fr))}.nav-anchor{display:none}.ln-legend{display:none}}
  /* On a phone the film is first: the page's one picture in colour was a screen and a half down, under the sign-in box. */
  @media (max-width:960px){.ln-hero > :last-child{order:-1}}
  .ln-bar{gap:28px}
  @media (max-width:720px){.ln-cols{columns:1}}
  @media (max-width:420px){.ln-bar{gap:14px}}
</style>
</head>
<body>
<div id="top" class="ln-page" style="min-height:100vh;background:#0E0E11;font-family:'Instrument Sans',sans-serif;-webkit-font-smoothing:antialiased">

  <div class="ln-s" style="position:sticky;top:0;z-index:30;background:rgba(14,14,17,0.82);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid rgba(255,255,255,0.05)">
    <div class="ln-w ln-bar" style="display:flex;align-items:center;height:60px">
      <a href="#top" aria-label="Aldershot" class="ln-page ln-t" style="display:inline-flex;align-items:baseline;gap:4px;letter-spacing:-0.01em">aldershot${mark(15.5, INK)}</a>
      <nav class="nav-anchor"><a href="#rough">The rough cut</a><a href="#direct">Directing</a><a href="#scout">Scout</a><a href="#promises">Promises</a><a href="#pricing">Pricing</a></nav>
      <div style="flex:1"></div>
      <a href="/signin" style="color:rgba(236,236,241,0.72);white-space:nowrap">Sign in</a>
      <a href="#start" style="font-weight:600;padding:8px 15px;border-radius:8px;background:${INK};color:#0E0E11;white-space:nowrap">Start a film</a>
    </div>
  </div>

  <div class="ln-w" style="padding:clamp(32px,7vw,96px) clamp(16px,4vw,32px) clamp(56px,8vw,96px)">
    <div class="ln-hero">
      <div style="animation:lnIn .6s ease both">
        <h1 class="ln-h1">${HERO_HEAD}</h1>
        <p class="ln-p">${HERO_SAYS}</p>
        <!--
          THE CANVAS'S FIRST BUTTON, as a sign-in box. "Start a film" opens
          the app in the canvas; here the app is behind a link in your inbox,
          so the box is where the button is and says the same. /auth/start
          sends every outcome back to "/", so what happened is said here,
          under it, at the top of the page.
        -->
        <div id="start" style="margin-top:30px">${signInForm("hero-form", "Start a film", true, d.google, BOTH_WAYS, "", "flex-start")}</div>
        ${notice(d)}
      </div>

      <div style="animation:lnIn .8s .1s ease both">
        <div style="${card};padding:14px;border-radius:16px;background:#131317">
          <div class="ln-s" style="display:flex;gap:12px;align-items:baseline;padding:2px 4px 10px"><span class="ln-t">NASA as a medium</span><span id="ln-hero-clock" data-content style="margin-left:auto;font-variant-numeric:tabular-nums">${esc(h.clock)}</span></div>
          <div style="position:relative;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:#09090B;container-type:inline-size">
            <div id="ln-hero-pic" style="position:absolute;inset:0">${h.pic}</div>
            <div style="position:absolute;left:0;right:0;bottom:0;height:46%;background:linear-gradient(to bottom,rgba(6,8,16,0),rgba(6,8,16,0.72));pointer-events:none"></div>
            <div style="position:absolute;left:3%;top:4.5%;display:flex;gap:6px;align-items:center;font-size:2.4cqw;line-height:1.5;font-weight:600;padding:0.5cqw 1.2cqw;border-radius:0.8cqw;background:rgba(8,8,10,0.66);color:${h.tagColor}"><span id="ln-hero-dot" style="width:1.2cqw;height:1.2cqw;border-radius:50%;background:${h.tagColor};animation:${h.tagAnim}"></span><span id="ln-hero-tag" data-content>${esc(h.tag)}</span></div>
            <div id="ln-hero-line" data-content style="position:absolute;left:6%;right:6%;bottom:7%;text-align:center;font-size:3.6cqw;line-height:1.3;color:#FFFFFF;text-shadow:0 1px 8px rgba(0,0,0,0.9)">${esc(h.line)}</div>
          </div>
          <div style="margin-top:12px;padding:5px;border-radius:9px;background:rgba(236,236,241,0.045);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.05)">
            <div style="position:relative;display:flex;gap:3px;height:clamp(30px,3.2vw,40px)">
              ${h.strip.map((b) => `<div data-strip title="${esc(b.title)}" style="flex:${b.flex};min-width:4px;border-radius:5px;background:${b.bg};box-shadow:${b.ring};transition:box-shadow .3s ease"></div>`).join("")}
              <div id="ln-hero-head" aria-hidden="true" style="position:absolute;top:-5px;bottom:-5px;left:${h.head};width:2px;margin-left:-1px;border-radius:1px;background:#FFFFFF;box-shadow:0 0 0 1px rgba(8,8,10,0.55), 0 0 10px rgba(255,255,255,0.55);pointer-events:none"></div>
            </div>
          </div>
          <div class="ln-legend ln-s" style="margin-top:10px">
            ${L.LEGEND.map((lg) => `<span style="display:inline-flex;gap:6px;align-items:center"><span style="width:17px;height:11px;border-radius:2.5px;background:${lg.bg};box-shadow:${lg.ring}"></span>${lg.name}</span>`).join("")}
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w ln-2">
      <h2 class="ln-h2">${DOORS_HEAD}</h2>
      <div>
        ${DOORS.map(([bring, back], i) => `<div style="display:grid;grid-template-columns:minmax(7.5em,auto) minmax(0,1fr);column-gap:24px;padding:16px 0;${i ? `border-top:${line}` : "padding-top:4px"}"><span class="ln-t">${esc(bring)}</span><span>${esc(back)}</span></div>`).join("")}
      </div>
    </div>
  </div>

  <div id="rough" class="ln-sec">
    <div class="ln-w">
      <h2 class="ln-h2">${ROUGH_HEAD}</h2>
      <p class="ln-p">${ROUGH_SAYS}</p>
      <div class="ln-4" style="margin-top:40px">
        ${L.MOVES.map(([name, cost, what], i) => `<div>
          <div data-move-pic style="position:relative;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:#09090B;container-type:inline-size">${moves[i]}</div>
          <div style="margin-top:14px;display:flex;gap:8px;align-items:baseline"><span class="ln-t">${name}</span>${cost === "free" ? "" : `<span class="ln-s" style="margin-left:auto">${cost}</span>`}</div>
          <div class="ln-s" style="margin-top:4px">${what}</div>
        </div>`).join("")}
      </div>
    </div>
  </div>

  <div id="direct" class="ln-sec">
    <div class="ln-w ln-2">
      <div>
        <h2 class="ln-h2">${DIRECT_HEAD}</h2>
        <p class="ln-p">${DIRECT_SAYS} ${SHOW_IT}</p>
      </div>
      <div>
        <div style="display:flex;flex-direction:column;gap:8px">
          ${L.ASKS.map((a, i) => `<button type="button" data-ask="${i}" aria-pressed="${i === 0}" style="text-align:left;border:none;font:inherit;padding:11px 14px;border-radius:10px;background:${i === 0 ? "rgba(111,140,255,0.12)" : "#141418"};box-shadow:${i === 0 ? "inset 0 0 0 1px rgba(111,140,255,0.4)" : "inset 0 0 0 1px rgba(255,255,255,0.06)"};color:${i === 0 ? INK : "rgba(236,236,241,0.7)"};cursor:pointer;transition:background .2s">“<span>${a}</span>”</button>`).join("")}
        </div>
        <div style="${card};margin-top:12px;padding:20px 20px 22px;border-radius:16px">
          <div style="display:flex;gap:10px;align-items:flex-start"><span style="flex:none;margin-top:8px;display:inline-flex;align-items:flex-end;gap:2px;height:11px"><span style="width:3px;height:11px;border-radius:1.5px;background:${INK}"></span><span style="width:3px;height:11px;border-radius:1.5px;background:${INK};opacity:.5"></span><span style="width:3px;height:11px;border-radius:1.5px;background:${INK};opacity:.22"></span></span><div id="ln-plan-head" data-content style="color:${INK}">${plan.head}</div></div>
          <div id="ln-plan-steps" class="ln-s" style="margin-top:14px;display:flex;flex-direction:column;gap:10px">${plan.steps}</div>
          <div style="margin-top:16px;height:4px;border-radius:2px;background:rgba(236,236,241,0.07);overflow:hidden"><div id="ln-plan-bar" style="height:100%;width:${plan.w};background:${plan.bar};border-radius:2px;transition:width .5s ease"></div></div>
          <div class="ln-s" style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><span id="ln-plan-btn" data-content style="font-weight:600;padding:6px 12px;border-radius:7px;background:${plan.btnBg};color:${plan.btnInk}">${plan.btn}</span><span id="ln-plan-note" data-content>${plan.note}</span></div>
        </div>
      </div>
    </div>
  </div>

  <div id="scout" class="ln-sec">
    <div class="ln-w ln-2">
      <div>
        <h2 class="ln-h2">${SCOUT_HEAD}</h2>
        <p class="ln-p">${SCOUT_SAYS}</p>
      </div>
      <div>
        ${SCOUT.map(([name, dot, ring, what], i) => `<div style="display:flex;gap:14px;align-items:baseline;padding:16px 0;${i ? `border-top:${line}` : "padding-top:4px"}"><span style="flex:none;width:10px;height:10px;border-radius:50%;background:${dot};box-shadow:${ring};transform:translateY(-1px)"></span><div><span class="ln-t">${name}</span><div class="ln-s" style="margin-top:3px">${what}</div></div></div>`).join("")}
      </div>
    </div>
  </div>

  <div id="promises" class="ln-sec">
    <div class="ln-w">
      <h2 class="ln-h2">${PROMISES_HEAD}</h2>
      <p class="ln-p">${PROMISES_SAYS}</p>
      <div class="ln-cols" style="margin-top:28px">
        ${PROMISES.map(([say, why, check]) => fold(say, `${why} ${check}`, false)).join("")}
      </div>
    </div>
  </div>

  <div id="pricing" class="ln-sec">
    <div class="ln-w">
      <h2 class="ln-h2">${PRICE_HEAD}</h2>
      <p class="ln-p">${PRICE_LINE}</p>
      <div style="margin-top:36px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(300px,100%),1fr));gap:12px;max-width:860px">
        <div style="${card};padding:24px 22px;display:flex;flex-direction:column;background:#16161D;box-shadow:inset 0 0 0 1px rgba(111,140,255,0.45)">
          <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><span class="ln-t">${PRICE_FREE.name}</span><span class="ln-s">${PRICE_FREE.tag}</span></div>
          <div class="ln-s" style="margin-top:14px;display:flex;flex-direction:column;gap:8px;flex:1;color:rgba(236,236,241,0.72)">${PRICE_FREE.what(PLANS.free.footageHours, FREE_CAP_USD).map(feat).join("")}</div>
          <a href="#start" class="ln-s" style="display:block;text-align:center;margin-top:20px;font-weight:600;padding:10px 12px;border-radius:8px;background:${INK};color:#0E0E11;white-space:nowrap">${PRICE_FREE.btn}</a>
        </div>
        <div style="${card};padding:24px 22px;display:flex;flex-direction:column">
          <div style="display:flex;gap:10px;align-items:baseline;flex-wrap:wrap"><span class="ln-t">${PRICE_CREDITS.name}</span><span class="ln-s">${PRICE_CREDITS.tag}</span></div>
          <div class="ln-s" style="margin-top:14px;display:flex;flex-direction:column;gap:8px;flex:1;color:rgba(236,236,241,0.72)">${PRICE_CREDITS.what.map(feat).join("")}</div>
        </div>
      </div>
    </div>
  </div>

  <div class="ln-sec">
    <div class="ln-w ln-2">
      <h2 class="ln-h2">${FAQ_HEAD}</h2>
      <div>
        ${FAQ.map(([q, a]) => fold(q, a, true)).join("")}
      </div>
    </div>
  </div>

  <div class="ln-sec" style="text-align:center">
    <div class="ln-w">
      <div aria-hidden="true" style="position:relative;margin:0 auto clamp(32px,5vw,56px);max-width:1096px;aspect-ratio:16/5;border-radius:16px;overflow:hidden">${place}</div>
      <div class="ln-h2" style="margin:0 auto">${CLOSE_HEAD}</div>
      <div style="margin-top:28px">${signInForm("footer-form", "Start a film", true, d.google, BOTH_WAYS)}</div>
      <div class="ln-s" style="margin-top:22px"><a href="/manual" style="font-weight:600;color:${INK};text-decoration:underline;text-underline-offset:4px;text-decoration-color:rgba(236,236,241,0.3)">Read how it works</a></div>
    </div>
  </div>
  <div style="border-top:${line}"><div class="ln-w ln-s" style="display:flex;gap:22px;flex-wrap:wrap;padding:26px clamp(16px,4vw,32px) 40px"><span class="ln-t" style="color:rgba(236,236,241,0.72)">aldershot</span><a href="/manual">How it works</a><a href="/signin">Sign in</a></div></div>
</div>
${landingScript()}
</body></html>`);
}
