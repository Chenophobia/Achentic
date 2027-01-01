# ACH-83 build report
Built from the ticket; the first attempt had committed nothing. Master is merged in.
## Since the last verdict
Judged commit: `df6a273`.
- Guide pages reached main without the gates in a project that merges on the machine: fixed. The mark of what passed moves past
  the pages only where GitHub tests them, and a changed `CHANGELOG.md` runs the gates again. Three tests fail without it.
- The ACH-89 ticket file would have come back to master: removed.
- Report had no such section: added.
- Notes left as they are: "merge" after a round was cancelled twice only blocks again; a red test the builder commits nothing for
  uses up the tries on one result; `sentFor` and `sentBefore` are alike.
## Changed
- A project with `achentic.json` `{"round":"github"}` and pull requests runs only the quick line, opens a draft, starts the
  judge beside GitHub's tests, and merges itself only the exact green commit the judge's pass covers (`rounds.mjs`, `ship.mjs`).
  This repository gets that file, so it moves to GitHub at the first ticket after this one is released.
- Every push has a round in the log. Cancelled, timed-out or silent rounds start once more; only a clear refusal blocks.
- Role files, ticket templates and form, the two sensors and `template/AGENTS.md` say what to run. Removed: the judge's gate
  run, the old-program folder lookup, the advice to run the whole check. New settings: `ACHENTIC_ROUND`, `_QUICK`, `_STOP_LIMIT_MS`.
- A local merge runs the gates again only when the merged code is not what passed them.
## Proof
- Before ACH-79 was merged, every test file: 1,033 tests, 0 failed. Since, only the files covering each change:
  this round 326 tests of merges, guide pages, rounds and `private-names`, 0 failed; `drive.mjs all`: 41 passed.
- No test removed. Times the judge measured, full round in the sandbox: master 485 s (991 tests); this branch 655 s and 541 s.
- `parallel.test.mjs` processor time: 54.6 + 165.2 s system before, 35.8 + 88.3 after; git starts 5,182 to 4,898.
- `rounds.test.mjs` (fake Claude and `gh`): done-checks 1-9, 11-13. The slow-test list is tested on logs the runner writes.
- Speed-dependent tests: `grep` for elapsed-time assertions and limits under 10 s in the four test folders. Fixed `waits`,
  `check`, `memory`, `scratch`, `stop 2`. Left: limits meant to run out, one 8 s hang in `waits`. Sleeps were not searched.
## Gates and failures
`gates.sh quick` passed. A new readme test first passed nothing on: the docs check dropped its page; it now edits a line in place.
## Not done or not verified
- Whether a full round is as fast as before (done-check 10) is for whoever releases, outside the sandbox. `ps` cannot run here.
- Done-check 2: the security checks' ticket is not in. Done-check 8: with `docs/ADR.md` on the branch (here, until
  `move-records`) the records start the tests a second time. A machine project with new guide pages runs the gates twice.
- A pull request the owner merges by hand at GitHub while its ticket waits for a yes keeps showing as waiting.
- Nothing ran at the real GitHub: no real ticket, rounds, times or pull request. Which answers count as a refusal is a list.
- `CLAUDE.md` (pull request of its own) still asks for all tests on the machine, against the builder's file.
