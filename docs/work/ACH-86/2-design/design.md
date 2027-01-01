# ACH-86 design: the queue starts by itself

## Found
- `queue()` in `pipeline.mjs` is the one list of startable tickets, in number order. Status, runs, publish and mission control all read it.
- Runs start only by hand or by `setup/bin/keep-tickets-running.sh`. A run takes an atomic lock, so one ticket is not built twice.
- The account-limit pause already saves a ticket's work and resumes it (`status: resume`). An owner pause is the same without a time.
- `runAll` ends after a blocked ticket, so the next one waits for someone to start a run.

## Shapes considered
- Start runs from mission control: rejected. Every hand-started or test copy would start paid agents.
- Start runs from the alerts watcher: no install, but stopping it would also stop alerts, and it runs at background priority.
- **Chosen:** its own small service, `orchestrator/queue.mjs` (`com.achentic.queue`), that looks at every project and starts
  `run-tickets.sh` when there is work. Nothing else runs it, and it can be stopped alone. Cost: one install step after the release.

## Data
`~/.achentic/workers/queue.json`: `{ up: ["app/T-2"], paused: ["all" | "app" | "app/T-2" | "app/EP-1"] }`, written under the worker lock.
- Order: breaking, moved up (list order), waited for by another ticket, number. One function (`lib/order.mjs`) used by runs and the page.
- `ready()` = no unmet wait, ordered. `queue()` = `ready()` minus paused ones, empty while a release of the project goes out.
- Pause at a step boundary: asked before every agent (arena, builder, docs, judge). The result `held` is stored as `resume` with no time.
- Across projects, a free place goes to a breaking bug first, then a moved-up ticket, then by turn as before (`rank` on the start claim).
- Breaking bug held by a pause: the alerts watcher posts it on its first pass, no grace time.
- Mission control: `GET /api/queue`, `POST /api/queue/{pause,resume,up}`. CLI: `pause`, `resume`, `move-up`. No page changes.

## Removed or simplified
- `setup/bin/keep-tickets-running.sh` and its test go; the service replaces them, including watching merging pull requests.
- Its automatic second try of a blocked ticket is not carried over (a blocked ticket waits for a decision).
- The account-limit pause and the owner pause share one branch in `settle` and `work`.

## Files
New: `orchestrator/queue.mjs`, `lib/order.mjs`, `lib/starter.mjs`, `mission-control/lib/queue.mjs`, `setup/bin/launchd/com.achentic.queue.plist`.
Changed: `lib/{pipeline,workers,state,publish,alerts}.mjs`, `orchestrator.mjs`, `mission-control/lib/{data,worker}.mjs`,
`setup/bin/{install-services,run-tickets,update-running-copy}.sh`, setup and README docs, tests.

## Risks
- Every registered project with a ready ticket now builds on its own. The daily cap (8) and pauses are the brakes.
- A project that cannot run (dirty checkout) would be restarted forever: the same work is retried only every 15 minutes.
- Queued work keeps a run active, so releasing Achentic needs `pause all` first; release priority belongs to the releases ticket.
