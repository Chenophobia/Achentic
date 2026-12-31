# Try again carries on from the work that is there, and the log says where a request came from

Short name: Try again keeps the work
In one sentence: Try again on a blocked ticket carries on from the work that is already there instead of starting from zero, and the log shows when and from what kind of device each request came.
Change: fixed
Preview: /

## Goal
A blocked ticket usually holds nearly finished work from several tries. One press on Try again should let a builder carry on from that work with the finding of the last check, the way `orchestrator.mjs retry <id> --keep` does. Today the press starts the ticket from zero and sets the work aside on a `stale/` branch, without a question, from a button that sits on the board card, in Needs you and in the ticket's pop-up. Afterwards nothing shows when the request was made or from where.

## Done-check (must be able to pass or fail)
1. Carrying on is what Try again does. A ticket that is blocked or ready to merge, with its branch in place, gets a `retry` request the way the page files it (`request(dir, id, "retry", note)`), and the request is applied. Then the ticket waits to continue (status `resume`) on the same branch with its commits, its count of tries, its saved session and the finding of the last check. A note is added to that finding and, as today, to the ticket text under "Notes from your review". No `stale/` branch is made. The next start is logged as continued and the builder gets the finding and the note.
2. When the branch is gone, the request starts the ticket fresh as today and the log line says that it started fresh and why. When the ticket's work is not saved yet (it is still marked as in work), the request stays filed and is applied at the run's next look after the work is saved. It never turns into a fresh start by itself.
3. Starting from zero stays possible, on purpose only. A request of its own kind (for example `restart`) does what `retry` does today: the old attempt is kept as `stale/<id>-<time>` and the ticket goes back into the queue from zero. On the page it is a second, quieter choice in the pop-up of a blocked ticket, beside Try again, and it asks once before it is sent and names what is set aside (for example "Start over sets the work of 3 tries aside"). The button on the board card and in Needs you only ever carries on. A view-only page offers neither, as today.
4. What the page says after a press tells the two apart, from the applied result: for example "carries on from try 3" or "starts over, the old work is kept as stale/…".
5. Every request leaves a trace. When the page's server accepts a decision request, it writes a line to that project's log at once: the ticket, the kind of request, whether a note came with it, and where it came from in words that hold no address: this machine or another device, and the kind of browser or program as far as its name line tells (for example "Safari on a phone", "Chrome on a computer", "a headless browser", "a command line program"). The same words travel in the request file, and the line that reports the applied request repeats them with the time it was asked (for example "retry done, asked 03:43:41 from another device, Safari on a phone: …"). A request file that did not come through the page is reported as such. No internet address, no device name and no full name line of a browser is written to any file.
6. The command line stays as it is: `retry <id>` starts fresh and `retry <id> --keep [--note …]` continues. `orchestrator/test/keep-tickets-running.test.mjs` and `orchestrator/test/stop.test.mjs` stay unchanged.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- Tests for points 1, 2, 3 and 5 that fail on the code as it is and pass after the change.
- A browser check in `tools/verify/flows.mjs` for points 3 and 4 at computer and phone width: Try again on the demo's blocked ticket carries on, Start over asks first and sends only after the answer.

## Known
- On 2026-12-31 two blocked tickets, each after three tries and with the work nearly done, were started from zero by one such request each: one in this project (applied 03:19:48 UTC) and one in another project (applied 03:43:41 UTC). The work was put back by hand from the `stale/` branches. Nobody who was asked had sent the requests.
- What the records showed: the only code that files a request is the page's server (`decide` in `mission-control/lib/worker.mjs`, which calls `request` in `orchestrator/lib/decisions.mjs`). Neither request carried a note. One was applied by the `decide` run that the server starts when no run holds the lock, the other at the run's next look, so each was filed at most about a minute before it was applied. No builder, check or session on the machine made a call to the live page in those minutes.
- What the records could not show: who or what pressed. The server writes no line for a request, the request file with its time is removed when it is applied, and the copy that `applyDecisions` puts on the ticket's record is wiped by `forgetTicket` in the same step.
- The page sends the request straight from the button (`tryAgain` in `mission-control/public/index.html`) without a question: from the blocked card on the board (`data-act="retry"`), from Needs you and from the pop-up. On a phone one touch is enough.
- `retry` in `orchestrator/lib/decisions.mjs` calls `sendBack`, which sets the branch aside and forgets the ticket. `resume` in the same file is what `retry --keep` uses; it refuses when the branch is gone or the ticket is still in work.
- Allowed test changes, because these tests pin the behaviour this ticket changes. In `orchestrator/test/decisions.test.mjs` the test "sending a ticket back adds the note to it, keeps the old work and builds again" expects a `stale/*` branch after a filed `retry`: it may be changed to expect point 1, and what it expected moves to a test of the new start-over request. In `tools/verify/flows.mjs` the Try again steps on the demo ticket `LJA-5` (pop-up and Needs you) may be extended for the second choice. No other existing test should need a change. If one does, stop and say which.
- The page check and the tests never touch live data: `tools/verify/drive.mjs` starts its own server on a free port with a made-up home. That was checked while looking for the cause and is not the fault.
- ACH-64, ACH-66 and ACH-70 change the same page file. Expect to merge with them.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-72`. Do not push.
