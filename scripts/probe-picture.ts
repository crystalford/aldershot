/**
 * ASK THE LIVE PICTURE MODEL, FROM CI — ours, FLUX.2 [dev] on Workers AI
 * (src/picture-makers.ts), with the form the product sends and the reader
 * the product reads with. The sandbox the code is written in cannot reach
 * Workers AI; GitHub's runners can, with the deploy token.
 *
 * Three shots of the sample film, which is in this repository, and two
 * surfaces for a globe (src/globe.ts) — the Earth and Mars — asked for the
 * way a globe's shot asks. Prints for each: whether a picture came back,
 * what kind, how big, how long it took and what it cost by the product's
 * own sum. The pictures are kept as an artifact of the run, to be looked
 * at: whether a surface came back as a surface is a thing only an eye can
 * say. Nothing from production is read or printed.
 *
 * Run by pushing a branch named probe-picture/** (.github/workflows/
 * probe-picture.yml), or by hand from the Actions tab. About twelve cents.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { MAKER_TEXT, cloudflareCost, cloudflareForm, picturePrompt, readCloudflare, sniff } from "../src/picture-makers.ts";
import { sampleFilmPlan } from "../src/film-store.ts";
import { LOOK_DEFAULT, type Look } from "../src/picture-look.ts";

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
const asks: Array<{ what: string; shape: "flat" | "globe"; look?: Look }> = [
  ...plan.sections.flatMap((s) => s.blocks.filter((b) => b.picture.kind === "sketch").map((b) => b.picture.what)).slice(0, 3).map((what) => ({ what, shape: "flat" as const })),
  /* A globe's picture is its surface: asked for as the product asks, and named so it can be told apart in the artifact. */
  { what: "The Earth: blue oceans, green and tan continents, white ice at the poles", shape: "globe" },
  { what: "Mars: rust plains, dark basins, pale polar caps", shape: "globe" },
  /* One picture in each of the other four looks (src/picture-look.ts), the same subject each time, so what a look changes can be seen side by side — and whether any of them comes back looking like a photograph, which nothing in the build can tell. */
  ...(["painted", "clay", "paper", "abstract"] as const).map((look) => ({ what: "A lighthouse on a rocky headland at dusk, its beam crossing the sea", shape: "flat" as const, look })),
];
const shots = asks.map((a) => a.what);
mkdirSync("probe-pictures", { recursive: true });
let ok = 0;
for (const [i, what] of shots.entries()) {
  const t0 = Date.now();
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${MAKER_TEXT.cloudflare.model}`, {
    method: "POST",
    headers: { authorization: `Bearer ${TOKEN}` },
    body: cloudflareForm(picturePrompt(what, asks[i].shape, asks[i].look ?? LOOK_DEFAULT)),
  });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  const j = (await res.json().catch(() => null)) as { result?: unknown; errors?: unknown } | null;
  if (!res.ok || !j?.result) { console.log(`\n== ${i + 1}. HTTP ${res.status} after ${secs}s: ${JSON.stringify(j?.errors ?? j).slice(0, 300)}\n   ${what}`); continue; }
  try {
    const bytes = readCloudflare(j);
    const mime = sniff(bytes);
    if (!mime) { console.log(`\n== ${i + 1}. came back, and is not a picture (${bytes.length} bytes) after ${secs}s\n   ${what}`); continue; }
    const name = `probe-pictures/${asks[i].shape === "globe" ? "surface-" : asks[i].look ? `look-${asks[i].look}-` : ""}${i + 1}.${mime === "image/png" ? "png" : mime === "image/jpeg" ? "jpg" : "webp"}`;
    writeFileSync(name, bytes);
    ok += 1;
    console.log(`\n== ${i + 1}. ${mime} ${size(bytes)} · ${Math.round(bytes.length / 1024)} KB · ${secs}s · $${cloudflareCost().toFixed(4)} by our sum · ${name}\n   ${what}`);
  } catch (e) {
    console.log(`\n== ${i + 1}. unreadable after ${secs}s: ${e instanceof Error ? e.message : String(e)}\n   keys in the answer: ${Object.keys((j.result ?? {}) as object).join(", ")}\n   ${what}`);
  }
}
console.log(`\n${ok} of ${shots.length} pictures made.`);
process.exit(ok === shots.length ? 0 : 1);
