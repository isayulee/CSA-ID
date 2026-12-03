# Tasks

Projects and kanban Boards (#148, #153). Student Assistants create, edit, assign and delete Tasks (#149, #154) and manage Boards and Columns (#150, #155). Administrators create Projects and pick members (#151, #156). My Tasks (#152, #157) and the SA toggle (#158).

## Setup

```bash
V=.claude/skills/verify/bin
JAR=$($V/session.sh); JAR2=$($V/session.sh --second); . .verify-runs/instance.env
$V/role.sh sa --local --second           # B, the Project member
$V/role.sh admin --local                 # A creates a Project with B as the only member
curl -s -b "$JAR" -H "Origin: $BASE" -H 'content-type: application/json' -X POST "$BASE/api/admin/projects/create" \
  --data-binary "{\"name\":\"Verify Project\",\"memberIds\":[\"<B's user id>\"]}"   # returns projectId
$V/role.sh sa --local                    # A becomes an SA who is not a member
BOARD=$($V/d1.sh "SELECT id FROM boards WHERE project_id = '<projectId>'" | sed -n 's/.*"id": *"\([^"]*\)".*/\1/p')
```

## Journeys

- **Project list.** `GET /api/portal/tasks/projects` as B lists the Project; the default Projects appear for every Peer Adviser.
- **Board.** Browser: `/portal/tasks/$BOARD` as B shows the Board with its Columns. API: `GET /api/portal/tasks/boards/$BOARD`.
- **Create a Task (SA).** `POST /api/portal/tasks/create {"boardId","columnId","title"}` returns 201. A plain Peer Adviser (no SA) gets 403 `Only a Student Assistant or an Administrator can change Tasks`.
- **Move, edit, delete, Columns, Boards, My Tasks, SA toggle.** Drive them on the Board and on `/admin/peer-advisers`; check the `tasks` / `board_columns` rows after each.

## Owner scoping

A is an SA but not a member of B's Project:

- `GET /api/portal/tasks/projects` does not list it; `/projects/<id>` and `/boards/$BOARD` return 404; `/portal/tasks/$BOARD` is 404 and has no Task text.
- `POST /api/portal/tasks/create` on that Board and `POST /api/portal/tasks/delete` of B's Task return 404. The `tasks` rows are unchanged.

## Sample data, not proof

`/portal/tasks-preview` is a development-only prototype with sample Tasks.
