# Triage Labels

The skills speak in terms of five canonical triage roles. Each role is a GitHub label on `ymsrubio/CSA-ID` (see `issue-tracker.md`).

| Label in mattpocock/skills | GitHub label      | Meaning                                  |
| -------------------------- | ----------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`    | The owner needs to evaluate this ticket  |
| `needs-info`               | `needs-info`      | Waiting on more information              |
| `ready-for-agent`          | `ready-for-agent` | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human` | Requires human implementation            |
| `wontfix`                  | `wontfix`         | Will not be actioned                     |

One extra label: `in-progress` (claimed). Done means the issue is closed.

When a skill says to apply a role, add that label with `gh issue edit <n> --add-label <label>`.

After adding `ready-for-agent`, run `scripts/board-ready.sh`. It moves every open `ready-for-agent` issue to the **Ready** column of the CSA-ID Kanban Project, and is safe to rerun. It skips an issue that still has an open blocker (GitHub's native "blocked by" dependency) and leaves its card where it is, so rerun the script whenever a blocker closes. The Project's built-in workflows can't do this, because they set a Status only when an item is first added, and every issue is added in Backlog.

When a pull request into `main` opens, reopens or leaves draft, the **Board in review** workflow runs `scripts/board-in-review.sh <pull request number>`. It moves every issue the pull request closes (`Closes #<n>`) to the **In review** column, adding the issue to the Project first if it isn't there. A draft pull request moves nothing. The workflow reads a classic token with the `project` and `read:org` scopes from the `BOARD_PROJECT_TOKEN` repository secret, because the built-in `GITHUB_TOKEN` can't write a user-owned Project. You can run the script by hand with your own `gh` login; it is safe to rerun.
