# Shared helpers for the CSA-ID Kanban Project (project 1, owner isayulee). Source it, then call board_load once.
# Needs `gh` with the `project` and `read:org` scopes: `gh project --owner` looks the owner up as an organization first and fails with "unknown owner type" without `read:org`.

OWNER=isayulee
REPO=isayulee/CSA-ID
PROJECT=1

board_load() {
  project_id=$(gh project view "$PROJECT" --owner "$OWNER" --format json --jq .id)
  status_field=$(gh project field-list "$PROJECT" --owner "$OWNER" --format json --jq '.fields[] | select(.name == "Status")')
  items=$(gh project item-list "$PROJECT" --owner "$OWNER" --format json --limit 1000)
}

# board_move <issue number> <Status option name>: adds the issue to the Project if it isn't there, then sets its Status. Safe to rerun.
board_move() {
  local n=$1 column=$2 item item_id option_id
  option_id=$(jq -r --arg c "$column" '.options[] | select(.name == $c) | .id' <<<"$status_field")
  [[ -n $option_id ]] || { echo "no Status option named $column" >&2; return 1; }
  item=$(jq -c --argjson n "$n" '.items[] | select(.content.number == $n and .content.type == "Issue")' <<<"$items")
  if [[ -z $item ]]; then
    item_id=$(gh project item-add "$PROJECT" --owner "$OWNER" --url "https://github.com/$REPO/issues/$n" --format json --jq .id)
  elif [[ $(jq -r .status <<<"$item") == "$column" ]]; then
    echo "#$n already $column"
    return 0
  else
    item_id=$(jq -r .id <<<"$item")
  fi
  gh project item-edit --id "$item_id" --project-id "$project_id" --field-id "$(jq -r .id <<<"$status_field")" --single-select-option-id "$option_id" >/dev/null
  echo "#$n moved to $column"
}
