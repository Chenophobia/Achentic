# Verdict on ACH-74: a new ticket is never lost while a merge is being checked

The goal was that nothing the owner files disappears when a merge is taken back. That now holds. The fix makes intake hold the merge turn until it is done. I found one small step back and one missing record, and neither loses work.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 885 tests, 885 passed and `gates: ok`.
- **Project check:** I read the orchestrator's run in `.verify-evidence/orchestrator-check.txt`. It shows 70 flows passed and exit 0. I did not run it myself because Chrome cannot start in the sandbox.
- **The author's two new tests and the three existing tests on the owner's decisions, against the old and the new `pipeline.mjs`:**
  - New code passes 5 of 5.
  - Old code fails exactly the slow-GitHub test, because the `Filed meanwhile` commit is missing from main. The report says the same.
- **My own runs, using the real `runOnce` with stand-in agents and a stand-in for GitHub's program:**

| Run | Old code | New code |
|---|---|---|
| A new idea and an `Add to:` addition, filed while GitHub is slow, then the merge is taken back | Both lost from main, inbox empty, both logged as taken in | Both on main, inbox empty, both logged |
| Ideas filed every 60 ms during two good merges and one taken back | 47 filed, 0 lost | 89 filed, 88 logged and on main, 1 still in the inbox, 0 lost |
| Owner's merge filed while intake waits for GitHub, with another ticket finishing behind it | The waiting ticket says "behind T-1" | The waiting ticket says nothing |

## What I found
1. **Some waits are now silent (minor).**
   - `writeBase` (`orchestrator/lib/pipeline.mjs:787`) looks for an owner's merge before intake starts, not after. If the owner presses merge while GitHub is being asked, tickets behind that merge wait without a word for as long as its checks run. The old code named it.
   - A ticket waiting behind plain intake is also silent. In one run T-1 waited about 2.5 seconds with no line in the log.
   - The design note lists both under Risks. The report mentions only the plain intake wait, as "a few seconds".
   - Step 6 in `orchestrator/README.md` still says a ticket that has to wait for a turn says which ticket it waits behind. That is no longer always true.
2. **`docs/05-unverified.md` was not updated (minor).** CLAUDE.md asks for a record of what was run, and the design note lists the file as one to touch. The report does not mention leaving it out.

**Code quality:** the change is small and leaves one path where there were two. Comparing the turn holder as an object is needed, because intake often has no ticket id. I read the other places that commit tickets on main. The sensors, the issue intake and the `decide` command take the run lock, so they cannot write during a merge.

## What I could not check
- The real GitHub, and the browser flows at first hand.
- The author's remark that a new ticket can start from a merge that is later taken back. It is read from the code, not run, and this change did not cause it. It deserves its own ticket.
- A process listing, which the sandbox refuses. Nothing listens on ports 7170 to 7179, every run I started ended, and my temporary copies are removed.

CHECK done-check 1: PASS - In my run and the author's test, an idea filed around a merge that was taken back was still on main afterwards.
CHECK done-check 2: PASS - With a slow stand-in for GitHub the filed ticket stays on the new code and is lost on the old code.
CHECK done-check 3: PASS - A review note, a rejection and an addition to a waiting ticket all survived a merge that was taken back.
CHECK done-check 4: PASS - The ticket is committed first, then its inbox file is removed, then it is logged, and in the stress run all 88 logged tickets were on main.
CHECK done-check 5: PASS - The README sentence that intake waits until no merge holds the turn is true and now says intake holds the turn too, while the ACH-69 report has already left the branch.
CHECK typing: PASS - The change is plain JavaScript and adds no type escape of any kind.
CHECK comments: PASS - The diff adds no comment to any JavaScript file.
CHECK subtract: PASS - The separate branch for a waiting owner's merge and its inner apply closure were removed, leaving one path.
CHECK lean: PASS - The change reuses the existing merge turn and test helpers and leaves nothing dead.
CHECK notes: PASS - The fix, the proof and the main risks match what I saw, although the planned entry in docs/05-unverified.md was not written and the report does not say so.
CHECK docs: N/A - The repository has no scripts/docs-standard.json, though one README sentence about waiting tickets is no longer always true.

DECIDED: While filed tickets, notes and rejections are being taken in, no merge can start, so taking a merge back can no longer remove them.
DECIDED: A finished ticket may wait while new work is taken in, usually for seconds, even when GitHub is slow to answer.
DECIDED: That wait is not announced in the log or in mission control, and a merge you ask for at that same moment is not named to the tickets behind it.

VERDICT: PASS+NOTES
