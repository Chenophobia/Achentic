# ACH-75 report

## What changed and why
The main loop of `fleetBuild` raced a list of ticket promises fixed when the wait began, so a ticket
added during the wait kept its place after it ended. The wait now also ends when a ticket is added,
and the loop goes round with the new list (`orchestrator/lib/pipeline.mjs`).

## Removed or simplified
Nothing: the empty-pool sleep and the `checking` entry in the race each cover a case of their own.

## Proof
`sh scripts/gates.sh`: exit 0, `gates: ok`, 897 tests, 0 failed. `drive.mjs all`: `drive: 73 flow(s) passed`.
Tests in `orchestrator/test/parallel.test.mjs`, each run alone, before then after the change:

| Test | Steps | Before | After |
| --- | --- | --- | --- |
| when a ticket that joined later merges, the next one starts | 1, 3, 5 | fail: `never saw APP-3 starting while T-1 is still being built` | pass |
| the next one also starts when it is blocked | 2, 3 | fail: same message | pass |
| the next one also starts when it is left for the owner's review | 2, 3 | fail: same message | pass |
| after it pauses for the account's limit, nothing new starts | 2 | pass | pass |
| a ticket that joined later merges while the older one is built | 4 | pass | pass |

## Gate failures
None.

## Could not verify
- A real run with real agents. A run already going keeps the old loop until it ends.
- When a test in this file fails, its run keeps going and shares `FAKE_PLAN` with the next test, so
  later failures in the same process can be false. This was so before; run such a test alone.
