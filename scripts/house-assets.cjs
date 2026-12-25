#!/usr/bin/env node
/**
 * THE HOUSE'S FILES — what /house serves to the owner (src/materials.ts),
 * copied from where each is kept so there is one of each and it can't drift
 * (decision 12 is what two copies cost).
 *
 * wrangler runs this before it bundles, for `dev` and `deploy` alike
 * (wrangler.jsonc, build.command), so the copies are never committed:
 *
 *   design/canvas/*            → public/house/canvas/   the prototype's screens
 *   design/canvas/README.md    → public/house/canvas.json   their names and what each is
 *   design/Logo Print Sheet…   → public/house/sheet/    with the runtime it loads
 *   docs/handoff/13, 14, 15    → public/house/docs/     decisions, words, design language
 *
 * The logo files in public/house/logo/ are made once and committed: they are
 * the thing itself, not a copy of anything.
 *
 * Everything under /house goes to the Worker first (wrangler.jsonc,
 * run_worker_first), which serves it to the owner and to nobody else.
 */
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
/* HOUSE_OUT is for the test, which must not write in a tree other tests are copying. */
const out = process.env.HOUSE_OUT || path.join(root, "public", "house");
const aside = process.env.HOUSE_OUT ? path.dirname(out) : path.join(root, "node_modules");
/*
 * NOTHING IS EVER MISSING WHILE THIS RUNS. It cleared its folders and copied
 * them again, and wrangler runs it whenever it starts: a test copying the
 * tree at that moment found a file listed and gone, and a release stopped
 * (25 Dec 2026). A file already right is not touched, one that changed is
 * written beside its place and moved into it, and only what no longer
 * belongs is taken away, last.
 */
const kept = new Set();
const put = (to, bytes) => {
  kept.add(to);
  if (fs.existsSync(to) && fs.readFileSync(to).equals(bytes)) return;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const beside = path.join(aside, `.house-${process.pid}-${kept.size}`);
  fs.writeFileSync(beside, bytes);
  fs.renameSync(beside, to);
};
const copy = (from, to) => put(to, fs.readFileSync(from));

const canvas = path.join(root, "design", "canvas");
for (const f of fs.readdirSync(canvas)) if (/\.(html|js)$/.test(f)) copy(path.join(canvas, f), path.join(out, "canvas", f));

/* The canvas's own table of its screens: "| `File.dc.html`, `Other.dc.html` | What it is |". */
const screens = [];
for (const line of fs.readFileSync(path.join(canvas, "README.md"), "utf8").split("\n")) {
  const m = /^\|\s*(`[^|]+)\|\s*(.+?)\s*\|\s*$/.exec(line);
  if (!m) continue;
  const files = m[1].match(/`([^`]+\.dc\.html)`/g) ?? [];
  /* A row that names several files says one thing about all of them; said of one, it is said in the singular. */
  const what = files.length > 1 ? "An earlier screen the others still link to" : m[2].replace(/\*\*|`/g, "");
  for (const f of files) {
    const file = f.slice(1, -1);
    if (fs.existsSync(path.join(canvas, file))) screens.push({ file, name: file.replace(/\.dc\.html$/, ""), what });
  }
}
/* A screen the table doesn't name is still a screen. */
for (const f of fs.readdirSync(canvas).sort()) if (/\.dc\.html$/.test(f) && !screens.some((s) => s.file === f)) screens.push({ file: f, name: f.replace(/\.dc\.html$/, ""), what: "" });
if (!screens.length) throw new Error("design/canvas/README.md lists no screens: /house would show an empty canvas");
put(path.join(out, "canvas.json"), Buffer.from(JSON.stringify(screens, null, 1)));

const design = path.join(root, "design");
for (const f of ["Logo Print Sheet.dc.html", "support.js", "image-slot.js"]) copy(path.join(design, f), path.join(out, "sheet", f));

const docs = path.join(root, "docs", "handoff");
for (const [from, to] of [["13-DECISIONS.md", "decisions.md"], ["14-GLOSSARY.md", "words.md"], ["15-DESIGN-LANGUAGE.md", "design-language.md"]]) copy(path.join(docs, from), path.join(out, "docs", to));

for (const d of ["canvas", "sheet", "docs"]) for (const f of fs.readdirSync(path.join(out, d))) if (!kept.has(path.join(out, d, f))) fs.rmSync(path.join(out, d, f), { force: true });

console.log(`house: ${screens.length} screens, 3 documents, the print sheet`);
