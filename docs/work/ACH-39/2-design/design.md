# ACH-39 design

## Found
`statusOf` in `mission-control/lib/data.mjs` maps any `entry.status === "resume"`
straight to `"paused"`, no matter whether `entry.notBefore` is past. The orchestrator
sets `notBefore` only on a limit pause (`pipeline.mjs` `settle`); a manual send-back
(`decisions.mjs` `resume`, `ship.mjs` `sentBack`) never sets it, so it is already
`undefined` the moment such a ticket is queued again — today it still shows "Paused"
with no time. `entry.reason` holds the limit message for a limit pause and a plain
sentence ("Sent back to the builder on the same branch", or a failed-check reason)
for a manual one. `resumesAt` is always `entry?.notBefore`, so once a limit's wait
passes, the wall keeps showing that stale, past time. `orchestrator/lib/limits.mjs`
already parses a named reset time out of the message but caps it at 6h (so the
retry-every-30-min fallback kicks in); mission control has no equivalent.

## Shapes considered
1. Add a `resumed` boolean flag computed in `tickets()`. Rejected: duplicates what
   `notBefore`'s presence/absence already tells us.
2. Recompute everything in `public/index.html` from raw `entry` fields sent as-is.
   Rejected: pushes time logic into the page, which the ticket asks to keep to words.
3. Decide "paused" vs "queued" in `statusOf` from `notBefore` vs now; clear `reason`
   only for the expired-limit case (notBefore was set); keep it for a manual resume
   (so the page can tell "continues its earlier work" from a plain queued ticket by
   reason being present). Chosen: reuses existing fields, one small branch.

## Files touched
- `orchestrator/lib/limits.mjs`: split `nextLimitReset` into an uncapped `limitReset`
  plus the existing 6h cap, so mission control can read the full named reset.
- `mission-control/lib/data.mjs`: `statusOf` takes `now`; `resumesAt`/`heldUntil`
  only set when actually paused; `reason` cleared for the expired-limit case.
- `mission-control/public/index.html`: one `pausedText` helper replaces the
  "Continues …" string built four times; `metaOf`, the all-tickets row, the detail
  panel and the tooltip all route through it and gain a queued-but-resumed line.
- Tests: `mission-control/test/run-state.test.mjs`, `run-status.test.mjs`.

## Removed or simplified
The four places that each built `Continues ${clock(...)}` by hand collapse into one
`pausedText` helper; `nextLimitReset`'s regex/zone math is reused by `limitReset`
instead of a second copy in mission control.

## Risks
The existing test asserting a `notBefore` in the past still reads "paused" encoded
today's bug as a fixture that is now behind real time; it must change to a future
`notBefore` or it will fail for the right reason. Screens cannot be screenshotted
inside the sandbox; proven with jsdom-level narrow/wide checks instead.
