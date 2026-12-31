/**
 * MAIL, the owner's alone (src/mail.ts, decision 208): the piles, the letters
 * in the one that is open, and beside them the conversation, with who wrote
 * and what they have here. A letter is only ever words on this page: escaped,
 * its links not links, its files downloads.
 */
import { KINDS, MAIL_STATES, withoutQuote, type MailDraft, type MailMessage, type MailSettings, type MailState, type MailThread, type Writer } from "../../mail.ts";
import { esc } from "../shell.ts";
import { ACCENT, C, RADIUS, SIZE } from "../tokens.ts";

export const MAIL_WORDS = {
  head: "Mail", empty: "Nothing here", none: "No mail has come yet", search: "Search all mail", write: "New message", settings: "Mail settings",
  waits: "Yours to answer", pick: "Pick a conversation to read it.", nothingLeft: "Everything has been answered.",
  send: "Send", again: "Have Claude write another", one: "Have Claude write it", steer: "Tell Claude what to say, or leave this empty", forward: "Send it to my own address", done: "Mark as done", open: "Put it back in the inbox", spam: "It’s spam", unspam: "It isn’t spam", remove: "Delete for good",
  removeAsk: "Delete this conversation for good? Every message and file in it goes, and it can’t be brought back.", removeYes: "Yes, delete it", removeNo: "Keep it",
  writing: "Claude is writing a reply. It will be here in a few seconds.", drafted: "Claude wrote this and nobody has sent it. Read it before you do.", came: "Claude’s reply is ready.", use: "Use it",
  unproven: "The address on this couldn’t be confirmed, so it may not be from who it says. Don’t send anything private.",
  elsewhere: "Replies go to a different address from the one it came from",
  uncopied: "A copy didn’t reach your own address. In Cloudflare, add that address under Email Routing, then Destination Addresses, and press the link it sends you.",
  noAccount: "No account with this address", unknown: "Their account isn’t shown, because the address on this message couldn’t be confirmed.",
  unsure: "We lost track of this one while it was being sent, so it may not have gone. Send it again if you don’t hear back.",
  sent: "Sent.", passed: "It’s on its way to your own address.", notPassed: "It couldn’t be sent to your own address just now.", saved: "Saved.", deleted: "That conversation is deleted.",
} as const;
export const PILE_NAMES: Record<MailState, string> = { open: "Inbox", done: "Done", notice: "Notices", spam: "Spam" };
const PILE_SAYS: Record<MailState, string> = { open: MAIL_WORDS.nothingLeft, done: "Conversations you’ve answered are kept here.", notice: "Receipts, newsletters and other mail sent by machines comes here. Nothing is written back to it.", spam: "Spam is deleted after 30 days." };
/** What to do in Cloudflare, every step, for as long as nothing has come. */
export const MAIL_STEPS: ReadonlyArray<string> = [
  "Open the Cloudflare dashboard. On the left, open Compute, then Email Service, then Email Routing.",
  "If it asks which domain, choose aldershot.io.",
  "Open Destination Addresses. If your own email address isn’t there, type it in and submit it, then open the email Cloudflare sends you and press Verify email address. This is so copies can reach you.",
  "Open Routing Rules. If support@aldershot.io is already in the list, press Edit on it. If it isn’t, press Create routing rule and type support as the address.",
  "Under Action, choose Send to a Worker.",
  "Choose the Worker called aldershot, and press Save.",
  "Send an email to support@aldershot.io from any address. It should be here in under a minute.",
];

const DAY = 86_400_000, MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** When, as somebody would say it. The page then puts the exact time in the reader's own zone on it. */
export function when(at: number, now: number): string {
  const m = Math.floor((now - at) / 60_000);
  if (m < 1) return "now";
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} h`;
  if (now - at < 7 * DAY) return `${Math.floor((now - at) / DAY)} d`;
  const d = new Date(at);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${d.getUTCFullYear() === new Date(now).getUTCFullYear() ? "" : ` ${d.getUTCFullYear()}`}`;
}
const time = (at: number, now: number): string => `<time datetime="${new Date(at).toISOString()}" data-content>${when(at, now)}</time>`;
const size = (n: number): string => (n < 1000 ? `${n} B` : n < 1_000_000 ? `${Math.round(n / 1000)} KB` : `${(n / 1_000_000).toFixed(1)} MB`);
const nameOf = (t: Pick<MailThread, "who_name" | "who_addr">): string => t.who_name || t.who_addr;

const press = `font-family:inherit;font-size:${SIZE.secondary};font-weight:600;padding:8px 14px;border-radius:${RADIUS.button};border:none;cursor:pointer;white-space:nowrap;text-decoration:none`;
const solid = `${press};background:${C.ink};color:${C.canvas}`, quiet = `${press};background:rgba(236,236,241,0.08);color:${C.ink}`;
const field = `width:100%;box-sizing:border-box;font-family:inherit;font-size:${SIZE.body};line-height:1.55;color:${C.ink};background:${C.canvas};border:none;border-radius:${RADIUS.card};box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14);padding:11px 13px`;
const note = (t: string, how: "plain" | "warn" | "good" = "plain"): string => `<div role="status" class="ml-note" data-how="${how}">${t}</div>`;
const act = (id: string, to: string, label: string, fields: Record<string, string> = {}): string => `<form method="post" action="/mail/t/${esc(id)}/${to}" style="margin:0">${Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${k}" value="${esc(v)}">`).join("")}<button type="submit" style="${quiet}">${label}</button></form>`;

export interface MailPage {
  now: number; state: MailState; q: string; list: MailThread[]; counts: { open: number; unread: number; notice: number; spam: number; ever: number; lastIn: number | null };
  open: { thread: MailThread; messages: MailMessage[]; draft: MailDraft | null; writer: Writer | null; once: string; removing?: boolean } | null;
  settings: MailSettings; said?: string;
}

function row(t: MailThread, d: MailPage): string {
  const on = d.open?.thread.id === t.id, q = d.q ? `?q=${encodeURIComponent(d.q)}` : "";
  return `<a class="ml-row" href="/mail/t/${esc(t.id)}${q}"${on ? ' aria-current="true"' : ""}${t.unread ? " data-unread" : ""}>
    <span class="ml-face" aria-hidden="true" data-content>${esc((nameOf(t).match(/[\p{L}\p{N}]/u)?.[0] ?? "?").toUpperCase())}</span>
    <span class="ml-says"><span class="ml-top"><span class="ml-name" data-content>${esc(nameOf(t))}</span>${time(t.last_at, d.now)}</span>
    <span class="ml-subject" data-content>${esc(t.subject)}</span>
    <span class="ml-snip" data-content>${t.last_way === "out" ? "You: " : ""}${esc(t.snippet)}</span>
    ${t.needs_me && t.state === "open" ? `<span class="ml-tag">${MAIL_WORDS.waits}</span>` : ""}</span></a>`;
}

function letter(m: MailMessage, now: number): string {
  const { said, quoted } = withoutQuote(m.body), out = m.way === "out";
  return `<article class="ml-letter"${out ? " data-out" : ""}>
    <header><span class="ml-name" data-content>${esc(out ? m.from_name || "Aldershot" : m.from_name || m.from_addr)}</span><span class="ml-addr" data-content>${out ? `to ${esc(m.to_addr)}` : m.from_name ? esc(m.from_addr) : ""}</span>${time(m.at, now)}</header>
    <div class="ml-body" data-content>${esc(said) || "(no words in it)"}</div>
    ${quoted ? `<details class="ml-quote"><summary>What they were answering</summary><div class="ml-body" data-content>${esc(quoted)}</div></details>` : ""}
    ${m.files.length ? `<div class="ml-files">${m.files.map((f) => `<a href="/mail/file/${esc(f.id)}" download data-content>${esc(f.name)} <span>${size(f.bytes)}</span></a>`).join("")}</div>` : ""}
    ${out && m.state === "failed" ? note(esc(m.why ?? "It didn’t go."), "warn") : out && m.state === "sending" ? (now - m.at > 120_000 ? note(MAIL_WORDS.unsure, "warn") : note("On its way.")) : ""}
    ${!out && m.sent_on === -1 ? note(MAIL_WORDS.uncopied, "warn") : ""}
  </article>`;
}

function reply(d: MailPage): string {
  const { thread: t, messages, draft, once } = d.open!, last = messages.filter((m) => m.way === "in").at(-1), failed = messages.at(-1)?.state === "failed" ? messages.at(-1)! : null;
  const to = last?.reply_to ?? last?.from_addr ?? t.who_addr, words = failed?.body ?? (draft?.state === "ready" ? draft.body : "");
  if (t.state === "spam") return "";
  return `<section class="ml-reply" id="reply">
    ${last?.reply_to && last.reply_to !== last.from_addr ? note(`${MAIL_WORDS.elsewhere}: <span data-content>${esc(last.reply_to)}</span>.`, "warn") : ""}
    <div data-draft="${draft?.state ?? "none"}" data-for="${esc(t.id)}">${draft?.state === "writing" ? note(MAIL_WORDS.writing) : draft?.state === "ready" && draft.body && !failed ? note(MAIL_WORDS.drafted) : draft?.state === "failed" ? note(esc(draft.why ?? "")) : ""}</div>
    <form method="post" action="/mail/t/${esc(t.id)}/reply" data-send>
      <input type="hidden" name="once" value="${esc(once)}">
      <div class="ml-to">To <span data-content>${esc(to)}</span>, from <span data-content>${esc(t.to_addr)}</span></div>
      <textarea data-content name="text" required maxlength="20000" rows="8" aria-label="Your reply" placeholder="Write a reply" data-keep="${esc(t.id)}" style="${field}">${esc(words)}</textarea>
      <div class="ml-acts"><button type="submit" style="${solid}">${MAIL_WORDS.send}</button></div>
    </form>
    ${last ? `<form method="post" action="/mail/t/${esc(t.id)}/draft" class="ml-steer"><input name="note" maxlength="600" autocomplete="off" aria-label="${MAIL_WORDS.steer}" placeholder="${MAIL_WORDS.steer}" style="${field}"><button type="submit" style="${quiet}">${draft?.state === "ready" ? MAIL_WORDS.again : MAIL_WORDS.one}</button></form>` : ""}
  </section>`;
}

function side(d: MailPage): string {
  const { thread: t, writer: w, messages } = d.open!, proven = messages.filter((m) => m.way === "in").at(-1)?.proven;
  const line = (k: string, v: string): string => `<div class="ml-fact"><span>${k}</span><span data-content>${v}</span></div>`;
  return `<aside class="ml-side">
    <div class="ml-side-head">Who wrote</div>
    <div data-content style="font-size:${SIZE.body};font-weight:600;overflow-wrap:anywhere">${esc(nameOf(t))}</div>
    <div data-content style="margin-top:2px;font-size:${SIZE.secondary};color:${C.ink70};overflow-wrap:anywhere">${esc(t.who_addr)}</div>
    ${w ? `<div style="margin-top:14px">${line("Joined", esc(when(w.since, d.now)))}${line("Plan", esc(w.plan))}${line("Added", `$${w.paidUsd.toFixed(2)}`)}${line("Used", `$${w.usedUsd.toFixed(2)}`)}${line("Projects", String(w.projects))}</div>${w.faults.length ? `<div class="ml-side-head" style="margin-top:18px">What went wrong for them lately</div>${w.faults.map((f) => `<div class="ml-fault" data-content>${esc(f.message.slice(0, 160))} <span>${when(f.at, d.now)}</span></div>`).join("")}` : ""}` : `<div style="margin-top:12px;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink45}">${proven || !messages.some((m) => m.way === "in") ? MAIL_WORDS.noAccount : MAIL_WORDS.unknown}</div>`}
    ${t.kind ? `<div class="ml-side-head" style="margin-top:20px">What it’s about</div><div style="font-size:${SIZE.body}">${KINDS[t.kind]}</div>` : ""}
    <div class="ml-side-acts">
      ${t.state === "open" ? act(t.id, "state", MAIL_WORDS.done, { to: "done" }) : t.state === "spam" ? act(t.id, "state", MAIL_WORDS.unspam, { to: "open" }) : act(t.id, "state", MAIL_WORDS.open, { to: "open" })}
      ${act(t.id, "forward", MAIL_WORDS.forward)}
      ${t.state === "spam" ? "" : act(t.id, "state", MAIL_WORDS.spam, { to: "spam" })}
      <a href="/mail/t/${esc(t.id)}?delete=1" style="${quiet};color:${ACCENT.red}">${MAIL_WORDS.remove}</a>
    </div>
  </aside>`;
}

function conversation(d: MailPage): string {
  const o = d.open!, t = o.thread, last = o.messages.filter((m) => m.way === "in").at(-1);
  return `<section class="ml-talk"><a class="ml-back" href="/mail?pile=${t.state}">‹ ${PILE_NAMES[t.state]}</a>
    <h2 data-content>${esc(t.subject)}</h2>
    ${o.removing ? `<div class="ml-note" data-how="warn" role="alert"><div>${MAIL_WORDS.removeAsk}</div><div class="ml-acts"><form method="post" action="/mail/t/${esc(t.id)}/delete" style="margin:0"><button type="submit" style="${press};background:${ACCENT.red};color:${C.canvas}">${MAIL_WORDS.removeYes}</button></form><a href="/mail/t/${esc(t.id)}" style="${quiet}">${MAIL_WORDS.removeNo}</a></div></div>` : ""}
    ${last && !last.proven && t.state !== "notice" ? note(MAIL_WORDS.unproven, "warn") : ""}
    ${o.messages.map((m) => letter(m, d.now)).join("")}
    ${reply(d)}</section>${side(d)}`;
}

const head = (d: Pick<MailPage, "q">): string => `<div class="ml-head"><h1>${MAIL_WORDS.head}</h1><form method="get" action="/mail" role="search"><input name="q" type="search" value="${esc(d.q)}" aria-label="${MAIL_WORDS.search}" placeholder="${MAIL_WORDS.search}" style="${field};padding:8px 12px"></form><a href="/mail/settings" style="${quiet}">${MAIL_WORDS.settings}</a><a href="/mail/new" style="${solid}">${MAIL_WORDS.write}</a></div>`;
const steps = `<div class="ml-steps"><h2>${MAIL_WORDS.none}</h2><p>Mail to support@aldershot.io comes here once Cloudflare is told to send it here. It takes about five minutes, once.</p><ol>${MAIL_STEPS.map((s) => `<li>${s}</li>`).join("")}</ol></div>`;

export function renderMail(d: MailPage): string {
  const n = (s: MailState): number => (s === "open" ? d.counts.open : s === "notice" ? d.counts.notice : s === "spam" ? d.counts.spam : 0);
  return `<div class="ml">${head(d)}${d.said ? note(esc(d.said), "good") : ""}
  ${d.counts.ever ? `<div class="ml-cols"${d.open ? " data-open" : ""}>
    <nav class="ml-list" aria-label="Mail">
      <div class="ml-piles">${MAIL_STATES.map((s) => `<a href="/mail?pile=${s}"${!d.q && d.state === s ? ' aria-current="page"' : ""}>${PILE_NAMES[s]}${n(s) ? ` <span data-content>${n(s)}</span>` : ""}</a>`).join("")}</div>
      ${d.list.map((t) => row(t, d)).join("") || `<div class="ml-none">${d.q ? `Nothing has “<span data-content>${esc(d.q)}</span>” in it.` : PILE_SAYS[d.state]}</div>`}
    </nav>
    ${d.open ? conversation(d) : `<div class="ml-pick">${MAIL_WORDS.pick}</div>`}
  </div>` : steps}</div>${MAIL_SCRIPT}`;
}

export function renderMailNew(d: { once: string; to?: string; subject?: string; text?: string; problem?: string }): string {
  return `<div class="ml ml-one"><a class="ml-back" style="display:inline-block" href="/mail">‹ ${MAIL_WORDS.head}</a><h1>${MAIL_WORDS.write}</h1>${d.problem ? note(esc(d.problem), "warn") : ""}
    <form method="post" action="/mail/new" data-send><input type="hidden" name="once" value="${esc(d.once)}">
      <label>To<input name="to" type="email" required value="${esc(d.to ?? "")}" autocomplete="off" style="${field}"></label>
      <label>Subject<input name="subject" required maxlength="300" value="${esc(d.subject ?? "")}" autocomplete="off" style="${field}"></label>
      <label>Message<textarea name="text" required maxlength="20000" rows="12" style="${field}">${esc(d.text ?? "")}</textarea></label>
      <div class="ml-acts"><button type="submit" style="${solid}">${MAIL_WORDS.send}</button></div></form></div>${MAIL_SCRIPT}`;
}

const COPIES: ReadonlyArray<[MailSettings["copies"], string, string]> = [
  ["all", "Every message", "Cloudflare passes each one on as it arrives. Keep this on until you trust the Mail page."],
  ["needs", "Only the ones that need me", "Money back, anything legal, somebody unhappy, and anything Claude isn’t sure about."],
  ["none", "None", "You’ll only see mail here."],
];
export function renderMailSettings(d: { settings: MailSettings; own: string | null; hasKey: boolean; lastIn: number | null; now: number; spent: { n: number; usd: number }; said?: string }): string {
  const s = d.settings;
  return `<div class="ml ml-one"><a class="ml-back" style="display:inline-block" href="/mail">‹ ${MAIL_WORDS.head}</a><h1>${MAIL_WORDS.settings}</h1>${d.said ? note(esc(d.said), "good") : ""}
    <p>${d.lastIn ? `The last message came ${d.now - d.lastIn < 60_000 ? "just now" : `<span data-content>${when(d.lastIn, d.now)}</span>${d.now - d.lastIn < 7 * DAY ? " ago" : ""}`}.` : `${MAIL_WORDS.none}. <a href="/mail" style="color:${C.ink}">See how to connect it</a>.`}</p>
    <form method="post" action="/mail/settings">
      <fieldset><legend>Copies to your own address</legend><p>${d.own ? `They go to <span data-content>${esc(d.own)}</span>, the address you sign in with.` : "There’s no address of yours to send them to."}</p>${COPIES.map(([v, name, says]) => `<label class="ml-pickone"><input type="radio" name="copies" value="${v}"${s.copies === v ? " checked" : ""}><span><b>${name}</b><span>${says}</span></span></label>`).join("")}</fieldset>
      <fieldset><legend>Drafts</legend><label class="ml-pickone"><input type="checkbox" name="drafts" value="on"${s.drafts ? " checked" : ""}><span><b>Have Claude write a reply to each message</b><span>${d.hasKey ? `On your own Claude key. ${d.spent.n ? `So far <span data-content>${d.spent.n}</span> ${d.spent.n === 1 ? "draft has" : "drafts have"} cost <span data-content>$${d.spent.usd.toFixed(2)}</span>.` : "None have been written yet."}` : `It needs your Claude key, and there isn’t one in <a href="/settings#connections" style="color:${C.ink}">Settings</a>.`} Nothing is sent until you press Send.</span></span></label></fieldset>
      <fieldset><legend>Replies</legend><label>The name they’re from<input name="name" maxlength="60" value="${esc(s.name)}" style="${field}"></label><label>How they end<textarea name="sign" rows="2" maxlength="400" style="${field}">${esc(s.sign)}</textarea></label></fieldset>
      <div class="ml-acts"><button type="submit" style="${solid}">Save</button></div>
    </form></div>`;
}

/** Sent once however fast it is pressed; what is typed is kept if the page goes; a draft being written comes in by itself, and never over what somebody has typed. */
const MAIL_SCRIPT = `<script type="module">
for (const t of document.querySelectorAll(".ml time")) { const d = new Date(t.dateTime); t.title = d.toLocaleString([], { dateStyle: "full", timeStyle: "short" }); }
for (const form of document.querySelectorAll("form[data-send]")) form.addEventListener("submit", (e) => {
  if (form.dataset.going) { e.preventDefault(); return; }
  form.dataset.going = "1";
  const b = form.querySelector("button[type=submit]");
  b.textContent = "Sending"; b.style.opacity = "0.6";
  const box = form.querySelector("textarea[data-keep]");
  if (box) try { sessionStorage.removeItem("mail:" + box.dataset.keep); } catch (err) {}
});
addEventListener("pageshow", (e) => { if (e.persisted) location.reload(); });
const box = document.querySelector("textarea[data-keep]");
if (box) {
  const key = "mail:" + box.dataset.keep, was = box.value;
  try { const kept = sessionStorage.getItem(key); if (kept) box.value = kept; } catch (err) {}
  box.addEventListener("input", () => { try { if (box.value && box.value !== was) sessionStorage.setItem(key, box.value); else sessionStorage.removeItem(key); } catch (err) {} });
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); box.form.requestSubmit(); } });
}
const at = document.querySelector("[data-draft=writing]");
if (at && box) {
  let tries = 0;
  const look = async () => {
    if (++tries > 40) return;
    const r = await fetch("/mail/t/" + at.dataset.for + "/draft").then((x) => (x.ok ? x.json() : null)).catch(() => null);
    if (!r || r.state === "writing") { setTimeout(look, 2500); return; }
    const say = document.createElement("div");
    say.className = "ml-note"; say.setAttribute("role", "status");
    if (r.state === "ready" && r.body && box.value.trim()) {
      say.textContent = "${MAIL_WORDS.came} ";
      const use = document.createElement("button");
      use.type = "button"; use.textContent = "${MAIL_WORDS.use}"; use.style.cssText = "${quiet}";
      use.addEventListener("click", () => { box.value = r.body; box.dispatchEvent(new Event("input")); say.textContent = "${MAIL_WORDS.drafted}"; });
      say.append(use);
    } else if (r.state === "ready" && r.body) { box.value = r.body; say.textContent = "${MAIL_WORDS.drafted}"; }
    else say.textContent = r.why || "";
    at.replaceChildren(...(say.textContent ? [say] : []));
  };
  setTimeout(look, 2500);
}
</script>`;
