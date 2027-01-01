/**
 * THE TIMELINE, FOR AN EDITOR — the canvas's edit.xml, markers.edl and
 * edit-list.edl (design/canvas/Studio.dc.html, `XP.xml`, `XP.markerEdl`,
 * `XP.edl`, and the spec built above them). The Manual's promise: "The
 * timeline opens in Premiere and Resolve, so you can always take the film
 * somewhere else. Each shot arrives as a clip named for what it shows, with a
 * marker saying where it came from, what it needs, and what backs any claim
 * over it."
 *
 * Ported, not reinvented: the three writers are the canvas's, line for line,
 * typed. What feeds them is this build's film — the computed one the room
 * plays — so every time is the solver's (invariant 2), every shot's facts are
 * what the film knows, and a claim's marker says what backs it or that
 * nothing does (invariant 4).
 *
 *   - edit.xml — Final Cut Pro 7 XML (xmeml 4), the one timeline format
 *     Premiere and Resolve both open. Every shot a clip on V1, pointing at a
 *     file by name, offline until it is relinked; the recorded lines on A1;
 *     a marker on every clip and one per scene and per claim on the timeline.
 *   - markers.edl — the same markers in the shape Resolve imports them from.
 *   - edit-list.edl — CMX 3600, every shot in order with its length.
 *
 * NOTHING IS DOWNLOADED (invariant 9). Someone else's footage is named and
 * its source said in its marker; the file it points at is one the editor
 * makes or fetches themselves, under terms that are theirs to check.
 *
 * PURE.
 */

import { onScreenS } from "./film-pace.ts";
import type { ComputedFilm } from "./film-plan.ts";
import type { Claim } from "./film-claims.ts";

const p2 = (n: number) => String(Math.floor(n)).padStart(2, "0");

/** SMPTE timecode at `fps`, non-drop. */
export function tc(s: number, fps = 25): string {
  const f = Math.round((s - Math.floor(s)) * fps);
  s = Math.floor(s);
  return `${p2(s / 3600)}:${p2((s % 3600) / 60)}:${p2(s % 60)}:${p2(f)}`;
}

export interface EdlEvent { reel: string; src: number; dur: number; name?: string; notes?: string[] }

/** CMX 3600 — the oldest edit list there is, and still what Resolve and Premiere read without asking questions. */
export function edl(title: string, events: EdlEvent[]): string {
  let rec = 3600;
  let out = `TITLE: ${title.toUpperCase().slice(0, 60)}\nFCM: NON-DROP FRAME\n\n`;
  events.forEach((e, i) => {
    const reel = (e.reel || "AX").replace(/[^A-Z0-9_]/gi, "").toUpperCase().slice(0, 8).padEnd(8, " ");
    out += `${String(i + 1).padStart(3, "0")}  ${reel} V     C        ${tc(e.src)} ${tc(e.src + e.dur)} ${tc(rec)} ${tc(rec + e.dur)}\n`;
    if (e.name) out += `* FROM CLIP NAME: ${e.name}\n`;
    for (const n of e.notes ?? []) out += `* COMMENT: ${n}\n`;
    out += "\n";
    rec += e.dur;
  });
  return out;
}

const esc = (v: unknown) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface Marker { at: number; name: string; comment?: string; color?: string }
export interface XmlSpec {
  title: string;
  fps?: number;
  /** Where the offline files are said to live: "Aldershot/<film>". */
  root: string;
  video: Array<{ name: string; file: string; src?: number; dur: number; fileDur?: number; markers?: Marker[] }>;
  audio?: Array<{ name: string; file: string; at: number; dur: number }>;
  markers?: Marker[];
}

/** Markers on the same frame pushed apart a frame at a time, so none hides another. */
export function spread(markers: Marker[], fps: number): Marker[] {
  const used = new Set<number>();
  return markers.map((m) => {
    let f = Math.round((m.at || 0) * fps);
    while (used.has(f)) f++;
    used.add(f);
    return { ...m, at: f / fps };
  });
}

/** Final Cut Pro 7 XML (xmeml 4). */
export function xml(spec: XmlSpec): string {
  const fps = spec.fps || 25, F = (s: number) => Math.round(s * fps), rate = `<rate><timebase>${fps}</timebase><ntsc>FALSE</ntsc></rate>`;
  const total = spec.video.reduce((n, v) => n + F(v.dur), 0);
  const files: Record<string, string> = {};
  let fid = 0;
  const fileTag = (path: string, dur: number, kind: "video" | "audio", srcEnd: number) => {
    if (files[path]) return `<file id="${files[path]}"/>`;
    files[path] = `file-${++fid}`;
    return `<file id="${files[path]}"><name>${esc(path.split("/").pop())}</name><pathurl>${esc(`file://localhost/${encodeURI(`${spec.root}/${path}`)}`)}</pathurl>${rate}<duration>${Math.max(F(dur), srcEnd)}</duration><media>${
      kind === "audio" ? "<audio><channelcount>1</channelcount></audio>" : `<video><samplecharacteristics>${rate}<width>1920</width><height>1080</height></samplecharacteristics></video>`
    }</media></file>`;
  };
  const mk = (m: Marker) => `<marker><name>${esc(m.name)}</name><comment>${esc(m.comment || "")}</comment><in>${F(m.at || 0)}</in><out>-1</out></marker>`;
  let t = 0, n = 0;
  const vItems = spec.video.map((v) => {
    const a = t, d = F(v.dur), i = F(v.src || 0);
    t += d;
    n++;
    return `<clipitem id="clipitem-${n}"><name>${esc(v.name)}</name><enabled>TRUE</enabled><duration>${Math.max(F(v.fileDur || v.dur), i + d)}</duration>${rate}<start>${a}</start><end>${a + d}</end><in>${i}</in><out>${i + d}</out>${fileTag(v.file, v.fileDur || v.dur, "video", i + d)}${(v.markers || []).map((m) => mk({ ...m, at: (v.src || 0) + (m.at || 0) })).join("")}</clipitem>`;
  });
  const aItems = (spec.audio || []).map((v) => {
    const a = F(v.at), d = F(v.dur);
    n++;
    return `<clipitem id="clipitem-${n}"><name>${esc(v.name)}</name><enabled>TRUE</enabled><duration>${d}</duration>${rate}<start>${a}</start><end>${a + d}</end><in>0</in><out>${d}</out>${fileTag(v.file, v.dur, "audio", d)}<sourcetrack><mediatype>audio</mediatype><trackindex>1</trackindex></sourcetrack></clipitem>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE xmeml>\n<xmeml version="4">\n<sequence id="sequence-1"><name>${esc(spec.title)}</name><duration>${total}</duration>${rate}<timecode>${rate}<string>01:00:00:00</string><frame>${3600 * fps}</frame><displayformat>NDF</displayformat></timecode><media><video><format><samplecharacteristics>${rate}<width>1920</width><height>1080</height><pixelaspectratio>square</pixelaspectratio></samplecharacteristics></format><track>\n${vItems.join("\n")}\n</track></video><audio><track>\n${aItems.join("\n")}\n</track></audio></media>\n${spread(spec.markers || [], fps).map(mk).join("\n")}\n</sequence>\n</xmeml>\n`;
}

const RCOL: Record<string, string> = { blue: "ResolveColorBlue", green: "ResolveColorGreen", yellow: "ResolveColorYellow", red: "ResolveColorRed", purple: "ResolveColorPurple", cyan: "ResolveColorCyan", pink: "ResolveColorPink" };
const ASCII: Record<string, string> = { "—": "-", "–": "-", "’": "'", "‘": "'", "“": '"', "”": '"', "…": "...", "·": "-", "¢": "c" };

/** Resolve reads timeline markers from an edit list of its own shape: Timeline › Import › Timeline Markers from EDL. */
export function markerEdl(title: string, markers: Marker[], fps = 25): string {
  let out = `TITLE: ${String(title).slice(0, 60)}\nFCM: NON-DROP FRAME\n\n`;
  spread(markers, fps).forEach((m, i) => {
    const a = 3600 + m.at, b = a + 1 / fps;
    const clean = (v: string) => String(v || "").replace(/[|\n\r]/g, " ").replace(/[^\x20-\x7E]/g, (c) => ASCII[c] ?? "");
    out += `${String(i + 1).padStart(3, "0")}  001      V     C        ${tc(a, fps)} ${tc(b, fps)} ${tc(a, fps)} ${tc(b, fps)}  \n |C:${RCOL[m.color ?? ""] || RCOL.blue} |M:${clean(m.name + (m.comment ? ` - ${m.comment}` : "")).slice(0, 160)} |D:1\n\n`;
  });
  return out;
}

// ── this film, as a timeline ──────────────────────────────────────────────

/** The canvas's words for each kind of shot: its label, its folder, its marker colour. */
const KW: Record<string, [string, string, string]> = {
  you: ["Yours", "yours", "cyan"],
  archive: ["Yours", "yours", "cyan"],
  found: ["Found", "found", "green"],
  wanted: ["Found", "found", "green"],
  sketch: ["Drawn", "drawn", "pink"],
  card: ["Card", "drawn", "pink"],
};
/** And for where it stands. */
const STW: Record<string, string> = {
  ghost: "a placeholder, not made yet",
  wanted: "wanted, not found yet",
  found: "Scout’s find, not checked yet",
  drafted: "a draft, not approved yet",
  figures: "drawn from figures to check",
  have: "in the video",
  approved: "in the video",
};
const REEL: Record<string, string> = { you: "YOU", archive: "ARCHIVE", found: "FOUND", wanted: "WANTED", sketch: "DRAWN", card: "CARD" };

const slug = (s: string) => String(s).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const p3 = (i: number) => String(i + 1).padStart(3, "0");

export interface TimelineParts {
  claims: Claim[];
  /** Who each found shot is credited to, by "section:i". */
  credits: Map<string, string>;
  /** The take in the film for each recorded line, by "section:i": its number, length and file extension. */
  voice: Map<string, { n: number; secs: number; ext: string }>;
}

export interface Timeline { xml: string; markers: string; edl: string; shots: number; markerCount: number }

/** The canvas's three files, for this film as it stands. */
export function filmTimeline(title: string, film: ComputedFilm, p: TimelineParts): Timeline {
  const blocks = film.sections.flatMap((s) => s.blocks.map((b, i) => ({ s, b, i, key: `${s.id}:${i}` })));
  const rough = blocks.some((x) => !["have", "approved"].includes(x.b.picture.status) || (x.b.sound.mode === "vo" && x.b.sound.status !== "rec"));
  const claimsAt = new Map(p.claims.map((c) => [`${c.ref.section}:${c.ref.i}`, c]));
  const facts = (x: (typeof blocks)[number]) => {
    const kw = KW[x.b.picture.kind] ?? ["Shot", "other", "blue"];
    const placeholder = !["have", "approved", "figures"].includes(x.b.picture.status);
    const out = [`${kw[0]}, ${STW[x.b.picture.status] ?? x.b.picture.status}.`];
    if (["found", "archive", "wanted"].includes(x.b.picture.kind)) out.push(`Source: ${p.credits.get(x.key) ?? x.b.picture.what}. Linked, not downloaded.`);
    if ((x.b.sound.mode === "vo" || x.b.sound.mode === "sync" || x.b.sound.mode === "words") && x.b.sound.text) {
      out.push(`${x.b.sound.mode === "vo" ? (x.b.sound.voiced ? "A recording: " : x.b.sound.status === "rec" ? "Your voice: " : "Your line, not recorded yet: ") : x.b.sound.mode === "words" ? "Words on the picture: " : "Their words: "}“${x.b.sound.text}”`);
    }
    const c = claimsAt.get(x.key);
    if (c) out.push(c.receipt ? `A claim, backed: “${c.receipt.says}” — ${c.receipt.url || c.receipt.from}` : "A claim. Nothing backs this.");
    return { kw, placeholder, facts: out };
  };
  const tlMarks: Marker[] = [];
  const shotMarks: Marker[] = [];
  let lastSec: string | null = null;
  blocks.forEach((x, k) => {
    const f = facts(x);
    if (x.s.id !== lastSec) {
      lastSec = x.s.id;
      tlMarks.push({ at: x.b.startS, name: `Act ${x.s.act + 1} · ${x.s.title}`, comment: "", color: "blue" });
    }
    const c = claimsAt.get(x.key);
    if (c) tlMarks.push({ at: x.b.startS, name: `Claim${c.receipt ? "" : " · nothing backs this"}`, comment: `${c.line} — ${c.receipt ? `${c.receipt.says} (${c.receipt.url || c.receipt.from})` : "Nothing backs this yet"}`, color: c.receipt ? "yellow" : "red" });
    shotMarks.push({ at: x.b.startS, name: `${p3(k)} ${f.kw[0]}${f.placeholder ? " (placeholder)" : ""} · ${x.b.picture.what}`, comment: f.facts.join(" "), color: f.placeholder ? "red" : f.kw[2] });
  });
  const spec: XmlSpec = {
    title: title + (rough ? " (rough cut)" : ""),
    fps: 25,
    root: `Aldershot/${slug(title)}`,
    video: blocks.map((x, k) => {
      const f = facts(x);
      return { name: `${p3(k)} ${x.b.picture.what}`, file: `${f.kw[1]}/${p3(k)}-${slug(x.b.picture.what).slice(0, 40)}.mov`, src: 0, dur: onScreenS(x.b), markers: [{ at: 0, name: `${f.kw[0]} · ${x.b.picture.what}`, comment: f.facts.join(" ") }] };
    }),
    audio: blocks
      .filter((x) => x.b.sound.mode === "vo" && x.b.sound.status === "rec")
      .map((x) => {
        const v = p.voice.get(x.key);
        const k = blocks.indexOf(x);
        return { name: `Your voice · ${x.s.title}`, file: `voice/${p3(k)}-take-${v?.n ?? 1}.${v?.ext ?? "wav"}`, at: x.b.startS, dur: v ? Math.min(x.b.dur, v.secs) : x.b.dur };
      }),
    markers: tlMarks,
  };
  return {
    xml: xml(spec),
    markers: markerEdl(title, [...tlMarks, ...shotMarks].sort((a, b) => a.at - b.at), 25),
    edl: edl(
      title,
      blocks.map((x) => ({ reel: REEL[x.b.picture.kind] ?? "AX", src: 0, dur: onScreenS(x.b), name: x.s.title, notes: [x.b.picture.what, `${x.b.sound.mode === "vo" ? "Your voice: " : x.b.sound.mode === "words" ? "Words on the picture: " : "Sound: "}${x.b.sound.text || ""}`] })),
    ),
    shots: blocks.length,
    markerCount: tlMarks.length + blocks.length,
  };
}
