/**
 * THE FINISHED PACKAGE (src/film-cues.ts): a script with what is seen in it.
 *
 * Acceptance in the person's terms: work the film out with Claude, paste what
 * it gives you, and every clip is on the line it was found for, starting at
 * its own second, with whose it is; paste a later version and what is already
 * in stays; and a line that can't be read is said, never read out.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { CUE_MOST_S, cuesIn, HANDOFF, QUIET_S } from "../src/film-cues.ts";
import { scriptToFilm, scriptToPlan, ScriptError } from "../src/film-script.ts";
import { addToFilm, createFilmFromScript, filmNow, getFilmPlan } from "../src/film-store.ts";
import { scriptsBefore, putBack, seeSwap, swapIn } from "../src/film-swap-store.ts";
import { addFilmClip, clipOf } from "../src/film-clips.ts";
import { wantedOf } from "../src/home-fetch.ts";
import { findFrom } from "../src/film-crew.ts";
import { renderFilmNew } from "../src/ui/pages/film-new.ts";
import { renderSwap, swapSame } from "../src/ui/pages/film-swap.ts";
import { fakeD1 } from "./helpers/fake-d1.ts";

const SQL = readFileSync(join(import.meta.dirname, "../migrations/schema.sql"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*--.*$/gm, "");
function whole(): DatabaseSync {
  const raw = new DatabaseSync(":memory:", { enableForeignKeyConstraints: false } as never);
  for (const q of SQL.split(";")) if (q.trim()) try { raw.exec(q); } catch (e) { if (!/duplicate column/.test(String(e))) throw e; }
  return raw;
}
const U = "https://www.youtube.com/watch?v=abc123", V = "https://archive.org/details/x";
const cue = (t: string) => { const r = cuesIn(`Words. ${t}`); return r.problems[0] ?? r.parts[0].cues[0] ?? { quiet: r.parts[0].quiet[0] }; };
const para = (...p: string[]) => p.join("\n\n");

test("a cue is read by the shape of its parts, in any order; what it says is what the film has", () => {
  assert.deepEqual(cue(`[clip: McLuhan at the lectern | ${U} | 1:02-1:20 | CBC | needs permission]`), { kind: "wanted", what: "McLuhan at the lectern", link: { url: U, atS: 62, tillS: 80, who: "CBC", terms: "needs permission" }, secs: 18 });
  assert.deepEqual(cue(`[Clip: McLuhan | CBC | 1:02 to 1:20 | ${U} | own sound]`), { kind: "wanted", what: "McLuhan", link: { url: U, atS: 62, tillS: 80, who: "CBC" }, own: true, secs: 18 });
  assert.deepEqual(cue(`[photo: The dust | ${V}]`), { kind: "wanted", what: "The dust", link: { url: V } });
  assert.deepEqual(cue(`[video: ${U}&t=95 | public domain | 1:00:05]`), { kind: "wanted", what: "youtube.com", link: { url: `${U}&t=95`, atS: 3605, terms: "public domain" } });
  assert.deepEqual((cue(`[clip: x | ${U}&t=95s]`) as any).link.atS, 95, "a time in the link itself is one");
  assert.deepEqual([cue("[draw: Wheels turning into orbits]"), cue("[card: 1957]"), cue("[me: at the desk]"), cue("[clip: A rocket nobody has found yet]")], [{ kind: "sketch", what: "Wheels turning into orbits" }, { kind: "card", what: "1957" }, { kind: "you", what: "at the desk" }, { kind: "wanted", what: "A rocket nobody has found yet" }]);
  assert.deepEqual([cue("[quiet: The moon's edge | 5 seconds]"), cue("[music: Dust | 0:12]"), cue(`[quiet: A countdown | ${V} | 0:10-0:20]`)], [{ quiet: { kind: "sketch", what: "The moon's edge", secs: 5, plain: true } }, { quiet: { kind: "sketch", what: "Dust", secs: 12, plain: true } }, { quiet: { kind: "wanted", what: "A countdown", link: { url: V, atS: 10, tillS: 20 }, secs: 10 } }]);
  assert.equal((cue(`[clip: long | ${V} | 0:00-59:00]`) as any).secs, CUE_MOST_S);
});

test("ACCEPTANCE: a cue that can't be read is said in its own words and nothing is made; a script's own [check: …] and ordinary brackets are as they were", () => {
  for (const [bad, why] of [["[foo: a thing]", /“foo”/], [`[clip: a | ${U} | ${V}]`, /two links/], [`[clip: a | ${U} | 2:00-1:00]`, /ends before it starts/], [`[clip: a | ${U} | 1:75]`, /isn’t one/], [`[draw: a | ${U}]`, /only a clip or a photo/], ["[clip: ]", /doesn’t say what is seen/]] as const) {
    assert.match(String(cue(bad)), why, bad);
    assert.throws(() => scriptToPlan({ title: "t", script: `He said it.\n${bad}` }), (e) => e instanceof ScriptError && why.test(e.message), bad);
  }
  assert.throws(() => scriptToPlan({ title: "t", script: "One.\n[foo: a]\n\nTwo.\n[bar: b]" }), /2 cues can’t be read\. The first: \[foo: a\]/);
  assert.deepEqual(cuesIn("It cost [check: how much]."), { parts: [{ words: "It cost [check: how much].", cues: [], quiet: [] }], problems: [] });
  assert.throws(() => scriptToPlan({ title: "t", script: "It cost [check: how much]." }), /check: how much/);
  assert.equal(scriptToPlan({ title: "t", script: "He said it [laughing] twice." }).sections[0].blocks[0].sound.text, "He said it [laughing] twice.");
});

test("ACCEPTANCE: the words a cue is under are one shot, seen as it says, and are never the cue; a clip's own words are heard from it, as long as it runs; what is over is shown with nothing said", () => {
  const long = "A long first sentence that goes on for a while about the grass and the men who broke it. ".repeat(6).trim();
  const { plan, links } = scriptToFilm({ title: "t", script: para("# One", `${long}\n[clip: Ploughs | ${V} | 0:30]`, "No cue here.", `> "I never been there."\n[clip: McLuhan | ${U} | 1:02-1:20 | own sound]`, "[quiet: The sky]", "# Two", `[clip: Opening | ${V}]`, `First. Second. Third.\n[photo: A | ${V}]\n[photo: B]`, `Only one.\n[photo: C]\n[photo: D]`, `This part. [photo: E] And this part. [photo: F] Then this.`) });
  const [one, two] = plan.sections.map((s) => s.blocks.map((b) => [b.sound.mode, b.sound.mode === "breathe" ? "" : b.sound.text.slice(0, 22), b.picture.what.slice(0, 20), b.picture.kind]));
  assert.deepEqual(one, [["vo", "A long first sentence ", "Ploughs", "wanted"], ["vo", "No cue here.", "A drawing for “No cu", "sketch"], ["sync", "I never been there.", "McLuhan", "wanted"], ["breathe", "", "The sky", "sketch"]]);
  assert.deepEqual(two, [["breathe", "", "Opening", "wanted"], ["vo", "First. Second.", "A", "wanted"], ["vo", "Third.", "B", "wanted"], ["vo", "Only one.", "C", "wanted"], ["breathe", "", "D", "wanted"], ["vo", "This part.", "E", "wanted"], ["vo", "And this part.", "F", "wanted"], ["vo", "Then this.", "A drawing for “Then ", "sketch"]]);
  assert.deepEqual([plan.sections[0].blocks[2].dur, plan.sections[0].blocks[3].dur, plan.sections[0].blocks[0].sound.text === long], [18, QUIET_S, true]);
  assert.deepEqual(links.map((l) => [l.section, l.i, l.link.url === U ? "U" : "V", l.link.atS ?? null]), [["s1", 0, "V", 30], ["s1", 2, "U", 62], ["s2", 0, "V", null], ["s2", 1, "V", null]]);
  assert.deepEqual(scriptToPlan({ title: "t", script: `He said it.\n\n[clip: Him | ${V}]\n\nNext.` }).sections[0].blocks.map((b) => [b.sound.text, b.picture.kind]), [["He said it.", "wanted"], ["Next.", "sketch"]], "a blank line between them changes nothing");
  assert.ok(!JSON.stringify(plan).includes("[clip") && !JSON.stringify(plan).includes("http"));
});

test("ACCEPTANCE: what Claude is told to give is what is read here, every part of it", () => {
  const block = HANDOFF.slice(HANDOFF.indexOf("# Name"), HANDOFF.indexOf("Rules:")).replaceAll("https://link", V), { plan, links } = scriptToFilm({ title: "t", script: block });
  assert.deepEqual(plan.sections[0].blocks.map((b) => [b.sound.mode, b.picture.kind, b.dur > 0]), [["vo", "wanted", true], ["vo", "sketch", true], ["sync", "wanted", true], ["breathe", "sketch", true]]);
  assert.deepEqual(links.map((l) => [l.i, l.link.atS, l.link.tillS, l.link.who]), [[0, 62, 80, "who owns it"], [2, 48, 65, "who owns it"]]);
  for (const html of [renderFilmNew({}), renderSwap({ projectId: "p", title: "t", script: "", film: { sections: [], acts: [] } as never, before: null, aside: [], seen: null })]) assert.ok(html.includes("Give me the finished video") && html.includes('id="handoff-copy"'));
});

const A = "The grass held the soil for ten thousand years.", B = "In April the sky over Boise City went black.", C = "Nobody asked what the roots had been doing.";
const PACK = para("# One", `${A}\n[clip: Prairie grass | ${V} | 0:30-0:36 | Prelinger | public domain]`, "[quiet: Wind in the grass | 6 seconds]", `${B}\n[clip: Black Sunday | ${U} | 2:00]`, C);
async function film(script = PACK) {
  const raw = whole(), db = fakeD1(raw) as unknown as D1Database, id = await createFilmFromScript(db, "u1", { title: "Dust", script });
  const now = async () => filmNow(db, id, (await getFilmPlan(db, id))!);
  const at = async (words: string) => { const n = await now(), s = n.film.sections.find((x) => x.blocks.some((b) => b.sound.text === words))!, i = s.blocks.findIndex((b) => b.sound.text === words), ref = { section: s.id, i }; return { ref, block: s.blocks[i], find: n.finds.find((f) => f.ref.section === s.id && f.ref.i === i) ?? null, clip: clipOf(n.clips, ref)?.key ?? null }; };
  return { raw, db, id, now, at };
}

test("ACCEPTANCE: pasted, the film has each clip linked on its line at its second, credited, for the person's own computer to fetch; and nothing is marked as checked", async () => {
  const f = await film(), n = await f.now(), a = await f.at(A);
  assert.deepEqual([a.find!.url, a.find!.startS, a.find!.channel, a.find!.terms, a.find!.yours], [V, 30, "Prelinger", "public domain", true]);
  assert.equal(findFrom(a.find!), "Your link: Prelinger, not checked by Aldershot");
  assert.deepEqual(wantedOf(n.film, n.finds, n.clips).map((w) => [w.ref.i, w.find.url, w.find.startS]), [[0, V, 30], [2, U, 120]]);
  assert.deepEqual([n.film.problems, (await f.at(C)).find], [[], null]);
  assert.deepEqual(await addToFilm(f.db, f.id, `# Two\n\nMore.\n[clip: Another | ${V} | 9:00]`), ["s2"]);
  assert.equal((await f.at("More.")).find!.startS, 540);
});

test("ACCEPTANCE: the package pasted again changes nothing, with clips in or not; a later one brings its new clips, and one that is in and still the same stays", async () => {
  const f = await film(), a = (await f.at(A)).ref;
  const same = async (s: string) => { const seen = (await seeSwap(f.db, f.id, s, "Dust"))!; return [swapSame(seen), seen.swap.whole, seen.aside.length]; };
  assert.deepEqual(await same(PACK), [true, ["s1"], 0]);
  await addFilmClip(f.db, { projectId: f.id, ref: a, key: "grass.mp4", mime: "video/mp4", durMs: 9000 });
  assert.deepEqual(await same(PACK), [true, ["s1"], 0]);
  assert.deepEqual(await same(PACK.replace(/\n\[clip[^\n]*/g, "")), [true, ["s1"], 0], "a script with no cues in it takes nothing away");
  /* The same clip from another second is another part of it, and that alone is a change. */
  const later = PACK.replace("| 2:00]", "| 2:30]"), moved = (await seeSwap(f.db, f.id, later, "Dust"))!;
  assert.deepEqual([swapSame(moved), moved.changes, moved.swap.whole], [false, true, ["s1"]]);
  /* A line that is gone isn't found in what a quiet shot shows. */
  const shown = (await seeSwap(f.db, f.id, para("# One", A, `[quiet: ${B}]`), "Dust"))!;
  assert.deepEqual([shown.aside.filter((x) => x.words).map((x) => x.words), shown.swap.moves.some((m) => m.how === "reworded")], [[B, C], false]);
  /* Another clip for one, one for a line that had none, and a new line with its own. */
  const next = para("# One", `${A}\n[clip: Prairie grass | ${V} | 0:30-0:36 | Prelinger | public domain]`, "[quiet: Wind in the grass | 6 seconds]", `${B}\n[clip: The front coming in | https://example.org/front | 0:05]`, `${C}\n[clip: Roots | https://example.org/roots]`, `The banks knew.\n[clip: A bank | https://example.org/bank | 1:00-1:05 | NARA]`);
  const seen = (await seeSwap(f.db, f.id, next, "Dust"))!, html = renderSwap({ projectId: "p", title: "t", script: next, film: (await f.now()).film, before: null, aside: [], seen }).replace(/<textarea[\s\S]*?<\/textarea>/g, "");
  assert.ok(html.includes("from NARA, 1:00 to 1:05") && html.includes("from example.org, 0:05") && html.includes("1 is new and there are 3 new clips.") && !html.includes("Prelinger"), "what it brings is said, and what is in isn't said again");
  await swapIn(f.db, f.id, next, "Dust", Date.now() + 10);
  assert.deepEqual([(await f.at(A)).clip, (await f.at(B)).find!.url, (await f.at(B)).block.picture.what, (await f.at(C)).find!.url, (await f.at("The banks knew.")).find!.channel], ["grass.mp4", "https://example.org/front", "The front coming in", "https://example.org/roots", "NARA"]);
  const n = await f.now();
  assert.deepEqual([n.film.problems, n.film.sections[0].blocks.filter((b) => b.sound.mode === "breathe").length], [[], 1], "the quiet shot is there once");
  assert.deepEqual(await same(next), [true, [n.film.sections[0].id], 0]);
  await putBack(f.db, f.id, (await scriptsBefore(f.db, f.id))[0].id, Date.now() + 20);
  assert.deepEqual([(await f.at(B)).find!.url, (await f.at(C)).find], [U, null]);
});

test("a clip the person put on a shot by hand is replaced only by another clip for that shot; a line that is to be heard from its clip isn't the one that was to be read", async () => {
  const f = await film(para("# One", A, B)), a = (await f.at(A)).ref;
  await swapIn(f.db, f.id, para("# One", `${A}\n[clip: Grass]`, B), "Dust", Date.now() + 10);
  assert.equal((await f.at(A)).block.picture.what, "Grass", "a shot with nothing on it is told what it shows");
  await addFilmClip(f.db, { projectId: f.id, ref: a, key: "mine.mp4", mime: "video/mp4", durMs: 9000 }, Date.now() + 20);
  await swapIn(f.db, f.id, para("# One", `${A}\n[clip: Some other grass]`, B), "Dust", Date.now() + 30);
  assert.deepEqual([(await f.at(A)).clip, (await f.at(A)).block.picture.what], ["mine.mp4", "Grass"]);
  await swapIn(f.db, f.id, para("# One", `${A}\n[clip: Better grass | ${V} | 0:10]`, B), "Dust", Date.now() + 40);
  assert.deepEqual([(await f.at(A)).clip, (await f.at(A)).find!.url], [null, V]);
  const heard = (await swapIn(f.db, f.id, para("# One", A, `${B}\n[clip: A man on the radio | ${U} | 1:00-1:08 | own sound]`), "Dust", Date.now() + 50))!, b = await f.at(B);
  assert.deepEqual([b.block.sound.mode, b.block.dur, heard.aside.map((x) => x.words)], ["sync", 8, [B]]);
});

test("a card that says its seconds is a shot of its own, and never a share of the words above it (decision 94)", () => {
  const blocks = (script: string) => scriptToFilm({ title: "T", script }).plan.sections.flatMap((s) => s.blocks);
  const own = `"No compromise. You're with me or you're against me. That's crazy."\n[clip: The show | https://www.youtube.com/watch?v=abc | 24:04-24:22 | DSPGaming | own sound]\n\n[card: 29 October 2026 | 3 seconds]\n\nHe's talking about people who make fun of him.\n[photo: Theodor Adorno, a portrait]`;
  const b = blocks(own);
  assert.deepEqual(b.map((x) => [x.picture.kind, x.sound.mode, x.dur]).slice(0, 2), [["wanted", "sync", 18], ["card", "breathe", 3]]);
  assert.equal(b[0].sound.text, "No compromise. You're with me or you're against me. That's crazy.", "every word of it stays with the clip");
  assert.equal(b[1].picture.what, "29 October 2026");
  /* With no seconds of its own it is still what the words above it are seen over. */
  assert.deepEqual(blocks("He said it.\n[card: What he said]").map((x) => [x.picture.kind, x.sound.mode, x.sound.text]), [["card", "vo", "He said it."]]);
});

test("what somebody says in a clip stays whole in it: a clip after it is a shot of its own, and never says the end of their words", () => {
  const said = `"If I only put out clips, it would blow up. It would, seriously."`;
  const heard = scriptToPlan({ title: "t", script: para("# One", `${said}\n[clip: Him | ${U} | 0:10-0:20 | own sound]`, `[clip: The street | ${V} | 0:05-0:08]`) }).sections[0].blocks;
  assert.deepEqual(heard.map((b) => [b.sound.mode, b.picture.what]), [["sync", "Him"], ["breathe", "The street"]]);
  assert.match(heard[0].sound.text, /blow up\. It would, seriously\.$/);
  /* Over a line of one's own, two pictures still share its sentences. */
  const own = scriptToPlan({ title: "t", script: para("# One", `It went up. It came down.\n[photo: Up]\n[photo: Down]`) }).sections[0].blocks;
  assert.deepEqual(own.map((b) => b.sound.text), ["It went up.", "It came down."]);
});

test("a time past a hundred minutes is a time, as a long stream's is given, and not whose the clip is", () => {
  const c = cuesIn(`Words. [clip: Him | ${U} | 114:53-115:20 | DSPGaming | own sound | bleep 114:55-114:55.5]`).parts[0].cues[0];
  assert.deepEqual([c.link!.atS, c.link!.tillS, c.link!.who, c.link!.look!.bleep], [6893, 6920, "DSPGaming", [[2, 2.5]]]);
});

test("seconds with a fraction are how long it is, and never part of whose it is", () => {
  const of = (v: string) => cuesIn(`[quiet: Grass | https://archive.org/details/x | 0:01-0:09 | The Plow, 1936 | ${v}]`).parts[0].quiet[0];
  assert.deepEqual([of("2.3 seconds"), of("2.6s"), of("0.4 seconds"), of("3 seconds")].map((c) => [c.secs, c.link?.who]), [[2, "The Plow, 1936"], [3, "The Plow, 1936"], [1, "The Plow, 1936"], [3, "The Plow, 1936"]]);
});
