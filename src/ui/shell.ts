/**
 * The app shell — the sticky nav bar and the page wrapper that enforces the
 * width law: one frame for every page (decision 186).
 *
 * Markup here is a direct transcription of the shell in design/Aldershot.dc.html
 * (the `<div style="border-bottom:1px solid rgba(255,255,255,0.05);position:sticky…">`
 * block and its children). Every value is copied, not chosen.
 */

import { BACK_CSS, BACK_MARK } from "./back-css.ts";
import { C, ACCENT, FONT, LAYOUT, MARK_LEAD_DEFAULT, HOVER, RADIUS, SIZE, accentBg } from "./tokens.ts";
import { FONT_CSS } from "./fontfaces.ts";
import { FILM_ROOM_CSS } from "./film-room.ts";
import { FILM_PAGE_CSS } from "./film-page-css.ts";
import { MAIL_CSS } from "./mail-css.ts";
import { TURN_CSS } from "./turn-css.ts";

/** The prototype's `view` strings. Routing maps URLs onto these (10-ROUTES-AND-KEYS.md). */
export type View = "room" | "home" | "cut" | "essay" | "transcript" | "shorts" | "archive" | "projects" | "settings";

/*
 * `navItemFor`, `NavItem` and `ShortsCtx` lived here and are gone.
 *
 * They answered one question — which of Home, Editor and Footage to light —
 * and One Take's bar has none of them. `shortsCtx` in particular existed so
 * that opening Shorts from inside a project kept Editor lit rather than
 * moving the highlight, which is a real piece of care about a nav bar that
 * no longer exists.
 */

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * THE WORDMARK, AND WHAT PRESSING IT MEANS.
 *
 * In One Take it is not a logo that happens to link home — it is the way
 * OUT of a project. Its title in the prototype says so: "Close the project —
 * back to your footage". There is one room and two states, so leaving the
 * project is the only navigation there is, and this is the control for it.
 *
 * The three bars carry a colour from MARK_PALETTE, one per visit, stepped on
 * hover. The server paints the first of them and client.ts corrects it
 * to wherever this browser's cycle had got to.
 */
function wordmark(): string {
  const bar = (opacity: string) =>
    `<span class="mark-bar" style="width:5.5px;height:11px;background:${MARK_LEAD_DEFAULT};${opacity}border-radius:2px;transition:background-color .35s ease"></span>`;
  return `<a href="/" data-mark="true" title="Your projects" style="display:flex;align-items:baseline;gap:4px;font-weight:600;font-size:${SIZE.wordmark};letter-spacing:-0.01em;cursor:pointer;color:${C.ink};text-decoration:none" aria-label="Aldershot: your projects"><span class="mark-word">aldershot</span><span style="display:inline-flex;align-items:flex-end;gap:2.5px;transform:translateY(-1px)">${bar("")}${bar("opacity:.5;")}${bar("opacity:.22;")}</span></a>`;
}

/**
 * The signed-in initial.
 *
 * From the address, because that is the only name this product actually has —
 * it never asks for one. An address with no letter at all falls back to the
 * bullet rather than to somebody else's initial.
 */
function initialFor(email: string | null | undefined): string {
  const c = String(email || "").trim().replace(/[^a-z]/gi, "").charAt(0);
  return c ? c.toUpperCase() : "\u2022";
}

/**
 * THE BAR — the wordmark and the avatar, and nothing else.
 *
 * It carried Home, Editor and Footage, a search chip, a "?" and a bell. One
 * Take's bar carries two things: the mark on the left, the initial on the
 * right. That is the whole header, and it is not an omission in the design —
 * it is the design. There is ONE room with two states, so a nav listing
 * three places to go was describing a product with three places to go.
 *
 * WHAT WENT, AND WHERE IT WENT.
 *
 *  - Home. The wordmark is Home, and says so: pressing it closes the project
 *    and goes back to your footage. Two controls for one destination.
 *  - Footage. /footage is the surface the room replaced. The room's own tabs
 *    — Videos, Highlights, Projects — are the footage.
 *  - Editor. You reach a project by opening one, not by a nav item that
 *    guesses which. The route still works for a bookmark.
 *  - The search chip. Cmd-K still opens the same palette, and the room has a
 *    search bar over every transcript, which is the surface for finding a
 *    moment.
 *  - The "?". The "?" key still opens the shortcut sheet, which is where
 *    shortcuts live.
 *  - The bell. Its running jobs were already in the room's working row; its
 *    recently-finished ones are there now too, which is the one thing it
 *    showed that nothing else did. See `workingRow` in home.ts.
 *
 * None of that is a route being deleted. Every one of them still answers;
 * they are just no longer chrome on every page.
 */
/**
 * AND, SINCE 22 DEC, THREE PLACES TO GO. The owner couldn't find his way
 * round: "i gotta go back go to footage go to projects". One room with
 * nothing in the bar was the design's answer and it was wrong in use, so
 * the bar says where things are, on every page, and which of them this is.
 */
export type NavAt = "projects" | "footage" | "new" | null;
const PLACES: ReadonlyArray<[Exclude<NavAt, null>, string, string]> = [["projects", "/", "Projects"], ["footage", "/footage", "Footage"], ["new", "/make", "New"]];
/**
 * THE INITIAL OPENS WHAT IS YOURS: Settings, how it works, and the way out.
 *
 * It went straight to Settings, which left two things with no way to them:
 * the manual, linked only from the page shown to somebody signed out, and
 * signing out, a button a long way down a long page. A list that opens from
 * the initial is where anybody looks for those (the owner, 22 Dec: "make it
 * user-friendly… ready as an SaaS"). It is a details element, so it opens
 * with no script at all; the script only closes it (src/ui/client.ts).
 */
function account(email: string | null): string {
  const face = `width:28px;height:28px;border-radius:50%;background:${C.pill};display:flex;align-items:center;justify-content:center;font-size:${SIZE.secondary};font-weight:600;color:${C.ink};text-decoration:none;cursor:pointer`;
  if (!email) return `<a href="/signin" style="font-size:${SIZE.secondary};font-weight:600;color:${C.ink70};text-decoration:none">Sign in</a>`;
  const row = `display:block;width:100%;box-sizing:border-box;padding:9px 12px;border-radius:7px;font-family:inherit;font-size:${SIZE.secondary};font-weight:500;color:${C.ink};text-decoration:none;text-align:left;background:transparent;border:none;cursor:pointer`;
  return `<details class="acct" style="position:relative">
        <summary aria-label="Your account" title="Your account" style="${face};list-style:none">${initialFor(email)}</summary>
        <div class="acct-menu" style="position:absolute;right:0;top:38px;z-index:20;min-width:210px;padding:6px;border-radius:${RADIUS.card};background:${C.surface};box-shadow:0 12px 32px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.08)">
          <div data-content style="padding:8px 12px 9px;font-size:${SIZE.meta};color:${C.ink45};overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px">${esc(email)}</div>
          <a href="/settings" style="${row}">Settings</a>
          <a href="/manual" style="${row}">How it works</a>
          <form method="POST" action="/auth/signout" style="margin:0"><button type="submit" style="${row};color:${C.ink70}">Sign out</button></form>
        </div>
      </details>`;
}

/**
 * WHAT IS GOING ON, beside the initial (src/background.ts, decision 96): a
 * moving dot and what it is, on every page, only while something is. With
 * more than one it says how many, and opens to the list. Filled in by
 * src/ui/client.ts, which asks again while there is something to say.
 */
function working(): string {
  return `<details id="bar-work" class="acct" hidden style="position:relative">
        <summary style="list-style:none;cursor:pointer;display:flex;gap:8px;align-items:center;padding:8px 6px;font-size:${SIZE.secondary};color:${C.ink70};white-space:nowrap"><span aria-hidden="true" class="way-dot" style="flex:none;width:7px;height:7px;border-radius:50%;background:#6F8CFF"></span><span id="bar-work-says" data-content role="status"></span></summary>
        <div id="bar-work-list" class="acct-menu" data-content style="position:absolute;right:0;top:34px;z-index:20;width:300px;max-width:calc(100vw - 32px);padding:6px;border-radius:${RADIUS.card};background:${C.surface};box-shadow:0 12px 32px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.08)"></div>
      </details>`;
}

/**
 * THE HOME DOWNLOADER, beside it, for a person who has one (src/home-now.ts,
 * decision 104): always there, so that nothing going on is said too. Opens to
 * what it is on, what is next, what has just come and what didn't.
 */
function computer(): string {
  return `<details id="bar-computer" class="acct" hidden style="position:relative">
        <summary style="list-style:none;cursor:pointer;display:flex;gap:8px;align-items:center;padding:8px 6px;font-size:${SIZE.secondary};color:${C.ink70};white-space:nowrap"><span aria-hidden="true" class="pc-dot"></span><span id="bar-computer-says" data-content role="status"></span></summary>
        <div id="bar-computer-list" class="acct-menu pc-menu" data-content></div>
      </details>`;
}

function nav(email: string | null, column: string, here: NavAt): string {
  /*
   * THE BAR IS AS WIDE AS THE PAGE UNDER IT.
   *
   * It was pinned to 960 while the room runs to 1440, so the mark sat a
   * couple of hundred pixels inside the left edge of the content and the
   * avatar nowhere near the right. The prototype's bar is full-bleed with a
   * 24px gutter, and its mark lines up with everything below it. The law is
   * that a page never declares its own width — not that every surface is
   * 960 — so the shell hands the bar the same measure it hands the body.
   */
  return `<div style="border-bottom:1px solid rgba(255,255,255,0.06);position:sticky;top:0;background:rgba(16,16,19,0.86);backdrop-filter:blur(14px);z-index:5;padding:0 ${LAYOUT.gutter}"><div class="bar-row" style="display:flex;align-items:center;width:${column};margin:0 auto;height:52px">
    ${wordmark()}
    ${email ? `<nav class="bar-places" aria-label="Aldershot">${PLACES.map(([id, href, name]) => `<a href="${href}"${id === here ? ` aria-current="page"` : ""}>${name}</a>`).join("")}</nav>` : ""}
    <div class="bar-ends" style="flex:1;display:flex;justify-content:flex-end;align-items:center">
      ${email ? `${computer()}${working()}` : ""}
      ${account(email)}
    </div>
  </div>
  <div style="width:${column};margin:0 auto">${BACK_MARK}</div>
  </div>`;
}

/**
 * Global CSS — transcribed from the prototype's `<helmet><style>` block.
 * Kept as a single constant so scripts/check-fidelity.sh can diff it.
 */
const GLOBAL_CSS = `${BACK_CSS}
/* Border-box everywhere.
   The prototype never needed this because it sizes with flex rather than
   percentages, but the app does use width:100% on padded rows — and under the
   default content-box that adds the padding ON TOP of the 100%, pushing the
   row past its parent. That is what made the editor scroll sideways on a
   phone: a 361px column holding a 393px row. The landing page always had this
   rule in its own <style>; the app shell did not, which is exactly the kind of
   difference that only shows up on a narrow screen. */
*,*::before,*::after{box-sizing:border-box}
/* The font belongs on BODY, not on the page wrapper.
   It was on the wrapper div, and everything positioned outside that div —
   the toast host, the palette, the shortcut sheet, the notification panel,
   the clip picker — fell back to the browser's default serif. The owner
   spotted it on a delete toast: "DJI ... deleted / Undo" in Times, under a
   page set entirely in Instrument Sans. */
body{margin:0;background:${C.canvas};font-family:${FONT.ui};color:${C.ink}}
/* Nothing may push the page sideways. A horizontal scrollbar on a phone is
   never intentional here, and it hides content off the left edge rather than
   merely looking untidy.
   Both values on purpose: "hidden" still creates a scroll container, which
   iOS Safari will sometimes let you drag even with nothing overflowing.
   "clip" is not scrollable at all, and browsers that do not know it ignore the
   second declaration and keep the first.
   (No backticks in this constant -- it is inside a template literal.) */
html,body{overflow-x:hidden;overflow-x:clip}
a{color:${C.ink};text-decoration:none}
a:hover{color:#fff}
::placeholder{color:${C.ink32}}
input,textarea,select{font-family:${FONT.ui}}
*:focus-visible{outline:2px solid ${ACCENT.cyan};outline-offset:2px;border-radius:5px}
[role="button"]{-webkit-tap-highlight-color:transparent;transition:background-color .12s ease, color .12s ease, transform .1s ease, box-shadow .15s ease}
[role="button"]:active{transform:scale(.985)}
a{transition:color .12s ease}
p,div{text-wrap:pretty}
/* The hidden attribute must beat the inline display values this design uses
   throughout, or every toggled element renders on first paint. */
[hidden]{display:none!important}
[data-screen-label]{animation:viewIn .26s cubic-bezier(.2,.7,.3,1) both}
@media (max-width: 720px){ [data-screen-label]{padding-left:16px!important;padding-right:16px!important} }
/* The nav on a phone.
   Wordmark, four surfaces, a search field, a "?" and two icons will not sit on
   one 393px row, so it wrapped into three stacked lines and ate a third of the
   screen before any content. The two that go are the two a phone does not
   want: the search field opens a palette driven by a keyboard shortcut, and
   "?" opens the shortcut list itself. Everything you navigate with stays. */
@media (max-width: 640px){
  #navSearch,#navKeys{display:none!important}
}
/* The keep/drop pill on an unassisted cut.
   It lives here rather than inline because the client toggles it, and the
   client is a String.raw template with no access to the tokens — so JS setting
   colours meant hardcoded hexes, which check-fidelity rightly rejected. JS
   flips one attribute; the colours stay tokens. */
/* Palette and notification rows. Same reason as .seg-pill: the client is a
   String.raw template with no access to the tokens, so anything it colours has
   to be a class here or it becomes an invented hex. */
.pal-row{display:flex;align-items:baseline;gap:10px;padding:10px 18px;cursor:pointer;text-decoration:none}
.pal-row[data-active="1"]{background:${C.pill}}
.pal-title{flex:1;min-width:0;font-size:${SIZE.secondary};color:${C.ink};overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pal-sub{flex:none;font-size:${SIZE.meta};font-family:${FONT.mono};color:${C.ink45}}
.pal-note{padding:14px 18px;font-size:${SIZE.meta};color:${C.ink32}}
.pal-note a{color:${ACCENT.cyan}}
/* The editor's left column.
   Sticky is right on a desktop, where the player sits BESIDE the blocks and
   should stay with whatever you are reading. On a phone the columns stack, so
   sticky pins a full-width video across the top of the screen and leaves a
   sliver of transcript scrolling underneath — the same full-screen editor
   problem, arrived at from a different direction. It scrolls away on narrow
   screens. */
/* The transcript is the point, so it gets the room.
   The aside was up to 400px of a 960px column, and with a thumbnail and an
   always-visible action cluster on every row the words themselves were left
   about 180px — wrapping every three or four words in a product whose whole
   claim is editing by text. */
/* ── The script view ──────────────────────────────────────────────────────
   The same dom as the block view, read differently. Everything the client
   needs is still here — .blk, .w, .blk-strike, the seams — because paintBlock,
   here() and every strike and move branch key off them; what changes is that
   the chrome goes quiet until you are on a line.

   Opacity rather than display, because .blk-actions carries an inline
   display:flex and a rule that fought it would need !important. Quiet is also
   the better behaviour: the controls keep their space, so nothing reflows
   under the cursor when a line becomes the current one.

   Not :hover. A touch screen has none, and this product has already shipped
   controls that did not exist on a phone once. */
#blocks[data-view="script"] .blk-actions,
#blocks[data-view="script"] .blk-why,
#blocks[data-view="script"] .blk-rec { opacity:0; transition:opacity .12s ease }
#blocks[data-view="script"] .blk[data-here="1"] .blk-actions,
#blocks[data-view="script"] .blk[data-here="1"] .blk-why,
#blocks[data-view="script"] .blk[data-here="1"] .blk-rec { opacity:1 }
/* The + collapses to nothing between lines you are only reading. It stays in
   the dom — here() finds the seams either side of the current block by element
   sibling — and comes back to full height on the line you are on. Without this
   every line is 22px apart and the page reads as a list again, which is the
   whole thing the script view exists not to be. */
#blocks[data-view="script"] .seam-open{height:0;overflow:hidden;transition:height .12s ease,opacity .12s ease}
#blocks[data-view="script"] .seam[data-here="1"] .seam-open{height:22px}

/* The line you are on, marked by the one thing a reading view can spare. */
#blocks[data-view="script"] .blk[data-here="1"] { box-shadow:inset 2px 0 0 ${accentBg(ACCENT.green)} }
#blocks[data-view="script"] .blk[data-here="1"] { padding-left:10px }

/* The toggle between the two readings. */
.view-swap{display:flex;gap:2px;padding:2px;border-radius:${RADIUS.button};background:${C.surface}}
.view-swap a{font-size:${SIZE.meta};font-weight:600;padding:5px 10px;border-radius:4px;color:${C.ink45};white-space:nowrap}
.view-swap a[aria-current="page"]{background:${C.pill};color:${C.ink}}

/* ── The editor: a document, and an assistant ──────────────────────────────
   The page used to be a 300px rail of six unrelated controls beside whatever
   space the transcript had left. It is two things now, and each is one thing:
   the words on the left, and on the right the video, the conversation about
   it, and a box to type in.

   The assistant is a full-height column so the composer can sit at its foot
   the way every chat does — that shape is why nobody has to be told what it
   is, which was the whole problem with the search-looking field it replaces.
   Bounded by what is visible (the nav above, the export bar below) and the
   CONVERSATION is the part that scrolls, which is correct: a transcript of
   what you asked is supposed to grow. */
.editor-doc{flex:1 1 440px;min-width:min(320px,100%)}
/* The + between blocks, shown on the seams either side of the block you are
   on. data-here is set by the client when you click, play or strike a row. */
.seam-open{width:22px;height:22px;opacity:0;transition:opacity .12s ease}
.seam[data-here="1"] .seam-open,.seam-open:focus-visible{opacity:1}
.seam-opts:not([hidden]){opacity:1}
/* WIDER THAN FIND, BECAUSE IT MATTERS MORE THAN FIND.
   It was 320px against a 620px document, and the owner's measurement of that
   was the right one: "it is more important than the search, and the search
   gets more real estate". Find is a 45px bar you use when you already know
   the word; this is the thing you edit with. So the column takes 400 and the
   document gives it up — a transcript reads perfectly well at 540. */
.asst{flex:0 1 400px;min-width:min(280px,100%);max-width:min(420px,100%);
  /* Sized so the composer clears the export bar in BOTH scroll states. A
     sticky top only applies once the page has scrolled: before that the
     column starts below the page header, so a height measured from the nav
     alone runs the composer straight under the bar. This is measured from the
     header instead, and check-editor.cjs asserts the two never overlap.

     THIS NUMBER CANNOT BE RIGHT FOR EVERY PAGE, which is why client.ts
     measures it. The column starts wherever the content above it ends, and
     that varies — a longer title, an undo bar, a second rule — so a height
     subtracted from the viewport is only correct for the one header it was
     measured against. It was 240 and the column ran 68px past the bar on a
     page whose header was 13px taller than the one it was tuned on, with
     the composer underneath, which is the exact failure this comment is
     about. The value here is the no-JS fallback and errs short; fitAside in
     client.ts sets the real one on load and on resize.

     AND NO BACKTICKS IN HERE. This block is CSS inside a template literal,
     so a slash-star is not a comment to the parser — it is text, and one
     backtick in it ends the literal and takes the whole stylesheet with it.
     The same rule client.ts carries at the top of the file, on a file
     nobody had written it on. */
  position:sticky;top:calc(88px + var(--way-back,0px));height:calc(100vh - 320px - var(--way-back,0px));min-height:360px;
  display:flex;flex-direction:column;overflow:hidden}
/*
 * ONE SCROLLER FOR THE DIRECTION, AND THE COMPOSER PINNED UNDER IT.
 *
 * Which is what the prototype does — its left column is a single
 * overflow-y:auto with the composer as a sibling outside it — and what this
 * did not. It had three boxes with their own constraints: the rules capped
 * at half the column and scrolling, the Scout row, and the conversation with
 * a 190px basis that never shrank.
 *
 * The argument for the cap was real and is written below. It was that a
 * project with six rules left 125px for the conversation, which is not room
 * for one exchange. But the cure traded one crushed thing for another: the
 * first time a fixture put four rules and a conflicts panel in the pane, the
 * column showed ONE rule card, sliced in half, and the panel that resolves
 * the conflict was the only thing you could read. A rules pane that shows
 * one rule is not a rules pane, and the whole product's claim is that the
 * rules are visible.
 *
 * Both problems came from the same mistake: making the composer's safety the
 * job of every box above it. It is not. The composer is OUTSIDE the scroller
 * now, so nothing above it can reach it, and everything above it can be as
 * tall as it needs to be. The conversation keeps its 190px floor because the
 * floor was never the problem — the floor fighting a cap was.
 *
 * The old reasoning, kept because the measurement in it is still the one
 * that says whether this is right:
 *
 * NO BACKTICKS IN THIS FILE'S COMMENTS: the stylesheet is a template
 * literal and one ends it, taking the whole shell with it. The typechecker
 * catches it in a second, which is the only reason it is a nuisance rather
 * than a bug — client.ts has a gate rule for exactly this because that file
 * is not typechecked at all.
 *
 * scrollbar-width:thin so the bar does not take a column this narrow
 * cannot spare. The cap is on the RULES, not on what sits under them: the
 * Scout card is a sibling of this, not a child, or capping the list would
 * clip the card and draw the conversation over it — which is what the
 * first version did, and it took a screenshot to see.
 */
.asst-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;
  display:flex;flex-direction:column}
.asst-top{flex:none}
.asst-scout{flex:none}
/* The conversation's floor, now that it is safe to have one. Inside the
   scroller nothing it refuses to give up can push the composer anywhere:
   the composer is the scroller's SIBLING. The number is check-editor's,
   measured as two exchanges. */
.asst-talk{flex:none;min-height:190px}
/*
 * THE PLAYER'S OWN COLUMN, in a project.
 *
 * One Take is three columns: direction at 360, the thing itself in the
 * centre, the player at 300. The player used to sit at the top of the
 * direction column, which made the column it shared do two unrelated jobs and
 * left the document whatever width was left over after both.
 *
 * It is sticky for the same reason the direction column is: you scroll the
 * document, and what you are watching has to stay with you. Below 1180 it
 * drops under the document rather than squeezing it, which is where the
 * prototype folds it into a corner player — this is the honest half of that
 * until the corner player exists.
 */
/* The two columns' own box: not there while the player is a third column beside them. */
.editor-cols{display:contents}
.editor-player{flex:0 0 300px;max-width:min(320px,100%);position:sticky;top:calc(88px + var(--way-back,0px))}
/*
 * 1320, NOT 1180. Three columns at 1280 left the transcript about 450px and
 * it wrapped one word per line — the thing being read, made unreadable to
 * keep a player beside it. The breakpoint is where all three actually fit:
 * direction 400, player 300, and enough left for a line of speech.
 */
@media (max-width:1320px){.editor-player{position:static;flex:1 1 100%;max-width:100%;order:3}}
/* And once the player is under them, the columns are a box that ends where they end, so the sticky conversation
   stops there and never lies over the player. Laid out as the row they were in. */
@media (max-width:1320px){.editor-cols{display:flex;flex:1 1 100%;min-width:0;gap:18px;align-items:flex-start;flex-wrap:wrap}}
/*
 * 16:9, BECAUSE THAT IS WHAT THE FOOTAGE IS.
 *
 * This cropped to a fixed band and the owner's verdict was immediate: "the
 * video doesn't look good like that size.. it needs to be 16:9". Right, and
 * the reasoning behind the crop was upside down — it treated the picture as
 * the thing to sacrifice to make the arithmetic work, when the picture is what
 * the product is for. A video editor that shows you a cropped frame is lying
 * about your footage.
 *
 * So the real shape is back, from the file itself: --cut-aspect carries what
 * the proxy pass measured, so a vertical source is drawn vertical instead of
 * being posted into a 16:9 hole.
 *
 * BOUNDED BY HEIGHT, NOT WIDTH, which is the part that makes it fit. Filling
 * the column at 400px wide costs 225px of a 660px column and leaves the
 * conversation 88. The cap is set from the other end instead: the conversation
 * needs room for two exchanges — a question, what it did, and the Show me and
 * Undo under it, twice — which measures about 190px. Everything above it gets
 * what is left, so the video is ~117px tall and 208 wide, centred with air
 * either side. Nothing is cropped and nothing is stretched; it is simply not
 * enormous, and Full is in the bar directly beneath it.
 *
 * This is deliberately NOT the layout answer — that is being drawn properly
 * and decided separately. It is the smallest change that stops the editor
 * showing the wrong picture in the meantime.
 */
.asst-top video{height:clamp(100px,13vh,150px);width:auto;max-width:100%;
  aspect-ratio:var(--cut-aspect,16/9);object-fit:contain;margin:0 auto}
/* THE PLAYER HAS A COLUMN OF ITS OWN NOW, and the size above went with the old one: a video wider than the column ran past the edge of the page and
   under the title row (30 Dec 2026, found looking at pictures over a cut). It fills the column in its own shape, and a tall one stops at the window. */
.editor-player #cut-video{width:100%;height:auto;max-height:62vh;aspect-ratio:var(--cut-aspect,16/9);object-fit:contain}
/* The newest turn sits nearest the box you typed it into, the way every
   conversation does — and it means one opening line does not float in the
   middle of a column of nothing. */
.asst-talk{justify-content:flex-end;margin-top:auto}
/* On a narrow screen the columns stack, and a column pinned to the viewport
   height in a stack is a scroll trap. It becomes an ordinary block. */
@media (max-width: 860px){
  .asst{position:static;max-width:100%;height:auto}
  /* A capped box that cannot scroll is not capped: its turns ran out of its
     top, over the Scout card and whatever is offered above it (photographed
     at 390 wide, 10 Dec). So where it is capped it scrolls, from the top so
     the first turn can be reached; the client opens it on the newest. */
  .asst-talk{max-height:340px;overflow-y:auto;justify-content:flex-start}
  /* And with nothing said yet it has no floor to hold: the floor was 150px of nothing between its one line and the
     buttons under it (photographed at 390 wide, 22 Dec). Pinned, the floor stays: the room is there either way. */
  .asst-talk-quiet{min-height:0}
}
/* A LINE OF THE CUT ON A PHONE. The row is picture, words, actions, and the
   actions never shrink: at 390 wide they took 250px and the words got 60, so
   every word of a line sat on a row of its own and one line of the cut was
   300px tall (measured on the kitchen fixture, 3 Dec). Below 640 the actions
   go under the words, on a row of their own that may wrap. The Words lens
   positions its actions over the line's end, and is left alone. */
@media (max-width: 640px){
  .blk{flex-wrap:wrap}
  .blk > .blk-actions:not([style*="position:absolute"]){flex:1 1 100%!important;flex-wrap:wrap;row-gap:6px}
}
/* AND AT ANY WIDTH, for the same arithmetic. At 1440 the row gave the actions 330px, a third of it to "Make a short",
   which is invisible until the line is hovered, and the words 140: a ten-word line ran to five rows with 200px of
   nothing beside it (photographed 22 Dec). The design's line is its words across the whole row and what you can do
   with it under them, at the right (design/canvas/Cut.dc.html, rendered). */
.blk{flex-wrap:wrap}
.blk > .blk-actions:not([style*="position:absolute"]){flex:1 1 100%!important;flex-wrap:wrap;row-gap:6px;justify-content:flex-end}
/* On a phone the player is first, as the design has it: under fourteen lines of a cut, nobody found it. */
@media (max-width: 860px){.editor-player{order:-1}}
/* A SHORT WINDOW, which is the same trap by the other axis.
   Pinned to the viewport a 720px-tall screen leaves the column 480px, and the
   verbs and the composer want 280 of it — the conversation measured 37px,
   which is not a conversation. So below that the column stops being pinned
   and becomes an ordinary block the PAGE scrolls, exactly what it already
   does when the columns stack. Losing the pinned composer is much the cheaper
   of the two prices. */
@media (min-width: 861px) and (max-height: 820px){
  .asst{position:static;height:auto}
  .asst-talk{max-height:300px;overflow-y:auto;justify-content:flex-start}
  .asst-talk-quiet{min-height:0}
}
/*
 * THE FILM, ITS CONVERSATION AND ITS PLAYER (src/ui/pages/film.ts,
 * film-talk.ts, film-player.ts).
 *
 * The canvas's Studio: the conversation on the left, the film in the middle,
 * what's playing now on the right. The conversation is pinned to the window,
 * its lines scroll and the box stays under them, the same arrangement as the
 * editor's column above; the player is pinned beside the film. Their own
 * class names, because client.ts binds behaviour to the editor's.
 *
 * Narrower, the player goes over the film; on a phone everything stacks —
 * player, film, conversation — and nothing is pinned, for the scroll trap
 * the editor's column describes. No backticks in here either.
 */
.film-room{display:grid;gap:28px 32px;align-items:start;grid-template-columns:320px minmax(0,760px) minmax(280px,380px);grid-template-areas:"talk main now"}
.film-talk{grid-area:talk}
.film-main{grid-area:main;min-width:0}
/* A shot's row in the film's list (src/ui/pages/film.ts): its frame, small, and the row the player is on, lit. */
.film-thumb>svg,.film-thumb>video,.film-thumb>img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}
/* A film's card on Projects shows one of its own shots (src/ui/pages/home-projects.ts). */
.proj-frame{display:block;width:100%;height:100%}
.proj-frame>svg,.proj-frame>video{display:block;width:100%;height:100%;object-fit:cover}
.film-here{margin-left:8px;padding:1px 7px;border-radius:999px;background:rgba(236,236,241,0.12);color:#ECECF1;font-size:11px;font-weight:600;white-space:nowrap}
.film-lenses{overflow-x:auto;scrollbar-width:none}
/* THE STORYBOARD (src/ui/pages/film.ts): a rail of times down the left, a picture, and what is heard over it. */
.sb{position:relative}
.sb::before{content:"";position:absolute;left:21px;top:14px;bottom:14px;width:1px;background:rgba(236,236,241,0.12)}
.sb-card{position:relative;display:grid;grid-template-columns:44px minmax(0,min(44%,440px)) minmax(0,1fr);padding:14px 14px 14px 0;border-radius:16px;scroll-margin:120px 0}
.sb-card+.sb-card{margin-top:4px}
.sb-at{position:relative;padding-top:24px;text-align:center;font-size:12px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)}
.sb-at::before{content:"";position:absolute;left:17px;top:5px;width:9px;height:9px;border-radius:50%;background:#101013;box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.32)}
.sb-pic{min-width:0;padding-right:22px}
.sb-frame{position:relative;display:block;aspect-ratio:16/9;border-radius:10px;overflow:hidden;background:rgba(0,0,0,0.5);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.07);cursor:pointer}
.sb-frame>canvas{position:absolute;inset:0;width:100%;height:100%}
.sb-frame>canvas[hidden]{display:none}
.sb-len{position:absolute;right:8px;bottom:8px;padding:2px 7px;border-radius:6px;background:rgba(0,0,0,0.62);font-size:12px;font-weight:500;font-variant-numeric:tabular-nums;color:#ECECF1}
.sb-slot{aspect-ratio:16/9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:12px;text-align:center;border-radius:10px;border:1.5px dashed rgba(236,236,241,0.26);background:repeating-linear-gradient(135deg,rgba(255,255,255,0.018) 0 10px,transparent 10px 20px)}
.sb-says{min-width:0;align-self:center}
.sb-line{display:grid;grid-template-columns:34px minmax(0,1fr);column-gap:14px;align-items:start;padding:12px 8px;margin:0 -8px;border-radius:10px;cursor:pointer;scroll-margin:120px 0}
.sb-line+.sb-line{box-shadow:0 -1px 0 rgba(255,255,255,0.06)}
.sb-mark{display:grid;place-items:center;width:34px;height:34px;border-radius:50%}
.sb-words{min-width:0;padding-top:4px;font-size:18px;line-height:1.42;letter-spacing:-0.008em;text-wrap:pretty}
.sb-line[data-kind=clip] .sb-words,.sb-line[data-kind=recording] .sb-words{font-size:16px;line-height:1.5}
.sb-under{grid-column:2;display:flex;align-items:center;gap:12px;min-width:0;min-height:22px;margin-top:8px}
.sb-line[data-kind=quiet],.sb-line[data-kind=clip]:not(:has(.sb-words)){padding-top:6px;padding-bottom:6px}
.sb-line[data-kind=quiet] .sb-under,.sb-line[data-kind=clip]:not(:has(.sb-words)) .sb-under{margin-top:0}
.sb-strip{flex:1 1 auto;min-width:0;max-width:220px;height:22px;display:flex;align-items:center;gap:2px;overflow:hidden}
.sb-strip i{flex:1 1 2px;min-width:1px;max-width:3px;border-radius:1px;background:currentColor}
.sb-line:hover{background:rgba(236,236,241,0.04)}
.sb-card:has(.film-shot.now){background:#17171B;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.07),0 18px 50px rgba(0,0,0,0.35)}
.sb-card:has(.film-shot.now) .sb-at{color:#ECECF1;font-weight:600}
.sb-card:has(.film-shot.now) .sb-at::before{background:#ECECF1;box-shadow:0 0 0 5px rgba(236,236,241,0.13)}
.sb-card:has(.film-shot.now) .sb-frame{box-shadow:0 0 0 2px #ECECF1}
/* A shot open beside the film (decision 72): the storyboard on the left, and on the right the player with the shot's own page under it. The conversation comes with it (decision 84): under the player, or behind a switch in the panel. */
.film-room.shot-open,.film-room.film-board.shot-open{grid-template-columns:minmax(0,1fr) minmax(440px,560px);grid-template-areas:"main now"}
.film-room.shot-wide .film-now{display:flex;flex-direction:column;height:calc(100vh - 104px);min-height:520px}
.film-room.shot-wide .film-now>*{flex:none}
.film-room.shot-wide .film-now>.film-talk{flex:1 1 auto;position:static;height:auto;min-height:200px;margin-top:16px}
.shot-drawer>.film-talk{display:none;position:static;flex:1 1 auto;height:auto;min-height:0;padding:14px}
.shot-drawer.talk-on>.film-talk{display:flex}
.shot-drawer.talk-on>iframe{display:none}
.shot-tabs{display:flex;gap:4px;margin-right:auto}
.shot-tabs>button{font-family:inherit;font-size:12px;font-weight:600;padding:5px 10px;border:none;border-radius:7px;background:transparent;color:rgba(236,236,241,0.6);cursor:pointer}
.shot-tabs>button[aria-pressed=true]{background:rgba(236,236,241,0.1);color:#ECECF1}
.shot-drawer{min-height:0;display:flex;flex-direction:column;border-radius:14px;overflow:hidden;background:#101013;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.1),0 18px 50px rgba(0,0,0,0.35)}
/* Under the player, where the window has room for two columns: the player keeps its picture and its buttons, and what the shot says and where it is are in the panel and on the storyboard. */
.film-room.shot-open:not(.shot-wide) .film-now{display:flex;flex-direction:column;height:calc(100vh - 104px);min-height:520px}
.film-room.shot-open:not(.shot-wide) .film-now>*{flex:none}
.film-room.shot-open:not(.shot-wide) .film-now .now-theatre{width:min(100%,380px,calc((100vh - 470px) * 1.78));min-width:220px;margin:0 auto}
.film-room.shot-open:not(.shot-wide) .film-now>div:has(>.now-words),.film-room.shot-open:not(.shot-wide) .film-now>div:has(>.now-pos){display:none!important}
.film-room.shot-open .film-now>.sb-stands{display:none}
.film-room.shot-open:not(.shot-wide) .film-now>.shot-drawer{flex:1 1 auto;margin-top:14px}
/* In a column of its own, the height of the window, where there is room for three: storyboard, player, shot. */
.film-room.shot-open.shot-wide,.film-room.film-board.shot-open.shot-wide{grid-template-columns:minmax(0,1fr) 300px minmax(420px,500px);grid-template-areas:"main now shot"}
.film-room.shot-wide>.shot-drawer{grid-area:shot;position:sticky;top:calc(88px + var(--way-back,0px));height:calc(100vh - 104px - var(--way-back,0px));min-height:420px}
.shot-drawer-bar{flex:none;display:flex;gap:14px;align-items:center;justify-content:flex-end;padding:7px 10px 7px 16px;background:#17171B;border-bottom:1px solid rgba(255,255,255,0.06)}
.shot-drawer-bar>span{margin-right:auto;font-size:12px;font-weight:600;color:rgba(236,236,241,0.7)}
.shot-drawer-bar>a{font-size:12px;color:rgba(236,236,241,0.6);text-decoration:none}
.shot-drawer-bar>a:hover{color:#ECECF1}
.shot-drawer-bar>button{font-family:inherit;font-size:12px;font-weight:600;padding:5px 12px;border-radius:8px;border:none;cursor:pointer;color:#ECECF1;background:transparent;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.2)}
.shot-drawer-bar>button:hover{box-shadow:inset 0 0 0 1px rgba(236,236,241,0.5)}
.shot-drawer>iframe{flex:1 1 auto;min-height:0;width:100%;border:0;display:block;background:#101013}
.sb-card.shot-on{background:#17171B;box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.55)}
.film-shot.shot-on{background:rgba(236,236,241,0.08)}
/* The shot's page as that panel: one column, and no still where the player above it is the picture. */
.shot-room[data-panel]{display:block}
.shot-room[data-panel] .shot-top{margin-top:14px;grid-template-columns:minmax(0,1fr)}
.shot-room[data-panel] .shot-title{display:none}
.shot-room[data-panel] .shot-head{align-items:center}
.shot-room[data-panel] .shot-head>span[data-content]:not(.shot-title){font-size:13px;color:rgba(236,236,241,0.7)}
.shot-room[data-panel] .shot-see[hidden]{display:none}
/* The shot's page (decision 71): the film's shots beside it, what the shot needs first, how it is made as a list of rows. */
.shot-room{display:grid;grid-template-columns:264px minmax(0,780px);gap:0 40px;justify-content:center;align-items:start}
.shot-film{position:sticky;top:calc(84px + var(--way-back,0px));max-height:calc(100vh - 108px - var(--way-back,0px));overflow-y:auto;display:flex;flex-direction:column;gap:2px;padding-right:6px;scrollbar-width:thin;scrollbar-color:rgba(236,236,241,0.14) transparent}
.shot-film>a[data-back]{padding:0 8px 12px;font-size:13px;color:rgba(236,236,241,0.7);text-decoration:none}
.shot-film>a[data-back]:hover{color:#ECECF1}
.shot-act{padding:12px 8px 6px;font-size:12px;color:rgba(236,236,241,0.6)}
.shot-film>a[data-shot]{display:grid;grid-template-columns:72px minmax(0,1fr);gap:11px;align-items:center;padding:7px 8px;border-radius:10px;color:#ECECF1;text-decoration:none}
.shot-film>a[data-shot]:hover{background:rgba(255,255,255,0.04)}
.shot-film>a[data-shot][aria-current]{background:rgba(255,255,255,0.07);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.09)}
.shot-th{position:relative;display:block;aspect-ratio:16/9;border-radius:6px;overflow:hidden;background:rgba(0,0,0,0.5);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.07)}
.shot-th[data-gap]{background:transparent;box-shadow:none;border:1.5px dashed rgba(236,236,241,0.28);box-sizing:border-box}
/* Over the same picture as the shot above it: a line down from that picture, and no second copy of it. */
.shot-th[data-same]{position:relative;aspect-ratio:auto;align-self:stretch;overflow:visible;background:none;box-shadow:none}
.shot-th[data-same]::before{content:"";position:absolute;left:50%;top:-14px;bottom:0;width:2px;margin-left:-1px;border-radius:2px;background:rgba(236,236,241,0.22)}
.shot-film>a[aria-current] .shot-th[data-same]::before{background:#ECECF1}
/* Words as a small picture: from their first word, as many lines as fit. */
.shot-th>span[data-content]{display:-webkit-box!important;-webkit-line-clamp:3;-webkit-box-orient:vertical;height:auto!important;margin:5px 5px 0;padding:0!important;font-size:8px!important;line-height:1.3!important;text-align:left!important}
.shot-li{min-width:0;display:block}
.shot-li>span:first-child{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12.5px;line-height:1.35;color:rgba(236,236,241,0.7)}
.shot-film>a[aria-current] .shot-li>span:first-child{color:#ECECF1}
.shot-li>span:last-child{display:flex;gap:6px;align-items:center;margin-top:3px;font-size:11.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)}
.shot-li i{width:6px;height:6px;border-radius:50%;background:#E06A6A}
.shot-panel{min-width:0}
.shot-hop{margin-left:auto;display:flex;gap:8px}
.shot-hop>a{font-size:13px;padding:6px 12px;border-radius:8px;background:#17171B;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);color:rgba(236,236,241,0.7);text-decoration:none}
.shot-hop>a:hover{color:#ECECF1;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14)}
.shot-top{margin-top:16px;display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:20px 26px;align-items:start}
.shot-job{min-width:0;padding-top:2px}
.shot-job-head{display:flex;gap:10px;align-items:center;font-size:20px;line-height:1.25;font-weight:600;letter-spacing:-0.018em}
.shot-ok{flex:none;width:18px;height:18px;border-radius:50%;background:#5EC98F;position:relative}
.shot-ok::after{content:"";position:absolute;left:6px;top:3.5px;width:4px;height:8px;border:solid #0E0E11;border-width:0 2px 2px 0;transform:rotate(42deg)}
.shot-ways{margin-top:12px;display:flex;flex-direction:column;gap:6px}
.shot-ways>a{display:block;padding:10px 13px;border-radius:11px;background:#17171B;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);color:#ECECF1;text-decoration:none;transition:box-shadow .12s,background .12s}
.shot-ways>a:hover{box-shadow:inset 0 0 0 1px rgba(255,255,255,0.18)}
.shot-ways>a>span:first-child{display:block;font-size:14px;font-weight:600}
.shot-ways>a>span:last-child{display:block;margin-top:1px;font-size:12px;line-height:1.4;color:rgba(236,236,241,0.6)}
.shot-ways>a[aria-current]{background:#ECECF1;color:#0E0E11;box-shadow:none}
.shot-ways[data-second]>a[aria-current]{background:#17171B;color:#ECECF1;box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.6)}
.shot-ways[data-second]>a[aria-current]>span:last-child{color:rgba(236,236,241,0.6)}
.shot-bring:not(:has([data-bring-body]:not([hidden]))):not(:has(>:not([data-bring-body]))){display:none}
.shot-ways>a[aria-current]>span:last-child{color:rgba(14,14,17,0.62)}
.shot-bring{margin-top:20px;padding:2px 18px 18px;border-radius:14px;background:rgba(255,255,255,0.025);box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06)}
.shot-bring [data-bring-body]>:first-child,.shot-bring[data-on-shot]>:first-child{border-top:none!important;margin-top:0!important;padding-top:16px!important}
.shot-see[data-gap]{background:transparent!important;box-shadow:none!important;border:1.5px dashed rgba(236,236,241,0.28);box-sizing:border-box}
.shot-bring [data-bring-body][hidden]{display:none}
.shot-made-head{margin-top:30px;font-size:12px;color:rgba(236,236,241,0.6)}
.shot-rows{margin-top:8px;border-radius:14px;background:#17171B;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.06);overflow:hidden}
.shot-rows>details+details{border-top:1px solid rgba(255,255,255,0.06)}
.shot-rows>details>summary{display:grid;grid-template-columns:104px minmax(0,1fr) auto;gap:14px;align-items:start;padding:13px 16px;cursor:pointer;list-style:none}
.shot-rows>details>summary::-webkit-details-marker{display:none}
.shot-rows>details>summary:hover{background:rgba(255,255,255,0.025)}
.shot-k{font-size:13px;line-height:1.5;color:rgba(236,236,241,0.6)}
.shot-v{min-width:0;font-size:14px;line-height:1.5}
.shot-val{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:600}
.shot-sub{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-top:1px;font-size:12.5px;color:rgba(236,236,241,0.7)}
.shot-why{display:flex;gap:8px;align-items:baseline;margin-top:7px;font-size:12.5px;line-height:1.5;color:rgba(236,236,241,0.7)}
.shot-why>i{flex:none;width:7px;height:7px;border-radius:50%;transform:translateY(-1px)}
.shot-ch{font-size:12.5px;line-height:1.6;padding:1px 10px;border-radius:99px;color:rgba(236,236,241,0.7);box-shadow:inset 0 0 0 1px rgba(236,236,241,0.16)}
.shot-rows>details>summary:hover .shot-ch{color:#ECECF1;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.4)}
.shot-rows>details[open]>summary .shot-ch{visibility:hidden}
.shot-rows>details[open]>summary .shot-sub,.shot-rows>details[open]>summary .shot-val{-webkit-line-clamp:unset}
.shot-in{padding:2px 16px 18px 134px}
.shot-in>:first-child{margin-top:0!important}
.shot-panel>details:is([data-other],[data-over]){margin-top:22px}
.shot-panel>details:is([data-other],[data-over])>summary{display:inline-block;list-style:none;cursor:pointer;font-size:13px;font-weight:600;padding:9px 16px;border-radius:10px;color:#ECECF1;box-shadow:inset 0 0 0 1px rgba(236,236,241,0.32)}
.shot-panel>details:is([data-other],[data-over])>summary::-webkit-details-marker{display:none}
.shot-panel>details:is([data-other],[data-over])[open]>summary{box-shadow:none;padding-left:0;color:rgba(236,236,241,0.6)}
@media (max-width:1080px){
  .shot-room{grid-template-columns:minmax(0,1fr)}
  .shot-film{position:static;max-height:none;flex-direction:row;align-items:center;overflow-x:auto;overflow-y:hidden;gap:6px;padding:0 0 12px;margin-bottom:8px}
  .shot-film>a[data-back]{flex:none;padding:0 10px 0 0}
  .shot-act{display:none}
  .shot-film>a[data-shot]{flex:none;display:block;width:84px;padding:4px}
  .shot-li{display:none}
  .shot-film>a[data-shot]:has([data-same]){width:36px}
  .shot-th[data-same]{height:43px}
  .shot-th[data-same]::before{left:-6px;right:2px;top:50%;bottom:auto;width:auto;height:2px;margin:0}
}
@media (max-width:720px){
  .shot-top{grid-template-columns:minmax(0,1fr)}
  .shot-rows>details>summary{grid-template-columns:minmax(0,1fr) auto}
  .shot-k{grid-column:1/-1;margin-bottom:-10px}
  .shot-in{padding-left:16px}
  .shot-bring{padding:2px 12px 14px}
}
.sb-card:has(.film-shot.now) .film-shot.now{background:rgba(236,236,241,0.06)}
.sb-stands{margin-top:18px;padding:16px;border-radius:14px;background:#17171B;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.07)}
.sb-ladder{position:relative;display:grid;grid-template-columns:repeat(3,1fr);margin-bottom:14px}
.sb-ladder::before{content:"";position:absolute;left:16.66%;right:16.66%;top:6px;height:2px;border-radius:1px;background:rgba(236,236,241,0.12)}
.sb-ladder span{position:relative;padding-top:22px;text-align:center;font-size:12.5px;color:rgba(236,236,241,0.5)}
.sb-ladder span::before{content:"";position:absolute;left:50%;top:0;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#17171B;box-shadow:inset 0 0 0 2px rgba(236,236,241,0.32)}
.sb-ladder span.past{color:rgba(236,236,241,0.7)}
.sb-ladder span.past::before{background:rgba(236,236,241,0.7);box-shadow:none}
.sb-ladder span.on{color:#ECECF1;font-weight:600}
.sb-ladder span.on::before{background:#ECECF1;box-shadow:0 0 0 5px rgba(236,236,241,0.12)}
.sb-pips{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;width:44px}
.sb-pips i{display:block;height:6px;border-radius:2px}
/* THE SCRIPT LENS (src/ui/pages/film-lenses.ts): the same cards, words first. The lines are the page; the picture each is said over is small in the margin, with a bar down the lines it covers. */
.sb-script{max-width:860px}
.sb-script::before{display:none}
.sb-script .sb-card{grid-template-columns:minmax(0,1fr) 176px;grid-template-rows:auto 1fr;grid-template-areas:"says at" "says pic";column-gap:38px;padding:8px 10px 8px 8px;border-radius:14px}
.sb-script .sb-card::after{content:"";position:absolute;top:10px;bottom:10px;right:203px;width:3px;border-radius:2px;background:rgba(236,236,241,0.12)}
.sb-script .sb-says{grid-area:says;align-self:start}
.sb-script .sb-at{grid-area:at;padding:8px 0 6px;text-align:left}
.sb-script .sb-at::before{display:none}
.sb-script .sb-pic{grid-area:pic;padding:0 0 8px;align-self:start;position:sticky;top:calc(96px + var(--way-back,0px))}
.sb-script .sb-words{font-size:21px;line-height:1.42}
.sb-script .sb-line[data-kind=clip] .sb-words,.sb-script .sb-line[data-kind=recording] .sb-words{font-size:18px}
.sb-script .sb-len{right:5px;bottom:5px;font-size:11px;padding:1px 5px}
.sb-script .sb-slot{padding:8px;gap:8px}
.sb-script .sb-card:has(.film-shot.now)::after{background:#ECECF1}
.sb-script .sb-card:has(.film-shot.now){box-shadow:inset 0 0 0 1px rgba(255,255,255,0.07)}
/* THE TIMELINE LENS (src/ui/pages/film-timeline.ts): the film's name, then the player with the line that is on beside it, then the strip the width of the page. */
.film-room.film-time{grid-template-columns:288px minmax(0,1fr);grid-template-areas:"main main" "talk now" "tracks tracks"}
.film-tracks{grid-area:tracks;min-width:0}
.film-time .film-now{position:static;display:grid;grid-template-columns:minmax(0,560px) minmax(240px,1fr);column-gap:30px;align-content:start}
.film-time .film-now>*{grid-column:1;min-width:0}
.film-time .film-now>.tl-side{grid-column:2;grid-row:1/span 40;align-self:start}
.film-time .film-talk{position:static;height:auto;min-height:0}
.film-time .film-talk-scroll{max-height:300px}
.tl-side .sb-stands{margin-top:22px}
.tl-line{display:none}
.tl-line.is-now{display:block}
.tl-big{margin:8px 0 12px;font-size:28px;line-height:1.24;letter-spacing:-0.02em;font-weight:500;text-wrap:pretty}
.tl-scroll{overflow-x:auto;overflow-y:hidden;scrollbar-width:thin;margin:0 -12px;padding:0 12px 6px}
.tl-in{position:relative;cursor:pointer}
.tl-ruler{position:relative;height:22px;font-size:11.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.6)}
.tl-ruler span{position:absolute;top:0;padding-left:5px}
.tl-ruler i{position:absolute;bottom:0;width:1px;height:5px;background:rgba(236,236,241,0.32)}
.tl-ruler i:has(+span){height:14px}
.tl-lab{position:sticky;left:0;display:inline-block;margin:8px 0 5px;font-size:12px;color:rgba(236,236,241,0.6)}
.tl-film{position:relative;height:78px}
.tl-tile{position:absolute;top:0;bottom:0;box-sizing:border-box;border-radius:7px;overflow:hidden;background:#1C1C21;border-left:1.5px solid #101013;border-right:1.5px solid #101013;container-type:inline-size}
.tl-under{position:absolute;inset:0}
.tl-under>svg,.tl-under>img,.tl-under>video{width:100%;height:100%;object-fit:cover}
.tl-frames{position:absolute;inset:0;display:flex}
.tl-frames canvas{flex:none;height:100%;width:auto;aspect-ratio:16/9}
.tl-frames canvas[hidden]{display:none}
.tl-frames canvas+canvas{box-shadow:-1px 0 0 rgba(0,0,0,0.6)}
.tl-gap{display:grid;place-items:center;background:repeating-linear-gradient(135deg,rgba(255,255,255,0.02) 0 10px,transparent 10px 20px);border:1.5px dashed rgba(236,236,241,0.28)}
@container (max-width:120px){.tl-gap [data-add]{display:none}}
.tl-tile .film-shot{position:absolute;bottom:0;height:3px;background:transparent}
.tl-tile .film-shot.now{background:#ECECF1}
.tl-tile:has(.film-shot.now){box-shadow:inset 0 0 0 2px #ECECF1}
.tl-voice{position:relative;height:44px}
.tl-v{position:absolute;top:0;bottom:0;box-sizing:border-box;display:flex;align-items:center;gap:5px;padding:0 6px;border-radius:7px;overflow:hidden;border-left:1.5px solid #101013;border-right:1.5px solid #101013}
.tl-v .sb-strip{max-width:none}
.tl-v[data-kind=line]{background:rgba(245,70,81,0.08);box-shadow:inset 0 0 0 1.5px rgba(245,70,81,0.6);color:rgba(245,70,81,0.9)}
.tl-v[data-kind=line]::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:#F54651}
.tl-v[data-kind=recorded]{background:rgba(79,153,249,0.14);color:#4F99F9}
.tl-v[data-kind=clip],.tl-v[data-kind=recording]{background:rgba(60,222,147,0.1);color:#3CDE93}
.tl-v.is-now{outline:2px solid #ECECF1;outline-offset:-2px}
.tl-head{position:absolute;top:16px;bottom:0;left:0;width:2px;margin-left:-1px;border-radius:1px;background:#ECECF1;pointer-events:none;z-index:3}
.tl-head::before{content:"";position:absolute;left:-5px;top:-4px;width:12px;height:12px;border-radius:3px 3px 6px 6px;background:#ECECF1}
.tl-bar{display:flex;align-items:center;gap:10px;min-height:32px;margin-bottom:8px;font-size:13px;line-height:1.4;color:rgba(236,236,241,0.7)}
.tl-zoom{margin-left:auto;display:flex;gap:6px;flex:none}
.tl-cut{position:absolute;top:0;bottom:0;overflow:hidden;border-left:1.5px solid #101013}
.tl-cut:first-child{border-left:none}
.tl-cut>video,.tl-cut>img,.tl-cut>svg{width:100%;height:100%;object-fit:cover}
.tl-cut{container-type:inline-size}
@container (min-width:220px){.tl-under>video,.tl-cut>video{object-fit:contain!important;object-position:left center!important;background:none!important}}
.tl-word{position:absolute;top:0;bottom:0;display:flex;align-items:center;padding-left:4px;border-left:1px solid rgba(236,236,241,0.22);font-size:12.5px;line-height:1;color:rgba(236,236,241,0.85);white-space:nowrap;pointer-events:none}
.tl-v.tl-worded>*,.tl-v.tl-worded::before{visibility:hidden}
.tl-pull{position:absolute;top:0;bottom:0;z-index:4;pointer-events:none}
.tl-pull[hidden]{display:none}
.tl-pull button{position:absolute;top:0;bottom:0;width:22px;margin:0 0 0 -11px;padding:0;border:none;background:none;cursor:ew-resize;pointer-events:auto;touch-action:none}
.tl-pull button::before{content:"";position:absolute;left:7px;width:8px;top:0;bottom:0;border-radius:4px;background:#ECECF1}
.tl-pull button::after{content:"";position:absolute;left:10px;width:2px;top:50%;height:18px;margin-top:-9px;border-radius:1px;background:#101013}
.tl-pull button[data-edge=join]::before{left:9.5px;width:3px}
.tl-pull button[data-edge=join]::after{left:5px;width:12px;height:12px;margin-top:-6px;border-radius:50%;background:#8FB4FF}
.tl-pull button:focus-visible{outline:2px solid #ECECF1;outline-offset:1px;border-radius:5px}
.tl-slide{position:absolute;inset:0;pointer-events:auto;cursor:grab}
.tl-slide:active{cursor:grabbing}
.tl-tip{position:absolute;bottom:calc(100% + 6px);transform:translateX(-50%);padding:5px 9px;border-radius:7px;background:#ECECF1;color:#101013;font-size:12.5px;font-weight:600;line-height:1.3;white-space:nowrap;pointer-events:none}
.tl-pulling,.tl-pulling *{user-select:none;-webkit-user-select:none}
.tl-peek{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000;z-index:3}
.tl-in:has(.tl-tip){z-index:5}
@media (max-width:1100px){
  .film-time .film-now{display:block;max-width:none}
  .film-time .tl-side{margin-top:18px}
}
@media (max-width:900px){
  .film-room.film-time{grid-template-columns:minmax(0,1fr);grid-template-areas:"main" "now" "tracks" "talk"}
  .tl-big{font-size:23px}
}
/* The room gives the storyboard the width the other lenses hold back. */
.film-room.film-board{grid-template-columns:288px minmax(0,1fr) minmax(280px,330px)}
@media (max-width:640px),(min-width:901px) and (max-width:1060px){
  .sb-script .sb-card{display:grid;grid-template-columns:minmax(0,1fr) 88px;column-gap:20px;padding:8px 12px;margin:0 -12px}
  .sb-script .sb-card::after{right:108px}
  .sb-script .sb-at{padding:6px 0 4px}
  .sb-script .sb-pic{padding:0}
  .sb-script .sb-pic>div:not(.sb-frame):not(.sb-slot),.sb-script .sb-pic>a{display:none!important}
  .sb-script .sb-slot{aspect-ratio:auto;padding:8px 3px;gap:6px}
  .sb-script .sb-slot>span:first-child,.sb-script .sb-slot a+a{display:none!important}
  .sb-script .sb-slot a{padding:6px 6px!important;font-size:11.5px!important;white-space:nowrap}
  .sb-script .sb-words{font-size:18px}
  .sb-script .sb-line[data-kind=clip] .sb-words,.sb-script .sb-line[data-kind=recording] .sb-words{font-size:16px}
  .sb::before{display:none}
  .sb-card{display:block;padding:14px 12px;margin:0 -12px}
  .sb-at{padding:0 0 8px;text-align:left}
  .sb-at::before{display:none}
  .sb-pic{padding:0 0 4px}
  .sb-words{font-size:17px}
}
.film-now{grid-area:now;position:sticky;top:calc(88px + var(--way-back,0px))}
/* The bar's places, and Home (src/ui/pages/projects.ts). */
.bar-row{gap:22px}
.bar-ends{gap:18px}
.acct summary::-webkit-details-marker{display:none}
.acct-menu a:hover,.acct-menu button:hover{background:rgba(236,236,241,0.07)}
.bar-places{display:flex;gap:4px;align-items:center}
.bar-places a{font-size:13px;font-weight:500;padding:7px 11px;border-radius:7px;color:rgba(236,236,241,0.6);text-decoration:none;white-space:nowrap}
.bar-places a:hover{color:#ECECF1}
.bar-places a[aria-current]{color:#ECECF1;font-weight:600;background:rgba(236,236,241,0.08)}
.proj-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:18px}
.proj-card{position:relative;border-radius:14px;min-width:0;transition:filter .15s}
.proj-card:hover{filter:brightness(1.1)}
.proj-card{display:flex;flex-direction:column}
.proj-card>a{flex:1;display:flex;flex-direction:column;box-sizing:border-box;padding:10px;border-radius:14px}
.proj-face{display:block;aspect-ratio:16/9;border-radius:8px;overflow:hidden}
.proj-face>img{display:block}
.proj-face>[data-under],.proj-face>[data-under]>svg{display:block;width:100%;height:100%}
.proj-face img,.proj-face video{width:100%;height:100%;object-fit:cover}
.proj-rec{padding:0 16px 16px}
.proj-rec a{display:inline-flex;align-items:center;gap:9px;padding:9px 14px;border-radius:8px;background:rgba(236,236,241,0.08);color:#ECECF1;font-size:14px;font-weight:600;text-decoration:none}
.proj-rec a:hover{background:rgba(236,236,241,0.14)}
.proj-rec i{width:9px;height:9px;border-radius:50%;background:${ACCENT.red}}
.proj-says{display:block;padding:14px 6px 8px;min-width:0}
.proj-name{display:block;font-size:19px;line-height:1.2;font-weight:600;letter-spacing:-0.01em;overflow-wrap:anywhere;text-wrap:balance}
.proj-tag{display:inline-block;margin-bottom:8px;padding:3px 9px;border-radius:6px;font-size:12px;font-weight:600}
.proj-menu{position:absolute;right:16px;top:16px;z-index:2;border-radius:7px;background:rgba(11,11,14,0.66)}
.proj-big>a{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);gap:26px;align-items:center;padding:14px}
.proj-big .proj-says{padding:6px 18px 6px 0}
.proj-big .proj-name{font-size:32px;line-height:1.1}
.proj-go{display:inline-block;margin-top:18px;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:600}
@media (max-width: 760px){.proj-big>a{display:flex;gap:0;padding:10px;align-items:stretch}.proj-big .proj-says{padding:14px 6px 8px}.proj-big .proj-name{font-size:26px}}
.start-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
/* Material (src/ui/pages/material.ts): the box, the pieces, and the script or the open piece beside them. */
.mat-cols{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:32px;margin-top:22px;align-items:start}
.mat-side{position:sticky;top:calc(76px + var(--way-back,0px));max-height:calc(100vh - 96px - var(--way-back,0px));overflow-y:auto;border-radius:14px;scrollbar-width:thin}
.mat-box{border-radius:12px;background:#17171B;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.12);padding:4px}
.mat-box:focus-within{box-shadow:inset 0 0 0 1px rgba(236,236,241,0.32)}
.mat-box textarea{display:block;width:100%;box-sizing:border-box;border:none;outline:none;background:transparent;resize:none;line-height:1.5;padding:11px 12px 6px;min-height:42px}
.mat-box-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:4px 6px 6px 12px}
.mat-box-foot input[type=text]{flex:1 1 150px;min-width:0;border:none;outline:none;background:transparent;padding:6px 0}
.mat-box ::placeholder{color:rgba(236,236,241,0.6);opacity:1}
.mat-file{position:relative}.mat-file input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;font-size:0}
.mat-file:focus-within{outline:2px solid rgba(236,236,241,0.45);outline-offset:2px}
.mat-said:not(:empty){margin-top:10px}
.mat-empty{margin-top:28px;max-width:520px;font-size:13.5px;line-height:1.6}
.mat-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(230px,100%),1fr));gap:14px;align-items:start}
.mat-card{display:block;min-width:0;border-radius:12px;overflow:hidden;text-decoration:none;transition:filter .15s}
.mat-card:hover{filter:brightness(1.12)}
.mat-face{display:block;position:relative;aspect-ratio:16/9;background:#0E0E12;overflow:hidden}
.mat-face>img,.mat-face>video,.mat-face>svg{position:absolute!important;inset:0;width:100%;height:100%;object-fit:cover;display:block;pointer-events:none}
.mat-card .mat-face::after{content:"";position:absolute;inset:0;border-radius:12px 12px 0 0;box-shadow:inset 0 1px 0 rgba(255,255,255,0.06),inset 1px 0 0 rgba(255,255,255,0.06),inset -1px 0 0 rgba(255,255,255,0.06)}
.mat-foot{position:sticky;bottom:0;margin:14px -18px -18px;padding:12px 18px 16px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.mat-len{position:absolute;right:8px;bottom:8px;font-size:11px;padding:1px 6px;border-radius:5px;background:rgba(11,11,14,0.75)}
.mat-says{display:block;padding:12px 14px 14px}
.mat-head{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-top:3px;font-size:13.5px;font-weight:600;line-height:1.4;overflow-wrap:anywhere}
.mat-words{-webkit-line-clamp:7;font-size:15.5px;font-weight:500;white-space:pre-line}
.mat-under{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;margin-top:4px;font-size:12.5px;line-height:1.45;overflow-wrap:anywhere}
.mat-tag{display:inline-block;margin-top:10px;font-size:11px;font-weight:600;padding:3px 8px;border-radius:5px}
.mat-play{display:block;width:100%;margin-top:12px;border-radius:8px;background:#0E0E12;aspect-ratio:16/9}
.mat-line{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:13.5px;line-height:1.5;text-decoration:none}
.mat-line:hover{text-decoration:underline;text-underline-offset:3px}
.mat-meets{position:relative;margin-top:12px;padding-left:16px}
.mat-meets::before{content:"";position:absolute;left:0;top:7px;width:7px;height:7px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.32)}
.mat-meets[data-need=done]::before{background:#5EC98F;box-shadow:none}
.mat-meets[data-need=waiting]::before{background:#5EB8C9;box-shadow:none}
.mat-offer{display:flex;align-items:center;gap:10px;margin-top:8px!important}
.mat-found{margin-top:10px;padding:11px 12px;border-radius:9px;background:#101013}
.mat-mini{flex:none;position:relative;width:52px;height:30px;border-radius:4px;overflow:hidden;background:#0E0E12}
.mat-mini>img,.mat-mini>video,.mat-mini>svg{position:absolute!important;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.mat-offer-name{display:block;font-size:12.5px;line-height:1.4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (max-width: 900px){.mat-cols{grid-template-columns:minmax(0,1fr)}.mat-side{position:static;max-height:none;overflow:visible;scroll-margin-top:calc(70px + var(--way-back,0px))}}
@media (max-width: 520px){.bar-row{gap:10px}.bar-places{gap:2px}.bar-places a{padding:7px 8px}.proj-grid{grid-template-columns:1fr}}
/* The smallest phones, with a job going and a computer waiting: both dots and the initial still fit. */
@media (max-width: 400px){.bar-row{gap:6px}.bar-ends{gap:4px}.bar-places{gap:0}.bar-places a{padding:7px 6px}}
/* The narrowest phones: the mark without the word, so the places and the initial both fit. */
@media (max-width: 400px){.mark-word{display:none}}
/* Full screen (src/ui/pages/film-player.ts): the frame over everything, as big as its shape allows, its controls gone while it plays untouched. */
.now-still{overflow:hidden}
.now-theatre.now-wide{position:fixed;inset:0;z-index:9999;background:#000;display:flex;align-items:center;justify-content:center}
/* On a phone it already is one. */
.now-phone[aria-pressed="true"]{color:#ECECF1!important}
@media (hover:none),(max-width:600px){.now-phone{display:none!important}}
.now-wide .now-frame{margin:0!important;width:min(100vw,177.78vh);width:min(100dvw,177.78dvh);border-radius:0!important;box-shadow:none!important;flex:none}
.now-bar[hidden]{display:none}
.now-bar{position:absolute;left:0;right:0;bottom:0;z-index:10;display:flex;align-items:center;gap:12px;padding:34px max(18px,env(safe-area-inset-right)) max(16px,env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));background:linear-gradient(transparent,rgba(0,0,0,0.78));transition:opacity 0.25s}
.now-bar button{flex:none;height:40px;min-width:40px;padding:0 12px;border-radius:8px;border:none;background:rgba(236,236,241,0.14);color:#ECECF1;font:600 13px inherit;font-family:inherit;cursor:pointer}
.now-bar-at{flex:1 1 auto;min-width:0;height:40px;accent-color:#ECECF1}
.now-bar-clock{flex:none;font-size:12.5px;font-variant-numeric:tabular-nums;color:rgba(236,236,241,0.8)}
.now-idle{cursor:none}
.now-idle .now-bar{opacity:0;pointer-events:none}
@media (max-width:560px){.now-bar{flex-wrap:wrap;gap:6px 10px}.now-bar-at{order:-1;flex:1 0 100%}.now-bar-clock{margin-right:auto}.now-say{bottom:max(144px,calc(130px + env(safe-area-inset-bottom)))}.now-say-n{order:5;flex-basis:100%}.now-say-no{margin-left:auto}}
/* Said while it is watched through (src/film-remarks.ts). */
.now-say[hidden]{display:none}
.now-say{position:absolute;left:50%;bottom:max(84px,calc(70px + env(safe-area-inset-bottom)));transform:translateX(-50%);z-index:12;width:min(620px,calc(100% - 28px));box-sizing:border-box;margin:0;padding:14px;border-radius:14px;background:#1A1A1F;box-shadow:0 18px 50px rgba(0,0,0,0.6)}
.now-say textarea{display:block;width:100%;box-sizing:border-box;resize:none;border:none;outline:none;background:none;color:#ECECF1;font:inherit;font-size:17px;line-height:1.45}
.now-say>div{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
.now-say-n{flex:1 1 60px;min-width:0;font-size:13px;line-height:1.4;color:rgba(236,236,241,0.7)}
.now-say button{min-height:40px;padding:0 14px;border-radius:9px;border:none;background:rgba(236,236,241,0.12);color:#ECECF1;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer}
.now-say .now-say-ok{background:#ECECF1;color:#101013}
.film-talk{position:sticky;top:calc(88px + var(--way-back,0px));height:calc(100vh - 128px - var(--way-back,0px));min-height:420px;display:flex;flex-direction:column;min-width:0}
/* The lines take the room they need and no more, so the box is right under the last of them: at the top while the conversation is short, at the foot of the window once it is long, when the lines scroll. It used to be held at the foot always, and a conversation of one line was a tall empty column with a box under it. */
/*
 * SETTINGS: five rows, and in each a line for each thing (src/ui/pages/
 * settings.ts, decision 195). A name and how it stands are at full strength
 * before anything is opened; what is inside is as it was.
 */
.set-room,.set-site{display:block;margin-top:10px;border-radius:14px;background:${C.surface};box-shadow:inset 0 0 0 1px rgba(255,255,255,0.09);scroll-margin-top:calc(84px + var(--way-back,0px))}
.set-room>summary,.set-line>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:16px}
.set-room>summary::-webkit-details-marker,.set-line>summary::-webkit-details-marker{display:none}
.set-room>summary{padding:18px 20px;border-radius:14px}
.set-room>summary:hover,.set-site:hover{background:rgba(255,255,255,0.03)}
.set-room-name{display:block;font-size:16px;font-weight:600;color:${C.ink}}
.set-room-state{display:block;margin-top:2px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70};overflow-wrap:anywhere}
.set-site{margin-top:28px}.set-site>a{display:block;padding:16px 20px;text-decoration:none}
.set-chev{flex:none;color:${C.ink70};transition:transform .15s ease}
details[open]>summary>.set-chev{transform:rotate(180deg)}
.set-room-in{padding:0 20px 16px 58px}
.set-line{border-top:1px solid rgba(255,255,255,0.09)}
.set-line>summary{padding:14px 0;gap:12px}
.set-line-name{flex:1 1 200px;min-width:0;font-size:${SIZE.body};font-weight:500;color:${C.ink}}
.set-line-state{flex:0 1 auto;min-width:0;text-align:right;font-size:${SIZE.secondary};line-height:1.45;overflow-wrap:anywhere}
.set-in{padding:0 0 18px}
/* What a line opens onto was a card on a page of cards: inside one, it lines up with the line. */
.set-in>div,.set-room-in>div,.set-room-in>#balance>div{padding-left:0!important;padding-right:0!important;background:transparent!important}
.set-in>div:first-of-type,.set-room-in>#balance>div:first-of-type{margin-top:0!important;padding-top:0!important}
@media (max-width: 640px){
  .set-room-in{padding:0 16px 14px}
  .set-room>summary{padding:16px}
  .set-line>summary{flex-wrap:wrap;row-gap:2px}
  .set-line-name{flex:1 1 calc(100% - 40px)}
  .set-line-state{order:3;flex:1 1 100%;text-align:left}
}
.scn-f{container-type:inline-size;transition:background .15s ease}.scn-f:hover{background:rgba(236,236,241,0.16)!important}@container (max-width:20px){.scn-n{display:none}}
.film-talk-scroll{flex:0 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;scrollbar-width:thin;display:flex;flex-direction:column}
/* Scene by scene's two players, the rough beside the film as it stands (src/ui/pages/film-scenes.ts): side by side, stacked on a phone, never pinned. */
.film-pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:20px;align-items:start}
.film-pair .film-now{grid-area:auto;position:static;max-width:none}
/* Narrower, the player goes above the film, beside the conversation, and
   stops being pinned so the film under it can scroll. */
@media (max-width: 1240px){
  .film-room,.film-room.film-board{grid-template-columns:320px minmax(0,1fr);grid-template-areas:"talk now" "talk main"}
  .film-now{position:static;max-width:520px}
}
@media (max-width: 900px){
  .film-room,.film-room.film-board{grid-template-columns:minmax(0,1fr);grid-template-areas:"now" "main" "talk"}
  .film-talk{position:static;height:auto;min-height:0}
  .film-talk-scroll{max-height:420px}
}
@media (min-width: 901px) and (max-height: 640px){
  .film-talk{position:static;height:auto}
  .film-talk-scroll{max-height:300px}
}
${FILM_ROOM_CSS}
${FILM_PAGE_CSS}
${MAIL_CSS}
${TURN_CSS}
/* Export chips. Radio labels, so the selected one is styled by :has() rather
   than by the client setting colours it would have to hardcode. */
.exp-chip{display:flex;flex-direction:column;gap:1px;padding:7px 11px;border-radius:${RADIUS.button};background:${C.pill};cursor:pointer;white-space:nowrap}
.exp-chip:has(input:checked){background:${C.active}}
.exp-chip:has(input:disabled){opacity:.45;cursor:default}
/* Keeping is the default and stays silent; the control offers the action.
   Green-badging all 38 lines shouted the state nobody needed told. */
/* The row's actions.
   The base rule had no background at all, so a pill with no data-kept — which
   is what "Make a short" is — rendered as bare grey text sitting in a row of
   bare grey text. It is the prototype's own action chip: a filled pill that
   lifts on hover. */
.seg-pill{display:inline-block;font-size:${SIZE.secondary};font-weight:500;padding:5px 12px;border-radius:${RADIUS.button};white-space:nowrap;background:${C.pill};color:${C.ink70};transition:background-color .12s ease,color .12s ease}
.seg-pill:hover{background:${C.active};color:${C.ink}}
/* QUIET-UNTIL-HOVER IS A POINTER IDEA, so it is behind a pointer query.
   "Cut" stays quiet until you are on its row: 24 loud Cut buttons is a wall,
   and the gesture you reach for most should not be the loudest thing on the
   page. "Make a short" is secondary on a line you are reading, and one per
   row held about 110px of the text column open at all times, so it keeps its
   space and shows itself on the row you are actually on.

   Both were unconditional, and a touch screen has no hover at all — so on a
   phone or an iPad the two main verbs on every block were invisible and
   there was no gesture that could reveal them. On a product whose output is
   vertical shorts, that is not a detail. Where there is no hover to wait
   for, they are simply shown. */
@media (hover: hover) {
  .seg-pill[data-kept="1"]{background:transparent;color:${C.ink32}}
  .blk:hover .seg-pill[data-kept="1"]{background:${C.pill};color:${C.ink70}}
  .blk-short{opacity:0;transition:opacity .12s ease}
  .blk:hover .blk-short,.blk-short:focus-visible{opacity:1}
}
.seg-pill[data-kept="0"]{background:${accentBg(ACCENT.green)};color:${ACCENT.green};font-weight:600}
/* ── The hover layer ───────────────────────────────────────────────────────
   The prototype specifies 161 hover and focus states. The build had 14, and
   not by choice: this product is server-rendered INLINE styles, and inline
   styles cannot express :hover. So they had nowhere to live, and the whole
   thing sat inert under the cursor — most of why it read as less finished
   than the design it was built from.

   Selected on the inline value an element ALREADY HAS: background:#232329 is
   what C.pill renders to, so [style*=…] finds every pill in the product
   without a single markup change, and a control gets the prototype's
   hover for whatever surface it happens to be. !important because inline
   beats a stylesheet rule whatever its specificity — which is precisely the
   case the keyword exists for, and it is confined to :hover and :active here.

   Six rules, which is why the product feels like one thing. Every value is
   the prototype's own, counted from it: see HOVER in tokens.ts. */

/* A pill or chip lifts. The commonest rule in the design, 78 times. */
:is(button,a,label,[role=button])[style*="background:${C.pill}"]:hover:not(:disabled){background:${HOVER.pill}!important;color:${C.ink}!important}
/* The one primary button on a page, at its brightest. */
:is(button,a,[role=button])[style*="background:${C.ink}"]:hover:not(:disabled){background:${HOVER.primary}!important}
/* A card or row, barely — you should feel it more than see it. */
:is(a,button,[role=button])[style*="background:${C.surface}"]:hover:not(:disabled),
[data-item-row]:hover > :is(a,button)[style*="background:${C.surface}"]{background:${HOVER.surface}!important}
:is(a,button,[role=button])[style*="background:${C.raised}"]:hover:not(:disabled){background:${HOVER.surface}!important}
/* #141418 is the prototype's panel surface — twenty uses and never named,
   because it is a backdrop everywhere except the drop zone, which is a click
   target and was the one control on Clipping that stayed dead under the
   cursor. Left as a literal rather than promoted to a token nobody would
   use. */
:is(a,button,label,[role=button])[style*="background:#141418"]:hover:not(:disabled){background:${HOVER.surface}!important}

/* Dim text goes to full ink. 65 times in the prototype, and the reason a
   quiet link feels like a link at all. Matched on the alpha rather than on
   the three named steps: the pages also use 0.3, 0.4, 0.42 and 0.55 directly,
   and a back link that stays grey under the cursor is the one that reads as
   broken. */
:is(a,button)[style*="color:rgba(236,236,241,0."]:hover:not(:disabled){color:${C.ink}!important}

/* A control with no surface of its own — a player button, a block's arrows,
   the seam, the wordmark's neighbours in the nav. It has nothing to lift, so
   it grows one. */
:is(button,[role=button])[style*="background:transparent"]:hover:not(:disabled){background:${C.pill}!important}

/* A CARD. No background, no border — just a poster and a title, so there is
   nothing for the rules above to catch, and the largest click targets in the
   product were the deadest. The ring around the still brightens and the
   still itself leans in a little. */
[data-item-row]:hover img,[data-item-row]:hover canvas{transform:scale(1.025)}
[data-item-row] img,[data-item-row] canvas{transition:transform .22s ease}
[data-item-row]:hover [style*="inset 0 0 0 1px"]{box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14)!important}
[data-item-row]{transition:opacity .13s ease}

/* Gold means your voice, progress, attention — brightened, never recoloured.
   Both ways round: gold text, and the one gold button in the product ("Record
   it"), which is the most important control on a block and was inert. */
:is(button,a)[style*="color:${ACCENT.gold}"]:hover:not(:disabled){color:${HOVER.gold}!important}
:is(button,a)[style*="background:${ACCENT.gold}"]:hover:not(:disabled){background:${HOVER.gold}!important}

/* The nav's quiet three — the key sheet, the bell, the avatar. Icons and a
   glyph with no surface, sitting next to four links that all light up. */
#navKeys:hover{color:${C.ink}!important}
/* The bell is an icon in a bare div — nothing to recolour but the stroke,
   and a target you have to hit exactly. It gets a surface to aim at. */
#navNotif{padding:4px;margin:-4px;border-radius:${RADIUS.button};transition:background-color .13s ease}
#navNotif:hover{background:${C.pill}}
#navNotif:hover svg{stroke:${C.ink}}
/* The wordmark already answers — [data-mark]:hover animates its three bars,
   further down. It reads as inert to a probe that watches background and
   colour, which is a limit of the probe and not of the design. */

/* A still with a play badge over it: the block rows in the editor, and the
   poster well on a card. The same lean as [data-item-row], because it is the
   same gesture. */
.blk-play canvas,.blk-play{transition:transform .22s ease,box-shadow .13s ease}
.blk-play:hover canvas{transform:scale(1.04)}
.blk-play:hover{box-shadow:inset 0 0 0 1px rgba(255,255,255,0.16)!important}
/* Delete, remove, sign out. The only place a hover changes the hue. */
:is(button,a)[data-danger]:hover{color:${HOVER.danger}!important;background:${accentBg(ACCENT.red)}!important}

/* Everything that reacts, reacts at the same speed. */
button,a,label,[role=button],.chip,.seg-pill{transition:background-color .13s ease,color .13s ease,opacity .13s ease,border-color .13s ease}
/* A press should be felt. Nothing sets transform inline, so no !important. */
:is(button,[role=button]):active:not(:disabled){transform:translateY(0.5px)}

/* Keyboard focus, which the build had nowhere at all. Not :focus — a mouse
   press must not leave a ring behind it. */
:is(button,a,input,textarea,select,label,[role=button],[tabindex]):focus-visible{
  outline:2px solid ${C.ink70};outline-offset:2px;border-radius:${RADIUS.button}}
.mat-box :is(textarea,input[type=text]):focus-visible{outline:none}
/* A disabled control should look unavailable, not broken. */
:is(button,[role=button]):disabled{cursor:default}

/* SELECTION, out of the way until you want it.
   A native checkbox sat on every poster at all times — the loudest thing on
   Footage, in front of the still it was covering, on a page whose subject is
   the stills. It follows the rule .blk-short already uses for the same
   problem: it keeps its space so nothing reflows under the cursor, and shows
   itself on the card you are actually on. Anything already ticked stays
   visible, or a selection you had made would vanish as you moved away. */
.sel-box{opacity:0;transition:opacity .13s ease}
[data-item-row]:hover .sel-box,.sel-box:focus-within,.sel-box:has(:checked){opacity:1}
/* While a selection is live, every box is out — you are picking now, and
   hunting for the next one card at a time is the wrong gesture. */
body:has(.sel-item:checked) .sel-box{opacity:1}

/* A heading should not leave one word alone on a second line. The pages set
   their own sizes and weights inline; this is the one thing about a headline
   that cannot be expressed there and is wrong everywhere without it. */
[data-screen-label] [style*="font-size:24px"],[data-screen-label] [style*="font-size:17px"]{text-wrap:balance}

/* A poster arriving should not snap into place. */
img{opacity:1;animation:imgIn .22s ease}
@keyframes imgIn{from{opacity:0}to{opacity:1}}

.way-dot{animation:blip 1.4s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.way-dot{animation:none}}
@media (max-width:700px){#bar-work-says,#bar-computer-says{max-width:0;overflow:hidden}}
/* THE HOME DOWNLOADER in the bar (src/home-now.ts): blue and moving while it works, green when it is ready, an empty ring when it is off. */
.pc-dot{flex:none;width:8px;height:8px;border-radius:50%;background:#5EC98F}
#bar-computer[data-state=working] .pc-dot{background:#6F8CFF;animation:blip 1.4s ease-in-out infinite}
#bar-computer[data-state=resting] .pc-dot{background:#6F8CFF}
#bar-computer[data-state=paused] .pc-dot{background:rgba(236,236,241,0.45)}
#bar-computer[data-state=off] .pc-dot{background:transparent;box-shadow:inset 0 0 0 1.5px rgba(236,236,241,0.45)}
.pc-menu{position:absolute;right:0;top:34px;z-index:20;width:340px;max-width:calc(100vw - 32px);max-height:min(560px,calc(100vh - 80px));overflow:auto;padding:14px;border-radius:14px;background:#17171B;box-shadow:0 12px 32px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.08);font-size:13px;line-height:1.45}
@media (max-width:700px){.pc-menu{position:fixed;left:16px;right:16px;top:52px;width:auto;max-width:none}}
.pc-line{color:#ECECF1}
.pc-net{margin-top:6px;color:rgba(236,236,241,0.7)}
.pc-menu form{display:flex;gap:14px;align-items:center;margin:12px 0 0}
.pc-stop{font:600 13px/1 inherit;font-family:inherit;padding:9px 13px;border:none;border-radius:8px;background:rgba(236,236,241,0.1);color:#ECECF1;cursor:pointer}
.acct-menu .pc-more{display:inline;padding:0;font-size:13px;color:rgba(236,236,241,0.7);text-decoration:underline;text-underline-offset:3px}
.pc-speed{background:rgba(236,236,241,0.08);color:rgba(236,236,241,0.7)}
.pc-speed[aria-pressed=true]{background:#ECECF1;color:#0B0B0D}
.pc-head{margin:14px 0 2px;font-size:12px;font-weight:600;color:rgba(236,236,241,0.6)}
.acct-menu .pc-row{display:block;padding:7px 8px;margin:0 -8px;border-radius:7px;color:#ECECF1;text-decoration:none}
.pc-row span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pc-row span+span{font-size:12px;color:rgba(236,236,241,0.6)}
.pc-row.pc-bad span+span{color:#E06A6A;white-space:normal}
.pc-bar{margin-top:8px;height:4px;border-radius:2px;background:rgba(236,236,241,0.1);overflow:hidden}
.pc-bar i{display:block;height:100%;width:calc(var(--p,0.04)*100%);border-radius:2px;background:#6F8CFF;transition:width 1s linear}
/* A CLIP ON ITS WAY, on the shot it is for (src/ui/pages/film-arriving.ts): the picture's own place says where it is. */
.sb-way{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:12px;text-align:center;background:#141418}
.sb-way[data-state=now]{background:linear-gradient(100deg,transparent 30%,rgba(111,140,255,0.13) 50%,transparent 70%) 0 0/250% 100% #141418;animation:sweep 2.6s linear infinite}
@keyframes sweep{from{background-position:120% 0}to{background-position:-130% 0}}
.sb-way b{font-size:15px;font-weight:600;color:#ECECF1}
.sb-way span{font-size:12.5px;line-height:1.4;color:rgba(236,236,241,0.6);text-wrap:balance}
.sb-way form{margin:8px 0 0}
.way-ring{flex:none;width:34px;height:34px;margin-bottom:7px;border-radius:50%;background:conic-gradient(#6F8CFF calc(var(--p,0.04)*360deg),rgba(236,236,241,0.13) 0);-webkit-mask:radial-gradient(circle,transparent 13px,#000 13.6px);mask:radial-gradient(circle,transparent 13px,#000 13.6px)}
.way-ring[data-spin]{background:conic-gradient(#6F8CFF 25%,rgba(236,236,241,0.13) 0);animation:turn 1.1s linear infinite}
@keyframes turn{to{transform:rotate(360deg)}}
.sb-way[data-state=next] b{color:rgba(236,236,241,0.78)}
.sb-in{position:absolute;left:8px;bottom:8px;padding:2px 8px;border-radius:6px;background:rgba(0,0,0,0.62);color:#5EC98F;font-size:12px;font-weight:600;animation:gone 9s ease forwards}
@keyframes gone{0%,80%{opacity:1}100%{opacity:0;visibility:hidden}}
.sb-fresh{animation:fresh 6s ease-out}
@keyframes fresh{0%,45%{background:rgba(111,140,255,0.13);box-shadow:inset 0 0 0 1.5px rgba(111,140,255,0.75)}100%{background:transparent;box-shadow:inset 0 0 0 1.5px transparent}}
#film-told{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:60;display:flex;gap:14px;align-items:center;max-width:calc(100vw - 32px);box-sizing:border-box;padding:11px 14px;border-radius:12px;background:#1A1A1F;box-shadow:0 12px 40px rgba(0,0,0,0.5),inset 0 0 0 1px rgba(255,255,255,0.09);font-size:13px;line-height:1.45;color:#ECECF1;animation:popIn .18s ease both}
#film-told button{flex:none;border:none;border-radius:7px;padding:6px 11px;background:#ECECF1;color:#101013;font:600 13px inherit;font-family:inherit;cursor:pointer}
.fw{width:min(1180px,calc(100vw - 40px));max-width:none;max-height:calc(100dvh - 40px);box-sizing:border-box;margin:auto;padding:24px 26px 26px;border:none;border-radius:16px;background:#141418;color:#ECECF1;box-shadow:0 30px 90px rgba(0,0,0,0.6),inset 0 0 0 1px rgba(255,255,255,0.08);overflow:auto}
.fw[open]{display:grid;grid-template-columns:minmax(250px,330px) minmax(0,1fr);gap:28px;align-items:start;animation:fwIn .2s ease both}
@keyframes fwIn{from{opacity:0;transform:scale(.985)}}
.fw::backdrop{background:rgba(6,6,8,0.72)}
.fw h2{margin:0;outline:none!important;font-size:19px;font-weight:600;letter-spacing:-0.015em}
.fw-ask{margin:12px 0 0;padding:10px 13px;border-radius:10px;background:rgba(236,236,241,0.1);font-size:13px;line-height:1.5;color:rgba(236,236,241,0.86);overflow-wrap:anywhere}
.fw-steps{list-style:none;margin:10px 0 0;padding:0}
.fw-step{display:flex;gap:8px;align-items:flex-start;margin:0 -8px;padding:4px 8px;border-radius:9px;opacity:0;transform:translateY(6px);pointer-events:none;transition:opacity .35s,transform .35s,background .2s}
.fw-step.on{opacity:1;transform:none;pointer-events:auto}
.fw-step.here{background:rgba(111,140,255,0.13)}
.fw-say{flex:1 1 auto;min-width:0;padding:5px 0;border:none;background:none;color:#ECECF1;font:inherit;font-size:14px;line-height:1.4;text-align:left;cursor:pointer;overflow-wrap:anywhere}
.fw-more{display:block;margin-top:2px;font-size:12.5px;line-height:1.45;color:rgba(236,236,241,0.6)}
.fw-step.off .fw-say>span:first-child{color:rgba(236,236,241,0.6);text-decoration:line-through}
.fw-undo,.fw-end button{flex:none;border:none;border-radius:7px;padding:7px 12px;background:rgba(236,236,241,0.1);color:#ECECF1;font:inherit;font-size:13px;font-weight:600;cursor:pointer}
.fw-undo{margin-top:2px;padding:5px 10px;font-size:12.5px}
.fw-undo:hover,.fw-end button:hover{background:rgba(236,236,241,0.18)}
.fw[data-busy] button{opacity:.5;pointer-events:none}
.fw-end{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}
.fw-end button[hidden]{display:none}
.fw-end .fw-keep{background:#ECECF1;color:#101013}.fw-end .fw-keep:hover{background:#fff}
.fw-auto{display:flex;gap:8px;align-items:center;margin-top:18px;font-size:12.5px;color:rgba(236,236,241,0.6);cursor:pointer}
.fw-auto input{margin:0;accent-color:#6F8CFF}
.fw-pic{position:relative;aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#000}
.fw-face{position:absolute;inset:0;transform-origin:50% 28%;transition:transform .3s cubic-bezier(.2,.8,.2,1)}
.fw-face.in{transform:scale(1.22)}
.fw-face>*,.fw-tile>:not(.fw-tag){position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.fw-clip{overflow:hidden}.fw-clip>*{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;max-width:none}.fw-clip>video{transition:opacity .15s}
.fw-drawn{border-radius:0;overflow:hidden;background:rgba(0,0,0,0.5)}.fw-drawn>*{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.fw-words{display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:8%;background:#1A1A1F;font-size:clamp(14px,2vw,22px);line-height:1.4;text-align:center;color:rgba(236,236,241,0.75)}
.fw-tile .fw-words{padding:4px;font-size:9.5px;line-height:1.25;overflow:hidden}
.fw-cap{position:absolute;left:5%;right:5%;bottom:6%;text-align:center;pointer-events:none}.fw-cap span{padding:3px 9px;border-radius:4px;background:rgba(0,0,0,0.66);font-size:clamp(13px,1.6vw,18px);font-weight:600;line-height:1.75;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.fw-row{display:flex;justify-content:space-between;gap:16px;margin:13px 0 14px;font-size:13px;line-height:1.45;color:rgba(236,236,241,0.7)}
.fw-len{flex:none;font-variant-numeric:tabular-nums;color:#ECECF1}
.fw-strip{position:relative;height:100px;overflow:hidden;margin:0 -4px;padding:0 4px}
.fw-tile{position:absolute;top:9px;height:62px;border-radius:7px;background:#1A1A1F;transition:left .7s cubic-bezier(.3,.9,.25,1),width .7s cubic-bezier(.3,.9,.25,1),transform .35s,opacity .35s}
.fw-tile>:not(.fw-tag){border-radius:7px;overflow:hidden}
.fw-tile.dim{opacity:.4}.fw-tile.hot{z-index:2;transform:translateY(-5px);box-shadow:0 0 0 2.5px #6F8CFF}
.fw-tile.fw-in,.fw-tile.fw-gone{opacity:0;transform:scale(.7)}
.fw-tag{position:absolute;left:50%;top:calc(100% + 7px);transform:translateX(-50%);font-size:11.5px;font-weight:600;line-height:1.2;white-space:nowrap;color:#8FB4FF}
@media(max-width:820px){.fw{width:calc(100vw - 20px);max-height:calc(100dvh - 20px);padding:18px 16px 20px}.fw[open]{grid-template-columns:minmax(0,1fr);gap:14px}.fw-right{order:-1}.fw-strip{height:86px}.fw-tile{height:50px}}
@media(prefers-reduced-motion:reduce){.fw[open]{animation:none}.fw-step,.fw-tile,.fw-face{transition:none}}
.way-segs{display:flex;gap:3px;margin-top:11px}
.way-segs i{flex:1 1 0;min-width:1px;height:6px;border-radius:3px;background:rgba(236,236,241,0.12)}
.way-segs i[data-s=in]{background:#5EC98F}
.way-segs i[data-s=now]{background:#6F8CFF;animation:blip 1.4s ease-in-out infinite}
.way-segs i[data-s=failed]{background:#E06A6A}
.tl-way{display:grid;place-items:center;background:#141418;container-type:inline-size}
.tl-way .sb-way{gap:0;padding:4px}
.tl-way .way-ring{width:20px;height:20px;margin:0;-webkit-mask:radial-gradient(circle,transparent 7px,#000 7.6px);mask:radial-gradient(circle,transparent 7px,#000 7.6px)}
.tl-way b{font-size:11px;line-height:1.2}
@container (max-width:64px){.tl-way b{display:none}}
@media (prefers-reduced-motion:reduce){.sb-way[data-state=now],.way-ring[data-spin],.way-segs i,#bar-computer .pc-dot{animation:none}}
@keyframes blip{0%,100%{opacity:.35}50%{opacity:1}}
@keyframes viewIn{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}
@keyframes popIn{from{opacity:0;transform:translateX(-50%) scale(.98)}to{opacity:1;transform:translateX(-50%) scale(1)}}
@keyframes panelIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
[data-mark]:hover span span{animation:markRead .9s ease infinite}
[data-mark]:hover span span:nth-child(2){animation-delay:.12s}
[data-mark]:hover span span:nth-child(3){animation-delay:.24s}
@keyframes markRead{0%,100%{filter:brightness(1)}45%{filter:brightness(1.9)}}
@media (prefers-reduced-motion: reduce){*{animation-duration:.01ms!important;transition-duration:.01ms!important}}
::selection{background:rgba(143,180,255,0.3)}
html{scrollbar-gutter:stable}
/* The browser's own controls (a sound player, a date, a scrollbar) are drawn for a dark page: the sound player in a cut was a white pill. */
:root{color-scheme:dark}
*{scrollbar-width:thin;scrollbar-color:#2A2A31 transparent}
::-webkit-scrollbar{width:9px;height:9px}
::-webkit-scrollbar-thumb{background:#2A2A31;border-radius:99px;border:2px solid ${C.canvas}}
::-webkit-scrollbar-track{background:transparent}
`.trim();


/**
 * The three things the nav bar promised and did not do.
 *
 * "Ask for anything", the "?" and the bell were rendered on every page and
 * bound to nothing — and worse, the keyboard handler already caught Cmd-K and
 * "?" and threw them away, so the app had shortcuts and hid them behind a
 * button that did nothing. Four working links and three ornaments is most of
 * why this felt like "a nightmare to use".
 *
 * They live in the shell rather than on a page because their triggers do: the
 * nav is on every surface, so these have to be too.
 *
 * Markup only. The client wires them, and everything starts hidden.
 */
function overlays(editing: boolean): string {
  const scrim = `position:fixed;inset:0;z-index:70;background:rgba(6,6,8,0.62);backdrop-filter:blur(3px)`;
  const panel = `background:#141418;border-radius:${RADIUS.card};box-shadow:0 24px 60px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,255,255,0.07)`;

  /* The palette. Results are rendered by the client; this is the frame. */
  const palette = `<div id="palette" hidden style="${scrim};display:flex;align-items:flex-start;justify-content:center;padding:12vh 16px 16px">
    <div style="${panel};width:min(560px,100%);overflow:hidden">
      <input id="paletteInput" placeholder="Ask for anything" autocomplete="off" spellcheck="false"
        style="width:100%;box-sizing:border-box;background:transparent;border:none;outline:none;color:${C.ink};font-size:${SIZE.body};padding:16px 18px;font-family:${FONT.ui}"/>
      <div id="paletteResults" style="max-height:min(52vh,420px);overflow-y:auto;border-top:1px solid ${C.hairline}"></div>
    </div>
  </div>`;

  /* The shortcut sheet. These keys ALREADY WORK — G-then-letter and Cmd-Z are
     bound in the client — so this documents behaviour rather than promising
     it. That is the only reason it is allowed to exist. */
  const key = (k: string, what: string) =>
    `<div style="display:flex;align-items:baseline;gap:12px;padding:7px 0">
      <span style="flex:none;min-width:64px;font-family:${FONT.mono};font-size:${SIZE.meta};color:${C.ink}">${k}</span>
      <span data-content style="flex:1;font-size:${SIZE.secondary};color:${C.ink70}">${what}</span>
    </div>`;

  const keys = `<div id="keysheet" hidden style="${scrim};display:flex;align-items:center;justify-content:center;padding:16px">
    <div style="${panel};width:min(420px,100%);padding:20px 22px">
      <div style="font-size:${SIZE.body};font-weight:600">Keyboard</div>
      <div style="margin-top:12px">
        ${key("⌘K", "Ask for anything")}
        ${key("G then H", "Home")}
        ${key("G then P", "Projects")}
        ${key("G then F", "Footage")}
        ${key("G then S", "Settings")}
        ${key("⌘Z", "Undo the last change")}
        ${key("?", "This list")}
        ${key("Esc", "Close")}
      </div>
      ${
        /*
         * The editor's keys, only where the editor is.
         *
         * Whether they work is decided by one thing in the client — whether
         * #cut-video is on the page — so that is what decides whether they
         * are listed, rather than a flag each new route has to remember to
         * set. A sheet promising keys you do not have is the same bug as a
         * button that does nothing.
         */
        editing
          ? `<div style="margin-top:16px;padding-top:14px;border-top:1px solid ${C.hairline}">
              <div style="font-size:${SIZE.secondary};font-weight:600;color:${C.ink45}">In the editor</div>
              <div style="margin-top:6px">
                ${key("Space", "Play or pause")}
                ${key("← →", "Five seconds")}
                ${key("J K L", "Back, stop, faster")}
                ${key("⌫", "Cut what you've selected")}
                ${key("⌘F", "Find a word in this cut")}
              </div>
            </div>`
          : ""
      }
    </div>
  </div>`;

  /*
   * THE NOTIFICATION PANEL IS GONE, with the bell that was the only way to
   * open it.
   *
   * One Take's bar is the wordmark and the avatar. What the panel listed is
   * not lost: running work was already in the room's working row, and what
   * finished is there now too — which is the one thing the bell showed that
   * nothing else did. One place for what the product is doing, and it is the
   * place you are already looking.
   */
  return palette + keys;
}

export interface PageOpts {
  title: string;
  /** Which of the bar's places this is, when it isn't the one its view is in: a project's own pages are under Projects. */
  at?: NavAt;
  view: View;
  /** Screen label, used by the reference screenshots and the fidelity diff. */
  screenLabel: string;
  /** Shown inside another page: drawn without the bar. */
  bare?: boolean;
  /**
   * Who is signed in. The avatar was a hardcoded "C" — the owner's initial, on
   * every account, from the first second of the first page.
   *
   * REQUIRED, so that forgetting it is a type error rather than a bullet.
   * Optional, it silently produced a plausible-looking wrong answer: the
   * editor rendered a bare dot where every other surface showed your initial,
   * because it calls page() directly and nothing made it say who you were.
   * A signed-out page passes `null`, which is a statement rather than a gap.
   */
  email: string | null;
}

/**
 * Wraps a surface's body in the shell. `body` is placed inside the column —
 * a page must never set its own width (LAYOUT law, 02-DESIGN-SYSTEM). The
 * width is the SHELL's decision, and since decision 186 there is one.
 *
 * THE EDITOR IS ONE OF THEM, and was not. One Take is one room with two
 * states, and the project state is the same three columns as the no-project
 * one — direction, the thing itself, the player. It was being laid out at
 * 960, which LAYOUT's own comment says cannot hold them, so the player
 * wrapped underneath and the editor rendered as two columns with a video
 * bar below the fold.
 *
 * Nothing noticed for weeks: scripts/check-editor.cjs is the only thing
 * that measures those columns, it needs a transcribed project to drive, and
 * the account it runs against had none. It skipped, and four guarantees sat
 * red behind the skip.
 */
/**
 * THE NOTES COME OUT BEFORE THE PAGE GOES OUT.
 *
 * src/ui carries 66 HTML comments inside its template literals, and every
 * one of them is a note to whoever next reads the code: why a control is a
 * link rather than a div, which argument a line settles, what broke here
 * before. They are worth keeping exactly where they sit — beside the markup
 * they explain, not in a header twelve screens up.
 *
 * They are worth nothing in the output, and some of them are worse than
 * nothing. The signed-out page shipped one explaining that its most
 * prominent button had been a div that did nothing when clicked. Anybody can
 * press view-source on a landing page.
 *
 * So the explanation lives in the source and the browser never sees it. This
 * is the only reason an HTML comment in src/ui is allowed at all, and the
 * `notes` fidelity rule makes sure every document goes through here.
 *
 * It takes comments and not whitespace: minifying would make the rendered
 * HTML stop matching the source line for line, and `strings` compares
 * rendered text against the designs for a living.
 */
export function noDevNotes(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, "");
}

export function page(opts: PageOpts, body: string): string {
  const { title, view, screenLabel } = opts;
  /* A page shown inside another (a shot beside its film, decision 72): no bar, since the page around it has one, and no room given to one. */
  if (opts.bare)
    return noDevNotes(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${FONT_CSS}
${GLOBAL_CSS}</style>
</head>
<body>
<div data-screen-label="${esc(screenLabel)}" style="min-height:100vh;box-sizing:border-box;padding:18px 20px 56px;background:${C.canvas};color:${C.ink};font-family:${FONT.ui}">
${body}
</div>
<div id="toasts" style="position:fixed;left:50%;transform:translateX(-50%);bottom:22px;z-index:60;display:flex;flex-direction:column;gap:8px;align-items:center"></div>
<script src="/app.js" type="module"></script>
</body>
</html>`);
  /*
   * ONE WIDTH FOR ALL OF IT (decision 186; the owner, 30 Dec 2026: "all these
   * pages have different aspect sizes like it changes each time"). There were
   * two, 960 and the room's 1440, and going from Projects to New moved the
   * name, the places and the avatar 240 pixels. Every page has the one frame
   * now, and starts at its left edge. "Basically every page needs to be the
   * same": Settings and the manual are in it as well.
   */
  const column = LAYOUT.width;
  return noDevNotes(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<link rel="icon" type="image/svg+xml" href="/favicon.svg"/>
<link rel="apple-touch-icon" href="/assets/brand/touch.png"/>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>${FONT_CSS}
${GLOBAL_CSS}</style>
</head>
<body>
<div style="min-height:100vh;background:${C.canvas};color:${C.ink};font-family:${FONT.ui}">
${nav(opts.email, column, opts.at !== undefined ? opts.at : view === "archive" ? "footage" : view === "settings" ? null : "projects")}
<div data-screen-label="${esc(screenLabel)}" style="display:flex;justify-content:center;padding:0 ${LAYOUT.gutter}">
  <div style="width:${column};padding:${LAYOUT.pagePad}">
${body}
  </div>
</div>
</div>
<div id="toasts" style="position:fixed;left:50%;transform:translateX(-50%);bottom:22px;z-index:60;display:flex;flex-direction:column;gap:8px;align-items:center"></div>
${overlays(body.includes('id="cut-video"'))}
<script src="/app.js" type="module"></script>
</body>
</html>`);
}
