#!/bin/sh
# Runs every ready ticket of one project with the owner's defaults on this machine.
#   usage: run-tickets.sh <path to the project's repository>
# Settings come from ~/.achentic/env (ACHENTIC_PARALLEL lives there). The base branch is the one the
# project's last run used; set ACHENTIC_BASE for a project's first run.
# Each project gets its own port range for tickets built side by side, so two projects can run at
# once (override with ACHENTIC_PORT_BASE). ACHENTIC_DAILY_CAP and ACHENTIC_MAX_PAUSES (how many 30-minute
# usage-limit pauses a run waits out before it ends) and ACHENTIC_GATES_MINUTES (how long the gates and the
# check may each take, ten by default) can be raised for one run the same way.
# Start it detached so it outlives the session:
#   nohup setup/bin/run-tickets.sh ~/work/projects/Achentic >> ~/.achentic/Achentic/run-$(date +%F).log 2>&1 &
set -eu
repo="${1:-}"
[ -d "$repo" ] || { echo "usage: run-tickets.sh <path to the project's repository>" >&2; exit 2; }
here=$(cd "$(dirname "$0")/../.." && pwd)
if [ "$(uname)" = "Darwin" ]; then
  default_tmpdir=$(getconf DARWIN_USER_TEMP_DIR)
else
  default_tmpdir="${TMPDIR:-/tmp}"
fi
exec env -i HOME="$HOME" USER="$USER" LOGNAME="$USER" SHELL=/bin/sh PATH="$PATH" LANG=en_US.UTF-8 \
  TMPDIR="$default_tmpdir" ${ACHENTIC_BASE:+ACHENTIC_BASE="$ACHENTIC_BASE"} \
  ${ACHENTIC_HOME:+ACHENTIC_HOME="$ACHENTIC_HOME"} \
  ${ACHENTIC_DAILY_CAP:+ACHENTIC_DAILY_CAP="$ACHENTIC_DAILY_CAP"} \
  ${ACHENTIC_PORT_BASE:+ACHENTIC_PORT_BASE="$ACHENTIC_PORT_BASE"} \
  ${ACHENTIC_MAX_PAUSES:+ACHENTIC_MAX_PAUSES="$ACHENTIC_MAX_PAUSES"} \
  ${ACHENTIC_GATES_MINUTES:+ACHENTIC_GATES_MINUTES="$ACHENTIC_GATES_MINUTES"} sh -c '
    set -eu
    settings="${ACHENTIC_HOME:-$HOME/.achentic}/env"
    if [ -f "$settings" ]; then set -a; . "$settings"; set +a; fi
    for setting in $(env | sed -n "s/^\(ACHENTIC_DISCORD_WEBHOOK_URL[A-Za-z0-9_]*\)=.*/\1/p"); do unset "$setting"; done
    export ACHENTIC_SANDBOX=1 ACHENTIC_AUTO_MERGE=notes
    export ACHENTIC_PARALLEL="${ACHENTIC_PARALLEL:-2}" ACHENTIC_DAILY_CAP="${ACHENTIC_DAILY_CAP:-8}"
    if [ -z "${ACHENTIC_PORT_BASE:-}" ]; then
      n=$(printf %s "$(basename "$1")" | cksum | cut -d" " -f1)
      ACHENTIC_PORT_BASE=$((7110 + (n % 16) * 50))
    fi
    export ACHENTIC_PORT_BASE
    # A builder that starts mission control by hand must never land on the live port 4400 (it did on
    # 2026-12-21 and took over the page). Give every run a default inside its own port range instead.
    export ACHENTIC_MC_PORT=$((ACHENTIC_PORT_BASE + 49)) ACHENTIC_MC_HOST=127.0.0.1
    cd "$2"
    exec node orchestrator/orchestrator.mjs run --all --repo "$1"
  ' run-tickets "$repo" "$here"
