# ACH-85 build report
## What changed and why
- `tidy` is the one clean-up. It also runs right after each merge and cancel, and when a release is confirmed live.
- Released and cancelled tickets lose outputs, Claude session records, log lines and sensor pictures; the description stays.
- A branch goes only when the merge is proven to hold its last commit. Docker keeps the live version and the one before.
- Idle previews end after an hour. `status` and mission control show free space, what takes the most, and warn under 25 GB.
- New: `orchestrator.mjs cancel <id>`. Cancelling deletes the work for good, without a `stale/` copy.
- A finished ticket in mission control shows its description. Master up to ACH-80 is merged in.
## After the failed verdicts
- Unmerged branches on GitHub are listed; a commit GitHub added to a pull request is fetched; released tickets also lose
  run and keeper log lines and sensor pictures; a version never put live empties nothing.
- A filed cancel now stops the ticket's agents and commands, is never merged or shipped, and takes back a merge being checked.
- A Docker that answers with an error is a failed clean-up with a warning. A machine without Docker stays quiet.
- A run sets `receive.denyDeletes` and `receive.denyNonFastForwards` on the project, unless bare or already set.
- A run that slept wrote its old state back over a cancel. Taking the lock now reads `state.json` again if it changed.
- Found while proving that: `git stash list` marked the checkout as being changed, and the next round reported a command as
  cut off. My clean-up's new order caused it; a `stash list` marks nothing now.
- ACH-79's checklist and ACH-80's log go with their ticket; a log keeps only its reading share, which `status` counts.
- A cancel closes the pull request of a ticket waiting to be judged again.
## Removed or simplified
- No `stale/` copy on cancel, one home for preview handling, the go-back rule, `lines` and `namesIn`.
## Proof, by done-check line (`cleanup.test.mjs` unless named)
1. "right after a merge…". 2. "a merged branch goes…", "…only on GitHub…", "a commit GitHub added…". 3. "a preview nobody used…".
4. "after a failed release…", "once live, its lines leave the run and keeper logs…". 5. `release.test.mjs` "a live version leaves only its image…".
6 and 7. "after a failed release…". 8. "a cancelled ticket…", "…cancelled while it is being built…", "a cancel that arrives…".
9. "the server and status…". 10. "each clean-up writes down…". Also "a copy made with git clone…", "…while a run sleeps…".
The new tests failed before each fix. A real `run --all` also kept a cancel made during each of two sleeps. Only the
covering test files ran, as the ticket's addition of 2027-01-01 says; all tests run at GitHub.

## Gate failures
- `drive.mjs merged` once: no description text in the demo data. Added it and an assertion.
- `release.test.mjs` once: an empty `docker system df` skipped the image clean-up. Only a missing or failing Docker skips it now.
- After merging ACH-79: four clean-up tests failed on the stand-in judge's one-line answer. They give all six points now.
## Not verified
- Free space before and after on a machine with real leftovers; the verifier ran it on a copy of this project.
- Real Docker, GitHub, Claude session records, the service's `lsof`, a records folder that is set, a cancel of a real agent.
- Not changed, from the verdict's smaller notes: a preview whose server closes every connection still ends after an hour, and
  ACH-57 and ACH-75 never had a description. Mission control says "Rejected" and has no Cancel button.
- The wait checker's agent records are never removed: they belong to no ticket.
