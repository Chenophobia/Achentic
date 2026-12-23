# ACH-52 build report

## Changed
- `docs/ADR.md`: one entry per merged ticket. A branch gets its entry and drops its work files once the review passes; 50 merged tickets are brought over here, other projects get it by themselves once.
- `tidy` step (every run, and `orchestrator.mjs tidy [--dry-run]`): merged tickets' checkouts, branches, stashes, GitHub branches and week-old outputs, plus idle preview folders and old Docker build cache.
- Mission control: a merged ticket is shown from its whole log entry, runs, models and pull request; free disk space is always in the bottom strip.
- Guides updated.

## Removed or simplified
- 50 tickets' work folders and ticket files: tracked files 634 on `master`, 294 here.
- One preparation step for both merge roads; one copy of `quietGit`; one place that deletes the GitHub branch; no phase story for merged tickets.

## Proof
- `sh scripts/gates.sh`: `tests 565, pass 565, fail 0`, `gates: ok`.
- Project check, all flows: `drive: 53 flow(s) passed`. Screenshots: `.verify-evidence/merged-*.png`.
- `tidy --dry-run` on a copy of this project's clone and home:
  - As it stood: `would remove: 0` before and after (3 branches, 0 stashes, no merge a week old).
  - Outputs kept 0.0001 days and `agent/<id>` re-created for the merged tickets: before `50 branch, 50 branch on GitHub, 330 saved output, 9.2 MB`; after `would remove: 0`. Branches 53 to 3, outputs 344 to 14.
- Six defects from an independent review each have a test that fails on the unfixed code:
  - A note added locally to a ticket file stopped every pull-request run after that ticket merged.
  - A ticket file that never reached GitHub came back through the next ticket's pull request.
  - A parallel landing could reset the base to another branch, or commit a person's staged file.
  - A stash made during tidy could be dropped in place of the orchestrator's.
  - A branch checked out elsewhere crashed a pull-request merge.

## Failures on the way
- The previous try ran out of time. Its uncommitted fixes passed the gates and were committed first.
- Two new tests first failed because `applyDecisions` already guards that case; they now use the parallel road. One passed without its fix and was rewritten. No gate failed.

## Not verified
- Real GitHub: the bring-over pull request, and auto-merge after the second push that adds the PR number.
- Real Docker, the other project, a reviewer writing `DECIDED:` lines, `setup/status.sh` itself (its `orchestrator status` call was run).
- No "before" pictures of the changed screens.
- A merge by hand of two ticket branches conflicts in `docs/ADR.md`; keep both entries.
- This ticket's own work files leave the main branch at the next run of the new orchestrator.
