# Set in mission control how much is worked on at once: one total for all workers, and a cap per project

Short name: Worker limits
In one sentence: You set in mission control how many workers may run in total and how many tickets each project may work on at once, and a change counts right away.
Change: new

## Goal
The owner turns the work up when there is much usage left on the account and down when there is little, from mission control and without a restart. The owner's words on 2026-12-30: "have it a setting where you can set the number of workers per number of tickets that can be worked at the same time [...] on the mission control. So for each project. So I can tune up whenever I want. For example, whenever I have more usage on my thing, I can have more, and whenever I have less usage, I can drop it to fewer workers. But [...] you should have one that is like total of parallel workers, sub agents, and then you should have like a cap per project."

Two numbers follow from that:
- **The cap of a project** counts the tickets of that project that are worked on at the same time.
- **The total** counts every agent at work on the machine for any project: builders, reviewers, documentation writers, researchers, and the helpers they start themselves.

## Done-check (must be able to pass or fail)
1. Mission control has one place with the total and one line per project with its cap, each with a press for more and a press for fewer. It is reached with one press from the board. Beside each number stands what is in use now, such as "5 of 8 workers" and "2 of 3 tickets".
2. A change is saved at once, is still there after a restart of mission control, of a run or of the machine, and reaches a run that is already going within half a minute, without restarting it.
3. Raising a cap or the total starts the next ready tickets by itself, as many as both numbers allow.
4. Lowering never stops an agent that is at work and never loses work. No new ticket starts until the project is below its cap. A ticket under way finishes its current step, and its next step waits for a free worker when the total is used up. Steps of tickets under way come before new tickets.
5. Zero is allowed for the total and for a cap and means pause: what is at work finishes its step, nothing new starts, the run stays alive, and raising the number continues where it stopped. The page says "Paused" and by which number.
6. The total holds across all projects and all runs on the machine at every moment, helpers included. When it is used up, an agent that wants a helper is told at once that there is none and does the work itself. No agent waits for a free worker while it holds one, so the work can never lock itself up.
7. When projects compete for free workers, they take turns, so that none waits for ever behind another.
8. A worker is free again when its agent ends in any way: finished, failed, out of time, killed, or with its whole run killed. A crash never leaves a number used up.
9. A waiting ticket says which number holds it, in place of "Waiting for a free place": the cap of its project, the total, or a pause. When something else holds it, such as the daily limit, the account's usage limit or the room on the disk, it says that instead.
10. One command of the orchestrator shows the numbers with what is in use, and sets the total or a project's cap, with the same effect as the page. `status` shows them too.
11. A number nobody has set yet keeps today's behaviour: a project takes the machine's setting `ACHENTIC_PARALLEL`, and there is no total. The page shows this as "not set". A number set in mission control wins over the machine's setting.
12. Numbers that make no sense are refused with a plain sentence, on the page and by the command. The highest cap is one at which no two tickets on the machine, also of different projects, and no other program of a run can get the same port.
13. The change is refused where every other change is: without the access word when one is set, from another site, and in the view-only mode, which shows the numbers without the presses.
14. Everything in steps 1 and 9 is readable and usable on a phone, a tablet and a computer, by finger and by mouse, and the page's browser check covers it at every width it runs.
15. `orchestrator/README.md`, `mission-control/README.md` and `setup/SETUP.md` say what the two numbers count, where they are set and what lowering does.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 2 to 13. The tests for 2, 4, 6 and 8 fail when the behaviour they prove is switched off.
- The log of two stand-in projects with five ready tickets each: start with a total of 4 and caps of 2 and 3, raise both during the run, lower the total to 1, pause, continue, kill one run. Beside each line the number of agents and helpers at work, which is never above the total unless it was just lowered.
- Pictures of the place with the numbers and of a waiting ticket, at a phone's, a tablet's and a computer's width.

## Known
- Today the number is read only when a run starts. On 2026-12-30 a project was reported to need a restart to go from two places to five, with three tickets showing "Waiting for a free place" until then.
- Each project has its own run, and the runs do not know of each other. Several projects build at the same time on the one machine.
- A run that starts with one place builds in the project's own checkout, a run with more gives each ticket a checkout of its own. A cap that moves between one and more must not mix the two up.
- The machine's start script gives each project 50 ports, ten per ticket, and uses the last of them for something else. Five tickets already fill that range.
- Researchers for one ticket are started side by side. Other steps of a ticket come one after the other.
- Builders do start helpers of their own, up to eight over the whole of one past ticket. Claude Code has a limit of its own for helpers, but it counts per session and cannot be zero. It can also run a program of ours when a helper starts and when one ends. Whether the installed version does all of this is not checked.
- Other Claude sessions on the machine, which the owner talks to directly, are not started by Achentic and are not counted.
- The account's usage limit, the daily limit of tickets and the disk check stay as they are.
- ACH-62 and ACH-63 also change mission control and are built at about the same time. None of the three needs another's result.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
