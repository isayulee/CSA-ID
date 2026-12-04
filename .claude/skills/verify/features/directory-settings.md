# Directory and Settings

The Directory lists approved Peer Advisers and Officers (#183). Settings saves my Campus, Courses and free hours (#184).

## Setup

```bash
V=.claude/skills/verify/bin
JAR=$($V/session.sh); JAR2=$($V/session.sh --second); . .verify-runs/instance.env
$V/role.sh peer-adviser --local; $V/role.sh peer-adviser --local --second; $V/seed.sh --local
```

## Journeys

- **Settings.** Browser: `/portal/me`, pick a Campus, Course `CS101`, and an hour, save each section; read the status message. API: `POST /api/portal/me/courses {"courseCodes":["CS101"]}`, `POST /api/portal/me/availability {"slots":[{"weekday":1,"hour":9}]}`, `POST /api/portal/me/campus {"campusId":"makati"}`, all 200. Check `peer_adviser_courses` and `peer_adviser_availability`.
- **Directory.** Browser: `/portal/directory` lists Alex Santos and Bea Reyes. API: `GET /api/portal/directory`.

## Owner scoping

- B saves `{"courseCodes":["MATH146"]}`. A's `peer_adviser_courses` row (`CS101`) is unchanged; only B's row changes.
- B's `GET /api/portal/me` shows B's Courses, not A's.
- The Directory showing A to B is intended: it is the shared roster.
