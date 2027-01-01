/**
 * TOLD BY EMAIL WHEN NEW FOOTAGE FITS A FILM (src/arrival-mail.ts).
 *
 * In the person's terms: off until they switch it on; one email when a read
 * finds something new, naming each film that is waiting and linking to its
 * To do; never two in a day; nothing when nothing is new; and their address
 * is never written to a log.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { arrivalMail, MAIL_EVERY_MS, MAIL_FILMS, MAIL_SUBJECT, mailsArrivals, mailSubject, setMailArrivals, tellArrivals } from "../src/arrival-mail.ts";
import { checkFilms, checkFilmsNew, openShots, type MeantDeps } from "../src/film-fits.ts";
import { clearArrived, } from "../src/film-fits.ts";
import { markFitsSeen } from "../src/film-clips.ts";
import { filmNow, getFilmPlan, openSampleFilm } from "../src/film-store.ts";
import { ARRIVALS_CANT, ARRIVALS_LINE, ARRIVALS_NAME, renderSettings, type SettingsData } from "../src/ui/pages/settings.ts";
import type { Env } from "../src/env.ts";
import { fakeD1, schema } from "./helpers/fake-d1.ts";

const T = 1_800_000_000_000;
const ADDRESS = "maker@example.com";
const open = async (o: { mailer?: boolean; throws?: boolean; origin?: string | null } = {}) => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  raw.prepare("INSERT INTO v2_users (id, email, name, plan, created_at) VALUES ('u1', ?, 'M', 'free', 1)").run(ADDRESS);
  const sent: Array<{ to: string; from: string; subject: string; text?: string; html?: string }> = [];
  const env = {
    DB: db,
    ...(o.mailer === false ? {} : { EMAIL: { send: async (m: (typeof sent)[number]) => { if (o.throws) throw new Error(`550 mailbox ${m.to} refused`); sent.push(m); } }, MAIL_FROM: "hello@aldershot.example" }),
    ...(o.origin === null ? {} : { APP_ORIGIN: o.origin ?? "https://aldershot.example/" }),
  } as unknown as Env;
  const film = (id: string, title: string, line: string | null, updated = T) => {
    raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at, next_action) VALUES (?, 'u1', ?, 'essay', ?, ?, ?)").run(id, title, T, updated, line);
    raw.prepare("INSERT INTO film_plans (project_id, plan, updated_at) VALUES (?, '{}', ?)").run(id, T);
  };
  return { raw, db, env, sent, film, row: () => raw.prepare("SELECT on_, sent_at FROM arrival_mail WHERE user_id = 'u1'").get() as { on_: number; sent_at: number | null } | undefined };
};

test("the email's words: each film, what its row says, where its To do is, and how to stop it", () => {
  const mail = arrivalMail([{ id: "p1", title: "The kitchen", line: "New footage fits 2 empty shots." }, { id: "p2", title: "Niagara", line: "New footage fits 1 empty shot." }], "https://aldershot.example/");
  assert.equal(mail.subject, "New footage fits 2 of your videos");
  assert.equal(
    mail.text,
    "The kitchen\nNew footage fits 2 empty shots.\nhttps://aldershot.example/p/p1/film?lens=todo\n\n" +
      "Niagara\nNew footage fits 1 empty shot.\nhttps://aldershot.example/p/p2/film?lens=todo\n\n" +
      "You asked for this in Settings, and can switch it off there:\nhttps://aldershot.example/settings",
  );
  assert.equal(arrivalMail([{ id: "p1", title: "The kitchen", line: "x" }], "https://a.example").subject, MAIL_SUBJECT);
  assert.deepEqual([MAIL_SUBJECT, mailSubject(1), mailSubject(3)], ["New footage fits your video", "New footage fits your video", "New footage fits 3 of your videos"]);
  /* More films than fit are counted, not listed. */
  const many = Array.from({ length: MAIL_FILMS + 3 }, (_, i) => ({ id: `p${i}`, title: `Film ${i}`, line: "New footage fits 1 empty shot." }));
  const long = arrivalMail(many, "https://a.example");
  assert.equal((long.text.match(/\/film\?lens=todo/g) ?? []).length, MAIL_FILMS);
  assert.ok(long.text.includes("\n\nAnd 3 more videos, in your projects.\n\n"));
  assert.ok(arrivalMail(many.slice(0, MAIL_FILMS + 1), "https://a.example").text.includes("And 1 more video, in your projects."));
  assert.equal(long.subject, `New footage fits ${MAIL_FILMS + 3} of your videos`);
});

test("ACCEPTANCE: off until switched on; then one email when something is new, to the person's own address, and never two in a day", async () => {
  const w = await open();
  w.film("p1", "The kitchen", "New footage fits 2 empty shots.");
  /* Nobody asked: nothing is sent, whatever is new. */
  assert.equal(await mailsArrivals(w.db, "u1"), false);
  assert.equal(await tellArrivals(w.env, "u1", 1, T), "off");
  assert.equal(w.sent.length, 0);
  await setMailArrivals(w.db, "u1", true, T);
  assert.equal(await mailsArrivals(w.db, "u1"), true);
  /* Nothing new: nothing sent, though a film is still waiting. */
  assert.equal(await tellArrivals(w.env, "u1", 0, T + 1), "nothing new");
  assert.equal(w.sent.length, 0);
  /* Something new. */
  assert.equal(await tellArrivals(w.env, "u1", 1, T + 2), "sent");
  assert.equal(w.sent.length, 1);
  assert.deepEqual({ to: w.sent[0].to, from: w.sent[0].from, subject: w.sent[0].subject }, { to: ADDRESS, from: "hello@aldershot.example", subject: "New footage fits your video" });
  assert.ok(w.sent[0].text!.startsWith("The kitchen\nNew footage fits 2 empty shots.\nhttps://aldershot.example/p/p1/film?lens=todo"));
  assert.equal(w.sent[0].html, undefined);
  assert.equal(w.row()!.sent_at, T + 2);
  /* Again the same day: not sent. A day later: sent, and it lists every film still waiting. */
  w.film("p2", "Niagara", "New footage fits 1 empty shot.", T + 50);
  assert.equal(await tellArrivals(w.env, "u1", 1, T + 2 + MAIL_EVERY_MS - 1), "too soon");
  assert.equal(w.sent.length, 1);
  assert.equal(await tellArrivals(w.env, "u1", 1, T + 2 + MAIL_EVERY_MS), "sent");
  assert.equal(w.sent[1].subject, "New footage fits 2 of your videos");
  assert.ok(w.sent[1].text!.indexOf("Niagara") < w.sent[1].text!.indexOf("The kitchen"), "the video worked on most lately first");
  assert.ok(MAIL_EVERY_MS >= 18 * 3600_000 && MAIL_EVERY_MS <= 24 * 3600_000);
  /* Switched off: nothing more, and when it was last sent is kept. */
  await setMailArrivals(w.db, "u1", false, T + 9e8);
  assert.equal(await tellArrivals(w.env, "u1", 1, T + 9e9), "off");
  assert.equal(w.sent.length, 2);
  assert.equal(w.row()!.sent_at, T + 2 + MAIL_EVERY_MS);
});

test("only films, only this person's, only ones still saying it; a deleted film isn't named", async () => {
  const w = await open();
  await setMailArrivals(w.db, "u1", true, T);
  w.film("p1", "Waiting", "New footage fits 1 empty shot.");
  w.film("p2", "Quiet", null);
  w.film("p3", "Binned", "New footage fits 4 empty shots.");
  w.raw.prepare("UPDATE v2_projects SET deleted_at = 5 WHERE id = 'p3'").run();
  w.raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at, next_action) VALUES ('p4', 'u2', 'Theirs', 'essay', 1, 1, 'New footage fits 9 empty shots.')").run();
  w.raw.prepare("INSERT INTO film_plans (project_id, plan, updated_at) VALUES ('p4', '{}', 1)").run();
  /* A project that isn't a film, with something in the same column. */
  w.raw.prepare("INSERT INTO v2_projects (id, user_id, title, kind, created_at, updated_at, next_action) VALUES ('p5', 'u1', 'A cut', 'cut', 1, 1, 'Export it')").run();
  assert.equal(await tellArrivals(w.env, "u1", 1, T + 1), "sent");
  const text = w.sent[0].text!;
  assert.ok(text.includes("Waiting"));
  for (const not of ["Quiet", "Binned", "Theirs", "A cut", "Export it"]) assert.ok(!text.includes(not), not);
  /* Nothing waiting after all (To do was opened in between): nothing sent, and the day isn't spent. */
  const e = await open();
  await setMailArrivals(e.db, "u1", true, T);
  e.film("p1", "Seen already", null);
  assert.equal(await tellArrivals(e.env, "u1", 1, T + 1), "nothing new");
  assert.equal(e.sent.length, 0);
  assert.equal(e.row()!.sent_at, null);
});

test("no mailer, no address or no site address: nothing is sent and the day isn't spent; a send that fails is logged without the address and tried again", async () => {
  for (const o of [{ mailer: false }, { origin: null }] as const) {
    const w = await open(o);
    await setMailArrivals(w.db, "u1", true, T);
    w.film("p1", "The kitchen", "New footage fits 2 empty shots.");
    assert.equal(await tellArrivals(w.env, "u1", 1, T + 1), "no mailer");
    assert.equal(w.row()!.sent_at, null);
  }
  const gone = await open();
  await setMailArrivals(gone.db, "u1", true, T);
  gone.film("p1", "The kitchen", "New footage fits 2 empty shots.");
  gone.raw.prepare("UPDATE v2_users SET email = '' WHERE id = 'u1'").run();
  assert.equal(await tellArrivals(gone.env, "u1", 1, T + 1), "no mailer");
  /* The mailer throws, with the address in its message. */
  const w = await open({ throws: true });
  await setMailArrivals(w.db, "u1", true, T);
  w.film("p1", "The kitchen", "New footage fits 2 empty shots.");
  const logged: string[] = [];
  const was = console.log;
  console.log = (...a: unknown[]) => { logged.push(a.join(" ")); };
  try { assert.equal(await tellArrivals(w.env, "u1", 1, T + 1), "failed"); } finally { console.log = was; }
  assert.equal(logged.length, 1);
  assert.ok(!logged.join(" ").includes(ADDRESS) && !logged.join(" ").includes("example.com"), "the address is in the error and must not reach the log");
  assert.match(logged[0], /^\[arrivals\] the email for user u1 was not sent: Error$/);
  assert.equal(w.row()!.sent_at, null, "the day isn't spent, so the next read tries again");
  /* Nowhere in the file is the address logged. */
  const src = readFileSync("src/arrival-mail.ts", "utf8");
  for (const m of src.matchAll(/console\.log\(([^\n]*)\)/g)) assert.doesNotMatch(m[1], /\.email|who\b|err\.message|String\(err\)|mail\.text/);
});

test("what is news: a film whose line changed in this check; one already saying it isn't", async () => {
  const raw = new DatabaseSync(":memory:");
  schema(raw);
  const db = fakeD1(raw) as unknown as D1Database;
  const env = { DB: db } as unknown as Env;
  const id = await openSampleFilm(db, "u1");
  const now = await filmNow(db, id, (await getFilmPlan(db, id))!);
  const [a, b] = openShots(now.film, now.clips);
  raw.prepare("INSERT INTO sources (id, user_id, title) VALUES ('src1','u1','Niagara')").run();
  const made = (raw.prepare("SELECT created_at AS t FROM v2_projects WHERE id = ?").get(id) as { t: number }).t;
  const moment = (mid: string, at: number) => raw.prepare("INSERT INTO v2_clips (id, user_id, source_id, start_ms, end_ms, quote, kept, origin, created_at, deleted_at) VALUES (?,?,?,?,?,?,1,'read',?,NULL)").run(mid, "u1", "src1", 1000, 5000, "A moment", at);
  const asked: string[][] = [];
  const near = new Map<string, { id: string; score: number }>();
  const deps: MeantDeps = { embed: async (_e, texts) => { asked.push(texts); return texts.map((_, i) => [asked.length, i]); }, nearest: async (_e, _u, v) => near.get(asked[v[0] - 1][v[1]]) ?? null };
  assert.deepEqual(await checkFilmsNew(env, "u1", made + 1, deps), { said: 0, fresh: 0 });
  moment("n1", made + 5000);
  near.set(a.said, { id: "n1", score: 0.9 });
  assert.deepEqual(await checkFilmsNew(env, "u1", made + 6000, deps), { said: 1, fresh: 1 });
  /* Read again with nothing new: still said, and not news. */
  assert.deepEqual(await checkFilmsNew(env, "u1", made + 7000, deps), { said: 1, fresh: 0 });
  /* More arrives: the line changes, which is news. */
  moment("n2", made + 8000);
  near.set(b.said, { id: "n2", score: 0.9 });
  assert.deepEqual(await checkFilmsNew(env, "u1", made + 9000, deps), { said: 1, fresh: 1 });
  /* A line taken back is a change and is not news. */
  await markFitsSeen(db, id, made + 10_000);
  await clearArrived(db, id);
  raw.prepare("UPDATE v2_projects SET next_action = 'New footage fits 2 empty shots.' WHERE id = ?").run(id);
  assert.deepEqual(await checkFilmsNew(env, "u1", made + 11_000, deps), { said: 0, fresh: 0 });
  assert.equal(await checkFilms(env, "u1", made + 12_000, deps), 0);
  /* The read tells the person with that count, and a failure of the telling is its own. */
  const ingest = readFileSync("src/ingest.ts", "utf8");
  assert.match(ingest, /const \{ fresh \} = await checkFilmsNew\(env, src\.user_id\);[\s\S]{0,260}try \{\s*await tellArrivals\(env, src\.user_id, fresh\);\s*\} catch \(err\) \{/);
});

test("Settings: the switch, off as it comes, with where the email goes; and a copy that can't send says so", () => {
  const base = { name: "M", email: ADDRESS, plan: "free", isOwner: false, meters: [], billingReady: false, trash: [], connections: [], limit: { usd: 0, chargedUsd: 0 }, ownKey: null } as unknown as SettingsData;
  assert.doesNotMatch(renderSettings(base), /id="arrivals"/);
  const off = renderSettings({ ...base, arrivals: { on: false, canSend: true } });
  assert.deepEqual([ARRIVALS_NAME, ARRIVALS_LINE], ["Email me when new footage fits a video", "When a video you add has a moment that fits an empty shot, you get one email naming the video. At most one a day, and only when something is new."]);
  assert.ok(off.includes(ARRIVALS_NAME) && off.includes(ARRIVALS_LINE));
  assert.match(off, new RegExp(`It goes to <span data-content>${ADDRESS.replace(".", "\\.")}</span>\\.`));
  assert.match(off, /<form method="post" action="\/settings\/arrivals"[^>]*>\s*<input type="hidden" name="on" value="1">\s*<button type="submit" role="switch" aria-checked="false"/);
  assert.ok(!off.includes(ARRIVALS_CANT));
  const on = renderSettings({ ...base, arrivals: { on: true, canSend: false } });
  assert.match(on, /<input type="hidden" name="on" value="0">\s*<button type="submit" role="switch" aria-checked="true"/);
  assert.ok(on.includes(ARRIVALS_CANT));
  /* The route: this person's own switch, and the page is told whether email can be sent at all. */
  const index = readFileSync("src/index.ts", "utf8");
  const route = index.slice(index.indexOf('app.post("/settings/arrivals"'));
  const body = route.slice(0, route.indexOf("\n});"));
  assert.match(body, /const user = await requireUser\(c\);/);
  assert.match(body, /await setMailArrivals\(c\.env\.DB, user\.id, f\.on === "1"\);/);
  assert.match(index, /arrivals: \{ on: await mailsArrivals\(c\.env\.DB, user\.id\), canSend: Boolean\(c\.env\.EMAIL && c\.env\.MAIL_FROM && c\.env\.APP_ORIGIN\) \},/);
});
