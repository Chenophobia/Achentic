#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

step() { echo "gate: $1"; }

step "no comments"
if grep -rnE '^[[:space:]]*(//|/\*)' --include='*.mjs' orchestrator sensors intake mission-control; then
  echo "gate: comments found. Rename or restructure so the code explains itself." >&2
  exit 1
fi

if [ "${1:-}" = quick ]; then
  echo "gates: quick ok"
  exit 0
fi

step "tests"
node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs

echo "gates: ok"
