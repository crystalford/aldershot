/** Somebody's channels on their file (src/channel-watch.ts, decision 269): what has gone up lately, with the video of his it might go in, and the channels that are watched or could be. */
import type { Fit, Upload, Watched } from "../../channel-watch.ts";
import { dayOf } from "../../video-about.ts";
import { esc } from "../shell.ts";
import { C, RADIUS, SIZE } from "../tokens.ts";

export const CHANNEL = {
  fresh: "New from them", head: "Their channels", says: "Watch a channel and whatever goes up on it next is in your footage by itself, with what’s said in it, and with the video of yours it might fit.",
  watch: "Watch it", stop: "Stop watching", waiting: "Looked at twice a day", other: "Watch another channel", link: "The channel’s ID, or a link with it in", how: "On the channel’s page on YouTube, open its description, press Share channel, then Copy channel ID.", bad: "That doesn’t say which channel it is. The ID starts with UC.",
  unread: "What’s said in it hasn’t been read yet.", might: "Might fit", both: "Both talk about", save: "Save it to that project", kept: "It’s saved there.", isNew: "New",
} as const;
const quiet = `padding:0;border:none;background:none;color:${C.ink70};font:inherit;font-size:${SIZE.secondary};text-decoration:underline;text-underline-offset:3px;cursor:pointer`;
const btn = `padding:9px 15px;border-radius:${RADIUS.button};border:none;font:inherit;font-size:${SIZE.body};font-weight:600;cursor:pointer;background:${C.active};color:${C.ink}`;
const hid = (n: string, v: string): string => `<input type="hidden" name="${n}" value="${esc(v)}">`;

export function freshPart(g: string, all: ReadonlyArray<Upload & { read: boolean; fit: Fit | null }>): string {
  if (!all.length) return "";
  return `<section style="margin-top:34px"><h2 style="margin:0 0 12px;font-size:16px;font-weight:600">${CHANNEL.fresh}</h2><div class="pf-card">${all.map((u) => `<div class="pf-q" style="display:flex;gap:14px;align-items:flex-start"><img src="https://i.ytimg.com/vi/${esc(u.video)}/mqdefault.jpg" alt="" width="112" height="63" loading="lazy" style="flex:none;border-radius:6px;object-fit:cover;background:${C.canvas}"><div style="flex:1 1 0;min-width:0">
    <p><a data-content href="/footage/used?v=${encodeURIComponent(u.video)}" style="color:${C.ink};font-weight:600;text-decoration:none">${esc(u.title)}</a></p><div class="pf-by">${u.seen ? "" : `<strong style="color:${C.ink}">${CHANNEL.isNew}</strong>`}<span data-content>${esc(dayOf(new Date(u.upAt).toISOString().slice(0, 10)))}</span>${u.read ? "" : `<span>${CHANNEL.unread}</span>`}</div>
    ${u.fit ? `<form method="post" action="/footage/channel" style="display:flex;gap:4px 14px;flex-wrap:wrap;margin-top:8px;font-size:${SIZE.secondary};color:${C.ink70}">${hid("g", g)}${hid("v", u.video)}${hid("film", u.fit.film)}<span>${CHANNEL.might} <a data-content href="/p/${esc(u.fit.film)}" style="color:${C.ink}">${esc(u.fit.name)}</a>.</span><span>${CHANNEL.both} <span data-content>${esc(u.fit.both.length > 1 ? `${u.fit.both.slice(0, -1).join(", ")} and ${u.fit.both.at(-1)}` : u.fit.both[0]!)}</span>.</span><button name="do" value="save" style="${quiet}">${CHANNEL.save}</button></form>` : ""}</div></div>`).join("")}</div></section>`;
}
export function channelsPart(g: string, watched: readonly Watched[], could: ReadonlyArray<{ channel: string; name: string; n: number }>): string {
  const row = (name: string, sub: string, data: string, form: string): string => `<div class="pf-q"><p data-content>${esc(name)}</p><div class="pf-by">${sub ? `<span${data}>${sub}</span>` : ""}${form}</div></div>`;
  const press = (ch: string, name: string, act: string, says: string): string => `<form method="post" action="/footage/channel">${hid("g", g)}${hid("channel", ch)}${hid("name", name)}<button name="do" value="${act}">${says}</button></form>`;
  const rows = [...watched.map((w) => row(w.name, w.why ? esc(w.why) : CHANNEL.waiting, w.why ? " data-content" : "", press(w.channel, w.name, "stop", CHANNEL.stop))), ...could.map((c) => row(c.name, `${c.n} ${c.n === 1 ? "video" : "videos"} of it here`, " data-content", press(c.channel, c.name, "watch", CHANNEL.watch)))];
  return `<section><h2 style="margin:0;font-size:16px;font-weight:600">${CHANNEL.head}</h2><p style="margin:5px 0 0;font-size:${SIZE.secondary};line-height:1.55;color:${C.ink70}">${CHANNEL.says}</p>${rows.length ? `<div class="pf-card" style="margin-top:12px">${rows.join("")}</div>` : ""}
    <details class="pf-add"><summary>${CHANNEL.other}</summary><form method="post" action="/footage/channel">${hid("g", g)}<label>${CHANNEL.link}<input name="channel" required maxlength="200" autocomplete="off" style="width:100%;box-sizing:border-box;padding:9px 11px;border-radius:${RADIUS.button};border:none;background:${C.canvas};color:${C.ink};font:inherit;font-size:${SIZE.body}"></label><p style="margin:0;font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}">${CHANNEL.how}</p><button name="do" value="watch" style="${btn};justify-self:start">${CHANNEL.watch}</button></form></details></section>`;
}
