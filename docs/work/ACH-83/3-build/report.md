# ACH-83 build report
Built from the ticket; the first attempt had committed nothing. Master is merged in, up to ACH-89.
## Changed
- A project with `achentic.json` `{"round":"github"}` and pull requests runs only the quick line, opens a draft, starts the
  judge beside GitHub's tests, and merges itself only the exact green commit the judge's pass covers (`rounds.mjs`, `ship.mjs`).
  This repository gets that file, so it moves to GitHub at the first ticket after this one is released.
- Role files, ticket templates and form, the two sensors and `template/AGENTS.md` say what to run. Removed: the judge's gate
  run, the old-program folder lookup, the advice to run the whole check. New settings: `ACHENTIC_ROUND`, `_QUICK`, `_STOP_LIMIT_MS`.
- Verdict 1: only a clear refusal blocks; the builder hears the judge beside a failed test.
- Verdict 2: a half-done close and reopen is finished later; a passed ticket waiting for the owner is watched; a local merge
  runs the gates again only when the merged code is not what passed (nine tests now hold such a merge open through the check).
- Verdict 3: slow tests are read from Node 22's log (TAP) too, with the last lines if it names none; green needs a GitHub
  Actions run, not only another service's check; a running second round is not ignored.
- Verdict 4: a clash is not "never started"; a paused or stopped judge reuses the commit and round sent (a stop had lost
  the round); a replaced draft drops the old reopen. Judge x GitHub table in the design note, with tests for its gaps.
- Verdict 5: rounds were recorded at a look and kept inside the ticket, so pushes and owner actions lost lines and causes were
  wrong. They are recorded at each push, in the state store, which removes the code that carried them around.
- With ACH-85: a ticket cancelled while the judge works closes its draft and deletes its branch.
- Merged with ACH-86 and ACH-79: a pause keeps the proven commit; the guide pages written after the judge are part of it; the
  judge runs no tests; a red GitHub test is one of the three noes; new code from main is judged again.
## Proof
- Before ACH-79 was merged, every test file: 1,033 tests, 0 failed. After ACH-84, the files covering the change, with
  `private-names`: 596 tests, 0 failed, and `drive.mjs all`: 41 passed. ACH-89 then: its 22 tests pass.
- No test removed. Times the judge measured, full round in the sandbox: master 485 s (991 tests); this branch 655 s and 541 s.
- `parallel.test.mjs` processor time: 54.6 + 165.2 s system before, 35.8 + 88.3 after; git starts 5,182 to 4,898.
- `rounds.test.mjs` (fake Claude and `gh`): done-checks 1-9, 11-13 (clashes since verdict 4), findings committed failing first. The slow-test list is
  tested on logs the runner writes; `rounds`, `proc`, `private-names` pass on Node 22.24.0 (47 of 47).
- Speed-dependent tests: `grep` for elapsed-time assertions and limits under 10 s in the four test folders. Fixed `waits`,
  `check`, `memory`, `scratch`, `stop 2`. Left: limits meant to run out, one 8 s hang in `waits`. Sleeps were not searched.
## Gates and failures
`gates.sh quick` passed. On the ACH-79 merge 17 tests failed: a `signal` argument landed in the judge's second look; removed.
## Not done or not verified
- Whether a full round is as fast as before (done-check 10) is for whoever releases, outside the sandbox. `ps` cannot run here.
- Done-check 2: the security checks' ticket is not in. Done-check 8: with `docs/ADR.md` on the branch (here, until
  `move-records`) the records start the tests a second time.
- A pull request the owner merges by hand at GitHub while its ticket waits for a yes keeps showing as waiting.
- Nothing ran at the real GitHub: no real ticket, rounds, times or pull request. Which answers count as a refusal is a list.
- The browser check (also at a local merge), `release`, and a local merge of changed code still run on the machine.
- `CLAUDE.md` (pull request of its own) still asks for all tests on the machine, against the builder's file.
