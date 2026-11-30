#!/usr/bin/env bash
# Seeds LOCAL D1 for the #186 Course screen check.
#   verify-admin (on ADMIN_GOOGLE_SUBS via .dev.vars), verify-pa (Peer Adviser), verify-user (plain User),
#   each with Session token tok-<who> (cookie csa_session=tok-<who>).
#   Courses: VRF101 (kept), VRF101-0 (duplicate, taught by verify-pa, has a Teaching Kit and an Advising Request),
#   VRF999 (unused, to delete), VRF200 (to edit).
set -euo pipefail
cd /c/Users/Pocoyo/Desktop/coding/CSA-ID
hash() { printf '%s' "$1" | sha256sum | cut -d' ' -f1; }
now=$(date +%s); exp=$(( now + 86400 ))
sql="INSERT OR IGNORE INTO campuses (id, name) VALUES ('intramuros', 'Intramuros');"
for who in admin pa user; do
  sql+="INSERT OR IGNORE INTO users (id, google_sub, email, name) VALUES ('verify-$who', 'verify-$who', 'verify-$who@example.test', 'Verify ${who^}');"
  sql+="INSERT OR IGNORE INTO profiles (id, user_id, display_name) VALUES ('p-verify-$who', 'verify-$who', 'Verify ${who^}');"
  sql+="INSERT OR REPLACE INTO sessions (token_hash, user_id, expires_at, created_at) VALUES ('$(hash tok-$who)', 'verify-$who', $exp, $now);"
done
sql+="INSERT OR IGNORE INTO peer_advisers (user_id, campus_id) VALUES ('verify-pa', 'intramuros');"
sql+="INSERT OR IGNORE INTO courses (code, title) VALUES ('VRF101', 'Verify Calculus'), ('VRF101-0', 'Verify Calculus (duplicate)'), ('VRF999', 'Verify Unused'), ('VRF200', 'Verify Physic');"
sql+="INSERT OR IGNORE INTO peer_adviser_courses (user_id, course_code) VALUES ('verify-pa', 'VRF101-0');"
sql+="INSERT OR IGNORE INTO teaching_kits (id, course_code, academic_year, term) VALUES ('kit-verify', 'VRF101-0', 2026, 1);"
sql+="INSERT OR IGNORE INTO advising_requests (id, intake_key, submitted_at, campus_text, campus_id, course_text, course_code) VALUES ('req-verify', '$(printf verify-186 | sha256sum | cut -c1-64)', $now, 'Intramuros', 'intramuros', 'vrf 101-0', 'VRF101-0');"
npx wrangler d1 execute csa-id --local --command "$sql" >/dev/null
