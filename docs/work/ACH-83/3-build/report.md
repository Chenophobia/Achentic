# ACH-83 build report

The earlier attempt had committed nothing: the branch was at master. Built from the ticket; master with ACH-81 is merged in.

## Changed
- Speed (watcher's note, first commits): on a Mac the program list is `ps`'s and `lsof` is asked only about programs that can
  matter; the wait loop looks every 250 ms, not 50; the real `git`; `parallel.test.mjs` copies its example repositories.
- A project with `achentic.json` `{"round":"github"}` and pull requests runs only the quick line, opens a draft, starts the
  judge beside GitHub's tests, and merges itself only the exact green commit the judge's pass covers (`rounds.mjs`, `ship.mjs`).
- Builder, code helper and judge files, both ticket templates and `template/CLAUDE.md` say what to run. This repository gets
  `achentic.json`, so it moves to GitHub at the first ticket after this one is released.
- New settings: `ACHENTIC_ROUND`, `ACHENTIC_QUICK`, `ACHENTIC_STOP_LIMIT_MS` (the 8 s that `stop 2` depended on).
- Removed: the folder lookup of "what ran before", the judge's gate run, the advice to run the whole check.

## Proof
- All tests in four parts: 331 + 312 + 307 + 58 = 1,008, 0 failed. After the review fixes only the files covering them were rerun.
- `rounds.test.mjs`, 17 tests, fake Claude and fake `gh`: done-checks 1-9, 11 and 12. `proc.test.mjs`: the new lookup.
- `parallel.test.mjs` processor time, busy machine: 54.6 s + 165.2 s system before, 35.8 + 88.3 after; git starts 5,182 to 4,898.
- Flaky tests: searched tests for elapsed-time assertions and small `TimeoutMs` values; fixed `waits`, `stop 2`, one in
  `check`, one in `memory`. `stop 2` fails with a 1.5 s limit (the inferred cause). Left: 300 ms and 500 ms limits that are
  meant to run out, and two 8 s hanging checks in `waits.test.mjs`.
- A second model attacked the merge proof; its five findings are fixed, each but the stale-main and try-limit ones with a test.

- `drive.mjs all` through the orchestrator, on the final code: 41 flows passed.

## Gates and failures
`gates.sh quick` passed. New tests failed while being written (wrong log field, quoting, an error matched on its last 3 lines); fixed.

## Not done or not verified
- Done-check 10 is not met as far as I know: no full round was timed (asked not to), and the fixed waits were not replaced by a clock.
- Done-check 2: the security checks' ticket is not in, so only the quick line runs before the push.
- Done-check 8 holds where records are kept outside the branch. With `docs/ADR.md` on the branch (here, until `move-records`)
  the records start the tests a second time; the merge waits for them.
- Nothing ran at the real GitHub: no real ticket, no rounds and times, no real pull request. The `ps` path cannot run in the sandbox.
- The project's own check (browser drive) still runs on the machine: I read "all tests" as the test round.
- A program older than the ticket that only later moves into its folder is no longer ended.
- `release` and local merges still run the gates on the machine.
- `CLAUDE.md` (pull request of its own): "Run all of them once when the change is finished" and "Done means `sh scripts/gates.sh`
  exits 0" now contradict the builder's file.
