# Intake Sheet import

The Google Sheet's Apps Script posts new form rows to `POST /api/intake/advising-requests` with the bearer `INTAKE_SECRET`. Each row becomes a pending Advising Request.

## Setup

```bash
V=.claude/skills/verify/bin; . .verify-runs/instance.env
$V/seed.sh --local    # so rows match a Course
$V/intake.sh --local  # sample rows: ../fixtures/intake-rows.json
```

`intake.sh` puts a local-only `INTAKE_SECRET` in `.dev.vars` if none is set (restarting the instance once), then posts the fixture.

## Journeys

- **Import.** First run: 200 `{"received":3,"imported":2,"duplicates":0,"rejected":[{"row":2,...}]}`. Two `advising_requests` rows (`pending`, `intramuros` and `makati`) and their `advisee_contacts`.
- **Duplicate.** Second run: `imported: 0, duplicates: 2`. Nothing new in D1.
- **Bad row.** The third fixture row (no timestamp, no email) is rejected with its reason; the others still import.
- **Wrong secret.** `curl -X POST -H "authorization: Bearer wrong" ... -d '[]'` returns 401.
- **Your own rows.** `intake.sh --local path/to/rows.json` posts another file in the same shape.

## Owner scoping

Imported requests have no owner until claimed; see `scheduler.md` for who can read an Advisee's details.
