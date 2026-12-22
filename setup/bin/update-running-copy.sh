#!/bin/sh
# Brings this checkout's default branch up to date and restarts mission control.
#   usage: update-running-copy.sh
# The one step still needed from the owner's old publishing script. It works on the repository it
# lies in, found from its own path, so no path of one machine is written into it.
# It refuses while a run is active on this machine or this checkout has changes; it fetches the
# default branch and, when that is ahead, writes the commit it is on to
# <home>/running-copy-before, fast-forwards only, restarts the service when one is loaded, and waits
# up to a minute for the page to answer. If the page never answers it goes back, restarts once more
# and exits 1. When nothing is new it says so and exits 0.
set -eu
here=$(cd "$(dirname "$0")/../.." && pwd)
cd "$here"
app=$(basename "$here")
home="$HOME/.achentic/$app"
label="com.achentic.mission-control"

if pgrep -f "orchestrator.mjs run" >/dev/null 2>&1; then
  echo "a run is active on this machine; try again once it ends" >&2
  exit 3
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "this checkout has changes; commit or stash them first" >&2
  exit 3
fi

git fetch origin

default=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null || true)
default=${default#origin/}
if [ -z "$default" ]; then
  git remote set-head origin --auto >/dev/null 2>&1 || true
  default=$(git symbolic-ref --short refs/remotes/origin/HEAD 2>/dev/null || true)
  default=${default#origin/}
fi
default=${default:-main}

current=$(git rev-parse HEAD)
target=$(git rev-parse "origin/$default")
if [ "$current" = "$target" ]; then
  echo "nothing is new on origin/$default"
  exit 0
fi

mkdir -p "$home"
echo "$current" > "$home/running-copy-before"
git merge --ff-only "origin/$default"

restart() {
  if launchctl print "gui/$(id -u)/$label" >/dev/null 2>&1; then
    launchctl kickstart -k "gui/$(id -u)/$label"
  fi
}
restart

host="${ACHENTIC_MC_HOST:-127.0.0.1}"
port="${ACHENTIC_MC_PORT:-4400}"
limit="${WAIT_SECONDS:-60}"
poll="${WAIT_POLL_SECONDS:-1}"
waited=0
until nc -z "$host" "$port" >/dev/null 2>&1; do
  waited=$((waited + 1))
  if [ "$waited" -ge "$limit" ]; then
    git reset --hard "$current"
    restart
    echo "moved to $target but the page never answered; went back to $current" >&2
    exit 1
  fi
  sleep "$poll"
done
echo "moved from $current to $target; the page answers"
