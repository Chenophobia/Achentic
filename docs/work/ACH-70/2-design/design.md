# ACH-70 design

## Found
- ACH-62 sends Close, Escape and a click beside the ticket to `showBoard()`, which only goes back when the previous entry is the bare board.
- `openDetail()` calls `setPlace()`, which hides the list (`display:none`) behind the ticket.
- On a phone and elsewhere the logo is reached through the dialog's backdrop, so the backdrop handler serves both "beside" and "logo".

## Shapes considered
1. Save `scrollTop` when a ticket opens and put it back on close. New state, and it has to match Back and reload.
2. Put the view and the scroll position into `history.state`. More state, same effect.
3. Do not hide the list at all: the ticket is a modal over whatever is behind it. The browser keeps the place itself.

## Chosen: 3
- Delete both `setPlace()` calls for ticket routes.
- `closeTicket()`: an entry the page pushed (`history.state !== null`) goes one step back; a direct address shows the board.
- Close, Escape and backdrop use `closeTicket()`. The logo and Wall keep `showBoard()`.
- A backdrop click inside the logo's rectangle counts as the logo.
- `replaceRoute()` renames an entry, so it keeps the entry's mark. Without that, a ticket numbered while open (or a
  tab switch) lost the mark and was taken for a direct address.

## Removed or simplified
- `if (push) setPlace();` in `openDetail()` and `setPlace();` in `applyRoute()`: opening a ticket no longer changes the view behind it.
- The board flow case that expected the board after closing a ticket opened from All tickets (this ticket takes that back).

## Files
`mission-control/public/index.html`, `mission-control/test/board.test.mjs`, `tools/verify/flows.mjs`.

## Risks
- A list can now sit behind a ticket reached with Forward. It is hidden by the modal, and closing sets the view from the address.
- A refresh can reorder rows while a ticket is open. The scroll position stays, the row may move.
- After a reload the list comes back, but at its top.
