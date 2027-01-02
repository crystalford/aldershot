/**
 * EVERY SURFACE A PERSON CAN SEE, DERIVED RATHER THAN LISTED.
 *
 * Two scripts kept their own hand-written list of pages: `check-fidelity.cjs`
 * had nine route literals and `walk.cjs` six surfaces, four of which were
 * retired pages. Between them they never reached Words, Shorts, five of
 * Footage's seven tabs, /eval, /plan/:id, /r/:token, the Scout board, /home,
 * /sources/:id or the signed-out landing page — ten surfaces, several with no
 * test either. Every defect the prototype comparison found this month was on a
 * page one of those lists had simply never mentioned.
 *
 * A list maintained by hand goes stale the first time somebody adds a route
 * and does not think of it. So this reads `src/index.ts` and works out which
 * routes render HTML, and the two scripts read this.
 *
 * HOW IT DECIDES A ROUTE IS A PAGE: the handler returns a document — `c.html(`
 * or a Response declaring `text/html`. Both, because /r/:token does the
 * second, and a detector that only knew the first missed THE ONLY PAGE THIS
 * PRODUCT SHOWS THE PUBLIC. A route whose handler is a named function
 * (`app.get("/", roomHandler)`) is followed to that function, and one that
 * calls a named handler inside its own body is followed too.
 *
 * WHAT IT CANNOT DO. A redirect is not a page and is not listed — /projects
 * and /clipping 303 and 302 into surfaces that are. An overlay reached by
 * pressing something (Before you post, the recorder, the export fan) has no
 * URL and cannot appear here; those are driven, not crawled.
 */
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const SRC = join(__dirname, "..", "src", "index.ts");

/**
 * What counts as returning a document.
 *
 * `c.html(` is the usual way and `text/html` on a hand-built Response is the
 * other. /r/:token takes the second route — `new Response(body, { headers: {
 * "content-type": "text/html; charset=utf-8" } })` — so a detector that knew
 * only about c.html left the one page shown to the public out of every crawl.
 */
const RENDERS = /c\.html\(|text\/html/;

/** Assets and endpoints that answer with bytes or JSON, never a document. */
const isPage = (route) => !route.startsWith("/api/") && !/\.(js|svg|ico)$/.test(route);

/**
 * Every route whose handler returns a document, as declared.
 *
 * Returns the route patterns, `:param` and all. Expansion into real URLs
 * needs a running server and lives in `expand` below.
 */
function declared(source = readFileSync(SRC, "utf8")) {
  /*
   * A HANDLER ENDS AT THE NEXT TOP-LEVEL STATEMENT, whatever kind it is.
   *
   * Two wrong versions before this one, both of which mislabelled a route:
   *
   * 1. "from one app.get to the next app.get at column 0" swallowed anything
   *    between them. /projects is a one-line redirect followed by
   *    `const roomHandler = ...`, so its window picked up roomHandler's
   *    `c.html(` and a 303 was listed as a page — which would have put a
   *    redirect in the crawl and reported a surface under a URL nobody uses.
   *
   * 2. Balancing the call's own parentheses, which this file defeats: the
   *    bodies are full of template literals holding `${...}` and the odd
   *    nested backtick, so the scan ran past the close and swallowed later
   *    handlers. /media/* and /api/projects/:id/receipts both came back as
   *    pages, and neither returns a document.
   *
   * The boundary that actually holds is the next line beginning at column 0
   * with a statement — another route, a const, a function. Every route in
   * src/index.ts is written that way, and so is every named handler.
   */
  const lines = source.split("\n");
  const TOP = /^(app\.(?:get|post|put|patch|delete|all|on|use)\(|const |let |function |async function |export )/;

  const bodyFrom = (i) => {
    let end = i + 1;
    while (end < lines.length && !TOP.test(lines[end])) end += 1;
    return lines.slice(i, end).join("\n");
  };

  /* Named handlers, so `app.get("/", roomHandler)` can be followed. */
  const named = new Map();
  lines.forEach((line, i) => {
    const m = /^const (\w+)\s*=\s*async \(c[:\s)]/.exec(line) ?? /^async function (\w+)\(c[:\s)]/.exec(line);
    if (m) named.set(m[1], bodyFrom(i));
  });

  const pages = [];
  const htmlUnderApi = [];
  lines.forEach((line, i) => {
    const m = /^app\.get\("([^"]+)"\s*,\s*(.*)$/.exec(line);
    if (!m) return;
    const route = m[1];
    let body = bodyFrom(i);
    /*
     * FOLLOW THE HANDLERS, both ways they are written.
     *
     * `app.get("/home", homeHandler)` passes one, and `/` CALLS one — it is
     * `visitor ? roomHandler(c) : homeHandler(c)`, so its own body holds no
     * `c.html(` at all and the root of the product was missing from this list.
     * Which is also the fact worth knowing about it: signed out, / renders the
     * landing site, so it is two surfaces at one URL.
     */
    const ref = /^(\w+)\s*\)\s*;/.exec(m[2].trim());
    if (ref && named.has(ref[1])) body = named.get(ref[1]);
    for (const [name, handler] of named) {
      if (new RegExp(`\\b${name}\\(c\\b`).test(body)) body += "\n" + handler;
    }
    if (!RENDERS.test(body)) return;
    if (isPage(route)) pages.push(route);
    else htmlUnderApi.push(route);
  });

  /*
   * ROUTES A CATCH-ALL ALREADY SWALLOWED.
   *
   * `/p/:id/:stagePath` matches `/p/<id>/receipts` and `/p/<id>/before-post`
   * too, and answers notFound for anything not in EDITOR_PATHS. Hono matches
   * in registration order, so a literal sibling registered AFTER it is dead:
   * it 404s on every request and nothing says why.
   *
   * This has happened twice — the receipts admin page and the Before you post
   * sheet — and both times the route looked completely correct in isolation.
   * /p/:id/scout escaped it only by being declared further up the file.
   */
  const shadowed = [];
  const order = [...source.matchAll(/^app\.get\("([^"]+)"/gm)].map((m) => ({ route: m[1], at: m.index }));
  for (const wild of order) {
    const parts = wild.route.split("/");
    if (parts.length !== 4 || !parts[2].startsWith(":") || !parts[3].startsWith(":")) continue;
    for (const other of order) {
      if (other.at <= wild.at) continue;
      const bits = other.route.split("/");
      if (bits.length !== 4 || bits[1] !== parts[1] || !bits[2].startsWith(":") || bits[3].startsWith(":")) continue;
      shadowed.push({ route: other.route, by: wild.route });
    }
  }

  return { pages, htmlUnderApi, shadowed };
}

/**
 * The query enumerations, read out of the types that define them.
 *
 * A tab list copied into this file would be a second place to add a tab, and
 * the first thing anybody forgets. `RoomTab` and `FootTab` are exported unions
 * and `EDITOR_PATHS` is a Set literal, so all three are read where they live.
 */
function enums() {
  const read = (file) => readFileSync(join(__dirname, "..", "src", file), "utf8");
  const union = (text, name) => {
    const m = new RegExp(`export type ${name} =([^;]+);`).exec(text);
    return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
  };
  const setOf = (text, name) => {
    const m = new RegExp(`const ${name} = new Set\\(\\[([^\\]]+)\\]`).exec(text);
    return m ? [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]) : [];
  };
  return {
    roomTabs: union(read("ui/pages/room.ts"), "RoomTab"),
    footTabs: union(read("ui/pages/footage.ts"), "FootTab"),
    editorPaths: setOf(read("index.ts"), "EDITOR_PATHS"),
    /* Footage's three tabs INSIDE a project. They are query parameters on an
       editor path, so nothing above expands them: the crawl visited
       /p/:id/footage and never the two tabs beside it, which is exactly the
       blind spot this file exists to close. */
    projFootTabs: union(read("ui/pages/cut.ts"), "ProjFootTab"),
  };
}

/**
 * Real URLs, with ids discovered from the running server.
 *
 * `fetchJson` is injected so this stays testable without a server, and the
 * ids come from the product's own endpoints rather than from a fixture file:
 * a crawl that only ever visits made-up ids is a crawl of pages nobody has.
 */
async function expand(opts) {
  const { base, fetchJson } = opts;
  const { pages, htmlUnderApi, shadowed } = declared();
  const E = enums();

  const first = async (path, key) => {
    try {
      const body = await fetchJson(base + path);
      const rows = body?.[key] ?? [];
      return rows[0]?.id ?? null;
    } catch {
      return null;
    }
  };

  const sourceId = await first("/api/sources", "sources");
  /*
   * A FILM IS A PROJECT, AND NOT THE ONE TO CRAWL THE EDITOR WITH.
   *
   * /p/:id/cut sends a project with a film plan to /p/:id/film, so taking the
   * first project blind would crawl the film six times under six editor URLs
   * whenever the sample film was the newest project — and the editor not at
   * all. Films are listed by /api/films and crawled at their own route.
   */
  let fromOthers = null;
  const films = await (async () => {
    try {
      /* The sample first: it is the film the fixture works on (finds, a
         drawing waiting), and an account can have films of its own. */
      const all = (await fetchJson(base + "/api/films"))?.films ?? [];
      fromOthers = all.find((f) => f.title === "Clips from other people, a fixture")?.id ?? null;
      return [...all.filter((f) => f.sample), ...all.filter((f) => !f.sample)].map((f) => f.id);
    } catch {
      return [];
    }
  })();
  const filmId = opts.filmId ?? films[0] ?? null;
  const projectId = await (async () => {
    try {
      const rows = (await fetchJson(base + "/api/projects"))?.projects ?? [];
      /* Nor one still being collected: its /cut goes to its material, crawled at its own route. */
      return rows.find((p) => !films.includes(p.id) && p.kind !== "collection")?.id ?? null;
    } catch {
      return null;
    }
  })();
  /* GET /api/plans exists so this can reach /plan/:id. Nothing listed plans
     before, which made the page unreachable for a person AND for every check
     — a page the product cannot list is a page nothing can find. */
  const planId = opts.planId ?? (await first("/api/plans", "plans"));

  /* Every state a pile is in is its own page to look at: waiting, only notes, sorted, written. */
  const piles = await (async () => { try { return ((await fetchJson(base + "/api/piles"))?.piles ?? []).map((p) => p.id); } catch { return []; } })();

  /* The site's own mail (src/mail.ts): the owner's alone, and only what has come. */
  const mail = await (async () => { try { return (await fetchJson(base + "/api/mail"))?.threads ?? []; } catch { return []; } })();

  /*
   * One entry per DECLARED route, so a route with nothing to expand it with is
   * reported rather than silently dropped. `why` is what a person reads when a
   * surface could not be reached — "no project in this account" is a fixture
   * problem and "no rule for this route" is a bug in this file.
   */
  const out = [];
  const add = (route, urls, why) => out.push({ route, urls, ...(why ? { why } : {}) });

  for (const route of pages) {
    if (route === "/") {
      add(route, ["/", ...E.roomTabs.map((t) => `/?tab=${t}`)]);
    } else if (route === "/footage") {
      add(route, ["/footage", ...E.footTabs.map((t) => `/footage?tab=${t}`)]);
    } else if (route === "/p/:id/:stagePath") {
      add(
        route,
        projectId
          ? E.editorPaths.flatMap((p) =>
              p === "footage"
                ? [`/p/${projectId}/footage`, ...E.projFootTabs.map((t) => `/p/${projectId}/footage?tab=${t}`)]
                : [`/p/${projectId}/${p}`],
            )
          : [],
        projectId ? null : "no project in this account",
      );
    } else if (route === "/footage/seen") {
      /* Nothing asked. A search has a machine to ask, which there isn't here. */
      add(route, ["/footage/seen"]);
    } else if (route === "/footage/file") {
      /* Everything on one person (src/person-file.ts): the group the fixture makes. */
      add(route, ["/footage/file?g=fixture-group"]);
    } else if (route === "/footage/story") {
      /* One story told more than once (src/story.ts): the one the fixture keeps. */
      add(route, ["/footage/story?id=fixture-story"]);
    } else if (route === "/oauth/authorize") {
      /* The page that asks, for the fixture's own app (scripts/seed-fixture.cjs, `fix-client`). Looking at it connects nothing: that takes the press. */
      add(route, ["/oauth/authorize?response_type=code&client_id=fix-client&redirect_uri=" + encodeURIComponent("http://localhost:9123/cb") + "&state=fixture&code_challenge=" + "A".repeat(43) + "&code_challenge_method=S256"]);
    } else if (route === "/house/read/:doc") {
      /* The owner's documents (src/materials.ts, HOUSE_DOCS): each one read. */
      add(route, ["/house/read/words", "/house/read/decisions", "/house/read/design-language"]);
    } else if (route === "/p/:id/said") {
      /* What they said, by year (src/said-by-year.ts): nothing asked, its words found, gone through by meaning with two that don't agree, and one that couldn't be. Looking asks nobody for anything. */
      add(route, filmId ? ["", "?q=the%20harbour", "?q=the%20storm", "?q=the%20boats"].map((x) => `/p/${filmId}/said${x}`) : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/turn") {
      /* What only a person can do (src/turn.ts): each kind there is on the fixture's film, and on the one of other people's clips. */
      add(route, [filmId, fromOthers].filter(Boolean).flatMap((id) => ["", "?on=decide", "?on=record", "?note=moved", "?note=late"].map((x) => `/p/${id}/turn${x}`)), filmId ? null : "no film in this account");
    } else if (route === "/p/:id/material") {
      /* What a project is made from (src/material.ts): one still being collected, with a piece of each kind and one open, and a film's own. */
      const kept = await (async () => { try { return ((await fetchJson(base + "/api/projects"))?.projects ?? []).filter((p) => p.kind === "collection").map((p) => p.id); } catch { return []; } })();
      add(route, [...kept.slice(0, 2).flatMap((id) => [`/p/${id}/material`, `/p/${id}/material?piece=fixture-quote-${id}`, `/p/${id}/material?piece=fixture-clip-${id}`, `/p/${id}/material?piece=fixture-question-${id}`]), ...(filmId ? [`/p/${filmId}/material`] : [])], kept.length || filmId ? null : "no project in this account");
    } else if (route === "/mail/t/:id") {
      add(route, mail.slice(0, 2).map((id) => `/mail/t/${id}`), mail.length ? null : "no mail in this account");
    } else if (route === "/mail/file/:id") {
      add(route, [], "a letter's file, only ever downloaded");
    } else if (route === "/pile/:id") {
      add(route, piles.slice(0, 6).map((id) => `/pile/${id}`), piles.length ? null : "no pile in this account");
    } else if (route === "/plan/:id") {
      add(route, planId ? [`/plan/${planId}`] : [], planId ? null : "no plan in this account");
    } else if (route === "/p/:id/before-post") {
      /* The checklist a person reads before posting. It answered only as a
         .txt download until 28 Oct, so no crawl had ever seen it. */
      add(route, projectId ? [`/p/${projectId}/before-post`] : [], projectId ? null : "no project in this account");
    } else if (route === "/p/:id/receipts") {
      /* Where the maker publishes or takes down the public receipts page. It
         answered at /api/projects/:id/receipts until 28 Oct — the second
         human page found at a machine URL by this inventory. */
      add(route, projectId ? [`/p/${projectId}/receipts`] : [], projectId ? null : "no project in this account");
    } else if (route === "/p/:id/film") {
      /* The Studio led by a script (doc 22, row 9b). Reached through
         /api/films; the fixture presses the sample film so there is one. */
      /* And its Rules lens: the same route with the middle column changed
         (src/ui/pages/film.ts), so its words are read like any page's. */
      /* And opened part-way in (`?play=`), on the fixture's generated shot:
         the player only runs the code that shows and moves a picture when
         the clock is on one, and at the film's start it never is. The sample
         film's fifth scene starts at 4:00 and its second shot, the one the
         fixture generates, runs from 4:30 for twenty seconds. And on its
         globe, the second shot of "Already landed", from 13:45 for fifteen:
         the player wraps the picture on the ball only when the clock is there.
         And on its rack focus, the one shot of "Lost in translation", from
         12:45 for thirty: the player draws a still from its depth only there. */
      add(route, filmId ? [`/p/${filmId}/film`, `/p/${filmId}/film?lens=fix`, `/p/${filmId}/film?lens=library`, `/p/${filmId}/film?lens=whole`, `/p/${filmId}/film?lens=todo`, `/p/${filmId}/film?lens=script`, `/p/${filmId}/film?lens=timeline`, `/p/${filmId}/film?lens=argument`, `/p/${filmId}/film?lens=rules`, `/p/${filmId}/film?play=275`, `/p/${filmId}/film?play=830`, `/p/${filmId}/film?play=770`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/shot") {
      /* One shot, edited (src/ui/pages/film-shot.ts): a line of yours, and
         someone else's words, which the page shows without a box. And the
         fixture's generated shot (s5:1), with its picture under its label,
         and its globe (s14:1), which the page draws with the engine, and
         its rack focus (s13:0), with the move chosen and its depth read. */
      add(route, filmId ? [`/p/${filmId}/film/shot?at=s1%3A2`, `/p/${filmId}/film/shot?at=s1%3A0`, `/p/${filmId}/film/shot?at=s5%3A1`, `/p/${filmId}/film/shot?at=s14%3A1`, `/p/${filmId}/film/shot?at=s13%3A0`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/reel") {
      /* An old film's shots (src/film-reels.ts): the fixture's, gone through, and one still being gone through. */
      add(route, filmId ? [`/p/${filmId}/film/reel?id=fixture-reel-${filmId}&at=s1%3A0`, `/p/${filmId}/film/reel?id=fixture-reel-wait-${filmId}&at=s1%3A0`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/rhythm") {
      /* A video the film was held against (src/film-rhythm-store.ts): measured, measured with sound all through it, being gone through, and one that couldn't be. */
      add(route, filmId ? ["ready", "loud", "wait", "failed"].map((k) => `/p/${filmId}/film/rhythm?id=fixture-rhythm-${k}-${filmId}`) : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/script/:version") {
      add(route, filmId ? [`/p/${filmId}/film/script/fixture-version-${filmId}`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/voiced") {
      add(route, filmId ? [`/p/${filmId}/film/voiced`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/hear") {
      add(route, filmId ? [`/p/${filmId}/film/hear`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/script") {
      add(route, filmId ? [`/p/${filmId}/film/script`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/voices") {
      /* Real voices (src/film-voices.ts): what a search found, a recording listened to, and one still being listened to. A shot with a line of its own. */
      add(route, filmId ? ["q=dust%20storm", "v=fixture-voice-" + filmId, "v=fixture-voice-wait-" + filmId].map((x) => `/p/${filmId}/film/voices?at=s13%3A0&${x}`) : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/originals") {
      /* The same moment in their own videos (src/film-original-store.ts): one channel chosen, one found with something left out, one being looked for and one that couldn't be. Looking asks nobody for anything. */
      add(route, filmId ? [`/p/${filmId}/film/originals`, ...(fromOthers ? [`/p/${fromOthers}/film/originals`] : [])] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/treatment") {
      add(route, filmId ? [`/p/${filmId}/film/treatment`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/shorter") {
      /* A shorter one (src/film-shorter.ts): the lengths and the lines, and a tick too few. Looking makes nothing. */
      add(route, filmId ? [`/p/${filmId}/film/shorter`, `/p/${filmId}/film/shorter?to=minute&why=none`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/shorts") {
      /* Shorts out of the film (src/film-shorts.ts): what would stand by itself, and the fixture's own: one made, one being made, one that couldn't be. Looking makes nothing. */
      add(route, filmId ? [`/p/${filmId}/film/shorts`, `/p/${filmId}/film/shorts?why=long`, ...(fromOthers ? [`/p/${fromOthers}/film/shorts`] : [])] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/names") {
      /* A name kept out of the film (src/film-names-store.ts): the fixture's, found in some places and answered in one. Looking at it asks a machine for nothing the film has already been gone through for. */
      add(route, filmId ? [`/p/${filmId}/film/names`, `/p/${filmId}/film/names?name=Perry`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/straight") {
      /* The whole script read in one go (src/film-straight.ts): the script to read from, and a fixture's that was sorted. */
      add(route, filmId ? [`/p/${filmId}/film/straight`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/places") {
      /* The video's clips by place (src/film-place.ts): nothing looked at yet, or what was. Looking at the page asks a machine for nothing. */
      add(route, filmId ? [`/p/${filmId}/film/places`, `/p/${filmId}/film/places?keep=3`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/back") {
      /* On a clip that is heard. The fixture's own film of other people's clips has one. */
      add(route, fromOthers ? [`/p/${fromOthers}/film/back?at=s1%3A0`, `/p/${fromOthers}/film/back?at=s1%3A1`] : [], fromOthers ? null : "no film of other people's clips in this account");
    } else if (route === "/p/:id/film/thumbnail") {
      add(route, filmId ? [`/p/${filmId}/film/thumbnail`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/left") {
      add(route, filmId ? [`/p/${filmId}/film/left`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/delivery") {
      add(route, filmId ? [`/p/${filmId}/film/delivery`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/match") {
      /* Two clips in the same pose, to cut between (src/film-same-pose.ts). Looking at the page asks a machine for nothing. */
      add(route, filmId ? [`/p/${filmId}/film/match`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/export") {
      /* The check before it goes out, and the package (src/film-export.ts). Looking at it makes nothing. */
      add(route, filmId ? [`/p/${filmId}/film/export`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/scenes") {
      /* Scene by scene (src/film-scenes.ts): the first not finished, a scene
         with something waiting (s3, the fixture's drawing), and the finished
         one, whose last step is watching it through. */
      add(route, filmId ? [`/p/${filmId}/film/scenes`, `/p/${filmId}/film/scenes?scene=s3`, `/p/${filmId}/film/scenes?scene=s2`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/fill") {
      /* Fill's plan and price (row 9c). Looking at it spends nothing. */
      add(route, filmId ? [`/p/${filmId}/film/fill`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/booth") {
      /* The booth: the script one line at a time. Opens on the first line
         not yet recorded, or the first line. */
      add(route, filmId ? [`/p/${filmId}/film/booth`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/film/look") {
      /* The walk-through (row 9c). Whatever the film's state, this renders:
         the next shot, or the line that says nothing is waiting. Both the
         whole film's and one scene's: the fixture leaves a drawing waiting
         in "What he meant" (s3), so that page runs the drawing code as
         shipped, and the whole film's opens on a find. And a generated
         picture waiting in "Fiction first" (s5). */
      add(route, filmId ? [`/p/${filmId}/film/look`, `/p/${filmId}/film/look?scene=s3`, `/p/${filmId}/film/look?scene=s5`] : [], filmId ? null : "no film in this account");
    } else if (route === "/p/:id/scout") {
      /* The Scout board. It answered at /api/projects/:id/scout/board until
         28 Oct, which is why no crawl had ever reached it. */
      add(route, projectId ? [`/p/${projectId}/scout`] : [], projectId ? null : "no project in this account");
    } else if (route === "/sources/:id" || route === "/sources/:id/edit") {
      const suffix = route.endsWith("/edit") ? "/edit" : "";
      add(
        route,
        sourceId ? [`/sources/${sourceId}${suffix}`] : [],
        sourceId ? null : "no source in this account",
      );
    } else if (route === "/r/:token") {
      add(route, [], "a receipt page needs a published token; pass receiptToken to include it");
    } else if (route === "/auth/callback") {
      /* A one-time sign-in token. Visiting it without one renders the refusal
         page and nothing else, and visiting it WITH one consumes somebody's
         link. The copy on it is read by test/auth.test.ts instead. */
      add(route, [], "needs a one-time sign-in token, and visiting it spends one");
    } else if (/:/.test(route)) {
      add(route, [], "no rule in scripts/surfaces.cjs for this route's parameters");
    } else {
      add(route, [route]);
    }
  }

  /* A receipt page is the one surface that cannot be discovered: its token is
     minted when somebody publishes one, and there is no listing by design —
     the page is public and the token IS the permission. */
  if (opts.receiptToken) {
    const row = out.find((r) => r.route === "/r/:token");
    if (row) {
      row.urls = [`/r/${opts.receiptToken}`];
      delete row.why;
    }
  }

  return { surfaces: out, urls: out.flatMap((r) => r.urls), htmlUnderApi, shadowed, enums: E };
}

module.exports = { declared, enums, expand, isPage };
