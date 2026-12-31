/**
 * WHO MAKES A GENERATED PICTURE — doc 22 row 8, decided by the owner on 3 Dec
 * 2026: "a few of the best ones, on your own key; and for a default that
 * comes with a paid plan, a Cloudflare model, the best one it has."
 *
 *   cloudflare  FLUX.2 [dev] on Workers AI     ours — comes with a paid plan
 *   openai      GPT Image 2.6 (flare)          your key
 *   google      Nano Banana Pro (Gemini 3 Pro) your key
 *   bfl         FLUX.2 [pro], Black Forest Labs your key
 *
 * Picked from each maker's own documentation on that day (the ids and the
 * request shapes below are theirs, read then; `docs/handoff/13-DECISIONS.md`
 * has the links). Workers AI's catalogue had ten image models; FLUX.2 [dev]
 * is the full FLUX.2 model among them (the two "klein" models are its
 * faster, distilled versions), and Cloudflare says it is the slow one,
 * which a job can afford.
 *
 * ONE CAPABILITY, FOUR WIRES. Everything that wants a picture calls
 * `makePicture`, and nothing else speaks to a maker. What comes back is
 * closed the way a model's JSON is (CLAUDE.md, "an output that doesn't fit
 * fails visibly"): bytes that begin like a PNG, a JPEG or a WebP, or a
 * `PictureError` whose sentence a person can read. A maker's error body is
 * never passed on — it can quote the key.
 *
 * WHAT A GENERATED PICTURE MAY NOT HOLD (invariant 8) is in the prompt every
 * maker is sent, here, so no caller can leave it out: `picturePrompt` wraps
 * what the shot shows in the look chosen and two refusals — words or numbers
 * (graphics are code, never pixels), and a real person's likeness. A look
 * that isn't Photoreal also says it isn't a photograph, or a maker drifts. Whether a generated picture may sit over a
 * given line at all is src/pictures.ts's `allowed`, asked before this.
 *
 * WHAT IT COSTS. Ours is priced from Workers AI's own table: FLUX.2 [dev]
 * bills each 512×512 tile of output per step. On your key nothing of ours
 * is spent, and the cost is the maker's to say (Black Forest Labs does, in
 * credits; the others bill tokens we do not convert). A key that fails
 * never falls back to our bill — doc 10's rule for every own key.
 */

import type { Env } from "./env.ts";
import { PRICES } from "./usage.ts";
import { LOOK_DEFAULT, type Look } from "./picture-look.ts";

export const MAKERS = ["cloudflare", "openai", "google", "bfl"] as const;
export type Maker = (typeof MAKERS)[number];
/** The makers that run on the person's own key. */
export const KEYED = ["openai", "google", "bfl"] as const;
export type KeyedMaker = (typeof KEYED)[number];
export const isKeyed = (v: unknown): v is KeyedMaker => typeof v === "string" && (KEYED as readonly string[]).includes(v);

export const MAKER_TEXT: Record<Maker, { name: string; model: string; modelName: string; console: string }> = {
  cloudflare: { name: "Aldershot", model: "@cf/black-forest-labs/flux-2-dev", modelName: "FLUX.2 [dev]", console: "" },
  openai: { name: "OpenAI", model: "gpt-image-2.6-flare", modelName: "GPT Image 2.6", console: "the OpenAI platform" },
  google: { name: "Google", model: "gemini-3-pro-image", modelName: "Nano Banana Pro", console: "Google AI Studio" },
  bfl: { name: "Black Forest Labs", model: "flux-2-pro", modelName: "FLUX.2 [pro]", console: "the Black Forest Labs dashboard" },
};

/** Sixteen by nine, at the size each maker takes it. Every size divides by 16, which two of them require. */
export const PICTURE_W = 1024;
export const PICTURE_H = 576;
export const OPENAI_SIZE = "1536x864";

/** Steps asked of FLUX.2 [dev]. Said outright, never left to a default, because the price below is counted on it. */
export const CF_STEPS = 25;
/** Workers AI's price for FLUX.2 [dev]: neurons per 512×512 output tile, per step (its pricing page, 3 Dec 2026). */
export const CF_NEURONS_PER_TILE_STEP = 37.5;

/** What one of our pictures costs us, from the size and the steps asked for. */
export function cloudflareCost(width = PICTURE_W, height = PICTURE_H, steps = CF_STEPS): number {
  const tiles = (width * height) / (512 * 512);
  return ((tiles * steps * CF_NEURONS_PER_TILE_STEP) / 1000) * PRICES.usd_per_1k_neurons;
}

/* ── the prompt ─────────────────────────────────────────────────────────── */

/**
 * THE LOOKS (src/picture-look.ts), each as the one sentence a maker is
 * sent for it. Drawn is the look every picture had before there was a
 * choice, word for word, so a film nobody has changed makes what it made.
 * Five are ways of drawing. The sixth is a photograph's look (decision 210).
 */
export const LOOK_STYLE: Record<Look, string> = {
  drawn: "a flat, stylised editorial illustration — bold simple shapes, a limited palette, visible texture like a screen print or cut paper.",
  painted: "a painting — visible brush strokes in thick gouache or oil paint, soft edges, and a rich but limited palette.",
  clay: "modelled in clay — rounded, handmade plasticine shapes with thumb marks and soft even light, like a stop-motion set seen as an illustration.",
  paper: "cut paper — layered sheets of coloured paper with crisp cut edges and a thin shadow under each layer, like a paper collage.",
  abstract: "abstract — the idea shown as simple geometric shapes, lines and fields of colour, with nothing drawn literally.",
  photo: "a photograph — photorealistic, natural light, true colours, real materials and textures, and a real lens's depth of field.",
};

/** A look, and what a generated picture may never hold whatever its look. One place, sent to every maker. */
export const pictureLook = (look: Look = LOOK_DEFAULT): string =>
  `Style: ${LOOK_STYLE[look]} ` +
  (look === "photo" ? "" : "It must not look like a photograph or a film still. ") +
  "No words, letters, numbers, captions, logos or watermarks anywhere in the picture. " +
  (look === "photo" ? "No recognisable real person: anyone in it is an invented, anonymous person. " : "No recognisable real person: any figure is a simplified, anonymous shape. ") +
  "Wide 16:9 composition with one clear subject.";

/** The house look: what a picture is made to when nobody has chosen. */
export const PICTURE_LOOK = pictureLook();

/**
 * The same look for a picture that is to be wrapped on a ball (src/globe.ts):
 * everything the house look says, except how it is composed — it isn't a
 * scene with a subject, it is a surface.
 */
export const surfaceLook = (look: Look = LOOK_DEFAULT): string =>
  pictureLook(look).replace(
    "Wide 16:9 composition with one clear subject.",
    "The surface fills the whole rectangular frame, corner to corner: not an oval, not a circle, no border, no horizon, no sky, no stars, and the ball itself is not drawn.",
  );
export const SURFACE_LOOK = surfaceLook();

/** What a picture is for: a picture to look at, or the surface of a globe. */
export type PictureShape = "flat" | "globe";

/**
 * What a maker is sent for a shot: what it shows, in the plan's words,
 * inside the house look. For a globe it is asked for the surface, not the
 * thing: all of it, laid flat — once round from left to right, pole to pole
 * from top to bottom — because that is what `globeEngine` wraps.
 *
 * ITS WORDS WERE CHANGED BY WHAT CAME BACK (3 Dec, the live probe). Asked
 * for a surface "unwrapped like a world map", the model drew the world:
 * Mars came back as the Earth's continents in rust. And the Earth came back
 * as an oval on a white page. So it no longer says "world map", it says the
 * surface is this body's own and not the Earth's unless the Earth is what
 * was asked for, and it says the rectangle is filled corner to corner.
 */
export function picturePrompt(what: string, shape: PictureShape = "flat", look: Look = LOOK_DEFAULT): string {
  /* One line: a form sent as multipart rewrites line ends, and a prompt should arrive as it was written. */
  const shows = what.replace(/\s+/g, " ").trim().slice(0, 600).replace(/[.\s]+$/, "");
  if (shape === "globe") {
    return `A flat surface texture of the whole of this, in equirectangular projection: ${shows}. Left to right is once all the way round it; top to bottom is from its north pole to its south pole. Draw only its own surface as described — the Earth's continents and coastlines appear only if the Earth is what is described. ${surfaceLook(look)}`;
  }
  return `${shows}. ${pictureLook(look)}`;
}

/* ── what comes back ────────────────────────────────────────────────────── */

export type PictureMime = "image/png" | "image/jpeg" | "image/webp";

/** Which image a run of bytes is, by how it begins — never by what a maker's header says it is. */
export function sniff(bytes: Uint8Array): PictureMime | null {
  const at = (i: number, ...want: number[]) => want.every((b, k) => bytes[i + k] === b);
  if (bytes.length > 8 && at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (bytes.length > 3 && at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (bytes.length > 12 && at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

export interface PictureMade {
  bytes: Uint8Array;
  mime: PictureMime;
  maker: Maker;
  model: string;
  /** Who paid the maker. "user" is the person's own key: nothing of ours was spent. */
  paidBy: "us" | "user";
  /** What it cost in dollars, when that is known: ours always, theirs when the maker said. */
  costUsd: number | null;
}

/** A picture that wasn't made, with a sentence for the person. `retry` is whether asking again could help. */
export class PictureError extends Error {
  readonly says: string;
  readonly retry: boolean;
  constructor(says: string, retry = false) {
    super(says);
    this.name = "PictureError";
    this.says = says;
    this.retry = retry;
  }
}

function fromBase64(b64: unknown, who: string): Uint8Array {
  if (typeof b64 !== "string" || !b64) throw new PictureError(`${who} answered without a picture.`, true);
  try {
    const bin = atob(b64.replace(/^data:[^,]*,/, "").replace(/\s+/g, ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    throw new PictureError(`${who} sent back something that isn’t a picture.`, true);
  }
}

function made(bytes: Uint8Array, maker: Maker, paidBy: "us" | "user", costUsd: number | null): PictureMade {
  const mime = sniff(bytes);
  if (!mime) throw new PictureError(`${MAKER_TEXT[maker].name} sent back something that isn’t a picture.`, true);
  return { bytes, mime, maker, model: MAKER_TEXT[maker].model, paidBy, costUsd };
}

/** What a maker's refusal means, in a sentence, from its status alone. Its body is never repeated: it can quote the key. */
export function refusal(maker: KeyedMaker, status: number): PictureError {
  const who = MAKER_TEXT[maker].name;
  if (status === 401 || status === 403) return new PictureError(`${who} turned your key down. Check it in Settings.`);
  if (status === 402) return new PictureError(`Your ${who} account is out of credit. Add some in ${MAKER_TEXT[maker].console}.`);
  if (status === 429) return new PictureError(`${who} says your key is at its limit right now. Try again in a minute.`, true);
  if (status === 400 || status === 422) return new PictureError(`${who} wouldn’t make that picture. Describe it another way.`);
  if (status >= 500) return new PictureError(`${who} is having trouble right now. Try again in a minute.`, true);
  return new PictureError(`${who} didn’t make the picture.`, true);
}

/* ── the four wires ─────────────────────────────────────────────────────── */

/** The form Workers AI wants for FLUX.2 [dev]: multipart, even for a prompt alone. Shared with the live probe. */
export function cloudflareForm(prompt: string): FormData {
  const form = new FormData();
  form.append("prompt", prompt);
  form.append("width", String(PICTURE_W));
  form.append("height", String(PICTURE_H));
  form.append("steps", String(CF_STEPS));
  return form;
}

/** Reads Workers AI's answer: `{ image: "<base64>" }`, bare or under `result`. Shared with the live probe. */
export function readCloudflare(raw: unknown): Uint8Array {
  const o = (raw ?? {}) as { image?: unknown; result?: { image?: unknown } };
  return fromBase64(o.image ?? o.result?.image, "The picture model");
}

async function viaCloudflare(env: Pick<Env, "AI">, prompt: string): Promise<PictureMade> {
  /* The binding takes the form as a stream and its content type; a throwaway
     Request is how a FormData becomes both (Cloudflare's own example). */
  const req = new Request("https://form.invalid/", { method: "POST", body: cloudflareForm(prompt) });
  let raw: unknown;
  try {
    raw = await (env.AI as unknown as { run: (m: string, i: unknown) => Promise<unknown> }).run(MAKER_TEXT.cloudflare.model, {
      multipart: { body: req.body, contentType: req.headers.get("content-type") },
    });
  } catch {
    throw new PictureError("The picture model didn’t answer. Try again in a minute.", true);
  }
  return made(readCloudflare(raw), "cloudflare", "us", cloudflareCost());
}

async function viaOpenAI(prompt: string, key: string, fetchFn: typeof fetch): Promise<PictureMade> {
  const res = await fetchFn("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ model: MAKER_TEXT.openai.model, prompt, size: OPENAI_SIZE, quality: "medium", output_format: "jpeg", n: 1 }),
  });
  if (!res.ok) throw refusal("openai", res.status);
  const j = (await res.json().catch(() => null)) as { data?: Array<{ b64_json?: unknown }> } | null;
  return made(fromBase64(j?.data?.[0]?.b64_json, "OpenAI"), "openai", "user", null);
}

async function viaGoogle(prompt: string, key: string, fetchFn: typeof fetch): Promise<PictureMade> {
  const res = await fetchFn(`https://generativelanguage.googleapis.com/v1/models/${MAKER_TEXT.google.model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseFormat: { image: { aspectRatio: "16:9", imageSize: "1K" } } },
    }),
  });
  if (!res.ok) throw refusal("google", res.status);
  const j = (await res.json().catch(() => null)) as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: unknown } }> } }> } | null;
  /* Text parts can come back beside the picture; the picture is the part that carries data. */
  const part = j?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  return made(fromBase64(part?.inlineData?.data, "Google"), "google", "user", null);
}

/** How long Black Forest Labs is asked before a picture is called late, and how often. Its pictures take seconds. */
export const BFL_POLL_MS = 1500;
export const BFL_POLLS = 60;

async function viaBfl(prompt: string, key: string, fetchFn: typeof fetch, wait: (ms: number) => Promise<void>): Promise<PictureMade> {
  const res = await fetchFn("https://api.bfl.ai/v1/flux-2-pro", {
    method: "POST",
    headers: { "x-key": key, "content-type": "application/json" },
    body: JSON.stringify({ prompt, width: PICTURE_W, height: PICTURE_H, output_format: "jpeg" }),
  });
  if (!res.ok) throw refusal("bfl", res.status);
  const start = (await res.json().catch(() => null)) as { polling_url?: unknown; cost?: unknown } | null;
  const poll = typeof start?.polling_url === "string" ? start.polling_url : "";
  /* The address to ask is theirs to give, and the key goes with every ask — so it has to be theirs. */
  if (!/^https:\/\/([a-z0-9-]+\.)*bfl\.ai\//i.test(poll)) throw new PictureError("Black Forest Labs answered without a picture.", true);
  /* A credit is a cent (their pricing page). */
  const costUsd = Number.isFinite(Number(start?.cost)) && start?.cost !== null && start?.cost !== undefined ? Number(start.cost) / 100 : null;
  for (let i = 0; i < BFL_POLLS; i++) {
    await wait(BFL_POLL_MS);
    const r = await fetchFn(poll, { headers: { "x-key": key } });
    if (!r.ok) throw refusal("bfl", r.status);
    const j = (await r.json().catch(() => null)) as { status?: unknown; result?: { sample?: unknown } } | null;
    if (j?.status === "Ready") {
      const url = typeof j.result?.sample === "string" ? j.result.sample : "";
      if (!/^https:\/\//i.test(url)) throw new PictureError("Black Forest Labs answered without a picture.", true);
      /* A signed address, good for ten minutes, and it wants no key. */
      const img = await fetchFn(url);
      if (!img.ok) throw new PictureError("Black Forest Labs made the picture and it couldn’t be fetched. Try again.", true);
      return made(new Uint8Array(await img.arrayBuffer()), "bfl", "user", costUsd);
    }
    if (j?.status === "Error" || j?.status === "Failed") throw new PictureError("Black Forest Labs couldn’t make that picture. Try again, or describe it another way.", true);
    /* Their names for a picture refused for what it shows. */
    if (j?.status === "Request Moderated" || j?.status === "Content Moderated") throw new PictureError("Black Forest Labs wouldn’t make that picture. Describe it another way.");
  }
  throw new PictureError("Black Forest Labs took too long. Try again.", true);
}

/**
 * MAKE ONE PICTURE of what a shot shows. `maker` is who (src/maker-keys.ts,
 * `pictureMakerFor`, says which an account uses); `key` is the person's own
 * for a keyed maker. Throws a PictureError and nothing else: a network
 * failure on someone's key is said as that maker not answering.
 */
export async function makePicture(
  env: Pick<Env, "AI">,
  maker: Maker,
  what: string,
  opts: { key?: string; fetchFn?: typeof fetch; wait?: (ms: number) => Promise<void>; shape?: PictureShape; look?: Look } = {},
): Promise<PictureMade> {
  const prompt = picturePrompt(what, opts.shape ?? "flat", opts.look ?? LOOK_DEFAULT);
  if (!what.trim()) throw new PictureError("A picture needs to say what it shows.");
  if (maker === "cloudflare") return viaCloudflare(env, prompt);
  const key = (opts.key ?? "").trim();
  if (!key) throw new PictureError(`There’s no ${MAKER_TEXT[maker].name} key to make it with. Add one in Settings.`);
  const fetchFn = opts.fetchFn ?? fetch;
  const wait = opts.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  try {
    if (maker === "openai") return await viaOpenAI(prompt, key, fetchFn);
    if (maker === "google") return await viaGoogle(prompt, key, fetchFn);
    return await viaBfl(prompt, key, fetchFn, wait);
  } catch (e) {
    if (e instanceof PictureError) throw e;
    throw new PictureError(`${MAKER_TEXT[maker].name} didn’t answer. Try again in a minute.`, true);
  }
}
