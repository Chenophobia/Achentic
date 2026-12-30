# The ticket board is always one click away

Short name: Board always reachable
In one sentence: You get back to the ticket board with one click from anywhere, also by clicking the logo, and a ticket opened from a link can be closed again.
Change: fixed
Preview: /#/overview

## Goal
The owner gets from the Overview, from All tickets and from an open ticket back to the board with one click, however the page was opened, and the logo leads to the board from anywhere. On 2026-12-30 the owner was stuck on the Overview: nothing they clicked closed it, and the board behind it looked empty.

## Done-check (must be able to pass or fail)
Each point at computer width (1280), tablet width (820) and phone width (390).

1. In a tab opened directly at the Overview's address, so that the tab has nothing to go back to, each of these shows the board: the Overview button, Escape, and at phone width the Wall button. "Shows the board" means: the Overview is gone, the six phases are on screen, and the address is the board's address for the chosen project. The same holds after a reload with the Overview open, also the reload offered by the bar "Mission control was updated".
2. The same in a tab opened directly at All tickets, with the All tickets button, Escape and Wall.
3. In a tab opened directly at a ticket's address, as a saved or shared link opens it, the Close button, Escape, Wall and whatever else closes a ticket today close it and show the board.
4. Closing never leads to another view. With a ticket opened first and All tickets after it, Wall or the All tickets button shows the board, not the ticket again. With the Overview opened first and All tickets after it, closing All tickets shows the board, not the Overview.
5. A click on the logo in the top strip shows the board: from the Overview, from All tickets, from an open ticket, and with Needs you or the Legend open. It closes whatever is open and keeps the chosen project. The logo can be reached with the keyboard and pressed with Enter, tells a screen reader where it leads, and shows the pointer of a link.
6. The browser's own Back button still goes one step back: board, Overview, Back shows the board; board, ticket, Back shows the board.
7. Until the first data has arrived, the board and the Overview say that they are loading. Before the server has answered they show neither "0 working" nor "No project has run yet". When the server answers with a mistake, the message of today shows.
8. The project tabs still switch the project inside the Overview and inside All tickets without closing them, as today.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- A browser check for each of the points 1 to 5 and 7 that fails on the page as it is today and passes after the change, at the three widths.
- Pictures at phone and computer width: the Overview opened directly, and the board after one click on the logo.

## Known
- Found on the live version 2.7.1 on 2026-12-30. A fresh tab opened at the Overview's address: pressing Overview changes nothing. A fresh tab opened at a ticket's address: neither Escape nor Close closes the ticket. At phone width, a ticket's address, then All tickets, then Wall: the ticket is back instead of the board. Opened from the board, each of them closes as it should.
- A tab ends up like this after a reload, after the reload the update bar offers, from a bookmark or a restored tab, from a link someone saved, and after signing in.
- At computer width the top strip has no Wall button, so the open view's own button is the only way back today. The phone bar has Wall.
- The owner asked on 2026-12-30 that a click on the logo leads straight to the board. The logo shows at all three widths and does nothing today.
- With a slow server the page showed an empty board with "0 working", and "No project has run yet" in the Overview, for more than ten seconds before the tickets came. That read as "the board is gone".
- This ticket changes the page only. How quickly the server answers is another ticket's work.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch the orchestrator checked out. Do not push.
