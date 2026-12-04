#!/usr/bin/env bash
# Usage: d1.sh "SELECT ..."   Read the local D1 database the dev server uses. JSON on stdout.
set -euo pipefail
. "$(dirname "$0")/_common.sh"
d1_local "$1"
