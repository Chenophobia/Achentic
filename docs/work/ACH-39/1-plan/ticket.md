# The wall says truthfully why a ticket is not building

Short name: True waiting state
In one sentence: A ticket that is only waiting for its turn shows as queued, and a ticket held by a usage limit says until when, so nothing looks stopped when it is not.

Version: fix

## Goal
On 2026-12-22 at 07:48 UTC the owner read four tickets on the wall as stopped. They were not: the usage limit that had paused them overnight was gone, a run was building two other tickets, and these four were waiting for a free place. The wall still showed each as "Paused", with "Continues 07:46", a time already past, and under it the limit's message from the night. After this ticket the wall shows a waiting ticket as waiting, and shows "Paused" only while something really holds the ticket.

## Done-check (must be able to pass or fail)
Tests go in `mission-control/test/`, on the made-up home the other tests use. Steps 1 to 5 are tested on the data the page receives; step 6 in the browser flow.
1. A ticket that a limit paused, whose wait time has passed, while a run is active and its places are taken: its state is queued, not paused, and it carries no limit message.
2. The same ticket while no run is active: queued as well, and the wall's line for the run says, as today, that no run is going.
3. A ticket that was sent back to continue its earlier work and is waiting for a place: queued, and it says that it continues its earlier work.
4. A ticket whose wait time is still ahead: paused, with the time the run tries again. When the limit's message names its own reset time (for example a weekly limit that resets the next day), the ticket shows both: held until that reset, tries again at the nearer time.
5. No ticket ever shows a time that is already past as the time it continues.
6. In the browser, at 1440 and at 390 wide: a tile and the open ticket of the case of step 1 read "Queued" with "waiting for a free place"; those of step 4 read "Paused" with both times. The counts at the top count the ticket of step 1 as queued.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests of steps 1 to 5, each failing without the change.
- Screenshots of step 6 at both widths, before and after.

## Known
- The state comes from `statusOf` in `mission-control/lib/data.mjs`: every ticket the run has marked to continue is called paused, whatever its wait time. The time is passed on as `resumesAt`.
- The words are in `mission-control/public/index.html`: the list `WORDS`, and four places that print "Continues" or "Paused, continues" with the time and the reason.
- The run keeps the limit's own message as the ticket's reason. Reading a reset time out of it is new; a message without one stays as it is.
- The run tries again every half hour while a limit holds. That stays: it is how a limit that the owner lifts early is noticed. This ticket changes only what the wall says.
- ACH-27, ACH-28 and ACH-29 reshape the same page. Keep the change in the page to the words and the state.
- Do not start mission control on its usual port while you build this; the tests start their own on the ticket's ports.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-39`. Do not push.
