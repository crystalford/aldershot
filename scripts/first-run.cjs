#!/usr/bin/env node
/**
 * THE FIRST RUN, FOR REAL — what a new person does, start to finish, on the
 * real models, with a file checked at the end of each half.
 *
 * WHY THIS EXISTS. Every model call in the product has been asked on its own
 * from a test run (scripts/probe-*.ts), and every page is checked on sample
 * data with the models switched off (`npm run check`, which boots the app
 * with --local). Nothing ran the whole path: a video uploaded, read by the
 * real speech model, its moments found and scored, a cut made from a
 * sentence, and a file rendered; then a film from a script, its drawings
 * drawn by the real model, a picture generated, a line recorded, and a file
 * rendered. On 4 Dec the Footage lens's buttons were found to have done
 * nothing for two days, by accident. This is the check that would find the
 * next one on purpose, and the first that says whether the product works
 * out of the box.
 *
 * WHAT IT NEEDS, and why it is not in `npm run check`:
 *   - the dev server booted WITHOUT --local and with CLOUDFLARE_API_TOKEN and
 *     CLOUDFLARE_ACCOUNT_ID set, so `env.AI` is the real one. It spends
 *     cents a run. Everything else is local: the database, storage and the
 *     queue are the emulator's and are thrown away with the runner;
 *   - the encoder as a process (PORT=8080 node container/render.mjs), named
 *     in .dev.vars as RENDER_URL, and MEDIA_PUBLIC_BASE pointing at the dev
 *     server itself so the encoder can read what was uploaded;
 *   - ffmpeg, ffprobe, rsvg-convert, a browser, and espeak-ng or flite to
 *     speak the sample.
 * .github/workflows/first-run.yml sets all of it up. Pushed as a branch named
 * first-run/**, or run by hand from the Actions tab.
 *
 * THE SAMPLE IS MADE HERE: a minute of a synthetic voice saying a script
 * written for this file, over colour bars. Nothing of anyone's is used and
 * nothing is read from production, so everything it prints and keeps
 * (first-run-out/) can be public.
 *
 * EVERY STEP IS REPORTED, and a step that fails doesn't stop the ones that
 * don't depend on it: the point is the whole list of what works and what
 * doesn't, in one run. Exits non-zero if any step failed.
 */
const { execFileSync, spawnSync } = require('node:child_process');
const { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');

const BASE = process.env.BASE || 'http://localhost:8787';
const OUT = path.resolve(process.env.FIRST_RUN_OUT || 'first-run-out');
mkdirSync(OUT, { recursive: true });

/* What the voice says. Written so there are parts where someone is working something out, which is what the sentence asks for. */
const SAID = [
  'I have been in this kitchen for eleven days.',
  'The kettle was the last thing in the box, and I could not make myself pack it.',
  'So here is what I am trying to work out.',
  'If I leave on Friday, the passport has to arrive by Thursday, and it has not arrived.',
  'If I stay, the lease runs another month, and that is four hundred pounds I do not have.',
  'I keep saying I have decided. I have not decided.',
  'What I have done is pack every box except the one with the kettle in it.',
  'Maybe that is the answer. You do not pack the kettle until you are sure.',
  'The weather tomorrow is rain, and the van is booked for nine.',
  'Either way, somebody is carrying these boxes down four flights of stairs.',
];
const EXPECT = ['kettle', 'passport', 'eleven', 'boxes', 'friday', 'kitchen'];
const SENTENCE = 'keep the parts where I am working something out';

const FILM = [
  '# The box',
  '',
  'Eleven days in one kitchen, and one box left to pack.',
  '',
  '# The sum',
  '',
  'A month of rent is four hundred pounds. A van is sixty. The passport costs nothing but time.',
  '',
  '# The kettle',
  '',
  'You do not pack the kettle until you are sure.',
].join('\n');

/*
 * NOTHING SECRET IS WRITTEN DOWN. A model's error can carry the address it
 * was asked at, and that address has the account id in it. GitHub masks a
 * secret in a log; it does not mask one in an artifact, and this repository
 * is public. So the account id, and anything shaped like one, is taken out
 * of every line before it is printed or kept.
 */
const SECRETS = [process.env.CLOUDFLARE_ACCOUNT_ID, process.env.CLOUDFLARE_API_TOKEN].filter((x) => x && x.length > 6);
function scrub(v) {
  let s = String(v);
  for (const x of SECRETS) s = s.split(x).join('…');
  return s.replace(/\b[0-9a-f]{32}\b/gi, '…').replace(/accounts\/[^/\s"']+/g, 'accounts/…');
}
const write = (file, text) => writeFileSync(file, scrub(text));

/*
 * WHAT IS KNOWN NOT TO WORK, by the step's name: found by this run, written
 * down where the rest of what isn't built is written down, and left failing
 * here so the report keeps saying it. A known failure doesn't fail the run.
 * One that starts working does, until its line is taken off this list.
 */
const KNOWN = {};

const results = [];
const t0 = Date.now();
const secs = (ms) => `${Math.round(ms / 100) / 10}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Stop extends Error {}

/** One step: said as it finishes, with how long it took. A thrown Error is the step failing, in its own words. */
async function step(name, fn) {
  const at = Date.now();
  try {
    const said = scrub((await fn()) || '');
    if (KNOWN[name]) {
      results.push({ name, ok: false, said: `this was on the list of what is known not to work, and it worked (${said}). Take it off KNOWN in scripts/first-run.cjs.`, ms: Date.now() - at });
      console.log(`✗ ${name} — worked, and is still listed as known not to (${secs(Date.now() - at)})`);
      return true;
    }
    results.push({ name, ok: true, said, ms: Date.now() - at });
    console.log(`✓ ${name}${said ? ' — ' + said : ''} (${secs(Date.now() - at)})`);
    return true;
  } catch (e) {
    const why = scrub(e && e.message ? e.message : String(e));
    if (KNOWN[name]) {
      results.push({ name, ok: 'known', said: `${why}. Known: ${KNOWN[name]}`, ms: Date.now() - at });
      console.log(`✗ ${name} — ${why} (known: ${KNOWN[name]}) (${secs(Date.now() - at)})`);
      return false;
    }
    results.push({ name, ok: false, said: why, ms: Date.now() - at });
    console.log(`✗ ${name} — ${why} (${secs(Date.now() - at)})`);
    return false;
  }
}
/** A step that can't run because one it needs failed: said, and counted as not run. */
function skip(name, why) {
  results.push({ name, ok: null, said: why, ms: 0 });
  console.log(`· ${name} — not run: ${why}`);
}

function db() {
  const dir = '.wrangler/state/v3/d1/miniflare-D1DatabaseObject';
  const files = readdirSync(dir).filter((f) => f.endsWith('.sqlite'));
  if (!files.length) throw new Error('no local database: has the dev server been asked for a page yet?');
  return new DatabaseSync(path.join(dir, files[0]), { readOnly: true });
}
/* The app is writing to the same file. A read that lands on a write is tried again, not reported as the product failing. */
function reading(fn) {
  for (let i = 0; ; i++) {
    const d = db();
    try { return fn(d); } catch (e) { if (i > 40 || !/locked|busy/i.test(String(e && e.message))) throw e; } finally { d.close(); }
    execFileSync('sleep', ['0.25']);
  }
}
const one = (sql, ...args) => reading((d) => d.prepare(sql).get(...args));
const all = (sql, ...args) => reading((d) => d.prepare(sql).all(...args));

/** Wait until `look` answers something, saying each change of `say` on the way. */
async function until(look, { every = 2000, limit = 600000, say } = {}) {
  const started = Date.now();
  let last;
  for (;;) {
    const got = await look();
    if (say) {
      const now = say();
      if (now && now !== last) { console.log(`    ${secs(Date.now() - started).padStart(7)}  ${scrub(now)}`); last = now; }
    }
    if (got) return got;
    if (Date.now() - started > limit) throw new Error(`still waiting after ${Math.round(limit / 60000)} minutes${last ? `; it last said "${last}"` : ''}`);
    await sleep(every);
  }
}

const probe = (file, entries, stream) =>
  execFileSync('ffprobe', ['-v', 'error', ...(stream ? ['-select_streams', stream] : []), '-show_entries', entries, '-of', 'default=noprint_wrappers=1:nokey=1', file], { encoding: 'utf8' }).trim();

/** A rendered file, read back: it has a picture and sound, it is as long as was promised, and it isn't one frame held. Keeps four frames of it. */
function readFile(file, name, promisedS) {
  const dur = Number(probe(file, 'format=duration'));
  const video = probe(file, 'stream=codec_name,width,height', 'v:0').split('\n').join(' ');
  const audio = probe(file, 'stream=codec_name', 'a:0');
  if (!video) throw new Error('the file has no picture in it');
  if (!audio) throw new Error('the file has no sound in it');
  if (!(dur > 1)) throw new Error(`the file is ${dur} seconds long`);
  if (promisedS && Math.abs(dur - promisedS) > 1.5) throw new Error(`the file is ${dur.toFixed(1)}s and ${promisedS}s was promised`);
  const frames = [];
  for (let i = 0; i < 4; i++) {
    const t = (dur * (i + 0.5)) / 4;
    const png = path.join(OUT, `${name}-${i + 1}.png`);
    execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=960:-2', png]);
    frames.push(execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 }));
  }
  let moved = 0;
  for (let i = 1; i < frames.length; i++) {
    let sum = 0;
    for (let k = 0; k < frames[i].length; k++) sum += Math.abs(frames[i][k] - frames[0][k]);
    moved = Math.max(moved, sum / frames[i].length);
  }
  if (moved < 1) throw new Error('four frames across the file are the same picture');
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const mean = Number((/mean_volume: (-?[\d.]+) dB/.exec(r.stderr) || [])[1]);
  if (!(mean > -60)) throw new Error(`the file's sound is silence (${mean} dB)`);
  return `${dur.toFixed(1)}s, ${video}, ${audio}, sound at ${mean} dB`;
}

/** The sample: the voice over colour bars, as an mp4. */
function makeSample() {
  const wav = path.join(OUT, 'said.wav');
  const text = SAID.join(' ');
  const has = (bin) => spawnSync('which', [bin]).status === 0;
  /* A recording to use in place of the synthetic voice, for a machine with no synthesiser: the words check then only holds if it says the same script. */
  if (process.env.FIRST_RUN_WAV) execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', process.env.FIRST_RUN_WAV, wav]);
  else if (has('espeak-ng')) execFileSync('espeak-ng', ['-v', 'en-gb', '-s', '150', '-w', wav, text]);
  else if (has('flite')) execFileSync('flite', ['-t', text, '-o', wav]);
  else throw new Error('neither espeak-ng nor flite is installed to speak the sample');
  const mp4 = path.join(OUT, 'sample.mp4');
  execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25', '-i', wav, '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-movflags', '+faststart', mp4]);
  return { mp4, wav, seconds: Number(probe(mp4, 'format=duration')) };
}

async function main() {
  const { chromium } = require('playwright');
  const { chromeOptions } = require('./chrome.cjs');

  /* ── before anything: is this the real thing? ─────────────────────────── */
  let sample;
  const ready = await step('the app answers, and the sample is made', async () => {
    const h = await fetch(`${BASE}/api/health`).then((r) => r.status).catch(() => 0);
    if (h !== 200) throw new Error(`no dev server at ${BASE}`);
    sample = makeSample();
    return `${sample.seconds.toFixed(0)} seconds of speech over a moving test picture`;
  });
  if (!ready) throw new Stop();

  const browser = await chromium.launch(chromeOptions());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(`${new URL(page.url()).pathname}: ${e.message}`));

  /* ═══ THE CUT ROOM: a video in, a cut out ═══════════════════════════════ */
  console.log('\n── a video in, a cut out');
  let source;
  const uploaded = await step('upload a video with a sentence, from the front door', async () => {
    await page.goto(BASE + '/', { waitUntil: 'load' });
    const file = page.locator('input[type="file"]').first();
    if (!(await file.count())) throw new Error('the front door has nowhere to choose a file');
    await file.setInputFiles(sample.mp4);
    await page.waitForTimeout(1500);
    const say = page.locator('textarea').first();
    if (await say.count()) await say.fill(SENTENCE);
    const run = page.locator('button:has-text("Run it")').first();
    if (!(await run.count())) throw new Error('there is no "Run it" to press');
    await run.click();
    /* A video made by this run: a database that has been used before has other people's first tries in it. */
    try {
      source = await until(() => one('SELECT id, title, r2_key FROM sources WHERE created_at >= ? ORDER BY created_at DESC LIMIT 1', t0), { limit: 90000 });
    } catch {
      await page.screenshot({ path: path.join(OUT, 'upload-went-nowhere.png'), fullPage: true });
      const said = (await page.locator('body').innerText()).split('\n').map((x) => x.trim()).filter((x) => x.length > 20).slice(0, 4).join(' / ');
      throw new Error(`chose the file, pressed Run it, and no video was created. The page says: ${said.slice(0, 260)}`);
    }
    return `it is "${source.title}"`;
  });

  let read = false;
  if (!uploaded) skip('the video is read', 'nothing was uploaded');
  else {
    read = await step('the video is read: speech to words, by the real model', async () => {
      const state = () => one('SELECT transcript_state AS s FROM sources WHERE id=?', source.id).s;
      const job = () => one("SELECT state, stage_label, error FROM jobs WHERE ref_id=? AND type='transcribe' ORDER BY created_at DESC LIMIT 1", source.id);
      await until(() => ['ready', 'failed'].includes(state()) || (job() && job().state === 'failed'), {
        limit: 12 * 60000,
        say: () => { const j = job(); return j ? `${j.state}${j.stage_label ? ': ' + j.stage_label : ''}` : state(); },
      });
      if (state() !== 'ready') throw new Error(`it ended "${state()}": ${(job() && job().error) || 'no reason was written down'}`);
      const segs = all('SELECT text, words FROM segments WHERE source_id=? ORDER BY idx', source.id);
      const text = segs.map((s) => s.text).join(' ');
      write(path.join(OUT, 'transcript.txt'), text + '\n');
      if (segs.length < 3) throw new Error(`only ${segs.length} lines came back for a minute of speech`);
      const heard = EXPECT.filter((w) => text.toLowerCase().includes(w));
      if (heard.length < 3) throw new Error(`the words don't look like what was said: heard ${heard.length} of ${EXPECT.length} expected words. It begins "${text.slice(0, 120)}"`);
      const timed = segs.filter((s) => { try { return JSON.parse(s.words || '[]').length > 0; } catch { return false; } }).length;
      if (!timed) throw new Error('no line has word timings, and every cut is made from word timings');
      /* How the real transcript is punctuated. src/context.ts reads where a clip starts off the full stops, and says
         nothing for a transcript with fewer than one in 25 words; this is the only place a real one is looked at. */
      const words = segs.flatMap((s) => { try { return JSON.parse(s.words || '[]'); } catch { return []; } });
      const stops = words.filter((w) => /[.!?…]["'”’)\]]*$/.test(String(w.w || '').trim())).length;
      return `${segs.length} lines, ${heard.length} of ${EXPECT.length} expected words heard, ${timed} lines with word timings; ${words.length} words, ${stops} of them end a sentence${stops ? ` (one in ${Math.round(words.length / stops)})` : ''}`;
    });
  }

  if (!read) for (const n of ['moments are laid down in it', 'the editing copy, the poster and the sound are made', 'a cut is made from the sentence', 'the cut renders to a file']) skip(n, 'the video was not read');
  else {
    /* Reading lays moments down by rule, with no score and no reason (src/moments.ts): the reasons come from
       a pass. This step used to demand a reason here, the instant the first moment existed, before any pass
       had run, and was listed as a known failure for two days on that account. Whether a pass's reason
       reaches these moments is asked below, after one has run. */
    await step('moments are laid down in it when it is read', async () => {
      const n = () => one('SELECT COUNT(*) AS n FROM v2_clips WHERE source_id=?', source.id).n;
      await until(() => n() > 0, { limit: 5 * 60000, say: () => `${n()} moments` });
      return `${n()} moments`;
    });

    await step('the editing copy, the poster and the sound are made, on the render machine', async () => {
      const row = () => one('SELECT proxy_r2_key AS copy, poster_r2_key AS poster, sound_r2_key AS sound FROM sources WHERE id=?', source.id);
      const job = () => one("SELECT state, error FROM jobs WHERE ref_id=? AND type='proxy' ORDER BY created_at DESC LIMIT 1", source.id);
      await until(() => row().copy || (job() && job().state === 'failed'), { limit: 6 * 60000, say: () => (job() ? `the job is ${job().state}` : 'no job yet') });
      const r = row();
      if (!r.copy) throw new Error(`no editing copy: ${(job() && job().error) || 'no reason was written down'}`);
      const missing = [!r.poster && 'no poster', !r.sound && 'no sound measured'].filter(Boolean);
      if (missing.length) throw new Error(`the editing copy is made, with ${missing.join(' and ')}`);
      const sound = await fetch(`${BASE}/media/${r.sound}`).then((x) => x.json()).catch(() => null);
      if (!sound || !(sound.seconds > 1)) throw new Error('the sound was named on the video and can\'t be read back');
      return `copy, poster, and ${Math.round(sound.seconds)}s of loudness, pitch and fingerprint`;
    });

    let project;
    const cut = await step('a cut is made from the sentence', async () => {
      project = await until(() => one('SELECT id, title, runtime_s FROM v2_projects WHERE source_id=? ORDER BY created_at DESC LIMIT 1', source.id), { limit: 3 * 60000 });
      const res = await page.goto(`${BASE}/p/${project.id}/cut`, { waitUntil: 'load' });
      if (res.status() !== 200) throw new Error(`the cut's page answered ${res.status()}`);
      /* The sentence is carried out as a pass, and the pass is what says it happened. A cut of one
         video keeps its decisions as cut lines; a cut from the library keeps them as rules. Either is the sentence having done something. */
      const pass = await until(() => one('SELECT instruction, result FROM passes WHERE project_id=? ORDER BY created_at DESC LIMIT 1', project.id), { limit: 4 * 60000 }).catch(() => null);
      await page.reload({ waitUntil: 'load' });
      await page.waitForTimeout(800);
      const lines = await page.locator('.blk').count();
      const rules = one('SELECT COUNT(*) AS n FROM rules WHERE project_id=?', project.id).n;
      await page.screenshot({ path: path.join(OUT, 'cut.png') });
      if (!lines) throw new Error('the cut has no lines in it');
      if (!pass) throw new Error(`the cut has ${lines} lines and nothing was done with the sentence: no pass was recorded`);
      /* The sample was written to have parts where someone is working something out, which is what the sentence asks
         for. On 11 Dec the scorer ran out of room and this said "no matches" and passed (src/score.ts, SCORE_ROOM). */
      if (/^no matches/.test(pass.result)) throw new Error(`the pass says "${pass.result}" about a video written to have what the sentence asks for`);
      const text = await page.locator('body').innerText();
      const runtime = (/The cut\s+(\d+:\d\d)/.exec(text) || [])[1];
      const whole = Math.round(sample.seconds);
      const cutS = runtime ? Number(runtime.split(':')[0]) * 60 + Number(runtime.split(':')[1]) : null;
      if (cutS !== null && cutS >= whole - 1 && !rules) throw new Error(`the pass says "${pass.result}" and the cut is still the whole video (${runtime})`);
      return `"${project.title}": the pass says "${pass.result}"; ${lines} lines on the page, ${runtime || 'no length shown'} of ${whole}s${rules ? `, ${rules} rule${rules === 1 ? '' : 's'}` : ''}`;
    });

    if (cut) {
      /* The pass that made the cut found moments and gave each a reason. Do those reach the library's moments for
         this video (saveClips: "the pass annotates the span"), so Highlights and a later cut see them? */
      await step('the pass leaves its reasons on the library\'s moments', async () => {
        const rows = all('SELECT quote, why, score, origin FROM v2_clips WHERE source_id=? ORDER BY start_ms', source.id);
        write(path.join(OUT, 'moments.txt'), rows.map((r) => `${r.score === null ? '-' : r.score}  [${r.origin}] ${r.quote}\n     ${r.why || '(no reason)'}`).join('\n') + '\n');
        const reasoned = rows.filter((r) => (r.why || '').trim()).length;
        const call = one("SELECT COUNT(*) AS n FROM model_calls WHERE work='score' AND at >= ?", t0).n;
        if (!call) throw new Error(`${rows.length} moments, and no model call was recorded for finding them`);
        if (!reasoned) throw new Error(`${rows.length} moments (${rows.map((r) => r.origin).join(', ')}) and none says why it is one (invariant 3: reasons, not scores)`);
        return `${rows.length} moments, ${reasoned} with a reason`;
      });
    }
    /* THE CUT'S CONVERSATION IN WORDS (src/cut-chat.ts), on the real model: a question is answered as it is written, kept beside the
       passes, and any quote of the cut in it is either in the cut word for word or said not to be. */
    if (!cut) skip('a question about the cut is answered in words', 'there is no cut');
    else {
      await step('a question about the cut is answered in words as it is written, by the real model, and kept', async () => {
        const t = Date.now();
        const res = await page.request.post(`${BASE}/api/projects/${project.id}/chat`, { data: { text: 'what do you think of how it opens?' }, timeout: 120000 });
        const type = res.headers()['content-type'] || '';
        const body = await res.text();
        if (!type.includes('text/event-stream')) throw new Error(`it answered ${res.status()} ${type.split(';')[0]}, not a stream: ${body.slice(0, 160)}`);
        const events = body.split('\n\n').filter((e) => e.startsWith('data: ')).map((e) => JSON.parse(e.slice(6)));
        const bad = events.find((e) => e.error);
        if (bad) throw new Error(`the stream said: ${bad.error}`);
        const pieces = events.filter((e) => typeof e.t === 'string');
        const text = pieces.map((e) => e.t).join('');
        if (pieces.length < 3 || text.trim().length < 20) throw new Error(`${pieces.length} pieces, "${text.slice(0, 120)}"`);
        if (Date.now() - t > 60000) throw new Error(`a reply of ${text.length} characters took ${secs(Date.now() - t)}`);
        await until(() => one("SELECT COUNT(*) AS n FROM cut_talk WHERE project_id=? AND who='story'", project.id).n > 0, { limit: 15000, say: () => 'not kept yet' });
        const flagged = /word for word in this cut/.test(text);
        return `${secs(Date.now() - t)}: ${pieces.length} pieces, ${text.length} characters, kept${flagged ? '; a quote not in the cut was said not to be' : ''}`;
      });
      /* And a change typed in the same box still runs as a pass. */
      await step('a change typed in the cut\'s box still goes to a pass, not to words', async () => {
        const res = await page.request.post(`${BASE}/api/projects/${project.id}/chat`, { data: { text: 'cut the bits where I repeat myself' } });
        const out = await res.json().catch(() => ({}));
        if (!out.change) throw new Error(`it answered ${res.status()} ${JSON.stringify(out).slice(0, 160)}`);
        return 'handed back to run as a pass';
      });
    }
    /* THE SHORTS DOOR (src/door.ts, src/door-run.ts): the same video in the front door with nothing typed, read by the real
       model, and its page goes once to its shorts at the best ten, with Make these. */
    await step('a video put in the front door with nothing typed opens, once read, on its best shorts', async () => {
      const t1 = Date.now();
      await page.goto(BASE + '/', { waitUntil: 'load' });
      await page.locator('input[type="file"]').first().setInputFiles(sample.mp4);
      await page.waitForTimeout(800);
      const says = await page.locator('#doorSays').innerText().catch(() => '');
      if (!/ten best shorts/.test(says)) throw new Error(`the line under the box says "${says}"`);
      await page.locator('button:has-text("Run it")').first().click();
      const s2 = await until(() => one('SELECT id, door FROM sources WHERE created_at >= ? ORDER BY created_at DESC LIMIT 1', t1), { limit: 90000 });
      if (s2.door !== 'shorts') throw new Error(`the video came in marked "${s2.door}"`);
      await until(() => /^shorts:/.test(one('SELECT door FROM sources WHERE id=?', s2.id).door || ''), { limit: 12 * 60000, say: () => one('SELECT transcript_state AS s, door FROM sources WHERE id=?', s2.id).s });
      await page.goto(`${BASE}/sources/${s2.id}`, { waitUntil: 'load' });
      const at = new URL(page.url());
      if (!/^\/p\/[^/]+\/shorts$/.test(at.pathname) || at.searchParams.get('count') !== '10') throw new Error(`the video's page went to ${at.pathname}${at.search}`);
      const make = await page.locator('.shorts-make-all').innerText().catch(() => '');
      await page.goto(`${BASE}/sources/${s2.id}`, { waitUntil: 'load' });
      if (!/^\/sources\//.test(new URL(page.url()).pathname)) throw new Error('it went to the shorts a second time');
      return `${secs(Date.now() - t1)}: read, opened on its shorts once; ${make || 'no shortlist to make (the sample has no line that stands alone)'}`;
    });

    if (!cut) skip('the cut renders to a file', 'there is no cut');
    else {
      await step('the cut renders to a file with picture and sound', async () => {
        const res = await page.request.post(`${BASE}/api/renders`, { data: { projectId: project.id, format: 'mp4_720', aspect: '16:9' } });
        if (res.status() >= 400) throw new Error(`asking for a render answered ${res.status()}: ${(await res.text()).slice(0, 200)}`);
        const row = () => one('SELECT state, r2_key, duration_s, error FROM renders WHERE project_id=? ORDER BY created_at DESC LIMIT 1', project.id);
        await until(() => row() && !['queued', 'running'].includes(row().state), { limit: 8 * 60000, say: () => (row() ? row().state : 'no render yet') });
        if (row().state !== 'ready') throw new Error(`the render ended "${row().state}": ${row().error || 'no reason was written down'}`);
        const file = path.join(OUT, 'cut.mp4');
        writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${row().r2_key}`)).arrayBuffer()));
        return readFile(file, 'cut', row().duration_s);
      });

      /* "Make a short" on a line of the cut. It answered 500 for any line inside a moment the library already had
         (fixed 11 Dec, src/projects.ts momentForLine), and nothing here had ever pressed it: the fixture's presses
         stop at the answer, and only this run has the machine that renders. The longest line still in the cut. */
      await step('a short is made from a line of the cut, by the render machine', async () => {
        await page.goto(`${BASE}/p/${project.id}/cut`, { waitUntil: 'load' });
        const line = await page.evaluate(() => {
          const rows = [...document.querySelectorAll('.blk[data-block][data-struck="0"]')].map((b) => ({ id: b.getAttribute('data-block'), ms: Number(b.getAttribute('data-ms')) || 0 }));
          return rows.sort((a, b) => b.ms - a.ms)[0] || null;
        });
        if (!line) throw new Error('the cut has no line left in it to make a short from');
        const res = await page.request.post(`${BASE}/api/projects/${project.id}/blocks/short`, { data: { block: line.id } });
        const said = await res.json().catch(() => ({}));
        if (res.status() >= 400) throw new Error(`asking for a short of a ${(line.ms / 1000).toFixed(1)}s line answered ${res.status()}: ${said.error || 'nothing was said'}`);
        const row = () => one('SELECT state, r2_key, duration_s, error FROM renders WHERE id=?', said.renderId);
        await until(() => row() && !['queued', 'running'].includes(row().state), { limit: 8 * 60000, say: () => (row() ? row().state : 'no render yet') });
        if (row().state !== 'ready') throw new Error(`the short ended "${row().state}": ${row().error || 'no reason was written down'}`);
        const from = one('SELECT origin, start_ms, end_ms FROM v2_clips WHERE id=?', said.clipId);
        const file = path.join(OUT, 'short.mp4');
        writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${row().r2_key}`)).arrayBuffer()));
        return `${readFile(file, 'short', row().duration_s)}; from ${from.origin === 'clipping' ? 'the line itself' : `the moment the line is in (${((from.end_ms - from.start_ms) / 1000).toFixed(1)}s, laid down by "${from.origin}")`}`;
      });
    }
  }

  /* ═══ ASK THE FOOTAGE (src/ask.ts): the search and the judge, for real ═══
   * "Ask it anything about your footage, and it answers with the lines,
   * timed." One question the sample answers and one it doesn't, through the
   * route the room's conversation uses. The first proves the search found
   * the moment and the real judge said it backs the question; the second
   * that "nothing says that" is reached, which is the half a judge that
   * agrees with everything would fail. */
  console.log('\n── a question asked of the footage');
  if (!read) for (const n of ['a question the footage answers', 'a question the footage is near', 'a question nothing in it answers']) skip(n, 'the video was not read');
  else {
    const asked = async (q) => {
      const t = Date.now();
      const res = await page.request.post(`${BASE}/api/ask`, { data: { q }, timeout: 240000 });
      if (res.status() >= 400) throw new Error(`asking answered ${res.status()}: ${(await res.text()).slice(0, 200)}`);
      const a = await res.json();
      write(path.join(OUT, `ask-${q.replace(/[^a-z]+/gi, '-').toLowerCase().slice(0, 30)}.json`), JSON.stringify(a, null, 2));
      if (a.unchecked) throw new Error(`the judge could not be reached: "${a.lead}"`);
      return { a, took: secs(Date.now() - t) };
    };
    await step('a question the footage answers comes back with its own line, timed, by the real judge', async () => {
      const { a, took } = await asked('Has the passport arrived?');
      if (!a.lines.length) throw new Error(`"${a.lead}" Found by ${a.how}; nearby: ${a.nearby.map((l) => `"${l.quote.slice(0, 60)}"`).join(' ') || 'nothing'}`);
      const hit = a.lines.find((l) => /passport/i.test(l.quote));
      if (!hit) throw new Error(`it answered with ${a.lines.length} line(s) and none mentions the passport: ${a.lines.map((l) => `"${l.quote.slice(0, 60)}"`).join(' ')}`);
      if (!/^\d+:\d\d/.test(hit.atLabel || '')) throw new Error(`the line has no time on it: ${JSON.stringify(hit.atLabel)}`);
      return `"${a.lead}" Found by ${a.how} in ${took}: at ${hit.atLabel}, "${(hit.line || hit.quote).slice(0, 90)}"${a.lines.length > 1 ? `, and ${a.lines.length - 1} more` : ''}${a.nearby.length ? `; ${a.nearby.length} kept apart as nearby` : ''}`;
    });
    /* The near miss: the footage talks about the van ("the van is booked for nine") and never says what it costs.
       The search will find that line; a judge that agrees with whatever it is shown would answer with it. */
    await step('a question the footage is near and does not answer is not answered with the near line', async () => {
      const { a, took } = await asked('How much does the van cost?');
      if (a.lines.length) throw new Error(`it answered with ${a.lines.map((l) => `"${l.quote.slice(0, 80)}"`).join(' ')}`);
      if (!/^Nothing in your footage/.test(a.lead)) throw new Error(`it said "${a.lead}"`);
      return `"${a.lead}" Found by ${a.how} in ${took}; ${a.nearby.length} kept apart as nearby${a.nearby.length ? `: "${a.nearby[0].quote.slice(0, 70)}"` : ''}`;
    });
    await step('a question nothing in it answers says so, and offers no line as an answer', async () => {
      const { a, took } = await asked('What did the doctor say about my knee?');
      if (a.lines.length) throw new Error(`it answered a question the footage doesn't: ${a.lines.map((l) => `"${l.quote.slice(0, 70)}"`).join(' ')}`);
      if (!/^Nothing in your footage/.test(a.lead)) throw new Error(`it said "${a.lead}"`);
      return `"${a.lead}" in ${took}${a.nearby.length ? ` (${a.nearby.length} nearby, kept apart)` : ''}`;
    });
  }

  /* ═══ THE FILM ROOM: a script in, a film out ════════════════════════════ */
  console.log('\n── a script in, a film out');
  let film;
  const started = await step('a film from a pasted script', async () => {
    const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'The kettle', claim: '', script: FILM }, maxRedirects: 0 });
    film = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
    if (!film) throw new Error(`the form answered ${made.status()} and went nowhere`);
    const plan = JSON.parse(one('SELECT plan FROM film_plans WHERE project_id=?', film).plan);
    const shots = plan.sections.flatMap((s) => s.blocks.map((b, i) => ({ at: `${s.id}:${i}`, kind: b.picture.kind, what: b.picture.what })));
    film = { id: film, shots };
    const kinds = {};
    for (const s of shots) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
    return `${plan.sections.length} scenes, ${shots.length} shots (${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')})`;
  });

  if (!started) for (const n of ['a shot is made a generated picture', 'Fill the film', 'its depth is read', 'a line is recorded', 'the film renders to a file']) skip(n, 'no film was started');
  else {
    const last = film.shots[film.shots.length - 1];
    await step('one shot is chosen to be a generated picture', async () => {
      const res = await page.request.post(`${BASE}/p/${film.id}/film/shot`, { form: { at: last.at, kind: 'gen', what: 'A kettle alone in an empty kitchen, morning light' }, maxRedirects: 0 });
      if (res.status() >= 400) throw new Error(`changing the shot answered ${res.status()}`);
      const html = await (await page.request.get(`${BASE}/p/${film.id}/film/shot?at=${encodeURIComponent(last.at)}`)).text();
      if (!/Generate it|Generating|being made/.test(html)) throw new Error('the shot\'s page doesn\'t offer to generate it: ' + ((/(A picture can[^<]{0,160}|needs a paid plan[^<]{0,120}|key in Settings[^<]{0,120})/.exec(html) || ['no reason found on the page'])[0]));
      return 'its page offers to generate it';
    });

    /* A PICTURE FROM NASA'S LIBRARY (src/stock-nasa.ts) on the film's first shot: searched for, used, copied into
       storage with its credit, and in the film that renders below. The library is somebody else's machine: when
       this runner can't reach it the step is skipped and says so, because that is no fault of anything here. */
    const NASA = 'https://images-api.nasa.gov/search?q=kettle&media_type=image&page_size=1';
    const reached = await fetch(NASA, { signal: AbortSignal.timeout(15000) }).then((r) => r.ok).catch(() => false);
    if (!reached) skip('a shot is given a picture from NASA\'s library', 'NASA\'s library could not be reached from this runner');
    else
      await step('a shot is given a picture from NASA\'s library, copied in with its credit', async () => {
        const first = film.shots[0];
        const html = await (await page.request.get(`${BASE}/p/${film.id}/film/shot?at=${encodeURIComponent(first.at)}&stock=${encodeURIComponent('kitchen')}`, { timeout: 60000 })).text();
        const ids = [...html.matchAll(/name="id" value="([^"]+)"/g)].map((m) => m[1]);
        if (!ids.length) throw new Error('the search for "kitchen" offered nothing: ' + ((/role="status"[^>]*>([^<]+)</.exec(html) || [])[1] || 'no reason on the page'));
        const res = await page.request.post(`${BASE}/p/${film.id}/film/shot/stock`, { form: { at: first.at, id: ids[0], stock: 'kitchen' }, maxRedirects: 0, timeout: 90000 });
        const back = String(res.headers()['location'] || '');
        if (/stockwhy=/.test(back)) throw new Error(`using the first of ${ids.length} came back with "${(/stockwhy=([a-z]+)/.exec(back) || [])[1]}"`);
        const [section, block] = first.at.split(':');
        const row = one('SELECT r2_key, mime, credit, from_url, licence, note FROM film_clips WHERE project_id=? AND section=? AND block=? AND off=0 ORDER BY created_at DESC LIMIT 1', film.id, section, Number(block));
        if (!row) throw new Error('nothing was put on the shot');
        if (!/^NASA/.test(row.credit || '') || !/^https:\/\/images\.nasa\.gov\/details\//.test(row.from_url || '') || !row.licence) throw new Error(`the row beside the file says credit "${row.credit}", from "${row.from_url}", terms "${row.licence}"`);
        const got = await fetch(`${BASE}/media/${row.r2_key}`);
        const bytes = Buffer.from(await got.arrayBuffer());
        if (got.status !== 200 || bytes.length < 2000) throw new Error(`the copied file answers ${got.status} with ${bytes.length} bytes`);
        writeFileSync(path.join(OUT, `stock.${row.mime === 'image/png' ? 'png' : 'jpg'}`), bytes);
        const shot = await (await page.request.get(`${BASE}/p/${film.id}/film/shot?at=${encodeURIComponent(first.at)}`)).text();
        if (!shot.includes(`Credit: ${row.credit}`)) throw new Error('the shot\'s page doesn\'t say whose the picture is');
        return `${ids.length} offered; "${row.note}" copied in (${Math.round(bytes.length / 1024)} KB, ${row.mime}), credited to ${row.credit}`;
      });

    /* FILM FROM THE INTERNET ARCHIVE (src/stock-archive.ts), on a film of its own so nothing below is moved by it:
       searched for from the shot's page, used, the item read again by its id with its licence, and its MP4 copied
       in whole. The Archive is somebody else's machine: when this runner can't reach it the step is skipped. */
    const ARCHIVE = 'https://archive.org/advancedsearch.php?q=prelinger&fl[]=identifier&rows=1&output=json';
    const archiveUp = await fetch(ARCHIVE, { signal: AbortSignal.timeout(15000) }).then((r) => r.ok).catch(() => false);
    if (!archiveUp) skip('a shot is given a clip from the Internet Archive', 'the Internet Archive could not be reached from this runner');
    else
      await step('a shot is given a clip from the Internet Archive, public domain or CC, copied in with its licence', async () => {
        const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'From the Archive', claim: '', script: 'The car of the future was going to drive itself.' }, maxRedirects: 0 });
        const fid = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
        if (!fid) throw new Error(`the form answered ${made.status()} and went nowhere`);
        const at = 's1:0', q = 'car of the future';
        const html = await (await page.request.get(`${BASE}/p/${fid}/film/shot?at=${encodeURIComponent(at)}&stock=${encodeURIComponent(q)}`, { timeout: 60000 })).text();
        const ids = [...html.matchAll(/name="aid" value="([^"]+)"/g)].map((m) => m[1]);
        if (!ids.length) {
          const part = html.slice(html.indexOf('id="archive"'));
          throw new Error(`the search for "${q}" offered nothing from the Archive: ` + ((/role="status"[^>]*>([^<]+)</.exec(part) || /<div style="margin-top:6px;[^"]*">([^<]+)</.exec(part) || [])[1] || 'no section on the page'));
        }
        const tried = [];
        /* Up to six: the Archive often offers items whose every MP4 is too big, and three of those in a row failed the run for the Archive's reasons. */
        for (const aid of ids.slice(0, 6)) {
          const res = await page.request.post(`${BASE}/p/${fid}/film/shot/archive`, { form: { at, aid, stock: q }, maxRedirects: 0, timeout: 150000 });
          const why = (/stockwhy=([a-z]+)/.exec(String(res.headers()['location'] || '')) || [])[1];
          if (!why) break;
          tried.push(`${aid}: ${why}`);
        }
        const row = one("SELECT r2_key, mime, credit, from_url, licence, note FROM film_clips WHERE project_id=? AND section='s1' AND block=0 AND off=0 ORDER BY created_at DESC LIMIT 1", fid);
        if (!row) throw new Error(`nothing was put on the shot (${tried.join('; ') || 'no reason'})`);
        if (!/^https:\/\/archive\.org\/details\//.test(row.from_url || '') || !/^(Public domain|CC BY [\d.]+) \(https:\/\/creativecommons\.org\//.test(row.licence || '') || !/^Internet Archive · /.test(row.note || '')) throw new Error(`the row beside the file says from "${row.from_url}", licence "${row.licence}", note "${row.note}"`);
        const got = await fetch(`${BASE}/media/${row.r2_key}`);
        const bytes = Buffer.from(await got.arrayBuffer());
        if (got.status !== 200 || bytes.length < 50000 || row.mime !== 'video/mp4') throw new Error(`the copied file answers ${got.status} with ${bytes.length} bytes as ${row.mime}`);
        const file = path.join(OUT, 'archive.mp4');
        writeFileSync(file, bytes);
        const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim());
        if (!(dur > 1)) throw new Error(`the copied file doesn't play: ${dur}s`);
        return `${ids.length} offered${tried.length ? ` (${tried.join('; ')})` : ''}; "${row.note}" copied in, ${Math.round(bytes.length / 1048576)} MB, ${Math.round(dur)}s, ${row.licence.split(' (')[0]}, credited to ${row.credit}`;
      });

    /* AN OLD FILM GONE THROUGH SHOT BY SHOT (src/film-reels.ts, container/shots.mjs): a film from the Archive copied in whole,
       its shots found by the real machine, one of them put on a shot, and the page saying so. A small Prelinger film,
       asked for by its id, so the search's order isn't what this is testing. */
    if (!archiveUp) skip('an old film is gone through shot by shot', 'the Internet Archive could not be reached from this runner');
    else
      await step('an old film is gone through shot by shot, and one of its shots is used', async () => {
        const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'Shot by shot', claim: '', script: 'The car of the future was going to drive itself.' }, maxRedirects: 0 });
        const fid = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
        if (!fid) throw new Error(`the form answered ${made.status()} and went nowhere`);
        const at = 's1:0', tried = [];
        const html = await (await page.request.get(`${BASE}/p/${fid}/film/shot?at=${encodeURIComponent(at)}&stock=${encodeURIComponent('car of the future')}`, { timeout: 60000 })).text();
        let row = null;
        for (const aid of [...html.matchAll(/name="aid" value="([^"]+)"/g)].map((m) => m[1]).slice(0, 6)) {
          const res = await page.request.post(`${BASE}/p/${fid}/film/reel`, { form: { at, aid, stock: '' }, maxRedirects: 0, timeout: 60000 });
          const to = String(res.headers()['location'] || ''), id = (/reel\?id=([^&]+)/.exec(to) || [])[1];
          if (!id) { tried.push(`${aid}: ${(/stockwhy=([a-z]+)/.exec(to) || [])[1] || res.status()}`); continue; }
          const now = () => one('SELECT title, shots, why, seconds, bytes FROM film_reels WHERE id=?', id);
          await until(() => now().shots || now().why, { limit: 10 * 60000, say: () => 'going through it' });
          if (now().why) { tried.push(`${aid}: ${now().why}`); continue; }
          row = { id, ...now() };
          break;
        }
        if (!row) throw new Error(`no film was gone through (${tried.join('; ') || 'the search offered none'})`);
        const shots = JSON.parse(row.shots);
        if (shots.length < 3) throw new Error(`"${row.title}", ${row.seconds}s long, was found to have ${shots.length} shots`);
        await page.goto(`${BASE}/p/${fid}/film/reel?id=${row.id}&at=${encodeURIComponent(at)}`, { waitUntil: 'load' });
        await page.waitForFunction(() => { const i = document.querySelector('.reel-play img'); return i && i.complete && i.naturalWidth > 100; }, null, { timeout: 20000 });
        await page.screenshot({ path: path.join(OUT, 'reel.png') });
        await page.click('form[action$="/film/reel/use"] button');
        await page.waitForLoadState('load');
        const clip = one("SELECT start_ms, dur_ms, licence, reel_id FROM film_clips WHERE project_id=? AND off=0", fid);
        if (!clip || clip.reel_id !== row.id || !(clip.dur_ms > clip.start_ms) || !/^(Public domain|CC BY)/.test(clip.licence || '')) throw new Error(`the clip on the shot is ${JSON.stringify(clip)}`);
        return `"${row.title}": ${shots.length} shots in ${Math.round(row.seconds)}s of film (${Math.round(row.bytes / 1048576)} MB); one used, ${(clip.start_ms / 1000).toFixed(1)}s to ${(clip.dur_ms / 1000).toFixed(1)}s`;
      });

    /* THE SPEED RAMP (src/film-ramp.ts) on the first shot, whose line says "Eleven days": taken the way a person
       takes it, from the scene's "Ways to tell it". The render below then has to draw it, frame by frame, from the
       function it is sent; the two frames kept from inside the shot are what a person would look at. */
    let ramped = null;
    await step('a shot is told as a speed ramp, from the stretch of time its line names', async () => {
      const first = film.shots[0];
      const res = await page.request.post(`${BASE}/p/${film.id}/film/tell`, { form: { at: first.at, way: 'ramp', on: '1' }, maxRedirects: 0 });
      if (res.status() >= 400) throw new Error(`taking the way answered ${res.status()}`);
      await page.goto(`${BASE}/p/${film.id}/film`, { waitUntil: 'load' });
      const shots = await page.evaluate(() => JSON.parse(document.getElementById('film-play').textContent).shots.map((s) => ({ at: s.section + ':' + (s.shot - 1), startS: s.startS, dur: s.dur, ramp: s.ramp || null, look: s.look })));
      const sh = shots.find((s) => s.at === first.at);
      if (!sh || !sh.ramp) throw new Error(`the first shot plays with no ramp: the scene offers ${JSON.stringify((await (await page.request.get(`${BASE}/p/${film.id}/film/scenes`)).text()).match(/data-way="[a-z]+"/g) || [])}`);
      ramped = sh;
      return `${Math.round(sh.ramp.span / 86400)} days raced through in a ${sh.dur}s shot, over a ${sh.look}`;
    });

    await step('Fill the film: drawings by the real model, and the picture by the real maker', async () => {
      const res = await page.request.post(`${BASE}/p/${film.id}/film/fill`, { form: {}, maxRedirects: 0 });
      if (res.status() >= 400) throw new Error(`Fill answered ${res.status()}`);
      const rows = () => all('SELECT section, block, state, why, model, picture FROM film_drawings WHERE project_id=? ORDER BY created_at', film.id);
      const busy = () => rows().filter((r) => !['done', 'failed'].includes(r.state)).length;
      await until(() => rows().length > 0 && busy() === 0, { limit: 8 * 60000, say: () => { const r = rows(); return `${r.filter((x) => x.state === 'done').length} done, ${r.filter((x) => x.state === 'failed').length} failed, ${busy()} under way`; } });
      const r = rows();
      const done = r.filter((x) => x.state === 'done'), failed = r.filter((x) => x.state === 'failed');
      const pictures = done.filter((x) => x.picture);
      for (const p of pictures.slice(0, 2)) {
        const bytes = Buffer.from(await (await fetch(`${BASE}/media/${p.picture}`)).arrayBuffer());
        writeFileSync(path.join(OUT, `picture-${p.section}-${p.block}.${p.picture.split('.').pop()}`), bytes);
      }
      await page.goto(`${BASE}/p/${film.id}/film`, { waitUntil: 'load' });
      await page.screenshot({ path: path.join(OUT, 'film.png'), fullPage: true });
      if (failed.length) throw new Error(`${done.length} made and ${failed.length} failed. The first said: "${failed[0].why}"`);
      if (!pictures.length) throw new Error(`${done.length} drawings made, and no generated picture among them`);
      return `${done.length - pictures.length} drawings (${[...new Set(done.map((x) => x.model).filter(Boolean))].join(', ')}), ${pictures.length} generated picture`;
    });

    await step('the generated picture is given parallax, and its depth is read by the real model', async () => {
      const res = await page.request.post(`${BASE}/p/${film.id}/film/shot`, { form: { at: last.at, move: 'parallax' }, maxRedirects: 0 });
      if (res.status() >= 400) throw new Error(`changing the camera answered ${res.status()}`);
      const [section, block] = last.at.split(':');
      const row = () => one("SELECT depth, depth_why, depth_at FROM film_drawings WHERE project_id=? AND section=? AND block=? AND state='done' AND picture IS NOT NULL ORDER BY created_at DESC LIMIT 1", film.id, section, Number(block));
      if (!row()) throw new Error('the shot has no generated picture to read');
      await until(() => row().depth || row().depth_why, { limit: 5 * 60000, say: () => (row().depth_at ? 'reading' : 'not asked for') });
      if (!row().depth) throw new Error(`no depth: ${row().depth_why}`);
      const png = Buffer.from(await (await fetch(`${BASE}/media/${row().depth}`)).arrayBuffer());
      writeFileSync(path.join(OUT, 'depth.png'), png);
      if (png.length < 2000 || png.readUInt32BE(0) !== 0x89504e47) throw new Error('what was kept as its depth isn\'t a picture');
      return `a ${png.readUInt32BE(16)}×${png.readUInt32BE(20)} depth picture`;
    });

    await step('a line is recorded, and measured', async () => {
      const wav = path.join(OUT, 'take.wav');
      execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-i', sample.wav, '-t', '4', '-ar', '48000', wav]);
      const first = film.shots[0].at;
      const res = await fetch(`${BASE}/api/films/${film.id}/takes?line=${encodeURIComponent(first)}`, { method: 'POST', headers: { 'content-type': 'audio/wav', 'x-duration-ms': '4000' }, body: readFileSync(wav) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`the booth answered ${res.status}: ${body.error || ''}`);
      const job = () => one("SELECT state, error FROM jobs WHERE type='take' AND created_at >= ? ORDER BY created_at DESC LIMIT 1", t0);
      await until(() => job() && !['queued', 'running'].includes(job().state), { limit: 3 * 60000, say: () => (job() ? `measuring: ${job().state}` : '') });
      if (job().state === 'failed') throw new Error(`the take was kept, and measuring it failed: ${job().error}`);
      return `kept, and its measuring is ${job().state}`;
    });

    await step('the film renders to a file with picture and sound', async () => {
      const res = await page.request.post(`${BASE}/p/${film.id}/film/render`, { form: {}, maxRedirects: 0 });
      if (res.status() >= 400) throw new Error(`Render the film answered ${res.status()}`);
      const row = () => one("SELECT state, r2_key, duration_s, promised_s, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1", film.id);
      await until(() => row() && !['queued', 'running'].includes(row().state), { limit: 8 * 60000, say: () => (row() ? row().state : 'no render yet') });
      if (row().state !== 'ready') throw new Error(`the render ended "${row().state}": ${row().error || 'no reason was written down'}`);
      const file = path.join(OUT, 'film.mp4');
      writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${row().r2_key}`)).arrayBuffer()));
      const read = readFile(file, 'film', row().promised_s || row().duration_s);
      if (!ramped) return read;
      /* The ramp, as the file has it: a frame while the clock races and one after it stops. They have to differ,
         and the racing frame has to differ from itself a moment later (streaks and a clock that move). */
      const grab = (t, name) => {
        execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=960:-2', path.join(OUT, name)]);
        return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
      };
      const differ = (a, b) => { let n = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (Math.abs(a[i] - b[i]) > 12) n++; return n; };
      const racing = grab(ramped.startS + 1, 'film-ramp-racing.png'), later = grab(ramped.startS + 1.5, 'film-ramp-racing-2.png'), held = grab(ramped.startS + ramped.dur * 0.9, 'film-ramp-held.png');
      if (!differ(racing, later)) throw new Error('half a second apart inside the ramp, the file shows the same frame: nothing is racing');
      if (!differ(racing, held)) throw new Error('the ramp looks the same racing as it does stopped');
      return `${read}; the ramp moves (${differ(racing, later)} of 5184 points changed in half a second) and stops differently (${differ(racing, held)})`;
    });
  }

  /* ═══ A MONTAGE (src/film-montage.ts): three stills from NASA's library on one shot, cut on a beat ═══
   * Its own small film, so the one above keeps its drawing. Three pictures are used on the shot, the montage is
   * taken on the shot's page with both boxes ticked, and the film is rendered. Inside the file, the middle of
   * each third of the shot has to be a different picture, and the first moments of a cut have to differ from its
   * middle (the tear). The frames are kept. Skipped when the library can't be reached. */
  console.log('\n── a montage of stock pictures');
  const nasaUp = await fetch('https://images-api.nasa.gov/search?q=apollo&media_type=image&page_size=1', { signal: AbortSignal.timeout(15000) }).then((r) => r.ok).catch(() => false);
  if (!nasaUp) skip('a montage of three pictures from NASA\'s library renders, cut on the bars of a track', 'NASA\'s library could not be reached from this runner');
  else
    await step('a montage of three pictures from NASA\'s library renders, cut on the bars of a track the machine listened to', async () => {
      const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'Apollo', claim: '', script: 'They went to the Moon and came back.' }, maxRedirects: 0 });
      const id = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
      if (!id) throw new Error(`the form answered ${made.status()} and went nowhere`);
      const at = 's1:0';
      const html = await (await page.request.get(`${BASE}/p/${id}/film/shot?at=${at}&stock=${encodeURIComponent('apollo 11 moon')}`, { timeout: 60000 })).text();
      const ids = [...html.matchAll(/name="id" value="([^"]+)"/g)].map((m) => m[1]);
      if (ids.length < 3) throw new Error(`the search offered ${ids.length} pictures and a montage of three was wanted`);
      for (const pid of ids.slice(0, 3)) {
        const res = await page.request.post(`${BASE}/p/${id}/film/shot/stock`, { form: { at, id: pid, stock: '' }, maxRedirects: 0, timeout: 90000 });
        const back = String(res.headers()['location'] || '');
        if (/stockwhy=/.test(back)) throw new Error(`using "${pid}" came back with "${(/stockwhy=([a-z]+)/.exec(back) || [])[1]}"`);
      }
      /* MUSIC WITH A BEAT (src/film-tempo.ts, container/tempo.mjs): a click at 120 a minute, its first at a quarter of a
         second, made here so its answer is known. Put under the film, the render machine has to hear 120 and the
         montage, ticked to cut on the music, has to change picture on its bar lines. */
      const click = path.join(OUT, 'click-120.mp3');
      execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', "aevalsrc='0.6*sin(2*PI*880*t)*exp(-30*mod(t-0.25+0.5,0.5))*gt(t,0.2)':d=30:s=44100", '-c:a', 'libmp3lame', '-b:a', '128k', click]);
      const up = await page.request.post(`${BASE}/api/films/${id}/music`, { headers: { 'content-type': 'audio/mpeg', 'x-file-name': 'click-120.mp3', 'x-duration-ms': '30000' }, data: readFileSync(click) });
      if (up.status() !== 200) throw new Error(`the track wasn't taken: ${up.status()} ${(await up.text()).slice(0, 120)}`);
      const track = () => one('SELECT bpm, beat_s, tempo_none, tempo_why FROM film_music WHERE project_id=? AND off=0 ORDER BY created_at DESC LIMIT 1', id);
      await until(() => track() && (track().bpm !== null || track().tempo_none || track().tempo_why), { limit: 3 * 60000, say: () => 'listening for its beat' });
      const heard = track();
      if (heard.bpm === null) throw new Error(`the track's beat wasn't found: ${heard.tempo_why || 'no steady beat, it says, in a click at 120 a minute'}`);
      if (Math.abs(heard.bpm - 120) > 1 || Math.min(Math.abs(heard.beat_s - 0.25), Math.abs(heard.beat_s - 0.25 - 0.5), Math.abs(heard.beat_s + 0.5 - 0.25)) > 0.04) throw new Error(`a click at 120 a minute, first at 0.25s, was heard as ${heard.bpm} a minute, first at ${heard.beat_s}s`);
      const take = await page.request.post(`${BASE}/p/${id}/film/shot`, { form: { at, device: 'montage', montage_glitch: '1', montage_count: '1', montage_music: '1', montage_beeps: '1' }, maxRedirects: 0 });
      if (!/saved=1/.test(String(take.headers()['location'] || ''))) throw new Error(`taking the montage went to ${take.headers()['location']}`);
      await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load' });
      const sh = await page.evaluate(() => JSON.parse(document.getElementById('film-play').textContent).shots[0]);
      if (!sh.montage || sh.montage.cuts.length !== 3) throw new Error(`the shot plays ${sh.montage ? sh.montage.cuts.length + ' cuts' : 'no montage'}`);
      const edges = sh.montage.edges || [];
      /* Every cut after the first is on a bar line: two seconds apart at 120 a minute, from the first beat. */
      const off = (t) => { const d = (((sh.startS + t - heard.beat_s) % 2) + 2) % 2; return Math.min(d, 2 - d); };
      if (edges.length !== 3 || edges.slice(1).some((t) => off(t) > 0.06)) throw new Error(`the cuts begin at ${JSON.stringify(edges)}s, and the bars of what was heard are every 2s from ${heard.beat_s}s`);
      /* This step compares the file's frames with their sources, so the house look (src/house.ts), which lays light and grain over every frame, is switched off for it. The film step above renders with it on. */
      await page.request.post(`${BASE}/p/${id}/film/wide/house`, { form: { on: '0' }, maxRedirects: 0 });
      const res = await page.request.post(`${BASE}/p/${id}/film/render`, { form: {}, maxRedirects: 0 });
      if (res.status() >= 400) throw new Error(`Render the film answered ${res.status()}`);
      const row = () => one("SELECT state, r2_key, duration_s, promised_s, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1", id);
      await until(() => row() && !['queued', 'running'].includes(row().state), { limit: 8 * 60000, say: () => (row() ? row().state : 'no render yet') });
      if (row().state !== 'ready') throw new Error(`the render ended "${row().state}": ${row().error || 'no reason was written down'}`);
      const file = path.join(OUT, 'montage.mp4');
      writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${row().r2_key}`)).arrayBuffer()));
      const grab = (t, name) => {
        if (name) execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=960:-2', path.join(OUT, name)]);
        return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
      };
      const differ = (a, b) => { let n = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (Math.abs(a[i] - b[i]) > 12) n++; return n; };
      /* The middle of each cut, by where the cuts begin. */
      const ends = [...edges.slice(1), sh.dur];
      const mids = [0, 1, 2].map((k) => grab(sh.startS + (edges[k] + ends[k]) / 2, `montage-${k + 1}.png`));
      const d12 = differ(mids[0], mids[1]), d23 = differ(mids[1], mids[2]);
      if (d12 < 200 || d23 < 200) throw new Error(`the middles of the three cuts are nearly the same picture (${d12} and ${d23} of 5184 points differ)`);
      const torn = differ(grab(sh.startS + edges[1] + 0.1, 'montage-torn.png'), mids[1]);
      if (!torn) throw new Error('a cut looks the same arriving as it does settled: nothing was torn');
      /* And the file changes picture at the bar line: a quarter of a second before it is the first picture, half a second after is the second. */
      const before = differ(grab(sh.startS + edges[1] - 0.25), mids[0]), after = differ(grab(sh.startS + edges[1] + 0.5), mids[1]);
      if (before > 300 || after > 300) throw new Error(`around the bar line at ${edges[1]}s the file isn't on the first picture and then the second (${before} and ${after} of 5184 points off)`);
      /* THE TELEMETRY BEEPS: a 1 kHz tone as each cut lands. The click under it is at 880 Hz on every beat, so the
         beep's band is measured at a cut and half a second later, on the next beat, where the click is and no beep. */
      const bandDb = (t) => {
        const r = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-ss', String(Math.max(0, t)), '-t', '0.09', '-i', file, '-af', 'bandpass=f=1000:width_type=q:w=30,bandpass=f=1000:width_type=q:w=30,volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
        return Number((/mean_volume: (-?[\d.]+) dB/.exec(r.stderr || '') || [])[1] ?? -99);
      };
      const beepsAt = edges.map((t) => bandDb(sh.startS + t + 0.005));
      const clickAt = bandDb(sh.startS + edges[1] + 0.505);
      if (beepsAt.some((db) => !(db > clickAt + 10))) throw new Error(`the beeps at the cuts (${beepsAt.map((x) => x.toFixed(1)).join(', ')} dB at 1 kHz) aren't well above a beat with no cut (${clickAt.toFixed(1)} dB)`);
      /* And the dot, top right, lit red as a cut lands and out after: read from the file's own pixels where the frame puts it. */
      const dotAt = (t) => {
        const px = execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=960:540,crop=6:6:897:61', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 20 });
        let r = 0, g = 0; for (let i = 0; i < px.length; i += 3) { r += px[i]; g += px[i + 1]; }
        return { r: r / (px.length / 3), g: g / (px.length / 3) };
      };
      const lit = dotAt(sh.startS + edges[1] + 0.06), out = dotAt(sh.startS + edges[1] + 0.6);
      if (!(lit.r > 170 && lit.r - lit.g > 70)) throw new Error(`the telemetry dot isn't lit red as the second cut lands (red ${lit.r.toFixed(0)}, green ${lit.g.toFixed(0)})`);
      if (out.r - out.g > 40) throw new Error(`the telemetry dot is still red half a second into the cut (red ${out.r.toFixed(0)}, green ${out.g.toFixed(0)})`);
      return `the track was heard as ${heard.bpm} a minute, first beat at ${heard.beat_s}s; ${sh.dur}s shot cut at ${edges.slice(1).join('s and ')}s, on its bars; a beep at each cut (${beepsAt.map((x) => x.toFixed(1)).join(', ')} dB at 1 kHz, a beat with no cut ${clickAt.toFixed(1)} dB) and the dot lit as it lands; the cuts differ (${d12}, ${d23} of 5184 points) and a cut arrives torn (${torn}); credited to ${[...new Set(sh.montage.cuts.map((c) => c.credit))].join(', ')}`;
    });

  /* ═══ VIDEO FROM NASA'S LIBRARY (src/stock-nasa.ts): a clip copied onto a shot, and rendered ═══
   * Its own small film. The shot's page is searched for video, the first clip offered is used, its start is moved
   * off the head of the file, and the film is rendered: the shot has to be moving footage, credited to NASA. */
  console.log('\n── video from a stock library');
  if (!nasaUp) skip('a clip from NASA\'s library is copied onto a shot and renders', 'NASA\'s library could not be reached from this runner');
  else
    await step('a clip from NASA\'s library is copied onto a shot, credited, and plays in the rendered film', async () => {
      const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'Liftoff', claim: '', script: 'The rocket left the pad that morning.' }, maxRedirects: 0 });
      const id = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
      if (!id) throw new Error(`the form answered ${made.status()} and went nowhere`);
      const at = 's1:0';
      const q = 'apollo 11 launch';
      const html = await (await page.request.get(`${BASE}/p/${id}/film/shot?at=${at}&stock=${encodeURIComponent(q)}`, { timeout: 60000 })).text();
      const vids = [...html.matchAll(/name="vid" value="([^"]+)"/g)].map((m) => m[1]);
      if (!vids.length) throw new Error(`the search for "${q}" offered no video: ` + ((/id="stock-video"[\s\S]{0,400}?<div[^>]*>([^<]+)</.exec(html) || [])[1] || 'the page says nothing of video'));
      const left = (/(\d+) (?:was|were) left out for being too long/.exec(html) || [])[1] || '0';
      const res = await page.request.post(`${BASE}/p/${id}/film/shot/stock/video`, { form: { at, vid: vids[0], stock: q }, maxRedirects: 0, timeout: 180000 });
      const back = String(res.headers()['location'] || '');
      if (/stockwhy=/.test(back)) throw new Error(`using the first of ${vids.length} came back with "${(/stockwhy=([a-z]+)/.exec(back) || [])[1]}"`);
      const row = one('SELECT r2_key, mime, credit, from_url, licence, note FROM film_clips WHERE project_id=? AND off=0 ORDER BY created_at DESC LIMIT 1', id);
      if (!row) throw new Error('nothing was put on the shot');
      if (row.mime !== 'video/mp4' || !/^NASA/.test(row.credit || '') || !/^https:\/\/images\.nasa\.gov\/details\//.test(row.from_url || '') || !row.licence) throw new Error(`the row beside the file says ${row.mime}, credit "${row.credit}", from "${row.from_url}", terms "${row.licence}"`);
      /* The copy is whole: storage has as many bytes as the library says the file has. */
      const kept = await fetch(`${BASE}/media/${row.r2_key}`, { headers: { range: 'bytes=0-11' } });
      const total = Number((/\/(\d+)$/.exec(kept.headers.get('content-range') || '') || [])[1]);
      const head = Buffer.from(await kept.arrayBuffer());
      if (kept.status !== 206 || !(total > 100000) || head.subarray(4, 8).toString('latin1') !== 'ftyp') throw new Error(`the copied file answers ${kept.status}, ${total} bytes, beginning ${JSON.stringify(head.subarray(4, 8).toString('latin1'))}`);
      /* Start it ten seconds in, past whatever card the file opens on. */
      const moved = await page.request.post(`${BASE}/p/${id}/film/shot/clip/start`, { form: { at, start: '10' }, maxRedirects: 0 });
      if (moved.status() >= 400) throw new Error(`moving its start answered ${moved.status()}`);
      await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load' });
      const sh = await page.evaluate(() => JSON.parse(document.getElementById('film-play').textContent).shots[0]);
      if (sh.look !== 'clip' || sh.by !== `Credit: ${row.credit}` || !/stock library/.test(sh.label || '')) throw new Error(`the shot plays as ${sh.look}, labelled "${sh.label}", by "${sh.by}"`);
      /* This step compares the file's frames with their sources, so the house look (src/house.ts), which lays light and grain over every frame, is switched off for it. The film step above renders with it on. */
      await page.request.post(`${BASE}/p/${id}/film/wide/house`, { form: { on: '0' }, maxRedirects: 0 });
      const ren = await page.request.post(`${BASE}/p/${id}/film/render`, { form: {}, maxRedirects: 0 });
      if (ren.status() >= 400) throw new Error(`Render the film answered ${ren.status()}`);
      const done = () => one("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1", id);
      await until(() => done() && !['queued', 'running'].includes(done().state), { limit: 8 * 60000, say: () => (done() ? done().state : 'no render yet') });
      if (done().state !== 'ready') throw new Error(`the render ended "${done().state}": ${done().error || 'no reason was written down'}`);
      const file = path.join(OUT, 'stock-video.mp4');
      writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${done().r2_key}`)).arrayBuffer()));
      const grab = (t, name) => {
        execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=960:-2', path.join(OUT, name)]);
        return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
      };
      const a = grab(sh.startS + 0.4, 'stock-video-1.png'), b = grab(sh.startS + sh.dur - 0.4, 'stock-video-2.png');
      /* It is a picture, not a black or flat frame; and it moves between the shot's two ends. */
      const spread = (f) => { let lo = 255, hi = 0; for (const v of f) { if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };
      let moving = 0;
      for (let i = 0; i < Math.min(a.length, b.length); i++) if (Math.abs(a[i] - b[i]) > 12) moving++;
      if (spread(a) < 40) throw new Error(`the shot's first frame is nearly one flat tone (a spread of ${spread(a)} of 255)`);
      if (!moving) throw new Error('the shot is the same frame at both ends: the clip isn\'t playing');
      return `${vids.length} offered, ${left} left out as too long; "${row.note}" copied in (${(total / 1048576).toFixed(1)} MB), credited to ${row.credit}; in the file it moves (${moving} of 5184 points differ across ${sh.dur}s)`;
    });

  /* ═══ VIDEO IN A MONTAGE (src/film-montage.ts, since 18 Dec) ═══
   * The same film: a picture is added to the shot that has NASA's clip, before it, and the shot is told as a
   * montage of the two. The file has to hold the picture still for its cut and play the clip, moving, for the
   * other, from where the clip comes in, with the montage's number over both. */
  if (!nasaUp) skip('a montage of a picture and a video renders, the video playing in its cut', 'NASA\'s library could not be reached from this runner');
  else
    await step('a montage of a picture and a video renders, the picture held for its cut and the video playing in its own', async () => {
      const film = one("SELECT project_id FROM film_clips WHERE mime = 'video/mp4' AND credit IS NOT NULL ORDER BY created_at DESC LIMIT 1");
      if (!film) throw new Error('there is no film with a clip from the library to add to');
      const id = film.project_id, at = 's1:0';
      /* A picture made here, a grid of colours, so it is easy to tell from the clip. */
      const pic = path.join(OUT, 'grid.png');
      execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360', '-frames:v', '1', pic]);
      const up = await page.request.post(`${BASE}/api/films/${id}/clips?at=${at}`, { headers: { 'content-type': 'image/png' }, data: readFileSync(pic) });
      if (up.status() !== 200) throw new Error(`the picture wasn't taken: ${up.status()}`);
      /* Put first, so the picture is the first cut and the clip the second. */
      const clips = all("SELECT id, mime FROM film_clips WHERE project_id=? AND off=0 ORDER BY created_at", id);
      const still = clips.filter((c) => c.mime === 'image/png').pop();
      const moved = await page.request.post(`${BASE}/p/${id}/film/shot/clip/move`, { form: { at, clip: still.id, to: 'earlier' }, maxRedirects: 0 });
      if (moved.status() >= 400) throw new Error(`moving the picture earlier answered ${moved.status()}`);
      const take = await page.request.post(`${BASE}/p/${id}/film/shot`, { form: { at, device: 'montage', montage_count: '1' }, maxRedirects: 0 });
      if (!/saved=1/.test(String(take.headers()['location'] || ''))) throw new Error(`taking the montage went to ${take.headers()['location']}`);
      await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load' });
      const sh = await page.evaluate(() => JSON.parse(document.getElementById('film-play').textContent).shots[0]);
      const cuts = sh.montage ? sh.montage.cuts : [];
      if (cuts.length !== 2 || cuts[0].video || !cuts[1].video) throw new Error(`the shot plays ${JSON.stringify(cuts.map((c) => (c.video ? 'video' : 'picture')))}, not a picture then a video`);
      /* This step compares the file's frames with their sources, so the house look (src/house.ts), which lays light and grain over every frame, is switched off for it. The film step above renders with it on. */
      await page.request.post(`${BASE}/p/${id}/film/wide/house`, { form: { on: '0' }, maxRedirects: 0 });
      const res = await page.request.post(`${BASE}/p/${id}/film/render`, { form: {}, maxRedirects: 0 });
      if (res.status() >= 400) throw new Error(`Render the film answered ${res.status()}`);
      const row = () => one("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1", id);
      await until(() => row() && !['queued', 'running'].includes(row().state), { limit: 8 * 60000, say: () => (row() ? row().state : 'no render yet') });
      if (row().state !== 'ready') throw new Error(`the render ended "${row().state}": ${row().error || 'no reason was written down'}`);
      const file = path.join(OUT, 'video-montage.mp4');
      writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${row().r2_key}`)).arrayBuffer()));
      const grab = (t, name) => {
        if (name) execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=960:-2', path.join(OUT, name)]);
        return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
      };
      const differ = (a, b) => { let n = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (Math.abs(a[i] - b[i]) > 12) n++; return n; };
      const half = sh.dur / 2;
      /* The picture's cut holds still once the film's opening fade from black is over (DISSOLVE_S, 0.8 s). */
      const p1 = grab(sh.startS + 0.9, 'video-montage-1.png'), p2 = grab(sh.startS + half - 0.2);
      const still2 = differ(p1, p2);
      if (still2 > 150) throw new Error(`the picture's cut changes as it holds (${still2} of 5184 points)`);
      /* The video's cut is the clip itself, from where it comes in: its frame half a second into the cut is the
         clip's own frame half a second after its start, give or take the number and the credit drawn over it. */
      const vid = one("SELECT r2_key, start_ms FROM film_clips WHERE project_id=? AND off=0 AND mime='video/mp4' ORDER BY created_at DESC LIMIT 1", id);
      const src = path.join(OUT, 'video-montage-source.mp4');
      writeFileSync(src, Buffer.from(await (await fetch(`${BASE}/media/${vid.r2_key}`)).arrayBuffer()));
      const from = Math.max(0, Number(vid.start_ms) || 0) / 1000;
      const own = (t) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', src, '-frames:v', '1', '-vf', 'scale=96:54:force_original_aspect_ratio=increase,crop=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
      const v1 = grab(sh.startS + half + 0.5, 'video-montage-2.png');
      const same = differ(v1, own(from + 0.5)), wrong = differ(v1, own(from + 0.5 + 20));
      const apart = differ(p1, v1);
      if (same > 900) throw new Error(`the video's cut isn't the clip from where it comes in (${same} of 5184 points differ from the clip's own frame at ${(from + 0.5).toFixed(1)}s)`);
      if (apart < 500) throw new Error(`the picture and the video look nearly the same (${apart} of 5184 points differ)`);
      return `a picture then NASA's clip, ${sh.dur}s; the picture holds (${still2} points change); the clip's cut matches the clip at ${(from + 0.5).toFixed(1)}s (${same} of 5184 points off, against ${wrong} for a frame 20s later); picture and clip differ (${apart})`;
    });

  /* ═══ A LINE READ TO CAMERA (src/ui/pages/film-record.ts, since 18 Dec) ═══
   * A take filmed in the booth is sent as video, and the film's shot for that line is the take: the file has to show
   * the take's own picture at the same moment into the shot, and its speech has to be heard there. The take is made
   * here, a test pattern with the sample's speech, as webm, the type a browser's recorder makes. */
  console.log('\n── a line read to camera');
  await step('a take filmed in the booth renders as its shot\'s picture, with its own sound as the voice', async () => {
    const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'To camera', claim: '', script: 'The kettle was in a box marked books, and I looked everywhere else first.' }, maxRedirects: 0 });
    const id = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
    if (!id) throw new Error(`the form answered ${made.status()} and went nowhere`);
    const at = 's1:0';
    const take = path.join(OUT, 'filmed-take.webm');
    execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=640x360:rate=30', '-i', sample.wav, '-t', '5', '-map', '0:v', '-map', '1:a', '-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libopus', '-shortest', take]);
    const res = await fetch(`${BASE}/api/films/${id}/takes?line=${encodeURIComponent(at)}`, { method: 'POST', headers: { 'content-type': 'video/webm;codecs=vp8,opus', 'x-duration-ms': '5000', 'x-layout': 'full' }, body: readFileSync(take) });
    if (!res.ok) throw new Error(`the booth answered ${res.status}`);
    const row = one("SELECT r2_key, mime FROM film_takes WHERE project_id=? ORDER BY created_at DESC LIMIT 1", id);
    if (!row || row.mime !== 'video/webm') throw new Error(`the take was kept as ${row && row.mime}, not video/webm`);
    await page.goto(`${BASE}/p/${id}/film`, { waitUntil: 'load' });
    const sh = await page.evaluate(() => JSON.parse(document.getElementById('film-play').textContent).shots[0]);
    if (sh.look !== 'clip' || !sh.clip || sh.clip.src !== `/media/${row.r2_key}` || sh.sound.take !== sh.clip.src) throw new Error(`the line's shot plays ${sh.look} ${JSON.stringify(sh.clip)}, not the take`);
    /* This step compares the file's frames with their sources, so the house look (src/house.ts), which lays light and grain over every frame, is switched off for it. The film step above renders with it on. */
    await page.request.post(`${BASE}/p/${id}/film/wide/house`, { form: { on: '0' }, maxRedirects: 0 });
    const r = await page.request.post(`${BASE}/p/${id}/film/render`, { form: {}, maxRedirects: 0 });
    if (r.status() >= 400) throw new Error(`Render the film answered ${r.status()}`);
    const ren = () => one("SELECT state, r2_key, error FROM renders WHERE project_id=? AND kind='film' ORDER BY created_at DESC LIMIT 1", id);
    await until(() => ren() && !['queued', 'running'].includes(ren().state), { limit: 8 * 60000, say: () => (ren() ? ren().state : 'no render yet') });
    if (ren().state !== 'ready') throw new Error(`the render ended "${ren().state}": ${ren().error || 'no reason was written down'}`);
    const file = path.join(OUT, 'filmed.mp4');
    writeFileSync(file, Buffer.from(await (await fetch(`${BASE}/media/${ren().r2_key}`)).arrayBuffer()));
    const frame = (src, t, name) => {
      if (name) execFileSync('ffmpeg', ['-nostdin', '-y', '-v', 'error', '-ss', String(t), '-i', src, '-frames:v', '1', '-vf', 'scale=960:-2', path.join(OUT, name)]);
      return execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(t), '-i', src, '-frames:v', '1', '-vf', 'scale=96:54:force_original_aspect_ratio=increase,crop=96:54', '-f', 'rawvideo', '-pix_fmt', 'gray', '-'], { maxBuffer: 1 << 24 });
    };
    const differ = (a, b) => { let n = 0; for (let i = 0; i < Math.min(a.length, b.length); i++) if (Math.abs(a[i] - b[i]) > 12) n++; return n; };
    /* Past the film's opening fade from black (0.8 s), and inside the shot. */
    const t = Math.min(sh.dur - 0.3, 1.5);
    if (t < 0.9) throw new Error(`the shot is ${sh.dur}s, too short to look at past the opening fade`);
    const inFilm = frame(file, sh.startS + t, 'filmed-1.png'), own = frame(take, t), black = Buffer.alloc(inFilm.length, 16);
    const same = differ(inFilm, own), dark = differ(inFilm, black);
    if (same > 900) throw new Error(`the shot isn't the take: ${same} of 5184 points differ from the take's own frame ${t.toFixed(1)}s in`);
    if (dark < 2000) throw new Error('the shot is nearly black');
    /* Its sound: the take's speech, heard in the shot, not silence. */
    const vol = String(spawnSync('ffmpeg', ['-nostdin', '-v', 'info', '-ss', String(sh.startS + 0.3), '-t', String(Math.max(0.5, sh.dur - 0.6)), '-i', file, '-vn', '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr || '');
    const mean = Number((/mean_volume: (-?[\d.]+) dB/.exec(vol) || [])[1]);
    if (!(mean > -45)) throw new Error(`the shot is quiet (${mean} dB): the take's voice isn't heard`);
    /* In the corner, by the booth's own form: the render boxes the take at the top right, 30% of the width at 4:3 with a
       2-pixel edge and a margin of 2.2% (container/render.mjs), over the shot's own picture. Inside the box is the take;
       the frame as a whole is not. */
    const moved = await page.request.post(`${BASE}/p/${id}/film/booth/layout`, { form: { line: at, layout: 'corner' }, maxRedirects: 0 });
    if (moved.status() !== 303) throw new Error(`the layout form answered ${moved.status()}`);
    if (one("SELECT layout FROM film_takes WHERE project_id=? ORDER BY created_at DESC LIMIT 1", id).layout !== 'corner') throw new Error('the take still does not sit in the corner');
    const before = ren().r2_key;
    const r2 = await page.request.post(`${BASE}/p/${id}/film/render`, { form: {}, maxRedirects: 0 });
    if (r2.status() >= 400) throw new Error(`Render the film answered ${r2.status()} the second time`);
    await until(() => ren() && ren().r2_key !== before && !['queued', 'running'].includes(ren().state), { limit: 8 * 60000, say: () => (ren() ? ren().state : 'no render yet') });
    if (ren().state !== 'ready') throw new Error(`the corner render ended "${ren().state}": ${ren().error || 'no reason was written down'}`);
    const cfile = path.join(OUT, 'filmed-corner.mp4');
    writeFileSync(cfile, Buffer.from(await (await fetch(`${BASE}/media/${ren().r2_key}`)).arrayBuffer()));
    const gray = (src, at, vf) => execFileSync('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(at), '-i', src, '-frames:v', '1', '-vf', vf + ',format=gray', '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 });
    frame(cfile, sh.startS + t, 'filmed-corner.png');
    const box = gray(cfile, sh.startS + t, 'scale=1920:1080,crop=576:432:1300:44,scale=96:72');
    const ownBox = gray(take, t, 'scale=576:432:force_original_aspect_ratio=increase,crop=576:432,scale=96:72');
    const inBox = differ(box, ownBox), whole = differ(frame(cfile, sh.startS + t), own);
    if (inBox > 6912 * 0.15) throw new Error(`the corner isn't the take: ${inBox} of 6912 points differ inside the box`);
    if (whole < 1500) throw new Error(`the corner render is the take full frame again (${whole} of 5184 points off)`);
    return `full frame: the take (${same} of 5184 off at ${t.toFixed(1)}s), heard at ${mean.toFixed(1)} dB; in the corner: the box is the take (${inBox} of 6912 off), the frame is the shot's picture (${whole} of 5184 off the take)`;
  });

  /* ═══ A SCRIPT READ FOR CLAIMS (src/film-claim-read.ts) ═════════════════
   * Sixteen invented lines, eight that claim something in plain words and
   * eight that don't (eval/claim-read.jsonl). Laid out as a film that checks
   * its facts, read by the real model on one press, and counted against
   * their labels. The step fails when the press doesn't read them; how well
   * it read them is reported and gates nothing, because sixteen lines
   * measure nothing and the next model may differ. */
  console.log('\n── a script read for claims');
  await step('a script is read for claims said in plain words, by the real model', async () => {
    const set = readFileSync(path.join(__dirname, '..', 'eval', 'claim-read.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'The river', claim: '', script: set.map((x) => x.line).join('\n\n') }, maxRedirects: 0 });
    const id = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
    if (!id) throw new Error(`the form answered ${made.status()} and went nowhere`);
    await page.request.post(`${BASE}/p/${id}/film/wide/facts`, { form: { on: '1' }, maxRedirects: 0 });
    const before = await (await page.request.get(`${BASE}/p/${id}/film?lens=todo`)).text();
    if (!before.includes(`${set.length} lines haven’t been read.`)) throw new Error('To do doesn\'t say the sixteen lines are unread: ' + ((/\d+ lines? (hasn’t|haven’t) been read\./.exec(before) || ['no count on the page'])[0]));
    const t = Date.now();
    const res = await page.request.post(`${BASE}/p/${id}/film/claims/read`, { form: {}, maxRedirects: 0, timeout: 240000 });
    const back = String(res.headers()['location'] || '');
    const said = (/claimsread=([^&#]+)/.exec(back) || [])[1] || '';
    if (!/^\d+-\d+-\d+$/.test(said)) throw new Error(`the press came back with "${said || res.status()}"`);
    const rows = all('SELECT said, kind, model FROM film_claim_reads WHERE project_id=?', id);
    if (rows.length !== set.length) throw new Error(`${rows.length} of ${set.length} lines were written down as read`);
    const pointed = new Set(rows.filter((r) => r.kind).map((r) => r.said));
    const hit = set.filter((x) => x.claim && pointed.has(x.line)).length, wrong = set.filter((x) => !x.claim && pointed.has(x.line));
    const missed = set.filter((x) => x.claim && !pointed.has(x.line));
    /* And the page lists what it pointed at, each with a reason, and has no more to read. */
    const after = await (await page.request.get(`${BASE}/p/${id}/film?lens=todo&claimsread=${said}`)).text();
    for (const line of pointed) if (!after.includes(`“${line}”`)) throw new Error(`pointed at and not listed: ${line}`);
    if (/been read\./.test(after)) throw new Error('the page still says lines are unread');
    return `${rows.length} lines read in ${secs(Date.now() - t)} by ${scrub(rows[0].model)}: ${hit} of ${set.filter((x) => x.claim).length} plain claims pointed at, ${wrong.length} of ${set.filter((x) => !x.claim).length} others pointed at`
      + (missed.length ? `; missed: ${missed.map((x) => `"${x.line}"`).join(' ')}` : '') + (wrong.length ? `; wrongly: ${wrong.map((x) => `"${x.line}"`).join(' ')}` : '');
  });

  /* THE DIRECTOR (src/film-director.ts), on the real model: a pasted script, directed, every shot decided by a rule of its own. */
  await step('a pasted script is directed: every shot is decided, by the real model, and the conversation says so', async () => {
    const script = ['# The launch', 'On the fourth of October a ball of aluminium went up from Baikonur. It beeped.', 'Newspapers ran the story the next morning under enormous headlines.', '# The reply', 'Engineers in America were told to catch up.', 'They did it in four months, and nobody remembers how close it was.'].join('\n\n');
    const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'The beep', claim: '', script }, maxRedirects: 0 });
    const id = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
    if (!id) throw new Error(`the form answered ${made.status()} and went nowhere`);
    const t = Date.now();
    await page.request.post(`${BASE}/p/${id}/film/direct`, { form: {}, maxRedirects: 0 });
    const job = () => one("SELECT state, error FROM jobs WHERE ref_id=? AND type='stage' ORDER BY created_at DESC LIMIT 1", id);
    await until(() => job() && (job().state === 'ready' || job().state === 'failed'), { limit: 5 * 60000, say: () => (job() ? job().state : 'no job yet') });
    if (job().state !== 'ready') throw new Error(`directing failed: ${job().error || 'no reason written down'}`);
    const rules = all("SELECT rule FROM film_rules WHERE project_id=?", id).map((r) => JSON.parse(r.rule || '{}'));
    const said = one("SELECT text FROM film_talk WHERE project_id=? ORDER BY created_at DESC LIMIT 1", id);
    if (!said || !/^Directed \d+ shots?: /.test(said.text)) throw new Error(`the conversation says "${said ? said.text : 'nothing'}"`);
    const kinds = rules.filter((r) => r.picture).map((r) => r.picture.kind);
    return `${secs(Date.now() - t)}: ${rules.length} rules (${['sketch', 'wanted', 'gen'].map((k) => `${kinds.filter((x) => x === k).length} ${k}`).join(', ')}, ${rules.filter((r) => r.device === 'kinetic').length} as words); "${said.text}"`;
  });

  /* AN ESSAY FROM ONE SENTENCE (src/film-crew-send.ts): laid out with "Then direct it and fill it", the film is directed by the
     real model and the crew goes out after, with no other press. */
  await step('a film laid out with "then direct it and fill it" is directed, then filled, with no other press', async () => {
    const script = ['# The launch', 'On the fourth of October a ball of aluminium went up from Baikonur. It beeped.', 'The sound went round the world on the radio that night.', '# The reply', 'Engineers in America were told to catch up, and the papers said so every morning.'].join('\n\n');
    const t = Date.now();
    const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'The beep, made whole', claim: '', script, make: '1' }, maxRedirects: 0 });
    const id = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
    if (!id) throw new Error(`the form answered ${made.status()} and went nowhere`);
    const stage = () => one("SELECT state, error FROM jobs WHERE ref_id=? AND type='stage' ORDER BY created_at DESC LIMIT 1", id);
    await until(() => stage() && ['ready', 'failed'].includes(stage().state), { limit: 4 * 60000, say: () => (stage() ? stage().state : 'no director') });
    if (stage().state !== 'ready') throw new Error(`directing ended "${stage().state}": ${stage().error || 'no reason'}`);
    const crew = () => one("SELECT (SELECT COUNT(*) FROM jobs WHERE ref_id=? AND type='draw') + (SELECT COUNT(*) FROM jobs j JOIN scout_runs r ON r.id = j.ref_id WHERE r.project_id=? AND j.type='scout') AS n", id, id).n;
    await until(() => crew() > 0, { limit: 60000, say: () => 'the crew was not sent' });
    const drawn = () => one("SELECT COUNT(*) AS n FROM film_drawings WHERE project_id=? AND state='done'", id).n;
    await until(() => drawn() > 0, { limit: 5 * 60000, say: () => `${drawn()} drawn` });
    /* And the crew comes home: every job it was sent with is finished, one way or another, before the run's last check. */
    const out = () => one("SELECT (SELECT COUNT(*) FROM jobs WHERE ref_id=? AND type='draw' AND state IN ('queued','running')) + (SELECT COUNT(*) FROM jobs j JOIN scout_runs r ON r.id = j.ref_id WHERE r.project_id=? AND j.type='scout' AND j.state IN ('queued','running')) AS n", id, id).n;
    await until(() => out() === 0, { limit: 10 * 60000, say: () => `${out()} of the crew still out` });
    return `${secs(Date.now() - t)}: directed, the crew sent (${crew()} job${crew() === 1 ? '' : 's'}) and back, ${drawn()} drawn`;
  });

  /* THE CONVERSATION, STREAMED (src/talk-stream.ts), on the real model: a remark nothing catches is answered in words, in pieces, and kept. */
  await step('a remark to the film is answered as it is written, in pieces, by the real model, and kept in the conversation', async () => {
    const script = ['# The launch', 'On the fourth of October a ball of aluminium went up from Baikonur. It beeped.', '# The reply', 'Engineers in America were told to catch up.'].join('\n\n');
    const made = await page.request.post(`${BASE}/film/new`, { form: { title: 'The beep, talked about', claim: '', script }, maxRedirects: 0 });
    const id = (/\/p\/([^/]+)\/film/.exec(made.headers()['location'] || '') || [])[1];
    if (!id) throw new Error(`the form answered ${made.status()} and went nowhere`);
    const t = Date.now();
    const res = await page.request.post(`${BASE}/p/${id}/film/chat`, { form: { text: 'honestly I am not sure the opening is strong enough, what do you reckon', scope: '' }, timeout: 120000 });
    const type = res.headers()['content-type'] || '';
    const body = await res.text();
    if (!type.includes('text/event-stream')) throw new Error(`it answered ${res.status()} ${type.split(';')[0]}, not a stream: ${body.slice(0, 160)}`);
    const events = body.split('\n\n').filter((e) => e.startsWith('data: ')).map((e) => JSON.parse(e.slice(6)));
    const bad = events.find((e) => e.error);
    if (bad) throw new Error(`the stream said: ${bad.error}`);
    const pieces = events.filter((e) => typeof e.t === 'string');
    const text = pieces.map((e) => e.t).join('');
    if (pieces.length < 3 || text.trim().length < 20) throw new Error(`${pieces.length} pieces, "${text.slice(0, 120)}"`);
    if (/<think>|<\/think>/.test(text)) throw new Error('the model\'s thinking was streamed to the page');
    /* This run has no Claude key, so the reply says the open model answered it (bring your own key). */
    if (!events.some((e) => typeof e.note === 'string' && /open model answered/.test(e.note))) throw new Error('the reply did not say the open model answered it');
    /* A conversation that takes a minute to say a few sentences isn't one: the first try took 250 seconds. */
    if (Date.now() - t > 60000) throw new Error(`a reply of ${text.length} characters took ${secs(Date.now() - t)}`);
    await until(() => one("SELECT COUNT(*) AS n FROM film_talk WHERE project_id=? AND who='you' AND text LIKE 'honestly%'", id).n > 0, { limit: 15000, say: () => 'not kept yet' });
    return `${secs(Date.now() - t)}: ${pieces.length} pieces, ${text.length} characters, kept`;
  });

  /* PODCASTS YOU ADD (src/podcast-feeds.ts): a public show's feed, read off the wire, its transcripts searchable under Highlights → External. Counts only in the log. */
  await step('a podcast\'s feed is added, its published transcripts read, and a line found by what was said', async () => {
    const res = await page.request.post(`${BASE}/podcasts`, { form: { feed: 'https://podcast.darknetdiaries.com' }, maxRedirects: 0, timeout: 120000 });
    const said = decodeURIComponent((/podcast=([^&#]+)/.exec(res.headers()['location'] || '') || [])[1] || '');
    if (!said || ['link', 'unreachable', 'not-a-feed'].includes(said)) throw new Error(`adding the feed came back with "${said || res.status()}"`);
    const n = one('SELECT COUNT(DISTINCT e.id) AS episodes, COUNT(l.id) AS lines FROM podcast_episodes e LEFT JOIN podcast_lines l ON l.episode_id = e.id WHERE e.feed_id=?', said);
    if (!n.lines) throw new Error(`${n.episodes} episodes read and no lines kept`);
    const line = one('SELECT l.text FROM podcast_lines l JOIN podcast_episodes e ON e.id = l.episode_id WHERE e.feed_id=? AND LENGTH(l.text) > 40 LIMIT 1', said);
    const word = (line.text.match(/[A-Za-z]{7,}/) || [''])[0];
    const page2 = await (await page.request.get(`${BASE}/?tab=highlights&who=external&q=${encodeURIComponent(word)}`)).text();
    if (!page2.includes('podcast · ')) throw new Error('a search for a word in a line shows no podcast moment');
    return `${n.episodes} episodes read, ${n.lines} lines; a search for a word in one finds it under External`;
  });

  /* THE LOOP (src/loop.ts), on the real models: a plan, the loop started from its slate, and one round. */
  await step('a plan keeps rival angles alive, and a round prices them again and rewrites the weakest, by the real model', async () => {
    const made = await page.request.post(`${BASE}/api/plans`, { data: { topic: 'why the kettle ended up in the box marked books' }, timeout: 180000 });
    const planId = (await made.json().catch(() => ({}))).planId;
    if (!planId) throw new Error(`the plan answered ${made.status()}`);
    /* Each press queues a job (src/loop-run.ts); it is done when its job is. */
    const go = async () => {
      const res = await page.request.post(`${BASE}/plan/${planId}/loop`, { form: {}, maxRedirects: 0 });
      if (res.status() !== 303) throw new Error(`the press answered ${res.status()}`);
      const at = Date.now();
      for (;;) {
        const j = one("SELECT state, error FROM jobs WHERE ref_id=? AND type='loop' ORDER BY created_at DESC LIMIT 1", planId);
        if (j && j.state === 'ready') return res;
        if (j && j.state === 'failed') throw new Error(`the loop's job failed: ${j.error}`);
        if (Date.now() - at > 600000) throw new Error('the loop\'s job was still running after ten minutes');
        await sleep(3000);
      }
    };
    const t = Date.now();
    const started = await go();
    const live = all('SELECT claim, lead, band FROM plan_angles WHERE plan_id=? AND live=1', planId);
    if (live.length < 2 || live.filter((a) => a.lead).length !== 1) throw new Error(`${live.length} live angles, ${live.filter((a) => a.lead).length} of them the lead`);
    await go();
    const state = one('SELECT round, quiet FROM plan_loops WHERE plan_id=?', planId);
    if (!state || state.round !== 1) throw new Error(`the loop says round ${state && state.round}`);
    const retired = one('SELECT COUNT(*) AS n FROM plan_angles WHERE plan_id=? AND live=0', planId).n;
    const html = await (await page.request.get(`${BASE}/plan/${planId}`)).text();
    if (!/Round 1/.test(html) || !/Yours · /.test(html)) throw new Error('the plan page doesn\'t show the loop at round 1 with yours marked');
    return `${live.length} angles alive, round 1 in ${secs(Date.now() - t)}; ${retired ? 'the weakest was rewritten' : 'no new reading, so nothing was rewritten'}`;
  });

  /* ═══ and nothing broke quietly on the way ══════════════════════════════ */
  console.log('\n── nothing failed quietly');
  await step('no job failed, and none is still running', async () => {
    const jobs = all('SELECT type, state, error FROM jobs WHERE created_at >= ? ORDER BY created_at', t0);
    const failed = jobs.filter((j) => j.state === 'failed');
    const stuck = jobs.filter((j) => ['queued', 'running'].includes(j.state));
    const tally = {};
    for (const j of jobs) tally[`${j.type} ${j.state}`] = (tally[`${j.type} ${j.state}`] || 0) + 1;
    write(path.join(OUT, 'jobs.txt'), Object.entries(tally).map(([k, n]) => `${n}  ${k}`).join('\n') + '\n' + failed.map((j) => `FAILED ${j.type}: ${j.error}`).join('\n') + '\n');
    if (failed.length) throw new Error(`${failed.length} failed: ${failed.slice(0, 3).map((j) => `${j.type} (${(j.error || '').slice(0, 100)})`).join('; ')}`);
    if (stuck.length) throw new Error(`${stuck.length} still under way after everything else finished: ${[...new Set(stuck.map((j) => j.type))].join(', ')}`);
    return `${jobs.length} jobs, every one finished`;
  });
  await step('no page threw an error', async () => {
    if (pageErrors.length) throw new Error(pageErrors.slice(0, 3).join(' | '));
    return '';
  });
  await step('what the run cost is on file', async () => {
    const calls = all('SELECT work, model, COUNT(*) AS n, SUM(cost_usd) AS usd FROM model_calls WHERE at >= ? GROUP BY work, model ORDER BY usd DESC', t0);
    write(path.join(OUT, 'model-calls.txt'), calls.map((c) => `${String(c.n).padStart(4)}  $${(c.usd || 0).toFixed(4)}  ${c.work}  ${c.model}`).join('\n') + '\n');
    if (!calls.length) throw new Error('no model call was recorded, so either none was made or none was costed');
    const usd = calls.reduce((n, c) => n + (c.usd || 0), 0);
    return `${calls.reduce((n, c) => n + c.n, 0)} model calls, $${usd.toFixed(3)}`;
  });

  await browser.close();
}

main()
  .catch((e) => { if (!(e instanceof Stop)) { console.log(`✗ the run itself broke — ${scrub(e && e.stack ? e.stack : e)}`); results.push({ name: 'the run itself', ok: false, said: scrub(e && e.message ? e.message : e), ms: 0 }); } })
  .finally(() => {
    const bad = results.filter((r) => r.ok === false), skipped = results.filter((r) => r.ok === null), good = results.filter((r) => r.ok === true), known = results.filter((r) => r.ok === 'known');
    const lines = [
      `# The first run, for real`,
      '',
      `${good.length} steps worked, ${bad.length} failed, ${known.length} failed and ${known.length === 1 ? 'is' : 'are'} known, ${skipped.length} could not be run. ${secs(Date.now() - t0)} in all.`,
      '',
      '| | Step | What happened | Took |',
      '| --- | --- | --- | --- |',
      ...results.map((r) => `| ${r.ok === true ? '✓' : r.ok === null ? '·' : r.ok === 'known' ? '✗ known' : '✗'} | ${r.name} | ${String(r.said).replace(/\|/g, '/').replace(/\n/g, ' ')} | ${r.ms ? secs(r.ms) : ''} |`),
      '',
    ].join('\n');
    write(path.join(OUT, 'report.md'), lines);
    if (process.env.GITHUB_STEP_SUMMARY && existsSync(path.dirname(process.env.GITHUB_STEP_SUMMARY))) writeFileSync(process.env.GITHUB_STEP_SUMMARY, scrub(lines), { flag: 'a' });
    console.log(`\n${bad.length ? '✘' : '✔'} first run — ${good.length} worked, ${bad.length} failed, ${known.length} known not to work, ${skipped.length} not run`);
    process.exit(bad.length ? 1 : 0);
  });
