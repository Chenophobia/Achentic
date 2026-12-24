#!/bin/sh
# Keeps one project's tickets building while nobody is watching.
#   usage: keep-tickets-running.sh <path to the project's repository>
# Every few minutes: when no run is active for the project and a ticket could still be built, it
# starts run-tickets.sh again (a run ends by itself on the daily cap, on its pause limit, or on a
# round that merged nothing). A blocked ticket is put back in the queue once, on its own branch; one
# that was blocked only by the account's usage limit is put back up to six times.
# While a pull request is merging it keeps looking, so the merge is noticed and what waits for it starts.
# It ends when nothing is left to build, when runs keep ending at once, or after KEEP_HOURS
# (default 14). Then it writes <home>/night-done. It never pushes and never merges anything itself.
# If AFTER is set, that command is run once at the end, unless <home>/night-by-hand exists by then.
# Start it detached:
#   nohup setup/bin/keep-tickets-running.sh ~/work/projects/Achentic >> ~/.achentic/Achentic/keeper.log 2>&1 &
set -u
repo="${1:?usage: keep-tickets-running.sh <path to the project repository>}"
here=$(cd "$(dirname "$0")/../.." && pwd)
app="$(basename "$repo")"
home="$HOME/.achentic/$app"
cap="${ACHENTIC_DAILY_CAP:-80}"
end=$(( $(date +%s) + ${KEEP_HOURS:-14} * 3600 ))
retried="$home/night-retried.txt"
limited="$home/night-limit-retried.txt"
mkdir -p "$home"
: > "$retried"
: > "$limited"
rm -f "$home/night-done" "$home/night-by-hand"

say() { echo "$(date -u +%FT%TZ) keeper: $*"; }
orch() {
  env -i HOME="$HOME" USER="$USER" LOGNAME="$USER" SHELL=/bin/sh PATH="$PATH" LANG=en_US.UTF-8 \
    sh -c 'cd "$1" && shift && exec node orchestrator/orchestrator.mjs "$@"' orch "$here" "$@" --repo "$repo"
}
running() { pgrep -f "orchestrator.mjs run --all --repo $repo" >/dev/null 2>&1; }

quick=0
why="nothing is left to build"
while :; do
  if [ "$(date +%s)" -ge "$end" ]; then why="the time limit was reached"; break; fi
  if running; then sleep "${POLL_SECONDS:-120}"; continue; fi
  st="$(orch status 2>&1)"
  ready="$(printf '%s\n' "$st" | sed -n 's/^ready: //p')"
  paused="$(printf '%s\n' "$st" | grep -c ': resume on ')"
  inbox="$(ls "$home/inbox" 2>/dev/null | grep -c '\.md$')"
  merging="$(printf '%s\n' "$st" | grep -c ': merging in pull request #')"
  for id in $(printf '%s\n' "$st" | sed -n 's/^\([A-Z][A-Z]*-[0-9][0-9]*\): blocked on .*/\1/p'); do
    if printf '%s\n' "$st" | grep "^$id: blocked on " | grep -qi "session limit\|usage limit\|hit your limit\|rate limit"; then
      if [ "$(grep -cx "$id" "$limited")" -lt 6 ]; then
        echo "$id" >> "$limited"
        say "putting $id back in the queue: it was blocked only by the usage limit"
        orch retry "$id" --keep --note "Put back in the queue automatically. This ticket was blocked only because an agent's own run stopped at the account's usage limit, not because of anything in the change. Nothing needs to change unless a gate or the verifier now finds something." || say "retry of $id failed"
        ready="$id"
      fi
    elif ! grep -qx "$id" "$retried"; then
      echo "$id" >> "$retried"
      say "putting blocked $id back in the queue once"
      orch retry "$id" --keep --note "Put back in the queue automatically during an unattended night run. Read why this ticket was blocked (the reason above, the gate output, the check output or the verdict) and fix that first." || say "retry of $id failed"
      ready="$id"
    fi
  done
  if [ -z "$ready" ]; then say "status gave no answer: $(printf '%s' "$st" | tail -1)"; sleep "${POLL_SECONDS:-300}"; continue; fi
  idle=0
  if [ "$ready" = "none" ] && [ "$inbox" = 0 ]; then idle=1; fi
  if [ "$idle" = 1 ] && [ "$merging" = 0 ]; then
    if [ "$paused" = 0 ]; then break; fi
    sleep "${POLL_SECONDS:-300}"
    continue
  fi
  say "starting a run (ready: $ready; paused: $paused; merging: $merging; in the inbox: $inbox)"
  began=$(date +%s)
  ACHENTIC_DAILY_CAP="$cap" "$here/setup/bin/run-tickets.sh" "$repo" >> "$home/run-$(date +%F).log" 2>&1
  took=$(( $(date +%s) - began ))
  say "the run ended after ${took}s: $(grep ' run: ' "$home/orchestrator.log" | tail -1 | cut -c1-200)"
  if [ "$idle" = 1 ]; then sleep "${POLL_SECONDS:-300}"; continue; fi
  if [ "$took" -lt "${QUICK_SECONDS:-90}" ] && [ ! -f "$HOME/.achentic/alerts/disk-space.txt" ]; then quick=$((quick + 1)); else quick=0; fi
  if [ "$quick" -ge 5 ]; then why="five runs in a row ended at once"; break; fi
  sleep "${POLL_SECONDS:-60}"
done
say "stopping: $why"
orch status 2>&1 | sed 's/^/  /'
echo "$why" > "$home/night-done"
if [ -n "${AFTER:-}" ]; then
  sleep "${AFTER_WAIT:-2700}"
  if [ -e "$home/night-by-hand" ]; then say "left to a person: night-by-hand exists"; else say "running: $AFTER"; sh -c "$AFTER"; fi
fi
