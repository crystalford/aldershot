/**
 * THE ARCHIVE DATABASE, AND WHO IS ALLOWED TO NAME IT.
 *
 * metadataFor reads the owner's vlog archive by subscripting the Worker's
 * environment — `env[dbName]` — to get two columns: how long each video is
 * and when it was shot. The second is the one an import cannot recover later,
 * because a re-encoded file has lost it.
 *
 * The name used to come off the request body. A browser could therefore ask
 * the server to read any D1-shaped member of its own environment. It leaked
 * nothing — the guard wants a `.prepare`, and `SELECT … FROM vlogs` against
 * the app's own database throws and is caught — but a client-controlled
 * subscript into the environment is harmless only until somebody adds a
 * table with that name.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ARCHIVE_BINDING, archiveBound } from "../src/neolog.ts";

const src = (f: string) =>
  readFileSync(join(import.meta.dirname, "..", "src", f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split("\n")
    .filter((l) => !/^\s*\/\//.test(l))
    .join("\n");

test("ACCEPTANCE: the route never takes the binding name from the request", () => {
  /* The exact line that was wrong: `foreignDb: b.foreignDb || null`. */
  const index = src("index.ts");
  assert.ok(
    !/foreignDb:\s*b\.foreignDb/.test(index),
    "the binding name is being read off the request body again",
  );
  assert.match(
    index,
    /foreignDb: archiveBound\(c\.env\) \? ARCHIVE_BINDING : null/,
    "the server must choose it",
  );
});

test("ACCEPTANCE: only the declared binding is ever subscripted", () => {
  /* Defence in depth, for rows written before the rule existed. */
  assert.match(src("connections.ts"), /if \(dbName !== ARCHIVE_BINDING\) return out;/);
});

test("archiveBound is true only for a real D1-shaped binding", () => {
  assert.equal(archiveBound({ [ARCHIVE_BINDING]: { prepare: () => {} } }), true);
  assert.equal(archiveBound({}), false, "an absent binding read as present");
  assert.equal(archiveBound(null), false);
  assert.equal(archiveBound({ [ARCHIVE_BINDING]: {} }), false, "an object with no prepare passed");
  assert.equal(archiveBound({ [ARCHIVE_BINDING]: "neolog" }), false, "a string passed");
});

test("ACCEPTANCE: a deployment without the archive still imports", () => {
  /*
   * The deploy drops the binding when the account has no `neolog` database,
   * so this is the state of every deployment but one. Footage arrives with
   * no lengths and no dates, which connections.ts calls "worse and still
   * works" — and must not be an error.
   */
  assert.equal(archiveBound({ DB: { prepare: () => {} } }), false);
  /*
   * The first version of this asserted a ternary whose branches were the
   * same regex — it could not fail. What it was trying to say is that
   * metadataFor RETURNS EMPTY rather than throwing when there is no binding,
   * so these are the two early returns that make that true.
   */
  const conns = src("connections.ts");
  assert.match(conns, /if \(dbName !== ARCHIVE_BINDING\) return out;/);
  assert.match(conns, /if \(!archive \|\| typeof archive\.prepare !== "function"\) return out;/);
  /* And the query itself is wrapped, because another schema is not a crash. */
  assert.match(conns, /} catch \{[\s\S]{0,200}\n  \}\n  return out;/);
});

test("the binding is declared in wrangler.jsonc and resolved by the deploy", () => {
  /*
   * A binding with an unresolved id fails the whole deploy, so the config
   * carries a placeholder and the deploy either wires the real id or removes
   * the entry. Both halves have to be there or the deploy breaks for everyone
   * who has no archive.
   */
  const root = join(import.meta.dirname, "..");
  const cfg = readFileSync(join(root, "wrangler.jsonc"), "utf8");
  assert.match(cfg, /"binding": "NEOLOG", "database_name": "neolog", "database_id": "NEOLOG_TODO"/);

  const deploy = readFileSync(join(root, ".github", "workflows", "deploy.yml"), "utf8");
  assert.match(deploy, /never create/i, "the deploy must not create somebody else's database");
  assert.ok(!/wrangler d1 create neolog/.test(deploy), "the deploy creates the archive");
  assert.match(deploy, /binding dropped, import still works/, "the absent case must remove the entry");
});

test("the binding name in the config is the one the code looks for", () => {
  /* Two files, one string. They drift silently and the symptom is "the dates
     stopped coming across", which nobody traces to a rename. */
  const cfg = readFileSync(join(import.meta.dirname, "..", "wrangler.jsonc"), "utf8");
  assert.ok(
    new RegExp(`"binding": "${ARCHIVE_BINDING}"`).test(cfg),
    `wrangler.jsonc has no binding called ${ARCHIVE_BINDING}`,
  );
});
