#!/bin/sh
# Run every 5 minutes by the LaunchAgent com.achentic.keep-running.
# Docker Desktop does not bring containers back after it restarts, whatever their restart rule says
# (seen 2026-12-18: the monitoring containers stayed down for 19 hours). This starts the listed ones again.
# It posts nothing itself: a problem that needs the owner is written as an alert file in ~/.achentic/alerts/,
# and the Discord watcher (orchestrator/alerts.mjs) posts Down, and Back up when the file is removed.
# A container that is started again without trouble is only logged (blocks and merges only post).
alerts="$HOME/.achentic/alerts"
log() { echo "$(date -u +%FT%TZ) $1"; }
raise() { mkdir -p "$alerts"; [ -f "$alerts/$1.txt" ] || { printf '%s\n%s\n' "$2" "$3" > "$alerts/$1.txt"; log "alert $1: $2"; }; }
clear_alert() { [ -f "$alerts/$1.txt" ] && { rm -f "$alerts/$1.txt"; log "alert $1: cleared"; }; return 0; }
rm -f "$HOME/.achentic/keep-running.docker-down"
if ! docker info >/dev/null 2>&1; then
  open -ga Docker || true
  raise Docker "is not running on this machine" "Trying to open Docker Desktop every 5 minutes."
  exit 0
fi
clear_alert Docker
grep -v '^#' "$HOME/.achentic/keep-running.txt" | while read -r name; do
  [ -n "$name" ] || continue
  state=$(docker inspect -f '{{.State.Running}}' "$name" 2>/dev/null) || { log "no container named $name"; continue; }
  if [ "$state" = "true" ]; then clear_alert "$name"; continue; fi
  if docker start "$name" >/dev/null 2>&1; then log "restarted a stopped container: $name"; clear_alert "$name"
  else raise "$name" "container stopped and could not be started" "docker start $name failed on this machine."; fi
done
