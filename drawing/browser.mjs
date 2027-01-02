/**
 * A browser, driven down a pipe: nothing to install, and no port for anything
 * to knock on. It can reach nothing: every address fails to resolve, and what
 * it asks for is answered here or not at all.
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const FLAGS = ["--headless=new", "--remote-debugging-pipe", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-component-update", "--disable-sync", "--disable-default-apps", "--mute-audio", "--hide-scrollbars", "--force-color-profile=srgb", "--force-device-scale-factor=1", "--disable-dev-shm-usage", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows",
  "--host-resolver-rules=MAP * ~NOTFOUND", "--proxy-server=127.0.0.1:9", "--proxy-bypass-list=<-loopback>", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp", "--no-sandbox"];
/** Drawing in 3D needs a graphics card, which is made up here in software; without one everything else is twice as quick. */
const CARD = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], NONE = ["--disable-gpu", "--disable-software-rasterizer"];

export async function browser(/** The user it runs as: one that owns nothing. */ as, card = false) {
  const home = await mkdtemp(join(tmpdir(), "draw-"));
  if (as) await (await import("node:fs/promises")).chown(home, as, as);
  const p = spawn(process.env.CHROME || "chromium", [...FLAGS, ...(card ? CARD : NONE), `--user-data-dir=${home}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe", "pipe", "pipe"], env: { HOME: home, PATH: process.env.PATH, FONTCONFIG_PATH: "/etc/fonts" }, ...(as ? { uid: as, gid: as } : {}) });
  let id = 0, said = "", rest = Buffer.alloc(0), over = null;
  const waits = new Map(), ears = new Map();
  p.stderr.on("data", (d) => { said = (said + d).slice(-2000); });
  const end = (why) => { over ??= new Error(why); for (const w of waits.values()) w.no(over); waits.clear(); };
  p.on("error", (e) => end(`the browser didn't start: ${e.message}`));
  p.on("exit", (c) => { end(`the browser stopped (${c}) ${said.trim().split("\n").at(-1) ?? ""}`); rm(home, { recursive: true, force: true }).catch(() => {}); });
  p.stdio[3].on("error", () => {});
  p.stdio[4].on("data", (d) => {
    rest = Buffer.concat([rest, d]);
    for (let n; (n = rest.indexOf(0)) >= 0;) {
      const m = JSON.parse(rest.subarray(0, n).toString()); rest = rest.subarray(n + 1);
      if (m.id) { const w = waits.get(m.id); waits.delete(m.id); if (w) m.error ? w.no(new Error(m.error.message)) : w.yes(m.result); }
      else ears.get(m.sessionId)?.(m.method, m.params);
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((yes, no) => { if (over) return no(over); const n = ++id; waits.set(n, { yes, no }); p.stdio[3].write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0"); });
  return {
    /** A page of its own. `answer` gives what an address on it holds, or nothing. */
    async page(w, h, answer, heard) {
      const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true }), { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true }), to = (m, q) => send(m, q, sessionId);
      ears.set(sessionId, (m, q) => {
        if (m === "Fetch.requestPaused") void (async () => { const a = await answer(new URL(q.request.url)).catch(() => null); await (a ? to("Fetch.fulfillRequest", { requestId: q.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: a.type }, { name: "access-control-allow-origin", value: "*" }, ...(a.policy ? [{ name: "content-security-policy", value: a.policy }] : [])], body: a.body.toString("base64") }) : to("Fetch.failRequest", { requestId: q.requestId, errorReason: "BlockedByClient" })); })().catch(() => {});
        else heard(m, q);
      });
      await to("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
      await Promise.all([to("Page.enable"), to("Runtime.enable"), to("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false })]);
      const run = async (expression, ms) => {
        let late; const slow = new Promise((_, no) => { late = setTimeout(() => no(new Error("SLOW")), ms); });
        try { const r = await Promise.race([to("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }), slow]); if (r.exceptionDetails) throw Object.assign(new Error(wrong(r.exceptionDetails)), { theirs: true }); return r.result.value; } finally { clearTimeout(late); }
      };
      return { to, run };
    },
    stop() { end("stopped"); p.kill("SIGKILL"); },
  };
}
/** What went wrong in somebody's code, and where in it. */
export function wrong(d) {
  const says = (d.exception?.description ?? d.exception?.value ?? d.text ?? "It went wrong").toString(), lines = says.split("\n"), at = /(piece|look)\.js:(\d+):(\d+)/.exec(says) ?? (d.url && /(piece|look)\.js/.test(d.url) ? [null, /look/.test(d.url) ? "look" : "piece", d.lineNumber + 1, d.columnNumber + 1] : null);
  return `${lines[0].slice(0, 400)}${at ? ` (line ${at[2]} of the ${at[1] === "look" ? "video's look" : "code"})` : ""}`;
}
