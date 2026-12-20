# The last chamber is Done: finished tickets grouped by project, with what each project has cost

## Goal
The sixth chamber says what it holds, stays the same size however many tickets land in it, and shows what each project has cost so far.

## Done-check (must be able to pass or fail)
On the mission control page, run against the made-up demo home with `--live`. Give the demo home enough finished tickets that one project has at least six merged tickets and a second project has at least two.
1. The sixth chamber's heading reads Done. The page shows the word Maintain nowhere: not in the heading, the Phase column of All tickets, the ticket panel (the Phase figure and the sixth section), the tickets-by-phase bar on an Overview card, or the help.
2. With All chosen, the chamber shows one group per project that has a finished ticket, the project with the newest finished ticket first. A group's first line shows the project's name, how many tickets it has finished, and what the project has cost in total.
3. Under that line a group shows its four newest finished tickets as gold bars, newest first. When the project has more, one line under the bars reads "+N earlier", N being the rest. A bar opens its ticket as it does today. "+N earlier" chooses that project's tab and opens All tickets.
4. With one project's tab chosen there is that one group. It shows up to twelve bars, then "+N earlier", which opens All tickets.
5. The line at the top of the chamber reads how many tickets are finished and what the shown projects have cost in total. It no longer shows the seven-day figure. The seven-day figure stays in the status line at the bottom of the page.
6. A project's total counts every recorded run of that project: any ticket, any role, whatever came of it. `/api/overview` gives it for each project as a number of runs and an amount in dollars. A project's Overview card shows the same total next to its seven-day figures.
7. Every total has a tooltip that says it is what the runs would cost at list prices, as Claude reports it.
8. A ticket with the status "Done earlier" is counted and shown in its project's group, after the merged ones.
9. At 1440, 1100 and 390 pixels wide a group's first line stays on one line: the name is cut short with an ellipsis before a figure is. Nothing in the chamber overlaps. When the groups are taller than the chamber, the chamber scrolls inside itself and the page does not grow.
10. A ticket that merges while the page is open still rides to this chamber as a gold bar.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A test that fails without the change for step 6: runs of several tickets and roles are all counted, and a project with no runs gives zero.
- A test that fails without the change and runs the page's own grouping logic, not a copy of it: given finished tickets of two projects it returns the groups in the stated order with the stated bars and "+N earlier" numbers, for All and for one chosen project.
- A test on the page's text that fails without the change for step 1.
- In the report: for each step above, whether it was seen in a browser or only read from the code.

## Known
- Asked for by the owner on 2026-12-20: call it Done, group it by project, and show how much has been spent in each project. The reason given: on this page the chamber is not maintenance, it is where merged tickets land, and it keeps growing.
- Today, in `mission-control/public/index.html`: the chamber lists every ticket with the status merged, newest first, as up to twelve bars (`MAX_BARS`) and then "+N more", which opens All tickets. Its top line reads "N merged · $X in 7 days", where the money is the cost of all runs of the shown projects in seven days.
- The live page on 2026-12-20 holds 14 merged tickets from two projects, five and nine. It grows with every ticket.
- `docs/08-phases.md` calls the workflow's sixth phase Maintain: the sensors that watch the running app, and "not per ticket". That phase keeps its name in the workflow's documents. Only what mission control shows changes. Say so in one line in `docs/08-phases.md`, and bring `mission-control/README.md` and the Maintain sentence in `docs/05-unverified.md` up to date.
- Names inside the code (`PHASES` in `mission-control/lib/phases.mjs`, the `Maintain` key of a ticket's phases, the skill lists per phase) may stay or change, whichever is simpler. The words the page shows are what is checked.
- The cost of a run is what Claude reports for it, kept in the project's `runs.jsonl`. The owner is on a subscription, so the figure is a list-price figure and not a bill.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so.
- No browser can start in the build sandbox, and this repository has no browser check of its own. Say plainly which steps were only read from the code.
- Two tickets follow on the same page: one removes + New ticket, one shows projects under the names GitHub gives them. Do neither here.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-6`. Do not push.
