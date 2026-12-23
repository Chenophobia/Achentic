# ACH-52 build report

## Owner: one approval is still needed
A project with `scripts/docs-standard.json` rejects `docs/ADR.md`: `learn-japanese-anki` and every project made from `template/`.
Until `"docs/ADR.md"` is in that file's `ignore` list, its tickets keep their files, no entry is written and nothing is brought over, so done-checks 2 and 3 do not hold there.
That file is a gate, so neither this ticket nor the orchestrator edits it. `status` and a line across the top of mission control ask for it. With the line in place it happens by itself.

## Changed
- `docs/ADR.md`: one entry per merged ticket. A branch gets its entry and drops its work files once the review passes; this repository's 50 merged tickets are brought over here.
- `tidy` step (every run, and `orchestrator.mjs tidy [--dry-run]`): merged tickets' checkouts, branches, stashes, GitHub branches and week-old outputs, plus idle preview folders and old Docker build cache.
- Mission control: a merged ticket is shown from its log entry, runs, models and pull request; free disk space is always in the bottom strip.
- After the verdict: entry and record take the day GitHub merged; tidy keeps the recorded merge time; your own text under an entry survives; a preview starting during tidy keeps its checkout; only the orchestrator's exact stash name is dropped; tries show in All tickets on an upright iPad.

## Removed or simplified
- 50 tickets' work folders and ticket files.
- One preparation step for both merge roads; one place that deletes the GitHub branch; no phase story for merged tickets.
- One `quietGit`, one verdict-file pattern and one date helper (the first pass had added second copies).

## Proof
- `sh scripts/gates.sh`: `tests 572, pass 572, fail 0`, `gates: ok`.
- Project check, all flows: `drive: 53 flow(s) passed`. The `merged` flow failed first on the hidden tries: `expected the tries of the merged ticket shown at 820x1180 to be true, found false`.
- Seven new tests failed before the fixes and pass now. Pictures: `.verify-evidence/merged-*.png`.
- `tidy` on a copy of this project's clone and home (first pass): nothing to remove as it stood; with a tiny keep time and the merged branches re-created, 100 branches and 330 outputs (9.2 MB) went and a second dry run listed nothing.

## Failures on the way
- First try ran out of time. Second was rejected: the silent skip above, three duplicates, two untrue lines here and six smaller defects.
- No gate failed.

## Not verified
- Real GitHub (bring-over pull request, auto-merge after the second push), real Docker, a reviewer writing `DECIDED:` lines.
- The other project: only the verifier tried a copy (28 tickets came over once the line was added).
- On GitHub, a corrected merge day arrives with the next ticket's pull request; the machine has it at once.
- A preview that starts between its checkout and recording itself could still lose the checkout.
- A merge by hand of two ticket branches conflicts in `docs/ADR.md`; keep both entries.
- This ticket's own work files leave the main branch at the next run of the new orchestrator.
