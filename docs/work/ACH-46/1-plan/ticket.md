# The wall shows a ticket as being worked on only while a run works on it

Short name: Wall tells the truth
In one sentence: A finished ticket no longer jumps back into Deploy for a few seconds every time the hourly check of the live app runs.
Version: fix

## Goal
Mission control takes any held lock in a project's folder for a run at work. The lock is also held, for a few seconds each, by programs that are not a run: the hourly check of the live app, the error sensor, the issue intake, the publish step and a decision. During those seconds the wall shows the last ticket that was ever started as being built, in the chamber its last log line points at, and the project as having a run at work. After this ticket only a run makes a ticket, a project or a machine show as working.

## Done-check (must be able to pass or fail)
On a made-up home, as the existing tests build one:
1. A project whose newest started ticket is merged (its record says merged, its verdict file is on the base branch, its last log lines are the pull request and the merge), with no folder under `worktrees`, its clone on the base branch, and the lock held by a live process that is not a run: `tickets()` gives every ticket the same status and phase as with no lock held. On today's code this test fails: that ticket comes back as `building` in Deploy.
2. In the same state everything else the page gets is the same as with no lock held: the project's run state (so a run that stopped with tickets waiting still shows "Run stopped" in Needs you), the `running` flag in the state the server sends, the count of tickets running and the count of machines at work in the top strip. One server test compares the two answers.
3. Whoever holds the lock, a ticket whose record says merged or rejected, or whose verdict file is on the base branch, is never shown as building.
4. A run is still shown as before: tickets with a folder under `worktrees` are building, a run of one ticket on a branch `agent/<id>` shows that ticket, and the project shows a run at work. The tests that cover this today stay green.
5. Each program that takes the lock without being a run is covered by name: the live check, the error sensor, the issue intake, the publish step and `decide`. Whatever tells them apart from a run, a lock written the old way (a process id and nothing else, as a run that started before this change holds it) counts as a run, so the wall stays right while the running copy is updated under a run.
6. The lock still keeps two programs from writing at once: the existing lock tests stay green, and the hourly check still answers "locked" while a run holds it.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The new tests' output on today's code (failing, with the ticket named as `building`) and after the change.

## Known
- Found on 2026-12-23. The owner saw the newest finished ticket of a project appear in Deploy and vanish again at 00:41 UTC. Nothing was deployed or restarted: the live app had been running without a restart since that ticket went live two hours before. The log shows the hourly check's line at 00:41:24 and nothing else.
- Why: `runningTickets` in `mission-control/lib/data.mjs` returns nothing only when no lock is held. With a lock held, no folder under `worktrees` and the clone on its base branch, it names the last ticket with a "started" line in the log. `statusOf` then answers `building` before it looks at the ticket's record, and `phaseOf` puts a building ticket whose last stage is the landing into Deploy.
- Replayed on a copy of that project's records with `tickets()`: no lock, 23 tickets, all in Done; lock held by another live process, the newest ticket is `building` in Deploy; lock released, all in Done again.
- The check holds the lock for about four seconds and the page asks every five, so it showed on most hours, for one or two polls.
- The same lock is asked about in two more places: `runState` in `mission-control/lib/data.mjs` and the `running` flag in `mission-control/server.mjs`.
- Takers of the lock that are not a run: `sensors/lib/verify-live.mjs`, `sensors/lib/errors.mjs`, `intake/lib/issues.mjs`, `orchestrator/lib/publish.mjs`, and `decide` in `orchestrator/orchestrator.mjs`. The run takes it in `orchestrator/lib/pipeline.mjs`. The lock itself is in `orchestrator/lib/state.mjs`.
- This changes no layout. It can be built beside the tickets that work on the page's look.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-46`. Do not push.
