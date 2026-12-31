# Verdict on ACH-70: closing a ticket takes you back to where you opened it

The goal was that a ticket opened from All tickets or the Overview closes back to that list at the same place, while everything ACH-62 fixed keeps working. The change does that. I found nothing it broke.

## What I ran
- **Gates:** `sh scripts/gates.sh` exited 0, with 880 tests passed and 0 failed.
- **The project's check:** I can't start Chrome here, so I read the orchestrator's run. It ended at 13:18, after the last commit at 13:05, with 70 flows passed and exit 0.
    - I read the `board` flow. At 1280, 820 and 390 it does real clicks and taps, and compares the row, its position (within 2 px), the scroll position and the address.
    - I looked at two of its pictures: All tickets at 390 and the Overview at 1280. Both show the list scrolled down after closing.
- **My own sequences:** I ran 12 against the page's code in the repository's stand-in browser, on three versions of the page.

| Sequence | master | before the last commit | this branch |
|---|---|---|---|
| List, Close | fails | ok | ok |
| List, switch project, ticket, Close, list button | fails | fails | ok |
| Workers, ticket, Close | fails | ok | ok |
| Forward to a closed ticket, Close | fails | ok | ok |
| Browser Back from a ticket | ok | ok | ok |
| Click inside the logo, and 1 px outside it | fails | ok | ok |
| Page state rebuilt as after a reload, Close | fails | ok | ok |
| Ticket numbered while open, from the All-projects list | fails | fails | ok |
| Ticket numbered while open, from the board | fails | fails | ok |
| Ticket opened at its address, Close | ok | ok | ok |
| Ticket removed while open from the list | shows the board | shows the list | shows the list |
| Ticket opened at its address, numbered while open | fails | fails | fails |

The last row fails the same way on master, so this change didn't cause it. The ticket closes by itself instead of following its new number.

## What I found
- **The approach is sound.** The list stays in place behind the ticket, so the browser keeps the position and no scroll position is stored. That is less code than saving and restoring it.
- **Keeping the history mark in `replaceRoute()` also helps elsewhere.** Switching project inside a list and then closing it no longer leaves an extra board in the Back history.
- **Note, not from this change:** a ticket opened from the All-projects list and numbered while open gets the address `#/LJA-9`, without its project. Closing works. From reading the code, reloading at that address would not find the ticket. The line that builds the address is the same on master.
- **Note:** after a reload, the right list comes back but from its top. The build report says so, and the ticket asks only for the list.
- **Code standards:** the change adds no comments and no escape hatches. The tests it changed had expected the behaviour this ticket takes back.
- **Author's notes:** the design note and build report match the code. The design note's file list leaves out `mission-control/README.md`, but the report names it.

## What I could not check
- My own run of the page against a live server needed an approval nobody was here to give. The live evidence is therefore the orchestrator's Chrome run.
- Browser Back from a ticket opened from a list has no browser case of its own at the three widths. I saw it hold in the stand-in browser, and the Close button takes the same step in Chrome.
- I did not check a real phone or tablet, Safari or Firefox, or rows that change order while a ticket is open.

Nothing is listening on ports 7160 to 7169, the repository is unchanged, and I removed my one temporary file.

CHECK done-check 1: PASS - The orchestrator's Chrome run closed a ticket from a scrolled All tickets with Close, Escape and a click beside it at all three widths, and the row, position and address were the same.
CHECK done-check 2: PASS - The same Chrome run did this from the Overview's lists at all three widths and came back to the same place.
CHECK done-check 3: PASS - The Chrome run opened a ticket through Needs you over both views and closing it returned to that view at the same place.
CHECK done-check 4: PASS - The Chrome run opened and closed two tickets in a row from each list, and Back then led to the board shown before the list.
CHECK done-check 5: PASS - The Chrome run covers a direct address, a ticket from the board, the logo and a reload at all three widths, and my own sequences agreed.
CHECK done-check 6: PASS - Back from a ticket opened from a list showed that list in my stand-in browser run, and Close takes the same step back in Chrome.
CHECK typing: PASS - The diff is plain JavaScript and adds no type assertion, ignore directive or other escape hatch.
CHECK comments: PASS - The diff adds no comment to any JavaScript file.
CHECK subtract: PASS - Both calls that hid the list behind a ticket were removed, along with the old check that expected the board.
CHECK lean: PASS - The new closing function reuses the existing one that shows the board, which the logo, Wall and list buttons still need, and nothing is left unused.
CHECK notes: PASS - The design note and build report describe what the code does, including the list being at its top after a reload.
CHECK docs: N/A - The repository has no scripts/docs-standard.json; the mission control README was corrected and matches the code.

DECIDED: Closing a ticket takes you back to the list you opened it from, at the same place, and no longer always to the board.
DECIDED: The list stays visible but dimmed behind an open ticket, which is how your place in it is kept.
DECIDED: The logo always leads to the board, and a ticket opened from a saved link still closes to the board.

VERDICT: PASS+NOTES
