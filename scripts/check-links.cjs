#!/usr/bin/env node
/**
 * EVERY LINK ON EVERY SURFACE LEADS SOMEWHERE.
 *
 * Home's project cards linked to /p/<id> for a day (22 Dec) and there was no
 * such route: every card answered "nothing at this address", and the owner
 * found it by pressing one. The walk counts links and reports one with no
 * address at all; nothing followed them.
 *
 * This reads every surface (scripts/surfaces.cjs), takes each address its
 * links point to inside the app, and asks for it. Not found, or an error,
 * fails. Left alone: addresses under /api/ and /media/ (files and actions,
 * which have their own tests), signing in and out, and anchors on the page.
 */
const { expand } = require("./surfaces.cjs");

const BASE = process.env.BASE || "http://localhost:8787";
const SKIP = /^\/(api|media|auth|assets|fetcher)\//;

(async () => {
  try { await fetch(BASE + "/api/health"); } catch {
    console.log("⚠ links — SKIPPED: no dev server at " + BASE + ".");
    process.exit(78);
  }
  const { urls } = await expand({ base: BASE, fetchJson: async (u) => (await fetch(u)).json() });
  const pages = [...new Set(urls)].filter((u) => !/[?&]play=/.test(u));
  /** Where each address was found, first. */
  const from = new Map();
  for (const u of pages) {
    const html = await fetch(BASE + u).then((r) => r.text()).catch(() => "");
    for (const m of html.matchAll(/<a\b[^>]*\shref="([^"#][^"]*)"/g)) {
      const href = m[1].replace(/&amp;/g, "&");
      if (!href.startsWith("/") || href.startsWith("//") || SKIP.test(href)) continue;
      const at = href.split("#")[0];
      if (!from.has(at)) from.set(at, u);
    }
  }
  if (from.size < 30) { console.log(`✘ links — only ${from.size} links found on ${pages.length} surfaces: the fixture isn't seeded.`); process.exit(1); }
  /** What an address answers: null when it leads somewhere. */
  const ask = async (href) => {
    try {
      const r = await fetch(BASE + href, { redirect: "follow", signal: AbortSignal.timeout(30000) });
      await r.arrayBuffer().catch(() => null);
      return r.status === 404 || r.status >= 500 ? `answers ${r.status}` : null;
    } catch (e) { return `didn't answer (${String(e).slice(0, 60)})`; }
  };
  const list = [...from], doubt = [];
  /* A few at a time: the dev server is one process. */
  for (let i = 0; i < list.length; i += 4) {
    await Promise.all(list.slice(i, i + 4).map(async ([href, on]) => { if (await ask(href)) doubt.push([href, on]); }));
  }
  /*
   * ASKED AGAIN, ALONE, BEFORE IT IS CALLED DEAD. Some addresses do
   * something when opened (a video's Edit opens a cut of it), and asked for
   * beside three others one of those answered not found once in a run and
   * never again. A link that leads nowhere does so every time.
   */
  const bad = [];
  for (const [href, on] of doubt) {
    await new Promise((r) => setTimeout(r, 1500));
    const says = await ask(href);
    if (says) bad.push(`${href} ${says} — linked from ${on}`);
  }
  if (bad.length) { console.log(`✘ links — ${bad.length} lead nowhere:\n    ${bad.join("\n    ")}`); process.exit(1); }
  console.log(`✔ links — ${from.size} addresses linked from ${pages.length} surfaces, every one answers`);
})();
