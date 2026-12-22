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
  const bad = [];
  const list = [...from];
  /* A few at a time: the dev server is one process. */
  for (let i = 0; i < list.length; i += 6) {
    await Promise.all(list.slice(i, i + 6).map(async ([href, on]) => {
      try {
        const r = await fetch(BASE + href, { redirect: "follow", signal: AbortSignal.timeout(30000) });
        if (r.status === 404 || r.status >= 500) bad.push(`${href} answers ${r.status} — linked from ${on}`);
        await r.arrayBuffer().catch(() => null);
      } catch (e) { bad.push(`${href} didn't answer (${String(e).slice(0, 60)}) — linked from ${on}`); }
    }));
  }
  if (bad.length) { console.log(`✘ links — ${bad.length} lead nowhere:\n    ${bad.join("\n    ")}`); process.exit(1); }
  console.log(`✔ links — ${from.size} addresses linked from ${pages.length} surfaces, every one answers`);
})();
