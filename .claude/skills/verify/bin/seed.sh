#!/usr/bin/env bash
# Usage: seed.sh --local
# Adds the Courses the Portal recipes use (CS101, MATH146) to LOCAL D1. No screen creates a Course yet,
# and intake matching, Kit Drafts and Settings all need one. Safe to re-run.
set -euo pipefail
. "$(dirname "$0")/_common.sh"
require_local "$@"
d1_local "INSERT INTO courses (code, title) VALUES ('CS101', 'Introduction to Computing'), ('MATH146', 'Calculus 1')
  ON CONFLICT(code) DO NOTHING" >/dev/null
d1_local "SELECT code, title FROM courses WHERE code IN ('CS101', 'MATH146')" | grep -E '"(code|title)"' | paste - - | tr -s ' '
