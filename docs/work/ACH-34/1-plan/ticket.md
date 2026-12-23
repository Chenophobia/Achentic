# A run starts the next ready ticket the moment a place is free, and opens a pull request the moment a ticket passes

Depends on: ACH-30
Short name: No waiting for the round
In one sentence: A ready ticket now starts as soon as a builder's place is free, instead of waiting until every ticket of the round has finished.
Version: minor

## Goal
The owner on 2026-12-21, about a ticket that depended on nothing: "it should have just ran right away". It could not. A run works in rounds: it starts as many tickets as may build at a time and looks at nothing else until all of them have ended. A ticket filed in the meantime waits, a place that became free stays empty, and a ticket that passed waits with its pull request for the slowest ticket of its round. After this ticket a run never lets a free place wait.

## Done-check (must be able to pass or fail)
New tests go in the orchestrator's pipeline tests, with stand-in agents that can be made slow.
1. A free place is filled at once. With two tickets allowed at a time, A and B building and C ready: when A ends in any way (merged, waiting in its pull request, blocked, paused, waiting for a decision) while B still builds, C starts within 30 seconds, beside B.
2. New work is seen while tickets build. Whenever a place becomes free, and at least once a minute while anything builds, the run takes in the inbox and the decisions as it does today at the start of a round (only while the clone is on its base branch and clean). A file dropped into the inbox while B builds is numbered, and it starts in the next free place when nothing it depends on is unmerged.
3. A ticket that passed does not wait for the others: its branch is pushed and its pull request opened as soon as its verdict is in, while other tickets go on building. With merging on this machine instead of pull requests, it is merged at once in the same way.
4. A ticket whose `Depends on:` is met while others build, because that pull request merged in the meantime (ACH-30 notices this), becomes ready and starts in the next free place.
5. The limits hold: never more builders at once than allowed, the daily cap on started tickets counts as today, a pause for the account's limit still pauses every ticket and starts nothing new before it ends, and a run with one ticket at a time behaves exactly as today.
6. Every ticket that starts gets a range of ports that no building ticket holds, also when it starts in the middle of a run.
7. The run ends when nothing builds and nothing is ready, as today, and its closing line counts every ticket it handled. The lines the log holds per ticket (queued, started, attempt, paused, blocked, merged) keep their wording, because mission control and the scripts that keep a run going read them.
8. Stopping the run (the signal the keeper sends) still ends every builder it started, in whatever order they were started.

## Proof wanted
- `sh scripts/gates.sh` output, green.
- The tests for steps 1 to 6 and 8, each failing without the change.
- In the report: the log of one made-up run in which a third ticket starts while the second still builds, with the times.

## Known
- On 2026-12-21 ACH-31 had its verdict at 18:03 and its pull request was opened at 18:43, when the other ticket of its round had failed its check for the third time. Tickets that waited on ACH-31 lost those forty minutes, and the round after that started one second after the pull request opened, so they waited one more round.
- The same evening a ticket with no dependency was filed at 23:05 and had to wait for two tickets to finish before it could start.
- The round is in `runAll` and `runOnce` of `orchestrator/lib/pipeline.mjs`. ACH-30 changes the same part to watch waiting pull requests during a round; build on what it leaves.
- Do not start mission control while you build this, and do not touch `mission-control/`.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-34`. Do not push.
