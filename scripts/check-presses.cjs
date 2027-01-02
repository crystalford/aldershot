#!/usr/bin/env node
/**
 * A PRESS, AND WHAT IT DID.
 *
 * The other checks look. check-fidelity reads every string on every page,
 * check-walk visits every page and counts its controls, the tests read the
 * HTML a page renders. Almost none of them presses a thing and waits to see
 * what changed, and what that misses is a kind of bug of its own:
 *
 *   - "calmest first" was read, saved, said back as done, and the cut stayed
 *     one thread at a time: the place rules are stored dropped the order on
 *     the way back, and a plan's own order with it (10 Dec);
 *   - every instruction typed into the composer threw in the browser, from
 *     an older handler bound to the same form, and nothing looked wrong
 *     because the right handler ran too (10 Dec);
 *   - the Footage view's buttons did nothing for two days (review, 9 Dec).
 *
 * Each was found by a person happening to press it. So this presses: a
 * short list of real controls, on a cut and a film it makes for itself from
 * the fixture, in a real browser. A press passes when the thing it is for
 * has happened where a person would see it, and the page threw nothing.
 *
 * WHAT GOES ON THE LIST: a control whose press crosses something the other
 * checks can't see across — the browser's script to a route, a route to the
 * store, the store back to the page. One press per crossing is enough; this
 * is not every button, and check-walk's count is what says none is dead
 * markup.
 *
 * Makes its own cut and its own film each run and leaves the fixture's as
 * they were, so the checks that read those see what they expect.
 *
 * Needs a dev server with the fixture seeded; skips (78) without one, like
 * the editor check. Localhost only: it writes.
 */
/* A picture that is red all over, and under it who is in it: somebody in the left half and nobody in the right. */
const CUT_MP4 = "AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAUVbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAABD90cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAABIAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAEAAABAAAAAAO3bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAA8AAAAeABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAADYm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAyJzdGJsAAAAwnN0c2QAAAAAAAAAAQAAALJhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAASABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAAOGF2Y0MBZAAK/+EAG2dkAAqscgREL+XARAAAAwAEAAADAPA8SJYRgAEABmjoQ7LIsP34+AAAAAAQcGFzcAAAAAEAAAABAAAAFGJ0cnQAAAAAAAAZRAAAGUQAAAAYc3R0cwAAAAAAAAABAAAAPAAAAgAAAAAUc3RzcwAAAAAAAAABAAAAAQAAAPhjdHRzAAAAAAAAAB0AAAABAAAEAAAAAAEAABQAAAAAAQAACAAAAAADAAAAAAAAAAQAAAIAAAAAAQAAFAAAAAABAAAIAAAAAAMAAAAAAAAABAAAAgAAAAABAAAUAAAAAAEAAAgAAAAAAwAAAAAAAAAEAAACAAAAAAEAABQAAAAAAQAACAAAAAADAAAAAAAAAAQAAAIAAAAAAQAAFAAAAAABAAAIAAAAAAMAAAAAAAAABAAAAgAAAAABAAAUAAAAAAEAAAgAAAAAAwAAAAAAAAAEAAACAAAAAAEAAAwAAAAAAQAABAAAAAABAAAAAAAAAAIAAAIAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAA8AAAAAQAAAQRzdHN6AAAAAAAAAAAAAAA8AAADEQAAABMAAAAMAAAADAAAAAwAAAAMAAAADAAAAAwAAAAMAAAADAAAABQAAAANAAAADQAAAA0AAAANAAAADQAAAA0AAAANAAAADQAAABYAAAANAAAADQAAAA0AAAANAAAADQAAAA0AAAANAAAADQAAABgAAAANAAAADQAAAA0AAAANAAAADQAAAA0AAAANAAAADQAAABkAAAANAAAADQAAAA0AAAANAAAADQAAAA0AAAANAAAADQAAABoAAAANAAAADQAAAA0AAAANAAAADQAAAA0AAAANAAAADQAAABwAAAANAAAADQAAAA0AAAANAAAAFHN0Y28AAAAAAAAAAQAABUUAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAAGWW1kYXQAAAK9BgX//7ncRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MSByZWY9MTYgZGVibG9jaz0xOjA6MCBhbmFseXNlPTB4MzoweDEzMyBtZT11bWggc3VibWU9MTAgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0yNCBjaHJvbWFfbWU9MSB0cmVsbGlzPTIgOHg4ZGN0PTEgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz0yIGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBzdGl0Y2hhYmxlPTEgY29uc3RyYWluZWRfaW50cmE9MCBiZnJhbWVzPTggYl9weXJhbWlkPTIgYl9hZGFwdD0yIGJfYmlhcz0wIGRpcmVjdD0zIHdlaWdodGI9MSBvcGVuX2dvcD0wIHdlaWdodHA9MiBrZXlpbnQ9MjUwIGtleWludF9taW49MjUgc2NlbmVjdXQ9NDAgaW50cmFfcmVmcmVzaD0wIHJjX2xvb2thaGVhZD02MCByYz1jcmYgbWJ0cmVlPTEgY3JmPTMwLjAgcWNvbXA9MC42MCBxcG1pbj0wIHFwbWF4PTY5IHFwc3RlcD00IGlwX3JhdGlvPTEuNDAgYXE9MToxLjAwAIAAAABMZYiBAAX//sdv5lkArBAvU+Bwc2TLC1uy3L7yR06kQAFur6azhUktE48Gf6aPbDz7VVWEDXMbT4lViNrsJxe1CIStqJePPy8Adx+CYQAAAA9BmgktiF///e28N29z1IAAAAAIQZ4QhxCPFVEAAAAIAZ4YJoi/HfAAAAAIAZ4YRoi/HfEAAAAIAZ4YZoi/HfEAAAAIAZ4YrUi/HfEAAAAIAZ4YzUi/HfEAAAAIAZ4Y7Ui/HfAAAAAIAZ4ZDUi/HfAAAAAQQZoaSTUCAtEymBC//eE34QAAAAlBniGlxCP/FVAAAAAJAZ4pRaIv/x3wAAAACQGeKWWiL/8d8QAAAAkBnimFoi//HfEAAAAJAZ4pzJIv/x3xAAAACQGeKeySL/8d8AAAAAkBnioMki//HfAAAAAJAZ4qLJIv/x3xAAAAEkGaK2m1AgLa0TKYAQv//eE34AAAAAlBnjLEsQj/FVAAAAAJAZ46ZKiL/x3xAAAACQGeOoSoi/8d8AAAAAkBnjqkqIv/HfEAAAAJAZ467NIv/x3xAAAACQGeOwzSL/8d8AAAAAkBnjss0i//HfEAAAAJAZ47TNIv/x3wAAAAFEGaPIiNQIC2trRMpgAEK//8hKmBAAAACUGeQ+TxCP8VUQAAAAkBnkuE6Iv/HfAAAAAJAZ5LpOiL/x3wAAAACQGeS8Toi/8d8QAAAAkBnkwMRIv/HfAAAAAJAZ5MLESL/x3xAAAACQGeTExEi/8d8AAAAAkBnkxsRIv/HfEAAAAVQZpNqK1AgLa2trRMpgAAQr/8hKmBAAAACUGeVQRMQj8VUQAAAAkBnlykSiL/HfEAAAAJAZ5cxEoi/x3wAAAACQGeXORKIv8d8AAAAAkBnl0sVIv/HfEAAAAJAZ5dTFSL/x3wAAAACQGeXWxUi/8d8AAAAAkBnl2MVIv/HfEAAAAWQZpeyM1AgLa2tra0TKYAAAQj//pZEQAAAAlBnmYkXEI/FVEAAAAJAZ5txFoi/x3wAAAACQGebeRaIv8d8AAAAAkBnm4EWiL/HfEAAAAJAZ5uTGSL/x3wAAAACQGebmxki/8d8AAAAAkBnm6MZIv/HfEAAAAJAZ5urGSL/x3wAAAAGEGab2jtQIC2tra2trRMpgAAAwBF/4cMeQAAAAlBnncEbEf/FzEAAAAJAZ5+5Goi/x3wAAAACQGefyx0i/8d8QAAAAkBnn9MdIv/HfA=";
const MP4 = "AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAP8bW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAB9AAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAyZ0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAB9AAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAAAkAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAfQAAAIAAABAAAAAAKebWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAAUABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAACSW1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAglzdGJsAAAAwXN0c2QAAAAAAAAAAQAAALFhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAAJABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAAN2F2Y0MBZAAK/+EAGmdkAAqscgREf58BEAAAAwAQAAADAUDxIlhGAQAGaOhDssiw/fj4AAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAABcMAAAXDAAAABhzdHRzAAAAAAAAAAEAAAAUAAAEAAAAABRzdHNzAAAAAAAAAAEAAAABAAAAgGN0dHMAAAAAAAAADgAAAAEAAAgAAAAAAQAAHAAAAAABAAAMAAAAAAIAAAAAAAAAAgAABAAAAAABAAAgAAAAAAEAAAwAAAAAAgAAAAAAAAADAAAEAAAAAAEAAAgAAAAAAQAAGAAAAAABAAAIAAAAAAEAAAAAAAAAAgAABAAAAAAcc3RzYwAAAAAAAAABAAAAAQAAABQAAAABAAAAZHN0c3oAAAAAAAAAAAAAABQAAARCAAAALQAAABMAAAARAAAAEwAAAA8AAAAPAAAANwAAAA4AAAANAAAADgAAAA8AAAAOAAAADgAAABcAAAAgAAAAEQAAAA4AAAAOAAAAEAAAABRzdGNvAAAAAAAAAAEAAAQsAAAAYnVkdGEAAABabWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAbWRpcmFwcGwAAAAAAAAAAAAAAAAtaWxzdAAAACWpdG9vAAAAHWRhdGEAAAABAAAAAExhdmY2MC4xNi4xMDAAAAAIZnJlZQAABcttZGF0AAACvQYF//+53EXpvebZSLeWLNgg2SPu73gyNjQgLSBjb3JlIDE2NCByMzEwOCAzMWUxOWY5IC0gSC4yNjQvTVBFRy00IEFWQyBjb2RlYyAtIENvcHlsZWZ0IDIwMDMtMjAyMyAtIGh0dHA6Ly93d3cudmlkZW9sYW4ub3JnL3gyNjQuaHRtbCAtIG9wdGlvbnM6IGNhYmFjPTEgcmVmPTE2IGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDM6MHgxMzMgbWU9dW1oIHN1Ym1lPTEwIHBzeT0xIHBzeV9yZD0xLjAwOjAuMDAgbWl4ZWRfcmVmPTEgbWVfcmFuZ2U9MjQgY2hyb21hX21lPTEgdHJlbGxpcz0yIDh4OGRjdD0xIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PS0yIHRocmVhZHM9MSBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgc3RpdGNoYWJsZT0xIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz04IGJfcHlyYW1pZD0yIGJfYWRhcHQ9MiBiX2JpYXM9MCBkaXJlY3Q9MyB3ZWlnaHRiPTEgb3Blbl9nb3A9MCB3ZWlnaHRwPTIga2V5aW50PTI1MCBrZXlpbnRfbWluPTEwIHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NjAgcmM9Y3JmIG1idHJlZT0xIGNyZj00MC4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCBpcF9yYXRpbz0xLjQwIGFxPTE6MS4wMACAAAABfWWIgQAGv9QdVp08b0hu9ymcjmugPqvwq+5mm4fa7QrjEceRicSksXcEF7P5mEFjYxc+koVCZqC88OSEPU42wfHyw2/J0YvHTuxw3/eods91v+X/9CNUcH5pyCXVSL4wLSRRZ5lOJmIB2ha+ZFgdnjebdHiBNWKsjw8Ohnpc2XZCivrPLs1I60Nyd1e6nJzk7yXg/+jqpL+qWxU7hC25muwHoxgl5Vrj5Sue7ch8fHu6+JD0hT3xNHPYoO6p5eeojgui8FEJCTQmqbP7qvfuRapUSn2u2YDUZTNONQ+N+ZOClX5856namiff6ZDymtHAC5fB1HlRYukfy/TszwU/tfURNMYChIpzku7zGxAF7yK4pUX6MbmLKMhkJ2A8b97qIQ9ip99k0xzpUjGr4kNCVZqvvM0PRxf9gJBJ7KkbxlA3O4VGUYKPbZrm/ss6tCLX1nX1lRwiKlUCpWlF5033Wgh+s4ngZphbgNROkg4L5EA7w85CA0ZyYnQz/72fbwAAAClBmgjNiHP/40so+n5m9yafd7xUayWzvtKAgf/aPmzGEfIVTFpV3OBbgAAAAA9BnhBnEEn/9rP17Me8+JMAAAANAZ4YJogs//yQRqhU3AAAAA8BnhhOiCz/+NRLf/BafB0AAAALAZ4YjUgs/9UffD0AAAALAZ4YrUgs/9TK6IEAAAAzQZoZqTUCAtEymBBB//cgvX3giaBc02f+ZGlPtsT6H+ofZh2+RysiGHWkLM39nkHWPknVAAAACkGeIS3EEn/d/OAAAAAJAZ4o7aILP7WAAAAACgGeKQ2iCz/XxvEAAAALAZ4pTJILP+KEpnAAAAAKAZ4pbJILP+HvwAAAAAoBnimMkgs/4e/BAAAAE0GaKcm1AgLa0TKYAQQfncgXG0kAAAAcQZoyafwIFLa0TKYAEFn/skZfF/MFqc4wfEpOwQAAAA1BnjoM0QTf0taeaXrgAAAACgGeQezIgs/RzWAAAAAKAZ5CLPILP9MAhQAAAAwBnkJM8gs/1ayoH4A=";
const SURFACES = require("./surfaces.cjs");
const { chromium } = require("playwright");
const { chromeOptions } = require("./chrome.cjs");

const BASE = process.env.BASE || "http://localhost:8787";
const SOURCES = ["fix-source-kitchen", "fix-source-van"];

const bad = [];
const say = (ok, name, detail) => {
  if (ok) return console.log("    ✓ " + name);
  bad.push(detail ? name + " — " + detail : name);
  console.log("    ✗ " + name + (detail ? " — " + detail : ""));
};

async function main() {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE)) {
    console.log("\n✘ presses — refusing to run against " + BASE + ". It makes a cut and a film. Localhost only.");
    process.exit(1);
  }
  try {
    await fetch(BASE + "/api/projects");
  } catch {
    console.log("⚠ presses — SKIPPED: no dev server at " + BASE + ".");
    process.exit(78);
  }

  /* A camera and a microphone that are always there and never ask: the booth's camera is pressed below (src/ui/pages/film-record.ts). */
  const browser = await chromium.launch(chromeOptions({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] }));
  const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
  /* The film's presses were written for the page before the one it opens on now (decision 209), which is kept whole and is a press away. The new page has its own, below, and takes this off. */
  await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]);
  /* What was changed plays over the film by itself (src/ui/pages/film-watch.ts): off, but for the press that is about it. */
  await page.addInitScript(() => { try { if (localStorage.getItem("film-watch-auto") === null) localStorage.setItem("film-watch-auto", "false"); } catch (e) {} });
  /* Anything the page throws, with the press it happened under. */
  let during = "opening";
  const threw = [];
  page.on("pageerror", (e) => threw.push(during + ": " + String(e).split("\n")[0]));
  const press = async (name, fn) => {
    /* ONLY="some words of its name" presses one by itself, for a press that starts from nothing. */
    if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
    during = name;
    const before = threw.length;
    let detail = "";
    let ok = false;
    try {
      const out = await fn();
      ok = out === true;
      if (!ok) detail = typeof out === "string" ? out : "it didn't happen";
    } catch (e) {
      detail = String(e && e.message ? e.message : e).split("\n")[0];
    }
    if (threw.length > before) {
      ok = false;
      detail = (detail ? detail + "; " : "") + "the page threw: " + threw.slice(before).join(" | ");
    }
    say(ok, name, detail);
  };

  /*
   * A press here often ends in the page loading itself again, some time
   * after the click returns. So nothing below waits on a load: it asks the
   * page the question again until the answer is the one wanted or the time
   * is up, and a question that lands mid-load is simply asked again.
   */
  const until = async (ask, ms = 12000) => {
    const end = Date.now() + ms;
    let last;
    for (;;) {
      try {
        last = await ask();
        if (last === true) return true;
      } catch (e) {
        last = String(e && e.message ? e.message : e).split("\n")[0];
      }
      if (Date.now() > end) return last;
      await new Promise((r) => setTimeout(r, 300));
    }
  };
  const go = async (url) => {
    for (let i = 0; ; i++) {
      try {
        return await page.goto(url, { waitUntil: "networkidle" });
      } catch (e) {
        if (i >= 3) throw e;
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  };

  /*
   * THE DIAL, PUT WHERE A NEW ACCOUNT HAS IT. On Ask, a typed instruction is
   * proposed and waits for Add, and every press below that types one reports
   * "no answer came back". It is the account's setting, so a run before this
   * one (or a person) can have left it anywhere: found when a sweep that
   * pressed every button pressed the dial. The route only steps from the
   * mode it is told the dial showed, so it is stepped until it shows
   * Recommend.
   */
  {
    const press = async (from) => (await (await page.request.post(BASE + "/api/account/ask-mode", { data: { from } })).json().catch(() => ({}))).mode;
    let mode = await press("-");
    for (let i = 0; i < 3 && mode && mode !== "rec"; i++) mode = await press(mode);
    if (mode !== "rec") console.log("    · the dial could not be set to Recommend (it says " + mode + "); typed instructions may be proposed and not applied");
  }

  console.log("\n  a cut of the fixture's two videos");
  const made = await (await page.request.post(BASE + "/api/begin", { data: { brief: "the van and the kitchen, what went wrong", sourceIds: SOURCES } })).json().catch(() => ({}));
  const pid = made.projectId || made.id || String(made.href || "").split("/")[2];
  if (!pid) {
    console.log("⚠ presses — SKIPPED: no cut could be made from the fixture's videos. Run `node scripts/seed-fixture.cjs`.");
    await browser.close();
    process.exit(78);
  }
  const cut = (view) => go(BASE + "/p/" + pid + "/cut" + (view ? "?view=" + view : ""));
  /* Type it and press Enter, as a person does, and wait for the answer to land in the conversation. */
  const tell = async (sentence) => {
    await cut();
    /* What the conversation says, not how many turns it shows: it shows only its latest few, so a count stops
       growing once enough has been said, and every later press that typed something reported no answer. */
    const talk = () => page.locator(".asst-talk").innerText({ timeout: 2000 }).catch(() => "");
    const was = await talk();
    const box = page.locator(".asst textarea").first();
    await box.fill(sentence);
    await box.press("Enter");
    const got = await until(async () => { const now = await talk(); return (now !== was && now.includes(sentence)) || "no answer came back in the conversation"; }, 15000);
    if (got !== true) throw new Error(String(got));
  };
  const currentOrder = async () => {
    await cut("rules");
    return page.locator(".rule-order[data-current]").first().innerText().catch(() => "");
  };

  /* THE CUT'S CONVERSATION IN WORDS (src/cut-chat.ts). Here there is no model, so the press is that a question goes to the conversation,
     shows in it at once with no reload, and when nothing comes back says so in the reply and gives back what was typed. */
  await press("a question in the cut's box is talked over in place, and says so when it can't be answered", async () => {
    await cut();
    const asked = "what do you think of the opening?";
    const posted = page.waitForRequest((r) => r.url().endsWith("/chat") && r.method() === "POST", { timeout: 10000 }).catch(() => null);
    const marker = await page.evaluate(() => (window.__noReload = 1));
    const box = page.locator(".asst textarea").first();
    await box.fill(asked);
    await box.press("Enter");
    if (!(await posted)) return "the box didn't go to /chat";
    const got = await until(async () => {
      const said = await page.locator(".asst-talk .turn-talk").last().innerText({ timeout: 2000 }).catch(() => "");
      const reply = await page.locator(".asst-talk .turn-reply").last().innerText({ timeout: 2000 }).catch(() => "");
      return (said.includes(asked) && reply.trim().length > 0 && reply.trim() !== "…") || "what was asked and a reply aren't in the conversation";
    }, 30000);
    if (got !== true) return got;
    if ((await page.evaluate(() => window.__noReload)) !== marker) return "the page reloaded";
    return true;
  });
  await press("typing an order into the conversation changes the order the cut runs in", async () => {
    await tell("as it happened");
    const got = await currentOrder();
    return got === "as it happened" || "the Rules tab says the cut runs “" + got + "”";
  });
  await press("and an order the prototype has no chip for is still the cut's order when the page comes back", async () => {
    await tell("calmest first");
    const got = await currentOrder();
    return got === "calmest first" || "the Rules tab says the cut runs “" + got + "”";
  });
  await press("pressing an order's chip changes it back", async () => {
    await cut("rules");
    await page.locator('.rule-order[data-order="strand"]').first().click();
    return until(async () => (await page.locator(".rule-order[data-current]").first().innerText({ timeout: 2000 })) === "one thread at a time" || "the chip pressed isn't the current one");
  });
  await press("a segment of the strip under the player goes to its line from a tab that has no lines on it", async () => {
    await cut("footage");
    const seg = page.locator(".strip-seg").first();
    if (!(await seg.count())) return "the Footage tab has no strip under its player";
    const id = await seg.getAttribute("data-block");
    await seg.click();
    /* The Cut tab, at that line: it is the page's current line once it has gone there. */
    const there = await until(async () => /\/cut$/.test(new URL(page.url()).pathname + new URL(page.url()).search) && (await page.locator('#blocks .blk[data-block="' + id + '"][data-here="1"]').count()) === 1);
    return there === true || "it stayed on " + page.url().replace(BASE, "");
  });
  await press("a chip under the conversation is a sentence the cut understands", async () => {
    await cut("rules");
    const chip = page.locator('.verb-ask[data-ask="put the strongest line first"]').first();
    if (!(await chip.count())) return "the chip isn't there";
    await chip.click();
    const got = await until(async () => { await cut("rules"); return (await page.locator(".rule-order[data-current]").first().innerText({ timeout: 2000 })) === "sharpest line first"; }, 12000);
    if (got !== true) return "the cut doesn't start on the sharpest line after the chip";
    await page.locator('.rule-order[data-order="strand"]').first().click();
    return until(async () => (await page.locator(".rule-order[data-current]").first().innerText({ timeout: 2000 })) === "one thread at a time" || "the order didn't go back");
  });
  await press("a rule switched off and then asked for again in words comes back on, and the cut keeps its rules", async () => {
    await cut("rules");
    const before = await page.locator(".rule-card").count();
    if (before < 3) return "the cut has too few rules to try this on";
    /* "Take out the hellos and the mic checks" is one of the three every cut starts with. */
    const off = await page.request.post(BASE + "/api/projects/" + pid + "/rules/r-drop-housekeeping", { data: { on: false } });
    if (off.status() !== 200) return "the rule couldn't be switched off (" + off.status() + ")";
    await tell("take out the hellos");
    await cut("rules");
    const after = await page.locator(".rule-card").count();
    if (after !== before) return "the cut had " + before + " rules and now has " + after;
    return (await page.locator('.rule-toggle[data-rule="r-drop-housekeeping"][data-on="1"]').count()) === 1 || "the rule is not back on";
  });
  /* A Supercut's count (src/cut-marks.ts): said, it is a rule on the Rules tab, and the cut's preview draws it over the
     video, "1 of N" on the first moment, from the same list the render draws it from. */
  await press("Count them on screen is a rule, and Watch the cut shows the count over the video", async () => {
    await tell("count them on screen");
    await cut("rules");
    if ((await page.locator(".rule-card", { hasText: "Count them on screen." }).count()) !== 1) return "no rule was made of it";
    await cut();
    const watch = page.locator(".pl-cut").first();
    if (!(await watch.count())) return "the cut has no Watch the cut";
    await watch.click();
    const shown = await until(async () => /^1 of \d+$/.test(((await page.locator(".cut-count").first().textContent({ timeout: 1000 }).catch(() => "")) || "").trim()) || "nothing counted over the video", 8000);
    await page.request.post(BASE + "/api/projects/" + pid + "/rules/r-show-count", { data: { on: false } });
    if (shown !== true) return shown;
    if ((await watch.getAttribute("aria-pressed")) === "true") await watch.click();
    return true;
  });
  /* How long (src/ui/pages/cut.ts, lengthControl): let go at 15 seconds and the cut is made again under it, with the
     length rule the sentence makes; all the way to the end and the rule is off and the cut is its full length. */
  await press("the How long slider, let go at 15 seconds, makes the cut under 15 seconds, and at the end its full length", async () => {
    await cut("rules");
    const range = page.locator(".cut-length-range").first();
    if (!(await range.count())) return "the Rules tab has no How long";
    const full = Number(await range.getAttribute("max"));
    if (!(full > 15)) return "the cut is only " + full + " seconds long, too short to try";
    /* The fixture's cut is short: the least the control goes, 15 seconds. */
    const letGo = async (v) => {
      await range.evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, v);
      await page.waitForLoadState("networkidle");
      await until(async () => (await page.locator(".cut-length-range").first().isEnabled()) || "still waiting", 8000);
    };
    await letGo(15);
    const said = ((await page.locator(".cut-length-says").first().textContent()) || "").trim();
    const m = /^Under 0:15, runs (\d+):(\d\d)$/.exec(said);
    if (!m) return "after 15 seconds it says “" + said + "”";
    if (Number(m[1]) * 60 + Number(m[2]) > 15) return "the cut runs " + m[1] + ":" + m[2] + ", longer than 15 seconds";
    if ((await page.locator(".rule-card", { hasText: "Keep it under 15 seconds." }).count()) !== 1) return "no length rule in the cut's words";
    await letGo(full);
    const back = ((await page.locator(".cut-length-says").first().textContent()) || "").trim();
    return /^Full length, \d+:\d\d$/.test(back) || "at the end it says “" + back + "”";
  });
  await press("a phrase the conversation offers when it understands nothing is one it understands", async () => {
    await tell("no passport");
    await cut("rules");
    return (await page.locator(".rule-card", { hasText: "No passport." }).count()) === 1 || "no rule was made of it";
  });
  await press("a cut about one thing is still about it, in the same order, after an order is pressed away and back", async () => {
    /* Its own cut: the sentence names one thing the fixture's videos say a few times. */
    const one = await (await page.request.post(BASE + "/api/begin", { data: { brief: "the kettle", sourceIds: SOURCES } })).json().catch(() => ({}));
    const kid = one.projectId || one.id || String(one.href || "").split("/")[2];
    if (!kid) return "no cut could be made about the kettle";
    const runs = async () => {
      const o = await (await page.request.get(BASE + "/api/projects/" + kid + "/timeline.otio")).json();
      const names = [];
      const walk = (n) => {
        if (!n || typeof n !== "object") return;
        if (/^Clip/.test(String(n.OTIO_SCHEMA || ""))) names.push(String(n.name || ""));
        for (const v of Object.values(n)) walk(v);
      };
      walk(o);
      return names;
    };
    const first = await runs();
    if (!first.length || !first.every((n) => /kettle/i.test(n))) return "the first cut isn't only the kettle: " + JSON.stringify(first.map((n) => n.slice(0, 24)));
    await go(BASE + "/p/" + kid + "/cut?view=rules");
    if (!/Only what.s about .the kettle./.test(await page.locator(".rule-card").first().innerText())) return "the Rules tab doesn't say what the cut is about";
    await page.locator('.rule-order[data-order="time"]').first().click();
    if ((await until(async () => (await page.locator(".rule-order[data-current]").first().innerText({ timeout: 2000 })) === "as it happened")) !== true) return "the order didn't change";
    await page.locator('.rule-order[data-order="strand"]').first().click();
    if ((await until(async () => (await page.locator(".rule-order[data-current]").first().innerText({ timeout: 2000 })) === "one thread at a time")) !== true) return "the order didn't change back";
    const after = await runs();
    return JSON.stringify(after) === JSON.stringify(first) || "it was " + JSON.stringify(first.map((n) => n.slice(0, 20))) + " and is now " + JSON.stringify(after.map((n) => n.slice(0, 20)));
  });
  await press("choosing the moment the cut ends on puts it last in the exported timeline, and the order can have it back", async () => {
    /* The cut as its editor would open it: every clip's name, in the order it runs. */
    const runs = async () => {
      const o = await (await page.request.get(BASE + "/api/projects/" + pid + "/timeline.otio")).json();
      const names = [];
      const walk = (n) => {
        if (!n || typeof n !== "object") return;
        if (/^Clip/.test(String(n.OTIO_SCHEMA || ""))) names.push(String(n.name || ""));
        for (const v of Object.values(n)) walk(v);
      };
      walk(o);
      return names;
    };
    await cut("footage");
    if ((await page.locator('#closer[data-state="none"]').count()) !== 1) return "the Footage tab doesn't ask which moment it ends on";
    /* Not the one it already ends on, or the press would prove nothing. */
    const before = await runs();
    const options = await page.locator("#closer option").allInnerTexts();
    const want = options.find((t) => !before.at(-1).startsWith(t.replace(/…$/, "").slice(0, 20)));
    if (!want) return "there is nothing to choose that isn't already last";
    await page.locator("#closer select").selectOption({ label: want });
    await page.locator("#closer form:has(select) button[type=submit]").click();
    if ((await until(async () => (await page.locator('#closer[data-state="chosen"]').count()) === 1)) !== true) return "the tab doesn't say it ends on it";
    const after = await runs();
    if (!after.at(-1).startsWith(want.replace(/…$/, "").slice(0, 20))) return "the timeline ends on “" + after.at(-1).slice(0, 40) + "”, not on the one chosen";
    if (after.length !== before.length) return "choosing where it ends changed how many clips are in it";
    await page.locator("[data-closer-off]").click();
    return (await until(async () => (await page.locator('#closer[data-state="none"]').count()) === 1)) === true || "Let the order decide left it chosen";
  });
  await press("pressing a moment that is in the cut takes it out, and pressing it again puts it back", async () => {
    await cut("footage");
    const row = page.locator('.moment-list .moment-hand[data-in="1"]').first();
    const id = await row.getAttribute("data-moment");
    const state = async (want) => (await page.locator('.moment-list .moment-hand[data-moment="' + id + '"]').getAttribute("data-in", { timeout: 2000 })) === want;
    await row.click();
    if ((await until(() => state("0"))) !== true) return "it is still in the cut";
    await page.locator('.moment-list .moment-hand[data-moment="' + id + '"]').click();
    return (await until(() => state("1"))) === true || "it didn't come back";
  });
  await press("asking to confirm every clip lists them, and confirming one moves the count", async () => {
    await tell("I confirm every clip before it goes out");
    await cut("footage");
    const head = () => page.locator("#confirm > div").first().innerText();
    const was = await head().catch(() => "");
    if (!/^0 of \d+ confirmed/.test(was)) return "the list says “" + was + "”";
    await page.locator("#confirm [data-left] button").first().click();
    return until(async () => /^1 of \d+ confirmed/.test(await head()) || "after one press it says “" + (await head()) + "”");
  });
  await press("and the cut can't be rendered until they all are", async () => {
    const res = await page.request.post(BASE + "/api/renders", { data: { projectId: pid, format: "mp4_720", aspect: "16:9" } });
    const said = (await res.json().catch(() => ({}))).error || "";
    return (res.status() === 409 && /confirmed\. It can’t go out until/.test(said)) || "the render answered " + res.status() + " “" + said + "”";
  });

  console.log("\n  a film from a pasted script");
  during = "making a film";
  const res = await page.request.post(BASE + "/film/new", { form: { title: "Presses", script: "The kettle was in a box marked books.\n\nIt took eleven days to find it.\n\nNext time I label the boxes." }, maxRedirects: 0 });
  const fid = String(res.headers()["location"] || "").split("/")[2];
  if (!fid) say(false, "a film is made from a pasted script", "it answered " + res.status());
  else {
    await press("a way to tell a scene is taken with one press, and put back with one", async () => {
      await go(BASE + "/p/" + fid + "/film/scenes");
      const way = page.locator('[data-way="kinetic"]').first();
      if (!(await way.count())) return "the scene is offered no way to tell it";
      await way.locator("button").click();
      if ((await until(async () => (await page.locator('[data-way="kinetic"][data-on]').count()) === 1)) !== true) return "it isn't told that way after the press";
      await page.locator('[data-way="kinetic"] button').first().click();
      return (await until(async () => (await page.locator('[data-way="kinetic"]:not([data-on])').count()) === 1)) === true || "As planned left it on";
    });
    /* The speed ramp (src/film-ramp.ts). The page offers it because a line names a stretch of time; the press
       has to reach the film: the shot playing with a clock racing over it, for the stretch the line named. */
    await press("a speed ramp is taken where a line names a stretch of time, the film plays it with a racing clock, and one press puts it back", async () => {
      const ramps = async () => {
        await go(BASE + "/p/" + fid + "/film");
        return page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.filter((s) => s.ramp).map((s) => ({ span: s.ramp.span, dur: s.dur, at: s.startS })));
      };
      await go(BASE + "/p/" + fid + "/film/scenes");
      const way = page.locator('[data-way="ramp"]').first();
      if (!(await way.count())) return "a scene whose line says eleven days is not offered a speed ramp";
      await way.locator("button").click();
      if ((await until(async () => (await page.locator('[data-way="ramp"][data-on]').count()) === 1)) !== true) return "it isn't told that way after the press";
      const on = await ramps();
      if (on.length !== 1 || on[0].span !== 11 * 86400) return "the film's shots are " + JSON.stringify(on) + ", not one ramp through eleven days";
      if (on[0].dur < 8) return "the ramp was left " + on[0].dur + " seconds to run in";
      await page.locator(".now-play").click();
      const drawn = await until(async () => (await page.locator(".now-ramp").evaluate((e) => getComputedStyle(e).display === "block" && /×[\d,]+/.test(e.textContent))) === true, 20000);
      if (drawn !== true) return "the film played and no clock raced over the shot";
      await go(BASE + "/p/" + fid + "/film/scenes");
      await page.locator('[data-way="ramp"] button').first().click();
      if ((await until(async () => (await page.locator('[data-way="ramp"]:not([data-on])').count()) === 1)) !== true) return "As planned left it on";
      const off = await ramps();
      return off.length === 0 || "put back, and the film still has " + JSON.stringify(off);
    });
    /* Montage on a beat (src/film-montage.ts). Three photos go on a shot the way a person's own do, by upload; the
       scene then offers the montage; one press has to reach the film: the shot playing its pictures in turn, in
       the order they were put on, in the picture over the stage. And one press puts it back to the newest. */
    /* Video in a montage (src/film-montage.ts, since 18 Dec): a picture and then a video on a shot, told as a montage
       from its page. Playing, the first cut is the picture drawn by the marks; then the page's video plays the clip
       under them, with the marks' frame clear over it. A two-second test pattern, 64 by 36, made with ffmpeg. */
    await press("a picture and a video on a shot, told as a montage, play in turn: the video under the montage's marks", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, video montage", script: "The kettle was in a box marked books.\n\nNext time I label the boxes." }, maxRedirects: 0 });
      const mid = String(made.headers()["location"] || "").split("/")[2];
      if (!mid) return "no film was made";
      await page.request.post(BASE + "/p/" + mid + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "The boxes in the hall" }, maxRedirects: 0 });
      const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oaEBAALUARkFUI+kAAAAAElFTkSuQmCC";
      let up = await page.request.post(BASE + "/api/films/" + mid + "/clips?at=s1:0", { headers: { "content-type": "image/png" }, data: Buffer.from(png, "base64") });
      if (up.status() !== 200) return "the picture wasn't taken: " + up.status();
      await page.waitForTimeout(5);
      up = await page.request.post(BASE + "/api/films/" + mid + "/clips?at=s1:0", { headers: { "content-type": "video/mp4", "x-duration-ms": "2000" }, data: Buffer.from(MP4, "base64") });
      if (up.status() !== 200) return "the video wasn't taken: " + up.status();
      await go(BASE + "/p/" + mid + "/film/shot?at=s1:0");
      if (!(await page.locator('#stills video').count())) return "the shot's strip doesn't show the video";
      const option = page.locator('input[name="device"][value="montage"]');
      if (!(await option.count())) return "a shot of a picture and a video isn't offered the montage";
      /* How it's told is a row of the shot's page, shut until it is opened (decision 71). */
      await page.locator('[data-row="told"] > summary').click();
      await option.check();
      await Promise.all([page.waitForLoadState("load"), page.locator('form:has(input[name="device"][value="montage"]) button[type="submit"]').first().click()]);
      await go(BASE + "/p/" + mid + "/film");
      const sh = await page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots[0]);
      if (!sh.montage || sh.montage.cuts.length !== 2 || !sh.montage.cuts[1].video) return "the film's first shot is " + JSON.stringify(sh.montage) + ", not a montage of a picture and a video";
      /* THE CLIP IS OPEN BEFORE ITS CUT. Each file is made to take most of a second to arrive, and the first frame the
         clip is on screen has to have its picture: the owner's film went black at its cuts (26 Dec). */
      const slowly = async (r) => { await new Promise((ok) => setTimeout(ok, 800)); await r.continue().catch(() => {}); };
      await page.route("**/media/**", slowly);
      await go(BASE + "/p/" + mid + "/film");
      await page.evaluate(() => {
        const look = () => { const v = document.querySelector(".now-clip"); if (v && !v.hidden) window.__firstClip = v.readyState; else requestAnimationFrame(look); };
        requestAnimationFrame(look);
      });
      await page.locator(".now-play").click();
      const state = () => page.evaluate(() => {
        const v = document.querySelector(".now-clip"), r = document.querySelector(".now-ramp");
        return { video: v && !v.hidden, src: v ? v.getAttribute("src") : null, t: v ? v.currentTime : 0, clear: r ? !/fill="#0E0E11"/.test(r.innerHTML) : false };
      });
      if ((await until(async () => (await state()).video === false, 4000)) !== true) return "the picture's cut shows the video";
      if ((await until(async () => { const s = await state(); return s.video && s.src === sh.montage.cuts[1].image && s.clear; }, 12000)) !== true) return "the second cut never played the video under clear marks: " + JSON.stringify(await state());
      if ((await until(async () => (await state()).t > 0.2, 6000)) !== true) return "the video is on but isn't playing";
      const ready = await page.evaluate(() => window.__firstClip);
      await page.unroute("**/media/**", slowly);
      if (!(ready >= 2)) return "the clip came on screen with nothing to show yet (readyState " + ready + ")";
      return true;
    });

    /* A library's clip starts where its picture does (src/clip-opening.ts, decision 86). Two seconds of black, two of a
       still card, then bars that move: 64 by 36, made with ffmpeg. The library itself isn't asked: the clip is
       uploaded and its row given a library's credit, and the page is opened as the library's route opens it. */
    await press("a library's clip that opens on black and a title card starts where its picture does, once, and one somebody set stays", async () => {
      const OPENS = "AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAZxbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAALuAAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAABZt0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAALuAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAEAAAAAkAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAC7gAAAIAAABAAAAAAUTbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAAoAAAB4ABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAAEvm1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAABH5zdGJsAAAAvnN0c2QAAAAAAAAAAQAAAK5hdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAEAAJABIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANGF2Y0MBZAAK/+EAGWdkAAqs2UR/nwEQAAADABAAAAMBQPEiWWABAARo77yw/fj4AAAAABBwYXNwAAAAAQAAAAEAAAAUYnRydAAAAAAAAAlOAAAJTgAAABhzdHRzAAAAAAAAAAEAAAB4AAAEAAAAAERzdHNzAAAAAAAAAA0AAAABAAAACwAAABUAAAAfAAAAKQAAADIAAAA7AAAARAAAAE0AAABWAAAAXwAAAGgAAABxAAABOGN0dHMAAAAAAAAAJQAAAAEAAAgAAAAAAQAAFAAAAAABAAAIAAAAAAEAAAAAAAAAAQAABAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAAAIAAAgAAAAAAQAAFAAAAAABAAAIAAAAAAEAAAAAAAAAAQAABAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAAAIAAAgAAAAAAQAAFAAAAAABAAAIAAAAAAEAAAAAAAAAAQAABAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAAAIAAAgAAAAAAQAAFAAAAAABAAAIAAAAAAEAAAAAAAAAAQAABAAAAAABAAAUAAAAAAEAAAgAAAAAAQAAAAAAAAABAAAEAAAAAFEAAAgAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAB4AAAAAQAAAfRzdHN6AAAAAAAAAAAAAAB4AAAC3QAAAA0AAAAMAAAACwAAAAsAAAAOAAAADQAAAAsAAAALAAAADgAAACMAAAANAAAADAAAAAsAAAALAAAADgAAAA0AAAALAAAACwAAAA4AAAAiAAAADQAAAAwAAAALAAAACwAAAA4AAAANAAAACwAAAAsAAAAOAAAAIgAAAA0AAAAMAAAACwAAAAsAAAAOAAAADQAAAAsAAAALAAAADgAAADAAAAAdAAAAFgAAABgAAAAVAAAAFQAAABUAAAA6AAAAHwAAAC0AAAAXAAAAFgAAABYAAAAWAAAAIQAAABUAAAAVAAAAEwAAADYAAAAWAAAAUwAAABoAAAARAAAAEQAAABEAAAARAAAAEQAAADAAAAAeAAAAHgAAABMAAAATAAAAEwAAABsAAAAbAAAAEgAAAC0AAAAWAAAAFgAAABYAAABMAAAAGgAAABEAAAARAAAAEQAAACsAAAAWAAAAKQAAAB8AAAAXAAAAHAAAABMAAAATAAAAHQAAADIAAAAXAAAAFgAAABcAAAAYAAAAFQAAAE0AAAAdAAAAFgAAAC8AAAAWAAAAFwAAABYAAABSAAAAGwAAABEAAAAQAAAAEAAAACsAAAAXAAAAHgAAABcAAAAVAAAAFgAAABYAAAAWAAAAFHN0Y28AAAAAAAAAAQAABqEAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAAN/m1kYXQAAAK2BgX//7LcRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MSByZWY9MSBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgzOjB4MyBtZT1oZXggc3VibWU9MiBwc3k9MSBwc3lfcmQ9MS4wMDowLjAwIG1peGVkX3JlZj0wIG1lX3JhbmdlPTE2IGNocm9tYV9tZT0xIHRyZWxsaXM9MCA4eDhkY3Q9MSBjcW09MCBkZWFkem9uZT0yMSwxMSBmYXN0X3Bza2lwPTEgY2hyb21hX3FwX29mZnNldD0wIHRocmVhZHM9MSBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgc3RpdGNoYWJsZT0xIGNvbnN0cmFpbmVkX2ludHJhPTAgYmZyYW1lcz0zIGJfcHlyYW1pZD0yIGJfYWRhcHQ9MSBiX2JpYXM9MCBkaXJlY3Q9MSB3ZWlnaHRiPTEgb3Blbl9nb3A9MCB3ZWlnaHRwPTEga2V5aW50PTEwIGtleWludF9taW49MSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTEwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MzQuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAB9liIQAJ/+xwGs++eA1y0x+d6pWebMZLsL4ruI+HTq3AAAACUGaJBiEf/ppsAAAAAhBnkJCN/8zYQAAAAcBnmFEXzggAAAABwGeY0RfOCEAAAAKQZpoNExCP/ppsQAAAAlBnoZFESxvM2EAAAAHAZ6lRF84IQAAAAcBnqdEXzggAAAACkGaqTRMRf+HdsAAAAAfZYiCAAv/vEBrr2fgJeP1/vq1aSyc1FV3RLgbblYtxwAAAAlBmiQYhH/6abAAAAAIQZ5CQjf/M2AAAAAHAZ5hRF84IQAAAAcBnmNEXzghAAAACkGaaDRMR//zP7EAAAAJQZ6GRREsbzNgAAAABwGepURfOCAAAAAHAZ6nRF84IQAAAApBmqk0TEX/h3bAAAAAHmWIhAAv/7xAa69n4B3h/vq1aSyc1FV3RLgbblYtxwAAAAlBmiQYhH/6abEAAAAIQZ5CQjf/M2AAAAAHAZ5hRF84IQAAAAcBnmNEXzghAAAACkGaaDRMQj/6abAAAAAJQZ6GRREsbzNhAAAABwGepURfOCAAAAAHAZ6nRF84IQAAAApBmqk0TEX/h3bBAAAAHmWIggAL/7xAa69n4B3h/vq1aSyc1FV3RLgbblYtxwAAAAlBmiQYhH/6abAAAAAIQZ5CQjf/M2EAAAAHAZ5hRF84IAAAAAcBnmNEXzghAAAACkGaaDRMRv/kdaAAAAAJQZ6GRREsbzNhAAAABwGepURfOCEAAAAHAZ6nRF84IQAAAApBmqk0TEX/h3bBAAAALGWIhAAj/6iBLTy7qMtoQAppklZr3fQMYjLkv6dAZQtnH3SFUNasJymJ4i9gAAAAGUGaIRiCL/Dra5Gx8yv+LlQocsFNm930aewAAAASQZpCGIJP8zNFYm1PMMbA0k/PAAAAFEGaYxiCT/IU1H368NHmbW4EzGWAAAAAEUGahBiCT/MzRWJtTzIqCRiAAAAAEUGapRiCT/IOTNwJxpBw2d+BAAAAEUGaxhiCL/DrZQsxNlvweJaBAAAANkGa5xiL/0WLgNbJMOWAeRaADnXXLRLMLABOPLL0qmjKa5//+xS8Q2Yem023pMNUt72c8MJEQwAAABtBmwgYgi/vp3RUXX5liPxXIIaOWCmze76NPYAAAAApZYiCAA9/0fsgPP9tCcEzS93cphrouJTqpvM4Qr2+UYvzdnYgdiqvB5AAAAATQZohGIJP8hTUffrw0ebDgQyJQQAAABJBmkIYgk/zM0VibU8wxsDST84AAAASQZpjGIJP8zNFYm1PMMbA0k/OAAAAEkGahBiCD+8+0KLJpgG9/gBEbwAAAB1BmqUYgg/wkUnoPcLtTRufiPrytJudlPXIgDWSwAAAABFBmsYYgk/yFNR9+vDSDhs78QAAABFBmucYgk/zM0VibU8yKgkYgQAAAA9BmwgYgk/zM0VibVIrjaAAAAAyZYiEAD3/Z5VOm4zC5ErLbsACwRbj1exmbWW1GTxOm4WleXxftyBXDR5d+wXB2Kq8HkEAAAASQZohGIIv8OtlCzE2WlB2KS0kAAAAT0GaQhiL/0Ofbql3+elC9ghZMzp3Ae3pEJa+Vv+tKtT2R6/pf3nMdQWVd5j+iVu1fSew/5+mxh79C8O4fmgP/CEdZUgJbJ+RFuXQq4OPt/EAAAAWQZpjGIIv8OtrkbHzK/366KgZ7NFwDwAAAA1BmoQYgk/zM0So7bmYAAAADUGapRiCT/IOTGCe5QgAAAANQZrGGIJP8zNEqO25mQAAAA1BmucYgk/yFNRsO9yhAAAADUGbCBiCL/DrZC5hMZEAAAAsZYiCAAj/qIEtPLuoy2hACmmSVmvd9AxiMuS/p0BlC2cfdIVQ1qwnKYniL2AAAAAaQZohGIIv75272bHzLEffUoUccsFNm930ae0AAAAaQZpCGIJP8zNqrwBONqWPNnHErwGmkz4cuIkAAAAPQZpjGIJP8g5M3AnIhS3xAAAAD0GahBiCT/MzRWJtUiuNoQAAAA9BmqUYgk/zM0VibVIrjaAAAAAXQZrGGIIP70jIKoivSbdWxBzoBo9sLMAAAAAXQZrnGIIP8JFJ6DprnSWmtwkliKy8Z7cAAAAOQZsIGIJP8hTUffvC+OYAAAApZYiEAD3/0fsgPP9s/aAXF2RrMk0c7khy5NbU+Ygec4h8vMuDsVV4PIAAAAASQZohGIJP8zNFYm1PMMbA0k/PAAAAEkGaQhiCT/IOTNwJxo82HAhkSwAAABJBmmMYgi/w62ULMTZaUHYpLSUAAABIQZqEGIv/Q54TW+XjLTUTomVuQOu0BTKkx32UWVOT/8kwbvWlFa7PbXEAWu2O0WmKynRh6gABM6F8pgTJKPo1yI/7BniPs2mAAAAAFkGapRiCL/Dra5Gx8yv+LlQQGezRcA4AAAANQZrGGIJP8zNEqO25mQAAAA1BmucYgk/yFNRsO9yhAAAADUGbCBiCT/MzRKjtuZgAAAAnZYiCAA9/Z5ZHvFr5VKHTuEHkpSQrV//9umJE6MFmfh5nxA7FVeDzAAAAEkGaIRiCL/DrZQsxNlpQdiktJAAAACVBmkIYi/9FiRTrYdbNLQxhfZGgpa4VlSt1xPOcpGag8g1OpjWbAAAAG0GaYxiCL++ndFRdfmWI/Fcgho5YKbN7vo09gQAAABNBmoQYgk/zM2qvAE40ebDgQyJQAAAAGEGapRiCT/IU1H368N7xWHrOiOrHQoEmSQAAAA9BmsYYgk/zM0VibVIrjaAAAAAPQZrnGIJP8zNFYm1SK42hAAAAGUGbCBiCD+8+2nWfY+PMVCYrVsqommYsZHEAAAAuZYiEADX/0ZSPVv/3HBfT5K+EVBzPf74vnFhtbdKcqnvEW9/d6LeTJEyBwXu3HQAAABNBmiEYgk/yFNR9+vDR5sOBDIlAAAAAEkGaQhiCT/MzRWJtTzDGwNJPzwAAABNBmmMYgk/zM0VibU8ww3NwJmMsAAAAFEGahBiCT/IU1JYBVtTzDGwNJPzhAAAAEUGapRiCL/DrZQsxNlvweJaAAAAASUGaxhiL/0Og8R4Ipr6JzlfTbMEa1sDDOxuM70B3Jhigi9gkwuGw85KSSRjSA34ar9S4W5eu3FGddmeMuU8UMrJhLt1/2m90Z0cAAAAZQZrnGIIv8OtrkbHzK/366KZrfvgmswO64QAAABJBmwgYgk/zM0SaQobHIw/aVfEAAAArZYiCAA9/0fsgPP9tCcC0ZVZGszcz5ssaFTeoxH8Q+4vBo1vl55YMa3az0QAAABJBmiEYgk/zM0SaQobHIw/aVfAAAAATQZpCGIJP8hTUffrw0ebDgQyJQAAAABJBmmMYgi/w62ULMTZaUHYpLSUAAABOQZqEGIv/RX8EYuPv+sH70j6MWZVrdGO128LKOVnEuMiVjpMVq5XSRHwLab3yYzowCSa0W+9N7mQA7p6jOGx+8EceVnkrzqhEL02c+z/AAAAAF0GapRiCL++du9mx8yxH31KFBBngnB6AAAAADUGaxhiCT/Mzaqtlp4EAAAAMQZrnGIJP8g5MX7LRAAAADEGbCBiCT/MzRKfT0QAAACdliIQAPf9nlke8WvlUodO4QeSlJCtX//26YkTowWZ+HmfEDsVV4PIAAAATQZohGIIP70jGt8BQlCt/gBEbgAAAABpBmkIYgg/wkUnoOmudJaa3CSUm52bAb/CFgQAAABNBmmMYgk/yFNR9+vDR5sOBDIlAAAAAEUGahBiCT/MzRWJtTzIqCRiAAAAAEkGapRiCT/MzRWJtTzDGwNJPzwAAABJBmsYYgk/yDkzcCcaPNhwIZEoAAAASQZrnGIIv8OtlCzE2WlB2KS0l";
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, opening", script: "The dust came over the fields." }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made";
      await page.request.post(BASE + "/p/" + id + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "Dust over a field" }, maxRedirects: 0 });
      const up = await page.request.post(BASE + "/api/films/" + id + "/clips?at=s1:0", { headers: { "content-type": "video/mp4", "x-duration-ms": "12000" }, data: Buffer.from(OPENS, "base64") });
      if (up.status() !== 200) return "the clip wasn't taken: " + up.status();
      const dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
      const { DatabaseSync } = require("node:sqlite");
      for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) {
        const d = new DatabaseSync(require("node:path").join(dir, f));
        d.exec("PRAGMA busy_timeout = 5000");
        try { d.prepare("UPDATE film_clips SET credit = 'NASA', from_url = 'https://images.nasa.gov/x', licence = 'Public domain' WHERE project_id = ?").run(id); } finally { d.close(); }
      }
      const shot = BASE + "/p/" + id + "/film/shot?at=s1%3A0", start = () => page.locator("#clip-start").inputValue().catch(() => "");
      await go(shot);
      await page.waitForTimeout(1500);
      const before = await start();
      if (!/^0(:00)?(\.0)?$/.test(before)) return "opened the ordinary way, the clip starts at " + before;
      await go(shot + "&settle=1#clip");
      const found = await until(async () => /^(0:0)?4(\.\d)?$/.test(await start()) || "the clip starts at " + (await start()) + ", and its picture starts 4 seconds in", 40000);
      if (found !== true) return found;
      if (/settle/.test(page.url())) return "the page would look for it again when it is opened again";
      return true;
    });

    /* A SMALL PICTURE STAYS IN ITS PLACE: a side-by-side shot's got out of the list on a shot's page and covered everything on it (28 Dec 2026). */
    await press("every small picture of a film stays inside its own frame, a side-by-side shot's included, on every page that has one", async () => {
      const link = "https://www.youtube.com/watch?v=besidepress", line = (k) => "[" + (k ? "then" : "clip") + ": Him | " + link + k + " | 0:00-0:01 | A | free]";
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, beside", script: "# One\n\nHe came in at nine.\n" + line(0) + "\n" + line(1) + "\n[side by side]\n\nAnd he sat down.", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2], dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
      if (!id) return "no film was made";
      for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) {
        const { DatabaseSync } = require("node:sqlite"), d = new DatabaseSync(require("node:path").join(dir, f));
        d.exec("PRAGMA busy_timeout = 5000");
        try {
          const user = d.prepare("SELECT user_id AS u FROM v2_projects WHERE id = ?").get(id).u;
          for (const k of [0, 1]) d.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, cut) VALUES (?, ?, 's1', 0, ?, 'video/mp4', 2000, 0, ?, 0, 0, 'A', ?, 'free', ?)").run("b" + k + id, id, "u/" + user + "/films/" + id + "/clips/b" + k + ".mp4", Date.now() + k, link + k, k);
        } finally { d.close(); }
      }
      let seen = 0;
      for (const [where, path] of [["Projects", "/"], ["the storyboard", "/p/" + id + "/film"], ["the timeline", "/p/" + id + "/film?lens=timeline"], ["a shot's page", "/p/" + id + "/film/shot?at=s1%3A1"]]) {
        await go(BASE + path);
        const got = await page.evaluate(() => {
          let tiles = 0;
          for (const box of document.querySelectorAll(".film-thumb, .shot-th")) {
            const b = box.getBoundingClientRect();
            for (const v of box.querySelectorAll("video")) {
              const r = v.getBoundingClientRect();
              if (v.parentElement !== box) tiles++;
              if (b.width && (r.left < b.left - 2 || r.right > b.right + 2 || r.top < b.top - 2 || r.bottom > b.bottom + 2)) return { tiles, out: Math.round(r.width) + " by " + Math.round(r.height) + " in a frame of " + Math.round(b.width) + " by " + Math.round(b.height) };
            }
          }
          return { tiles, out: null };
        });
        if (got.out) return "on " + where + " a picture is " + got.out;
        if (where !== "Projects" && !got.tiles) return where + " doesn't show the two side by side, so this looked at nothing";
        seen += got.tiles;
      }
      return seen >= 6 || "only " + seen + " were looked at";
    });

    /* THE SHELF (src/shelf.ts, decision 118): the button on a shot's page keeps its clip under a name, Footage has it with
       another name to give it, and the next film has it by writing that name — on its shot, and with nothing left to find. */
    await press("a clip kept from one film is in Footage by its name, and in the next film by writing the name", async () => {
      const link = "https://www.youtube.com/watch?v=shelfpress0", name = "door " + Date.now().toString(36);
      const film = async (title, script) => String((await page.request.post(BASE + "/film/new", { form: { title, script, told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "").split("/")[2];
      const one = await film("Presses, keeping", "# One\n\nHe came in at nine.\n[clip: A door | " + link + " | 0:00-0:01 | A | free]");
      if (!one) return "no film was made";
      const up = await page.request.post(BASE + "/api/films/" + one + "/clips?at=s1:0", { headers: { "content-type": "video/mp4", "x-duration-ms": "2000" }, data: Buffer.from(MP4, "base64") });
      if (up.status() !== 200) return "the clip wasn't taken: " + up.status();
      const dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject"), { DatabaseSync } = require("node:sqlite");
      for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) {
        const d = new DatabaseSync(require("node:path").join(dir, f));
        d.exec("PRAGMA busy_timeout = 5000");
        try { d.prepare("UPDATE film_clips SET credit = 'A', from_url = ?, licence = 'free', start_ms = 0 WHERE project_id = ?").run(link, one); } finally { d.close(); }
      }
      await go(BASE + "/p/" + one + "/film/shot?at=s1%3A0");
      await page.locator("#keep input[name=name]").fill(name);
      await Promise.all([page.waitForNavigation(), page.locator("#keep button").click()]);
      if (!/on your shelf/.test(await page.locator("#keep").innerText())) return "the page doesn't say it was kept: " + (await page.locator("#keep").innerText());
      await go(BASE + "/footage?tab=kept");
      const card = page.locator(".shelf-one").first();
      if ((await card.locator("input[name=name]").inputValue()) !== name) return "it isn't the first thing on the shelf";
      await card.locator("input[name=name]").fill(name + " two");
      await Promise.all([page.waitForNavigation(), card.locator("button", { hasText: "Rename" }).click()]);
      const cue = await page.locator(".shelf-one code").first().innerText();
      if (cue !== "[kept: " + name + " two]") return "Footage says to write " + cue;
      const two = await film("Presses, kept", "# Two\n\nShe came in at ten.\n" + cue);
      await go(BASE + "/p/" + two + "/film");
      const clip = await page.evaluate(() => (JSON.parse(document.getElementById("film-play").textContent).shots.find((s) => s.section) || {}).clip);
      if (!clip || !/\/shelf\//.test(clip.src)) return "the next film's shot hasn't got it: " + JSON.stringify(clip);
      if ((await page.request.get(BASE + clip.src)).status() !== 200) return "its file isn't there";
      await go(BASE + "/footage?tab=kept");
      await Promise.all([page.waitForNavigation(), page.locator(".shelf-one").first().locator("button", { hasText: "Take it off" }).click()]);
      return (await page.locator(".shelf-one code").allInnerTexts()).includes(cue) ? "Take it off left it there" : true;
    });

    /* WORDS OVER A SHOT (src/film-over.ts, decision 120): typed on the shot's page with the word they come up on, they are on
       the screen in the player from that word, not before it, and the script has them. */
    await press("words put on a shot come up in the player on the word they were given, and not before", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, words over", script: "# One\n\nHe has said for eleven years that he never once missed a vote on any of it.\n[draw: A long table]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made";
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0");
      await page.locator("details[data-over] summary").click();
      await page.locator("#over input[name=text]").fill("He missed eleven.");
      await page.locator("#over input[name=on]").first().fill("missed");
      await Promise.all([page.waitForNavigation(), page.locator("#over button", { hasText: "Put it on the screen" }).click()]);
      if (!/He missed eleven\./.test(await page.locator("#over").innerText())) return "the page doesn't show it: " + (await page.locator("#over").innerText());
      await go(BASE + "/p/" + id + "/film");
      const at = await page.evaluate(() => (JSON.parse(document.getElementById("film-play").textContent).shots[0].notes || [{}])[0].at);
      if (!(at > 1)) return "it isn't on its word: " + at;
      await page.locator(".now-play").click();
      const t0 = Date.now();
      let first = null;
      const seen = await until(async () => { const on = await page.locator(".now-note").evaluate((n) => !n.hidden && /He missed eleven/.test(n.textContent)); if (on && first === null) first = (Date.now() - t0) / 1000; return on; }, 15000);
      if (seen !== true) return "it never comes up";
      if (first < at - 0.6) return "it is up after " + first.toFixed(1) + " s, and its word is at " + at;
      const script = await (await page.request.get(BASE + "/p/" + id + "/film/script")).text();
      return /on screen: He missed eleven\./.test(script) || "the script hasn't got it";
    });

    /* A RING ON THE PICTURE (src/film-mark.ts, decision 127): put where the picture was pressed, it is there in the player, and Take it off takes it off. */
    await press("a ring goes where the shot's picture was pressed, plays there in the film, and comes off", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, ring", script: "# One\n\nHe kept every letter she wrote him for forty years and never said so.\n[draw: A box of letters]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      await page.request.post(BASE + "/p/" + id + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "The letters" }, maxRedirects: 0 });
      const up = await page.request.post(BASE + "/api/films/" + id + "/clips?at=s1:0", { headers: { "content-type": "video/mp4", "x-duration-ms": "2000" }, data: Buffer.from(MP4, "base64") });
      if (up.status() !== 200) return "the clip wasn't taken: " + up.status();
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0");
      await page.locator("details[data-over] summary").click();
      const on = page.locator("[data-point-on]"), box = await on.boundingBox();
      await on.click({ position: { x: box.width * 0.75, y: box.height * 0.25 } });
      await page.locator("form[data-point] input[name=text]").fill("Forty years");
      await Promise.all([page.waitForNavigation(), page.locator("form[data-point] button", { hasText: "Ring it" }).click()]);
      if (!/Forty years/.test(await page.locator("#over").innerText())) return "the page doesn't show it";
      await go(BASE + "/p/" + id + "/film");
      const m = await page.evaluate(() => (JSON.parse(document.getElementById("film-play").textContent).shots[0].marks || [])[0]);
      if (!m || Math.abs(m.path[0] - 720) > 12 || Math.abs(m.path[1] - 135) > 12) return "it isn't where the press was: " + JSON.stringify(m && m.path.slice(0, 2));
      await page.locator(".now-play").click();
      if ((await until(async () => page.locator(".now-mark").evaluate((n) => !n.hidden && /Forty years/.test(n.textContent) && Boolean(n.querySelector("path"))), 15000)) !== true) return "the player never draws it";
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0");
      await Promise.all([page.waitForNavigation(), page.locator("#over button", { hasText: "Take it off" }).first().click()]);
      return !/Forty years/.test(await page.locator("#over").innerText()) || "it is still on";
    });

    /* DRAW ANOTHER (decision 194): it used to leave the shot empty until Fill was pressed as well. */
    await press("Draw another sends for another drawing as it is pressed", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, again", script: "# One\n\nThe grass held the soil.\n[draw: The word grass, large]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2], dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
      if (!id) return "no film was made: " + made.status();
      const { DatabaseSync } = require("node:sqlite");
      const ask = (sql, ...v) => { for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) { const d = new DatabaseSync(require("node:path").join(dir, f)); try { if (d.prepare("SELECT 1 FROM v2_projects WHERE id = ?").get(id)) return /^SELECT/.test(sql) ? d.prepare(sql).all(...v) : d.prepare(sql).run(...v); } catch (e) { if (!/no such table/.test(String(e))) throw e; } finally { d.close(); } } };
      const now = Date.now();
      ask("INSERT INTO film_drawings (id, project_id, section, block, state, drawing, created_at) VALUES (?, ?, 's1', 0, 'done', ?, ?)", "press-again-" + id, id, JSON.stringify({ design: "path", words: { from: "Here", to: "There" } }), now);
      await go(BASE + "/p/" + id + "/film/look");
      const again = page.locator("button", { hasText: "Draw another" });
      if (!(await again.count())) return "there is nothing to look at: " + (await page.locator("main, body").first().innerText()).slice(0, 200);
      await Promise.all([page.waitForNavigation(), again.click()]);
      const n = ask("SELECT id FROM film_drawings WHERE project_id = ?", id).length;
      return n === 2 || "another drawing wasn't asked for: there are " + n;
    });

    /* THE WORDS, LISTENED TO (src/film-hear.ts, decision 193). A made-up second of sound is one line's recording; the others are quiet for their length. */
    await press("the film plays as voice and pauses line after line, a line is moved and one taken out, and saving keeps the recording on the line it is of", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, words", script: "# One\n\nNobody asked.\n\nHe kept every letter.\n\n# Two\n\nShe never knew.", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      const wav = Buffer.alloc(44 + 32000); wav.write("RIFF", 0); wav.writeUInt32LE(32036, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(32000, 40);
      for (let i = 0; i < 16000; i++) wav.writeInt16LE(Math.round(4000 * Math.sin(i / 8)), 44 + i * 2);
      const up = await page.request.post(BASE + "/api/films/" + id + "/takes?line=" + encodeURIComponent("s1:0"), { headers: { "content-type": "audio/wav", "x-duration-ms": "1000" }, data: wav });
      if (up.status() !== 200) return "the recording wasn't taken: " + up.status();
      await go(BASE + "/p/" + id + "/film?lens=script");
      await Promise.all([page.waitForNavigation(), page.locator("a", { hasText: "Listen to the words" }).click()]);
      const on = () => page.locator(".hear-line.on .hear-text").allInnerTexts();
      await page.evaluate(() => { const was = HTMLMediaElement.prototype.play; window.heard = []; HTMLMediaElement.prototype.play = function () { window.heard.push(this.src); return was.call(this); }; });
      await page.locator("#hear-all").click();
      if ((await until(async () => (await on())[0] === "Nobody asked.", 5000)) !== true) return "it doesn't start at the first line: " + JSON.stringify(await on());
      if ((await until(async () => page.evaluate(() => window.heard.length === 1), 8000)) !== true) return "the recording isn't played";
      if ((await until(async () => (await on())[0] === "He kept every letter.", 15000)) !== true) return "it never gets to the next line";
      await page.locator("#hear-all").click();
      const line = (t) => page.locator(".hear-line", { hasText: t });
      if (await page.locator("#hear-save").isEnabled()) return "there is something to save before anything is changed";
      await line("Nobody asked.").locator("[data-down]").click(); await line("Nobody asked.").locator("[data-down]").click(); await line("Nobody asked.").locator("[data-down]").click();
      await line("He kept every letter.").locator("[data-out]").click();
      await Promise.all([page.waitForNavigation(), page.locator("#hear-save").click()]);
      const now = await page.locator("#hear-list > li").evaluateAll((n) => n.map((x) => [x.querySelector("h2, .hear-text").textContent, Boolean(x.dataset.src)]));
      return JSON.stringify(now) === JSON.stringify([["Two", false], ["She never knew.", false], ["Nobody asked.", true]]) || "it came out as: " + JSON.stringify(now);
    });

    /* THE PART OF A PHOTO THAT FILLS THE FRAME (src/photo-frame.ts, decision 200): a tall photo, red at its top and blue at its foot, dragged up and kept; the film then plays what was seen in the window. */
    await press("dragging a tall photo and using that part puts that part in the film, and leaves the photo alone", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, framed", script: "# One\n\nHe stood at the door.\n[photo: Him at the door | https://example.org/a | Somebody | free]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0");
      const jpg = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 1200; const x = c.getContext("2d"); x.fillStyle = "#c00"; x.fillRect(0, 0, 400, 500); x.fillStyle = "#00c"; x.fillRect(0, 500, 400, 700); return c.toDataURL("image/jpeg", 0.95).split(",")[1]; });
      const put = await page.request.post(BASE + "/api/films/" + id + "/clips?at=s1%3A0", { data: Buffer.from(jpg, "base64"), headers: { "content-type": "image/jpeg" } });
      if (!put.ok()) return "the photo didn't go on: " + (await put.text());
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0");
      await page.evaluate(() => { for (let d = document.getElementById("photo-frame"); d; d = d.parentElement) if (d.tagName === "DETAILS") d.open = true; });
      const win = page.locator("#photo-frame .pf-window"); await win.scrollIntoViewIfNeeded();
      if (await page.locator("#pf-save").isEnabled()) return "there is something to save before anything is moved";
      const b = await win.boundingBox();
      for (let k = 0; k < 4; k++) { await page.mouse.move(b.x + b.width / 2, b.y + 10); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height - 10, { steps: 4 }); await page.mouse.up(); }
      await Promise.all([page.waitForNavigation(), page.locator("#pf-save").click()]);
      await go(BASE + "/p/" + id + "/film");
      const src = await until(async () => (await page.locator("img.now-img").first().getAttribute("src")) || "the film has no picture", 8000).then(() => page.locator("img.now-img").first().getAttribute("src"));
      if (!/framed-/.test(src || "")) return "the film shows " + src;
      const px = await page.evaluate(async (s) => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.drawImage(i, 0, 0); const at = (y) => [...x.getImageData(c.width >> 1, y, 1, 1).data].slice(0, 3); return { shape: c.width / c.height, top: at(3), foot: at(c.height - 4) }; }, src);
      return (Math.abs(px.shape - 16 / 9) < 0.02 && px.top[0] > 150 && px.foot[0] > 150 && px.foot[2] < 60) || "it came out as " + JSON.stringify(px);
    });

    /* WORDS ON A REAL PAGE (src/page-words.ts, decision 203). Nothing here can read a page, so what a press comes to is the words being asked for, and taken off again. */
    await press("words typed for a photo of a page are kept and looked for, and can be taken off", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, paged", script: "# One\n\nIt can not be used up.\n[photo: The bulletin | https://example.org/a | Somebody | free]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0");
      const jpg = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 400; c.height = 600; return c.toDataURL("image/jpeg").split(",")[1]; });
      await page.request.post(BASE + "/api/films/" + id + "/clips?at=s1%3A0", { data: Buffer.from(jpg, "base64"), headers: { "content-type": "image/jpeg" } });
      const at = async () => { await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0"); await page.evaluate(() => { for (let d = document.getElementById("page-words"); d; d = d.parentElement) if (d.tagName === "DETAILS") d.open = true; }); };
      await at(); await page.locator("#page-words [name=say]").fill("can not be used up");
      await Promise.all([page.waitForNavigation(), page.locator("#page-words button", { hasText: "Find them" }).click()]);
      await at(); if ((await page.locator("#page-words [name=say]").inputValue()) !== "can not be used up") return "the words weren't kept";
      await Promise.all([page.waitForNavigation(), page.locator("#page-words button", { hasText: "Take them off" }).click()]);
      await at(); return (await page.locator("#page-words [name=say]").inputValue()) === "" || "they are still there";
    });

    /* A VOICE THAT ISN'T YOURS, READING IT (src/film-voiced.ts, decision 199). Nothing here can speak, so what a press comes to is the voice, the name and the reason being there after it. */
    await press("having a voice read a film keeps the voice and how a name is said, and says why when it can't", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, voiced", script: "# One\n\nNobody asked Tom Coble about it.\n[draw: A door]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      await go(BASE + "/p/" + id + "/film?lens=script");
      await Promise.all([page.waitForNavigation(), page.locator("a", { hasText: "Have a voice read it" }).first().click()]);
      const row = page.locator(".say-row", { hasText: "Tom Coble" });
      if ((await row.count()) !== 1) return "the name in the script isn't listed";
      await row.locator("[name=how]").fill("tom KOH-bull"); await page.locator("#read-voice").selectOption("aldershot|zeus");
      await row.locator("[data-hear]").click();
      const heard = await until(async () => /Try again in a minute/.test(await page.locator("#read-said").innerText()) || "it says nothing", 45000);
      if (heard !== true) return heard;
      /* Read is pressed with neither saved: both go with it. */
      await Promise.all([page.waitForNavigation(), page.locator("button[name=do][value=read]").click()]);
      if ((await page.locator("#read-voice").inputValue()) !== "aldershot|zeus") return "the voice wasn't kept";
      if ((await page.locator(".say-row", { hasText: "Tom Coble" }).locator("[name=how]").inputValue()) !== "tom KOH-bull") return "how the name is said wasn't kept";
      return await until(async () => /The voice didn’t come back/.test(await page.locator("main, body").first().innerText()) || "it never said why it wasn't read", 90000);
    });

    /* THE EXPORT PAGE (decision 280): one thing to press. This server has no machine to make a video with, so what it comes to is the page saying so, with one way to try again. */
    await press("Export video is the one thing to press, it says how it is going, and a link to one of the extras opens them", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, exported", script: "# One\n\n[title: The beginning | 3 seconds]\n\nNobody had asked them.\n[draw: A door]\n\n# Two\n\nThen somebody did.\n[draw: A hand]", told: "asis", asis: "1" }, maxRedirects: 0 }), id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no video was made: " + made.status();
      try {
        await go(BASE + "/p/" + id + "/film/export");
        const big = page.locator("#film button, #film a");
        if ((await big.count()) !== 1 || !/^Export video$/.test((await big.innerText()).trim())) return "the top of the page offers " + JSON.stringify(await big.allInnerTexts());
        await Promise.all([page.waitForNavigation(), big.click()]);
        const top = async () => (await page.locator("#film").innerText()).replace(/\s+/g, " ");
        const said = await until(async () => { const t = await top(); return (/didn’t finish .{8,} Try again/.test(t) && !/%/.test(t)) || "it says: " + t; }, 60000);
        if (said !== true) return said;
        await go(BASE + "/p/" + id + "/film/export?x=1#sections");
        if ((await until(async () => page.locator("#sections").isVisible(), 4000)) !== true) return "a link to one section leaves it folded away";
        return /\d of \d shots/.test(await page.locator("body").innerText()) && !/2 of 3 shots/.test(await page.locator("body").innerText()) ? "the title card was counted as a shot with no picture" : true;
      } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
    });

    /* THE FILM CHECKED BEFORE IT IS EXPORTED (src/film-check.ts, decision 154). This server has no render machine, so what a press comes to is the page saying that, with a way to try again. */
    await press("Check it sets a copy of the film being made, and one that can't be made says why", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, checked", script: "# One\n\nNobody had asked them.\n[draw: A door]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      await go(BASE + "/p/" + id + "/film/export");
      if (await page.locator("#sound").isVisible()) return "the extras are open before anybody asked for them";
      await page.locator("#more > summary").click();
      await Promise.all([page.waitForNavigation(), page.locator("#sound button", { hasText: "Check it" }).click()]);
      const says = async () => (await page.locator("#sound").innerText()).replace(/\s+/g, " ");
      const said = await until(async () => { const t = await says(); return /didn’t finish: .{8,}/.test(t) || "it says: " + t; }, 60000);
      if (said !== true) return said;
      return (await page.locator("#sound button", { hasText: "Check it again" }).count()) === 1 || "there is no way to try again";
    });

    /* WORDS BEHIND SOMEBODY, AND ONLY THEM IN COLOUR (src/film-cutout.ts, decision 149): asked for on the shot's page, over the picture until he is cut out of it, and then under him. The machine isn't here, so the cut-out is one made for this: red all over, and somebody in its left half. */
    await press("words put behind somebody wait over the picture, stand behind him in the player once he is cut out, and the rest goes grey", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, behind", script: "# One\n\nHe kept every letter she wrote him for forty years and never said so.\n[draw: A box of letters]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      await page.request.post(BASE + "/p/" + id + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "The letters" }, maxRedirects: 0 });
      const up = await page.request.post(BASE + "/api/films/" + id + "/clips?at=s1:0", { headers: { "content-type": "video/mp4", "x-duration-ms": "2000" }, data: Buffer.from(MP4, "base64") });
      if (up.status() !== 200) return "the clip wasn't taken: " + up.status();
      const over = async (button, words) => {
        await go(BASE + "/p/" + id + "/film/shot?at=s1%3A0");
        await page.evaluate(() => { document.querySelector("details[data-over]").open = true; });
        if (words) await page.locator("#over input[name=text]").first().fill(words);
        await Promise.all([page.waitForNavigation(), page.locator("#over button", { hasText: button }).first().click()]);
      };
      await over("Put it behind them", "Forty years");
      if (!/Forty years behind them/.test((await page.locator("#over").innerText()).replace(/\s+/g, " "))) return "the page doesn't show it";
      if (!/Finding where they are/.test(await page.locator("#over").innerText())) return "it doesn't say that it is waiting";
      await over("Keep only them in colour");
      await page.route("**/media/cut-out-press.mp4", (r) => { const all = Buffer.from(CUT_MP4, "base64"), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || ""), from = m ? Number(m[1]) : 0, to = m && m[2] ? Number(m[2]) : all.length - 1; return r.fulfill({ status: m ? 206 : 200, contentType: "video/mp4", headers: { "accept-ranges": "bytes", ...(m ? { "content-range": `bytes ${from}-${to}/${all.length}` } : {}) }, body: all.subarray(from, to + 1) }); });
      await go(BASE + "/p/" + id + "/film");
      const first = await page.evaluate(() => { const s = JSON.parse(document.getElementById("film-play").textContent).shots[0]; return [s.cutWhy, s.notes.length, Boolean(s.notes[0].behind)]; });
      if (first.join() !== "waiting,1,false") return "until he is cut out it should be over the picture: " + first.join();
      await page.evaluate(() => {
        const el = document.getElementById("film-play"), d = JSON.parse(el.textContent), s = d.shots[0];
        s.cutout = { src: "/media/cut-out-press.mp4", from: s.clip.fromS, w: 64, h: 36, colour: true };
        s.notes = [{ ...s.notes[0], behind: true }];
        el.textContent = JSON.stringify(d);
        const p = document.getElementById("now").player; p.reload(); p.seek(0.5);
      });
      const is = () => page.evaluate(() => {
        const q = (c) => document.querySelector("#now ." + c), them = q("now-them"), c = document.createElement("canvas"); c.width = 64; c.height = 36;
        const x = c.getContext("2d"); if (!them.hidden && them.width) x.drawImage(them, 0, 0, 64, 36);
        const at = (px) => [...x.getImageData(px, 18, 1, 1).data];
        return { up: !them.hidden, him: at(8), beside: at(56), words: !q("now-behind").hidden && /Forty years/.test(q("now-behind").textContent), over: !q("now-note").hidden, grey: /grayscale\(1\)/.test(q("now-round").style.filter), his: /grayscale/.test(them.style.filter), video: [q("now-cut").readyState, q("now-cut").currentTime, q("now-cut").error && q("now-cut").error.message, q("now-clip").hidden] };
      });
      const ok = (s) => s.up && s.him[3] > 240 && s.him[0] > 180 && s.beside[3] < 12 && s.words && !s.over && s.grey && !s.his;
      const stood = await until(async () => ok(await is()) || "stopped: " + JSON.stringify(await is()), 10000);
      if (stood !== true) return stood;
      /* And a line round him (decision 155): white just outside his edge, and nothing further out. */
      const lined = async (as) => { await page.evaluate((as) => { const el = document.getElementById("film-play"), d = JSON.parse(el.textContent), c = d.shots[0].cutout; if (as) c.them = { as, at: 0 }; else delete c.them; el.textContent = JSON.stringify(d); const p = document.getElementById("now").player; p.reload(); p.seek(0.9); }, as); };
      await lined("outline");
      const line = await until(async () => { const s = await page.evaluate(() => { const them = document.querySelector("#now .now-them"), c = document.createElement("canvas"); c.width = 128; c.height = 72; const x = c.getContext("2d"); if (!them.hidden && them.width) x.drawImage(them, 0, 0, 128, 72); const row = [...Array(128)].map((_, i) => [...x.getImageData(i, 36, 1, 1).data]); return { white: row.map((p, i) => (p[3] > 150 && p[1] > 150 ? i : -1)).filter((i) => i >= 0), far: row[120][3], dim: /brightness\(0\.62/.test(document.querySelector("#now .now-round").style.filter) }; }); return (s.white.length > 0 && s.white.length < 12 && s.far < 12 && s.dim) || "the line: " + JSON.stringify(s); }, 10000);
      if (line !== true) return line;
      await lined("lift");
      const lifted = await until(async () => { const s = await page.evaluate(() => [document.querySelector("#now .now-them").style.transform, document.querySelector("#now .now-round").style.filter]); return (/scale\(1\.07/.test(s[0]) && /blur\(/.test(s[1])) || "lifted: " + s.join(" / "); }, 10000);
      if (lifted !== true) return lifted;
      await lined("");
      await page.evaluate(() => document.getElementById("now").player.seek(0.5));
      await page.locator(".now-play").click();
      return await until(async () => { const t = await page.evaluate(() => document.getElementById("now").player.at()); return (t > 0.9 && ok(await is())) || "playing, at " + t + ": " + JSON.stringify(await is()); }, 10000);
    });

    /* A NOTE ON A SHOT, AND TAKING IT OUT (decision 131). */
    await press("a note is kept on a shot and shown in the storyboard; the shot comes out with one press and goes back with one, its note on it", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, out", script: "# One\n\nHe locked the door behind him.\n[draw: A door]\n\nHe turned off the lights.\n[draw: A lamp]\n\nThen he sat down to wait.\n[draw: A chair]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      const lines = async () => { await go(BASE + "/p/" + id + "/film"); return page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.map((x) => x.sound.text)); };
      const all = await lines();
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A1");
      await page.locator("#shot-note").fill("Which lights?");
      await Promise.all([page.waitForNavigation(), page.locator("[data-shot-note] button").click()]);
      if ((await page.locator("#shot-note").inputValue()) !== "Which lights?") return "the note wasn't kept";
      await go(BASE + "/p/" + id + "/film?lens=shots");
      if (!/Which lights\?/.test(await page.locator(".sb-note").first().innerText())) return "the storyboard doesn't show it";
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A1");
      await Promise.all([page.waitForNavigation(), page.locator("[data-shot-out] button").click()]);
      if (!/Then he sat down/.test(await page.locator("body").innerText()) || !(await page.locator("[data-shot-back]").count())) return "the page after it doesn't say it is out";
      const back = page.url();
      if ((await lines()).join("|") !== [all[0], all[2]].join("|")) return "the film has " + (await lines()).join("|");
      await go(back);
      await Promise.all([page.waitForNavigation(), page.locator("[data-shot-back] button").click()]);
      if ((await lines()).join("|") !== all.join("|")) return "it didn't go back: " + (await lines()).join("|");
      await go(BASE + "/p/" + id + "/film/shot?at=s1%3A1");
      return (await page.locator("#shot-note").inputValue()) === "Which lights?" || "its note didn't come back with it";
    });

    /* THE FINISH (src/film-finish.ts, decision 126): pressed under Rules, it is over the picture in the player, and House puts it back. */
    await press("a finish chosen under Rules is over the film in the player, and House takes it off", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, finish", script: "# One\n\nHe kept every letter she wrote him for forty years.\n[draw: A box of letters]", told: "asis", asis: "1" }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no film was made: " + made.status();
      const filter = async () => { await go(BASE + "/p/" + id + "/film"); return page.evaluate(() => getComputedStyle(document.querySelector(".now-pic")).filter); };
      const before = await filter();
      const choose = async (name) => { await go(BASE + "/p/" + id + "/film?lens=rules"); await Promise.all([page.waitForNavigation(), page.locator("#finish button", { hasText: name }).first().click()]); return page.locator("#finish button[aria-pressed=true]").innerText(); };
      const on = await choose("Black and white");
      if (!/^Black and white/.test(on)) return "Rules says it has " + on;
      const mono = await filter();
      if (!/saturate\(0\)/.test(mono)) return "the player's picture isn't black and white: " + mono;
      await choose("House");
      return (await filter()) === before || "House left something on it";
    });

    /* THE SECTION TITLES (decision 279): the owner, 2 Jan 2027: "choosing a colour look, like Vivid, also turns on the numbered section titles". */
    await press("the section titles have their own switch, and choosing Vivid leaves them off", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, section titles", script: "# Opening\n\nHe kept every letter she wrote him for forty years, and he never told anybody that he had.\n[draw: A box of letters]", told: "asis", asis: "1" }, maxRedirects: 0 }), id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "no video was made: " + made.status();
      try {
        const titles = async () => { await go(BASE + "/p/" + id + "/film"); return page.evaluate(() => { const h = JSON.parse(document.getElementById("film-play").textContent).house; return h ? h.chapters.length : 0; }); };
        const flip = async (name) => { await go(BASE + "/p/" + id + "/film?lens=rules"); await Promise.all([page.waitForNavigation(), page.getByRole("switch", { name, exact: true }).click()]); };
        if ((await titles()) !== 1) return "a new video has no section title to turn off";
        await flip("Section titles");
        if (await titles()) return "turned off, it is still there";
        await flip("The house look");
        await go(BASE + "/p/" + id + "/film?lens=rules");
        await Promise.all([page.waitForNavigation(), page.locator("#finish button", { hasText: "Vivid" }).first().click()]);
        if (!/saturate/.test(await page.evaluate(() => getComputedStyle(document.querySelector(".now-pic")).filter))) return "Vivid isn't on";
        if (await titles()) return "choosing Vivid brought the section title back";
        await flip("The house look"); await flip("Section titles");
        return (await titles()) === 1 || "turned on by itself, the title isn't there";
      } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
    });

    /* A section told as one scene (src/scene.ts). Opened from Home the way a person opens it, played, and looked at:
       the canvas is on, what is on it changes, and the scene is one scene across the shots, not one that begins
       again at each. */
    /* Home's cards led to an address with no route for a day (22 Dec): every one said "nothing at this address", and no check pressed one. */
    await press("each kind of project opens from its card on Home: a film on its film page, a cut in the editor", async () => {
      await go(BASE + "/?all=1");
      const cards = await page.evaluate(() => [...document.querySelectorAll(".proj-card > a")].map((a) => ({ href: a.getAttribute("href"), film: /Video/.test(a.textContent) })));
      if (!cards.length) return "Home has no cards";
      for (const want of [true, false]) {
        const c = cards.find((x) => x.film === want);
        if (!c) return "the fixture has no " + (want ? "film" : "cut") + " to open";
        const kind = want ? "film" : "cut";
        await go(BASE + "/");
        await go(BASE + "/?all=1");
        await page.evaluate(() => document.querySelectorAll(".proj-older").forEach((d) => { d.open = true; }));
        await Promise.all([page.waitForURL(new RegExp("/p/[^/]+/" + kind + "$"), { timeout: 15000 }).catch(() => null), page.locator('.proj-card > a[href="' + c.href + '"]').first().click()]);
        const at = new URL(page.url()).pathname, title = await page.title();
        if (!at.endsWith("/" + kind)) return "a " + kind + "'s card led to " + at;
        if (/Not found/.test(title) || (await page.locator("[data-screen-label='Not found']").count())) return "a " + kind + "'s card led to the not-found page";
      }
      return true;
    });

    await press("the scene film opens from Home and plays as one scene: drawn, moving, and running on across its shots", async () => {
      await go(BASE + "/");
      const open = page.locator('form[action="/api/film/scene"] button');
      if (!(await open.count())) return "Home doesn't offer it";
      await Promise.all([page.waitForURL(/\/p\/[^/]+\/film/), open.first().click()]);
      const shots = await page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.map((s) => ({ at: s.scene && s.scene.at, start: s.startS, label: s.label })));
      /* A press further down adds a part to this same film, and a second run on one database finds it there. */
      const own = shots.slice(0, shots.map((s) => typeof s.at === "number").lastIndexOf(true) + 1);
      if (own.length < 10) return "its scene covers only " + own.length + " shots";
      const off = own.find((s) => typeof s.at !== "number" || Math.abs(s.at - s.start) > 0.01);
      if (off) return "a shot isn't the stretch of the scene it covers: " + JSON.stringify(off);
      /* It opens in the dark: look where the moon is up. */
      for (let k = 0; k < 9; k++) await page.locator(".now-next").click();
      const seen = () => page.locator(".now-scene").evaluate((c) => {
        /* On the page, at a size a person can see: drawn into a canvas no wide at all, it is blank to everyone but this script. */
        const r = c.getBoundingClientRect(), f = c.closest(".now-frame").getBoundingClientRect();
        if (c.hidden || r.width < f.width * 0.95 || r.height < f.height * 0.95) return null;
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let n = 0, lit = 0; for (let i = 0; i < d.length; i += 4004) { n = (n * 31 + d[i] + d[i + 1]) % 1000003; if (d[i] + d[i + 1] + d[i + 2] > 90) lit++; }
        return { n, lit };
      });
      if ((await until(async () => { const s = await seen(); return s !== null && s.lit > 20; }, 25000)) !== true) return "its canvas never showed a picture: " + JSON.stringify(await seen());
      await page.locator(".now-play").click();
      const first = await seen();
      if ((await until(async () => (await seen()).n !== first.n, 20000)) !== true) return "it is drawn and it doesn't move";
      await page.locator(".now-next").click();
      return (await until(async () => { const s = await seen(); return s !== null && s.lit > 5; }, 20000)) === true || "the next shot lost it";
    });

    /* A told section's pictures on the storyboard are the section's own frames (src/ui/pages/film.ts, card; src/ui/pages/film-player.ts, board): drawn in the page by the engine that plays it. */
    await press("the storyboard of a film told as one scene shows the scene's own frames, drawn, and a press on one plays from it", async () => {
      const made = await page.request.post(BASE + "/api/film/scene", { maxRedirects: 0 });
      const id = ((made.headers()["location"] || "").match(/\/p\/([^/]+)\/film/) || [])[1];
      if (!id) return "the sample didn't open: " + made.status();
      await go(BASE + "/p/" + id + "/film");
      const frames = page.locator("canvas[data-scene-frame]");
      const n = await frames.count();
      if (n < 5) return "the storyboard has " + n + " frames to draw";
      const drawn = () => frames.evaluateAll((l) => l.map((c) => { if (c.hidden) return 0; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; return lit; }));
      const all = await until(async () => (await drawn()).every((x) => x > 20) || "lit pixels per frame: " + JSON.stringify(await drawn()), 15000);
      if (all !== true) return all;
      /* Not one picture drawn nine times. */
      const marks = await frames.evaluateAll((l) => l.map((c) => { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4 * 211) h = (h * 31 + d[i]) % 1000003; return h; }));
      if (new Set(marks).size < Math.ceil(n / 2)) return "the frames are " + new Set(marks).size + " different pictures of " + n;
      /* Fewer pictures than shots: a picture held across several lines is one card. */
      const cards = await page.locator(".sb-card").count(), lines = await page.locator(".film-shot").count();
      if (!(cards < lines)) return cards + " cards for " + lines + " shots";
      /* (The dashed frame of the clip it waits for is pinned on a clean sample in test/film-list.test.ts: the sample is one film an account keeps, and presses before this one add to it.) */
      /* A press on a picture plays the film from that picture's first shot. */
      const third = page.locator(".sb-card").nth(2);
      const from = await third.locator(".film-shot").first().getAttribute("data-shot");
      await third.locator(".sb-frame").click();
      const lit = await until(async () => (await page.locator(".film-shot.now").getAttribute("data-shot")) === from || "after a press on the third picture, lit is " + (await page.locator(".film-shot.now").getAttribute("data-shot")), 5000);
      await page.locator("#now .now-play").click().catch(() => {});
      return lit;
    });
    /* A picture to go by (src/film-style.ts). It crosses from a file input through the page's script to a route, storage and a
       rule, and back as a picture on Rules; from the conversation it is said there too. A file that isn't a picture is refused in words. */
    await press("a picture given on Rules is what the film's scenes are made to: shown there, changed by one given in the conversation, and gone when it is taken away", async () => {
      const made = await page.request.post(BASE + "/api/film/scene", { maxRedirects: 0 });
      const lid = ((made.headers()["location"] || "").match(/\/p\/([^/]+)\/film/) || [])[1];
      if (!lid) return "the scene film didn't open";
      const png = { name: "look.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oaEBAALUARkFUI+kAAAAAElFTkSuQmCC", "base64") };
      await go(BASE + "/p/" + lid + "/film?lens=rules");
      const pick = page.locator('#style-rule [data-look-pick="rules"]');
      if (!(await pick.count())) return "Rules has nowhere to give one";
      const had = await page.locator("[data-look-shown]").getAttribute("src", { timeout: 2000 }).catch(() => null);
      await pick.setInputFiles({ name: "notes.png", mimeType: "image/png", buffer: Buffer.from("these are notes, not a picture") });
      const refused = await until(async () => /isn.t a picture/.test(await page.locator("#style-rule [data-look-says]").innerText().catch(() => "")) || "nothing was said of a file that isn't a picture", 10000);
      if (refused !== true) return refused;
      /* A run before this one, stopped halfway, can have left one there: what matters is that this file changed nothing. */
      const at = () => page.locator("[data-look-shown]").getAttribute("src", { timeout: 2000 }).catch(() => null);
      if ((await at()) !== had) return "a file that isn't a picture was kept";
      await pick.setInputFiles(png);
      const drawn = () => page.locator("[data-look-shown]").evaluate((el) => el.complete && el.naturalWidth > 0).catch(() => false);
      const shown = await until(async () => { const now = await at(); return (now !== null && now !== had && (await drawn())) || "the picture isn't shown on Rules"; }, 15000);
      if (shown !== true) return shown;
      const first = await at();
      await go(BASE + "/p/" + lid + "/film");
      const give = page.locator('#talk [data-look-pick="talk"]');
      if (!(await give.count())) return "the conversation has nowhere to give one";
      /* The conversation shows its last forty lines (src/film-talk-store.ts, TALK_SHOWN), and this film is the account's one scene film, kept from run to run. Once forty lines are there the sentence can't be counted, and what is shown after reads the same as before. So: the picture was taken, and the sentence is the conversation's last line. That it is the one on Rules is checked next. */
      const [took] = await Promise.all([page.waitForResponse((r) => r.request().method() === "POST" && /[?&]from=talk/.test(r.url()), { timeout: 15000 }).catch(() => null), give.setInputFiles(png)]);
      if (!took || !took.ok()) return "the picture given in the conversation wasn't taken: " + (took ? took.status() : "nothing was sent");
      const said = await until(async () => ((await page.evaluate(() => { const l = document.querySelector("#talk .film-talk-scroll")?.firstElementChild?.lastElementChild; return l ? l.textContent : ""; }).catch(() => "")).includes("what your scenes are made to now")) || "the conversation didn't say it was kept", 15000);
      if (said !== true) return said;
      await go(BASE + "/p/" + lid + "/film?lens=rules");
      const second = await page.locator("[data-look-shown]").getAttribute("src").catch(() => null);
      if (!second || second === first) return "the one given in the conversation isn't the one on Rules";
      if ((await drawn()) !== true) return "the one given in the conversation can't be shown";
      await page.locator('#style-rule form[action$="/film/style/picture"] button[value="clear"]').click();
      return until(async () => (await page.locator("[data-look-shown]").count().catch(() => 1)) === 0 || "it is still there after Take it away", 10000);
    });

    /* A clip in a scene's window (src/film-staged.ts). The scene has a window for McLuhan's clip and the shot has none:
       a video uploaded to that shot has to reach the window, and move in it, in the film's own player. */
    await press("a clip put on the scene's shot plays in the scene's window", async () => {
      const sid = page.url().split("/p/")[1].split("/")[0];
      const plan = () => page.evaluate(() => { const all = JSON.parse(document.getElementById("film-play").textContent).shots; return { clips: all[0].stage && all[0].stage.clips, label: all[0].label, start: all[1].startS }; });
      /* The film is opened once a person, so on a machine this has run on before there is already one; the newest is the one that plays. */
      const had = ((await plan()).clips || {}).l1;
      const up = await page.request.post(BASE + "/api/films/" + sid + "/clips?at=s1:1", { headers: { "content-type": "video/mp4", "x-duration-ms": "2000" }, data: Buffer.from(MP4, "base64") });
      if (up.status() !== 200) return "the clip wasn't taken: " + up.status();
      await go(BASE + "/p/" + sid + "/film");
      const p = await plan();
      if (!p.clips || !p.clips.l1 || !p.clips.l1.sound) return "the window wasn't given the clip, heard: " + JSON.stringify(p);
      if (had && had.src === p.clips.l1.src) return "the clip just given isn't the one in the window";
      /* And its card on the storyboard is the clip, with nothing drawn over it (decision 87). */
      const card = page.locator(".sb-card").filter({ has: page.locator('.film-shot[data-shot="s1:1"]') }).first();
      if (await card.locator("canvas").count()) return "the clip's card has the scene's empty window over it";
      if ((await until(async () => card.locator(".sb-frame video").evaluate((v) => v.poster.startsWith("data:image/jpeg") && v.poster.length > 400 && !v.getAttribute("src") && v.getBoundingClientRect().width > 100).catch(() => false), 15000)) !== true) return "the clip's card doesn't show the clip";
      /* Opened again, its picture is the one kept in this browser: not made a second time. */
      await page.waitForTimeout(400);
      const kept = await page.evaluate(async (at) => { const v = document.querySelector('.film-shot[data-shot="' + at + '"]').closest(".sb-card").querySelector("video[data-thumb]"), s = await caches.open("film-stills-1"), k = "/film-still?of=" + encodeURIComponent(v.dataset.thumb + "|" + (v.dataset.part || "")), was = await s.match(k); if (!was) return "nothing kept"; const mark = (await was.text()) + "#kept"; await s.put(k, new Response(mark)); return ""; }, "s1:1");
      if (kept) return "the clip's picture wasn't kept: " + kept;
      await go(BASE + "/p/" + sid + "/film");
      if ((await until(async () => card.locator(".sb-frame video").evaluate((v) => v.poster.endsWith("#kept")).catch(() => false), 8000)) !== true) return "the film opened again made its picture again";
      /* Paused at the shot's start the window stands open on the clip's first moment, for as long as a slow machine needs. */
      await page.locator(".now-next").click();
      /* The middle of the window, where the test pattern's colours are, and the scene draws nothing coloured (over a wider area, 0.45 of it with the clip and 0.02 without). */
      const mid = () => page.locator(".now-scene").evaluate((c) => { const d = c.getContext("2d").getImageData(c.width * 0.4, c.height * 0.3, c.width * 0.2, c.height * 0.25).data; let n = 0, lit = 0; for (let i = 0; i < d.length; i += 404) { n = (n * 31 + d[i] + d[i + 2]) % 1000003; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 70) lit++; } return { n, share: lit / (d.length / 404) }; });
      if ((await until(async () => (await mid()).share > 0.25, 20000)) !== true) return "the clip isn't in the window: " + JSON.stringify(await mid());
      const was = await mid();
      await page.locator(".now-play").click();
      return (await until(async () => { const m = await mid(); return m.share > 0.25 && m.n !== was.n; }, 8000)) === true || "it is in the window and stands still";
    });

    /* The scene's own music (src/scene-score.ts): made in a worker once the page is up, and played on the film's clock. Nothing on the page shows it, so
       what is asked to play is caught, and has to be where the film is, move with it, follow a jump, and stop with it. Off under Rules, none is made. */
    await press("a scene's own music plays in step with the film, stops with it, and is off when its rule is", async () => {
      const sid = page.url().split("/p/")[1].split("/")[0], on = (v) => page.request.post(BASE + "/p/" + sid + "/film/wide/score", { form: { on: v }, maxRedirects: 0 });
      await on("1");
      await go(BASE + "/p/" + sid + "/film");
      if ((await until(() => page.evaluate(() => document.getElementById("now").getAttribute("data-score") === "ready"), 60000)) !== true) return "it was never made";
      await page.evaluate(() => { const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (/^blob:/.test(this.src)) window.__air = this; return p.call(this); }; });
      const air = () => page.evaluate(() => { const a = window.__air, c = document.querySelector(".now-clock").textContent.split("/")[0].trim().split(":"); return a ? { t: a.currentTime, off: a.paused, len: a.duration, film: Number(c[0]) * 60 + Number(c[1]) } : null; });
      await page.locator(".now-play").click();
      if ((await until(async () => { const a = await air(); return a && !a.off && a.t > 1; }, 20000)) !== true) return "it doesn't play: " + JSON.stringify(await air());
      const total = await page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).scores.s1.score.dur);
      let a = await air();
      if (Math.abs(a.len - total) > 0.1) return "it is " + a.len + " s for a scene of " + total;
      if (a.t - a.film < -0.6 || a.t - a.film > 1.6) return "it isn't where the film is: " + JSON.stringify(a);
      await page.locator(".now-next").click(); await page.locator(".now-next").click();
      if ((await until(async () => { a = await air(); return a.film >= 17 && a.t - a.film > -0.6 && a.t - a.film < 1.6; }, 15000)) !== true) return "it didn't follow the jump: " + JSON.stringify(a);
      await page.locator(".now-play").click();
      if (!(await air()).off) return "it plays on after the film is stopped";
      await on("0");
      await go(BASE + "/p/" + sid + "/film");
      const none = await page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).scores === undefined);
      await on("1");
      await go(BASE + "/p/" + sid + "/film");
      return none || "switched off, it is still made";
    });

    /* FULL SCREEN (src/ui/pages/film-player.ts): the film fills the window and plays, is drawn finer, its bar stops, moves and leaves it — and where a browser has
       no full screen of its own, as an iPhone hasn't, it still fills the page. */
    await press("Full screen fills the window with the film and plays it; its bar stops it, moves it and closes it; and it works where the browser has none", async () => {
      const fills = () => page.locator(".now-frame").evaluate((f) => { const r = f.getBoundingClientRect(); return r.width >= Math.min(innerWidth, (innerHeight * 16) / 9) - 2 && document.elementFromPoint(innerWidth / 2, innerHeight / 2) !== null && f.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 3)); });
      const clock = () => page.evaluate(() => document.querySelector(".now-bar-clock").textContent.trim());
      for (const none of [false, true]) {
        if (none) await page.evaluate(() => { document.querySelector(".now-theatre").requestFullscreen = undefined; });
        await page.locator(".now-full").click();
        if ((await until(fills, 8000)) !== true) return (none ? "without the browser's own, " : "") + "it doesn't fill the window";
        if ((await until(async () => !/^0:00/.test(await clock()), 8000)) !== true) return "it doesn't play";
        if ((await page.locator(".now-scene").evaluate((c) => c.width)) <= 960) return "the scene isn't drawn finer";
        await page.mouse.move(300, 300);
        await page.locator(".now-bar-play").click();
        const stood = await clock();
        await page.waitForTimeout(1300);
        if ((await clock()) !== stood) return "its bar doesn't stop it";
        await page.locator(".now-bar-at").evaluate((r) => { r.value = "40"; r.dispatchEvent(new Event("input", { bubbles: true })); });
        if ((await until(async () => /^0:40/.test(await clock()), 4000)) !== true) return "its bar doesn't move it: " + (await clock());
        await page.locator(".now-bar-close").click();
        if ((await until(async () => !(await fills()), 4000)) !== true) return "it doesn't close";
        if ((await page.locator(".now-scene").evaluate((c) => c.width)) !== 960 || (await page.locator(".now-bar").isVisible())) return "it leaves itself behind";
      }
      return true;
    });

    /* The next part (src/film-script.ts, addToPlan), pasted into a film with a scene. */
    await press("the next part is pasted into the film and comes after what is there, whose scene still plays; with nothing to lay out, it says so and keeps the words", async () => {
      const sid = page.url().split("/p/")[1].split("/")[0], had = await page.locator("details[data-scene]").count();
      await page.locator(".film-add summary").click();
      await page.locator(".film-add textarea").fill("# A part more\n\nIt says one more thing about it.");
      await Promise.all([page.waitForNavigation(), page.locator(".film-add button").click()]);
      if ((await page.locator("details[data-scene]").count()) !== had + 1) return "there is no new section";
      if (!/A part more/.test(await page.locator("details[data-scene]").last().innerText())) return "it isn't last, or isn't named";
      if (!(await page.evaluate(() => Boolean(JSON.parse(document.getElementById("film-play").textContent).shots[0].stage)))) return "the scene before it is gone";
      const bad = await page.request.post(BASE + "/p/" + sid + "/film/add", { form: { script: "It cost [check: how much]." } });
      return (bad.status() === 422 && /It cost \[check: how much\]/.test(await bad.text())) || "what can't be laid out isn't said: " + bad.status();
    });

    /* The whole script changed (src/film-swap.ts), on a film of its own: a line's photo goes where the line goes, the one with no place can go on another shot, and one press puts it all back. */
    await press("the script is changed: the page says what stays and what has no place; used, a line's photo is where the line now is; the one left over goes on a new shot; and the old script comes back with both", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, a new script", script: "# One\n\nThe grass held the soil.\n\nThen the wind came and took it.\n\n# Two\n\nNobody asked what the roots had been doing." }, maxRedirects: 0 });
      const mid = String(made.headers()["location"] || "").split("/")[2], jpg = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "design", "look", "eng.jpg"));
      for (const at of ["s1:1", "s2:0"]) {
        await page.request.post(BASE + "/p/" + mid + "/film/shot", { form: { at, kind: "wanted", what: "Something real at " + at }, maxRedirects: 0 });
        const up = await page.request.post(BASE + "/api/films/" + mid + "/clips?at=" + at, { headers: { "content-type": "image/jpeg" }, data: jpg });
        if (up.status() !== 200) return "the photo wasn't taken: " + up.status();
      }
      const photos = async () => { await go(BASE + "/p/" + mid + "/film"); return page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.filter((s) => s.photo).length); };
      if ((await photos()) !== 2) return "the film didn't start with two photos";
      await page.locator("[data-script]").click();
      await page.waitForLoadState();
      if (!/The grass held the soil/.test(await page.locator("textarea[name=script]").inputValue())) return "the box doesn't hold the script";
      await page.locator("textarea[name=script]").fill("# A new start\n\nThe banks knew before the farmers did.\n\nThen the wind came and took it.");
      await Promise.all([page.waitForNavigation(), page.locator(".swap form button", { hasText: "See what changes" }).click()]);
      const says = await page.locator(".swap-says").innerText();
      if (says !== "1 line stays as it is, 1 is new and 2 are no longer in it.") return "it says: " + says;
      if ((await photos()) !== 2) return "looking at it changed the film";
      await go(BASE + "/p/" + mid + "/film/script");
      await page.locator("textarea[name=script]").fill("# A new start\n\nThe banks knew before the farmers did.\n\nThen the wind came and took it.");
      await Promise.all([page.waitForNavigation(), page.locator(".swap form button", { hasText: "See what changes" }).click()]);
      await Promise.all([page.waitForNavigation(), page.locator(".swap form:has(input[value=use]) button").first().click()]);
      if ((await photos()) !== 1) return "the line didn't bring its photo";
      await go(BASE + "/p/" + mid + "/film/script");
      if ((await page.locator(".swap-left").count()) !== 1) return "what was left over isn't there to use";
      await Promise.all([page.waitForNavigation(), page.locator(".swap-left button").click()]);
      if ((await photos()) !== 2) return "the one left over didn't go on the shot";
      await go(BASE + "/p/" + mid + "/film/script");
      /* Read first (src/film-versions.ts), made a film of its own, and then gone back to. */
      await Promise.all([page.waitForNavigation(), page.locator(".swap-version a").first().click()]);
      if (!/Then the wind came and took it/.test(await page.locator("pre").innerText())) return "the version before isn't there to read: " + page.url();
      const its = page.url();
      await Promise.all([page.waitForNavigation(), page.locator("form:has(input[value=copy]) button").click()]);
      const copied = /\/p\/([^/]+)\/film/.exec(page.url());
      if (!copied || copied[1] === mid) return "no film was made of it: " + page.url();
      if ((await page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.filter((s) => s.photo).length)) !== 2) return "the copy hasn't got its photos";
      await go(its);
      await Promise.all([page.waitForNavigation(), page.locator("form:has(input[value=version]) button").click()]);
      if ((await photos()) !== 2) return "the old script came back without its photos";
      return /Nobody asked what the roots/.test(await page.locator("body").textContent()) || "the old lines aren't back";
    });

    /* A finished package (src/film-cues.ts): what Claude is told to give, pasted into a new film as it is. */
    await press("a package pasted into a new film puts each clip on its line at its second; one it can't read is said, and the script kept", async () => {
      const title = "Presses, a package", script = "# One\n\nThe grass held the soil.\n[clip: Prairie grass | https://example.org/grass | 0:30-0:36 | Prelinger | public domain]\n\n[quiet: Wind in the grass | 6 seconds]\n\nThen the wind came.";
      await go(BASE + "/film/new");
      await page.locator(".handoff summary").click();
      if (!/Give me the finished video/.test(await page.locator("#handoff-text").innerText())) return "the words to give Claude aren't there";
      await page.locator("#film-title").fill(title);
      await page.locator("#film-script").fill(script + "\n[foo: a thing]");
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: "Lay it out" }).click()]);
      if (!/\[foo: a thing\]/.test(await page.locator("[role=alert]").innerText())) return "the cue it can't read isn't said";
      if (!/Prairie grass/.test(await page.locator("#film-script").inputValue())) return "the script wasn't kept";
      await page.locator("#film-script").fill(script);
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: "Lay it out" }).click()]);
      const mid = page.url().split("/p/")[1]?.split("/")[0], shots = await page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.filter((s) => s.look !== "credits").map((s) => [s.dur, s.find && s.find.url, s.find && s.find.atS]));
      if (!mid || shots.length !== 3) return "it has " + shots.length + " shots";
      if (shots[0][1] !== "https://example.org/grass" || shots[0][2] !== 30 || shots[1][0] !== 6) return "the clip or the quiet isn't as written: " + JSON.stringify(shots);
      await go(BASE + "/p/" + mid + "/film/shot?at=s1%3A0");
      return /public domain/.test(await page.locator("body").textContent()) || "the shot doesn't say what the script says of its terms";
    });

    /* Claude, connected (decision 80): the whole way an app comes in, over the real doors, as an app would. */
    await press("an app registers, the person allows it on our page, and with its key it starts a film that Projects shows; switched off in Settings, the key stops at once", async () => {
      const nodeCrypto = require("node:crypto"), CB = "http://localhost:9123/cb", json = { "content-type": "application/json" };
      const meta = await (await page.request.get(BASE + "/.well-known/oauth-authorization-server")).json(), res = await (await page.request.get(BASE + "/.well-known/oauth-protected-resource/mcp")).json();
      if (meta.authorization_endpoint !== BASE + "/oauth/authorize" || res.resource !== BASE + "/mcp" || res.authorization_servers[0] !== meta.issuer) return "an app isn't told where to start: " + JSON.stringify([meta.issuer, res.resource]);
      const none = await page.request.post(BASE + "/mcp", { headers: json, data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
      if (none.status() !== 401 || !/resource_metadata="[^"]+\/\.well-known\/oauth-protected-resource\/mcp"/.test(none.headers()["www-authenticate"] || "")) return "without a key it isn't told to sign in: " + none.status();
      const reg = await (await page.request.post(BASE + "/oauth/register", { headers: json, data: { client_name: "Presses app", redirect_uris: [CB] } })).json();
      const verifier = nodeCrypto.randomBytes(40).toString("base64url"), q = new URLSearchParams({ response_type: "code", client_id: reg.client_id, redirect_uri: CB, state: "st1", code_challenge: nodeCrypto.createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256", resource: BASE + "/mcp" });
      const forged = await page.request.post(BASE + "/oauth/authorize", { form: { q: q.toString(), until: String(Date.now() + 60000), mark: "made-up", choice: "allow" }, maxRedirects: 0 });
      if (forged.status() !== 400) return "Allow was taken from a page that isn't ours: " + forged.status();
      /* The page that asks, read as a person would; then its own Allow, sent as its form sends it. Where it goes next is another site's address, so the way there is read and not followed. */
      const allowed = async () => {
        await go(BASE + "/oauth/authorize?" + q);
        const asks = await page.locator("body").innerText();
        if (!/Presses app wants to connect to your Aldershot/.test(asks) || !/running on your own computer/.test(asks) || (await page.locator('button[name="choice"][value="allow"]').innerText()) !== "Allow") return { why: "the page doesn't ask: " + asks.slice(0, 200) };
        const field = (n) => page.locator('input[name="' + n + '"]').inputValue();
        const sent = await page.request.post(BASE + "/oauth/authorize", { form: { q: await field("q"), until: await field("until"), mark: await field("mark"), choice: "allow" }, maxRedirects: 0 });
        return { back: new URL(sent.headers()["location"] || "http://nowhere.invalid/"), status: sent.status() };
      };
      const first = await allowed();
      if (first.why) return first.why;
      const back = first.back, code = back.searchParams.get("code");
      if (first.status !== 303 || back.origin + back.pathname !== CB || !code || back.searchParams.get("state") !== "st1" || back.searchParams.get("iss") !== BASE) return "it didn't come back with a code: " + first.status + " " + back.href;
      const denied = await page.request.post(BASE + "/oauth/authorize", { form: { q: await page.locator('input[name="q"]').inputValue(), until: await page.locator('input[name="until"]').inputValue(), mark: await page.locator('input[name="mark"]').inputValue(), choice: "deny" }, maxRedirects: 0 });
      if (!/error=access_denied/.test(denied.headers()["location"] || "")) return "Don't allow didn't go back saying so";
      const keys = await (await page.request.post(BASE + "/oauth/token", { form: { grant_type: "authorization_code", client_id: reg.client_id, code, redirect_uri: CB, code_verifier: verifier, resource: BASE + "/mcp" } })).json();
      if (!keys.access_token || !keys.refresh_token) return "the code bought no keys: " + JSON.stringify(keys).slice(0, 200);
      const again = await page.request.post(BASE + "/oauth/token", { form: { grant_type: "authorization_code", client_id: reg.client_id, code, redirect_uri: CB, code_verifier: verifier } });
      if (again.status() !== 400) return "the code worked twice";
      /* A code used twice switches the connection off, so the rest is a connection made afresh. */
      const code2 = (await allowed()).back.searchParams.get("code");
      const k2 = await (await page.request.post(BASE + "/oauth/token", { form: { grant_type: "authorization_code", client_id: reg.client_id, code: code2, redirect_uri: CB, code_verifier: verifier } })).json();
      const auth = { ...json, authorization: "Bearer " + k2.access_token };
      const old = async (method, params) => (await page.request.post(BASE + "/mcp", { headers: { ...auth, "mcp-protocol-version": "2025-06-18" }, data: { jsonrpc: "2.0", id: 7, method, ...(params ? { params } : {}) } })).json();
      const init = await (await page.request.post(BASE + "/mcp", { headers: auth, data: { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "presses", version: "1" } } } })).json();
      if (init.result?.serverInfo?.name !== "aldershot" || init.result.protocolVersion !== "2025-06-18") return "the handshake wasn't answered: " + JSON.stringify(init).slice(0, 200);
      const note = await page.request.post(BASE + "/mcp", { headers: auth, data: { jsonrpc: "2.0", method: "notifications/initialized" } });
      if (note.status() !== 202) return "a notice wasn't taken: " + note.status();
      const tools = (await old("tools/list")).result?.tools || [];
      if (!tools.some((t) => t.name === "start_film")) return "the tools aren't listed";
      const made = await old("tools/call", { name: "start_film", arguments: { title: "Presses, from a chat", script: "# One\n\nThe grass held the soil.\n[clip: Prairie grass | https://example.org/grass | 0:30-0:36 | Prelinger]\n\nThen the wind came." } });
      const text = made.result?.content?.[0]?.text || "", mid = (text.match(/\/p\/([^/]+)\/film/) || [])[1];
      if (made.result?.isError || !mid || !/with 1 clip linked/.test(text)) return "the film wasn't started: " + JSON.stringify(made).slice(0, 300);
      const modern = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientInfo": { name: "presses", version: "1" }, "io.modelcontextprotocol/clientCapabilities": {} };
      const read = await page.request.post(BASE + "/mcp", { headers: { ...auth, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "get_film" }, data: { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "get_film", arguments: { film_id: mid }, _meta: modern } } });
      const got = await read.json();
      if (read.status() !== 200 || got.result?.resultType !== "complete" || !/\[clip: Prairie grass \| https:\/\/example\.org\/grass \| 0:30-0:36 \| Prelinger\]/.test(got.result.content[0].text)) return "the new way of asking wasn't answered with the film and its clip: " + JSON.stringify(got).slice(0, 300);
      const wrong = await page.request.post(BASE + "/mcp", { headers: { ...auth, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "list_films" }, data: { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "get_film", arguments: { film_id: mid }, _meta: modern } } });
      if (wrong.status() !== 400) return "headers that disagree with the body were let through";
      if ((await page.request.get(BASE + "/mcp", { headers: auth })).status() !== 405) return "GET /mcp isn't refused";
      /* WHAT IT CHANGES IS ONE SET (src/film-set.ts, decision 212): said on the film's page till it is answered, played from before the first of it, kept, and another put back. */
      await page.context().clearCookies({ name: "film_page_checks" });
      try {
        const film = BASE + "/p/" + mid + "/film", tool = async (name, args) => { const r = await old("tools/call", { name, arguments: { film_id: mid, ...args } }); return r.result && !r.result.isError; };
        await go(film);
        if (await page.locator("#film-set").count()) return "a film nobody has changed says it was changed";
        if (!(await tool("change_film_style", { switches: { captions: true }, generated_look: "photo" })) || !(await tool("change_shot", { shot: 2, starts: "Then the wind", text: "Then the big wind came." }))) return "the film wasn't changed from the chat";
        await go(film);
        const bar = page.locator("#film-set"), says = await bar.innerText();
        if (!/Claude changed 3 things/.test(says) || !/Captions are on/.test(says) || !/photoreal/.test(says)) return "the page doesn't say what was changed: " + says;
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-bar.png" });
        await bar.locator("[data-see-set]").click();
        await page.waitForSelector("#film-watch[open] .fw-step.on", { timeout: 8000 });
        await page.waitForFunction(() => document.querySelectorAll("#film-watch .fw-step").length === 3, null, { timeout: 8000 });
        await page.waitForSelector("#film-watch .fw-end.on", { timeout: 20000 });
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-see.png" });
        await page.keyboard.press("Escape");
        if (!(await bar.count())) return "closing it without an answer answered it";
        await bar.locator("[data-see-set]").click();
        await page.waitForSelector("#film-watch[open]", { timeout: 8000 });
        await page.locator("#film-watch .fw-keep").click();
        await page.waitForFunction(() => !document.querySelector("#film-set"), null, { timeout: 8000 }).catch(() => {});
        if (await bar.count()) return "kept, and it still asks";
        if (!(await tool("change_film_style", { switches: { captions: false }, finish: "cold" }))) return "the second change wasn't made";
        await go(film);
        if (!/Claude changed 2 things/.test(await bar.innerText())) return "the second set isn't its own: " + (await bar.innerText());
        await Promise.all([page.waitForNavigation(), bar.locator('button[value="back"]').click()]);
        if (await bar.count()) return "put back, and it still asks";
        const now = (await old("tools/call", { name: "film_style", arguments: { film_id: mid } })).result.content[0].text;
        if (!/^- captions: on/m.test(now) || !/finish: house/.test(now) || !/generated_look: photo/.test(now)) return "putting the second set back didn't leave the first: " + now.slice(0, 400);
        /* YOUR TURN (src/turn.ts, decision 214), on a phone: Claude asks, a choice is pressed and is on the film, undone, decided for him; then the lines, and back here from the recorder. */
        await page.setViewportSize({ width: 390, height: 844 });
        const quiz = { question: "How should the wind come in?", why: "The line is short, and the clip under it is long.", shots: [1], options: [{ label: "All at once", recommended: true, says: "The line says so.", changes: [{ shot: 2, starts: "Then the big wind", text: "Then the wind came, all at once." }] }, { label: "Leave it as it is", leave: true }] };
        if (!(await tool("ask_person", quiz))) return "the question wasn't asked";
        await go(BASE + "/p/" + mid + "/turn");
        const seen = await page.locator(".yt").innerText();
        if (!/How should the wind come in\?/.test(seen) || !/Decide for me/.test(seen) || !/Recommended/.test(seen)) return "the question isn't on Your turn: " + seen;
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-decide.png" });
        const words = async () => (await old("tools/call", { name: "get_film", arguments: { film_id: mid } })).result.content[0].text;
        /* Each choice is played (decision 245): one at a time, and it is the choice's own words that are heard. */
        const cards = page.locator(".yt-way"), state = () => page.evaluate(() => [...document.querySelectorAll(".yt-way .now-state")].map((x) => x.textContent));
        if ((await cards.count()) !== 2) return "the two ways of it aren't there to be played";
        await cards.nth(0).locator(".now-play").click(); await page.waitForTimeout(300); await cards.nth(1).locator(".now-play").click(); await page.waitForTimeout(700);
        if ((await state()).join() !== "paused,playing") return "playing one should stop the other: " + (await state());
        if (!/all at once/.test(await cards.nth(1).locator("script.film-play").textContent()) || /all at once/.test(await cards.nth(0).locator("script.film-play").textContent())) return "what is played isn't what the choice would do";
        await Promise.all([page.waitForNavigation(), cards.nth(1).locator("[data-use]").click()]);
        if (!/All at once.: done/.test(await page.locator(".yt-said").innerText()) || !/all at once\./.test(await words())) return "the choice isn't on the film: " + (await page.locator(".yt").innerText());
        await Promise.all([page.waitForNavigation(), page.locator(".yt-said button").click()]);
        if (/all at once\./.test(await words()) || !/How should the wind/.test(await page.locator(".yt").innerText())) return "Undo didn't put the film and the question back";
        await Promise.all([page.waitForNavigation(), page.locator(".yt-main", { hasText: "Decide for me" }).click()]);
        if (!/all at once\./.test(await words())) return "Decide for me didn't pick the recommended one";
        await go(BASE + "/p/" + mid + "/turn?on=record");
        if (!/2 lines to record[\s\S]*The grass held the soil[\s\S]*Next: /.test(await page.locator(".yt").innerText())) return "the lines to read aren't on Your turn: " + (await page.locator(".yt").innerText());
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-record.png" });
        await page.locator(".yt-rec").click();
        await page.waitForSelector("#rec-room:not([hidden])", { timeout: 8000 });
        if (process.env.SET_SHOT) { await page.waitForTimeout(900); await page.screenshot({ path: process.env.SET_SHOT + "-recorder.png" }); }
        await Promise.all([page.waitForURL(/\/turn$/, { timeout: 8000 }), page.locator("#rec-room .rr-close").click()]);
        await tool("change_film_style", { switches: { score: false } });
        await go(BASE + "/p/" + mid + "/turn");
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-watch.png" });
        await page.locator(".yt-main", { hasText: "See what changed" }).click();
        await page.waitForSelector("#film-watch[open]", { timeout: 8000 });
        if (process.env.SET_SHOT) { await page.waitForTimeout(3500); await page.screenshot({ path: process.env.SET_SHOT + "-watching.png" }); }
        await Promise.all([page.waitForURL(/\/turn$/, { timeout: 8000 }), page.locator("#film-watch .fw-keep").click()]);
        if (/Claude changed/.test(await page.locator(".yt").innerText())) return "kept, and Your turn still asks";
        /* RECORD AGAIN (src/film-redo.ts, decision 249): a line he has recorded, put on the list by a chat with its reason; kept, and undone; then the line made what he said. */
        const tone = Buffer.alloc(44 + 96_000); tone.write("RIFF", 0); tone.writeUInt32LE(tone.length - 8, 4); tone.write("WAVEfmt ", 8); tone.writeUInt32LE(16, 16); tone.writeUInt16LE(1, 20); tone.writeUInt16LE(1, 22); tone.writeUInt32LE(48_000, 24); tone.writeUInt32LE(96_000, 28); tone.writeUInt16LE(2, 32); tone.writeUInt16LE(16, 34); tone.write("data", 36); tone.writeUInt32LE(96_000, 40);
        for (let i = 0; i < 48_000; i++) tone.writeInt16LE(Math.round(9000 * Math.sin(i / 20)), 44 + i * 2);
        await go(BASE + "/p/" + mid + "/turn?on=record");
        const lineAt = new URL(await page.locator(".yt-rec").getAttribute("href"), BASE).searchParams.get("line");
        const sent = await page.request.post(BASE + "/api/films/" + mid + "/takes?line=" + encodeURIComponent(lineAt), { headers: { "content-type": "audio/wav", "x-duration-ms": "1000", origin: BASE }, data: tone });
        if (!sent.ok()) return "the recording wasn't taken: " + sent.status() + " " + (await sent.text()).slice(0, 200);
        const heard = (await old("tools/call", { name: "read_recordings", arguments: { film_id: mid } })).result.content[0].text, one = /^(\d+)\. \u201c(.+?)\u201d/m.exec(heard);
        if (!one || !(await tool("record_again", { shot: Number(one[1]), starts: one[2], reason: "Your voice breaks up halfway through." }))) return "the line wasn't put on the list: " + heard;
        await go(film);
        if (!/^1 line to record again$/.test((await page.locator("[data-again]").innerText()).trim())) return "the video's page doesn't say there is a line to record again";
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-again-top.png" });
        if (process.env.SET_SHOT) { await page.setViewportSize({ width: 1280, height: 900 }); await page.screenshot({ path: process.env.SET_SHOT + "-again-wide.png" }); await page.setViewportSize({ width: 390, height: 844 }); }
        await Promise.all([page.waitForNavigation(), page.locator("[data-again]").click()]);
        const redo = page.locator(".yt-redo");
        if ((await redo.count()) !== 1 || !/Claude\s+Your voice breaks up halfway/.test(await redo.innerText()) || !(await redo.innerText()).includes(one[2])) return "the line, the reason and who found it aren't on the list: " + (await page.locator(".yt").innerText());
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-again.png", fullPage: true });
        await redo.locator("[data-hear]").click(); await page.waitForTimeout(250);
        if (!(await redo.locator("[data-hear][data-on]").count())) return "pressing play on it didn't play it";
        await Promise.all([page.waitForNavigation(), redo.locator('button[value="fine"]').click()]);
        if (await redo.count()) return "kept, and it is still on the list";
        await Promise.all([page.waitForNavigation(), page.locator(".yt-said button").click()]);
        if (!(await redo.count())) return "Undo didn't put it back on the list";
        await redo.locator("[data-words]").click();
        await page.waitForSelector(".yt-redo-words:not([hidden])", { timeout: 60_000 });
        if (!(await redo.locator("textarea").inputValue()).trim()) return "the box for what he said is empty";
        await redo.locator("textarea").fill("These are the words I said instead.");
        if (process.env.SET_SHOT) await page.screenshot({ path: process.env.SET_SHOT + "-again-words.png", fullPage: true });
        await Promise.all([page.waitForNavigation(), redo.locator('.yt-redo-words button[type="submit"]').click()]);
        if (await redo.count()) return "the line is what he said now, and it is still on the list: " + (await page.locator(".yt").innerText());
        if (!/These are the words I said instead\./.test(await words())) return "the line isn't what he said";
        await go(BASE + "/p/" + mid + "/film/booth?line=" + encodeURIComponent(lineAt) + "&turn=again");
        await page.waitForSelector("#rec-room:not([hidden])", { timeout: 8000 });
        await Promise.all([page.waitForURL(/\/turn\?on=again$/, { timeout: 8000 }), page.locator("#rec-room .rr-close").click()]);
        await page.setViewportSize({ width: 1280, height: 1000 });
      } finally { await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]); }
      await go(BASE + "/");
      if (!/Presses, from a chat/.test(await page.locator("body").innerText())) return "Projects doesn't show the film";
      await go(BASE + "/settings#claude");
      const set = await page.locator("#claude").innerText();
      if (!/Presses app/.test(set) || !/Started .Presses, from a chat./.test(set) || !new RegExp(BASE.replace(/[/.]/g, "\\$&") + "/mcp").test(set)) return "Settings doesn't show the connection and what it did: " + set.slice(0, 300);
      await Promise.all([page.waitForNavigation(), page.locator("#claude button", { hasText: "Disconnect" }).click()]);
      if (!/Disconnected/.test(await page.locator("#claude").innerText())) return "Settings doesn't say it is off";
      const after = await page.request.post(BASE + "/mcp", { headers: { ...auth, "mcp-protocol-version": "2025-06-18" }, data: { jsonrpc: "2.0", id: 1, method: "tools/list" } });
      const renew = await page.request.post(BASE + "/oauth/token", { form: { grant_type: "refresh_token", client_id: reg.client_id, refresh_token: k2.refresh_token } });
      return (after.status() === 401 && renew.status() === 400) || "switched off, its key still works: " + after.status() + " " + renew.status();
    });

    /* Deleted for good (src/erase.ts), on the database the app really runs on, which refuses a row that anything still points at. */
    await press("a film with a script changed, a picture chosen and a pile for it is deleted, then deleted for good, and Projects still opens without it", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, to delete for good", script: "The grass held the soil.\n\nThen the wind came and took it." }, maxRedirects: 0 }), mid = String(made.headers()["location"] || "").split("/")[2];
      if (!mid) return "no film was made";
      await page.request.post(BASE + "/p/" + mid + "/film/script", { form: { do: "use", script: "The grass held the soil.\n\nThen the wind came.\n\nNobody stayed." }, maxRedirects: 0 });
      await page.request.post(BASE + "/p/" + mid + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "Grass" }, maxRedirects: 0 });
      await page.request.post(BASE + "/pile", { multipart: { text: "Notes for it.", for: mid }, maxRedirects: 0 });
      const early = await page.request.post(BASE + "/api/projects/" + mid + "/purge");
      if (early.ok()) return "it was deleted for good without being in the bin";
      const del = await page.request.post(BASE + "/api/projects/" + mid + "/delete");
      if (!del.ok()) return "it couldn't be deleted: " + del.status();
      const gone = await page.request.post(BASE + "/api/projects/" + mid + "/purge");
      if (!gone.ok()) return "it couldn't be deleted for good: " + gone.status() + " " + (await gone.text()).slice(0, 160);
      await go(BASE + "/");
      if (/Presses, to delete for good/.test(await page.locator("body").innerText())) return "Projects still shows it";
      const film = await page.request.get(BASE + "/p/" + mid + "/film", { maxRedirects: 0 });
      if (film.status() !== 404) return "its page still answers: " + film.status();
      const piles = (await (await page.request.get(BASE + "/api/piles")).json()).piles;
      return piles.some((p) => p.title === "Notes for it." && p.projectId === null) || "its pile didn't stay, without its film";
    });

    /* A pile (src/pile.ts), by hand from end to end but for Claude, whose answer is the fixture's (scripts/seed-fixture.cjs). */
    await press("a pile takes a file and a paste that keeps its links, leaves a thing out and puts it back, and a finished script in it is a film with nothing paid", async () => {
      await go(BASE + "/pile");
      await page.locator("#pile-files").setInputFiles([{ name: "Package.md", mimeType: "text/markdown", buffer: Buffer.from("# One\n\nThe grass held.\n[draw: Tall grass]\n\nThen it went.\n[draw: Bare ground]") }, { name: "photo.png", mimeType: "image/png", buffer: Buffer.from("x") }]);
      if (!/Package\.md, photo\.png/.test(await page.locator("#pile-names").innerText())) return "it doesn't say what was chosen";
      await page.locator("#pile-paste").evaluate((el) => { const d = new DataTransfer(); d.setData("text/html", '<h2>Clips</h2><p>The wind, <a href="https://example.org/wind">here</a></p><table><tr><th>What</th><th>Link</th></tr><tr><td>Grass</td><td><a href="https://example.org/grass">x</a></td></tr></table>'); d.setData("text/plain", "Clips"); el.focus(); el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true })); });
      const typed = await page.locator("#pile-paste").inputValue();
      if (typed !== "## Clips\n\nThe wind, [here](https://example.org/wind)\n\n| What | Link |\n| Grass | [x](https://example.org/grass) |") return "the paste lost something: " + JSON.stringify(typed);
      await Promise.all([page.waitForNavigation(), page.locator("#pile-box button").click()]);
      if (!/photo\.png can.t be read here/.test(await page.locator("[role=alert]").innerText())) return "the file it can't read isn't said";
      if ((await page.locator(".pile-doc").count()) !== 2 || !/2 links/.test(await page.locator(".pile-doc").nth(1).innerText())) return "the two things aren't there with their links";
      const pid = await page.evaluate(() => document.querySelector(".pile-doc form").getAttribute("action"));
      await Promise.all([page.waitForNavigation(), page.locator(".pile-doc button").first().click()]);
      if (await page.locator(".pile-whole").count()) return "a thing left out is still read";
      await Promise.all([page.waitForNavigation(), page.locator(".pile-doc button").first().click()]);
      await Promise.all([page.waitForNavigation(), page.locator(".pile-whole button").click()]);
      await page.locator("#pile-title").fill("Presses, a pile");
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: "Make it a video" }).click()]);
      if (!/\/p\/.+\/film/.test(page.url())) return "it isn't a film: " + page.url();
      await go(BASE + pid);
      return (await page.locator("#pile-into option:checked").innerText()) === "Presses, a pile" || "the pile doesn't know its film";
    });
    await press("a loose paste in the script box is said before anything is made, goes to a pile in one press, and can still be laid out as it is", async () => {
      const loose = "The grass held the soil. https://example.org/grass 0:30\n\nThen the wind came.";
      await go(BASE + "/film/new");
      await page.locator("#film-title").fill("Presses, a loose paste");
      await page.locator("#film-script").fill(loose);
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: "Lay it out" }).click()]);
      if (!/1 thing in it that isn.t words to say/.test(await page.locator(".loose").innerText())) return "it isn't said: " + page.url();
      await Promise.all([page.waitForNavigation(), page.locator(".loose button", { hasText: "Sort it for me" }).click()]);
      if (!/\/pile\//.test(page.url()) || !/Presses, a loose paste/.test(await page.locator(".pile-doc").innerText()) || !/1 link/.test(await page.locator(".pile-doc").innerText())) return "it isn't a pile with the paste in it: " + page.url();
      await go(BASE + "/film/new");
      await page.locator("#film-title").fill("Presses, a loose paste");
      await page.locator("#film-script").fill(loose);
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: "Lay it out" }).click()]);
      await Promise.all([page.waitForNavigation(), page.locator(".loose button", { hasText: "Lay it out as it is" }).click()]);
      if (!/\/p\/.+\/film/.test(page.url())) return "as it is, it isn't a film: " + page.url();
      const mid = page.url().split("/p/")[1].split("/")[0];
      await go(BASE + "/p/" + mid + "/film/script");
      await page.locator(".swap textarea[name=script]").fill(loose + "\n\nMore: https://example.org/wind");
      await Promise.all([page.waitForNavigation(), page.locator(".swap form button", { hasText: "See what changes" }).click()]);
      if (!/2 things/.test(await page.locator(".loose").innerText())) return "the change-script page doesn't say it";
      await Promise.all([page.waitForNavigation(), page.locator(".loose button", { hasText: "Sort it for me" }).click()]);
      return (/\/pile\//.test(page.url()) && (await page.locator(".pile-doc").count()) === 1) || "it didn't go to a pile from there: " + page.url();
    });
    await press("a sorted pile: a clip beside the script is put in it, what is changed is kept, and it goes into a film there already is", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, for a pile", script: "The grass held the soil for ten thousand years." }, maxRedirects: 0 }), mid = String(made.headers()["location"] || "").split("/")[2];
      const again = await page.request.get(BASE + "/pile/fix-pile-sorted");
      if (again.status() !== 200) return "the fixture's pile isn't there";
      await go(BASE + "/pile/fix-pile-sorted");
      const box = page.locator("#pile-script"), first = await box.inputValue();
      await box.evaluate((el) => { el.setSelectionRange(20, 20); });
      const [saved] = await Promise.all([page.waitForResponse((r) => r.request().method() === "POST" && /fix-pile-sorted/.test(r.url())), page.locator('[data-group="clips"] [data-put]').first().click()]);
      if (saved.status() !== 204) return "it wasn't kept: " + saved.status();
      await go(BASE + "/pile/fix-pile-sorted");
      const now = await box.inputValue();
      if (!/years\.\n\[clip: Prairie[^\n]+\]\n\[clip: Wind over bare ground/.test(now)) return "the clip isn't under the words the cursor was in: " + now.slice(0, 260);
      await page.locator("#pile-into").selectOption(mid);
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: "See what changes" }).click()]);
      if (!/1 line stays as it is/.test(await page.locator(".swap-says").innerText())) return "it doesn't say what it does to the film";
      await page.request.post(BASE + "/pile/fix-pile-sorted", { form: { do: "save", which: "sort", script: first } });
      return true;
    });

    /* The picture a project is known by (src/film-face.ts), chosen on a shot's page and seen on Projects; and the film last worked on comes first. */
    await press("a shot is made the project's picture, and Projects shows it, with that film first and large", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, its picture", script: "The grass held the soil.\n\nThen the wind came and took it." }, maxRedirects: 0 });
      const mid = String(made.headers()["location"] || "").split("/")[2], fs = require("node:fs"), look = require("node:path").join(__dirname, "..", "design", "look", "eng.jpg");
      
      for (const at of ["s1:0", "s1:1"]) {
        await page.request.post(BASE + "/p/" + mid + "/film/shot", { form: { at, kind: "wanted", what: "Something real at " + at }, maxRedirects: 0 });
        const up = await page.request.post(BASE + "/api/films/" + mid + "/clips?at=" + at, { headers: { "content-type": "image/jpeg" }, data: fs.readFileSync(look) });
        if (up.status() !== 200) return "the photo wasn't taken: " + up.status();
      }
      const shown = async () => { await go(BASE + "/"); return page.evaluate(() => { const c = document.querySelector(".proj-card"); return { big: c.classList.contains("proj-big"), href: c.querySelector("a").getAttribute("href"), html: c.querySelector(".proj-face").innerHTML }; }); };
      const was = await shown();
      if (!was.big || was.href !== "/p/" + mid) return "the film just worked on isn't first: " + was.href;
      await go(BASE + "/p/" + mid + "/film/shot?at=s1%3A1");
      await Promise.all([page.waitForNavigation(), page.locator("#shot-face button").click()]);
      if (!/is the project/.test(await page.locator("#shot-face").innerText())) return "its page doesn't say so";
      const now = await shown();
      return (/\/media\//.test(now.html) && now.html !== was.html) || "Projects still shows the other one";
    });

    /* A photo on a table (src/photo-table.ts). A real photograph goes on a shot by upload; with nothing chosen the
       player draws it on the canvas and it moves; and Slow push in, chosen on the shot's page, reaches the film:
       it was the one camera a photo couldn't be given, since the rule for it was dropped on the way back. */
    await press("a photo is filmed on a table: the player draws it and it moves; Slow push in, chosen and saved, holds", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, a photo", script: "Mars came back as numbers, and they coloured the numbers in by hand." }, maxRedirects: 0 });
      const mid = String(made.headers()["location"] || "").split("/")[2];
      if (!mid) return "no film was made";
      await page.request.post(BASE + "/p/" + mid + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "The first picture of Mars" }, maxRedirects: 0 });
      const jpg = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "design", "look", "eng.jpg"));
      const up = await page.request.post(BASE + "/api/films/" + mid + "/clips?at=s1:0", { headers: { "content-type": "image/jpeg" }, data: jpg });
      if (up.status() !== 200) return "the photo wasn't taken: " + up.status() + " " + (await up.text()).slice(0, 80);
      const camera = async () => {
        await go(BASE + "/p/" + mid + "/film");
        return page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots[0].camera.move);
      };
      const was = await camera();
      if (was !== "table") return "with nothing chosen its camera is " + was;
      await page.locator(".now-play").click();
      const seen = () => page.locator(".now-deep").evaluate((c) => {
        const r = c.getBoundingClientRect(), f = c.closest(".now-frame").getBoundingClientRect();
        if (c.hidden || r.width < f.width * 0.95 || r.height < f.height * 0.95) return null;
        const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
        let n = 0; for (let i = 0; i < d.length; i += 4004) n = (n * 31 + d[i] + d[i + 1]) % 1000003;
        return n;
      });
      if ((await until(async () => (await seen()) !== null, 15000)) !== true) return "the film played and the photo was never drawn on the canvas";
      if (await page.locator(".now-img").isVisible()) return "the flat photo is still showing under it";
      const first = await seen();
      if ((await until(async () => { const n = await seen(); return n !== null && n !== first; }, 8000)) !== true) return "it was drawn and it doesn't move";
      await go(BASE + "/p/" + mid + "/film/shot?at=s1:0");
      const slow = page.locator('input[name="move"][value="in"]');
      if (!(await page.locator('input[name="move"][value="table"]').isChecked())) return "the shot's page doesn't show the camera it has";
      /* The camera is a row of the shot's page, shut until it is opened (decision 71). */
      await page.locator('[data-row="camera"] > summary').click();
      await slow.check();
      await Promise.all([page.waitForLoadState("load"), page.locator('form:has(input[name="move"]) button[type="submit"]').first().click()]);
      const now = await camera();
      return now === "in" || "Slow push in was chosen and saved, and the film's camera is " + now;
    });

    await press("three pictures on a shot can be told as a montage: the film cuts from the first to the second, with room for all three, and one press puts it back", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, montage", script: "The kettle was in a box marked books.\n\nNext time I label the boxes." }, maxRedirects: 0 });
      const mid = String(made.headers()["location"] || "").split("/")[2];
      if (!mid) return "no film was made";
      await page.request.post(BASE + "/p/" + mid + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "The boxes in the hall" }, maxRedirects: 0 });
      /* The smallest pictures there are: one pixel each, a red, a blue and a green. */
      const PNG = ["iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGM4oaEBAALUARkFUI+kAAAAAElFTkSuQmCC", "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQsDkBAAG8AS2dTWR6AAAAAElFTkSuQmCC", "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQWBUFAAIqAS213yD8AAAAAElFTkSuQmCC"];
      for (const b64 of PNG) {
        const up = await page.request.post(BASE + "/api/films/" + mid + "/clips?at=s1:0", { headers: { "content-type": "image/png" }, data: Buffer.from(b64, "base64") });
        if (up.status() !== 200) return "a photo wasn't taken: " + up.status() + " " + (await up.text()).slice(0, 80);
        await page.waitForTimeout(5);
      }
      const shots = async () => {
        await go(BASE + "/p/" + mid + "/film");
        return page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.map((s) => ({ image: s.image, cuts: s.montage ? s.montage.cuts.map((c) => c.image) : null, dur: s.dur })));
      };
      /* Their order is theirs to change: "Earlier" on the third puts it second, on the shot's own page. */
      await go(BASE + "/p/" + mid + "/film/shot?at=s1:0");
      const strip = () => page.locator("#stills img").evaluateAll((els) => els.map((e) => e.getAttribute("src")));
      const was = await strip();
      if (was.length !== 3) return "the shot's page shows " + was.length + " pictures, not the three put on it";
      await page.getByRole("button", { name: "Move picture 3 earlier" }).click();
      if ((await until(async () => JSON.stringify(await strip()) === JSON.stringify([was[0], was[2], was[1]]))) !== true) return "Earlier on the third left the order " + JSON.stringify(await strip());
      const held = (await shots())[0];
      if (held.cuts) return "it is a montage before anyone asked";
      if (held.image !== was[1]) return "held, the shot shows " + held.image + " and the last picture is now " + was[1];
      await go(BASE + "/p/" + mid + "/film/scenes");
      const way = page.locator('[data-way="montage"]').first();
      if (!(await way.count())) return "a scene whose shot has three pictures is not offered a montage";
      await way.locator("button").click();
      if ((await until(async () => (await page.locator('[data-way="montage"][data-on]').count()) === 1)) !== true) return "it isn't told that way after the press";
      const told = (await shots())[0];
      if (!told.cuts || told.cuts.length !== 3 || told.cuts[2] !== held.image) return "the film's first shot is " + JSON.stringify(told) + ", not a montage of its three pictures ending on the newest";
      if (told.dur < 4.5) return "three pictures were left " + told.dur + " seconds between them";
      await page.locator(".now-play").click();
      const on = () => page.locator(".now-ramp").evaluate((e) => (getComputedStyle(e).display === "block" ? (/href="([^"]+)"/.exec(e.innerHTML) || [])[1] || "" : ""));
      if ((await until(async () => (await on()) === told.cuts[0], 8000)) !== true) return "the film played and the first picture wasn't on: " + (await on());
      if ((await until(async () => (await on()) === told.cuts[1], 12000)) !== true) return "it never cut to the second picture";
      await go(BASE + "/p/" + mid + "/film/scenes");
      await page.locator('[data-way="montage"] button').first().click();
      if ((await until(async () => (await page.locator('[data-way="montage"]:not([data-on])').count()) === 1)) !== true) return "As planned left it on";
      const back = (await shots())[0];
      return (!back.cuts && back.image === held.image) || "put back, and the shot is " + JSON.stringify(back);
    });
    /* The beat of a film's music (src/film-tempo.ts). This server has no render machine, so what a track put on
       here can do is fail well: the Rules tab says the track couldn't be listened to, in a sentence of ours, and offers to
       listen again; and the shot's page offers no box to cut on a beat nobody found. The listening itself is run
       on the real machine by scripts/first-run.cjs. */
    await press("music put under a film with no machine to listen says so, offers to listen again, and offers no cutting on a beat it never found", async () => {
      /* A tenth of a second of silence, as a WAV. */
      const wav = Buffer.alloc(44 + 1600);
      wav.write("RIFF", 0); wav.writeUInt32LE(36 + 1600, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
      wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(1600, 40);
      const up = await page.request.post(BASE + "/api/films/" + fid + "/music", { headers: { "content-type": "audio/wav", "x-file-name": "quiet.wav", "x-duration-ms": "100" }, data: wav });
      if (up.status() !== 200) return "the track wasn't taken: " + up.status();
      const said = async () => { await go(BASE + "/p/" + fid + "/film?lens=rules"); return page.locator("#tempo").innerText().catch(() => ""); };
      if ((await until(async () => /couldn’t be (reached|listened to)/.test(await said()), 20000)) !== true) return "the music card says " + JSON.stringify((await said()).slice(0, 90));
      if (!(await page.getByRole("button", { name: "Listen for its beat" }).count())) return "nothing offers to listen again";
      await page.getByRole("button", { name: "Listen for its beat" }).click();
      if ((await until(async () => /#music|lens=rules/.test(page.url()))) !== true) return "Listen for its beat went to " + page.url();
      await go(BASE + "/p/" + fid + "/film/shot?at=s1:0");
      const box = await page.locator('input[name="montage_music"]').count();
      await page.request.post(BASE + "/p/" + fid + "/film/music/off", { form: {}, maxRedirects: 0 });
      return box === 0 || "the shot's page offers to cut on a beat nobody found";
    });
    /* The storyboard and the player beside it are one thing (src/ui/pages/film.ts): next lights the next shot's line, under its picture, and a press on a line puts the film there. */
    await press("next under the film lights that shot's line on the storyboard, and a press on a line plays the film from it", async () => {
      await go(BASE + "/p/" + fid + "/film");
      const rows = page.locator(".film-shot");
      if ((await rows.count()) < 2) return "the list has " + (await rows.count()) + " rows";
      const cards = await page.locator(".sb-card").count(), pics = await page.locator(".sb-card .sb-pic > .sb-frame, .sb-card .sb-pic > .sb-slot").count();
      if (!cards || pics !== cards) return cards + " cards and " + pics + " pictures: every card is a picture or the frame of one that is missing";
      if ((await page.locator(".sb-card .film-shot").count()) !== (await rows.count())) return "a line is on no card";
      const lit = () => page.locator(".film-shot.now").evaluateAll((l) => l.map((x) => x.getAttribute("data-shot")));
      const first = await rows.nth(0).getAttribute("data-shot"), second = await rows.nth(1).getAttribute("data-shot");
      if (String(await lit()) !== first) return "the page opens with " + JSON.stringify(await lit()) + " lit, not " + first;
      await page.locator("#now .now-next").click();
      const moved = await until(async () => String(await lit()) === second || "after next, lit is " + JSON.stringify(await lit()), 5000);
      if (moved !== true) return moved;
      if (!/shot 2 of|Section 2 of/.test(await page.locator("#now .now-pos").innerText())) return "the player says " + (await page.locator("#now .now-pos").innerText());
      await rows.nth(0).locator(".film-shot-says").click({ position: { x: 6, y: 6 } });
      const back = await until(async () => String(await lit()) === first || "after a press on the first row, lit is " + JSON.stringify(await lit()), 5000);
      if (back !== true) return back;
      /* The card of the line that is on is the lit one, and no other. */
      const litCards = await page.locator(".sb-card").evaluateAll((l) => l.filter((c) => getComputedStyle(c).backgroundColor !== "rgba(0, 0, 0, 0)").map((c) => c.querySelector(".film-shot").getAttribute("data-shot")));
      if (JSON.stringify(litCards) !== JSON.stringify([first])) return "the lit cards are " + JSON.stringify(litCards);
      /* Edit inside the row still goes to the shot: to its own page where the window has no room for it beside the film (decision 72; beside the film is pressed further down). */
      await page.setViewportSize({ width: 1100, height: 1000 });
      try {
        await Promise.all([page.waitForNavigation(), rows.nth(1).getByRole("link", { name: "Edit" }).click()]);
      } finally {
        await page.setViewportSize({ width: 1280, height: 1000 });
      }
      if (!/\/film\/shot\?at=/.test(page.url())) return "Edit went to " + page.url();
      /* Back on the list, the shot that was opened is where you were. */
      await go(BASE + "/p/" + fid + "/film");
      const here = await page.locator(".film-shot .film-here").evaluateAll((l) => l.map((x) => [x.closest(".film-shot").getAttribute("data-shot"), x.textContent]));
      if (JSON.stringify(here) !== JSON.stringify([[second, "You were here"]])) return "where you left off is marked as " + JSON.stringify(here);
      /* Where the film stands, and the one next move, which goes somewhere. */
      if (!(await page.locator("#stands[data-level]").count())) return "the page doesn't say where the film stands";
      const move = page.locator("#next-move a");
      if ((await move.count()) !== 1) return "there are " + (await move.count()) + " next moves";
      const to = await move.getAttribute("href");
      const res = await page.request.get(BASE + to, { maxRedirects: 0 });
      /* A line to record: its link is the film with the recorder open on that line (decision 103), and pressed here it opens over the page. */
      if (to.includes("/film/booth")) {
        const line = new URL(BASE + to).searchParams.get("line") || "";
        return (res.status() === 302 && String(res.headers().location).endsWith("/film?record=" + encodeURIComponent(line))) || "the next move, " + to + ", answers " + res.status() + " to " + res.headers().location;
      }
      return res.status() === 200 || "the next move goes to " + to + ", which answers " + res.status();
    });
    /* Record, on whatever page of the film it is: over the page, on that line, and the page is not left. */
    const recordsHere = async (rec, line) => {
      const here = page.url();
      await rec.click();
      if ((await until(async () => (await page.locator("#rec-room:not([hidden])").count()) === 1, 4000)) !== true) return "Record on " + line + " didn't open the recorder";
      const says = await page.evaluate(() => document.querySelector(".rr-line").textContent.trim());
      const want = await page.evaluate((at) => { const s = document.getElementById("now").player.shots().find((x) => x.section + ":" + (x.shot - 1) === at); return s ? s.sound.text.replace(/\s+/g, " ").trim() : null; }, line);
      if (page.url() !== here) return "Record left the page for " + page.url();
      if (says !== want) return "Record on " + line + " opened on “" + says + "”";
      await page.locator("#rec-room .rr-close").click();
      return (await until(async () => (await page.locator("#rec-room[hidden]").count()) === 1, 3000)) === true || "Close didn't close the recorder";
    };
    /* The Script lens is the same cards, words first (src/ui/pages/film-lenses.ts): the player lights its lines too, a line is a press, and its Record opens the recorder on that line. */
    await press("on the Script lens next lights that shot's line, a press on a line plays from it, and a line's Record opens the recorder over the page at it", async () => {
      await go(BASE + "/p/" + fid + "/film?lens=script");
      const rows = page.locator(".sb-script .film-shot");
      if ((await rows.count()) < 2) return "the script has " + (await rows.count()) + " lines";
      if ((await page.locator(".sb-script .sb-card").count()) !== (await page.locator(".sb-script .sb-card .sb-pic > .sb-frame, .sb-script .sb-card .sb-pic > .sb-slot").count())) return "a card has no picture in its margin";
      /* Words first: a card's lines are to the left of its picture, where the page is wide enough for both. */
      const sides = await page.locator(".sb-script .sb-card").first().evaluate((c) => [c.querySelector(".sb-says").getBoundingClientRect().left, c.querySelector(".sb-pic").getBoundingClientRect().left]);
      if (!(sides[0] < sides[1])) return "the lines are at " + sides[0] + " and the picture at " + sides[1];
      const lit = () => page.locator(".film-shot.now").evaluateAll((l) => l.map((x) => x.getAttribute("data-shot")));
      const first = await rows.nth(0).getAttribute("data-shot"), second = await rows.nth(1).getAttribute("data-shot");
      await page.locator("#now .now-next").click();
      const moved = await until(async () => String(await lit()) === second || "after next, lit is " + JSON.stringify(await lit()), 5000);
      if (moved !== true) return moved;
      await rows.nth(0).locator(".film-shot-says").click({ position: { x: 6, y: 6 } });
      const back = await until(async () => String(await lit()) === first || "after a press on the first line, lit is " + JSON.stringify(await lit()), 5000);
      if (back !== true) return back;
      if (!(await page.locator("#stands[data-level]").count())) return "where the film stands isn't beside the script";
      const rec = page.locator(".sb-script [data-record]:visible").first();
      if (!(await rec.count())) return "no line offers to be recorded";
      const line = await rec.evaluate((a) => a.closest(".film-shot").getAttribute("data-shot"));
      return recordsHere(rec, line);
    });
    /* The Timeline lens (src/ui/pages/film-timeline.ts): a strip of the film's own frames, a playhead that is where the film is, a press on the strip that puts the film there, and the line that is on beside the player with its Record. */
    await press("on the Timeline the strip is drawn, a press on it puts the film there and shows that line beside the player, the playhead moves as it plays, and Record this line opens the recorder over the page at it", async () => {
      const made = await page.request.post(BASE + "/api/film/scene", { maxRedirects: 0 });
      const id = ((made.headers()["location"] || "").match(/\/p\/([^/]+)\/film/) || [])[1];
      if (!id) return "the sample didn't open: " + made.status();
      await go(BASE + "/p/" + id + "/film?lens=timeline");
      const frames = page.locator(".tl-frames canvas[data-scene-frame]");
      if ((await frames.count()) < 5) return "the strip has " + (await frames.count()) + " frames to draw";
      const drawn = () => frames.evaluateAll((l) => l.map((c) => { if (c.hidden) return 0; const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 4 * 53) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; return lit; }));
      const all = await until(async () => (await drawn()).every((x) => x > 10) || "lit pixels per frame: " + JSON.stringify(await drawn()), 15000);
      if (all !== true) return all;
      /* Where the playhead is, as a share of the strip. */
      const at = () => page.evaluate(() => { const lane = document.querySelector(".tl-in").getBoundingClientRect(), h = document.querySelector(".tl-head").getBoundingClientRect(); return (h.left + h.width / 2 - lane.left) / lane.width; });
      const shown = () => page.locator(".tl-line").evaluateAll((l) => l.filter((x) => getComputedStyle(x).display !== "none").map((x) => x.getAttribute("data-now-for")));
      if (Math.abs(await at()) > 0.01) return "the playhead opens at " + (await at());
      if ((await shown()).length !== 1) return "beside the player there are " + (await shown()).length + " lines";
      /* A press in the middle of a line of the person's own on the voice strip: the film is there, and that line is the one beside the player. */
      const block = page.locator('.tl-v[data-kind="line"]').first();
      if (!(await block.count())) return "the voice has no line still to record";
      const line = await block.getAttribute("data-now-for");
      const want = await block.evaluate((b) => { const lane = document.querySelector(".tl-in").getBoundingClientRect(), r = b.getBoundingClientRect(); return (r.left + r.width / 2 - lane.left) / lane.width; });
      await block.click();
      const there = await until(async () => Math.abs((await at()) - want) < 0.01 || "after the press the playhead is at " + (await at()) + ", not " + want, 5000);
      if (there !== true) return there;
      const lit = await until(async () => JSON.stringify(await shown()) === JSON.stringify([line]) || "the line beside the player is " + JSON.stringify(await shown()) + ", not " + line, 5000);
      if (lit !== true) return lit;
      if ((await page.locator(".film-shot.now").getAttribute("data-shot")) !== line) return "the stretch of the strip that is lit is not that line's";
      if (!(await block.evaluate((b) => b.classList.contains("is-now")))) return "its block of the voice is not marked";
      /* Played, the playhead moves on. */
      await page.locator("#now .now-play").click();
      const moved = await until(async () => (await at()) > want + 0.004 || "playing, the playhead stayed at " + (await at()), 6000);
      await page.locator("#now .now-play").click();
      if (moved !== true) return moved;
      /* Nothing on the strip is a thing to drag: it has no handles and nothing draggable. */
      if (await page.locator(".tl [draggable=true], .tl input, .tl [role=slider]").count()) return "something on the strip can be dragged";
      /* Its Record, where the line is still to record. */
      await block.click();
      await until(async () => JSON.stringify(await shown()) === JSON.stringify([line]), 5000);
      const rec = page.locator(".tl-line.is-now [data-record]");
      if ((await rec.count()) !== 1) return "the line beside the player has " + (await rec.count()) + " presses to record it";
      return recordsHere(rec, line);
    });
    /* The shot's page (decision 71): what the shot needs is first with its ways one at a time, how it is made is rows that open, a row saved comes back said, a place inside a shut row opens it, and the film's shots beside it are the way to the next. */
    await press("on a shot's page a row opens on its controls and saves, the ways to bring a picture in open one at a time, a link to a place in a shut row opens it, and the list beside it goes to the next shot", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, a shot", script: "The grass held the soil.\n\nThen the wind came." }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "the film wasn't made: " + made.status();
      const shot = BASE + "/p/" + id + "/film/shot?at=s1%3A0";
      await go(shot);
      if ((await page.locator("#job").getAttribute("data-job")) !== "picture") return "a shot with no picture opens on “" + (await page.locator("#job").getAttribute("data-job")) + "”";
      const list = page.locator(".shot-film a[data-shot]");
      if ((await list.count()) !== 2) return "the list beside the shot has " + (await list.count()) + " shots, of a film of two";
      if ((await page.locator(".shot-film a[aria-current]").getAttribute("data-shot")) !== "s1:0") return "the list doesn't mark this shot";
      /* Nothing to fill in until a row is opened; opened, its controls are there. */
      const kind = page.locator('[data-row="picture"] input[name="kind"][value="wanted"]');
      if (await kind.isVisible()) return "the picture's controls are showing before its row is opened";
      await page.locator('[data-row="picture"] > summary').click();
      if (!(await kind.isVisible())) return "opening the Picture row didn't show its controls";
      await kind.check();
      await Promise.all([page.waitForNavigation(), page.locator('form[action$="/film/shot"] button[type="submit"]:not([formaction])').click()]);
      const says = (await page.locator('[data-row="picture"] .shot-val').innerText()).trim();
      /* Something real that nobody has found says so: the row names what the shot is now, and Scout's press is on the page. */
      if (says !== "Something real, not found yet") return "saved as something real, the Picture row says “" + says + "”";
      const scout = page.locator('#job form[data-scout][action$="/film/shot/scout"]');
      if (!/^Send Scout · up to \$/.test((await scout.locator("button").innerText().catch(() => "")).trim()) || (await scout.locator('input[name="at"]').getAttribute("value")) !== "s1:0") return "the shot doesn't offer to send Scout for it, with the most it can cost";
      if (!(await page.locator('[role="status"]').filter({ hasText: "Changed." }).count())) return "the page didn't say it changed";
      /* Something real can be brought in several ways: none is open until one is pressed, and then only that one. */
      const open = () => page.locator("[data-bring-body]").evaluateAll((l) => l.filter((x) => x.offsetParent !== null).map((x) => x.dataset.bringBody));
      const ways = await page.locator("a[data-bring]").evaluateAll((l) => l.map((a) => a.dataset.bring));
      if (!ways.includes("upload") || !ways.includes("link")) return "the ways in are " + JSON.stringify(ways);
      if ((await open()).length) return "before any way is pressed, open: " + JSON.stringify(await open());
      for (const w of ["link", "upload"]) {
        await page.locator('a[data-bring="' + w + '"]').click();
        const now = await until(async () => JSON.stringify(await open()) === JSON.stringify([w]) || "after pressing " + w + ", open: " + JSON.stringify(await open()), 3000);
        if (now !== true) return now;
        const cur = await page.locator("a[data-bring][aria-current]").evaluateAll((l) => l.map((a) => a.dataset.bring));
        if (JSON.stringify(cur) !== JSON.stringify([w])) return "after pressing " + w + ", the way marked is " + JSON.stringify(cur);
      }
      if (!(await page.locator("#way-upload input[type=file], #way-upload button, #way-upload label").first().isVisible())) return "the upload way opened on nothing to press";
      /* A way back to a place inside a shut row opens the row. */
      await go(shot + "#shot-secs");
      const secs = await until(async () => (await page.locator("#shot-secs").isVisible()) || "a link to the length didn't open its row", 3000);
      if (secs !== true) return secs;
      if (await page.locator("#shot-what").isVisible()) return "and it opened the Picture row too";
      /* The list is the way to the next shot. */
      await Promise.all([page.waitForNavigation(), list.nth(1).click()]);
      if (!/at=s1(%3A|:)1/.test(page.url())) return "the second shot in the list went to " + page.url().replace(BASE, "");
      if ((await page.locator(".shot-film a[aria-current]").getAttribute("data-shot")) !== "s1:1") return "the list didn't move its mark to the second shot";
      return true;
    });
    /* A shot opens beside the film (decision 72, src/ui/pages/film-player.ts): a press on a shot's way in opens its own page under the player with the storyboard still there; the panel follows to the next shot; a change saved in it makes the film page again with the panel back where it was; Escape closes it; and in a narrower window the link goes where it says. */
    await press("a shot opens beside the film and the film follows what is done in it: the next shot, a change saved, closing it, and a narrow window where it is a page of its own", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, beside", script: "The grass held the soil.\n\nThen the wind came." }, maxRedirects: 0 });
      const id = String(made.headers()["location"] || "").split("/")[2];
      if (!id) return "the film wasn't made: " + made.status();
      const film = BASE + "/p/" + id + "/film";
      /* With the player small: the big one is a press of its own, at the end. */
      await page.context().addCookies([{ name: "film_room", value: "list", url: BASE }]);
      await go(film);
      const inPanel = () => page.frames().find((f) => f !== page.mainFrame() && /\/film\/shot\?/.test(f.url()));
      const edit = (at) => page.locator('.sb a[href*="/film/shot?at=' + at + '"]').first();
      if (!(await edit("s1%3A0").count())) return "the storyboard has no way in to its first shot";
      await edit("s1%3A0").click();
      const open = await until(async () => Boolean(inPanel()) && (await page.locator(".film-room.shot-open").count()) === 1 || "the shot didn't open beside the film", 6000);
      if (open !== true) return open;
      if (page.url() !== film) return "opening a shot beside the film left the film for " + page.url().replace(BASE, "");
      let f = inPanel();
      await f.waitForLoadState("load");
      /* It is the shot's own page, without what the film page already has. */
      if ((await f.locator("#job").count()) !== 1) return "the panel isn't the shot's page";
      if (await f.locator(".shot-film, .bar-row").count()) return "the panel repeats the bar or the film's list";
      /* The conversation is behind the panel's switch, and what is typed in it is still there after the shot is looked at again. */
      const say = page.locator(".shot-drawer #talk form.film-say textarea");
      if (await say.isVisible()) return "the conversation is over the shot before it is asked for";
      await page.locator('[data-shot-tab="talk"]').click();
      if (!(await say.isVisible())) return "the panel's switch didn't show the conversation";
      await say.fill("half a thought");
      await page.locator('[data-shot-tab="shot"]').click();
      if ((await say.isVisible()) || !(await f.locator("#job").isVisible())) return "the switch didn't go back to the shot";
      if ((await say.inputValue()) !== "half a thought") return "what was typed in the conversation was lost";
      if (!(await page.locator(".film-now .now-play").isVisible())) return "the player isn't over the panel";
      const marked = () => page.locator(".film-shot.shot-on").evaluateAll((l) => l.map((x) => x.getAttribute("data-shot")));
      const first = await until(async () => JSON.stringify(await marked()) === '["s1:0"]' || "the storyboard marks " + JSON.stringify(await marked()) + ", not the shot that is open", 4000);
      if (first !== true) return first;
      /* A way out of the shot is a way out of the page; the next shot is not. */
      const targets = await f.evaluate(() => ({ record: (document.querySelector("a[data-record]") || {}).target || "", next: [...document.querySelectorAll(".shot-hop a")].map((a) => a.target || "").join(",") }));
      if (targets.record !== "_top" || targets.next !== "") return "in the panel, Record opens in " + JSON.stringify(targets.record) + " and Next shot in " + JSON.stringify(targets.next);
      /* The next shot, from the panel: the panel goes, the film stays, and the storyboard follows. */
      await f.locator(".shot-hop a", { hasText: "Next shot" }).click();
      const next = await until(async () => JSON.stringify(await marked()) === '["s1:1"]' || "after Next shot the storyboard marks " + JSON.stringify(await marked()), 6000);
      if (next !== true) return next;
      if (page.url() !== film) return "Next shot in the panel moved the whole page";
      f = inPanel();
      if (await f.locator(".bar-row").count()) return "the next shot came into the panel as a whole page, bar and all";
      /* A change saved in the panel: the film page is made again from the film as it now is, with the panel back on that shot saying so. */
      const rev = () => page.locator(".film-room").getAttribute("data-film-rev");
      const was = await rev();
      await page.evaluate(() => { window.__before = true; });
      await f.locator('[data-row="length"] > summary').click();
      const secs = Number(await f.locator("#shot-secs").inputValue());
      await f.locator("#shot-secs").fill(String(secs + 3));
      await f.locator('form[action$="/film/shot"] button[type="submit"]:not([formaction])').click();
      const again = await until(async () => { try { return (await page.evaluate(() => window.__before === true)) && (await rev()) !== was && Boolean(inPanel()) && (await inPanel().locator('[role="status"]').filter({ hasText: "Changed." }).count()) === 1; } catch (e) { return false; } }, 12000);
      if (again !== true) return "a change saved in the panel didn't reach the film beside it, without the page being loaded again, with the panel saying it changed";
      if ((await inPanel().locator('[data-row="length"] .shot-val').innerText()).trim() !== (secs + 3) + " seconds") return "the panel came back on another length";
      if (JSON.stringify(await marked()) !== '["s1:1"]') return "the page made again marks " + JSON.stringify(await marked());
      /* Escape closes it, and it stays closed when the page is opened again. */
      await page.keyboard.press("Escape");
      if ((await until(async () => !inPanel() && (await page.locator(".shot-drawer").count()) === 0 && (await page.locator(".film-talk").isVisible()))) !== true) return "Escape didn't close the shot and bring the conversation back";
      await go(film);
      await page.waitForTimeout(600);
      if (await page.locator(".shot-drawer").count()) return "closed, the shot opened itself again on the next visit";
      /* Room for three: the panel has a column of its own and the player keeps its place; a press on another shot's line takes the panel with it; and a visit later is a film with no shot open, though this one was never closed. */
      await page.setViewportSize({ width: 1600, height: 900 });
      try {
        await go(film);
        await edit("s1%3A0").click();
        const wide = await until(async () => Boolean(inPanel()) && (await page.locator(".film-room.shot-open.shot-wide > .shot-drawer").count()) === 1 || "in a wide window the panel isn't in a column of its own", 6000);
        if (wide !== true) return wide;
        if (!(await page.locator(".film-now .now-words").isVisible())) return "in a wide window the player lost its words to the panel";
        /* The conversation is under the player; something said there changes the film, and the open shot is drawn again from it. */
        const box = page.locator(".film-now > #talk form.film-say textarea");
        if (!(await box.isVisible())) return "in a wide window the conversation isn't under the player";
        const before = await rev();
        await box.fill("captions on");
        await box.press("Enter");
        const follows = await until(async () => { try { const now = await rev(), f = inPanel(); return now !== before && Boolean(f) && (await f.locator("[data-film-rev]").first().getAttribute("data-film-rev")) === now; } catch (e) { return false; } }, 12000);
        if (follows !== true) return "said beside an open shot, a change to the film didn't reach the shot";
        await page.locator('.film-shot[data-shot="s1:1"] .film-shot-says').click({ position: { x: 6, y: 6 } });
        const went = await until(async () => { const f = inPanel(); return Boolean(f) && new URL(f.url()).searchParams.get("at") === "s1:1" && JSON.stringify(await marked()) === '["s1:1"]'; }, 6000);
        if (went !== true) return "with a shot open, a press on another shot's line didn't take the panel to it";
        await page.locator("#now .now-play").click().catch(() => {});
        await go(BASE + "/projects");
        await go(film);
        await page.waitForTimeout(600);
        if (await page.locator(".shot-drawer").count()) return "left open and come back to later, the shot opened itself again";
      } finally {
        await page.setViewportSize({ width: 1280, height: 1000 });
      }
      /* A window with no room for both: the link goes where it says. */
      await page.setViewportSize({ width: 1000, height: 900 });
      try {
        await Promise.all([page.waitForNavigation(), edit("s1%3A0").click()]);
        if (!/\/film\/shot\?at=s1(%3A|:)0/.test(page.url())) return "in a narrow window the shot's way in went to " + page.url().replace(BASE, "");
        if (!(await page.locator(".shot-film").count())) return "the shot's own page came without its list";
      } finally {
        await page.setViewportSize({ width: 1280, height: 1000 });
      }
      return true;
    });
    /* What a person puts on a shot is in the film (decision 73, src/film-staged.ts): a clip on a shot of a section told as one scene, which the scene has no window for, plays as itself for that shot, and the scene is there again on either side. It used to be left out, seen nowhere. */
    await press("a clip put on a shot inside a scene plays in the film: the player goes to the clip for that shot and back to the scene after it, and the storyboard shows it", async () => {
      const made = await page.request.post(BASE + "/api/film/scene", { maxRedirects: 0 });
      const id = ((made.headers()["location"] || "").match(/\/p\/([^/]+)\/film/) || [])[1];
      if (!id) return "the sample didn't open: " + made.status();
      const AT = "s1:4";
      try {
        await page.request.post(BASE + "/p/" + id + "/film/shot", { form: { at: AT, kind: "wanted", what: "The launch, on film" }, maxRedirects: 0 });
        const up = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + AT, { headers: { "content-type": "video/mp4", "x-duration-ms": "2000" }, data: Buffer.from(MP4, "base64") });
        if (up.status() !== 200) return "the clip wasn't taken: " + up.status();
        await go(BASE + "/p/" + id + "/film");
        const shots = await page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.filter((x) => x.look !== "credits").map((x) => ({ scene: Boolean(x.scene), clip: Boolean(x.clip), look: x.look })));
        if (shots[4].scene || !shots[4].clip || shots[4].look !== "clip") return "the shot with the clip on it is " + JSON.stringify(shots[4]);
        if (!shots[3].scene || !shots[5].scene) return "the shots either side of it left the scene";
        const row = page.locator('.film-shot[data-shot="' + AT + '"]');
        if (!(await row.locator("xpath=ancestor::*[contains(@class,'sb-card')]").locator(".sb-frame video").count())) return "its card on the storyboard doesn't show the clip";
        /* Played from that shot: the clip is what is on, and the scene is put away; one shot on, the scene is back. */
        await row.locator(".film-shot-says").click({ position: { x: 6, y: 6 } });
        const on = await until(async () => (await page.locator("#now .now-clip").isVisible()) && !(await page.locator("#now .now-scene").isVisible()) || "at the shot with the clip, the player shows clip=" + (await page.locator("#now .now-clip").isVisible()) + " scene=" + (await page.locator("#now .now-scene").isVisible()), 6000);
        await page.evaluate(() => { if (document.querySelector("#now .now-state").textContent !== "paused") document.querySelector("#now .now-play").click(); });
        if (on !== true) return on;
        await page.locator('.film-shot[data-shot="s1:5"]').click({ position: { x: 30, y: 8 } });
        const back = await until(async () => (await page.locator("#now .now-scene").isVisible()) && !(await page.locator("#now .now-clip").isVisible()) || "one shot on, the scene isn't back", 6000);
        await page.evaluate(() => { if (document.querySelector("#now .now-state").textContent !== "paused") document.querySelector("#now .now-play").click(); });
        return back;
      } finally {
        /* The sample is the account's one: left as it was found. */
        await page.request.post(BASE + "/p/" + id + "/film/shot/back", { form: { at: AT, which: "all" }, maxRedirects: 0 }).catch(() => {});
      }
    });
    /* A button that sends a form says it is working from the moment it is pressed (src/ui/client.ts); one whose form a script handles is left to that script. */
    await press("a pressed button says it is working until the page answers, and a form a script handles is left alone", async () => {
      await go(BASE + "/settings");
      const got = await page.evaluate(async () => {
        const make = (stop) => { const f = document.createElement("form"); f.method = "get"; f.action = "/health-nowhere"; f.target = "busy-sink"; const b = document.createElement("button"); b.type = "submit"; b.textContent = "Save it"; f.appendChild(b); if (stop) f.addEventListener("submit", (e) => e.preventDefault()); document.body.appendChild(f); return b; };
        const sink = document.createElement("iframe"); sink.name = "busy-sink"; sink.style.display = "none"; document.body.appendChild(sink);
        const sent = make(false), handled = make(true);
        sent.click(); handled.click();
        await new Promise((r) => setTimeout(r, 60));
        return [sent.getAttribute("aria-busy"), sent.textContent, handled.getAttribute("aria-busy"), handled.textContent];
      });
      return JSON.stringify(got) === JSON.stringify(["true", "Save it…", null, "Save it"]) || "the buttons read " + JSON.stringify(got);
    });
    /* Find it from what was said (src/said-find.ts). It runs on the person's own Claude key and the gate has none, so
       this presses the half that spends nothing: with no key the shot offers the way to add one and no box, and a
       search sent anyway is not made. With a key, the search, its links and its cost are test/said-find.test.ts. */
    await press("with no Claude key, Find it from what was said offers Settings and makes no search", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, said", script: "He called the moon landing science fiction.\n\nThen the pictures came back." }, maxRedirects: 0 });
      const sid = String(made.headers()["location"] || "").split("/")[2];
      if (!sid) return "no film was made";
      /* A shot of something real is where a link goes, and so where one is looked for. */
      await page.request.post(BASE + "/p/" + sid + "/film/shot", { form: { at: "s1:0", kind: "wanted", what: "McLuhan saying it" }, maxRedirects: 0 });
      await go(BASE + "/p/" + sid + "/film/shot?at=s1:0");
      const said = page.locator("#said");
      if (!(await said.count())) return "the shot's page has no Find it from what was said";
      if (await said.locator("form").count()) return "there is a box to search with and no key to pay for it";
      const res = await page.request.post(BASE + "/p/" + sid + "/film/said", { form: { at: "s1:0", said: "the moon landing was cheap science fiction", who: "McLuhan" }, maxRedirects: 0 });
      const back = String(res.headers()["location"] || "");
      if (res.status() !== 303 || !/film\/shot\?at=s1%3A0#said$/.test(back)) return "it answered " + res.status() + " and went to " + JSON.stringify(back);
      await go(BASE + back);
      if (await page.locator("#said-wait").count()) return "a search is being made with no key";
      await Promise.all([page.waitForLoadState("load"), said.getByRole("link", { name: "Add a key in Settings" }).click()]);
      return (/\/settings#claude-key$/.test(page.url()) && (await page.locator("#claude-key").count()) === 1) || "Add a key in Settings went to " + page.url();
    });
    /* A picture from NASA's library (src/stock-nasa.ts). The gate can't hang on NASA being up, so this presses the
       half that calls nobody: a picture asked for by something that isn't one of the library's ids comes back to
       the shot saying so, and puts nothing on it. A real still is fetched and rendered by scripts/first-run.cjs. */
    await press("Use this picture, for a picture the library doesn't have, says so on the shot and puts nothing on it", async () => {
      await go(BASE + "/p/" + fid + "/film/shot?at=s1:0");
      if (!(await page.locator('#stock input[name="stock"]').count())) return "the shot's page has no search of NASA's pictures";
      const res = await page.request.post(BASE + "/p/" + fid + "/film/shot/stock", { form: { at: "s1:0", id: "../nope", stock: "" }, maxRedirects: 0 });
      const back = String(res.headers()["location"] || "");
      if (!/stockwhy=gone/.test(back)) return "it answered " + res.status() + " and went to " + JSON.stringify(back);
      await go(BASE + back);
      const said = await page.locator('#stock [role="status"]').innerText().catch(() => "");
      if (!/isn’t in NASA’s library/.test(said)) return "the page says " + JSON.stringify(said.slice(0, 80));
      return (await page.locator("#clip img").count()) === 0 || "a picture is on the shot";
    });
    /* An agent's key (src/agent.ts): Settings makes it and shows it once; with it, the doors answer this person's
       own moments, cuts and why a cut is what it is, and a cut's receipts only once its page is published; without
       it, or after Remove, every door says 401. */
    await press("Make a key under Agents shows it once, and with it the agent's doors answer and without it they don't", async () => {
      await go(BASE + "/settings#agents");
      const button = page.locator("#agents button", { hasText: /Make a (new )?key/ });
      if (!(await button.count())) return "Settings has no Agents section";
      await Promise.all([page.waitForLoadState("load"), button.first().click()]);
      const key = ((await page.locator("#agent-key").innerText().catch(() => "")) || "").trim();
      if (!/^[0-9a-f]{48}$/.test(key)) return "the page shows " + JSON.stringify(key.slice(0, 60));
      const ask = async (path, k = key) => {
        const r = await fetch(BASE + path, { headers: k ? { authorization: "Bearer " + k } : {} });
        return { status: r.status, body: await r.json().catch(() => null) };
      };
      const list = await ask("/agent/v1");
      if (list.status !== 200 || !list.body.tools || list.body.tools.length !== 4) return "the list of tools answered " + list.status;
      const cuts = await ask("/agent/v1/cuts");
      if (!cuts.body || !cuts.body.cuts.some((x) => x.id === pid)) return "the press cut isn't among the cuts";
      /* Nothing asked: the newest moments. Then a word one of them says, which has to find it again. */
      const newest = await ask("/agent/v1/moments");
      if (newest.status !== 200 || !Array.isArray(newest.body.moments) || !newest.body.moments.length) return "search_moments with no words gave no moments";
      const word = (newest.body.moments[0].quote.match(/[A-Za-z]{6,}/) || [])[0];
      if (!word) return "the newest moment has no word to search for";
      const found = await ask("/agent/v1/moments?q=" + encodeURIComponent(word));
      if (found.status !== 200 || !found.body.moments.some((m) => m.quote.toLowerCase().includes(word.toLowerCase()))) return "search_moments didn't find “" + word + "”";
      if (/score|confidence/i.test(JSON.stringify(found.body))) return "search_moments answered with a score";
      const why = await ask("/agent/v1/cuts/" + pid + "/explain");
      if (why.status !== 200 || !Array.isArray(why.body.rules)) return "explain_cut answered " + why.status;
      const rec = await ask("/agent/v1/cuts/" + pid + "/receipts");
      if (rec.status !== 200 || rec.body.published !== false) return "an unpublished cut's receipts answered " + JSON.stringify(rec.body).slice(0, 80);
      if ((await ask("/agent/v1/cuts/nope/explain")).status !== 404) return "a cut that isn't theirs didn't answer 404";
      if ((await ask("/agent/v1", "")).status !== 401) return "no key wasn't refused";
      await go(BASE + "/settings#agents");
      await Promise.all([page.waitForLoadState("load"), page.locator("#agents button", { hasText: "Remove the key" }).click()]);
      return (await ask("/agent/v1")).status === 401 || "a removed key still opens the doors";
    });
    /* The home downloader (src/home-fetch.ts): Settings' button makes a key and shows the line to paste once,
       and the key in that line is one the program's door opens to. The program itself runs on the owner's
       Windows computer; what it says to the site is pressed in test/home-fetch.test.ts. */
    await press("Make a key on Settings shows the line to install it, and its key opens the downloader's door", async () => {
      await go(BASE + "/settings#computer");
      const button = page.locator('#computer button', { hasText: /Make a (key and the line to install it|new key)/ });
      if (!(await button.count())) return "Settings has no Your computer section for the owner";
      await Promise.all([page.waitForLoadState("load"), button.first().click()]);
      const line = await page.locator("#fetcher-line").innerText().catch(() => "");
      const key = (/install\.ps1\?t=([a-f0-9]{48})'/.exec(line) || [])[1];
      if (!key || !line.startsWith("irm '")) return "the page shows " + JSON.stringify(line.slice(0, 60));
      const asked = await page.request.get(BASE + "/fetcher/next?v=0", { headers: { authorization: "Bearer " + key } });
      const said = await asked.json().catch(() => ({}));
      if (asked.status() !== 200 || !said.agent) return "the door answered " + asked.status() + " " + JSON.stringify(said);
      await go(BASE + "/settings#computer");
      return /asking for work|last asked for work/.test(await page.locator("#computer").innerText()) || "Settings doesn't say the computer asked";
    });
    /* And its video (the same module): the half that calls nobody again. A clip asked for by something that
       isn't one of the library's ids comes back saying so in a video's words, with nothing on the shot. A real
       clip is copied in and rendered by scripts/first-run.cjs. */
    await press("Use this clip, for a video the library doesn't have, says so on the shot and puts nothing on it", async () => {
      const res = await page.request.post(BASE + "/p/" + fid + "/film/shot/stock/video", { form: { at: "s1:0", vid: "../nope", stock: "" }, maxRedirects: 0 });
      const back = String(res.headers()["location"] || "");
      if (!/stockwhy=vgone/.test(back)) return "it answered " + res.status() + " and went to " + JSON.stringify(back);
      await go(BASE + back);
      const said = await page.locator('#stock [role="status"]').innerText().catch(() => "");
      if (!/That video isn’t in NASA’s library/.test(said)) return "the page says " + JSON.stringify(said.slice(0, 80));
      return (await page.locator("#clip video").count()) === 0 || "a clip is on the shot";
    });
    /* The script read for claims (src/film-claim-read.ts). This server has no model behind it, so what a press
       can do here is fail well: come back to the list, say in a sentence that no line was read, write nothing
       down, and leave the press there. The reading itself is run on the real model by scripts/first-run.cjs. */
    await press("with no reader to reach, Read them for claims says so in a sentence and leaves every line unread", async () => {
      await page.request.post(BASE + "/p/" + fid + "/film/wide/facts", { form: { on: "1" }, maxRedirects: 0 });
      await go(BASE + "/p/" + fid + "/film?lens=todo");
      const unread = async () => (/(\d+) lines? (?:hasn’t|haven’t) been read\./.exec(await page.locator("#claims-read").innerText()) || [])[1];
      const before = await unread();
      if (!before) return "To do doesn't say how many lines are unread";
      await page.getByRole("button", { name: "Read them for claims" }).click();
      if ((await until(async () => /claimsread=/.test(page.url()))) !== true) return "the press went nowhere";
      const said = await page.locator('#claims-read [role="status"]').innerText().catch(() => "");
      if (!/no line was read/.test(said)) return "it came back saying " + JSON.stringify(said.slice(0, 80));
      if ((await unread()) !== before) return "the count of unread lines moved from " + before;
      const still = await page.getByRole("button", { name: "Read them for claims" }).count();
      /* The film goes back to not checking its facts, as the presses after this one found it. */
      await page.request.post(BASE + "/p/" + fid + "/film/wide/facts", { form: { on: "0" }, maxRedirects: 0 });
      return still === 1 || "the press is gone";
    });
    await press("a line is read on the read-through, and taken back", async () => {
      await go(BASE + "/p/" + fid + "/film?lens=script");
      const link = page.locator("[data-read-through]");
      if (!(await link.count())) return "the Script tab doesn't offer the read-through";
      await link.click();
      if ((await until(async () => (await page.locator("#read").count()) === 1)) !== true) return "the read-through didn't open";
      const left = () => page.locator("[data-read-line]:not([data-read-done] [data-read-line])").count();
      const before = await left();
      if (!before) return "the read-through lists no line";
      await page.locator("[data-read-line] button").first().click();
      if ((await until(async () => (await left()) === before - 1 && (await page.locator("[data-read-done] [data-read-line]").count()) === 1)) !== true) return "the line is still to read after Read";
      if (!/^1 of /.test(await page.locator("[data-read-count]").innerText())) return "the count didn't move";
      await page.locator("[data-read-done] summary").click();
      await page.locator("[data-read-done] button").first().click();
      return (await until(async () => (await left()) === before && (await page.locator("[data-read-done]").count()) === 0)) === true || "Not read left it read";
    });
    await press("a film held until its named lines are read can't be rendered, and can once they are", async () => {
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, held", script: "Dave Marsh drove the van.\n\nThe van was late.\n\nThen Marsh said it was fine." }, maxRedirects: 0 });
      const hid = String(made.headers()["location"] || "").split("/")[2];
      if (!hid) return "the film to hold wasn't made: " + made.status() + " " + (await made.text()).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 200);
      await go(BASE + "/p/" + hid + "/film/export");
      if (!(await page.locator('form[action$="/film/render"]').count())) return "a film with no such rule has no Render button";
      await go(BASE + "/p/" + hid + "/film?lens=rules");
      const sw = page.locator('form[action$="/film/wide/read"] button[role=switch]');
      if (!(await sw.count())) return "Rules has no switch for it";
      await sw.click();
      if ((await until(async () => (await page.locator('form[action$="/film/wide/read"] button[aria-checked=true]').count()) === 1)) !== true) return "the switch didn't go on";
      await go(BASE + "/p/" + hid + "/film/export");
      if ((await page.locator('form[action$="/film/render"]').count()) || (await page.locator("[data-held]").count()) !== 2) return "the export page still offers Render, or doesn't say why not";
      const zip = await page.request.get(BASE + "/p/" + hid + "/film/export/presses-held.zip");
      if (zip.status() !== 409) return "the package was handed over anyway (" + zip.status() + ")";
      await page.locator('a[href*="read=1"]').first().click();
      if ((await until(async () => (await page.locator("#read").count()) === 1 && (await page.locator("[data-held]").count()) === 1)) !== true) return "the read-through doesn't say the film is held";
      for (let k = 0; k < 2; k++) {
        const left = await page.locator("[data-read-why]").count();
        await page.locator("[data-read-line]:has([data-read-why]) button").first().click();
        if ((await until(async () => (await page.locator("[data-read-why]").count()) === left - 1)) !== true) return "a named line is still to read after Read";
      }
      if (await page.locator("[data-held]").count()) return "it is still held with every named line read";
      await go(BASE + "/p/" + hid + "/film/export");
      return ((await page.locator('form[action$="/film/render"]').count()) === 1 && (await page.locator("[data-held]").count()) === 0) || "Render didn't come back";
    });
    await press("a direction to tell the film another way is planned, and Go tells a scene that way", async () => {
      /* A film long enough for the canvas's pacing to pick a scene: a way is taken only after two scenes told plainly. */
      const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, paced", script: ["One.", "Two.", "Three."].map((n) => "# " + n + "\n\nThe kettle was in a box marked books.").join("\n\n") }, maxRedirects: 0 });
      const lid = String(made.headers()["location"] || "").split("/")[2];
      if (!lid) return "no film was made";
      await go(BASE + "/p/" + lid + "/film");
      const scenes = await page.locator("details[data-scene]").count();
      if (scenes < 3) return "the script laid out " + scenes + " scenes, and three are needed";
      await page.locator(".film-say textarea, .film-say input[type=text]").first().fill("make the whole film less static");
      await page.locator(".film-say button[type=submit]").first().click();
      const planned = await until(async () => /Tell \d+ scenes? differently/.test(await page.locator("body").innerText()) || "the plan has no such step");
      if (planned !== true) return planned;
      await page.locator('form[action$="/yes"] button').last().click();
      await until(async () => (await page.locator('form[action$="/yes"]').count()) === 0);
      const told = async () => {
        for (const sid of await page.locator("details[data-scene]").evaluateAll((els) => els.map((e) => e.getAttribute("data-scene")))) {
          await go(BASE + "/p/" + lid + "/film/scenes?scene=" + encodeURIComponent(sid));
          if (await page.locator('[data-way="kinetic"][data-on]').count()) return true;
        }
        return "no scene is told that way after Go";
      };
      await go(BASE + "/p/" + lid + "/film");
      return told();
    });
    /* The conversation, streamed (src/talk-stream.ts). Here there is no model to talk to, so the press is that a remark nothing
       catches goes to the streamed path, and when nothing comes back it says why and puts back what was typed, rather than hanging. */
    await press("a remark nothing catches goes to the streamed conversation, and when it can't answer it says so and gives back what was typed", async () => {
      await go(BASE + "/p/" + fid + "/film");
      const said = "honestly I am not sure about the opening";
      const lines = () => page.evaluate(() => document.querySelector("#talk .film-talk-scroll").firstElementChild.children.length);
      const before = await lines();
      const posted = page.waitForRequest((r) => r.url().endsWith("/film/chat") && r.method() === "POST", { timeout: 10000 }).catch(() => null);
      await page.locator(".film-say textarea").first().fill(said);
      await page.locator(".film-say button[type=submit]").first().click();
      if (!(await posted)) return "the box didn't post to /film/chat";
      const settled = await until(async () => {
        /* With a model to talk to, what was said and a reply are both in the conversation, and the reply is the last line. */
        const replied = (await lines()) >= before + 2 && (await page.evaluate((t) => { const l = document.querySelector("#talk .film-talk-scroll").firstElementChild.lastElementChild; return Boolean(l && l.textContent.trim() && !l.textContent.includes(t) && !l.classList.contains("film-dots")); }, said));
        const alert = await page.locator('#talk [role="alert"]').count();
        return (alert && (await page.locator(".film-say textarea").first().inputValue()) === said) || replied || false;
      }, 30000);
      return settled === true || "nothing came back, and nothing said so";
    });
    /* On camera (src/ui/pages/film-record.ts): you are shown before anything is recorded; a take read to camera is kept as
       video over the line's picture, and Just you makes that take the whole picture without recording it again. The camera
       here is the browser's own stand-in, a moving picture with a beep a second, which is short for a voice: a hum is laid
       over its microphone. Reading, hearing back and keeping are pressed in scripts/check-record.cjs. */
    await press("On camera shows you, a take read to it is kept as video over the line's picture, and Just you makes it the whole picture", async () => {
      await page.addInitScript(() => {
        const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async (want) => {
          const s = await real(want);
          if (!want.video) return s;
          const ac = new AudioContext(), out = ac.createMediaStreamDestination(), o = ac.createOscillator(), g = ac.createGain();
          g.gain.value = 0; o.frequency.value = 200; o.connect(g).connect(out); o.start();
          window.__hum = (on) => { g.gain.value = on ? 0.3 : 0; };
          return new MediaStream([...s.getVideoTracks(), ...out.stream.getAudioTracks()]);
        };
      });
      await go(BASE + "/p/" + fid + "/film?record=");
      await page.locator("#rec-room .rr-top [data-way=one]").click();
      await page.locator("#rec-room [data-mode=cam]").click();
      const seen = await until(() => page.evaluate(() => { const v = document.querySelector(".rr-you video"); return Boolean(v && !v.closest("[hidden]") && v.videoWidth > 0); }));
      if (seen !== true) return "On camera was pressed and no picture of the camera is on the page";
      await page.locator("#rec-room .rr-go").click();
      const counted = await until(() => page.evaluate(() => /^[123]$/.test(document.querySelector(".rr-go").textContent.trim())), 3000);
      if (counted !== true) return "no count-in on the button";
      const rolling = await until(async () => (await page.locator("#rec-room[data-rolling]").count()) === 1, 6000);
      if (rolling !== true) return "the count ended and it isn't recording";
      await page.waitForTimeout(300); await page.evaluate(() => window.__hum(true)); await page.waitForTimeout(1400); await page.evaluate(() => window.__hum(false)); await page.waitForTimeout(300);
      await page.locator("#rec-room .rr-go").click();
      const keepIt = page.locator("#rec-room .rr-main");
      if ((await until(async () => (await keepIt.count()) === 1, 8000)) !== true) return "stopped, it offers nothing to keep: " + (await page.locator(".rr-says").textContent());
      await keepIt.click();
      const shotsNow = async () => JSON.parse(/<script[^>]*id="film-play"[^>]*>([\s\S]*?)<\/script>/.exec(await (await page.request.get(BASE + "/p/" + fid + "/film")).text())[1]).shots;
      const inCorner = (shots) => shots.filter((sh) => sh.inset && sh.inset.layout === "corner" && sh.sound.take && sh.inset.src === sh.sound.take);
      if ((await until(async () => inCorner(await shotsNow()).length === 1, 10000)) !== true) return "the film has no take in the corner of a shot";
      const filmed = inCorner(await shotsNow())[0], file = await page.request.get(BASE + filmed.inset.src), type = file.headers()["content-type"] || "";
      if (!/^video\//.test(type)) return "the take is kept as " + type + ", not video";
      if ((await file.body()).length < 2000) return "the take kept is too small to hold a picture";
      /* Back on that line, the way it sits is changed on the take that is there. */
      await go(BASE + "/p/" + fid + "/film?record=" + encodeURIComponent(filmed.section + ":" + (filmed.shot - 1)));
      await page.locator("#rec-room [data-sits=full]").click();
      const full = await until(async () => (await shotsNow()).some((sh) => sh.look === "clip" && sh.clip && sh.clip.src === filmed.inset.src && !sh.inset), 8000);
      await page.evaluate(() => { try { for (const k of ["mode", "sits", "way", "mic"]) localStorage.removeItem("aldershot.record." + k); } catch (e) {} });
      return full === true || "after Just you, the film doesn't play the take as the whole picture";
    });
    /* Talk, at the playhead (src/ui/pages/film-talk.ts). The microphone here is the browser's stand-in and no speech
       model runs locally, so what /api/dictate hears is answered by the press; what is pressed is everything around it:
       Talk records, a second press stops, the words go in the box and are said in the conversation. */
    await press("Talk records, a second press sends what was heard to the film's conversation", async () => {
      await go(BASE + "/p/" + fid + "/film");
      const heard = "Talk check: hold the first shot a beat longer";
      let asked = 0;
      await page.route("**/api/dictate", (r) => { asked++; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ text: heard }) }); });
      try {
        const mic = page.locator(".film-mic");
        if (!(await mic.count())) return "the conversation has no Talk";
        if (!/^On (“.+”|the shot at \d+:\d\d)$/.test(((await page.locator(".film-mic-at").textContent()) || "").trim())) return "Talk doesn't say which shot it is about";
        await mic.click();
        const on = await until(async () => ((await page.locator(".film-mic-label").textContent()) || "").trim() === "Listening" || "still waiting", 5000);
        if (on !== true) return "Talk didn't start listening";
        await page.waitForTimeout(1500);
        await mic.click();
        const said = await until(async () => (await page.locator("#talk", { hasText: heard }).count()) > 0 || "nothing said", 15000);
        if (asked !== 1) return "what was recorded was sent to be heard " + asked + " times";
        return said === true || "the words heard never reached the conversation";
      } finally {
        await page.unroute("**/api/dictate");
      }
    });
    await press("a doubt is written on the Argument tab, and set aside", async () => {
      await page.request.post(BASE + "/p/" + fid + "/film/wide/facts", { form: { on: "1" }, maxRedirects: 0 });
      await go(BASE + "/p/" + fid + "/film?lens=argument");
      if (!(await page.locator("#doubts").count())) return "the Argument tab has no place for a doubt";
      await page.locator("[data-doubt-new] summary").click();
      await page.fill("#doubt-text-new", "The boxes were never labelled at all");
      await page.selectOption("#doubt-stands-new", "open");
      await page.locator("[data-doubt-new] button[type=submit]").click();
      if ((await until(async () => (await page.locator("[data-doubt]").count()) === 1)) !== true) return "no doubt is listed after it was added";
      /* Listed is not loaded: pressed while the page was still coming in, this was lost once (CI, 31 Dec). */
      await page.waitForLoadState("networkidle").catch(() => {});
      const row = page.locator("[data-doubt]").last();
      await row.locator("summary").click();
      await row.locator("button[name=aside]").click();
      return (await until(async () => (await page.locator("[data-doubt]").count()) === 0 && (await page.locator("[data-doubt-aside]").count()) === 1)) === true || "it is still listed, or isn't among the ones set aside";
    });
  }

  /* HOW A FILM IS TOLD (decision 61): hidden until a script is in the box, and what is chosen there is what the film's Rules say. */
  await press("Words on screen, chosen in the room's box, makes a film with nothing to record and nobody on camera", async () => {
    await go(BASE + "/make");
    const row = page.locator("#toldRow");
    if (await row.isVisible()) return "the choice shows before anything is typed";
    await page.locator("#composer #brief").fill("# The grass\n\nThe grass held the soil on the plains for longer than anyone had farmed them. Then came the plow.\n\n# The dust\n\nThen the rain stopped, and the wind took the soil. They called the storms black blizzards, and families packed up and left.");
    if ((await until(async () => await row.isVisible())) !== true) return "a script is in the box and the choice never shows";
    await row.locator('input[value="words"]').check();
    if (process.env.TOLD_SHOT) await page.screenshot({ path: process.env.TOLD_SHOT + "-box.png" });
    await page.locator('#composer button[type="submit"]').click();
    const went = await until(async () => /\/p\/[^/]+\/film$/.test(new URL(page.url()).pathname) || "it stayed on " + page.url().replace(BASE, ""), 15000);
    if (went !== true) return went;
    const film = page.url().split("?")[0];
    if (process.env.TOLD_SHOT) await page.screenshot({ path: process.env.TOLD_SHOT + "-film.png" });
    const shots = JSON.parse(await page.locator("#film-play").textContent()).shots.filter((x) => x.look !== "credits");
    if (!shots.some((x) => x.sound.mode === "words" && (x.kinetic || (x.bare && x.drawing.words.text)))) return "no line is drawn on the picture";
    if (shots.some((x) => x.sound.mode === "vo" || x.look === "you")) return "a shot still waits for a voice or for you on camera";
    await go(film + "?lens=rules");
    for (const rule of ["voice", "camera"]) if ((await page.locator('form[action$="/film/wide/' + rule + '"] button').getAttribute("aria-checked")) !== "false") return "the " + rule + " rule isn't off";
    if (process.env.TOLD_SHOT) await page.screenshot({ path: process.env.TOLD_SHOT + "-rules.png" });
    /* And back on: the same lines are said again. */
    await page.locator('form[action$="/film/wide/voice"] button').click();
    if ((await until(async () => (await page.locator('form[action$="/film/wide/voice"] button').getAttribute("aria-checked")) === "true")) !== true) return "the voice rule didn't switch on";
    const back = JSON.parse(await page.locator("#film-play").textContent()).shots;
    return back.some((x) => x.sound.mode === "vo") && !back.some((x) => x.sound.mode === "words") || "with the voice back on, the lines aren't said";
  });

  /* ONE BOX, THREE DOORS (src/door.ts). In the room: a script pasted in says it becomes a film, and Run it makes the film, with no "Which video?". */
  await press("a script pasted in the room's box says it becomes a film, and Run it makes the film", async () => {
    await go(BASE + "/make");
    const box = page.locator("#composer #brief");
    if (!(await box.count())) return "the room has no box";
    await box.fill("# The launch\n\nOn the fourth of October a ball of aluminium went up from Baikonur. It beeped.\n\n# The reply\n\nEngineers in America were told to catch up, and the papers said so, every morning, for a year.");
    const says = await until(async () => /becomes a video/.test(await page.locator("#doorSays").innerText({ timeout: 2000 }).catch(() => "")) || "the line under the box doesn't say it becomes a video");
    if (says !== true) return says;
    await page.locator('#composer button[type="submit"]').click();
    const went = await until(async () => /\/p\/[^/]+\/film$/.test(new URL(page.url()).pathname) || "it stayed on " + page.url().replace(BASE, ""), 15000);
    if (went !== true) return went;
    return (await page.locator("text=The launch").count()) > 0 || "the film has no scene from the script";
  });

  /* AN ESSAY FROM ONE SENTENCE (src/film-crew-send.ts): Lay it out with "Then direct it and fill it" ticked sends the director at once.
     Here there is no model, so the press is that the film opens with the director at work, or saying why it stopped. */
  await press("Lay it out with “then direct it and fill it” opens the film with the director sent", async () => {
    await go(BASE + "/film/new");
    await page.fill("#film-title", "Directed at once");
    await page.fill("#film-script", "# One\n\nThe kettle was in the last box.\n\n# Two\n\nWe left at six.");
    await page.locator('input[name="make"]').check();
    await page.locator('form[action="/film/new"] button[type="submit"]').click();
    const went = await until(async () => /\/p\/[^/]+\/film$/.test(new URL(page.url()).pathname) || "it stayed on " + page.url().replace(BASE, ""), 15000);
    if (went !== true) return went;
    const text = await page.locator("body").innerText();
    return /The video is being directed\.|Directing stopped before it finished|Directing the video\./.test(text) || "the film doesn't say the director was sent";
  });

  /* REAL VOICES (src/film-voices.ts): the fixture's recording, on the sample film. Typing keeps the lines that say it, a new name is kept, and with no machine to cut a line the page says so and the shot is as it was. */
  await press("a recording's lines are found by a word, its speaker can be named, and a line that couldn't be cut changes nothing", async () => {
    const at = (await SURFACES.expand({ base: BASE, fetchJson: async (u) => (await fetch(u)).json() })).urls.find((u) => /film\/voices\?.*v=fixture-voice-(?!wait)/.test(u));
    if (!at) return "the fixture has no recording";
    await go(BASE + at);
    const seen = page.locator(".voice-line:visible"), all = await seen.count();
    await page.fill("#voice-find", "lamp");
    const left = await until(async () => (await seen.count()) === 1 || (await seen.count()) + " of " + all + " lines are left for “lamp”");
    if (left !== true || all < 2) return left === true ? "the recording has one line" : left;
    const name = "Somebody " + Date.now();
    await page.locator('form[action$="/voices/name"] input[name="who"]').fill(name);
    await page.locator('form[action$="/voices/name"] button').click();
    const kept = await until(async () => (await page.locator('form[action$="/voices/name"] input[name="who"]').inputValue()) === name || "the name wasn't kept");
    if (kept !== true) return kept;
    const was = await page.locator("text=“").first().innerText();
    await page.locator(".voice-use button[type=submit]").first().click();
    const said = await until(async () => /nothing on the shot changed/i.test(await page.locator("body").innerText()) || "it doesn't say the line wasn't cut", 20000);
    if (said !== true) return said;
    return (await page.locator("text=“").first().innerText()) === was || "the shot's line changed";
  });

  /* THE LIBRARIES (src/libraries.ts): a library's switch in Settings is kept, and a shot's search then says it asks the ones left. Put back on after. */
  await press("a library switched off in Settings is kept, a shot's search no longer names it, and on again it is back", async () => {
    const sw = () => page.locator('.library[data-library="archive"] button[role="switch"]');
    const state = async () => (await page.locator('.library[data-library="archive"]').getAttribute("data-on"));
    await go(BASE + "/settings#libraries");
    if (!(await sw().count())) return "Settings has no switch for the Internet Archive";
    if ((await state()) !== "1") { await sw().click(); await until(async () => (await state()) === "1"); }
    await sw().click();
    const off = await until(async () => (await state()) === "0" || "it didn't switch off");
    if (off !== true) return off;
    const shot = (await SURFACES.expand({ base: BASE, fetchJson: async (u) => (await fetch(u)).json() })).urls.find((u) => /film\/shot\?at=s13%3A0/.test(u));
    let said = "no shot to look at";
    /* The libraries are one of the ways a picture is brought to a shot: behind a press on a shot that has one, and one way among several on a shot that has none (decision 71). */
    if (shot) {
      await go(BASE + shot);
      const other = page.locator("details[data-other]:not([open]) > summary");
      if (await other.count()) await other.click();
      const way = page.locator('a[data-bring="lib"]');
      if (await way.count()) await way.click();
      said = await page.locator("#stock").innerText().catch(() => "");
    }
    await go(BASE + "/settings#libraries");
    await sw().click();
    const on = await until(async () => (await state()) === "1" || "it didn't switch back on");
    if (on !== true) return on;
    return (/It asks /.test(said) && !/Internet Archive/.test(said.split("Which libraries")[0])) || "the shot's search still names it: " + said.slice(0, 120);
  });

  /* THE HOME DOWNLOADER, on the shots it is for (src/home-arriving.ts, src/home-now.ts, decision 104). No program runs here: its list is
     written as it would be, and what is pressed is the page's own. */
  await press("a shot says its clip didn't come, Try it again puts it back in line where it stands, and the bar says what the computer is doing", async () => {
    const { DatabaseSync } = require("node:sqlite"), dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
    const inDb = (fn) => { for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) { const d = new DatabaseSync(require("node:path").join(dir, f)); d.exec("PRAGMA busy_timeout = 5000"); try { if (d.prepare("SELECT 1 FROM sqlite_master WHERE name = 'home_fetchers'").get()) return fn(d); } finally { d.close(); } } };
    const cue = (id) => "[clip: The box | https://www.youtube.com/watch?v=" + id + " | 0:10-0:18 | A channel]";
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, downloading", script: "The kettle was in a box.\n" + cue("presses0001") + "\n\nIt took eleven days.\n" + cue("presses0002") }, maxRedirects: 0 });
    const id = String(made.headers()["location"] || "").split("/")[2];
    if (!id) return "no film was made";
    const was = inDb((d) => { const u = d.prepare("SELECT user_id FROM v2_projects WHERE id = ?").get(id).user_id, own = d.prepare("SELECT is_owner FROM v2_users WHERE id = ?").get(u).is_owner, had = d.prepare("SELECT seen_at FROM home_fetchers WHERE user_id = ?").get(u); d.prepare("UPDATE v2_users SET is_owner = 1 WHERE id = ?").run(u); d.prepare("INSERT INTO home_fetchers (user_id, token_hash, tail, made_at, seen_at) VALUES (?, 'presses', 'abcd', 1, ?) ON CONFLICT(user_id) DO UPDATE SET seen_at = excluded.seen_at").run(u, Date.now()); return { u, own, had }; });
    try {
      await go(BASE + "/p/" + id + "/film");
      inDb((d) => d.prepare("UPDATE home_fetch_jobs SET status = 'failed', error = 'Video unavailable' WHERE project_id = ? AND url LIKE '%presses0001'").run(id));
      await go(BASE + "/p/" + id + "/film");
      const card = page.locator(".sb-card").first();
      if (!/didn’t come[\s\S]*The video isn’t there any more/.test(await card.innerText())) return "the shot doesn't say its clip didn't come";
      const bar = await until(async () => /^Downloading \d+ clip/.test(await page.locator("#bar-computer-says").innerText().catch(() => "")) || "the bar doesn't say the computer is downloading", 8000);
      if (bar !== true) return bar;
      await page.evaluate(() => { window.__same = true; });
      await card.locator("form[data-again] button").click();
      const back = await until(async () => /in line/.test(await page.locator(".sb-card").first().innerText()) || "it isn't back in line", 8000);
      if (back !== true) return back;
      if (!(await page.evaluate(() => window.__same))) return "the page was loaded again";
      if (await page.locator("#now .now-state").first().innerText().catch(() => "") === "playing") return "the press played the film";
      await page.locator("#bar-computer summary").click();
      return /Next[\s\S]*in line/.test(await page.locator("#bar-computer-list").innerText()) || "opened, the list doesn't say what is next";
    } finally {
      inDb((d) => { d.prepare("DELETE FROM home_fetch_jobs WHERE project_id = ?").run(id); d.prepare("UPDATE v2_users SET is_owner = ? WHERE id = ?").run(was.own, was.u); if (was.had) d.prepare("UPDATE home_fetchers SET seen_at = ? WHERE user_id = ?").run(was.had.seen_at, was.u); else d.prepare("DELETE FROM home_fetchers WHERE user_id = ?").run(was.u); });
    }
  });

  /* CHANGED SOMEWHERE ELSE (src/film-moved.ts, src/ui/pages/film-live.ts, decision 105): by a connected chat, as another request stands in for here. */
  await press("a film changed somewhere else is brought up to date on the page that is open, which says so; and what is saved from a page opened before it lands on its own line and puts no words back", async () => {
    const A = "The grass held the soil.", B = "Then the wind came and took it.", made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, changed", script: A + "\n\n" + B }, maxRedirects: 0 });
    const id = String(made.headers()["location"] || "").split("/")[2], film = BASE + "/p/" + id + "/film";
    if (!id) return "no film was made";
    const change = (script) => page.request.post(film + "/script", { form: { script, asis: "1", do: "use" }, maxRedirects: 0 });
    await go(film);
    const at = await page.locator(".sb-card").nth(1).getAttribute("data-card");
    await page.evaluate(() => { window.__same = true; });
    /* The page has asked once before it can know what is new. */
    await page.waitForResponse((r) => /\/film\/pulse$/.test(r.url()), { timeout: 15000 });
    await change("The banks knew first.\n\n" + A + "\n\nThen the wind came, and it took all of it.");
    const told = await until(async () => /This video was just changed\. \d shots? (is|are) different/.test(await page.locator("#film-told").innerText().catch(() => "")) || "the open page never said so", 15000);
    if (told !== true) return told;
    if (!(await page.evaluate(() => window.__same))) return "the page was loaded again";
    if ((await page.locator(".sb-card").count()) !== 3) return "the page still shows the film it had";
    /* A form filled before the change: only its length was touched. */
    const saved = await page.request.post(film + "/shot", { form: { at, line: B, line_was: B, what: "x", what_was: "x", kind: "sketch", kind_was: "sketch", secs: "9", secs_was: "3" }, maxRedirects: 0 });
    if (!/saved=1/.test(saved.headers()["location"] || "")) return "the save went nowhere: " + saved.headers()["location"];
    await go(film);
    const last = (await page.locator(".sb-card").nth(2).textContent()) || "";
    return (/it took all of it/.test(last) && /0:09/.test(last)) || "the line it was for says: " + last.replace(/\s+/g, " ").slice(0, 120);
  });

  /* PICTURES ON CUE (decision 198). */
  await press("pictures chosen in the cut's box with a sentence that says when come up on that word, words nobody says are refused, and they can be taken off", async () => {
    const png = { name: "one.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };
    /* A cut of one recording: one made from several has no one line of words to come up on. */
    const pid = "fix-project-kitchen-lines";
    await go(BASE + "/p/" + pid + "/cut");
    const { cuts } = await (await page.request.get(BASE + "/api/projects/" + pid + "/edl")).json(), said = cuts.flatMap((c) => c.words || []).map((w) => w.w.trim().replace(/[^A-Za-z]/g, "")).find((w) => w.length > 6);
    if (!said) return "the fixture's cut has no words";
    await page.setInputFiles(".cue-files", [png, { ...png, name: "two.png" }]);
    if (!/2 pictures chosen/.test(await page.locator(".cue-picked").innerText())) return "it doesn't say they were chosen";
    await page.locator(".pass-form [name=instruction]").fill("flash these when I talk about zanzibar");
    await page.locator(".pass-form button[type=submit]").click();
    const no = await until(async () => /Nobody says “zanzibar”/.test(await page.locator(".cue-picked").innerText()) || "it says " + (await page.locator(".cue-picked").innerText()), 8000);
    if (no !== true) return no;
    await page.locator(".pass-form [name=instruction]").fill("flash these when I say " + said);
    await Promise.all([page.waitForNavigation(), page.locator(".pass-form button[type=submit]").click()]);
    const row = page.locator(".cue-row").last();
    if (!(await row.innerText()).includes("2 pictures when you say “" + said + "”")) return "the row says " + (await row.innerText());
    const over = async () => (await (await page.request.get(BASE + "/api/projects/" + pid + "/edl")).json()).cuts.flatMap((c) => c.stills || []);
    const on = await over();
    if (on.length < 2 || (await page.request.get(BASE + "/media/" + on[0].key)).status() !== 200) return "the cut has " + JSON.stringify(on);
    await row.locator(".cue-off").click();
    return (await until(async () => !(await over()).length || "taken off, they are still over it", 8000));
  });

  /* FOOTAGE AS A LIBRARY (decision 197). */
  await press("Footage is narrowed by a press and by typing, a group fills itself, and what is ticked goes in a film and in a group", async () => {
    const stamp = Date.now().toString(36), word = "Zebra" + stamp, V = "https://www.youtube.com/watch?v=", script = "# One\n\nHe said it.\n[clip: " + word + " walks | " + V + "zzzzzzzzzz1 | 0:10-0:14 | A " + stamp + " | free]\n\nHe said it again.\n[clip: Another thing | " + V + "zzzzzzzzzz2 | 0:10-0:14 | B " + stamp + " | free]";
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Library " + stamp, script, told: "asis", asis: "1" }, maxRedirects: 0 }), id = String(made.headers()["location"] || "").split("/")[2];
    if (!id) return "no film was made";
    await go(BASE + "/p/" + id + "/film");
    const other = await page.request.post(BASE + "/film/new", { form: { title: "Second " + stamp, script: "Only a line." }, maxRedirects: 0 }), two = String(other.headers()["location"] || "").split("/")[2];
    await page.request.post(BASE + "/footage/link", { form: { links: "https://example.invalid/" + word }, maxRedirects: 0 });
    await go(BASE + "/footage");
    const shown = () => page.locator("#footage-grid .lib-c").count(), whole = await shown();
    if (whole < 1) return "there is nothing on Footage";
    await page.locator("#lib-q").fill(word);
    const typed = await shown();
    if (!typed || typed >= whole) return "typing left " + typed + " of " + whole;
    if (!new URL(page.url()).searchParams.get("q")) return "what was typed isn't in the address";
    await page.locator(".lib-new > summary").click();
    await page.locator(".lib-new input[name=name]").fill("Group " + stamp);
    await page.locator(".lib-new input[name=words]").fill(word);
    await Promise.all([page.waitForNavigation(), page.locator(".lib-new button[value=make]").click()]);
    if ((await shown()) !== typed) return "the group has " + (await shown()) + " and typing its name found " + typed;
    await page.locator("#footage-grid .lib-pick").first().check({ force: true });
    await page.selectOption("#lib-to", "f:" + two);
    const put = await until(async () => /^1 saved in Second/.test(await page.locator("#lib-pn").innerText()) || "it says " + (await page.locator("#lib-pn").innerText()), 8000);
    if (put !== true) return put;
    await page.waitForTimeout(2000);
    await page.locator("#footage-grid .lib-pick").first().check({ force: true });
    await page.locator("#lib-out").click();
    const out = await until(async () => (await shown()) === typed - 1 || "taken out, it is still in the group", 8000);
    if (out !== true) return out;
    await page.locator("[data-every]").click();
    if ((await shown()) !== whole) return "Everything shows " + (await shown()) + " of " + whole;
    await go(BASE + "/footage");
    await page.locator('.lib-o[data-f="g"]', { hasText: "Group " + stamp }).click();
    return (await shown()) === typed - 1 || "it came back into the group";
  });

  /* The owner, 30 Dec: "the editor literally refreshes every couple of seconds". The page was drawn with one stamp and told of another for as long as clips were coming. */
  await press("a film with work under way stays on the page: it is brought up to date where it stands, and never loads itself again", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, stays put", script: "The grass held the soil.\n\nThen the wind came and took it." }, maxRedirects: 0 });
    const id = String(made.headers()["location"] || "").split("/")[2], film = BASE + "/p/" + id + "/film";
    if (!id) return "no film was made";
    await go(film);
    const drawn = await page.locator("#film-live").getAttribute("data-stamp"), asked = (await (await page.request.get(film + "/stamp")).json()).stamp;
    if (drawn !== asked) return "the page is drawn with " + drawn + " and told of " + asked;
    let loads = 0, asks = 0;
    const count = () => { loads += 1; };
    page.on("domcontentloaded", count);
    await page.route("**/film/stamp", (r) => { asks += 1; return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ waiting: true, stamp: "another", way: "" }) }); });
    await page.evaluate(() => { document.getElementById("film-live").setAttribute("data-waiting", "1"); document.dispatchEvent(new Event("film-ask-now")); });
    const went = await until(async () => asks >= 1 || "it never asked", 25000);
    await page.waitForTimeout(8000);
    page.off("domcontentloaded", count);
    await page.unroute("**/film/stamp");
    if (went !== true) return went;
    return loads === 0 || "it loaded itself " + loads + " times";
  });

  /* SAID (src/film-edit.ts, decision 143): typed under the film, by rule, so nothing is asked of a model. */
  await press("an edit typed under the film is done to the shot the player is on, played back, and undone by saying so", async () => {
    const V = "https://www.youtube.com/watch?v=", script = ["He told everybody he had never been late.\n[clip: The desk | " + V + "aaaaaaaaaaa | 0:10-0:14 | A | free]", "\"I have never once been late for anything.\"\n[clip: Him | " + V + "bbbbbbbbbbb | 0:20-0:25 | A | free | own sound]", "He was late that same morning."].join("\n\n");
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, said", script }, maxRedirects: 0 }), id = String(made.headers()["location"] || "").split("/")[2];
    if (!id) return "no film was made";
    await go(BASE + "/p/" + id + "/film");
    const part = (n) => page.evaluate((i) => JSON.parse(document.getElementById("film-parts").textContent).shots.map((s) => s.t)[i] || "", n), box = page.locator("#talk form.film-say textarea");
    const say = async (t, between) => { await box.fill(t); if (between) await between(); await box.press("Enter"); };
    try {
      await page.evaluate(() => { localStorage.setItem("film-watch-auto", "true"); });
      await page.locator('.sb-line[data-play-from]').nth(1).click();
      const on = await until(async () => /^On “I have never once/.test((await page.locator(".film-mic-at").textContent()) || "") || "the box says it is " + (await page.locator(".film-mic-at").textContent()), 8000);
      if (on !== true) return on;
      /* The film plays on while it is typed, and it is still the shot it was said about. */
      let about = "";
      await say("go closer on “never”", async () => { await page.locator('.sb-line[data-play-from]').nth(2).click(); await page.waitForTimeout(700); about = (await page.locator(".film-mic-at").textContent()) || ""; });
      if (!/^On “I have never once/.test(about)) return "while typing, the shot it is about became: " + about;
      const open = await until(async () => (await page.locator("#film-watch[open] .fw-end.on").count()) === 1 || "it was never played back: " + (await page.locator("#talk").innerText()).slice(-200), 20000);
      if (open !== true) return open;
      if (!/\[closer: "never"\]/.test(await part(1))) return "the shot is: " + (await part(1));
      if (!/Jumps in on “never”/.test(await page.locator(".fw-steps").innerText())) return "it says: " + (await page.locator(".fw-steps").innerText());
      await page.locator(".fw-keep").click();
      /* Where an editor went over the film (decision 145), the reason is beside what it was for. The editor is a model's, so its reason is put on the page here as the page would have it. */
      await page.route("**/p/" + id + "/film", async (r) => { const got = await r.fetch(), t = await got.text(); return r.fulfill({ response: got, body: t.replace('"mark":', '"because":{"s1:1":"It is the word he is wrong about."},"mark":') }); });
      await say("undo that");
      const beside = await until(async () => /It is the word he is wrong about\./.test((await page.locator("#film-watch[open] .fw-step .fw-more").first().textContent().catch(() => "")) || "") || "the reason isn't beside the change", 15000);
      await page.unroute("**/p/" + id + "/film");
      if (beside !== true) return beside;
      const back = await until(async () => !/closer/.test(await part(1)) || "undo didn't", 15000);
      if (back !== true) return back;
      await page.waitForTimeout(400);
      if (await page.locator("#film-watch[open]").count()) await page.keyboard.press("Escape");
      await page.locator('.sb-line[data-play-from]').nth(1).click();
      await until(async () => /^On “I have never once/.test((await page.locator(".film-mic-at").textContent()) || "") || "no", 8000);
      /* Its clips still coming, so the page is asking how things stand, and an answer that takes longer than that: the page is the same page after, and plays what changed. It loaded itself again halfway, and both were lost. */
      await page.evaluate(() => { if (document.querySelector(".now-state").textContent === "playing") document.querySelector(".now-play").click(); });
      /* Still coming and nothing new until the edit has been sent, and moved from then on: a page nobody is doing anything on is right to load itself again, and on a slow machine it was told so before a word was typed. */
      let sent = false;
      const as = await page.evaluate(() => { const l = document.getElementById("film-live"); return { stamp: l.getAttribute("data-stamp"), way: l.getAttribute("data-way") || "" }; });
      await page.route("**/film/stamp", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ waiting: true, ...as, ...(sent ? { stamp: "moved-" + Date.now() } : {}) }) }));
      await page.route("**/film/chat", async (r) => { sent = true; const got = await r.fetch(); await new Promise((d) => setTimeout(d, 7000)); return r.fulfill({ response: got }); });
      await page.evaluate(() => { globalThis.samePage = true; document.getElementById("film-live").setAttribute("data-waiting", "1"); document.dispatchEvent(new Event("film-ask-now")); });
      await say("go closer on “once”");
      const kept = await until(async () => (await page.evaluate(() => globalThis.samePage === true).catch(() => false)) ? (await page.locator("#film-watch[open]").count()) === 1 || "what changed wasn't played" : "the page loaded itself again under the answer", 16000);
      if (kept === true) { await page.waitForTimeout(7000); if (!(await page.evaluate(() => globalThis.samePage === true))) return "the page loaded itself again under the panel"; }
      await page.unroute("**/film/stamp"); await page.unroute("**/film/chat");
      if (kept !== true) return kept;
      await page.locator(".fw-keep").click();
      /* The page is brought up to date once the change is kept: what is typed next waits for that, as a person reading it would. */
      await until(async () => (await page.locator("#film-watch[open]").count()) === 0 || "the panel stayed open", 8000);
      await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {});
      await page.locator('.sb-line[data-play-from]').nth(1).click();
      await page.waitForTimeout(500);
      await say("make it stutter");
      const why = await until(async () => /needs a clip nobody is heard in/.test(await page.locator("#talk").innerText()) || "it doesn't say why it can't", 15000);
      return why;
    } finally { await page.evaluate(() => localStorage.setItem("film-watch-auto", "false")); }
  });

  /* THE EDGES (src/ui/pages/film-edges.ts, decision 147), by the mouse and by the keys. A card has no file to wait for. */
  await press("the end of a card is pulled in on the timeline, the film is that much shorter, and Undo and the keys work on it", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, edges", script: "[title: The morning | 9 seconds]\n\nHe walked in at nine and nobody said a word.\n\n[title: The evening | 4 seconds]" }, maxRedirects: 0 }), id = String(made.headers()["location"] || "").split("/")[2];
    if (!id) return "no film was made";
    const card = () => page.evaluate(() => JSON.parse(document.getElementById("film-parts").textContent).shots[0].t), long = () => page.evaluate(() => Number(document.querySelector(".tl-in").getAttribute("data-seek-total"))), says = () => page.locator("#tl-says").textContent();
    await go(BASE + "/p/" + id + "/film?lens=timeline");
    try {
      await page.evaluate(() => { globalThis.samePage = true; });
      const was = await long(), end = page.locator('.tl-pull button[data-edge="end"]');
      await end.scrollIntoViewIfNeeded();
      const b = await end.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, perS = await page.evaluate(() => document.querySelector(".tl-in").getBoundingClientRect().width / Number(document.querySelector(".tl-in").getAttribute("data-seek-total")));
      await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - perS * 3, y, { steps: 5 }); await page.mouse.move(x - perS * 5, y, { steps: 5 });
      if ((await page.locator(".tl-tip").textContent()) !== "4 seconds") return "while it is pulled it says: " + (await page.locator(".tl-tip").textContent());
      await page.mouse.up();
      const cut = await until(async () => /\| 4 seconds\]/.test(await card()) || "the card is: " + (await card()), 15000);
      if (cut !== true) return cut;
      if (Math.abs(was - (await long()) - 5) > 0.2) return "the strip was " + was + " seconds and is " + (await long());
      if (!(await page.evaluate(() => globalThis.samePage === true))) return "the page loaded itself again";
      if (!/on for 4 seconds/.test(await says())) return "it says: " + (await says());
      if (await page.locator("#film-watch[open]").count()) return "it was played back over the timeline as if somebody else had done it";
      await page.locator("#tl-undo").click();
      const back = await until(async () => /\| 9 seconds\]/.test(await card()) || "put back, the card is: " + (await card()), 15000);
      if (back !== true) return back;
      await until(async () => (await end.count()) === 1 && (await end.isVisible()) || "no", 5000);
      await end.focus(); await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight");
      const keyed = await until(async () => /\| 11 seconds\]/.test(await card()) || "by the keys, the card is: " + (await card()), 15000);
      if (keyed !== true) return keyed;
      await until(async () => /on for 11/.test(await says()) || "no", 5000);
      await page.keyboard.press("Control+z");
      return await until(async () => /\| 9 seconds\]/.test(await card()) || "Ctrl and Z left it: " + (await card()), 15000);
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete"); }
  });

  /* CUT LIKE ANOTHER (src/film-rhythm.ts, decision 146). Measuring is the render machine's, so the video held against it is the fixture's, already measured. */
  await press("a film is cut like a video that was measured, played back with what changed, and all of it goes back", async () => {
    const at = (await SURFACES.expand({ base: BASE, fetchJson: async (u) => (await fetch(u)).json() })).urls.find((u) => /film\/rhythm\?id=fixture-rhythm-ready/.test(u));
    if (!at) return "there is no measured video in this account; run scripts/seed-fixture.cjs";
    const film = BASE + /\/p\/[^/]+\/film/.exec(at)[0], room = async () => { await go(film + "?lens=rules"); return page.locator('#room button[aria-pressed="true"]').textContent(); };
    const secs = () => page.evaluate(() => JSON.parse(document.getElementById("film-parts").textContent).shots.map((s) => s.t.replace(/[\u201c\u201d]/g, '"')).join("\n"));
    await go(film); const was = await secs();
    if ((await room()) !== "Usual") return "the film isn't at its usual to begin with";
    await go(BASE + at.replace(BASE, ""));
    const would = await page.locator("main li, li[data-content]").allTextContents();
    if (!would.some((t) => /Less room after each line/.test(t))) return "it says it would change: " + would.join(" | ");
    await page.locator('button:text-is("Cut mine like it")').click();
    try {
      const open = await until(async () => (await page.locator("#film-watch[open]").count()) === 1 || "the film opened without playing what changed", 20000);
      if (open !== true) return open;
      if ((await secs()) === was) return "the film is the film it was";
      await page.locator(".fw-back").click({ timeout: 90000 });
      const back = await until(async () => (await secs().catch(() => "")) === was || "it didn't all go back: " + (await secs().catch(() => "")).split("\n").filter((x) => !was.includes(x)).slice(0, 3).join(" / "), 20000);
      if (back !== true) return back;
      const r = await room();
      return r === "Usual" || "the shots went back and the room after a line is still " + r;
    } finally { await page.request.post(film + "/room", { form: { room: "usual" }, maxRedirects: 0 }); }
  });

  /* WATCHED (src/film-watch.ts, src/ui/pages/film-watch.ts, decision 141): another request stands in for the chat, as above. */
  await press("what was done to a film plays over it a step at a time; one is undone and the rest stays; and all of it goes back", async () => {
    const A = "The grass held the soil for a thousand years.", B = "Then the wind came and took it.", C = "Nobody had seen a sky like it.", D = "They called it the dust bowl.";
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, watched", script: [A, B, C, D].join("\n\n") }, maxRedirects: 0 }), id = String(made.headers()["location"] || "").split("/")[2], film = BASE + "/p/" + id + "/film";
    if (!id) return "no film was made";
    const lines = () => page.evaluate(() => JSON.parse(document.getElementById("film-parts").textContent).shots.map((s) => s.t.split("\n")[0]).join(" / "));
    const steps = () => page.locator(".fw-say > span:first-child").allTextContents(), done = () => page.waitForFunction(() => !document.getElementById("film-watch").hasAttribute("data-busy"), null, { timeout: 15000 });
    await go(film);
    try {
      await page.evaluate(() => { localStorage.setItem("film-watch-auto", "true"); window.__same = true; });
      await page.waitForResponse((r) => /\/film\/pulse$/.test(r.url()), { timeout: 15000 });
      const was = await lines();
      await page.request.post(film + "/script", { form: { script: [A, C, "Then the wind came and it took all of it.", "And the banks knew before anybody else did."].join("\n\n"), asis: "1", do: "use" }, maxRedirects: 0 });
      const open = await until(async () => (await page.locator("#film-watch[open] .fw-end.on").count()) === 1 || "it never opened and played to the end", 40000);
      if (open !== true) return open;
      const all = (await steps()).join(" | "), changed = await lines();
      if (!/Moves /.test(all) || !/Says it another way/.test(all) || !/A new shot/.test(all) || !/Takes out “They called/.test(all)) return "it says: " + all;
      const press1 = page.locator('.fw-undo[aria-label^="Undo: Says it another way"]');
      await press1.click(); await done();
      const one = await lines();
      if (!one.includes(B) || !one.includes("And the banks knew")) return "with one undone the film is: " + one;
      await page.locator('.fw-undo[aria-label^="Put back: Says it another way"]').click(); await done();
      if ((await lines()) !== changed) return "put back, it isn't as it was changed: " + (await lines());
      await page.locator(".fw-back").click(); await done();
      if ((await lines()) !== was) return "all of it put back, the film is: " + (await lines());
      if (!/as it was/.test(await page.locator(".fw-what").innerText())) return "it doesn't say the film is as it was";
      await page.locator(".fw-keep").click();
      if (await page.locator("#film-watch[open]").count()) return "it didn't close";
      /* A person's own edit on a shot brings the film up to date the same way, and isn't played back to them. */
      await page.request.post(film + "/script", { form: { script: [A, B, C].join("\n\n"), asis: "1", do: "use" }, maxRedirects: 0 });
      await page.evaluate(() => document.dispatchEvent(new CustomEvent("film-changed", { detail: { failed: () => {} } })));
      const mine = await until(async () => !(await lines()).includes(D) || "the film was never brought up to date", 8000);
      if (mine !== true) return mine;
      await page.waitForTimeout(600);
      if (await page.locator("#film-watch[open]").count()) return "it opened for the person's own edit";
      return (await page.evaluate(() => window.__same)) || "the page was loaded again";
    } finally { await page.evaluate(() => localStorage.setItem("film-watch-auto", "false")); }
  });

  /* MATERIAL (src/material.ts): a project started with a name, collected into, and written a part at a time, with the page never loaded again. */
  await press("a project starts with a name, takes a quote and a clip as what they are, changes one and puts it away and back, and its first part of a script makes it a film", async () => {
    await go(BASE + "/collect");
    await page.fill("#collect-title", "Collected by a press");
    await page.locator('form[action="/collect"] button').click();
    await page.waitForSelector("#material");
    await page.evaluate(() => { window.__same = true; });
    const add = async (text) => { await page.fill('.mat-box [name="add"]', text); await page.locator('.mat-box [name="add"]').press("Enter"); return until(async () => (await page.inputValue('.mat-box [name="add"]')) === "" || "the box still holds it", 15000); };
    for (const t of ["“The line runs in the dark.” — A Person, 1962", "https://www.youtube.com/watch?v=dQw4w9WgXcQ 2:14 to 2:31 nobody in it"]) { const r = await add(t); if (r !== true) return r; }
    if (!/Graphic ready/.test(await page.locator('.mat-card[data-kind="quote"]').innerText())) return "the quote wasn't drawn";
    if ((await page.locator('.mat-card[data-kind="clip"] .mat-len').innerText()) !== "0:17") return "the clip lost the part it was given";
    await page.setInputFiles(".mat-file input", { name: "A still.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") });
    const photo = await until(async () => (await page.locator('.mat-card[data-kind="photo"] img').count()) === 1 || "the photo didn't arrive", 10000);
    if (photo !== true) return photo;
    await page.locator('.mat-card[data-kind="quote"]').click();
    await page.fill(".mat-piece #mat-part_of", "Robots");
    await page.locator('.mat-piece button:text-is("Save")').click();
    const named = await until(async () => /^Robots/.test(await page.locator(".mat-main h2").first().innerText().catch(() => "")) || "the name it goes with didn't take");
    if (named !== true) return named;
    await page.locator('.mat-piece button:text-is("Put away")').click();
    const away = await until(async () => ((await page.locator('.mat-card[data-kind="quote"]').count()) === 0 && (await page.locator(".mat-away").count()) === 1) || "it wasn't put away");
    if (away !== true) return away;
    await page.locator(".mat-away summary").click();
    await page.locator('.mat-away button:text-is("Put back")').click();
    const back = await until(async () => (await page.locator('.mat-card[data-kind="quote"]').count()) === 1 || "it didn't come back");
    if (back !== true) return back;
    await page.locator(".mat-add-part summary").click();
    await page.fill('.mat-script [name="script"]', "# The dark factory\nThe line runs in the dark. Nobody is in the building.");
    await page.locator(".mat-script form button").click();
    const wrote = await until(async () => /1 part/.test(await page.locator(".mat-script").innerText()) || "the part didn't go in");
    if (wrote !== true) return wrote;
    /* Its line says "line", "runs" and "dark", as the quote does: it is offered there, and one press makes it the line's picture. */
    if ((await page.locator('.mat-meets[data-need="empty"] form.mat-offer').count()) !== 1) return "the quote wasn't offered on the line it fits";
    await page.locator('.mat-meets form.mat-offer button').click();
    const used = await until(async () => ((await page.locator('.mat-meets[data-need="done"]').count()) === 1 && /In the video/.test(await page.locator('.mat-card[data-kind="quote"]').innerText())) || "the quote didn't go on its line");
    if (used !== true) return used;
    if (!(await page.evaluate(() => window.__same === true))) return "the page was loaded again";
    const line = await page.locator(".mat-meets .mat-line").first().getAttribute("href");
    await go(BASE + line);
    if (!(await page.locator('[data-row="picture"]').innerText().catch(() => "")).includes("A Person")) return "the shot's own page doesn't show the quote as its picture";
    await page.goBack();
    await page.waitForSelector(".mat-meets");
    await page.locator('.mat-script a:text-is("Back to the video")').click();
    await page.waitForURL(/\/film$/);
    await page.locator('.film-lenses a:text-is("Material")').click();
    await page.waitForSelector("#material");
    return (await page.locator(".mat-card").count()) === 3 || "the film lost its material";
  });

  /* SCOUT ON A QUESTION (src/material-scout.ts): the fixture's, already back. Nothing here sends him: that costs money. */
  await press("what Scout found for a saved question is kept as a clip of the moment, once, and he isn't sent without a key", async () => {
    await go(BASE + "/p/fix-collection/material?piece=fixture-question-fix-collection");
    const found = page.locator(".mat-scout .mat-found");
    if ((await found.count()) !== 2) return "his two finds aren't there";
    if (await found.first().locator('button:text-is("Keep it")').count()) await found.first().locator('button:text-is("Keep it")').click();
    const kept = await until(async () => /In your material/.test(await found.first().innerText()) || "it wasn't kept");
    if (kept !== true) return kept;
    if ((await page.locator('.mat-card[data-kind="clip"]:has-text("Inside a dark plant") .mat-len').innerText().catch(() => "")) !== "0:07") return "the clip isn't of the moment he found";
    const r = await page.request.post(BASE + "/p/fix-collection/material", { form: { do: "scout", piece: "fixture-note-fix-collection" }, maxRedirects: 0 });
    return r.status() === 422 || "a note sent Scout";
  });

  /* INTEGRATIONS (src/service-keys.ts): Pixabay's box checks a key before anything is sent, and says why on the page it came from. */
  /* THE FLOW OF A FILM OF CLIPS (decision 100). The clip somebody talks in is listened to once by the page, and its sound
     stops at the gap after a word; the title comes up out of it over the next line's picture, which is the same player
     carrying on under the line; and the music made for the section is playing while the title is up. */
  await press("a clip is listened to for its gaps and stops on a finished word, and a title dissolves up over the next line's picture, with music", async () => {
    const { talk, still } = require("./flow-fixture.json");
    const script = '# Opening\n\n"Tips are what I use."\n[clip: Asking | https://www.youtube.com/watch?v=pressflow01 | 0:00-0:05 | A | public domain | own sound]\n\n[title: THE DAY OFF | 4 seconds]\n\nIt is who he is now.\n[clip: A card | https://www.youtube.com/watch?v=pressflow02 | 0:03-0:07 | B | public domain]\n\nAnd then a line with no picture.';
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, flow", script, claim: "", told: "asis", asis: "1" }, maxRedirects: 0 });
    const id = String(made.headers()["location"] || "").split("/")[2];
    if (!id) return "no film was made";
    await go(BASE + "/p/" + id + "/film");
    const film = () => page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent));
    const sec = (await film()).shots[0].section;
    for (const [i, body, ms] of [[0, talk, 9000], [2, still, 12000]]) {
      const up = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + sec + ":" + i, { headers: { "content-type": "video/mp4", "x-duration-ms": String(ms) }, data: Buffer.from(body, "base64") });
      if (up.status() !== 200) return "a clip wasn't taken: " + up.status();
    }
    await go(BASE + "/p/" + id + "/film");
    const heard = await until(async () => { const s = (await film()).shots[0]; return (s.heard && Math.abs(s.heard.to - 4.75) < 0.12) || "his sound should go in the gap after the word at 4.7, and it is " + JSON.stringify(s.heard) + ", sound " + (s.clip && s.clip.sound); }, 20000);
    if (heard !== true) return heard;
    await go(BASE + "/p/" + id + "/film");
    if (await page.locator("#film-listen").count()) return "a clip already listened to is listened to again";
    const shots = (await film()).shots, [his, title, line] = shots;
    if (!(title.mix && title.clip && line.clip && title.clip.src === line.clip.src && Math.abs(title.clip.fromS + title.dur - line.clip.fromS) < 0.01)) return "the title and its line don't share a picture: " + JSON.stringify([title.mix, title.clip, line.clip]);
    if ((await until(() => page.evaluate(() => document.getElementById("now").getAttribute("data-score") === "ready"), 60000)) !== true) return "the section's music was never made";
    /* Watched frame by frame: how loud he is, what is on screen, and whether anything of the clip before is still over the title. */
    await page.evaluate(() => {
      window.__flow = [];
      const look = () => {
        const v = document.querySelector("#now .now-clip"), s = document.querySelector("#now .now-spare"), at = document.querySelector("#now .now-pos").textContent;
        window.__flow.push({ shot: Number((/shot (\d+)/.exec(at) || [])[1]), vol: v.volume, muted: v.muted, src: v.getAttribute("src"), t: v.currentTime, ready: v.readyState, over: s && !s.hidden ? Number(s.style.opacity || 1) : 0 });
        if (window.__flow.length < 4000) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.locator("#now .now-play").click();
    if ((await until(() => page.evaluate(() => window.__flow.some((x) => x.shot === 3 && x.t > 0.5)), 25000)) !== true) return "it never got to the line after the title";
    await page.waitForTimeout(600);
    await page.locator("#now .now-play").click();
    const f = await page.evaluate(() => window.__flow), one = f.filter((x) => x.shot === 1 && !x.muted), two = f.filter((x) => x.shot === 2), three = f.filter((x) => x.shot === 3);
    if (!one.some((x) => x.vol === 1)) return "he is never heard";
    if (!one.some((x) => x.vol === 0)) return "his sound never goes before his shot is over";
    if (!two.some((x) => x.over > 0.15 && x.over < 0.85)) return "the title doesn't dissolve out of the clip before it: " + JSON.stringify(two.slice(0, 6));
    if (two.slice(-5).some((x) => x.over > 0)) return "the clip before is still over the title at its end";
    if (two.some((x) => x.ready < 2)) return "the title came up with nothing behind it";
    if (three[0].src !== two[two.length - 1].src || Math.abs(three[0].t - two[two.length - 1].t) > 0.3) return "the picture jumped as the line started: " + JSON.stringify([two[two.length - 1], three[0]]);
    return true;
  });

  await press("Settings opens with one row open, a row opens when it is pressed, and a link to a part opens the rows it is in", async () => {
    await go(BASE + "/settings");
    const open = () => page.locator(".set-room[open]").evaluateAll((x) => x.map((e) => e.id).join(","));
    if ((await open()) !== "set-balance") return "it opened with " + (await open());
    if (await page.locator("#claude-key").isVisible()) return "a key box is showing before anything is opened";
    await page.locator("#set-storage > summary").click();
    if (!(await page.getByText("Your own storage", { exact: true }).isVisible())) return "Storage was pressed and shows nothing";
    await go(BASE + "/");
    await go(BASE + "/settings#claude-key");
    return (await page.locator("#claude-key").isVisible()) || "the link to the Claude key shows a closed row";
  });

  await press("Pixabay's key box in Settings says what is wrong with a key that isn't one, and saves nothing", async () => {
    await go(BASE + "/settings#integrations");
    const box = page.locator('#sk-pixabay input[name="key"]');
    if (!(await box.count())) return "there's no Pixabay box in Settings";
    await box.fill("not-a-pixabay-key");
    await page.locator('#sk-pixabay button[type="submit"]').click();
    const said = await until(async () => /doesn.t look like a Pixabay key/.test(await page.locator("#sk-pixabay").innerText().catch(() => "")) || "nothing was said", 10000);
    if (said !== true) return said;
    return (await page.locator('#sk-pixabay[data-on="0"]').count()) === 1 || "it says a key is on";
  });

  /* THE FIRST MOVES (decisions 204 to 206): from the shot's page to the store and into the player. */
  await press("a shot's colour comes in on a word, its line is left to land, and each comes off again", async () => {
    const made = await fetch(BASE + "/film/new", { method: "POST", redirect: "manual", body: new URLSearchParams({ title: "Colour", script: "# One\n\nFly over it today, and it is green.\n\nThat was the end of it.", told: "asis", asis: "1" }) });
    const id = (made.headers.get("location") || "").split("/")[2], shot = BASE + "/p/" + id + "/film/shot?at=s1%3A0";
    if (!id) return "no film was made";
    await go(shot);
    const open = () => page.evaluate(() => { const d = document.querySelector("details[data-over]"); if (d) d.open = true; });
    await open();
    const does = (v) => page.locator('#over form:has(input[name="do"][value="' + v + '"])');
    await does("arrives").locator('input[name="on"]').fill("purple");
    await does("arrives").locator("button").click();
    if (!(await page.locator("#over").innerText()).includes("aren\u2019t in what is said")) return "a word that isn't in the line was taken";
    await does("arrives").locator('input[name="on"]').fill("green");
    await does("arrives").locator("button").click();
    if (!(await does("tone-off").count())) return "the colour was asked for and isn't on the shot";
    await does("land").locator("button").click();
    if (!(await does("land-off").count())) return "let it land was pressed and isn't on";
    await go(BASE + "/p/" + id + "/film");
    const grey = await until(() => page.evaluate(() => document.querySelector("#now .now-pic").style.filter.includes("saturate(0)")), 5000);
    if (grey !== true) return "the player opens on it in colour";
    await go(shot);
    await open();
    await does("tone-off").locator("button").click();
    await does("land-off").locator("button").click();
    await open();
    return ((await does("arrives").count()) === 1 && (await does("land").count()) === 1) || "one of them didn't come off";
  });

  /* THE PLAYER FIRST (decision 207, src/ui/film-room.ts). */
  await press("the film's page has its player big with the list beside it, a shot opens where the list was, the strip goes to its moment, and the small one is kept", async () => {
    await page.setViewportSize({ width: 1500, height: 950 });
    await page.context().clearCookies({ name: "film_room" });
    try {
      const made = await fetch(BASE + "/film/new", { method: "POST", redirect: "manual", body: new URLSearchParams({ title: "Big", script: "# One\n\nThe grass held the soil for a very long time.\n\nThen the wind came and took all of it.\n\nNobody had asked what would happen.", told: "asis", asis: "1" }) });
      const id = (made.headers.get("location") || "").split("/")[2], film = BASE + "/p/" + id + "/film";
      if (!id) return "no film was made";
      await go(film);
      const box = (s) => page.locator(s).first().boundingBox(), size = async () => (await box(".now-frame")).width;
      const big = await size(), list = await box(".film-main");
      if (!(big > 800)) return "the player is " + big + " wide";
      if (!(list.x > (await box(".now-frame")).x + big)) return "the list isn't beside the player";
      if (!((await box("#film-strip")).y + 66 < 950)) return "the strip is under the bottom of the window";
      if (!(await page.locator("#talk form.film-say textarea").isVisible())) return "there's nowhere to talk to the film";
      /* Gone down the page in a short window, nothing lies over the strip. */
      await page.setViewportSize({ width: 1500, height: 640 });
      const over = await page.evaluate(async () => { for (const y of [60, 160, 9999]) { scrollTo(0, y); await new Promise((r) => requestAnimationFrame(r)); if (document.querySelector(".film-talk").getBoundingClientRect().top < document.querySelector(".film-now").getBoundingClientRect().bottom - 1) return y; } scrollTo(0, 0); return null; });
      await page.setViewportSize({ width: 1500, height: 950 });
      if (over !== null) return "scrolled to " + over + ", the conversation lies over the player";
      /* Every way of seeing it is still there, and keeps the player where it was. */
      for (const lens of ["script", "todo", "rules"]) {
        await go(film + "?lens=" + lens);
        if (Math.abs((await size()) - big) > 1) return lens + " changed the player's size";
        if (!(await page.locator(".film-main").innerText()).length) return lens + " is empty";
      }
      await go(film + "?lens=timeline");
      const lane = await box(".film-tracks"), pic = await box(".now-frame");
      if (!(lane.width > 1200 && lane.y > pic.y + pic.height)) return "the timeline isn't the width of the page under the player";
      if (!(await page.locator(".tl-pull button, .tl-zoom button").count())) return "the timeline has nothing to pull or zoom";
      await go(film);
      const strip = await box("#film-strip .tl-in");
      await page.mouse.click(strip.x + strip.width * 0.95, strip.y + 20);
      const there = await until(async () => (await page.locator(".fs-marks .is-now").getAttribute("data-now-for")) === "s1:2", 4000);
      if (there !== true) return "a press near the strip's end didn't go to the last shot";
      await page.locator('.sb a[href*="/film/shot?at=s1%3A1"]').first().click();
      const open = await until(async () => (await page.locator(".film-room.shot-big > .shot-drawer").count()) === 1 && !(await page.locator(".film-main").isVisible()), 6000);
      if (open !== true) return "the shot didn't open where the list was";
      if (Math.abs((await size()) - big) > 90) return "opening a shot moved the player";
      if (!(await page.locator("#talk form.film-say textarea").isVisible())) return "opening a shot took the conversation away";
      await page.locator("[data-shot-close]").click();
      if (!(await page.locator(".film-main").isVisible())) return "closing the shot didn't bring the list back";
      await page.locator(".film-size").click();
      const small = await size();
      if (!(small < 420)) return "Smaller player left it " + small + " wide";
      await go(film);
      if (!((await size()) < 420)) return "the small player wasn't kept";
      await page.locator(".film-size").click();
      return (await size()) > 800 || "Bigger player didn't make it big";
    } finally {
      await page.setViewportSize({ width: 1280, height: 1000 });
      await page.context().clearCookies({ name: "film_room" });
    }
  });

  await press("a letter comes in, is read, answered once, found by a word in it, and deleted for good", async () => {
    const word = "marmalade" + Date.now().toString(36), raw = "Authentication-Results: mx.cloudflare.net; dmarc=pass\r\nFrom: Sam Reed <sam@example.com>\r\nTo: support@aldershot.io\r\nSubject: Press " + word + "\r\nMessage-ID: <" + word + "@example.com>\r\n\r\nHow do I export " + word + "?\r\n";
    const came = await fetch(BASE + "/cdn-cgi/handler/email?from=" + word + "@example.com&to=support@aldershot.io", { method: "POST", body: raw });
    if (!came.ok) return "the letter wasn't taken: " + came.status;
    await go(BASE + "/mail?q=" + word);
    const row = page.locator(".ml-row");
    if ((await row.count()) !== 1) return "searching found " + (await row.count());
    await row.click();
    if ((await until(async () => (await page.locator(".ml-letter").count()) === 1, 5000)) !== true) return "the letter didn't open";
    const box = page.locator(".ml-reply textarea");
    await box.fill("half a reply");
    await page.reload();
    if ((await box.inputValue()) !== "half a reply") return "what was typed was lost when the page was loaded again";
    await box.fill("Press Export. " + word);
    await page.evaluate(() => { const f = document.querySelector("form[data-send]"), b = f.querySelector("button"); b.click(); b.click(); });
    if ((await until(async () => (await page.locator(".ml-letter[data-out]").count()) === 1 && page.url().includes("said=sent"), 8000)) !== true) return "the reply isn't there once: " + (await page.locator(".ml-letter[data-out]").count());
    if (await box.inputValue()) return "the box still has the reply that went";
    await page.locator(".ml-side-acts a").click();
    if ((await page.locator(".ml-letter").count()) !== 2) return "it was deleted before anybody said yes";
    await page.locator('form[action$="/delete"] button').click();
    await until(async () => page.url().includes("said=deleted"), 5000);
    await go(BASE + "/mail?q=" + word);
    return (await page.locator(".ml-row").count()) === 0 || "it is still there";
  });

  await press("the film's own page: a block opens and says what it is, the film goes there, its words record, what to fix is a sentence with a press, and Record on the bar or on its card opens on the first line", async () => {
    await page.context().clearCookies({ name: "film_page_checks" });
    await page.setViewportSize({ width: 1500, height: 900 });
    try {
      const made = await fetch(BASE + "/film/new", { method: "POST", redirect: "manual", body: new URLSearchParams({ title: "Blocks", script: "# One\n\nThe grass held the soil for a very long time.\n\nThen somebody plowed it.\n\n# Two\n\nThe wind took it away, and nobody could stop it.", asis: "1" }) });
      const id = (made.headers.get("location") || "").split("/")[2], film = BASE + "/p/" + id + "/film";
      if (!id) return "no film was made";
      await go(film);
      if ((await page.locator(".fb").count()) !== 3 || (await page.locator(".fb.is-open").count()) !== 1) return "it isn't three blocks with one open";
      const second = page.locator(".fb").nth(1), top = await page.evaluate(() => scrollY);
      await second.locator("[data-open-block]").click();
      if (!(await second.locator(".fb-more").isVisible()) || (await page.locator(".fb.is-open").count()) !== 1) return "pressing its words didn't open it alone";
      if ((await until(async () => (await page.locator(".fb.now").getAttribute("data-shot")) === (await second.getAttribute("data-shot")), 4000)) !== true) return "the film didn't go to the block";
      if ((await page.locator(".now-play").first().getAttribute("aria-label")).startsWith("Pause")) return "it started playing by itself";
      await page.locator(".fb").nth(2).locator(".fb-play").click();
      if ((await until(async () => /[1-9]/.test((await page.locator(".now-clock").textContent()).split("/")[0]), 5000)) !== true) return "pressing a picture didn't play it";
      if ((await page.evaluate(() => scrollY)) !== top) return "pressing a block moved the page";
      await go(film);
      await page.locator('.fb.is-open a[data-record]').first().click();
      if ((await until(async () => page.locator("#rec-room").isVisible(), 5000)) !== true) return "Record this line didn't open the recorder";
      await go(film + "?lens=fix");
      const fix = await page.locator(".film-main").innerText();
      if (!/3 lines aren’t recorded/.test(fix)) return "what to fix doesn't say its lines aren't recorded";
      await go(film + "?lens=whole");
      await page.locator(".fwh-block").nth(2).click();
      if ((await until(async () => (await page.locator(".fb.is-open").getAttribute("data-shot")) === "s2:0", 6000)) !== true) return "a block pressed in the whole film isn't the one that opens";
      for (const v of ["library", "rules", "timeline", "todo"]) { await go(film + "?lens=" + v); if (!(await page.locator(".fp-top").isVisible())) return v + " isn't on the page"; }
      await go(film);
      const rec = page.locator(".fp-record");
      if ((await rec.innerText()).trim() !== "Record 3 lines") return "the bar doesn't say how many lines there are to record: " + (await rec.innerText());
      await rec.click();
      if ((await until(async () => /held the soil/.test(await page.locator("#rec-room .rr-line").innerText()), 6000)) !== true) return "Record didn't open on the first line";
      if (!/somebody plowed it/.test(await page.locator("#rec-room .rr-next").innerText())) return "the line after it isn't shown";
      await go(BASE + "/");
      const card = page.locator(".proj-card", { hasText: "Blocks" }).first().locator(".proj-rec a");
      if (!(await card.count())) return "its card on Projects has no way to record";
      await card.click();
      return (await until(async () => page.locator("#rec-room").isVisible(), 6000)) === true || "Record on its card didn't open the recorder";
    } finally {
      await page.setViewportSize({ width: 1280, height: 1000 });
      await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]);
    }
  });

  /* A SCREEN, RECORDED AND MADE INTO A VIDEO (decision 217). The screen is a canvas with something typed on it, since a browser
     with nobody at it has no screen to choose. Reading it is put in by hand, as the machine would: there is no machine here. */
  await press("a screen is recorded, kept and made into a video that goes in to where it was typed on, and the whole screen is one press away", async () => {
    const { DatabaseSync } = require("node:sqlite"), dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
    const inDb = (id, fn) => { for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) { const d = new DatabaseSync(require("node:path").join(dir, f)); d.exec("PRAGMA busy_timeout = 5000"); try { if (d.prepare("SELECT 1 FROM sources WHERE id = ?").get(id)) return fn(d); } catch (e) { if (!/no such table/.test(String(e))) throw e; } finally { d.close(); } } return null; };
    await page.evaluate(() => 0);
    await go(BASE + "/footage");
    await page.locator(".lib-add summary").click();
    await page.locator(".lib-pop a[href='/footage/record']").click();
    await until(async () => (await page.locator(".rp-go").count()) === 1, 8000);
    await page.evaluate(() => { navigator.mediaDevices.getDisplayMedia = async () => { const k = document.createElement("canvas"); k.width = 1280; k.height = 720; const x = k.getContext("2d"); let n = 0; setInterval(() => { n++; x.fillStyle = "#eee"; x.fillRect(0, 0, 1280, 720); x.fillStyle = "#223"; x.font = "28px sans-serif"; x.fillText("something typed here".slice(0, n % 20), 80, 120); }, 100); return k.captureStream(15); }; });
    await page.locator(".rp-go").click();
    if ((await until(async () => page.locator(".rp-time").isVisible(), 8000)) !== true) return "it never started recording: " + (await page.locator(".rp-says").innerText());
    await new Promise((r) => setTimeout(r, 2500));
    await page.locator(".rp-go").click();
    if ((await until(async () => page.locator(".rp-keep").isVisible(), 8000)) !== true) return "it didn't stop: " + (await page.locator(".rp-says").innerText());
    await page.locator(".rp-kept input").fill("Presses, a screen");
    await page.locator(".rp-keep").click();
    if ((await until(async () => /\/sources\/[0-9A-Z]{26}$/.test(new URL(page.url()).pathname), 20000)) !== true) return "kept, it didn't go to Footage: " + (await page.locator(".rp-says").innerText());
    const id = page.url().split("/").pop(), row = inDb(id, (d) => d.prepare("SELECT title, recorded, r2_key FROM sources WHERE id = ?").get(id));
    if (row.recorded !== "screen" || row.title !== "Presses, a screen") return "it was kept as " + JSON.stringify(row);
    inDb(id, (d) => {
      d.prepare("UPDATE sources SET transcript_state = 'ready', duration_s = 20, proxy_r2_key = r2_key, screen = ? WHERE id = ?").run(JSON.stringify({ w: 1280, h: 720, stays: [[0.5, 9, 0.06, 0.12, 0.25, 0.2]] }), id);
      d.prepare("DELETE FROM segments WHERE source_id = ?").run(id);
      d.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, text, words) VALUES (?, ?, 0, 1000, 9000, 'This is where you type it in.', '[]')").run("press" + id.slice(5), id);
    });
    await go(BASE + "/sources/" + id);
    await page.locator("button", { hasText: "Make a video of it" }).click();
    if ((await until(async () => /^\/p\/[^/]+\/film$/.test(new URL(page.url()).pathname), 15000)) !== true) return "no video was made of it: " + page.url().replace(BASE, "");
    const film = page.url().split("?")[0];
    const views = () => page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.filter((s) => s.clip).map((s) => ({ at: s.section + ":" + (s.shot - 1), from: s.clip.fromS, z: s.clip.view && s.clip.view.hold ? Math.min(...s.clip.view.hold.z) : null })));
    await go(film);
    const on = await views();
    if (on.length < 2 || on[0].z !== 0.5) return "it doesn't go in where something was typed: " + JSON.stringify(on);
    /* Drawn, and not only said: once it is in, the clip on the page is twice its size. */
    const big = await page.evaluate(async () => { const pl = document.getElementById("now").player, s = pl.shots()[0]; pl.seek(s.startS + 1.8); await new Promise((r) => setTimeout(r, 900)); const v = [...document.querySelectorAll("#now video")].find((x) => /scale/.test(x.style.transform)); return v ? v.style.transform : "no clip is framed"; });
    if (!/scale\(2(\.0|,)/.test(big)) return "on the page it is drawn as " + big;
    await go(film.replace(/\/film$/, "/film/shot") + "?at=" + encodeURIComponent(on[0].at));
    await page.locator("details", { hasText: "Show the whole screen" }).evaluateAll((all) => all.forEach((d) => { d.open = true; }));
    await page.locator("button", { hasText: "Show the whole screen" }).click();
    await until(async () => (await page.locator("button", { hasText: "Go in where things happen" }).count()) === 1, 8000);
    await go(film);
    const off = await views();
    return off[0].z === null || "asked for the whole screen, it still goes in: " + JSON.stringify(off);
  });

  /* THE WAY BACK (decision 278): on every page of a video there is, and on the ones that aren't its own while it is being worked on. */
  await press("every page a video can send you to has one large button back to it, in the same place, still there when the page is scrolled", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, the way back", claim: "", script: "# One\n\nThe grass held the soil.\n\nThen came the plow.", told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    if (!id) return "the video wasn't made: " + made.status();
    const src = require("node:fs").readFileSync(require("node:path").resolve(__dirname, "../src/index.ts"), "utf8"), P = "/p/" + id;
    /* Read off the routes themselves, so a page made later is in it. */
    const paths = [...new Set([...src.matchAll(/app\.get\("\/p\/:id(\/[a-z/-]+)"/g)].map((m) => m[1]))].filter((x) => x !== "/film" && !/stamp$|pulse$|looks$|\/set$/.test(x)).map((x) => P + x).concat([P + "/film/shot?at=s1%3A0", P + "/film?lens=rules", P + "/film?lens=library", P + "/film?lens=timeline", P + "/film?lens=fix", "/footage", "/settings", "/manual", "/footage/record"]);
    const bad = [], seen = new Set();
    let at = null;
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.context().addCookies([{ name: "film_page_checks", value: "", url: BASE, expires: 1 }]);
    try {
      await go(BASE + P + "/film");
      if (await page.locator("[data-to-video]").count()) return "the video's own page has a button back to itself";
      for (const path of paths) {
        const res = await page.goto(BASE + path, { waitUntil: "domcontentloaded" }).catch(() => null);
        if (!res || res.status() !== 200 || !/html/.test(res.headers()["content-type"] || "")) continue;
        const u = new URL(page.url());
        if (u.pathname === P + "/film" && !u.search.includes("lens")) continue;
        if (await page.locator("[data-screen-label]").count() === 0) continue;
        seen.add(path);
        const b = page.locator("[data-to-video]"), n = await b.count();
        if (n !== 1) { bad.push(path + " has " + n); continue; }
        await page.evaluate(() => scrollTo(0, 99999));
        const box = await b.boundingBox();
        if (!/Presses, the way back/.test(await b.innerText())) bad.push(path + " says " + (await b.innerText()));
        if (!box || box.height < 36 || box.y < 0 || box.y > 120) bad.push(path + " has it at " + JSON.stringify(box));
        at = at || box.x;
        if (box && Math.abs(box.x - at) > 1) bad.push(path + " has it " + Math.round(box.x - at) + " across from the others");
      }
      if (bad.length) return bad.join("; ");
      if (seen.size < 15) return "only " + seen.size + " pages were looked at";
      /* What sticks under the bar sticks under the button too: nothing of a page is held behind it. */
      for (const path of ["/footage", P + "/film?lens=rules"]) {
        await go(BASE + path);
        const under = await page.evaluate(async () => { scrollTo(0, 400); await new Promise((r) => setTimeout(r, 200)); const bar = document.querySelector("[data-to-video]").closest("[style*=sticky]").getBoundingClientRect().bottom; return [...document.querySelectorAll("main *, [data-screen-label] *")].filter((e) => getComputedStyle(e).position === "sticky" && getComputedStyle(e).top !== "0px" && e.getClientRects().length).map((e) => [e.className, parseFloat(getComputedStyle(e).top), bar]).filter((x) => x[1] < x[2] - 1); });
        if (under.length) return path + " holds something behind the button: " + JSON.stringify(under);
      }
      await page.locator("[data-to-video]").click();
      if ((await until(async () => new URL(page.url()).pathname === P + "/film", 8000)) !== true) return "pressed, it went to " + page.url();
      await go(BASE + "/");
      await go(BASE + "/footage");
      return (await page.locator("[data-to-video]").count()) === 0 || "done with it, Footage still offers the way back";
    } finally {
      await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {});
      await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]);
    }
  });

  /* A LINE OF HIS, QUIETER (decision 275): pressed on its block, heard quieter, and put back from the message that says so. */
  await press("a recorded line is turned down from its block, and the press that says so puts it back", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, a loud line", claim: "", script: "# One\n\nThe grass held the soil.\n\nThen came the plow.", told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    if (!id) return "the video wasn't made: " + made.status();
    const { DatabaseSync } = require("node:sqlite"), dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
    for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) { const d = new DatabaseSync(require("node:path").join(dir, f)); d.exec("PRAGMA busy_timeout = 5000"); try { const plan = d.prepare("SELECT plan FROM film_plans WHERE project_id = ?").get(id); if (plan) d.prepare("INSERT INTO film_takes (id, project_id, section, block, r2_key, dur_ms, created_at, mime) VALUES (?, ?, ?, 0, ?, 3000, ?, 'audio/wav')").run("pressT" + id.slice(6), id, JSON.parse(plan.plan).sections[0].id, "none/loud.wav", Date.now() + 5); } catch (e) { if (!/no such table/.test(String(e))) throw e; } finally { d.close(); } }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.context().addCookies([{ name: "film_page_checks", value: "", url: BASE, expires: 1 }]);
    try {
      await go(BASE + "/p/" + id + "/film");
      const level = () => page.evaluate(() => JSON.parse(document.getElementById("film-play").textContent).shots.find((s) => s.sound.take).sound.level || 0), row = page.locator(".fb").first().locator(".fb-volume");
      const openIt = async () => { if (!(await row.isVisible().catch(() => false))) await page.locator(".fb").first().locator("[data-open-block]").first().click({ timeout: 8000 }); };
      if (!(await row.count())) return "the line's block has no volume";
      if (await page.locator(".fb").nth(1).locator(".fb-volume").count()) return "a line nobody has recorded has one";
      await openIt();
      await row.getByRole("button", { name: "Quieter" }).click({ timeout: 8000 });
      const down = await until(async () => /2 dB quieter/.test(await row.innerText()) || (await row.innerText()), 9000);
      if (down !== true) return "turned down, its block says: " + down;
      await go(BASE + "/p/" + id + "/film");
      if ((await level()) !== -2) return "turned down, it is heard at " + (await level());
      await openIt();
      await row.getByRole("button", { name: "Louder" }).click({ timeout: 8000 });
      const back = await until(async () => /Level with the rest/.test(await row.innerText()) || (await row.innerText()), 9000);
      return back === true || "turned back up, its block says: " + back;
    } finally {
      await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {});
      await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]);
    }
  });

  /* THE SCREEN AND THE PERSON AT ONCE (decision 273): two files from one press, and a shot of it with them in the corner, filling it, and not there. */
  await press("a screen is recorded with me in the corner, and a shot of it is made just me and then just my screen", async () => {
    const { DatabaseSync } = require("node:sqlite"), dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
    const inDb = (id, fn) => { for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) { const d = new DatabaseSync(require("node:path").join(dir, f)); d.exec("PRAGMA busy_timeout = 5000"); try { if (d.prepare("SELECT 1 FROM sources WHERE id = ?").get(id)) return fn(d); } catch (e) { if (!/no such table/.test(String(e))) throw e; } finally { d.close(); } } return null; };
    await go(BASE + "/footage/record");
    await page.evaluate(() => {
      const drawn = (w, h, paint) => { const k = document.createElement("canvas"); k.width = w; k.height = h; const x = k.getContext("2d"); let n = 0; setInterval(() => paint(x, n++), 66); return k.captureStream(15); };
      navigator.mediaDevices.getDisplayMedia = async () => drawn(1280, 720, (x, n) => { x.fillStyle = "#eee"; x.fillRect(0, 0, 1280, 720); x.fillStyle = "#223"; x.fillRect(80 + n % 90, 100, 200, 30); });
      const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => { const a = await real({ audio: c.audio || true }); if (c.video) for (const t of drawn(640, 480, (x, n) => { x.fillStyle = "#26a"; x.fillRect(0, 0, 640, 480); x.fillStyle = "#fff"; x.fillRect(n % 500, 200, 60, 60); }).getVideoTracks()) a.addTrack(t); return a; };
    });
    await page.locator("[data-what=both]").click();
    await page.locator(".rp-go").click();
    if ((await until(async () => page.locator(".rp-time").isVisible(), 8000)) !== true) return "it never started recording: " + (await page.locator(".rp-says").innerText());
    if (!(await page.locator(".rp-me").isVisible())) return "I'm not in the corner while it records";
    await new Promise((r) => setTimeout(r, 2500));
    await page.locator(".rp-go").click();
    if ((await until(async () => page.locator(".rp-keep").isVisible(), 8000)) !== true) return "it didn't stop: " + (await page.locator(".rp-says").innerText());
    if (!(await page.locator(".rp-me").isVisible())) return "I'm not in the corner when it is watched back";
    await page.locator(".rp-kept input").fill("Presses, me and my screen");
    await page.locator(".rp-keep").click();
    if ((await until(async () => /\/sources\/[0-9A-Z]{26}$/.test(new URL(page.url()).pathname), 20000)) !== true) return "kept, it didn't go to Footage: " + (await page.locator(".rp-says").innerText());
    const id = page.url().split("/").pop(), row = inDb(id, (d) => d.prepare("SELECT s.recorded, s.me_late AS late, m.recorded AS kind, m.transcript_state AS read_, m.bytes AS bytes, (SELECT group_concat(type) FROM jobs WHERE ref_id = m.id) AS jobs FROM sources s LEFT JOIN sources m ON m.id = s.me_id WHERE s.id = ?").get(id));
    if (row.recorded !== "screen" || row.kind !== "beside" || row.read_ !== "unread" || !(row.bytes > 2000) || row.jobs !== "proxy" || Math.abs(row.late) > 500) return "they were kept as " + JSON.stringify(row);
    inDb(id, (d) => {
      d.prepare("UPDATE sources SET transcript_state = 'ready', duration_s = 20, proxy_r2_key = r2_key WHERE id = ?").run(id);
      d.prepare("UPDATE sources SET proxy_r2_key = r2_key WHERE id = (SELECT me_id FROM sources WHERE id = ?)").run(id);
      d.prepare("DELETE FROM segments WHERE source_id = ?").run(id);
      d.prepare("INSERT INTO segments (id, source_id, idx, start_ms, end_ms, text, words) VALUES (?, ?, 0, 1000, 9000, 'This is where you type it in.', '[]')").run("presm" + id.slice(5), id);
    });
    await go(BASE + "/footage");
    const rows = await page.locator("[data-item-row]", { hasText: "Presses, me and my screen" }).evaluateAll((all) => all.map((x) => x.getAttribute("data-i"))), mine = inDb(id, (d) => d.prepare("SELECT me_id FROM sources WHERE id = ?").get(id)).me_id;
    if (!rows.includes("s:" + id) || rows.includes("s:" + mine)) return "Footage has " + JSON.stringify(rows);
    await go(BASE + "/sources/" + id);
    await page.locator("button", { hasText: "Make a video of it" }).click();
    if ((await until(async () => /^\/p\/[^/]+\/film$/.test(new URL(page.url()).pathname), 15000)) !== true) return "no video was made of it: " + page.url().replace(BASE, "");
    const film = page.url().split("?")[0], first = () => page.evaluate(() => { const s = JSON.parse(document.getElementById("film-play").textContent).shots.find((x) => x.clip); return { at: s.section + ":" + (s.shot - 1), inset: s.inset && s.inset.layout }; });
    await go(film);
    const was = await first();
    if (was.inset !== "corner") return "I'm not in the corner of it: " + JSON.stringify(was);
    const box = await page.evaluate(async () => { const pl = document.getElementById("now").player; pl.seek(pl.shots()[0].startS + 0.5); await new Promise((r) => setTimeout(r, 900)); const b = document.querySelector("#now .now-inset"), v = b.querySelector("video"), a = b.getBoundingClientRect(), w = document.getElementById("now").getBoundingClientRect(); return { hidden: b.hidden, wide: a.width / w.width, frame: v.readyState }; });
    if (box.hidden || box.frame < 2 || box.wide < 0.2 || box.wide > 0.35) return "on the page the corner is " + JSON.stringify(box);
    for (const [says, want] of [["Just me", "full"], ["Just my screen", null], ["Put me in the corner", "corner"]]) {
      await go(film.replace(/\/film$/, "/film/shot") + "?at=" + encodeURIComponent(was.at));
      const b = page.getByRole("button", { name: says, exact: true });
      await page.locator("details").evaluateAll((all) => all.forEach((d) => { d.open = true; }));
      await b.click();
      await until(async () => (await page.getByRole("button", { name: says, exact: true }).count()) === 0, 8000);
      await go(film);
      const now = (await first()).inset || null;
      if (now !== want) return "pressed " + says + ", it is " + now;
    }
    return true;
  });

  /* PICKED UP AND PUT DOWN (decision 218): a block by its handle and by the arrow keys, taken back, and a thing from the library onto the strip. */
  await press("a block is dragged to another part and back again, moved with the arrows, and a quote from the library is dropped on a shot of the strip", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, moving", claim: "", script: "# One\n\nThe grass held the soil.\n\nThen came the plow.\n\n# Two\n\nThe wind took it.\n\nPeople left.", told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    if (!id) return "the video wasn't made: " + made.status();
    await page.request.post(BASE + "/p/" + id + "/material", { form: { do: "add", add: "\u201cWe lived in the dark for three days.\u201d \u2014 Ada Kearns, 1935", part_of: "" }, maxRedirects: 0 });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.context().addCookies([{ name: "film_page_checks", value: "", url: BASE, expires: 1 }]);
    try {
      await go(BASE + "/p/" + id + "/film");
      const order = () => page.evaluate(() => [...document.querySelectorAll(".fb")].map((x) => x.querySelector(".fb-words").textContent.trim().split(" ").slice(-1)[0]).join(" "));
      const is = async (want, why) => { const got = await until(async () => (await order()) === want || (await order()), 9000); return got === true ? null : why + ": " + got; };
      if ((await order()) !== "soil. plow. it. left.") return "it starts as " + (await order());
      const first = page.locator(".fb").nth(0);
      await first.hover();
      const a = await first.locator("[data-grip]").boundingBox(), y = (await page.locator(".fb").nth(2).boundingBox()).y;
      await page.mouse.move(a.x + 9, a.y + 9); await page.mouse.down(); await page.mouse.move(a.x + 9, a.y + 40, { steps: 4 });
      const to = (await page.locator(".fb").nth(3).boundingBox()).y; await page.mouse.move(a.x + 9, Math.min(y, to) + 6, { steps: 8 });
      await until(async () => (await page.locator(".fb-drop").count()) === 1, 2000);
      await page.mouse.up();
      let bad = await is("plow. it. soil. left.", "dropped between the two in the second part, the order is");
      if (bad) return bad;
      await page.locator("#toasts [role=button]", { hasText: "Undo" }).last().click();
      if ((bad = await is("soil. plow. it. left.", "taken back, the order is"))) return bad;
      await page.locator(".fb").nth(1).locator("[data-grip]").focus(); await page.keyboard.press("ArrowDown");
      if ((bad = await is("soil. plow. it. left.", "moved over the edge of its part, the order is"))) return bad;
      if ((await until(async () => (await page.locator(".fb-part").nth(1).locator(".fb").count()) === 3, 9000)) !== true) return "past the end of its part, it didn't go into the next one";
      await go(BASE + "/p/" + id + "/film?lens=library");
      const c = await page.locator("[data-piece]").first().boundingBox(), st = await page.locator("#film-strip .tl-in").boundingBox();
      await page.mouse.move(c.x + 40, c.y + 20); await page.mouse.down(); await page.mouse.move(c.x - 30, c.y + 60, { steps: 4 }); await page.mouse.move(st.x + st.width * 0.9, st.y + 15, { steps: 8 });
      if (!(await page.locator(".fl-ring").isVisible())) return "the shot it would go on isn't ringed";
      await page.mouse.up();
      if (!/lens=library/.test(page.url())) return "letting go went somewhere else: " + page.url();
      const last = async () => JSON.parse(await (await page.request.get(BASE + "/p/" + id + "/film")).text().then((t) => /id="film-play">([\s\S]*?)<\/script>/.exec(t)[1])).shots.filter((s) => s.section).at(-1);
      return (await until(async () => { const s = await last(); return s.look === "drawing" || Boolean(s.image) || "the last shot is " + s.look; }, 9000));
    } finally {
      await page.setViewportSize({ width: 1280, height: 1000 });
      await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]);
    }
  });

  /* WATCHED THROUGH AND TALKED BACK TO (decision 220). */
  await press("in full screen it is stopped and told what is wrong twice, goes on, and closing it does the one a rule can read and keeps the other for Claude", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, watching", claim: "", script: "# One\n\nThe grass held the soil.\n\nThen came the plow.\n\nThe wind took it.", told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    await page.context().clearCookies({ name: "film_page_checks" });
    try {
      await go(BASE + "/p/" + id + "/film");
      await page.locator(".now-full").first().click();
      if ((await until(async () => page.locator(".now-bar-say").isVisible(), 5000)) !== true) return "full screen has no way to say anything";
      await page.keyboard.press("n");
      if ((await until(async () => page.locator(".now-say textarea").isVisible(), 3000)) !== true) return "N didn't open the box";
      if (await page.evaluate(() => document.getElementById("now").player.isPlaying())) return "it plays on while it is being told";
      await page.keyboard.type("let it land"); await page.keyboard.press("Enter");
      if ((await until(async () => page.evaluate(() => document.getElementById("now").player.isPlaying()), 4000)) !== true) return "it didn't go on after";
      await page.evaluate(() => { const p = document.getElementById("now").player; p.seek(p.shots()[1].startS + 0.2); });
      await page.locator(".now-bar-say").click(); await page.locator(".now-say textarea").fill("This needs a warmer feeling somehow"); await page.locator(".now-say-ok").click();
      if (!/\(2\)/.test(await page.locator(".now-bar-say").innerText())) return "it doesn't count what was said: " + (await page.locator(".now-bar-say").innerText());
      await page.locator(".now-bar-close").click();
      if ((await until(async () => /One thing is done\. One is kept for Claude/.test(await page.locator("#toasts").innerText()) || (await page.locator("#toasts").innerText()), 9000)) !== true) return "closed, it says: " + (await page.locator("#toasts").innerText());
      const script = await (await page.request.get(BASE + "/p/" + id + "/film/script")).text();
      if (!/The grass held the soil\.\s*\[let it land\]/.test(script.replace(/&#10;/g, "\n"))) return "what was asked isn't on the shot it was said on";
      return (await page.evaluate((k) => localStorage.getItem(k), "aldershot.said." + id)) === null || "it is still kept here after it was sent";
    } finally { await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]); }
  });

  /* TRIMMING A LINE (src/film-trim.ts): words pressed out of a recording, heard without them, and sent. What the machine makes of it is test/film-trim.test.ts's. */
  await press("words are pressed out of a recorded line, it is heard without them, and what is sent is those words", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, trimming", claim: "", script: "# One\n\nHe kept, you know, every letter.\n\nShe never knew.", told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    const at = ["he", "kept", "you", "know", "every", "letter"].map((w, k) => ({ w, s: 0.5 + k * 0.5 + (k > 1 ? 1 : 0), e: 0.8 + k * 0.5 + (k > 1 ? 1 : 0) })), N = 4.6 * 16000, wav = Buffer.alloc(44 + N * 2);
    wav.write("RIFF", 0); wav.writeUInt32LE(36 + N * 2, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(N * 2, 40);
    for (let i = 0; i < N; i++) wav.writeInt16LE(Math.round(3000 * Math.sin(i / 8)), 44 + i * 2);
    const up = await page.request.post(BASE + "/api/films/" + id + "/takes?line=" + encodeURIComponent("s1:0"), { headers: { "content-type": "audio/wav", "x-duration-ms": "4600" }, data: wav });
    if (up.status() !== 200) return "the recording wasn't taken: " + up.status();
    const dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject"), { DatabaseSync } = require("node:sqlite");
    for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) { const d = new DatabaseSync(require("node:path").join(dir, f)); try { d.exec("PRAGMA busy_timeout = 5000"); d.prepare("UPDATE film_takes SET verdict = 'matches', words = ?, measured_ms = 3800 WHERE project_id = ?").run(JSON.stringify(at), id); } catch (e) { if (!/no such table/.test(String(e))) throw e; } finally { d.close(); } }
    try {
      await go(BASE + "/p/" + id + "/film/hear");
      if ((await page.locator("[data-trim]").count()) !== 1) return "only the recorded line can be trimmed";
      await page.locator("[data-trim]").click();
      const word = (w) => page.locator(".trim-words button", { hasText: w });
      await word("you").waitFor({ timeout: 8000 });
      if (!/1\.2 s pause/.test(await page.locator(".trim-words").innerText())) return "the long pause isn't shown: " + (await page.locator(".trim-words").innerText());
      const go2 = page.locator(".trim button", { hasText: "Trim it" });
      if (await go2.isEnabled()) return "there is something to do before a word is pressed";
      await word("you").click(); await word("know").click();
      await page.evaluate(() => { window.__starts = []; const was = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (...a) { window.__starts.push(a.slice(1)); return was.apply(this, a); }; });
      await page.locator(".trim button", { hasText: "Hear it" }).click();
      if ((await until(async () => page.evaluate(() => window.__starts.length === 2), 8000)) !== true) return "it isn't heard as two parts: " + JSON.stringify(await page.evaluate(() => window.__starts));
      const [[a, len], [b]] = await page.evaluate(() => window.__starts);
      if (a + len > 2.5 || b < 3.3 || b > 3.5) return "the words that go are in what is heard: " + JSON.stringify([a, len, b]);
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
      let sent = "";
      await page.route("**/film/trim", (r) => (r.request().method() === "POST" ? ((sent = r.request().postData() || ""), r.fulfill({ status: 200, contentType: "text/html", body: "sent" })) : r.continue()));
      await go2.click();
      await until(async () => Boolean(sent), 5000);
      await page.unroute("**/film/trim");
      return sent === "do=line&at=s1%3A0&out=2%2C3&air=" || "what was sent: " + sent;
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* TWO VERSIONS SIDE BY SIDE (src/ui/pages/film-beside.ts): each plays by itself, one stopping the other, and a difference takes both to where it is. */
  await press("an earlier version plays beside the video as it is, and a difference takes both to it", async () => {
    const say = (x) => "# The plow\n\nThe grass held the soil for ten thousand years.\n\n" + x + "\n\nThe wind did the rest of it.";
    const id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title: "Presses, beside", claim: "", script: say("Then came the plow."), told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    try {
      await page.request.post(BASE + "/p/" + id + "/film/script", { form: { script: say("Then came the plow, and a whole lot more of it than anybody had seen."), do: "use", on: "", asis: "1" }, maxRedirects: 0 });
      await go(BASE + "/p/" + id + "/film/script");
      const see = page.locator("a", { hasText: "See it beside this one" }).first();
      if (!(await see.count())) return "no earlier version is listed";
      await Promise.all([page.waitForNavigation(), see.click()]);
      const at = () => page.evaluate(() => [...document.querySelectorAll("#beside .film-now")].map((r) => [r.player.at(), r.player.isPlaying()]));
      if ((await at()).length !== 2) return "there aren't two players";
      const play = page.locator("#beside .now-big");
      await play.nth(0).click(); await page.waitForTimeout(300);
      if (!(await at())[0][1] || (await at())[1][1]) return "pressed, the first isn't the only one playing";
      await page.evaluate(() => document.querySelectorAll("#beside .film-now")[1].querySelector(".now-big").click());
      await page.waitForTimeout(300);
      if ((await at())[0][1] || !(await at())[1][1]) return "the second started and the first went on";
      await page.locator("#beside-list button").first().click();
      const s = await at();
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
      return (!s[0][1] && !s[1][1] && s[0][0] > 2 && Math.abs(s[0][0] - s[1][0]) < 1) || "after a difference: " + JSON.stringify(s);
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* A SHORTER ONE (src/film-shorter.ts): a length picked, a line unticked, and what is made is a video of its own with the lines left in. */
  await press("a shorter one is made from the lines ticked, as a video of its own, and the first isn't changed", async () => {
    const line = (n) => "Number " + n + " of the things the plow did to the prairie soil was to leave it bare in the year " + (1900 + n) + ".", script = "# The plow\n\n" + [1, 2, 3, 4, 5, 6, 7, 8].map(line).join("\n\n");
    const id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title: "Presses, long", claim: "", script, told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    let copy = "";
    try {
      await go(BASE + "/p/" + id + "/film/shorter");
      const on = () => page.locator("#shorter input[name=keep]:checked").count(), long = () => page.locator("[data-long]").innerText();
      const n = await on(), was = await long();
      if (!(n > 1 && n < 8)) return n + " lines are ticked";
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
      await page.locator("#shorter input[name=keep]:checked").nth(1).click();
      if ((await long()) === was) return "the length didn't change with a tick";
      await Promise.all([page.waitForNavigation(), page.locator("#shorter button", { hasText: "Make this one" }).click()]);
      copy = (/\/p\/([^/]+)\/film/.exec(page.url()) || [])[1] || "";
      if (!copy || copy === id) return "it went to " + page.url().replace(BASE, "");
      const lines = async (p) => (await (await page.request.get(BASE + "/p/" + p + "/film/hear")).text()).split("things the plow did").length - 1;
      const [a, b] = [await lines(copy), await lines(id)], each = b / 8;
      return (b % 8 === 0 && a === (n - 1) * each) || "lines: " + a + " in the short one, " + b + " in the long one";
    } finally { for (const p of [id, copy]) if (p) await page.request.post(BASE + "/api/projects/" + p + "/delete").catch(() => {}); }
  });

  /* THE PLAN FOR A VIDEO (src/film-treatment.ts): started on its page, a moment and a rule put in it, the rule measured on the video, and agreed to. */
  await press("a plan is started on its page, a rule in it is checked on the video, and agreeing to it stays until it changes", async () => {
    const id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title: "Presses, planned", claim: "", script: "# One\n\nThe grass held the soil for longer than anybody had been there to see it.", told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    try {
      await go(BASE + "/p/" + id + "/film");
      await Promise.all([page.waitForNavigation(), page.locator("#ways a", { hasText: "The plan for this video" }).click()]);
      const save = async (within, button) => { await Promise.all([page.waitForNavigation(), page.locator(within).getByRole("button", { name: button, exact: true }).first().click()]); };
      await page.locator("[data-part=about] summary").click();
      await page.fill("[data-part=about] textarea", "Why the soil blew away.");
      await save("[data-part=about]", "Save");
      const add = async (head, put) => { const box = page.locator("#treatment > details", { hasText: head }); await box.locator("summary").click(); await put(box); await Promise.all([page.waitForNavigation(), box.getByRole("button", { name: "Save" }).click()]); };
      await add("Add a moment", async (b) => { await b.locator("[name=name]").fill("The plow comes"); await b.locator("[name=one]").fill("Grass"); });
      await add("Add a rule", async (b) => { await b.locator("[name=says]").fill("Nothing stays long"); await b.locator("[name=measure]").selectOption("longest_hold"); await b.locator("[name=most]").fill("1"); });
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
      const says = await page.locator("#treatment").innerText();
      for (const want of ["Why the soil blew away.", "The plow comes", "Not found yet", "Broken: shot 1 holds longer than 1 second"]) if (!says.includes(want)) return "the page doesn't say: " + want;
      await save("[data-agree]", "This is the plan");
      if (!(await page.locator("[data-agree]").innerText()).includes("You agreed to this plan")) return "agreeing didn't stay";
      await save("[data-rule]", "Take this out");
      return (await page.locator("[data-rule]").count()) === 0 && (await page.locator("[data-agree]").innerText()).includes("changed since you last agreed") || "after a change: " + (await page.locator("[data-agree]").innerText());
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* MUSIC IN LAYERS (src/film-layers.ts, decision 291): the script names two, one is uploaded, and it is heard where it was said and as loud. */
  await press("one layer of the music is uploaded by its name, comes in on its word as loud as it was told to, and comes off", async () => {
    const id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title: "Presses, layered", claim: "", script: "# One\n\nThe grass held the soil for longer than anybody had been there to see it.\n[layer: strings | in at 50% | on \"longer\" | over 1]\n[layer: synth | in]\n\n[silence: Nothing | 4 seconds]", told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    if (!id) return "no video was made";
    const ctx = await browser.newContext(), other = await ctx.newPage();
    try {
      await other.addInitScript(() => { const Was = window.Audio; window.made = []; window.Audio = function (src) { const a = new Was(src); window.made.push(a); return a; }; window.Audio.prototype = Was.prototype; });
      const wav = Buffer.alloc(44 + 8000 * 2 * 12); wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(wav.length - 44, 40);
      await other.goto(BASE + "/p/" + id + "/film?lens=rules");
      const row = (name) => other.locator("#layers > div", { hasText: name }).filter({ has: other.locator("label") });
      if (!(await row("strings").innerText()).includes("there is no file yet")) return "it doesn't say the strings are missing";
      await Promise.all([other.waitForEvent("load"), row("strings").locator("input[type=file]").setInputFiles({ name: "strings.wav", mimeType: "audio/wav", buffer: wav })]);
      if (process.env.SHOT) await other.locator("#music").screenshot({ path: process.env.SHOT });
      const now = await row("strings").innerText();
      if (!now.includes("0:12") || now.includes("no file yet")) return "after the upload it says: " + now;
      if (!(await row("synth").innerText()).includes("there is no file yet")) return "the synth isn't asked for any more";
      const l = await other.evaluate(() => { const d = JSON.parse(document.getElementById("film-play").textContent), s = d.shots.find((x) => x.layers); return s && { at: s.startS + s.layers[0].at, n: d.shots.flatMap((x) => x.layers || []).length, vol: s.layers[0].vol }; });
      if (!l || l.n !== 1 || !(l.at > 0.5)) return "the player was given: " + JSON.stringify(l);
      await other.locator(".now-big").first().click().catch(() => {});
      const heard = await other.waitForFunction(() => { const a = window.made.find((x) => x.src.includes("/media/")); return a && !a.paused && a.volume > 0.05 && { v: a.volume, t: a.currentTime }; }, null, { timeout: 15000 }).then((h) => h.jsonValue()).catch(() => null);
      if (!heard) return "it was never heard: " + JSON.stringify(l);
      /* Under words, at half: 0.12 of it, halved, is 0.06. */
      if (heard.v > 0.07 || heard.t > 3) return "it was heard at " + JSON.stringify(heard);
      await Promise.all([other.waitForNavigation(), row("strings").getByRole("button", { name: "Take it off" }).click()]);
      return (await row("strings").innerText()).includes("there is no file yet") || "after taking it off it says: " + (await row("strings").innerText());
    } finally { await ctx.close(); await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* A NAME IN THE CORNER (src/film-sign.ts): written on the Style page, it is in the picture, and comes off. */
  await press("a name written on the Style page is small in the corner of the picture, and comes off", async () => {
    const id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title: "Presses, signed", claim: "", script: "# One\n\nThe grass held the soil.", told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    await page.context().clearCookies({ name: "film_page_checks" });
    try {
      await go(BASE + "/p/" + id + "/film?lens=rules");
      if (await page.locator("[data-sign]").count()) return "there is one before it was asked for";
      await page.locator("#sign input[name=sign]").fill("The Crystal Ford");
      await Promise.all([page.waitForNavigation(), page.locator("#sign button", { hasText: "Put it on" }).click()]);
      const at = await page.evaluate(() => { const t = document.querySelector("[data-sign] text:last-of-type"), s = document.querySelector("[data-sign]"); if (!t) return null; const a = t.getBoundingClientRect(), b = s.getBoundingClientRect(); return { said: t.textContent, right: (b.right - a.right) / b.width, low: (b.bottom - a.bottom) / b.height, tall: a.height / b.height }; });
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
      if (!at || at.said !== "The Crystal Ford" || at.right < 0 || at.right > 0.05 || at.low < 0 || at.low > 0.05 || at.tall > 0.05) return "where it is: " + JSON.stringify(at);
      await Promise.all([page.waitForNavigation(), page.locator("#sign button", { hasText: "Take it off" }).click()]);
      return (await page.locator("[data-sign]").count()) === 0 || "taken off, it is still there";
    } finally { await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]); await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* HOW YOU LIKE YOUR VIDEOS (src/own-style.ts): the same change in two videos is asked about on the Style page, yes starts the next one that way, and the rule is in Settings with its switch. */
  await press("the same change in two videos is asked about, yes starts a new one that way, and Settings switches it off", async () => {
    const made = [], make = async (title) => { const id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title, claim: "", script: "# One\n\nThe grass held the soil.", told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1]; made.push(id); return id; };
    const turn = (id, on) => page.request.post(BASE + "/p/" + id + "/film/wide/captions", { form: { on }, maxRedirects: 0 });
    const caps = () => page.evaluate(() => document.querySelector("form[action$='/wide/captions'] [role=switch]").getAttribute("aria-checked"));
    await page.context().clearCookies({ name: "film_page_checks" });
    try {
      const a = await make("Presses, habit one"), b = await make("Presses, habit two");
      await turn(a, "1"); await turn(b, "1");
      await go(BASE + "/p/" + b + "/film?lens=rules");
      const ask = page.locator("[data-offer]", { hasText: "habit" });
      if (!(await ask.count())) return "it isn't asked";
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
      await Promise.all([page.waitForNavigation(), ask.locator("button", { hasText: "Yes" }).click()]);
      if (!/Every new video will start that way/.test(await page.locator("#own-style [role=status]").innerText())) return "yes isn't said back";
      await go(BASE + "/p/" + (await make("Presses, habit three")) + "/film?lens=rules");
      if ((await caps()) !== "true") return "the new one didn't start that way";
      await go(BASE + "/settings#own-style");
      const rule = page.locator(".own-rule", { hasText: "habit two" });
      if (!(await rule.isVisible())) return "the rule isn't open in Settings";
      if (process.env.SHOT2) await page.screenshot({ path: process.env.SHOT2 });
      await Promise.all([page.waitForNavigation(), rule.locator("[role=switch]").click()]);
      await page.locator("#own-style input[name=text]").fill("Presses: never a whip pan");
      await Promise.all([page.waitForNavigation(), page.locator("#own-style button", { hasText: "Add it" }).click()]);
      if (!(await page.locator(".own-rule", { hasText: "never a whip pan" }).count())) return "his own words weren't kept";
      await go(BASE + "/p/" + (await make("Presses, habit four")) + "/film?lens=rules");
      return (await caps()) === "false" || "switched off, a new one still starts that way";
    } finally {
      await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]);
      for (const id of made) await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {});
      await go(BASE + "/settings#own-style");
      for (const id of await page.evaluate(() => [...document.querySelectorAll(".own-rule")].filter((x) => /Presses/.test(x.textContent)).map((x) => x.dataset.own))) await page.request.post(BASE + "/settings/own-style", { form: { do: "set", id, to: "no" }, maxRedirects: 0 });
    }
  });

  /* THE STYLE OF ANOTHER VIDEO (src/film-style-from.ts): taken on the Style page, said what changed, and put back. */
  await press("the style of another video is taken, what changed is said, and one press puts it back", async () => {
    const make = async (title) => (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title, claim: "", script: "# One\n\nThe grass held the soil.", told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    const a = await make("Presses, the style"), b = await make("Presses, taking it");
    await page.request.post(BASE + "/p/" + a + "/film/wide/captions", { form: { on: "1" }, maxRedirects: 0 });
    await page.context().clearCookies({ name: "film_page_checks" });
    const caps = () => page.evaluate(() => document.querySelector("form[action$='/wide/captions'] [role=switch]").getAttribute("aria-checked"));
    try {
      await go(BASE + "/p/" + b + "/film?lens=rules");
      if ((await caps()) !== "false") return "it starts with captions on";
      await page.locator("#style-from select").selectOption(a);
      await Promise.all([page.waitForNavigation(), page.locator("#style-from button", { hasText: "Use its style" }).click()]);
      const said = await page.locator("#style-from [role=status]").innerText();
      if (!/Now like “Presses, the style”\. Changed: Captions on every spoken line\./.test(said)) return "it says: " + said;
      if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
      if ((await caps()) !== "true") return "the captions aren't on";
      await Promise.all([page.waitForNavigation(), page.locator("#style-from button", { hasText: "Put it back" }).click()]);
      return (await caps()) === "false" || "put back, the captions are still on";
    } finally { await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]); for (const id of [a, b]) await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* ONE CLIP TURNED BY HAND (decision 252): Louder on its block, said there, in the script, played louder than it came, and put back by Undo. */
  await press("Louder on a clip's block turns that clip up, in the script and in what is played, and Undo puts it back", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, louder", claim: "", script: '# One\n\n"Tips are what I use."\n[clip: Asking | https://www.youtube.com/watch?v=pressloud01 | 0:00-0:03 | A | public domain | own sound]\n\nIt is who he is.', told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    await page.context().clearCookies({ name: "film_page_checks" });
    try {
      const sent = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + encodeURIComponent("s1:0"), { headers: { "content-type": "video/mp4", "x-duration-ms": "3000", origin: BASE }, data: Buffer.from(CUT_MP4, "base64") });
      if (!sent.ok()) return "the clip wasn't taken: " + (await sent.text()).slice(0, 200);
      await go(BASE + "/p/" + id + "/film");
      const row = page.locator(".fb-volume").first(), says = async () => (await row.locator("b").textContent()).trim(), plays = () => page.evaluate(() => JSON.parse(document.querySelector("script.film-play").textContent).shots[0].clip.volume ?? 0);
      if ((await says()) !== "Level with the rest") return "it starts as: " + (await says());
      await row.locator("button", { hasText: "Louder" }).click();
      await page.waitForFunction(() => /2 dB louder/.test((document.querySelector(".fb-volume b") || {}).textContent || ""), null, { timeout: 10000 });
      if (process.env.VOL_SHOT) await page.screenshot({ path: process.env.VOL_SHOT });
      if ((await plays()) !== 2) return "what is played isn't turned: " + (await plays());
      await page.locator("#toasts [role=button]", { hasText: "Undo" }).last().click();
      await page.waitForFunction(() => /Level with the rest/.test((document.querySelector(".fb-volume b") || {}).textContent || ""), null, { timeout: 10000 });
      return (await plays()) === 0 || "put back, it is still turned";
    } finally { await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]); await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* FIND IT BY WHAT'S SEEN (decision 262): from Footage to the search, and a find plays from its moment when it is pressed. What the machine would have kept is stood in for: one clip on this account is made to be what was asked. SEEN_SHOT to look at it. */
  await press("Look in the picture finds a clip by what is in it, and a press plays it from there", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, seen", claim: "", script: "# One\n\nHe laughs.\n[clip: Him laughing | https://www.youtube.com/watch?v=pressseen01 | 0:00-0:03 | A | free]", told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    const db = (sql, ...x) => { const dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject"), { DatabaseSync } = require("node:sqlite"); for (const f of require("node:fs").readdirSync(dir).filter((n) => n.endsWith(".sqlite") && n !== "metadata.sqlite")) { const d = new DatabaseSync(require("node:path").join(dir, f)); try { d.prepare(sql).run(...x); } catch {} finally { d.close(); } } };
    try {
      const sent = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + encodeURIComponent("s1:0"), { headers: { "content-type": "video/mp4", "x-duration-ms": "3000", origin: BASE }, data: Buffer.from(CUT_MP4, "base64") });
      if (!sent.ok()) return "the clip wasn't taken: " + (await sent.text()).slice(0, 200);
      await go(BASE + "/footage");
      await page.locator("#lib-q").fill("press laughing");
      const v = Buffer.alloc(512, 20), b = Buffer.alloc(30); v[0] = 127; for (let k = 0; k < 10; k++) { b[k] = k; b.writeUInt16LE(3000, 10 + k * 2); }
      db("INSERT OR REPLACE INTO seen_words (user_id, words, v, same, made, created_at) SELECT user_id, 'press laughing', ?, '[]', 1, 1 FROM v2_projects WHERE id = ?", v.toString("base64"), id);
      db("INSERT OR REPLACE INTO seen_files (user_id, r2_key, frames, v, b, tries, made, created_at) SELECT p.user_id, c.r2_key, '[1]', ?, ?, 1, 1, ? FROM film_clips c JOIN v2_projects p ON p.id = c.project_id WHERE p.id = ?", v.toString("base64"), b.toString("base64"), Date.now(), id);
      await Promise.all([page.waitForURL(/\/footage\/seen\?q=press/), page.locator("#lib-see").click()]);
      const card = page.locator(".sn-c", { hasText: "Presses, seen" }).first();
      if (!(await card.count())) return "it isn't found: " + (await page.locator("main, body").first().innerText()).slice(0, 300);
      if (!/Strong/.test(await card.innerText())) return "it isn't said how close it is";
      if (process.env.SEEN_SHOT) { await page.waitForTimeout(800); await page.screenshot({ path: process.env.SEEN_SHOT }); }
      await card.locator("button").click();
      return (await until(() => card.locator("video").evaluate((x) => x.currentTime > 1.1), 8000)) === true || "it doesn't play from there";
    } finally { db("DELETE FROM seen_words WHERE words = 'press laughing'"); await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* TALK BACK TO IT (decision 266): from the shot's page; the clip stops when the button is pressed and goes on when it is pressed again; what was said is listed with where, and sent as one recording. The machine that listens isn't here, so what is sent is read off the request. BACK_SHOT to look at it, BACK_FILE for a real clip. */
  await press("Talk back to it stops the clip, records, goes on, and sends each thing said with where it was said", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, back", claim: "", script: '# One\n\n"I have never been late. Not once in my life."\n[clip: Him | https://www.youtube.com/watch?v=pressback01 | 0:00-0:05 | A | public domain | own sound]', told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    try {
      const sent = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + encodeURIComponent("s1:0"), { headers: { "content-type": "video/mp4", "x-duration-ms": "5000", origin: BASE }, data: process.env.BACK_FILE ? require("node:fs").readFileSync(process.env.BACK_FILE) : Buffer.from(CUT_MP4, "base64") });
      if (!sent.ok()) return "the clip wasn't taken: " + (await sent.text()).slice(0, 200);
      await go(BASE + "/p/" + id + "/film/shot?at=" + encodeURIComponent("s1:0"));
      const to = page.locator('a[href*="/film/back"]').first();
      if (!(await to.count())) return "the shot's page has no way to it";
      await go(new URL(await to.getAttribute("href"), BASE).href);
      const main = page.locator("#back [data-main]"), time = () => page.locator("#back video").evaluate((v) => [v.currentTime, v.paused]);
      await main.click();
      if ((await until(async () => (await time())[0] > 0.5, 8000)) !== true) return "the clip doesn't play";
      await page.keyboard.press("Space").catch(() => {});
      if ((await until(async () => (await main.innerText()) === "Done, go on", 2000)) !== true) await main.click();
      const [stopped, paused] = await time();
      if (!paused) return "it talks over me";
      await page.waitForTimeout(1200);
      if (Math.abs((await time())[0] - stopped) > 0.05) return "the clip moved while I was talking";
      if (process.env.BACK_SHOT) await page.screenshot({ path: process.env.BACK_SHOT });
      await main.click();
      if (!/At 0:0\d, for 1 second/.test(await page.locator(".bk-list").innerText())) return "what I said isn't listed: " + (await page.locator(".bk-list").innerText());
      const [req] = await Promise.all([page.waitForRequest((r) => r.method() === "PUT" && /\/film\/back/.test(r.url())), page.locator("[data-finish]").click()]), said = JSON.parse(req.headers()["x-said"]);
      if (said.length !== 1 || Math.abs(said[0].at - stopped) > 0.1 || said[0].from > 0.05 || Math.abs(said[0].to - said[0].from - 1.3) > 0.7) return "it isn't sent with where and for how long: " + JSON.stringify([said, stopped]);
      await page.waitForURL(/done=1/, { timeout: 15000 });
      return true;
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* WHERE PEOPLE LEAVE (decision 264): a table that isn't one is said to be, and a real one is laid on the shots with the line people left at. LEFT_SHOT to look at it. */
  await press("YouTube's numbers are laid on the video, and the line people left at is named", async () => {
    const lines = Array.from({ length: 24 }, (_, k) => "This is the line with the number " + (k + 1) + " in it and a few more words to say."), made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, left", claim: "", script: "# One\n\n" + lines.join("\n\n"), told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    try {
      await go(BASE + "/p/" + id + "/film/left");
      await page.locator("textarea[name=text]").fill("Date,Views\n2026-01-01,5");
      await Promise.all([page.waitForNavigation(), page.locator("button[value=give]").click()]);
      if (!/doesn’t have how many/.test(await page.locator("[role=alert]").innerText())) return "a table that isn't one isn't said to be";
      let w = 100; const rows = Array.from({ length: 101 }, (_, i) => { if (i) w *= i > 50 && i <= 54 ? 0.93 : 0.994; return i + "," + w.toFixed(2); });
      await page.locator("textarea[name=text]").fill("Video position (%),Absolute audience retention (%)\n" + rows.join("\n"));
      await Promise.all([page.waitForNavigation(), page.locator("button[value=give]").click()]);
      if (process.env.LEFT_SHOT) await page.screenshot({ path: process.env.LEFT_SHOT, fullPage: true });
      const said = await page.locator("#left").innerText();
      if (!/Where they left/.test(said) || !/times as fast as usual/.test(said) || !/number 1[34] in it/.test(said)) return "the line isn't named: " + said.slice(0, 500);
      await Promise.all([page.waitForNavigation(), page.locator("button[value=drop]").click()]);
      return !/Where they left/.test(await page.locator("#left").innerText()) || "taken off, it is still there";
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* THE THUMBNAIL (decision 265): a frame is on it, the words are drawn on it, a long title is said to be cut off, two frames go side by side, and what is saved is a picture of the right size. THUMB_FILES="a.mp4,b.mp4" and THUMB_SHOT to look at it with real footage. */
  await press("The thumbnail has a frame of the video with the words on it, counts the title, and saves at YouTube's size", async () => {
    const V = "https://www.youtube.com/watch?v=pressthumb0", made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, thumb", claim: "", script: [0, 1].map((k) => (k ? "" : "# One\n\n") + "Was he ever late for 30 years of work?\n[clip: Him " + k + " | " + V + k + " | 0:00-0:03 | A | free]").join("\n\n"), told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    const files = (process.env.THUMB_FILES || "").split(",").filter(Boolean);
    try {
      for (const i of [0, 1]) { const sent = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + encodeURIComponent("s1:" + i), { headers: { "content-type": "video/mp4", "x-duration-ms": "3000", origin: BASE }, data: files[i] ? require("node:fs").readFileSync(files[i]) : Buffer.from(CUT_MP4, "base64") }); if (!sent.ok()) return "a clip wasn't taken: " + (await sent.text()).slice(0, 200); }
      await go(BASE + "/p/" + id + "/film/thumbnail");
      const look = () => page.locator("#th-big").evaluate((c) => { const d = c.getContext("2d").getImageData(0, 0, 1280, 720).data; let lit = 0, h = 0; for (let i = 0; i < d.length; i += 4004) { if (d[i] + d[i + 1] + d[i + 2] > 60) lit++; h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; } return { lit, h }; });
      if ((await until(async () => (await look()).lit > 20, 10000)) !== true) return "no frame is on it: " + JSON.stringify(await look());
      const bare = (await look()).h;
      await page.locator("#th-words").fill("ALWAYS LATE");
      if ((await until(async () => (await look()).h !== bare, 5000)) !== true) return "the words aren't drawn on it";
      await page.locator("#th-title").fill("A title that goes on and on and on for far longer than anybody's phone has room for");
      if (!/cut off after about 60/.test(await page.locator("#th-notes").innerText())) return "a long title isn't said to be cut off";
      await page.locator("#th-title").fill("He was always late");
      if (!/in the title too/.test(await page.locator("#th-notes").innerText())) return "it doesn't say the title repeats the picture";
      const one = (await look()).h;
      await page.locator("#th-two").check();
      if ((await until(async () => (await look()).h !== one, 5000)) !== true) return "two pictures look like one";
      if (process.env.THUMB_SHOT) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.THUMB_SHOT, fullPage: true }); }
      const [file] = await Promise.all([page.waitForEvent("download"), page.locator("#th-save").click()]), b = require("node:fs").readFileSync(await file.path());
      if (!(b[0] === 0xff && b[1] === 0xd8) || !/He was always late\.jpg/.test(file.suggestedFilename())) return "what is saved isn't a picture with its title: " + file.suggestedFilename();
      await go(BASE + "/p/" + id + "/film/thumbnail");
      return (await page.locator("#th-words").inputValue()) === "ALWAYS LATE" || "come back to it, and it has forgotten";
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* THE FILE ON ONE PERSON (decision 260): a group's file has what they said across two projects once, a fact is added on it, and a ticked quote starts a video with their clip in it. */
  await press("The file on a person has what they said in two projects, takes a fact, and a ticked quote starts a video", async () => {
    const idOf = (r) => (/\/p\/([^/]+)/.exec(r.headers()["location"] || "") || [])[1], made = [];
    const film = async (title, script) => { const id = idOf(await page.request.post(BASE + "/film/new", { form: { title, claim: "", script, told: "asis", asis: "1" }, maxRedirects: 0 })); made.push(id); return id; };
    const V = "https://www.youtube.com/watch?v=pressfile0", said = (k, words) => '"' + words + '"\n[clip: Orrin Vale talking | ' + V + k + ' | 0:0' + k + '-0:09 | The Vale Show | free | own sound]';
    let g = "";
    try {
      await film("Presses, file one", "# One\n\nOrrin Vale had a plan.\n\n" + said(1, "I was never late for anything."));
      await film("Presses, file two", "# One\n\n" + said(1, "I was never late for anything.") + "\n\n" + said(2, "The bus was late, so I was late."));
      const r = await page.request.post(BASE + "/footage/group", { form: { do: "make", name: "Orrin Vale", words: "Orrin Vale, Vale Show" }, maxRedirects: 0 });
      g = decodeURIComponent((/g=([^&]+)/.exec(r.headers()["location"] || "") || [])[1] || "");
      await go(BASE + "/footage?g=" + g);
      await Promise.all([page.waitForNavigation(), page.locator(".lib-group a[href^='/footage/file']:visible").click()]);
      if ((await page.locator("#pf-form input[name=quote]").count()) !== 2) return "it has " + (await page.locator("#pf-form input[name=quote]").count()) + " quotes, not two";
      await page.locator(".pf-add:has(textarea) summary").click();
      await page.locator(".pf-add:has(textarea) textarea").fill("He sold the bus.");
      await page.locator(".pf-add:has(textarea) input[name=day]").fill("2022-06-02");
      await Promise.all([page.waitForNavigation(), page.locator(".pf-add:has(textarea) button").click()]);
      if (!/He sold the bus\./.test(await page.locator(".pf").innerText())) return "the fact isn't there";
      if (process.env.FILE_SHOT) await page.screenshot({ path: process.env.FILE_SHOT, fullPage: true });
      await page.locator("#pf-form button", { hasText: "Start a video" }).click();
      if (!/Tick a quote first/.test(await page.locator("#pf-n").innerText())) return "with nothing ticked it doesn't say so";
      await page.locator("#pf-form .pf-q", { hasText: "The bus was late" }).locator("input").check();
      await Promise.all([page.waitForNavigation(), page.locator("#pf-form button", { hasText: "Start a video" }).click()]);
      const id = (/\/p\/([^/]+)\/film/.exec(page.url()) || [])[1];
      if (!id) return "no video was started: " + page.url();
      made.push(id);
      return /The bus was late, so I was late/.test(await page.content()) || "the video doesn't have what was ticked";
    } finally { for (const id of made) if (id) await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); if (g) await page.request.post(BASE + "/footage/group", { form: { do: "drop", id: g } }).catch(() => {}); }
  });

  /* INTO A FRAME (decision 271): a box dragged over the end of the shot before, and the script has it; with nothing dragged it says so. */
  await press("A box dragged over the shot before is what the camera goes into, and with nothing dragged it says so", async () => {
    const id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title: "Presses, into a frame", claim: "", script: "# One\n\nHe kept one picture of her on the wall behind him.\n[clip: His room | https://www.youtube.com/watch?v=pressframe1 | 0:00-0:05 | A | public domain]\n\nIt was taken the summer before.\n[clip: The summer | https://www.youtube.com/watch?v=pressframe2 | 0:00-0:05 | A | public domain]", told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    try {
      for (const i of [0, 1]) { const sent = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + encodeURIComponent("s1:" + i), { headers: { "content-type": "video/mp4", "x-duration-ms": "5000", origin: BASE }, data: Buffer.from(CUT_MP4, "base64") }); if (!sent.ok()) return "a clip wasn't taken: " + (await sent.text()).slice(0, 200); }
      const shot = BASE + "/p/" + id + "/film/shot?at=" + encodeURIComponent("s1:1"), open = () => page.evaluate(() => { for (const d of document.querySelectorAll("details")) if (d.querySelector("[data-into]")) d.open = true; });
      await go(shot); await open();
      const form = page.locator("form[data-into]");
      if (!(await form.count())) return "there is nothing to drag over";
      await form.locator("button").click();
      if (!/Drag a box over it first/.test(await form.innerText())) return "with nothing dragged it doesn't say so";
      await form.scrollIntoViewIfNeeded();
      await page.waitForFunction(() => document.querySelector("[data-into] video").readyState >= 1, null, { timeout: 8000 }).catch(() => {});
      if ((await page.evaluate(() => document.querySelector("[data-into] video").readyState)) < 1) return "the end of the shot before never opens";
      const b = await form.locator("[data-into-on]").boundingBox();
      await page.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.2); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.5, b.y + b.height * 0.5, { steps: 4 }); await page.mouse.up();
      if (process.env.INTO_SHOT) await page.screenshot({ path: process.env.INTO_SHOT });
      await Promise.all([page.waitForNavigation(), form.locator("button").click()]);
      if (!/goes into a frame in its picture/.test(await page.content())) return "the shot doesn't say it";
      await go(BASE + "/p/" + id + "/film");
      const shots = await page.evaluate(() => JSON.parse(document.querySelector("script.film-play").textContent).shots), box = shots.map((x) => x.leave && x.leave.box).find(Boolean);
      return (box && Math.abs(box[0] - 0.3) < 0.02 && Math.abs(box[3] - 0.5) < 0.02) || "the film goes into " + JSON.stringify(box);
    } finally { if (id) await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* THEIR CHANNELS (decision 269): what is new on one is saved to the project it fits, and watching is stopped and started. The channel is the fixture's, made up, so YouTube has no list for it and the page has to say that and carry on. */
  await press("Something new on a watched channel is saved to the video it fits, and a channel is stopped and watched again", async () => {
    /* Opened, and seen to be: a press on a page still settling opens nothing. */
    const other = async () => { const d = page.locator("details", { has: page.locator("input[name=channel]:not([type=hidden])") }); for (let k = 0; k < 20 && !(await d.evaluate((x) => x.open)); k++) { await d.locator("summary").click(); await page.waitForTimeout(150); } };
    const FILE_PAGE = BASE + "/footage/file?g=fixture-group", id = (/\/p\/([^/]+)/.exec((await page.request.post(BASE + "/film/new", { form: { title: "Presses, the harbour cut off", claim: "", script: "# One\n\nThe harbour was cut off and nobody saw bread.\n\n\"We were cut off.\"\n[clip: The harbour | https://www.youtube.com/watch?v=fixturetol2 | 1:05-1:14 | A harbour channel | free | own sound]\n\nThe bread in the storm was five days old. Five days in a storm, and the boats stayed out.", told: "asis", asis: "1" }, maxRedirects: 0 })).headers()["location"] || "") || [])[1];
    try {
      await go(FILE_PAGE);
      const fresh = page.locator("form[action='/footage/channel']", { hasText: "Save it to that project" }).first();
      if (!(await fresh.count())) return "nothing new says what it might fit";
      if (process.env.CHANNEL_SHOT) await page.screenshot({ path: process.env.CHANNEL_SHOT, fullPage: true });
      await Promise.all([page.waitForNavigation(), fresh.locator("button").click()]);
      if (!/It.s saved there/.test(await page.content())) return "it doesn't say it is saved";
      const row = () => page.locator(".pf-q", { has: page.locator("form[action='/footage/channel'] button", { hasText: "Stop watching" }) }), was = await row().count();
      const channel = await row().first().locator("input[name=channel]").inputValue();
      await Promise.all([page.waitForNavigation(), row().first().locator("button").click()]);
      if ((await row().count()) !== was - 1) return "stopped, and " + (await row().count()) + " are watched";
      await other();
      await page.locator(".pf-add:has(input[name=channel]:not([type=hidden])) input[name=channel]").fill("https://www.youtube.com/@nobody");
      await Promise.all([page.waitForNavigation(), page.locator(".pf-add:has(input[name=channel]:not([type=hidden])) form[action='/footage/channel'] button").click()]);
      if (!/doesn.t say which channel/.test(await page.content())) return "a link with no id in it isn't said to be one";
      await other();
      await page.locator(".pf-add:has(input[name=channel]:not([type=hidden])) input[name=channel]").fill(channel);
      await Promise.all([page.waitForNavigation(), page.locator(".pf-add:has(input[name=channel]:not([type=hidden])) form[action='/footage/channel'] button").click()]);
      return (await row().count()) === was || "watched again, there are " + (await row().count());
    } finally { if (id) await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* ONE STORY, EVERY TELLING (decision 268): named on the file of somebody, both tellings by date with the number that changes, one taken out and put back, and a ticked one starts a video with their words in it. */
  await press("A story named on somebody's file is laid out by date, one telling is taken out and put back, and a ticked one starts a video", async () => {
    await go(BASE + "/footage/file?g=fixture-group");
    await page.locator("form[action='/footage/story'] input[name=name]").fill("Presses, the storm");
    await page.locator("form[action='/footage/story'] input[name=words]").fill("storm, boat, cut off");
    await Promise.all([page.waitForNavigation(), page.locator("form[action='/footage/story'] button").click()]);
    const story = page.url(), told = () => page.locator(".st-t").count();
    let made = "";
    try {
      const was = await told();
      if (was < 2) return "it has " + was + " tellings";
      if (!/three days/.test(await page.locator(".st-c").first().innerText())) return "what changes isn't the days: " + (await page.locator(".st-c").first().innerText());
      if (process.env.STORY_SHOT) await page.screenshot({ path: process.env.STORY_SHOT, fullPage: true });
      await Promise.all([page.waitForNavigation(), page.locator(".st-t button").first().click()]);
      if ((await told()) !== was - 1) return "one taken out leaves " + (await told());
      await Promise.all([page.waitForNavigation(), page.locator(".st-end button", { hasText: "Put them back" }).click()]);
      if ((await told()) !== was) return "put back, there are " + (await told());
      await page.locator("#st-form button", { hasText: "Start a video" }).click();
      if (!/Tick a telling first/.test(await page.locator("#st-n").innerText())) return "with nothing ticked it doesn't say so";
      await page.locator(".st-t", { hasText: "five days" }).locator("input").check();
      await Promise.all([page.waitForNavigation(), page.locator("#st-form button", { hasText: "Start a video" }).click()]);
      made = (/\/p\/([^/]+)\/film/.exec(page.url()) || [])[1] || "";
      if (!made) return "no video was started: " + page.url();
      if (!/loaf of bread/.test(await page.content())) return "the video doesn't have what was ticked";
      await go(story);
      await Promise.all([page.waitForNavigation(), page.locator(".st-end button", { hasText: "Take this story" }).click()]);
      return !(await page.locator("a[href^='/footage/story']", { hasText: "Presses, the storm" }).count()) || "the story is still on the file";
    } finally { if (made) await page.request.post(BASE + "/api/projects/" + made + "/delete").catch(() => {}); }
  });

  /* THE RANT BECOMES THE MUSIC (decision 259): asked for on the shot's page, said to be being made, and once its file is here the film plays it where it starts; off again, and it is gone. The file is stood in for: nothing makes one on this machine. */
  await press("Make it the music puts a beat under what follows, the player plays it where it starts, and off takes it away", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, rant", claim: "", script: '# One\n\n"They will ruin you and they will laugh."\n[clip: Shouting | https://www.youtube.com/watch?v=pressrant01 | 0:00-0:05 | A | public domain | own sound]\n\nNobody asked him.', told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    await page.context().clearCookies({ name: "film_page_checks" });
    try {
      const sent = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + encodeURIComponent("s1:0"), { headers: { "content-type": "video/mp4", "x-duration-ms": "5000", origin: BASE }, data: Buffer.from(CUT_MP4, "base64") });
      if (!sent.ok()) return "the clip wasn't taken: " + (await sent.text()).slice(0, 200);
      const shots = () => page.evaluate(() => JSON.parse(document.querySelector("script.film-play").textContent).shots), shot = BASE + "/p/" + id + "/film/shot?at=" + encodeURIComponent("s1:0"), open = () => page.evaluate(() => { for (const d of document.querySelectorAll("details")) if (/the music/.test(d.textContent)) d.open = true; for (const b of document.querySelectorAll("button")) if (/it the music/.test(b.textContent)) b.scrollIntoView({ block: "center" }); });
      await go(shot);
      await open();
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: /^Make it the music$/ }).first().click()]);
      await go(shot);
      if (!/being made/.test(await page.content())) return "it doesn't say it is being made";
      if (process.env.RANT_SHOT) { await open(); await page.screenshot({ path: process.env.RANT_SHOT }); }
      await go(BASE + "/p/" + id + "/film");
      const was = (await shots())[0], rant = was.rant;
      if (!rant || rant.src || (await shots())[1].music !== "none") return "the film doesn't have it yet to be made: " + JSON.stringify(rant);
      const dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject"), { DatabaseSync } = require("node:sqlite");
      for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) {
        const d = new DatabaseSync(require("node:path").join(dir, f));
        try { d.prepare("INSERT OR REPLACE INTO film_rants (project_id, mark, r2_key, why, tries, created_at) VALUES (?, ?, ?, NULL, 1, ?)").run(id, rant.mark, was.clip.src.replace(/^\/media\//, "").split("#")[0], Date.now()); } catch {} finally { d.close(); }
      }
      await page.addInitScript(() => { const Was = window.Audio; window.airsMade = []; window.Audio = function (src) { const a = new Was(src); window.airsMade.push(a); return a; }; window.Audio.prototype = Was.prototype; });
      await go(BASE + "/p/" + id + "/film");
      if (!(await shots())[0].rant.src) return "made, and the page hasn't got it";
      await page.locator(".now-play, [data-play]").first().click();
      if ((await until(() => page.evaluate((src) => window.airsMade.some((a) => a.src.endsWith(src) && a.currentTime > 0.1), rant.src || was.clip.src.split("#")[0]), 8000)) !== true) return "it isn't played";
      await go(shot);
      await open();
      await Promise.all([page.waitForNavigation(), page.locator("button", { hasText: "make it the music" }).first().click()]);
      await go(BASE + "/p/" + id + "/film");
      return !(await shots())[0].rant || "taken off, it is still there";
    } finally { await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]); await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* A MATCH CUT (decision 258): found between two clips, played on its card, cut on by a press, and put back by Undo. MATCH_FILES="a.mp4,b.mp4" and MATCH_SHOT to look at it with real footage. */
  await press("Cut on it makes two clips meet on the pose they share, the cut plays on its card first, and Undo puts the script back", async () => {
    const V = "https://www.youtube.com/watch?v=pressmatch", part = (k) => "[clip: Them | " + V + k + " | 1:00-1:02 | A | free]", made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, match", claim: "", script: "# One\n\nHe waits.\n" + part(1) + "\n\nSo does she.\n" + part(2), told: "asis", asis: "1" }, maxRedirects: 0 }), id = String(made.headers()["location"] || "").split("/")[2], dir = require("node:path").resolve(__dirname, "../.wrangler/state/v3/d1/miniflare-D1DatabaseObject");
    if (!id) return "no film was made";
    try {
      const files = (process.env.MATCH_FILES || "").split(",").filter(Boolean).map((f) => require("node:fs").readFileSync(f)), at = files.length ? [4, 3] : [2.85, 0.1];
      for (const i of [0, 1]) { const r = await page.request.post(BASE + "/api/films/" + id + "/clips?at=" + encodeURIComponent("s1:" + i), { headers: { "content-type": "video/mp4", "x-duration-ms": files.length ? "10000" : "3000", origin: BASE }, data: files[i] || Buffer.from(CUT_MP4, "base64") }); if (!r.ok()) return "a clip wasn't taken: " + (await r.text()).slice(0, 200); }
      for (const f of require("node:fs").readdirSync(dir).filter((x) => x.endsWith(".sqlite") && x !== "metadata.sqlite")) {
        const { DatabaseSync } = require("node:sqlite"), d = new DatabaseSync(require("node:path").join(dir, f));
        d.exec("PRAGMA busy_timeout = 5000");
        try {
          const user = d.prepare("SELECT user_id AS u FROM v2_projects WHERE id = ?").get(id).u, arms = [0, -0.6, null, null, null, null, null, null, null, null, 0.5, 0, -0.5, 0, 1, 0, -1, 0, 1.6, -0.4, -1.6, -0.4, null, null, null, null];
          for (const i of [0, 1]) {
            const c = d.prepare("SELECT id, r2_key FROM film_clips WHERE project_id = ? AND block = ?").get(id, i);
            d.prepare("UPDATE film_clips SET credit = 'A', from_url = ?, licence = 'free', start_ms = 0, own_sound = 0 WHERE id = ?").run(V + (i + 1), c.id);
            d.prepare("INSERT INTO clip_poses (id, user_id, project_id, r2_key, from_s, poses, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)").run("m" + i + id, user, id, c.r2_key, JSON.stringify({ f: files.length ? 10 : 3, w: 1, c: [], p: [[at[i], i ? 0.8 : 0.9, 0.5, i ? 0.24 : 0.3, 0, ...arms]] }), Date.now());
          }
        } finally { d.close(); }
      }
      await go(BASE + "/p/" + id + "/film/match");
      const card = page.locator("[data-match]");
      if ((await card.count()) !== 1) return "matches on the page: " + (await card.count()) + " " + (await page.locator("#matches").innerText()).slice(0, 300);
      if (process.env.MATCH_SHOT) { await page.waitForTimeout(2500); await page.screenshot({ path: process.env.MATCH_SHOT, fullPage: true }); }
      await card.locator("[data-play]").click();
      await page.waitForFunction(() => document.querySelector("[data-stage]").dataset.playing === "two", null, { timeout: 15000 });
      if (!(await page.evaluate(() => { const o = document.querySelector("[data-one]"), t = document.querySelector("[data-two]"); return o.style.visibility === "hidden" && t.style.visibility === "visible"; }))) return "the second clip isn't what is seen after the cut";
      await page.waitForFunction(() => document.querySelector("[data-stage]").hidden, null, { timeout: 15000 });
      await Promise.all([page.waitForURL(/did=cut/), card.locator("button", { hasText: "Cut on it" }).click()]);
      if (!/The two clips meet on that moment now/.test(await page.locator("#matches").innerText())) return "it doesn't say it is done";
      const shots = await page.evaluate(async (p) => JSON.parse(new DOMParser().parseFromString(await (await fetch(p)).text(), "text/html").querySelector("script.film-play").textContent).shots, "/p/" + id + "/film");
      if (Math.abs(shots[0].clip.fromS + shots[0].dur - at[0]) > 0.06 || Math.abs(shots[1].clip.fromS - at[1]) > 0.06) return "they don't meet on it: " + JSON.stringify(shots.slice(0, 2).map((s) => [s.clip.fromS, s.dur]));
      if (!shots[1].clip.view) return "the second isn't framed on them";
      await Promise.all([page.waitForURL(/did=back/), page.locator("#matches button", { hasText: "Undo" }).click()]);
      return (await card.count()) === 1 || "put back, the match isn't there to make again";
    } finally { await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  /* HEARD AS A PHONE PLAYS IT (src/phone-speaker.ts): the speaker on the page keeps a voice and loses a deep note, what is played goes through it, and pressed again it is as it was. */
  await press("Hear it on a phone plays the video through a small speaker, which keeps the voice and loses the deep bass, and pressed again doesn't", async () => {
    const made = await page.request.post(BASE + "/film/new", { form: { title: "Presses, heard", claim: "", script: "# One\n\nThe grass held the soil.\n\nThen came the plow.\n\nThe wind took it.", told: "asis", asis: "1" }, maxRedirects: 0 }), id = (/\/p\/([^/]+)/.exec(made.headers()["location"] || "") || [])[1];
    await page.context().clearCookies({ name: "film_page_checks" });
    try {
    await go(BASE + "/p/" + id + "/film");
    const kept = await page.evaluate(async () => {
      const js = [...document.scripts].map((s) => s.textContent).find((t) => t.includes("const phoneChain = ")) || "", from = js.indexOf("const phoneChain = ");
      if (from < 0) return { bass: 9, why: location.pathname + " " + document.scripts.length };
      const make = new Function("const __name = (f) => f; " + js.slice(from, js.indexOf(";\nlet phoneOn", from)) + "; return [phoneChain, PHONE_HZ];");
      const level = async (f) => {
        const [chain, hz] = make(), ctx = new OfflineAudioContext(2, 48000, 48000), o = ctx.createOscillator(), c = chain(ctx, hz);
        o.frequency.value = f; o.connect(c.in); c.out.connect(ctx.destination); o.start();
        const d = (await ctx.startRendering()).getChannelData(0).slice(24000);
        return Math.sqrt(d.reduce((n, x) => n + x * x, 0) / d.length) / Math.SQRT1_2;
      };
      return { bass: await level(60), voice: await level(1000), mid: await level(2600) };
    });
    if (kept.bass > 0.01) return "the deep bass is still there: " + JSON.stringify(kept);
    if (kept.voice < 0.85 || kept.voice > 1.35) return "a voice isn't kept as it is: " + kept.voice;
    /* Every video and sound on the page, as it is played. */
    await page.evaluate(() => { window.__through = 0; const made = AudioContext.prototype.createMediaElementSource; AudioContext.prototype.createMediaElementSource = function (m) { window.__through++; return made.call(this, m); }; });
    const b = page.locator(".now-phone").first();
    await b.click();
    if ((await b.getAttribute("aria-pressed")) !== "true" || !/on$/.test(await b.textContent())) return "it doesn't say it is on";
    const through = await page.evaluate(async () => { const v = document.querySelector(".now-clip"), n = window.__through; const a = new Audio("/media/none.wav"); a.play().catch(() => {}); new Audio("https://example.com/x.mp3").play().catch(() => {}); return [window.__through - n, Boolean(v)]; });
    if (through[0] !== 1) return "what is played here goes through it, and what another site plays is left alone: " + through[0];
    await b.click();
    return (await b.getAttribute("aria-pressed")) === "false" || "pressed again, it stays on";
    } finally { await page.context().addCookies([{ name: "film_page_checks", value: "old", url: BASE }]); await page.request.post(BASE + "/api/projects/" + id + "/delete").catch(() => {}); }
  });

  await browser.close();
  if (bad.length) {
    console.log("\n✘ presses — " + bad.length + " didn't do what it is for:");
    for (const b of bad) console.log("    " + b);
    process.exit(1);
  }
  console.log("\n✔ presses — every press did what it is for, and no page threw");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
