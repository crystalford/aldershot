/**
 * SCOUT ON YOUR OWN COMPUTER (src/film-hunt.ts, decision 98): from what a
 * shot should show to the exact seconds of a video that says it.
 *
 * In the person's terms: you press one button on an empty shot. Your computer
 * searches YouTube and sends back what is said in the likely videos; Claude
 * points at a passage by its line numbers; the shot gets that stretch, and the
 * clip starts coming down. Nothing found says so, and what was tried.
 *
 * No call here leaves the machine: Claude and YouTube are both stand-ins.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { HUNT, linesOf, nearLines, pickFrom, quoted, readAsks, readChoice, readPick, SHOWN_CHARS, shownOf, STRETCH, stretchOf, type Line } from "../src/film-hunt.ts";
import { advanceHunt, HUNT_NONE, HUNT_PROBLEMS, huntFor, huntNow, huntRuns, huntsOut, shotLive, startHunts, STEP_STALE_MS, COMPUTER_STALE_MS } from "../src/film-hunt-run.ts";
import { canHunt, huntRead, huntSays } from "../src/film-hunt-send.ts";
import { answerLook, askLook, claimLook, failLook, LOOK_CLAIM_MS, LOOK_TRIES, lookForAgent, looksDone, looksOf, resultsOf, searchWords, unpacked } from "../src/home-look.ts";
import { agentPs1 } from "../src/home-fetch-agent.ts";
import { AGENT_VERSION, claimNext, jobForShot, newFetcherKey } from "../src/home-fetch.ts";
import { inBackground } from "../src/background.ts";
import { scoutOn } from "../src/film-crew.ts";
import { parseSectionRule } from "../src/film-plan.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

/* The film page asks the clock itself whether a step has died, so the made-up now is the real one. */
const T0 = Date.now();
const fresh = () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  return { raw, db: fakeD1(raw) as unknown as D1Database };
};
const VID = "abcdefghij1", OTHER = "abcdefghij2";
/** A caption file as YouTube writes an automatic one: a bare newline between lines, each overlapping the next. */
const json3 = (texts: string[], step = 3000) => JSON.stringify({ events: [{ tStartMs: 0, dDurationMs: 999, id: 1 }, ...texts.flatMap((t, i) => [{ tStartMs: i * step, dDurationMs: step * 1.8, segs: t.split(" ").map((w, k) => ({ utf8: k ? ` ${w}` : w })) }, { tStartMs: i * step + step - 10, dDurationMs: 10, segs: [{ utf8: "\n" }] }])] });
const TALK = ["welcome back to the channel everybody", "today I went out to the pad", "and I have to tell you", "when the engines lit the whole ground shook", "I could feel it in my chest", "and the birds all left the water at once", "nobody on the causeway said a word", "thanks to our sponsor for this one", "see you next time"];
const search = (...ids: string[]) => JSON.stringify({ _type: "playlist", entries: ids.map((id, i) => ({ id, title: `Video ${i + 1}`, channel: "Pad Watcher", duration: 300, view_count: 1000 + i, live_status: null })) });

async function film(db: D1Database, sound?: "sync") {
  const id = await createFilmFromScript(db, "u1", { title: "Liftoff", script: "The rocket left the pad that morning.\n\nIt came back the next week." });
  const plan = (await getFilmPlan(db, id))!;
  await editShot(db, id, plan, { section: plan.sections[0].id, i: 0 }, { kind: "wanted", what: "Somebody describing the ground shaking at the launch" }, T0 - 10);
  if (sound) {
    const raw = JSON.parse((await db.prepare("SELECT plan FROM film_plans WHERE project_id = ?").bind(id).first<{ plan: string }>())!.plan);
    raw.sections[0].blocks[0].sound.mode = "sync";
    await db.prepare("UPDATE film_plans SET plan = ? WHERE project_id = ?").bind(JSON.stringify(raw), id).run();
  }
  return { id, at: `${plan.sections[0].id}:0`, ref: { section: plan.sections[0].id, i: 0 } };
}
/** Claude, as a list of the answers it gives in turn; every question is kept. */
function claude(...answers: unknown[]) {
  const asked: Array<{ system: string; messages: Array<{ role: string; content: unknown }>; tools: Array<{ name: string }> }> = [];
  const f = (async (_u: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    asked.push(body);
    assert.equal((init.headers as Record<string, string>)["x-api-key"], "sk-his");
    const a = answers[asked.length - 1];
    assert.ok(asked.length <= answers.length, "Claude is not asked more than this");
    if (a instanceof Response) return a;
    return new Response(JSON.stringify({ content: a === undefined ? [{ type: "text", text: "hm" }] : [{ type: "tool_use", id: "t1", name: body.tools[0].name, input: a }], stop_reason: "tool_use", usage: { input_tokens: 1000, output_tokens: 100 } }));
  }) as unknown as typeof fetch;
  return { asked, f };
}
const env = (db: D1Database, key: string | undefined = "sk-his") => ({ DB: db, OWN_ANTHROPIC_KEY: key }) as Parameters<typeof advanceHunt>[0];
const ASKS = { searches: ["rocket launch ground shook", "launch pad eyewitness"], listen_for: "the ground shook, felt it in my chest", said: true };
/** The computer, answering everything asked of it, one turn after another (src/home-pace.ts is tried in its own test). */
async function computer(db: D1Database, words: Record<string, string>, now = T0) {
  let hunt: string | null = null;
  const turn = async () => { await db.prepare("UPDATE home_fetchers SET asked = NULL WHERE user_id = 'u1'").run(); return claimLook(db, "u1", now); };
  for (let l = await turn(); l; l = await turn()) hunt = await answerLook(db, "u1", l.id, l.kind === "search" ? search(VID, OTHER) : words[l.ask], now);
  return hunt;
}

// ── what is said, as lines ──────────────────────────────────────────────

test("a caption file is read as lines that don't overlap, with YouTube's bare newlines left out, and anything else is no lines", () => {
  const l = linesOf(json3(TALK));
  assert.equal(l.length, TALK.length);
  assert.deepEqual([l[3].s, l[3].e, l[3].t], [9, 12, TALK[3]]);
  for (let i = 1; i < l.length; i++) assert.ok(l[i - 1].e <= l[i].s, "a line ends by the time the next begins");
  for (const bad of ["", "{", "[]", "{}", '{"events":3}']) assert.deepEqual(linesOf(bad), []);
});

test("from a long video, the part near what is looked for is shown, in order, with the lines around it; from one with nothing near, its opening", () => {
  const long: Line[] = Array.from({ length: 5000 }, (_, i) => ({ s: i * 3, e: i * 3 + 3, t: i === 3210 ? "the ground shook under the pad" : `line about nothing number ${i}` }));
  const got = nearLines(long, "the ground shook at the pad", 260);
  assert.ok(got.length <= 260 && got.includes(3210) && got.includes(3204) && got.includes(3222));
  assert.deepEqual(got, [...got].sort((a, b) => a - b));
  assert.equal(nearLines(long, "zebra", 260)[0], 0);
  assert.deepEqual(nearLines(long.slice(0, 5), "zebra", 260), [0, 1, 2, 3, 4], "a short one whole");
  /* Held to so many characters whatever the lines are like, which is what holds the price. */
  const wordy = long.map((l) => ({ ...l, t: `ground shook ${"word ".repeat(40)}` })), shown = shownOf(wordy, "ground shook");
  assert.ok(shown.length > 5 && shown.reduce((n, i) => n + wordy[i].t.length + 12, 0) <= SHOWN_CHARS);
  /* A part another shot uses isn't offered again. */
  const short = linesOf(json3(TALK));
  assert.deepEqual(shownOf(short, "", [{ from: 9, till: 15 }]), [0, 1, 2, 5, 6, 7, 8]);
});

test("a stretch runs from its first line to its last with a breath either side, is never a glance or longer than a shot can be", () => {
  const l = linesOf(json3(TALK));
  assert.deepEqual(stretchOf(l, 3, 6), { from: 8.7, till: 21.6 });
  assert.deepEqual(stretchOf(l, 0, 0), { from: 0, till: 3.6 });
  assert.equal(stretchOf(l, 6, 3), null);
  assert.equal(stretchOf(l, 3, 99), null);
  const long = Array.from({ length: 60 }, (_, i) => ({ s: i * 3, e: i * 3 + 3, t: "x" }));
  assert.equal(stretchOf(long, 0, Math.ceil(STRETCH.most / 3) + 1), null);
  const blip = [{ s: 5, e: 5.2, t: "ha" }];
  assert.equal(stretchOf(blip, 0, 0)!.till - stretchOf(blip, 0, 0)!.from, STRETCH.least);
});

test("a quote counts only when its words are in those lines, in order; a captioner's slip is allowed and another passage is not", () => {
  const l = linesOf(json3(TALK));
  assert.ok(quoted("When the engines lit, the whole ground shook. I could feel it", l, 3, 6));
  assert.ok(quoted("when the engines lit the whole earth shook I could feel it", l, 3, 6));
  assert.ok(!quoted("welcome back to the channel everybody", l, 3, 6), "said, but not there");
  assert.ok(!quoted("shook ground whole the lit engines the when", l, 3, 6));
  assert.ok(!quoted("the ground", l, 3, 6), "two words prove nothing");
});

// ── Claude's answers, held to what it was shown ─────────────────────────

test("Claude answers with numbers of things it was shown and never a time: anything else is refused", () => {
  assert.deepEqual(readAsks({ ...ASKS, searches: [" a  b c ", "a b c", "x", "d e f", "g h i"] }), { searches: ["a b c", "d e f"], listenFor: ASKS.listen_for, said: true });
  assert.equal(readAsks({ searches: [] }), null);
  assert.equal(readAsks("search for it"), null);
  assert.deepEqual(readChoice({ videos: [2, 2, 9, 0, 1, 3, 4] }, 4), [1, 0, 2]);
  assert.equal(readChoice({}, 4), null);
  const lines = linesOf(json3(TALK)), shown = [{ title: "A", channel: null, lines, nums: [0, 1, 3, 4, 5, 6] }];
  const good = { found: true, video: 1, first: 4, last: 7, quote: TALK[3], why: "They say it shook." };
  assert.deepEqual(readPick(good, shown), { video: 0, from: 8.7, till: 21.6, quote: TALK[3], why: "They say it shook." });
  assert.deepEqual(readPick({ ...good, found: false, why: "Nobody says it." }, shown), { none: "Nobody says it." });
  for (const [bad, about] of [[{ ...good, video: 2 }, /no video/], [{ ...good, first: 3 }, /not lines you were shown/], [{ ...good, last: 9 }, /not lines you were shown/], [{ ...good, first: 7, last: 4 }, /not lines/], [{ ...good, first: 1 }, /weren't shown/], [{ ...good, quote: "the ground was still and quiet" }, /quote is not in/], ["x", /shape/], [{ ...good, first: "0:09" }, /not lines/]] as Array<[unknown, RegExp]>) {
    const r = readPick(bad, shown);
    assert.ok("wrong" in r && about.test(r.wrong), JSON.stringify(r));
  }
  const q = pickFrom({ film: "F", section: "S", what: "W", line: "", before: "", after: "", heard: false, secs: 6 }, shown);
  assert.ok(q.includes("4 [3] when the engines lit") && q.includes("2 [3] today I went out to the pad\n…\n4 "), "its number, how long it lasts, and where something is left out");
  assert.ok(!/\b\d+:\d\d\b/.test(q), "no time is put in front of it to copy");
});

// ── asking the computer ─────────────────────────────────────────────────

test("the computer is handed words and a video's own address and nothing that could be an option; a search is what can be watched, once", () => {
  assert.equal(searchWords('--exec "rm -rf" `whoami`; $(x) DSP’s café'), "exec rm -rf whoami x DSP s café");
  assert.equal(searchWords(`-${"a".repeat(300)}`).length, 100);
  assert.deepEqual(lookForAgent({ id: "a", kind: "search", ask: "pad launch" }, 8), { look: "a", kind: "search", ask: "ytsearch8:pad launch" });
  assert.equal(lookForAgent({ id: "a", kind: "words", ask: VID }, 8).ask, `https://www.youtube.com/watch?v=${VID}`);
  const r = resultsOf(JSON.stringify({ entries: [{ id: VID, title: " A  b ", uploader: "U", duration: 61.4, view_count: null }, { id: VID, title: "again" }, { id: "UCabcdefghijklmnopqrstuv", title: "a channel" }, { id: OTHER, title: "live", live_status: "is_live" }, null, { id: "abcdefghij3" }] }));
  assert.deepEqual(r, [{ id: VID, title: "A b", channel: "U", secs: 61, views: null }]);
  assert.deepEqual(resultsOf("nope"), []);
});

test("a look is handed out once, put back when the computer went quiet, tried three times, and waits when YouTube asks for a pause; a video with no captions is an answer", async () => {
  const { raw, db } = fresh();
  await askLook(db, "u1", "h1", "words", VID, T0);
  await askLook(db, "u2", "h2", "words", VID, T0);
  const row = () => ({ ...(raw.prepare("SELECT status, tries, not_before, error FROM home_looks WHERE hunt_id = 'h1'").get() as object) }) as { status: string; tries: number; not_before: number | null; error: string };
  const a = (await claimLook(db, "u1", T0))!;
  assert.equal(await claimLook(db, "u1", T0 + 1), null, "once, and never another person's");
  assert.equal((await claimLook(db, "u1", T0 + LOOK_CLAIM_MS + 1))!.id, a.id);
  assert.equal(await failLook(db, "u2", a.id, "x", T0), null, "nobody else's to answer");
  assert.equal(await failLook(db, "u1", a.id, "HTTP Error 429: Too Many Requests", T0), "h1");
  assert.deepEqual([row().status, row().tries, row().not_before], ["queued", 1, T0 + 60 * 60_000], "it wasn't about the video, so it costs no try");
  assert.equal(await claimLook(db, "u1", T0 + 60_000), null);
  for (const h of [61, 63]) { await claimLook(db, "u1", T0 + h * 60_000); await failLook(db, "u1", a.id, "", T0 + h * 60_000); }
  assert.deepEqual([row().status, row().tries, row().error], ["failed", LOOK_TRIES, "It said nothing"]);
  /* YouTube wanting proof of a person is about the computer: nothing at all is looked up until the wait is over, and then it is. */
  await newFetcherKey(db, "u5", T0);
  await askLook(db, "u5", "h5", "words", VID, T0);
  await askLook(db, "u5", "h6", "search", "a b", T0 + 1);
  await failLook(db, "u5", (await claimLook(db, "u5", T0))!.id, "ERROR: [youtube] x: Sign in to confirm you’re not a bot.", T0);
  assert.equal(await claimLook(db, "u5", T0 + 59 * 60_000), null, "the search waits too");
  assert.ok(await claimLook(db, "u5", T0 + 60 * 60_000));
  /* No captions. */
  await askLook(db, "u1", "h3", "words", OTHER, T0);
  assert.equal(await looksDone(db, "h3"), false);
  await failLook(db, "u1", (await claimLook(db, "u1", T0))!.id, "NO WORDS", T0);
  assert.deepEqual((await looksOf(db, "h3", "words")).map((l) => [l.status, l.answer]), [["done", "[]"]]);
  assert.equal(await looksDone(db, "h3"), true);
  /* Something that can't be read is a failure, said, and never an empty answer. */
  await askLook(db, "u1", "h4", "search", "a b", T0);
  await answerLook(db, "u1", (await claimLook(db, "u1", T0))!.id, "<html>", T0);
  assert.equal((await looksOf(db, "h4", "search"))[0].error, "What came back couldn’t be read");
});

test("what a video says, read this month, isn't asked of the computer again for another shot; after a month it is", async () => {
  const { db } = fresh();
  await askLook(db, "u1", "h1", "words", VID, T0);
  await answerLook(db, "u1", (await claimLook(db, "u1", T0))!.id, json3(TALK), T0);
  await askLook(db, "u1", "h2", "words", VID, T0 + 1000);
  assert.equal(await claimLook(db, "u1", T0 + 1000), null);
  assert.equal(unpacked((await looksOf(db, "h2", "words"))[0].answer)[3].t, TALK[3]);
  await askLook(db, "u2", "h3", "words", VID, T0 + 1000);
  assert.ok(await claimLook(db, "u2", T0 + 1000), "another person's is their own");
  await askLook(db, "u1", "h4", "words", VID, T0 + 31 * 86_400_000);
  assert.ok(await claimLook(db, "u1", T0 + 31 * 86_400_000));
});

test("the program looks things up before it downloads, sends back words and nothing else, and an old one is told to update", async () => {
  assert.equal(AGENT_VERSION, "8");
  const ps = agentPs1("https://aldershot.example");
  for (const s of ["function Run-Look($look)", "'--flat-playlist', '-J', '--no-warnings', '--', $look.ask", "'--skip-download'", "'--write-auto-subs'", "'json3'", "'--', $look.ask", "/fetcher/look/{0}/fail", "'NO WORDS'", "-InFile $file"]) assert.ok(ps.includes(s), s);
  assert.ok(ps.indexOf("if ($next.look)") < ps.indexOf("elseif ($next.id)") && ps.indexOf("$next.agent -ne $Version") < ps.indexOf("if ($next.look)"));
  /* The new copy is started by the old one as it closes: it waits for the lock, and doesn't take the old one's still being there for a second program. */
  assert.ok(ps.includes("$mutex.WaitOne(20000)") && ps.includes("AbandonedMutexException") && !ps.includes("[ref]$created"));
  assert.ok(ps.includes('"$base.%(ext)s"') && ps.includes('"$base.$lang.json3"') && !ps.includes("${"));
  /* With something to look up it is noted that the computer asked, and no download is claimed for it to sit on. */
  const { raw, db } = fresh();
  await newFetcherKey(db, "u1", T0);
  raw.prepare("INSERT INTO home_fetch_jobs (id, user_id, project_id, section, block, url, at_s, created_at) VALUES ('aaaaaaaaaaaaaaaa', 'u1', 'p', 's1', 0, 'https://x.example/v', 0, 1)").run();
  assert.equal(await claimNext(db, "u1", "2", T0, true), null);
  assert.equal((raw.prepare("SELECT status FROM home_fetch_jobs").get() as { status: string }).status, "queued");
  assert.equal((raw.prepare("SELECT seen_at FROM home_fetchers").get() as { seen_at: number }).seen_at, T0);
  assert.ok(await claimNext(db, "u1", "2", T0));
});

// ── the whole of it ─────────────────────────────────────────────────────

test("one press: he searches, reads and picks, and the shot has that stretch, with the words it was chosen for, and is on the computer's list", async () => {
  const { raw, db } = fresh(), { id, at, ref } = await film(db);
  await newFetcherKey(db, "u1", T0);
  const [h] = await startHunts(db, "u1", id, [ref, ref], T0);
  assert.equal((await startHunts(db, "u1", id, [ref], T0 + 1)).length, 0, "already out for it");
  const plan = (await getFilmPlan(db, id))!, on = async () => scoutOn(ref, await filmNow(db, id, plan));
  assert.equal(await on(), "looking");
  assert.deepEqual((await inBackground(db, "u1", T0)).map((d) => d.says), ["Scout is looking for a clip"]);
  const c = claude(ASKS, { videos: [1] }, { found: true, video: 1, first: 4, last: 7, quote: TALK[3], why: "She says the ground shook." });
  const go = (starting: boolean) => advanceHunt(env(db), h, starting, c.f, () => T0 + 5);
  await go(true);
  assert.match(huntSays((await huntFor(db, id, at))!, T0, T0 + 6), /^Your computer is searching YouTube for “rocket launch ground shook” and “launch pad eyewitness”\.$/);
  await go(false);
  assert.equal(c.asked.length, 1, "nothing more is asked until the computer has answered");
  assert.equal(await computer(db, {}), h);
  await go(false);
  assert.ok(String(c.asked[1].messages[0].content).includes("1. Video 1, by Pad Watcher, 5 minutes, 1000 views\n2. Video 2"));
  assert.match(huntSays((await huntFor(db, id, at))!, T0, T0 + 6), /^Your computer is getting what is said in one video\.$/);
  assert.deepEqual(shotLive(await huntFor(db, id, at), undefined, T0 + 6), { stamp: `${h}:reading:in`, waiting: true });
  await computer(db, { [VID]: json3(TALK) });
  assert.equal(await go(false), true);
  const now = await filmNow(db, id, plan), f = now.finds.find((x) => x.ref.section === ref.section && x.ref.i === 0)!;
  assert.deepEqual([f.url, f.startS, f.tillS, f.title, f.channel, f.quote, f.yours], [`https://www.youtube.com/watch?v=${VID}`, 8, 22, "Video 1", "Pad Watcher", TALK[3], undefined]);
  assert.equal(await on(), null, "he has done what he was sent for");
  const job = (await jobForShot(db, id, ref))!;
  assert.deepEqual([job.status, job.at_s, job.title], ["queued", 8, "Video 1"]);
  assert.ok(job.from_s! < 8 && job.to_s! > 8 + now.film.sections[0].blocks[0].dur);
  assert.equal((await filmNow(db, id, (await getFilmPlan(db, id))!)).film.sections[0].blocks[0].dur, 3, "a clip under the narration leaves the shot its length");
  /* What it cost is on the row, from what Claude says it used. */
  const usd = (raw.prepare("SELECT usd FROM film_hunts").get() as { usd: number }).usd;
  assert.ok(usd > 0.005 && usd < 0.15, String(usd));
  assert.deepEqual(await inBackground(db, "u1", T0).then((x) => x.filter((d) => d.says.startsWith("Scout"))), []);
  assert.equal(await go(false), false);
  assert.equal(await go(true), false, "over is over: nothing is asked again");
});

test("a step is paid for once: two answers landing together, or one landing while Claude is being asked, start one question", async () => {
  const { db } = fresh(), { id, ref } = await film(db), [h] = await startHunts(db, "u1", id, [ref], T0);
  /* An answer landing before the first question is back finds the step taken. */
  const none = claude();
  assert.equal(await advanceHunt(env(db), h, false, none.f, () => T0), false);
  assert.equal(none.asked.length, 0);
  const c = claude(ASKS, { videos: [1] });
  await advanceHunt(env(db), h, true, c.f, () => T0);
  await computer(db, {});
  await Promise.all([advanceHunt(env(db), h, false, c.f, () => T0), advanceHunt(env(db), h, false, c.f, () => T0)]);
  assert.equal(c.asked.length, 2);
});

test("a shot of somebody speaking is made as long as they speak for, unless its length was set by hand", async () => {
  for (const byHand of [false, true]) {
    const { db } = fresh(), { id, ref } = await film(db, "sync");
    const plan = (await getFilmPlan(db, id))!;
    if (byHand) await editShot(db, id, plan, ref, { secs: 5, secsWas: 3 }, T0 - 5);
    const [h] = await startHunts(db, "u1", id, [ref], T0), c = claude(ASKS, { videos: [1] }, { found: true, video: 1, first: 4, last: 7, quote: TALK[3], why: "y" });
    await advanceHunt(env(db), h, true, c.f, () => T0);
    await computer(db, {});
    await advanceHunt(env(db), h, false, c.f, () => T0);
    await computer(db, { [VID]: json3(TALK) });
    await advanceHunt(env(db), h, false, c.f, () => T0);
    assert.ok(String(c.asked[2].messages[0].content).includes("somebody speaking, and they are heard"));
    assert.equal((await filmNow(db, id, (await getFilmPlan(db, id))!)).film.sections[0].blocks[0].dur, byHand ? 5 : 14);
  }
});

test("all of a long thought is fetched, not only the length the shot was planned at", async () => {
  const { db } = fresh(), { id, ref } = await film(db, "sync"), long = Array.from({ length: 28 }, (_, i) => `the ground shook again number ${i} and went on`);
  const [h] = await startHunts(db, "u1", id, [ref], T0), c = claude(ASKS, { videos: [1] }, { found: true, video: 1, first: 1, last: 28, quote: long[4], why: "y" });
  await advanceHunt(env(db), h, true, c.f, () => T0);
  await computer(db, {});
  await advanceHunt(env(db), h, false, c.f, () => T0);
  await computer(db, { [VID]: json3(long) });
  await advanceHunt(env(db), h, false, c.f, () => T0);
  const job = (await jobForShot(db, id, ref))!;
  assert.ok(job.to_s! >= 85, `to ${job.to_s}`);
});

test("a pick that doesn't check out is asked for once more with what was wrong, and then refused: nothing goes on the shot", async () => {
  const wrong = { found: true, video: 1, first: 4, last: 7, quote: "the ground was still and very quiet", why: "y" };
  for (const second of [wrong, { ...wrong, quote: TALK[3] }]) {
    const { db } = fresh(), { id, at, ref } = await film(db), [h] = await startHunts(db, "u1", id, [ref], T0);
    const c = claude(ASKS, { videos: [1] }, wrong, second);
    await advanceHunt(env(db), h, true, c.f, () => T0);
    await computer(db, {});
    await advanceHunt(env(db), h, false, c.f, () => T0);
    await computer(db, { [VID]: json3(TALK) });
    await advanceHunt(env(db), h, false, c.f, () => T0);
    assert.match(JSON.stringify(c.asked[3].messages[2]), /quote is not in those lines/);
    const row = (await huntFor(db, id, at))!, finds = (await filmNow(db, id, (await getFilmPlan(db, id))!)).finds;
    if (second === wrong) assert.deepEqual([row.state, row.why, finds.length], ["failed", HUNT_PROBLEMS.wrong, 0]);
    else assert.deepEqual([row.state, finds.length], ["done", 1]);
  }
});

test("coming back without it says why, what was searched and what was read, and names the videos to look at", async () => {
  const run = async (answers: unknown[], words: string, asks: object = ASKS, results = search(VID)) => {
    const { db } = fresh(), { id, at, ref } = await film(db), [h] = await startHunts(db, "u1", id, [ref], T0), c = claude(asks, ...answers);
    await advanceHunt(env(db), h, true, c.f, () => T0);
    for (let l = await claimLook(db, "u1", T0); l; l = await claimLook(db, "u1", T0)) await answerLook(db, "u1", l.id, results, T0);
    await advanceHunt(env(db), h, false, c.f, () => T0);
    for (let l = await claimLook(db, "u1", T0); l; l = await claimLook(db, "u1", T0)) words ? await answerLook(db, "u1", l.id, words, T0) : await failLook(db, "u1", l.id, "NO WORDS", T0);
    await advanceHunt(env(db), h, false, c.f, () => T0);
    const row = (await huntFor(db, id, at))!, now = await filmNow(db, id, (await getFilmPlan(db, id))!);
    assert.equal(row.state, "none");
    assert.equal(scoutOn(ref, now), "missed");
    return { row, says: huntSays(row, T0, T0) };
  };
  const no = await run([{ videos: [1] }, { found: false, video: 0, first: 0, last: 0, quote: "", why: "They only talk about the weather." }], json3(TALK));
  assert.equal(no.says, "Scout looked and came back without it. They only talk about the weather. He searched YouTube for “rocket launch ground shook” and “launch pad eyewitness” and read one video.");
  assert.deepEqual(huntRead(no.row, T0).map((v) => v.id), [VID]);
  assert.equal((await run([{ videos: [] }], "")).row.why, HUNT_NONE.choice);
  assert.equal((await run([], "", ASKS, search())).row.why, HUNT_NONE.empty);
  assert.equal((await run([{ videos: [1] }], "")).row.why, HUNT_NONE.silent);
  assert.match((await run([{ videos: [] }], "", { ...ASKS, said: false })).says, /something to see more than something said, and he can only read what is said so far\.$/);
});

test("a refusal, no key, a computer that can't, and a step that died are each said, and nobody is left waiting", async () => {
  const start = async () => { const { db } = fresh(), x = await film(db), [h] = await startHunts(db, "u1", x.id, [x.ref], T0); return { db, ...x, h }; };
  const row = async (x: { db: D1Database; id: string; at: string }) => (await huntFor(x.db, x.id, x.at))!;
  let x = await start();
  await advanceHunt(env(x.db, ""), x.h, true, claude().f, () => T0);
  assert.equal((await row(x)).why, HUNT_PROBLEMS.key);
  x = await start();
  await advanceHunt(env(x.db), x.h, true, claude(new Response('{"error":{"message":"bad sk-his"}}', { status: 400 })).f, () => T0);
  assert.equal((await row(x)).state, "failed");
  assert.ok(!JSON.stringify(await row(x)).includes("sk-his"), "never the key");
  x = await start();
  await advanceHunt(env(x.db), x.h, true, claude("not the shape").f, () => T0);
  assert.equal((await row(x)).why, HUNT_PROBLEMS.unread);
  x = await start();
  await advanceHunt(env(x.db), x.h, true, claude(new Response(JSON.stringify({ content: [{ type: "tool_use", id: "t", name: "search_for", input: ASKS }], stop_reason: "max_tokens", usage: { input_tokens: 9, output_tokens: 40 } }))).f, () => T0);
  assert.equal((await row(x)).why, HUNT_PROBLEMS.cut, "half an answer is never used");
  x = await start();
  await advanceHunt(env(x.db), x.h, true, claude(ASKS).f, () => T0);
  for (let n = 0; n < LOOK_TRIES; n++) for (let l = await claimLook(x.db, "u1", T0 + n * 61_000); l; l = await claimLook(x.db, "u1", T0 + n * 61_000)) await failLook(x.db, "u1", l.id, "ERROR: no route", T0 + n * 61_000);
  await advanceHunt(env(x.db), x.h, false, claude().f, () => T0);
  assert.equal(huntSays(await row(x), T0, T0), "Scout couldn’t finish. Your computer couldn’t do the search. ERROR: no route");
  assert.equal((await huntRuns(x.db, x.id, T0))[0].status, "failed");
  /* Died partway, or a computer that was never turned on again. */
  assert.deepEqual(huntNow({ state: "asking", moved_at: T0, why: null }, T0 + STEP_STALE_MS + 1), { state: "failed", why: HUNT_PROBLEMS.stopped });
  assert.equal(huntNow({ state: "searching", moved_at: T0, why: null }, T0 + STEP_STALE_MS + 1).state, "searching", "a computer that is off is waited for");
  assert.deepEqual(huntNow({ state: "reading", moved_at: T0, why: null }, T0 + COMPUTER_STALE_MS + 1), { state: "failed", why: HUNT_PROBLEMS.away });
  x = await start();
  await advanceHunt(env(x.db), x.h, true, claude(ASKS).f, () => T0);
  assert.match(huntSays(await row(x), T0 - 3_600_000, T0), /^Scout needs your computer for this\. /);
  assert.equal((await huntsOut(x.db, "u1", T0 + COMPUTER_STALE_MS + 1)).length, 0);
});

test("only an owner with the home downloader on and a Claude key of their own can send him there", async () => {
  const { db } = fresh();
  const can = (key: string, owner: number) => canHunt({ DB: db, OWN_ANTHROPIC_KEY: key }, { id: "u1", is_owner: owner });
  assert.equal(await can("k", 1), false, "no downloader");
  await newFetcherKey(db, "u1", T0);
  assert.deepEqual([await can("k", 1), await can(" ", 1), await can("k", 0)], [true, false, false]);
});

test("a link says whether Scout or the person put it there, and nothing else can be claimed for it", () => {
  const rule = (link: object) => parseSectionRule({ kind: "link", section: "s1", block: 0, text: "t", link }, "r", true, 3).link;
  assert.deepEqual(rule({ url: "https://a.example/v", atS: 8, tillS: 22, by: "scout", title: "T", said: "S" }), { url: "https://a.example/v", atS: 8, tillS: 22, by: "scout", title: "T", said: "S" });
  assert.throws(() => rule({ url: "https://a.example/v", by: "person" }));
  assert.throws(() => rule({ url: "https://a.example/v", checked: true }));
  assert.equal(HUNT.reads, 3);
});
