# ACH-52 design

## Found
- "Merged" means "a verdict file is on the base branch" (`isJudged`), and ticket numbers are counted from ticket files. Both break when the files go.
- Publish, review and the alert cards find a pull request's tickets by the verdict files it adds, and read the ticket file at the merge commit.
- Every ticket adding to one log file conflicts with every other open ticket.
- PR merges are squashed, so after the merge the work files are only in the branch's own commits.
- Old run records have no `models`; the wall reads them from the saved output that is now to be removed.

## Shapes considered
1. Add the entry only at the moment of merging. Fewer views change, but a branch that is "ready to merge" would not hold its entry, and a hand merge would leave the work files on main.
2. Add the entry after the merge, on main. Needs a second change and a second pull request per ticket. Ruled out by the ticket.
3. Close the branch out when the review passes, stamp date and PR number again when it merges, reopen it when it is sent back. Chosen.

## Chosen
- `sensors/lib/log.mjs`: the entry's data shape (id, title, date, short name, version, pr, sentence, decided), parse, format, order, and "where were the work files" (`judgedRef`, from git history, no new state).
- `orchestrator/lib/closing.mjs`: `closeOut` (write entry, remove work files; idempotent), `reopen` (undo it for a builder), a merge that resolves conflicts in the log and in merged tickets' removed work files, the tickets a range carries, and the one-time bring-over (idempotent: it acts only while merged tickets still have work files).
- `orchestrator/lib/tidy.mjs`: one list of what may go, built from tickets recorded as merged; dry run prints it, a real run writes the restore list first.
- "What was decided": the reviewer adds up to three `DECIDED:` lines to its verdict; without them the entry says how the review went.
- Record keeps preview path, version and merge day. Run records get `models` filled in before outputs are removed.
- Mission control: merged tickets come from the log; the pop-up shows entry, runs and PR instead of the phase story.
- A documentation standard that rejects the log: ask the owner (status, banner). Not chosen: editing that gate, or a second log path.
- Order within a day: joining two logs adds only the newer side's own entries on top; a shared entry stays where it is.
- Short name for the alerts: in the log entry, which travels with the merge commit. Not the ticket record: the watcher reads GitHub and can run before the record is written.

## Removed or simplified
- 50 tickets' `docs/work/` folders and ticket files leave this repository (the bring-over does it).
- The two ways of recording a note or an override at merge time (local and PR) become one preparation step.
- One ticket reader, and one each of the file, JSON, log, checkout-removal and find-pull-request helpers.
- The pop-up's phase story, work files and checklist are no longer built for merged tickets.
- `settleMerged` no longer deletes the GitHub branch itself; tidy is the one place that does, and records it.

## Files
`sensors/lib/{log,tickets}.mjs`; `orchestrator/lib/{closing,tidy,decisions,ship,publish,review,pipeline,alerts,agents,gh,docs,disk,proc,state}.mjs`; `orchestrator.mjs`; `mission-control/{lib/data.mjs,server.mjs,public/index.html}`; `scripts/preview.mjs`; demo home, flows, tests; guides; `docs/ADR.md`.

## Risks
- A PR-mode ticket pushes twice (the PR number is known only after opening), so its checks start twice.
- Deleting refs is the dangerous part: only exact orchestrator names of merged ids, each written to `restore.tsv` first.
- This ticket is merged by the old orchestrator, so its own work files are brought over by the next run of the new one.
