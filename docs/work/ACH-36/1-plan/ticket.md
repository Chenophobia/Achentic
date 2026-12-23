# Achentic runs the same from a fresh clone on another machine: the scripts that start and keep runs going ship with the repository, and every new project gets the standing rules

Short name: Runs from any machine
In one sentence: A fresh clone of Achentic on another machine now starts runs and keeps them going the way the Mac mini does, and every new project gets your standing rules.
Version: minor

## Goal
The owner on 2026-12-21: "if I run this from a different place, I want Agentic to know all of these things." The rules for sessions went into this repository's `CLAUDE.md` that day (section "The owner's standing rules"). Two things still live on one machine only: the hand-written scripts under `~/.achentic/bin/` that every run is started and kept going with, and the rules a new project's own `CLAUDE.md` should hold. After this ticket a person who clones Achentic on another Mac and follows `setup/SETUP.md` gets the same behaviour without copying anything from the first machine.

## Done-check (must be able to pass or fail)
The scripts go in a new folder `setup/bin/`, as POSIX `sh`. Each finds the repository it lies in from its own path, so no path of one machine is written into it. New tests go in `orchestrator/test/`, because the gates run that folder. Every test gives the script a scratch `HOME` and stand-ins first on `PATH` for `node`, `docker`, `open`, `launchctl`, `nc` and `git` remotes as needed; no test touches the real `~/.achentic`, `~/Library` or a real service.

### Part 1: the scripts ship with the repository
1. The launcher, `setup/bin/run-tickets.sh <project folder>`, does what the Mac mini's does today (text under Known). Tested with a stand-in `node` that records what it gets: the arguments are `orchestrator/orchestrator.mjs run --all --repo <folder>` and the working folder is the repository the script lies in. The environment holds `HOME`, `USER`, `LOGNAME`, `SHELL`, `PATH`, `LANG`, `TMPDIR`, what the settings file `~/.achentic/env` sets, and the launcher's own settings, and nothing else from the caller. `ACHENTIC_DISCORD_WEBHOOK_URL` is never passed on, also when the settings file holds it. `ACHENTIC_SANDBOX=1` and `ACHENTIC_AUTO_MERGE=notes` are set. `ACHENTIC_PARALLEL` is 2 unless the settings file names another number. `ACHENTIC_DAILY_CAP` is 8 unless the caller gives one. The port base comes from the project folder's name by today's formula unless the caller gives one, and `ACHENTIC_MC_PORT` is the base plus 49 with `ACHENTIC_MC_HOST=127.0.0.1`, so a builder that starts mission control can never take the live page's port. `TMPDIR` is the user's own temporary folder on macOS and `${TMPDIR:-/tmp}` elsewhere. Without a folder it prints its usage and exits 2.
2. The keeper, `setup/bin/keep-tickets-running.sh <project folder>`, does what the Mac mini's does today (text under Known), using the launcher beside it. Its waits can be shortened by settings for the tests and are as today when unset. Tested with a stand-in `node` that plays the orchestrator's answers: it starts a run when a ticket is ready or the inbox holds a file; it puts a blocked ticket back once with `retry <id> --keep --note`, and a ticket blocked only by the account's usage limit up to six times; it ends when nothing is left to build, when five runs in a row ended within 90 seconds, or after `KEEP_HOURS`; it writes `night-done` with the reason; it runs `AFTER` once at the end unless `night-by-hand` exists.
3. `setup/bin/with-env.sh`, `setup/bin/mission-control.sh`, `setup/bin/keep-running.sh` and `setup/bin/startup.sh` do what the Mac mini's do today (texts under Known). `mission-control.sh` uses the `node` on its `PATH` and starts `mission-control/server.mjs` from the repository it lies in. Tested: `with-env.sh` hands the settings file's values to the command it runs; `mission-control.sh` waits while its port answers and starts once it is free; `keep-running.sh`, with a stand-in `docker`, starts a stopped container named in `~/.achentic/keep-running.txt`, writes an alert file under `~/.achentic/alerts/` when it cannot, removes that file when the container runs again, and posts nothing itself. The repository holds an example of the list file with made-up container names.
4. A new `setup/bin/update-running-copy.sh` is the one step that is still needed from the Mac mini's old publishing script. In the repository it lies in: it refuses with exit 3 while any `orchestrator.mjs run` is active on the machine or the working tree has changes; it fetches the default branch; when that is ahead it writes the commit it is on to `~/.achentic/Achentic/running-copy-before`, moves forward by fast-forward only, restarts the service `com.achentic.mission-control` when one is loaded, and waits up to a minute for the page to answer on its port; when the page does not answer it goes back to the commit it was on, restarts once more and exits 1 saying so; when nothing is new it says so and exits 0. Tested with two scratch repositories, a stand-in `launchctl` and a stand-in for the page that can be made to stay silent.
5. `setup/bin/install-services.sh` writes four LaunchAgents for the logged-in user from templates kept beside it: mission control (kept alive, through `mission-control.sh`), the alerts watcher (kept alive, `orchestrator/alerts.mjs` through `with-env.sh`, label `com.achentic.notify-tickets` as today), the container keeper (every five minutes) and the login step (`startup.sh`). They point at this repository's scripts, carry the folder of `node` as found at install time on their `PATH`, and log under `~/Library/Logs` and `~/.achentic/`. No address is written into a plist: the watcher gets `ACHENTIC_MC_PUBLIC_URL` from the settings file. An existing plist that differs is left alone unless `--replace` is given, and is then kept as a dated copy first. It loads nothing itself and prints the `launchctl` commands, as `orchestrator/install-launchd.sh` does. A target folder can be given for the test, and each written file passes `plutil -lint` where `plutil` exists.
6. `setup/SETUP.md` says, in a section of its own, how the owner runs it: start a run with the launcher, keep it going with the keeper (with `AFTER` set to `update-running-copy.sh` for Achentic's own tickets), install the four services, and which settings are the owner's and where each is set (`ACHENTIC_PARALLEL=2` in the settings file, `ACHENTIC_MERGE=pr` remembered per project, `ACHENTIC_AUTO_MERGE=notes` by the launcher). Its part "Achentic as a project" starts runs with the launcher. It lists what a new machine needs that no repository holds: the Claude sign-in, the GitHub sign-in, the tokens and the alert address in `~/.achentic/env`, GitHub's "Allow auto-merge" and required checks on each default branch, and the monitoring containers with their accounts. `orchestrator/README.md`, "Schedule it on the Mac mini", points to that section.

### Part 2: every new project gets the standing rules
7. `template/CLAUDE.md` gains a section "The owner's standing rules" that holds, in the words of this repository's `CLAUDE.md`, the rules that apply inside an app: all work goes through tickets, tickets build side by side, one pull request per ticket that merges itself, routine steps are judged and reported instead of asked, an unattended run does not stop on a question, screens (clarity before decoration; phone, tablet and computer; before and after pictures), and no sound out loud. Its part on code gains one line: as simple as it can be, and take something away before adding something. Each rule stands once in the file. The template's own gates and its docs check still pass, and a project made by `sh setup/new-project.sh` holds the section.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 5, each failing without the change.
- In the report: the names (not the values) of everything the stand-in run received from the launcher, the keeper's log of one made-up night with a blocked ticket in it, and the four plists as written in a dry run.

## Known
- These are the scripts as they are on the Mac mini on 2026-12-21. In the repository's copies a comment says "the owner" and "this machine", not a name.

`run-tickets.sh`:

~~~sh
#!/bin/sh
# Runs every ready ticket of one project with this Mac mini's defaults.
#   usage: run-tickets.sh <path to the project's repository>
# Settings come from ~/.achentic/env (ACHENTIC_PARALLEL lives there). The base branch is the one the
# project's last run used; set ACHENTIC_BASE for a project's first run.
# Each project gets its own port range for tickets built side by side, so two projects can run at
# once (override with ACHENTIC_PORT_BASE). ACHENTIC_DAILY_CAP and ACHENTIC_MAX_PAUSES (how many 30-minute
# usage-limit pauses a run waits out before it ends) and ACHENTIC_GATES_MINUTES (how long the gates and the
# check may each take, ten by default) can be raised for one run the same way.
# Start it detached so it outlives the session:
#   nohup ~/.achentic/bin/run-tickets.sh ~/work/projects/Achentic >> ~/.achentic/Achentic/run-$(date +%F).log 2>&1 &
set -eu
repo="${1:-}"
[ -d "$repo" ] || { echo "usage: run-tickets.sh <path to the project's repository>" >&2; exit 2; }
exec env -i HOME="$HOME" USER="$USER" LOGNAME="$USER" SHELL=/bin/sh PATH="$PATH" LANG=en_US.UTF-8 \
  TMPDIR="$(getconf DARWIN_USER_TEMP_DIR)" ${ACHENTIC_BASE:+ACHENTIC_BASE="$ACHENTIC_BASE"} \
  ${ACHENTIC_DAILY_CAP:+ACHENTIC_DAILY_CAP="$ACHENTIC_DAILY_CAP"} \
  ${ACHENTIC_PORT_BASE:+ACHENTIC_PORT_BASE="$ACHENTIC_PORT_BASE"} \
  ${ACHENTIC_MAX_PAUSES:+ACHENTIC_MAX_PAUSES="$ACHENTIC_MAX_PAUSES"} \
  ${ACHENTIC_GATES_MINUTES:+ACHENTIC_GATES_MINUTES="$ACHENTIC_GATES_MINUTES"} sh -c '
    set -eu
    if [ -f "$HOME/.achentic/env" ]; then set -a; . "$HOME/.achentic/env"; set +a; fi
    unset ACHENTIC_DISCORD_WEBHOOK_URL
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
    cd "$HOME/work/Achentic"
    exec node orchestrator/orchestrator.mjs run --all --repo "$1"
  ' run-tickets "$repo"
~~~

`keep-tickets-running.sh`:

~~~sh
#!/bin/sh
# Keeps one project's tickets building while nobody is watching.
#   usage: keep-tickets-running.sh <path to the project's repository>
# Every few minutes: when no run is active for the project and a ticket could still be built, it
# starts run-tickets.sh again (a run ends by itself on the daily cap, on its pause limit, or on a
# round that merged nothing). A blocked ticket is put back in the queue once, on its own branch; one
# that was blocked only by the account's usage limit is put back up to six times.
# It ends when nothing is left to build, when runs keep ending at once, or after KEEP_HOURS
# (default 14). Then it writes <home>/night-done. It never pushes and never merges anything itself.
# If AFTER is set, that command is run once at the end, unless <home>/night-by-hand exists by then.
# Start it detached:
#   nohup ~/.achentic/bin/keep-tickets-running.sh ~/work/projects/Achentic >> ~/.achentic/Achentic/keeper.log 2>&1 &
set -u
repo="${1:?usage: keep-tickets-running.sh <path to the project repository>}"
app="$(basename "$repo")"
home="$HOME/.achentic/$app"
cap="${ACHENTIC_DAILY_CAP:-80}"
end=$(( $(date +%s) + ${KEEP_HOURS:-14} * 3600 ))
retried="$home/night-retried.txt"
limited="$home/night-limit-retried.txt"
: > "$retried"
: > "$limited"
rm -f "$home/night-done" "$home/night-by-hand"

say() { echo "$(date -u +%FT%TZ) keeper: $*"; }
orch() {
  env -i HOME="$HOME" USER="$USER" LOGNAME="$USER" SHELL=/bin/sh PATH="$PATH" LANG=en_US.UTF-8 \
    sh -c 'cd "$HOME/work/Achentic" && exec node orchestrator/orchestrator.mjs "$@"' orch "$@" --repo "$repo"
}
running() { pgrep -f "orchestrator.mjs run --all --repo $repo" >/dev/null 2>&1; }

quick=0
why="nothing is left to build"
while :; do
  if [ "$(date +%s)" -ge "$end" ]; then why="the time limit was reached"; break; fi
  if running; then sleep 120; continue; fi
  st="$(orch status 2>&1)"
  ready="$(printf '%s\n' "$st" | sed -n 's/^ready: //p')"
  paused="$(printf '%s\n' "$st" | grep -c ': resume on ')"
  inbox="$(ls "$home/inbox" 2>/dev/null | grep -c '\.md$')"
  for id in $(printf '%s\n' "$st" | sed -n 's/^\([A-Z][A-Z]*-[0-9][0-9]*\): blocked on .*/\1/p'); do
    if printf '%s\n' "$st" | grep "^$id: blocked on " | grep -qi "session limit\|usage limit\|hit your limit\|rate limit"; then
      # Blocked only because an agent's own run met the account's limit (the verifier's, until ACH-17 is live).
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
  if [ -z "$ready" ]; then say "status gave no answer: $(printf '%s' "$st" | tail -1)"; sleep 300; continue; fi
  if [ "$ready" = "none" ] && [ "$inbox" = 0 ]; then
    if [ "$paused" = 0 ]; then break; fi
    sleep 300
    continue
  fi
  say "starting a run (ready: $ready; paused: $paused; in the inbox: $inbox)"
  began=$(date +%s)
  ACHENTIC_DAILY_CAP="$cap" "$HOME/.achentic/bin/run-tickets.sh" "$repo" >> "$home/run-$(date +%F).log" 2>&1
  took=$(( $(date +%s) - began ))
  say "the run ended after ${took}s: $(grep ' run: ' "$home/orchestrator.log" | tail -1 | cut -c1-200)"
  if [ "$took" -lt 90 ]; then quick=$((quick + 1)); else quick=0; fi
  if [ "$quick" -ge 5 ]; then why="five runs in a row ended at once"; break; fi
  sleep 60
done
say "stopping: $why"
orch status 2>&1 | sed 's/^/  /'
echo "$why" > "$home/night-done"
if [ -n "${AFTER:-}" ]; then
  sleep "${AFTER_WAIT:-2700}"
  if [ -e "$home/night-by-hand" ]; then say "left to a person: night-by-hand exists"; else say "running: $AFTER"; sh -c "$AFTER"; fi
fi
~~~

`with-env.sh`:

~~~sh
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
~~~

`mission-control.sh`:

~~~sh
#!/bin/sh
# Started by the LaunchAgent com.achentic.mission-control (KeepAlive).
# Waits while another mission control already holds the port, so it never fights a copy started by hand.
set -eu
if [ -f "$HOME/.achentic/env" ]; then
  set -a
  . "$HOME/.achentic/env"
  set +a
fi
export ACHENTIC_MC_HOST="${ACHENTIC_MC_HOST:-0.0.0.0}"
export ACHENTIC_MC_PORT="${ACHENTIC_MC_PORT:-4400}"
while /usr/bin/nc -z 127.0.0.1 "$ACHENTIC_MC_PORT" >/dev/null 2>&1; do sleep 15; done
cd "$HOME/work/Achentic"
exec /opt/homebrew/bin/node mission-control/server.mjs
~~~

`keep-running.sh`:

~~~sh
#!/bin/sh
# Run every 5 minutes by the LaunchAgent com.achentic.keep-running.
# Docker Desktop does not bring containers back after it restarts, whatever their restart rule says
# (seen 2026-12-18: the monitoring containers stayed down for 19 hours). This starts the listed ones again.
# It posts nothing itself: a problem that needs the owner is written as an alert file in ~/.achentic/alerts/,
# and the Discord watcher (orchestrator/alerts.mjs) posts Down, and Back up when the file is removed.
# A container that is started again without trouble is only logged (the owner, 2026-12-21: blocks and merges only).
alerts="$HOME/.achentic/alerts"
log() { echo "$(date -u +%FT%TZ) $1"; }
raise() { mkdir -p "$alerts"; [ -f "$alerts/$1.txt" ] || { printf '%s\n%s\n' "$2" "$3" > "$alerts/$1.txt"; log "alert $1: $2"; }; }
clear_alert() { [ -f "$alerts/$1.txt" ] && { rm -f "$alerts/$1.txt"; log "alert $1: cleared"; }; return 0; }
rm -f "$HOME/.achentic/keep-running.docker-down"
if ! docker info >/dev/null 2>&1; then
  /usr/bin/open -ga Docker || true
  raise Docker "is not running on the Mac mini" "Trying to open Docker Desktop every 5 minutes."
  exit 0
fi
clear_alert Docker
grep -v '^#' "$HOME/.achentic/keep-running.txt" | while read -r name; do
  [ -n "$name" ] || continue
  state=$(docker inspect -f '{{.State.Running}}' "$name" 2>/dev/null) || { log "no container named $name"; continue; }
  if [ "$state" = "true" ]; then clear_alert "$name"; continue; fi
  if docker start "$name" >/dev/null 2>&1; then log "restarted a stopped container: $name"; clear_alert "$name"
  else raise "$name" "container stopped and could not be started" "docker start $name failed on the Mac mini."; fi
done
~~~

`startup.sh`:

~~~sh
#!/bin/sh
# Run once at login by com.achentic.startup: makes sure Docker Desktop and Tailscale are running.
# Opening an app that is already running does nothing.
/usr/bin/open -ga Docker || true
/usr/bin/open -ga Tailscale || true
~~~

- Do not ship the dated copies beside them, the old ticket notifier, or the publishing scripts. Since every ticket ships through its own pull request, the only part of the old publishing script still needed is step 4.
- Never run the real `launchctl`, `docker` or `open`, and never write to the real `~/Library/LaunchAgents` or `~/.achentic` while building or testing. Do not start mission control. After this ticket is merged a person points the machine's services at the repository's copies; that is not the builder's step.
- No address, host name, login or link of a real machine goes into any file. Examples use `example.test`.
- `scripts/gates.sh` cannot be edited and runs `orchestrator/test/*.test.mjs`, which is why the new tests live there.
- `CLAUDE.md` in this repository is protected from tickets and already holds the rules. If its section "The owner's standing rules" is missing when you start, stop and say so.
- ACH-32 adds a section on ticket size to `template/CLAUDE.md` and ACH-35 a line on versions. This ticket adds its own section and leaves theirs alone, whichever is there.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-36`. Do not push.
