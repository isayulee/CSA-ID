# Scheduler

Peer Advisers list Advising Requests, claim one, write notes, update it, and give it back (#190, #191). Unclaimed requests show Matching suggestions (#192). An Administrator assigns a request to a Peer Adviser (#193).

## Setup

```bash
V=.claude/skills/verify/bin
JAR=$($V/session.sh); JAR2=$($V/session.sh --second); . .verify-runs/instance.env
$V/role.sh peer-adviser --local; $V/role.sh peer-adviser --local --second
$V/seed.sh --local      # Courses first, or requests import with no Course
$V/intake.sh --local    # two pending requests: Verify Advisee One (Intramuros), Two (Makati)
R1=$($V/d1.sh "SELECT ar.id FROM advising_requests ar JOIN advisee_contacts ac ON ac.request_id = ar.id WHERE ac.email = 'verify.advisee1@example.test'" | sed -n 's/.*"id": *"\([^"]*\)".*/\1/p')
```

Mutations need `-H "Origin: $BASE" -H 'content-type: application/json'`.

## Journeys

- **List.** Browser: `/portal/scheduler` (Sheet View) lists both requests with Course, Campus, Status and Claimed by. API: `GET /api/portal/advising-requests?status=pending` returns `R1`.
- **Claim.** In the Manage view (`/portal/scheduler?manage=1&request=$R1`) click **Claim**. API: `POST /api/portal/advising-requests/claim {"requestId":"$R1"}` returns 200. The Advisee's name, email and notes are now shown to A.
- **Lost claim race.** B claims `R1` after A: 409 `Another Peer Adviser already claimed this request`. In the browser the page shows that message and a **Reload** button.
- **Note and update.** A: `POST .../notes {"requestId","body"}` returns 200 with `noteId`; `POST .../update` changes status.
- **Give back.** A: `POST .../give-back {"requestId"}` returns 200; `claimed_by_user_id` is null again.
- **Matching.** Open an unclaimed request in the Manage view: the suggestions list ranks Peer Advisers, or says why there are none. A Peer Adviser needs Courses and free hours (`settings`) for a suggestion to appear.
- **Assign (Administrator).** As a Peer Adviser, `POST /api/admin/advising-requests/assign {"requestId","userId"}` returns 403 and `claimed_by_user_id` stays null. After `role.sh admin --local` it returns 200 and `claimed_by_user_id` is the chosen User.

## Owner scoping

With `R1` claimed by A, User B (another Peer Adviser):

- `GET /api/portal/advising-requests/$R1` is 200 but has no Advisee name or email.
- The Manage page HTML and its RSC payload (`curl -sL -H "RSC: 1"`, the `-L` is needed: Next answers with a 307 to `?_rsc`) contain no `Verify Advisee One`. Run the same fetch for A as the positive control: it must contain the name, or the check is hollow.
- Notes, update and give-back each return 403; the D1 row (`claimed_by_user_id`, `status`, note count) is unchanged.

## Gotchas

- Without `seed.sh`, imported requests have `course_code = null` and Matching has nothing to match.
- `intake.sh` is idempotent: a re-run reports the rows as duplicates.
