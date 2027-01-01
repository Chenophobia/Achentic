# ACH-83 build report

Built from the ticket; the first attempt had committed nothing. Master is merged in, with the stage 1 ticket texts. Every test
file was run before their new rule that the machine runs only what covers the change arrived.
## Changed
- A project with `achentic.json` `{"round":"github"}` and pull requests runs only the quick line, opens a draft, starts the
  judge beside GitHub's tests, and merges itself only the exact green commit the judge's pass covers (`rounds.mjs`, `ship.mjs`).
  This repository gets that file, so it moves to GitHub at the first ticket after this one is released.
- Builder, code helper and judge files, both ticket templates, the ticket form, the two sensors and `template/CLAUDE.md` say what to run.
- Speed (watcher's notes): fewer `lsof` questions, the real `git`, copied examples; a half-done step on `stop` tests was taken back.
- New settings: `ACHENTIC_ROUND`, `ACHENTIC_QUICK`, `ACHENTIC_STOP_LIMIT_MS`.
- After the first no: only a clear refusal blocks; a left round gets its log line; the builder hears the judge beside a failed test.
- After the second: a close and reopen that fails halfway is finished later; a passed ticket waiting for the owner is watched and a
  failed test sends it back (`run --all` waits); a local merge runs the gates again only when the merged code is not what passed.
- Six tests in `parallel.test.mjs` and three in `stop.test.mjs` held a merge open through the gates; they now use the check.
- Merge with ACH-86: a ticket the owner pauses keeps its round, judged commit and try limit, so Resume calls no second judge.
- Removed: the folder lookup of "what ran before", the judge's gate run, the advice to run the whole check.
## Proof
- Every test file on the merged code, in three parts on a busy machine: 291 + 530 + 212 = 1,033 tests, 0 failed (344, 779, 330 s).
- No test removed (no `test(` line gone against master). Two have more slack and check the same: `memory` (git sleeps 5 s, limit
  4 s) and `check` (limit 1.5 s, check sleeps 60 s).
- Times measured by the judge, full round in the sandbox: master 485 s for 991 tests; this branch then 655 s, and 541 s quieter.
- Measured here, `parallel.test.mjs` processor time: 54.6 s + 165.2 s system before, 35.8 + 88.3 after; git starts 5,182 to 4,898.
- `rounds.test.mjs`, 23 tests, fake Claude and fake `gh`: done-checks 1-9, 11-13. The four tests for the judge's findings were
  committed failing first. The pause test fails without the fields it guards. `proc.test.mjs`: the new lookup.
- Flaky tests: searched for elapsed-time assertions and small `TimeoutMs` values; fixed `waits`, `stop 2`, `check`, `memory`.
- `drive.mjs all` on the merged code: 40 of 41. `pages` did not load within 15 s at 390 on the busy machine; alone it passed.

## Gates and failures
`gates.sh quick` passed. Tests failed while being written (log field, quoting, an error matched on 3 lines); fixed.

## Not done or not verified
- Whether a full round is as fast as before (done-check 10) is for whoever releases, outside the sandbox. `ps` cannot run here.
- Done-check 2: the security checks' ticket is not in, so only the quick line runs before the push.
- Done-check 8 holds where records are kept outside the branch. With `docs/ADR.md` on the branch (here, until `move-records`)
  the records start the tests a second time; the merge waits for them.
- Nothing ran at the real GitHub: no real ticket, rounds, times or pull request. Which answers count as a refusal is a list.
- The browser check (also at a local merge), `release`, and a local merge of changed code still run on the machine.
- A program older than the ticket that only later moves into its folder is no longer ended.
- `CLAUDE.md` (pull request of its own): "Run all of them once when the change is finished" and "Done means `sh scripts/gates.sh`
  exits 0" contradict the builder's file.
