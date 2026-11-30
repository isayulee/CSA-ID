#!/usr/bin/env bash
# Seeds three test identities in LOCAL D1 with fixed Session tokens, so curl can act as each.
#   verify-admin (on ADMIN_GOOGLE_SUBS via .dev.vars), verify-pa (Peer Adviser), verify-user (plain User).
# Prints nothing; cookie for identity X is: csa_session=tok-X
set -euo pipefail
cd /c/Users/Pocoyo/Desktop/coding/CSA-ID
hash() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }
exp=$(( $(date +%s) + 86400 ))
sql=""
for who in admin pa user; do
  sql+="INSERT OR IGNORE INTO users (id, google_sub, email, name) VALUES ('verify-$who', 'verify-$who', 'verify-$who@example.test', 'Verify ${who^}');"
  sql+="INSERT OR IGNORE INTO profiles (id, user_id, display_name) VALUES ('p-verify-$who', 'verify-$who', 'Verify ${who^}');"
  sql+="INSERT OR REPLACE INTO sessions (token_hash, user_id, expires_at, created_at) VALUES ('$(hash tok-$who)', 'verify-$who', $exp, $(date +%s));"
done
sql+="INSERT OR IGNORE INTO peer_advisers (user_id, campus_id) VALUES ('verify-pa', 'intramuros');"
npx wrangler d1 execute csa-id --local --command "$sql" >/dev/null 2>&1
