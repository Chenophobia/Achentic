# Closing a ticket takes you back to where you opened it

Short name: Ticket closes back to its list
In one sentence: A ticket you opened from All tickets or from the Overview closes back to that list, at the place you were, instead of jumping to the board.
Change: fixed
Preview: /#/tickets

## Goal
The owner looks through All tickets or the Overview, opens a ticket, reads it and closes it, and is back in the same list at the same place, ready to open the next one. Since ACH-62 every close shows the board, so after each ticket the owner has to open the list again and find the place again.

## Done-check (must be able to pass or fail)
Each point at computer width (1280), tablet width (820) and phone width (390).

1. All tickets, scrolled down, a row opened, the ticket closed with its Close button: All tickets shows again, the row that was opened is on screen at the place it was, and the address is that of All tickets for the chosen project. The same with Escape and with a click beside the ticket.
2. The same from the Overview: a ticket opened from one of its lists closes back to the Overview at the same place.
3. The same when the ticket was opened through Needs you while All tickets or the Overview was showing: it closes back to that view.
4. Several in a row: open a ticket from the list, close it, open another, close it. Each close shows the list. The browser's Back button afterwards leads to what was shown before the list, never to a ticket that was already closed.
5. What ACH-62 fixed stays as it is. A ticket opened directly at its address (a fresh tab, a saved link) closes to the board. A ticket opened from the board closes to the board. A click on the logo shows the board from any open ticket, wherever it was opened. After a reload with a ticket open, closing it shows the list it came from or the board, and never leaves the ticket open.
6. The browser's Back button with a ticket open that came from a list shows that list, as today.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A browser check for each of the points 1, 2, 4 and 5 that fails on the page as it is today and passes after the change, at the three widths.

## Known
- Found on the development copy on 2026-12-30, right after ACH-62 was merged: All tickets, a row clicked, Close: the board shows. On version 2.7.1 the same steps showed All tickets again. Whether 2.7.1 also kept the place in the list was not checked.
- ACH-62 made every close show the board on purpose; its decision log entry says "also for a ticket that was opened from one of those lists". Its done-check asked for that only for tickets opened by their address and for the views that could not be closed. This ticket takes that one sentence back and keeps the rest.
- In `mission-control/public/index.html`, `visit()` marks a history entry that was opened from the board, and `showBoard()` goes one step back only when that mark is there; otherwise it replaces the address with the board's. Opening a ticket hides the list behind it, so the place in the list has to be kept on purpose.
- The checks of ACH-62 in `tools/verify/flows.mjs` and `mission-control/test/board.test.mjs` cover the cases that must keep working.
- This ticket changes the page only.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-70`. Do not push.
