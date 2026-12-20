# ACH-13: report

## What changed
`data.mjs`: `statusOf` gains the missing `resume` → `paused` case (step 3's
bug); `tickets()` exposes `resumesAt`. New `runState()` resolves building/
waiting/stopped/idle into `overview()`: lock held → building; `waiting.json`
→ waiting, with its reason/since/until/tickets; else reuse `pipeline.mjs`'s
`queue()` — zero ready is idle, otherwise stopped with the count and the
last `run: ` line's time and text. `server.mjs` adds `ACHENTIC_MC_RUN_COMMAND`
(templated with `{repo}`) as a stopped project's `run.command`. `index.html`:
`WORDS`/`ORDER`/the chamber filter gain `paused`; `metaOf`/`ticketTip`/the
panel/All tickets show its continue time; `needs()` gains one entry per
stopped project via `shownApps()` (All vs one project share the one list),
counted by `needsCountFor`; the top bar, tab and Overview card show the
waiting phrase; `#tots i` gets a max-width + ellipsis, full text in `title`.

## Removed or simplified
Nothing deleted; the simplification is reusing `queue()` over a second
"ready now" implementation (design.md, shape B).

## How this was proved
`run-state.test.mjs` (7, new): the four states, the held-back exclusion, a
future resume still counting, `statusOf`/`resumesAt` for paused. `run-status.
test.mjs` (9, new): the two wordings, `metaOf`/`ticketTip`, a paused card
surviving its chamber filter, `needs()`/`needsCountFor` filtered by project,
state clearing on refresh, the tab badge. `mission-control.test.mjs` (+2): a
real server's stopped run and the custom run command. Full suite: 224 pass
(206 before); `sh scripts/gates.sh`: ok. A `run-state` browser flow covers
steps 4/5/6, reusing `width === 390` for step 8; `drive.mjs` gained a
`setRun` ctx helper — syntax-checked only, since headless Chrome cannot
start here; the orchestrator runs it next.

## What was not verified
The `run-state` flow itself never ran, and step 8 is asserted only at 390px.
No real multi-hour pause was reproduced; `waiting.json`'s shape comes from
`unattended.test.mjs`, not a live run.

## Playbook
Followed **feature**: shows state the backend already computes, plus the named `resume` bug.
