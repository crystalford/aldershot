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
    File.AppendAllText(Path.Combine(dir, "asked.txt"), Now() + "\\u001f" + String.Join("\\u001f", a) + "\\n", new UTF8Encoding(false));
    Stream o = Console.OpenStandardOutput(), e = Console.OpenStandardError();
    string ask = a[a.Length - 1], to = After(a, "-o"), info = After(a, "--load-info-json");
    if (ask == "-U") { Say(o, "up to date"); return 0; }
    if (info == null) {
      File.AppendAllText(Path.Combine(dir, "opened.txt"), Now() + " " + ask + "\\n");
      if (Array.IndexOf(a, "-J") >= 0) { Say(o, "{\\"entries\\":[{\\"id\\":\\"1\\",\\"title\\":\\"Caf\u00e9\\"}]}"); return 0; }
      string once = Path.Combine(dir, "refused.txt");
      if (ask.Contains("REFUSED") || (ask.Contains("ONCE") && !File.Exists(once))) { File.WriteAllText(once, ""); Say(e, "WARNING: noise"); Say(e, "ERROR: [youtube] x: Sign in to confirm you\\u2019re not a bot."); return 1; }
      if (ask.Contains("LIVE")) { Say(o, "[download] It is on now does not pass filter (!is_live), skipping .."); return 0; }
      if (ask.Contains("NAPS")) Thread.Sleep(17000);
      File.WriteAllText(to.Replace("%(ext)s", "info.json"), ask);
      for (int k = 0; k < a.Length - 2; k++) if (a[k] == "--print-to-file") File.AppendAllText(a[k + 2], "{\\"title\\":\\"T\u2019s\\",\\"channel\\":\\"Caf\u00e9\\",\\"upload_date\\":\\"20190314\\",\\"duration\\":61}\\n", new UTF8Encoding(false));
      return 0;
    }
    string url = File.ReadAllText(info), id = url.Substring(url.Length - 11);
    if (Array.IndexOf(a, "sb0/sb1/sb2") >= 0) { Say(o, "{\\"title\\":\\"T\\",\\"channel\\":\\"C\\",\\"duration\\":10,\\"upload_date\\":\\"20200101\\",\\"rows\\":5,\\"columns\\":5,\\"fps\\":1,\\"width\\":160,\\"height\\":90,\\"fragments\\":[{\\"url\\":\\"" + Environment.GetEnvironmentVariable("FAKE_SITE") + "/pic.jpg\\"}]}"); return 0; }
    if (Array.IndexOf(a, "--write-subs") >= 0) { if (!url.Contains("NOWORDS")) File.WriteAllText(to.Replace("%(ext)s", "en.json3"), "{\\"events\\":[]}"); return 0; }
    if (url.Contains("STUCK")) { File.WriteAllText(to.Replace("%(section_start)s", "1") + ".part", "x"); Thread.Sleep(600000); return 0; }
    bool any = false;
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
const REFUSED = /not a bot/, tube = (u) => /youtube\.com|youtu\.be|^ytsearch/.test(u), videoOf = (u) => /(?:v=|youtu\.be\/|\/shorts\/)([\w-]{11})/.exec(u)?.[1] ?? u.replace(/[?#].*$/, "");
/** A site, as the real ones answer (src/home-one.ts, and the same on Canopticon). */
async function site(name, jobs, { pace = null, version = null, newer = null, rules = null } = {}) {
  const s = { name, rules, saw: [], jobs: jobs.map((j) => ({ ...j, state: "queued", tries: 0 })), pace, down: false, files: {}, url: "", version };
  const server = http.createServer((req, res) => {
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
      if (s.down) { res.statusCode = 503; return void res.end("no"); }
      const say = (o) => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); }, show = ({ id, url, mode, from, to, frames }) => ({ id, url, mode, from, to, frames });
      if (e.key !== KEYS[name]) { res.statusCode = 401; return void say({ error: "Not this key." }); }
      if (p === "/fetcher/work") {
        const was = s.pace; if (json.pace) s.pace = json.pace;
        if (json.started) for (const j of s.jobs) if (j.state === "claimed") j.state = "queued";
        return void say({ ok: true, ...(s.version ? { agent: s.version } : {}), jobs: s.jobs.filter((j) => j.state === "queued" && (json.youtube || !tube(j.url))).map(show), pace: was, ...(s.rules ? { rules: s.rules } : {}) });
      }
      if (p === "/fetcher/claim") {
        const one = json.id ? s.jobs.find((j) => j.id === json.id && j.state === "queued") : null, v = one ? videoOf(one.url) : json.url ? videoOf(json.url) : null;
        const got = one && /list|search/.test(one.mode) ? [one] : s.jobs.filter((j) => v && j.state === "queued" && !/list|search/.test(j.mode) && videoOf(j.url) === v).sort((a, b) => Number(b === one) - Number(a === one));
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
async function run(name, exe, make, lists, { secs = 120, until, flags = {}, opts = {}, state = null, old = false, noKey = null, during = null, tools = true } = {}) {
  const home = path.join(tmp, `${name} home`), dir = path.join(home, "HomeDownloader"), bin = path.join(dir, "bin");
  fs.mkdirSync(bin, { recursive: true });
  if (tools) for (const f of ["yt-dlp.exe", "ffprobe.exe", "ffmpeg.exe", "deno.exe"]) fs.copyFileSync(exe, path.join(bin, f));
  /* The keys are where the two older programs keep them. */
  for (const k of Object.keys(KEYS)) { fs.mkdirSync(path.join(home, OLD[k]), { recursive: true }); if (noKey !== k) fs.writeFileSync(path.join(home, OLD[k], "token.txt"), `${KEYS[k]}\r\n`); }
  if (state !== null) fs.writeFileSync(path.join(dir, "state.json"), state);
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
  const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1, ...Object.entries(args).flatMap(([k, v]) => [`-${k}`, String(v)])], { env: { ...process.env, LOCALAPPDATA: home, FAKE_SITE: a.url }, stdio: ["ignore", "pipe", "pipe"] });
  let said = ""; child.stdout.on("data", (d) => (said += d)); child.stderr.on("data", (d) => (said += d));
  const lines = (f) => { const at = path.join(bin, f); return fs.existsSync(at) ? fs.readFileSync(at, "utf8").trim().split(/\r?\n/).filter(Boolean) : []; };
  const x = { a, c, home, dir, exe, pid: child.pid, opened: () => lines("opened.txt").map((l) => ({ at: Number(l.split(" ")[0]), url: l.slice(l.indexOf(" ") + 1) })), asked: () => lines("asked.txt").map((l) => l.split("\u001f").slice(1)), state: () => { try { return JSON.parse(fs.readFileSync(path.join(dir, "state.json"), "utf8")); } catch { return null; } }, oldRuns: () => Object.fromEntries(Object.entries(OLD).map(([k, f]) => [k, ps(`@(Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*${name} home*${f}\\agent.ps1*' -and $_.ProcessId -ne $PID }).Count`) === "1"])) };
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
const BOTH = () => ({
  aldershot: [part(1, V(1), 1, 5), part(2, V(1), 40, 44), all(3, yt(V(1)), "words"), { ...all(4, yt(V(1)), "frames"), frames: 4 }, part(5, V(2), 7.5, 9), all(6, "ytsearch5:it is \"so\" & 100% ^ done", "search")],
  canopticon: [all(17, `https://youtu.be/${V(1)}?t=5`, "video"), part(18, V(2), 7.5, 12), all(19, "https://kick.com/some/videos/1", "audio"), { ...all(20, "https://kick.com/some/videos/1?x=1", "section"), from: 3, to: 6 }, all(21, "https://kick.com/some/videos", "list")],
});

(async () => {
  const { onePs1 } = await import("../src/home-one-agent.ts"), { ONE_VERSION } = await import("../src/home-one.ts");
  const exe = compile(), fails = [], ok = (what, yes, more = "") => { console.log(`${yes ? "  ok  " : "  FAIL"} ${what}${yes ? "" : `  ${more}`}`); if (!yes) fails.push(what); };
  const seen = (x) => JSON.stringify({ opened: x.opened(), a: x.a.jobs.map((j) => [j.id.slice(-2), j.state]), c: x.c.jobs.map((j) => [j.id.slice(-2), j.state]), files: [x.a.files, x.c.files] }).slice(0, 3000) + "\n" + x.log.slice(-5000);

  if (process.argv.includes("--broken")) {
    const one = async (name, from, into, lists, wrong, more = {}) => {
      const make = (s) => { const t = onePs1(s); if (!t.includes(from)) throw new Error(`${name}: not in the program any more: ${from}`); return t.replace(from, into); };
      const x = await run(`b${fails.length}${name.length}`, exe, make, lists, { secs: 25, until: () => false, ...more });
      ok(`without it: ${name}`, wrong(x), seen(x));
    };
    const two = () => ({ aldershot: [part(1, V(1), 1, 5)], canopticon: [part(17, V(1), 1, 9)] }), many = () => ({ aldershot: [1, 2, 3, 4].map((n) => part(n, V(n), 1, 5)) });
    await one("a video both want is opened twice", "$wants = @($wants) + @(Claim $s", "$null = @(Claim $s", two(), (x) => st(x.c, 17) !== "done", { secs: 15 });
    await one("everything goes to one site", "-Uri ($s.url + $path) -Headers (Head $s)", "-Uri ($Sites[0].url + $path) -Headers (Head $s)", two(), (x) => st(x.c, 17) !== "done", { secs: 15 });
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
    await one("a rest it was told of is forgotten", "$script:State.pause = [long]$p.pause_until }", "$null = 1 }", { aldershot: [part(1, V(1), 1, 5)] }, (x) => x.opened().length > 0, { flags: { HourSecs: 60 }, opts: { aldershot: { pace: { pause_until: Date.now() + 200_000, asked: [], told: [] } } } });
  } else {
    /* 1. Both sites, everything there is, and the two older programs. */
    let early = null;
    const x = await run("both", exe, onePs1, BOTH(), { old: true, secs: 150, until: (y) => settled(y) && y.state()?.off === true, during: async (y) => { if (!early && y.a.jobs.some((j) => j.state === "done") && !y.c.jobs.some((j) => j.state === "done")) early = y.oldRuns(); } });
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
    ok("refused, it leaves YouTube alone for an hour", after.length === 3 && after[0].at - t[no].at >= 39_000, JSON.stringify(t));
    ok("and comes back with one, then the whole gap of a slower pace", gaps(after).every((g) => g >= 3250), JSON.stringify(gaps(after)));
    ok("what isn't on YouTube isn't held up by it", [17, 18, 19].every((n) => st(p.c, n) === "done"), seen(p));
    ok("the refused one is asked for again and comes, with no try used", st(p.a, 3) === "done" && p.a.jobs.every((j) => j.tries === 0), seen(p));
    ok("both sites are told the pace", [p.a, p.c].every((s) => s.pace?.told?.length === 1 && s.pace.told[0].hour >= 1), JSON.stringify([p.a.pace, p.c.pace]));

    /* 5. Notes lost, and a rest still on. */
    const until = Date.now() + 25_000, b = await run("notes", exe, onePs1, { aldershot: [part(1, V(1), 1, 5)] }, { secs: 70, state: '{"pause_until": 12, "ask', flags: { HourSecs: 30 }, opts: { canopticon: { pace: { pause_until: until, asked: [], told: [{ at: until - 30_000, hour: 9 }] } } }, until: settled });
    ok("with its notes broken it goes by what a site last heard, and keeps to the rest", b.done && b.opened()[0].at >= until - 100, JSON.stringify([until, b.opened()]) + b.log);

    /* 6. What goes wrong with one is its own. */
    const w = await run("wrong", exe, onePs1, { aldershot: [part(1, "STUCKXXXXXX", 1, 5), part(2, V(2), 1, 5), part(3, V(2), 20.5, 24), part(4, V(2), 30, 34), all(5, yt("NOWORDSXXXX"), "words")], canopticon: [all(17, yt("LIVEXXXXXXX"), "video")] }, { secs: 90, until: settled }), why = (s, n) => s.saw.find((e) => e.p.endsWith(`${id(n)}/fail`))?.json?.error ?? "";
    ok("a frozen one is stopped and says why, and the next is begun", /got stuck/.test(why(w.a, 1)) && st(w.a, 2) === "done", seen(w));
    ok("a part that fails and one with nothing in it are said to have failed, and the other is kept", /code 8/.test(why(w.a, 3)) && /no file that plays/.test(why(w.a, 4)), why(w.a, 3) + why(w.a, 4));
    ok("one that is still going out says so, as Canopticon reads it", /!is_live/.test(why(w.c, 17)), why(w.c, 17));
    ok("one with no captions says that", why(w.a, 5) === "NO WORDS", why(w.a, 5));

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
