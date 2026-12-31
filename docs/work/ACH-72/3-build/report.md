# ACH-72 report

## What changed
- Try again (`retry` from the page) carries on: same branch, tries, session and finding, plus the note. Branch gone: fresh, and the log says why. Work not saved yet: the request stays filed.
- New request `restart` does what `retry` did. In a blocked ticket's pop-up it is Start over, which asks first and names the tries.
- The result is kept in `answers/<id>.json`, so the page can say "carries on from try 3 …" or "starts over, …".
- The page server logs each request at once; the applied line adds when it was asked and from where. `mission-control/lib/origin.mjs` builds those words from a fixed set, so no address or name line is stored.
- A proxied request (forwarded-for header) counts as another device.
- The command line is unchanged.

## Removed or simplified
- CLI `--keep` and the page share one write (`carryOn`).
- The worker's duplicate action check is gone (`ACTIONS` no longer exported).
- One log-line writer (`writeLog`) for the orchestrator and the page server.

## Proof
- `sh scripts/gates.sh`: `gates: ok`, 876 tests, 0 failures.
- `drive.mjs all` through the check request: 73 of 73, with the new `try-again` flow at 1440, 1100 and 390. Screenshots read at 390 and 1440.
- On an export of the old code, six new tests fail. The seventh (`originOf` alone) passed only because the new module was copied in for it.
- One allowed test changed: the send-back test now files `restart`. `keep-tickets-running` and `stop` are unchanged.
- `tools/verify/drive.mjs` got a `decide` helper so the flow can apply a filed request to the demo project.

## Failures on the way
- One new test failed: its helper picked the builder's prompt wrongly (the finding contains "VERDICT:"). Fixed in the helper.
- Two shell lines and one write to the temp folder were refused. Done with plain commands and the file tools.

## Not verified
- The words for a real phone or tablet over the private network; only made-up name lines. An iPad that names itself a Mac reads as a computer.
- A real builder continuing after a press (the tests use the fake one).
- Merging with ACH-64, ACH-66 and ACH-70.
- No delegated implementation and no second reviewer in this run; the non-author verdict is the orchestrator's.
