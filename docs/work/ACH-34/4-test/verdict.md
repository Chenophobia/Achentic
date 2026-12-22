All checks complete. No stray processes. Here is my verdict.

---

# Independent verdict — ACH-34 (no waiting for the round)

**Goal (restated):** a run starts the next ready ticket the moment a builder's slot frees, and opens/merges a passing ticket as soon as its verdict is in, instead of holding free slots and passed work until the slowest ticket of a fixed round finishes.

## What I ran

- `sh scripts/gates.sh` → **green**, 347 tests pass, `gates: ok` (includes the no-comments and dead-code gates).
- `node --test orchestrator/test/parallel.test.mjs orchestrator/test/ship.test.mjs` → **36 pass, 0 fail**, stable.
- Read the orchestrator's own check at `.verify-evidence/orchestrator-check.txt` (headless Chrome can't run in the sandbox) → `drive: 42 flow(s) passed`, `exit 0`.
- Read `git diff master...HEAD` in full: `pipeline.mjs`, both test files, `orchestrator/README.md`, design note, build report.
- Checked for stray processes → none left.

## What I found

The change is well-matched to the ticket. `handleTogether` (a `Promise.all` barrier that landed tickets in start order after the whole batch settled) is replaced by `fleetBuild`: a pool that admits whatever `roomLeft()` permits the instant a slot frees, lands each ticket the moment its own build settles via `Promise.race`, then refills. Two background tickers drive refills — the existing PR watcher (now also refilling after each sync) and a new once-a-minute queue drainer — both built on a single extracted `ticker(nextDelayMs, task)` rather than duplicated timer code. A `filling`/`pending` guard serializes overlapping refills; since the guard is held across every `await` in `fillOnce` and Node is single-threaded, the same id cannot be admitted twice (design risk #2 is genuinely covered).

The done-check prescribes the proof vehicle itself: *"New tests go in the orchestrator's pipeline tests, with stand-in agents that can be made slow."* I verified each done-check against the test that encodes it and ran them live:

1. Free slot fills at once → T-3 starts before T-2's `waitMs:500` build finishes. Holds.
2. Inbox drained ≥ once/min mid-build → an idea dropped mid-build starts from the periodic drain alone, before T-1 finishes. Holds.
3. Passed ticket doesn't wait → T-1 merges while T-2 still builds. Holds.
4. Dependency met mid-build → `003-next` becomes ready and starts beside `002-other` when `001-thing` merges mid-run (ship.test). Holds.
5. Limits hold → daily-cap test stops the 3rd admission (`roomLeft` folds in `dailyCap - startedToday()`); account-limit pause admits nothing further; the `room <= 1` path in `runOnce` is untouched, so one-at-a-time is byte-for-byte as before. Holds.
6. Fresh port range mid-run → `nextSlotIndex` reuses the lowest free slot; T-3 correctly gets 4510 after T-1 (slot 0) frees. Holds.
7. Run ends when idle; log wordings preserved → `started`/`attempt N · verdict`/`merged` wordings are asserted unchanged; `summary` counts every outcome. Holds.

**Subtract-before-add is real:** `handleTogether`, its `started` array, and the start-order landing loop are deleted; `summary`'s dead `refused` parameter is gone; the duplicated timer collapses into one `ticker`. No code added beside the old shape — the old shape is removed. No near-duplicates. No escape hatches (plain `.mjs`, only `??` defaults added, no `any`/assertions/comments). The notes match the code. `README.md` was rewritten in both the parallel section (steps 5/7/8) and the PR section to drop the old "landed one at a time… waits for the next round" language — accurate to the new behavior.

## What I could not check

- The keeper's stop signal (done-check 8): ACH-36 does not exist in this repo yet, so I could not exercise a real SIGTERM. The report discloses this honestly; it is proven only as "every builder lands and its checkout is cleaned up regardless of finish order," which the opposite-order test confirms.
- The live browser flows: run by the orchestrator outside the sandbox (evidence file read, all 42 green).
- Real wall-clock timing beyond what the slow-agent fakes simulate.
- `scripts/docs-standard.json` is absent, so there is no separate documentation-writer note to review.

```
CHECK done-check 1: PASS - the slot-fill test shows T-3 start before T-2's deliberately slow build finishes.
CHECK done-check 2: PASS - the once-a-minute drain test starts an inbox idea mid-build before any slot frees.
CHECK done-check 3: PASS - the passed ticket T-1 merges while its slower sibling T-2 is still building.
CHECK done-check 4: PASS - a dependency merging mid-run unblocks 003-next, which starts beside 002-other.
CHECK done-check 5: PASS - daily-cap and account-pause tests block new admissions, and the room<=1 path is unchanged.
CHECK done-check 6: PASS - a mid-run ticket reuses the freed slot's port range (4510) that no building ticket holds.
CHECK done-check 7: PASS - the run drains then ends, and the per-ticket log wordings asserted by the tests are preserved.
CHECK done-check 8: N/A - the keeper's stop signal (ACH-36) is not in this repo; cleanup-regardless-of-order is proven, SIGTERM is not.
CHECK typing: PASS - plain .mjs with only nullish-coalescing defaults added, no any, assertion, non-null or ts-ignore.
CHECK comments: PASS - the diff adds no comment to any JavaScript.
CHECK subtract: PASS - handleTogether, its started array, the start-order landing loop and the dead refused param are removed, and the duplicated timer became one shared ticker.
CHECK lean: PASS - no near-duplicate added and the old round shape is replaced, not left beside the new pool.
CHECK notes: PASS - the design note and report describe the pool, the shared ticker and the filling/pending guard exactly as the code implements them.
CHECK docs: N/A - the repository has no scripts/docs-standard.json.
```

VERDICT: PASS
