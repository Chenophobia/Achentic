# ACH-83 build report
Built from the ticket; the first attempt had committed nothing. Master is merged in.
## Since the last verdict
Judged commit: `df6a273`.
- Guide pages reached main without the gates in a project that merges on the machine: fixed. The mark of what passed moves past
  the pages only where GitHub tests them, and a changed `CHANGELOG.md` runs the gates again. Three tests fail without it.
- The ACH-89 ticket file would have come back to master: removed.
- Report had no such section, and then no checklist answers: both added.
- Notes left as they are: "merge" after a round was cancelled twice only blocks again; a red test the builder commits nothing for
  uses up the tries on one result; `sentFor` and `sentBefore` are alike.
## Checklist
1. With `github` the machine runs the quick line where it ran the gates, after the builder and after a join (`roundLine`, `rounds.mjs`), and the judge runs none; tests in `rounds.test.mjs`, one of them counting exactly one round. The project's browser check still runs on the machine (GitHub's workflow does not run it), and so do the gates at `release`, which is no step of a ticket.
2. The branch checks and `quickLine` (`rounds.mjs`) run first, and only then `besideRound` opens a draft (`openDraft`, `ship.mjs`). A new project's quick line runs types, lint, its own rules, unused and copied code; Achentic's own has only the no-comments rule. The security checks' ticket (ACH-87) is not merged, so there is nothing to join yet.
3. `besideRound` (`pipeline.mjs`) starts the judge right after the draft is opened; `roles/judge.md` forbids the project's tests and points it at the running app.
4. A red check (`lookAtRound`, `rounds.mjs`) stops the judge, and the same builder session gets the failed tests' names with the end of their output (`failureDetail`), as one of the three noes. After a pass the merge watch does the same (`tryAgain`, `ship.mjs`).
5. `rounds.mjs` starts a cancelled, timed-out or silent round once more for free; then out of time goes to the builder with the slowest tests and the rest block with the reason. An unreachable GitHub is waited out; only a clear refusal (`refusedBy`) blocks.
6. `proveAndMerge` (`ship.mjs`) keeps the draft until the judged commit covers the head, and merges with `--match-head-commit` only when that commit is green; tests "the judge's pass alone does not merge" and "green tests alone do not merge".
7. `catchUp` (`pipeline.mjs`) and `clearConflict` (`ship.mjs`) join the base and push, which starts a round, and a clash goes to the builder. The judge looks again whenever the join brought code (ACH-79's rule), not only after the builder changed something.
8. With records outside the branch the tested commit is the one that merges (`withoutWork`, `sentBefore`). Not met where `docs/ADR.md` is still on the branch, as in this repository: the records start a second round until `move-records` is run.
9. `proofOf` (`rounds.mjs`): `github` needs pull requests, a quick line and the project's word (`achentic.json` or `ACHENTIC_ROUND`), which stands for the private-repository check; else `machine`, and the judge does not repeat it. A ticket keeps its mode. New guide pages make a `machine` project's gates run again at the merge.
10. No `test(` line of master is gone (980 declared there, 1,037 here), and limits that got more slack check the same; test counts and times are under Proof.
11. A round is kept from each push (`startRound`) and logged in `orchestrator.log` with what started it, how long it took and how it ended (`endRound`, `state.mjs`), also when the ticket stops following it.
12. `roles/builder.md` has a Tests section that every builder prompt gets (`runBuilder`, `agents.mjs`) and the same rule for its code helper; tests check the first try, after a rejection and after a stop.
13. The "gates output, green" proof line is gone from `tickets/TEMPLATE.md`, `template/tickets/TEMPLATE.md`, the ticket form and the two sensors; `template/AGENTS.md` says to run only what you changed.
## Beyond the checklist
- Faster tests from the watcher's notes: `ps` and fewer `lsof` questions (`proc.mjs`), the real `git` on a Mac, copied example repositories.
- Tests that no longer depend on the machine's speed, from the ticket's added section (`waits`, `stop`, `check`, `memory`, `scratch`), with the setting `ACHENTIC_STOP_LIMIT_MS`.
- Stricter proof: green needs a GitHub Actions run and no run still going, one merge per look, a passed ticket waiting for the owner is watched and a red test sends it back, a cancelled ticket's draft is closed, and a local merge skips the gates only for code that passed them.
- `achentic.json`, which moves this repository to GitHub at the first ticket after the release; the settings `ACHENTIC_ROUND` and `ACHENTIC_QUICK`; a README section and a `docs/05-unverified.md` entry.
## Removed or simplified
The judge's gate run, the old-program folder lookup, the advice to run the whole check, the second copy of the failure reader, and
the code that carried rounds around inside a ticket.
## Proof
- Before ACH-79 was merged, every test file: 1,033 tests, 0 failed. Since, only the files covering each change:
  the last code round 326 tests of merges, guide pages, rounds and `private-names`, 0 failed; `drive.mjs all`: 41 passed.
- Times the judge measured, full round in the sandbox: master 485 s (991 tests); this branch 655 s and 541 s.
- `parallel.test.mjs` processor time: 54.6 + 165.2 s system before, 35.8 + 88.3 after; git starts 5,182 to 4,898.
- The slow-test list is tested on logs the test runner itself writes.
- Speed-dependent tests were searched with `grep` for elapsed-time assertions and limits under 10 s in the four test folders.
  Left: limits meant to run out and one 8 s hang in `waits`. Sleeps were not searched.
## Gates and failures
`gates.sh quick` passed. A new readme test first passed nothing on: the docs check dropped its page; it now edits a line in place.
## Not done or not verified
- Whether a full round is as fast as before (done-check 10) is for whoever releases, outside the sandbox. `ps` cannot run here.
- A pull request the owner merges by hand at GitHub while its ticket waits for a yes keeps showing as waiting.
- Nothing ran at the real GitHub: no real ticket, rounds, times or pull request. Which answers count as a refusal is a list.
- `CLAUDE.md` (pull request of its own) still asks for all tests on the machine, against the builder's file.
