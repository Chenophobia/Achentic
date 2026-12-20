# ACH-13: design

## What I found
`mission-control/lib/data.mjs` has most of this already: `orchestratorRunning`
(lock held), ACH-10's `waiting.json` (pause reason/since/until/tickets), and
the orchestrator's own `tickets/ready` dependency logic as `queue(config,
state)` in `orchestrator/lib/pipeline.mjs`. `statusOf` has no case for state.json
status `resume`, so a paused ticket reads `queued` — the exact bug named in
the ticket's Known section. The last `run: ` line is in `orchestrator.log`.

## Shapes considered
A) Re-derive "ready now" in mission-control. Rejected: duplicates
`unmet`/`resumes` from pipeline.mjs; the two would drift on what counts as
work left. B) Call `queue()` from pipeline.mjs with a state-shaped `{
tickets, now }`. Chosen: data.mjs already imports other orchestrator/lib
modules; this is the one place done-check 2 is already correct.

## Files touched
- `data.mjs`: `statusOf` gets the `resume` → `paused` case and exposes
  `resumesAt`; new `runState()` resolves building/waiting/stopped/idle into
  `overview()`'s `run` field.
- `server.mjs`: `ACHENTIC_MC_RUN_COMMAND`, templated with `{repo}`, as a
  stopped project's `run.command`.
- `public/index.html`: `WORDS`/`ORDER`/the chamber filter gain `paused`;
  `metaOf`/`ticketTip`/the panel show its continue time; `needs()` gains a
  per-project "stopped" entry via `shownApps()`; the top bar/tab/overview
  card show the waiting phrase, with an ellipsis + tooltip where it doesn't fit.
- New tests; a browser flow in `tools/verify/flows.mjs`.

## Risks
`queue()` adds a few `git` calls per project per poll (same order as
`tickets()` already does). The demo fixture every existing flow shares has
ready tickets and no lock, so it now reads "stopped" by default; existing
flows assert deltas, not the baseline, so this should not break them.

## Removed or simplified
`statusOf`'s missing `resume` case was a bug, not something to delete, but
fixing it removes a silent misclassification: a paused ticket stops looking
like a freshly-queued one on its card, in All tickets and in its panel.
