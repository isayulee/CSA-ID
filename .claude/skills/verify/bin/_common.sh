# Sourced by the other helpers. Resolves the repo root and the run state paths.
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
BIN="$ROOT/.claude/skills/verify/bin"
RUNS="$ROOT/.verify-runs"
STATE="$RUNS/instance.env"
DEV_VARS="$ROOT/.dev.vars"
# The two local Users every Portal recipe uses. The demo User comes from /login/demo; session.sh --second makes the other.
DEMO_SUB="local-demo"
SECOND_SUB="local-second"
cd "$ROOT"
load_state() {
  [ -f "$STATE" ] || { echo "no instance: run .claude/skills/verify/bin/launch.sh first" >&2; exit 1; }
  # shellcheck disable=SC1090
  . "$STATE"
}
tree_pids() { # $1 = root pid; prints it and every descendant
  local p; echo "$1"; for p in $(pgrep -P "$1" 2>/dev/null); do tree_pids "$p"; done
}
require_local() { # call with "$@": a helper that writes refuses to run unless --local is among its arguments
  local arg; for arg in "$@"; do [ "$arg" = "--local" ] && return 0; done
  echo "refusing: $(basename "$0") writes to local D1 only; pass --local" >&2; exit 2
}
d1_local() { # $1 = SQL. Always local D1: no helper in this skill ever passes --remote.
  # One line: on Windows the npx shim drops everything after a newline in an argument.
  npx wrangler d1 execute csa-id --local --json --command "$(printf '%s' "$1" | tr '\n' ' ')" 2>/dev/null
}
user_id_for() { # $1 = google_sub; prints the local User's id, or nothing
  d1_local "SELECT id FROM users WHERE google_sub = '$1'" | sed -n 's/.*"id": *"\([^"]*\)".*/\1/p' | head -1
}
dev_var() { # $1 = name; prints its value from the local .dev.vars
  [ -f "$DEV_VARS" ] && sed -n "s/^$1=//p" "$DEV_VARS" | tail -1 | tr -d '\r"' || true
}
set_dev_var() { # $1 = name, $2 = value; an empty value removes the line, and an emptied .dev.vars is deleted
  local tmp; tmp="$(mktemp)"
  [ -f "$DEV_VARS" ] && { grep -v "^$1=" "$DEV_VARS" > "$tmp" || true; }
  [ -n "$2" ] && echo "$1=$2" >> "$tmp"
  if [ -s "$tmp" ]; then mv "$tmp" "$DEV_VARS"; else rm -f "$tmp" "$DEV_VARS"; fi
}
restart_instance() { # the dev server reads .dev.vars only at start
  [ -f "$STATE" ] || return 0
  local port run; port="$(. "$STATE"; echo "$PORT")"; run="$(. "$STATE"; echo "$RUN_DIR")"
  "$BIN/stop.sh" >/dev/null
  VERIFY_RUN_DIR="$run" "$BIN/launch.sh" "$port" | tail -1
}
