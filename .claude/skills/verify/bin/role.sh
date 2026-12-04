#!/usr/bin/env bash
# Usage: role.sh <user|peer-adviser|sa|admin> --local [--second]
# Sets a local User's Portal role, on local D1 and the local .dev.vars only:
#   user          no peer_advisers row, not an Administrator: the Portal returns 404
#   peer-adviser  a peer_advisers row (campus intramuros), student_assistant = 0
#   sa            a peer_advisers row with student_assistant = 1
#   admin         no peer_advisers row; the User's google_sub is in ADMIN_GOOGLE_SUBS
# Acts on the demo User, or on the second User with --second. Sign that User in first (session.sh).
# Leaving the Peer Adviser role deletes the row, and with it that User's Courses and free hours.
# Changing ADMIN_GOOGLE_SUBS restarts the running instance, because Next reads .dev.vars only at start.
set -euo pipefail
. "$(dirname "$0")/_common.sh"

usage() { echo "usage: role.sh <user|peer-adviser|sa|admin> --local [--second]" >&2; exit 2; }
ROLE="${1:-}"; [ $# -gt 0 ] && shift
LOCAL=0; SUB="$DEMO_SUB"
for arg in "$@"; do
  case "$arg" in --local) LOCAL=1 ;; --second) SUB="$SECOND_SUB" ;; *) usage ;; esac
done
# Checked before anything is read or written. There is deliberately no remote mode.
[ "$LOCAL" = 1 ] || { echo "refusing: role.sh changes local D1 only; pass --local" >&2; exit 2; }
case "$ROLE" in user | peer-adviser | sa | admin) ;; *) usage ;; esac

USER_ID=$(user_id_for "$SUB")
hint=$([ "$SUB" = "$SECOND_SUB" ] && echo " --second" || true)
[ -n "$USER_ID" ] || { echo "no local User with google_sub $SUB: sign in first with bin/session.sh$hint" >&2; exit 1; }

case "$ROLE" in
  user | admin) d1_local "DELETE FROM peer_advisers WHERE user_id = '$USER_ID'" >/dev/null ;;
  peer-adviser | sa)
    sa=$([ "$ROLE" = sa ] && echo 1 || echo 0)
    d1_local "INSERT INTO peer_advisers (user_id, campus_id, student_assistant) VALUES ('$USER_ID', 'intramuros', $sa)
      ON CONFLICT(user_id) DO UPDATE SET student_assistant = $sa" >/dev/null ;;
esac

# ADMIN_GOOGLE_SUBS is a comma list; add or remove only this User's sub and keep everyone else's.
before=$(dev_var ADMIN_GOOGLE_SUBS)
after=$(echo "$before" | tr ',' '\n' | sed 's/^ *//; s/ *$//' | grep -vxF "$SUB" | grep -v '^$' || true)
[ "$ROLE" = admin ] && after=$(printf '%s\n%s' "$after" "$SUB" | grep -v '^$')
after=$(echo "$after" | paste -sd, -)
if [ "$after" != "$before" ]; then
  set_dev_var ADMIN_GOOGLE_SUBS "$after"
  restart_instance
fi

row=$(d1_local "SELECT student_assistant FROM peer_advisers WHERE user_id = '$USER_ID'" | sed -n 's/.*"student_assistant": *\([0-9]\).*/\1/p')
echo "role: $ROLE  sub: $SUB  user: $USER_ID  peer_advisers row: $([ -n "$row" ] && echo "student_assistant=$row" || echo none)  ADMIN_GOOGLE_SUBS: ${after:-<unset>}"
