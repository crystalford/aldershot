import test from "node:test";
import { sayRule } from "../src/own-style.ts";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { fakeD1, realSchema } from "./helpers/fake-d1.ts";
import { applyEdits, becauseOf, EDITOR_MOST, EDITOR_OUT_MOST, EDITOR_SAY, editorEdits, editorSystem, EDITS, editSystem, editUser, editView, ended, isEditish, isEditorPass, isUndo, quickEdit, quoted, readEdits, type Edit } from "../src/film-edit.ts";
import { editFilm, EDITOR_NONE, EDIT_UNREAD, editSaid } from "../src/film-edit-run.ts";
import { sayToFilm } from "../src/film-talk-store.ts";
import { filmChanges, watchFilm } from "../src/film-watch.ts";
import { becauseNow } from "../src/film-watch-store.ts";
import { addFilmRule, createFilmFromScript, filmNow, getFilmPlan, overRule } from "../src/film-store.ts";
import { filmTalk } from "../src/film-talk-store.ts";
import { resolveFor } from "../src/models.ts";

const v = (id: string) => `https://www.youtube.com/watch?v=${id.padEnd(11, "0").slice(0, 11)}`, clip = (id: string, more = "") => `[clip: ${id} | ${v(id)} | 0:10-0:16 | A channel | needs permission${more}]`;
/* 1 his line over a clip; 2 somebody heard; 3 his line over a clip; 4 a quiet clip; 5 his line over two clips. */
const SCRIPT = `# One

He told everybody he had never been late.
${clip("desk")}

"I have never once been late for anything in my life."
${clip("him", " | own sound")}

He was late that same morning.
${clip("door")}

# Two

[quiet: The empty street | ${v("street")} | 0:05-0:09 | A | free]

They waited, and then they gave up on him.
${clip("queue")}
[then: The hall | ${v("hall")} | 0:20-0:24 | A | free]`;

async function film(script = SCRIPT) {
  const raw = new DatabaseSync(":memory:"); realSchema(raw); raw.exec("PRAGMA foreign_keys = OFF");
  const db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Late", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!), at = async () => watchFilm(await now());
  let t = Date.now();
  const say = async (said: string, shot = 0, ask?: (s: string, u: string) => Promise<unknown>) => editFilm(db, { userId: "u1", project: { id, title: "Late" }, said, at: shot ? (await at()).shots[shot - 1].k : null, ...(ask ? { ask } : { quick: true }) }, (t += 10_000));
  return { raw, db, id, now, at, say };
}
const parts = async (f: Awaited<ReturnType<typeof film>>) => (await f.at()).shots.map((s) => s.t);

test("ACCEPTANCE: said under the film, each move is done to the shot it is on, for nothing, and what is said back is what is different", async () => {
  const cases: Array<[string, number, RegExp, number, RegExp]> = [
    ["Freeze him there.", 2, /^Done\. Stops the picture under your line/, 3, /\[freeze\]/],
    ["please hold on him for a second", 2, /^Done\. Stays on them after they finish/, 2, /hold 1\.5/],
    ["run it back", 2, /^Done\. A new shot, “I have never once/, 3, /^\[run it back: /],
    ["run back “never once”", 2, /^Done\. A new shot, “never once/, 3, /\[run it back: "never once"\]/],
    ["zoom in on “never”", 2, /^Done\. Jumps in on “never” on “I have never/, 2, /\[closer: "never"\]/],
    ["put “Eleven times.” on the screen when he says “never”", 2, /^Done\. Puts “Eleven times\.” on the screen/, 2, /\[on screen: Eleven times\. \| on "never"\]/],
    ["Make it stutter", 1, /^Done\. Catches as it starts/, 1, /\[stutter\]/],
    ["circle his face", 1, /^Done\. Puts a ring round the face/, 1, /\[circle: the face\]/],
    ["line up their faces", 5, /^Done\. Holds the faces in one place/, 5, /face lock/],
    ["use the best frame of each", 5, /^Done\. Starts where their eyes are open and they face you/, 5, /best face/],
    ["put them side by side", 5, /^Done\. Puts the clips on at once/, 5, /side by side/],
    ["slow it down", 1, /^Done\. Slows the clip down/, 1, /slow 60/],
    ["kill the music", 3, /^Done\. Takes the music out/, 3, /\[no music\]/],
    ["stop everything before this line", 3, /^Done\. The music stops dead/, 3, /\[sound out\]/],
    ["change “that same morning” to “that very day”", 0, /^Done\. Says it another way on “He was late that very day/, 3, /^He was late that very day\./],
  ];
  for (const [said, on, back, shot, now] of cases) {
    const f = await film(), was = await parts(f), r = await f.say(said, on);
    assert.ok(r?.did, `${said}: ${r?.says ?? "not read"}`);
    assert.match(r!.says, back, said);
    const is = await parts(f);
    assert.match(is[shot - 1], now, said);
    assert.equal(is.filter((x) => !was.includes(x)).length, 1, `${said}: one shot is different and no other`);
  }
});

test("a shot taken out, moved, and opened on", async () => {
  const f = await film();
  assert.match((await f.say("take this out", 4))!.says, /^Done\. Takes out “The empty street”/);
  assert.equal((await parts(f)).length, 4);
  assert.equal((await f.at()).shots[3].h, "# Two", "its section keeps its heading");
  assert.match((await f.say("move it to the start", 3))!.says, /^Done\. Moves “He was late/);
  assert.match((await parts(f))[0], /^He was late/);
  const g = await film();
  assert.ok((await g.say("open the video on this", 2))!.did);
  assert.match((await parts(g))[0], /I have never once been late/);
});

test("undo, said, puts back the last change and nothing further; and there is nothing to undo before there is one", async () => {
  const f = await film(), was = await parts(f);
  assert.equal(await f.say("undo that"), null);
  await f.say("freeze him", 2);
  const back = await f.say("undo that");
  assert.deepEqual([back!.did, await parts(f)], [true, was]);
  assert.match(back!.says, /^Put back\. The picture is no longer stopped/);
  assert.deepEqual(await f.say("undo"), { says: "The last change is already put back.", did: false });
  assert.deepEqual(await parts(f), was);
});

test("only what is wholly one of them is read by rule", async () => {
  const film0 = await (await film()).at();
  for (const no of ["stop the film feeling slow", "freeze him and then run it back", "take it easy", "the music is too loud", "I love this", "cut", "make it stutter less", "change “nobody” to “x”", "should I freeze him?", "zoom in on the bit that matters"]) assert.equal(quickEdit(no, film0, 2), null, no);
  assert.equal(quickEdit("freeze him", film0, null), null, "nobody is on a shot: who he is isn't known");
  assert.deepEqual(quickEdit("on shot 2, hold on him", film0, 1), { shot: 2, do: "hold" });
  assert.deepEqual(quickEdit("freeze him on shot 2", film0, 5), { shot: 2, do: "freeze" });
  assert.equal(quickEdit("freeze him on shot 9", film0, 5), null);
  for (const u of ["Undo", "undo that", "put it back", "take that back"]) assert.ok(isUndo(u), u);
  assert.ok(!isUndo("undo the freeze"));
});

test("what can't be done is said with why, and nothing is changed", async () => {
  const cases: Array<[string, number, RegExp]> = [
    ["make it stutter", 2, /^On “I have never once been late for anything in…”: the stutter needs a clip nobody is heard in\.$/],
    ["hold on him", 1, /^On “.+”: staying on them needs a clip where somebody is heard\.$/],
    ["run it back", 3, /needs a clip where somebody is heard/],
    ["go closer on “always”", 2, /has to land on words that are said in that shot/],
    ["put them side by side", 1, /needs two clips or more/],
    ["light sweep here", 1, /can’t be on the first shot/],
  ];
  for (const [said, on, why] of cases) {
    const f = await film(), was = await parts(f), r = await f.say(said, on);
    assert.deepEqual([r?.did, await parts(f)], [false, was], said);
    assert.match(r!.says, why, said);
    assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM film_scripts").get()!.n, 0, "and no script was put in");
  }
  /* One that couldn't be read is said so, and is not answered as if it had been a question. */
  const f = await film(), was = await parts(f), r = await f.say("tighten the middle", 2, async () => { throw new Error("no answer"); });
  assert.deepEqual([r?.did, r?.says, await parts(f)], [false, EDIT_UNREAD, was]);
  assert.equal(ended("Takes out “He was late.”"), "Takes out “He was late.”");
  assert.equal(ended("Puts it on “never”"), "Puts it on “never”.");
});

test("ACCEPTANCE: an editor goes over the whole film: a few moves, each with why, none that writes, and the reason is with the shot it was about", async () => {
  for (const s of [EDITOR_SAY, "go over the film", "Look through the whole video as an editor would", "edit the whole film for me", "run through it"]) assert.ok(isEditorPass(s), s);
  for (const s of ["go over what he said", "go over the bit about the door", "edit the title", "look at this", "tighten the middle"]) assert.ok(!isEditorPass(s), s);
  const sys = editorSystem();
  for (const no of ["- say:", "- add_line:", "- show:", "- title:", "- on_screen:", "- kept:", "- draw:"]) assert.ok(!sys.includes(no), no);
  assert.ok(sys.includes("- hold:") && /haven't seen the pictures/.test(sys) && /No scores/.test(sys));

  const f = await film(), a = await f.at(), asked: string[] = [];
  const ask = async (s: string, u: string) => { asked.push(s, u); return { response: { edits: [
    { shot: 2, do: "run_back", text: "never once", because: "The next line is what makes this false." },
    { shot: 3, do: "say", text: "He was late every day.", because: "Better." },
    { shot: 1, do: "take_out" },
    { shot: 5, do: "light_sweep", because: "The film turns here." },
    { shot: 9, do: "hold", because: "There is no shot nine." },
  ] } }; };
  const r = await editFilm(f.db, { userId: "u1", project: { id: f.id, title: "Late" }, said: EDITOR_SAY, ask, measured: () => ["Every shot is as long as the last: 1; 2; 3"] });
  assert.equal(asked[0], sys);
  assert.ok(asked[1].includes("- Every shot is as long as the last") && !asked[1].includes("http"));
  const b = await f.at(), { steps } = filmChanges(a, b, 12);
  assert.deepEqual(steps.map((s) => s.did).sort(), ["changed", "new"], "the one that writes and the one with no reason aren't made");
  assert.match(r!.says, /^Done\. 2 things changed\..* Each one plays back with why, and you can undo any of them\.$/);
  assert.deepEqual(await becauseNow(f.db, f.id), { [`after ${a.shots[1].k}`]: "The next line is what makes this false.", [a.shots[4].k]: "The film turns here." });
  /* The next change of the film is somebody's own, with no reason to give. */
  await f.say("undo that");
  assert.equal(await becauseNow(f.db, f.id), null);
  assert.deepEqual((await f.at()).shots.map((s) => s.t), a.shots.map((s) => s.t));

  const none = await editFilm(f.db, { userId: "u1", project: { id: f.id, title: "Late" }, said: EDITOR_SAY, ask: async () => ({ response: { edits: [] } }) });
  assert.deepEqual(none, { says: EDITOR_NONE, did: false });
  const many = Array.from({ length: 12 }, (_, i): Edit => ({ shot: i + 1, do: i % 2 ? "take_out" : "hold", because: "So." }));
  assert.deepEqual([editorEdits(many).length, editorEdits(many).filter((e) => e.do === "take_out").length], [EDITOR_MOST, EDITOR_OUT_MOST]);
  assert.deepEqual(becauseOf(a, [{ shot: 2, do: "freeze", because: "x" }]), { [a.shots[1].k]: "x", [a.shots[2].k]: "x" }, "a stop is on the line after him");
});

test("a reason points at other shots by their words, since nobody can see a number, and a stop isn't put beside a stop", async () => {
  const f = await film(), a = await f.at(), say = (t: string) => Object.values(becauseOf(a, [{ shot: 1, do: "hold", because: t }]))[0];
  assert.equal(say("It repeats shot 3's line, and adds nothing."), "It repeats “He was late that same morning.”’s line, and adds nothing.".replace("“He was late that same morning.”", quoted("He was late that same morning.")));
  assert.equal(say("The sweep is on shots 4, 6 and 7 already."), "The sweep is on several shots already.");
  assert.equal(say("Like the shot 40 one."), "Like that shot one.");
  assert.equal(say("He is 40 and it is 1951."), "He is 40 and it is 1951.");
  assert.match(editorSystem(), /never by its number/);
  const two = applyEdits(a, [{ shot: 3, do: "music", text: "out" }, { shot: 4, do: "music", text: "out" }, { shot: 5, do: "music", text: "down" }]);
  assert.deepEqual([two.did.map((e) => e.shot), two.cant.map((c) => c.why)], [[3, 5], ["already stops dead on the shot beside it"]]);
});

test("said in the conversation, it is asked of the editor before anything else reads it", async () => {
  const f = await film(), hows: string[] = [], now = await f.now();
  await sayToFilm(f.db, f.id, { film: now.film, targetS: 60, busy: new Set(), ceilingUsd: null, edit: async (_t: string, how: string) => { hows.push(how); return how === "read" ? { says: "Done.", did: true } : null; } } as never, EDITOR_SAY, null);
  assert.deepEqual(hows, ["rule", "read"]);
  assert.equal((await filmTalk(f.db, f.id)).at(-1)!.text, "Done.");
});

test("a film whose script already can't be laid out says that, and doesn't blame the edit", async () => {
  const f = await film(), plan = (await getFilmPlan(f.db, f.id))!, k = (await f.at()).shots[1].k.split(":");
  await addFilmRule(f.db, f.id, overRule(plan, { section: k[0], i: Number(k[1]), over: { stutter: true } }), plan.acts.length);
  assert.match((await parts(f))[1], /\[stutter\]/);
  const r = await f.say("cut this shot", 1);
  assert.match(r!.says, /^Something already in the video’s script has to be put right first\. \[stutter\] is under a clip that is heard\./);
  assert.equal(r!.did, false);
  assert.equal(await f.say("what is this about", 1), null, "and what is no edit isn't answered as one");
});

test("the model is shown the film by number, with no link and no time of a clip, and can answer with neither", async () => {
  const f = await film(), a = await f.at(), view = editView(a);
  assert.doesNotMatch(view, /https?:|\d:\d\d/);
  assert.match(view, /^# One\n1\. \([\d.]+s\) NARRATOR: “He told everybody he had never been late\.” \| on screen: clip desk/);
  assert.match(view, /2\. \([\d.]+s\) HEARD IN THE CLIP: “I have never once been late/);
  assert.match(view, /# Two\n4\. \([\d.]+s\) nobody talks \| on screen: quiet The empty street/);
  assert.match(view, /5\. .*clip queue; and The hall/);
  const user = editUser(a, "tighten it", 2, { shelf: ["I’ll allow it"], before: ["They: hello"] });
  assert.match(user, /On their shelf: I’ll allow it/);
  assert.match(user, /They are on shot 2\.\n\nWhat they asked for: tighten it$/);
  for (const k of Object.keys(EDITS)) assert.ok(editSystem().includes(`- ${k}: `), k);
  const r = readEdits({ response: { edits: [{ shot: 2, do: "closer", on: "never" }, { shot: 99, do: "freeze" }, { shot: 1, do: "explode" }, { shot: 1.5, do: "hold" }, { shot: 3, do: "move", after: 40 }, { shot: 4, do: "toString" }], cant: "" } }, 5)!;
  assert.deepEqual([r.edits, r.dropped], [[{ shot: 2, do: "closer", on: "never" }], 5]);
  assert.equal(readEdits("not an answer", 5), null);
  assert.deepEqual(readEdits('```json\n{"edits": [], "cant": "There is no rain in it."}\n```', 5), { edits: [], cant: "There is no rain in it.", dropped: 0 });
});

test("several at once are one change; one that can't be done doesn't cost the others; and their words stay theirs", async () => {
  const f = await film(), was = await parts(f), asked: string[] = [];
  const answer: { edits: Edit[] } = { edits: [
    { shot: 2, do: "keep_words", text: "I have never once been late" },
    { shot: 2, do: "keep_words", text: "I am always late" },
    { shot: 2, do: "say", text: "I am always late." },
    { shot: 4, do: "longer" },
    { shot: 1, do: "take_out" },
    { shot: 5, do: "say", text: "They gave up on him." },
    { shot: 3, do: "add_line", text: "By two hours." },
    { shot: 3, do: "add_line", text: "By two hours." },
  ] };
  const r = await f.say("tighten this", 2, async (_s, u) => { asked.push(u); return { response: answer }; });
  assert.equal(asked.length, 1);
  const is = await parts(f);
  assert.equal(is.length, 5);
  assert.match(is[0], /^"I have never once been late"\n\[clip: him/);
  assert.match(is[1], /^He was late that same morning/);
  assert.equal(is[2], "By two hours.");
  assert.match(is[3], /6 seconds\]$/);
  assert.match(is[4], /^They gave up on him\.\n\[clip: queue[\s\S]*\[then: The hall/, "its clips stay under the new line");
  assert.match(r!.says, /^Done\. 5 things changed\./);
  assert.match(r!.says, /On “I have never once[^”]*…”: trimming it has to land on words that are said in that shot\. On “I have never once[^”]*…”: changing the line can’t change what somebody says in a clip\.$/);
  assert.equal(f.raw.prepare("SELECT COUNT(*) AS n FROM film_scripts").get()!.n, 1);
  await f.say("undo");
  assert.deepEqual(await parts(f), was);
});

test("a move that would leave a script nobody can read is left out by itself", async () => {
  const a = await (await film()).at(), r = applyEdits(a, [{ shot: 3, do: "show", text: "the harbour" }, { shot: 2, do: "hold" }], "T", (s) => s.replace("[clip: the harbour]", "[clip: a | https://a.example/x.mp4 | https://b.example/y.mp4]"));
  assert.deepEqual([r.did.map((e) => e.do), r.cant.map((c) => c.edit.do)], [["hold"], ["show"]]);
  assert.match(r.cant[0].why, /has two links in it/);
  assert.match(r.script, /\[hold\]/);
  assert.doesNotMatch(r.script, /harbour|a\.example/);
});

test("taking an effect off, wherever the script has it; and what lands on a word goes with a line that loses it", async () => {
  const f = await film(), ask = (edits: Edit[]) => async () => ({ response: { edits } });
  await f.say("x", 2, ask([{ shot: 2, do: "hold" }, { shot: 2, do: "closer", on: "never" }, { shot: 5, do: "side_by_side" }, { shot: 3, do: "freeze" }, { shot: 1, do: "on_screen", text: "Really?", on: "never" }]));
  assert.match((await parts(f)).join("\n"), /hold 1\.5[\s\S]*closer[\s\S]*freeze[\s\S]*side by side/);
  await f.say("x", 2, ask([{ shot: 2, do: "undo_move", text: "hold" }, { shot: 2, do: "undo_move", text: "closer" }, { shot: 5, do: "undo_move", text: "side by side" }, { shot: 1, do: "say", text: "He told everybody he was on time." }]));
  const is = await parts(f);
  assert.doesNotMatch(is[1] + is[4], /hold|closer|side by side/);
  assert.equal(is[0].includes("Really?"), false);
  assert.match((await f.say("x", 2, ask([{ shot: 2, do: "undo_move", text: "hold" }])))!.says, /^On “I have never once.+, there’s none of that to take off\.$/);
});

test("in the conversation: an edit is done and kept there, a question and a rule go where they always did, and with nothing to read it an edit is answered as before", async () => {
  const f = await film(), now = await f.now(), plan = (await getFilmPlan(f.db, f.id))!, hows: string[] = [];
  const say = (text: string, back: { says: string; did: boolean } | null) => sayToFilm(f.db, f.id, { film: now.film, targetS: plan.targetS, ceilingUsd: 1, busy: new Set(), wide: now.wide, edit: async (_t, how) => { hows.push(how); return how === "read" ? back : null; } }, text, null);
  await say("make him sound more worried and cut to the hall", { says: "Done.", did: true });
  assert.deepEqual([hows.splice(0), (await filmTalk(f.db, f.id)).map((x) => x.text)], [["rule", "read"], ["make him sound more worried and cut to the hall", "Done."]], "it would have been read as a direction for the crew");
  assert.ok(isEditish("drop the house look"));
  await say("drop the house look", { says: "Done.", did: true });
  await say("I like how the first part feels now, it has a good mood to it", { says: "Done.", did: true });
  assert.deepEqual(hows.splice(0), ["rule", "rule"], "a rule is switched, and a remark is no edit");
  await say("captions on", { says: "Done.", did: true });
  await say("why is this part so slow?", { says: "Done.", did: true });
  assert.deepEqual(hows.splice(0), ["rule", "rule"]);
  await say("tighten the middle", null);
  assert.match((await filmTalk(f.db, f.id)).at(-1)!.text, /length|minutes|:\d\d/i, "how it stands against its length, as before");
  for (const yes of ["tighten the middle", "cut the bit about the hall", "make this part faster", "move the hall before the door"]) assert.ok(isEditish(yes), yes);
  for (const no of ["what does he say here?", "is this too long", "I think it works", "fill the film", "great"]) assert.ok(!isEditish(no), no);
});

test("on their own key the edit is read by Claude, asked for no temperature; and what is said back names three and counts the rest", async () => {
  assert.equal(resolveFor("edit", { OWN_ANTHROPIC_KEY: "k" } as never).provider, "anthropic");
  assert.equal(resolveFor("edit", {} as never).provider, "workers-ai");
  const f = await film(), a = await f.at(), b = { ...a, shots: a.shots.slice(1, 2) };
  assert.match(editSaid(a, b), /^Done\. 4 things changed\. Takes out “He told everybody[^;]*; takes out [^;]*; takes out [^;]*, and 1 more\.$/);
  assert.equal(editSaid(a, a), "");
});

test("the editor is told how they like their videos before it changes one, and goes over one by it too", async () => {
  const f = await film(), told: string[] = [], ask = async (_: string, u: string) => { told.push(u); return { response: { edits: [] } }; };
  await sayRule(f.db, "u1", "Never use a whip pan");
  await sayRule(f.db, "u2", "Only whip pans");
  await f.say("make this bit feel colder somehow", 2, ask);
  await f.say(EDITOR_SAY, 0, ask);
  assert.deepEqual(told.map((u) => [u.includes("- Never use a whip pan"), u.includes("Only whip pans")]), [[true, false], [true, false]]);
});
