/**
 * WHO MAKES A GENERATED PICTURE, AND WHOSE KEY PAYS (src/picture-makers.ts,
 * src/maker-keys.ts, the Settings block and its two routes).
 *
 * Four makers behind one call. Held here, because each costs money or leaks
 * a secret when it goes wrong: every maker is sent the house look that
 * forbids a photograph, words and a real face; what comes back is a picture
 * by its bytes or a sentence, never a maker's own error text; a key is
 * checked before it is saved, sealed when it is, one per maker, and never
 * mixed with the Anthropic key in the same table; a key that fails never
 * falls back to ours; and the page and the job agree on who makes them.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { fakeD1 } from "./helpers/fake-d1.ts";
import {
  BFL_POLLS, CF_STEPS, KEYED, MAKERS, MAKER_TEXT, OPENAI_SIZE, PICTURE_H, PICTURE_LOOK, PICTURE_W, PictureError,
  cloudflareCost, cloudflareForm, makePicture, picturePrompt, readCloudflare, refusal, sniff,
} from "../src/picture-makers.ts";
import { NO_MAKER, checkMakerKey, makerKeySays, makerKeyShape, makerKeys, pictureMakerFor, pictureMakerSays, removeMakerKey, saveMakerKey } from "../src/maker-keys.ts";
import { ownKey, removeOwnKey, saveOwnKey } from "../src/own-key.ts";
import { PICTURES_WHAT, renderSettings } from "../src/ui/pages/settings.ts";

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70]);
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);
const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");
const OPENAI_KEY = "sk-proj-abcdefghijklmnopqrstuvwxyz0123456789-WXYZ";
const GOOGLE_KEY = "AIzaSyA-abcdefghijklmnopqrstuvwxyz012345";
const BFL_KEY = "bfl-0123abcd-4567-89ef-0123-456789abQRST";
const noWait = async () => {};

/** A network that records what it was asked and answers from a list, in order. */
function net(...answers: Array<Response | (() => Response)>) {
  const asked: Array<{ url: string; method: string; headers: Record<string, string>; body: unknown }> = [];
  let i = 0;
  const fetchFn = (async (url: string | URL, init: RequestInit = {}) => {
    asked.push({ url: String(url), method: init.method ?? "GET", headers: Object.fromEntries(new Headers(init.headers as HeadersInit).entries()), body: typeof init.body === "string" ? JSON.parse(init.body) : init.body });
    const a = answers[Math.min(i++, answers.length - 1)];
    return typeof a === "function" ? a() : a.clone();
  }) as unknown as typeof fetch;
  return { fetchFn, asked };
}
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const says = async (p: Promise<unknown>): Promise<PictureError> => {
  try { await p; } catch (e) { assert.ok(e instanceof PictureError, `threw ${String(e)}`); return e; }
  assert.fail("did not throw");
};

test("the makers are the four the owner chose, each with the model its own documentation names", () => {
  assert.deepEqual([...MAKERS], ["cloudflare", "openai", "google", "bfl"]);
  assert.deepEqual([...KEYED], ["openai", "google", "bfl"]);
  assert.equal(MAKER_TEXT.cloudflare.model, "@cf/black-forest-labs/flux-2-dev");
  assert.deepEqual(KEYED.map((m) => MAKER_TEXT[m].model), ["gpt-image-2.6-flare", "gemini-3-pro-image", "flux-2-pro"]);
  /* Sixteen by nine, and sizes two of the makers will take: both sides divide by 16. */
  assert.equal(PICTURE_W / PICTURE_H, 16 / 9);
  const [w, h] = OPENAI_SIZE.split("x").map(Number);
  assert.equal(w / h, 16 / 9);
  for (const n of [PICTURE_W, PICTURE_H, w, h]) assert.equal(n % 16, 0, String(n));
});

test("every maker is sent the house look: no photograph, no words, no real face (invariant 8)", () => {
  const p = picturePrompt("  A straight road\n with destinations dissolving into a field of signals ");
  assert.equal(p, `A straight road with destinations dissolving into a field of signals. ${PICTURE_LOOK}`);
  assert.equal(picturePrompt("Our World, 1967."), `Our World, 1967. ${PICTURE_LOOK}`, "one full stop, and one line: a multipart form rewrites line ends");
  assert.doesNotMatch(p, /[\r\n]/);
  assert.ok(p.endsWith(PICTURE_LOOK));
  assert.match(PICTURE_LOOK, /must not look like a photograph/);
  assert.match(PICTURE_LOOK, /No words, letters, numbers/);
  assert.match(PICTURE_LOOK, /No recognisable real person/);
  /* What a shot shows is bounded: a script pasted into the box is not a prompt. */
  assert.ok(picturePrompt("x".repeat(5000)).length <= 600 + 2 + PICTURE_LOOK.length);
});

test("a picture is known by how its bytes begin, never by what a maker calls it", () => {
  assert.deepEqual([sniff(PNG), sniff(JPG), sniff(WEBP)], ["image/png", "image/jpeg", "image/webp"]);
  for (const junk of [new Uint8Array(), new TextEncoder().encode("<html>Bad gateway</html>"), new TextEncoder().encode('{"error":"no"}'), new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20, 0])]) {
    assert.equal(sniff(junk), null);
  }
});

test("ours: Workers AI is sent a form with the look, the size and the steps, and what it costs is counted from them", async () => {
  const form = cloudflareForm("p");
  assert.deepEqual(Object.fromEntries(form.entries()), { prompt: "p", width: "1024", height: "576", steps: String(CF_STEPS) });
  /* 1024×576 is 2.25 tiles; at 25 steps and 37.5 neurons a tile-step, 2,109.375 neurons at $0.011 a thousand. */
  assert.ok(Math.abs(cloudflareCost() - 0.023203125) < 1e-9, String(cloudflareCost()));
  assert.ok(cloudflareCost(1024, 1024, 25) > cloudflareCost(), "a bigger picture costs more");

  let got: { model: string; input: { multipart?: { body?: unknown; contentType?: string | null } } } | null = null;
  const AI = { run: async (model: string, input: never) => { got = { model, input }; return { image: b64(PNG) }; } };
  const out = await makePicture({ AI } as never, "cloudflare", "A road");
  assert.equal(got!.model, "@cf/black-forest-labs/flux-2-dev");
  assert.match(String(got!.input.multipart?.contentType), /^multipart\/form-data; boundary=/);
  const sent = await new Response(got!.input.multipart!.body as ReadableStream, { headers: { "content-type": got!.input.multipart!.contentType! } }).formData();
  assert.equal(sent.get("prompt"), picturePrompt("A road"));
  assert.deepEqual([out.mime, out.maker, out.model, out.paidBy], ["image/png", "cloudflare", "@cf/black-forest-labs/flux-2-dev", "us"]);
  assert.equal(out.costUsd, cloudflareCost());
  assert.deepEqual([...out.bytes], [...PNG]);
  /* The REST shape, which the probe gets, reads the same. */
  assert.deepEqual([...readCloudflare({ result: { image: b64(JPG) } })], [...JPG]);

  /* It answers with no picture, with something that isn't one, or not at all: a sentence each, worth trying again. */
  for (const AIx of [{ run: async () => ({}) }, { run: async () => ({ image: b64(new TextEncoder().encode("nope nope nope")) }) }, { run: async () => ({ image: "%%%" }) }, { run: async () => { throw new Error("upstream 500 with a secret in it"); } }]) {
    const e = await says(makePicture({ AI: AIx } as never, "cloudflare", "A road"));
    assert.equal(e.retry, true);
    assert.doesNotMatch(e.says, /secret|500|upstream/);
  }
  await says(makePicture({ AI } as never, "cloudflare", "   "));
});

test("OpenAI: the documented call, on the person's key, and nothing of ours spent", async () => {
  const n = net(json({ data: [{ b64_json: b64(JPG) }], usage: { output_tokens: 1000 } }));
  const out = await makePicture({} as never, "openai", "A road", { key: ` ${OPENAI_KEY} `, fetchFn: n.fetchFn });
  assert.deepEqual([out.mime, out.maker, out.paidBy, out.costUsd], ["image/jpeg", "openai", "user", null]);
  const [a] = n.asked;
  assert.deepEqual([a.url, a.method, a.headers.authorization], ["https://api.openai.com/v1/images/generations", "POST", `Bearer ${OPENAI_KEY}`]);
  assert.deepEqual(a.body, { model: "gpt-image-2.6-flare", prompt: picturePrompt("A road"), size: "1536x864", quality: "medium", output_format: "jpeg", n: 1 });
});

test("Google: the documented call, and the picture is the part that carries data", async () => {
  const n = net(json({ candidates: [{ content: { parts: [{ text: "Here is your image." }, { inlineData: { mimeType: "text/plain", data: b64(PNG) } }] } }] }));
  const out = await makePicture({} as never, "google", "A road", { key: GOOGLE_KEY, fetchFn: n.fetchFn });
  assert.deepEqual([out.mime, out.maker, out.paidBy], ["image/png", "google", "user"], "by its bytes, whatever the part calls itself");
  const [a] = n.asked;
  assert.equal(a.url, "https://generativelanguage.googleapis.com/v1/models/gemini-3-pro-image:generateContent");
  assert.equal(a.headers["x-goog-api-key"], GOOGLE_KEY);
  assert.ok(!a.url.includes(GOOGLE_KEY), "the key is a header, never in the address");
  assert.deepEqual(a.body, { contents: [{ parts: [{ text: picturePrompt("A road") }] }], generationConfig: { responseFormat: { image: { aspectRatio: "16:9", imageSize: "1K" } } } });
  /* Words and no picture is no picture. */
  const none = net(json({ candidates: [{ content: { parts: [{ text: "I can't draw that." }] } }] }));
  assert.match((await says(makePicture({} as never, "google", "A road", { key: GOOGLE_KEY, fetchFn: none.fetchFn }))).says, /Google answered without a picture/);
});

test("Black Forest Labs: asked, then asked again until it is ready; the key only ever goes to them", async () => {
  const poll = "https://api.eu1.bfl.ai/v1/get_result?id=abc";
  const n = net(json({ id: "abc", polling_url: poll, cost: 3 }), json({ status: "Pending" }), json({ status: "Ready", result: { sample: "https://delivery.example.net/signed/abc.jpg" } }), new Response(JPG, { status: 200 }));
  const waits: number[] = [];
  const out = await makePicture({} as never, "bfl", "A road", { key: BFL_KEY, fetchFn: n.fetchFn, wait: async (ms) => void waits.push(ms) });
  assert.deepEqual([out.mime, out.maker, out.paidBy, out.costUsd], ["image/jpeg", "bfl", "user", 0.03], "three credits are three cents");
  assert.deepEqual(n.asked.map((a) => a.url), ["https://api.bfl.ai/v1/flux-2-pro", poll, poll, "https://delivery.example.net/signed/abc.jpg"]);
  assert.deepEqual(n.asked[0].body, { prompt: picturePrompt("A road"), width: 1024, height: 576, output_format: "jpeg" });
  assert.deepEqual(n.asked.map((a) => a.headers["x-key"] ?? null), [BFL_KEY, BFL_KEY, BFL_KEY, null], "the signed picture is fetched with no key");
  assert.equal(waits.length, 2);

  /* An address to ask that isn't theirs is never asked: it would be handed the key. */
  for (const bad of ["https://evil.example/poll", "http://api.bfl.ai/v1/get_result", "https://api.bfl.ai.evil.example/x", "", 7]) {
    const h = net(json({ id: "abc", polling_url: bad }), json({ status: "Ready" }));
    await says(makePicture({} as never, "bfl", "A road", { key: BFL_KEY, fetchFn: h.fetchFn, wait: noWait }));
    assert.equal(h.asked.length, 1, String(bad));
  }
  /* Refused for what it shows, failed, and never ready: three different sentences. */
  const mod = net(json({ polling_url: poll }), json({ status: "Request Moderated" }));
  const e1 = await says(makePicture({} as never, "bfl", "A road", { key: BFL_KEY, fetchFn: mod.fetchFn, wait: noWait }));
  assert.deepEqual([/wouldn’t make that picture/.test(e1.says), e1.retry], [true, false]);
  const fail = net(json({ polling_url: poll }), json({ status: "Error" }));
  assert.equal((await says(makePicture({} as never, "bfl", "A road", { key: BFL_KEY, fetchFn: fail.fetchFn, wait: noWait }))).retry, true);
  const never = net(json({ polling_url: poll }), json({ status: "Pending" }));
  assert.match((await says(makePicture({} as never, "bfl", "A road", { key: BFL_KEY, fetchFn: never.fetchFn, wait: noWait }))).says, /took too long/);
  assert.equal(never.asked.length, 1 + BFL_POLLS);
});

test("a maker's no is a sentence from its status; its own words, which can quote the key, are never passed on", async () => {
  const cases: Array<[number, RegExp, boolean]> = [[401, /turned your key down/, false], [403, /turned your key down/, false], [402, /out of credit/, false], [429, /at its limit/, true], [400, /wouldn’t make that picture/, false], [422, /wouldn’t make that picture/, false], [503, /having trouble/, true], [418, /didn’t make the picture/, true]];
  for (const m of KEYED) {
    const key = m === "openai" ? OPENAI_KEY : m === "google" ? GOOGLE_KEY : BFL_KEY;
    for (const [status, want, retry] of cases) {
      const n = net(new Response(JSON.stringify({ error: { message: `Incorrect API key provided: ${key}` } }), { status }));
      const e = await says(makePicture({} as never, m, "A road", { key, fetchFn: n.fetchFn, wait: noWait }));
      assert.match(e.says, want, `${m} ${status}`);
      assert.equal(e.retry, retry, `${m} ${status}`);
      assert.ok(e.says.startsWith(MAKER_TEXT[m].name) || e.says.startsWith("Your "), e.says);
      assert.ok(!e.says.includes(key) && !e.message.includes(key), "the key is in no sentence");
      assert.equal(refusal(m, status).says, e.says);
    }
    /* Not a picture, and the network falling over: said as that maker, with no stack. */
    const html = net(m === "openai" ? json({ data: [{ b64_json: b64(new TextEncoder().encode("<html>oops</html>")) }] }) : json({}));
    assert.ok((await says(makePicture({} as never, m, "A road", { key, fetchFn: html.fetchFn, wait: noWait }))).says.length > 10);
    const down = (async () => { throw new TypeError(`fetch failed for ${key}`); }) as unknown as typeof fetch;
    const e = await says(makePicture({} as never, m, "A road", { key, fetchFn: down, wait: noWait }));
    assert.equal(e.says, `${MAKER_TEXT[m].name} didn’t answer. Try again in a minute.`);
    /* No key, no call — and never ours instead. */
    let ran = 0;
    const AI = { run: async () => { ran += 1; return { image: b64(PNG) }; } };
    const n = net(json({}));
    assert.match((await says(makePicture({ AI } as never, m, "A road", { key: "  ", fetchFn: n.fetchFn }))).says, /no .* key to make it with/);
    assert.deepEqual([n.asked.length, ran], [0, 0]);
  }
});

/* ── the keys ───────────────────────────────────────────────────────────── */

const SCHEMA = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
function db() {
  const d = new DatabaseSync(":memory:");
  const ddl = SCHEMA.split(";").find((s) => /create table if not exists own_keys\s*\(/i.test(s));
  assert.ok(ddl);
  d.exec(ddl.replace(/REFERENCES v2_users\(id\)/i, "") + ";");
  return d;
}
const envOf = (d: DatabaseSync, secret = "a-session-secret") => ({ DB: fakeD1(d), SESSION_SECRET: secret, AI: { run: async () => ({}) } }) as unknown as import("../src/env.ts").Env;
const answers = (status: number) => net(new Response("{}", { status }));

test("a key is looked at before anything is sent: the wrong maker's key is caught in the box", () => {
  for (const m of KEYED) assert.equal(makerKeyShape(m, "  ")?.code, "empty");
  assert.equal(makerKeyShape("openai", OPENAI_KEY), null);
  assert.equal(makerKeyShape("google", GOOGLE_KEY), null);
  assert.equal(makerKeyShape("bfl", BFL_KEY), null);
  assert.equal(makerKeyShape("openai", GOOGLE_KEY)?.says, "That doesn’t look like an OpenAI key. They start sk-.");
  assert.match(makerKeyShape("google", "short")?.says ?? "", /^That doesn’t look like a Google key\./);
  assert.equal(makerKeyShape("google", OPENAI_KEY)?.code, "shape", "an sk- key is not Google's");
  assert.equal(makerKeyShape("bfl", "sk-ant-api03-abcdefghijklmnopqrstuvwxyz-WXYZ")?.code, "shape", "nor is the Anthropic key Black Forest Labs'");
  assert.equal(makerKeyShape("openai", "sk-short")?.code, "shape");
});

test("checked with the maker, by a call that makes no picture; an answer that settles nothing saves nothing", async () => {
  const urls: Record<string, [string, string]> = { openai: ["https://api.openai.com/v1/models", "authorization"], google: ["https://generativelanguage.googleapis.com/v1/models", "x-goog-api-key"], bfl: ["https://api.bfl.ai/v1/credits", "x-key"] };
  const key = { openai: OPENAI_KEY, google: GOOGLE_KEY, bfl: BFL_KEY };
  for (const m of KEYED) {
    const ok = answers(200);
    const got = await checkMakerKey(m, key[m], ok.fetchFn);
    assert.deepEqual([got.ok, got.code], [true, "ok"]);
    assert.equal(got.says, `It works. Generated pictures are made by ${m === "bfl" ? "Black Forest Labs’" : `${MAKER_TEXT[m].name}’s`} ${MAKER_TEXT[m].modelName} on your key now.`);
    assert.deepEqual([ok.asked[0].url, ok.asked[0].method], [urls[m][0], "GET"]);
    assert.ok(ok.asked[0].headers[urls[m][1]].endsWith(key[m]));
    assert.deepEqual([(await checkMakerKey(m, key[m], answers(429).fetchFn)).ok, (await checkMakerKey(m, key[m], answers(401).fetchFn)).code, (await checkMakerKey(m, key[m], answers(403).fetchFn)).code, (await checkMakerKey(m, key[m], answers(402).fetchFn)).code], [true, "refused", "refused", "credit"]);
    /* Not found, a server error, the network down: the maker wasn't asked, so the key isn't trusted. */
    for (const status of [404, 500, 503]) assert.deepEqual([(await checkMakerKey(m, key[m], answers(status).fetchFn)).ok, (await checkMakerKey(m, key[m], answers(status).fetchFn)).code], [false, "unreached"]);
    const down = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    assert.equal((await checkMakerKey(m, key[m], down)).code, "unreached");
    /* A key that fails its shape is never sent anywhere. */
    const none = answers(200);
    await checkMakerKey(m, "nope", none.fetchFn);
    assert.equal(none.asked.length, 0);
    /* Every code has its sentence on the other side of the redirect, and it is the same sentence. */
    for (const status of [200, 401, 402, 500]) {
      const c = await checkMakerKey(m, key[m], answers(status).fetchFn);
      assert.equal(makerKeySays(m, c.code), c.says);
    }
    assert.equal(makerKeySays(m, "off"), `Your ${MAKER_TEXT[m].name} key is off.`);
    assert.equal(makerKeySays(m, "<script>"), null);
  }
  /* Google answers a key it doesn't know with 400. */
  assert.equal((await checkMakerKey("google", GOOGLE_KEY, answers(400).fetchFn)).code, "refused");
  assert.equal((await checkMakerKey("openai", OPENAI_KEY, answers(400).fetchFn)).code, "unreached");
});

test("saved sealed, one a maker, beside the Anthropic key and apart from it; taking one off leaves the rest", async () => {
  const d = db();
  const env = envOf(d);
  const ok = answers(200).fetchFn;
  /* A key that doesn't work writes nothing. */
  assert.equal((await saveMakerKey(env, "u1", "openai", OPENAI_KEY, answers(401).fetchFn)).ok, false);
  assert.equal((d.prepare("SELECT COUNT(*) AS n FROM own_keys").get() as { n: number }).n, 0);

  const ANT = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz-ANTH";
  await saveOwnKey(env, "u1", ANT, (async () => new Response("{}", { status: 200 })) as unknown as typeof fetch, 1000);
  assert.equal((await saveMakerKey(env, "u1", "openai", OPENAI_KEY, ok, 2000)).tail, "WXYZ");
  await saveMakerKey(env, "u1", "bfl", BFL_KEY, ok, 3000);
  await saveMakerKey(env, "u2", "google", GOOGLE_KEY, ok, 3500);
  /* Nothing in the table is a key in the clear. */
  const stored = d.prepare("SELECT provider, key_sealed, tail FROM own_keys ORDER BY created_at").all() as Array<{ provider: string; key_sealed: string; tail: string }>;
  assert.deepEqual(stored.map((r) => r.provider), ["anthropic", "openai", "bfl", "google"]);
  for (const r of stored) for (const k of [ANT, OPENAI_KEY, BFL_KEY, GOOGLE_KEY]) assert.ok(!r.key_sealed.includes(k) && !r.key_sealed.includes(k.slice(8, 24)));

  assert.deepEqual((await makerKeys(env, "u1")).map((k) => [k.maker, k.tail, k.unreadable]), [["bfl", "QRST", false], ["openai", "WXYZ", false]], "newest first, and another account's is not here");
  /* The Anthropic key is still the Anthropic key: the picture keys are not it, and it is not one of them. */
  assert.equal((await ownKey(env, "u1"))?.tail, "ANTH");

  /* A second OpenAI key replaces the first; the first is wiped, not kept. */
  const NEW = "sk-proj-zyxwvutsrqponmlkjihgfedcba9876543210-NEWK";
  await saveMakerKey(env, "u1", "openai", NEW, ok, 4000);
  assert.deepEqual((await makerKeys(env, "u1")).map((k) => [k.maker, k.tail]), [["openai", "NEWK"], ["bfl", "QRST"]]);
  assert.deepEqual({ ...(d.prepare("SELECT key_sealed AS k, removed_at AS r FROM own_keys WHERE provider='openai' AND tail='WXYZ'").get() as { k: string; r: number }) }, { k: "", r: 4000 });

  /* Off: that maker's only. And taking the Anthropic key off leaves the picture keys. */
  assert.equal(await removeMakerKey(env.DB, "u1", "bfl", 5000), true);
  assert.equal(await removeMakerKey(env.DB, "u1", "bfl", 5001), false);
  assert.deepEqual((await makerKeys(env, "u1")).map((k) => k.maker), ["openai"]);
  assert.equal((await ownKey(env, "u1"))?.tail, "ANTH");
  await removeOwnKey(env.DB, "u1", 6000);
  assert.equal(await ownKey(env, "u1"), null);
  assert.deepEqual((await makerKeys(env, "u1")).map((k) => k.maker), ["openai"]);
  /* Saved under a secret this deployment no longer has: it says so, and isn't used. */
  assert.deepEqual((await makerKeys(envOf(d, "another-secret"), "u1")).map((k) => k.unreadable), [true]);
});

test("who makes an account's pictures: the key connected last, then ours on a paid plan, then nobody — and the page is told the same", async () => {
  const d = db();
  const env = envOf(d);
  const ok = answers(200).fetchFn;
  /* No key. Free: nobody, with the two ways to get one. Paid: ours. */
  assert.deepEqual(await pictureMakerFor(env, "u1", "free"), { maker: null, says: NO_MAKER });
  assert.match(NO_MAKER, /paid plan, or with your own key from OpenAI, Google or Black Forest Labs/);
  for (const plan of ["starter", "creator", "studio", "byok", "pro"]) {
    assert.deepEqual(await pictureMakerFor(env, "u1", plan), { maker: "cloudflare", says: "FLUX.2 [dev], which comes with your plan." }, plan);
  }
  for (const plan of [null, undefined, "", "enterprise"]) assert.equal((await pictureMakerFor(env, "u1", plan)).maker, null, String(plan));

  /* A key wins over the plan, on any plan — and the newest key wins over an older one. */
  await saveMakerKey(env, "u1", "google", GOOGLE_KEY, ok, 1000);
  assert.deepEqual(await pictureMakerFor(env, "u1", "free"), { maker: "google", key: GOOGLE_KEY, says: "Google’s Nano Banana Pro, on your key." });
  await saveMakerKey(env, "u1", "bfl", BFL_KEY, ok, 2000);
  assert.deepEqual([(await pictureMakerFor(env, "u1", "studio")).maker, (await pictureMakerFor(env, "u2", "studio")).maker], ["bfl", "cloudflare"]);
  /* The page gets the same answer and never the key. */
  const page = await pictureMakerSays(env, "u1", "studio");
  assert.deepEqual(page, { maker: "bfl", says: "Black Forest Labs’ FLUX.2 [pro], on your key." });
  assert.ok(!JSON.stringify(page).includes(BFL_KEY));
  /* The newest taken off: the one before it. All off: the plan again. */
  await removeMakerKey(env.DB, "u1", "bfl");
  assert.equal((await pictureMakerFor(env, "u1", "studio")).maker, "google");
  /* A key that can't be opened any more is passed over, as if it weren't there. */
  assert.equal((await pictureMakerFor(envOf(d, "another-secret"), "u1", "studio")).maker, "cloudflare");
  assert.equal((await pictureMakerFor(envOf(d, "another-secret"), "u1", "free")).maker, null);
  /* The Anthropic key is not a picture key. */
  const d2 = db();
  await saveOwnKey(envOf(d2), "u9", "sk-ant-api03-abcdefghijklmnopqrstuvwxyz-ANTH", (async () => new Response("{}", { status: 200 })) as unknown as typeof fetch);
  assert.equal((await pictureMakerFor(envOf(d2), "u9", "free")).maker, null);
});

test("Settings: who makes them now, a row a maker with its box or its way off, and what the last save said", () => {
  const base = { name: null, email: "a@b.c", plan: "free", isOwner: false, meters: [], limit: { usd: 50, chargedUsd: 0 }, billingReady: false, trash: [], cost: null } as never;
  const page = (pictures: unknown) => renderSettings({ ...(base as object), pictures } as never);
  const none = page({ maker: null, says: NO_MAKER, keys: [] });
  assert.match(none, /id="pictures"[\s\S]*Generated pictures/);
  /* On Settings itself the sentence points down the page, where everywhere else it points here. */
  assert.ok(none.includes("or with your own key from OpenAI, Google or Black Forest Labs. Add one below.") && !none.includes("Add a key in Settings.") && none.includes(PICTURES_WHAT));
  assert.match(PICTURES_WHAT, /never made to look like a photograph, and always labelled/);
  assert.match(PICTURES_WHAT, /A key that fails never falls back to our bill\./);
  for (const m of KEYED) {
    assert.match(none, new RegExp(`id="pk-${m}" data-on="0"[\\s\\S]*?<form method="post" action="/settings/picture-key"[^>]*>\\s*<input type="hidden" name="maker" value="${m}">\\s*<input name="key" type="password" autocomplete="off" required`));
  }
  assert.equal(none.split('action="/settings/picture-key/off"').length - 1, 0);
  assert.doesNotMatch(none, /name="maker" value="cloudflare"/, "ours has no key to paste");

  const some = page({ maker: "bfl", says: "Black Forest Labs’ FLUX.2 [pro], on your key.", keys: [{ maker: "bfl", tail: "QRST", unreadable: false }, { maker: "openai", tail: "WXYZ", unreadable: true }], said: { maker: "bfl", ok: true, says: "It works. <b>" } });
  assert.match(some, /Made by Black Forest Labs’ FLUX\.2 \[pro\], on your key\./);
  const bfl = some.slice(some.indexOf('id="pk-bfl"'), some.indexOf('id="pk-bfl"') + 1600);
  assert.match(bfl, /data-on="1"[\s\S]*Connected &middot; ends QRST[\s\S]*action="\/settings\/picture-key\/off"[\s\S]*name="maker" value="bfl"[\s\S]*Take it off/);
  assert.doesNotMatch(bfl.slice(0, bfl.indexOf("</form>")), /name="key"/, "a key that is on shows no box");
  assert.match(bfl, /role="status"[^>]*>It works\. &lt;b&gt;</, "what was said, under its own row, escaped");
  const openai = some.slice(some.indexOf('id="pk-openai"'), some.indexOf('id="pk-bfl"'));
  assert.match(openai, /data-on="0"[\s\S]*Can’t be read any more\. Save it again[\s\S]*name="key"/, "an unreadable key asks to be saved again");
  assert.doesNotMatch(openai, /role="status"/);
  /* No data, no block. */
  assert.doesNotMatch(renderSettings(base), /id="pictures"/);
});

test("the routes: the maker named is one of the three, the answer crosses the redirect as a code, and the Anthropic key is asked for by provider", () => {
  const index = readFileSync("src/index.ts", "utf8");
  const save = index.slice(index.indexOf('app.post("/settings/picture-key"'), index.indexOf('app.post("/settings/picture-key/off"'));
  assert.match(save, /if \(!isKeyed\(maker\)\) return c\.redirect\("\/settings#pictures", 303\);\s*const out = await saveMakerKey\(c\.env, user\.id, maker, typeof f\.key === "string" \? f\.key : ""\);\s*return c\.redirect\(`\/settings\?pk=\$\{maker\}&said=\$\{out\.code\}#pk-\$\{maker\}`, 303\);/);
  const off = index.slice(index.indexOf('app.post("/settings/picture-key/off"'), index.indexOf('app.delete("/api/own-key"'));
  assert.match(off, /if \(!isKeyed\(maker\)\) return c\.redirect\("\/settings#pictures", 303\);\s*await removeMakerKey\(c\.env\.DB, user\.id, maker\);/);
  assert.match(index, /const says = isKeyed\(maker\) \? makerKeySays\(maker, code\) : null;/);
  assert.match(index, /\.\.\.\(await pictureMakerSays\(c\.env, user\.id, user\.plan\)\),/);
  const own = readFileSync("src/own-key.ts", "utf8");
  assert.equal(own.split("provider = 'anthropic' AND removed_at IS NULL").length - 1, 2, "read and removed by provider");
});
