#!/usr/bin/env node
/**
 * ONE TRANSCRIBED PROJECT, THE SAME ONE EVERY TIME.
 *
 * `scripts/check-editor.cjs` drives the real editor against a real project,
 * and it skips when the account it finds has no transcribed video to drive —
 * correctly, because the alternative is a page of failures about fixtures.
 * But that skip is what hid four wrong guarantees for weeks: the check was
 * green on a machine where it had never once run.
 *
 * `check.sh --strict` makes a skip a failure, which is only usable if a
 * strict run can be MADE to pass from nothing. That is this. It writes one
 * deterministic account state — a source with a transcript, and a project cut
 * from it — so a clean clone can run the full gate.
 *
 *   node scripts/seed-fixture.cjs        needs `npx wrangler dev` on 8787
 *
 * WHY IT WRITES SQL RATHER THAN USING THE PRODUCT. A transcript is the one
 * thing in this product that cannot be made without spending money: the real
 * path is upload → container → Transcribe, and invariant 5 charges for it. A
 * fixture that needed a paid call would be a fixture nobody runs. So the
 * words are hand-written and inserted, and everything the fixture touches is
 * a row this file owns by id.
 *
 * LOCAL ONLY. It writes with `wrangler d1 execute --local` and there is no
 * code path here that passes `--remote`. Against a real database it would be
 * writing somebody's library.
 *
 * IDEMPOTENT. Every id is fixed and every write is INSERT OR REPLACE, so
 * running it twice leaves exactly one fixture and never deletes a row it does
 * not own — invariant 6 applies to a fixture seeder too.
 */
const { execFileSync } = require("node:child_process");
const { writeFileSync, readFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");

const BASE = process.env.BASE || "http://localhost:8787";

/* Fixed ids, so this file owns exactly these rows and no others. The `fix-`
   prefix is the whole reason a re-run is safe. */
const SOURCE_ID = "fix-source-kitchen";
const PROJECT_ID = "fix-project-kitchen";

/* The account with nothing in it. Fixed id so the drive can sign in as it
   without asking the database who it is. */
const EMPTY_USER = "fix-user-empty";
const EMPTY_EMAIL = "fix-empty@aldershot.test";

const SOURCE_TITLE = "The kitchen, eleven days";

/*
 * A SECOND VIDEO, ATTACHED AND BARELY USED.
 *
 * Footage's Videos tab says "N of M moments in this cut" per video and
 * offers "Only this" on each one. With one video that tab has one row, both
 * numbers are the same number, and narrowing to the only video changes
 * nothing — so every claim it makes would be true by accident and the
 * control would be untestable.
 *
 * This one is attached to the project and the rules keep almost none of it.
 * That is the row the tab exists for: a video you added, that is costing you
 * nothing, and that the rules have quietly decided against.
 */
const SECOND_ID = "fix-source-van";
const SECOND_TITLE = "The van, and what would not fit";
const SECOND_LINES = [
  "The van was the bit I thought I had planned",
  "Erm, so, right, the sofa, I measured the sofa",
  "What I did not measure was the stairwell",
  "And that is the whole story of the sofa",
];
/*
 * A NAME SOMEBODY TYPED, which is not decoration.
 *
 * `listProjects` filters on TOUCHED (src/projects.ts), and an edit whose title
 * equals its source's title counts as UNNAMED — not made yet, so not listed.
 * That is right: it stops every video you merely opened appearing in Projects.
 * But the first version of this fixture named the project after the source, so
 * the cut page rendered all 163 words and `/api/projects` did not list it at
 * all — and check-editor reads the LIST. The fixture would have seeded a
 * project the check could not find and reported success.
 *
 * Caught by this file verifying through the product rather than by reading
 * back its own INSERTs, which is the whole argument for doing it that way.
 */
const PROJECT_TITLE = "The kitchen — the eleven-day cut";
/*
 * A SECOND CUT OF THE SAME VIDEO, WITH NO RULES: its transcript, line by line.
 * The kitchen cut has rules, and a cut of one video with rules is its moments
 * in the engine's order (decision 53), so it is no longer where word-level
 * editing is driven from. This one is: check-editor picks the cut with a video
 * of its own and words on the page, and this is it.
 */
const LINES_ID = "fix-project-kitchen-lines";
const LINES_TITLE = "The kitchen, line by line";

/**
 * THE TRANSCRIPT.
 *
 * Fourteen lines, which is the shape `design/one-take/footage.js` works on —
 * the sample cut is 8 of 14 moments. The words are plain and the timings are
 * regular; what matters is that there are enough of them (check-editor wants
 * more than 40 rendered words before it will trust a project) and that the
 * gaps between lines vary, because the pause rules have nothing to find in an
 * evenly-spaced transcript.
 */
const LINES = [
  "So the thing nobody tells you about moving house is the kitchen",
  "Everything else you can live out of a box for a week",
  "Um, but you cannot live out of a box when you want a cup of tea",
  "I had four mugs and no kettle for the first three days",
  "And I kept thinking, this is fine, this is temporary",
  "You know, it was not temporary, it was eleven days",
  "The kettle was in a box marked books, which is the other thing",
  "Label the boxes by room and not by what you think is inside",
  "Because what you think is inside is wrong by the second box",
  "I found the kettle looking for a passport",
  "The passport turned up in a saucepan a fortnight later",
  "So now I label everything twice and photograph the open box",
  "It takes an extra hour and it saves you the eleven days",
  "That is the whole lesson and it cost me one house move",
];

/* Line n starts at START_S + n*(spoken + gap). The gaps alternate so the
   pause rules have something to find; a flat cadence hides them. */
const GAPS_MS = [220, 180, 640, 240, 900, 200, 260, 1400, 210, 300, 180, 520, 240, 0];

function buildSegments(lines = LINES, gaps = GAPS_MS) {
  let t = 1_200; // ms — a beat of room tone before the first word
  const segs = [];
  lines.forEach((text, idx) => {
    const tokens = text.split(" ");
    /* 340ms a word is close to unhurried speech, and the exact figure does
       not matter: nothing asserts a duration, several things assert that one
       word ends before the next begins. */
    const per = 340;
    const words = tokens.map((w, i) => ({
      w,
      s: +((t + i * per) / 1000).toFixed(3),
      e: +((t + i * per + per - 40) / 1000).toFixed(3),
    }));
    const start_ms = Math.round(words[0].s * 1000);
    const end_ms = Math.round(words[words.length - 1].e * 1000);
    segs.push({ idx, start_ms, end_ms, text, words });
    t = end_ms + gaps[idx];
  });
  return segs;
}

const SEGMENTS = buildSegments();
const DURATION_S = Math.ceil(SEGMENTS[SEGMENTS.length - 1].end_ms / 1000) + 2;

/* The second video, on its own clock. Same shape, shorter, and its own
   word timings so a moment from it is addressable like any other. */
const SECOND_SEGMENTS = buildSegments(SECOND_LINES, SECOND_LINES.map(() => 600));
const SECOND_DURATION_S = Math.ceil(
  SECOND_SEGMENTS[SECOND_SEGMENTS.length - 1].end_ms / 1000,
) + 2;

const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";

/* A generated picture for the film fixture: a 64 by 36 JPEG, a gradient. See "AND ONE OF ITS SHOTS GENERATED". */
/* The fixture's depth picture: 64 by 36, grey, far on the left rising to near on the right — what the render machine's /depth answers with, small. */
const FIXTURE_DEPTH = "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAkCAAAAAAcZ2NOAAAAL0lEQVR42mNkYGNjZ2NjhxD4aAbsgImBQjBqwKgBowaMGjBqwKgBowaMGjD4DAAAWCoBR/wEkVIAAAAASUVORK5CYII=";
const FIXTURE_PICTURE = "/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYwLjMxLjEwMgD/2wBDAAgYGBwYHCEhISEhISckJygoKCcnJycoKCgrKyszMzMrKysoKCsrMDAzMzc5NzQ0MzQ5OTw8PEhIRUVUVFdnZ3z/xABdAAADAAMBAQEAAAAAAAAAAAAABgUDAQIECAcBAQEAAwEBAAAAAAAAAAAAAAAEBQMCAQYQAQEBAQEAAAAAAAAAAAAAAAACARExEQEBAAAAAAAAAAAAAAAAAAAAAf/AABEIACQAQAMBEgACEgADEgD/2gAMAwEAAhEDEQA/AMFysXLHypJVVbqRblYuWZlSyoK3UjXKxcszKklQ1upaZ6zjIuImdMAdjkAAAAAAAfv9y9r4eVpfQV2UrlYuWUlSyo630i3KzcszKklQVupFuVi5ZmVLKhrdSducULllk8qNsqY2pGoaAAAAPo0PgR9GMVOt8dQeBfvHVrY8ievaXLx1bIR5E1e0t3ju18Imr2l2m7XQiYrzBsHIAAP/2Q==";

/** The server is writing to the same file while this does. When the file is busy the answer is to ask again, a few times. */
function again(run) {
  for (let i = 0; ; i++) {
    try { return run(); } catch (e) {
      if (i >= 4 || !/SQLITE_BUSY|database is locked|internal error/.test(String(e.stderr) + String(e.stdout) + e.message)) throw e;
      execFileSync("sleep", ["2"]);
    }
  }
}
function d1(sql) {
  const file = join(tmpdir(), "aldershot-seed-" + process.pid + ".sql");
  writeFileSync(file, sql);
  /* No --remote, ever: see the header. */
  return again(() => execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--file=" + file], {
    cwd: join(__dirname, ".."),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }));
}

function d1Rows(command) {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "DB", "--local", "--json", "--command=" + command], {
    cwd: join(__dirname, ".."),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  /* wrangler prints its banner before the JSON on some versions, so take from
     the first bracket rather than trusting the whole of stdout to parse. */
  const at = out.indexOf("[");
  return JSON.parse(out.slice(at))[0].results;
}

function devEmail() {
  if (process.env.DEV_LOGIN_EMAIL) return process.env.DEV_LOGIN_EMAIL;
  const vars = join(__dirname, "..", ".dev.vars");
  if (!existsSync(vars)) return null;
  const m = readFileSync(vars, "utf8").match(/^DEV_LOGIN_EMAIL=(.*)$/m);
  /*
   * QUOTES OFF. wrangler reads .dev.vars as dotenv and strips them; this read
   * did not, so a file written exactly as docs/SETUP.md documents it —
   * DEV_LOGIN_EMAIL="you@example.com" — looked up a user whose address
   * included the quote marks and reported "no user row yet" about an account
   * that was sitting right there. Found on a fresh container, which is the
   * only place this path runs: an existing .dev.vars had been written
   * unquoted by hand.
   */
  return m ? m[1].trim().replace(/^(['"])(.*)\1$/, "$2") : null;
}

/*
 * A PAGE READ IS TRIED ONCE MORE WHEN THE CONNECTION IT WENT OUT ON HAD
 * ALREADY BEEN CLOSED. This walk stops between requests to run wrangler
 * (a file into local storage, a row into the local database), which takes
 * seconds; Node keeps the connection to the dev server open across that
 * gap and the server does not, so the next request can be written to a
 * socket the other side has shut ("fetch failed: other side closed"). It
 * cost the whole walk, on a page that was there. Reads only: a POST that
 * failed is not sent again, since it may have landed.
 */
const fetchOnce = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  try {
    return await fetchOnce(url, init);
  } catch (e) {
    const reading = !init || !init.method || String(init.method).toUpperCase() === "GET";
    if (!reading || !(e instanceof TypeError)) throw e;
    return fetchOnce(url, init);
  }
};

async function main() {
  if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(BASE)) {
    console.log("✘ refusing to seed against " + BASE + " — localhost only.");
    process.exit(1);
  }

  /*
   * THE USER ROW HAS TO EXIST FIRST, and the app is what creates it: the dev
   * sign-in makes it lazily on the first request. Asking the server for it is
   * also the only honest way to learn WHICH user the checks will run as.
   */
  try {
    await fetch(BASE + "/api/projects");
  } catch {
    console.log("✘ no dev server at " + BASE + ".");
    console.log("    Run `npx wrangler dev --local --port 8787 --enable-containers=false` first.");
    process.exit(1);
  }

  const email = devEmail();
  if (!email) {
    console.log("✘ no DEV_LOGIN_EMAIL in the environment or in .dev.vars.");
    console.log("    Without it every page is a 302 and there is no account to seed.");
    process.exit(1);
  }

  const users = d1Rows("SELECT id FROM v2_users WHERE email=" + q(email));
  if (!users.length) {
    console.log("✘ no user row for " + email + " yet.");
    console.log("    Open " + BASE + "/ once so the dev sign-in creates it, then re-run.");
    process.exit(1);
  }
  const userId = users[0].id;

  const now = Date.now();
  const sql = [];

  /*
   * AND A SECOND ACCOUNT WITH NOTHING IN IT.
   *
   * Every check in this repo has only ever run against an account that
   * already has footage in it, because the dev sign-in makes exactly one
   * user and the seeder fills it. So the first thing anybody who signs up
   * will see — the room with no footage, the upload, the wait — is the one
   * path nothing has driven.
   *
   * It is a user row and nothing else, deliberately: the point is to meet
   * the product the way a stranger does. scripts/walk.cjs --fresh signs in
   * as it by minting the session cookie, which works because in development
   * the signing secret is a constant (src/auth.ts) and a cookie beats
   * DEV_LOGIN_EMAIL in currentUser.
   */
  sql.push(
    `INSERT OR REPLACE INTO v2_users (id,email,name,plan,spend_cap_usd,is_owner,created_at)
     VALUES (${q(EMPTY_USER)},${q(EMPTY_EMAIL)},${q("Nobody")},${q("free")},NULL,0,${now});`,
  );
  /*
   * AND IT IS EMPTIED EVERY RUN.
   *
   * The first-run drive uploads a file, which is the point of it — so after
   * one drive the empty account is not empty, and the second drive is a
   * walk of an account with a failed upload in it. An empty fixture that
   * stops being empty after one use is a fixture for one use.
   *
   * Hard DELETE rather than the product's soft one: invariant 6 is about
   * what a PERSON can lose, and nobody is attached to a 64KB file of
   * sevens. Scoped to this account, which owns nothing a person made.
   */
  sql.push(`DELETE FROM segments WHERE source_id IN (SELECT id FROM sources WHERE user_id=${q(EMPTY_USER)});`);
  sql.push(`DELETE FROM v2_clips WHERE user_id=${q(EMPTY_USER)};`);
  sql.push(`DELETE FROM jobs WHERE user_id=${q(EMPTY_USER)};`);
  sql.push(`DELETE FROM sources WHERE user_id=${q(EMPTY_USER)};`);
  /* The second video's moments: `INSERT OR REPLACE` covers the ones this
     run writes, and this clears every other moment on that video — by its
     source, not by the seed's own prefix, because a gate run clips this
     video too and its "contributes nothing" claim must hold on a re-seed.
     A moment a cut is using can't be deleted (a beat points at it, and the
     foreign key fails the whole seed), so it is marked deleted instead, the
     product's own soft delete; the REPLACE below brings back any this run
     does write. */
  sql.push(`UPDATE v2_clips SET deleted_at=${now} WHERE user_id=${q(userId)} AND source_id=${q(SECOND_ID)} AND id IN (SELECT clip_id FROM beats WHERE clip_id IS NOT NULL);`);
  sql.push(`DELETE FROM v2_clips WHERE user_id=${q(userId)} AND source_id=${q(SECOND_ID)} AND id NOT IN (SELECT clip_id FROM beats WHERE clip_id IS NOT NULL);`);

  sql.push(
    `INSERT OR REPLACE INTO sources
       (id,user_id,title,filename,origin,r2_key,duration_s,width,height,transcript_state,created_at,deleted_at)
     VALUES (${q(SOURCE_ID)},${q(userId)},${q(SOURCE_TITLE)},${q("kitchen.mp4")},${q("upload")},
             ${q(`u/${userId}/sources/${SOURCE_ID}/original.mp4`)},${DURATION_S},1920,1080,${q("ready")},${now},NULL);`,
  );

  for (const s of SEGMENTS) {
    sql.push(
      `INSERT OR REPLACE INTO segments (id,source_id,idx,start_ms,end_ms,speaker,text,words)
       VALUES (${q(SOURCE_ID + ":" + s.idx)},${q(SOURCE_ID)},${s.idx},${s.start_ms},${s.end_ms},NULL,
               ${q(s.text)},${q(JSON.stringify(s.words))});`,
    );
  }

  sql.push(
    `INSERT OR REPLACE INTO sources
       (id,user_id,title,filename,origin,r2_key,duration_s,width,height,transcript_state,created_at,deleted_at)
     VALUES (${q(SECOND_ID)},${q(userId)},${q(SECOND_TITLE)},${q("van.mp4")},${q("upload")},
             ${q(`u/${userId}/sources/${SECOND_ID}/original.mp4`)},${SECOND_DURATION_S},1920,1080,${q("ready")},${now},NULL);`,
  );

  for (const s of SECOND_SEGMENTS) {
    sql.push(
      `INSERT OR REPLACE INTO segments (id,source_id,idx,start_ms,end_ms,speaker,text,words)
       VALUES (${q(SECOND_ID + ":" + s.idx)},${q(SECOND_ID)},${s.idx},${s.start_ms},${s.end_ms},NULL,
               ${q(s.text)},${q(JSON.stringify(s.words))});`,
    );
  }

  /*
   * THE TWO VIDEOS SHARE TWELVE SECONDS OF SOUND (src/same-sound-store.ts),
   * placed where both have a moment, so the van's is a copy of the
   * kitchen's (src/copies.ts) and a cut of the two has something to say.
   * Written as the row a read would write: the fixture's videos have no
   * audio, so nothing here could measure it. It is here so the crawl reads
   * what a card says about a shared stretch.
   */
  sql.push(
    /* The owner's mail (src/mail.ts): one conversation, answered once and written to again, whose draft is there to send. */
    `INSERT OR REPLACE INTO mail_threads (id,subject,who_addr,who_name,to_addr,state,kind,needs_me,unread,last_way,snippet,last_at,created_at)
     VALUES ('fix-mail','Money back','sam@example.com','Sam Reed','support@aldershot.io','open','refund',1,0,'in','I was charged twice.',${now},${now});`,
    ...[["a", "in", "sam@example.com", "How do I export?", "in"], ["b", "out", "support@aldershot.io", "Open the project, then Export.", "sent"], ["c", "in", "sam@example.com", "Thanks. I was charged twice, though.\n\n> Open the project, then Export.", "in"]].map(([k, way, from, body, state], i) => `INSERT OR REPLACE INTO mail_messages (id,thread_id,way,from_addr,from_name,to_addr,subject,body,refs,proven,state,sent_on,at)
     VALUES ('fix-mail-${k}','fix-mail','${way}','${from}','${way === "in" ? "Sam Reed" : "Aldershot"}','${way === "in" ? "support@aldershot.io" : "sam@example.com"}','Money back','${body}','',1,'${state}',0,${now + i});`),
    `INSERT OR REPLACE INTO mail_drafts (thread_id,for_message,state,body,why,usd,at) VALUES ('fix-mail','fix-mail-c','ready','Somebody is looking at it now.',NULL,0,${now});`,
    `INSERT OR REPLACE INTO same_sound (a_source,b_source,a_ms,b_ms,dur_ms,user_id,found_at)
     VALUES (${q(SOURCE_ID)},${q(SECOND_ID)},42000,5500,12000,${q(userId)},${now});`,
  );

  /*
   * SCOPE: BOTH VIDEOS, written down.
   *
   * The project had no scope at all, which means "the whole library" — true,
   * and it meant the Videos tab had nothing to list but whatever the cut
   * happened to use, and `addable` was empty because there was nothing it
   * was not already drawing on. A cut that says which videos it is made of
   * is the normal case, so the fixture is one.
   */
  sql.push(
    `INSERT OR REPLACE INTO v2_projects
       (id,user_id,title,kind,source_id,scope,only_source_id,runtime_s,pct,created_at,updated_at,deleted_at)
     VALUES (${q(PROJECT_ID)},${q(userId)},${q(PROJECT_TITLE)},${q("cut")},${q(SOURCE_ID)},
             ${q(JSON.stringify([SOURCE_ID, SECOND_ID]))},NULL,
             ${DURATION_S},100,${now},${now},NULL);`,
  );
  sql.push(`DELETE FROM beats WHERE project_id=${q(LINES_ID)};`, `DELETE FROM rules WHERE project_id=${q(LINES_ID)};`);
  sql.push(
    `INSERT OR REPLACE INTO v2_projects
       (id,user_id,title,kind,source_id,scope,only_source_id,runtime_s,pct,created_at,updated_at,deleted_at)
     VALUES (${q(LINES_ID)},${q(userId)},${q(LINES_TITLE)},${q("cut")},${q(SOURCE_ID)},NULL,NULL,
             ${DURATION_S},100,${now},${now},NULL);`,
  );

  /*
   * ── A WORKED ACCOUNT, not just a transcribed one ─────────────────────
   *
   * Everything above makes a transcript and a project. That was enough to
   * drive the editor, and it left every surface that depends on a cut
   * somebody has ACTUALLY WORKED ON renderable only in its empty state —
   * which is how the whole rules pane, the conflicts panel, the cut notes,
   * the Footage tab's verdict badges, Shorts' Value band and the entire
   * Scout board came to be crawled, walked and screenshotted with nothing in
   * them.
   *
   * So the fixture now also carries scored moments, four rules that argue
   * with each other on purpose, a conversation, an unrecorded voice beat and
   * a finished Scout run. All hand-written, for the same reason the
   * transcript is: the real versions cost money, and a fixture nobody can
   * afford to run is a fixture nobody runs.
   */

  /*
   * MOMENTS, with the scorer's opinion on most of them.
   *
   * One unscored on purpose. `reads()` in src/shorts.ts omits the Value
   * dimension entirely when a moment was never rated — "absent rather than
   * guessed" — and that branch had nothing to render it from.
   */
  const MOMENTS = [
    { seg: 3, score: 88, why: "the admission the whole thing turns on", heat: 3 },
    { seg: 6, score: 81, why: "names the mistake plainly", heat: 2 },
    { seg: 5, score: 74, why: "the turn from excuse to fact", heat: 2 },
    { seg: 10, score: 62, why: "funny, and it carries the point", heat: 1 },
    { seg: 12, score: 55, why: "useful but it restates", heat: 1 },
    /* Never rated. Shorts must show Hook and Flow and NO Value for this one. */
    { seg: 13, score: null, why: null, heat: null },
  ];

  for (const m of MOMENTS) {
    const seg = SEGMENTS[m.seg];
    sql.push(
      `INSERT OR REPLACE INTO v2_clips
         (id,user_id,source_id,start_ms,end_ms,quote,why,score,heat,frame_r2_key,kept,origin,used_count,created_at,deleted_at)
       VALUES (${q("fix-clip-" + m.seg)},${q(userId)},${q(SOURCE_ID)},${seg.start_ms},${seg.end_ms},
               ${q(seg.text)},${m.why === null ? "NULL" : q(m.why)},${m.score === null ? "NULL" : m.score},
               ${m.heat === null ? "NULL" : m.heat},
               ${q(`u/${userId}/frames/${SOURCE_ID}/${m.seg}.jpg`)},1,${q("editor")},0,${now + m.seg},NULL);`,
    );
  }

  /*
   * TWO MOMENTS FROM THE SECOND VIDEO, which the rules keep neither of.
   *
   * Nothing in them says kettle, boxes, passport, lesson or temporary, so
   * `r-keep` does not claim them and they come out "out · no rule keeps
   * it". That is the point: Footage's Videos tab then reads "0 of 2 moments
   * in this cut" against a video that is attached and costing nothing, and
   * "Only this" on it is a narrowing the server must REFUSE — there is
   * nothing in it these rules would keep.
   *
   * A fixture where every video contributes would make both of those
   * untestable, and the refusal is the branch most likely to be wrong.
   */
  const SECOND_MOMENTS = [
    { seg: 0, score: 58, why: "sets up the one thing that went wrong", heat: 1 },
    { seg: 2, score: 71, why: "the measurement nobody took", heat: 2 },
  ];

  for (const m of SECOND_MOMENTS) {
    const seg = SECOND_SEGMENTS[m.seg];
    sql.push(
      `INSERT OR REPLACE INTO v2_clips
         (id,user_id,source_id,start_ms,end_ms,quote,why,score,heat,frame_r2_key,kept,origin,used_count,created_at,deleted_at)
       VALUES (${q("fix-clip-van-" + m.seg)},${q(userId)},${q(SECOND_ID)},${seg.start_ms},${seg.end_ms},
               ${q(seg.text)},${q(m.why)},${m.score},${m.heat},
               ${q(`u/${userId}/frames/${SECOND_ID}/${m.seg}.jpg`)},1,${q("editor")},0,${now + 100 + m.seg},NULL);`,
    );
  }

  /*
   * A PLAN, SO /plan/:id IS A PAGE ANY ACCOUNT CAN REACH.
   *
   * The `coverage` rule fails a route that renders a page the crawl could
   * not get to, and scripts/surfaces.cjs finds a plan by asking
   * /api/plans for one. There was never a plan in the fixture — so the
   * crawl only reached that page on a machine that happened to have an old
   * one lying around, which was the machine this was written on. CI said
   * "no plan in this account" and was right.
   *
   * It is the same fault as the archive's video count one commit ago: a
   * check resting on state the fixture does not create. The fixture creates
   * it now.
   *
   * `state: "beats"` is where the flow stops and shows you the beats before
   * anything is found — the one stop the build order asks for — so this is
   * the plan page at the moment it is worth looking at.
   */
  const PLAN_ID = "fix-plan-amazon";
  sql.push(
    `INSERT OR REPLACE INTO plans (id,user_id,topic,claim,state,project_id,created_at)
     VALUES (${q(PLAN_ID)},${q(userId)},
             ${q("Why the Amazon expedition did not turn back")},
             ${q("Orellana did not choose to go on — the river chose for him, and the record was written to make it look like a decision.")},
             ${q("beats")},NULL,${now});`,
  );
  sql.push(`DELETE FROM plan_beats WHERE plan_id=${q(PLAN_ID)};`);
  [
    ["subject", "The current took the choice away", "the moment the boat could not go back upstream"],
    ["counter", "They could have waited", "someone saying the camp could have held out longer"],
    ["outside", "What the chronicle says", "Carvajal's own account of the decision"],
  ].forEach(([role, name, need], i) => {
    sql.push(
      `INSERT OR REPLACE INTO plan_beats (id,plan_id,idx,role,name,need,kept,found)
       VALUES (${q("fix-beat-" + i)},${q(PLAN_ID)},${i},${q(role)},${q(name)},${q(need)},1,NULL);`,
    );
  });

  /*
   * TWO THREADS, NAMED IN THE SPEAKER'S OWN WORDS.
   *
   * Invariant 10 and src/threads.ts: a thread's name comes from the quotes,
   * not from a genre word. These are the two things this transcript is
   * actually about, and nothing had ever seeded one — so the archive
   * paragraph ("the threads running through the footage, and which one you
   * keep coming back to") had never rendered. The room fell back to the
   * COUNT, which is the exact failure CLAUDE.md names by name: "the archive
   * summary was a count where a paragraph goes".
   *
   * It also lights the thread chips above the project's Footage tab, which
   * only appear when there is more than one thread to choose between.
   */
  const THREADS = [
    /* Not the same size, on purpose: archiveSentence names the thread you
       come back to most only when one STRICTLY beats the second, and a tie
       would have left that clause — the one the paragraph exists for —
       unrendered again. */
    { key: "fix-thread-kettle", name: "the kettle", clips: [3, 5, 12, 13] },
    { key: "fix-thread-house", name: "whether to go back", clips: [6, 10] },
  ];
  /*
   * THE ONE TABLE INSERT OR REPLACE CANNOT KEEP IDEMPOTENT.
   *
   * v2_clip_threads is keyed on (clip_id, thread_id), so moving a clip from
   * one thread to another ADDS a row rather than replacing one, and the old
   * membership survives every re-run. It happened the first time this seed
   * was edited: a clip moved to "the kettle" and stayed in "whether to go
   * back" too, and the archive paragraph said 4 where the project's chip
   * said 3 — a count disagreeing with its list, which is the bug this file
   * exists to catch rather than cause.
   *
   * Scoped to the fixture's own clips, because the rule for everything here
   * is that a re-run touches nothing it does not own.
   */
  sql.push(
    `DELETE FROM v2_clip_threads WHERE thread_id IN (${THREADS.map((t) => q(t.key)).join(",")});`,
  );
  for (const t of THREADS) {
    sql.push(
      `INSERT OR REPLACE INTO v2_threads (id,user_id,name,summary,clip_count,created_at)
       VALUES (${q(t.key)},${q(userId)},${q(t.name)},NULL,${t.clips.length},${now});`,
    );
    for (const seg of t.clips) {
      sql.push(
        `INSERT OR REPLACE INTO v2_clip_threads (clip_id,thread_id,confidence)
         VALUES (${q("fix-clip-" + seg)},${q(t.key)},0.9);`,
      );
    }
  }

  /*
   * FOUR RULES, AND TWO OF THEM DISAGREE ON PURPOSE.
   *
   * src/rules.ts records a `contest` whenever a keep rule and a drop rule
   * both match a moment, and until this fixture existed nothing had ever
   * rendered one: the conflicts panel, the gold edge on a contested block and
   * the "2 judgement calls" note were all built and tested against unit
   * fixtures alone.
   *
   * 01 keeps five of the six moments. 02 takes out the two that mention a
   * kettle. Both match by WORDS, which is the matcher's `saysAny` path, so
   * the overlap is a property of the transcript rather than of a list of ids
   * that would drift the moment the transcript changed.
   *
   * 04 is switched off, because an off rule renders struck through with its
   * knob to the left and that path had never been rendered by a crawl either.
   */
  const RULES = [
    {
      key: "r-keep",
      kind: "keep",
      on: 1,
      text: "Keep the parts where you are working something out.",
      params: { words: ["kettle", "boxes", "passport", "lesson", "temporary"] },
    },
    {
      key: "r-drop",
      kind: "drop",
      on: 1,
      text: "Take out the bits that only restate the kettle.",
      params: { words: ["kettle"] },
    },
    { key: "r-order", kind: "order", on: 1, text: "Run it one thread at a time.", ord: "strand" },
    {
      key: "r-off",
      kind: "drop",
      on: 0,
      text: "Lose the hedging.",
      params: { words: ["maybe", "sort of"] },
    },
    /*
     * 05 IS ON AND MATCHES NOTHING, which is its whole job.
     *
     * Nobody in this transcript mentions a sponsor. The pane renders a rule
     * like this identically to one holding the cut together, so the offer to
     * retire it — "Does nothing now — retire it" — had no account in the
     * product that could produce it. Now one can.
     */
    {
      key: "r-dead",
      kind: "keep",
      on: 1,
      text: "Keep anything about the sponsor.",
      params: { words: ["sponsor", "patreon"] },
    },
  ];

  /*
   * AND ONE DECISION MADE BY HAND.
   *
   * A hand rule is how the engine makes "take this one out whatever the
   * rules say" survive a recompute, and it is the one rule shape the pane
   * draws differently: folded into "and 1 fix by hand" with an undo, rather
   * than given a number of its own. Nothing had ever rendered it.
   *
   * The key is what ruleKey() produces for the same decision, because the
   * undo posts to the MOMENT and the route finds the rule by recomputing
   * that key. A hand rule seeded under any other id would render an undo
   * that quietly did nothing.
   */
  /*
   * "It was not temporary" (line 5), kept by rule 01 and taken out here. It
   * was the passport line (10), which left "whether to go back" with nothing
   * in the cut once a cut of one video became its moments (decision 53), so
   * the cut ran one thread and had no headings to show.
   */
  const HAND_CLIP = "fix-clip-5";
  /*
   * FROM CLEAN, every time. Every write here is INSERT OR REPLACE, which
   * resets what the fixture made and leaves what a live test added: a hand
   * decision pressed in a browser left its rule, its clip beat and its turn
   * behind, and the next seed failed two checks about a page nobody had
   * changed. The project's rules, beats, takes and turns are the fixture's
   * alone, so they go first.
   */
  sql.push(
    `DELETE FROM takes WHERE beat_id IN (SELECT id FROM beats WHERE project_id=${q(PROJECT_ID)});`,
    `DELETE FROM beats WHERE project_id=${q(PROJECT_ID)};`,
    `DELETE FROM rules WHERE project_id=${q(PROJECT_ID)};`,
    `DELETE FROM passes WHERE project_id=${q(PROJECT_ID)};`,
    /* A find put in and taken out by the walk below leaves its mission row; it is the fixture's. */
    `DELETE FROM scout_missions WHERE project_id=${q(PROJECT_ID)};`,
  );
  sql.push(
    `INSERT OR REPLACE INTO rules (id,project_id,key,idx,kind,on_,text,tag,clip_ids,ord,secs,params,hand,wins,created_at)
     VALUES (${q("fix-rule-hand")},${q(PROJECT_ID)},${q("r-drop-hand-" + HAND_CLIP)},${RULES.length},
             ${q("drop")},1,${q("Take this one out whatever the rules say.")},NULL,
             ${q(JSON.stringify([HAND_CLIP]))},NULL,NULL,NULL,1,0,${now});`,
  );

  RULES.forEach((r, i) => {
    sql.push(
      `INSERT OR REPLACE INTO rules (id,project_id,key,idx,kind,on_,text,tag,clip_ids,ord,secs,params,hand,wins,created_at)
       VALUES (${q("fix-rule-" + r.key)},${q(PROJECT_ID)},${q(r.key)},${i},${q(r.kind)},${r.on},
               ${q(r.text)},NULL,NULL,${r.ord ? q(r.ord) : "NULL"},NULL,
               ${r.params ? q(JSON.stringify(r.params)) : "NULL"},0,0,${now});`,
    );
  });

  /* The conversation. Two turns, so the rail is not an empty box and the
     Show me / Undo controls have something to sit on. */
  const PASSES = [
    ["keep the parts where I'm working something out", "6 of 14 moments · 0:24 · one thread at a time · from 1 video"],
    ["take out the bits that only restate the kettle", "4 of 14 moments · 0:16 — 2 judgement calls"],
  ];
  PASSES.forEach(([instruction, result], i) => {
    sql.push(
      `INSERT OR REPLACE INTO passes (id,project_id,source_id,n,instruction,result,model,tokens_in,tokens_out,created_at)
       VALUES (${q("fix-pass-" + i)},${q(PROJECT_ID)},NULL,${i + 1},${q(instruction)},${q(result)},NULL,NULL,NULL,${now + i});`,
    );
  });

  /*
   * ONE BEAT TO CAMERA, UNRECORDED.
   *
   * So "0 of 1 recorded — next: …" renders — the cut note that counts what
   * you still owe — and so the recorder bar appears on a block at all. Both
   * were built and neither had ever been drawn by a crawl, because no fixture
   * had a voice beat in it.
   */
  sql.push(
    `INSERT OR REPLACE INTO beats (id,project_id,idx,kind,act,clip_id,text,struck,dur_ms,media_r2_key,recorded_at)
     VALUES (${q("fix-beat-vo")},${q(PROJECT_ID)},99,${q("vo")},NULL,NULL,
             ${q("What the eleven days actually cost — twelve seconds, you, to camera.")},NULL,12000,NULL,NULL);`,
  );

  /*
   * AND A SECOND BEAT THAT HAS BEEN RECORDED THREE TIMES.
   *
   * Every take is kept now (invariant 6 — a performance is the one thing the
   * engine cannot re-make), and the list that lets you choose between them
   * only renders when there are two or more. With one beat and no recording
   * in the fixture, that surface was built and unreachable: no crawl could
   * draw it and `strings` never saw a word of it.
   *
   * The takes carry different verdicts on purpose, because the point of
   * seeing them side by side is that one of them is not the line you wrote —
   * which is the only signal src/take.ts produces and the reason you would
   * pick an older one.
   *
   * The beat points at take 2, NOT the newest. A fixture where the chosen
   * one is always the last would never show that choosing is a real thing.
   */
  const VOICE_2 = "fix-beat-vo-2";
  const takeKey = (n) => `u/${userId}/takes/${VOICE_2}/${n}.wav`;
  sql.push(
    `INSERT OR REPLACE INTO beats (id,project_id,idx,kind,act,clip_id,text,struck,dur_ms,media_r2_key,recorded_at,take_verdict,take_reason)
     VALUES (${q(VOICE_2)},${q(PROJECT_ID)},98,${q("vo")},NULL,NULL,
             ${q("Eleven days, and the kettle was in the box marked books.")},NULL,9000,
             ${q(takeKey(2))},${now},NULL,NULL);`,
  );
  sql.push(`DELETE FROM takes WHERE beat_id=${q(VOICE_2)};`);
  [
    [1, 11000, "drifted", "It reads about half of what you wrote."],
    [2, 9000, null, null],
    [3, 9400, "unclear", "The aligner placed almost nothing."],
  ].forEach(([n, dur, verdict, reason]) => {
    sql.push(
      `INSERT OR REPLACE INTO takes (id,beat_id,r2_key,dur_ms,verdict,reason,words,created_at)
       VALUES (${q("t:" + VOICE_2 + ":" + takeKey(n))},${q(VOICE_2)},${q(takeKey(n))},${dur},
               ${verdict === null ? "NULL" : q(verdict)},${reason === null ? "NULL" : q(reason)},NULL,${now + n});`,
    );
  });

  /*
   * ── A FINISHED SCOUT RUN ──────────────────────────────────────────────
   *
   * src/ui/pages/board.ts is 510 lines and NOTHING HAS EVER RENDERED IT WITH
   * ROWS IN IT. It was tested as a function, it answered at an /api/ URL no
   * crawl reached until this week, and the only state anybody has ever seen
   * is its empty one — because a real run needs YouTube quota and a string of
   * model calls, which a fixture cannot spend.
   *
   * So the rows are written the way the transcript is. This does NOT prove an
   * adapter works or that the run loop terminates; the tests do that. What it
   * buys is that the board can finally be LOOKED AT, which is the only thing
   * that has ever found a defect on a surface in this repo.
   *
   * THE THREE VERDICTS ARE ALL PRESENT ON PURPOSE. A verified quote, a
   * paraphrase and a rejection have to read as three different things —
   * invariant 4 is that "nothing backs this" stays reachable — and a fixture
   * carrying only successes would make the board look right while hiding the
   * state that matters most.
   */
  const RUN_ID = "fix-scout-run";
  sql.push(
    `INSERT OR REPLACE INTO scout_runs (id,project_id,trigger,brief,status,stop_reason,rounds,spend_usd,model_versions_json,created_at,finished_at)
     VALUES (${q(RUN_ID)},${q(PROJECT_ID)},${q("ask")},${q("what moving house actually costs people")},
             ${q("done")},${q("knee_and_coverage")},2,0.42,NULL,${now - 3600_000},${now - 1800_000});`,
  );

  /* Three beats: one covered, one thin, one an honest gap. The board leads
     with the gaps, so a fixture with none of them would hide its first
     section. */
  const SBEATS = [
    { idx: 0, role: "subject", name: "The kettle in the wrong box", behaviour: "Says the kettle was in a box marked books", status: "covered", need: 2 },
    { idx: 1, role: "counter", name: "Moving is just logistics", behaviour: "Someone saying a move was genuinely nothing", status: "thin", need: 1 },
    { idx: 2, role: "outside", name: "The person who carried the boxes", behaviour: "A helper describing the day from outside it", status: "gap", need: 1 },
  ];
  for (const b of SBEATS) {
    sql.push(
      `INSERT OR REPLACE INTO scout_beats (id,run_id,project_id,plan_beat_id,idx,role,name,behaviour,inverts,need_min,counter_gap,status,queries_tried_json)
       VALUES (${q(RUN_ID + ":" + b.idx)},${q(RUN_ID)},${q(PROJECT_ID)},NULL,${b.idx},${q(b.role)},${q(b.name)},
               ${q(b.behaviour)},NULL,${b.need},0,${q(b.status)},NULL);`,
    );
  }

  /* Searches, including one REFUSED. "ok with results_n 0" and "we never
     looked" are completely different sentences to put in front of a person,
     and the quota row is the only thing that tells them apart. */
  const SEARCHES = [
    { beat: 0, family: "direct", query: "kettle box marked books moving", n: 6, outcome: "ok", fail: null },
    { beat: 0, family: "crowd", query: "moving house kettle reddit", n: 3, outcome: "ok", fail: null },
    { beat: 1, family: "counter", query: "moving house was easy no stress", n: 1, outcome: "ok", fail: null },
    { beat: 2, family: "direct", query: "helped a friend move interview", n: 0, outcome: "quota_exhausted", fail: "out of units for today" },
  ];
  SEARCHES.forEach((x, i) => {
    sql.push(
      `INSERT OR REPLACE INTO scout_searches (id,run_id,beat_id,family,adapter,query,hyde,issued_at,results_n,new_verified_n,quota_units,cost_usd,outcome,fail_reason)
       VALUES (${q("fix-search-" + i)},${q(RUN_ID)},${q(RUN_ID + ":" + x.beat)},${q(x.family)},${q("youtube")},
               ${q(x.query)},NULL,${now - 3000_000 + i * 1000},${x.n},0,100,0.105,${q(x.outcome)},
               ${x.fail === null ? "NULL" : q(x.fail)});`,
    );
  });

  /* Two sources found. One read, one link-only — invariant 9 is that Scout
     finds and LINKS, and the board has to show the difference. */
  const SSOURCES = [
    { id: "fix-ssrc-1", ext: "vid_moving_1", title: "We moved house and it broke us", channel: "Two Rooms", transcript: "native", scanned: 1, yield: 2 },
    { id: "fix-ssrc-2", ext: "vid_moving_2", title: "Moving day, start to finish", channel: "Quiet Hours", transcript: "none", scanned: 0, yield: 0 },
  ];
  for (const x of SSOURCES) {
    sql.push(
      `INSERT OR REPLACE INTO scout_sources (id,run_id,adapter,external_id,url,title,channel,published_at,duration_s,kind,transcript,transcript_url,licence,triage_score,scanned,yield_n,dead_end,fetched_at,expires_at)
       VALUES (${q(x.id)},${q(RUN_ID)},${q("youtube")},${q(x.ext)},${q("https://www.youtube.com/watch?v=" + x.ext)},
               ${q(x.title)},${q(x.channel)},${now - 90 * 86400_000},1840,${q("video")},${q(x.transcript)},NULL,NULL,0.82,
               ${x.scanned},${x.yield},0,${now - 2900_000},NULL);`,
    );
  }

  /*
   * THE LEDGER: one verified, one paraphrase, one rejection.
   *
   * verified_at is set on all three, because the column means "the verifier
   * LOOKED" and not "the verifier agreed" — a rejected row that has been
   * checked and one that has not are different states, and conflating them is
   * the bug that made every Scout find a permanent rejection.
   */
  const LEDGER = [
    { id: "fix-led-1", beat: 0, verify: "verified", score: 1.0, quote: "the kettle was in the box marked books, obviously", t: 412 },
    { id: "fix-led-2", beat: 0, verify: "paraphrase", score: 0.71, quote: "the kettle ended up with the books somehow", t: 905 },
    { id: "fix-led-3", beat: 1, verify: "rejected", score: 0.12, quote: "moving was the easiest week of my life", t: 61 },
  ];
  for (const x of LEDGER) {
    sql.push(
      `INSERT OR REPLACE INTO scout_ledger (id,run_id,beat_id,role,source_id,quote_exact,quote_norm,word_span_json,t_start_s,t_end_s,context_before,context_after,found_by_family,verify,match_score,crowd_signals_n,original_of,is_compilation_only,model_version,verified_at,created_at)
       VALUES (${q(x.id)},${q(RUN_ID)},${q(RUN_ID + ":" + x.beat)},${q(x.beat === 1 ? "counter" : "subject")},
               ${q("fix-ssrc-1")},${q(x.quote)},${q(x.quote.toLowerCase())},${q(JSON.stringify({ startWord: 40, endWord: 48 }))},
               ${x.t},${x.t + 6},NULL,NULL,NULL,${q(x.verify)},${x.score},
               ${x.verify === "verified" ? 2 : 0},NULL,0,NULL,${now - 2000_000},${now - 2100_000});`,
    );
  }

  /* Where viewers already pointed at it. The lag correction is the point:
     somebody types the time they NOTICED, which is after it happened. */
  sql.push(
    `INSERT OR REPLACE INTO scout_crowd (id,source_id,kind,t_s,lag_corrected_t_s,weight,text)
     VALUES (${q("fix-crowd-1")},${q("fix-ssrc-1")},${q("comment")},418,409,1.0,${q("6:58 the box marked books 😭")});`,
  );

  d1(sql.join("\n"));
  console.log("  seeded " + SEGMENTS.length + " lines, " + SEGMENTS.reduce((n, s) => n + s.words.length, 0) + " words");

  /*
   * NOW PROVE IT, through the product rather than by reading back the rows we
   * just wrote. A seeder that asserts its own INSERTs tells you the database
   * works; what the gate needs to know is whether the EDITOR can see this.
   * check-editor's own bar is more than 40 rendered words on the cut page, so
   * that is the bar here.
   */
  const html = await (await fetch(BASE + "/p/" + LINES_ID + "/cut")).text();
  const words = (html.match(/class="w"/g) || []).length;
  const ok = words > 40;
  console.log((ok ? "  ✓ " : "  ✗ ") + LINES_ID + " renders " + words + " words (check-editor needs > 40)");
  if (!ok) {
    console.log("    The rows are in but the cut page does not show them — read the page, not this script.");
    process.exit(1);
  }

  /*
   * AND THE WORKED-ON HALF, each proved through a PAGE.
   *
   * Reading these back out of D1 would prove the INSERTs ran. What has to be
   * true is that the product renders them — which is the whole reason this
   * fixture exists, and which is how the first version of it discovered that
   * a named project did not appear in Projects at all.
   */
  const cut = await (await fetch(BASE + "/p/" + PROJECT_ID + "/cut")).text();
  const want = [
    ["two rules disagree, and it says so", /disagree on 2 moments/],
    /*
     * BOTH CALLS WENT TO THE TAKING OUT, so neither moment is in the cut: a
     * cut of one video with rules is its moments (decision 53), and there is
     * no line left to put a mark on. The note says where they are instead,
     * and Footage offers each one back by hand.
     */
    ["the note says the calls were taken out and where they are", /2 judgement calls, taken out — they’re in Footage/],
    ["the cut counts the judgement calls", /2 judgement calls/],
    ["a beat is still to record, and the band takes you to it", /1 space to camera left\.[\s\S]{0,800}class="rec-next" data-block="b:fix-beat-vo"/],
    ["the conversation has turns", /class="turn"/],
    ["and opens on what it read and what the rules made", /class="opening"[\s\S]{0,1200}I read both once — 8 moments, 2 threads\. Your 4 rules make a 0:28 cut from 2 of them, one thread at a time, with 2 spaces to camera\./],
    ["with one thing it would change, a moment nothing kept", /class="open-yes" data-moment="fix-clip-van-2"/],
    ["and what saying yes would make the cut, before it is said", /class="open-would"[^>]*>Would be 0:31</],
    ["and Scout's find waits behind it, as the canvas's second", /class="scout-prop" data-find="fix-led-1" hidden[\s\S]{0,600}Scout found someone else making the same point, on “The kettle in the wrong box”: /],
    ["every take is kept, and you can see them", /EVERY TAKE IS KEPT/],
    ["and the one in the cut is not just the newest", /take 2[\s\S]{0,400}in the cut/],
    ["an older take can be chosen", /class="take-pick"/],
  ];

  /*
   * THE FOOTAGE TAB IS A SECOND PAGE, so it is a second fetch.
   *
   * Its rows are built by the same route and a different view, and the one
   * thing worth proving from outside is the sentence a unit test cannot see:
   * a moment nothing claims still offers the hand. It read "out · no rule
   * keeps it" and stopped, while the identical row above it said "click to
   * keep" — the same capability, offered on one row and not the other.
   */
  const footage = await (await fetch(BASE + "/p/" + PROJECT_ID + "/footage")).text();
  const room = await (await fetch(BASE + "/?tab=highlights")).text();
  const roomWant = [
    [
      /*
       * THE SHAPE OF THE SENTENCE, NOT A COUNT THIS FIXTURE DOES NOT OWN.
       *
       * This said "2 threads run through 2 videos", and the second 2 was not
       * the fixture's — it was a source left over from earlier work in the
       * account this was written in. CI has only what the seeder makes, so
       * it rendered "1 video" and the claim failed on a machine where
       * everything was correct.
       *
       * A fixture that is only deterministic on the machine it grew up on is
       * not a fixture. What it owns and can assert is the SHAPE: a paragraph
       * naming its two threads, in the speaker's own words. How many other
       * videos happen to be in the account is the account's business.
       */
      "the archive is a paragraph, not a count",
      /threads run through \d+ videos? — the kettle and whether to go back\./,
    ],
    /*
     * AND THE TWO SURFACES AGREE ABOUT IT. The room says the kettle is in 4
     * moments and the project's chip says "the kettle 4". They are counted in
     * different places from different queries, and a stale row in
     * v2_clip_threads made them disagree once already.
     */
    ["and it names the one you come back to most", /come back to most is the kettle, in 4 moments/],
  ];

  /*
   * AND THE VIDEOS TAB, which is a third reading of the same cut.
   *
   * It is a query parameter on the same route, so nothing crawled it until
   * scripts/surfaces.cjs learned to expand `?tab=`. The two claims here are
   * the ones only this tab can make: how much of each video the rules are
   * using, and that narrowing to one of them is offered per video.
   */
  const videos = await (await fetch(BASE + "/p/" + PROJECT_ID + "/footage?tab=videos")).text();
  const vidWant = [
    ["each video says how much of it the rules use", /\d+ of \d+ moments in this cut/],
    ["the video contributing nothing says so", /0 of 2 moments in this cut/],
    ["and narrowing to one video is offered", /class="only-source"/],
    ["both videos are listed", new RegExp(SECOND_TITLE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))],
  ];

  /*
   * THE RULES ARE A LENS OF THEIR OWN (design/canvas Cut.dc.html), so their
   * proof is a third fetch. The disagreement between two of them stays on the
   * cut page, in the conversation's column, because it is a decision.
   */
  const rulesPage = await (await fetch(BASE + "/p/" + PROJECT_ID + "/rules")).text();
  const rulesWant = [
    ["the rules pane is numbered", /THE RULES/],
    ["four rules render", /rule-toggle/],
    ["a rule doing nothing offers to be retired", /Does nothing now — retire it/],
    ["the hand fix is folded, not numbered", /and 1 fix by hand/],
    ["and it can be undone", /class="fix-undo"[^>]*data-moment="fix-clip-5"/],
    ["and the cut page has a lens for them", /href="\/p\/[^"]+\/rules"[^>]*>Rules</],
  ];
  const footWant = [
    ["a moment nothing keeps still offers the hand", /no rule keeps it · click to keep/],
    ["the moments say where in the recording", /font-family:'IBM Plex Mono',monospace;color:[^"]*">0:\d\d</],
    ["the threads are chips with counts", />the kettle 4</],
    /* From outside your footage: Scout's checked find, and only that one —
       the paraphrase and the rejection are the board's to show, not material
       to cut. */
    ["Scout's checked find is under From outside your footage, with Put it in", /From outside your footage[\s\S]*?class="find" id="f-fix-led-1" data-state="linked"[\s\S]*?the kettle was in the box marked books[\s\S]*?\/footage\/finds\/fix-led-1\/in/],
    ["and the paraphrase and the rejection aren't", /^(?![\s\S]*id="f-fix-led-[23]")/],
  ];
  let bad = 0;
  for (const [name, re] of want) {
    const ok = re.test(cut);
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }
  for (const [name, re] of rulesWant) {
    const ok = re.test(name === "and the cut page has a lens for them" ? cut : rulesPage);
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }
  for (const [name, re] of footWant) {
    const ok = re.test(footage);
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }
  for (const [name, re] of vidWant) {
    const ok = re.test(videos);
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }
  for (const [name, re] of roomWant) {
    const ok = re.test(room);
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }

  /*
   * PUT IT IN, TAKE IT OUT — through the forms, as a person would. In is the
   * ghost (a mission row, open); out leaves the row, dropped, and the find
   * says it isn't in this cut again.
   */
  {
    const move = (m) => fetch(BASE + "/p/" + PROJECT_ID + "/footage/finds/fix-led-1/" + m, { method: "POST", redirect: "manual" });
    const stateNow = async () => ((await (await fetch(BASE + "/p/" + PROJECT_ID + "/footage")).text()).match(/id="f-fix-led-1" data-state="([^"]+)"/) || [])[1];
    const inRes = await move("in");
    const afterIn = await stateNow();
    /* While it is a ghost: the cut draws it and says it, and a render is refused with the same sentence. */
    const cutWithGhost = await (await fetch(BASE + "/p/" + PROJECT_ID + "/cut")).text();
    const render = await fetch(BASE + "/api/renders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: PROJECT_ID, format: "mp4_1080", aspect: "16:9" }) });
    const renderSays = (await render.json().catch(() => ({}))).error || "";
    const xml = await fetch(BASE + "/api/projects/" + PROJECT_ID + "/timeline.xml");
    const otio = await fetch(BASE + "/api/projects/" + PROJECT_ID + "/timeline.otio");
    const outFromCut = await fetch(BASE + "/p/" + PROJECT_ID + "/footage/finds/fix-led-1/out?back=cut", { method: "POST", redirect: "manual" });
    const cutAfter = await (await fetch(BASE + "/p/" + PROJECT_ID + "/cut")).text();
    const inFromCut = await fetch(BASE + "/p/" + PROJECT_ID + "/footage/finds/fix-led-1/in?back=cut", { method: "POST", redirect: "manual" });
    await move("out");
    for (const [name, ok] of [
      /* IN ITS THREAD (src/ghost-place.ts): the thread of the cut that says
         the most of what the find says, over the thread's name and its lines
         in the cut. The cut is its two kept moments, one a thread (decision
         53), and only "the kettle" says "kettle", so the ghost closes that
         thread, under its heading and before the next one's. */
      ["a ghost is drawn in the cut, at the end of the thread that says what it says, with its way out", /id="blocks"[\s\S]*?Thread 1[\s\S]*?class="blk" data-block="b:[^"]+"[\s\S]*?class="ghost" id="g-fix-led-1" data-thread="the kettle"[\s\S]*?because both say “kettle”\.[\s\S]*?\/footage\/finds\/fix-led-1\/out\?back=cut[\s\S]*?Thread 2[\s\S]*?class="blk" data-block="b:/.test(cutWithGhost) && !/id="ghosts"/.test(cutWithGhost)],
      ["and the cut says it can't go out", /1 clip from outside isn’t cleared — “the kettle was in the box marked books, obviously”\. It can’t go out as it is\./.test(cutWithGhost)],
      ["and the render is refused, saying the same", render.status === 409 && renderSays.startsWith("1 clip from outside isn’t cleared")],
      ["and so are the timelines for another editor", xml.status === 409 && otio.status === 409],
      ["taking it out from the cut comes back to the cut, with no ghost", outFromCut.status === 303 && (outFromCut.headers.get("location") || "").endsWith("/cut") && !/id="g-fix-led-1"/.test(cutAfter)],
      ["and putting it in from the cut comes back to the ghost where it sits", inFromCut.status === 303 && (inFromCut.headers.get("location") || "").endsWith("/cut#g-fix-led-1")],
    ]) {
      if (!ok) bad += 1;
      console.log((ok ? "  ✓ " : "  ✗ ") + name);
    }
    await move("in");
    const outRes = await move("out");
    const afterOut = await stateNow();
    const somebodys = await fetch(BASE + "/p/" + PROJECT_ID + "/footage/finds/not-a-ledger-id/in", { method: "POST", redirect: "manual" });
    for (const [name, ok] of [
      ["putting a find in makes it a ghost in this cut", inRes.status === 303 && afterIn === "ghost"],
      ["and taking it out leaves it linked again", outRes.status === 303 && afterOut === "linked"],
      ["a ledger id that isn't yours is not found", somebodys.status === 404],
    ]) {
      if (!ok) bad += 1;
      console.log((ok ? "  ✓ " : "  ✗ ") + name);
    }
  }

  const board = await (await fetch(BASE + "/p/" + PROJECT_ID + "/scout")).text();
  for (const [name, re] of [
    ["the Scout board has rows", /the box marked books/],
    ["and its Open at opens the source at the moment", /<a href="https:\/\/www\.youtube\.com\/watch\?v=vid_moving_1&amp;t=412s"[^>]*>Open at 6:52</],
    ["and its Attach posts to the cut", /action="\/p\/fix-project-kitchen\/footage\/finds\/fix-led-1\/in\?back=scout"/],
    ["and shows the gap it did not fill", /gap|Gap/],
  ]) {
    const ok = re.test(board);
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }

  /*
   * THE PLAN PAGE, WHICH NOTHING COULD REACH WITHOUT ONE.
   *
   * scripts/surfaces.cjs finds a plan by asking /api/plans, and the
   * `coverage` rule fails a route that renders a page the crawl cannot get
   * to. The fixture never made a plan, so that page was only ever reached on
   * a machine with an old one lying around — this one. CI said "no plan in
   * this account" and was right.
   */
  const { plans } = await (await fetch(BASE + "/api/plans")).json();
  const planId = (plans || [])[0]?.id ?? null;
  const planPage = planId ? await (await fetch(BASE + "/plan/" + planId)).text() : "";
  for (const [name, ok] of [
    ["a plan exists for the crawl to reach", Boolean(planId)],
    ["and it stops on the beats", /The current took the choice away/.test(planPage)],
  ]) {
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }

  /*
   * THE FILM PAGE, made the way a person makes it: by pressing the sample
   * film in the room. The route is idempotent — a second press opens the
   * same project — so this leaves exactly one film however often it runs.
   */
  await fetch(BASE + "/api/film/sample", { method: "POST", redirect: "manual" });
  const { films } = await (await fetch(BASE + "/api/films")).json();
  /* The sample, not whichever film is newest: an account can have films of
     its own now (src/film-script.ts), and the checks below are of the sample. */
  const filmId = ((films || []).find((f) => f.sample) ?? (films || [])[0])?.id ?? null;
  const filmPage = filmId ? await (await fetch(BASE + "/p/" + filmId + "/film")).text() : "";
  for (const [name, ok] of [
    ["a film exists for the crawl to reach", Boolean(filmId)],
    ["and it draws its scenes", /Counting to zero/.test(filmPage)],
  ]) {
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + name);
  }

  /*
   * AND IT CHECKS ITS FACTS, with one claim backed and one not, made the
   * way a person makes them: the rule switched on in the Rules lens, the
   * claims saved from their shots. So the Argument lens and the claim form
   * are pages the crawl reads (src/film-claims.ts). Both posts are
   * idempotent: a switch to where it stands and a claim that already stands
   * write nothing.
   */
  if (filmId) {
    const post = (path, fields) => fetch(BASE + "/p/" + filmId + path, { method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(fields).toString() });
    await post("/film/wide/facts", { on: "1" });
    await post("/film/claim", { at: "s3:1", claim: "1", url: "https://example.org/mcluhan-letter-1977", says: "purely rear-view mirror", from: "McLuhan, a letter, 1977" });
    await post("/film/claim", { at: "s4:0", claim: "1" });
    const arg = await (await fetch(BASE + "/p/" + filmId + "/film?lens=argument")).text();
    /* How many claims depends on the copy: a sample told to check its facts for the
       first time arrives with the canvas's own (src/sample-claims.ts), an older
       one has only these two. What is checked is these two, as they stand. */
    const ok = /\d+ claims · \d+ sourced · 1 unsourced/.test(arg) && arg.includes("purely rear-view mirror") && arg.includes("Nothing backs this yet.");
    if (!ok) bad += 1;
    console.log((ok ? "  ✓ " : "  ✗ ") + "and its argument lists a claim with a source and one with none");
  }

  /*
   * AND ONE OF ITS SHOTS DRAWN, so the walk-through opens on a drawing.
   *
   * The walk-through sends the page the drawing code itself
   * (src/sketch.ts, `drawingMotion`) — the one piece of script on that page,
   * and the one that only breaks once bundled. The walk opens the page in a
   * browser and fails on any console error, so with a drawing waiting there,
   * the shipped bundle is what gets run. A title card of the sample's ("What
   * he meant", its last shot), drawn the way a card is always drawn
   * (`cardDrawing`), with a fixed id so a second run replaces it, and a fresh
   * time so it is waiting again even if a run before this one kept it. The
   * walk-through is opened on that scene, because the film's first shot is
   * a find, and the walk goes in film order.
   */
  const sampleId = filmId && /\/p\/([^/]+)\/film/.exec(
    (await fetch(BASE + "/api/film/sample", { method: "POST", redirect: "manual" })).headers.get("location") || "",
  )?.[1];
  if (sampleId) {
    d1(
      `INSERT OR REPLACE INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at)
       VALUES (${q("fixture-drawing-" + sampleId)}, ${q(sampleId)}, 's3', 2, 'done', ${q(JSON.stringify({ design: "quote", words: { text: "haunted by this obsolete and irrelevant image of space", who: "McLuhan, 1970" } }))}, NULL, NULL, ${Date.now()});`,
    );
  }
  /*
   * AN OLD FILM GONE THROUGH (src/film-reels.ts), so its page is crawled with
   * shots on it: one of each kind of answer, and black, which isn't a shot.
   * Going through one is the render machine's, which a fixture can't start.
   * And one asked for and not back yet.
   */
  if (sampleId) {
    const shot = (from, to, more) => ({ from, to, best: from, how: "cut", light: 110, contrast: 40, sharp: 1.2, move: 0.002, panX: 0, panY: 0, jolt: 0.1, still: null, ...more });
    const shots = [shot(0, 3, { light: 1 }), shot(3, 9), shot(9, 15, { panX: 4 }), shot(15, 24, { move: 0.1 }), shot(24, 30, { move: 0 }), shot(30, 34, { sharp: 0.3 }), shot(34, 38, { jolt: 2 }), shot(38, 42, { light: 25 }), shot(42, 42.8, { jolt: 2 })];
    d1(
      `INSERT OR REPLACE INTO film_reels (id, user_id, project_id, item_id, title, credit, from_url, licence, bytes, seconds, cut, shots, asked_at, created_at)
       SELECT ${q("fixture-reel-" + sampleId)}, user_id, id, 'fixture', 'A newsreel', 'A public archive', 'https://archive.org/details/fixture', 'Public domain (https://creativecommons.org/publicdomain/mark/1.0/)', 0, 43, 1, ${q(JSON.stringify(shots))}, ${Date.now()}, ${Date.now()} FROM v2_projects WHERE id = ${q(sampleId)};`,
    );
    /* And looked at, so what each shot shows and the find box are crawled (src/film-reel-see.ts). */
    d1(`UPDATE film_reels SET sees = ${q(JSON.stringify({ seen: Object.fromEntries(shots.slice(1).map((s) => [String(s.from), { says: "A field with a fence", size: "wide", words: false }])), picks: null, usd: 0 }))} WHERE id = ${q("fixture-reel-" + sampleId)};`);
    d1(
      `INSERT OR REPLACE INTO film_reels (id, user_id, project_id, item_id, title, credit, from_url, licence, bytes, asked_at, created_at)
       SELECT ${q("fixture-reel-wait-" + sampleId)}, user_id, id, 'fixture-wait', 'Another newsreel', 'A public archive', 'https://archive.org/details/fixture-wait', 'Public domain (https://creativecommons.org/publicdomain/mark/1.0/)', 0, ${Date.now()}, ${Date.now()} FROM v2_projects WHERE id = ${q(sampleId)};`,
    );
  }
  /* A version of the film from before a change of its script (src/film-versions.ts). */
  if (sampleId) d1(`INSERT OR REPLACE INTO film_scripts (id, project_id, script, was_plan, went_off, came_on, moves, aside, created_at) SELECT ${q("fixture-version-" + sampleId)}, project_id, '', plan, '[]', '[]', '[]', '[]', ${Date.now() - 3 * 86400000} FROM film_plans WHERE project_id = ${q(sampleId)}`);
  /* A video a film was held against (src/film-rhythm-store.ts): one measured, one being gone through, and one that couldn't be. Measuring is the render machine's. */
  if (sampleId) {
    const rhythm = { seconds: 100, shots: 40, shotS: 2.5, shortS: 1.5, longS: 3.4, openS: 1.8, quietS: 0.15, first: Array.from({ length: 24 }, (_, i) => 1.6 + (i % 4) * 0.6) };
    for (const [id, name, what, why, ago] of [["ready", "A quick essay", rhythm, null, 1], ["loud", "A video with music all through", { ...rhythm, quietS: null }, null, 4], ["wait", "Another video", null, null, 2], ["failed", "A broken file", null, "The video came in and couldn’t be read. Try another copy of it.", 3]])
      d1(
        `INSERT OR REPLACE INTO film_rhythms (id, user_id, project_id, name, rhythm, why, asked_at, created_at)
         SELECT ${q(`fixture-rhythm-${id}-${sampleId}`)}, user_id, id, ${q(name)}, ${what ? q(JSON.stringify(what)) : "NULL"}, ${why ? q(why) : "NULL"}, ${Date.now()}, ${Date.now() - ago * 1000} FROM v2_projects WHERE id = ${q(sampleId)};`,
      );
  }
  /* A name the film keeps out (src/film-names-store.ts): every clip gone through, one place answered, one less likely, and one clip that couldn't be read. The film never says it, so nothing else about the film changes. */
  if (sampleId) {
    d1(`INSERT OR REPLACE INTO film_names (project_id, name, ways, created_at) VALUES (${q(sampleId)}, 'Perry', '["Perry","Mr Perry"]', ${Date.now()});`);
    d1(`DELETE FROM film_name_looks WHERE project_id = ${q(sampleId)}; INSERT INTO film_name_looks (project_id, name, r2_key, from_s, till_s, heard, error, at) SELECT DISTINCT project_id, 'Perry', r2_key, 0, 99999, 1, NULL, ${Date.now()} FROM film_clips WHERE project_id = ${q(sampleId)}; UPDATE film_name_looks SET error = 'fixture' WHERE rowid = (SELECT max(rowid) FROM film_name_looks WHERE project_id = ${q(sampleId)});`);
    for (const [k, kind, from, till, unsure, answer] of [["a", "seen", 0, 2.4, 0, "NULL"], ["b", "seen", 2.6, 3.4, 0, "'no'"], ["c", "seen", 0.4, 1.2, 1, "NULL"], ["d", "said", 0.5, 0.9, 0, "NULL"], ["e", "said", 1.5, 1.9, 1, "NULL"]])
      d1(`INSERT OR REPLACE INTO film_name_hits (id, project_id, name, r2_key, kind, from_s, till_s, unsure, places, tall, text, answer, created_at) SELECT 'fixture-name-${k}-' || rowid, project_id, 'Perry', r2_key, '${kind}', ${from}, ${till}, ${unsure}, ${kind === "seen" ? `'[[${from},${till},0.2,0.2,0.4,0.26]]'` : "NULL"}, ${kind === "seen" ? "0.75" : "NULL"}, ${kind === "seen" ? "'Perry'" : "NULL"}, ${answer}, ${Date.now()} FROM film_clips WHERE project_id = ${q(sampleId)} AND mime LIKE 'video/%';`);
  }
  /* What somebody said about a subject (src/said-by-year.ts): two videos read, one waiting, one subject gone through by meaning and one that couldn't be. */
  if (sampleId) {
    const vids = [["fixturesaid", "2016-05-04", "An early interview", [[4, 9, "we never lost a boat in the harbour"], [9, 14, "not one in all my years"]]], ["fixturesay2", "2021-11-20", "A later interview", [[31, 36, "the night of the storm took two boats"], [36, 41, "out of the harbour and we never saw them again"]]], ["fixturewait", null, null, null],
      ["fixturetol1", "2014-03-02", "The harbour on film", [[12, 20, "the winter of the storm we were cut off for three days"], [20, 30, "no boat could get in and the baker was down to his last sack of flour"]]], ["fixturetol2", "2022-08-19", "The harbour, years after", [[65, 74, "in the storm the boats stayed out and we were cut off"], [74, 84, "it was five days before anybody saw a loaf of bread"]]]];
    for (const [v, up, title, lines] of vids) {
      d1(`INSERT OR REPLACE INTO material (id, project_id, user_id, kind, words, url, title, created_at) SELECT 'fixture-said-${v}', id, user_id, 'link', '', 'https://www.youtube.com/watch?v=${v}', ${title ? q(title) : "NULL"}, 1 FROM v2_projects WHERE id = ${q(sampleId)};`);
      d1(`INSERT OR REPLACE INTO home_looks (id, user_id, hunt_id, kind, ask, status, answer, created_at, done_at) SELECT 'fixture${v}', user_id, 'fixture', 'words', '${v}', ${lines ? "'done'" : "'queued'"}, ${lines ? q(JSON.stringify(lines)) : "NULL"}, ${Date.now()}, ${lines ? Date.now() : "NULL"} FROM v2_projects WHERE id = ${q(sampleId)};`);
      if (up) d1(`INSERT OR REPLACE INTO video_about (user_id, video, title, channel, up, at) SELECT user_id, '${v}', ${q(title)}, 'A harbour channel', '${up}', 1 FROM v2_projects WHERE id = ${q(sampleId)};`);
    }
    const row = (v, says) => { const l = vids.find((x) => x[0] === v)[3]; return { video: v, from: l[0][0], to: l[1][1], text: l.map((x) => x[2]).join(" "), exact: true, marks: [4], says }; };
    d1(`INSERT OR REPLACE INTO said_subjects (id, user_id, project_id, subject, ways, rows, pairs, videos, usd, asked_at, done_at) SELECT 'fixture-said', user_id, id, 'the storm', '[]', ${q(JSON.stringify([row("fixturesaid", "He says they never lost a boat."), row("fixturesay2", "He says the storm took two boats.")]))}, ${q(JSON.stringify([{ a: 0, b: 1, why: "He says no boat was ever lost, and later that two were." }]))}, 2, 0.05, 2, 3 FROM v2_projects WHERE id = ${q(sampleId)};`);
    /* Everything on one person (src/person-file.ts): a group, and two facts kept with it. */
    d1(`INSERT OR REPLACE INTO footage_groups (id, user_id, name, words, created_at, off) SELECT 'fixture-group', user_id, 'The harbour', '["harbour"]', 1, 0 FROM v2_projects WHERE id = ${q(sampleId)};`);
    d1(`INSERT OR REPLACE INTO person_facts (id, user_id, group_id, words, day, url, created_at, off) SELECT 'fixture-fact', user_id, 'fixture-group', 'The sea wall was finished.', '1931-04-02', 'https://example.org/wall', 1, 0 FROM v2_projects WHERE id = ${q(sampleId)};`);
    /* A channel that is watched, one that didn't answer, and something new on the first that fits a film (src/channel-watch.ts). */
    d1(`INSERT OR REPLACE INTO channel_watch (user_id, group_id, channel, name, created_at, last_at, up_to, why, off) SELECT user_id, 'fixture-group', 'UC${"a".repeat(22)}', 'A harbour channel', 1, ${Date.now()}, 1, NULL, 0 FROM v2_projects WHERE id = ${q(sampleId)};`);
    d1(`INSERT OR REPLACE INTO channel_watch (user_id, group_id, channel, name, created_at, last_at, up_to, why, off) SELECT user_id, 'fixture-group', 'UC${"b".repeat(22)}', 'The sea wall', 2, ${Date.now()}, 1, 'YouTube didn’t answer.', 0 FROM v2_projects WHERE id = ${q(sampleId)};`);
    d1(`INSERT OR REPLACE INTO channel_uploads (user_id, group_id, video, channel, title, up_at, found_at, asked, seen_at) SELECT user_id, 'fixture-group', 'fixturetol2', 'UC${"a".repeat(22)}', 'The bread and the storm, years after', ${Date.now() - 864e5}, ${Date.now()}, 1, NULL FROM v2_projects WHERE id = ${q(sampleId)};`);
    /* A move put back four times, in two videos (src/taste.ts). */
    for (let k = 0; k < 4; k++) d1(`INSERT OR REPLACE INTO taste (id, user_id, project_id, move, kept, at) SELECT 'fixture-taste-${k}', s.user_id, ${k < 2 ? "s.id" : `(SELECT id FROM v2_projects o WHERE o.user_id = s.user_id AND o.deleted_at IS NULL AND o.id != s.id ORDER BY o.id LIMIT 1)`}, 'whip pan', 0, ${k + 1} FROM v2_projects s WHERE s.id = ${q(sampleId)};`);
    /* One story told twice, with a number that changes (src/story.ts). */
    d1(`INSERT OR REPLACE INTO person_stories (id, user_id, group_id, name, words, not_it, created_at, off) SELECT 'fixture-story', user_id, 'fixture-group', 'The night of the storm', '["storm", "boat", "cut off"]', '[]', 1, 0 FROM v2_projects WHERE id = ${q(sampleId)};`);
    d1(`INSERT OR REPLACE INTO said_subjects (id, user_id, project_id, subject, videos, why, asked_at, done_at) SELECT 'fixture-said-no', user_id, id, 'the boats', 2, 'Claude’s answer couldn’t be used, so nothing was kept. Try again.', 1, 2 FROM v2_projects WHERE id = ${q(sampleId)};`);
  }
  /* Shorts out of the film (src/film-short-make.ts): one being made and one that couldn't be. */
  if (sampleId) {
    const short = (id, state, pct, error, line, at) => {
      d1(`INSERT OR REPLACE INTO renders (id, project_id, user_id, kind, format, aspect, state, error, span, created_at) SELECT '${id}', id, user_id, 'film-short', 'mp4_1080', '9:16', '${state}', ${error ? q(error) : "NULL"}, ${q(JSON.stringify({ from: "s2:0", till: at, line, title: "The storm" }))}, ${Date.now()} FROM v2_projects WHERE id = ${q(sampleId)};`);
      d1(`INSERT OR REPLACE INTO jobs (id, user_id, type, ref_id, state, pct, stage_label, created_at) SELECT 'job-${id}', user_id, 'render', '${id}', '${state === "running" ? "ready" : state}', ${pct}, 'cutting', ${Date.now()} FROM v2_projects WHERE id = ${q(sampleId)};`);
    };
    short("fixture-short-1", "running", 34, null, "It was dark by the middle of the afternoon.", "s2:1");
    short("fixture-short-2", "failed", 0, "Couldn’t read one of the film’s pictures.", "Nobody could see the road.", "s2:2");
  }
  /* A film made from somebody else's uploads (src/film-original-store.ts): one clip whose original was found with something left out of the middle, one being looked for, one that can't be, one not looked for yet and one that is their own already. */
  {
    const T = "Clips from other people, a fixture", yt = (v) => `https://www.youtube.com/watch?v=${v}`, had = ((await (await fetch(BASE + "/api/films")).json().catch(() => null))?.films ?? []).find((f) => f.title === T)?.id;
    const script = `# One\n\nHe says they never lost a boat.\n[clip: At the harbour | ${yt("fixturecop1")} | 1:00-1:09 | A reply channel | crop 0 0 70 80]\n\nThen the storm came.\n[clip: The storm | ${yt("fixturecop2")} | 0:30-0:36 | A reply channel]\n\nNobody was there to see it.\n[clip: The empty harbour | ${yt("fixturecop3")} | 0:10-0:14 | A reply channel]\n\nThey counted them the next day.\n[clip: The count | ${yt("fixturecop4")} | 0:10-0:14 | A reply channel]\n\nAnd he went home.\n[clip: The road | ${yt("fixtureown1")} | 0:10-0:14 | A harbour channel]`;
    const id = had ?? /\/p\/([^/]+)/.exec((await fetch(BASE + "/film/new", { method: "POST", redirect: "manual", headers: { origin: BASE }, body: new URLSearchParams({ title: T, script }) })).headers.get("location") || "")?.[1];
    if (id) {
      const own = `UC${"h".repeat(22)}`, reply = `UC${"r".repeat(22)}`, about = (v, title, channel, uc, up) => d1(`INSERT OR REPLACE INTO video_about (user_id, video, title, channel, page, up, secs, at) SELECT user_id, '${v}', ${q(title)}, ${q(channel)}, 'https://www.youtube.com/channel/${uc}', '${up}', 900, 1 FROM v2_projects WHERE id = ${q(id)};`);
      for (const n of [1, 2, 3, 4]) about(`fixturecop${n}`, `He said WHAT about the boats? part ${n}`, "A reply channel", reply, "2021-05-01");
      about("fixtureown1", "The road home", "A harbour channel", own, "2020-02-01"); about("fixtureorig", "A morning on the harbour", "A harbour channel", own, "2020-06-07"); about("fixtureori2", "The harbour again", "A harbour channel", own, "2022-06-07");
      d1(`INSERT OR REPLACE INTO film_own_channels (project_id, page, name, uc, created_at) VALUES (${q(id)}, 'channel/${own}', 'A harbour channel', 'channel/${own}', 1);`);
      const place = (video, title, left, steady) => ({ video, title, from: 300, till: 317.5, share: 1, matched: 20, steady, left, words: "we never lost a boat in the harbour" });
      const row = (n, from, till, state, why, places) => d1(`INSERT OR REPLACE INTO film_originals (id, user_id, project_id, video, from_s, till_s, state, why, said, places, tried, asked_at, done_at) SELECT 'fixture-orig-${n}-' || id, user_id, id, 'fixturecop${n}', ${from}, ${till}, '${state}', ${why ? q(why) : "NULL"}, '', ${q(JSON.stringify(places))}, '[]', ${Date.now()}, 1 FROM v2_projects WHERE id = ${q(id)};`);
      row(1, 60, 69, "found", null, [place("fixtureorig", "A morning on the harbour", [{ atS: 304, secs: 8.4, words: "except for the two in the storm and I will come to those" }], true), place("fixtureori2", "The harbour again", [], false)]);
      row(2, 30, 36, "searching", null, []);
      row(3, 10, 14, "none", "This video has no captions, so there is nothing to find it by.", []);
      d1(`DELETE FROM film_originals WHERE project_id = ${q(id)} AND video = 'fixturecop4';`);
      /* The oldest there is, so nothing opens on it as the film somebody was last in. */
      d1(`UPDATE v2_projects SET created_at = 1, updated_at = 1 WHERE id = ${q(id)};`);
    }
  }
  /*
   * AND A RECORDING OF SOMEBODY TALKING (src/film-voices.ts): one listened to,
   * one not back yet, and a search with one that can be used and one that
   * can't. The Library is somebody else's machine, so a fixture doesn't ask it.
   */
  if (sampleId) {
    const said = "We looked in the north and thought it was a norther coming. The dust was so thick you could see nothing at all. And we lit the lamp and could not see one another.".split(" ").map((w, i) => [w, i * 0.4, i * 0.4 + 0.35]);
    const rec = (id, free) => ({ id, title: free ? "Interview about dust storms" : "Interview about a harbour", who: "A farmer", made: "1940", place: "Shafter, California", about: "A farmer talks about the storms.", url: "https://www.loc.gov/item/" + id + "/", free });
    const voice = (id, item, words, sec) =>
      d1(`INSERT OR REPLACE INTO film_voices (id, user_id, project_id, item_id, title, who, made, place, from_url, licence, bytes, seconds, words, asked_at, created_at)
          SELECT ${q(id)}, user_id, id, ${q(item)}, 'Interview about dust storms', 'A farmer', '1940', 'Shafter, California', ${q("https://www.loc.gov/item/" + item + "/")}, 'Library of Congress: no known restrictions on use or reproduction', 0, ${sec}, ${words}, ${Date.now()}, ${Date.now()} FROM v2_projects WHERE id = ${q(sampleId)};`);
    voice("fixture-voice-" + sampleId, "fixture001", q(JSON.stringify(said)), 14);
    voice("fixture-voice-wait-" + sampleId, "fixture002", "NULL", "NULL");
    d1(`INSERT OR REPLACE INTO film_voice_searches (id, project_id, q, asked, found, asked_at) VALUES (${q("fixture-voices-" + sampleId)}, ${q(sampleId)}, 'dust storm', 'dust storm', ${q(JSON.stringify([rec("fixture001", true), rec("fixture003", true), rec("fixture004", false)]))}, ${Date.now()});`);
  }
  const lookPage = sampleId ? await (await fetch(BASE + "/p/" + sampleId + "/film/look?scene=s3")).text() : "";
  const drawnOk = /data-drawing=/.test(lookPage) && /<script type="module">/.test(lookPage);
  if (!drawnOk) bad += 1;
  console.log((drawnOk ? "  ✓ " : "  ✗ ") + "and its walk-through opens on a drawing that plays");

  /*
   * AND ONE OF ITS SHOTS GENERATED, with its picture made — so the shot's
   * page, the walk-through and the player are crawled with a generated
   * picture on them (src/film-drawings.ts), and the player's script runs,
   * bundled, with one to move.
   *
   * The choice is made the way a person makes it: "Generated still" on the
   * shot's page (the post writes nothing when the shot already is one). The
   * picture itself can't be: making one is a paid call to a picture maker,
   * and a fixture that needed one would be a fixture nobody runs. So a tiny
   * picture — 64 by 36, a few hundred bytes, held below — is put in local
   * storage under the account's own prefix and its row inserted, the two
   * things the job does when a maker answers. `--local` only, like every
   * write here. "The Earth from the Moon" in "Fiction first", under a
   * breath: a scene the drawing above isn't in, so the walk-through there
   * opens on it.
   */
  if (sampleId) {
    const key = "u/" + userId + "/films/" + sampleId + "/pictures/fixture-picture.jpg";
    await fetch(BASE + "/p/" + sampleId + "/film/shot", {
      method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ at: "s5:1", kind: "gen", what: "The Earth from the Moon, small and blue over a grey horizon" }).toString(),
    });
    const file = join(tmpdir(), "aldershot-seed-" + process.pid + ".jpg");
    writeFileSync(file, Buffer.from(FIXTURE_PICTURE, "base64"));
    execFileSync("npx", ["wrangler", "r2", "object", "put", "aldershot-media/" + key, "--local", "--file=" + file, "--content-type=image/jpeg"], {
      cwd: join(__dirname, ".."), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    });
    d1(
      `INSERT OR REPLACE INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at, picture, mime, maker)
       VALUES (${q("fixture-picture-" + sampleId)}, ${q(sampleId)}, 's5', 1, 'done', NULL, NULL, '@cf/black-forest-labs/flux-2-dev', ${Date.now()}, ${q(key)}, 'image/jpeg', 'cloudflare');`,
    );
    const shotPage = await (await fetch(BASE + "/p/" + sampleId + "/film/shot?at=" + encodeURIComponent("s5:1"))).text();
    const picture = await fetch(BASE + "/media/" + key);
    const lookGen = await (await fetch(BASE + "/p/" + sampleId + "/film/look?scene=s5")).text();
    /*
     * AND ONE SHOWN AS A GLOBE: "Already landed", its second shot, under a
     * breath. The same tiny picture as its surface. So the shot's page runs
     * the engine that wraps it (src/globe.ts) in a browser, and the crawl
     * opens the player on it.
     */
    const gkey = "u/" + userId + "/films/" + sampleId + "/pictures/fixture-globe.jpg";
    await fetch(BASE + "/p/" + sampleId + "/film/shot", {
      method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ at: "s14:1", kind: "gen", what: "The surface of Mars, rust plains and dark basins", shape: "globe" }).toString(),
    });
    execFileSync("npx", ["wrangler", "r2", "object", "put", "aldershot-media/" + gkey, "--local", "--file=" + file, "--content-type=image/jpeg"], {
      cwd: join(__dirname, ".."), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    });
    d1(
      `INSERT OR REPLACE INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at, picture, mime, maker)
       VALUES (${q("fixture-globe-" + sampleId)}, ${q(sampleId)}, 's14', 1, 'done', NULL, NULL, '@cf/black-forest-labs/flux-2-dev', ${Date.now()}, ${q(gkey)}, 'image/jpeg', 'cloudflare');`,
    );
    const globePage = await (await fetch(BASE + "/p/" + sampleId + "/film/shot?at=" + encodeURIComponent("s14:1"))).text();
    /*
     * AND ONE MOVED WITH ITS DEPTH: "Lost in translation", its one shot, a
     * rack focus aimed at a point. The same tiny picture, and a tiny depth
     * picture beside it, named on its row the way the reading leaves it
     * (src/film-depth.ts) — reading one is a container with a model in it,
     * which a fixture can't start. So the crawl opens the shot's page with
     * the move chosen and its depth read, and the player on it, where the
     * engine (src/depth-move.ts) draws it in a browser.
     */
    const dkey = "u/" + userId + "/films/" + sampleId + "/pictures/fixture-deep.jpg";
    const ddepth = "u/" + userId + "/films/" + sampleId + "/pictures/fixture-deep.depth.png";
    await fetch(BASE + "/p/" + sampleId + "/film/shot", {
      method: "POST", redirect: "manual", headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ at: "s13:0", kind: "gen", what: "A page of print seen through a magnifying glass", move: "rack", focus_x: "0.7", focus_y: "0.4" }).toString(),
    });
    const dfile = join(tmpdir(), "aldershot-seed-" + process.pid + ".png");
    writeFileSync(dfile, Buffer.from(FIXTURE_DEPTH, "base64"));
    for (const [k, path, type] of [[dkey, file, "image/jpeg"], [ddepth, dfile, "image/png"]]) {
      execFileSync("npx", ["wrangler", "r2", "object", "put", "aldershot-media/" + k, "--local", "--file=" + path, "--content-type=" + type], {
        cwd: join(__dirname, ".."), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      });
    }
    d1(
      `INSERT OR REPLACE INTO film_drawings (id, project_id, section, block, state, drawing, why, model, created_at, picture, mime, maker, depth, depth_why, depth_at)
       VALUES (${q("fixture-deep-" + sampleId)}, ${q(sampleId)}, 's13', 0, 'done', NULL, NULL, '@cf/black-forest-labs/flux-2-dev', ${Date.now()}, ${q(dkey)}, 'image/jpeg', 'cloudflare', ${q(ddepth)}, NULL, ${Date.now()});`,
    );
    const deepPage = await (await fetch(BASE + "/p/" + sampleId + "/film/shot?at=" + encodeURIComponent("s13:0"))).text();
    const deepFilm = await (await fetch(BASE + "/p/" + sampleId + "/film?play=770")).text();
    const depthFile = await fetch(BASE + "/media/" + ddepth);
    for (const [name, ok] of [
      ["and one has a rack focus, aimed where it was clicked, with its depth read and nothing to say about it", /name="move" value="rack" checked/.test(deepPage) && /<div id="shot-dot" style="position:absolute;left:70\.0%;top:40\.0%/.test(deepPage) && !deepPage.includes('id="depth-not"') && !deepPage.includes('id="depth-reading"')],
      ["whose depth is served to its owner as a picture, and the player is told where it is", depthFile.status === 200 && depthFile.headers.get("content-type") === "image/png" && deepFilm.includes('"depth":"/media/' + ddepth + '"') && deepFilm.includes('"camera":{"move":"rack","x":0.7,"y":0.4}')],
      ["and one is shown as a globe, drawn on its page by the engine", globePage.includes('<canvas class="shot-globe" data-globe="/media/' + gkey + '"') && globePage.includes("G.frame(tex, c.width, c.height, 0.5, 1, im.data);")],
      ["and one of its shots is a generated picture, shown under its label", shotPage.includes('<img class="shot-made" src="/media/' + key + '"') && />Made with AI<\/div>/.test(shotPage)],
      ["whose file is served to its owner as a picture", picture.status === 200 && picture.headers.get("content-type") === "image/jpeg"],
      ["and waits in the walk-through with Generate another", lookGen.includes('<img class="look-made"') && />Generate another<\/button>/.test(lookGen)],
    ]) {
      if (!ok) bad += 1;
      console.log((ok ? "  ✓ " : "  ✗ ") + name);
    }
  }

  /* An app that could ask to connect (src/connect-auth.ts), so the page that asks is a page the checks can open. Nothing is connected by it. */
  d1(`INSERT OR REPLACE INTO oauth_clients (id, name, redirect_uris, secret_hash, fetched_at, created_at) VALUES ('fix-client', 'Fixture app', '["http://localhost:9123/cb"]', NULL, NULL, ${Date.now()});`);

  /* One write for all of it: a call a row is a process a row, each contending with the running server for the database. */
  const once = [];
  /* And what was collected for the fixture's film: one its lines say something of, and one none does (src/material-use.ts). */
  for (const [i, words] of ["The rocket and the moon were a medium before they were a machine.", "Salt water ruins copper."].entries()) once.push(`INSERT OR REPLACE INTO material (id, project_id, user_id, kind, words, who, created_at) SELECT 'fixture-film-' || ${i} || '-' || p.id, p.id, p.user_id, 'quote', '${words}', 'A Person', ${Date.now() - i} FROM v2_projects p JOIN film_plans f ON f.project_id = p.id WHERE f.sample > 0;`);
  /* A project still being collected (src/material.ts): a piece of each kind, one put away, its clip never asked for (the owner's downloader isn't on here). */
  {
    const id = "fix-collection", at = Date.now();
    once.push(`INSERT OR REPLACE INTO v2_projects (id, user_id, title, kind, created_at, updated_at) SELECT '${id}', user_id, 'The dark factory', 'collection', ${at - 86400000 * 3}, ${at - 86400000 * 3} FROM v2_projects WHERE id = '${PROJECT_ID}';`);
    const pieces = [["quote", "The machine doesn’t ask what the building is for.", "A Person, 1962", null, null, "Robots", null], ["clip", "", "A channel", "The part with nobody in it", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "Robots", null], ["figures", "1990: 40\n2000: 62\n2010: 88", "Robots in use", null, null, "Robots", null], ["question", "Who has filmed a plant with the lights off?", null, null, null, null, null], ["note", "What gets reset, the machine or the person.", null, null, null, null, null], ["link", "", null, "To read again", "https://example.org/an-article", null, null], ["away", "A thought that didn’t hold.", null, null, null, null, at]];
    const q = (v) => (v === null ? "NULL" : typeof v === "number" ? String(v) : "'" + String(v).replace(/'/g, "''") + "'");
    pieces.forEach(([kind, words, who, note, url, part, off], i) => once.push(`INSERT OR REPLACE INTO material (id, project_id, user_id, kind, words, who, note, url, part_of, from_s, to_s, created_at, off_at) SELECT 'fixture-${kind}-${id}', '${id}', user_id, ${q(kind === "away" ? "note" : kind)}, ${q(words)}, ${q(who)}, ${q(note)}, ${q(url)}, ${q(part)}, ${kind === "clip" ? "134, 151" : "NULL, NULL"}, ${at - i}, ${q(off)} FROM v2_projects WHERE id = '${PROJECT_ID}';`));
    /* Scout back from the question (src/material-scout.ts), as rows: one find he checked, one link nobody has listened to. No search is made. */
    const run = "fix-ask-run", beat = run + ":q:fixture-question-" + id;
    once.push(`INSERT OR REPLACE INTO scout_runs (id, project_id, trigger, brief, status, created_at, finished_at) VALUES ('${run}', '${id}', 'question', 'Who has filmed a plant with the lights off?', 'done', ${at - 60000}, ${at - 1000});`);
    once.push(`INSERT OR REPLACE INTO scout_beats (id, run_id, project_id, idx, role, name, behaviour, need_min) SELECT '${beat}', '${run}', '${id}', 0, 'subject', 'A plant with the lights off', 'Real footage of this', 2;`);
    for (const [n, title, heard] of [[1, "Inside a dark plant", true], [2, "A plant with the lights off, at night", false]]) once.push(`INSERT OR REPLACE INTO scout_sources (id, run_id, adapter, external_id, url, title, channel, transcript, transcript_url, fetched_at) VALUES ('fix-ask-src${n}', '${run}', 'youtube', 'fixask${n}', 'https://www.youtube.com/watch?v=fixtureask${n}', '${title}', 'A channel', '${heard ? "ok" : "none"}', ${heard ? "'https://example.org/t'" : "NULL"}, 0);`);
    once.push(`INSERT OR REPLACE INTO scout_ledger (id, run_id, beat_id, role, source_id, quote_exact, quote_norm, word_span_json, t_start_s, t_end_s, verify, crowd_signals_n, is_compilation_only, created_at) VALUES ('fix-ask-led', '${run}', '${beat}', 'subject', 'fix-ask-src1', 'There are no lights because there is nobody here.', 'there are no lights because there is nobody here', '[]', 134, 141, 'verified', 0, 0, ${at});`);
    d1(once.join("\n"));
    const page = await (await fetch(BASE + "/p/" + id + "/material")).text();
    if (!page.includes("Graphic ready") || !page.includes("6 pieces of material")) { bad += 1; console.log("  ✗ a project still being collected"); } else console.log("  ✓ a project still being collected, with a piece of each kind");
  }
  /* A pile in each state it can be in (src/pile-store.ts): waiting with a finished script in it, only notes, sorted, written. Claude's answers are the test's own (test/pile.test.ts). */
  {
    const P = JSON.parse(readFileSync(join(__dirname, "pile-fixture.json"), "utf8")), none = { ...P.sorted, sections: [], clips: [] };
    const whole = { name: "Finished script.md", text: "# One\n\nThe grass held.\n[draw: Tall grass]\n\nThen it went.\n[draw: Bare ground]" };
    for (const [id, docs, sorted, written, why] of [["waiting", [...P.docs, whole], null, null, null], ["notes", P.docs, none, null, null], ["sorted", P.docs, P.sorted, null, null], ["written", P.docs, P.sorted, P.written, null], ["failed", P.docs, null, null, "Claude ran out of room before it finished, so nothing was kept. A smaller pile would fit."]])
      d1(`INSERT OR REPLACE INTO piles (id, user_id, title, docs, sorted, written, why, usd, created_at) SELECT ${q("fix-pile-" + id)}, user_id, ${q(id === "waiting" ? "Dust, everything so far" : "The dust")}, ${q(JSON.stringify(docs))}, ${sorted ? q(JSON.stringify(sorted)) : "NULL"}, ${written ? q(JSON.stringify(written)) : "NULL"}, ${why ? q(why) : "NULL"}, ${sorted || why ? 0.21 : 0}, ${Date.now()} FROM v2_projects WHERE id = ${q(PROJECT_ID)};`);
    const page = await (await fetch(BASE + "/pile/fix-pile-sorted")).text();
    if (!page.includes('data-group="left"') || !page.includes("Prairie grass moving")) { bad += 1; console.log("  ✗ a sorted pile"); } else console.log("  ✓ a pile sorted into a script, with what wasn't placed beside it");
  }

  if (bad) {
    console.log("\n    " + bad + " of the worked-on fixture did not reach the page.");
    console.log("    Read the page, not this script.");
    process.exit(1);
  }

  const { projects } = await (await fetch(BASE + "/api/projects")).json();
  const listed = (projects || []).find((p) => p.id === PROJECT_ID);
  console.log(
    (listed && listed.source_id ? "  ✓ " : "  ✗ ") +
      "listed in /api/projects with a source of its own" +
      (listed && listed.source_id ? "" : " — check-editor skips projects without one"),
  );
  if (!listed || !listed.source_id) process.exit(1);

  console.log("\nFIXTURE READY — `npm run check -- --strict` can run the editor now.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
