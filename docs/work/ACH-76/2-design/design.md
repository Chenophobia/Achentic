# ACH-76 design

## Found
- `orchestrator/lib/workers.mjs` is the one ledger; admit, takeWorker and takeHelper count against `limits.total`.
- A project number is a ticket count (`roomLeft` in pipeline); `setLimit` never looks at the sum.
- Mission control already samples memory, processor and disk every 8 s but only shows it.
- `sysctl` is in `/usr/sbin`, outside the background service's PATH.
- `headcount().total` adds sensors, gate checks and orchestrators to agents.
- Background runs send `rate_limit_event` in stream-json; no percentage unless Claude adds `utilization`.

## Shapes considered
- A new daemon that owns the total: a second writer and a second service. Rejected.
- Separate borrow records with a give-back state: more state to keep consistent. Rejected.
- Chosen: the sampler steers `limits.total` through a pure step function. Saved shares are the owner's wishes,
  fitted to the total on every read. Borrowing is only an ordering rule: a claim within its share sorts before a
  claim over it, so a borrowed place goes back when its ticket ends.

## Rules
- Total: down 1 after 3 bad readings, up 1 after 8 good ones with work waiting, no rise for 10 min after a fall,
  nothing in between (dead band), never below 1, a hand-set 0 (pause) is left alone.
- A project's use: its agents and helpers, plus its tickets that have none at this moment.
- First start: ticket numbers become agent shares (D'Hondt, at least 1 each while there are enough), noted once.
- Plan use: recorded from agent runs; a percentage only if Claude sent it under 15 min ago, else "not known".

## Files
`orchestrator/lib/{workers,shares,plan,agents,helper-hook,pipeline}.mjs`, `orchestrator.mjs`,
`mission-control/{server.mjs,lib/{memory,worker,workforce,data}.mjs,public/index.html}`, `tools/verify/flows.mjs`,
tests, READMEs.

## Removed or simplified
- The total's plus and minus on the Workers page (Achentic sets it).
- The separate per-project maximum of 20 and `highest` in the API; one maximum of 100 remains.
- The ticket count per project in the board, replaced by the agent count.
- Once a total exists, the pipeline's per-project ticket cap (only pause stays).

## Risks
- Switching agent output to stream-json: the saved output stays the single result object.
- `utilization`'s scale is not on record; read as 0 to 1, anything else is "not known".
- The total only moves while mission control runs; without it behaviour is as before.
