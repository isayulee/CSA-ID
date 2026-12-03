#!/usr/bin/env bash
# Seeds two pending Kit Drafts on the MATH146 Teaching Kit in LOCAL D1:
#   one written against the current approved version, one against an older one (out of date).
set -euo pipefail
kit=$(npx wrangler d1 execute csa-id --local --json --command "SELECT id, current_version_id c FROM teaching_kits WHERE course_code='MATH146'" 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s)[0].results[0];console.log(r.id+" "+r.c)})')
read -r kid cur <<<"$kit"
sql=$(mktemp --suffix=.sql)
cat > "$sql" <<SQL
INSERT OR IGNORE INTO kit_versions (id,kit_id,status,title,body,author_user_id,created_at,updated_at,reviewed_at) VALUES ('v189-old','$kid','approved','Limits (2025 edition)','Old notes.','verify-pa',10,10,10);
INSERT OR IGNORE INTO kit_versions (id,kit_id,base_version_id,status,title,body,author_user_id,created_at,updated_at) VALUES
 ('v189-current','$kid','$cur','pending','Limits, with Week 2 drills','Adds two drill sets for one-sided limits and a short quiz.','verify-pa',100,100),
 ('v189-stale','$kid','v189-old','pending','Limits, reorganised by topic','Rebuilt from the 2025 edition: topics in a new order.','v192-bea',200,200);
INSERT OR IGNORE INTO kit_items (id,version_id,kind,label,url,display_order) VALUES
 ('i189-1','v189-current','drive','Week 2 drill sheet','https://drive.google.com/file/d/verify189/view',0),
 ('i189-2','v189-current','youtube','One-sided limits walkthrough','https://www.youtube.com/watch?v=verify189',1),
 ('i189-3','v189-stale','drive','Topic map','https://docs.google.com/document/d/verify189/edit',0);
SQL
npx wrangler d1 execute csa-id --local --file "$(cygpath -m "$sql")" >/dev/null
rm -f "$sql"
