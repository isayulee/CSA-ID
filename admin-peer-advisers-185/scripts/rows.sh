#!/usr/bin/env bash
# Usage: rows.sh <label> <outdir>  Snapshot of the rows #185's actions touch, for the verify-* identities, from LOCAL D1.
set -euo pipefail
cd /c/Users/Pocoyo/Desktop/coding/CSA-ID
q() { npx wrangler d1 execute csa-id --local --json --command "$1" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const r of JSON.parse(s)[0].results)console.log("  "+JSON.stringify(r))})'; }
{
echo "== $1"
echo "peer_advisers:"; q "select user_id, campus_id, officer_position, officer_order from peer_advisers where user_id like 'verify-%' order by user_id"
echo "advising_requests (claimed by/for verify-pa):"; q "select id, status, claimed_by_user_id from advising_requests where id like 'verify-req-%' order by id"
echo "admin_audit_log (verify-*):"; q "select action, target_id, target_label, reason, actor_google_sub from admin_audit_log where target_id like 'verify-%' order by created_at, rowid"
} | tee -a "$2/rows.txt"
