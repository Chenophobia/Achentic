# ACH-61 report: tests wait for events, not for milliseconds

## Changed
- A fake build now ends on the event its test is about (`until`, which also takes "the log says X"), or the test acts once the build has started. Tests only; the orchestrator is untouched.
- 16 tests: 3 in `ship`, 9 in `parallel`, 3 in `check-request`, 1 in `arena`.
- `fake-claude.mjs`: the hold moved after the step's writes; `meet` counts processes. `prs.json` is now replaced in one step, so a poll never reads half a file.

## Removed or simplified
`said()` in `parallel.test`, the second copy of `waitFor`, four `setTimeout` calls, the arena test's span arithmetic, two 300 ms research waits.

## Proof (`proof.py`; output in `proof-*.txt`)
- Behaviour switched off: all 16 changed tests fail.
- Forced timing, old tests: 15 of 16 fail (slow git, slow first ticket, late periodic look, slow request poll, late researcher). New tests: all pass, also with the GitHub change 3 s late.
- The one the old version did not fail: "dependency merges ... starts beside it". It asserted no order, so timing could only hollow it out; it now holds the slow build until the dependent has started.
- The change-at-once case of the first test is the test as written; it passed in every loaded run.
- Two new tests of mine first passed with the behaviour off (arena: a skipped arena still reaches review; abort: the note is written either way). Both fixed, and both fail now.
- Gates: see below. Old code under load: 2 of 2 runs failed the same two tests (370 s, 378 s).
- One quiet run: 254.4 s before, 254.7 s after.

## Ten runs with all 10 cores busy (`under-load.sh`)
All ten on commit c14c596 passed 744 of 744, none cancelled. Seconds: 382, 384, 382, 382, 385, 384, 386, 385, 381, 383.

## Other fixed waits, left, and why each is safe
- `parallel` "finish in the opposite order" (300, 100 ms): asserts nothing about order.
- `check-request` "nothing is requested for the verifier" (600 ms): expects nothing to happen.
- `preview-script` 600 ms, `development` two 1 s sleeps: expect nothing to change.
- `proc` 300 ms: the processes are alive from the spawn on. `lock` 15 ms rendezvous: a late worker only weakens the contest.
- `release` 6 s slow app: asserts no version is shown, and the late answer names none.
- `preview-wait` 0 ms flushes and `temp` 1 ms throw: no clock is raced.
- `update-running-copy` `WAIT_SECONDS=1`: a count of tries, against a page that never answers.
- `keep-tickets-running` `runSleepMs`: only how long the stand-in runs; its limits are 0, 90 and 999 s.

## Gate failures
None: `sh scripts/gates.sh` passed on the final code, 744 of 744, 255.7 s (`gates.txt`). Loaded runs are in `load-results.txt`.

## Not verified
- Short time limits that are not waits remain: `check.test` 200 ms, `scratch` 500 ms, `check-request` 300 ms, `development` 1.8 s to start, `release` 3 s to go live. They passed every loaded run; a busier machine could still exceed them.
- Forced timing is simulated. No run on another machine or on Linux.
