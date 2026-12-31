**ACH-69 does what the ticket asks.** A finished ticket that clashes now gives up its turn, and the others merge while it is reworked. I found no failure that should block the merge. There are four notes, and two idle test processes of mine are still running and need stopping by hand.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0 with 870 tests passed and 0 failed.
- **Project check:** headless Chrome can't start in my sandbox, so I read the orchestrator's saved run from 11:37, which is after the last commit. It shows 70 flows passed, exit 0.
- **The author's 14 new tests:** all 14 pass on this branch. Against master's code, 12 fail, including those for steps 1, 5, 8 and 9.
- **Live run:** I used the real orchestrator command and mission control on port 7170, with stand-in agents.
  - T-2 was being reworked and T-3 was merging. T-4's card said "Waiting for its turn to merge, behind T-3", as did the log.
  - I stopped the run at that point. T-3's unchecked merge was undone, then redone on the next run, and T-2 continued from its saved work and merged.
  - T-4 ended blocked because my script made its stand-in reviewer change files. That is my mistake, not a defect.
- **My own attempts to break it:**
  - Six tickets all clashing on one file with four places: all six merged, no two merge checks on main overlapped, and there were never more than four in work.
  - A usage limit during the extra round paused only that ticket; the other three merged.
  - A ticket with `Depends on:` started while others were still in work.

## Notes
1. **A blocked ticket's work can still reach main.**
   - **How:** a sent-back builder merges main while another ticket's merge is still being checked there, and that merge is then undone.
   - **Result in my run:** T-3 was recorded as blocked, but its file was on main through T-2, and its ticket file had left `tickets/ready`.
   - **How likely:** it needs a check that fails on main right after passing on the branch. The combined result is still tested before it merges.
   - **What the report leaves out:** it mentions the cause, but not that the ticket stays marked as blocked.
2. **The inbox does not always wait for a merge.** The report and `orchestrator/README.md` say it does. With a slow GitHub stand-in, a new idea was committed to main while T-2's merge was being checked (`writeBase` in `orchestrator/lib/pipeline.mjs`). Master has this gap too, and ACH-74 is already filed for it, including correcting that sentence.
3. **README order:** in step 6 of `orchestrator/README.md`, the new text sits between bringing a ticket up to date and "Then the branch is merged", so the sequence is harder to follow.
4. **Small repetition:** `orchestrator.mjs` adds another inline "write beside, then rename", a pattern at least five other files already have. A shared helper would be tidier.

The change adds no type assertions or other escape hatches.

## What I could not check
- Real agents, real GitHub, and how the waiting line looks on a card in a browser.
- Step 2 when the project's check fails rather than the gates. Both go through the same loop, but only the gates have a test.
- **Cleanup is incomplete.** My first live script had a mistake and left two idle stand-in agents, processes 35355 and 35378. The sandbox refused to let me stop them. They hold no port and their folder is deleted. Please run `kill -9 35355 35378`. Port 7170 is closed, and the repository is unchanged.

CHECK done-check 1: PASS - In the live run T-3 went on to its merge while T-2 was still being rebuilt, and the test shows T-3 fully merged before T-2 was finished.
CHECK done-check 2: PASS - The test with a clean merge that then fails the gates passes here and fails on master's code; a failing project check uses the same loop but was not run separately.
CHECK done-check 3: PASS - Six clashing tickets merged with no overlapping checks on main, and returning tickets were compared with main again on each new turn.
CHECK done-check 4: PASS - A ticket that kept clashing was blocked after its shared attempts were used up, with the conflict given as the reason.
CHECK done-check 5: PASS - Freed places went to the next waiting tickets during extra rounds, and there were never more than four tickets in work with four places.
CHECK done-check 6: PASS - After a real stop the reworked ticket continued from its saved work and merged, and a usage limit paused only that ticket while the others merged.
CHECK done-check 7: PASS - The pull request test with a stand-in for GitHub sends the third ticket off while the second is reworked, and it fails on master's code.
CHECK done-check 8: PASS - The log and mission control's live data both named the ticket being waited for, and the log had a line when a waiting ticket went on.
CHECK done-check 9: PASS - The test shows a failing ticket recorded as blocked with its reason during another's extra round, and its place going to the next ticket.
CHECK typing: PASS - The change is plain JavaScript and adds no type escape hatches or ignore directives.
CHECK comments: PASS - The diff adds no comments to JavaScript, and the no-comments gate passed.
CHECK subtract: PASS - Two maps became one, the rebuild inside catchUp was removed, and mission control's fixed landing text is gone.
CHECK lean: PASS - No code is left dead, and the only repetition is a two-line write-then-rename that already appears inline elsewhere.
CHECK notes: PASS - The notes match the code except that the inbox can still write during a merge check when GitHub is slow, which ACH-74 already covers.
CHECK docs: N/A - The repository has no scripts/docs-standard.json.

DECIDED: A finished ticket that has to be worked on again gives up its turn to merge, so the other finished tickets merge in the meantime.
DECIDED: A ticket that keeps clashing gets one shared set of further attempts after its first lost turn, and is then blocked with the reason.
DECIDED: A merge you decide on yourself takes a turn like any other, so it never runs at the same time as another merge.

VERDICT: PASS+NOTES
