#!/usr/bin/env bash
# Puts every open `ready-for-agent` issue with no open blocker in the Ready column of the CSA-ID Kanban Project.
# Safe to rerun. Needs `gh` with the `project` scope (`gh auth refresh -s project`).
set -euo pipefail
source "$(dirname "$0")/lib/board.sh"

board_load
for n in $(gh issue list --repo "$REPO" --label ready-for-agent --state open --limit 200 --json number --jq '.[].number'); do
  if [[ -n $(gh api "repos/$REPO/issues/$n/dependencies/blocked_by" --paginate --jq '.[] | select(.state == "open") | .number') ]]; then
    echo "#$n blocked, left as is"
    continue
  fi
  board_move "$n" Ready
done
