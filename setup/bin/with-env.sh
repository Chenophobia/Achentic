#!/bin/sh
# Loads ~/.achentic/env (secrets and settings, one NAME=value per line) and runs the command given.
# Used by the com.achentic.* LaunchAgents so a setting added to that file reaches every job.
set -eu
if [ -f "$HOME/.achentic/env" ]; then
  set -a
  . "$HOME/.achentic/env"
  set +a
fi
exec "$@"
