# Verdict on ACH-63: a ticket waits only when it needs the result

**The goal is met: a ticket is no longer held by a wait nobody has checked.** The two problems from the previous verdict are fixed, and I found nothing that blocks the change. The notes below are small.

## What I ran
- **Gates:** `sh scripts/gates.sh` exits 0, with 782 of 782 tests passing.
- **Project check:** Chrome can't start in this sandbox, so I read the orchestrator's run. It is newer than the last commit and shows 62 of 62 flows passing, including `waits`. I also looked at three of its pictures: the wall at 1440 px, a card at 390 px and a ticket at 820 px.
- **The two earlier problems:** I put the previous `pipeline.mjs` and `waits.mjs` back in a throwaway clone. Exactly the two new tests failed, and both pass on this branch:
  - A ticket filed while an idle run waits for the check now starts before the check ends.
  - A sent-back ticket now loses a wait it doesn't need.
- **Behaviours switched off, one at a time:**

| Switched off | Tests that fail |
|---|---|
| Taking out a wait that isn't needed | 6 |
| Finding covered waits | 3 |
| Naming tickets that can never start | 3 |

- **Malformed tickets:** I reran the wait tests with an empty `Depends on:` line above the real one, and with the line in lower case. Five tests failed. The differences I saw were in the expected ticket text and commit wording, and no run hung.
- **Merge:** the branch merges cleanly with `master`.

## What I found
1. **Two small repeats remain.**
   - `readyTexts` in `waits.mjs` lists the queue almost the same way as `unjudged` in `pipeline.mjs`. The build report admits this one.
   - The test for a rejected ticket in `deadEnd` repeats a line of `joinReason` in `sensors/lib/tickets.mjs`.
2. **A covered wait that comes back has lost the writer's reason.** Its `Needs from` line is not restored, and the author's own test expects that. The wait itself is kept and checked again.
3. **One count in the build report is out of date.** It says 5 tests fail with removal switched off. It is now 6, because a test was added later.

**Code standards:** the change is plain JavaScript with no comments and no escape hatches. It touches no gate, CI or `.claude/` file.

## What I could not check
- **A real agent's judgement:** every answer came from the stand-in agent, as the ticket expects. The build report gives the command to run after the merge.
- **The command line and live page by hand:** running them with my own settings needed an approval nobody was there to give. I relied on the tests, which launch the real `status` and `waits` commands, and on the browser run.
- **My own new test cases:** the sandbox refused the file I wrote them in. So a crash while the check runs beside several builds, and the speed with a very long queue, are untested.
- **A stop signal during the check:** from reading only, `awaitCheck` ignores the "stop" answer that `runOnce` obeys at its start. I did not prove any effect.
- **Leftover processes:** listing processes is blocked here. I started no server, ports 7170 to 7179 are free, my clones are removed, and the checkout is clean.

CHECK done-check 1: PASS - Both templates show one `Needs from` line per ticket, and the test with only a `Depends on` line is still read and shown as "not said".
CHECK done-check 2: PASS - Queue and inbox tickets went into one question to a separate agent with the three answers, and a changed ticket was asked about again.
CHECK done-check 3: PASS - The wait came out in one commit with its reason and the ticket started in the same run, now also for a sent-back ticket.
CHECK done-check 4: PASS - Needed and part answers stayed with their reasons, and seven kinds of unclear answer all kept the wait.
CHECK done-check 5: PASS - Covered waits came out without an agent and circles, self-waits and missing tickets were named, and the tests fail when either is switched off.
CHECK done-check 6: PASS - Ready and newly filed tickets started while the check hung, and failed checks left the waits unchecked and were asked again later.
CHECK done-check 7: PASS - A repeated run asked nothing new, only the changed ticket was asked about again, and all open waits shared one question.
CHECK done-check 8: PASS - The tests launch the real `waits` command, which read uncommitted tickets, printed every answer and the pair that belongs together, changed nothing and exited 1.
CHECK done-check 9: PASS - The real `status` command printed what each waiting ticket needs, from which ticket, and whether that was checked.
CHECK done-check 10: PASS - The browser run's pictures show the need and the finding on the card, and the reasons and removed waits on the ticket's screen.
CHECK done-check 11: PASS - The picture shows "5 can start now · 2 wait · longest chain LJA-7 → LJA-11 → LJ-17", and a test shows no line when nothing waits.
CHECK done-check 12: PASS - The orchestrator's browser run passed the `waits` flow at six sizes from phone to computer, four of them with touch on.
CHECK done-check 13: PASS - The diff adds no alert and no question to the owner.
CHECK done-check 14: PASS - The orchestrator guide, both templates and the agent rules for new apps give the same question, command and advice for a part.
CHECK typing: PASS - The change is plain JavaScript and adds no type escape hatch of any kind.
CHECK comments: PASS - A search of the diff found no comment added to any JavaScript file, and the gates passed.
CHECK subtract: PASS - Three copies of "which waits are still open" became one function, and the two "Waiting for" card texts gave way to one list.
CHECK lean: PASS - I found no dead code, and the only repeats are a short queue listing and a one-line test for rejected tickets, both too small to hold the change back.
CHECK notes: PASS - The design note and build report match the code, apart from one test count that a later test made out of date.
CHECK docs: N/A - The repository has no `scripts/docs-standard.json`.

DECIDED: An agent that did not write a ticket now checks whether it really needs the ticket it waits for, and a wait that is not needed is taken out with the reason kept in the ticket.
DECIDED: When the check is unsure or cannot be made, the wait stays, because starting too early costs a whole build and waiting costs only time.
DECIDED: Checking waits never holds up other work: tickets that are ready, or filed while the check runs, start without waiting for it.

VERDICT: PASS+NOTES
