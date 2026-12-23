# A merged ticket leaves nothing behind but one entry in a decision log

Short name: Clean after merge
In one sentence: Once a ticket is merged, its branches, set-aside work, saved outputs and work files are removed from the machine and from the main branch, and one decision log keeps a short description of what each ticket did.
Version: minor
Preview: /#learn-japanese/LJA-1

## Goal
The owner's rule of 2026-12-23: the machine that builds the tickets has a small disk, so it stays as clean as possible. On that day the disk ran full. The cause, leftover test folders, is fixed (every try has its own temporary folder that is removed afterwards). This ticket removes what is still left after a merge and keeps it removed.

Today a merged ticket leaves behind, for good: its local branch, sometimes a `stale/…` or `kept/…` branch and a stash, its saved outputs, its pull request's branch on GitHub, and in the main branch a folder of work files (`docs/work/<id>/`: plan, design note, build report, verdict) and its ticket file. Half of the files in this repository are such work files. The owner's words: "remove basically everything, and then in the main branch just keep one file with simple descriptions of what was done with each ticket".

After this ticket a merged ticket is one entry in a decision log in the main branch and a pull request on GitHub, and nothing else: not on the machine and not in the main branch. Git history is not touched: nothing is rewritten or deleted there, on the machine or on GitHub.

## Done-check (must be able to pass or fail)
The decision log:
1. The main branch holds one decision log, `docs/ADR.md`, with one entry per merged ticket, newest first. An entry has the ticket's id and title, the day it merged, its version step when it had one, its pull request's number when there was one, the ticket's "In one sentence" line, and at most three more plain sentences on what was decided, written for the owner and not for a programmer. A test checks an entry's form and the order.
2. A ticket brings its own entry. When a ticket is ready to merge, its branch holds its entry in the log, and the same change has taken the ticket's work files (`docs/work/<id>/`) and its ticket file out of the branch, so after the merge the main branch holds the entry and neither of the two. Until the review has passed, the work files are in the branch as today, because the reviewer reads them. This holds for a merge by pull request and for a local merge. A pipeline test with a made-up builder shows the main branch after the merge.
3. The tickets merged so far are brought over once, for every project: each gets its entry, composed from its ticket file and its verdict in the same form, and its work files and ticket file leave the main branch. For this repository that is part of this ticket's own change. For another project the orchestrator does it by itself before that project's next ticket starts, as one change that goes the same road as a ticket's (pull request or local merge, as that project is set). A test shows it happens once and not again.
4. What is read from a ticket file after the merge keeps working: the Preview button of a finished ticket opens the page its `Preview:` line named, and the version number is counted from its `Version:` line as before. What is needed is kept in the ticket's record.
5. Mission control shows a finished ticket from what is left. On the wall, in All tickets and in the pop-up, a merged ticket shows its title, its entry from the decision log, its cost, tries, version and the exact models, and a link to its pull request; the phase story with the work files is shown only for a ticket that is not merged yet. Nothing on the page is empty or broken for a merged ticket, at computer, iPad and phone size, and everything that can be tapped there keeps the 44 pixel size. Flows of the project check cover it.

The machine:
6. When a ticket has merged, by pull request or locally, the orchestrator removes: its checkout (as today), its local branches (`agent/<id>`, every `stale/<id>-…`, `kept/<id>`), the stashes the orchestrator made for it, and the pull request's branch on GitHub when GitHub has not removed it. Every removed branch and stash is written with its commit to one restore list in the project's home folder, so it can be brought back for as long as git holds the commit.
7. A merged ticket's saved outputs (`logs/<id>-…`) are removed seven days after the merge (`ACHENTIC_KEEP_OUTPUTS_DAYS`, default 7). What the wall shows about the ticket afterwards is unchanged: cost, minutes, tries and the exact model of every run come from the run records.
8. A tidy step at the start of every run catches up: every ticket recorded as merged is treated as in checks 6 and 7. The first run after this change therefore clears what all earlier tickets left.
9. The tidy step also removes what finished previews and builds leave: preview home folders that no running preview uses, and, when Docker is there and `ACHENTIC_TIDY_DOCKER` is not `off`, Docker's build cache older than a day. No image, container or volume is touched.
10. Never removed: anything of a ticket that is not recorded as merged (waiting, building, paused, blocked, sent back, rejected), any branch or stash the orchestrator did not make, the main branch and commits on it that are not on GitHub yet, anything of another project, any app data. A test sets up merged, paused, blocked and rejected tickets and branches and stashes with other names, runs the tidy step, and finds only the merged tickets' things gone.
11. `orchestrator.mjs tidy --repo <path>` runs the step by hand, and with `--dry-run` it only lists what would go, with sizes. `sh setup/status.sh` prints per project when the tidy step last ran and what it removed, and lists what is held that is not merged (branches and stashes with their age), so the owner can decide about it.
12. Mission control's bottom strip always shows the free space of the disk, not only under the limit.
13. The guides say it: `orchestrator/README.md` describes the tidy step and the two settings under "Room on the disk" and in the settings table, and the guide that explains a ticket's files says where a finished ticket's story is now (the decision log and the pull request).

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The output of `orchestrator.mjs tidy --dry-run` on a copy of this project's home folder and clone, before and after.
- The number of tracked files in the main branch before and after.

## Known
- Measured on the machine on 2026-12-23. This project's clone: 54 local branches, 50 of them of merged tickets; 9 stashes, all of merged tickets; all git data 29 MB. The other project: 37 local branches, 25 of merged tickets; 7 stashes. So branches cost almost no room; they are clutter, and the owner wants them gone all the same. Work files: 296 files (9 MB) for 50 tickets here, of 633 tracked files; 212 of 1,113 in the other project. Saved outputs: 335 files, 10 MB.
- Pull requests are squash-merged, so git's own test never finds a merged ticket's branch contained in the main branch (0 of 50 here). Go by the ticket's record and the pull request's state, not by `git branch --merged`.
- The other project merges locally and is published to GitHub later; its main branch is `main`. Hence the line in check 10 about commits that are not on GitHub yet.
- GitHub's setting that removes a merged pull request's branch is off for this repository; four branches were there on that day.
- The work files of a ticket stay readable after the merge in its pull request on GitHub, whose commits hold them. That is the archive; the main branch is not.
- Which tickets a pull request carries is read today from the work files it adds (`orchestrator/lib/publish.mjs` and `orchestrator/lib/review.mjs` look at files added under `docs/work`). That must keep working when the work files leave the branch before the merge, for the review, the merge and the "New version" card.
- The gates (`scripts/gates.sh`) and the workflows do not ask for work files, so nothing protected has to change.
- Mission control reads a ticket's work files through `workDir(id)` in `mission-control/lib/data.mjs`. The documentation writer is in `orchestrator/lib/docs.mjs`; `retry`, `reject` and the merge are in `orchestrator/lib/decisions.mjs` and `orchestrator/lib/ship.mjs`. The per-try folders and the free-space reading came with the ticket before this one (`orchestrator/lib/scratch.mjs`, `orchestrator/lib/disk.mjs`).
- The owner's rule itself goes into `CLAUDE.md` by a separate direct pull request, since tickets do not change that file.
- Left out on purpose: deleting or rewriting git history. The owner said this is about what sits on the machine.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-52`. Do not push.
