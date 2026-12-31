/**
 * WHERE SOME WORDS ARE ON A PAGE (src/page-words.ts, decision 203).
 *
 * The page is read by Tesseract, on our own machine, and the words asked for
 * are looked for in what it read, in order. Old type and bad scans are misread
 * in places, so a word one letter out is the word, and a few of them may be
 * missing; more than that and they aren't on the page, which is said.
 */
import { spawn } from "node:child_process";
import { near, wordsOf } from "./names.mjs";

/** How wide the page is made before it is read: small type is misread small. */
export const PAGE_WIDE = 2600;
/** How many of the words have to be there. */
export const THERE = 0.72;

const plain = (t) => String(t).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ſ/g, "s").replace(/[^\p{L}\p{N}]+/gu, "");
const same = (a, b) => a === b || (a.length >= 4 && near(a, b)) || (a.length >= 8 && b.length >= 8 && (a.startsWith(b.slice(0, 6)) && a.endsWith(b.slice(-2))));

/**
 * The lines the words are on, each as left, top, right and bottom in parts of
 * the page, and how many of them were found; or null when they aren't on it.
 */
export function onPage(words, say) {
  const want = String(say).split(/\s+/).map(plain).filter(Boolean), page = [];
  /* A word broken over the end of a line is one word, on both lines. */
  for (let i = 0; i < words.length; i++) {
    const w = words[i], next = words[i + 1];
    if (/[-‐¬]$/.test(w.t) && next && next.line !== w.line) { page.push({ p: plain(w.t) + plain(next.t), at: [i, i + 1] }); i++; }
    else if (plain(w.t)) page.push({ p: plain(w.t), at: [i] });
  }
  if (!want.length || !page.length) return null;
  let best = null;
  for (let i = 0; i < page.length; i++) {
    /* It can start on the second word, when the first was misread. */
    const from = same(page[i].p, want[0]) ? 0 : want.length > 3 && same(page[i].p, want[1]) ? 1 : -1;
    if (from < 0) continue;
    const hits = [i];
    let at = i;
    for (let k = from + 1; k < want.length; k++) {
      for (let j = at + 1; j <= Math.min(page.length - 1, at + 3); j++) if (same(page[j].p, want[k])) { hits.push(j); at = j; break; }
    }
    const share = hits.length / want.length, wide = hits.at(-1) - i + 1;
    if (!best || share > best.share || (share === best.share && wide < best.wide)) best = { share, wide, from: i, to: hits.at(-1) };
  }
  /* Of a few words, nearly all have to be there: two in three of "not of all" is on every page. */
  if (!best || best.share < (want.length <= 4 ? 0.99 : THERE)) return null;
  const lines = new Map();
  for (let j = best.from; j <= best.to; j++) for (const n of page[j].at) {
    const { line, box } = words[n], b = lines.get(line);
    lines.set(line, b ? [Math.min(b[0], box[0]), Math.min(b[1], box[1]), Math.max(b[2], box[2]), Math.max(b[3], box[3])] : [...box]);
  }
  return { lines: [...lines.values()].map((b) => b.map((n) => Math.round(n * 10000) / 10000)), share: Math.round(best.share * 100) / 100 };
}

const run = (bin, args, env) => new Promise((resolve, reject) => {
  const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  let out = "", err = "";
  const timer = setTimeout(() => { try { p.kill("SIGKILL"); } catch {} }, 100_000);
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
  p.on("error", (e) => { clearTimeout(timer); reject(e); });
  p.on("exit", (code) => { clearTimeout(timer); code === 0 ? resolve({ out, err }) : reject(new Error(err.trim().slice(-300) || `${bin} stopped (${code})`)); });
});
const sizeOf = async (file) => { const { out } = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file]); return out.trim().split(",").slice(0, 2).map(Number); };

/** `src` is the page on disk; `dir` somewhere of its own to work in. Answers how big the page is, and the lines, or none. */
export async function pageWords(src, say, dir) {
  const [w, h] = await sizeOf(src);
  if (!(w > 0 && h > 0)) throw new Error("the page couldn't be opened");
  const big = `${dir}/page.png`, wide = Math.max(w, PAGE_WIDE), tall = Math.round((h * wide) / w);
  await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-i", src, "-frames:v", "1", "-vf", `scale=${wide}:${tall}:flags=lanczos,format=gray`, "-y", big]);
  /* As a page of paragraphs first; then as words wherever they are, for a poster or a screen. */
  for (const psm of ["3", "11"]) {
    const { out } = await run(process.env.TESSERACT || "tesseract", [big, "-", "--psm", psm, "-l", "eng", "tsv"], { OMP_THREAD_LIMIT: "2" }), got = onPage(wordsOf(out, wide, tall), say);
    if (got) return { w, h, ...got };
  }
  return { w, h, lines: [] };
}
