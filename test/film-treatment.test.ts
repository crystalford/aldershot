/**
 * THE TREATMENT (decision 285).
 *
 * Acceptance in the person's terms: a new chat opens my video and can say
 * what it is about and what it must never do, without my explaining. When it
 * breaks one of those it is told so, in numbers. I say when the plan is
 * right, and nobody else can. What I turned down isn't suggested again.
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { connectServer } from "../src/connect-tools.ts";
import { addFilmClip } from "../src/film-clips.ts";
import { filmNow, getFilmPlan } from "../src/film-store.ts";
import { agree, broken, EMPTY, MOST, momentsNow, nextSteps, readTreatment, saveTreatment, shotsOf, treatmentOf, treatments, type Rule, type Treatment } from "../src/film-treatment.ts";
import { setWide } from "../src/film-wide.ts";
import { copyFilm } from "../src/film-versions.ts";
import { pressed, renderTreatment } from "../src/ui/pages/film-treatment.ts";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";

const SCRIPT = "# Gate\n\nIn 1895 somebody filmed people leaving work.\n[clip: The 1895 crowd]\n\n[quiet: A man welding | 6 seconds]\n\n[quiet: A robot welding | 3 seconds]\n\nI wanted to know where everybody went.\n[clip: The empty factory]";
async function world() {
  const raw = new DatabaseSync(":memory:");
  realSchema(raw);
  raw.exec("PRAGMA foreign_keys = OFF");
  raw.prepare("INSERT INTO v2_users (id, email, created_at) VALUES ('u1', 'a@example.com', 1)").run();
  const db = fakeD1(raw) as unknown as D1Database, s = connectServer(db, "u1", "g1", "https://x.test"), call = async (name: string, args: Record<string, unknown>) => { const r = await s.call(name, args); return { ok: !r.isError, says: (r.content[0] as { text: string }).text }; };
  await call("start_film", { title: "Factory", script: SCRIPT });
  const id = (raw.prepare("SELECT id FROM v2_projects").get() as { id: string }).id, now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const put = async (n: number, key: string, fromMs = 0) => { const k = shotsOf(await now()).key(n)!; await addFilmClip(db, { projectId: id, ref: { section: k.section, i: k.i }, key, mime: "video/mp4", durMs: 60_000, startMs: fromMs }); };
  return { raw, db, call, id, now, put, write: (args: Record<string, unknown>) => call("write_treatment", { film_id: id, why: "a reason", ...args }) };
}
const MOMENTS = [{ name: "The gate opens", one: "The 1895 crowd", two: "Silence", words: "", shots: [1] }, { name: "The hands go", one: "A man welding", two: "", shots: [2, 3] }];

test("ACCEPTANCE: a new chat opens the video and is told what it is about, what it must not do and what to do next, before anything else", async () => {
  const w = await world();
  assert.match((await w.call("get_film", { film_id: w.id })).says, /It has no treatment yet/);
  const wrote = await w.write({ about: "What happens to a country that stops making things.", moments: MOMENTS, rules: [{ says: "No section titles", measure: "no_section_titles" }, { says: "Colour arrives with the present" }], leave_out: "Maps and dates.", turned_down: [{ what: "Opening on the news", why: "Everybody does that" }] });
  assert.ok(wrote.ok, wrote.says);
  assert.match(wrote.says, /\/film\/treatment/);
  const says = (await w.call("get_film", { film_id: w.id })).says, [top] = says.split("The script as it is now");
  assert.ok(says.indexOf("THE TREATMENT") < says.indexOf("The script as it is now"));
  for (const want of [/not agreed by the person yet/, /by a connected chat: a reason/, /About: What happens to a country/, /Moments, 0 of 2 cut/, /- The gate opens: waiting for footage \(shot 1\)/, /- No section titles/, /- The hands go: no second half yet/, /Left out: Maps and dates/, /don't suggest again: Opening on the news/, /“The hands go” has no second half\. Look for what answers “A man welding”/]) assert.match(top!, want);
  const short = top!.slice(top!.indexOf("THE TREATMENT"), top!.indexOf("read_treatment has all of it"));
  assert.ok(short.split(/\s+/).length < 260, `short enough to send every time: ${short.split(/\s+/).length} words`);
  const whole = (await w.call("read_treatment", { film_id: w.id })).says;
  for (const want of [/Two: not found yet/, /Colour arrives with the present \(can't be measured: look for yourself\)/, /Opening on the news: Everybody does that/]) assert.match(whole, want);
});

test("ACCEPTANCE: a change that breaks a rule says which and by how much, one that can be seen coming says so before, and nothing is claimed about a rule nobody can measure", async () => {
  const w = await world();
  await w.write({ rules: [{ says: "Nobody talks over the hands", measure: "no_talking", shots: [2, 3] }, { says: "Little said", measure: "most_narration", most: 20 }, { says: "It should feel cold" }] });
  const over = SCRIPT.replace("[quiet: A robot welding | 3 seconds]", "And then the robots came for all of it, every last weld.\n[clip: A robot welding]");
  const before = await w.call("preview_script_change", { film_id: w.id, script: SCRIPT.replace("where everybody went", "where everybody went, and what they did when they got there, and who it was that told them to go") });
  assert.match(before.says, /“Little said”: there would be 31 words of narration, and the most is 20/);
  const after = await w.call("change_script", { film_id: w.id, script: over });
  assert.match(after.says, /The treatment says otherwise about one thing:\n- “Little said”: there are \d+ words/);
  assert.doesNotMatch(after.says, /cold/);
});

test("each measure is of the video as it stands", async () => {
  const w = await world(), rule = (r: Partial<Rule>): Treatment => ({ ...EMPTY, rules: [{ says: "x", ...r } as Rule] }), is = async (r: Partial<Rule>) => broken(rule(r), await w.now()).map((b) => b.what);
  for (const [m, wide] of [["no_section_titles", "sections"], ["no_credits_on_screen", "credits"], ["no_captions", "captions"]] as const) {
    await setWide(w.db, w.id, wide, true);
    assert.equal((await is({ measure: m })).length, 1, `${m} while it is on`);
    await setWide(w.db, w.id, wide, false);
    assert.deepEqual(await is({ measure: m }), [], `${m} while it is off`);
  }
  assert.match((await is({ measure: "longest_hold", most: 5 }))[0]!, /shot 2 holds longer than 5 seconds \(6 seconds\)/);
  assert.deepEqual(await is({ measure: "longest_hold", most: 6 }), []);
  const k = shotsOf(await w.now());
  assert.deepEqual(await is({ measure: "longest_hold", most: 5, shots: [k.key(3)!] }), [], "only where it holds");
  assert.match((await is({ measure: "no_talking", shots: [k.key(1)!, k.key(2)!] }))[0]!, /somebody talks over shot 1$/);
  assert.match((await is({ measure: "longest_video", most: 5 }))[0]!, /and the most is 0:05/);
  assert.deepEqual(await is({ measure: "longest_video", most: 500 }), []);
  await w.put(1, "a.mp4", 10_000);
  await w.put(4, "a.mp4", 40_000);
  assert.deepEqual(await is({ measure: "nothing_twice" }), [], "two parts of one video are two things");
  await w.put(4, "a.mp4", 11_000);
  assert.match((await is({ measure: "nothing_twice" }))[0]!, /on shot 4 and on an earlier shot/);
});

test("a moment keeps its shots when lines go in above it, says when they have gone, and is in the video once what is seen is there", async () => {
  const w = await world();
  await w.write({ moments: MOMENTS });
  const states = async () => momentsNow((await treatmentOf(w.db, w.id))!.t, await w.now()).map((m) => [m.state, m.shots]);
  assert.deepEqual((await states())[0], ["waiting", [1]]);
  await w.put(1, "gate.mp4");
  assert.deepEqual((await states())[0], ["cut", [1]]);
  await w.call("change_script", { film_id: w.id, script: SCRIPT.replace("# Gate\n\n", "# Gate\n\nA line before.\n\nAnother.\n\n") });
  assert.deepEqual((await states())[0], ["cut", [3]]);
  await w.call("change_script", { film_id: w.id, script: "# Gate\n\nSomething else altogether." });
  assert.deepEqual((await states())[0], ["lost", []]);
  assert.match(nextSteps((await treatmentOf(w.db, w.id))!.t, await w.now()).join(), /aren't in the script any more/);
});

test("only the parts given change; what was turned down stays turned down; and what won't do is said", async () => {
  const w = await world();
  await w.write({ about: "One", look: "Cold", turned_down: [{ what: "Maps", why: "slideshow" }], moments: MOMENTS });
  await w.write({ about: "Two", turned_down: [{ what: "Glitches" }], moments: [{ name: "The gate opens", one: "The crowd" }] });
  const t = (await treatmentOf(w.db, w.id))!.t;
  assert.deepEqual([t.about, t.look, t.dropped.map((x) => x.what), t.moments.length, t.moments[0]!.shots.length], ["Two", "Cold", ["Maps", "Glitches"], 1, 1], "a moment written again keeps its shots");
  for (const [args, why] of [[{ rules: [{ says: "x", measure: "vibes" }] }, /isn't something that can be measured/], [{ rules: [{ says: "Short holds", measure: "longest_hold" }] }, /how many seconds/], [{ rules: [{ says: "Hush", measure: "no_talking" }] }, /needs the shots/], [{ moments: [{ name: "x", shots: [99] }] }, /no shot 99/], [{ moments: Array(MOST.moments + 1).fill({ name: "x" }) }, /short enough to hold in your head/], [{ why: " " }, /what changed it/]] as const) {
    const r = await w.write(args);
    assert.ok(!r.ok && why.test(r.says), r.says);
  }
  assert.equal((await treatments(w.db, w.id)).length, 2, "nothing refused is kept");
  assert.match((await w.write({ about: "Two" })).says, /says already/);
  const odd = readTreatment({ about: 7, moments: "x", rules: null }, EMPTY, () => null);
  assert.ok("t" in odd && odd.t.about === "" && odd.t.moments.length === 0);
});

test("agreeing is the person's, on the plan they were looking at; a change asks again; and two people writing at once don't write over each other", async () => {
  const w = await world();
  await w.write({ about: "One" });
  const a = (await treatmentOf(w.db, w.id))!;
  await w.write({ about: "Two" });
  const b = (await treatmentOf(w.db, w.id))!;
  assert.equal(await agree(w.db, w.id, a.id), false, "not the one before");
  assert.equal(await agree(w.db, "other", b.id), false);
  assert.equal(await agree(w.db, w.id, b.id), true);
  assert.match((await w.call("get_film", { film_id: w.id })).says, /THE TREATMENT \(agreed /);
  await w.write({ about: "Three" });
  assert.equal((await treatmentOf(w.db, w.id))!.agreedAt, null);
  assert.equal(await saveTreatment(w.db, w.id, { ...EMPTY, about: "Late" }, "person", "", b.id), "moved");
  assert.equal((await treatmentOf(w.db, w.id))!.t.about, "Three");
});

test("a copy of a video has its plan, and somebody else's video can't be read or written", async () => {
  const w = await world();
  await w.write({ about: "One" });
  w.raw.prepare("INSERT INTO v2_projects (id, user_id, kind, title, created_at, updated_at) SELECT 'copy', user_id, kind, 'Copy', 1, 1 FROM v2_projects").run();
  assert.ok(await copyFilm(w.db, w.id, "copy"));
  assert.equal((await treatmentOf(w.db, "copy"))!.t.about, "One");
  const theirs = connectServer(w.db, "u2", "g2", "https://x.test");
  for (const tool of ["read_treatment", "write_treatment"]) assert.ok((await theirs.call(tool, { film_id: w.id, why: "x", about: "x" })).isError);
});

test("the page shows it, lets each part be changed, and nothing written in one is markup", async () => {
  const w = await world();
  await w.write({ about: "<b>bold</b>", moments: MOMENTS, rules: [{ says: "No section titles", measure: "no_section_titles" }] });
  await setWide(w.db, w.id, "sections", true);
  const kept = await treatments(w.db, w.id), html = renderTreatment({ projectId: w.id, kept, now: await w.now() });
  assert.ok(!html.includes("<b>bold") && html.includes("&lt;b&gt;bold"));
  for (const want of [/This is the plan/, /Not found yet/, /Waiting for footage/, /Broken<\/span><span data-content>: section titles are on/]) assert.match(html, want);
  const t = kept[0]!.t, one = (f: Record<string, unknown>) => pressed(t, f) as unknown as Treatment | null;
  assert.equal(one({ do: "part", part: "look", text: " Cold " })!.look, "Cold");
  assert.deepEqual(one({ do: "moment", n: "0", name: "Renamed", one: "a", two: "b", words: "" })!.moments[0], { name: "Renamed", one: "a", two: "b", words: "", shots: t.moments[0]!.shots });
  assert.equal(one({ do: "moment", n: "", name: "Another" })!.moments.length, 3);
  assert.equal(one({ do: "moment-out", n: "0" })!.moments[0]!.name, "The hands go");
  assert.equal(one({ do: "rule", says: "Short", measure: "longest_hold", most: "4" })!.rules[1]!.most, 4);
  for (const no of [{ do: "rule", says: "Short", measure: "longest_hold", most: "" }, { do: "part", part: "moments", text: "x" }, { do: "moment-out", n: "" }, { do: "moment-out", n: "9" }, { do: "moment", name: " " }, {}]) assert.equal(one(no), null, JSON.stringify(no));
  assert.match(renderTreatment({ projectId: w.id, kept: [], now: await w.now() }), /There is no plan yet/);
});

test("a set piece in the plan that nobody has made is the next thing to do, until something drawn goes by its name", async () => {
  const w = await world();
  await w.write({ about: "x", set_pieces: [{ name: "Robots take over", shows: "The frame fills with machines." }] });
  const t = (await treatmentOf(w.db, w.id))!.t, now = await w.now();
  assert.equal(t.sets.length, 1);
  assert.match(nextSteps(t, now).join(), /“Robots take over” isn't made yet/);
  assert.ok(!/isn't made yet/.test(nextSteps(t, { ...now, pieces: { list: [{ name: "The robots take over, in two shots" }] } as never }).join()));
});
