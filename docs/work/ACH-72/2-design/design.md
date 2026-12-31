# ACH-72 design

## Found
- `retry` in `orchestrator/lib/decisions.mjs` calls `sendBack` (set aside, forget). `resume` (CLI `--keep`) already does the carrying on.
- `resume` refuses while `state.working[id]` is set, and `applyDecisions` itself sets it while it applies. So the write and the CLI's checks must be apart.
- A ready-to-merge ticket's verdict and log entry are on its branch only, and `reopen` restores them.
- Its record held no finding and no session (found by the verifier): `settle` now stores both. A later merge failure drops that finding, so the failure's reason is what carries on.
- Applying a request can forget the whole ticket record, so the result needs a home of its own for the page to read.
- The page server may sit behind a local proxy, where every peer is 127.0.0.1.

## Shapes considered
1. A `keep` flag on the `retry` request. Two meanings under one name, and a lost flag means a fresh start.
2. A second action `restart` (chosen). One table entry each; the default can only carry on.
- Result for the page: (a) read back the log, fragile text parsing; (b) `answers/<id>.json` per ticket, matched by the request's time (chosen).
- Confirm: (a) `window.confirm`, which stalls the browser check; (b) the buttons swap in place (chosen).

## Chosen
- `retry`: branch there → carry on; gone → fresh, and says why. `restart`: what `retry` did. Both stay filed while `state.working[id]` is set.
- `request(dir, id, action, note, from)`; `from` is built in `mission-control/lib/origin.mjs` from a fixed set of words, so no address or name line can reach a file. A forwarded-for header means another device.
- The page server logs the request at once; the result line adds "asked <time> from <from>".

## Removed or simplified
- `resume` and the page's `retry` share one write (`carryOn`) instead of growing a second one.
- The worker's own action check goes: `request` already refuses an unknown action, with the same status 400.
- `openState().log` and the page server share one log-line writer.

## Files
orchestrator/lib/{decisions,state}.mjs, mission-control/{server.mjs,lib/{worker,data,origin}.mjs,public/index.html}, tools/verify/{flows,drive}.mjs, tests, both READMEs, docs/05-unverified.md.

## Risks
- ACH-64/66/70 touch the same page file; keep the page edit small.
- The popup's layout checks expect Try again to stay the full-width bottom row on a phone, so Start over goes above it.
