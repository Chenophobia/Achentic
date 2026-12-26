#!/bin/sh
cd "$1" || exit 1
out=$3
mkdir -p "$out"
pids=""
cleanup() { [ -n "$pids" ] && kill $pids 2>/dev/null; pids=""; }
trap cleanup EXIT INT TERM
cores=$(node -e 'console.log(require("os").cpus().length)')
i=0
while [ "$i" -lt "$cores" ]; do
  yes >/dev/null &
  pids="$pids $!"
  i=$((i + 1))
done
echo "$pids" >"$out/load-pids"
n=1
while [ "$n" -le "$2" ]; do
  start=$(date +%s)
  node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs >"$out/run-$n.log" 2>&1
  code=$?
  end=$(date +%s)
  echo "run $n: exit $code, $((end - start)) s, $(grep -E '^ℹ (pass|fail|cancelled) ' "$out/run-$n.log" | tr '\n' ' ')with $cores busy loops on $cores cores" >>"$out/summary.txt"
  n=$((n + 1))
done
