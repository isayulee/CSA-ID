#!/usr/bin/env bash
# Stops only the instance launch.sh started (its pid tree). Evidence in .verify-runs/<run>/ is kept.
set -uo pipefail
. "$(dirname "$0")/_common.sh"
[ -f "$STATE" ] || { echo "nothing to stop"; exit 0; }
. "$STATE"
PIDS=$(tree_pids "$PID" | tr '\n' ' ')
kill $PIDS 2>/dev/null
for _ in $(seq 1 10); do kill -0 "$PID" 2>/dev/null || break; sleep 1; done
kill -9 $PIDS 2>/dev/null
if command -v taskkill >/dev/null 2>&1; then
  # Git Bash on Windows cannot see the node.exe that Next starts, so it outlives the kill above and keeps serving
  # with the old .dev.vars. Stop it too, but only when its command line is this checkout's Next server.
  WINPID=$(netstat -ano | tr -d '\r' | awk -v a=":$PORT" '$4 == "LISTENING" && substr($2, length($2) - length(a) + 1) == a { print $5; exit }')
  if [ -n "$WINPID" ] && powershell.exe -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=$WINPID').CommandLine" \
      | grep -qiF "$(cygpath -w "$ROOT")\\node_modules\\next"; then
    MSYS_NO_PATHCONV=1 taskkill /F /T /PID "$WINPID" >/dev/null && PIDS="$PIDS win:$WINPID"
  fi
fi
rm -f "$STATE"
echo "stopped pid tree: $PIDS"
echo "evidence kept: $RUN_DIR"
