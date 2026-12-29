/**
 * EVERY PLACE A NAME IS SAID OR SHOWN IN A STRETCH OF A CLIP (src/film-names.ts).
 *
 * Heard: the aligner's model is asked for the name's letters at every moment
 * (container/align.py, `spot`), so nothing has to be written down first and
 * nobody is charged for it. Shown: two frames a second are read by Tesseract
 * and each word on them is held against the name. Both say how sure they are,
 * and neither covers anything: a person says yes to each.
 */
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import { cpus } from "node:os";
import { alignJob } from "./align.mjs";

/** Frames read a second, and how wide each is made first: names in a chat are small. */
export const READ_FPS = 2, READ_WIDE = 1920;

const plain = (t) => String(t).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/(?<=\p{L})[|!](?=\p{L})/gu, "l").replace(/[^\p{L}\p{N}]+/gu, "");
/** Letters a screen's small type is misread as, made one. */
const seenAs = (t) => plain(t).replace(/0/g, "o").replace(/[1i]/g, "l").replace(/5/g, "s").replace(/rn/g, "m");
/** One letter wrong, missing or too many. */
export function near(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}
/** Whether a word off a screen is one word of a name: 1 for the same, less for one like it, 0 for no. A name inside a longer word counts from four letters on, since that is how people's names are written in a chat. */
export function wordIs(word, asked) {
  const w = seenAs(word), a = seenAs(asked);
  if (!w || !a) return 0;
  if (w === a || w === `${a}s`) return 1;
  if (a.length >= 4 && w.includes(a)) return 1;
  return a.length >= 5 && near(w, a) ? 0.6 : 0;
}
/** The names found among the words of one frame. A name of several words is found on one line, or run together. */
export function namesOn(words, names) {
  const out = [];
  names.forEach((name, n) => {
    const parts = name.split(/\s+/).filter((p) => plain(p));
    if (!parts.length) return;
    for (let i = 0; i < words.length; i++) {
      const as = [];
      for (let k = 0; k < parts.length; k++) {
        const w = words[i + k], sure = w && (!k || w.line === words[i].line) ? wordIs(w.t, parts[k]) : 0;
        if (!sure) break;
        as.push(sure);
      }
      const whole = as.length === parts.length, joined = !whole && parts.length > 1 ? wordIs(words[i].t, parts.join("")) : 0;
      if (!whole && !joined) continue;
      const on = whole ? words.slice(i, i + parts.length) : [words[i]];
      out.push({ n, box: [Math.min(...on.map((w) => w.box[0])), Math.min(...on.map((w) => w.box[1])), Math.max(...on.map((w) => w.box[2])), Math.max(...on.map((w) => w.box[3]))], text: on.map((w) => w.t).join(" ").slice(0, 60), sure: whole ? Math.min(...as) : joined });
      if (whole) i += parts.length - 1;
    }
  });
  return out;
}
/** Tesseract's table of words, with each one's place as parts of the frame. */
export function wordsOf(tsv, wide, tall) {
  return tsv.split("\n").slice(1).flatMap((l) => {
    const c = l.split("\t"), t = (c[11] ?? "").trim();
    if (c[0] !== "5" || !t || Number(c[10]) < 20) return [];
    const [x, y, w, h] = c.slice(6, 10).map(Number);
    return [{ t, line: c.slice(1, 5).join("."), box: [x / wide, y / tall, (x + w) / wide, (y + h) / tall] }];
  });
}

const run = (bin, args, env) => new Promise((resolve, reject) => {
  const p = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } });
  let out = "", err = "";
  p.stdout.on("data", (d) => { out += d; });
  p.stderr.on("data", (d) => { err = (err + d).slice(-2000); });
  p.on("error", reject);
  p.on("exit", (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim().slice(-300) || `${bin} stopped (${code})`))));
});

async function shown(url, from, till, names, dir) {
  await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-ss", from.toFixed(3), "-t", (till - from).toFixed(3), "-i", url, "-map", "0:v:0", "-vf", `fps=${READ_FPS}:start_time=0,scale=${READ_WIDE}:-2:flags=lanczos,format=gray`, "-y", `${dir}/f%05d.pgm`]);
  const frames = (await readdir(dir)).filter((f) => f.endsWith(".pgm")).sort(), hits = Array(frames.length).fill(null);
  if (!frames.length) return { frames: 0, tall: 0.5625, seen: [] };
  /* How tall it came out: the second line of the file's head. */
  const head = (await readFile(`${dir}/${frames[0]}`)).subarray(0, 40).toString("latin1").split("\n")[1].split(" ").map(Number);
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, cpus().length) }, async () => {
    while (next < frames.length) {
      const k = next++;
      /* 11: whatever words there are, wherever they are. One thread each: they get in each other's way. */
      hits[k] = namesOn(wordsOf(await run(process.env.TESSERACT || "tesseract", [`${dir}/${frames[k]}`, "-", "--psm", "11", "-l", "eng", "tsv"], { OMP_THREAD_LIMIT: "1" }), head[0], head[1]), names);
    }
  }));
  return { frames: frames.length, tall: head[1] / head[0], seen: hits.flatMap((hs, k) => hs.map((h) => ({ at: from + k / READ_FPS, ...h }))) };
}

async function said(url, from, till, names, most, dir) {
  const wav = `${dir}/said.wav`;
  try {
    await run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-nostdin", "-ss", from.toFixed(3), "-t", (till - from).toFixed(3), "-i", url, "-map", "0:a:0", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", "-y", wav]);
  } catch (e) {
    /* No sound in it is nothing to hear, and not a failure. */
    if (/matches no streams/.test(String(e?.message))) return [];
    throw e;
  }
  const got = await alignJob({ wav, spot: names, most });
  if (!got.ok) throw new Error(got.error || "the sound couldn't be listened to");
  return got.found.map(([n, a, b, cost]) => ({ n, from: from + a, till: from + b, cost }));
}

/** `spans` are stretches of one file. `listen` where its sound is heard in the film; every one is looked at. */
export async function namesHandler(body, res, json, jsonError) {
  const names = Array.isArray(body.names) ? body.names.map(String).filter((n) => plain(n)) : [], spans = Array.isArray(body.spans) ? body.spans : [];
  if (!body.url || !names.length || names.length !== body.names.length || !spans.length) return jsonError(res, 400, { ok: false, error: "it needs a clip, the names and the stretches" });
  const out = [];
  for (const s of spans) {
    const from = Math.max(0, Number(s.from) || 0), till = Number(s.till);
    if (!(till > from)) return jsonError(res, 400, { ok: false, error: "a stretch has no length" });
    const dir = `/tmp/names-${randomUUID()}`;
    await mkdir(dir, { recursive: true });
    try {
      const seen = await shown(body.url, from, till, names, dir);
      out.push({ ...seen, fps: READ_FPS, said: s.listen ? await said(body.url, from, till, names, Number(body.most) || 1, dir) : [] });
    } catch (e) {
      return jsonError(res, 422, { ok: false, error: `the clip couldn't be gone through: ${String(e?.message ?? e).slice(0, 200)}` });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  json(res, 200, { ok: true, spans: out });
}
