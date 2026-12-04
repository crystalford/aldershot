/**
 * ASK THE LIVE PICTURE MODEL, FROM CI — ours, FLUX.2 [dev] on Workers AI
 * (src/picture-makers.ts), with the form the product sends and the reader
 * the product reads with. The sandbox the code is written in cannot reach
 * Workers AI; GitHub's runners can, with the deploy token.
 *
 * Three shots of the sample film, which is in this repository. Prints for
 * each: whether a picture came back, what kind, how big, how long it took
 * and what it cost by the product's own sum. The pictures are kept as an
 * artifact of the run, to be looked at. Nothing from production is read or
 * printed.
 *
 * Run by pushing a branch named probe-picture/** (.github/workflows/
 * probe-picture.yml), or by hand from the Actions tab. About seven cents.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { MAKER_TEXT, cloudflareCost, cloudflareForm, picturePrompt, readCloudflare, sniff } from "../src/picture-makers.ts";
import { sampleFilmPlan } from "../src/film-store.ts";

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID, TOKEN = process.env.CLOUDFLARE_API_TOKEN;
if (!ACCOUNT || !TOKEN) { console.log("no Cloudflare credentials in this run"); process.exit(1); }

/** Width and height from a PNG's header or a JPEG's frame marker. */
function size(b: Uint8Array): string {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] === 0x89) return `${v.getUint32(16)}x${v.getUint32(20)}`;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) break;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return `${v.getUint16(i + 7)}x${v.getUint16(i + 5)}`;
    i += 2 + v.getUint16(i + 2);
  }
  return "?";
}

const plan = sampleFilmPlan();
/* Shots a picture could be generated for: drawn ones, which carry no claim's proof. */
const shots = plan.sections.flatMap((s) => s.blocks.filter((b) => b.picture.kind === "sketch").map((b) => b.picture.what)).slice(0, 3);
mkdirSync("probe-pictures", { recursive: true });
let ok = 0;
for (const [i, what] of shots.entries()) {
  const t0 = Date.now();
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${MAKER_TEXT.cloudflare.model}`, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}` },
    body: cloudflareForm(picturePrompt(what)),
  });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const j = (await res.json().catch(() => null)) as { result?: unknown; errors?: unknown } | null;
  if (!res.ok || !j?.result) { console.log(`\n== ${i + 1}. HTTP ${res.status} after ${secs}s: ${JSON.stringify(j?.errors ?? j).slice(0, 300)}\n   ${what}`); continue; }
  try {
    const bytes = readCloudflare(j);
    const mime = sniff(bytes);
    if (!mime) { console.log(`\n== ${i + 1}. came back, and is not a picture (${bytes.length} bytes) after ${secs}s\n   ${what}`); continue; }
    const name = `probe-pictures/${i + 1}.${mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "webp"}`;
    writeFileSync(name, bytes);
    ok += 1;
    console.log(`\n== ${i + 1}. ${mime} ${size(bytes)} · ${Math.round(bytes.length / 1024)} KB · ${secs}s · $${cloudflareCost().toFixed(4)} by our sum · ${name}\n   ${what}`);
  } catch (e) {
    console.log(`\n== ${i + 1}. unreadable after ${secs}s: ${e instanceof Error ? e.message : String(e)}\n   keys in the answer: ${Object.keys((j.result ?? {}) as object).join(", ")}\n   ${what}`);
  }
}
console.log(`\n${ok} of ${shots.length} pictures made.`);
process.exit(ok === shots.length ? 0 : 1);
