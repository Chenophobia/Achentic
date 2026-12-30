# A ticket waits for another only when it really needs its result, and Achentic checks that itself

Short name: Only needed waits
In one sentence: Tickets no longer wait on each other without a real need, and mission control shows what each waiting ticket still needs and why.
Change: improved

## Goal
A ticket waits for another one only when it cannot be finished without that one's result. The owner raised this on 2026-12-20 and set it as a rule on 2026-12-21. It was only written down, and on 2026-12-30 a new project still got its tickets in one long chain. The owner's words that day: "I did tell you before that tickets shouldn't be hard dependent on things, and you should be double checking the creation of tickets. Wire this to the mission control and wire this to the [...] AI workflow."

After this ticket Achentic no longer takes a "Depends on" line on trust. Somebody who did not write the ticket checks every wait before it holds anything up, a wait without a real need goes away by itself, and the owner can see why the others stay.

## Done-check (must be able to pass or fail)
1. A ticket says what it needs from each ticket it waits for, in one plain sentence per ticket. Both ticket templates show how. Old tickets with only a "Depends on" line are read as before.
2. Every wait on a ticket that is not merged yet is checked, however the ticket was made: written by hand into the queue, taken from the inbox, or added to later. An agent that did not write the ticket reads it together with the tickets it waits for, and answers one question per wait: could this ticket be finished, with its own done-check passing, before the other one is merged? The answer is one of three, each with a reason in plain words:
   - needed: it cannot be finished without the other one's result;
   - not needed: it can be finished without it;
   - only a part is needed: it names the part.
3. A wait that is not needed is taken out of the ticket by itself, in one commit. The ticket keeps a line that says which wait was taken out and why, so that its builder knows it builds beside the other one. The ticket starts in the same run as soon as a place is free.
4. A wait that is needed, or needed for a part, stays, and the reason is kept with it. When the answer is unclear, the wait stays.
5. What needs no agent is found without one: a wait that another wait already covers is taken out, and tickets that wait in a circle, for themselves or for a ticket that does not exist are named with the reason, in `status` and in mission control, instead of waiting for ever without a word.
6. The check never holds up work. A ticket that waits for nothing starts without it. When the check cannot be made, because of a usage limit, a time limit or an answer that cannot be read, the waits stay as they are written, are shown as not checked yet, and are asked about again later in the run and in the next one.
7. The same text is asked about once. A changed ticket is asked about again. All the open waits of a project go into one question, not one each.
8. The writer of a ticket can ask before filing it: one command of the orchestrator checks the waiting tickets as they lie in the checkout, also those not committed yet, and prints the answer for every wait. It says too when two tickets that nobody has started have the same result and belong together. It changes nothing. It ends with an error when a wait is not needed, is needed only for a part, has no reason, or can never end.
9. `status` prints for each waiting ticket what it needs from which ticket, and whether that was checked.
10. In mission control a waiting ticket says in plain words what it waits for and why, on its card and on its screen: which ticket, what it needs from it, and whether the check found the whole result needed, only a part, or has not looked yet. Its screen also lists the waits that were taken out, with the reason.
11. While tickets wait, mission control says in one line per project how many can start now, how many wait, and the longest chain with its ticket numbers. With nothing waiting the line is not there.
12. Steps 10 and 11 are readable and reachable on a phone, a tablet and a computer, by finger and by mouse, and the page's browser check covers them at every width it runs.
13. Nothing new is posted as an alert, and the owner is never asked to decide about a wait.
14. The guides that explain how big a ticket is, the templates and the agent rules for new apps say the same about waits: what to write, the question from step 2, the command from step 8, and what to do when only a part is needed. That is: put the part into the ticket that is built first, or let the later ticket bring it itself, so that the wait can go.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 9. The tests for 3, 5, 6 and 8 fail when the behaviour they prove is switched off.
- The output of one stand-in project with six waiting tickets: one wait that is needed, one that is not, one for a part, one covered by another, one circle, and one whose check fails. Show `status` before and after, the commits made, and which tickets started.
- Before and after pictures of the waiting tickets in mission control and of a waiting ticket's screen, at a phone's, a tablet's and a computer's width.

## Known
- The rule itself is older than this ticket: ACH-32 put it into the templates and the guides on 2026-12-22. Nothing reads it but the writer of a ticket.
- Most tickets with waits are written straight into the queue in one commit and never pass the inbox. A check that only looks at the inbox would miss them.
- Today a wait on a ticket that does not exist, or a circle, holds a ticket for ever, and nothing says so.
- The chain of 2026-12-30 had this shape: A, then B and C beside each other, then D for both, then E for D, then F, G and H all for E. F needed only a small part of E.
- Taking out a wait that was needed costs a whole build, and leaving one in that was not needed costs only time. That is why an unclear answer keeps the wait.
- Two tickets that change the same place are not a reason to wait. The run already joins side by side work, or sends the later one back.
- The builder's sandbox cannot reach the agent's service, so the tests use the stand-in agent. The check with a real agent is made after the merge by the one who filed this ticket. Say in the build report how to run it.
- Another ticket about mission control is built at about the same time: the board that could not be reached, the logo, and slow loading. The two do not need each other's result.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
