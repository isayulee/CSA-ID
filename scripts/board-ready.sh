#!/usr/bin/env bash
# Puts every open `ready-for-agent` issue with no open blocker in the Ready column of the CSA-ID Kanban Project,
# but only when its card is missing or in Backlog. A claimed card (In progress, In review) keeps the label, so it is left alone.
# Safe to rerun. Needs `gh` with the `project` and `read:org` scopes (`gh auth refresh -s project,read:org`).
set -euo pipefail
source "$(dirname "$0")/lib/board.sh"

board_load
for n in $(gh issue list --repo "$REPO" --label ready-for-agent --state open --limit 200 --json number --jq '.[].number'); do
  if [[ -n $(gh api "repos/$REPO/issues/$n/dependencies/blocked_by" --paginate --jq '.[] | select(.state == "open") | .number') ]]; then
    echo "#$n blocked, left as is"
    continue
  fi
  column=$(jq -r --argjson n "$n" '.items[] | select(.content.number == $n and .content.type == "Issue") | .status // ""' <<<"$items")
  if [[ -n $column && $column != Backlog ]]; then
    echo "#$n stays in $column"
    continue
  fi
  board_move "$n" Ready
done
