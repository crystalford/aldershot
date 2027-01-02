/**
 * THE ONE HOME DOWNLOADER, RUN FOR REAL ON WINDOWS (decision 174).
 *
 *   node --experimental-strip-types scripts/check-one.cjs            the program
 *   node --experimental-strip-types scripts/check-one.cjs --broken   and each guarantee, taken out
 *
 * The program (src/home-one-agent.ts) asks two sites for work and YouTube for
 * videos, on somebody's own computer with nobody watching. This starts the
 * real thing with the real Windows PowerShell against two stand-ins for the
 * sites, each with its own key and its own list, and a stand-in for yt-dlp
 * that is refused, freezes, and is asleep halfway. An hour lasts seconds here
 * (-HourSecs). Nothing is downloaded from anywhere.
 *
 * What YouTube refuses is refused at a step (decision 183): its page, a video,
 * its captions. The stand-in refuses each, and a site drops a file halfway.
 */
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path");
const { spawn, spawnSync } = require("child_process");
if (process.platform !== "win32") {
  console.log("check-one: this needs Windows, and is run there by CI. Nothing was checked.");
  process.exit(process.argv.includes("--strict") ? 1 : 0);
}

/* The stand-in for yt-dlp, ffmpeg and ffprobe. What it does is in the address. A page being opened is written down apart from everything had from its notes. */
const FAKE = `
using System; using System.IO; using System.Text; using System.Threading; using System.Diagnostics; using System.Runtime.InteropServices;
public static class Fake {
  [DllImport("ntdll.dll")] static extern int NtSuspendProcess(IntPtr h);
  [DllImport("ntdll.dll")] static extern int NtResumeProcess(IntPtr h);
  static void Say(Stream s, string t) { byte[] b = new UTF8Encoding(false).GetBytes(t + "\\n"); s.Write(b, 0, b.Length); s.Flush(); }
  static string After(string[] a, string name) { for (int k = 0; k < a.Length - 1; k++) if (a[k] == name) return a[k + 1]; return null; }
  static long Now() { return (long)(DateTime.UtcNow - new DateTime(1970, 1, 1)).TotalMilliseconds; }
  public static int Main(string[] a) {
    string me = Process.GetCurrentProcess().MainModule.FileName, dir = Path.GetDirectoryName(me), name = Path.GetFileName(me);
    if (a.Length > 0 && a[0] == "suspend") { Process p = Process.GetProcessById(int.Parse(a[1])); NtSuspendProcess(p.Handle); Thread.Sleep(int.Parse(a[2]) * 1000); NtResumeProcess(p.Handle); return 0; }
    if (name == "ffprobe.exe") { Console.WriteLine(File.ReadAllText(a[a.Length - 1]) == "broken" ? "N/A" : "1.5"); return 0; }
    if (name == "ffmpeg.exe") { File.WriteAllText(a[a.Length - 1], (a[a.Length - 1].EndsWith(".mp3") ? "sound of " : "cut " + After(a, "-ss") + "+" + After(a, "-t") + " of ") + File.ReadAllText(After(a, "-i"))); return 0; }
    File.AppendAllText(Path.Combine(dir, "where.txt"), Directory.GetCurrentDirectory() + "\\n", new UTF8Encoding(false));
    File.AppendAllText(Path.Combine(dir, "asked.txt"), Now() + "\\u001f" + String.Join("\\u001f", a) + "\\n", new UTF8Encoding(false));
    Stream o = Console.OpenStandardOutput(), e = Console.OpenStandardError();
    string ask = a[a.Length - 1], to = After(a, "-o"), info = After(a, "--load-info-json");
    if (ask == "-U") { Say(o, "up to date"); return 0; }
    if (ask == "--version") { Say(o, "2026.12.12"); return 0; }
    if (info == null) {
      File.AppendAllText(Path.Combine(dir, "opened.txt"), Now() + " " + ask + "\\n");
      if (Array.IndexOf(a, "-J") >= 0) { Say(o, "{\\"entries\\":[{\\"id\\":\\"1\\",\\"title\\":\\"Caf\u00e9\\"}]}"); return 0; }
      string once = Path.Combine(dir, "refused.txt");
      if (ask.Contains("REFUSED") || (ask.Contains("ONCE") && !File.Exists(once))) { File.WriteAllText(once, ""); Say(e, "WARNING: noise"); Say(e, "ERROR: [youtube] x: Sign in to confirm you\\u2019re not a bot."); return 1; }
      string row = Path.Combine(dir, "row.txt");
      if (ask.Contains("ROW") && (!File.Exists(row) || File.ReadAllLines(row).Length < 2)) { File.AppendAllText(row, "no\\n"); Say(e, "ERROR: [youtube] x: Sign in to confirm you\\u2019re not a bot."); return 1; }
      if (ask.Contains("LIVE")) { Say(o, "[download] It is on now does not pass filter (!is_live), skipping .."); return 0; }
      if (ask.Contains("NAPS")) Thread.Sleep(17000);
      /* Its notes, as yt-dlp keeps them: where it is, and which caption tracks it has. One with tlang in its address is YouTube's translation. */
      string own = "[{\\"ext\\":\\"srv1\\",\\"url\\":\\"https://c.example/t?lang=en&fmt=srv1\\"},{\\"ext\\":\\"json3\\",\\"url\\":\\"https://c.example/t?lang=en&fmt=json3\\"}]", turned = "[{\\"ext\\":\\"json3\\",\\"url\\":\\"https://c.example/t?lang=fr&fmt=json3&tlang=en\\"}]";
      string subs = ask.Contains("OWNWORDS") ? "{\\"en\\":" + own + "}" : "{}";
      string caps = ask.Contains("NOWORDS") ? "{\\"en\\":" + turned + ",\\"fr\\":" + own + "}" : ask.Contains("CAPS") ? "{\\"en\\":" + own + ",\\"en-orig\\":" + own + ",\\"en-US\\":" + own + "}" : "{\\"en\\":" + turned + ",\\"en-orig\\":" + own + ",\\"en-en-GB\\":" + turned + "}";
      File.WriteAllText(to.Replace("%(ext)s", "info.json"), "{\\"webpage_url\\":\\"" + ask + "\\",\\"subtitles\\":" + subs + ",\\"automatic_captions\\":" + caps + "}", new UTF8Encoding(false));
      for (int k = 0; k < a.Length - 2; k++) if (a[k] == "--print-to-file") File.AppendAllText(a[k + 2], "{\\"title\\":\\"T\u2019s\\",\\"channel\\":\\"Caf\u00e9\\",\\"upload_date\\":\\"20190314\\",\\"duration\\":61}\\n", new UTF8Encoding(false));
      return 0;
    }
    string notes = File.ReadAllText(info); int u = notes.IndexOf("\\"webpage_url\\":\\"") + 15;
    string url = notes.Substring(u, notes.IndexOf('"', u) - u), id = url.Substring(url.Length - 11);
    if (Array.IndexOf(a, "sb0/sb1/sb2") >= 0) { Say(o, "{\\"title\\":\\"T\\",\\"channel\\":\\"C\\",\\"duration\\":10,\\"upload_date\\":\\"20200101\\",\\"rows\\":5,\\"columns\\":5,\\"fps\\":1,\\"width\\":160,\\"height\\":90,\\"fragments\\":[{\\"url\\":\\"" + Environment.GetEnvironmentVariable("FAKE_SITE") + "/pic.jpg\\"}]}"); return 0; }
    if (Array.IndexOf(a, "--write-subs") >= 0 || Array.IndexOf(a, "--write-auto-subs") >= 0) {
      /* One track, by its name. CAPS429: the first two asked for are refused. CAPSTWO: only the first of its tracks is. */
      string lang = After(a, "--sub-langs"), no = Path.Combine(dir, "caps.txt");
      bool refuse = url.Contains("CAPSTWO") && lang == "en-orig";
      if (url.Contains("CAPS429") && (!File.Exists(no) || File.ReadAllLines(no).Length < 2)) { File.AppendAllText(no, lang + "\\n"); refuse = true; }
      if (refuse) { Say(e, "WARNING: Unable to download video subtitles for '" + lang + "': HTTP Error 429: Too Many Requests"); return 0; }
      File.WriteAllText(to.Replace("%(ext)s", lang + ".json3"), "{\\"events\\":[]}"); return 0;
    }
    if (url.Contains("STUCK")) { File.WriteAllText(to.Replace("%(section_start)s", "1") + ".part", "x"); Thread.Sleep(600000); return 0; }
    bool any = false;
    /* What ffmpeg says as it goes, hundreds of lines a video, and an address with the connection's own in it. */
    if (Array.IndexOf(a, "--download-sections") >= 0) { Say(e, "frame=  100 fps= 25 q=28.0 size=     256KiB time=00:00:04.00 bitrate= 524.3kbits/s speed=1.0x elapsed=0:00:04.00"); Say(e, "[https @ 000001583a9f00c0] Opening 'https://rr2---sn-x.googlevideo.com/videoplayback?ip=203.0.113.9&id=o-A' for reading"); Say(e, "  Stream #0:0 -> #0:0 (av1 (libdav1d) -> h264 (libx264))"); Say(e, "[tls @ 000001] Unable to read from socket https://rr2---sn-x.googlevideo.com/videoplayback?ip=203.0.113.9&id=o-A"); }
    for (int k = 0; k < a.Length - 1; k++) if (a[k] == "--download-sections") {
      any = true;
      string[] r = a[k + 1].Substring(1).Split('-');
      string from = double.Parse(r[0], System.Globalization.CultureInfo.InvariantCulture).ToString("0.###", System.Globalization.CultureInfo.InvariantCulture), f = to.Replace("%(section_start)s", from);
      if (from == "20.5") { Say(e, "ERROR: ffmpeg exited with code 8"); continue; }
      if (url.Contains("SLEEP") && from == "40") using (FileStream g = new FileStream(f + ".part", FileMode.Create, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete)) for (int n = 0; n < 12; n++) { g.Write(new byte[1000], 0, 1000); g.Flush(); Thread.Sleep(1000); }
      File.WriteAllText(f, from == "30" ? "broken" : id + " " + a[k + 1]);
    }
    if (!any && url.Contains("BIG")) { File.WriteAllText(to, "big " + new String('x', 400000)); return 0; }
    if (!any) File.WriteAllText(to, (Array.IndexOf(a, "ba/worst") >= 0 ? "raw " : "whole ") + id);
    return 0;
  }
}`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "one-dl-")), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (cmd) => spawnSync("powershell.exe", ["-NoProfile", "-Command", cmd], { encoding: "utf8" }).stdout.trim();
const KEYS = { aldershot: "ab".repeat(24), canopticon: "cd".repeat(24) }, OLD = { aldershot: "AldershotFetcher", canopticon: "CanopticonFetcher" }, STARTUP = path.join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "Startup"), VBS = { aldershot: "Aldershot Fetcher.vbs", canopticon: "Canopticon Fetcher.vbs" };
const killAll = () => { for (const exe of ["yt-dlp.exe", "ffprobe.exe", "ffmpeg.exe"]) spawnSync("taskkill", ["/IM", exe, "/T", "/F"]); ps(`Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*one-dl-*' -and $_.ProcessId -ne $PID } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`); };
function compile() {
  const src = path.join(tmp, "fake.cs"), exe = path.join(tmp, "fake.exe");
  fs.writeFileSync(src, FAKE);
  const r = spawnSync("powershell.exe", ["-NoProfile", "-Command", `Add-Type -TypeDefinition (Get-Content -Raw -Encoding UTF8 '${src}') -OutputAssembly '${exe}' -OutputType ConsoleApplication`], { encoding: "utf8" });
  if (!fs.existsSync(exe)) throw new Error(`The stand-in didn't compile: ${r.stdout}${r.stderr}`);
  return exe;
}

const REAL = path.join(__dirname, "..", "test", "fixtures", "page-video.mp4");
const REFUSED = /not a bot|\b429\b/, tube = (u) => /youtube\.com|youtu\.be|^ytsearch/.test(u), videoOf = (u) => /(?:v=|youtu\.be\/|\/shorts\/)([\w-]{11})/.exec(u)?.[1] ?? u.replace(/[?#].*$/, "");
/** A site, as the real ones answer (src/home-one.ts, and the same on Canopticon). */
async function site(name, jobs, { pace = null, version = null, newer = null, rules = null, drops = 0, deaf = false } = {}) {
  const s = { name, rules, drops, noTake: false, saw: [], jobs: jobs.map((j) => ({ ...j, state: "queued", tries: 0 })), pace, down: false, files: {}, url: "", version };
  const server = http.createServer((req, res) => {
    /* The connection is cut while a part of a file is on its way. */
    if (/\/part\//.test(req.url) && s.drops > 0) { s.drops--; return void req.socket.destroy(); }
    const parts = []; req.on("data", (d) => parts.push(d)); req.on("end", () => {
      const body = Buffer.concat(parts), p = new URL(req.url, "http://x").pathname;
      let json = null; try { json = JSON.parse(body.toString("utf8")); } catch { /* A file. */ }
      const e = { at: Date.now(), p, key: (req.headers.authorization ?? "").replace("Bearer ", ""), json, body, down: s.down };
      s.saw.push(e);
      if (p === "/pic.jpg") return void res.end("jpeg");
      /* A page with a real video on it, for the real yt-dlp. */
      if (p.startsWith("/page")) { res.setHeader("content-type", "text/html"); return void res.end('<html><head><title>A page</title></head><body><video src="/v.mp4"></video></body></html>'); }
      if (p === "/v.mp4") {
        const all = fs.readFileSync(REAL), r = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? ""), a = r ? Number(r[1]) : 0, z = r && r[2] ? Math.min(Number(r[2]), all.length - 1) : all.length - 1;
        res.writeHead(r ? 206 : 200, { "content-type": "video/mp4", "accept-ranges": "bytes", "content-length": z - a + 1, ...(r ? { "content-range": `bytes ${a}-${z}/${all.length}` } : {}) });
        return void res.end(req.method === "HEAD" ? undefined : all.subarray(a, z + 1));
      }
      if (p === "/fetcher/one/agent.ps1") return void res.end(newer ? newer(s) : "sorry");
      if (s.down || (s.noTake && /\/(begin|finish|part\/\d+)$/.test(p))) { res.statusCode = 503; return void res.end("no"); }
      /* A site that doesn't know the program can leave its captions alone: the program has to by itself. */
      const not = deaf ? [] : json?.not ?? [];
      const say = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); }, show = ({ id, url, mode, from, to, frames }) => ({ id, url, mode, from, to, frames });
      if (e.key !== KEYS[name]) { res.statusCode = 401; return void say({ error: "Not this key." }); }
      if (p === "/fetcher/work") {
        const was = s.pace; if (json.pace) s.pace = json.pace;
        if (json.started) for (const j of s.jobs) if (j.state === "claimed") j.state = "queued";
        return void say({ ok: true, ...(s.version ? { agent: s.version } : {}), jobs: s.jobs.filter((j) => j.state === "queued" && (json.youtube || !tube(j.url)) && !not.includes(j.mode)).map(show), pace: was, ...(s.rules ? { rules: s.rules } : {}) });
      }
      if (p === "/fetcher/claim") {
        const one = json.id ? s.jobs.find((j) => j.id === json.id && j.state === "queued") : null, v = one ? videoOf(one.url) : json.url ? videoOf(json.url) : null;
        const got = one && /list|search/.test(one.mode) ? [one] : s.jobs.filter((j) => v && j.state === "queued" && !/list|search/.test(j.mode) && !not.includes(j.mode) && videoOf(j.url) === v).sort((a, b) => Number(b === one) - Number(a === one));
        for (const j of got) j.state = "claimed";
        return void say({ ok: true, jobs: got.map(show) });
      }
      if (p === "/fetcher/back") { for (const j of s.jobs) if (json.ids.includes(j.id) && j.state === "claimed") j.state = "queued"; return void say({ ok: true }); }
      if (p === "/fetcher/alive") return void say({ ok: true, ...(s.rules ? { rules: s.rules } : {}) });
      const m = /^\/fetcher\/(?:look\/)?([a-f0-9]{16})(?:\/(\w+))?/.exec(p), j = m && s.jobs.find((x) => x.id === m[1]);
      if (!j) { res.statusCode = 404; return void say({ ok: false }); }
      if (m[2] === "begin") { if (j.state !== "claimed") return void say({ ok: false, line: "No such job waiting." }); s.files[j.id] = ""; }
      if (m[2] === "part") s.files[j.id] += body.toString("utf8");
      if (m[2] === "finish" || m[2] === "result" || !m[2]) { j.state = "done"; j.seconds = json?.seconds; }
      if (m[2] === "fail") { if (REFUSED.test(json.error)) j.state = "queued"; else { j.state = "failed"; j.tries++; } }
      say({ ok: true, line: "Kept." });
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  s.url = `http://127.0.0.1:${server.address().port}`; s.close = () => { server.close(); server.closeAllConnections?.(); };
  return s;
}

/** One run: two lists, and what came of them. */
async function run(name, exe, make, lists, { secs = 120, until, flags = {}, opts = {}, state = null, old = false, noKey = null, during = null, tools = true, oldLog = null } = {}) {
  const home = path.join(tmp, `${name} home`), dir = path.join(home, "HomeDownloader"), bin = path.join(dir, "bin");
  fs.mkdirSync(bin, { recursive: true });
  if (tools) for (const f of ["yt-dlp.exe", "ffprobe.exe", "ffmpeg.exe", "deno.exe"]) fs.copyFileSync(exe, path.join(bin, f));
  /* The keys are where the two older programs keep them. */
  for (const k of Object.keys(KEYS)) { fs.mkdirSync(path.join(home, OLD[k]), { recursive: true }); if (noKey !== k) fs.writeFileSync(path.join(home, OLD[k], "token.txt"), `${KEYS[k]}\r\n`); }
  if (state !== null) fs.writeFileSync(path.join(dir, "state.json"), state);
  if (oldLog !== null) fs.writeFileSync(path.join(home, OLD.aldershot, "fetcher.log"), `\ufeff${oldLog}`);
  const a = await site("aldershot", lists.aldershot ?? [], opts.aldershot), c = await site("canopticon", lists.canopticon ?? [], opts.canopticon), ps1 = path.join(dir, "agent.ps1");
  a.make = make;
  fs.writeFileSync(ps1, make(a.url));
  /* An address on the stand-in itself. */
  for (const j of [...a.jobs, ...c.jobs]) if (j.url.startsWith("/")) j.url = a.url + j.url;
  if (old) for (const k of Object.keys(OLD)) {
    const f = path.join(home, OLD[k], "agent.ps1"); fs.writeFileSync(f, "Start-Sleep -Seconds 900");
    fs.mkdirSync(STARTUP, { recursive: true }); fs.writeFileSync(path.join(STARTUP, VBS[k]), "' made for a check");
    spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", f], { stdio: "ignore" });
  }
  const args = { Other: c.url, StuckSecs: 5, MostSecs: 60, WholeSecs: 60, LookSecs: 30, BeatSecs: 2, SleptSecs: 8, IdleSecs: 1, RestSecs: 0, RestMost: 0, HourSecs: 10, HeldHours: 1000, ...flags };
  const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1, ...Object.entries(args).flatMap(([k, v]) => [`-${k}`, String(v)])], { /* Where Windows starts it. */ cwd: path.join(process.env.SystemRoot ?? "C:\\Windows", "System32"), env: { ...process.env, LOCALAPPDATA: home, FAKE_SITE: a.url }, stdio: ["ignore", "pipe", "pipe"] });
  let said = ""; child.stdout.on("data", (d) => (said += d)); child.stderr.on("data", (d) => (said += d));
  const lines = (f) => { const at = path.join(bin, f); return fs.existsSync(at) ? fs.readFileSync(at, "utf8").trim().split(/\r?\n/).filter(Boolean) : []; };
  const x = { a, c, home, dir, exe, pid: child.pid, where: () => [...new Set(lines("where.txt"))], opened: () => lines("opened.txt").map((l) => ({ at: Number(l.split(" ")[0]), url: l.slice(l.indexOf(" ") + 1) })), asked: () => lines("asked.txt").map((l) => l.split("\u001f").slice(1)), askedAt: () => lines("asked.txt").map((l) => ({ at: Number(l.split("\u001f")[0]), q: l.split("\u001f").slice(1) })), state: () => { try { return JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8")); } catch { return null; } }, oldRuns: () => Object.fromEntries(Object.entries(OLD).map(([k, f]) => [k, ps(`@(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*${name} home*${f}\\agent.ps1*' -and $_.ProcessId -ne $PID }).Count`) === "1"])) };
  const end = Date.now() + secs * 1000;
  while (Date.now() < end && !until(x)) { if (during) await during(x); await wait(200); }
  x.done = until(x); await wait(300);
  if (old) x.after = x.oldRuns();
  const log = path.join(dir, "downloader.log"); x.log = `${fs.existsSync(log) ? fs.readFileSync(log, "utf8") : ""}\n${said}`;
  if (old) for (const k of Object.keys(OLD)) { x[`vbs_${k}`] = fs.existsSync(path.join(STARTUP, VBS[k])); if (x[`vbs_${k}`]) fs.unlinkSync(path.join(STARTUP, VBS[k])); }
  killAll(); a.close(); c.close();
  return x;
}

const id = (n) => n.toString(16).padStart(16, "0"), yt = (v) => `https://www.youtube.com/watch?v=${v}`, V = (n) => `VIDEO${String(n).padStart(6, "0")}`;
const part = (n, v, from, to) => ({ id: id(n), url: yt(v), mode: "section", from, to }), all = (n, url, mode) => ({ id: id(n), url, mode }), st = (s, n) => s.jobs.find((j) => j.id === id(n)).state;
const settled = (x) => [...x.a.jobs, ...x.c.jobs].every((j) => j.state === "done" || j.state === "failed"), gaps = (o) => o.slice(1).map((e, k) => e.at - o[k].at);
/** What was asked of yt-dlp for captions: which video, which track, when. */
const subsAsked = (x) => x.askedAt().filter((e) => e.q.includes("--sub-langs")).map((e) => ({ at: e.at, lang: e.q[e.q.indexOf("--sub-langs") + 1], own: e.q.includes("--write-subs") }));
const works = (s) => s.saw.filter((e) => e.p === "/fetcher/work" && e.json), saidFailed = (s) => s.saw.filter((e) => e.p.endsWith("/fail"));
/** Captions refused on the first video, with clips, more captions and two who want the same ones behind it. */
const CAPS = () => ({ aldershot: [all(1, yt("CAPS429XXXX"), "words"), part(2, "CAPS429XXXX", 1, 5), all(3, yt(V(3)), "words"), part(4, V(4), 1, 5), part(5, V(5), 1, 5), all(8, yt(V(8)), "words"), all(9, yt(V(8)), "words")] });
const ROWS = () => ({ aldershot: [part(1, "ROWXXXXXXX1", 1, 5), part(2, "ROWXXXXXXX2", 1, 5)] });
const BIG = () => ({ aldershot: [all(1, yt("BIGXXXXXXXX"), "video")] }), slowly = { rules: { down: 500, up: 100, paused: false } };
/** As the older programs wrote it down, by this computer's own clock. */
const stamp = (at) => { const d = new Date(at), p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
function past() {
  const now = Date.now(), caps = now - 3 * 3_600_000, page = now - 2 * 3_600_000;
  return {
    caps, page,
    state: JSON.stringify({ pause_until: 0, asked: [], told: [{ at: caps + 400, hour: 1 }, { at: page + 400, hour: 1 }], last: "", heard: ["aldershot", "canopticon"], worked: [], off: false }),
    oldLog: `${stamp(caps)} Looking up words: https://www.youtube.com/watch?v=K9JiaHPJLuk\r\n${stamp(caps)} Nothing for 2806887575c840d8: ERROR: Unable to download video subtitles for 'en': HTTP Error 429: Too Many Requests\r\n${stamp(page)} Nothing for 71f926058aa7c91c: ERROR: [youtube] 1chiuko3lio: Sign in to confirm you\u2019re not a bot. This helps protect our community. Use --cookies-from-browser or --cookies for the authentication.\r\n`,
  };
}
const BOTH = () => ({
  aldershot: [part(1, V(1), 1, 5), part(2, V(1), 40, 44), all(3, yt(V(1)), "words"), { ...all(4, yt(V(1)), "frames"), frames: 4 }, part(5, V(2), 7.5, 9), all(6, "ytsearch5:it is \"so\" & 100% ^ done", "search")],
  canopticon: [all(17, `https://youtu.be/${V(1)}?t=5`, "video"), part(18, V(2), 7.5, 12), all(19, "https://kick.com/some/videos/1", "audio"), { ...all(20, "https://kick.com/some/videos/1?x=1", "section"), from: 3, to: 6 }, all(21, "https://kick.com/some/videos", "list")],
});

(async () => {
  const { onePs1 } = await import("../src/home-one-agent.ts"), { ONE_VERSION } = await import("../src/home-one.ts");
  const exe = compile(), fails = [], ok = (what, yes, more = "") => { console.log(`${yes ? "  ok  " : "  FAIL"} ${what}${yes ? "" : `  ${more}`}`); if (!yes) fails.push(what); };
  const seen = (x) => JSON.stringify({ opened: x.opened(), a: x.a.jobs.map((j) => [j.id.slice(-2), j.state]), c: x.c.jobs.map((j) => [j.id.slice(-2), j.state]), files: [x.a.files, x.c.files] }).slice(0, 3000) + "\n" + x.log.slice(-5000);

  if (process.argv.includes("--broken")) {
    let nth = 0;
    const one = async (name, from, into, lists, wrong, more = {}) => {
      const make = (s) => { const t = onePs1(s); if (!t.includes(from)) throw new Error(`${name}: not in the program any more: ${from}`); return t.replace(from, into); };
      const x = await run(`b${++nth}`, exe, make, lists, { secs: 25, until: () => false, ...more });
      ok(`without it: ${name}`, wrong(x), seen(x));
    };
    const two = () => ({ aldershot: [part(1, V(1), 1, 5)], canopticon: [part(17, V(1), 1, 9)] }), many = () => ({ aldershot: [1, 2, 3, 4].map((n) => part(n, V(n), 1, 5)) });
    await one("a video both want is opened twice", "$wants = @($wants) + @(Claim $s", "$null = @(Claim $s", two(), (x) => st(x.c, 17) !== "done", { secs: 15 });
    await one("everything goes to one site", "-Uri ($s.url + $path) -Headers (Head $s)", "-Uri ($Sites[0].url + $path) -Headers (Head $s)", two(), (x) => st(x.c, 17) !== "done", { secs: 15 });
    await one("what it runs is run from System32, where nobody may write", " -WorkingDirectory $Tmp", "", { aldershot: [part(1, V(1), 1, 5)] }, (x) => x.where().some((w) => /system32/i.test(w)), { secs: 12 });
    await one("YouTube is asked in bursts", "$at = [long]($lately[-1] + $Hour / $most)", "$at = [long]0", many(), (x) => gaps(x.opened()).some((g) => g < 2900), { flags: { HourSecs: 60 } });
    await one("a refusal stops nothing", "  $script:State.pause = [long]($now +", "  $null = [long]($now +", { aldershot: [part(1, "REFUSEDXXXX", 1, 5), part(2, V(2), 1, 5)] }, (x) => x.opened().length > 1, { flags: { HourSecs: 40 } });
    await one("a frozen download holds everything up", "-gt $StuckSecs)", "-gt 99999)", { aldershot: [part(1, "STUCKXXXXXX", 1, 5), part(2, V(2), 1, 5)] }, (x) => st(x.a, 2) !== "done");
    await one("a file for a site that is down is lost", "      Copy-Item -Force $file (Join-Path $Held", "      if ($false) { $file }; $null = (Join-Path $Held", { canopticon: [part(17, V(1), 1, 5)] }, (x) => x.c.files[id(17)] !== `${V(1)} *1.0-5.0`, { during: downAtBegin() });
    await one("the older programs are stopped too soon", "if (-not $s.key -or $script:State.worked -notcontains $s.name) { return }", "", { aldershot: [part(1, V(1), 1, 5)] }, (x) => !x.after.aldershot || !x.after.canopticon, { old: true });
    const big = () => ({ aldershot: [all(1, yt("BIGXXXXXXXX"), "video")] }), held = (down, up, paused = false) => ({ secs: 20, opts: { aldershot: { rules: { down, up, paused } } } });
    await one("sending takes all there is", "if ($early -gt 0.01)", "if ($false)", big(), (x) => { const at = (e) => x.a.saw.find((q) => q.p.endsWith(e))?.at; return at("finish") - at("begin") < 2000; }, held(500, 100));
    await one("downloading takes all there is", "  $fast = @(Held-To)", "  $fast = @()", big(), (x) => x.asked().every((q) => !q.includes("--limit-rate")), held(500, 100));
    await one("a pause waits for the download", "      if ($script:Rules.paused) { $why = 'PAUSED'; break }", "", { aldershot: [part(1, "STUCKXXXXXX", 1, 5)] }, (x) => !x.a.saw.some((e) => e.p === "/fetcher/back"), { ...held(500, 100), flags: { StuckSecs: 60 }, during: async (y) => { if (y.asked().some((q) => q.includes("--download-sections"))) y.a.rules.paused = true; } });
    await one("a pause waits for the sending", "if ($script:Rules.paused) { $q.Abort(); throw 'PAUSED' }", "", big(), (x) => !x.a.saw.some((e) => e.p === "/fetcher/back"), { ...held(500, 20), during: async (y) => { if (y.a.saw.some((e) => e.p.endsWith("/begin"))) y.a.rules.paused = true; } });
    await one("a pause stops nothing new", "    if ($script:Rules.paused) { Start-Sleep -Seconds ([Math]::Min(20, $IdleSecs)); continue }", "", { aldershot: [part(1, V(1), 1, 5)] }, (x) => x.opened().length > 0, held(500, 100, true));
    /* Decision 183: what is refused is refused at a step. */
    const lessAt = (x) => subsAsked(x)[1]?.at ?? Infinity;
    await one("captions refused stop the clips too", "  } else { Save-State; Rest-Now }", "  }; Rest-Now", CAPS(), (x) => (x.state()?.told ?? []).length > 0 || x.opened().filter((e) => /VIDEO00000[45]/.test(e.url)).length < 2, { flags: { HourSecs: 40 } });
    await one("a video's page is opened for captions while they are resting", "(Is-Less $j.mode) -or ", "", CAPS(), (x) => x.opened().filter((e) => e.url.includes("CAPS429") && e.at < lessAt(x) + 20_000).length > 1, { flags: { HourSecs: 40 }, opts: { aldershot: { deaf: true } } });
    await one("every English track is asked for", "Select-Object -First 2", "Select-Object -First 9", CAPS(), (x) => subsAsked(x).some((q) => q.lang === "en-US"), { flags: { HourSecs: 40 }, secs: 12 });
    await one("a translation is asked for", " -and $_['url'] -notmatch '[?&]tlang='", "", { aldershot: [all(5, yt("NOWORDSXXXX"), "words")] }, (x) => subsAsked(x).length > 0, { secs: 12 });
    await one("captions are asked for once for each who wants them", "try { Do-Words $words $load $base } catch {", "try { foreach ($w1 in $words) { Do-Words @($w1) $load $base } } catch {", { aldershot: [all(8, yt(V(8)), "words"), all(9, yt(V(8)), "words")] }, (x) => subsAsked(x).length > 1, { secs: 12 });
    await one("one refusal rests as long as many in a row", "@(0.5, 1, 2, 4)[[Math]::Min(3, $script:State.row)]", "@(0.5, 1, 2, 4)[0]", ROWS(), (x) => { const o = x.opened(); return o.length < 3 || o[2].at - o[1].at < 39_000; }, { flags: { HourSecs: 40 }, secs: 75, until: (x) => x.opened().length >= 3 });
    await one("a file whose sending was cut off is thrown away", "if ($x -is [IO.IOException] -or $x -is [Net.Sockets.SocketException]) {", "if ($false) {", BIG(), (x) => saidFailed(x.a).length > 0 || st(x.a, 1) !== "done", { secs: 25, opts: { aldershot: { ...slowly, drops: 1 } }, until: (x) => saidFailed(x.a).length > 0 });
    await one("a file a site won't take is sent again and again", "    if ($tries -gt 0 -and (", "    if ($false -and (", BIG(), (x) => x.a.saw.filter((e) => e.p.endsWith("/begin")).length > 5, { secs: 30, flags: { HourSecs: 120 }, during: async (y) => { y.a.noTake = true; } });
    const was = past();
    await one("rests that were only for captions stay on the record", "if ($near.Count -gt 0 -and $page.Count -lt 1) {", "if ($false) {", {}, (x) => (x.state()?.told ?? []).length !== 1, { secs: 12, state: was.state, oldLog: was.oldLog });
    await one("the log fills with what ffmpeg says as it goes", "if ($l -and $l -notmatch $Chatter) { Log $l }", "if ($l) { Log $l }", { aldershot: [part(1, V(1), 1, 5)] }, (x) => /frame=/.test(x.log), { secs: 12 });
    await one("the log has the connection's own address in it", "    $m = $m -replace 'https?://\\S*googlevideo\\S*', '(the video)'", "", { aldershot: [part(1, V(1), 1, 5)] }, (x) => /203\.0\.113\.9/.test(x.log), { secs: 12 });
    await one("what was refused is never said", ` + ',"trouble":{' + (Trouble-Json) + ',"ytdlp":' + (Text-Json $script:Yt) + '}'`, "", { aldershot: [part(1, "REFUSEDXXXX", 1, 5)] }, (x) => !works(x.a).some((e) => e.json.trouble?.refused?.length), { secs: 12, flags: { HourSecs: 40 } });
    await one("a rest it was told of is forgotten", "$script:State.pause = [long]$p.pause_until }", "$null = 1 }", { aldershot: [part(1, V(1), 1, 5)] }, (x) => x.opened().length > 0, { flags: { HourSecs: 60 }, opts: { aldershot: { pace: { pause_until: Date.now() + 200_000, asked: [], told: [] } } } });
  } else {
    /* 1. Both sites, everything there is, and the two older programs. */
    let early = null;
    const x = await run("both", exe, onePs1, BOTH(), { old: true, secs: 150, until: (y) => settled(y) && y.state()?.off === true, during: async (y) => { if (!early && y.a.jobs.some((j) => j.state === "done") && !y.c.jobs.some((j) => j.state === "done")) early = y.oldRuns(); } });
    ok("what it runs is run from its own folder, wherever Windows started it", x.where().length === 1 && /HomeDownloader.tmp$/i.test(x.where()[0]), JSON.stringify(x.where()));
    const opened = x.opened(), of = (v) => opened.filter((e) => e.url.includes(v)).length;
    ok("everything both sites asked for is done", settled(x) && [...x.a.jobs, ...x.c.jobs].every((j) => j.state === "done"), seen(x));
    ok("a video both want is opened once, whichever way its link is written", of(V(1)) === 1 && of(V(2)) === 1, JSON.stringify(opened));
    ok("and so is one on Kick, for its sound and a part of it", opened.filter((e) => /kick\.com\/some\/videos\/1/.test(e.url)).length === 1, JSON.stringify(opened));
    ok("each site is only ever sent its own key", x.a.saw.filter((e) => e.p !== "/pic.jpg" && !e.p.endsWith(".ps1")).every((e) => e.key === KEYS.aldershot) && x.c.saw.every((e) => e.key === KEYS.canopticon));
    ok("and only what it asked for", Object.keys(x.a.files).sort().join() === [1, 2, 5].map(id).join() && Object.keys(x.c.files).sort().join() === [17, 18, 19, 20].map(id).join(), JSON.stringify([x.a.files, x.c.files]));
    ok("whole for one and in parts for the other, from the one download", x.c.files[id(17)] === `whole ${V(1)}` && x.a.files[id(1)] === `cut 1+4 of whole ${V(1)}` && x.a.files[id(2)] === `cut 40+4 of whole ${V(1)}`, JSON.stringify([x.a.files, x.c.files]));
    ok("two parts that start together are one, and the shorter is cut to its length", x.c.files[id(18)] === `${V(2)} *7.5-12.0` && x.a.files[id(5)] === `cut 0+1.5 of ${V(2)} *7.5-12.0`, JSON.stringify([x.a.files, x.c.files]));
    ok("the sound comes as sound", x.c.files[id(19)].startsWith("sound of raw"), JSON.stringify(x.c.files));
    ok("a channel's list comes letter for letter", x.c.saw.find((e) => e.p === `/fetcher/${id(21)}/result`)?.json?.entries?.[0]?.title === "Café");
    ok("a search arrives as it was typed", x.asked().some((q) => q.at(-1) === 'ytsearch5:it is "so" & 100% ^ done'));
    ok("whose a video is comes with it, to the site that keeps it", x.a.saw.some((e) => e.p.endsWith("/about") && e.json?.channel === "Café") && !x.c.saw.some((e) => e.p.endsWith("/about")));
    ok("its words and its small pictures come from the same opening", x.a.saw.some((e) => e.p === `/fetcher/look/${id(3)}` && Array.isArray(e.json?.events)) && x.a.saw.some((e) => e.p === `/fetcher/look/${id(4)}` && e.json?.title === "T"));
    const lead = x.a.saw.concat(x.c.saw).filter((e) => e.p === "/fetcher/claim" && e.json?.id).sort((p, q) => p.at - q.at).map((e) => (e.key === KEYS.aldershot ? "a" : "c")).join("");
    ok("they take turns", /^(ac|ca)/.test(lead) && !/aaa|ccc/.test(lead.slice(0, 4)), lead);
    ok("the first thing it says is that it has just started, and the next isn't", x.a.saw.filter((e) => e.p === "/fetcher/work").slice(0, 2).map((e) => e.json.started).join() === "true,false");
    ok("the older two are still running when only one site has had a file", early === null || (early.aldershot && early.canopticon), JSON.stringify(early));
    ok("both are off once both sites have", !x.after.aldershot && !x.after.canopticon && !x.vbs_aldershot && !x.vbs_canopticon, JSON.stringify(x.after));
    ok("and their folders, keys and Startup files are still there", Object.keys(OLD).every((k) => fs.existsSync(path.join(x.home, OLD[k], "token.txt")) && fs.existsSync(path.join(x.home, OLD[k], VBS[k]))));

    /* 2. One site isn't there, the whole time. */
    const d = await run("away", exe, onePs1, { aldershot: [part(1, V(1), 1, 5), part(2, V(2), 1, 5)], canopticon: [part(17, V(3), 1, 5)] }, { old: true, secs: 60, until: (y) => st(y.a, 1) === "done" && st(y.a, 2) === "done", during: async (y) => { y.c.down = true; } });
    ok("with one site down the other carries on", d.done, seen(d));
    ok("and the older programs are left running", d.after.aldershot && d.after.canopticon && d.vbs_aldershot && d.vbs_canopticon, JSON.stringify(d.after));

    /* 3. A site goes down with its file on the way. */
    const h = await run("held", exe, onePs1, { canopticon: [part(17, V(1), 1, 5)] }, { secs: 60, until: (y) => st(y.c, 17) === "done", during: downAtBegin() });
    ok("a file for a site that went down is kept and sent, and its video isn't opened again", h.done && h.opened().length === 1 && h.c.files[id(17)] === `${V(1)} *1.0-5.0`, seen(h));

    /* 4. The pace: an hour is forty seconds, so at 20 an hour one each two seconds. */
    const p = await run("pace", exe, onePs1, { aldershot: [part(1, V(1), 1, 5), part(2, V(2), 1, 5), part(3, "ONCEXXXXXXX", 1, 5), part(4, V(4), 1, 5), part(5, V(5), 1, 5)], canopticon: [17, 18, 19].map((n) => ({ ...all(n, `https://kick.com/k/videos/${n}`, "section"), from: 1, to: 2 })) }, { secs: 110, flags: { HourSecs: 40 }, until: settled }), o = p.opened(), t = o.filter((e) => tube(e.url)), no = t.findIndex((e) => e.url.includes("ONCE")), before = t.slice(0, no + 1), after = t.slice(no + 1);
    ok("YouTube is never asked twice close together", gaps(before).every((g) => g >= 1950), JSON.stringify(gaps(before)));
    ok("refused once, it leaves YouTube alone for half an hour and not longer", after.length === 3 && after[0].at - t[no].at >= 19_500 && after[0].at - t[no].at < 35_000, JSON.stringify(t));
    ok("the one that was refused lets the others go first", after.length === 3 && after[2].url.includes("ONCE"), JSON.stringify(after));
    const said = works(p.a).map((e) => e.json.trouble?.refused ?? []).find((r) => r.length) ?? [];
    ok("the site is told the step, the exact words and what had just come through", said.length === 1 && said[0].step === "page" && /^\[youtube\] x: Sign in to confirm you.re not a bot\.$/.test(said[0].says) && said[0].after === "video" && said[0].after_at > 0 && said[0].video === "ONCEXXXXXXX", JSON.stringify(said));
    ok("and so is its log", /YouTube refused at opening a video's page: \[youtube\] x: Sign in to confirm you.re not a bot\. The last thing it gave was getting a video, [\d.]+ minutes before/.test(p.log), p.log.slice(-3000));
    ok("which yt-dlp it has is said too", works(p.a).some((e) => e.json.trouble?.ytdlp === "2026.12.12"));
    ok("the log has no running commentary in it, and no address of the connection's own", !/frame=|Stream #|203\.0\.113\.9|googlevideo/.test(p.log) && /\[tls @ 000001\] Unable to read from socket \(the video\)/.test(p.log), p.log.slice(-3000));
    ok("and comes back with one, then the whole gap of a slower pace", gaps(after).every((g) => g >= 3250), JSON.stringify(gaps(after)));
    ok("what isn't on YouTube isn't held up by it", [17, 18, 19].every((n) => st(p.c, n) === "done"), seen(p));
    ok("the refused one is asked for again and comes, with no try used", st(p.a, 3) === "done" && p.a.jobs.every((j) => j.tries === 0), seen(p));
    ok("both sites are told the pace", [p.a, p.c].every((s) => s.pace?.told?.length === 1 && s.pace.told[0].hour >= 1), JSON.stringify([p.a.pace, p.c.pace]));

    /* 4b. Its captions are refused, and nothing else is (decision 183). An hour is forty seconds. */
    const k = await run("caps", exe, onePs1, CAPS(), { secs: 110, flags: { HourSecs: 40 }, opts: { aldershot: { deaf: true } }, until: settled }), subs = subsAsked(k), refusedAt = subs[1]?.at ?? 0, resumed = subs[2]?.at ?? 0, ko = k.opened();
    ok("everything asked for came, with no try used", k.done && k.a.jobs.every((j) => j.state === "done" && j.tries === 0), seen(k));
    ok("refused one track, it asks for the video's other one, and then for no more", subs.length >= 2 && subs[0].lang === "en-orig" && subs[1].lang === "en" && subs[1].at - subs[0].at < 5000 && !subs.some((q) => q.lang === "en-US" || q.lang.includes(",")), JSON.stringify(subs));
    ok("captions refused rest only captions: the clips behind them come within seconds", [4, 5].every((n) => ko.some((e) => e.url.includes(V(n)) && e.at > refusedAt && e.at < refusedAt + 12_000)) && (k.state()?.told ?? []).length === 0 && !k.state()?.pause_until, JSON.stringify([refusedAt, ko, k.state()]));
    ok("no captions are asked for until their hour is up, and then they are", resumed - refusedAt >= 39_000 && resumed - refusedAt < 60_000 && !ko.some((e) => /VIDEO00000[38]/.test(e.url) && e.at < refusedAt + 39_000) && ko.filter((e) => e.url.includes("CAPS429")).length === 2, JSON.stringify([refusedAt, subs, ko]));
    ok("the site is told captions are waiting, and why", works(k.a).some((e) => (e.json.not ?? []).includes("words") && e.json.trouble?.less?.words > e.at && e.json.trouble.refused?.[0]?.step === "words" && /HTTP Error 429: Too Many Requests$/.test(e.json.trouble.refused[0].says)) && works(k.a).at(-1).json.not.length === 0, JSON.stringify(works(k.a).slice(-3).map((e) => e.json)));
    ok("and the log says captions, and that the clips carry on", /YouTube refused at getting captions: Unable to download video subtitles for 'en': HTTP Error 429: Too Many Requests\. The last thing it gave was getting a video/.test(k.log) && /Only that waits, for [\d.]+ minutes\. The clips carry on/.test(k.log) && !/asked for a rest/.test(k.log), k.log.slice(-3000));
    ok("two who want one video's captions are one request", subs.length === 5 && [8, 9].every((n) => k.a.saw.some((e) => e.p === `/fetcher/look/${id(n)}` && Array.isArray(e.json?.events))), JSON.stringify(subs));

    /* 4c. Refused twice in a row. */
    const rw = await run("row", exe, onePs1, ROWS(), { secs: 120, flags: { HourSecs: 40 }, until: settled }), ro = rw.opened();
    ok("refused again at the next one, the second rest is twice the first; and what was refused goes last", rw.done && ro.length === 4 && ro[1].url.includes("ROWXXXXXXX2") && ro[1].at - ro[0].at >= 19_500 && ro[1].at - ro[0].at < 35_000 && ro[2].at - ro[1].at >= 39_000, JSON.stringify(ro));
    ok("and once one comes through, the next refusal is the first again", rw.state()?.row === 0 && rw.state().told.length === 2, JSON.stringify(rw.state()));

    /* 4d. The connection is cut while a file is being sent. */
    const cut = await run("cut", exe, onePs1, BIG(), { secs: 60, opts: { aldershot: { ...slowly, drops: 1 } }, until: settled });
    ok("cut off while it was being sent, the part is sent again: the video isn't opened twice and nothing is said to have failed", cut.done && st(cut.a, 1) === "done" && cut.opened().length === 1 && saidFailed(cut.a).length === 0 && cut.a.files[id(1)]?.length > 400_000 && cut.a.drops === 0, seen(cut));

    /* 4e. A site that answers and won't take a file. Five minutes is ten seconds. */
    let refusing = 0;
    const hold = await run("hold", exe, onePs1, BIG(), { secs: 90, flags: { HourSecs: 120 }, until: settled, during: async (y) => { if (!refusing) { refusing = Date.now(); y.a.noTake = true; } if (Date.now() - refusing > 28_000) y.a.noTake = false; } }), begins = hold.a.saw.filter((e) => e.p.endsWith("/begin"));
    ok("a file a site won't take is kept, tried again less and less often, and sent when it will", hold.done && hold.opened().length === 1 && begins.filter((e) => e.at < refusing + 28_000).length <= 4 && hold.a.files[id(1)]?.length > 400_000, JSON.stringify(begins.map((e) => e.at - refusing)) + seen(hold));

    /* 4f. Rests written down before the step was known, and the older programs' own logs. */
    const was = past(), pr = await run("past", exe, onePs1, {}, { secs: 40, state: was.state, oldLog: was.oldLog, until: (y) => y.state()?.sorted === true && works(y.a).some((e) => e.json.trouble?.refused?.length === 2) && y.c.pace?.told?.length === 1 }), ps2 = pr.state();
    ok("a rest that was only for captions is taken off the record, and one for a page stays", pr.done && ps2.told.length === 1 && ps2.told[0].at === was.page + 400, JSON.stringify(ps2) + pr.log);
    ok("and each is kept as what it was, in its words", pr.done && ps2.refused.map((r) => r.step).join() === "words,page" && /HTTP Error 429/.test(ps2.refused[0].says) && /^\[youtube\] 1chiuko3lio: Sign in to confirm you.re not a bot\. This helps protect our community\.$/.test(ps2.refused[1].says), JSON.stringify(ps2));
    ok("both sites hear the record as it is now", [pr.a, pr.c].every((s2) => s2.pace?.told?.length === 1), JSON.stringify([pr.a.pace, pr.c.pace]));

    /* 5. Notes lost, and a rest still on. */
    const until = Date.now() + 25_000, b = await run("notes", exe, onePs1, { aldershot: [part(1, V(1), 1, 5)] }, { secs: 70, state: '{"pause_until": 12, "ask', flags: { HourSecs: 30 }, opts: { canopticon: { pace: { pause_until: until, asked: [], told: [{ at: until - 30_000, hour: 9 }] } } }, until: settled });
    ok("with its notes broken it goes by what a site last heard, and keeps to the rest", b.done && b.opened()[0].at >= until - 100, JSON.stringify([until, b.opened()]) + b.log);

    /* 6. What goes wrong with one is its own. */
    const w = await run("wrong", exe, onePs1, { aldershot: [part(1, "STUCKXXXXXX", 1, 5), part(2, V(2), 1, 5), part(3, V(2), 20.5, 24), part(4, V(2), 30, 34), all(5, yt("NOWORDSXXXX"), "words"), all(6, yt("CAPSTWOXXXX"), "words"), all(7, yt("OWNWORDSXXX"), "words")], canopticon: [all(17, yt("LIVEXXXXXXX"), "video")] }, { secs: 90, until: settled }), why = (s, n) => s.saw.find((e) => e.p.endsWith(`${id(n)}/fail`))?.json?.error ?? "";
    ok("a frozen one is stopped and says why, and the next is begun", /got stuck/.test(why(w.a, 1)) && st(w.a, 2) === "done", seen(w));
    ok("a part that fails and one with nothing in it are said to have failed, and the other is kept", /code 8/.test(why(w.a, 3)) && /no file that plays/.test(why(w.a, 4)), why(w.a, 3) + why(w.a, 4));
    ok("one that is still going out says so, as Canopticon reads it", /!is_live/.test(why(w.c, 17)), why(w.c, 17));
    const ws = subsAsked(w);
    ok("one with no captions says that", why(w.a, 5) === "NO WORDS", why(w.a, 5));
    ok("a translation by YouTube is never asked for, and somebody's own captions come before what YouTube heard", ws.length === 3 && ws.filter((q) => q.own).map((q) => q.lang).join() === "en" && ws.filter((q) => !q.own).map((q) => q.lang).join() === "en-orig,en" && st(w.a, 6) === "done" && st(w.a, 7) === "done" && !w.state()?.less?.words, JSON.stringify(ws) + seen(w));

    /* 7. Asleep, with a video open; and asleep while opening one. */
    let nod = 0;
    const z = await run("sleep", exe, onePs1, { aldershot: [part(1, "SLEEPXXXXXX", 1, 5), part(2, "SLEEPXXXXXX", 40, 44)] }, { secs: 110, until: settled, during: async (y) => { if (!nod && y.asked().some((q) => q.includes("--download-sections"))) { nod = 1; await wait(2500); spawn(y.exe, ["suspend", String(y.pid), "12"], { stdio: "ignore" }); } } });
    ok("asleep halfway, it carries on without opening the video again", z.done && z.opened().length === 1 && z.a.jobs.every((j) => j.state === "done"), seen(z));
    let nap = 0;
    const q = await run("nap", exe, onePs1, { aldershot: [part(1, "NAPSXXXXXXX", 1, 5)] }, { secs: 110, until: settled, during: async (y) => { if (!nap && y.opened().length) { nap = 1; await wait(1500); spawn(y.exe, ["suspend", String(y.pid), "12"], { stdio: "ignore" }); } } });
    ok("asleep while opening one, it goes back on the list and isn't a failure", q.done && st(q.a, 1) === "done" && q.a.saw.some((e) => e.p === "/fetcher/back") && !q.a.saw.some((e) => e.p.endsWith("/fail")), seen(q));

    /* The real yt-dlp and ffmpeg, which it fetches for itself, on a real video served from here: the words it is handed are ones they know, and a page is still opened once. */
    const rr = await run("real", exe, onePs1, { aldershot: [part(1, "", 1, 3), part(2, "", 4, 5.5), part(3, "", 1, 2)].map((j) => ({ ...j, url: j.id === id(3) ? "/page-b" : "/page-a" })), canopticon: [all(17, "/page-a", "video"), all(18, "/page-a", "audio"), { ...all(19, "/page-b", "section"), from: 1, to: 4 }, all(20, "/page-b", "audio")] }, { tools: false, secs: 420, flags: { StuckSecs: 60, MostSecs: 120, WholeSecs: 120, LookSecs: 120, SleptSecs: 90 }, until: settled }), took = (s, n) => s.jobs.find((j) => j.id === id(n)).seconds ?? 0, size = (s, n) => (s.files[id(n)] ?? "").length;
    ok("the real tools do all of it", [...rr.a.jobs, ...rr.c.jobs].every((j) => j.state === "done"), rr.log.slice(-6000));
    ok("each page opened once by them", ["/page-a", "/page-b"].every((q) => rr.a.saw.filter((e) => e.p === q).length === 1), JSON.stringify(rr.a.saw.filter((e) => e.p.startsWith("/page")).map((e) => e.p)));
    ok("and each part is as long as it was asked for", [[rr.a, 1, 2], [rr.a, 2, 1.5], [rr.a, 3, 1], [rr.c, 19, 3]].every(([s, n, want]) => Math.abs(took(s, n) - want) < 0.25), JSON.stringify([took(rr.a, 1), took(rr.a, 2), took(rr.a, 3), took(rr.c, 19), took(rr.c, 17), took(rr.c, 18)]));
    ok("the sound is an MP3 of all of it", Math.abs(took(rr.c, 18) - took(rr.c, 17)) < 0.5 && size(rr.c, 18) > 1000 && size(rr.c, 18) < size(rr.c, 17) && Math.abs(took(rr.c, 20) - took(rr.c, 17)) < 0.5, JSON.stringify([took(rr.c, 18), took(rr.c, 20), size(rr.c, 18)]));

    /* Leaving room for everybody else on the connection (decision 179). */
    const RULES = (down, up, paused = false) => ({ opts: { aldershot: { rules: { down, up, paused } } } }), big = (n) => all(n, yt("BIGXXXXXXXX"), "video"), took2 = (y) => { const at = (e) => y.a.saw.find((q) => q.p === `/fetcher/${id(1)}/${e}`)?.at; return at("finish") - at("begin"); };
    const slow = await run("held back", exe, onePs1, { aldershot: [big(1)], canopticon: [part(17, V(2), 1, 5)] }, { secs: 60, until: settled, ...RULES(500, 100) });
    ok("sending is no faster than it may be, and all of it arrives", slow.done && took2(slow) >= 3500 && slow.a.files[id(1)].length === 400004, `${took2(slow)} ms ${slow.log.slice(-3000)}`);
    const says = slow.a.saw.map((e) => e.json?.now).filter(Boolean), sending = says.filter((q) => q.what === "sending");
    ok("it says what it is doing while it does it, and how fast", sending.some((q) => q.for === "aldershot" && q.id === id(1) && q.of === 400004 && q.rate > 60_000 && q.rate < 160_000), JSON.stringify(says));
    ok("and how much it has moved today", says.at(-1).up >= 400_000 && says.at(-1).what === "nothing", JSON.stringify(says.at(-1)));
    ok("the other site is told none of it", slow.c.saw.every((e) => !e.json?.now) && says.every((q) => q.for !== "canopticon" || q.id === ""));
    const told = slow.asked().filter((q) => q.includes("--load-info-json"));
    ok("yt-dlp and its ffmpeg are held to it too", told.length > 0 && told.every((q) => q[q.indexOf("--limit-rate") + 1] === "500K" && q[q.indexOf("--downloader-args") + 1] === "ffmpeg_i:-readrate 2" && !q.includes("-N")), JSON.stringify(told));
    const quick = await run("let go", exe, onePs1, { aldershot: [big(1), all(2, "https://kick.com/some/videos/9", "video")] }, { secs: 60, until: settled, ...RULES(0, 0) });
    ok("with no limit it is as fast as it goes", quick.done && took2(quick) < 2000 && quick.asked().every((q) => !q.includes("--limit-rate")) && quick.asked().some((q) => q.includes("-N")), `${took2(quick)} ms`);

    let went = 0;
    const off = await run("paused", exe, onePs1, { aldershot: [part(1, V(1), 1, 5)] }, { secs: 60, until: settled, ...RULES(500, 100, true), during: async (y) => { if (!went) { await wait(6000); went = y.opened().length + 1; y.a.rules = { ...y.a.rules, paused: false }; } } });
    ok("paused, it opens nothing, and carries on when it is let", went === 1 && off.done && st(off.a, 1) === "done", seen(off));
    const stopIn = (when) => async (y) => { if (!y.a.rules.paused && when(y)) { y.a.rules = { ...y.a.rules, paused: true }; y.at = Date.now(); } }, back = (y) => y.a.saw.find((e) => e.p === "/fetcher/back" && e.json.ids.includes(id(1)));
    const mid = await run("paused downloading", exe, onePs1, { aldershot: [part(1, "STUCKXXXXXX", 1, 5)] }, { secs: 40, flags: { StuckSecs: 60 }, until: (y) => back(y) && y.a.saw.some((e) => e.json?.now?.what === "paused"), ...RULES(500, 100), during: stopIn((y) => y.asked().some((q) => q.includes("--download-sections"))) });
    ok("paused halfway through a download, it stops at once and the clip is back on the list with no try used", mid.done && back(mid).at - mid.at < 8000 && st(mid.a, 1) === "queued" && mid.a.jobs[0].tries === 0, seen(mid));
    const half = await run("paused sending", exe, onePs1, { aldershot: [big(1)] }, { secs: 40, until: back, ...RULES(500, 20), during: stopIn((y) => y.a.saw.some((e) => e.p.endsWith("/begin"))) });
    ok("and halfway through sending one", half.done && back(half).at - half.at < 8000 && st(half.a, 1) === "queued" && !half.a.saw.some((e) => /finish|fail/.test(e.p)), seen(half));

    /* 8. No key for one of them, and a new version of itself. */
    let n = 0;
    const u = await run("newer", exe, onePs1, { aldershot: [part(1, V(1), 1, 5)] }, { secs: 60, noKey: "canopticon", opts: { aldershot: { version: "next", newer: (s) => { const t = s.make(s.url).replace(`$Version = '${ONE_VERSION}'`, "$Version = 'next'"); return ++n === 1 ? t.slice(0, t.length / 2) : n === 2 ? "<html>Something went wrong</html>" : t; } } }, until: (y) => y.a.saw.some((e) => e.json?.program === "next") });
    ok("half a new version, or a page saying sorry, never replaces it, and a whole one does", u.done && n === 3, seen(u));
    ok("a site it has no key for is never asked", u.c.saw.length === 0);
  }
  killAll();
  console.log(fails.length ? `\n${fails.length} failed.` : "\nThe one downloader does what it says.");
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); killAll(); process.exit(1); });

/** Down from when it is first sent a file until a few seconds later. */
function downAtBegin() {
  let at = 0;
  return async (y) => {
    if (!at && y.opened().length) { at = Date.now(); y.c.down = true; }
    if (at && Date.now() - at > 6000) y.c.down = false;
  };
}
