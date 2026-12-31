# ACH-75 design

## Found
- `fleetBuild` in `orchestrator/lib/pipeline.mjs` waits on `Promise.race([...pool.values(), checking])`.
  The list is fixed when the wait starts. A ticket that `watchQueue` or `watchMerging` admits during
  the wait is missing from it, so its end is seen only when an older ticket ends. Until then it stays
  in `pool` and `roomLeft` counts its place as taken.
- Reproduced with stand-in agents: merged, blocked and review cases all leave the third ticket waiting.
- `checking` can also be set during a wait, but `fillAfterCheck` fills by itself, so nothing stalls.

## Shapes
1. The wait also ends when a ticket is added. The loop goes round and races the new list.
2. Each pool promise removes itself and fills. The loop could then see an empty pool while that fill
   is still admitting, and end the run under a ticket. Needs more state to be safe.
3. Replace the race with one wake signal for add, end and check. Moves the finished values into a
   second queue: a rewrite of a loop that otherwise works.

## Chosen
Shape 1. It fixes the cause (a stale list), keeps removal and counting in one place, and is a few lines.

## Files
`orchestrator/lib/pipeline.mjs`, `orchestrator/test/parallel.test.mjs`, `docs/05-unverified.md`.

## Risks
- The wake must be made before the list is read. Both happen in one synchronous step.
- The wake yields no value; the loop already skips an empty result.

## Removed or simplified
Nothing could go: the loop's only spare-looking parts (the empty-pool sleep, the `checking` entry) each cover a case the new signal does not.
