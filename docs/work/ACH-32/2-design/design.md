# Design: ACH-32, bigger tickets

## What I found

The sizing rule exists only as the owner's judgment, nowhere in a file a ticket writer reads. The inbox
(`orchestrator/lib/pipeline.mjs#drainInbox`, `inboxIdeas`; mirrored in
`mission-control/lib/data.mjs#inbox`) always turns every `.md` file into a brand new numbered
ticket via `forecastIds`/`commitTicket`; there is no path for a file to join one already waiting.
`dependsOn` in `sensors/lib/tickets.mjs` is the existing parser for a `Depends on:` line and is
the template for a new `Add to:` parser. `tickets/ready` is the only place a ticket can wait in;
`reject()` moves it to `tickets/rejected` and records `state.tickets[id].status`; `isJudged`
is the signal a ticket's work landed on base.

## Shapes considered

1. Give the join decision its own command (`orchestrator.mjs add <id> <file>`). Rejected: the
   ticket asks for this at intake time, not as a separate operator step.
2. Decide eligibility from `isJudged`/`isQueued` alone. Rejected: can't tell "started" from
   "rejected" apart, and the build report needs that for its one-line reason.
3. One shared `joinReason(repo, ticketsState, id)` in `sensors/lib/tickets.mjs`, read the same
   way by the orchestrator (`state.tickets`) and mission control (`state.json`'s `tickets`),
   returning `undefined` when the target is open to join, else the blocking word. Chosen: both
   sides already read the same state shape; one function keeps them from drifting apart.

## Files touched

`sensors/lib/tickets.mjs`, `orchestrator/lib/pipeline.mjs`, `orchestrator/orchestrator.mjs`,
`mission-control/lib/data.mjs`, `tickets/TEMPLATE.md`, `template/tickets/TEMPLATE.md`,
`template/CLAUDE.md`, `intake/README.md`, `orchestrator/README.md`, plus a test file per touched
module.

## Risks

- The six points must read identically everywhere; copy-paste drift is the main risk, mitigated
  by keeping the full copy in exactly one place (`orchestrator/README.md`) and pointing the rest
  at it.
- `isJudged` can be true while the ticket file still sits in `tickets/ready` after a merge, so
  "merged" must be checked before "ready to join".

## Removed or simplified

`inboxFiles`/`inboxIdeas` in `pipeline.mjs` and `inbox()` in `data.mjs` no longer assume every
inbox file becomes a ticket; the per-file "is this an idea or an addition" test replaces that
assumption rather than sitting beside it, so no new parallel code path was added for the common
case. Nothing else in the touched files was dead enough to delete outright.

## Merge with master, 2026-12-22

`master` had moved on with ACH-30, ACH-33 and ACH-34 while this PR waited. `git merge master`
found one real conflict, in `orchestrator/lib/pipeline.mjs`'s import lines: this branch added
`addTo`/`joinReason`/`today` from `sensors/lib/tickets.mjs`, master added `pollDelay` from
`./ship.mjs`. Both halves are used further down the file (`addTo`/`joinReason` by the inbox-join
code this ticket adds, `pollDelay` by master's pull-request polling), so the only correct
resolution is the union of both import lists; nothing to choose between. Everything else
auto-merged cleanly since master's changes (CLAUDE.md, README, alerts, ship) touch code this
ticket never does. No shape decision needed, so nothing to remove or simplify here.
