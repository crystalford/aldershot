#!/usr/bin/env bash
# CAN THE DATABASE BE PUT BACK? Asked at every deploy, before the new code goes out.
#
# D1 keeps its own backup (Time Travel): any minute of the last 30 days on the paid plan. This asks it for a
# restore point a minute old and one 29 days old. It only asks: `info` reads, and nothing here restores.
#
# The log is public, so what the command answers is never printed, only whether it answered. It never stops a
# deploy: a site that can't be fixed because its backups are being checked is worse off. It warns instead.
#
# How to restore: docs/handoff/10-OPERATIONS-AND-PRICING.md, "Putting the database back".
set -uo pipefail
WRANGLER="${WRANGLER:-npx wrangler}"
DB="${1:-aldershot}"

point() {
  local at out
  at=$(( $(date +%s) - $1 ))
  out="$($WRANGLER d1 time-travel info "$DB" --timestamp="$at" --json 2>/dev/null)" || return 1
  printf '%s' "$out" | node -e '
    let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
      try { process.exit(typeof JSON.parse(s).bookmark === "string" && JSON.parse(s).bookmark ? 0 : 1); } catch { process.exit(1); }
    });'
}

if point 60; then echo "  a minute ago: can be restored"; else echo "::warning::The database gave no restore point for a minute ago. Check D1 Time Travel before relying on it."; fi
if point $((29 * 86400)); then echo "  29 days ago: can be restored"; else echo "::warning::The database gave no restore point for 29 days ago. It may be younger than that, or the account may not be on the paid plan (which keeps 7 days)."; fi
exit 0
