# Administrator screens

Peer Adviser approval (#185), Courses and Campus (#186), resolve or dismiss an Abuse Report (#197), and lift a suspension (#198).

## Setup

```bash
V=.claude/skills/verify/bin
JAR=$($V/session.sh); JAR2=$($V/session.sh --second); . .verify-runs/instance.env
$V/role.sh admin --local; $V/role.sh user --local --second; $V/seed.sh --local
B_ID=$($V/d1.sh "SELECT id FROM users WHERE google_sub = 'local-second'" | sed -n 's/.*"id": *"\([^"]*\)".*/\1/p')
```

## Journeys

- **Approve and revoke.** Browser: `/admin/peer-advisers`. API: `POST /api/admin/peer-advisers/approve {"userId":"$B_ID","campusId":"makati"}` adds B's `peer_advisers` row; `.../revoke {"userId","reason"}` removes it. Both 200.
- **Courses and Campus.** On `/admin/peer-advisers`: edit, merge and delete a Course, add a Campus. API: `/api/admin/courses/update|merge|delete`, `/api/admin/campuses`. Check `courses` and `campuses`.
- **Abuse Report.** No local report exists until one is filed (`report-profile.md`, needs the Turnstile test keys). For a quick row: `bin/d1.sh "INSERT INTO abuse_reports (id, profile_id, reason, details) VALUES ('verify-report-1', '<B profile id>', 'impersonation', 'verify sample report')"`. Then on `/admin` choose dismiss or resolve with a reason, or `POST /api/admin/reports/close {"reportId","outcome":"dismissed","reason"}`. `abuse_reports.status` changes.
- **Suspend and lift.** `POST /api/admin/suspend {"profileId","reason"}` sets `profiles.status = 'suspended'`; `/api/admin/unsuspend` with a reason restores it. Each writes an `admin_audit_log` row.

## Owner scoping

User B (a Peer Adviser, not an Administrator) gets 401 or 403 on every `/api/admin/*` write and read, and `/admin` is 404. The rows above are unchanged.

## Sample data, not proof

`/admin/<screen>` other than `peer-advisers` is a development-only sample.
