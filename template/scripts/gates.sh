#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

step() { echo "gate: $1"; }

step "typecheck (strict)"
npx tsc --noEmit

step "lint and format"
npx biome ci .

step "no comments"
sh scripts/no-comments.sh

step "external data starts as unknown"
if grep -rnE 'JSON\.parse\(|\.json\(\)' src | grep -v ': unknown = '; then
  echo "gate: JSON.parse and .json() return any. Write 'const raw: unknown = ...' on that line, then narrow raw or parse it with a schema." >&2
  exit 1
fi

step "unused files, exports and dependencies"
npx knip

step "duplication"
npx jscpd src --min-lines 6 --min-tokens 50 --threshold 0 --reporters console --silent

if [ "${1:-}" = quick ]; then
  echo "gates: quick ok"
  exit 0
fi

step "tests"
npm test --silent

echo "gates: ok"
