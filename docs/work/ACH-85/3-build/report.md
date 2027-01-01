# ACH-85 build report
## What changed and why
- `tidy` is the one clean-up. It also runs right after each merge and cancel, and when a release is confirmed live.
- Released and cancelled tickets lose outputs, Claude session records and log lines; the description stays.
- A branch goes only when the merge is proven to hold its last commit. Docker keeps the live version and the one before.
- Idle previews end after an hour. `status` and mission control show free space, what takes the most, and warn under 25 GB.
- New: `orchestrator.mjs cancel <id>`. Cancelling (also the `reject` decision) now deletes the work for good, without a `stale/` copy.
- A finished ticket in mission control shows its description, above "Models and runs".

## After the failed verdict (done-check 2, shared helpers, two smaller notes)
- `status` now names unmerged branches that are only on GitHub, as the last clean-up saw them.
- A commit GitHub added to a pull request ("Update branch") is fetched before judging, so the merged local branch goes.
- `lines` and `namesIn` are in `proc.mjs` once. The judge's text leaves `state.json` at the release itself.
- `status` no longer asks Docker or walks the disk for sizes; it prints what the last clean-up measured.

## Removed or simplified
- No more `stale/` copy on cancel. The "version before" rule and preview process handling each have one home. Status's own measuring is gone.

## Proof, by done-check line (`cleanup.test.mjs` unless named)
1. "right after a merge…", "a preview started before its ticket merged…".
2. "a merged branch goes…", "…exists only on GitHub stays and is listed", "a commit GitHub added…", "…has not passed its checks yet…".
3. "a preview nobody used…", "…before a restart…", "…still being checked out…".
4. "after a failed release…", "…without putting them live…", "the description is kept…", `release.test.mjs` "release deletes what a ticket saved…".
5. `release.test.mjs` "a live version leaves only its image and the one before… go back still works".
6 and 7. "after a failed release…". 8. "a cancelled ticket…", "the owner cancels…", `ship.test.mjs` "a cancel that cannot close…".
9. "the server and status give the free space…". 10. "each clean-up writes down what went…".

Run: `cleanup` 16/16, `log` 24/24, `data` 22/22, three release tests, `drive.mjs live-log` and (earlier) `merged`. The four
new or extended tests failed before the fix (commit "reproduce the branches…"). The full round is left to the run.

## Gate failures
- `drive.mjs merged` failed once: the demo data had no description text. Added it, and an assertion to the flow.

## Not verified
- Free space before and after, and the deleted list, on a machine with real leftovers (the ticket's proof wanted).
- Real Docker, GitHub (including `refs/pull/<n>/head`), Claude session records and the installed service's `lsof`.

## For the owner
- Mission control still says "Rejected" for a cancelled ticket and has no Cancel button.
- Before a project's first clean-up, `status` has no "takes the most" list. Unlabelled Docker images are never removed.
