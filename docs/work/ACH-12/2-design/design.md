# ACH-12 design

## Found
No real prior attempt exists on this branch (only the ticket-filing commit, already an
ancestor of HEAD). `nextId(repo)` in `sensors/lib/tickets.mjs` already scans all of
`tickets/` recursively, so it already covers ready/rejected/loose files. `drainInbox`
calls `nextId` fresh before each commit. Mission control's `inbox()` builds idea entries
with `number: undefined`; `index.html`'s `label()` turns a 13-digit-prefixed id into the
literal `'new'`. The chamber sort already breaks ties on `t.number` (`?? 1e9`), and
`metaOf` already renders `Waiting for …` for queued tickets from `t.waitsFor`. Ticket
panel/API addressing (`keyOf`, the hash, `GET /api/:app/tickets/:id`) is keyed on the raw
`id` for both ideas and numbered tickets. `orchestrator.mjs status()` never lists ideas.

## Shapes considered
1. Make mission control assign ideas a real id eagerly. Rejected: writers could race,
   and the forecast must stay just a forecast.
2. Compute the forecast separately in mission control and in the orchestrator's drain.
   Rejected: two implementations of "which number is next" can drift; the done-check
   demands one function both sides run.
3. One shared `forecastIds(repo, count)`, called by `drainInbox` (once per batch,
   not once per file) and by mission control's `inbox()`; `nextId` becomes
   `forecastIds(repo, 1)[0]`. Chosen: single source, fewer repo scans.

## Files touched
`sensors/lib/tickets.mjs`, `orchestrator/lib/pipeline.mjs`, `orchestrator/orchestrator.mjs`,
`mission-control/lib/data.mjs`, `mission-control/public/index.html`,
`mission-control/README.md`, `tools/verify/flows.mjs`, `tools/verify/drive.mjs`, tests.

## Removed or simplified
`drainInbox` no longer rescans the repo once per inbox file for "the next free number";
it calls `forecastIds` once for the batch. `nextId` is now one line into `forecastIds`
instead of its own copy of the arithmetic.

## Risks
Only the label changes for ideas (`id` used for routing/the API never changes), so the
two addressing schemes in done-check item 7 are untouched by construction. The forecast
goes stale if someone hand-commits a ticket between a read and the next orchestrator run;
the README says so. The browser-driven renumber flow needs headless Chrome, unavailable
in this sandbox; it is written for the orchestrator's post-build pass to run.
