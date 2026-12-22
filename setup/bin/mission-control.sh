#!/bin/sh
# Started by the LaunchAgent com.achentic.mission-control (KeepAlive).
# Waits while another mission control already holds the port, so it never fights a copy started by hand.
set -eu
here=$(cd "$(dirname "$0")/../.." && pwd)
if [ -f "$HOME/.achentic/env" ]; then
  set -a
  . "$HOME/.achentic/env"
  set +a
fi
export ACHENTIC_MC_HOST="${ACHENTIC_MC_HOST:-0.0.0.0}"
export ACHENTIC_MC_PORT="${ACHENTIC_MC_PORT:-4400}"
while nc -z 127.0.0.1 "$ACHENTIC_MC_PORT" >/dev/null 2>&1; do sleep "${POLL_SECONDS:-15}"; done
cd "$here"
exec node mission-control/server.mjs
