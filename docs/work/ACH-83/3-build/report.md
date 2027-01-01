# ACH-83 build report

Built from the ticket; the first attempt had committed nothing. Master is merged in, up to ACH-79.
## Changed
- A project with `achentic.json` `{"round":"github"}` and pull requests runs only the quick line, opens a draft, starts the
  judge beside GitHub's tests, and merges itself only the exact green commit the judge's pass covers (`rounds.mjs`, `ship.mjs`).
  This repository gets that file, so it moves to GitHub at the first ticket after this one is released.
- Builder, code helper and judge files, the ticket templates and form, the two sensors and `template/CLAUDE.md` say what to run.
- Speed (watcher's notes): fewer `lsof` questions, the real `git`, copied examples; a half-done step was taken back.
- New settings: `ACHENTIC_ROUND`, `ACHENTIC_QUICK`, `ACHENTIC_STOP_LIMIT_MS`.
- After verdict 1: only a clear refusal blocks; a left round gets its log line; the builder hears the judge beside a failed test.
- After verdict 2: a close and reopen that fails halfway is finished later; a passed ticket waiting for the owner is watched and
  a failed test sends it back; a local merge runs the gates again only when the merged code is not what passed. Nine tests
  that held a merge open through the gates (`parallel`, `stop`) now do it through the project's check.
- Merged with ACH-86 and ACH-79: a pause keeps the proven commit; the guide pages written after the judge are part of it; ACH-79's
  judge file no longer tells it to run tests; a stopped judge is not asked again; a red GitHub test counts among the three noes;
  new code from main is judged again; no auto-merge is switched off where none was asked for.
- Removed: the folder lookup of "what ran before", the judge's gate run, the advice to run the whole check.

## Proof
- Before ACH-79 was merged, every test file: 1,033 tests, 0 failed (344, 779 and 330 s in three parts on a busy machine).
- After it, the files covering the change, with `private-names`: 682 tests, 0 failed. `drive.mjs all`: 41 flows passed.
- No test removed. Two have more slack and check the same (`memory`, `check`).
- Times measured by the judge, full round in the sandbox: master 485 s for 991 tests; this branch 655 s, and 541 s quieter.
- `parallel.test.mjs` processor time: 54.6 s + 165.2 s system before, 35.8 + 88.3 after; git starts 5,182 to 4,898.
- `rounds.test.mjs`, fake Claude and fake `gh`: done-checks 1-9, 11-13. The tests for both verdicts' findings were committed
  failing first. `proc.test.mjs`: the new lookup.

## Gates and failures
`gates.sh quick` passed. On the ACH-79 merge 17 tests failed: git had put a `signal` argument into the judge's second look; removed.

## Not done or not verified
- Whether a full round is as fast as before (done-check 10) is for whoever releases, outside the sandbox. `ps` cannot run here.
- Done-check 2: the security checks' ticket is not in, so only the quick line runs before the push.
- Done-check 8: with `docs/ADR.md` on the branch (here, until `move-records`) the records start the tests a second time.
- Nothing ran at the real GitHub: no real ticket, rounds, times or pull request. Which answers count as a refusal is a list.
- The browser check (also at a local merge), `release`, and a local merge of changed code still run on the machine.
- A program older than the ticket that only later moves into its folder is no longer ended.
- `CLAUDE.md` (pull request of its own) still asks for all tests on the machine, against the builder's file.
