/**
 * INTEGRATIONS: EACH PERSON'S OWN KEYS, ONE PLACE (the upgrade list's tenth
 * swing; the owner's call that every outside service is connected per
 * person, in their own account, and that the site pays for none of them).
 *
 * Claude's key (src/own-key.ts) and the picture makers' (src/maker-keys.ts)
 * already live in `own_keys`, one row a provider, sealed. Pixabay joins them
 * here the same way. And every key that is on can be tested again from the
 * page: a key that worked when it was saved can run out of credit or be
 * revoked later, and "Test it" says which, in the provider's own terms,
 * without saving or changing anything.
 */
import type { Env } from "./env.ts";
import { open, seal } from "./secretbox.ts";
import { checkKey } from "./own-key.ts";
import { checkMakerKey } from "./maker-keys.ts";
import { isKeyed } from "./picture-makers.ts";
import { ulid } from "./id.ts";

export const SERVICES = ["pixabay", "elevenlabs"] as const;
export type Service = (typeof SERVICES)[number];
export const isService = (v: unknown): v is Service => typeof v === "string" && (SERVICES as readonly string[]).includes(v);

/** Everything with a key that "Test it" can check. */
export type Testable = "anthropic" | "openai" | "google" | "bfl" | Service;
export const isTestable = (v: unknown): v is Testable => v === "anthropic" || isKeyed(v) || isService(v);

export interface ServiceCheck {
  ok: boolean;
  /** Carried across a redirect; the sentence comes back from `serviceSays`. */
  code: "ok" | "empty" | "shape" | "refused" | "unreached" | "off";
  says: string;
}

const PIXABAY_SAYS: Record<ServiceCheck["code"], string> = {
  ok: "It works. Pixabay’s photos and videos are offered for your shots now.",
  empty: "Paste your key first.",
  shape: "That doesn’t look like a Pixabay key. It’s a long run of numbers, a dash, then letters and numbers.",
  refused: "Pixabay doesn’t recognise that key.",
  unreached: "Pixabay couldn’t be asked about that key just now, so it wasn’t saved. Try again in a minute.",
  off: "Your Pixabay key is off.",
};

const ELEVENLABS_SAYS: Record<ServiceCheck["code"], string> = {
  ok: "It works. Your ElevenLabs voices can read your videos now.",
  empty: "Paste your key first.",
  shape: "That doesn’t look like an ElevenLabs key. It’s one long run of letters and numbers, usually starting with sk_.",
  refused: "ElevenLabs turned that key down. Check that it is allowed to read voices and make speech.",
  unreached: "ElevenLabs couldn’t be asked about that key just now, so it wasn’t saved. Try again in a minute.",
  off: "Your ElevenLabs key is off.",
};
export const serviceSays = (s: Service, code: string): string | null => ((s === "pixabay" ? PIXABAY_SAYS : ELEVENLABS_SAYS) as Record<string, string>)[code] ?? null;
/** Ask ElevenLabs for the account's voices, which costs nothing and is what the film's page needs of it. */
export async function checkElevenLabs(key: string, fetchFn: typeof fetch = fetch): Promise<ServiceCheck> {
  const k = key.trim(), at = (code: ServiceCheck["code"]): ServiceCheck => ({ ok: code === "ok", code, says: ELEVENLABS_SAYS[code] });
  if (!k) return at("empty");
  if (!/^(?:sk_)?[a-z0-9]{24,100}$/i.test(k)) return at("shape");
  let res: Response;
  try { res = await fetchFn("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": k }, signal: AbortSignal.timeout(8000) }); } catch { return at("unreached"); }
  return at(res.ok || res.status === 429 ? "ok" : res.status === 400 || res.status === 401 || res.status === 403 ? "refused" : "unreached");
}
const checkService = (s: Service, key: string, f: typeof fetch): Promise<ServiceCheck> => (s === "pixabay" ? checkPixabay(key, f) : checkElevenLabs(key, f));

/** Pixabay keys look like 12345678-0a1b2c3d4e5f6a7b8c9d0e1f2: digits, a dash, then hex. */
export const PIXABAY_SHAPE = /^\d{5,12}-[0-9a-f]{16,40}$/i;

/** Ask Pixabay about the key once: a one-result search costs nothing and answers only to a real key. */
export async function checkPixabay(key: string, fetchFn: typeof fetch = fetch): Promise<ServiceCheck> {
  const k = key.trim();
  const at = (code: ServiceCheck["code"]): ServiceCheck => ({ ok: code === "ok", code, says: PIXABAY_SAYS[code] });
  if (!k) return at("empty");
  if (!PIXABAY_SHAPE.test(k)) return at("shape");
  let res: Response;
  try {
    res = await fetchFn(`https://pixabay.com/api/?key=${encodeURIComponent(k)}&q=film&per_page=3`, { signal: AbortSignal.timeout(8000) });
  } catch {
    return at("unreached");
  }
  if (res.ok) return at("ok");
  /* Pixabay answers a key it doesn't know with 400 "Invalid or missing API key". At its limit (429) is a key that works. */
  if (res.status === 429) return at("ok");
  if (res.status === 400 || res.status === 401 || res.status === 403) return at("refused");
  return at("unreached");
}

interface Row {
  key_sealed: string;
  tail: string;
}

async function latest(db: D1Database, userId: string, provider: string): Promise<Row | null> {
  return db
    .prepare("SELECT key_sealed, tail FROM own_keys WHERE user_id = ? AND provider = ? AND removed_at IS NULL ORDER BY created_at DESC, rowid DESC LIMIT 1")
    .bind(userId, provider)
    .first<Row>();
}

/** A service's key as Settings shows it: the last four, and whether it can still be opened. */
export async function serviceKeyShown(env: Env, userId: string, s: Service): Promise<{ tail: string; unreadable: boolean } | null> {
  const r = await latest(env.DB, userId, s).catch(() => null);
  if (!r) return null;
  return { tail: r.tail, unreadable: (await open(env, r.key_sealed)) === null };
}

/** The key itself, for the work that uses it (src/stock-pixabay.ts). Null when there is none, or it can't be opened. */
export async function serviceKey(env: Env, userId: string, s: Service): Promise<string | null> {
  const r = await latest(env.DB, userId, s).catch(() => null);
  return r ? open(env, r.key_sealed) : null;
}

export async function removeServiceKey(db: D1Database, userId: string, s: Service, now = Date.now()): Promise<boolean> {
  const out = await db.prepare("UPDATE own_keys SET key_sealed = '', removed_at = ? WHERE user_id = ? AND provider = ? AND removed_at IS NULL").bind(now, userId, s).run();
  return (out.meta?.changes ?? 0) > 0;
}

/** Check a key and, when it works, save it in place of the last. Nothing is written for a key that doesn't. */
export async function saveServiceKey(env: Env, userId: string, s: Service, key: string, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<ServiceCheck> {
  const checked = await checkService(s, key, fetchFn);
  if (!checked.ok) return checked;
  const k = key.trim();
  await removeServiceKey(env.DB, userId, s, now);
  await env.DB
    .prepare("INSERT INTO own_keys (id, user_id, provider, key_sealed, tail, per_minute, created_at, removed_at) VALUES (?, ?, ?, ?, ?, NULL, ?, NULL)")
    .bind(ulid(now), userId, s, await seal(env, k), k.slice(-4), now)
    .run();
  return checked;
}

/**
 * TEST IT: the key that is on, asked again, as it was asked when it was
 * saved. Nothing is saved or taken off; what it says is what the provider
 * said now. A key that can't be opened any more says to save it again.
 */
export async function testKey(env: Env, userId: string, which: Testable, fetchFn: typeof fetch = fetch): Promise<{ ok: boolean; says: string }> {
  const r = await latest(env.DB, userId, which).catch(() => null);
  if (!r) return { ok: false, says: "There’s no key on to test." };
  const key = await open(env, r.key_sealed);
  if (!key) return { ok: false, says: "That key can’t be read any more. Save it again." };
  if (which === "anthropic") return checkKey(key, fetchFn);
  if (isKeyed(which)) return checkMakerKey(which, key, fetchFn);
  return checkService(which, key, fetchFn);
}
