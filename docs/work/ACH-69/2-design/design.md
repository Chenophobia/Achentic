# ACH-69 design

## Found
- `fleetBuild` awaits `landFromTree` in its one loop; `catchUp` runs the whole extra round (`work`) inside it.
- So every other finished result, merging or not, waits unread, and keeps its place.
- Base commit 08752ec only added steps 8 and 9 to the ticket text. No code for them exists.
- `work` grants `attempts + maxAttempts` on each entry, so a ticket sent back repeatedly would never run out.

## Shapes considered
1. A queue of finished results in the loop, with flags for "being landed" and "sent back". More state in the loop.
2. One lifecycle per ticket (build, turn, maybe build again) and a lock around merging only.

## Chosen: 2
- `catchUp` returns `retry(finding)` instead of building. It never holds the turn while a builder works.
- Each pool entry is one promise. `retry` loops back to the builder with the same session and attempt count.
- Only an auto-merging pass takes the turn. Blocked, paused and review results are settled at once.
- Rounds after a lost turn share one limit: first send-back's attempts + maxAttempts (today's grant, once).
- `catchUp` looks again after its checks, so a base that moved meanwhile is merged and tested too.
- Waiting for the turn is logged, and noted as `behind` in `state.working`; mission control shows it as `held`.

## Removed or simplified
- `pool` and `waiting` maps become one.
- The extra-round call inside `catchUp` goes; the loop that builds is the only caller of `work`.
- Mission control's fixed "lands once the tickets built alongside it have finished" text goes; it is now false.

## Files
- `orchestrator/lib/pipeline.mjs`, `orchestrator/lib/workers.mjs` (the reason text), `mission-control/lib/data.mjs`
- `orchestrator/test/parallel.test.mjs`, `ship.test.mjs`, `mission-control/test/parallel.test.mjs`
- `orchestrator/README.md`, `docs/05-unverified.md`

## Risks
- Two settles can now overlap. They work in separate trees; git calls are synchronous.
- Port and worker claims stay held by a sent-back ticket, as intended (it is still in work).
