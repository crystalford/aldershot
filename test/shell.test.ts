/**
 * THE SHELL KNOWS WHO IS SIGNED IN — ON EVERY PAGE, NOT MOST OF THEM.
 *
 * The avatar showed your initial on Home and a bare bullet the moment you
 * opened a video. Half the app knew who you were, and the half that did not
 * was the half you spend all your time in.
 *
 * The cause was a default. `email` was optional on PageOpts with a neutral
 * fallback, so "every authenticated route has the user in hand" held only as
 * long as every call site remembered — and the editor, which calls page()
 * directly rather than through the surface() helper, did not. Nothing failed.
 * It just rendered a plausible-looking wrong answer, which is the shape of bug
 * that spreads quietly through a codebase.
 *
 * So the fix is a type, not six edits: `email` is required, and forgetting it
 * stops the build. These hold the two halves of that — the rendering, and the
 * requirement itself, because a type that gets loosened back to optional would
 * bring the bullet back with it and no test of the OUTPUT would notice.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { page } from "../src/ui/shell.ts";
import { MARK_PALETTE } from "../src/ui/tokens.ts";

const render = (email: string | null) =>
  page({ title: "t", view: "cut", screenLabel: "Cutting room", email }, "<p>body</p>");

/* The bar, from <body> to where the page starts. */
const barOf = (html: string): string => { const from = html.indexOf("<body>"); return html.slice(from, html.indexOf("data-screen-label", from)); };

test("a signed-in page shows the signed-in initial, and it opens what is theirs: Settings, how it works, and the way out", () => {
  const bar = barOf(render("chris@example.com"));
  assert.match(bar, /<details class="acct"[^>]*>\s*<summary aria-label="Your account"[^>]*>C<\/summary>/, "the initial, on the thing that opens the list");
  const menu = /<div class="acct-menu"[\s\S]*?<\/details>/.exec(bar)![0];
  assert.match(menu, />chris@example\.com</, "and the list names the account it belongs to");
  assert.deepEqual([...menu.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]), [["/settings", "Settings"], ["/manual", "How it works"]]);
  assert.match(menu, /<form method="POST" action="\/auth\/signout"[^>]*><button type="submit"[^>]*>Sign out<\/button><\/form>/);
  /* It opens with no script (a details element); the script only closes it. */
  const client = readFileSync(join(import.meta.dirname, "..", "src/ui/client.ts"), "utf8");
  assert.ok(client.includes('document.querySelectorAll("details.acct[open]").forEach((d) => { if (!d.contains(e.target)) d.removeAttribute("open"); });'));
  assert.ok(client.includes('if (e.key === "Escape") document.querySelectorAll("details.acct[open]")'));
});

test("the initial comes from the address, whatever shape the address is", () => {
  /* The product never asks for a name, so the address is the only name it has.
     Leading digits and punctuation are not an initial. */
  assert.match(barOf(render("7hazel@example.com")), /<summary[^>]*>H<\/summary>/);
  assert.match(barOf(render("  Bea@Example.com ")), /<summary[^>]*>B<\/summary>/);
});

test("signed out, the bar offers the way in and names nobody", () => {
  /* Passing null is a statement. The bug was reaching this state by omission,
     on pages where somebody WAS signed in; it showed a bullet that went to
     Settings, which for somebody signed out is a page they can't open. */
  const bar = barOf(render(null));
  assert.match(bar, /<a href="\/signin"[^>]*>Sign in<\/a>/);
  assert.ok(!bar.includes("acct") && !bar.includes("/settings") && !bar.includes("@"));
});

test("a picture that didn't arrive leaves its place empty, and the browser's own controls are drawn dark", () => {
  const client = readFileSync(join(import.meta.dirname, "..", "src/ui/client.ts"), "utf8"), html = render("chris@example.com");
  assert.ok(client.includes('document.addEventListener("error", (e) => { if (e.target && e.target.tagName === "IMG") noPicture(e.target); }, true);'), "caught on the way down: an error on a picture doesn't bubble");
  assert.ok(client.includes('if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) noPicture(img);'), "and one that failed before the script ran");
  assert.ok(html.includes(":root{color-scheme:dark}"));
  assert.ok(html.includes("@media (max-width: 400px){.mark-word{display:none}}") && html.includes('<span class="mark-word">aldershot</span>'), "the narrowest phones get the mark without the word");
});

test("the page cannot be rendered without saying who is signed in", () => {
  /*
   * THE ACTUAL FIX, AND THE ONLY PART A TEST OF THE OUTPUT CANNOT SEE.
   *
   * Every assertion above still passes if `email` goes back to optional — they
   * all pass one. What broke the editor was a call site that passed NOTHING,
   * and the only thing standing between that and a bullet is the type.
   *
   * Read from the source because that is where the guarantee lives: a
   * questionable `email?:` would compile, ship, and quietly reintroduce the
   * exact bug this file is named after.
   */
  const shell = readFileSync(join(import.meta.dirname, "..", "src", "ui", "shell.ts"), "utf8");
  const opts = shell.slice(shell.indexOf("export interface PageOpts"));
  assert.match(opts.slice(0, opts.indexOf("}")), /\n\s*email: string \| null;/,
    "email must be required on PageOpts, or forgetting it is a bullet rather than a build error");
});

/**
 * THE BAR IS THE WORDMARK AND THE AVATAR.
 *
 * One Take's header carries two things. The build carried seven: Home,
 * Editor and Footage, a search chip, a "?", a bell and the avatar — a nav
 * describing a product with several places to go, on a product with one
 * room and two states.
 *
 * Noticed by the owner from a screenshot, and confirmed against the
 * prototype's own markup, which is a 52px row holding the mark on the left
 * and one circle on the right.
 */
test("the bar says where things are, on every page, and which of them this is", () => {
  /* The design's bar had the mark and the initial and nothing else. The owner, 22 Dec: "i gotta go back go to footage go to projects". */
  const bar = (view: string, at?: string | null): string => { const html = page({ title: "t", view, screenLabel: "x", email: "chris@example.com", ...(at !== undefined ? { at } : {}) } as never, ""), from = html.indexOf("<body>"); return html.slice(from, html.indexOf("data-screen-label", from)); };
  const places = (b: string) => [...b.matchAll(/<a href="([^"]+)"( aria-current="page")?>([^<]+)<\/a>/g)].map((m) => [m[1], m[3], Boolean(m[2])]);
  assert.deepEqual(places(bar("room")), [["/", "Projects", true], ["/footage", "Footage", false], ["/make", "New", false]], "a film is under Projects");
  assert.deepEqual(places(bar("archive")).map((p) => p[2]), [false, true, false]);
  assert.deepEqual(places(bar("room", "new")).map((p) => p[2]), [false, false, true]);
  assert.deepEqual(places(bar("settings")).map((p) => p[2]), [false, false, false]);
  assert.ok(!/bar-places/.test(render(null).split("<body>")[1]), "nobody signed in has nowhere to go yet");
  assert.match(bar("room"), /<a href="\/" data-mark="true" title="Your projects"/);
});

test("the mark's bars start on the palette's first colour, not on a surface's", () => {
  /*
   * They used to be a lookup from the view — gold on Home, green on a cut —
   * which was right for the retired design's several surfaces and wrong for
   * one room. The prototype cycles four colours per visit and steps them on
   * hover; the server paints the first and client.ts moves it on.
   *
   * The owner spotted the difference from a screenshot: gold in the build
   * where the prototype was teal.
   */
  const html = render("chris@example.com");
  const bars = html.match(/class="mark-bar"[^>]*/g) ?? [];
  assert.equal(bars.length, 3, "three bars");
  for (const b of bars) assert.ok(b.includes(`background:${MARK_PALETTE[0]};`), "all three in the one colour");
  assert.deepEqual(bars.map((b) => b.match(/opacity:([\d.]+)/)?.[1]), [undefined, ".5", ".22"], "fading from the first to the last");

  const client = readFileSync(join(import.meta.dirname, "..", "src", "ui", "client.ts"), "utf8");
  assert.match(client, /localStorage\.getItem\("aldershot\.mark"\)/, "the prototype's own key");
  assert.match(client, /addEventListener\("mouseenter"/, "and it steps on hover");
  assert.ok(client.includes(`const MARK_PALETTE = ${JSON.stringify(MARK_PALETTE).replace(/,/g, ", ")};`), "the browser steps through the same colours the server names");
  const tokens = readFileSync(join(import.meta.dirname, "..", "src", "ui", "tokens.ts"), "utf8");
  assert.ok(!/MARK_LEAD:/.test(tokens), "the per-surface lookup must not come back");
});
