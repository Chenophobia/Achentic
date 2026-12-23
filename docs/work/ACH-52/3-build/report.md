# ACH-52 build report

## Owner: one approval is still needed
A project with `scripts/docs-standard.json` rejects `docs/ADR.md`: `learn-japanese-anki` and every project made from `template/`.
Until `"docs/ADR.md"` is in that file's `ignore` list, its tickets keep their files and nothing is brought over, so done-checks 2 and 3 do not hold there.
That file is a gate, so neither this ticket nor the orchestrator edits it. `status` and mission control ask for it.

## Changed
- `docs/ADR.md`: one entry per merged ticket. A branch gets its entry and drops its work files once the review passes; 50 merged tickets are brought over here.
- `tidy` step (every run, and `orchestrator.mjs tidy [--dry-run]`): merged tickets' checkouts, branches, stashes, GitHub branches and week-old outputs, idle preview folders, old Docker build cache.
- Mission control: a merged ticket is shown from its log entry, runs, models and pull request; free disk space is always shown.
- After the second verdict: the entry keeps the ticket's `Short name:`, so the "Merged" alert shows it again. This is one field more than done-check 1 lists. `SETUP.md` step 6 and `08-phases.md` are true for a new project.

## Removed or simplified
- 50 tickets' work folders and ticket files.
- One ticket reader for the log and the alerts (the alerts' own goal and sentence helpers are gone).
- One each of `readText`, `readJson`, `readLog`, the drop-a-checkout step, the find-own-pull-request call and the ticket-list markers; `quietGit`, the verdict-file pattern and the date helper likewise.

## Proof
- `sh scripts/gates.sh`: `tests 574, pass 574, fail 0`, `gates: ok`. Project check: `drive: 53 flow(s) passed`.
- "Merged" cards, `master`'s watcher beside this one on all 50 logged tickets: `cardsOnMaster: 50, cardsOnBranch: 50, differ: 0`.
- The new alert test failed first: `actual: "Merged: Ticket work never fills the machine's…", expected: 'Merged: Disk stays free'`.
- Rebuilding the log with the shared reader changed no sentence; 23 entries gained a short name.
- `tidy` on a copy of this project (first pass): 100 re-created branches and 330 outputs (9.2 MB) went; a second dry run listed nothing.

## Failures on the way
- First try timed out. Second and third were rejected: a silent skip, a lost short name, duplicated code, smaller defects.
- Gate failures this try, both this ticket's own tests: the entry-form pattern did not allow the short name, and a removal count went from 6 to 7 when the test gained a checkout.

## Not verified
- Real GitHub (bring-over pull request, auto-merge after the second push), real Docker, a reviewer writing `DECIDED:` lines.
- The other project: only the verifier tried a copy (28 tickets came over once the line was added).
- On GitHub, a corrected merge day arrives with the next ticket's pull request.
- A preview that starts between its checkout and recording itself could still lose the checkout.
- A merge by hand of two ticket branches conflicts in `docs/ADR.md`; keep both entries.
