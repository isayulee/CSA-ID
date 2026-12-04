#!/usr/bin/env bash
# Usage: scripts/board-in-review.sh <pull request number>
# Puts every issue the pull request closes in the In review column of the CSA-ID Kanban Project.
# Safe to rerun. Needs `gh` with the `project` and `read:org` scopes (`gh auth refresh -s project,read:org`).
set -euo pipefail
source "$(dirname "$0")/lib/board.sh"

pr=${1:?usage: $0 <pull request number>}
closes=$(gh pr view "$pr" --repo "$REPO" --json closingIssuesReferences \
  --jq ".closingIssuesReferences[] | select(.repository.owner.login + \"/\" + .repository.name == \"$REPO\") | .number")
if [[ -z $closes ]]; then
  echo "#$pr closes no issue, nothing to move"
  exit 0
fi

board_load
for n in $closes; do
  board_move "$n" "In review"
done
