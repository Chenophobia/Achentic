# Verdict on ACH-85, "Cleaning up"

**Goal:** the machine cleans up by itself after every merge and release, and never deletes what is still needed. That holds in every run I made. I have three small notes, and none of them loses data.

## What I ran
- **Gates:** `sh scripts/gates.sh quick` and the private-names test are green. I did not do a full test round here, as the ticket says.
- **Tests:** ten test files that cover the change, 241 of 241 passed.
- **Fail without the fix:** the three tests behind the last two fixes fail on the commits before them (`c277d5b`, `bff79fa`) and pass on the branch.
- **Project check:** I read the orchestrator's run of `drive.mjs all`, made after the last commit. All 41 flows passed, and its phone picture of a finished ticket shows the description.
- **My own runs:** five throwaway projects through the real command line and the real mission control server on port 7350. Claude, GitHub and Docker were stand-ins.

| What I tried | What happened |
|---|---|
| One ticket merges while another is still being built | Its checkout, branch and temporary files went, and the run went on |
| A release that fails, then one that is live | The first lost nothing; the second emptied only its own tickets |
| Three releases, then "go back" | Only the last two images and the other programs' images stayed, and going back worked |
| Merged, late, open, closed, fork and `develop` branches on GitHub | Only the merged ones went; the others were listed |
| A preview made an hour old | It stayed while a visitor was connected, ended without one, and started again when opened |
| Cancel before, during and after a build, and after the merge | The first three were cleaned up at once; the merged one was refused and nothing was deleted |
| A broken release list, and GitHub away | Nothing was deleted; the GitHub failure showed as a warning in `status` |
| A clone deletes or force-pushes a project branch | Both were refused |
| Ticket logs shrunk to their numbers | The reading share was the same before and after, and no words were left |

## What I found
1. **A cancelled ticket that is brought back shows an empty log.** I cancelled a ticket, moved its file back to `tickets/ready/`, ran `retry` and let it build and merge.
   - The new lines are on disk, but mission control's `/story` answers `[]`. `readTicketLog` (`orchestrator/lib/ticketlog.mjs:123`) returns nothing once a log holds a `counted` line.
   - The README says a rejected ticket never runs again, so this is outside normal use.
2. **The design note's file list leaves out `ticketlog.mjs`,** which the last commit changed.
3. **The build report's proof list does not name the new test** "once live, a ticket's log keeps only its numbers".

The change adds no type assertions or other escape hatches.

## What I could not check
- Real Docker, real GitHub and real Claude session records.
- Free space before and after on a machine with real leftovers. The ticket asks for this under "Proof wanted", and the build report says it is missing. `tidy --dry-run` on the build machine would list what goes.
- The browser flows myself, because Chrome cannot start in the sandbox.
- The process list, which the sandbox blocks. My scripts stopped what they started, ports 7350 to 7369 are free, my temporary files are gone and the repository is unchanged.

CHECK done-check 1: PASS - While another ticket was still being built, the merged ticket's checkout, branch and temporary files were already gone, and the test for its preview passes.
CHECK done-check 2: PASS - Merged branches went here and on the stand-in GitHub, with and without a ticket, while unmerged ones and one with later commits stayed and were listed.
CHECK done-check 3: PASS - Mission control ended a preview that was an hour old with nobody connected, and opening it again started it.
CHECK done-check 4: PASS - A failed release lost no file, and a live one removed outputs, checklist, session records and log words while the description still opened in mission control.
CHECK done-check 5: PASS - After three releases only the last two app images and the other programs' images were left, and "go back" put the earlier version live.
CHECK done-check 6: PASS - Stuck work, a ticket waiting for its release, app data, backups, the list of mistakes and the cost numbers were all still there after the clean-ups.
CHECK done-check 7: PASS - A chat that Achentic did not start stayed in place through every merge, cancel and release.
CHECK done-check 8: PASS - Cancelled tickets were cleaned up at once and kept a description marked as cancelled, and stuck tickets were listed with their size and the command to delete them.
CHECK done-check 9: PASS - The server and `status` gave the free space and what takes the most, warned under the upper limit, and started nothing under the lower one.
CHECK done-check 10: PASS - Each clean-up wrote what it removed and how much came free, and a failed one showed as a warning in `status`, with the retry shown by a passing test.
CHECK typing: PASS - The change is plain JavaScript and adds no type assertion, ignore comment or other escape hatch.
CHECK comments: PASS - The comment gate is green and a search of the added lines found no comment.
CHECK subtract: PASS - The set-aside copy on cancel is gone, and preview handling, the go-back rule and repeated small helpers were merged into one place each.
CHECK lean: PASS - I found no second copy of an existing helper and no code this change left unused; one unused import in `proc.mjs` was already on master.
CHECK notes: PASS - Both notes describe what the code does, apart from one file and one test missing from their lists.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; the README parts I tried out matched what happened.

DECIDED: Once a version is live, only the description of its tickets stays, together with the numbers behind the charts.
DECIDED: Cancelling a ticket deletes its work for good, without a spare copy, and a ticket that is already merged cannot be cancelled.
DECIDED: When the clean-up cannot prove that work was merged, it keeps the work and lists it for you.

VERDICT: PASS+NOTES
