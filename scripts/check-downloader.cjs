/**
 * THE HOME DOWNLOADER, RUN FOR REAL ON WINDOWS (decision 158).
 *
 *   node --experimental-strip-types scripts/check-downloader.cjs            the program
 *   node --experimental-strip-types scripts/check-downloader.cjs --broken   and each guarantee, taken out
 *
 * The program (src/home-fetch-agent.ts) is PowerShell on somebody's own
 * computer, where nobody is watching it. Its text had tests and it had never
 * been run by one, so the night it froze on one clip with 45 waiting was the
 * first anybody knew that it could. This starts the real thing with the real
 * Windows PowerShell against a stand-in for the site, and a stand-in for
 * yt-dlp that freezes, crawls, is refused, and is asleep halfway. Nothing is
 * downloaded from anywhere.
 *
 * Windows only (.github/workflows/downloader.yml): there is no other machine
 * the program runs on.
 */
const http = require("http"), fs = require("fs"), os = require("os"), path = require("path");
const { spawn, spawnSync } = require("child_process");
if (process.platform !== "win32") {
  console.log("check-downloader: this needs Windows, and is run there by CI. Nothing was checked.");
  process.exit(process.argv.includes("--strict") ? 1 : 0);
}

/* The stand-in for yt-dlp, ffprobe and the computer going to sleep: what it does is in the address it is given. */
const FAKE = `
using System; using System.IO; using System.Text; using System.Threading; using System.Diagnostics; using System.Runtime.InteropServices;
public static class Fake {
  [DllImport("ntdll.dll")] static extern int NtSuspendProcess(IntPtr h);
  [DllImport("ntdll.dll")] static extern int NtResumeProcess(IntPtr h);
  static void Say(Stream s, string t) { byte[] b = new UTF8Encoding(false).GetBytes(t + "\\n"); s.Write(b, 0, b.Length); s.Flush(); }
  public static int Main(string[] a) {
    string me = Process.GetCurrentProcess().MainModule.FileName, dir = Path.GetDirectoryName(me);
    if (a.Length > 0 && a[0] == "child") { Thread.Sleep(600000); return 0; }
    if (a.Length > 0 && a[0] == "suspend") { Process p = Process.GetProcessById(int.Parse(a[1])); NtSuspendProcess(p.Handle); Thread.Sleep(int.Parse(a[2]) * 1000); NtResumeProcess(p.Handle); return 0; }
    if (Path.GetFileName(me) == "ffprobe.exe") { Console.WriteLine(File.ReadAllText(a[a.Length - 1]) == "broken" ? "N/A" : "1.5"); return 0; }
    File.AppendAllText(Path.Combine(dir, "asked.txt"), String.Join("\\u001f", a) + "\\n", new UTF8Encoding(false));
    Stream o = Console.OpenStandardOutput(), e = Console.OpenStandardError();
    string ask = a[a.Length - 1], to = null;
    for (int k = 0; k < a.Length - 1; k++) if (a[k] == "-o") to = a[k + 1];
    for (int k = 0; k < a.Length - 2; k++) if (a[k] == "--print-to-file" && !ask.Contains("refused") && !ask.Contains("nopage")) for (int n = 0; n < 2; n++) File.AppendAllText(a[k + 2], "{\\"title\\":\\"T\u2019s\\",\\"channel\\":\\"Caf\u00e9 " + (n + 1) + "\\",\\"upload_date\\":\\"20190314\\",\\"duration\\":61}\\n", new UTF8Encoding(false));
    if (ask == "-U") { Say(o, "up to date"); return 0; }
    if (ask.StartsWith("ytsearch")) { Say(o, "{\\"entries\\":[]}"); return 0; }
    if (Array.IndexOf(a, "sb0/sb1/sb2") >= 0 && !ask.Contains("stuck")) { Say(e, "WARNING: noise"); Say(o, "{\\"title\\":\\"T\\\\u2019s\\",\\"channel\\":\\"C\\",\\"duration\\":10,\\"upload_date\\":\\"20200101\\",\\"rows\\":5,\\"columns\\":5,\\"fps\\":1,\\"width\\":160,\\"height\\":90,\\"fragments\\":[{\\"url\\":\\"" + Environment.GetEnvironmentVariable("FAKE_SITE") + "/pic.jpg\\"}]}"); return 0; }
    /* Several stretches of one video in one run, as yt-dlp does it: each named by its start, one that fails left out, and one that came broken with nothing said. */
    if (ask.Contains("many")) {
      for (int k = 0; k < a.Length - 1; k++) if (a[k] == "--download-sections") {
        string from = double.Parse(a[k + 1].Substring(1).Split('-')[0], System.Globalization.CultureInfo.InvariantCulture).ToString("0.###", System.Globalization.CultureInfo.InvariantCulture), f = to.Replace("%(section_start)s", from);
        if (from == "20.5") { Say(e, "ERROR: ffmpeg exited with code 8"); continue; }
        if (ask.Contains("asleep") && from == "40") using (FileStream g = new FileStream(f + ".part", FileMode.Create, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete)) for (int n = 0; n < 25; n++) { g.Write(new byte[1000], 0, 1000); g.Flush(); Thread.Sleep(1000); }
        File.WriteAllText(f, from == "30" ? "broken" : "abc" + from);
      }
      return 1;
    }
    if (ask.Contains("captions")) { File.WriteAllText(to.Replace("%(ext)s", "en.json3"), "{\\"events\\":[]}"); return 0; }
    if (to != null) to = to.Replace("%(section_start)s", "1");
    if (ask.Contains("good")) { Say(e, "WARNING: noise"); File.WriteAllText(to, "abc"); return 0; }
    if (ask.Contains("stuck")) {
      Process.Start(new ProcessStartInfo(me, "child") { UseShellExecute = false });
      if (to != null) File.WriteAllText(to + ".part", new string('x', 1000));
      Thread.Sleep(600000); return 0;
    }
    if (ask.Contains("slow")) {
      using (FileStream f = new FileStream(to + ".part", FileMode.Create, FileAccess.Write, FileShare.ReadWrite | FileShare.Delete)) for (int k = 0; k < (ask.Contains("asleep") ? 25 : 14); k++) { f.Write(new byte[100000], 0, 100000); f.Flush(); Thread.Sleep(1000); }
      File.Move(to + ".part", to); return 0;
    }
    Say(e, "WARNING: noise"); Say(e, "ERROR: [youtube] x: Sign in to confirm you\\u2019re not a bot."); return 1;
  }
}`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ald-dl-"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (exe) => spawnSync("tasklist", ["/FI", `IMAGENAME eq ${exe}`, "/FO", "CSV", "/NH"], { encoding: "utf8" }).stdout.split("\n").filter((l) => l.toLowerCase().startsWith(`"${exe}`)).length;
const killAll = () => { for (const exe of ["yt-dlp.exe", "ffprobe.exe"]) spawnSync("taskkill", ["/IM", exe, "/T", "/F"]); spawnSync("powershell.exe", ["-NoProfile", "-Command", `Get-CimInstance Win32_Process -Filter "Name = 'powershell.exe'" | Where-Object { $_.CommandLine -like '*AldershotFetcher*' -and $_.ProcessId -ne $PID } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`]); };

function compile() {
  const src = path.join(tmp, "fake.cs"), exe = path.join(tmp, "fake.exe");
  fs.writeFileSync(src, FAKE);
  const r = spawnSync("powershell.exe", ["-NoProfile", "-Command", `Add-Type -TypeDefinition (Get-Content -Raw -Encoding UTF8 '${src}') -OutputAssembly '${exe}' -OutputType ConsoleApplication`], { encoding: "utf8" });
  if (!fs.existsSync(exe)) throw new Error(`The stand-in didn't compile: ${r.stdout}${r.stderr}`);
  return exe;
}

/** One run of the program: what it is handed, in order, and everything it said back. */
async function run(name, exe, make, tasks, { logBlocked = false, secs = 150, newer = null, sour = false, until, flags = {} } = {}) {
  /* A folder with a space in it, as many people's are. */
  const home = path.join(tmp, `${name} home`), dir = path.join(home, "AldershotFetcher"), bin = path.join(dir, "bin");
  fs.mkdirSync(bin, { recursive: true });
  for (const f of ["yt-dlp.exe", "ffprobe.exe", "ffmpeg.exe", "deno.exe"]) fs.copyFileSync(exe, path.join(bin, f));
  fs.writeFileSync(path.join(dir, "token.txt"), "ab".repeat(24));
  if (logBlocked) fs.mkdirSync(path.join(dir, "fetcher.log"));
  const saw = [], left = tasks.slice(); let sent = 0, on = null;
  const server = http.createServer((req, res) => {
    const parts = []; req.on("data", (d) => parts.push(d)); req.on("end", () => {
      const body = Buffer.concat(parts), url = new URL(req.url, "http://x"), p = url.pathname;
      let json = null; try { json = JSON.parse(body.toString("utf8")); } catch { /* Not JSON. */ }
      const e = { at: Date.now(), p, v: url.searchParams.get("v"), fresh: url.searchParams.get("new"), json, size: body.length };
      saw.push(e);
      if (p === "/fetcher/agent.ps1") { res.end(newer ? newer(sent++) : "sorry"); return; }
      if (sour && p.endsWith("/about")) { res.statusCode = 500; res.end("no"); return; }
      if (p === "/pic.jpg") { res.end("jpeg"); return; }
      let out = { ok: true, line: "fine" };
      if (p === "/fetcher/next") { on = left.shift() ?? null; out = { agent: e.v, ...(typeof on === "function" ? on(e) : on ?? {}) }; }
      res.setHeader("content-type", "application/json"); res.end(JSON.stringify(out));
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const site = `http://127.0.0.1:${server.address().port}`, ps1 = path.join(dir, "agent.ps1");
  fs.writeFileSync(ps1, make(site));
  const opts = { StuckSecs: 5, MostSecs: 60, WholeSecs: 60, LookSecs: 8, BeatSecs: 2, SleptSecs: 8, IdleSecs: 1, RestSecs: 0, RestMost: 0, ...flags };
  const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps1, ...Object.entries(opts).flatMap(([k, v]) => [`-${k}`, String(v)])], { env: { ...process.env, LOCALAPPDATA: home, FAKE_SITE: site }, stdio: ["ignore", "pipe", "pipe"] });
  let said = ""; child.stdout.on("data", (d) => (said += d)); child.stderr.on("data", (d) => (said += d));
  const ctx = { saw, pid: child.pid, exe, bin, dir };
  const end = Date.now() + secs * 1000;
  while (Date.now() < end && !until(ctx)) await wait(250);
  await wait(500);
  const asked = fs.existsSync(path.join(bin, "asked.txt")) ? fs.readFileSync(path.join(bin, "asked.txt"), "utf8").trim().split("\n").map((l) => l.replace(/\r$/, "").split("\u001f")) : [];
  const log = logBlocked || !fs.existsSync(path.join(dir, "fetcher.log")) ? "" : fs.readFileSync(path.join(dir, "fetcher.log"), "utf8");
  const file = fs.readFileSync(ps1, "utf8"), stillGoing = alive("yt-dlp.exe");
  killAll(); server.close(); server.closeAllConnections?.();
  return { saw, asked, log, said, file, stillGoing, done: until(ctx) };
}

const J = (n) => `a00000000000000${n}`, job = (n, what, stretch = true) => ({ id: J(n), url: `https://x.example/${what}`, from: stretch ? 1 : null, to: stretch ? 2 : null });
const many = (what, first, ...more) => ({ id: J(first[0]), url: `https://x.example/${what}`, from: first[1], to: first[1] + 4, more: more.map(([n, from]) => ({ id: J(n), from, to: from + 4 })) });
const MANY = () => [many("many", [1, 1], [2, 20.5], [3, 30], [4, 40]), job(5, "good")];
const nexts = (s) => s.filter((e) => e.p === "/fetcher/next"), to = (s, p) => s.filter((e) => e.p === p);
/* From the last thing said about one to the asking for the next. */
const PACED = [job(1, "good"), { look: J(2), kind: "search", ask: "ytsearch5:x" }, job(3, "refused")];
const gaps = (s) => nexts(s).slice(1, 4).map((e) => e.at - s.filter((x) => x.at <= e.at && x !== e && /\/(finish|fail)$|\/look\/[^/]+$/.test(x.p)).at(-1).at);
const ODD = 'ytsearch5:it is "so" & 100% ^ done\\\\ and a \\" more\\';

(async () => {
  const { agentPs1 } = await import("../src/home-fetch-agent.ts"), { AGENT_VERSION } = await import("../src/home-fetch.ts");
  const exe = compile(), fails = [], ok = (what, yes, more = "") => { console.log(`${yes ? "  ok  " : "  FAIL"} ${what}${yes ? "" : `  ${more}`}`); if (!yes) fails.push(what); };
  const v5 = (site) => agentPs1(site).replace(`$Version = '${AGENT_VERSION}'`, "$Version = 'next'");

  if (process.argv.includes("--broken")) {
    /* Each taken out, and the thing it is there for has to go wrong. */
    const one = async (name, from, into, tasks, wrong, more = {}) => {
      const make = (site) => { const t = agentPs1(site); if (!t.includes(from)) throw new Error(`${name}: not in the program any more: ${from}`); return t.replace(from, into); };
      const r = await run(name, exe, make, tasks, { secs: 25, until: () => false, ...more });
      ok(`without it: ${name}`, wrong(r), JSON.stringify(nexts(r.saw).length));
    };
    await one("a frozen download holds everything up", "-gt $StuckSecs)", "-gt 99999)", [job(1, "stuck"), job(2, "good")], (r) => !to(r.saw, `/fetcher/${J(2)}/finish`).length);
    await one("a crawling download looks frozen", "$h = [IO.File]::Open(", "throw 'x'; $h = [IO.File]::Open(", [job(1, "slow")], (r) => to(r.saw, `/fetcher/${J(1)}/fail`).length > 0);
    await one("ffmpeg is left running", "/T /F", "/F", [job(1, "stuck")], (r) => r.stillGoing > 0);
    await one("nothing is heard while it works", "{ Beat $id; $said = $now }", "{ }", [job(1, "slow")], (r) => to(r.saw, "/fetcher/alive").filter((e) => e.json?.id === J(1)).length < 4);
    await one("look-ups go back to back", "      $soon = 12\n      Rest\n", "      $soon = 12\n", PACED, (r) => gaps(r.saw).some((g) => g < 2900), { flags: { RestSecs: 3, RestMost: 5 } });
    await one("a file with nothing in it is sent as a clip", "if ($seconds -le 0) { $missing += $id; continue }", "", MANY(), (r) => to(r.saw, `/fetcher/${J(3)}/finish`).length > 0);
    await one("one bad stretch takes the others with it", "$missing += $id; continue }\n    # Its length", "throw 'lost' }\n    # Its length", MANY(), (r) => !to(r.saw, `/fetcher/${J(4)}/finish`).length);
    await one("whose a video is never arrives", "  Send-About $job.id $about\n", "", [job(1, "good")], (r) => to(r.saw, `/fetcher/${J(1)}/finish`).length > 0 && !to(r.saw, `/fetcher/${J(1)}/about`).length);
    await one("the day a video whose words are read went up never arrives", "    Send-About (\"look/{0}\" -f $look.look) $about\n", "", [{ look: J(1), kind: "words", ask: "https://x.example/captions" }], (r) => to(r.saw, `/fetcher/look/${J(1)}`).length > 0 && !to(r.saw, `/fetcher/look/${J(1)}/about`).length);
    await one("a name with an accent is read wrong", "ReadAllLines($file, [Text.Encoding]::UTF8)", "ReadAllLines($file, [Text.Encoding]::Default)", [job(1, "good")], (r) => to(r.saw, `/fetcher/${J(1)}/about`)[0]?.json?.channel !== "Caf\u00e9 2");
    await one("a log it can't write ends it", "Move-Item -Force $Log \"$Log.old\" }\n  } catch {}", "Move-Item -Force $Log \"$Log.old\" }\n  } catch { throw }", [job(1, "good")], (r) => !to(r.saw, `/fetcher/${J(1)}/finish`).length, { logBlocked: true });
  } else {
    let slept = false, site = "";
    const r = await run("whole", exe, (s) => agentPs1((site = s)), [
      job(1, "good?a=1&b=2"), job(2, "stuck"), job(3, "slow", false), job(4, "refused"),
      { look: J(5), kind: "search", ask: ODD }, { look: J(6), kind: "frames", ask: "https://x.example/stuck", frames: 24 }, { look: J(7), kind: "frames", ask: "https://x.example/v", frames: 24 }, { look: J(9), kind: "words", ask: "https://x.example/captions" },
      job(8, "slow-asleep"), { agent: "next" }, { agent: "next" }, { agent: "next" },
    ], {
      secs: 240,
      newer: (n) => { const t = v5(site); return n === 0 ? t.slice(0, t.length / 2) : n === 1 ? "<html>Something went wrong</html>" : t; },
      until: ({ saw, pid, exe: e }) => {
        if (!slept && to(saw, "/fetcher/alive").filter((x) => x.json?.id === J(8)).length >= 2) { slept = true; spawn(e, ["suspend", String(pid), "14"], { stdio: "ignore" }); }
        return nexts(saw).some((x) => x.v === "next");
      },
    });
    const say = () => JSON.stringify(r.saw.map((e) => [e.p, e.json]).slice(-30)).slice(0, 3000);
    const failed = (n) => to(r.saw, `/fetcher/${J(n)}/fail`).map((e) => e.json.error), finished = (n) => to(r.saw, `/fetcher/${J(n)}/finish`), n = nexts(r.saw);
    ok("the first thing it asks says it has only just started, and the next doesn't", n[0]?.fresh === "1" && n[1]?.fresh === "0");
    ok("a clip comes in whole", finished(1).length === 1 && finished(1)[0].json.seconds === 1.5 && finished(1)[0].json.parts === 1 && to(r.saw, `/fetcher/${J(1)}/part/1`)[0].size === 3, say());
    const about = to(r.saw, `/fetcher/${J(1)}/about`);
    ok("whose it is and when it was put up come with it, letter for letter, once", about.length === 1 && about[0].json?.channel === "Caf\u00e9 2" && about[0].json.title === "T\u2019s" && about[0].json.upload_date === "20190314", JSON.stringify(about.map((e) => e.json)));
    ok("and one whose page wasn't read says nothing", to(r.saw, `/fetcher/${J(4)}/about`).length === 0 && failed(4).length === 1);
    ok("its address reaches yt-dlp as it was given", r.asked.some((a) => a.at(-1) === "https://x.example/good?a=1&b=2" && a.includes("*1.0-2.0")), JSON.stringify(r.asked[1]));
    ok("a frozen one is stopped, says why, and the next is begun", failed(2)[0] === "The download got stuck and was stopped" && finished(3).length === 1, say());
    ok("one that is only slow is left to finish", failed(3).length === 0 && finished(3).length === 1, say());
    ok("it says it is still at it all the while", to(r.saw, "/fetcher/alive").filter((e) => e.json?.id === J(3)).length >= 5);
    ok("what YouTube said arrives letter for letter", failed(4)[0] === "ERROR: [youtube] x: Sign in to confirm you’re not a bot.", JSON.stringify(failed(4)));
    ok("odd words to search for arrive as they were", r.asked.some((a) => a.at(-1) === ODD) && to(r.saw, `/fetcher/look/${J(5)}`).length === 1, JSON.stringify(r.asked.filter((a) => a.at(-1).startsWith("ytsearch"))));
    ok("a frozen look is stopped too", /taking too long/.test(to(r.saw, `/fetcher/look/${J(6)}/fail`)[0]?.json.error ?? ""), say());
    ok("a video's own pictures are brought", to(r.saw, `/fetcher/look/${J(7)}/sheet/0`).length === 1 && to(r.saw, `/fetcher/look/${J(7)}`)[0]?.json.title === "T’s", say());
    const words = r.saw.filter((e) => e.p.startsWith(`/fetcher/look/${J(9)}`));
    ok("a video's words come with whose it is and its day, which arrive first", words.map((e) => e.p.split("/").at(-1)).join() === `about,${J(9)}` && words[0].json?.upload_date === "20190314" && Array.isArray(words[1].json?.events), JSON.stringify(words.map((e) => [e.p, e.json])));
    ok("asleep halfway, it begins that one again and it isn't a failure", slept && r.asked.filter((a) => a.at(-1).includes("slow-asleep")).length === 2 && finished(8).length === 1 && failed(8).length === 0, say());
    ok("half a new version, or a page saying sorry, never replaces it", to(r.saw, "/fetcher/agent.ps1").length === 3 && n.filter((e) => e.v === AGENT_VERSION).length === 12);
    ok("a whole one does, and is running", r.done && r.file.includes("$Version = 'next'") && n.at(-1).fresh === "1", say());
    ok("nothing it started is left running", r.stillGoing === 0, String(r.stillGoing));
    if (fails.length) console.log(`\n${r.log}\n${r.said}`);

    const m = await run("many", exe, agentPs1, MANY(), { secs: 60, until: ({ saw }) => to(saw, `/fetcher/${J(5)}/finish`).length > 0 }), one = m.asked.filter((a) => a.at(-1).endsWith("/many"));
    ok("four stretches of one video are one run of yt-dlp", one.length === 1 && one[0].filter((x) => x === "--download-sections").length === 4 && one[0].includes("*20.5-24.5"), JSON.stringify(one));
    ok("one that fails and one that comes broken are said to have failed, and the others are kept", [2, 3].every((n) => to(m.saw, `/fetcher/${J(n)}/fail`).length === 1 && !to(m.saw, `/fetcher/${J(n)}/finish`).length) && [1, 4].every((n) => to(m.saw, `/fetcher/${J(n)}/finish`).length === 1 && !to(m.saw, `/fetcher/${J(n)}/fail`).length), JSON.stringify(m.saw.map((e) => [e.p, e.json])).slice(0, 3000) + m.log);
    ok("each goes to its own", to(m.saw, `/fetcher/${J(1)}/part/1`)[0]?.size === 4 && to(m.saw, `/fetcher/${J(4)}/part/1`)[0]?.size === 5);
    let nod = false;
    const z = await run("many-asleep", exe, agentPs1, [many("many-asleep", [1, 1], [4, 40])], { secs: 120, until: ({ saw, pid, exe: e }) => { if (!nod && to(saw, "/fetcher/alive").filter((x) => x.json?.id === J(1)).length >= 3) { nod = true; spawn(e, ["suspend", String(pid), "14"], { stdio: "ignore" }); } return to(saw, `/fetcher/${J(4)}/finish`).length > 0; } }), twice = z.asked.filter((a) => a.at(-1).endsWith("many-asleep"));
    ok("asleep halfway, only what hadn't come is fetched again", z.done && twice.length === 2 && twice[1].filter((x) => x === "--download-sections").length === 1 && twice[1].includes("*40.0-44.0") && to(z.saw, `/fetcher/${J(1)}/finish`).length === 1 && !z.saw.some((e) => e.p.endsWith("/fail")), JSON.stringify(twice) + z.log);

    const c = await run("paced", exe, agentPs1, PACED, { secs: 60, until: ({ saw }) => nexts(saw).length > 3, flags: { RestSecs: 3, RestMost: 5 } });
    ok("it waits between one and the next, look-ups and failures included", c.done && gaps(c.saw).every((g) => g >= 2900 && g < 9000), JSON.stringify(gaps(c.saw)));

    const s = await run("sour", exe, agentPs1, [job(1, "good")], { sour: true, secs: 40, until: ({ saw }) => to(saw, `/fetcher/${J(1)}/finish`).length > 0 });
    ok("a site that won't have it doesn't cost the clip", s.done && !to(s.saw, `/fetcher/${J(1)}/fail`).length, s.said);

    const b = await run("blocked", exe, agentPs1, [job(1, "good")], { logBlocked: true, secs: 40, until: ({ saw }) => to(saw, `/fetcher/${J(1)}/finish`).length > 0 });
    ok("a log it can't write doesn't stop it", b.done, b.said);
  }
  killAll();
  console.log(fails.length ? `\n${fails.length} failed.` : "\nThe home downloader does what it says.");
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); killAll(); process.exit(1); });
