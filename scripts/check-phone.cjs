#!/usr/bin/env node
/**
 * NOTHING IS WIDER THAN THE PHONE IT IS ON.
 *
 * The owner, 22 Dec, asking for every screen to be looked over. Photographed
 * at 390 wide, six surfaces ran off the side: the public landing page (its
 * Sign in and Start a film were out of reach), Footage (three of its tabs),
 * the Scout board, Shorts, a cut's Footage and the plan page. The shell has
 * html{overflow-x:clip}, so none of them scrolled sideways: what was past
 * the edge was simply cut off, and no check measured it. walk.cjs can report
 * spills when run by hand with WIDTH=390, and nothing ran it that way.
 *
 * This visits every surface (scripts/surfaces.cjs, one address a route and
 * every tab that has its own) at three phone widths, down to the narrowest
 * there is, and fails when anything a
 * person can see sits past the right edge, unless it is inside something
 * that scrolls sideways on purpose and is itself within the screen.
 */
const { chromium } = require("playwright-core");
const { expand } = require("./surfaces.cjs");
const { chromeOptions } = require("./chrome.cjs");

const BASE = process.env.BASE || "http://localhost:8787";
const WIDTHS = (process.env.WIDTHS || "390,360,320").split(",").map(Number);

/** In the page: what is past the right edge, outermost first. */
function spills() {
  const vw = document.documentElement.clientWidth, out = [];
  const held = (el) => {
    /* The nearest thing that clips or scrolls decides, when it is within the screen: what is in it is cut at its edge, or reached by scrolling it.
       When it is itself past the edge (a tile on a strip that scrolls sideways clips its own picture) it decides nothing, and then only something
       that SCROLLS, within the screen, holds what is in it. Something that merely clips, further out, does not: the shell clips the whole page, and
       that is the cutting-off this check exists to catch. */
    let past = false;
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowX, within = n.getBoundingClientRect().right <= vw + 1;
      if (o === "auto" || o === "scroll") { if (within) return true; past = true; }
      else if (o === "hidden" || o === "clip") { if (within) return !past; past = true; }
    }
    return false;
  };
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || s.visibility === "hidden" || s.position === "fixed") continue;
    if (r.right <= vw + 1 || held(el)) continue;
    if ([...el.children].some((k) => k.getBoundingClientRect().right > vw + 1)) continue;
    out.push(`${el.tagName.toLowerCase()} to ${Math.round(r.right)}: ${(el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40)}`);
  }
  return out.slice(0, 4);
}

(async () => {
  try { await fetch(BASE + "/api/health"); } catch {
    console.log("⚠ phone — SKIPPED: no dev server at " + BASE + ".");
    process.exit(78);
  }
  const fetchJson = async (u) => (await fetch(u)).json();
  const { urls } = await expand({ base: BASE, fetchJson });
  /* One of each shape: a film's ?play= addresses are the same page. */
  const list = [...new Set(urls)].filter((u) => !/[?&]play=/.test(u));
  if (list.length < 20) { console.log(`✘ phone — only ${list.length} surfaces to look at: the fixture isn't seeded.`); process.exit(1); }
  const browser = await chromium.launch(chromeOptions());
  const bad = [];
  for (const w of WIDTHS) {
    const page = await browser.newPage({ viewport: { width: w, height: 800 } });
    await page.route("**", (route) => { const u = route.request().url(); return u.startsWith(BASE) || u.startsWith("data:") || u.startsWith("blob:") ? route.continue() : route.abort(); });
    for (const u of list) {
      try {
        await page.goto(BASE + u, { waitUntil: "domcontentloaded", timeout: 30000 });
        await page.waitForTimeout(150);
        const found = await page.evaluate(spills);
        if (found.length) bad.push(`${u} at ${w} wide\n      ${found.join("\n      ")}`);
      } catch (e) { bad.push(`${u} at ${w} wide — didn't open: ${String(e).slice(0, 80)}`); }
    }
    await page.close();
  }
  await browser.close();
  if (bad.length) { console.log(`✘ phone — ${bad.length} wider than the phone:\n    ${bad.join("\n    ")}`); process.exit(1); }
  console.log(`✔ phone — ${list.length} surfaces at ${WIDTHS.join(" and ")} wide, nothing past the edge`);
})();
