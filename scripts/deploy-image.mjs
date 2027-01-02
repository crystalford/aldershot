/**
 * THE MACHINES' IMAGE, BUILT ONLY WHEN IT CHANGES.
 *
 * `wrangler deploy`, given a Dockerfile, builds the image every time. On a
 * fresh runner that is torch, a 1.26 GB model and everything else from
 * nothing, and no two builds of them come out byte for byte the same: so every
 * deploy, one that changed a word on a page included, pushed the whole image
 * again (three to twenty-four minutes, and one on 1 Jan 2027 outlived its own
 * login) and then replaced every running machine with one that had to fetch
 * it. Work that was going stopped with them.
 *
 * Here the image is called by what is in container/. If that one is in the
 * registry it is used as it is: nothing is built, nothing is pushed, and
 * Cloudflare sees no change, so no machine is touched. If it isn't, it is
 * built on top of the one that is running, and only what differs is pushed.
 *
 * It points wrangler.jsonc at the image, in the runner's own copy. Anything
 * going wrong here leaves that file alone and says so, and the deploy builds
 * it the way it used to.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";

const HOST = "registry.cloudflare.com", DOCKERFILE = '"image": "./container/Dockerfile"', DRAWING = '"image": "./drawing/Dockerfile"', LIGHT = /"image": "\.\/container\/Dockerfile",\s*"image_vars": \{ "ON": "base" \}/g;
/** The two images out of the one Dockerfile (decision 243): what makes videos, and what has the aligner's model as well. And what draws code written for a video (decision 274), out of a folder of its own. */
export const IMAGES = [{ name: "aldershot-encoder", on: "base" }, { name: "aldershot-aligner", on: "aligns" }, { name: "aldershot-drawing", on: null, dir: "drawing" }];

/** A sum of every file the image is built from: where it is, and what is in it. */
export function keyOf(dir) {
  const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath ?? f.path, f.name)).filter((f) => !/__pycache__|node_modules/.test(f)).sort();
  const sum = createHash("sha256");
  for (const f of files) sum.update(`${relative(dir, f)}\0${createHash("sha256").update(readFileSync(f)).digest("hex")}\n`);
  return sum.digest("hex").slice(0, 20);
}

/** wrangler.jsonc with each kind of machine on its image: the two built without the model on `light`, and the aligner on `full`. */
export function pointedAt(text, light, full, drawing) {
  const n = text.match(LIGHT)?.length ?? 0, all = text.split(DOCKERFILE).length - 1;
  if (n !== 2 || all !== 3) throw new Error(`expected two machines without the model and one with it in wrangler.jsonc, found ${n} and ${all - n}`);
  if (text.split(DRAWING).length !== 2) throw new Error("expected one machine that draws in wrangler.jsonc");
  return text.replace(DRAWING, `"image": ${JSON.stringify(drawing)}`).replace(LIGHT, `"image": ${JSON.stringify(light)}`).replace(DOCKERFILE, `"image": ${JSON.stringify(full)}`);
}

/** One image, built and pushed if it isn't there yet. `run` does a program, `quiet` one whose failing is an answer. */
export async function imageFor({ dir, account, name, on, run, quiet, login, running }) {
  const ref = `${HOST}/${account}/${name}:c-${keyOf(dir)}`;
  await login();
  if (quiet("docker", ["manifest", "inspect", ref])) return { ref, built: false };
  /* What is on the machines now, for the layers they have in common. Only one this made itself: others don't say how they were built. */
  const now = ((await running().catch(() => [])) ?? []).find((x) => String(x).includes(`/${name}:c-`));
  run("docker", ["build", "--platform", "linux/amd64", ...(on ? ["--build-arg", `ON=${on}`] : []), "--build-arg", "BUILDKIT_INLINE_CACHE=1", ...(now ? ["--cache-from", now] : []), "-t", ref, dir]);
  /* The building can take a while and a login doesn't last. */
  await login();
  run("docker", ["push", ref]);
  return { ref, built: true };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new Error("no Cloudflare account to put it in");
  const run = (p, a) => void execFileSync(p, a, { stdio: "inherit" });
  const quiet = (p, a) => { try { execFileSync(p, a, { stdio: "ignore" }); return true; } catch { return false; } };
  const login = async () => {
    const out = execFileSync("npx", ["wrangler", "containers", "registries", "credentials", HOST, "--push", "--pull", "--expiration-minutes", "60", "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
    const c = JSON.parse(out.slice(out.indexOf("{")));
    /* The password goes in by the side door, never on a line that is printed. */
    execFileSync("docker", ["login", HOST, "-u", c.username, "--password-stdin"], { input: c.password, stdio: ["pipe", "ignore", "inherit"] });
  };
  const running = async () => {
    const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/containers/applications`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
    return ((await r.json()).result ?? []).filter((a) => a.name.startsWith("aldershot-")).map((a) => a.configuration?.image);
  };
  const refs = [];
  for (const image of IMAGES) {
    const began = Date.now(), { ref, built } = await imageFor({ dir: "container", account, ...image, run, quiet, login, running });
    refs.push(ref);
    console.log(`  ${built ? "built and pushed" : "already there, nothing to build"}: ${image.name}:${ref.split(":").pop()} (${Math.round((Date.now() - began) / 1000)}s)`);
  }
  writeFileSync("wrangler.jsonc", pointedAt(readFileSync("wrangler.jsonc", "utf8"), refs[0], refs[1], refs[2]));
}
