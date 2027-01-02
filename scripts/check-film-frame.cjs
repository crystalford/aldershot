#!/usr/bin/env node
/**
 * Is the footage in the same window in the file as on the page? (src/film-frame.ts, decision 288)
 *
 * Clips of three shapes, in one window, in a run of cuts, seen whole, and then
 * through a window as it opens: each frame of the page is held to the same
 * frame of the export, and what should be black is.
 *
 * NEEDS what check:film-render needs (see its header). Not in `check`: it
 * wants ffmpeg and an encoder running. FOOTAGE=a.mp4,b.mp4,… looks at it with
 * real clips in place of test cards, for a person to see.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { existsSync, mkdirSync, readdirSync, writeFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');
const { chromeOptions } = require('./chrome.cjs');

const BASE = process.env.BASE || 'http://localhost:8787', ENCODER = process.env.RENDER_URL || 'http://127.0.0.1:8080', ROOT = process.env.FIXTURES || path.join(os.tmpdir(), 'aldershot-render-check');
const REAL = (process.env.FOOTAGE || '').split(',').filter(Boolean);
const v = (k) => `https://www.youtube.com/watch?v=framecheck${k}`, clip = (k, more, word = 'quiet') => `[${word}: Clip ${k} | ${v(k)} | 0:02-0:06 | A | public domain | ${more}]`;
const SCRIPT = `[no credits]

# Then

[frame: window]

${clip(0, '3 seconds')}

${clip(1, '3 seconds')}

${clip(2, 'for 30 frames')}
${clip(3, 'for 30 frames', 'then')}
${clip(4, 'for 30 frames', 'then')}

# Now

${clip(5, '4 seconds')}
[frame: opens]

${clip(6, '3 seconds')}
[frame: whole]

${clip(7, '3 seconds')}
[frame: fill]`.replace('[no credits]\n\n', '');
/** The shape of each: an old film's, a modern one's, a wide one's. */
const SIZES = ['960x720', '1280x720', '960x720', '1280x720', '1280x544', '1280x720', '960x720', '960x720'];

const frame = (file, t) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', t.toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'scale=320:180', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 });
/** How far apart two frames are, over the top and the middle: the bottom has the credit and the player's own bar. */
const apart = (a, b) => { let n = 0; const to = 320 * 140 * 3; for (let i = 0; i < to; i++) n += Math.abs(a[i] - b[i]); return n / to; };
/** The brightest thing in a part of it, as parts of the screen. */
const brightest = (a, [l, t, r, b]) => { let n = 0; for (let y = Math.ceil(t * 180); y < Math.floor(b * 180); y++) for (let x = Math.ceil(l * 320); x < Math.floor(r * 320); x++) n = Math.max(n, a[(y * 320 + x) * 3], a[(y * 320 + x) * 3 + 1], a[(y * 320 + x) * 3 + 2]); return n; };
const average = (a, [l, t, r, b]) => { let n = 0, k = 0; for (let y = Math.ceil(t * 180); y < Math.floor(b * 180); y++) for (let x = Math.ceil(l * 320); x < Math.floor(r * 320); x++) { n += a[(y * 320 + x) * 3 + 1]; k++; } return n / Math.max(1, k); };

async function main() {
  for (const bin of ['ffmpeg', 'rsvg-convert']) if (spawnSync(bin, [bin === 'rsvg-convert' ? '--version' : '-version']).status !== 0) return console.log(`\n⚠ SKIPPED — ${bin} isn't installed.`);
  for (const [what, url] of [['dev server', `${BASE}/api/health`], ['encoder', `${ENCODER}/render`], ['fixture host', 'http://127.0.0.1:8099/__alive']])
    if (!(await fetch(url).then((r) => r.status < 500).catch(() => false))) return console.log(`\n⚠ SKIPPED — no ${what} at ${url}.`);
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject', d = new DatabaseSync(path.join(dir, readdirSync(dir).filter((f) => f.endsWith('.sqlite'))[0]));
  d.exec('PRAGMA busy_timeout = 10000');
  const user = d.prepare('SELECT id FROM v2_users LIMIT 1').get();
  if (!user) return console.log('\n⚠ SKIPPED — no account in the local database.');
  const made = await fetch(`${BASE}/film/new`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ title: 'The frame check', claim: '', script: SCRIPT, told: 'asis', asis: '1' }) });
  const id = /\/p\/([^/]+)\/film/.exec(made.headers.get('location') || '')?.[1];
  if (!id) { console.log(`\n✘ film frame — couldn't start a film from a script (${made.status})`); process.exitCode = 1; return; }
  const film = async () => JSON.parse(/id="film-play">([\s\S]*?)<\/script>/.exec(await (await fetch(`${BASE}/p/${id}/film`)).text())[1]);
  const secs = [...new Set((await film()).shots.filter((s) => s.section).map((s) => s.section))];
  /* Nothing over the pictures but what this is about. */
  const off = d.prepare("INSERT INTO film_wide_rules (id, project_id, rule, on_, created_at, value) VALUES (?,?,?,0,?,NULL)");
  for (const r of ['house', 'sections', 'touches', 'credits', 'dissolve', 'captions', 'match']) off.run(`frame-${r}-${id}`, id, r, Date.now());
  const put = d.prepare("INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, cut) VALUES (?,?,?,?,?,'video/mp4',8000,0,?,1000,0,'A',?,'public domain',?)");
  [[0, 0, null], [0, 1, null], [0, 2, 0], [0, 2, 1], [0, 2, 2], [1, 0, null], [1, 1, null], [1, 2, null]].forEach(([s, block, cut], k) => {
    const key = `u/${user.id}/films/${id}/clips/frame${k}.mp4`, file = path.join(ROOT, 'media', key);
    mkdirSync(path.dirname(file), { recursive: true });
    /* A test card that holds still, with something in every corner, so a picture a little too big or too far over is a different picture. */
    if (REAL[k]) execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-stream_loop', '3', '-i', REAL[k], '-t', '8', '-an', '-r', '30', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', file]);
    else execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', `smptehdbars=s=${SIZES[k]}:r=30`, '-t', '8', '-vf', `hue=h=${k * 40},drawbox=x=0:y=0:w=iw:h=ih:t=12:color=white,drawbox=x=40:y=40:w=120:h=60:t=fill:color=yellow,drawbox=x=iw-200:y=ih-140:w=120:h=60:t=fill:color=cyan`, '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', file]);
    put.run(`frame-${k}-${id}`, id, secs[s], block, key, Date.now() + k, v(k), cut);
  });
  await new Promise((ok) => setTimeout(ok, 250));
  const { shots } = await film(), bad = [];
  const browser = await chromium.launch(chromeOptions()), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), threw = [];
  page.on('pageerror', (e) => threw.push(e.message));
  /* This browser may have no H.264: what the page is given is the same pictures in a form any of them plays. */
  const web = new Map();
  await page.route(/\/media\/.*\.mp4/, async (r) => {
    const u = new URL(r.request().url());
    if (!web.has(u.pathname)) {
      const res = await fetch(BASE + u.pathname); let from = path.join(ROOT, u.pathname);
      if (res.ok) { from = path.join(ROOT, `frame-${web.size}.mp4`); writeFileSync(from, Buffer.from(await res.arrayBuffer())); }
      if (!existsSync(from)) return r.fulfill({ status: 404 });
      const to = path.join(ROOT, `frame-${web.size}.webm`);
      execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', from, '-an', '-vf', 'scale=640:-2', '-c:v', 'libvpx', '-g', '5', '-b:v', '2M', '-deadline', 'realtime', '-cpu-used', '8', to]);
      web.set(u.pathname, require('node:fs').readFileSync(to));
    }
    const all = web.get(u.pathname), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || ''), a = m ? Number(m[1]) : 0, b = m && m[2] ? Math.min(Number(m[2]), all.length - 1) : all.length - 1;
    await r.fulfill({ status: m ? 206 : 200, headers: { 'content-type': 'video/webm', 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${b}/${all.length}` } : {}) }, body: all.subarray(a, b + 1) });
  });
  await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'domcontentloaded' });
  /* Each: the shot, how far into it, and what should be black. */
  const SIDES = [[0, 0, 0.19, 0.75], [0.81, 0, 1, 0.75], [0, 0, 1, 0.08]], looks = [[0, 1, SIDES], [1, 1, SIDES], [2, 0.5, SIDES], [2, 1.5, SIDES], [2, 2.5, SIDES], [3, 0.1, SIDES], [3, 0.7, [[0, 0, 0.08, 0.75]]], [3, 2.5, []], [4, 1, [[0, 0, 0.115, 0.75], [0.885, 0, 1, 0.75]]], [5, 1, []]], seen = [];
  for (const [k, t] of looks) {
    const at = Math.round(t * 30) / 30 + 1 / 60, to = path.join(ROOT, `frame-page-${seen.length}.png`);
    await page.evaluate((x) => document.getElementById('now').player.seek(x), shots[k].startS + at);
    await page.waitForTimeout(900);
    /* What the page lays over it and the file never has. */
    await page.evaluate(() => { for (const c of ['.now-big', '.now-label']) { const e = document.querySelector(c); if (e) e.style.visibility = 'hidden'; } });
    await page.locator('.now-frame').screenshot({ path: to });
    seen.push([at, frame(to, 0)]);
  }
  await browser.close();
  if (threw.length) bad.push(`the page threw: ${threw[0]}`);
  await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
  let r;
  for (let i = 0; i < 300; i++) { await new Promise((ok) => setTimeout(ok, 1000)); r = d.prepare("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id); if (r && r.state !== 'queued' && r.state !== 'running') break; }
  if (!r || r.state !== 'ready') bad.push(`the film should export: ${r?.error}`);
  else {
    const whole = path.join(ROOT, 'frame-film.mp4');
    writeFileSync(whole, Buffer.from(await (await fetch(`${BASE}/media/${r.r2_key}`)).arrayBuffer()));
    looks.forEach(([k, t, black], i) => {
      const [at, mine] = seen[i], file = frame(whole, shots[k].startS + at), off = Math.min(...[-1, 0, 1].map((n) => apart(mine, frame(whole, shots[k].startS + at + n / 30)))), dark = (f) => Math.max(0, ...black.map((b) => brightest(f, b))), lit = black.length || k !== 3 ? average(file, [0.3, 0.2, 0.7, 0.7]) : average(file, [0.01, 0.02, 0.06, 0.6]);
      console.log(`  shot ${k + 1} at ${t}s: the page and the file are ${off.toFixed(1)} of 255 apart${black.length ? `, and the black is ${dark(mine)} and ${dark(file)}` : ''}`);
      execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', (shots[k].startS + at).toFixed(3), '-i', whole, '-frames:v', '1', path.join(ROOT, `frame-file-${i}.png`)]);
      if (!REAL.length && off > 8) bad.push(`shot ${k + 1} at ${t}s isn't the same in the file as on the page`);
      if (dark(mine) > 32 || dark(file) > 24) bad.push(`there is something in the black round shot ${k + 1}`);
      if (!REAL.length && lit < 25) bad.push(`shot ${k + 1} has nothing where its picture should be`);
    });
  }
  await fetch(`${BASE}/api/projects/${id}/delete`, { method: 'POST' }).catch(() => {});
  if (bad.length) { console.log(`\n✘ film frame — ${bad.join('; ')}`); process.exitCode = 1; }
  else console.log('\n✔ film frame — one window for every shape, open and shut, the same on the page and in the file');
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
