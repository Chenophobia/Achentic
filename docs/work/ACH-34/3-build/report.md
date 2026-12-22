# ACH-34: report

## What changed
`orchestrator/lib/pipeline.mjs`: `handleTogether` is replaced by `fleetBuild`, a
pool that admits whatever `roomLeft()` allows the moment a slot frees, lands each
ticket the instant its own build settles (`Promise.race`, not `Promise.all`), and
only then frees its slot. Two background tickers run throughout: the existing
pull-request watcher (now also triggers a refill after every sync) and a new one
that drains the inbox/decisions and refills at least once a minute. A
`filling`/`pending` guard stops two overlapping refills from double-admitting.

## Removed or simplified
`handleTogether`'s "build all, then land all in start order" shape and its
`started` array are gone. `watchMerging`'s timer became a shared
`ticker(nextDelayMs, task)`. `summary`'s dead `refused` parameter was dropped.

## Proof
`sh scripts/gates.sh`: green, 347 tests, no comments. Seven new/changed tests,
each failing before the fix: a third ticket starting beside a still-slow second
one; the inbox drained purely by the once-a-minute ticker; a passed ticket
merging while its sibling still builds; a dependency merging mid-build
unblocking a third ticket (`ship.test.mjs`); the daily cap and an account-limit
pause both stopping new admissions mid-fleet; a reused port range mid-run;
cleanup for every ticket regardless of finish order. Three pre-existing tests
assumed start-order landing and flaked under completion order; pinned with
`waitMs` (`ship.test.mjs`'s own idiom), stable across repeats since.

An independent two-axis review caught: the "place frees" trigger not draining
the inbox (fixed, folded into `fillOnce`); the `filling` guard dropping a
concurrent refill instead of re-running (`pending` flag added); a dead `refused`
param; a misleading `delayMs` name; `README.md` still documenting the old
round-barrier behavior in two places (rewritten).

## Not verified
The keeper's stop signal (ACH-36) doesn't exist yet in this repo, so item 8 is
proven only as "every builder lands and is cleaned up regardless of finish
order", not against an actual SIGTERM. Timing beyond what the fakes simulate is
not exercised. Playbook followed: Feature.
