/**
 * THE FRONT DOOR'S ONE FIELD, DRIVEN.
 *
 * The composer is the first box anybody types into, and every claim about it
 * is a claim about what happens between a keypress and something appearing on
 * screen. None of that is visible in the source: client.ts is one String.raw
 * template, nothing typechecks it, and the three bugs this check exists for
 * all compiled clean and all read as "I typed a thing and nothing happened".
 *
 *   1. Enter did nothing. It was a textarea, so Enter wrote a newline and the
 *      only way to send was to find a button with the mouse.
 *   2. An instruction made a project nobody asked for. The client could not
 *      tell a question from an instruction — that rule is the server's, in
 *      src/intent.ts — so it asked /api/begin, which applies the rule and
 *      also ASSEMBLES. Every press of Enter on "cut the hedges" built a
 *      project, handed it back, was read as "not a question", and then put
 *      "Which video?" up over the top of it.
 *   3. The answer arrived below the fold. The composer sits at the foot of
 *      the left rail and the panel opens underneath it; on a 900px window
 *      seventeen pixels of a 280px answer were on screen and the page did
 *      not move.
 *
 * Only a browser can answer any of these, and only against real rows: the
 * second one is counted either side of a keypress, which is the measurement
 * that found it.
 *
 *   node scripts/check-composer.cjs        needs `npx wrangler dev` on 8787
 *
 * Localhost only, like check-editor.cjs — this types into a live front door
 * and the instruction case is deliberately one that would assemble.
 */
const { chromium } = require("playwright");
const { chromeOptions } = require("./chrome.cjs");

const BASE = process.env.BASE || "http://localhost:8787";

const bad = [];
const SKIPS = [];
const skipped = (why) => {
  SKIPS.push(why);
  console.log("⚠ composer — SKIPPED: " + why + ".");
};

const say = (ok, name, detail) => {
  if (ok) return console.log("    ✓ " + name);
  bad.push(detail ? name + " — " + detail : name);
  console.log("    ✗ " + name + (detail ? " — " + detail : ""));
};

const countProjects = async (page) => {
  await page.goto(BASE + "/api/projects", { waitUntil: "domcontentloaded" });
  try {
    return (JSON.parse(await page.locator("body").innerText()).projects || []).length;
  } catch {
    return null;
  }
};

async function main() {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE)) {
    console.log("\n✘ composer — refusing to run against " + BASE);
    console.log("    This types into a live front door and one case would assemble. Localhost only.");
    process.exit(1);
  }

  try {
    await fetch(BASE + "/api/projects");
  } catch {
    skipped("no dev server at " + BASE);
    console.log("    Run `npx wrangler dev --local --port 8787 --enable-containers=false` and re-run.");
    return;
  }

  const browser = await chromium.launch(chromeOptions());
  /* 1280x900: a laptop, and the height is the point — the fold bug only
     exists because the panel opens below a composer that is already low. */
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();

  const errs = [];
  page.on("pageerror", (e) => errs.push("threw: " + e.message));
  page.on("response", (r) => {
    if (r.status() >= 500) errs.push(r.status() + " " + r.url().replace(BASE, ""));
  });
  /* Fonts are unreachable in the sandbox and each attempt is a ~20s tunnel
     timeout, so nothing off-BASE is allowed out. */
  await page.route("**", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()));

  const posts = [];
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url().replace(BASE, ""));
  });

  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  if (!(await page.$("#brief"))) {
    skipped("no composer on " + BASE + "/ — signed out?");
    await browser.close();
    return;
  }

  console.log("\n── composer");

  /* ── One send, not a choice between two ──────────────────────────────── */
  say(
    (await page.$$("#askBtn")).length === 0,
    "there is one way to send, not an Ask and a Run it",
    (await page.$$("#askBtn")).length + " Ask button(s)",
  );

  /* ── A QUESTION, sent with Enter alone ───────────────────────────────── */
  posts.length = 0;
  await page.fill("#brief", "what do i say about the van");
  await page.press("#brief", "Enter");
  let answered = true;
  try {
    await page.waitForSelector("#askPanel:not([hidden])", { timeout: 10000 });
  } catch {
    answered = false;
  }
  say(answered, "Enter alone sends a question", answered ? "" : "the panel never opened");

  if (answered) {
    await page.waitForFunction(
      () => {
        const l = document.getElementById("askLead");
        return l && l.textContent.trim() && !/Reading your footage/.test(l.textContent);
      },
      { timeout: 10000 },
    ).catch(() => {});
    /* The scroll is smooth, so let it land before measuring where it landed. */
    await page.waitForTimeout(900);

    const lead = (await page.$eval("#askLead", (e) => e.textContent.trim()).catch(() => "")) || "";
    say(!!lead, "and the answer says something in a sentence", JSON.stringify(lead));

    /*
     * THE ANSWER IS WHERE YOU CAN READ IT.
     *
     * Not "the panel is not hidden" — it was never hidden, it was 17 pixels
     * tall on screen at the bottom of a window nobody had scrolled.
     */
    const box = await page.$eval("#askPanel", (e) => {
      const r = e.getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) };
    });
    const shown = Math.max(0, Math.min(box.bottom, 900) - Math.max(box.top, 0));
    say(
      box.h > 0 && shown >= Math.min(box.h, 200),
      "and the page moves so you can read it",
      shown + "px of a " + box.h + "px answer on screen, top at " + box.top,
    );

    /*
     * TIMED LINES YOU CAN JUMP TO — the Manual's own promise: "it answers
     * with the lines themselves, timed, so you can jump straight to them."
     * A quote with no link is a search result; the link is the feature.
     */
    const links = await page.$$eval("#askPanel a[href*='/source/']", (as) =>
      as.map((a) => a.getAttribute("href") || ""),
    );
    const timed = links.filter((h) => /\?t=\d+/.test(h));
    say(
      links.length === 0 || timed.length === links.length,
      "and every line it shows jumps to where it was said",
      timed.length + " of " + links.length + " carry a timestamp",
    );
  }

  /* ── Shift+Enter still writes a line ─────────────────────────────────── */
  posts.length = 0;
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.fill("#brief", "line one");
  await page.press("#brief", "Shift+Enter");
  await page.waitForTimeout(600);
  say(posts.length === 0, "Shift+Enter does not send", posts.join(", "));
  say(
    /\n$/.test(await page.$eval("#brief", (e) => e.value)),
    "Shift+Enter writes a second line",
    JSON.stringify(await page.$eval("#brief", (e) => e.value)),
  );

  /* ── AN INSTRUCTION MAKES NOTHING UNTIL IT IS TOLD WHICH VIDEO ───────── */
  const before = await countProjects(page);
  posts.length = 0;
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.fill("#brief", "cut the hedges");
  await page.press("#brief", "Enter");
  await page.waitForTimeout(3500);

  say(
    !posts.some((u) => u.startsWith("/api/begin")),
    "an instruction is not assembled just to find out it was one",
    posts.join(", ") || "(no POST at all)",
  );
  say(
    (await page.$eval("#askPanel", (e) => e.hidden).catch(() => true)) === true,
    "and no half-written answer is left on screen",
  );
  const picker = await page.$("#pick-source");
  say(
    !!picker && !(await picker.evaluate((e) => e.hidden)),
    "and it asks which video instead",
    picker ? "the picker is there but hidden" : "no picker at all",
  );

  const after = await countProjects(page);
  say(
    before === null || after === null || before === after,
    "and nothing was made behind your back",
    before + " projects before, " + after + " after",
  );

  if (errs.length) say(false, "nothing threw", errs.slice(0, 3).join("; "));

  await browser.close();

  if (bad.length) {
    console.log("\n✘ composer — one field, and it does not behave like one.");
    for (const b of bad) console.log("    " + b);
    process.exit(1);
  }
  console.log("\n✔ composer — Enter sends, a question is answered where you can read it, an instruction makes nothing");
}

main()
  .then(() => {
    /* 78 means "passed, but something went unchecked" — see check-editor.cjs,
       which explains the code and the reason it is not 0. */
    if (SKIPS.length) process.exit(78);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
