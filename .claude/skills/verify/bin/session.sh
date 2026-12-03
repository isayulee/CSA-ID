#!/usr/bin/env bash
# Usage: session.sh            Sign in as the local demo User (Alex Santos) exactly as the
#                              "Use local development account" link does (GET /login/demo).
#        session.sh --second   Sign in as a second local User (Bea Reyes, google_sub local-second),
#                              made directly in local D1, for owner-scoping checks.
# Prints the cookie jar path for curl -b. The jar's last column is the csa_session token, for a browser cookie.
set -euo pipefail
. "$(dirname "$0")/_common.sh"
load_state

if [ "${1:-}" != "--second" ]; then
  [ -z "${1:-}" ] || { echo "usage: session.sh [--second]" >&2; exit 2; }
  JAR="$RUN_DIR/cookies.txt"
  code=$(curl -sS -o /dev/null -w '%{http_code} %{redirect_url}' -c "$JAR" "$BASE/login/demo")
  # A User with no Slug lands on the setup wizard (/dashboard/setup); ?screen=profile lands in the Portal.
  case "$code" in
    "307 $BASE/dashboard" | "307 $BASE/dashboard/"* | "307 $BASE/portal" | "307 $BASE/portal/"*) echo "$JAR" ;;
    *) echo "demo login failed: $code" >&2; exit 1 ;;
  esac
  exit 0
fi

# The app has no sign-in for a second local User, so make the rows the Google callback would make.
JAR="$RUN_DIR/cookies-second.txt"
now=$(date +%s)
d1_local "INSERT INTO users (id, google_sub, email, name, age_confirmed_at, created_at)
  VALUES (lower(hex(randomblob(16))), '$SECOND_SUB', 'local-second@csa.example', 'Bea Reyes', $now, $now)
  ON CONFLICT(google_sub) DO NOTHING" >/dev/null
USER_ID=$(user_id_for "$SECOND_SUB")
[ -n "$USER_ID" ] || { echo "could not create the second User in local D1" >&2; exit 1; }
d1_local "INSERT INTO profiles (id, user_id, display_name, role_title, bio)
  VALUES (lower(hex(randomblob(16))), '$USER_ID', 'Bea Reyes', 'Peer Adviser', '') ON CONFLICT(user_id) DO NOTHING" >/dev/null
# Same token shape as lib/auth/session.ts: 32 random bytes, base64url; D1 keeps only its SHA-256 hex.
read -r TOKEN HASH < <(node -e 'const c=require("crypto");const t=c.randomBytes(32).toString("base64url");console.log(t,c.createHash("sha256").update(t).digest("hex"))')
d1_local "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES ('$HASH', '$USER_ID', $((now + 86400)), $now)" >/dev/null
printf '# Netscape HTTP Cookie File\n#HttpOnly_localhost\tFALSE\t/\tFALSE\t%s\tcsa_session\t%s\n' "$((now + 86400))" "$TOKEN" > "$JAR"
code=$(curl -sS -o /dev/null -w '%{http_code}' -b "$JAR" "$BASE/dashboard")
[ "$code" = 200 ] || { echo "second User session not accepted: GET /dashboard returned $code" >&2; exit 1; }
echo "$JAR"
