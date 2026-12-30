# Verdict on ACH-63: a ticket waits only when it needs the result

The change does what the ticket asks, and every done-check held in the runs I could make. I found three narrow gaps. None of them loses work or lets a ticket start too early, so they are notes and not a failure.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 766 of 766 tests passing.
- **Project check:** headless Chrome can't start in this sandbox, so I read the orchestrator's run in `.verify-evidence/orchestrator-check.txt`. It is newer than the last commit and shows 61 of 61 flows passing, including the new `waits` flow. I also looked at three of its pictures: the wall at 1440 px, a card at 390 px and a ticket at 820 px.
- **Six-ticket stand-in project:** I ran it again. `status` before and after, the commits and the tickets that started all match `stand-in.txt`.
- **New tests against old code:** with `master`'s run loop put back, 12 of the 16 new tests fail. With `master`'s command file put back, 6 fail.
- **My own cases, in a throwaway clone:**
  - a wait whose covering wait is itself not needed
  - a ticket that was already started and sent back
  - two runs at once while the check hangs
- **Merge:** the branch merges cleanly with `master`.

## What I found
1. **A sent-back ticket keeps a wait that isn't needed.** If a ticket has already been started (`resume`) and has an open wait, the check says "not needed" but the wait is never taken out. Two runs in a row both ended `idle`. By the code, mission control would keep saying "it is taken out at the next run". `nextEdit` in `orchestrator/lib/waits.mjs` only edits tickets nobody has started. This needs someone to add a wait after the ticket started, so it should be rare.
2. **An idle run holds the project while it waits for the check.** When nothing is ready, `runOnce` waits for the answer before it looks at the queue again.
   - In my run a second run was turned away with "another run holds the lock" until the check hit its time limit. That limit is 30 minutes by default.
   - By the code, a ticket filed in that window waits too, and one left in the inbox needs another run to pick it up.
   - The design note states this choice. The build report ("a ready ticket never waits for the answer") and `orchestrator/README.md` do not mention the exception.
3. **A wait that is put back loses the writer's reason.** When a covered wait comes back, its `Needs from` sentence is gone and `status` shows "not said". The wait itself is kept and checked.

**Smaller points**
- The test for a rejected ticket at `waits.mjs:55` repeats a line in `joinReason` (`sensors/lib/tickets.mjs:108`), which could have been called instead.
- `readyTexts` lists the queue almost the same way as `unjudged` in `pipeline.mjs`.

**Code standards:** the change adds no comments and no escape hatches. The code is plain JavaScript, so there are no type assertions to judge.

## What I could not check
- **A real agent's judgement:** every answer came from the stand-in agent, as the ticket expects. The build report says how to check this after the merge.
- **The live page and hand-typed commands:** starting mission control or the command line with my own settings needed an approval nobody was there to give. I relied on the tests, which launch the real `status` and `waits` commands, and on the browser run.
- **The report's switch-off counts:** I could not repeat its "2 to 7 tests fail" figures one behaviour at a time. The runs against `master`'s files are my substitute.
- **Odd ticket texts and speed:** I did not get to run unusual line formats or time a large queue.
- **Leftover processes:** listing processes is blocked here. Ports 7170 to 7179 are free, no server was started, and my clones are removed.

CHECK done-check 1: PASS - Both templates show one `Needs from` line per ticket, and a ticket with only `Depends on` is still read and shown as "not said".
CHECK done-check 2: PASS - Queue and inbox tickets went into one question to a separate agent with the three answers, and a changed ticket was asked about again.
CHECK done-check 3: PASS - The stand-in run took the wait out in one commit with its reason and started the ticket in the same run; a ticket already started and sent back is the exception in note 1.
CHECK done-check 4: PASS - Needed and part answers stayed with their reasons, and seven kinds of unclear answer all kept the wait.
CHECK done-check 5: PASS - Covered waits came out without an agent, and circles, self-waits and missing tickets are named in `status` and in mission control's data.
CHECK done-check 6: PASS - A ready ticket started while the check hung, and failed checks were asked again later; note 2 describes the idle-run window.
CHECK done-check 7: PASS - A repeated run asked nothing new, a changed ticket was asked about again, and all open waits shared one question.
CHECK done-check 8: PASS - The real `waits` command read uncommitted tickets, printed every answer and the pair that belongs together, changed no ticket and exited 1.
CHECK done-check 9: PASS - `status` printed for each waiting ticket what it needs, from which ticket, and whether that was checked.
CHECK done-check 10: PASS - The browser run and its pictures show the need and the finding on the card, and the reasons and removed waits on the ticket's screen.
CHECK done-check 11: PASS - The picture shows "5 can start now · 2 wait · longest chain LJA-7 → LJA-11 → LJ-17", and a test shows no line when nothing waits.
CHECK done-check 12: PASS - The orchestrator's browser run passed the `waits` flow at six sizes from phone to computer, four of them with touch on.
CHECK done-check 13: PASS - The diff adds no alert and no question to the owner.
CHECK done-check 14: PASS - The orchestrator guide, both templates and the agent rules for new apps give the same question, command and advice for a part.
CHECK typing: PASS - The change is plain JavaScript and adds no type escape hatch of any kind.
CHECK comments: PASS - The comments gate passed and the diff adds no comment to any JavaScript file.
CHECK subtract: PASS - Three copies of "which waits are still open" became one function, and the two "Waiting for" card texts gave way to one list.
CHECK lean: PASS - I found no dead code, and the only repeats are a one-line test for rejected tickets and a short queue listing, both too small to hold the change back.
CHECK notes: PASS - The design note and build report match the code, except that the report leaves out the idle-run wait the design note states.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`.

DECIDED: A ticket now waits for another only after an agent that did not write it has checked that it needs the other one's result, and a wait that is not needed is taken out with the reason kept in the ticket.
DECIDED: When the check is unsure or cannot be made, the wait stays, because starting too early costs a whole build and waiting costs only time.
DECIDED: Mission control and the status command show what each waiting ticket needs and why, and name tickets that could never start.

VERDICT: PASS+NOTES
