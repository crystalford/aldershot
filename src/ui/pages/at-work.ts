/**
 * A JOB AT WORK, ON A PAGE (src/job-steps.ts): who is working, the step they
 * are on in their own words, and a bar when the step is counted. The page is
 * live while it shows one (src/ui/pages/film-live.ts), so the line moves on
 * as the job does.
 */
import { C, SIZE } from "../tokens.ts";
import { esc } from "../shell.ts";
import type { JobNow } from "../../job-steps.ts";

/** The canvas's colour for the crew at work, as the conversation's dots use it. */
export const WORK = "#6F8CFF";

/** "for 40 seconds", "for 3 minutes": how long it has been at it, from when it started. */
export function forHowLong(since: number | null, now: number): string {
  if (!since) return "";
  const s = Math.max(0, Math.round((now - since) / 1000));
  if (s < 60) return `for ${s} second${s === 1 ? "" : "s"}`;
  const m = Math.floor(s / 60);
  return `for ${m} minute${m === 1 ? "" : "s"}`;
}

/** One line: the lead ("Scout is out"), the step, how long, and a bar for a counted step. */
export function workLine(lead: string, j: Pick<JobNow, "step" | "pct" | "since">, now: number, attrs = ""): string {
  const long = forHowLong(j.since, now);
  return `<div class="at-work" ${attrs} style="margin-top:8px;max-width:520px">
    <div data-content style="font-size:${SIZE.secondary};line-height:1.5;color:${C.ink70}"><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:${WORK};margin-right:8px;vertical-align:1px"></span><span style="color:${C.ink}">${esc(lead)}</span> ${esc(j.step ?? "")}${long ? ` <span data-since="${j.since}" style="color:${C.ink45}">(${esc(long)})</span>` : ""}</div>
    ${j.pct > 0 ? `<div style="margin-top:6px;height:3px;border-radius:2px;background:${C.pill};overflow:hidden"><span style="display:block;height:100%;width:${Math.min(100, j.pct)}%;background:${WORK}"></span></div>` : ""}
  </div>`;
}
