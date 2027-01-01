#!/usr/bin/env node
/**
 * Is a shot's finished copy the shot as it is exported, and does the page play it? (src/film-looks.ts, decision 187)
 *
 *   - a made-up film with three clips side by side, a clip slowed down, cuts
 *     every second, and a plain clip;
 *   - opened in a browser, the page says which of those is a rough look and
 *     why, makes a copy of one when it is pressed for and of nothing before
 *     that, and then plays the copy;
 *   - every copy, frame for frame, is the same as that stretch of the exported
 *     film;
 *   - the plain clip has none, and nothing is said about it.
 *
 * NEEDS what check:film-render needs (see its header). Not in `check`: it
 * wants ffmpeg and an encoder running.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { existsSync, mkdirSync, readdirSync, writeFileSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');
const { chromeOptions } = require('./chrome.cjs');

const BASE = process.env.BASE || 'http://localhost:8787', ENCODER = process.env.RENDER_URL || 'http://127.0.0.1:8080', ROOT = process.env.FIXTURES || path.join(os.tmpdir(), 'aldershot-render-check');
const v = (k) => `https://www.youtube.com/watch?v=lookcheck0${k}`, clip = (k, more = '') => `[${more ? 'clip' : 'clip'}: Clip ${k} | ${v(k)} | 0:02-0:06 | A | public domain${more}]`, then = (k) => clip(k).replace('[clip', '[then');
const SCRIPT = `# Looks

They were all saying it on the same day, in three different rooms, and nobody noticed.
${clip(0)}
${then(1)}
${then(2)}
[side by side]

Nobody stopped him that time either.
${clip(3, ' | slow 60')}

One, two, three, four.
${clip(4)}
${then(5)}
${then(6)}

And the street went by outside.
${clip(7)}
[to black: on "street"]

Nobody could see what it was until it was close.
${clip(8)}
[into focus: on "close"]`;

const frame = (file, t) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', t.toFixed(3), '-i', file, '-frames:v', '1', '-vf', 'scale=320:180', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 });
const apart = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) n += Math.abs(a[i] - b[i]); return n / Math.max(1, a.length); };

/** The middle of a frame, clear of the credit and the label: how bright it is. */
const middle = (a) => { let n = 0, k = 0; for (let y = 50; y < 110; y++) for (let x = 200; x < 300; x++) { n += a[(y * 320 + x) * 3 + 1]; k++; } return n / k; };

/** How sharp a frame is: the hardest step between two pixels side by side, across the middle of it. */
const hardest = (a) => { let n = 0; for (let y = 40; y < 140; y++) for (let x = 70; x < 250; x++) n = Math.max(n, Math.abs(a[(y * 320 + x + 1) * 3] - a[(y * 320 + x) * 3])); return n; };

async function main() {
  for (const bin of ['ffmpeg', 'rsvg-convert']) if (spawnSync(bin, [bin === 'rsvg-convert' ? '--version' : '-version']).status !== 0) return console.log(`\n⚠ SKIPPED — ${bin} isn't installed.`);
  for (const [what, url] of [['dev server', `${BASE}/api/health`], ['encoder', `${ENCODER}/render`], ['fixture host', 'http://127.0.0.1:8099/__alive']])
    if (!(await fetch(url).then((r) => r.status < 500).catch(() => false))) return console.log(`\n⚠ SKIPPED — no ${what} at ${url}.`);
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject', d = new DatabaseSync(path.join(dir, readdirSync(dir).filter((f) => f.endsWith('.sqlite'))[0]));
  d.exec('PRAGMA busy_timeout = 10000');
  const user = d.prepare('SELECT id FROM v2_users LIMIT 1').get();
  if (!user) return console.log('\n⚠ SKIPPED — no account in the local database.');
  const made = await fetch(`${BASE}/film/new`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ title: 'The look check', claim: '', script: SCRIPT, told: 'asis', asis: '1' }) });
  const id = /\/p\/([^/]+)\/film/.exec(made.headers.get('location') || '')?.[1];
  if (!id) { console.log(`\n✘ film looks — couldn't start a film from a script (${made.status})`); process.exitCode = 1; return; }
  const film = async () => JSON.parse(/id="film-play">([\s\S]*?)<\/script>/.exec(await (await fetch(`${BASE}/p/${id}/film`)).text())[1]);
  const sec = (await film()).shots[0].section, cols = d.prepare('PRAGMA table_info(film_clips)').all().map((c) => c.name);
  const put = d.prepare(`INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, cut${cols.includes('look') ? ', look' : ''}) VALUES (?,?,?,?,?,'video/mp4',12000,0,?,2000,0,'A',?,'public domain',?${cols.includes('look') ? ',?' : ''})`);
  const on = [[0, 0], [0, 1], [0, 2], [1, null], [2, 0], [2, 1], [2, 2], [3, null], [4, null]];
  on.forEach(([block, cut], k) => {
    const key = `u/${user.id}/films/${id}/clips/look${k}.mp4`, file = path.join(ROOT, 'media', key);
    mkdirSync(path.dirname(file), { recursive: true });
    /* A colour of its own, and a block that crosses the picture, so a frame says which clip and when. The last one's stays where it is, for its edges. */
    execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', `color=c=${['0x803030', '0x308030', '0x303080', '0x806030', '0x603080', '0x308080', '0x808030', '0x505050', '0x304050'][k]}:s=1280x720:r=30`, '-f', 'lavfi', '-i', 'color=c=white:s=160x720:r=30', '-t', '12', '-filter_complex', `[0][1]overlay=x='${k === 8 ? 560 : 'mod(t*200,1120)'}':y=0,format=yuv420p`, '-c:v', 'libx264', '-preset', 'veryfast', '-g', '15', file]);
    put.run(...[`look-${k}-${id}`, id, sec, block, key, Date.now() + k, v(k), cut, ...(cols.includes('look') ? [k === 3 ? JSON.stringify({ rate: 0.6 }) : null] : [])]);
  });
  await new Promise((ok) => setTimeout(ok, 250));
  const { shots } = await film(), bad = [], rough = shots.filter((s) => s.rough);
  console.log(`  ${shots.map((s) => `${s.shot}: ${s.rough || 'plays exactly'}`).join('; ')}`);
  if (shots[0].rough !== 'several clips at once' || shots[1].rough !== 'a change of speed' || shots[2].rough !== 'fast cuts' || shots[3].rough) bad.push('which shots are rough, and why');

  const browser = await chromium.launch(chromeOptions()), page = await browser.newPage({ viewport: { width: 1440, height: 900 } }), threw = [];
  page.on('pageerror', (e) => threw.push(e.message));
  /* This browser may have no H.264: what the page is given is the same pictures in a form any of them plays. */
  const web = new Map();
  await page.route(/\/media\/.*\.mp4/, async (r) => {
    const u = new URL(r.request().url());
    if (!web.has(u.pathname)) {
      const res = await fetch(BASE + u.pathname); let from = path.join(ROOT, u.pathname);
      if (res.ok) { from = path.join(ROOT, `look-${web.size}.mp4`); writeFileSync(from, Buffer.from(await res.arrayBuffer())); }
      if (!existsSync(from)) return r.fulfill({ status: 404 });
      const to = path.join(ROOT, `look-${web.size}.webm`);
      execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', from, '-an', '-vf', 'scale=640:-2', '-c:v', 'libvpx', '-g', '5', '-b:v', '2M', '-deadline', 'realtime', '-cpu-used', '8', to]);
      web.set(u.pathname, require('node:fs').readFileSync(to));
    }
    const all = web.get(u.pathname), m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || ''), a = m ? Number(m[1]) : 0, b = m && m[2] ? Math.min(Number(m[2]), all.length - 1) : all.length - 1;
    await r.fulfill({ status: m ? 206 : 200, headers: { 'content-type': 'video/webm', 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${b}/${all.length}` } : {}) }, body: all.subarray(a, b + 1) });
  });
  await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'domcontentloaded' });
  const says = () => page.evaluate(() => document.querySelector('.now-how-says')?.textContent ?? null), seek = (t) => page.evaluate((x) => document.getElementById('now').player.seek(x), t);
  await seek(0.5);
  const first = await says();
  if (!/^This shot is a rough look here, because of several clips at once\./.test(first || '')) bad.push(`it should say it is rough before there is a copy, not “${first}”`);
  const all = async () => (await (await fetch(`${BASE}/p/${id}/film/looks`)).json()).looks;
  let looks = [];
  await new Promise((ok) => setTimeout(ok, 6000));
  if ((await all()).some((l) => l.state !== 'none')) bad.push('nothing should be made until it is pressed for');
  for (const s of rough) {
    await seek(s.startS + 0.5);
    await page.locator('.now-how-again').waitFor({ state: 'visible', timeout: 8000 }).catch((e) => bad.push(`shot ${s.shot} has no way to see it finished: ${JSON.stringify(looks)} ${e.message.slice(0, 80)}`));
    if (s === rough[0]) await page.screenshot({ path: path.join(ROOT, 'look-page.png') });
    /* Pressed by the page and not the mouse: the button goes the moment it is pressed, which a driver takes for a miss. */
    await page.evaluate(() => document.querySelector('.now-how-again').click());
    for (let i = 0; i < 120; i++) { looks = await all(); if (['ready', 'failed'].includes(looks.find((l) => l.at === `${s.section}:${s.shot - 1}`)?.state)) break; await new Promise((ok) => setTimeout(ok, 1000)); }
  }
  console.log(`  copies: ${looks.map((l) => `${l.at.split(':')[1]} ${l.state}`).join(', ')}`);
  if (looks.length !== rough.length || looks.some((l) => l.state !== 'ready')) bad.push('a copy of each rough shot, once it was pressed for');
  for (const s of rough) {
    await seek(s.startS + 1.2);
    await page.waitForFunction(() => /^Finished look/.test(document.querySelector('.now-how-says')?.textContent ?? ''), null, { timeout: 40_000 }).catch(() => bad.push(`shot ${s.shot} should be playing its finished copy`));
    const at = await page.evaluate(() => { const e = [...document.querySelectorAll('.now-done')].filter((x) => !x.hidden); return e.length === 1 ? e[0].currentTime : -1; });
    if (Math.abs(at - 1.2) > 0.1) bad.push(`shot ${s.shot} should be at the clock's moment, not ${at}`);
    await page.locator('.now-frame').screenshot({ path: path.join(ROOT, `look-shot-${s.shot}.png`) });
  }
  await seek(shots[3].startS + 0.5);
  if (await says()) bad.push(`nothing is said on a shot that plays exactly, and it says “${await says()}”`);
  /* TO BLACK ON A WORD (src/film-fade.ts): how much of the picture the page says is gone, to hold the export to. */
  const fade = shots[3].fade, gone = [];
  if (!fade || fade.to !== 'black') bad.push('shot 4 should go to black on its word');
  else for (const t of [fade.from - 0.2, fade.from + 0.4, fade.from + 0.8, fade.till + 0.1]) {
    const at = Math.round(t * 30) / 30 + 1 / 60;
    await seek(shots[3].startS + at);
    const shot = path.join(ROOT, `gone-${gone.length}.png`);
    await page.waitForTimeout(700);
    await page.locator('.now-big').evaluate((e) => { e.style.visibility = 'hidden'; });
    await page.locator('.now-frame').screenshot({ path: shot });
    gone.push([at, await page.evaluate(() => { const e = document.querySelector('.now-gone'); return e.hidden ? 0 : Number(e.style.opacity); }), middle(frame(shot, 0))]);
  }
  /* INTO FOCUS ON A WORD (src/film-soft.ts): how sharp the page is as it turns, against once it has. */
  const turn = shots[4].soft, turned = [];
  if (!turn || turn.way !== 'in') bad.push('shot 5 should come into focus on its word');
  else for (const t of [turn.till + 0.1, turn.till - 0.9, turn.till - 0.5, turn.till - 0.2]) {
    const at = Math.round(t * 30) / 30 + 1 / 60, was = [];
    /* At that moment, and two frames either side of it. */
    for (const by of [0, -2, 2]) {
      const shot = path.join(ROOT, `turned-${turned.length}-${was.length}.png`);
      await seek(shots[4].startS + at + by / 30);
      await page.waitForTimeout(700);
      await page.locator('.now-big').evaluate((e) => { e.style.visibility = 'hidden'; });
      await page.locator('.now-frame').screenshot({ path: shot });
      was.push(hardest(frame(shot, 0)));
    }
    turned.push([at, ...was]);
  }
  /* Played through from the top, each comes on and goes. */
  const seen = await page.evaluate(async () => { const p = document.getElementById('now').player, out = {}; p.seek(0); p.play(); const t0 = performance.now(); while (p.isPlaying() && performance.now() - t0 < 40_000) { const s = p.shots(), k = s.findLastIndex((x) => x.startS <= p.at()), on = [...document.querySelectorAll('.now-done')].find((x) => !x.hidden), o = (out[k + 1] ||= { n: 0, on: 0, off: 0 }); o.n++; if (on) { o.on++; o.off = Math.max(o.off, Math.abs(on.currentTime - (p.at() - s[k].startS))); } await new Promise((r) => setTimeout(r, 50)); } return out; });
  console.log(`  played through: ${Object.entries(seen).map(([k, o]) => `shot ${k} finished ${Math.round((100 * o.on) / o.n)}% of the time, ${o.off.toFixed(2)}s off at most`).join('; ')}`);
  for (const s of rough) if (!(seen[s.shot]?.on / seen[s.shot]?.n > 0.8)) bad.push(`shot ${s.shot} should play finished from its start`);
  if (seen[4]?.on) bad.push('the plain clip has no copy over it');
  await browser.close();
  if (threw.length) bad.push(`the page threw: ${threw[0]}`);

  await fetch(`${BASE}/p/${id}/film/render`, { method: 'POST', redirect: 'manual' });
  let r;
  for (let i = 0; i < 300; i++) { await new Promise((ok) => setTimeout(ok, 1000)); r = d.prepare("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1").get(id); if (r && r.state !== 'queued' && r.state !== 'running') break; }
  if (!r || r.state !== 'ready') bad.push(`the film should export: ${r?.error}`);
  else {
    const get = async (p, n) => { const f = path.join(ROOT, n); const got = async () => Buffer.from(await (await fetch(BASE + p)).arrayBuffer()); writeFileSync(f, await got().catch(async () => { await new Promise((ok) => setTimeout(ok, 1500)); return got(); })); return f; }, whole = await get(`/media/${r.r2_key}`, 'look-film.mp4');
    /* The middle of it, clear of the credit: how bright, against just before it starts to go. */
    const bright = (t) => middle(frame(whole, shots[3].startS + t));
    /* Within an eighth: the finish over it is CSS here and ffmpeg's eq there, which part by up to 0.05 in the middle greys on 6.1 and 0.09 on 8.0. A fade four frames early or late is past it, and so is one that doesn't reach black. */
    if (gone.length) {
      const full = bright(gone[0][0]), left = gone.map(([t, ...g]) => [g[1] / gone[0][2], bright(t) / full]);
      console.log(`  to black, the page and the export: ${left.map(([a, b]) => `${a.toFixed(2)} ${b.toFixed(2)}`).join(', ')} of the picture left`);
      if (gone[0][1] !== 0 || gone[3][1] !== 1 || left.some(([a, b]) => Math.abs(a - b) > 0.12)) bad.push('the picture should go to black in the export as it does on the page');
    }
    if (turned.length) {
      const now = (t) => hardest(frame(whole, shots[4].startS + t)), full = now(turned[0][0]), as = turned.map(([t, ...n]) => [...n.map((x) => x / turned[0][1]), now(t) / full]);
      console.log(`  into focus, the page and the export: ${as.map((x) => `${x[0].toFixed(2)} ${x[3].toFixed(2)}`).join(', ')} as sharp`);
      /* Between what the page is two frames before and two after, and a little: sharpness climbs steeply, and ffmpeg 6.1 and 8.0 part by more than a frame of it. An export blurred one way only, or not at all, is nowhere near. */
      if (as[1][0] > 0.35 || as.some(([, a, b, e]) => e < Math.min(a, b) - 0.08 || e > Math.max(a, b) + 0.08)) bad.push('the picture should come into focus in the export as it does on the page');
    }
    /* SLOWED, AND STILL SMOOTH (container/slow.mjs): shot 2 has eighteen pictures a second of its own, and the block in it moves in every one that comes out. */
    const slow = Array.from({ length: 24 }, (_, k) => frame(whole, shots[1].startS + 0.8 + k / 30 + 1 / 60)), still = slow.slice(1).filter((f, k) => apart(f, slow[k]) < 0.25).length;
    console.log(`  slowed: ${still} of 23 pictures are the one before over again`);
    if (still > 2) bad.push('a clip slowed down should move in every picture');
    for (const s of rough) {
      const l = looks.find((x) => x.at === `${s.section}:${s.shot - 1}`);
      if (!l?.src) continue;
      const one = await get(l.src, `look-copy-${s.shot}.mp4`), ds = [0.1, 0.3, 0.5, 0.7, 0.9].map((u) => { const t = Math.round(u * s.dur * 30) / 30 + 1 / 60; const a = frame(one, t); /* The same picture, or the one either side of it: each file rounds where a shot starts to a frame of its own. */ return Math.min(...[-1, 0, 1].map((k) => apart(a, frame(whole, s.startS + t + k / 30)))); });
      console.log(`  shot ${s.shot} against the export: ${ds.map((x) => x.toFixed(1)).join(', ')} of 255`);
      if (Math.max(...ds) > 3) bad.push(`shot ${s.shot}'s copy isn't the export's shot`);
    }
  }
  if (bad.length) { console.log(`\n✘ film looks — ${bad.join('; ')}`); process.exitCode = 1; }
  else console.log('\n✔ film looks — each shot a browser plays roughly is said to be, gets a copy that is the export frame for frame, and plays it; and a picture that goes to black, and one that comes into focus, go the same in both');
}
main().catch((e) => { console.error(e.stack || e.message); process.exitCode = 1; });
