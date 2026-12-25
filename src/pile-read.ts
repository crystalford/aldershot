/**
 * WHAT'S DROPPED ON A PILE, READ AS WORDS (src/pile.ts, decision 78).
 *
 * Plain text is read as it is. A PDF, a Word file, a web page or a sheet goes
 * through Cloudflare's own converter, which charges nothing for them. A
 * picture is refused, since reading one is a model's work. A file that can't be
 * read is said by its name, with what to do, and never dropped quietly.
 */
import type { PileDoc } from "./pile.ts";

export const PILE_FILE_MAX = 8 * 1024 * 1024;
const PLAIN = /\.(?:txt|text|md|markdown|srt|vtt)$/i, TURNED = /\.(?:pdf|docx|odt|html?|csv|xlsx|ods)$/i;
export const PILE_ACCEPT = ".txt,.md,.markdown,.srt,.vtt,.pdf,.docx,.odt,.html,.htm,.csv,.xlsx,.ods";

interface Turns { toMarkdown(file: { name: string; blob: Blob }): Promise<unknown> }
/* The converter is told what each file is, as its own examples do. Asked with a blob of no type, and with options its page doesn't list, it refused every file on the first day it was live (25 Dec 2026): a PDF and a web page both. So: the type, and no options. What a PDF says about itself is taken off here (unwrapped). */
const TYPES: Record<string, string> = { pdf: "application/pdf", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", odt: "application/vnd.oasis.opendocument.text", html: "text/html", htm: "text/html", csv: "text/csv", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ods: "application/vnd.oasis.opendocument.spreadsheet" };
/** Why the converter failed, for the response's own header and the log: its words, and nothing of the person's. */
const whyOf = (e: unknown): string => String(e instanceof Error ? e.message : e).replace(/[^\x20-\x7e]+/g, " ").slice(0, 200);

/** The converter's own headings: a file's name, what a PDF says about itself, and its page numbers. None is anything anybody wrote. */
export const unwrapped = (t: string): string => t.replace(/^#\s+[^\n]*\n+(?=##\s+(?:Metadata|Contents)\b)/, "").replace(/^##\s+Metadata\s*\n[\s\S]*?(?=^##\s+Contents\s*$)/m, "").replace(/^##\s+Contents\s*$\n?/m, "").replace(/^###\s+Page\s+\d+\s*$\n?/gm, "").trim();

export async function readPileFile(ai: Turns, file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }): Promise<{ doc: PileDoc } | { problem: string; why?: string }> {
  const name = file.name.replace(/\s+/g, " ").trim().slice(0, 140) || "Untitled";
  if (file.size > PILE_FILE_MAX) return { problem: `${name} is over 8MB. Copy the words out of it and paste them.` };
  if (!PLAIN.test(name) && !TURNED.test(name)) return { problem: `${name} can’t be read here. Text, Markdown, Word (.docx), PDF, web pages and spreadsheets can.` };
  const bytes = await file.arrayBuffer();
  let text = "";
  if (PLAIN.test(name)) text = new TextDecoder().decode(bytes);
  else {
    let why = "";
    try {
      const out = (await ai.toMarkdown({ name, blob: new Blob([bytes], { type: TYPES[name.split(".").pop()!.toLowerCase()] ?? "application/octet-stream" }) })) as { format?: string; data?: string; error?: string };
      if ((out.format === "markdown" || out.format === "text") && typeof out.data === "string") text = unwrapped(out.data);
      else why = whyOf(out.error ?? "no reason given");
    } catch (e) {
      why = whyOf(e);
      console.log(`[pile] the converter failed: ${why}`);
      return { problem: `${name} couldn’t be opened just now. Try it again, or copy the words out of it and paste them.`, why };
    }
    if (why) { console.log(`[pile] a file couldn't be converted: ${why}`); if (!text) return { problem: `${name} couldn’t be read. Copy the words out of it and paste them.`, why }; }
  }
  return /[\p{L}\p{N}]/u.test(text) ? { doc: { name, text } } : { problem: `${name} has no words in it that can be read. If it’s a scan, type out or paste the part you need.` };
}
/** Something pasted, named by how it starts. */
export const pasted = (text: string): PileDoc | null => {
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  const first = text.trim().split("\n")[0].replace(/^#+\s*|https?:\/\/\S+|[*_`]/g, "").trim();
  return { name: first ? (first.length > 60 ? `${first.slice(0, 59).trim()}…` : first) : "Pasted", text: text.trim() };
};
