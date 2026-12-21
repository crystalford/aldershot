/**
 * HOW WELL EACH MODEL READS THE CONVERSATION — measured from CI against the
 * live models (the sandbox can't reach them; GitHub's runners can).
 *
 * Thirty things a person might type, each with the action it means, sent
 * through the product's own router prompt and schema (src/film-route.ts),
 * scored by the product's own reader. Prints, per model: how many it got
 * right, how many came back outside the schema, and how long each took —
 * the time a person waits with the box open.
 *
 * Run with .github/workflows/probe.yml (a probe/** branch, or by hand).
 */
import { ROUTE_SCHEMA, readRoute, routeSystem, routeUser, type Intent } from "../src/film-route.ts";
import { filmFrom, sampleFilmPlan } from "../src/film-store.ts";

const ACCOUNT = process.env.CLOUDFLARE_ACCOUNT_ID, TOKEN = process.env.CLOUDFLARE_API_TOKEN;
if (!ACCOUNT || !TOKEN) { console.log("no Cloudflare credentials in this run"); process.exit(1); }
const film = filmFrom(sampleFilmPlan(), {});

/* [what was typed, the scene open or null, the action it means, the scene it names or undefined]. */
const SET: Array<[string, string | null, Intent, string?]> = [
  ["how's the mercury bit coming along", null, "needs", "s3"],
  ["is this scene done yet", "s2", "needs"],
  ["what's still missing here", "s4", "needs"],
  ["go ahead and get pictures for all the empty shots", null, "fill"],
  ["can the crew sort out the disney section", null, "fill", "s2"],
  ["finish off this one", "s3", "fill"],
  ["subs please", null, "rule"],
  ["get rid of the subtitles", null, "rule"],
  ["put all the credits at the end instead", null, "rule"],
  ["no more crossfades between sections", null, "rule"],
  ["I want every claim sourced", null, "rule"],
  ["make the opening feel more like a 60s newsreel", null, "direction"],
  ["this part should feel colder and more clinical", "s4", "direction"],
  ["use actual NASA footage for the launch", null, "direction"],
  ["I'd like to read the entire script into the mic in one sitting", null, "record_all"],
  ["let me see what scout brought back", null, "look_through"],
  ["show me the new stuff", null, "look_through"],
  ["how many lines do I still need to record", null, "voice_left"],
  ["how much voiceover is left", null, "voice_left"],
  ["it runs way too long", null, "too_long"],
  ["can we tighten the middle", null, "too_long"],
  ["did mcluhan actually say the medium is the message", null, "question"],
  ["where does von braun talk about disney in my footage", null, "question"],
  ["what year did mercury launch according to the film", null, "question"],
  ["keep an eye on the pacing near the end", null, "note"],
  ["remind me to check the music rights", null, "note"],
  ["the second interview landed well", null, "note"],
  ["honestly I am not sure the opening is strong enough, what do you reckon", null, "talk"],
  ["do you think this scene drags", "s3", "talk"],
  ["how would you approach the ending", null, "talk"],
  ["greag", null, "unclear"],
  ["asdf", null, "unclear"],
  ["???", null, "unclear"],
];

const MODELS: Array<[string, string]> = [
  ["glm-5.3 low", "@cf/zai-org/glm-5.3"],
  ["inkling-2-small low", "@cf/thinkingmachines/inkling-2-small"],
  ["deepseek-v4.1-flash low", "@cf/deepseek-ai/deepseek-v4.1-flash-1017"],
  ["gemma-4-26b", "@cf/google/gemma-4-26b-a4b-it"],
];

for (const [name, model] of MODELS) {
  let right = 0, sceneRight = 0, scenes = 0, outside = 0, total = 0;
  const times: number[] = [];
  const wrong: string[] = [];
  for (const [text, scope, want, wantScene] of SET) {
    const t0 = Date.now();
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/ai/run/${model}`, {
      method: "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: JSON.stringify({
        messages: [{ role: "system", content: routeSystem() }, { role: "user", content: routeUser(text, film, scope) }],
        response_format: { type: "json_schema", json_schema: ROUTE_SCHEMA },
        max_tokens: 2000,
        temperature: 0,
        ...(model.includes("gemma") ? {} : { reasoning_effort: "low" }),
      }),
    });
    times.push((Date.now() - t0) / 1000);
    total += 1;
    const j = (await res.json().catch(() => null)) as { result?: unknown } | null;
    const r = j?.result ? readRoute(j.result, film) : null;
    if (!r) { outside += 1; wrong.push(`${text} → (no answer, HTTP ${res.status})`); continue; }
    if (r.intent === want) right += 1;
    else wrong.push(`${text} → ${r.intent}${r.rule ? `/${r.rule}:${r.on}` : ""} (meant ${want})`);
    if (wantScene) { scenes += 1; if (r.scene === wantScene) sceneRight += 1; }
  }
  times.sort((a, b) => a - b);
  const med = times[Math.floor(times.length / 2)], p90 = times[Math.floor(times.length * 0.9)];
  console.log(`\n== ${name}: RIGHT ${right} of ${total} · scene named ${sceneRight} of ${scenes} · outside the schema ${outside} · median ${med.toFixed(1)}s · 90th ${p90.toFixed(1)}s`);
  for (const w of wrong) console.log(`     ${w}`);
}
