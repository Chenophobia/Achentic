# ACH-70 report

## Changed (`mission-control/public/index.html`)
- Close, Escape and a click beside the ticket go one step back when the page opened the ticket, so All tickets or the
  Overview shows again. A ticket opened at its address still closes to the board.
- The list stays in place behind the ticket, so the browser keeps the scroll position. It shows dimmed around the pop-up.
- A click on the logo still shows the board. It lands on the pop-up's backdrop, so the handler checks the logo's rectangle.

## Removed or simplified
- Both `setPlace()` calls that hid the view behind a ticket. No scroll position is stored.

## Proof
- Before the fix: 6 of the new page tests failed, and every new return-to-list case of the `board` flow failed
  (points 1, 2, 3, 4 and the reload part of 5), at 1280, 820 and 390. Committed first.
- After: `sh scripts/gates.sh` exit 0, 841 tests pass; `drive.mjs all`: 68 flows passed.
- The logo, direct-address and board-card cases of point 5 passed before and after: they guard what ACH-62 fixed.

## Checks I changed because they expected the old behaviour
- `board`: removed "a ticket opened from All tickets, Close" (expected the board).
- `live-log`: no longer requires the Overview to be hidden under the open ticket.
- `ticket-popup`: "Overview hides underneath" became "closing shows the Overview again".
- `merged`: closing from All tickets now expects All tickets, then uses the logo to reach the board.

## Gate failures
- The first full check after the fix failed 5 of 68: the old expectations above (live-log at three widths).
  Updated; the second run was clean.

## Not verified
- A real phone or tablet, Safari, Firefox.
- A refresh that reorders rows while a ticket is open: the scroll position stays, the row may move.
- After a reload the right list shows, but from its top.
