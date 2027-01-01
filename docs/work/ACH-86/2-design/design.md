# ACH-86 design: the queue starts by itself

## Found
- `queue()` in `pipeline.mjs` is the one list of startable tickets, in number order. Status, runs, publish and mission control all read it.
- Runs start only by hand or by `setup/bin/keep-tickets-running.sh`. A run takes an atomic lock, so one ticket is not built twice.
- The account-limit pause already saves a ticket's work and resumes it (`status: resume`). An owner pause is the same without a time.
- `runAll` ends after a blocked ticket, so the next one waits for someone to start a run.
- ACH-76 (merged while this waited) shares agents by project: a project at its share only borrows. The queue rank sits inside that.

## Shapes considered
- Start runs from mission control: rejected. Every hand-started or test copy would start paid agents.
- Start runs from the alerts watcher: no install, but stopping it would also stop alerts, and it runs at background priority.
- **Chosen:** its own small service, `orchestrator/queue.mjs` (`com.achentic.queue`), that looks at every project and starts
  `run-tickets.sh` when there is work. Nothing else runs it, and it can be stopped alone. Cost: one install step after the release.

## Data
`~/.achentic/workers/queue.json`: `{ up: ["app/T-2"], paused: ["all" | "app" | "app/T-2" | "app/EP-1"] }`, written under the worker lock.
- Order in a project: breaking, moved up (list order), waited for, filing time, number. One function (`lib/order.mjs`) for runs and the list.
- `ready()` = no unmet wait, ordered. `queue()` = `ready()` minus paused ones, empty while a release of the project goes out.
- Pause at a step boundary: asked before every agent and before an automatic merge. `held` is stored as `resume` with no time,
  with the reviewer's pass (`passed`) and the arena's answered calls (`heard`), so neither is asked again.
- Across projects: the shares first; among equal claims a breaking bug, then a moved-up ticket, then by turn (`rank` on the start claim).
- Breaking bug held by a pause: the alerts watcher posts it on its first pass, no grace time, once per pause.
- Mission control: `GET /api/queue`, `POST /api/queue/{pause,resume,up}`. CLI: `pause`, `resume`, `move-up`. No page changes.

## Removed or simplified
- `setup/bin/keep-tickets-running.sh`, its test and its fake-node states are gone; the service replaces them.
- Its second try of a blocked ticket is not carried over (a blocked ticket waits for a decision).
- The account-limit pause and the owner pause share one branch in `settle` and `work`; runs and the list share one ticket reader and its filing times.

## Files
New: `orchestrator/queue.mjs`, `lib/order.mjs`, `mission-control/lib/queue.mjs`, `setup/bin/launchd/com.achentic.queue.plist`, two test files.
Changed: `lib/{pipeline,agents,arena,docs,workers,state,publish,alerts}.mjs`, `orchestrator.mjs`, `mission-control/lib/{data,worker}.mjs`,
`setup/bin/{install-services,run-tickets,update-running-copy}.sh`, setup and README docs.

## Risks
- Every registered project with a ready ticket now builds on its own. The daily cap (8) and pauses are the brakes.
- A project that cannot run (dirty checkout) would be restarted forever: the same work is retried only every 15 minutes.
- Queued work keeps a run active, so releasing Achentic needs `pause all` first; release priority belongs to the releases ticket.
