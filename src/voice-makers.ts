/**
 * WHO CAN READ A FILM'S LINES (decision 199): voices made on Aldershot's own
 * account (Deepgram's Aura 2, on Workers AI), or on the person's own
 * ElevenLabs key, where their own cloned voice is if they have one.
 *
 * One call a line, with the lines either side of it told to a maker that
 * reads in context, so a line doesn't start as if nothing came before.
 * What a maker says went wrong is told in words; the key is never in them.
 */
import type { Env } from "./env.ts";
import { TTS } from "./models.ts";

export const VOICE_MAKERS = ["aldershot", "elevenlabs"] as const;
export type VoiceMaker = (typeof VOICE_MAKERS)[number];
export interface Reader { maker: VoiceMaker; /** Its name at Aura, or its id at ElevenLabs. */ voice: string; name: string }
export interface VoiceOffered { id: string; name: string; /** Its own sample, where the maker has one. */ sample: string | null; mine: boolean }

/** Aura 2's English speakers offered: twelve of its forty, half of them women's voices and half men's. */
export const AURA = ["thalia", "andromeda", "helena", "luna", "athena", "cora", "apollo", "arcas", "orion", "zeus", "draco", "hermes"] as const;
export const nameOf = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1);
export const FIRST_READER: Reader = { maker: "aldershot", voice: "thalia", name: "Thalia" };
/** Workers AI's price for Aura 2, a thousand characters (its model page, 30 Dec 2026). */
export const AURA_USD_PER_K = 0.03;
export const auraCost = (chars: number): number => (chars / 1000) * AURA_USD_PER_K;

export const ELEVEN_API = "https://api.elevenlabs.io/v1", ELEVEN_MODEL = "eleven_v4";
export class VoiceError extends Error { /** Nothing else will work either: the key, or its credit. */ stop: boolean; constructor(says: string, stop = false) { super(says); this.stop = stop; } }
export const ELEVEN_SAYS = {
  refused: "ElevenLabs turned your key down. Check it in Settings, under Connections. It has to be allowed to read voices and make speech.",
  empty: "Your ElevenLabs account has run out of credits. Add some there, then go on from where this stopped.",
  gone: "That voice isn’t in your ElevenLabs account any more. Choose another.",
  busy: "ElevenLabs is busy. Try again in a minute.",
  silent: "The voice didn’t come back. Try again in a minute.",
} as const;

const whyEleven = async (r: Response): Promise<VoiceError> => {
  const t = (await r.text().catch(() => "")).slice(0, 2000);
  if (/quota_exceeded|insufficient_credits|payment_required/i.test(t) || r.status === 402) return new VoiceError(ELEVEN_SAYS.empty, true);
  if (r.status === 401 || r.status === 403) return new VoiceError(ELEVEN_SAYS.refused, true);
  if (r.status === 404 || /voice_not_found/i.test(t)) return new VoiceError(ELEVEN_SAYS.gone, true);
  return new VoiceError(r.status === 429 ? ELEVEN_SAYS.busy : ELEVEN_SAYS.silent);
};

/** The voices in their ElevenLabs account, their own clones first. */
export async function elevenVoices(key: string, f: typeof fetch = fetch): Promise<VoiceOffered[]> {
  let r: Response;
  try { r = await f(`${ELEVEN_API}/voices`, { headers: { "xi-api-key": key }, signal: AbortSignal.timeout(10_000) }); } catch { throw new VoiceError(ELEVEN_SAYS.busy); }
  if (!r.ok) throw await whyEleven(r);
  const j = (await r.json()) as { voices?: Array<{ voice_id?: unknown; name?: unknown; preview_url?: unknown; category?: unknown }> };
  return (j.voices ?? []).flatMap((v) => (typeof v.voice_id === "string" && /^[\w-]{6,60}$/.test(v.voice_id) && typeof v.name === "string" ? [{ id: v.voice_id, name: v.name.slice(0, 80), sample: typeof v.preview_url === "string" && /^https:\/\//.test(v.preview_url) ? v.preview_url : null, mine: v.category === "cloned" || v.category === "professional" || v.category === "generated" }] : [])).sort((a, b) => Number(b.mine) - Number(a.mine));
}

export interface Spoken { bytes: Uint8Array; mime: string; ext: string; /** What it cost us: nothing on their own key. */ usd: number }
/** One line, said. `before` and `after` are what is read either side of it. */
export async function speak(env: Pick<Env, "AI">, reader: Pick<Reader, "maker" | "voice">, text: string, o: { key?: string | null; before?: string; after?: string; f?: typeof fetch; wait?: (ms: number) => Promise<unknown> } = {}): Promise<Spoken> {
  if (reader.maker === "elevenlabs") {
    if (!o.key) throw new VoiceError(ELEVEN_SAYS.refused, true);
    let r: Response;
    try {
      r = await (o.f ?? fetch)(`${ELEVEN_API}/text-to-speech/${encodeURIComponent(reader.voice)}?output_format=mp3_44100_128`, { method: "POST", headers: { "xi-api-key": o.key, "content-type": "application/json" }, body: JSON.stringify({ text, model_id: ELEVEN_MODEL, ...(o.before ? { previous_text: o.before.slice(-500) } : {}), ...(o.after ? { next_text: o.after.slice(0, 500) } : {}) }), signal: AbortSignal.timeout(90_000) });
    } catch { throw new VoiceError(ELEVEN_SAYS.silent); }
    if (!r.ok) throw await whyEleven(r);
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (!bytes.byteLength) throw new VoiceError(ELEVEN_SAYS.silent);
    return { bytes, mime: "audio/mpeg", ext: "mp3", usd: 0 };
  }
  /* This model answers "3043" when it is asked too quickly, so the waits are in seconds (measured on the cut's own voice button). */
  const wait = o.wait ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  for (let attempt = 0; ; attempt++) {
    try {
      const bytes = await bytesOf(await env.AI.run(TTS.id as never, { text, speaker: reader.voice, encoding: "linear16", container: "wav" } as never));
      if (!bytes.byteLength) throw new Error("nothing came back");
      return { bytes, mime: "audio/wav", ext: "wav", usd: auraCost(text.length) };
    } catch (e) {
      if (attempt >= 3) { console.error("[voice] the line wasn't said", e instanceof Error ? e.message : e); throw new VoiceError(ELEVEN_SAYS.silent); }
      await wait([1000, 3000, 6000][attempt]);
    }
  }
}
async function bytesOf(out: unknown): Promise<Uint8Array> {
  if (out instanceof ArrayBuffer) return new Uint8Array(out);
  if (out && typeof out === "object" && "audio" in out && typeof out.audio === "string") return Uint8Array.from(atob(out.audio), (c) => c.charCodeAt(0));
  return new Uint8Array(await new Response(out as ReadableStream).arrayBuffer());
}
