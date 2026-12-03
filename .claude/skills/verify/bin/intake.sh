#!/usr/bin/env bash
# Usage: intake.sh --local [rows.json]
# Posts intake Sheet rows to the local POST /api/intake/advising-requests the way the Apps Script does,
# with the INTAKE_SECRET bearer from the local .dev.vars. Default rows: ../fixtures/intake-rows.json (fake people).
# The first run writes a random local INTAKE_SECRET and restarts the instance so the server reads it.
# Prints the HTTP status, then the response body ({received, imported, duplicates, rejected, failed}).
set -euo pipefail
. "$(dirname "$0")/_common.sh"
[ "${1:-}" = "--local" ] || { echo "refusing: intake.sh posts to the local instance only; pass --local" >&2; exit 2; }
ROWS="${2:-$ROOT/.claude/skills/verify/fixtures/intake-rows.json}"
load_state
case "$BASE" in http://localhost:*) ;; *) echo "refusing: BASE is not localhost: $BASE" >&2; exit 2 ;; esac
SECRET=$(dev_var INTAKE_SECRET)
if [ -z "$SECRET" ]; then
  SECRET=$(node -e 'console.log(require("crypto").randomBytes(24).toString("hex"))')
  set_dev_var INTAKE_SECRET "$SECRET"
  restart_instance >&2
  load_state
fi
curl -sS -w '\n%{http_code}\n' -X POST "$BASE/api/intake/advising-requests" \
  -H "authorization: Bearer $SECRET" -H 'content-type: application/json' --data-binary "@$ROWS" \
  | { body=$(cat); echo "${body##*$'\n'}"; echo "${body%$'\n'*}"; }
