# ACH-85 build report
## What changed and why
- `tidy` is the one clean-up. It also runs right after each merge and cancel, and when a release is confirmed live.
- Released and cancelled tickets lose outputs, Claude session records and log lines; the description stays.
- A branch goes only when the merge is proven to hold its last commit. Docker keeps the live version and the one before.
- Idle previews end after an hour. `status` and mission control show free space, what takes the most, and warn under 25 GB.
- New: `orchestrator.mjs cancel <id>`. Cancelling (also the `reject` decision) deletes the work for good, without a `stale/` copy.
- A finished ticket in mission control shows its description, above "Models and runs".

## After the failed verdict (done-check 2, shared helpers, two smaller notes)
- `status` names unmerged branches that are only on GitHub, as the last clean-up saw them.
- A commit GitHub added to a pull request ("Update branch") is fetched before judging, so the merged local branch goes.
- `lines` and `namesIn` are in `proc.mjs` once. The judge's text leaves `state.json` at the release itself.
- `status` prints what the last clean-up measured, so it no longer waits for Docker.
- Merged master (ACH-81). Cancel also drops a queued record, as there. Reading a removed ticket's text from Git history
  moved from `ticketTextAt` into the clean-up: ACH-81's test says a project that has not moved reads no history.

## Removed or simplified
- No `stale/` copy on cancel, no second measuring in `status`, and `sensors/lib/log.mjs` is as on master again.

## Proof, by done-check line (`cleanup.test.mjs` unless named)
1. "right after a merge…", "a preview started before its ticket merged…".
2. "a merged branch goes…", "…exists only on GitHub stays and is listed", "a commit GitHub added…", "…not passed its checks yet…".
3. "a preview nobody used…", "…before a restart…", "…still being checked out…".
4. "after a failed release…", "…without putting them live…", "the description is kept…", `release.test.mjs` "release deletes what a ticket saved…".
5. `release.test.mjs` "a live version leaves only its image and the one before… go back still works".
6 and 7. "after a failed release…". 8. "a cancelled ticket…", "the owner cancels…", `ship.test.mjs` "a cancel that cannot close…".
9. "the server and status give the free space…". 10. "each clean-up writes down what went…".
The four new or extended tests failed before the fix. Counts of the runs after the merge are in `docs/05-unverified.md`.
The full round is left to the run.

## Gate failures
- `drive.mjs merged` failed once: no description text in the demo data. Added it and an assertion.
- After the merge: the clean-up tests imported `composeEntry` from its old place, and one `notes` test failed on the fallback.

## Not verified
- Free space before and after, and the deleted list, on a machine with real leftovers (the ticket's proof wanted).
- Real Docker, GitHub (`refs/pull/<n>/head`), Claude session records, the service's `lsof`, and a records folder that is set.
- For the owner: mission control still says "Rejected" and has no Cancel button. Unlabelled Docker images are never removed.
