# ACH-30 report

## What changed and why
`orchestrator/lib/ship.mjs`: `reconcile` takes a `safe` flag; CLOSED and a failed check always run,
MERGED and DIRTY/CONFLICTING only when `syncMerging` finds the checkout clean and on base. `pollDelay` is
exported (30s, 5 min after `gh` fails, both configurable). `failureDetail` now extracts TAP `not ok`
blocks and lines around "error"/"FAIL" (120 lines, job name header), falling back to the old 60-line tail.
`orchestrator/lib/pipeline.mjs`: `watchMerging`/`buildRound` poll `syncMerging` on a `setTimeout` chain
around the build phase only (`handle()`, or the worktree `Promise.all`), stopped with an `async` function
that awaits any in-flight tick before the land phase starts. `runAll`'s merging-wait reads
`config.prWaitMs` against the oldest `updatedAt` among waiting tickets instead of spending
`ACHENTIC_MAX_PAUSES`. `land`'s notice distinguishes "opened" from "merged". `orchestrator.mjs` reads
`ACHENTIC_PR_WAIT_MINUTES` (60 default). `README.md` and `docs/05-unverified.md` describe all of this,
including that starting a freed ticket mid-round is explicitly not part of this ticket.

## Removed or simplified
The all-or-nothing clean/on-base guard in `syncMerging` is gone; each outcome now checks only what it
needs, one fewer log line per poll tick during a build. The merging-wait branch in `runAll` drops its
`pauses` increment for reading tickets' own `updatedAt`, one fewer counter to keep in sync with `maxPauses`.

## How I proved it
`sh scripts/gates.sh`, green: 334 of 334 tests. New `ship.test.mjs` tests cover the done-check directly: a
failed check and a closed pull request on two merging tickets both land while a third ticket's own build
still runs; a GitHub merge settles mid-build in worktree mode since the main checkout stays idle; the
TAP-log extraction example from the ticket, byte for byte; the `ACHENTIC_PR_WAIT_MINUTES` budget ending a
run after no change, separate from `ACHENTIC_MAX_PAUSES`; 20 waits of 30s not ending a run with
`maxPauses: 2`. Checked these fail without the change by stashing the three source files back to their
pre-change state, keeping the test edits: the whole file then fails to import (`pollDelay` is new).

## Gate failures and how I resolved them
Two new concurrency tests first failed, for test-authoring reasons, not product bugs: one set
`config.parallel: 2` from round one, so both tickets built over one shared plan array and raced each
other's steps; fixed by filing the second ticket only after the first had shipped, so each worktree round
built one ticket alone. Both also asserted the wrong round result — with `merge: "pr"` and auto-merge on,
a passing ticket always ships its own pull request, so the result is "merging", not "review"; fixed.

## Not verified
Nothing against real GitHub (sandboxed to localhost and npm): poll margins against real check latency, and
whether a real Actions log matches the parser's shape or only hits the plain fallback. See `docs/05-unverified.md`.
