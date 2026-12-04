# Portal access

Only a Peer Adviser or an Administrator gets into the Portal. Everyone else sees the plain 404 page, so the Portal does not reveal that it exists.

## Setup

```bash
JAR=$(.claude/skills/verify/bin/session.sh); JAR2=$(.claude/skills/verify/bin/session.sh --second)
. .verify-runs/instance.env
```

Switch User A through each role with `bin/role.sh <role> --local` (see `../SKILL.md` Portal roles). Leave User B a plain User.

## Journeys

| Role of A | `/portal`, `/portal/kits`, `/portal/directory`, `/portal/me` | `/admin` | `/api/portal/me` | `/api/admin/kit-drafts` |
|---|---|---|---|---|
| `user` | 404 | 404 | 403 | 403 |
| `peer-adviser` | 200 | 404 | 200 | 403 |
| `admin` | 200 | 200 | 200 | 200 |

- **Browser.** As a Peer Adviser, open `$BASE/portal`. `nav[aria-label="Adviser Desk"]` is visible. As a plain User the same URL shows the 404 page with no Portal text.
- **curl.** `curl -s -o /dev/null -w '%{http_code}' -b "$JAR" "$BASE<path>"` for each cell above.

## Owner scoping

While A is an Administrator, User B (plain) still gets 404 on `/portal` and `/admin` and 403 on `/api/portal/me` and `/api/admin/kit-drafts`. Being on the allowlist is per User, not per instance.

## Sample data, not proof

`/admin/<screen>` for any screen other than `peer-advisers` (today `/admin/kit-drafts`) and `/portal/preview`, `/portal/*-preview` render sample data in `next dev` to anyone, a plain User included. A 200 there proves nothing. They 404 in production.

## Gotchas

- Switching to or from `admin` restarts the instance (about 40 s). Cookie jars survive.
- An unauthenticated request to `/api/portal/*` is 401, a signed-in User without a role is 403.
