# ACH-85 build report
## What changed and why
- `tidy` is the one clean-up. It also runs right after each merge and cancel, and when a release is confirmed live.
- Released and cancelled tickets lose outputs, Claude session records and log lines; the description stays.
- A branch goes only when the merge is proven to hold its last commit. Docker keeps the live version and the one before.
- Idle previews end after an hour. `status` and mission control show free space, what takes the most, and warn under 25 GB.
- New: `orchestrator.mjs cancel <id>`. Cancelling (also the `reject` decision) now deletes the work for good, without a `stale/` copy.
- A finished ticket in mission control shows its description, above "Models and runs".

## Removed or simplified
- No more `stale/` copy on cancel. The "version before" rule and preview process handling each have one home now.

## Proof, by done-check line (`cleanup.test.mjs` unless named)
1. "right after a merge…", "a preview started before its ticket merged…".
2. "a merged branch goes here and on GitHub…", "…has not passed its checks yet keeps its branch".
3. "a preview nobody used…", "…before a restart…", "…still being checked out…".
4. "after a failed release…", "…without putting them live…", "the description is kept…", `release.test.mjs` "release deletes what a ticket saved…". Screen: `.verify-evidence/merged-ticket-{390,820,1440}.png`.
5. `release.test.mjs` "a live version leaves only its image and the one before… go back still works".
6 and 7. "after a failed release…" (app data, backups, mistakes list, settings, cost and time, stuck branch, the owner's chat).
8. "a cancelled ticket…", "the owner cancels a stuck ticket…", `ship.test.mjs` "a cancel that cannot close the pull request…".
9. "the server and status give the free space…". 10. "each clean-up writes down what went…".

Run in this session: `cleanup.test.mjs` 14/14, `data.test.mjs` 22/22, `drive.mjs merged` passed (description shown).
The full test and browser round is left to the run, as the owner's watcher asked on 2027-01-01.

## Gate failures
- `drive.mjs merged` failed once: "the finished ticket's description not met". The demo data had no text for LJA-1, so the
  screen change had never been shown. Added a saved description to the demo data and an assertion to the flow.

## Not verified
- Free space before and after, and the deleted list, on a machine with real leftovers (the ticket's proof wanted). The sandbox
  cannot delete outside the checkout. After the merge, `tidy --dry-run` on the build machine lists what would go.
- Real Docker, GitHub, Claude session records and the installed service's `lsof`; the tests use stand-ins.
- The other test files were not rerun here, and the new tests were not rerun against master.
- No "before" picture was kept: before, a finished ticket showed no description text there.

## For the owner
- Mission control still says "Rejected" for a cancelled ticket and has no Cancel button; pages are left to their own tickets.
- Docker images without the `org.opencontainers.image.revision` label are never removed.
