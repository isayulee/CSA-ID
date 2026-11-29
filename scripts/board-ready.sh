#!/usr/bin/env bash
# Puts every open `ready-for-agent` issue with no open blocker in the Ready column of the CSA-ID Kanban Project.
# Safe to rerun. Needs `gh` with the `project` scope (`gh auth refresh -s project`).
set -euo pipefail

OWNER=isayulee
REPO=isayulee/CSA-ID
PROJECT=1

project_id=$(gh project view "$PROJECT" --owner "$OWNER" --format json --jq .id)
status=$(gh project field-list "$PROJECT" --owner "$OWNER" --format json --jq '.fields[] | select(.name == "Status")')
field_id=$(jq -r .id <<<"$status")
ready_id=$(jq -r '.options[] | select(.name == "Ready") | .id' <<<"$status")
items=$(gh project item-list "$PROJECT" --owner "$OWNER" --format json --limit 1000)

for n in $(gh issue list --repo "$REPO" --label ready-for-agent --state open --limit 200 --json number --jq '.[].number'); do
  if [[ -n $(gh api "repos/$REPO/issues/$n/dependencies/blocked_by" --paginate --jq '.[] | select(.state == "open") | .number') ]]; then
    echo "#$n blocked, left as is"
    continue
  fi
  item=$(jq -c --argjson n "$n" '.items[] | select(.content.number == $n and .content.type == "Issue")' <<<"$items")
  if [[ -z $item ]]; then
    item_id=$(gh project item-add "$PROJECT" --owner "$OWNER" --url "https://github.com/$REPO/issues/$n" --format json --jq .id)
  elif [[ $(jq -r .status <<<"$item") == Ready ]]; then
    echo "#$n already Ready"
    continue
  else
    item_id=$(jq -r .id <<<"$item")
  fi
  gh project item-edit --id "$item_id" --project-id "$project_id" --field-id "$field_id" --single-select-option-id "$ready_id" >/dev/null
  echo "#$n moved to Ready"
done
