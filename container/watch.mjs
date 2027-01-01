/**
 * A STRETCH OF A VIDEO AS ONE PICTURE (src/film-eyes.ts, decision 242): its
 * frames in rows, and under each row the sound, the voice apart from the rest,
 * how much is moving, the words, and the cuts through all of it.
 */
import { spawn } from "node:child_process";

/** Ten frames a row, each this big; what is under them; and the gap to the next row. */
export const SHEET = { cols: 10, w: 156, h: 88, sound: 58, moves: 12, words: 34, gap: 12 };
const clockOf = (s) => `${Math.floor(s / 60)}:${(s % 60 < 9.95 ? "0" : "") + (s % 60).toFixed(1)}`;

/** What was asked for, or null. */
export function watchAsk(b) {
  const from = Number(b?.from), long = Number(b?.long), every = Number(b?.every), list = (x) => (Array.isArray(x) ? x.map(Number).filter(Number.isFinite).slice(0, 4000) : []);
  if (typeof b?.url !== "string" || !(from >= 0) || !(long >= 0.5 && long <= 30) || !(every >= 0.1 && every <= 1)) return null;
  return { url: b.url, from, long, every, hz: Number(b.hz) > 0 ? Number(b.hz) : 0, said: list(b.said), all: list(b.all),
    cuts: (Array.isArray(b.cuts) ? b.cuts : []).map((c) => ({ at: Number(c?.at), n: Number(c?.n) || 0 })).filter((c) => c.at >= 0 && c.at <= long).slice(0, 200),
    cues: (Array.isArray(b.cues) ? b.cues : []).map((c) => ({ a: Number(c?.a), b: Number(c?.b), text: String(c?.text ?? "").slice(0, 200) })).filter((c) => c.b > c.a).slice(0, 200) };
}

const run = (args) => new Promise((ok, no) => {
  const p = spawn("ffmpeg", ["-nostdin", "-hide_banner", "-loglevel", "error", ...args], { stdio: ["ignore", "pipe", "pipe"] }), bits = [];
  let log = "";
  p.stdout.on("data", (d) => bits.push(d)); p.stderr.on("data", (d) => { log = (log + d).slice(-1500); });
  p.on("error", no); p.on("close", (code) => (code === 0 ? ok(Buffer.concat(bits)) : no(new Error(log.trim().split("\n").pop() || "it couldn't be read"))));
});

/** How different each frame is from the one before, ten a second, 0 to 100. */
export function movesOf(gray, size) {
  const out = [];
  for (let k = size; k + size <= gray.length; k += size) { let n = 0; for (let i = 0; i < size; i++) n += Math.abs(gray[k + i] - gray[k - size + i]); out.push(Math.round((n / size / 255) * 1000) / 10); }
  return out;
}

export async function watchPicture(ask, canvas) {
  const S = SHEET, n = Math.max(1, Math.ceil(ask.long / ask.every - 0.01)), rows = Math.ceil(n / S.cols), W = S.w * S.cols, rowH = S.h + S.sound + S.moves + S.words + S.gap, rowS = S.cols * ask.every;
  const at = ["-ss", ask.from.toFixed(3), "-t", (ask.long + 0.2).toFixed(3), "-i", ask.url, "-an"];
  const [sheet, gray] = await Promise.all([
    run([...at, "-vf", `fps=${(1 / ask.every).toFixed(4)}:round=near,scale=${S.w}:${S.h}:force_original_aspect_ratio=decrease,pad=${S.w}:${S.h}:(ow-iw)/2:(oh-ih)/2:color=0x101014`, "-frames:v", String(n), "-pix_fmt", "rgba", "-f", "rawvideo", "-"]),
    run([...at, "-vf", "fps=10,scale=48:27,format=gray", "-f", "rawvideo", "-"]),
  ]);
  const moves = movesOf(gray, 48 * 27), c = canvas.createCanvas(W, rowH * rows), g = c.getContext("2d"), one = S.w * S.h * 4;
  g.fillStyle = "#101014"; g.fillRect(0, 0, W, rowH * rows);
  const tile = canvas.createCanvas(S.w, S.h), t = tile.getContext("2d");
  for (let k = 0; k < n && (k + 1) * one <= sheet.length; k++) {
    const d = t.createImageData(S.w, S.h); d.data.set(sheet.subarray(k * one, (k + 1) * one)); t.putImageData(d, 0, 0);
    g.drawImage(tile, (k % S.cols) * S.w, Math.floor(k / S.cols) * rowH);
  }
  const font = (px, w = 400) => { g.font = `${w} ${px}px "Instrument Sans", sans-serif`; }, high = (db) => Math.max(0, Math.min(1, (db + 54) / 48));
  for (let r = 0; r < rows; r++) {
    const top = r * rowH, t0 = r * rowS, t1 = Math.min(ask.long, t0 + rowS), x = (s) => ((s - t0) / rowS) * W, sy = top + S.h, my = sy + S.sound, wy = my + S.moves;
    g.fillStyle = "#1A1A20"; g.fillRect(0, sy, x(t1), S.sound + S.moves);
    /* The sound: everything in grey, and the voice over it in blue. */
    if (ask.hz) for (const [l, colour] of [[ask.all, "#5A5A66"], [ask.said, "#8FB4FF"]]) {
      g.fillStyle = colour;
      for (let k = Math.floor(t0 * ask.hz); k < Math.min(l.length, Math.ceil(t1 * ask.hz)); k++) { const h = Math.round(high(l[k]) * (S.sound - 6)); if (h > 0) g.fillRect(x(k / ask.hz), sy + S.sound - h, Math.max(1, W / rowS / ask.hz - 0.5), h); }
    }
    /* What moves, in green, along the bottom of it. */
    g.fillStyle = "#5EC98F";
    for (let k = Math.floor(t0 * 10); k < Math.min(moves.length, Math.ceil(t1 * 10)); k++) { const h = Math.min(S.moves, Math.round(Math.sqrt(moves[k] / 20) * S.moves)); if (h > 0) g.fillRect(x(k / 10), my + S.moves - h, W / rowS / 10 - 1, h); }
    /* The words, where they are said, on two lines in turn. */
    font(13); g.fillStyle = "#ECECF1";
    ask.cues.filter((q) => q.b > t0 && q.a < t1).forEach((q, k) => {
      const a = Math.max(x(q.a), 0), room = Math.max(40, x(Math.min(q.b, t1)) - a + S.w * 0.6);
      let text = q.a < t0 ? `…${q.text}` : q.text;
      while (text.length > 4 && g.measureText(text).width > Math.min(room, W - a)) text = `${text.slice(0, -2).trimEnd()}…`;
      g.fillText(text, a + 2, wy + 14 + (k % 2) * 15);
    });
    font(11, 600);
    for (let k = 0; k < S.cols; k++) { const s = t0 + k * ask.every; if (s >= ask.long) break; const label = clockOf(ask.from + s); g.fillStyle = "rgba(0,0,0,0.62)"; g.fillRect(k * S.w, top, g.measureText(label).width + 8, 15); g.fillStyle = "#fff"; g.fillText(label, k * S.w + 4, top + 11); }
    for (const q of ask.cuts.filter((q) => q.at >= t0 - 0.001 && q.at < t1)) {
      const at = Math.round(x(q.at)); g.fillStyle = q.n ? "#FF5A4F" : "rgba(255,90,79,0.55)"; g.fillRect(at, top, 2, S.h + S.sound + S.moves);
      if (q.n) { const label = `Shot ${q.n}`; g.fillRect(at, sy, g.measureText(label).width + 8, 15); g.fillStyle = "#fff"; g.fillText(label, at + 4, sy + 11); }
    }
  }
  return { jpg: await c.encode("jpeg", 82), moves };
}
