/**
 * THE OWNER'S OWN MATERIALS — /house (decision 82).
 *
 * WHY. The owner, 25 Dec 2026: "We should probably also start like a page
 * for just our own like back end or marketing materials page. Maybe like the
 * large logo and conceptually, some things. I think we've made like the site
 * about the site or the manual and stuff like that. Like I should be able to
 * access that online so that I can see that stuff." The canvas, the print
 * sheet, the decisions and the glossary were all in the repository and none
 * of it could be opened from a phone.
 *
 * WHAT IS HERE is what the page is made from and nothing that draws it
 * (src/ui/pages/materials.ts): which documents can be read, where each file
 * is kept, and a small reader for the Markdown those documents are written
 * in. The files themselves are copied before every dev and deploy
 * (scripts/house-assets.cjs) and served by the Worker to the owner alone.
 *
 * PURE.
 */

/** The documents that can be read at /house/read/<id>: the file under public/house/docs, and what the page calls it. */
export const HOUSE_DOCS = {
  words: { file: "words.md", name: "The words we use", line: "Moment, block, beat, rule, ghost, receipt: what each one means, and the words we turned down." },
  decisions: { file: "decisions.md", name: "What we decided, and why", line: "Every decision that shaped Aldershot, each a sentence you can quote back." },
  "design-language": { file: "design-language.md", name: "The design language", line: "Colour, type, spacing, how copy is written, the wordmark." },
} as const;
export type HouseDoc = keyof typeof HOUSE_DOCS;
export const isHouseDoc = (v: string): v is HouseDoc => Object.prototype.hasOwnProperty.call(HOUSE_DOCS, v);

export interface CanvasScreen { file: string; name: string; what: string }

/** The canvas's list as the copy step wrote it; anything that isn't a screen with a file of the canvas's kind is dropped. */
export function screensFrom(json: unknown): CanvasScreen[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r) => {
    const o = r as Partial<CanvasScreen> | null;
    return o && typeof o.file === "string" && /^[\w .-]+\.dc\.html$/.test(o.file) && typeof o.name === "string" ? [{ file: o.file, name: o.name, what: typeof o.what === "string" ? o.what : "" }] : [];
  });
}

/** What goes at the top of a channel, in a post and on an app (decision 284): pictures from public domain films, and the logo in its colours. The same files together are the zip. */
export const KIT: ReadonlyArray<{ head: string; files: ReadonlyArray<[file: string, name: string]> }> = [
  { head: "Channels", files: [["youtube-banner.jpg", "YouTube banner, 2560 by 1440"], ["youtube-picture.png", "YouTube picture, 800"], ["x-header.jpg", "X header, 1500 by 500"], ["facebook-cover.jpg", "Facebook cover, 1640 by 624"], ["link-preview.jpg", "Shown with a shared link, 1200 by 630"]] },
  { head: "Posts", files: [["ad-idea-square.jpg", "From an idea, square"], ["ad-cut-square.jpg", "Say how you want it cut, square"], ["ad-footage-square.jpg", "Real footage, square"], ["ad-idea-vertical.jpg", "From an idea, vertical"], ["ad-cut-vertical.jpg", "Say how you want it cut, vertical"], ["ad-footage-vertical.jpg", "Real footage, vertical"], ["ad-wide.jpg", "From an idea, wide"]] },
  { head: "The name under the bars", files: ["white", "blue", "green", "red", "lemon"].flatMap((h): Array<[string, string]> => [[`name-under-dark-${h}.png`, `${h === "lemon" ? "Yellow" : h[0]!.toUpperCase() + h.slice(1)} on dark`], [`name-under-${h}.png`, `Dark on ${h === "lemon" ? "yellow" : h}`]]) },
  { head: "App icons", files: ["white", "blue", "green", "red", "lemon"].flatMap((h): Array<[string, string]> => [[`icon-dark-${h}.png`, `${h === "lemon" ? "Yellow" : h[0]!.toUpperCase() + h.slice(1)} on dark`], [`icon-${h}.png`, `Dark on ${h === "lemon" ? "yellow" : h}`]]) },
];
export const KIT_ZIP = "aldershot-marketing-kit.zip";

/** Where a file of the house is kept among the app's files, or null when the path is not one of the house's. The canvas's frames are the app's own (public/assets). */
export function houseFile(path: string): string | null {
  let p: string;
  try { p = decodeURIComponent(path); } catch { return null; }
  if (p.includes("..") || p.includes("\\") || p.includes("//")) return null;
  const m = /^\/house\/(canvas|sheet|logo|kit|assets)\/([\w .-]+)$/.exec(p);
  if (!m) return null;
  return m[1] === "assets" ? `/assets/${m[2]}` : `/house/${m[1]}/${m[2]}`;
}

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A line's own marks: code, bold, italic, and a link to an https page. Escaped first, so nothing in a document is ever markup. */
function inline(text: string): string {
  const codes: string[] = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c: string) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s
    .replace(/\[([^\]]+)\]\((https:\/\/(?:[^\s)&]|&amp;)+)\)/g, (_, t: string, u: string) => `<a href="${u}" rel="noopener">${t}</a>`)
    .replace(/\*\*([^*]+(?:\*(?!\*)[^*]+)*)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?![*\w])/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => `<code>${codes[Number(i)]}</code>`);
}

/**
 * MARKDOWN, AS THESE DOCUMENTS USE IT: headings, paragraphs, numbered and
 * bulleted lists (a numbered item keeps its own number: decision 41 is
 * decision 41), quotes, rules, fenced code, and a line's own marks. A table
 * is left as its lines. Everything is escaped before anything is marked.
 */
export function mdHtml(md: string): string {
  const out: string[] = [];
  const lines = md.replace(/\r\n?/g, "\n").split("\n");
  let para: string[] = [], list: { kind: "ol" | "ul"; items: Array<{ n?: number; text: string }> } | null = null;
  const flush = () => {
    if (para.length) { out.push(`<p>${inline(para.join(" "))}</p>`); para = []; }
    if (list) { out.push(`<${list.kind}>${list.items.map((i) => `<li${i.n !== undefined ? ` value="${i.n}"` : ""}>${inline(i.text)}</li>`).join("")}</${list.kind}>`); list = null; }
  };
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k]!;
    if (/^```/.test(line)) {
      flush();
      const body: string[] = [];
      for (k++; k < lines.length && !/^```/.test(lines[k]!); k++) body.push(lines[k]!);
      out.push(`<pre><code>${esc(body.join("\n"))}</code></pre>`);
      continue;
    }
    const h = /^(#{1,4})\s+(.+?)\s*#*$/.exec(line);
    if (h) { flush(); out.push(`<h${h[1]!.length}>${inline(h[2]!)}</h${h[1]!.length}>`); continue; }
    if (/^\s*(?:-{3,}|\*{3,})\s*$/.test(line)) { flush(); out.push("<hr>"); continue; }
    const num = /^\s*(\d+)\.\s+(.+)$/.exec(line), dot = /^\s*[-*]\s+(.+)$/.exec(line);
    if (num || dot) {
      const kind = num ? "ol" : "ul";
      if (para.length || (list && list.kind !== kind)) flush();
      list ??= { kind, items: [] };
      list.items.push(num ? { n: Number(num[1]), text: num[2]! } : { text: dot![1]! });
      continue;
    }
    const quote = /^>\s?(.*)$/.exec(line);
    if (quote) { flush(); out.push(`<blockquote>${inline(quote[1]!)}</blockquote>`); continue; }
    /* A blank line ends a paragraph. A list goes on past one: the decisions are a numbered list with a line between each. */
    if (!line.trim()) { if (para.length) flush(); continue; }
    /* A line set under a list item belongs to it. */
    if (list && /^\s{2,}\S/.test(line)) { list.items[list.items.length - 1]!.text += ` ${line.trim()}`; continue; }
    if (list) flush();
    para.push(line.trim());
  }
  flush();
  return out.join("\n");
}
