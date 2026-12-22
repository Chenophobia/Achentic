#!/bin/sh
# Run once at login by com.achentic.startup: makes sure Docker Desktop and Tailscale are running.
# Opening an app that is already running does nothing.
open -ga Docker || true
open -ga Tailscale || true
