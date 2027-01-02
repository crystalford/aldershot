#!/usr/bin/env node
/**
 * RECORDING A LINE OVER THE FILM, pressed for real (decision 103).
 *
 * A film of made-up clips on the local server, a browser whose microphone is
 * a voice this script switches on and off, and the recorder used the way a
 * person would: from the keyboard, over the film page, without a load. It
 * asks what no unit test can:
 *
 *   - Record opens over the page, and the clip before the line is what plays
 *     as the count-in, with its sound, while the line's own picture runs
 *     under the voice;
 *   - a take kept starts at the first word and stops at the last, though
 *     recording began well before one and ended well after the other;
 *   - "Hear it in the film" plays that take in its shot, from its first word;
 *   - nothing is sent until Keep, and a take left behind is not;
 *   - Keep rolling reads lines one after another and keeps each as its own;
 *   - a take that couldn't be sent says so and goes when it is pressed;
 *   - read to camera, the picture starts where the voice does, once it is a
 *     file of its own on the server;
 *   - on a phone of any size, either way up, everything to press is on the screen;
 *   - a microphone taken away part way loses the line it was in and nothing else;
 *   - a take that couldn't be sent is still there when the page has been closed;
 *   - closed, the film underneath has the takes in it, and was never loaded
 *     again.
 *
 * NEEDS the dev server, a browser and ffmpeg. SHOTS=dir keeps pictures of it.
 */
const { chromium } = require('playwright');
const { chromeOptions } = require('./chrome.cjs');
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdirSync, readFileSync, readdirSync, mkdtempSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const os = require('node:os');

const BASE = process.env.BASE || 'http://localhost:8787', SHOTS = process.env.SHOTS;
const link = (n) => `https://www.youtube.com/watch?v=reccheck0${n}`;
const SCRIPT = `# The wash

"Who pays fifteen bucks for a car wash?"
[clip: Him in the car | ${link(1)} | 0:03-0:07 | A | public domain | own sound]

This is where he works the whole thing out for himself.
[clip: The wash | ${link(2)} | 0:02-0:08 | B | public domain]

He can see every shortcut in it.
[clip: The brushes | ${link(3)} | 0:02-0:07 | C | public domain]

And he still pays for it.
[clip: The dryer | ${link(2)} | 0:09-0:13 | B | public domain]

"Only the top got clean."
[clip: Him again | ${link(1)} | 0:08-0:11 | A | public domain | own sound]

# After

Nobody asked him why.
[clip: The road | ${link(3)} | 0:08-0:12 | C | public domain]`;

/* The microphone: a quiet room, and a voice that says words while it is told to. Runs in the page. */
const MICROPHONE = () => {
  const make = async () => {
    const ac = new AudioContext(), out = ac.createMediaStreamDestination(), voice = ac.createGain(), room = ac.createGain();
    const hiss = ac.createBuffer(1, 48000, 48000), d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.0012;
    const n = ac.createBufferSource(); n.buffer = hiss; n.loop = true; n.connect(room).connect(out); n.start();
    const o = ac.createOscillator(), words = ac.createGain(), beat = ac.createOscillator(), by = ac.createGain();
    o.type = 'sawtooth'; o.frequency.value = 170; beat.frequency.value = 3; by.gain.value = 0.1; words.gain.value = 0.14;
    beat.connect(by).connect(words.gain); voice.gain.value = 0; o.connect(words).connect(voice).connect(out); o.start(); beat.start();
    window.__voice = (on) => { voice.gain.value = on ? 1 : 0; const t = performance.now(); if (on) window.__on = t; else window.__spoke = (t - window.__on) / 1000; };
    window.__mic = out.stream.getAudioTracks()[0];
    return out.stream;
  };
  window.__asked = 0;
  navigator.mediaDevices.getUserMedia = async (want) => {
    window.__asked++;
    const s = await make();
    if (want && want.video) { const c = document.createElement('canvas'); c.width = 640; c.height = 360; const x = c.getContext('2d'); setInterval(() => { x.fillStyle = 'hsl(' + (performance.now() / 20) % 360 + ',50%,40%)'; x.fillRect(0, 0, 640, 360); }, 40); s.addTrack(c.captureStream(25).getVideoTracks()[0]); }
    return s;
  };
};

async function main() {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) return console.log('\n⚠ SKIPPED — ffmpeg is not on PATH.');
  if (!(await fetch(`${BASE}/api/health`).then((r) => r.status < 500).catch(() => false))) return console.log(`\n⚠ SKIPPED — no dev server at ${BASE}.`);
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
  let d, user;
  const made = await fetch(`${BASE}/film/new`, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ title: 'The recording check', claim: '', script: SCRIPT, told: 'asis', asis: '1' }) });
  const id = /\/p\/([^/]+)\/film/.exec(made.headers.get('location') || '')?.[1];
  if (!id) { console.log(`\n✘ recording — couldn't start a film from a script (${made.status})`); process.exitCode = 1; return; }
  d = new DatabaseSync(path.join(dir, readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite')[0]));
  d.exec('PRAGMA busy_timeout = 10000');
  user = d.prepare('SELECT user_id AS id FROM v2_projects WHERE id = ?').get(id);
  const film = async () => JSON.parse(/id="film-play">([\s\S]*?)<\/script>/.exec(await (await fetch(`${BASE}/p/${id}/film`)).text())[1]);
  const secs = [...new Set((await film()).shots.map((s) => s.section))];

  /* Three clips, served to the page from here: his has a voice in it, the others are pictures. */
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'aldershot-rec-')), files = {};
  const clip = (n, src, sound) => { const f = path.join(tmp, `${n}.mp4`), key = `u/${user.id}/films/${id}/clips/rec-${n}.mp4`; execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', src, '-f', 'lavfi', '-i', sound, '-t', '16', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', f]); files[key] = readFileSync(f); return key; };
  const quiet = 'anullsrc=r=48000:cl=stereo';
  const a = clip(1, 'testsrc2=s=640x360:r=25,hue=h=200:s=0.7', "aevalsrc=exprs='0.4*sin(2*PI*220*t)*lt(mod(t,0.6),0.45)*(0.6+0.4*sin(2*PI*2*t))':s=48000"), b = clip(2, 'gradients=s=640x360:r=25:c0=0x204060:c1=0x60a0b0:speed=0.05', quiet), c = clip(3, 'gradients=s=640x360:r=25:c0=0x203828:c1=0x70a080:speed=0.05', quiet);
  const put = d.prepare('INSERT INTO film_clips (id, project_id, section, block, r2_key, mime, dur_ms, off, created_at, start_ms, own_sound, credit, from_url, licence, look) VALUES (?,?,?,?,?,?,16000,0,?,?,?,?,?,?,?)');
  const row = (n, section, block, key, start, own, stop) => put.run(`rec-${n}-${id}`, id, section, block, key, 'video/mp4', Date.now() + n, start * 1000, own, 'Somebody', link(1), 'public domain', stop ? JSON.stringify({ stop }) : null);
  row(1, secs[0], 0, a, 3, 1, 4); row(2, secs[0], 1, b, 2, 0); row(3, secs[0], 2, c, 2, 0); row(4, secs[0], 3, b, 9, 0); row(5, secs[0], 4, a, 8, 1, 3); row(6, secs[1], 0, c, 8, 0);

  const bad = [], fail = (m) => bad.push(m), tap = (n) => new Promise((r) => setTimeout(r, n));
  const browser = await chromium.launch(chromeOptions({ args: ['--autoplay-policy=no-user-gesture-required'] }));
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 800 }, storageState: { cookies: [], origins: [] } })).newPage(), sent = [], threw = [];
    let refuse = false, loads = 0;
    page.on('pageerror', (e) => threw.push(String(e.stack || e).slice(0, 300)));
    page.on('load', () => loads++);
    await page.addInitScript(MICROPHONE);
    await page.route('**/media/**', async (r) => {
      const key = decodeURIComponent(new URL(r.request().url()).pathname.replace(/^\/media\//, '')), f = files[key];
      if (!f) return r.continue();
      const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || ''), from = m ? Number(m[1]) : 0, to = m && m[2] ? Number(m[2]) : f.length - 1;
      return r.fulfill({ status: m ? 206 : 200, headers: { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'content-length': String(to - from + 1), ...(m ? { 'content-range': `bytes ${from}-${to}/${f.length}` } : {}) }, body: f.subarray(from, to + 1) });
    });
    await page.route('**/api/films/*/takes?line=*', async (r) => { if (refuse) return r.abort(); const q = r.request(); sent.push({ line: new URL(q.url()).searchParams.get('line'), h: q.headers(), bytes: q.postDataBuffer() }); return r.continue(); });
    const shot = async (n) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${n}.png`) }); } };
    const says = () => page.locator('.rr-says').textContent(), until = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return true; await tap(40); } return false; };
    const rolling = () => until(() => page.locator('#rec-room[data-rolling]').count(), 5000);
    const voice = (on) => page.evaluate((v) => window.__voice(v), on);
    const picture = () => page.evaluate(() => { const v = document.querySelector('#rec-room .now-clip'); return { src: decodeURIComponent(v.src.split('/').pop()), at: v.currentTime, heard: !v.muted && !v.paused && v.volume > 0 }; });

    /* Making the clips holds this script up for a while; the first page is asked for again if the server had let go of it. */
    await tap(400);
    await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load', timeout: 15000 }).catch(() => page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load' }));
    loads = 0;
    await page.locator('a[href*="/film/booth"]:visible').first().click();
    if (!(await until(() => page.locator('#rec-room:not([hidden])').count()))) { fail('Record didn’t open over the film page'); throw new Error('stop'); }
    await until(() => page.evaluate(() => window.__asked > 0)); await tap(900);
    await shot('1-ready');

    await page.locator('.rr-top [data-way=one]').click(); await page.locator('#rec-room').focus();
    /* One line: the count-in is his clip, heard; then the line's own picture, and the voice comes in late and goes early. */
    await page.keyboard.press('Space'); await tap(1200);
    const before = await picture(); await shot('2-count');
    if (before.src !== 'rec-1.mp4' || !before.heard) fail(`the clip before the line should be playing, heard, as the count-in: ${JSON.stringify(before)}`);
    if (!(await rolling())) fail('it never started recording');
    await tap(700); await voice(true); await tap(1500);
    const during = await picture(); await shot('3-rolling');
    if (during.src !== 'rec-2.mp4' || during.heard) fail(`the line's own picture should be running, silent, while you read: ${JSON.stringify(during)}`);
    await tap(900); await voice(false); await tap(900);
    await page.keyboard.press('Space');
    if (!(await until(async () => /Got it|quiet|crackle/.test(await says())))) fail(`stopped, it says “${await says()}”`);
    await tap(500); await shot('4-done');
    if (sent.length) fail('a take was sent before it was kept');
    let read = Number(/([\d.]+) seconds/.exec(await says())?.[1]);
    const spoke = await page.evaluate(() => window.__spoke);
    if (!(Math.abs(read - spoke - 0.2) < 0.2)) fail(`${spoke.toFixed(2)} seconds were read and it says “${await says()}”`);

    /* Heard in the film: his clip, then this take from its first word. */
    await page.keyboard.press('h'); await tap(1200);
    if ((await picture()).src !== 'rec-1.mp4') fail('heard in the film, it should start with the clip before it');
    await tap(1900); await shot('5-hearing');
    const back = await page.evaluate(() => { const s = document.getElementById('now').player, x = s.shots()[1]; return { at: s.at() - x.startS, dur: x.dur, from: x.sound.from, to: x.sound.to, playing: s.isPlaying() }; });
    if (!(back.playing && back.at > 0 && back.at < 2 && back.from > 2.8 && back.from < 3.4)) fail(`the take should be playing in its shot from its first word, a good three seconds into the recording: ${JSON.stringify(back)}`);
    if (!(await until(async () => /how it sits/.test(await says()), 8000))) fail('it never finished playing it back');

    /* Leaving a take that isn't kept asks first. */
    await page.keyboard.press('ArrowRight');
    if (!/isn't kept/.test(await says())) fail(`moving off a take that isn't kept should ask, and says “${await says()}”`);
    await page.keyboard.press('Enter');
    if (!(await until(() => sent.length === 1))) fail('Keep didn’t send the take');
    else {
      const t = sent[0], w = t.bytes, ms = (w.length - 44) / 96;
      if (t.h['content-type'] !== 'audio/wav' || w.toString('latin1', 0, 4) !== 'RIFF') fail(`the take should be a WAV and is ${t.h['content-type']}`);
      if (Math.abs(ms - Number(t.h['x-duration-ms'])) > 2) fail('the take isn’t as long as it says');
      if (!(Number(t.h['x-voice-in-ms']) > 2800 && Number(t.h['x-voice-in-ms']) < 3500)) fail(`the voice came in about 3.1 seconds into the recording, and it was sent as ${t.h['x-voice-in-ms']} ms`);
    }
    await until(async () => /Recorded/.test(await page.locator('.rr-lines button').first().textContent()));

    /* THE WORDS, CHANGED HERE (the owner, 1 Jan 2027: "I'd have to close it, go into the video, find that scene"), and a long line kept off the button ("they would go over the text at the bottom"). Cancelled, nothing changes; what was recorded says the old words, so it is to be recorded again. */
    await page.keyboard.press('ArrowLeft'); await tap(150);
    const line0 = async () => (await page.locator('.rr-line p').textContent()).trim(), old = await line0(), LONG = Array.from({ length: 7 }, (_, i) => `This is part ${i + 1} of a line that goes on for a good long while before it stops.`).join(' ');
    await page.keyboard.press('e'); await page.locator('.rr-line textarea').fill('Something else r h s'); await page.keyboard.press('Escape'); await tap(100);
    if ((await line0()) !== old || (await page.evaluate(() => document.getElementById('rec-room').hidden))) fail('Cancel should leave the words as they were, and the recorder open');
    const clash = () => page.evaluate(() => { const L = document.querySelector('.rr-line'), l = L.getBoundingClientRect(), d = document.querySelector('.rr-dock').getBoundingClientRect(), n = document.querySelector('.rr-next').getBoundingClientRect(), s = document.querySelector('.rr-stage').getBoundingClientRect(); return { over: Math.round(Math.max(l.bottom - d.top, n.height ? l.bottom - n.top : -9, d.bottom - innerHeight, s.bottom - l.top > 1 && s.right > l.left + 1 ? s.bottom - l.top : -9)), hidden: L.scrollHeight - L.clientHeight, size: parseFloat(getComputedStyle(L).fontSize) }; });
    await page.locator('.rr-dock button', { hasText: 'Change the words' }).click(); await page.locator('.rr-line textarea').fill(LONG); await shot('5b-words'); await page.keyboard.press('Enter');
    if (!(await until(async () => (await line0()) === LONG))) fail(`the new words aren’t on the line: “${await says()}”`);
    await tap(200); await shot('5c-long');
    for (const [w, h] of [[1440, 800], [1280, 640], [1024, 700], [390, 780], [320, 568], [844, 390]]) {
      await page.setViewportSize({ width: w, height: h }); await tap(150); let c = await clash();
      /* The words are fitted after the room is laid out, which on a slow machine is a moment later. */
      await until(async () => (c = await clash()).over <= 1);
      if (c.over > 1) fail(`a long line runs into what is under it on ${w} by ${h}: ${JSON.stringify(c)}`);
      if (w >= 1000 && c.hidden > 1) fail(`a long line doesn’t fit on ${w} by ${h}: ${JSON.stringify(c)}`);
      await shot(`5d-long-${w}x${h}`);
    }
    await page.setViewportSize({ width: 1440, height: 800 });
    if ((await film()).shots[1].sound.text !== LONG || (await film()).shots[1].sound.take) fail('the film should have the new words, and no recording of the old ones');
    await page.keyboard.press('e'); await page.locator('.rr-line textarea').fill(old); await page.keyboard.press('Enter'); await until(async () => (await line0()) === old);
    await page.keyboard.press('Space'); await rolling(); await tap(300); await voice(true); await tap(1500); await voice(false); await tap(300); await page.keyboard.press('Space');
    await until(async () => /Got it|quiet|crackle/.test(await says())); await page.keyboard.press('Enter'); if (!(await until(() => sent.length === 2))) fail('a line whose words were changed can’t be recorded');
    sent.shift(); read = Number(/([\d.]+) s/.exec(await page.locator('.rr-lines button').first().locator('.rr-is').textContent())?.[1]);

    /* Straight through: one press, then only a voice. Each line is kept and the next is up when he has finished it, to the end of the film; a breath in the middle of one is waited through; said again, what was said first is let go of. */
    await page.locator('.rr-top [data-way=roll]').click(); await page.locator('#rec-room').focus();
    const up = () => page.locator('.rr-line p').textContent().then((t) => t.trim()), need = async () => Math.max(1.2, (await up()).split(/\s+/).length / 2.5 * 0.8) * 1000;
    if (!/^Next: /.test(await page.locator('.rr-next').textContent())) fail('the line after this one isn’t shown');
    const left = await page.locator('.rr-bar button:not([data-is=kept])').count(), had = sent.length;
    refuse = true;
    await page.keyboard.press('Space'); await rolling();
    const one = await up();
    await tap(200); await voice(true); await tap(await need() * 0.55); await voice(false); await tap(800);
    if ((await up()) !== one) fail('a breath in the middle of a line was taken for the end of it');
    await voice(true); await tap(500); await page.keyboard.press('r'); await voice(false); await tap(500);
    if ((await up()) !== one || !(await page.locator('#rec-room[data-rolling]').count()) || sent.length !== had) fail('Say it again should stay on the line, still recording, with nothing kept');
    /* Changed in the middle of a line, from the corner: one line at a time, and it doesn't go on by itself when the line ends. Changed back, it does. */
    await page.locator('.rr-top [data-way=one]').click(); await voice(true); await tap(await need()); await voice(false); await tap(3200);
    if ((await up()) !== one || !(await page.locator('#rec-room[data-rolling]').count()) || (await page.locator('[data-way=one][aria-pressed=true]').count()) !== 2) fail('changed to one line at a time in the middle of a line, it should stay on it, still recording, and both places should say so');
    await page.locator('.rr-top [data-way=roll]').click(); await page.keyboard.press('r'); await tap(200);
    /* STOP IS STOP: with a line half said it is there to be heard, and nothing else starts; with nothing said yet, it has only stopped. */
    await voice(true); await tap(900); await voice(false); await tap(200); await page.locator('.rr-go').click();
    if (!(await until(async () => /Got it|quiet|crackle/.test(await says()))) || (await page.locator('#rec-room[data-rolling]').count()) && (await page.locator('#rec-room').getAttribute('data-state')) !== 'done' || (await up()) !== one || sent.length !== had) fail(`Stop, reading straight through, should stop on this line with its take to hear: “${await says()}”`);
    await page.keyboard.press('r'); await rolling();
    await tap(400); await page.keyboard.press('Space');
    if (!(await until(async () => /^Stopped/.test(await says()), 1500)) || (await up()) !== one) fail(`stopped with nothing said, it says “${await says()}”`);
    await page.keyboard.press('Space'); await rolling(); await tap(200);
    await voice(true); await tap(await need()); await voice(false);
    if (!(await until(async () => (await up()) !== one, 4000))) fail('a line read to its end should be kept and the next one up, with nothing pressed');
    await tap(300); refuse = false;
    for (let n = 1; n < left; n++) {
      const here = await up();
      await tap(300); await voice(true); await tap(await need()); if (n === 1) await shot('6-roll'); await voice(false);
      if (!(await until(async () => (await up()) !== here || /every line/.test(await says()), 5000))) { fail(`it stopped going on by itself at “${here}”`); break; }
    }
    if (!(await until(async () => /every line/.test(await says())))) fail(`all of it is read and it says “${await says()}”`);
    await shot('7-section');
    await page.evaluate(() => 0);
    /* The first of them couldn't be sent. */
    await page.locator('.rr-bar button').nth(1).click();
    const unsent = page.locator('.rr-lines button', { hasText: 'Didn\'t save' });
    if (await until(async () => (await unsent.count()) === 1, 3000)) { await unsent.click(); if (!(await until(() => sent.length === 1 + left))) fail('pressed again, the take that didn’t save should be sent'); }
    else if (sent.length !== 1 + left) fail(`${sent.length} takes were sent, and none says it didn't save`);
    if (new Set(sent.map((t) => t.line)).size !== 1 + left) fail(`${1 + left} lines were read and the takes were for ${sent.map((t) => t.line)}`);

    /* Closed: the film under it has them, was not loaded again, and each shot is as long as its read. */
    await page.keyboard.press('Escape');
    if (!(await until(() => page.evaluate(() => document.getElementById('rec-room').hidden)))) fail('Escape didn’t close it');
    if (!(await until(() => page.evaluate(() => JSON.parse(document.getElementById('film-play').textContent).shots.filter((s) => s.sound.take).length > 2), 8000))) fail('the film page doesn’t have the takes in it after closing');
    if (loads) fail(`the page was loaded again (${loads})`);
    if (await page.evaluate(() => !document.querySelector('#now .now-theatre') || document.getElementById('now').player.isPlaying())) fail('the film’s picture didn’t go back where it was');
    const end = (await film()).shots[1];
    if (Math.abs(end.dur - (read + 0.4)) > 0.1) fail(`the line reads ${read}s and its shot is ${end.dur}s: it should be the read and a breath`);
    await tap(400); await shot('8-film');

    /* From anywhere else, the old way in still opens it, on that line. */
    await page.goto(`${BASE}/p/${id}/film/booth?line=${encodeURIComponent(secs[1] + ':0')}`, { waitUntil: 'load' });
    if (!(await until(() => page.locator('#rec-room:not([hidden]) .rr-line', { hasText: 'Nobody asked' }).count()))) fail('a link to record a line doesn’t open the recorder on it');
    const off = () => page.evaluate(() => [...document.querySelectorAll('#rec-room button, #rec-room .rr-line')].filter((x) => x.offsetParent && (x.getBoundingClientRect().right > innerWidth + 1 || x.getBoundingClientRect().bottom > innerHeight + 1 || x.getBoundingClientRect().top < -1)).map((x) => x.className + ' ' + x.textContent.trim().slice(0, 20)));
    /* With the browser's own bars up, and on its side: both put the red button under the edge until 31 Dec. */
    for (const [width, height] of [[390, 780], [390, 664], [320, 568], [844, 390], [667, 375]]) {
      await page.setViewportSize({ width, height }); await tap(300);
      let over = await off(); if (over.length) fail(`off the screen on a phone ${width} by ${height}: ${over.join(', ')}`);
      await page.locator('.rr-go').click(); await rolling(); await tap(150); await shot(`9-phone-${width}x${height}`);
      over = await off(); if (over.length) fail(`off the screen while recording on a phone ${width} by ${height}: ${over.join(', ')}`);
      /* A call comes in. */
      const was = sent.length, asked = await page.evaluate(() => window.__asked);
      await page.evaluate(() => { window.__mic.stop(); window.__mic.dispatchEvent(new Event('ended')); });
      if (!(await until(async () => /interrupted/.test(await says()), 2000)) || (await page.locator('#rec-room[data-rolling]').count())) fail('the microphone was taken away and it went on as if it was recording');
      await tap(200); if (sent.length !== was) fail('half a line was kept when the microphone was taken away');
      await page.locator('.rr-go').click(); if (!(await rolling()) || (await page.evaluate(() => window.__asked)) !== asked + 1) fail('after an interruption it should open the microphone again and record');
      await page.keyboard.press('Escape'); await until(async () => !(await page.locator('#rec-room[data-rolling]').count()));
    }
    /* No signal, and the page closed: the line is sent when the project is next open, once. */
    const was = sent.length;
    page.on('dialog', (x) => x.accept().catch(() => {}));
    await page.locator('.rr-top [data-way=one]').click(); refuse = true;
    await page.locator('.rr-go').click(); await rolling(); await voice(true); await tap(1400); await voice(false); await tap(300);
    await page.locator('.rr-go').click(); await until(async () => /Got it|quiet|crackle/.test(await says()));
    await page.locator('.rr-main').click(); if (!(await until(async () => /didn't save/.test(await says()), 4000))) fail(`a take that couldn't be sent says “${await says()}”`);
    await page.goto(`${BASE}/projects`, { waitUntil: 'load' }).catch(() => {}); refuse = false;
    await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load' });
    if (!(await until(() => sent.length === was + 1, 5000)) || sent.at(-1).line !== secs[1] + ':0' || sent.at(-1).bytes.toString('latin1', 0, 4) !== 'RIFF') fail('a take that couldn’t be sent was lost when the page closed');
    await tap(800); await page.goto(`${BASE}/p/${id}/film/booth?line=${encodeURIComponent(secs[1] + ':0')}`, { waitUntil: 'load' }); await tap(1500);
    if (sent.length !== was + 1) fail('a take kept on the phone was sent twice');
    await until(() => page.locator('#rec-room:not([hidden])').count());
    /* On camera: the browser's own video file, which has no index, started on the first word all the same. */
    await page.setViewportSize({ width: 1440, height: 800 });
    await page.locator('.rr-top [data-way=one]').click(); await page.locator('[data-mode=cam]').click(); await page.locator('#rec-room').focus();
    if (!(await until(() => page.evaluate(() => { const v = document.querySelector('.rr-you video'); return !v.closest('[hidden]') && v.videoWidth > 0; })))) fail('the camera isn’t shown before recording');
    await page.keyboard.press('Space'); await rolling(); await tap(900); await voice(true); await tap(1400); await shot('10-camera'); await voice(false); await tap(400);
    await page.keyboard.press('Space'); await until(async () => /Got it|quiet|crackle/.test(await says()));
    await page.keyboard.press('Enter'); await until(async () => /whole video/.test(await says())); await page.keyboard.press('Escape');
    const filmed = await until(async () => (await film()).shots.some((s) => s.inset), 8000);
    if (!filmed) fail('the take read to camera isn’t in the film');
    else {
      await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load' });
      const seen = await page.evaluate(async () => {
        const p = document.getElementById('now').player, s = p.shots().find((x) => x.inset), wait = (n) => new Promise((r) => setTimeout(r, n));
        p.seek(s.startS + 0.02); await wait(1200); p.play(); await wait(1300);
        const v = document.querySelector('#now .now-inset video'), at = p.at() - s.startS; p.pause();
        const a = new Audio(s.sound.take); a.muted = true; a.currentTime = s.sound.from; await a.play().catch(() => {}); await wait(400);
        return { from: s.inset.fromS, to: s.sound.to, dur: s.dur, at, video: v.currentTime, sound: a.currentTime };
      });
      if (!(seen.from > 3)) fail(`the voice came in about 3.3 seconds into the take, and the film starts it at ${seen.from}`);
      if (Math.abs(seen.video - seen.from - seen.at) > 0.4) fail(`the camera’s picture isn’t in step with the voice: ${JSON.stringify(seen)}`);
      if (!(seen.sound >= seen.from)) fail(`the take’s sound can’t be started on its first word: ${JSON.stringify(seen)}`);
    }
    if (threw.length) fail(`the page threw: ${threw[0]}`);
  } catch (e) { if (e.message !== 'stop') fail(String(e.stack || e).slice(0, 500)); } finally { await browser.close(); d.close(); }
  if (bad.length) { console.log(`\n✘ recording\n${bad.map((b) => `   - ${b}`).join('\n')}`); process.exitCode = 1; } else console.log('\n✔ recording — over the film, heard before it is kept, from the first word to the last, one line at a time and rolling');
}
main();
