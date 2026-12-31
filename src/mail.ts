/**
 * MAIL (decision 208): the site's own mailbox, on Cloudflare and nowhere else.
 *
 * The owner: "I feel like it's just better to do everything in-house … I'd
 * rather that than have all these accounts everywhere." What is written to
 * support@ arrives here through Cloudflare's email routing (the `email`
 * handler in src/index.ts), is kept with its files, and is answered from the
 * Mail page through the same service that sends the sign-in links.
 *
 * NOTHING IS LOST. A letter is kept before anything is worked out about it.
 * If it can't be kept it is passed on to the owner's own address, and if that
 * fails too the sender's server is told to try again, which it will.
 *
 * NOTHING IS TRUSTED. What arrives is words from a stranger. It is shown as
 * plain text and never as a page; its links aren't links; its files are only
 * ever downloaded. An address on a letter is only who somebody says they are,
 * until Cloudflare says their server vouched for it (`proven`), and an
 * account is only shown beside a letter that is.
 *
 * NOTHING SENDS ITSELF. Claude writes a draft (src/mail-draft.ts) and a
 * person presses Send.
 */
import PostalMime from "postal-mime";
import type { Env } from "./env.ts";
import { ulid } from "./id.ts";
import { rateLimit } from "./ratelimit.ts";
import { keepError } from "./site-errors.ts";

export const SUPPORT_ADDRESS = "support@aldershot.io";
export const DOMAIN = "aldershot.io";
export type MailState = "open" | "done" | "notice" | "spam";
export const MAIL_STATES: readonly MailState[] = ["open", "done", "notice", "spam"];
/** What a letter is about. Money, law and somebody upset are the owner's whatever else is true. */
export const KINDS = { question: "A question", bug: "Something’s broken", idea: "An idea", refund: "Money back", legal: "Legal", upset: "Unhappy", sales: "Selling something", other: "Something else" } as const;
export type Kind = keyof typeof KINDS;
export const isKind = (v: unknown): v is Kind => typeof v === "string" && v in KINDS;
const OWNERS: ReadonlySet<Kind> = new Set<Kind>(["refund", "legal", "upset"]);
export const isOwners = (k: Kind | null): boolean => k !== null && OWNERS.has(k);

/** Longest things kept in the database; the letter as it came is kept whole beside it. */
export const BODY_MOST = 60_000, SUBJECT_MOST = 300, FILES_MOST = 20, REPLY_MOST = 20_000;
/** From one address in an hour. A person never gets near it; a machine gone wrong does. */
export const FROM_ONE_AN_HOUR = 30;
export const SPAM_KEPT_MS = 30 * 86_400_000;

// ── settings ────────────────────────────────────────────────────────────

export interface MailSettings { /** What also goes to the owner's own address: every letter, only the ones that need them, or none. */ copies: "all" | "needs" | "none"; drafts: boolean; /** The name replies are from, and how they end. */ name: string; sign: string }
export const MAIL_DEFAULTS: MailSettings = { copies: "all", drafts: true, name: "Aldershot", sign: "Aldershot" };
export async function mailSettings(db: D1Database): Promise<MailSettings> {
  const { results } = await db.prepare("SELECT k, v FROM mail_settings").all<{ k: string; v: string }>(), m = new Map((results ?? []).map((r) => [r.k, r.v]));
  const copies = m.get("copies");
  return { copies: copies === "needs" || copies === "none" ? copies : "all", drafts: m.get("drafts") !== "off", name: m.get("name")?.trim() || MAIL_DEFAULTS.name, sign: m.get("sign") ?? MAIL_DEFAULTS.sign };
}
export async function saveMailSettings(db: D1Database, s: MailSettings): Promise<void> {
  const rows: Array<[string, string]> = [["copies", s.copies], ["drafts", s.drafts ? "on" : "off"], ["name", oneLine(s.name).slice(0, 60)], ["sign", s.sign.replace(/\r/g, "").trim().slice(0, 400)]];
  await db.batch(rows.map(([k, v]) => db.prepare("INSERT INTO mail_settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, v)));
}

// ── reading a letter ────────────────────────────────────────────────────

export const oneLine = (t: string | null | undefined): string => String(t ?? "").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]+/g, " ").replace(/\s+/g, " ").trim();
/** An address as it is compared: the part in the brackets, lower case. Null for anything that isn't one. */
export const addressOf = (t: string | null | undefined): string | null => { const m = /<?([^\s<>"',;]+@[^\s<>"',;]+\.[^\s<>"',;]+)>?\s*$/.exec(oneLine(t)); return m && m[1].length <= 254 ? m[1].toLowerCase() : null; };
/** A message's own id without its brackets, which is how two of them are compared. */
export const idOf = (t: string | null | undefined): string | null => { const m = /<([^<>\s]{3,400})>/.exec(String(t ?? "")) ?? /^\s*([^<>\s]{3,400}@[^<>\s]+)\s*$/.exec(String(t ?? "")); return m ? m[1] : null; };
export const idsIn = (t: string | null | undefined): string[] => [...String(t ?? "").matchAll(/<([^<>\s]{3,400})>/g)].map((m) => m[1]).slice(-30);
export const plainSubject = (t: string): string => oneLine(t).replace(/^(?:(?:re|fwd?|aw|sv|tr|rv)\s*(?:\[\d+\])?\s*:\s*)+/i, "");

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", mdash: "—", ndash: "–", hellip: "…", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", copy: "©", bull: "•" };
/** A page as the words on it: a letter with no plain text of its own is read this way, and never drawn. */
export function wordsOfHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "").replace(/<(style|script|head|title|template)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<a\b[^>]*href\s*=\s*["']?(https?:[^"'\s>]+)["']?[^>]*>([\s\S]*?)<\/a\s*>/gi, (_, to: string, inner: string) => { const says = inner.replace(/<[^>]*>/g, "").trim(); return says && !to.includes(says) ? `${says} (${to})` : to; })
    .replace(/<li\b[^>]*>/gi, "\n• ").replace(/<(?:br|\/p|\/div|\/tr|\/h\d|\/blockquote|\/table)\b[^>]*>/gi, "\n").replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (all, e: string) => { if (e[0] !== "#") return NAMED[e.toLowerCase()] ?? all; const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return n > 31 && n < 0x110000 && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " "; });
}
/** Words for keeping: line ends the same, nothing that can't be seen, and no more than two empty lines together. */
export const tidy = (t: string): string => t.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "").replace(/[ \t\u00a0]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();

/** What somebody wrote, apart from the letter they were answering that their program put under it. */
export function withoutQuote(body: string): { said: string; quoted: string } {
  const lines = body.split("\n");
  const at = lines.findIndex((l, i) => {
    if (/^\s*-{2,}\s*(?:original message|forwarded message)\s*-{2,}\s*$/i.test(l) || /^_{20,}\s*$/.test(l)) return true;
    /* "On Tue, 3 Jan 2027, Sam wrote:", which a narrow program breaks over two lines. */
    if (/^\s*On\b.{6,}/.test(l) && /\bwrote:\s*$/.test(`${l} ${/\bwrote:\s*$/.test(l) ? "" : lines[i + 1] ?? ""}`.trim())) return true;
    return /^\s*>/.test(l) && lines.slice(i).every((x) => /^\s*>/.test(x) || !x.trim());
  });
  if (at <= 0) return { said: body, quoted: "" };
  return { said: lines.slice(0, at).join("\n").trimEnd(), quoted: lines.slice(at).join("\n").trim() };
}

/**
 * Whether the sender is who the letter says. Cloudflare checks and writes its
 * answer at the very top, over anything that arrived; a line further down
 * could have been written by the sender, and isn't read.
 */
export function vouched(headers: ReadonlyArray<{ key: string; value: string }>): "yes" | "no" | "unknown" {
  const h = headers.find((x) => x.key.toLowerCase() === "authentication-results" || x.key.toLowerCase() === "arc-authentication-results")?.value;
  if (!h || !/(?:^|;\s*)\s*(?:i=\d+;\s*)?mx\.cloudflare\.net\b/i.test(h)) return "unknown";
  return /\bdmarc=pass\b/i.test(h) ? "yes" : /\bdmarc=fail\b/i.test(h) ? "no" : "unknown";
}

/** Written by a machine: a receipt, a newsletter, an "I'm away", a letter that came back. Never answered, so two machines never write to each other all night. */
export function byMachine(headers: ReadonlyArray<{ key: string; value: string }>, envelopeFrom: string): boolean {
  const at = (k: string): string => headers.find((x) => x.key.toLowerCase() === k)?.value ?? "";
  return !envelopeFrom || /^(?:mailer-daemon|postmaster|no-?reply|do-?not-?reply|notifications?|bounces?)[@+.-]/i.test(envelopeFrom) || Boolean(at("list-unsubscribe") || at("list-id") || at("x-autoreply") || at("x-autorespond")) || /^(?:bulk|list|junk|auto_reply)$/i.test(at("precedence").trim()) || (at("auto-submitted").trim() !== "" && !/^no\b/i.test(at("auto-submitted").trim()));
}

/** What a letter is plainly about, from its own words: enough to know it's the owner's before anything reads it. */
export function plainKind(text: string): Kind | null {
  if (/\b(?:lawyer|attorney|solicitor|lawsuit|legal action|cease and desist|subpoena|dmca|copyright (?:claim|infring|notice)|gdpr|privacy commissioner|take you to court|small claims)\b/i.test(text)) return "legal";
  if (/\b(?:refund|money back|charge ?back|charged (?:me )?(?:twice|again)|cancel my (?:payment|card)|unauthori[sz]ed (?:charge|payment)|dispute)\b/i.test(text)) return "refund";
  if (/\b(?:furious|disgusting|scam(?:mers?)?|rip-?off|ripped off|unacceptable|worst (?:app|site|service)|report you)\b/i.test(text)) return "upset";
  return null;
}

// ── taking one in ───────────────────────────────────────────────────────

/** What Cloudflare hands the Worker, as much of it as is used. */
export interface Arriving { from: string; to: string; raw: ReadableStream<Uint8Array> | ArrayBuffer; rawSize?: number; setReject(why: string): void; forward(to: string): Promise<unknown> }
export interface TookIn { threadId: string; messageId: string; state: MailState; draft: boolean; copied: boolean | null }

const ownersAddress = async (env: Pick<Env, "DB" | "OWNER_EMAIL">): Promise<string | null> => addressOf(env.OWNER_EMAIL) ?? addressOf((await env.DB.prepare("SELECT email FROM v2_users WHERE is_owner = 1 ORDER BY created_at LIMIT 1").first<{ email: string }>())?.email);
export { ownersAddress };

export async function takeMail(env: Env, m: Arriving, now = Date.now()): Promise<TookIn | "again" | "refused" | "passed on"> {
  const own = await ownersAddress(env).catch(() => null), envelope = addressOf(m.from) ?? "";
  const gate = await rateLimit(env.DB, `mail:${envelope || "machine"}`, { max: envelope ? FROM_ONE_AN_HOUR : 200, windowS: 3600 }, now).catch(() => ({ ok: true }));
  if (!gate.ok) { m.setReject("Too many messages from this address in an hour. Try again later."); return "refused"; }
  let kept: TookIn | "again";
  try {
    const raw = m.raw instanceof ArrayBuffer ? m.raw : await new Response(m.raw).arrayBuffer();
    kept = await keep(env, raw, envelope, addressOf(m.to) ?? SUPPORT_ADDRESS, now);
  } catch (e) {
    await keepError(env.DB, { where: "mail in", message: e instanceof Error ? e.message : String(e), stack: e instanceof Error ? e.stack ?? null : null, userId: null }).catch(() => {});
    /* It couldn't be kept. The owner's own address, or the sender's server is told to try again: thrown, Cloudflare answers with a "not now". */
    if (!own) throw e;
    await m.forward(own);
    return "passed on";
  }
  if (kept === "again") return kept;
  if (kept.state !== "spam" && own && (await mailSettings(env.DB)).copies === "all") {
    /* Cloudflare only passes on to an address that has said yes to it. Until then the letter is here, and the Mail page says a copy didn't go. */
    kept.copied = await m.forward(own).then(() => true, () => false);
    await env.DB.prepare("UPDATE mail_messages SET sent_on = ? WHERE id = ?").bind(kept.copied ? 1 : -1, kept.messageId).run();
  }
  return kept;
}

async function keep(env: Env, raw: ArrayBuffer, envelope: string, to: string, now: number): Promise<TookIn | "again"> {
  const db = env.DB, p = await PostalMime.parse(raw), headers = p.headers ?? [];
  const from = addressOf(p.from?.address) ?? envelope, name = oneLine(p.from?.name).slice(0, 120), messageId = idOf(p.messageId);
  /* A server that wasn't sure we had it sends it again. */
  if (messageId && (await db.prepare("SELECT 1 FROM mail_messages WHERE message_id = ? AND way = 'in' AND from_addr = ?").bind(messageId, from).first())) return "again";
  const body = tidy(p.text?.trim() ? p.text : wordsOfHtml(p.html ?? "")).slice(0, BODY_MOST), subject = oneLine(p.subject).slice(0, SUBJECT_MOST), said = withoutQuote(body).said;
  const proof = vouched(headers), machine = byMachine(headers, envelope), refs = [...new Set([...idsIn(p.references), ...(idOf(p.inReplyTo) ? [idOf(p.inReplyTo)!] : [])])];
  const state: MailState = proof === "no" || (from.endsWith(`@${DOMAIN}`) && proof !== "yes") ? "spam" : machine ? "notice" : "open";
  const kind = state === "open" ? plainKind(`${subject}\n${said}`) : null;

  /* The conversation it belongs to: the letter it answers, or the same person on the same subject lately. Never somebody else's: a made-up reference mustn't put a stranger in the middle of a customer's letters. */
  let thread: { id: string; state: MailState; kind: string | null } | null = null;
  for (const id of refs.slice().reverse()) {
    thread = await db.prepare("SELECT t.id, t.state, t.kind FROM mail_messages m JOIN mail_threads t ON t.id = m.thread_id WHERE m.message_id = ? AND (t.who_addr = ? OR ?)").bind(id, from, machine ? 1 : 0).first();
    if (thread) break;
  }
  thread ??= state === "open" ? await db.prepare("SELECT id, state, kind FROM mail_threads WHERE who_addr = ? AND lower(subject) = lower(?) AND state != 'spam' AND last_at > ? ORDER BY last_at DESC LIMIT 1").bind(from, plainSubject(subject) || "(no subject)", now - 30 * 86_400_000).first() : null;

  const id = ulid(now), threadId = thread?.id ?? ulid(now), box = `mail/${threadId}/${id}`, snippet = oneLine(said || subject).slice(0, 160);
  await env.MEDIA.put(`${box}/letter.eml`, raw, { httpMetadata: { contentType: "application/octet-stream" } });
  const files: Array<{ id: string; name: string; mime: string; bytes: number; key: string }> = [];
  for (const a of (p.attachments ?? []).slice(0, FILES_MOST)) {
    const content = a.content as ArrayBuffer | Uint8Array | string, data = typeof content === "string" ? new TextEncoder().encode(content) : content, f = { id: ulid(now), name: fileName(a.filename), mime: /^[\w.+-]+\/[\w.+-]+$/.test(a.mimeType ?? "") ? a.mimeType : "application/octet-stream", bytes: data.byteLength, key: "" };
    f.key = `${box}/${f.id}`;
    await env.MEDIA.put(f.key, data, { httpMetadata: { contentType: "application/octet-stream" } });
    files.push(f);
  }
  /* Somebody writing again opens a conversation that was done. A machine's answer to one doesn't. */
  const next: MailState = !thread ? state : state === "open" ? "open" : thread.state;
  await db.batch([
    thread
      ? db.prepare("UPDATE mail_threads SET state = ?, kind = COALESCE(?, kind), needs_me = MAX(needs_me, ?), unread = 1, last_way = 'in', snippet = ?, last_at = ? WHERE id = ?").bind(next, kind, isOwners(kind) ? 1 : 0, snippet, now, threadId)
      : db.prepare("INSERT INTO mail_threads (id, subject, who_addr, who_name, to_addr, state, kind, needs_me, unread, last_way, snippet, last_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'in', ?, ?, ?)").bind(threadId, plainSubject(subject) || "(no subject)", from, name, to, state, kind, isOwners(kind) ? 1 : 0, snippet, now, now),
    db.prepare("INSERT INTO mail_messages (id, thread_id, way, from_addr, from_name, to_addr, reply_to, subject, body, message_id, refs, proven, raw_key, state, at) VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'in', ?)").bind(id, threadId, from, name, to, addressOf(p.replyTo?.[0]?.address), subject, body, messageId, refs.join(" "), proof === "yes" ? 1 : 0, `${box}/letter.eml`, now),
    ...files.map((f) => db.prepare("INSERT INTO mail_files (id, message_id, name, mime, bytes, r2_key) VALUES (?, ?, ?, ?, ?, ?)").bind(f.id, id, f.name, f.mime, f.bytes, f.key)),
    /* A draft was for the letter before this one. */
    db.prepare("DELETE FROM mail_drafts WHERE thread_id = ?").bind(threadId),
  ]);
  return { threadId, messageId: id, state: next, draft: state === "open", copied: null };
}
/** A file's name with nothing in it that is a path, a trick or a control. */
export const fileName = (t: string | null | undefined): string => oneLine(t).replace(/[\\/:*?"<>|]+/g, " ").replace(/^[.\s]+/, "").trim().slice(0, 120) || "file";

// ── reading them ────────────────────────────────────────────────────────

export interface MailThread { id: string; subject: string; who_addr: string; who_name: string; to_addr: string; state: MailState; kind: Kind | null; needs_me: number; unread: number; last_way: "in" | "out"; snippet: string; last_at: number; created_at: number }
export interface MailMessage { id: string; thread_id: string; way: "in" | "out"; from_addr: string; from_name: string; to_addr: string; reply_to: string | null; subject: string; body: string; message_id: string | null; refs: string; proven: number; raw_key: string | null; state: "in" | "sending" | "sent" | "failed"; why: string | null; drafted: string | null; sent_on: number; at: number; files: MailFile[] }
export interface MailFile { id: string; message_id: string; name: string; mime: string; bytes: number; r2_key: string }
export interface MailDraft { thread_id: string; for_message: string; state: "writing" | "ready" | "failed"; body: string; why: string | null; usd: number; at: number }

export async function listMail(db: D1Database, o: { state: MailState; q?: string; most?: number }): Promise<MailThread[]> {
  const q = oneLine(o.q).slice(0, 100), most = o.most ?? 60;
  /* Looked for in everything, whichever pile it is in: somebody searching has lost it. Not with LIKE, whose pattern D1 stops at fifty letters. */
  const { results } = q
    ? await db.prepare("SELECT * FROM mail_threads t WHERE instr(lower(subject), ?1) OR instr(lower(who_addr), ?1) OR instr(lower(who_name), ?1) OR EXISTS (SELECT 1 FROM mail_messages m WHERE m.thread_id = t.id AND instr(lower(m.body), ?1)) ORDER BY last_at DESC LIMIT ?2").bind(q.toLowerCase(), most).all<MailThread>()
    : await db.prepare("SELECT * FROM mail_threads WHERE state = ? ORDER BY needs_me * (last_way = 'in') * (state = 'open') DESC, last_at DESC LIMIT ?").bind(o.state, most).all<MailThread>();
  return results ?? [];
}
export async function mailCounts(db: D1Database): Promise<{ open: number; unread: number; notice: number; spam: number; ever: number; lastIn: number | null }> {
  const r = await db.prepare("SELECT SUM(state = 'open') AS open, SUM(unread AND state = 'open') AS unread, SUM(unread AND state = 'notice') AS notice, SUM(state = 'spam') AS spam, COUNT(*) AS ever, (SELECT MAX(at) FROM mail_messages WHERE way = 'in') AS lastIn FROM mail_threads").first<Record<string, number | null>>();
  return { open: Number(r?.open ?? 0), unread: Number(r?.unread ?? 0), notice: Number(r?.notice ?? 0), spam: Number(r?.spam ?? 0), ever: Number(r?.ever ?? 0), lastIn: r?.lastIn ?? null };
}
export const getThread = (db: D1Database, id: string): Promise<MailThread | null> => db.prepare("SELECT * FROM mail_threads WHERE id = ?").bind(id).first<MailThread>();
export async function messagesOf(db: D1Database, threadId: string): Promise<MailMessage[]> {
  const [m, f] = await db.batch([db.prepare("SELECT * FROM mail_messages WHERE thread_id = ? ORDER BY at, rowid").bind(threadId), db.prepare("SELECT f.* FROM mail_files f JOIN mail_messages m ON m.id = f.message_id WHERE m.thread_id = ? ORDER BY f.id").bind(threadId)]);
  const files = (f.results ?? []) as unknown as MailFile[];
  return ((m.results ?? []) as unknown as MailMessage[]).map((x) => ({ ...x, files: files.filter((y) => y.message_id === x.id) }));
}
export const draftOf = (db: D1Database, threadId: string): Promise<MailDraft | null> => db.prepare("SELECT * FROM mail_drafts WHERE thread_id = ?").bind(threadId).first<MailDraft>();

/** Whoever wrote, as Aldershot knows them. Only for a letter their own server vouched for: an address by itself is anybody's to type. */
export interface Writer { id: string; name: string | null; email: string; plan: string; since: number; projects: number; paidUsd: number; usedUsd: number; faults: Array<{ message: string; at: number }> }
export async function writerOf(db: D1Database, addr: string, proven: boolean): Promise<Writer | null> {
  if (!proven) return null;
  const u = await db.prepare("SELECT id, name, email, plan, created_at FROM v2_users WHERE lower(email) = ?").bind(addr).first<{ id: string; name: string | null; email: string; plan: string; created_at: number }>();
  if (!u) return null;
  const [p, paid, used, errs] = await db.batch([
    db.prepare("SELECT COUNT(*) AS n FROM v2_projects WHERE user_id = ? AND deleted_at IS NULL").bind(u.id),
    db.prepare("SELECT COALESCE(SUM(usd), 0) AS n FROM money_in WHERE user_id = ?").bind(u.id),
    db.prepare("SELECT COALESCE(SUM(cost_usd), 0) AS n FROM usage_events WHERE user_id = ?").bind(u.id),
    db.prepare("SELECT message, last_at AS at FROM site_errors WHERE user_id = ? ORDER BY last_at DESC LIMIT 3").bind(u.id),
  ]);
  const n = (r: D1Result): number => Number((r.results?.[0] as { n?: number } | undefined)?.n ?? 0);
  return { id: u.id, name: u.name, email: u.email, plan: u.plan, since: u.created_at, projects: n(p), paidUsd: n(paid), usedUsd: n(used), faults: (errs.results ?? []) as unknown as Array<{ message: string; at: number }> };
}

// ── writing back ────────────────────────────────────────────────────────

export const REPLY_WHY = {
  sender: "Cloudflare hasn’t been told that Aldershot may send from this address yet. In Cloudflare, open Email, then Email Sending, and add aldershot.io. Then press Send again.",
  who: "Cloudflare won’t deliver to that address: mail to it has come back before, or they asked not to be written to.",
  plan: "Cloudflare is only letting Aldershot write to your own addresses. Writing to anybody else needs the paid Workers plan.",
  much: "That’s more than Cloudflare lets us send for now. Your words are kept here. Try again in an hour.",
  off: "Sending mail isn’t set up on this copy of Aldershot.",
  other: "It didn’t go. Your words are kept here, so press Send again. If it happens twice, it’s ours to fix.",
} as const;
export function whyNotSent(e: unknown): string {
  const code = String((e as { code?: string } | null)?.code ?? (e instanceof Error ? e.message : ""));
  return /E_SENDER|SENDING_NOT_READY/.test(code) ? REPLY_WHY.sender : /PLAN_RESTRICTED/.test(code) ? REPLY_WHY.plan : /SUPPRESSED|RECIPIENT_NOT_ALLOWED/.test(code) ? REPLY_WHY.who : /RATE_LIMIT|DAILY_LIMIT/.test(code) ? REPLY_WHY.much : REPLY_WHY.other;
}

/** Any letter that goes out, sent once however many times it is pressed: `once` is on the form, and a second press finds the row there. */
export async function sendMail(env: Env, o: { thread: Pick<MailThread, "id" | "to_addr"> | null; to: string; subject: string; body: string; once: string; drafted?: string | null; answers?: Pick<MailMessage, "message_id" | "refs"> | null }, now = Date.now()): Promise<{ threadId: string; ok: boolean; why?: string }> {
  const db = env.DB, body = tidy(o.body).slice(0, REPLY_MOST), to = addressOf(o.to), subject = oneLine(o.subject).slice(0, SUBJECT_MOST) || "(no subject)";
  if (!to || !body) throw new Error("a letter needs somebody to go to and something to say");
  const before = await db.prepare("SELECT id, thread_id, state FROM mail_messages WHERE once = ?").bind(o.once).first<{ id: string; thread_id: string; state: string }>();
  if (before) return { threadId: before.thread_id, ok: before.state !== "failed" };
  const s = await mailSettings(db), from = o.thread && o.thread.to_addr.endsWith(`@${DOMAIN}`) ? o.thread.to_addr : SUPPORT_ADDRESS;
  const id = ulid(now), threadId = o.thread?.id ?? ulid(now), refs = [...new Set([...(o.answers?.refs ?? "").split(" ").filter(Boolean), ...(o.answers?.message_id ? [o.answers.message_id] : [])])].slice(-12);
  try {
    await db.batch([
      ...(o.thread ? [] : [db.prepare("INSERT INTO mail_threads (id, subject, who_addr, who_name, to_addr, state, unread, last_way, snippet, last_at, created_at) VALUES (?, ?, ?, '', ?, 'done', 0, 'out', ?, ?, ?)").bind(threadId, subject, to, from, oneLine(body).slice(0, 160), now, now)]),
      db.prepare("INSERT INTO mail_messages (id, thread_id, way, from_addr, from_name, to_addr, subject, body, refs, state, once, drafted, at) VALUES (?, ?, 'out', ?, ?, ?, ?, ?, ?, 'sending', ?, ?, ?)").bind(id, threadId, from, s.name, to, subject, body, refs.join(" "), o.once, o.drafted ?? null, now),
    ]);
  } catch (e) {
    /* Two presses at the same moment: the other one has it. */
    const theirs = await db.prepare("SELECT thread_id FROM mail_messages WHERE once = ?").bind(o.once).first<{ thread_id: string }>();
    if (theirs) return { threadId: theirs.thread_id, ok: true };
    throw e;
  }
  let sent: string | null = null, why: string | null = null;
  if (!env.EMAIL) why = REPLY_WHY.off;
  else try {
    const said = refs.map((r) => `<${r}>`);
    /* Cloudflare takes two thousand letters of it: the first, which a mail program hangs the conversation on, and as many of the last as fit. */
    while (said.join(" ").length > 1900 && said.length > 2) said.splice(1, 1);
    const out = (await env.EMAIL.send({ to, from: { email: from, name: s.name }, subject, text: body, ...(o.answers?.message_id ? { headers: { "In-Reply-To": `<${o.answers.message_id}>`, References: said.join(" ") } } : {}) })) as { messageId?: string } | undefined;
    sent = idOf(out?.messageId) ?? out?.messageId ?? null;
  } catch (e) {
    why = whyNotSent(e);
    /* Without the address or the words: a log is read by more people than an inbox. */
    console.log(`[mail] a reply didn't go: ${String((e as { code?: string })?.code ?? (e instanceof Error ? e.name : "error"))}`);
  }
  await db.batch([
    db.prepare("UPDATE mail_messages SET state = ?, why = ?, message_id = ? WHERE id = ?").bind(why ? "failed" : "sent", why, sent, id),
    ...(why ? [] : [db.prepare("UPDATE mail_threads SET state = 'done', needs_me = 0, unread = 0, last_way = 'out', snippet = ?, last_at = ? WHERE id = ?").bind(oneLine(body).slice(0, 160), now, threadId), db.prepare("DELETE FROM mail_drafts WHERE thread_id = ?").bind(threadId)]),
  ]);
  return { threadId, ok: !why, ...(why ? { why } : {}) };
}

/** The last letter of theirs, sent on to the owner's own address with its files, to be answered from there or only read. */
export async function sendOn(env: Env, threadId: string, because = ""): Promise<boolean> {
  const own = await ownersAddress(env), thread = await getThread(env.DB, threadId), last = thread ? (await messagesOf(env.DB, threadId)).filter((m) => m.way === "in").at(-1) : null;
  if (!own || !thread || !last || !env.EMAIL) return false;
  let room = 15_000_000;
  const attachments: Array<{ content: ArrayBuffer; filename: string; type: string; disposition: "attachment" }> = [], left: string[] = [];
  for (const f of last.files) {
    const got = f.bytes <= room ? await env.MEDIA.get(f.r2_key) : null;
    if (got) { attachments.push({ content: await got.arrayBuffer(), filename: f.name, type: "application/octet-stream", disposition: "attachment" }); room -= f.bytes; } else left.push(f.name);
  }
  const text = [`${last.from_name ? `${last.from_name}, ` : ""}${last.from_addr}, wrote to ${last.to_addr}.${because ? ` ${because}` : ""}`, env.APP_ORIGIN ? `Answer it here: ${env.APP_ORIGIN}/mail/t/${thread.id}` : "", left.length ? `Not attached: ${left.join(", ")}` : "", "———", last.body].filter(Boolean).join("\n\n");
  try {
    await env.EMAIL.send({ to: own, from: { email: SUPPORT_ADDRESS, name: "Aldershot mail" }, replyTo: last.reply_to ?? last.from_addr, subject: `Fwd: ${thread.subject}`, text, ...(attachments.length ? { attachments } : {}) });
  } catch (e) { console.log(`[mail] a copy didn't go: ${String((e as { code?: string })?.code ?? "error")}`); return false; }
  await env.DB.prepare("UPDATE mail_messages SET sent_on = 1 WHERE id = ?").bind(last.id).run();
  return true;
}

// ── keeping it tidy ─────────────────────────────────────────────────────

export async function moveMail(db: D1Database, id: string, to: MailState): Promise<void> {
  await db.prepare("UPDATE mail_threads SET state = ?, unread = 0, needs_me = CASE WHEN ? = 'open' THEN needs_me ELSE 0 END WHERE id = ?").bind(to, to, id).run();
}
export const seenMail = (db: D1Database, id: string): Promise<unknown> => db.prepare("UPDATE mail_threads SET unread = 0 WHERE id = ? AND unread = 1").bind(id).run();
/** Gone for good, its files first: a row without its file is a loose end, and a file without its row is somebody's letter nobody can find to delete. */
export async function deleteMail(env: Pick<Env, "DB" | "MEDIA">, id: string): Promise<void> {
  for (let cursor: string | undefined; ; ) {
    const page = await env.MEDIA.list({ prefix: `mail/${id}/`, ...(cursor ? { cursor } : {}) });
    if (page.objects.length) await env.MEDIA.delete(page.objects.map((o) => o.key));
    if (!page.truncated) break;
    cursor = page.cursor;
  }
  await env.DB.batch(["DELETE FROM mail_files WHERE message_id IN (SELECT id FROM mail_messages WHERE thread_id = ?)", "DELETE FROM mail_messages WHERE thread_id = ?", "DELETE FROM mail_drafts WHERE thread_id = ?", "DELETE FROM mail_threads WHERE id = ?"].map((q) => env.DB.prepare(q).bind(id)));
}
/** Spam a month old goes, a few at a time, with the hourly sweep. */
export async function clearSpam(env: Pick<Env, "DB" | "MEDIA">, now = Date.now()): Promise<number> {
  const { results } = await env.DB.prepare("SELECT id FROM mail_threads WHERE state = 'spam' AND last_at < ? ORDER BY last_at LIMIT 25").bind(now - SPAM_KEPT_MS).all<{ id: string }>();
  for (const r of results ?? []) await deleteMail(env, r.id);
  return results?.length ?? 0;
}
