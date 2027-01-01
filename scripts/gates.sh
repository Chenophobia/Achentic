#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

topics="tickets parallel stopping shipping notes security mission-control alerts"

step() { echo "gate: $1"; }

topic_of() {
  case "$1" in
    mission-control/*) echo mission-control ;;
    sensors/* | intake/* | */alerts.test.mjs | */notify.test.mjs | */heartbeat.test.mjs) echo alerts ;;
    */accepted-forms.test.mjs | */guides.test.mjs | */keys.test.mjs | */private-names.test.mjs | */security.test.mjs | */shareable.test.mjs | */unsafe-code.test.mjs | */with-env.test.mjs) echo security ;;
    */check-docs.test.mjs | */docs.test.mjs | */log.test.mjs | */notes.test.mjs | */pages.test.mjs | */ticketlog.test.mjs) echo notes ;;
    */cleanup.test.mjs | */decisions.test.mjs | */development.test.mjs | */publish.test.mjs | */release.test.mjs | */ship.test.mjs | */update-running-copy.test.mjs) echo shipping ;;
    */install-services.test.mjs | */keep-running.test.mjs | */kept.test.mjs | */lock.test.mjs | */memory.test.mjs | */proc.test.mjs | */scratch.test.mjs | */startup.test.mjs | */stop.test.mjs | */temp.test.mjs | */unattended.test.mjs) echo stopping ;;
    */limits.test.mjs | */parallel.test.mjs | */queue.test.mjs | */run-tickets.test.mjs | */shares.test.mjs | */waits.test.mjs | */workers.test.mjs) echo parallel ;;
    *) echo tickets ;;
  esac
}

files() {
  for file in orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs; do
    if [ -z "$1" ] || [ "$(topic_of "$file")" = "$1" ]; then echo "$file"; fi
  done
}

no_comments() {
  step "no comments"
  if grep -rnE '^[[:space:]]*(//|/\*)' --include='*.mjs' orchestrator sensors intake mission-control; then
    echo "gate: comments found. Rename or restructure so the code explains itself." >&2
    exit 1
  fi
}

topic=${1:-}
case " $topics quick list  " in
  *" $topic "*) ;;
  *)
    echo "usage: gates.sh [quick | list <topic> | <topic>]   topics: $topics" >&2
    exit 1
    ;;
esac

if [ "$topic" = list ]; then
  files "${2:-}"
  exit 0
fi

case "$topic" in "" | quick | security) no_comments ;; esac

if [ "$topic" = quick ]; then
  echo "gates: quick ok"
  exit 0
fi

step "tests${topic:+: $topic}"
node --test $(files "$topic")

echo "gates: ok"
