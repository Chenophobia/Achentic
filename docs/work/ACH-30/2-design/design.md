# ACH-30 design

## Found
`syncMerging` runs once at the top of `runOnce`. Its guard (clean, on base) skips the *whole* loop when
the repo is busy, which it is for the entire single-ticket build and the worktree land phase, so a failed
check or closed pull request is invisible until the next round, up to an hour later. `failureDetail`
always takes a blind last-60-lines tail. `runAll`'s merging-wait spends `ACHENTIC_MAX_PAUSES` on every
30s poll. `land` labels a successful `shipTicket` "merged" even when it only opened the pull request.

## Shapes considered, and the one chosen
A second process polling GitHub was rejected: two writers to the same state/repo need the coordination the
lock already exists to avoid. Instead, split `reconcile` by whether a branch touches the checkout. CLOSED
and a failed check only call `state.setTicket`, so they run every tick regardless. MERGED and DIRTY touch
git, so they only run when the repo is clean and on base, computed once per `syncMerging` call.
`watchMerging` (pipeline.mjs) chains `setTimeout` to `syncMerging` at `pollDelay` (30s, 5 min after `gh`
fails) around only the build phase: `handle()` alone, or `Promise.all(buildInTree)` alone inside
`handleTogether`, never the land phase. In single-ticket mode the repo sits on the ticket's branch the
whole time, so git-touching branches never fire there; settling waits for the round to end, as asked. In
worktree mode the main repo stays on base throughout, so ticks there settle for real. Stopping the watcher
is `async` and awaits any in-flight tick first, closing a race against `land()`. `failureDetail` now parses
`<job>\t<step>\t<timestamp> <text>` lines, keeps TAP `not ok` blocks and five lines either side of a line
holding `error`/`FAIL`, capped at 120, job name as header; falls back to the old tail when nothing matches.
The merging-wait budget is `config.prWaitMs` (`ACHENTIC_PR_WAIT_MINUTES`, 60), read from the oldest
unchanged `updatedAt` among merging tickets, not `maxPauses`.

## Files
`ship.mjs`, `pipeline.mjs`, `orchestrator.mjs`, `test/fake-gh.mjs` (call timestamps), `test/ship.test.mjs`, `README.md`, `docs/05-unverified.md`.

## Risks
The watcher is safe only because nothing else touches the main repo during its window; a future change
doing git work during `handle()`/`buildInTree` must account for a concurrent tick. Concurrency tests use
small `config.prPollMs` overrides and real `waitMs` sleeps; margins are generous but not CI-proof.

## Removed or simplified
Deleted the all-or-nothing clean/on-base guard; each branch now checks only what it needs, less code, and
one fewer log line spamming every 30s of a build. The merging-wait branch drops its `pauses` bookkeeping
for reading tickets' own `updatedAt`, one fewer thing to keep in sync.
