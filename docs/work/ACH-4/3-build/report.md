# ACH-4 build report
## What changed and why
`checkNeedsNotice` now tracks `ticketsLoaded`/`watchLoaded` instead of one
`seenNeeds === null` check plus a one-shot `watchSeeded` flag, and bails out
while `S.loaded` is false. Fixes two interacting causes: (1) `renderAll()`
runs once before `refresh()`, with empty data, and used to consume the
one-time seeding slot with an empty baseline — so real data looked entirely
new. The `!S.loaded` guard stops that call from touching notice state. (2)
Whichever of tickets/monitoring reported in first used to seed the only
baseline; the second source was diffed against a baseline that never
included it. Now each source has its own flag, and diffing starts only once
both are true, reseeded at the exact call that completes the picture.
## Removed or simplified
Two flags became three, but the branch count didn't grow: the old
`fromWatch && !watchSeeded` branch folds into the same `!complete ||
!wasComplete` guard that replaces `seenNeeds === null`. Nothing else in
`needs()`/`needKey`/`renderRail` changed.
## How I proved it
- `mission-control/test/notice.test.mjs` (new): loads the real inline
  `<script>` into a `node:vm` context (no new dependency) with a minimal
  DOM/canvas/fetch stub, then drives `needs()`/`checkNeedsNotice` directly,
  as `renderRail` does: tickets-first, monitoring-first, a genuinely empty
  first ticket answer, the page's own premature call, disappear-then-reappear.
- Checked out the pre-fix file and reran the test: failed 3 of 5, with the
  exact symptom from the ticket — a notice naming already-waiting tickets,
  silence for the already-waiting error. Restored the fix: all 5 pass.
- `sh scripts/gates.sh`: green, 159 tests including the 5 new ones.
## Gate failures and how I resolved them
None on the final run. While building the `vm` harness the inline script
threw on missing `document.documentElement` and `box.children`/
`insertBefore` (`sync()` does real DOM list-diffing) before the fake node had
a parent/children/insertBefore/nextSibling — harness bugs, fixed before the
first green run, not gate failures.
## What I could not verify
Done-check steps 1/2 (watching the real page in a browser at 1440/390px)
were only read from the code via the extracted logic, not seen in a
browser — this sandbox cannot start headless Chrome; the orchestrator's
drive step runs after this. Starting the real server against a `--live`
demo home for a plain-HTTP check was also blocked by this sandbox's
permission mode; the `vm` test plus the gate run stood in for it.
