/**
 * YOUR OWN KEY FOR A PICTURE MAKER — OpenAI, Google or Black Forest Labs
 * (src/picture-makers.ts). The same rules as the Anthropic key beside it in
 * Settings (src/own-key.ts, doc 10 §BYOK): checked before it is saved,
 * sealed at rest, shown only as its last four characters, wiped when it is
 * taken off, and a key that fails never falls back to our bill.
 *
 * ONE KEY PER MAKER, in the table the Anthropic key already lives in
 * (`own_keys`, by `provider`). They are separate credentials for separate
 * jobs: taking one off leaves the others.
 *
 * CHECKED WITHOUT MAKING A PICTURE. Each maker has a call that costs
 * nothing and answers only to a real key — OpenAI and Google list their
 * models, Black Forest Labs reports the account's credits. Where a maker
 * answers in a way that settles nothing (not found, a timeout), the key is
 * NOT saved and the sentence says the maker couldn't be asked: a key saved
 * unchecked is a failure found later, in the middle of a film.
 *
 * WHO MAKES AN ACCOUNT'S PICTURES (`pictureMakerFor`), in order: the keyed
 * maker whose key was connected last; else ours, when the plan is a paid
 * one; else nobody, with a sentence saying the two ways to get one.
 */

import type { Env } from "./env.ts";
import { ulid } from "./id.ts";
import { isPaid } from "./plans.ts";
import { open, seal } from "./secretbox.ts";
import { KEYED, MAKER_TEXT, type KeyedMaker, type Maker } from "./picture-makers.ts";

export interface MakerKeyCheck {
  ok: boolean;
  /** A sentence for the person. */
  says: string;
  /** A short name for that sentence, to carry it across a redirect. */
  code: "ok" | "empty" | "shape" | "refused" | "credit" | "unreached";
}

/** "OpenAI’s", "Black Forest Labs’". */
const of = (maker: KeyedMaker) => (MAKER_TEXT[maker].name.endsWith("s") ? `${MAKER_TEXT[maker].name}’` : `${MAKER_TEXT[maker].name}’s`);
/** "an OpenAI key", "a Google key". */
const aKey = (maker: KeyedMaker) => `${/^[AEIOU]/.test(MAKER_TEXT[maker].name) ? "an" : "a"} ${MAKER_TEXT[maker].name} key`;

/** What a key of each maker's looks like, loosely: enough to catch a key pasted into the wrong box. */
const SHAPE: Record<KeyedMaker, { test: RegExp; looks: string }> = {
  openai: { test: /^sk-[A-Za-z0-9_-]{20,}$/, looks: "They start sk-." },
  google: { test: /^[A-Za-z0-9_-]{30,}$/, looks: "It’s a long run of letters and numbers, usually starting AIza." },
  bfl: { test: /^[A-Za-z0-9_-]{20,}$/, looks: "It’s a long run of letters, numbers and dashes." },
};

export function makerKeyShape(maker: KeyedMaker, key: string): MakerKeyCheck | null {
  const k = key.trim();
  if (!k) return { ok: false, code: "empty", says: "Paste your key first." };
  /* The commonest mistake: the Anthropic key, or another maker's, in this box. */
  if (!SHAPE[maker].test.test(k) || (maker !== "openai" && k.startsWith("sk-"))) {
    return { ok: false, code: "shape", says: `That doesn’t look like ${aKey(maker)}. ${SHAPE[maker].looks}` };
  }
  return null;
}

/** The call that costs nothing and answers only to a real key. */
const PROBE: Record<KeyedMaker, (key: string) => { url: string; headers: Record<string, string> }> = {
  openai: (key) => ({ url: "https://api.openai.com/v1/models", headers: { authorization: `Bearer ${key}` } }),
  google: (key) => ({ url: "https://generativelanguage.googleapis.com/v1/models", headers: { "x-goog-api-key": key } }),
  bfl: (key) => ({ url: "https://api.bfl.ai/v1/credits", headers: { "x-key": key } }),
};

/** Ask the maker about the key, once, and say what happened. `fetchFn` is the network, passed in for tests. */
export async function checkMakerKey(maker: KeyedMaker, key: string, fetchFn: typeof fetch = fetch): Promise<MakerKeyCheck> {
  const bad = makerKeyShape(maker, key);
  if (bad) return bad;
  const who = MAKER_TEXT[maker].name;
  const unreached: MakerKeyCheck = { ok: false, code: "unreached", says: `${who} couldn’t be asked about that key just now, so it wasn’t saved. Try again in a minute.` };
  let res: Response;
  try {
    const p = PROBE[maker](key.trim());
    res = await fetchFn(p.url, { headers: p.headers });
  } catch {
    return unreached;
  }
  if (res.ok) return { ok: true, code: "ok", says: `It works. Generated pictures are made by ${of(maker)} ${MAKER_TEXT[maker].modelName} on your key now.` };
  /* At its limit is still a key that works. */
  if (res.status === 429) return { ok: true, code: "ok", says: `It works, and it’s at its limit right now. Generated pictures are made by ${of(maker)} ${MAKER_TEXT[maker].modelName} on your key.` };
  if (res.status === 402) return { ok: false, code: "credit", says: `That key’s ${who} account has no credit. Add some in ${MAKER_TEXT[maker].console}, then save it again.` };
  /* Google answers a key it doesn't know with 400. */
  if (res.status === 401 || res.status === 403 || (maker === "google" && res.status === 400)) {
    return { ok: false, code: "refused", says: `${who} doesn’t recognise that key.` };
  }
  return unreached;
}

/** The sentence for a code, when all that crossed a redirect is the code. */
export function makerKeySays(maker: KeyedMaker, code: string): string | null {
  const who = MAKER_TEXT[maker].name;
  if (code === "ok") return `It works. Generated pictures are made by ${of(maker)} ${MAKER_TEXT[maker].modelName} on your key now.`;
  if (code === "empty") return "Paste your key first.";
  if (code === "shape") return `That doesn’t look like ${aKey(maker)}. ${SHAPE[maker].looks}`;
  if (code === "refused") return `${who} doesn’t recognise that key.`;
  if (code === "credit") return `That key’s ${who} account has no credit. Add some in ${MAKER_TEXT[maker].console}, then save it again.`;
  if (code === "unreached") return `${who} couldn’t be asked about that key just now, so it wasn’t saved. Try again in a minute.`;
  if (code === "off") return `Your ${who} key is off.`;
  return null;
}

// ── stored ───────────────────────────────────────────────────────────────

export interface MakerKey {
  maker: KeyedMaker;
  /** The last four characters, which is all that is ever shown. */
  tail: string;
  /** Saved under a secret this deployment can no longer open: it has to be saved again. */
  unreadable: boolean;
  at: number;
}

interface Row {
  provider: string;
  key_sealed: string;
  tail: string;
  created_at: number;
}

/** The newest key that is still on, per maker. */
async function rows(db: D1Database, userId: string): Promise<Row[]> {
  const marks = KEYED.map(() => "?").join(",");
  const { results } = await db
    .prepare(`SELECT provider, key_sealed, tail, created_at FROM own_keys WHERE user_id = ? AND removed_at IS NULL AND provider IN (${marks}) ORDER BY created_at DESC, rowid DESC`)
    .bind(userId, ...KEYED)
    .all<Row>();
  const seen = new Set<string>();
  return (results ?? []).filter((r) => (seen.has(r.provider) ? false : (seen.add(r.provider), true)));
}

/** The picture keys this account has connected, newest first, as Settings shows them. */
export async function makerKeys(env: Env, userId: string): Promise<MakerKey[]> {
  const got = await rows(env.DB, userId).catch(() => [] as Row[]);
  return Promise.all(got.map(async (r) => ({ maker: r.provider as KeyedMaker, tail: r.tail, at: r.created_at, unreadable: (await open(env, r.key_sealed)) === null })));
}

/** Take one maker's key off. The secret is wiped; the row says when. True when there was one. */
export async function removeMakerKey(db: D1Database, userId: string, maker: KeyedMaker, now = Date.now()): Promise<boolean> {
  const out = await db
    .prepare("UPDATE own_keys SET key_sealed = '', removed_at = ? WHERE user_id = ? AND provider = ? AND removed_at IS NULL")
    .bind(now, userId, maker)
    .run();
  return (out.meta?.changes ?? 0) > 0;
}

/** Check a key and, when it works, save it in place of that maker's last. Nothing is written for a key that doesn't. */
export async function saveMakerKey(env: Env, userId: string, maker: KeyedMaker, key: string, fetchFn: typeof fetch = fetch, now = Date.now()): Promise<MakerKeyCheck & { tail?: string }> {
  const checked = await checkMakerKey(maker, key, fetchFn);
  if (!checked.ok) return checked;
  const k = key.trim();
  await removeMakerKey(env.DB, userId, maker, now);
  await env.DB
    .prepare("INSERT INTO own_keys (id, user_id, provider, key_sealed, tail, per_minute, created_at, removed_at) VALUES (?, ?, ?, ?, ?, NULL, ?, NULL)")
    .bind(ulid(now), userId, maker, await seal(env, k), k.slice(-4), now)
    .run();
  return { ...checked, tail: k.slice(-4) };
}

// ── who makes this account's pictures ────────────────────────────────────

export type PictureMaker =
  | { maker: KeyedMaker; key: string; says: string }
  | { maker: "cloudflare"; says: string }
  | { maker: null; says: string };

/** The sentence when nobody makes them: the two ways to get one. */
export const NO_MAKER = "Generated pictures come with a paid plan, or with your own key from OpenAI, Google or Black Forest Labs. Add a key in Settings.";

/**
 * Who makes a generated picture for this account, and the key to do it
 * with. The key comes out here and nowhere else, and goes straight to
 * `makePicture`. A key that can no longer be opened is passed over, as if
 * it weren't there; Settings is where it says so.
 */
export async function pictureMakerFor(env: Env, userId: string, plan: string | null | undefined): Promise<PictureMaker> {
  const got = await rows(env.DB, userId).catch(() => [] as Row[]);
  for (const r of got) {
    const key = r.key_sealed ? await open(env, r.key_sealed) : null;
    if (key) {
      const maker = r.provider as KeyedMaker;
      return { maker, key, says: `${of(maker)} ${MAKER_TEXT[maker].modelName}, on your key.` };
    }
  }
  if (isPaid(plan) || plan === "pro") return { maker: "cloudflare", says: `${MAKER_TEXT.cloudflare.modelName}, which comes with your plan.` };
  return { maker: null, says: NO_MAKER };
}

/** The same answer without the key, for a page to say. */
export async function pictureMakerSays(env: Env, userId: string, plan: string | null | undefined): Promise<{ maker: Maker | null; says: string }> {
  const m = await pictureMakerFor(env, userId, plan);
  return { maker: m.maker, says: m.says };
}
