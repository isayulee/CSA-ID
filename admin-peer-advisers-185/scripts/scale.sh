#!/usr/bin/env bash
# Usage: scale.sh <total-scale-users> <base-url>  Tops up LOCAL D1 to N "scale-*" Users (with Profiles),
# then times GET /admin/peer-advisers as verify-admin 7 times (first discarded as warm-up).
set -euo pipefail
cd /c/Users/Pocoyo/Desktop/coding/CSA-ID
n=$1; base=$2; f=$(mktemp --suffix .sql)
for i in $(seq 1 "$n"); do
  printf "INSERT OR IGNORE INTO users (id, google_sub, email, name) VALUES ('scale-%d','scale-%d','scale-%d@example.test','Scale User %04d');\n" $i $i $i $i
  printf "INSERT OR IGNORE INTO profiles (id, user_id) VALUES ('p-scale-%d','scale-%d');\n" $i $i
done > "$f"
npx wrangler d1 execute csa-id --local --file "$f" >/dev/null 2>&1; rm -f "$f"
users=$(npx wrangler d1 execute csa-id --local --json --command "select count(*) c from users" 2>/dev/null | grep -o '"c": [0-9]*' | grep -o '[0-9]*')
times=(); for r in 1 2 3 4 5 6 7; do
  out=$(curl -sS -H "Cookie: csa_session=tok-admin" -o /tmp/scale.html -w '%{http_code} %{time_starttransfer} %{size_download}' "$base/admin/peer-advisers")
  [ $r -gt 1 ] && times+=("$(echo "$out" | cut -d' ' -f2)"); code=$(echo "$out" | cut -d' ' -f1); size=$(echo "$out" | cut -d' ' -f3)
done
sorted=$(printf '%s\n' "${times[@]}" | sort -n | tr '\n' ' ')
echo "users_in_db=$users status=$code html_bytes=$size ttfb_s(sorted, 6 runs)=$sorted"
