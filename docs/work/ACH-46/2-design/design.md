# ACH-46 design

## Found
- `data.mjs` `lockHolder` reads any live pid in `lock/pid` as a run. `runningTickets`, `runState` and the server's `running` flag all rest on it.
- With no `worktrees/` entry and the clone on base, `runningTickets` names the last "started" ticket, and `statusOf` says `building` before it reads the record.
- Five takers are not a run: live check, error sensor, intake, publish step (and `syncBase`), `decide`. One is: `runOnce`.

## Shapes considered
1. The five errands say so when they lock. Five callers change, and a sixth that forgets brings the bug back.
2. The run says so (`lock({ run: true })`); any other taker leaves `lock/errand`. One caller changes. A pid-only lock still reads as a run.
3. Encode the kind in `lock/pid`. An old process reads `Number("12 errand")` as NaN and steals the lock. Rejected.

Chosen: 2. The marker is written before the pid, so a reader never sees an errand's pid without it.
Finished tickets (record merged or rejected, or verdict on base) are dropped in `runningTickets`, which feeds both the status and the run cards, so `statusOf` stays as it is.
One trap: a one-ticket run commits its verdict on `agent/<id>` while the clone is on that branch, so there the base branch is asked through git, not the working tree.

## Removed or simplified
- `alive` and `lockHolder` in `data.mjs` duplicate the lock's own reading in `state.mjs`: both go, `state.mjs` exports `runHolds`.
- `orchestratorRunning` was a wrapper over `lockHolder`: it goes, the server calls `runHolds`.
- The "last started ticket" fallback stays: a real run uses it while it lands a ticket, and the check's flows rely on it.

## Files
`orchestrator/lib/state.mjs`, `orchestrator/lib/pipeline.mjs`, `mission-control/lib/data.mjs`, `mission-control/server.mjs`, `mission-control/test/lock-holders.test.mjs`, two READMEs, `docs/05-unverified.md`.

## Risks
- A running copy updated under a run: that run wrote no marker, so it still reads as a run. An old errand also reads as a run until it restarts.
- A reader that reads the pid just as an errand unlocks could miss the marker once. The gap is two file reads, and a finished ticket is filtered anyway.
- `decide` and the publish step no longer show a run at work. That is what the ticket asks.
