#!/usr/bin/env bash
# Usage: status.sh <base-url> <outdir>  Records GET ${3:-/admin/kit-drafts} as each identity: status, headers, admin-shell leak.
set -uo pipefail
base=$1; out=$2; mkdir -p "$out"
for who in anon plain pa admin; do
  cookie=(); [ "$who" != anon ] && cookie=(-H "Cookie: csa_session=tok-$who")
  code=$(curl -sS "${cookie[@]}" -D "$out/$who.headers" -o "$out/$who.html" -w '%{http_code}' "$base${3:-/admin/kit-drafts}")
  leak=$(grep -oE 'Kit Draft reviews|Loading Kit Drafts|Pending review|portal-main' "$out/$who.html" | wc -l)
  printf '%-6s status=%s cache-control=%s robots-meta=%s admin-text-hits=%s\n' "$who" "$code" \
    "$(grep -i '^cache-control' "$out/$who.headers" | tr -d '\r' | cut -d' ' -f2-)" \
    "$(grep -o '<meta name="robots" content="[^"]*"' "$out/$who.html" | head -1 | sed 's/.*content=//')" "$leak"
done
