# ACH-10: report

## What changed
New `orchestrator/lib/limits.mjs`, `nextLimitReset(message, nowMs)`: parses a limit message for a
named reset time and zone, returns one minute past its next occurrence, or `undefined` if unparseable
or over six hours off. `state.mjs`'s `openState(dir, { now })` takes an injectable clock, used by every
date it writes and exposed as `state.now()`; it gained `writeWaiting`/`clearWaiting` for
`waiting.json`. In `pipeline.mjs`: `settle`'s pause branch uses `nextLimitReset` for `notBefore` and
names it in the notify text; `handle`/`handleTogether` skip `countStart()` on a continuation; `runAll`
sleeps to the earliest resuming ticket's `notBefore`, gains a second wait for a cap-reached `"skipped"`
round (sleeps to the next local midnight), writes/clears `waiting.json` around both and on entry, and
names the reason in the terminal result once `ACHENTIC_MAX_PAUSES` is spent. `README.md`'s settings
table and "Running unattended" section describe all of this.

## Removed or simplified
`runAll`'s flat `sleep((config.pauseMs ?? 0) + 1000)` guess is gone; it reads the real `notBefore`
instead, so `pauseMs` means one thing (the fallback), not two.

## How this was proved
`limits.test.mjs`: 6 unit tests, including the ticket's own worked example (22:26 Lisbon → 01:31 next
day), its three other named messages, and the six-hour boundary both sides.
`unattended.test.mjs`: 5 new or changed tests for steps 1 (a cap of 2 proves a limit-pause
continuation does not spend a start), 4 and 7 (the cap wait reaches next day then builds, and gives up
once `maxPauses` is spent, named in the result string), 5 and 6 (`waiting.json`'s fields during both
waits, a stale one from a killed run not surviving the next `run --all`, `state.lock()` free inside the
wait), and 9 (the logged notice names the continue time). Steps 2, 3, 8, 10 ride along in the same
tests. `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs
mission-control/test/*.test.mjs`: 187 pass (165 before). `sh scripts/gates.sh`: ok, no gate failures.

## What was not verified
Not run against a real builder or a real multi-hour wait; the test's own clock and mock `claude` stand
in for both. The zone-offset lookup can be off by the DST amount inside the hour a zone's clocks
change, which none of the ticket's messages do. `mission-control` does not yet read `waiting.json` or
show a stopped run; the ticket names that as later work.

## Playbook
Followed the **feature** playbook under `/pstack:poteto-mode`: code-coupled, single-owner work, one
clock through three already-tightly-coupled files in strict sequence, matching ACH-7's precedent for
the carve-out. I wrote this directly rather than delegating per step 4, in that carve-out's spirit.
