#!/bin/sh
# Puts a released version of this checkout live and restarts mission control and the watcher.
#   usage: update-running-copy.sh <version> [commit]
# Achentic's live.json names it as the command that puts a version live, which passes both. It works
# on the repository it lies in, found from its own path, so no path of one machine is written into it.
# It refuses while a run is active on this machine or this checkout has changes; it fetches the tags,
# writes the commit it is on to <home>/running-copy-before, checks the version out, forward or back,
# restarts the services that are loaded, and waits up to a minute for the page to answer. If the
# page never answers it goes back, restarts once more and exits 1.
set -eu
usage="usage: update-running-copy.sh <version> [commit]"
version="${1-}"
version="${version#v}"
commit="${2:-}"
[ -n "$version$commit" ] || { echo "$usage" >&2; exit 2; }
here=$(cd "$(dirname "$0")/../.." && pwd)
cd "$here"
app=$(basename "$here")
home="$HOME/.achentic/$app"

if pgrep -f "orchestrator.mjs run" >/dev/null 2>&1; then
  echo "a run is active on this machine; try again once it ends" >&2
  exit 3
fi
if [ -n "$(git status --porcelain)" ]; then
  echo "this checkout has changes; commit or stash them first" >&2
  exit 3
fi

git fetch origin --tags

name="${version:-$commit}"
if ! target=$(git rev-parse --verify -q "${commit:-v$version}^{commit}"); then
  echo "this checkout has no version $name" >&2
  exit 2
fi
current=$(git rev-parse HEAD)
if [ "$current" = "$target" ]; then
  echo "already on $name"
  exit 0
fi
was=$(git symbolic-ref -q --short HEAD || echo "$current")

mkdir -p "$home"
echo "$current" > "$home/running-copy-before"
git checkout -q --detach "$target"

restart() {
  for label in com.achentic.mission-control com.achentic.notify-tickets com.achentic.development com.achentic.queue; do
    if launchctl print "gui/$(id -u)/$label" >/dev/null 2>&1; then
      launchctl kickstart -k "gui/$(id -u)/$label"
    fi
  done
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
    git checkout -q "$was"
    restart
    echo "moved to $name but the page never answered; went back to $current" >&2
    exit 1
  fi
  sleep "$poll"
done
echo "moved from $current to $name; the page answers"
