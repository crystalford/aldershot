/**
 * WHERE A FILM STANDS (src/film-standing.ts, decision 69): how finished, as
 * a percentage of counted things; how strong, as a level with its reason;
 * and the next move that does the most. All of it counted, none of it asked
 * of a model.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { countsOf, countsSay, levelOf, movesOf, realNeeded, standing, whyOf, type Counts } from "../src/film-standing.ts";
import { createFilmFromScript, editShot, filmNow, getFilmPlan } from "../src/film-store.ts";
import { shotsNow, type PlayShot } from "../src/film-player.ts";
import { renderFilm } from "../src/ui/pages/film.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const c = (o: Partial<Counts>): Counts => ({ shots: 12, pictured: 12, waiting: 0, lines: 6, recorded: 6, own: 0, library: 0, ...o });

test("the level is three rules and nothing else: pictures and lines make it Watchable, real footage makes it Strong", () => {
  assert.equal(realNeeded(12), 4);
  assert.equal(realNeeded(10), 4, "a third, rounded up");
  assert.equal(levelOf(c({ pictured: 5 })), "Rough", "under half its shots pictured");
  assert.equal(levelOf(c({ pictured: 6, recorded: 3 })), "Watchable", "exactly half is not under half");
  assert.equal(levelOf(c({ recorded: 2 })), "Rough", "under half its lines recorded");
  assert.equal(levelOf(c({})), "Watchable", "all drawn, all recorded: whole, and not Strong");
  assert.equal(levelOf(c({ own: 3 })), "Watchable");
  assert.equal(levelOf(c({ own: 4 })), "Strong");
  assert.equal(levelOf(c({ own: 1, library: 3 })), "Strong", "a library's footage is real footage too");
  assert.equal(levelOf(c({ own: 12, pictured: 11 })), "Watchable", "one shot with no picture keeps it from Strong");
  assert.equal(levelOf(c({ own: 12, recorded: 5 })), "Watchable");
  assert.equal(levelOf(c({ lines: 0, recorded: 0, own: 4 })), "Strong", "a video nobody speaks in has no lines to hold it back");
  assert.equal(levelOf(c({ shots: 0, pictured: 0 })), "Rough");
});

test("why it is there is the thing holding it there, counted", () => {
  assert.equal(whyOf(c({ pictured: 5 })), "7 of its 12 shots have no picture yet.");
  assert.equal(whyOf(c({ shots: 1, pictured: 0, lines: 0, recorded: 0 })), "1 of its 1 shot has no picture yet.");
  assert.equal(whyOf(c({ recorded: 2 })), "4 of its 6 lines aren’t recorded yet.");
  assert.equal(whyOf(c({ pictured: 11 })), "1 shot still has no picture.");
  assert.equal(whyOf(c({ waiting: 2, own: 6 })), "Every shot has a picture and every line is recorded. 2 new pictures are waiting for you to check.", "waiting for a yes is not the same as having none (decision 194)");
  assert.equal(levelOf(c({ waiting: 2, own: 6 })), "Watchable");
  assert.equal(whyOf(c({ recorded: 4 })), "2 lines aren’t recorded yet.");
  assert.equal(whyOf(c({ own: 2 })), "Only 2 of its 12 shots are real footage. The rest are drawn.");
  assert.equal(whyOf(c({})), "None of its shots is real footage. All of it is drawn.");
  assert.equal(whyOf(c({ own: 3, library: 2 })), "Every shot has a picture, every line is recorded, and 5 of its 12 shots are real footage.");
  assert.equal(whyOf(c({ own: 4, lines: 0, recorded: 0 })), "Every shot has a picture, and 4 of its 12 shots are real footage.");
});

test("the next move is the one that leaves the film strongest, said with what it changes", () => {
  /* Rough for its pictures: filling is what lifts it, though lines are left too. */
  const rough = movesOf(c({ pictured: 2, recorded: 5 }));
  assert.deepEqual(rough.map((m) => m.kind), ["fill", "record", "footage"]);
  assert.deepEqual([rough[0].says, rough[0].worth, rough[0].label], ["Find pictures for the 10 shots that have none.", "That takes it from Rough to Watchable.", "Find pictures"]);
  assert.equal(rough[1].worth, "It stays Rough until the rest is done too.");
  /* Shots that came back have a picture. What they want is a look, which is the quickest thing there is and all that is between this one and Strong. */
  const back = movesOf(c({ waiting: 8, own: 4 }));
  assert.deepEqual([back[0].kind, back[0].says, back[0].worth], ["look", "Check the 8 new pictures that came back.", "That takes it from Watchable to Strong."]);
  assert.ok(!back.some((m) => m.kind === "fill"), "nothing is left to fill when everything missing is waiting to be looked at");
  /* Whole and drawn: only footage moves it. */
  const drawn = movesOf(c({}));
  assert.deepEqual(drawn.map((m) => [m.kind, m.says, m.worth, m.label]), [["footage", "Put footage of your own on 4 more shots.", "That takes it from Watchable to Strong.", "Add footage"]]);
  assert.equal(movesOf(c({ own: 3 }))[0].says, "Put footage of your own on 1 more shot.");
  /* Nothing recorded yet. */
  const silent = movesOf(c({ recorded: 0 }));
  assert.deepEqual([silent[0].kind, silent[0].says, silent[0].label, silent[0].worth], ["record", "Record your 6 lines.", "Record the script", "That takes it from Rough to Watchable."]);
  assert.deepEqual([movesOf(c({ recorded: 4 }))[0].says, movesOf(c({ recorded: 4 }))[0].label], ["Record the 2 lines left.", "Record the rest"]);
  /* Two things left, neither enough alone: the one finished soonest is first, and it says the level holds. */
  const two = movesOf(c({ pictured: 11, recorded: 5, own: 6 }));
  assert.deepEqual(two.map((m) => [m.kind, m.worth]), [["record", "It stays Watchable until the rest is done too."], ["fill", "It stays Watchable until the rest is done too."]]);
  assert.deepEqual(movesOf(c({ own: 4 })), [], "a Strong video has no next move");
  /* Every shot still without a picture is a clip somebody speaks in: the move is to add it, and nothing offers to find pictures. */
  const clip = movesOf(c({ pictured: 11, clips: 1 }));
  assert.deepEqual(clip.map((m) => [m.kind, m.says, m.label]), [["clip", "Add the clip the video is missing.", "Add the clip"], ["footage", "Put footage of your own on 4 more shots.", "Add footage"]]);
  assert.deepEqual([movesOf(c({ pictured: 9, clips: 3 }))[0].says, movesOf(c({ pictured: 9, clips: 3 }))[0].label], ["Add the 3 clips the video is missing.", "Add the clips"]);
  /* One of several is a clip: the rest can be found, so finding is the move. */
  assert.deepEqual(movesOf(c({ pictured: 9, clips: 1 })).map((m) => m.kind), ["fill", "footage"]);
  assert.equal(movesOf(c({ pictured: 11, waiting: 1, clips: 1 })).filter((m) => m.kind === "fill").length, 0, "one waiting to be looked at is not one to find");
});

async function film() {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const id = await createFilmFromScript(db, "u1", { title: "The Dust Bowl", script: "The grass held the soil.\n\nThen the wind came.\n\nThe cattle died.\n\nSo they went west." });
  const plan = (await getFilmPlan(db, id))!;
  await editShot(db, id, plan, { section: plan.sections[0].id, i: 1 }, { kind: "wanted", what: "A wall of dust over a town" });
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  return { id, now, plan: (await getFilmPlan(db, id))!, shots: shotsNow(now) };
}

test("a film is counted as it stands: its pictures, its lines, and which shots are real footage and whose", async () => {
  const f = await film(), all = f.now.film.sections.flatMap((s) => s.blocks);
  const counts = countsOf(f.now.film, f.shots);
  /* A film just laid out from a script: nothing drawn, nothing recorded. */
  assert.deepEqual(counts, { shots: all.length, pictured: 0, waiting: 0, coming: 0, lines: all.filter((b) => b.sound.mode === "vo").length, recorded: 0, own: 0, library: 0, clips: 0, findings: 0 });
  const real = f.shots.map((s, i): PlayShot => (i === 0 ? { ...s, clip: { src: "/m/a.mp4", durS: 5, fromS: 0, sound: false } } : i === 2 ? { ...s, photo: true, stock: { credit: "NASA", url: "u", licence: "l" } } : i === 3 ? { ...s, photo: true } : s));
  assert.deepEqual([countsOf(f.now.film, real).own, countsOf(f.now.film, real).library], [2, 1], "a clip or a photo of your own; one with a library's credit is the library's");
  assert.deepEqual(countsSay(countsOf(f.now.film, real)), [`0 of ${all.length} shots have a picture`, `0 of ${counts.lines} lines recorded`, "3 shots are real footage, 2 of them your own"]);
  assert.deepEqual(countsSay(c({ own: 1, lines: 0 })), ["12 of 12 shots have a picture", "1 shot is real footage, your own"]);
  /* A clip somebody speaks in that isn't in yet is counted as one only the person can bring; one that is in is not. */
  const { filmFrom } = await import("../src/film-store.ts");
  const withClip = (status: string) => { const plan = structuredClone(f.plan); plan.sections[0].blocks[0].sound = { ...plan.sections[0].blocks[0].sound, mode: "sync" } as never; plan.sections[0].blocks[0].picture = { kind: status === "have" ? "archive" : "wanted", what: "The clip", status } as never; return countsOf(filmFrom(plan, { rules: [] }), []).clips; };
  assert.deepEqual([withClip("wanted"), withClip("have")], [1, 0]);
  assert.deepEqual(countsSay(c({ library: 2 })).at(-1), "2 shots are real footage, from a library");
  assert.equal(countsSay(c({})).length, 2, "no real footage is not said as a count");
});

test("the film page says it: what was counted, the level with its reason, one next move that goes where it says, and never a percentage", async () => {
  const f = await film();
  const html = renderFilm({ projectId: f.id, title: "The Dust Bowl", plan: f.plan, rules: f.now.rules } as never);
  const s = standing(f.now.film, f.shots);
  assert.deepEqual([s.level, s.moves[0].kind], ["Rough", "record"]);
  const page = (edit: (plan: typeof f.plan) => void) => { const plan = structuredClone(f.plan); edit(plan); return renderFilm({ projectId: f.id, title: "t", plan, rules: [] } as never); };
  /* A card under the player, inside it, so it stays beside the film with it. */
  const card = /<section id="stands" data-level="(\w+)" class="sb-stands">([\s\S]*?)<\/section>/.exec(html)!;
  assert.equal(card[1], s.level);
  assert.ok(html.indexOf('<section id="stands"') > html.indexOf('id="film-play"') && html.indexOf('<section id="stands"') < html.indexOf('<div class="film-main">'), "under the player, before the video");
  /* The three levels as three stops, the film's own lit and the ones behind it passed. */
  assert.deepEqual([...card[2].matchAll(/<span( class="(\w+)")?>(\w+)<\/span>/g)].slice(0, 3).map((m) => [m[3], m[2] ?? ""]), [["Rough", "on"], ["Watchable", ""], ["Strong", ""]]);
  assert.ok(card[2].includes(`>${s.why}</div>`), "why it is there");
  for (const scope of [card[2], html.split('<div class="film-main">')[1].split("<script")[0]]) assert.doesNotMatch(scope.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/style="[^"]*"/g, ""), /\d\s?%(?![0-9A-F]{2})/, "invariant 3: no percentage reaches a user");
  /* The moves left, each a press that says what it does and what it changes; the one that does the most is first and is the next move. */
  const moves = [...card[2].matchAll(/<a href="([^"]+)" data-move="(\w+)"[\s\S]*?<span data-content[^>]*>([^<]+)<\/span><span data-content[^>]*>([^<]+)<\/span>/g)].map((m) => ({ href: m[1], kind: m[2], says: m[3], worth: m[4] }));
  assert.deepEqual(moves.map((m) => [m.kind, m.says, m.worth]), s.moves.slice(0, 2).map((m) => [m.kind, m.says, m.worth]));
  assert.equal(moves[0].kind, "record");
  assert.match(moves[0].href, new RegExp(`^/p/${f.id}/film/booth\\?line=[\\w-]+%3A\\d+$`));
  assert.equal((card[2].match(/id="next-move"/g) ?? []).length, 1);
  assert.ok(card[2].indexOf('id="next-move" data-move="record"') < card[2].indexOf(moves[0].href));
  /* Recorded, they are green, each in its own place; and a film past Rough has that stop behind it. */
  const some = page((plan) => { plan.sections[0].blocks[1].sound = { ...plan.sections[0].blocks[1].sound, status: "rec" } as never; });
  const pips = [.../<span class="sb-pips">([\s\S]*?)<\/span>/.exec(some)![1].matchAll(/<i style="([^"]*)"><\/i>/g)].map((m) => m[1].startsWith("background:#5EC98F"));
  assert.deepEqual(pips, s.counts.lines === 4 ? [false, true, false, false] : pips.map((_, i) => i === 1));
  assert.equal(pips.length, s.counts.lines);
  const whole = page((plan) => { for (const sec of plan.sections) for (const b of sec.blocks) { b.picture = { kind: "archive", what: "x", status: "have" } as never; b.sound = { ...b.sound, status: "rec" } as never; } });
  assert.deepEqual([.../<div class="sb-ladder">([\s\S]*?)<\/div>/.exec(whole)![1].matchAll(/<span( class="(\w+)")?>(\w+)<\/span>/g)].map((m) => [m[3], m[2] ?? ""]), [["Rough", "past"], ["Watchable", "on"], ["Strong", ""]]);
  /* Its lines, a mark each: none recorded, so none green. */
  assert.equal((card[2].match(/<i style="box-shadow:inset 0 0 0 1px rgba\(224,106,106,0\.75\)"><\/i>/g) ?? []).length, s.counts.lines);
  assert.ok(!card[2].includes("#5EC98F"));
  /* A move goes where it says, whichever it is. */
  const clipOnly = page((plan) => { for (const sec of plan.sections) for (const [i, b] of sec.blocks.entries()) { b.picture = { kind: "archive", what: "x", status: "have" } as never; b.sound = { ...b.sound, status: "rec" } as never; if (i === 1) { b.picture = { kind: "wanted", what: "The clip", status: "wanted" } as never; b.sound = { ...b.sound, mode: "sync" } as never; } } });
  assert.match(clipOnly, new RegExp(`<div id="next-move" data-move="clip"[^>]*><a href="/p/${f.id}/film/shot\\?at=${f.plan.sections[0].id}%3A1" data-move="clip"`), "the clip's own shot");
  /* The other lenses keep the player to itself. */
  assert.ok(!renderFilm({ projectId: f.id, title: "t", plan: f.plan, rules: f.now.rules, lens: "rules" } as never).includes('id="stands"'));
});

/* ── the projects page (src/ui/pages/home-projects.ts) ───────────────── */

test("a film's card shows one of its own shots and where it stands; a cut's card is as it was", async () => {
  const { renderProjects } = await import("../src/ui/pages/home-projects.ts");
  const base = { title: "The <i>moon</i> child", secs: 598, parts: 39, updatedAt: 0, poster: null };
  const frame = '<svg viewBox="0 0 960 540"><text data-content>A frame</text></svg>';
  const html = renderProjects({ now: 1, working: [], projects: [
    { ...base, id: "f1", kind: "Film", frame, stands: { level: "Rough", why: "114 of its 131 shots have <b>no</b> picture yet.", done: 17, of: 178 } },
    { ...base, id: "f2", kind: "Film", poster: "/media/u/p.jpg", frame, stands: { level: "Strong", why: "Every shot has a picture.", done: 20, of: 20 } },
    { ...base, id: "c1", kind: "Cut" },
  ] });
  const cards = html.split('<a href="/p/').slice(1).map((x) => x.split("</a>")[0]);
  assert.equal(cards.length, 3);
  assert.ok(cards[0].includes(`<span class="proj-frame" data-content aria-hidden="true">${frame}</span>`), "its own shot is its face");
  assert.ok(cards[0].includes('class="proj-stands" data-level="Rough"') && cards[0].includes(">Rough</span>") && cards[0].includes("have &lt;b&gt;no&lt;/b&gt; picture yet.") && !cards[0].includes("<b>no"));
  assert.ok(cards[0].includes(`width:${((17 / 178) * 100).toFixed(1)}%`), "the bar is how much of what it needs is in");
  assert.ok(cards[1].includes('<img src="/media/u/p.jpg"') && !cards[1].includes("proj-frame"), "a picture kept for it comes first");
  assert.ok(cards[1].includes('data-level="Strong"') && cards[1].includes("width:100.0%"));
  assert.ok(!cards[2].includes("proj-stands") && cards[2].includes("data-cover") && cards[2].includes("The &lt;i&gt;moon&lt;/i&gt; child"));
  assert.doesNotMatch(html.replace(/style="[^"]*"/g, ""), /\d\s?%/, "invariant 3: the bar is a bar, and no percentage is written");
});

test("the next move is the one solid button; the other ways to work on a film are quiet presses, each with a line saying what it does", async () => {
  const { DIRECT_WHY, FILL_WHY, SCENES_WHY, WAYS_HEAD } = await import("../src/ui/pages/film.ts");
  const f = await film();
  const html = renderFilm({ projectId: f.id, title: "The Dust Bowl", plan: f.plan, rules: f.now.rules } as never);
  const ways = html.split('<div id="ways"')[1].split("</div>\n    </div>")[0];
  assert.ok(ways.includes(WAYS_HEAD));
  const rows = ways.split('class="film-way"').slice(1);
  const read = rows.map((r) => [/>([^<]+)<\/(?:a|button)>/.exec(r)![1], /<span style="flex:1 1 220px[^>]*>([^<]*)<\/span>/.exec(r)?.[1] ?? ""]);
  assert.deepEqual(read, [["Find pictures for every shot", FILL_WHY], ["Direct the video", DIRECT_WHY], ["The plan for this video", "What it’s about, what has to happen in it, and what it never does. Claude reads it every time."],
    ["Scene by scene", SCENES_WHY]]);
  assert.ok(!/background:#ECECF1|background:rgb\(236/.test(ways.replace(/rgba\([^)]*\)/g, "")) && rows.every((r) => r.includes("background:transparent")), "none of them is solid: the next move is");
  /* They are under the film, after its last section and the box for its next part: the film is what the page opens on. */
  assert.ok(html.indexOf('<div id="ways"') > html.lastIndexOf("</details>") && html.indexOf('<div id="ways"') > html.indexOf('class="sb-card"'));
});
