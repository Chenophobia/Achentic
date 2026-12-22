# Build report: ACH-38

## What changed and why
A failed gate/check/pull-request-check finding now leads with the failing lines
(`finding()` in proc.mjs), not the last 60 lines that may hold only passing noise. A
builder can also ask for the declared check to run while it still works, up to six
times a try, by writing `.verify-evidence/check-request`; the orchestrator answers
within 300ms via a watcher racing the builder's own run (`attemptOnce` in
pipeline.mjs), so a page ticket no longer burns a whole retry per look at the page.

## Removed or simplified
`relevantLines`, `parseLogLine`, `tapBlock` and their regexes in ship.mjs are gone,
replaced by the one `finding()` next to `tail()` in proc.mjs, used by gates, the check
and a pull request's failed check alike (three call sites down to one).

## How I proved it
`sh scripts/gates.sh`: green, 354 of 354 (up from 341). New `finding.test.mjs` covers
the ticket's done-check steps 1-5 directly. New `check-request.test.mjs` drives the
watcher through `runOnce`, using `fake-claude.mjs` (grew a `requests` field: write a
request, busy-wait for its result, no real model call): a request answered mid-build
and logged with start/end lines and an exit code; empty/one-word/malformed content; the
sixth answered and the seventh refused; a timed-out request; one ended early by the
builder finishing, with the post-build check still running after; nothing requested
with no declared check. Each was checked to fail pre-change.

## Gate failures and how I resolved them
One existing test, `ship.test.mjs`'s TAP-log test, started failing: it assumed `# fail
1` never leads a block, true only under the old case-sensitive `MARK` regex, not the
ticket's own case-insensitive one (`# fail 1` isn't the `0 failed` it excludes). I moved
the assertion to what the name promises — hundreds of `ok` lines stay out.

## What I could not verify
The sandbox cannot start a real `claude -p` builder, so the shell line given to it is
read but never run by a real session; `fake-claude.mjs` only exercises the
orchestrator's half, and whether a check script's grandchildren always die with the
process-group kill the timeout path relies on is untested beyond the `sleep` scripts
here. `docs/05-unverified.md` records this in full.

Playbook followed: Feature, from pstack's poteto-mode.
