# ACH-85 build report
## What changed and why
- `tidy` is the one clean-up. It also runs right after each merge and cancel, and when a release is confirmed live.
- Released and cancelled tickets lose outputs, Claude session records, log lines and sensor pictures; the description stays.
- A branch goes only when the merge is proven to hold its last commit. Docker keeps the live version and the one before.
- Idle previews end after an hour. `status` and mission control show free space, what takes the most, and warn under 25 GB.
- New: `orchestrator.mjs cancel <id>`. Cancelling (also the `reject` decision) deletes the work for good, without a `stale/` copy.
- A finished ticket in mission control shows its description. Master with ACH-81 is merged in.

## After the failed verdicts
- First: `status` names unmerged branches on GitHub; a commit GitHub added to a pull request is fetched before judging;
  `lines` and `namesIn` exist once; the judge's text goes at the release; `status` no longer waits for Docker.
- Second: released tickets' lines now leave `run-<date>.log` and `keeper.log` too (rewritten in place, so a run keeps
  writing into the same file), and `sensor-evidence/<ticket>` goes. A log entry is judged by its first line.
- A version that was never put live no longer empties tickets; only saved outputs go after seven days, as the README said.
- `status` calls a branch held only when a clean-up found it so.

## Removed or simplified
- No `stale/` copy on cancel, no second measuring in `status`, no second guess about held branches in `status`.

## Proof, by done-check line (`cleanup.test.mjs` unless named)
1. "right after a merge…", "a preview started before its ticket merged…".
2. "a merged branch goes…", "…exists only on GitHub…", "a commit GitHub added…", "…not called held before…".
3. "a preview nobody used…", "…before a restart…", "…still being checked out…".
4. "after a failed release…", "once live, its lines leave the run and keeper logs…", "a version that was never put live…".
5. `release.test.mjs` "a live version leaves only its image and the one before… go back still works".
6 and 7. "after a failed release…". 8. "a cancelled ticket…", "the owner cancels…". 9. "the server and status…". 10. "each clean-up writes down…".
The new tests failed before each fix. The full round is left to the run.

## Gate failures
- `drive.mjs merged` failed once: no description text in the demo data. Added it and an assertion.
- After the merge: the clean-up tests imported `composeEntry` from its old place, and one `notes` test failed on the fallback.

## Not verified
- Free space before and after, and the deleted list, on a machine with real leftovers (the ticket's proof wanted).
- Real Docker, GitHub (`refs/pull/<n>/head`), Claude session records, the service's `lsof`, and a records folder that is set.
- For the owner: mission control still says "Rejected" and has no Cancel button. `waits.json` and `development.log` are kept.
