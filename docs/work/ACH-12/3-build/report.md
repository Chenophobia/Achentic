# ACH-12 report

## What changed and why
Ideas now carry the id they will get. `sensors/lib/tickets.mjs` gains
`forecastIds(repo, count)`, the one function both sides call: `drainInbox` (once per
batch, not per file) and mission control's `inbox()`, which attaches `number` and
`forecastId` to each idea plus a `waitsFor` computed the way queued tickets already get
one. `orchestrator.mjs status` gets new `<id>: idea — <title>` lines from the same
function (`inboxIdeas`). `index.html`'s `label()` reads `t.forecastId ?? t.id` instead of
regexing the raw 13-digit filename into `'new'`; `metaOf()` shows "Waiting for …" for an
idea as it already did for a queued ticket. The raw filename stays `t.id` for routing,
the hash and `GET /api/:app/tickets/:id` — only the label changed, so both addressing
schemes in done-check item 7 are untouched by construction. The chamber sort already
broke status ties on `t.number`, so a real forecast number there keeps a
soon-to-be-numbered card in place. `openDetail` now remembers the selected ticket's
`number`; if its key vanishes on refresh (renumbered) but a ticket with that number has
appeared, the panel switches to it instead of closing. One README line names the
forecast for what it is.

## Removed or simplified
`drainInbox` no longer rescans the repository tree once per inbox file to find "the next
free number" — it calls `forecastIds` once for the whole batch. `nextId` is now a
one-line call into `forecastIds(repo, 1)[0]` instead of its own copy of the arithmetic.

## How I proved it
- `node --test orchestrator/test/*.test.mjs sensors/test/*.test.mjs intake/test/*.test.mjs mission-control/test/*.test.mjs`: 206 pass, including the pre-existing inbox tests and new ones:
  - `sensors/test/tickets.test.mjs`: the done-check's literal example (ACH-1..9 + three inbox files → ACH-10/11/12), numbers already taken under `tickets/rejected` and loose under `tickets/`, and that `forecastIds` predicts what calling `nextId` once per file (as the orchestrator does) gives — step 4.
  - `mission-control.test.mjs`: a single idea's `forecastId`/`number`; three ideas forecasting sequential ids in filename order, never `"new"`; a `Depends on:` line showing up as `waitsFor` — steps 1, 3, 5.
  - `orchestrator.test.mjs`: `status` lists an idea under its forecast id — step 2.
- `sh scripts/gates.sh`: green (lint, types, knip, duplication, the test suite above).
- `tools/verify/flows.mjs` gained an `idea` flow (all three widths): opens the demo home's inbox idea, checks its card and panel show the forecast id (not `"new"`) and its `Depends on: LJA-11` as "Waiting for", opens the panel, then drives a new `renumberIdea` ctx helper (`tools/verify/drive.mjs`) that moves the file from `inbox/` to `tickets/ready/<realId>.md` as `drainInbox` would, and asserts the panel stays open under the new key. Steps 1-3 and 6.

## Gate failures and how I resolved them
None; gates passed on the first run after implementation.

## What I could not verify
The sandbox cannot start headless Chrome, so I could not run `node tools/verify/drive.mjs idea` (or `all`) myself; the orchestrator runs it after this build and saves the output to `.verify-evidence/orchestrator-drive.txt`. Everything else (steps 1, 2, 3, 4, 5 of the done-check) is covered by the unit/integration tests above, which did run.
