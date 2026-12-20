# ACH-13: report

## What changed
`data.mjs`: `statusOf` gains the missing `resume` → `paused` case; `tickets()`
exposes `resumesAt`. New `runState()` resolves building/waiting/stopped/idle
into `overview()`, reusing `pipeline.mjs`'s `queue()` for "ready now" rather
than re-deriving it. `server.mjs` adds `ACHENTIC_MC_RUN_COMMAND`. `index.html`:
`paused` status everywhere a status shows; `needs()` gains one stopped-project
entry via `shownApps()`; the top bar/tab/Overview card show the waiting phrase
with an ellipsis + tooltip. New tests; a `run-state` browser flow.

## Removed or simplified
Nothing deleted; reusing `queue()` over a second "ready now" implementation
(design.md, shape B) is the simplification.

## How this was proved
`run-state.test.mjs` (7) and `run-status.test.mjs` (10, +1 from this fix)
cover the four states, the held-back exclusion, `statusOf`/`resumesAt`, the
wordings, chamber/needs/tab rendering and the regression below.
`mission-control.test.mjs` (+2) covers a real server's stopped run and the
custom command. Full suite: 225 pass (206 before); gates: ok.

## Bug fix: run-state flow failed at all three widths
Root cause: the flow diffed the global `#nyc` count against a pre-mutation
`baseline`, assuming run-state added nothing to it. The real fixture's
`learn-japanese` already starts **stopped** (ready tickets, no lock) —
confirmed by running `overview()` live against it — so baseline already
counted it; moving to waiting correctly drops the count by one. The flow's
invariant was wrong, not the shipped code. Fixed by asserting on `needs()`
directly, scoped by app name, at every transition, not a global diff; also
fixed a `[data-stopped]` selector that could match either project's card.
Re-verified the full transition live, plus a new sandboxed regression test.

## What was not verified
The flow still never ran — no headless Chrome in this sandbox — only
syntax-checked and cross-checked against a live `overview()` run.

## Playbook
Followed **bug fix**: traced the failure to the flow's wrong assumption, not the shipped code, and fixed the assertion at its root.
