# ACH-72 report

## What changed
- Try again (`retry` from the page) carries on: same branch, tries, session and finding, plus the note. Branch gone: fresh, and the log says why. Work not saved yet: the request stays filed.
- New request `restart` does what `retry` did. In a blocked ticket's pop-up it is Start over, which asks first and names the tries.
- The result is kept in `answers/<id>.json`, so the page can say "carries on from try 3 …" or "starts over, …".
- The page server logs each request at once; the applied line adds when it was asked and from where. `mission-control/lib/origin.mjs` builds those words from a fixed set, so no address or name line is stored.
- A proxied request (forwarded-for header) counts as another device.
- The command line is unchanged.

## Fixed after the verdict
- A passed ticket was stored without its verdict text or session, so Try again on a ready-to-merge ticket gave the builder the first build's prompt. Both are stored now.
- A later merge failure drops the stored verdict, so Try again hands over the failure.
- The test that hid it now checks session, finding and the builder's call for both states. It and a new merge-failure test failed before the fix; 877 tests, gates ok, `drive.mjs all` 73 of 73 after.
- The merge-conflict message now says Start over, and the README's pop-up row names both choices.
- A ticket that passed before this change has no stored verdict or session.
- Merged `master` (ACH-70, ACH-71); kept both sides. Then gates ok (890 tests) and `drive.mjs all` 73 of 73.

## Removed or simplified
- CLI `--keep` and the page share one write (`carryOn`).
- The worker's duplicate action check is gone (`ACTIONS` no longer exported).
- One log-line writer (`writeLog`) for the orchestrator and the page server.

## Proof
- First pass: `sh scripts/gates.sh` ok, 876 tests.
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
