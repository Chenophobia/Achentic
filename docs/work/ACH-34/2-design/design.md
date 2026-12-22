# ACH-34: no waiting for the round

## What I found
`runOnce`'s `room>1` path (`handleTogether`) builds a fixed batch via
`Promise.all` (a hard barrier), then lands every ticket sequentially in *start*
order once all have settled. A free place waits for the whole batch; the
inbox/decisions are read once, before it starts. ACH-30's `watchMerging` already
polls pull requests during a build via a self-rescheduling timer, without
touching the main checkout (worktrees keep it on base and clean).

## Shapes considered
1. Let `handleTogether` refill itself per settled promise — same mechanics as
   (2), less clear what "the round" still means.
2. A pool inside one `runOnce` call: admit loop, `Promise.race` over in-flight
   builds, land each the instant it settles, a second ticker that drains the
   inbox/decisions and refills on its own cadence. Chosen: reuses
   `taken`/`treeOrBlock`/`buildInTree`/`landFromTree` untouched.
3. Each `runOnce` call does one admit/settle step then returns. Rejected: a
   started build's promise would have nothing left awaiting it.

## Files touched
`orchestrator/lib/pipeline.mjs` (pool replaces `handleTogether`; `watchMerging`'s
timer extracted into a shared `ticker`); `parallel.test.mjs` + `ship.test.mjs`
(new pool tests; three existing tests pinned with `waitMs` since landing is now
completion-order, not start-order).

## Removed or simplified
`handleTogether`'s `started` array and its "build all, then land all in start
order" shape are deleted. `watchMerging`'s timer became one shared
`ticker(nextDelayMs, task)` instead of duplicated code.

## Risks
- Completion-order landing can flip which of two tickets needs the "bring up to
  date" dance — pinned with `waitMs`, as `ship.test.mjs` already does elsewhere.
- A building ticket holds no `state.tickets` entry, so the in-memory pool map is
  the only guard against admitting the same id twice.
- An account-limit pause must stop new admissions for the rest of this call
  without cancelling tickets already building.
