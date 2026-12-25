/**
 * FIND IT FROM WHAT WAS SAID (src/said-find.ts): a half-remembered line,
 * looked for on the web by Claude on the person's own key. What is trusted
 * is the search's own list, never a link a model wrote.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { askClaude, askSaid, centsSay, keptOf, readSaid, runSaid, saidCost, saidNow, saidSearch, samePage, SAID_ANSWER, SAID_ANSWER_TOOL, SAID_NUDGE, SAID_KEEP, SAID_MODEL, SAID_PROBLEMS, SAID_ROOM, SAID_SEARCHES, SAID_STALE_MS, SAID_SYSTEM, SAID_TOOL } from "../src/said-find.ts";
import { createFilmFromScript } from "../src/film-store.ts";
import { purge } from "../src/library-ops.ts";
import { saidBlock, saidSpent, SAID_ADD_KEY, SAID_NONE, SAID_NO_KEY, SAID_UNHEARD, SAID_USE, SAID_WAIT } from "../src/ui/pages/film-shot.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const src = (...p: string[]) => readFileSync(join(import.meta.dirname, "..", ...p), "utf8");
const KEY = "sk-ant-api03-THE-PERSONS-OWN-KEY-0000";
const result = (url: string, title = "A page") => ({ type: "web_search_result", url, title, page_age: null, encrypted_content: "x" });
const searched = (...urls: string[]) => [{ type: "server_tool_use", id: "s", name: "web_search", input: { query: "q" } }, { type: "web_search_tool_result", tool_use_id: "s", content: urls.map((u) => result(u)) }];
const says = (found: Array<{ url: string; why: string }>) => ({ type: "text", text: JSON.stringify({ found }) });
const reply = (content: unknown[], searches = 1, more: object = {}) => ({ content, stop_reason: "end_turn", usage: { input_tokens: 20_000, output_tokens: 200, server_tool_use: { web_search_requests: searches } }, ...more });
const YT = "https://www.youtube.com/watch?v=ImaH51F4HBw";

async function film(key: string | null = KEY) {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The moon child", script: "He called it science fiction.\n\nThen the pictures came back." });
  return { db, id, raw, env: { DB: db, ACCOUNT_ID: "u1", ...(key ? { OWN_ANTHROPIC_KEY: key } : {}) } };
}
/** The API's own rules for a turn, which a stand-in that answers anything hides: a forced call is refused by this model, a strict schema can't say how many, and a call is answered by its result in the next turn. Each was a failed search for a real person, or would have been. */
function refuses(body: any): Response | null {
  const no = (m: string) => new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: m } }), { status: 400 });
  if (body.tool_choice && body.tool_choice.type !== "auto") return no("tool_choice forces tool use, which this model doesn't support");
  if (body.tools.some((t: any) => t.strict && /maxItems/.test(JSON.stringify(t)))) return no("maxItems is not supported");
  for (const [i, m] of body.messages.entries()) {
    const ids = m.role === "assistant" && Array.isArray(m.content) ? m.content.filter((b: any) => b.type === "tool_use").map((b: any) => b.id) : [];
    const next = body.messages[i + 1], back = next && Array.isArray(next.content) ? next.content.filter((b: any) => b.type === "tool_result").map((b: any) => b.tool_use_id) : [];
    if (ids.some((id: string) => !back.includes(id))) return no(`messages.${i + 1}: tool_use ids were found without tool_result blocks`);
  }
  return null;
}
const there = async (url: string, atS: number | null) => ({ state: "there" as const, where: "YouTube", title: "McLuhan on the moon", who: "CBC", lengthS: null, atS, inside: null, licence: null, says: "It’s there." });

test("the same page under two spellings is one page, and a YouTube video is its id", () => {
  assert.equal(samePage("https://youtu.be/ImaH51F4HBw?t=30"), samePage(`${YT}&feature=share`));
  assert.equal(samePage("https://www.Example.com/a/"), samePage("http://example.com/a#top".replace("http:", "https:")));
  assert.notEqual(samePage("https://example.com/a?id=1"), samePage("https://example.com/a?id=2"));
  assert.equal(samePage("javascript:alert(1)"), null);
  assert.equal(samePage("not a link"), null);
});

test("an answer is read as the pages the searches returned and which of them Claude points at, and anything else is not an answer", () => {
  const read = readSaid(reply([...searched(YT, "https://example.com/transcript"), ...searched(YT, "https://example.com/other"), { type: "text", text: 'Here it is. {"found":[{"url":"' }, { type: "text", text: `${YT}","why":"The  description quotes the line."},{"url":"x"},{"why":"no url"},{"url":"https://example.com/other","why":"  "}]}` }], 2));
  assert.deepEqual(read.results.map((r) => r.url), [YT, "https://example.com/transcript", "https://example.com/other"], "each page once, in the order it came back");
  assert.deepEqual(read.picks, [{ url: YT, why: "The description quotes the line." }], "a pick is a link and a sentence, or it is dropped");
  assert.equal(read.searches, 2);
  assert.equal(readSaid(reply([...searched(YT), { type: "text", text: "I found the video you mean." }])).picks, null);
  assert.equal(readSaid(reply([...searched(YT), { type: "text", text: '{"videos":[]}' }])).picks, null);
  assert.equal(readSaid(null).picks, null);
  assert.deepEqual(readSaid(reply([...searched(), says([])])).picks, [], "nothing found is an answer");
  /* The search tool's own error counts only when no search answered at all. */
  const failed = { type: "web_search_tool_result", tool_use_id: "s", content: { type: "web_search_tool_result_error", error_code: "unavailable" } };
  assert.equal(readSaid(reply([failed, says([])], 0)).toolError, "unavailable");
  assert.equal(readSaid(reply([failed, ...searched(YT), says([])])).toolError, null);
});

test("a link Claude wrote that no search returned is left out, and the address kept is the search's own, never Claude's copy of it", () => {
  const read = readSaid(reply([...searched(YT, "https://example.com/a", "https://example.com/b"), says([{ url: "https://www.youtube.com/watch?v=MADEUP00000", why: "Sounds right." }, { url: "https://youtu.be/ImaH51F4HBw?t=312", why: "He says it here." }, { url: `${YT}&t=99s`, why: "Again." }, { url: "https://example.com/b/", why: "A transcript." }])]));
  assert.deepEqual(keptOf(read), [{ url: YT, title: "A page", why: "He says it here." }, { url: "https://example.com/b", title: "A page", why: "A transcript." }]);
  assert.ok(!JSON.stringify(keptOf(read)).includes("312"), "a moment a model wrote into a link never reaches the shot");
  const many = Array.from({ length: 9 }, (_, i) => `https://example.com/${i}`);
  assert.equal(keptOf(readSaid(reply([...searched(...many), says(many.map((url) => ({ url, why: "x" })))]))).length, SAID_KEEP);
  assert.deepEqual(keptOf({ results: [], picks: null, searches: 0, toolError: null }), []);
});

test("the call goes out on the person's key and no other, with the web search switched on and capped, and is written down as theirs", async () => {
  const f = await film();
  const sent: Array<{ url: string; headers: Record<string, string>; body: any }> = [];
  const net = (async (url: string, init: RequestInit) => {
    sent.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    return sent.length === 1
      ? new Response(JSON.stringify(reply(searched(YT), 1, { stop_reason: "pause_turn" })))
      : new Response(JSON.stringify(reply([says([{ url: YT, why: "It is." }])], 1)));
  }) as unknown as typeof fetch;
  const raw = (await askClaude(f.env, KEY, "the moon landing is cheap science fiction", "Marshall McLuhan", net)) as any;
  assert.equal(sent.length, 2, "a turn Claude paused is sent back");
  assert.equal(sent[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(sent[0].headers["x-api-key"], KEY);
  assert.ok(!JSON.stringify(sent[0].body).includes(KEY) && !sent[0].url.includes(KEY), "the key is in its header and nowhere else");
  assert.deepEqual(sent[0].body.tools, [{ type: SAID_TOOL, name: "web_search", max_uses: SAID_SEARCHES }, SAID_ANSWER_TOOL]);
  assert.ok(sent.every((x) => x.body.tool_choice === undefined), "it is left to search first");
  assert.equal(sent[0].body.model, SAID_MODEL);
  assert.equal(sent[0].body.system, SAID_SYSTEM);
  assert.ok(sent[0].body.messages[0].content.includes("cheap science fiction") && sent[0].body.messages[0].content.includes("Marshall McLuhan"));
  assert.deepEqual(sent[1].body.messages[1], { role: "assistant", content: searched(YT) }, "sent back exactly as it came");
  assert.equal(raw.usage.server_tool_use.web_search_requests, 2);
  assert.equal(raw.usage.input_tokens, 40_000);
  assert.equal(readSaid(raw).results.length, 1, "both turns' blocks are read as one answer");
  const row = f.raw.prepare("SELECT work, model, paid_by, user_id, tokens_in FROM model_calls").all() as any[];
  assert.deepEqual(row.map((r) => ({ ...r })), [{ work: "said", model: SAID_MODEL, paid_by: "user", user_id: "u1", tokens_in: 40_000 }]);
  /* A refusal says whose key it was, and the key is taken out of anything kept. */
  await assert.rejects(askClaude(f.env, KEY, "x y z", "", (async () => new Response(`bad key ${KEY}`, { status: 401 })) as unknown as typeof fetch), (e: Error) => /Your key was refused/.test(e.message) && !e.message.includes(KEY));
  await assert.rejects(askClaude(f.env, KEY, "x y z", "", (async () => new Response(`bad request for ${KEY}`, { status: 400 })) as unknown as typeof fetch), (e: Error) => e.message.includes("bad request") && !e.message.includes(KEY));
  assert.ok(SAID_SYSTEM.includes("copied exactly from a search result") && SAID_SYSTEM.includes("never add a time"));
});

test("a search with no key on the account asks nobody and says where a key goes", async () => {
  const f = await film(null), a = await askSaid(f.db, f.id, "s1:0", "it was cheap science fiction", "McLuhan");
  let asked = 0;
  assert.equal(await runSaid(f.env, { userId: "u1", projectId: f.id, id: a.id }, (async () => (asked++, new Response("{}"))) as unknown as typeof fetch), false);
  assert.equal(asked, 0);
  assert.equal((await saidSearch(f.db, f.id, "s1:0"))!.why, SAID_PROBLEMS.key);
  await assert.rejects(runSaid(f.env, { userId: "somebody-else", projectId: f.id, id: a.id }), /isn't here/);
});

test("what is kept: the search's links that are still there, with what each place calls itself and what the search cost", async () => {
  const f = await film(), a = await askSaid(f.db, f.id, "s1:0", "it was cheap science fiction", "McLuhan");
  const net = (async () => new Response(JSON.stringify(reply([...searched(`${YT}&t=75s`, "https://example.com/gone", "https://example.com/slow"), says([{ url: YT, why: "He says it." }, { url: "https://example.com/gone", why: "Quoted." }, { url: "https://example.com/slow", why: "A transcript." }, { url: "https://invented.example/video", why: "Trust me." }])], 2)))) as unknown as typeof fetch;
  const checked: Array<[string, number | null]> = [];
  const check = async (url: string, atS: number | null) => (checked.push([url, atS]), url.includes("gone") ? { ...(await there(url, atS)), state: "gone" as const } : url.includes("slow") ? { ...(await there(url, atS)), state: "unreached" as const, where: "example.com", title: null, who: null, says: "It couldn’t be reached." } : there(url, atS));
  assert.equal(await runSaid(f.env, { userId: "u1", projectId: f.id, id: a.id }, net, check as never), true);
  assert.deepEqual(checked, [[`${YT}&t=75s`, 75], ["https://example.com/gone", null], ["https://example.com/slow", null]], "only the search's own links are asked for, with the moment the page itself carried");
  const s = (await saidSearch(f.db, f.id, "s1:0"))!;
  assert.deepEqual(s.found!.map((x) => [x.url, x.atS, x.check.state, x.check.title, x.why]), [[`${YT}&t=75s`, 75, "there", "McLuhan on the moon", "He says it."], ["https://example.com/slow", null, "unreached", null, "A transcript."]]);
  assert.equal(s.searches, 2);
  assert.equal(s.usd, saidCost(reply([], 2), 2));
  assert.equal(Math.round((saidCost(reply([], 2), 2) - saidCost(reply([], 2), 0)) * 1000), 20, "a cent a search, on top of the reading");
  assert.ok(saidCost(reply([], 0), 0) > 0 && s.usd! < 0.5);
  assert.equal(saidNow(s).state, "ready");
  /* Asked for again, an answered search is not paid for twice. */
  let again = 0;
  assert.equal(await runSaid(f.env, { userId: "u1", projectId: f.id, id: a.id }, (async () => (again++, new Response("{}"))) as unknown as typeof fetch), true);
  assert.equal(again, 0);
});

test("ACCEPTANCE: Claude answers by calling the answer tool; when it writes what it found instead, it is asked once more for the call alone, and that is read", async () => {
  const call = (found: unknown, id = "a1") => ({ type: "tool_use", id, name: SAID_ANSWER, input: { found } });
  /* The call is the answer, whatever it also wrote; the last call is the one that counts; and a call that isn't the object asked for is no answer. */
  assert.deepEqual(readSaid(reply([...searched(YT), { type: "text", text: "Here is what I found." }, call([{ url: YT, why: "He says it." }])])).picks, [{ url: YT, why: "He says it." }]);
  assert.deepEqual(readSaid(reply([...searched(YT), call([{ url: "https://a.example/1", why: "First." }]), call([{ url: YT, why: "He says it." }], "a2")])).picks, [{ url: YT, why: "He says it." }]);
  assert.deepEqual(readSaid(reply([...searched(YT), { type: "text", text: JSON.stringify({ found: [{ url: "https://a.example/1", why: "Written." }] }) }, call([])])).picks, [], "the call, not what was written beside it");
  assert.equal(readSaid(reply([...searched(YT), call("nothing")])).picks, null);
  assert.equal(readSaid(reply([...searched(YT), { type: "tool_use", id: "x", name: "other", input: { found: [] } }])).picks, null);
  /* The tool's shape is the closed one. */
  assert.equal(SAID_ANSWER_TOOL.strict, true, "the shape is held by the API, not hoped for");
  assert.ok(!/maxItems|minItems|minLength|maxLength|minimum|maximum/.test(JSON.stringify(SAID_ANSWER_TOOL)), "a strict schema with one of these is refused");
  assert.deepEqual(SAID_ANSWER_TOOL.input_schema, { type: "object", additionalProperties: false, required: ["found"], properties: { found: { type: "array", items: { type: "object", additionalProperties: false, required: ["url", "why"], properties: { url: { type: "string" }, why: { type: "string" } } } } } });
  assert.ok(SAID_SYSTEM.includes(`call the ${SAID_ANSWER} tool once`) && !SAID_SYSTEM.includes("Reply with JSON only"));
  /* It wrote instead of calling: one more turn, with what it wrote sent back and the ask for the call. */
  const f = await film(KEY), sent: any[] = [];
  const prose = [...searched(YT), { type: "text", text: "The line is from a 1955 broadcast: " + YT }];
  const net = (async (_u: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    const no = refuses(sent.at(-1));
    if (no) return no;
    return new Response(JSON.stringify(sent.length === 1 ? reply(prose, 1) : reply([call([{ url: YT, why: "He says it." }])], 0, { stop_reason: "tool_use" })));
  }) as unknown as typeof fetch;
  const a = await askSaid(f.db, f.id, "s1:0", "a practical passenger rocket within ten years", "von Braun");
  assert.equal(await runSaid(f.env, { userId: "u1", projectId: f.id, id: a.id }, net, there as never), true);
  assert.equal(sent.length, 2);
  assert.deepEqual([sent[0].tool_choice, sent[1].tool_choice], [undefined, undefined], "this model refuses a forced call");
  assert.deepEqual(sent[1].messages.slice(1), [{ role: "assistant", content: prose }, { role: "user", content: [{ type: "text", text: SAID_NUDGE }] }]);
  const s = (await saidSearch(f.db, f.id, "s1:0"))!;
  assert.deepEqual([s.found!.map((x) => x.url), s.why, s.searches], [[YT], null, 1]);
  /* Called the first time, it is asked nothing more; and an object written out the old way is still read without asking again. */
  for (const first of [reply([...searched(YT), call([{ url: YT, why: "He says it." }])], 1, { stop_reason: "tool_use" }), reply([...searched(YT), says([{ url: YT, why: "He says it." }])], 1)]) {
    let n = 0;
    const raw = await askClaude(f.env, KEY, "x y z", "", (async () => (n++, new Response(JSON.stringify(first)))) as unknown as typeof fetch);
    assert.deepEqual([n, readSaid(raw).picks], [1, [{ url: YT, why: "He says it." }]]);
  }
  /* THE SECOND REAL SEARCH: it called the tool with something that wasn't the shape. The call is answered as a call, or the API refuses the turn. */
  const bad = [...searched(YT), { type: "tool_use", id: "bad1", name: SAID_ANSWER, input: { pages: YT } }], turns: any[] = [];
  const mended = await askClaude(f.env, KEY, "x y z", "", (async (_u: string, init: RequestInit) => {
    turns.push(JSON.parse(String(init.body)));
    return refuses(turns.at(-1)) ?? new Response(JSON.stringify(turns.length === 1 ? reply(bad, 1, { stop_reason: "tool_use" }) : reply([call([{ url: YT, why: "He says it." }], "a9")], 0, { stop_reason: "tool_use" })));
  }) as unknown as typeof fetch);
  assert.deepEqual([turns.length, readSaid(mended).picks], [2, [{ url: YT, why: "He says it." }]]);
  assert.deepEqual(turns[1].messages[2].content.map((b: any) => [b.type, b.tool_use_id, b.is_error]), [["tool_result", "bad1", true], ["text", undefined, undefined]]);
  /* Refused on a later turn: the turns before it were paid for, so they are written down, the search says what it cost, and the person is told whose fault it is without the provider's error on their page. */
  const g = await film(KEY), b2 = await askSaid(g.db, g.id, "s1:0", "a practical passenger rocket", ""), warned: string[] = [], was = console.warn;
  console.warn = (m: string) => void warned.push(String(m));
  try {
    let k = 0;
    assert.equal(await runSaid(g.env, { userId: "u1", projectId: g.id, id: b2.id }, (async () => (k++ ? new Response(`{"type":"error","error":{"message":"messages.2 is wrong ${KEY}"}}`, { status: 400 }) : new Response(JSON.stringify(reply(prose, 2))))) as unknown as typeof fetch, there as never), false);
  } finally { console.warn = was; }
  const gone = (await saidSearch(g.db, g.id, "s1:0"))!;
  assert.deepEqual([gone.why, gone.searches, gone.found, gone.usd! > 0], [SAID_PROBLEMS.ours, 2, null, true]);
  assert.equal((g.raw.prepare("SELECT COUNT(*) AS n FROM model_calls WHERE tokens_in > 0").get() as any).n, 1, "what was used is written down");
  assert.ok(warned.some((m) => m.includes("messages.2 is wrong")) && !warned.join().includes(KEY));
  /* A cut-off answer is not asked again: it is said as cut off. */
  let cutN = 0;
  await askClaude(f.env, KEY, "x y z", "", (async () => (cutN++, new Response(JSON.stringify(reply([...searched(YT), { type: "text", text: "It is" }], 1, { stop_reason: "max_tokens" }))))) as unknown as typeof fetch);
  assert.equal(cutN, 1);
});

test("nothing found is an answer; an answer that can't be read, a search that failed and a refused key each say so and keep nothing", async () => {
  const run = async (res: () => Response) => {
    const f = await film(), a = await askSaid(f.db, f.id, "s1:0", "it was cheap science fiction", "");
    const ok = await runSaid(f.env, { userId: "u1", projectId: f.id, id: a.id }, (async () => res()) as unknown as typeof fetch, there as never);
    return { ok, s: (await saidSearch(f.db, f.id, "s1:0"))! };
  };
  const none = await run(() => new Response(JSON.stringify(reply([...searched(YT), says([])]))));
  assert.deepEqual([none.ok, none.s.found, saidNow(none.s).state, none.s.searches], [true, [], "none", 1]);
  const madeUp = await run(() => new Response(JSON.stringify(reply([...searched(YT), says([{ url: "https://invented.example/v", why: "x" }])]))));
  assert.deepEqual([madeUp.ok, madeUp.s.found], [true, []], "only invented links is nothing found");
  /* Written out twice, the second time after being asked for the call alone: it can't be read, and that is said. */
  let wrote = 0;
  const unread = await run(() => new Response(JSON.stringify(reply([...(wrote++ ? [] : searched(YT)), { type: "text", text: "It's this one: " + YT }], wrote > 1 ? 0 : 1))));
  assert.deepEqual([unread.ok, unread.s.found, unread.s.why, unread.s.searches, wrote], [false, null, SAID_PROBLEMS.unread, 1, 2]);
  const down = await run(() => new Response(JSON.stringify(reply([{ type: "web_search_tool_result", tool_use_id: "s", content: { type: "web_search_tool_result_error", error_code: "unavailable" } }, says([])], 0))));
  assert.deepEqual([down.ok, down.s.found, down.s.why], [false, null, SAID_PROBLEMS.searching]);
  /* An answer that ran out of room is half an object: said, and nothing read from it, even when what is there happens to parse. */
  const cut = await run(() => new Response(JSON.stringify(reply([...searched(YT), says([{ url: YT, why: "He says it." }])], 1, { stop_reason: "max_tokens" }))));
  assert.deepEqual([cut.ok, cut.s.found, cut.s.why], [false, null, SAID_PROBLEMS.cut]);
  const spentAll = await run(() => new Response(JSON.stringify({ ...reply([...searched(YT), says([{ url: YT, why: "He says it." }])]), usage: { input_tokens: 9, output_tokens: SAID_ROOM } })));
  assert.equal(spentAll.s.why, SAID_PROBLEMS.cut, "spending every token offered is what being cut off looks like");
  const refused = await run(() => new Response("no", { status: 401 }));
  assert.ok(!refused.ok && /Your key was refused/.test(refused.s.why!));
  const limit = await run(() => new Response("slow down", { status: 429 }));
  assert.ok(/Your key hit its limit/.test(limit.s.why!));
});

test("the same words from the same shot are not asked twice; other words, another shot, or a search that failed are", async () => {
  const f = await film(), t = 1_000_000;
  const a = await askSaid(f.db, f.id, "s1:0", "cheap science fiction", "McLuhan", t);
  assert.deepEqual(await askSaid(f.db, f.id, "s1:0", "cheap science fiction", "McLuhan", t + 5), { id: a.id, send: false });
  assert.equal((await askSaid(f.db, f.id, "s1:0", "cheap science fiction", "", t + 6)).send, true);
  assert.equal((await askSaid(f.db, f.id, "s1:1", "cheap science fiction", "", t + 7)).send, true);
  const b = await askSaid(f.db, f.id, "s2:0", "a line", "", t);
  assert.deepEqual(saidNow((await saidSearch(f.db, f.id, "s2:0"))!, t + SAID_STALE_MS - 1), { state: "working", why: null });
  assert.deepEqual(saidNow((await saidSearch(f.db, f.id, "s2:0"))!, t + SAID_STALE_MS + 1), { state: "failed", why: SAID_PROBLEMS.stopped });
  const c = await askSaid(f.db, f.id, "s2:0", "a line", "", t + SAID_STALE_MS + 1);
  assert.ok(c.send && c.id !== b.id, "one that never came back can be asked again");
});

test("the shot says what the search costs before it is made and what it cost after, and each link is a press and a way to hear it first", async () => {
  const at = "s1:0", now = 2_000_000;
  const base = { id: "x", at, said: "cheap <b>science</b> fiction", who: "McLuhan", found: null, why: null, searches: null, usd: null, askedAt: now };
  const page = (d: Parameters<typeof saidBlock>[2]) => saidBlock("p1", at, d, "", "", "", now);
  const noKey = page({ search: null, key: false });
  assert.ok(noKey.includes(SAID_NO_KEY) && noKey.includes(SAID_ADD_KEY) && noKey.includes('href="/settings#claude-key"') && !noKey.includes("<form"), "with no key there is nothing to press but the way to add one");
  const empty = page({ search: null, key: true });
  assert.ok(empty.includes('action="/p/p1/film/said"') && empty.includes("a cent each time it searches") && empty.includes(`${SAID_SEARCHES} times at most`) && empty.includes("never downloaded"));
  const waiting = page({ search: base, key: true });
  assert.ok(waiting.includes('id="said-wait"') && waiting.includes(SAID_WAIT) && waiting.includes('data-src="/p/p1/film/shot?at=s1%3A0"') && waiting.includes(" disabled"));
  assert.ok(waiting.includes("cheap &lt;b&gt;science&lt;/b&gt; fiction") && !waiting.includes("<b>science"), "what was typed is back in the box, as text");
  const found = [{ url: `${YT}&t=75s`, title: "From the search", why: "He says <i>it</i>.", atS: 75, check: { state: "there" as const, where: "YouTube", title: "McLuhan on the moon", who: "CBC", says: "" } }, { url: "https://example.com/slow", title: "A transcript", why: "Quoted.", atS: null, check: { state: "unreached" as const, where: "example.com", title: null, who: null, says: "It couldn’t be reached just now." } }];
  const ready = page({ search: { ...base, found, searches: 2, usd: 0.094 }, key: true });
  assert.equal(ready.split('class="said-found"').length, 3);
  assert.equal(ready.split(`>${SAID_USE}<`).length, 3);
  assert.ok(ready.includes('action="/p/p1/film/link"') && ready.includes(`name="url" value="${YT}&amp;t=75s"`), "the press pastes the search's own link on the shot");
  assert.ok(ready.includes("McLuhan on the moon") && ready.includes("YouTube · CBC") && ready.includes("A transcript") && ready.includes("It couldn’t be reached just now."));
  assert.ok(ready.includes("He says &lt;i&gt;it&lt;/i&gt;.") && !ready.includes("<i>it"), "Claude's sentence is text");
  assert.ok(ready.includes(SAID_UNHEARD) && ready.includes(saidSpent(2, 0.094)) && saidSpent(2, 0.094) === "Claude searched the web 2 times. It cost about 9¢ on your key.");
  assert.ok(!ready.includes('id="said-wait"'));
  const none = page({ search: { ...base, found: [], searches: 3, usd: 0.2 }, key: true });
  assert.ok(none.includes(SAID_NONE) && none.includes(saidSpent(3, 0.2)) && !none.includes("said-found"));
  assert.ok(page({ search: { ...base, why: SAID_PROBLEMS.unread }, key: true }).includes(SAID_PROBLEMS.unread));
  assert.ok(page({ search: null, key: true, problem: SAID_PROBLEMS.words }).includes(SAID_PROBLEMS.words));
  assert.deepEqual([centsSay(0.004), centsSay(0.094), centsSay(1.5), saidSpent(1, 0.004)], ["under a cent", "about 9¢", "about $1.50", "Claude searched the web once. It cost under a cent on your key."]);
  assert.ok(src("src", "ui", "client.ts").includes('document.getElementById("said-wait")'));
});

test("deleting the film takes its searches with it", async () => {
  const f = await film();
  await askSaid(f.db, f.id, "s1:0", "cheap science fiction", "McLuhan");
  const MEDIA = { delete: async () => {}, head: async () => null, put: async () => {} };
  f.raw.prepare("UPDATE v2_projects SET deleted_at = 1 WHERE id = ?").run(f.id);
  f.raw.exec("PRAGMA foreign_keys = OFF");
  assert.equal((await purge({ DB: f.db, MEDIA } as never, "project", f.id, "u1")).ok, true);
  assert.equal((f.raw.prepare("SELECT COUNT(*) AS n FROM film_said_searches").get() as { n: number }).n, 0);
});
