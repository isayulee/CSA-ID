# Teaching Kits

Search and read approved Teaching Kits (#187), write a Kit Draft with PDFs and links (#188), and Administrator review (#189).

## Setup

```bash
V=.claude/skills/verify/bin
JAR=$($V/session.sh); JAR2=$($V/session.sh --second); . .verify-runs/instance.env
$V/role.sh peer-adviser --local; $V/role.sh peer-adviser --local --second; $V/seed.sh --local
```

## Journeys

- **Search and read.** Browser: `/portal/kits` lists approved Kits and **my** Kit Drafts; `/portal/kits/<id>` shows one. API: `GET /api/portal/kits?q=...`, `GET /api/portal/kits/<id>`.
- **Kit Draft.** Browser: `/portal/kits/new`, fill Course, year, term, title and body, add a link or a PDF, save. API: `POST /api/portal/kit-drafts {"courseCode":"CS101","academicYear":2026,"term":1,"title":"...","body":"...","items":[]}` returns `kitId` and `versionId`. The `kit_versions` row is `pending` with A as author.
- **Review (Administrator).** Not built yet on `main` (#189, PR #261). When it lands: `role.sh admin --local`, open `/admin/kit-drafts`, approve one draft and reject another with a note; the Kit's current version and the `kit_versions.status` change.

## Owner scoping

With A's Kit Draft pending, User B:

- `GET /api/portal/kits` does not list it; `GET /api/portal/kits/<kitId>` is 404; `/portal/kits/<kitId>` has no draft text.
- `POST /api/portal/kit-drafts` with A's `pendingVersionId` is refused (409); the row keeps A's title.

## Sample data, not proof

Until #189 merges, `/admin/kit-drafts` is the development-only sample review screen, shown to anyone.
