# Verdict on ACH-56: a stop is a clean stop

The goal was that stopping a run ends its agents, and that the next run carries each ticket on from the work it had. I could not break this in 80 random stop and kill trials or in the targeted cases. **Six idle processes from my own trials are still running, and you need to end them** (last section).

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 661 tests passed and 0 failed.
- **Project check:** I could not run `drive.mjs all`, because it needs Chrome. The orchestrator's saved run, made after the last commit, shows 54 flows passed and exit 0.
- **One stand-in run stopped with SIGTERM:**
  - The run, its agent and the agent's child were alive before and gone 2.5 s later.
  - The ticket was saved as `resume`, with its half-done file in a commit.
  - The next run logged "continued" and reached review on attempt 1.
- **40 random trials with pull requests:** three tickets, a stand-in GitHub, and TERM, INT, KILL or a double signal three times each. All 40 ended merged, with exactly three pull requests and a clean checkout.
- **40 random trials with local merges:** slow git hooks, Ctrl-C to the whole process group, and ideas arriving in the inbox. All 40 ended with each ticket merged exactly once.
- **Cases the report lists as untested:** a stop and a kill during an arena, alone and side by side, and during `decide`. All recovered.
- **Owner interference:**
  - Edits in the main checkout and an owner's own branch were left alone.
  - A commit made on top of an unchecked merge stayed on main.
  - A file written after a kill in mid-merge was kept in the stash that `status` names.
- **Behaviour switched off, in a temporary copy:** without the signal handler all 8 "stop 1" tests fail. Without `recover()` the "stop 3" and "stop 4" tests and the main "stop 8" tests fail.
- **Overloaded machine:** the whole stop test file passed twice with 20 busy loops on 10 cores. The ten-second test also passed 3 of 3 with 40 loops.

A few trials first failed because of mistakes in my own stand-ins, such as committing identical content twice. None came from the change.

## Notes (none blocks the merge)
1. **A flaky test that is not caused by this change.** The report says `ship.test.mjs` "a failed check and a closed pull request…" fails more often on this branch (6 of 16, against 1 of 16 on master). My rerun under the same load gave 5 of 16 here and 7 of 16 on master.
2. **`retry --keep` on a stopped ticket passes on the stop reason.** The builder is then told "The run was stopped" as its finding. This only happens when a person sends the ticket back by hand, and a paused ticket already behaves the same way.
3. **A run that dies on its own error still blocks its ticket** when tickets are built one at a time. The README says so and a test holds it. I read "a crash" in done-check 8 as a run that had no chance to clean up.
4. **`parentOf` in `proc.mjs` is now used only by tests.**

## What I could not check
- A real Claude builder, real GitHub, a real hanging network connection, and process reading on Linux.
- **My leftovers:** two early trials failed before cleaning up, and the sandbox refuses signals to processes from an earlier command. They are stand-ins that cost nothing. Please run `kill -9 8732 8790 8795 99933 99991 99996`. I removed all my trial files, the repository is unchanged, and nothing listens on ports 7160 to 7169.

## Checklist
CHECK done-check 1: PASS - Builder, reviewer, documentation writer, gates and check all ended with their children in the tests, and in my own runs nothing was alive about 2.5 seconds after the signal.
CHECK done-check 2: PASS - The stopped ticket was saved as resume with its branch and reason, its half-done file was a commit there, and the stash was empty.
CHECK done-check 3: PASS - The next run continued on the branch from that commit and finished on attempt 1, even after three cut-offs in a row.
CHECK done-check 4: PASS - A first-try ticket with no record continued after both a stop and a kill, alone and side by side.
CHECK done-check 5: PASS - My stopped runs raised no blocked or failed line and logged one line per ticket with its branch, commit and that it continues.
CHECK done-check 6: PASS - The stop 6 test holds, and in 40 pull request trials waiting tickets were picked up again without a second pull request.
CHECK done-check 7: PASS - The lock and scratch folders were gone after every stop, a second signal ended the run in about half a second or less, and the hanging-hook tests ended within the limit.
CHECK done-check 8: PASS - After SIGKILL the next run ended the old agents before building and continued the tickets, and the test with a live and a dead neighbouring project left both alone.
CHECK done-check 9: PASS - Steps 1 to 8 have named tests, those for 1, 3, 4 and 8 failed when I switched the behaviour off, and all passed on an overloaded machine.
CHECK done-check 10: PASS - The README section "Stopping a run" gives the command, what happens to agents and tickets, and what the next run does, and it matched my runs.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - The no-comments gate passes and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - Four separate process-lookup functions became one table, two local merge paths now share one function, and stop and crash share one recovery.
CHECK lean: PASS - I found no near-duplicate of existing code, and the only leftover is the one-line parentOf helper that two test files still use.
CHECK notes: PASS - The design note and report match the code and my runs, apart from the flaky-test comparison, which my rerun did not reproduce.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: Stopping a run now ends all its agents within seconds and saves each ticket's work, and the next run carries on from there without counting the interrupted try.
DECIDED: A run that was killed or crashed is cleaned up by the next run before it builds, which ends only that run's own agents and undoes only merges whose checks had not passed.
DECIDED: A run that fails on an error of its own still blocks its ticket when tickets are built one at a time, so that it does not keep spending on the same error.

VERDICT: PASS+NOTES
