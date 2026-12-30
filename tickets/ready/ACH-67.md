# Mission control shows how the computer it runs on is doing

Short name: Machine state
In one sentence: You see in mission control, wherever you are, whether the computer that does all the building has enough memory left, and what is using it.
Change: new

## Goal
The owner knows at a glance, from any device, whether the machine that builds and hosts everything is under strain. The owner's words on 2026-12-30: "can you show this on the mission control as well so that I always know the status of my MacBook wherever I am?" "This" is the memory pressure the way the Mac's own Activity Monitor shows it, in green, yellow or red. The worry behind it is whether several builds at once are too heavy for the machine.

## Done-check (must be able to pass or fail)
1. The state of the memory is always in sight in mission control, on the board as well as on the Overview, as a colour with a word: fine, tight or critical. It is the operating system's own judgement, so on a Mac it is the same as the colour Activity Monitor shows at that moment.
2. One press on it opens the details: memory in use and in total, how much was moved to the disk, how busy the processor is, the free room on the disk, and since when the state is what it is.
3. The details say what uses the memory: the builds per project with the number of agents at work, and after that the largest other programs by a name a person knows. The parts and the total fit together, and a rest that cannot be named is shown as such.
4. The details show the last 24 hours: when the state was tight or critical, for how long, and how many tickets were being built then. This is still there after mission control was restarted.
5. A reading on an open page is never older than fifteen seconds. When none arrives any more, the page says so with the time of the last one and drops the colour. An old reading never looks like a good one.
6. Taking a reading never makes another request wait, is done once for all open pages, and takes less than one percent of one processor core over ten minutes.
7. On a system that gives no such judgement the page shows the memory in use without a colour, and nothing fails.
8. The view-only copy shows the same.
9. Everything here is readable and reachable on a phone, a tablet and a computer, by finger and by mouse, and the page's browser check covers fine, tight, critical and "no reading" at every width it runs.
10. No alert is posted, and no build is held back or stopped because of the state.
11. `mission-control/README.md` says what the three words mean and where the numbers come from.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The names and output of the tests for steps 1 to 8. The tests for 5 and 6 fail when the behaviour they prove is switched off.
- One reading on the build machine beside what the operating system's own tools print at the same moment.
- Pictures of the board and of the open details, fine and critical, at a phone's, a tablet's and a computer's width.

## Known
- The status line already shows the free room on the disk. The Overview already has a section for other computers that report in, but not for the machine mission control itself runs on.
- macOS gives its judgement as a number: 1 is normal, 2 is a warning, 4 is critical. On 2026-12-30, with seven tickets of two projects being built, the machine said 2, with 16 GB of memory and about 4 GB moved to the disk.
- The share of "free" memory a Mac prints is not the same as this judgement. At that moment it said 44 percent free.
- When the machine itself is off or has no network, mission control cannot be reached either. This ticket does not change that.
- Other computers that report in stay as they are.
- ACH-62 and ACH-64 change mission control at about the same time. None needs the other's result.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-67`. Do not push.
