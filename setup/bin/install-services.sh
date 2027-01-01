#!/bin/sh
# Writes the six LaunchAgents the owner keeps running for Achentic itself: mission control, the
# alerts watcher, the keeper of the development copies, the container keeper, the login step and the queue that starts
# ready tickets. Each points at this repository's own
# scripts, so it still works after a `git pull`.
#   usage: install-services.sh [--replace]
# The node found on PATH at install time is carried on each plist's PATH. No address is written into
# a plist: the alerts watcher reads ACHENTIC_MC_PUBLIC_URL from ~/.achentic/env through with-env.sh.
# An existing plist whose content would change is left alone unless --replace is given, which keeps
# the old one as a dated copy first. Nothing here is loaded; it only prints the launchctl commands.
# Set DEST to write somewhere other than ~/Library/LaunchAgents.
set -eu

here=$(cd "$(dirname "$0")/../.." && pwd)
replace=0
if [ "${1:-}" = "--replace" ]; then replace=1; fi

node_bin=$(command -v node)
node_dir=$(dirname "$node_bin")
tools_path="$node_dir"
for tool in claude gh docker git; do
  found=$(command -v "$tool" || true)
  case "$found" in
    /*) case ":$tools_path:" in *":$(dirname "$found"):"*) ;; *) tools_path="$tools_path:$(dirname "$found")" ;; esac ;;
  esac
done
dest="${DEST:-$HOME/Library/LaunchAgents}"
logs="$HOME/Library/Logs"
state="$HOME/.achentic"
mkdir -p "$dest" "$logs" "$state"

write() {
  label="$1"
  target="$dest/$label.plist"
  rendered=$(sed \
    -e "s|NODE_BIN|$node_bin|g" \
    -e "s|NODE_DIR|$node_dir|g" \
    -e "s|TOOLS_PATH|$tools_path|g" \
    -e "s|ACHENTIC_DIR|$here|g" \
    -e "s|HOME_DIR|$HOME|g" \
    "$here/setup/bin/launchd/$label.plist")
  if [ -f "$target" ] && [ "$(cat "$target")" = "$rendered" ]; then
    echo "$target is already up to date"
    return 0
  fi
  if [ -f "$target" ] && [ "$replace" -ne 1 ]; then
    echo "$target exists and differs; rerun with --replace to overwrite it"
    return 0
  fi
  if [ -f "$target" ]; then
    cp "$target" "$target.$(date -u +%Y%m%dT%H%M%SZ).bak"
  fi
  printf '%s\n' "$rendered" > "$target"
  if command -v plutil >/dev/null 2>&1; then plutil -lint "$target"; fi
  echo "wrote $target"
  echo "start:   launchctl bootstrap gui/$(id -u) $target"
  echo "stop:    launchctl bootout gui/$(id -u)/$label"
  echo "run now: launchctl kickstart gui/$(id -u)/$label"
}

write com.achentic.mission-control
write com.achentic.notify-tickets
write com.achentic.development
write com.achentic.keep-running
write com.achentic.startup
write com.achentic.queue
