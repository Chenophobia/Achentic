# Project tabs and an Overview page instead of the footer Details

Depends on: ACH-1

## Goal
The person switches project with one click on a row of tabs, and sees projects, monitoring, money, machines and activity drawn on an Overview page instead of read from a drawer of text in the footer.

## Done-check (must be able to pass or fail)
On the mission control page, run against the made-up demo home with `--live` (two projects):
1. Under the top bar is a row of tabs: All, then one per project in name order. The drop-down under the name is gone. With one project or none the row is not shown.
2. Each project tab shows a dot for the app (green up, red down, grey when there is no uptime sensor or it cannot be read), the number of tickets running when it is above zero, and an amber count when something in that project needs the person.
3. Clicking a tab shows only that project everywhere the drop-down did: chambers, Needs you, All tickets and Overview. The current tab is marked. The choice is part of the page address, so a reload keeps it, and an address that names a project that does not exist shows All.
4. The top bar has an Overview button beside All tickets. It swaps the chambers for the Overview page. Clicking it again or pressing Escape goes back to the chambers. Being on Overview is part of the page address too. The five-second refresh keeps the Overview's scroll position.
5. The Overview page has one card per project, or only the chosen project's card when a tab is chosen. Each card shows, drawn and not as a list of sentences:
   - the app up or down, since when, uptime over 24 hours, 7 and 30 days, and the last checks as a strip of marks, one per check, coloured by result;
   - money: cost and runs today and over seven days as figures, and one bar per day for the last seven days;
   - tickets: the count per phase, Plan to Maintain, as one six-part bar, the number running and the number that need the person;
   - errors: how many are open, and the newest three with how often and when last seen. "All errors" opens the full list for that project on the same page.
   A project with no sensors says so in its card, with the same hint as today. Clicking a card's name chooses that project's tab.
6. On the same page: Machines, one tile per computer that reports, with its sessions at work and helper agents, and "not reporting" for a silent one. Activity, newest first: each running ticket's step and last action, then the last log lines, and ticket ids open the ticket.
7. Everything the Details drawer showed can still be found on Overview: cost and runs per project; up or down, since when, uptime and last checks; every bug and error with how often, when last seen and the tickets it became; machines; activity and log lines.
8. The Details drawer is gone. The status line stays as the one-line summary, and clicking it opens Overview.
9. The server gives the cost per day: for each project the last seven local calendar days, oldest first, each with its date, cost and number of runs. A day with no runs is there with zero.
10. At 1440 and 1100 pixels wide nothing overlaps or is cut off. At 390 the cards stack in one column and the tabs scroll sideways.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A test of the cost per day that fails without the change: seven days, oldest first, zero days included, a run just before and just after local midnight landing on different days.
- Tests on the page's text that fail without the change: project tabs and the Overview are in the page; the project drop-down and the Details drawer are not; the page is still one file that loads nothing from elsewhere.
- The mission control README's "What you see" section matches the new page.
- In the report: for each step above, whether it was seen in a browser or only read from the code. The build sandbox cannot start a browser, so say plainly what nobody has looked at.

## Known
- The person asked for this by voice on 2026-12-19: "a better way to navigate through different projects other than underneath the Motherlode having that drop down", it "should be an easier way to access", and "a better way or a more visual way to have the different projects, the monitoring, the money spent, the machines working, activity" than "all clumped up in this details thing in the footer".
- The person did not say what it should look like. Tabs under the top bar and an Overview page of cards are the ticket writer's choice, not the person's words. Keep to the look of the page as it is: the same colours, type and card style as the chambers.
- ACH-1 removed the left column and the Wall button and put Needs you and + New ticket in the top bar. Build on that.
- The page is one file, loads nothing from other sites and keeps nothing in the browser's storage. A test holds that. Keep it so. The page address is the place to keep the chosen project and view.
- The page refreshes in place every five seconds and must not lose the scroll position, an open ticket, a half-written note or the form.
- The headcount on top covers all projects whatever tab is chosen, as today.
- Today's and the seven-day figures stay as they are, counted back from now. Only the new bars go by calendar day.
- An existing test lists words the page must contain, and "Details" is one of them. Replacing the Details drawer is the purpose of this ticket, so that expectation changes with it. That is not editing a test to get past a gate.
- The demo home is the way to look at the page without a real project; the mission control README says how to start it.

## Constraints
- No new dependency. The page stays one file. Charts are drawn by the page itself.
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
