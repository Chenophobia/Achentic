# ACH-39 report

## What changed
`mission-control/lib/data.mjs`'s `statusOf` no longer maps every `resume`-status
entry straight to `"paused"`. It now checks `entry.notBefore` against `now`
(`heldBack`): still ahead → `"paused"`; passed, or never set (a manual send-back)
→ `"queued"`. `tickets()` takes a `nowMs` parameter (default `Date.now()`, same
pattern as the existing `costPerDay`), and only sets `resumesAt`/`heldUntil` when
the status actually is `"paused"`, so a queued ticket never carries a stale,
past "continues at" time. `reason` is cleared only for the one case a limit's
message should not survive into the queue: an expired limit pause. A manual
resume keeps its reason (e.g. "Sent back to the builder on the same branch"),
which the page reads as "continues its earlier work" rather than plain "Queued".

`orchestrator/lib/limits.mjs` splits `nextLimitReset` into an uncapped
`limitReset` plus the existing 6-hour cap, so mission control can ask for the
limit's own named reset time without inheriting the retry-scheduling cap. When
that named reset is later than the next retry (`notBefore`), `heldUntilOf` sets
`heldUntil`; the page then shows "held until X, tries again at Y" instead of a
single time.

`mission-control/public/index.html`: one `pausedText` helper and one
`queuedText` helper replace four separate copies of "Continues …" / "Queued",
across `metaOf`, the all-tickets row, the detail panel and `ticketTip`.

## Removed or simplified
`nextLimitReset`'s regex/zone/occurrence logic is reused by `limitReset` instead
of being copied into mission control. The four hand-built "Continues …" strings
collapse into `pausedText`/`queuedText`.

## How I proved it
`mission-control/test/run-state.test.mjs`: the one existing test that encoded
today's bug (a past `notBefore` still read "paused") now passes a fixed `now`
and is joined by five new tests for the done-check's cases — expired limit →
queued with no reason and no past time, same regardless of a held lock, manual
resume → queued with "continues", still-ahead wait → paused, and both the
both-times and single-time `heldUntil` branches, reusing the exact reset
example already verified in `orchestrator/test/limits.test.mjs`. All five
failed against the pre-change code.
`mission-control/test/run-status.test.mjs`: four new jsdom-level tests cover
`metaOf`, `renderDetail`'s `#dverd`, at both `G.narrow` true and false (the
closest the sandbox gets to the browser's two widths).
`sh scripts/gates.sh`: 399 tests, green.

## What I could not verify
The sandbox cannot start headless Chrome, so I could not take the before/after
screenshots at 1440 and 390 wide the ticket asks for; the jsdom tests above
check the same text and the narrow/wide branch instead.
