/**
 * HOW YOU LIKE YOUR VIDEOS (decision 227): a style that learns from what you
 * change, where everything it has learned is a sentence you can read and
 * switch off.
 *
 * On the list the owner agreed to, 30 Dec 2026: "an editing style that learns
 * from his corrections, each a rule he can see and switch off." He had turned
 * the same things off in one video after another, and told each new chat the
 * same things about how he wants them cut.
 *
 * TWO KINDS, both kept the same way.
 *   A SETTING he has changed the same way in two of his own videos is offered
 *   as how every new one starts, with the videos it was seen in. Nothing is
 *   done until he says yes: a change made twice is a question and not an
 *   answer. Said no to, it is asked again only if he does the same in two videos
 *   newer than his no.
 *   IN HIS OWN WORDS: "never a whip pan". Whoever writes or changes a video
 *   for him is given these to read first, a connected chat and the editor in
 *   the box under the video alike.
 *
 * NEW VIDEOS ONLY. What he has made stays as he left it. A setting is written
 * on a new video as a rule of its own (src/film-wide.ts), before anything its
 * script asks for, so the script has the last word and it can be switched on
 * the video like any other.
 *
 * Counted, never guessed: there is no model in this.
 */
import { FINISH, FINISH_DEFAULT, isFinish } from "./film-finish.ts";
import { isRoom, ROOM_SAYS } from "./film-pace.ts";
import { STYLE_SWITCHES } from "./film-style-from.ts";
import { isCapsLook } from "./film-captions.ts";
import { signLabel } from "./film-sign.ts";
import { standsAs, WIDE_DEFAULT, type WideRule } from "./film-wide.ts";
import { ulid } from "./id.ts";
import { isMove, leanings, moveSays, moveWhy } from "./taste.ts";
import { isLook, LOOK_DEFAULT, LOOK_NAME } from "./picture-look.ts";

/** How many videos the same change is in before it is offered, and how many of the newest are looked at. */
export const SEEN_IN = 2, LOOKED_AT = 12;
export const SAY_LETTERS = 240, SAYS_MOST = 30;

export interface OwnRule { id: string; /** A setting's name, or "say" for one in his own words. */ key: string; value: string; on: boolean; /** What it was learned from, as their titles were. */ seen: string[] }
export interface Offer { key: string; value: string; says: string; seen: string[]; /** What it was learned from, where it wasn't a setting (src/taste.ts). */ why?: string }

const isSwitch = (k: string): k is WideRule => (STYLE_SWITCHES as readonly string[]).includes(k);
/** A setting and where it stands, as a row of film_wide_rules has it. Null for anything that isn't one of these. */
const settingOf = (rule: string, on: number, value: string | null): string | null =>
  isSwitch(rule) ? (on ? "on" : "off") : rule === "finish" && isFinish(value) ? value : rule === "room" && isRoom(value) ? value : rule === "look" && isLook(value) ? value : rule === "sign" ? signLabel(value ?? "") : rule === "caps" && isCapsLook(value) ? value : null;
const usual = (key: string): string => (isSwitch(key) ? (WIDE_DEFAULT[key] ? "on" : "off") : key === "finish" ? FINISH_DEFAULT : key === "room" ? "usual" : key === "sign" ? "" : key === "caps" ? "usual" : LOOK_DEFAULT);
const real = (key: string, value: string): boolean => isMove(key, value) || settingOf(key, value === "on" ? 1 : 0, value) === value;

/** One of them as a sentence. */
export function ownSays(key: string, value: string): string {
  if (key === "say") return value;
  if (isMove(key, value)) return moveSays(key, value);
  if (isSwitch(key)) return standsAs(key, value === "on");
  if (key === "finish" && isFinish(value)) return `The finish over the whole video is ${FINISH[value].name}.`;
  if (key === "room" && isRoom(value)) return `${ROOM_SAYS[value]}.`;
  if (key === "sign") return value ? `“${value}” is in the corner, small and faint.` : "";
  if (key === "caps" && isCapsLook(value)) return value === "quiet" ? "Captions are small and low." : "Captions are big, on a dark bar.";
  return isLook(value) ? `Generated pictures are ${LOOK_NAME[value].toLowerCase()}.` : "";
}

interface Row { id: string; key: string; value: string; state: string; seen: string | null; created_at: number }
const rows = async (db: D1Database, userId: string): Promise<Row[]> =>
  (await db.prepare("SELECT id, key, value, state, seen, created_at FROM own_style WHERE user_id = ? ORDER BY created_at, rowid").bind(userId).all<Row>()).results ?? [];
export async function ownRules(db: D1Database, userId: string): Promise<OwnRule[]> {
  return (await rows(db, userId)).filter((r) => r.state !== "no" && ownSays(r.key, r.value)).map((r) => ({ id: r.id, key: r.key, value: r.value, on: r.state === "on", seen: r.seen ? (JSON.parse(r.seen) as string[]) : [] }));
}

/** What he has changed the same way in more than one of his newest videos, that he hasn't been asked about. A copy's settings came with it (their ids have a "~", src/film-versions.ts) and were not chosen again. */
export async function offers(db: D1Database, userId: string): Promise<Offer[]> {
  const { results } = await db.prepare(
    `SELECT p.id, p.title, p.created_at AS made, w.rule, w.on_, w.value FROM (SELECT id, title, created_at FROM v2_projects WHERE user_id = ? AND deleted_at IS NULL AND id IN (SELECT project_id FROM film_plans) AND id IN (SELECT project_id FROM film_wide_rules) ORDER BY created_at DESC LIMIT ${LOOKED_AT}) p
     JOIN film_wide_rules w ON w.project_id = p.id WHERE instr(w.id, '~') = 0 ORDER BY p.created_at, p.id, w.created_at, w.rowid`).bind(userId).all<{ id: string; title: string | null; made: number; rule: string; on_: number; value: string | null }>();
  /* Where each stands on each video: the newest row of it. */
  const stands = new Map<string, { title: string; made: number; at: Map<string, string> }>();
  for (const r of results ?? []) {
    const v = settingOf(r.rule, r.on_, r.value);
    if (v === null) continue;
    const f = stands.get(r.id) ?? { title: r.title || "Untitled video", made: r.made, at: new Map<string, string>() };
    f.at.set(r.rule, v); stands.set(r.id, f);
  }
  const seen = new Map<string, string[]>(), kept = (await rows(db, userId)).filter((r) => r.key !== "say"), asked = new Set(kept.filter((r) => r.state !== "no").map((r) => r.key));
  /* Said no to: only what he has made since counts. */
  const noAt = new Map<string, number>();
  for (const r of kept) if (r.state === "no") noAt.set(`${r.key}=${r.value}`, Math.max(r.created_at, noAt.get(`${r.key}=${r.value}`) ?? 0));
  for (const f of stands.values()) for (const [k, v] of f.at) if (v !== usual(k) && f.made > (noAt.get(`${k}=${v}`) ?? 0)) seen.set(`${k}=${v}`, [...(seen.get(`${k}=${v}`) ?? []), f.title]);
  /* The moves he keeps or puts back nearly every time (decision 270): asked in the same place, and the same way. */
  const moves = (await leanings(db, userId, (m, k) => noAt.get(`move:${m}=${k ? "yes" : "no"}`) ?? 0)).map((l): Offer => ({ key: `move:${l.move}`, value: l.kept ? "yes" : "no", says: moveSays(`move:${l.move}`, l.kept ? "yes" : "no"), seen: l.seen, why: moveWhy(l) })).filter((o) => !asked.has(o.key)).slice(0, 3);
  return [...moves, ...[...seen].map(([k, titles]) => ({ key: k.split("=")[0], value: k.split("=")[1], seen: titles }))
    .filter((o) => o.seen.length >= SEEN_IN && !asked.has(o.key))
    /* Two ways of the same thing: the one he has chosen more. */
    .filter((o, _, all) => !all.some((x) => x !== o && x.key === o.key && x.seen.length > o.seen.length))
    .sort((a, b) => b.seen.length - a.seen.length).map((o) => ({ ...o, says: ownSays(o.key, o.value) }))];
}

/** An offer answered. Only one that is being made can be: what it was seen in is read here and never from the page. */
export async function answerNoticed(db: D1Database, userId: string, key: string, value: string, yes: boolean, now = Date.now()): Promise<boolean> {
  const o = (await offers(db, userId)).find((x) => x.key === key && x.value === value);
  if (!o) return false;
  await db.prepare("INSERT INTO own_style (id, user_id, key, value, state, seen, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(ulid(now), userId, key, value, yes ? "on" : "no", JSON.stringify(o.seen.slice(-6)), now).run();
  return true;
}
/** One he asked for outright, without it being noticed first: the one there is for that setting becomes this. */
export async function keepOwn(db: D1Database, userId: string, key: string, value: string, from: string, now = Date.now()): Promise<boolean> {
  if (key === "say" || !real(key, value) || !ownSays(key, value)) return false;
  await db.batch([db.prepare("DELETE FROM own_style WHERE user_id = ? AND key = ?").bind(userId, key), db.prepare("INSERT INTO own_style (id, user_id, key, value, state, seen, created_at) VALUES (?, ?, ?, ?, 'on', ?, ?)").bind(ulid(now), userId, key, value, JSON.stringify([from]), now)]);
  return true;
}
/** One in his own words. The same words twice is the one there is, on. */
export async function sayRule(db: D1Database, userId: string, text: string, now = Date.now()): Promise<"added" | "empty" | "full"> {
  const t = text.replace(/\s+/g, " ").trim().slice(0, SAY_LETTERS), all = (await rows(db, userId)).filter((r) => r.key === "say"), same = all.find((r) => r.value.toLowerCase() === t.toLowerCase());
  if (!t) return "empty";
  if (same) { await setOwn(db, userId, same.id, "on"); return "added"; }
  if (all.filter((r) => r.state !== "no").length >= SAYS_MOST) return "full";
  await db.prepare("INSERT INTO own_style (id, user_id, key, value, state, created_at) VALUES (?, ?, 'say', ?, 'on', ?)").bind(ulid(now), userId, t, now).run();
  return "added";
}
/** Switched on or off, or taken off the list. */
export async function setOwn(db: D1Database, userId: string, id: string, to: "on" | "off" | "no", now = Date.now()): Promise<boolean> {
  return Boolean((await db.prepare("UPDATE own_style SET state = ?1, created_at = CASE WHEN ?1 = 'no' THEN ?4 ELSE created_at END WHERE id = ?2 AND user_id = ?3").bind(to, id, userId, now).run()).meta.changes);
}

/** On a video just made, before what its script asks for. */
export async function startAs(db: D1Database, userId: string, projectId: string, now = Date.now()): Promise<number> {
  const on = (await ownRules(db, userId)).filter((r) => r.on && r.key !== "say" && !isMove(r.key, r.value) && real(r.key, r.value) && r.value !== usual(r.key));
  if (on.length) await db.batch(on.map((r, k) => db.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, value, created_at) VALUES (?, ?, ?, ?, ?, ?)").bind(ulid(now + k), projectId, r.key, r.value === "off" ? 0 : 1, isSwitch(r.key) ? null : r.value, now)));
  return on.length;
}

/** What a writer or an editor is told before it starts. Empty where he has said nothing. */
export async function ownBrief(db: D1Database, userId: string): Promise<string> {
  const on = (await ownRules(db, userId)).filter((r) => r.on);
  return on.length ? `HOW THIS PERSON LIKES THEIR VIDEOS. They wrote or agreed to each of these. Keep to them, unless they ask for something else here:\n${on.map((r) => `- ${ownSays(r.key, r.value)}`).join("\n")}` : "";
}
