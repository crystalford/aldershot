/**
 * DRAWINGS WRITTEN FROM SCRATCH (decision 274). Somebody's Claude writes the
 * code; this runs it in a browser that can reach nothing, a frame at a time,
 * and what comes back is a silent video, or a few frames to look at.
 *
 * ITS OWN MACHINE. Nothing else runs here and there is nothing here to take:
 * no key, no address, no other person's work (src/render.ts, DrawContainer).
 */
import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { cpus, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { browser, wrong } from "./browser.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), THREE_DIR = process.env.THREE_DIR || join(HERE, "three"), AS = Number(process.env.DRAW_UID) || 0;
const FPS = 30, W = 1920, H = 1080, LONGEST_S = 60, SETUP_MS = 45_000, FRAME_MS = 15_000, HOST = "http://drawing.invalid";
const POLICY = `default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' ${HOST}; connect-src ${HOST} blob: data:; img-src ${HOST} data: blob:; media-src ${HOST} data: blob:; font-src ${HOST} data:; style-src 'unsafe-inline'; worker-src blob:`;
const TYPES = { js: "text/javascript", jpg: "image/jpeg", png: "image/png", woff2: "font/woff2", html: "text/html; charset=utf-8" };

const run = (bin, args) => new Promise((yes, no) => { const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] }); let out = "", err = ""; p.stdout.on("data", (d) => { out += d; }); p.stderr.on("data", (d) => { err = (err + d).slice(-1500); }); p.on("error", no); p.on("close", (c) => (c ? no(new Error(`${bin}: ${err.trim().split("\n").at(-1)}`)) : yes(out))); });

/** Each clip's stretch, as frames a page can take one at a time. */
async function clipsIn(list, dir, framed) {
  return Promise.all(list.map(async (c, k) => {
    const to = join(dir, `clip${k}`), secs = Math.max(0.1, Math.min(LONGEST_S, c.secs)), fit0 = `scale=w='min(${W},iw)':h='min(${H},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`;
    await mkdir(to);
    /* As it fills the frame in the video, so the moment it is taken over can't be seen. */
    let fit = fit0;
    if (c.full) {
      const [fw, fh] = (await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", c.url])).trim().split(",").map(Number), b = c.full.box;
      const v = b && (c.full.exact ? b : framed(b, fw / fh, W / H, c.full.u || 0, c.full.push || 0)), e = (n) => 2 * Math.round(n / 2);
      fit = `${v ? `crop=${Math.max(2, e((v[2] - v[0]) * fw))}:${Math.max(2, e((v[3] - v[1]) * fh))}:${Math.round(v[0] * fw)}:${Math.round(v[1] * fh)},` : ""}scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1`;
    }
    await run("ffmpeg", ["-v", "error", "-ss", String(Math.max(0, c.from || 0)), "-t", String(secs), "-i", c.url, "-vf", c.still ? fit : `fps=${FPS},${fit}`, ...(c.still ? ["-frames:v", "1"] : []), "-q:v", "3", join(to, "%d.jpg")]);
    const [w, h] = (await run("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", join(to, "1.jpg")])).trim().split(",").map(Number);
    let frames = 0;
    while (await stat(join(to, `${frames + 1}.jpg`)).catch(() => null)) frames++;
    return { w, h, frames, secs, lead: Number(c.lead) || 0, at: `/clip${k}` };
  }));
}

export async function draw(ask, on = () => {}) {
  const dir = await mkdtemp(join(tmpdir(), "piece-")), says = [], note = (t) => { if (says.length < 12 && !says.includes(t)) says.push(t); };
  const open_ = [];
  try {
    const dur = Math.max(0.1, Math.min(LONGEST_S, Number(ask.film.dur) || 1)), clips = await clipsIn((ask.clips ?? []).filter((c) => !c.still || c.full), dir, ask.reelView ? new Function(`return (${ask.reelView})`)() : null), fonts = [], pictures = [];
    for (const [k, x] of (ask.fonts ?? []).entries()) { await writeFile(join(dir, `font${k}.woff2`), Buffer.from(x.data, "base64")); fonts.push({ ...x, data: undefined, at: `/font${k}.woff2` }); }
    for (const [k, x] of (ask.clips ?? []).filter((c) => c.still && !c.full).entries()) { const r = await fetch(x.url); if (!r.ok) throw new Error("a picture couldn't be read"); await writeFile(join(dir, `picture${k}.jpg`), Buffer.from(await r.arrayBuffer())); pictures.push(`/picture${k}.jpg`); }
    const film = { ...ask.film, w: W, h: H, dur, words: ask.film.words ?? [], ...(ask.places ? { places: ask.places } : {}), ...(ask.world ? { world: ask.world } : {}) }, files = { clips, fonts, pictures, three: /\bTHREE\b/.test(`${ask.code}${ask.look ?? ""}`), look: Boolean(ask.look) };
    const html = `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:${ask.through ? "transparent" : "#000"}}#stage{position:absolute;inset:0;overflow:hidden}</style><div id="stage"></div><script>window.__asked=${JSON.stringify({ film, files }).replace(/</g, "\\u003c")}</script><script src="/page.js"></script>`;
    const held = { "/": [html, "html"], "/piece.js": [ask.code, "js"], "/look.js": [ask.look ?? "", "js"] };
    const answer = async (u) => {
      if (u.origin !== HOST) { note(`It asked for ${u.protocol === "data:" ? "something" : u.host}, and a drawing can't reach anything. Use f.clips, f.pictures and the fonts it was given.`); return null; }
      const h = held[u.pathname];
      if (h) return { body: Buffer.from(h[0]), type: TYPES[h[1]], ...(h[1] === "html" ? { policy: POLICY } : {}) };
      const at = u.pathname === "/page.js" ? join(HERE, "page.js") : /^\/three(\.core)?\.js$/.test(u.pathname) ? join(THREE_DIR, u.pathname === "/three.js" ? "three.module.js" : "three.core.js") : /^\/(clip\d+\/\d+\.jpg|font\d+\.woff2|picture\d+\.jpg)$/.test(u.pathname) ? join(dir, u.pathname) : u.pathname === "/three.module.js" || u.pathname === "/three.core.min.js" ? join(THREE_DIR, u.pathname) : null;
      return at ? { body: await readFile(at), type: TYPES[at.split(".").pop()] } : null;
    };
    const heard = (m, q) => { if (m === "Runtime.exceptionThrown") note(wrong(q.exceptionDetails)); if (m === "Runtime.consoleAPICalled" && ["error", "warning", "log"].includes(q.type)) note(`${q.type === "log" ? "It said" : "The browser said"}: ${q.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300)}`); };
    /* One browser to each pair of hands: inside one, every page waits for the same painter. */
    const card = files.three || /webgl/i.test(`${ask.code}${ask.look ?? ""}`);
    const open = async () => {
      const b = await browser(AS, card);
      open_.push(b);
      const p = await b.page(W, H, answer, heard);
      if (ask.through) await p.to("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
      await p.to("Page.navigate", { url: `${HOST}/` });
      for (let n = 0; !(await p.run("Boolean(window.__ready)", 5000).catch(() => false)); n++) { if (n > 100) throw new Error("the page didn't open"); await new Promise((r) => setTimeout(r, 50)); }
      await p.run("window.__ready", SETUP_MS).catch((e) => { throw e.message === "SLOW" ? Object.assign(new Error(`setup took longer than ${SETUP_MS / 1000} seconds`), { theirs: true }) : e; });
      return { ...p, async shot(t) {
        await p.run(`window.__frame(${t})`, FRAME_MS).catch((e) => { throw Object.assign(new Error(e.message === "SLOW" ? `One frame took longer than ${FRAME_MS / 1000} seconds, at ${t.toFixed(2)}` : `${e.message}, at ${t.toFixed(2)} seconds`), { theirs: true }); });
        return Buffer.from((await p.to("Page.captureScreenshot", { format: ask.through ? "png" : "jpeg", ...(ask.through ? {} : { quality: 95 }), optimizeForSpeed: true })).data, "base64");
      } };
    };
    if (ask.at) {
      const p = await open(), times = ask.at.slice(0, 12).map((t) => Math.max(0, Math.min(dur - 1 / FPS, t))), began = Date.now();
      for (const [k, t] of times.entries()) await writeFile(join(dir, `s${String(k).padStart(2, "0")}.${ask.through ? "png" : "jpg"}`), await p.shot(t));
      const each = (Date.now() - began) / times.length, cols = times.length > 4 ? 3 : 2, rows = Math.ceil(times.length / cols), out = join(dir, "sheet.jpg");
      /* A drawing that can be seen through is shown over grey, so what isn't there is plain. */
      await run("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-pattern_type", "glob", "-i", join(dir, `s*.${ask.through ? "png" : "jpg"}`), ...(ask.through ? ["-f", "lavfi", "-i", `color=0x5a5a60:s=${W}x${H}:r=1`, "-filter_complex", `[1:v][0:v]overlay=shortest=1,scale=640:-2,tile=${cols}x${rows}:padding=6:margin=6`] : ["-vf", `scale=640:-2,tile=${cols}x${rows}:padding=6:margin=6`]), "-frames:v", "1", "-q:v", "3", "-update", "1", out]);
      return { sheet: (await readFile(out)).toString("base64"), at: times, says, frameMs: Math.round(each) };
    }
    const all = Math.max(1, Math.round(dur * FPS)), hands = Math.max(1, Math.min(4, cpus().length, Math.ceil(all / 30))), size = Math.ceil(all / hands), parts = [];
    let done = 0;
    await Promise.all(Array.from({ length: hands }, async (_, k) => {
      const from = k * size, to = Math.min(all, from + size);
      if (to <= from) return;
      const p = await open(), out = join(dir, `part${k}.mp4`);
      parts[k] = out;
      const e = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", ask.through ? "png" : "mjpeg", "-i", "-",
        /* Seen through: the picture above, and how much of it is there below. The page and the encoder put the two together. */
        ...(ask.through ? ["-filter_complex", "[0:v]format=rgba,split[a][b];[a]premultiply=inplace=1,format=yuv420p[c];[b]alphaextract,format=yuv420p[d];[c][d]vstack"] : ["-pix_fmt", "yuv420p"]),
        "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-g", "30", "-r", String(FPS), out], { stdio: ["pipe", "ignore", "pipe"] });
      let err = ""; e.stderr.on("data", (d) => { err = (err + d).slice(-800); }); e.stdin.on("error", () => {});
      const ended = new Promise((yes, no) => { e.on("error", no); e.on("close", (c) => (c ? no(new Error(`ffmpeg: ${err}`)) : yes())); });
      ended.catch(() => {});
      for (let n = from; n < to; n++) { const s = await p.shot(n / FPS); if (!e.stdin.write(s)) await Promise.race([new Promise((r) => e.stdin.once("drain", r)), ended]); on(++done / all); }
      e.stdin.end(); await ended;
    }));
    const list = join(dir, "list.txt"), out = join(dir, "out.mp4");
    await writeFile(list, parts.filter(Boolean).map((x) => `file '${x}'`).join("\n"));
    await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", out]);
    return { out, says, frames: all, clean: () => rm(dir, { recursive: true, force: true }) };
  } catch (e) {
    return { problem: e.theirs ? e.message : `It couldn't be drawn: ${e.message}`, theirs: Boolean(e.theirs), says: says.filter((s) => !e.message.startsWith(s)) };
  } finally {
    for (const b of open_) b.stop();
    if (ask.at) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

const JOBS = new Map(), json = (res, code, body) => { const s = JSON.stringify(body); res.writeHead(code, { "content-type": "application/json", "content-length": Buffer.byteLength(s) }); res.end(s); };
async function read(req) { const all = []; let n = 0; for await (const d of req) { n += d.length; if (n > 40e6) throw new Error("too large"); all.push(d); } return JSON.parse(Buffer.concat(all).toString() || "{}"); }
export const server = createServer(async (req, res) => {
  const u = new URL(req.url, "http://x"), id = u.searchParams.get("id") ?? "";
  try {
    if (u.pathname === "/health") return json(res, 200, { ok: true });
    if (req.method === "POST" && u.pathname === "/look") return json(res, 200, await draw(await read(req)));
    if (req.method === "POST" && u.pathname === "/draw") {
      const ask = await read(req), job = { done: 0, at: Date.now() };
      if (!JOBS.has(ask.id)) { JOBS.set(ask.id, job); draw(ask, (d) => { job.done = d; }).then((r) => { job.r = r; }); }
      return json(res, 202, { ok: true });
    }
    const job = JOBS.get(id);
    if (!job) return json(res, 404, { error: "no such drawing" });
    if (u.pathname === "/draw") return json(res, 200, job.r ? { state: job.r.out ? "ready" : "failed", problem: job.r.problem, theirs: job.r.theirs, says: job.r.says, frames: job.r.frames } : { state: "running", done: job.done });
    if (u.pathname === "/file" && job.r?.out) {
      const { size } = await stat(job.r.out);
      res.writeHead(200, { "content-type": "video/mp4", "content-length": size });
      createReadStream(job.r.out).pipe(res).on("finish", () => { JOBS.delete(id); void job.r.clean(); });
      return;
    }
    json(res, 404, { error: "not here" });
  } catch (e) { if (!res.headersSent) json(res, 400, { error: e.message }); else res.destroy(); }
});
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(Number(process.env.PORT) || 8080);
  /* The first program on a machine isn't stopped by an ask it doesn't answer, and it would be paid for until it was: it goes as soon as nothing is being drawn. */
  process.on("SIGTERM", () => { server.close(); const go = () => { if (![...JOBS.values()].some((j) => !j.r)) process.exit(0); }; go(); setInterval(go, 500); });
}
