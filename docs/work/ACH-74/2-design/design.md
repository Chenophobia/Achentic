# ACH-74 design

## Found
- `fleetBuild.writeBase` (orchestrator/lib/pipeline.mjs) asks `turn.isFree()` once, then awaits.
- Awaits inside it: `askFiled` (GitHub) in `drainInbox`, `notify` between inbox entries and between decisions, `closeMerging` in a rejection.
- A merge can take the turn at any of them. Commits made after that (ticket, addition, review note, rejection, removed wait) sit on an unchecked merge, and `checkBase` runs `git reset --hard` when it fails.
- Only the fleet has merges beside these writes. `decide`, `awaitCheck` and the one-at-a-time path run with no merge in flight.

## Considered
1. Ask GitHub first, check the turn afterwards. Closes only the first await; notes and rejections keep the gap.
2. Re-check the turn before every commit. Many checks in three files, and a new await reopens it.
3. `writeBase` holds the merge turn for everything it does. One place, covers every await.

## Chosen: 3
`turn` already serialises writes to the base branch, and `writeBase` already used it when an owner's merge waited.
It now always does. A merge that comes up meanwhile waits for it.
The holder is named only when an owner's merge is waiting, so `mergeTurns` tracks the holder object, not just its id.

## Removed or simplified
- The `merging === undefined ? apply() : turn(...)` branch and the inner `apply` closure go: one path.

## Files
- orchestrator/lib/pipeline.mjs, orchestrator/test/parallel.test.mjs, orchestrator/README.md, docs/05-unverified.md

## Risks
- A finished ticket now waits while GitHub or an alert answers, without saying for whom (seconds; both have time limits).
- An owner's merge filed during that same hold is also not named to tickets waiting behind it.
