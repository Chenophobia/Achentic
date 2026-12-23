# Stopping a run stops its agents, and each ticket carries on from its work at the next run

Short name: Clean stop
In one sentence: When a run is stopped, the agents it started stop with it instead of working and spending on, and the next run continues each ticket from the work it had.
Version: fix
Depends on: ACH-53

## Goal
Today a run that is stopped, by hand or by a stop signal, just ends. The agents it started do not: a builder or reviewer keeps working, keeps spending and can still commit, with nothing watching it. The next run then finds the ticket's branch without a record of the try and blocks the ticket with "Branch already exists". Whoever stopped the run has to find and end the agents by hand and clear up after them.

After this ticket a stop is clean. The agents and commands of the run end with it, the work each ticket had is kept the way a pause for the usage limit keeps it, and the next run continues every ticket where it stood. A run that died without a chance to clean up is cleaned up by the next run before anything is built.

## Done-check (must be able to pass or fail)
1. A run that receives SIGINT or SIGTERM ends every agent and every command it started (builder, reviewer, documentation writer, gates, the project check) together with everything those started, within ten seconds. The test uses a stand-in agent that starts a child of its own and ignores SIGTERM. After the signal none of these processes is alive.
2. Before it ends, the run saves each ticket that was in work as `resume` with its branch and the reason that the run was stopped. Unfinished changes in the ticket's checkout are kept as a commit on its branch, the way a pause keeps them. Nothing is stashed and nothing is thrown away.
3. The next run continues such a ticket on its branch from that commit. It is not blocked with "Branch already exists". The try that was cut off does not count as one of the ticket's failed tries.
4. Step 3 also holds for a ticket in its first try, which has no record yet when the run is stopped.
5. A stop is never taken for a failure: no Blocked alert, no "verifier failed", no note to the builder about it. The log has one line for each ticket that says it was stopped, where its work is and that it continues at the next run.
6. Tickets whose pull requests wait for GitHub are left as they are, and the next run picks them up as today.
7. The run gives up its lock and removes the scratch folders of the tries it cut off, as it does after a try that ended by itself. A second signal while the first is being handled ends the run at once. The run never needs more than fifteen seconds from the first signal to its end.
8. A run that was killed without a chance to clean up (SIGKILL, a crash, the machine going down) is cleaned up by the next run of the same project before it builds anything: agents of the dead run that are still alive are ended, and its tickets continue as in steps 3 and 4. The test leaves a stand-in agent of a dead run behind and starts a run. Processes of another project's run, and processes of a run that is still alive, are never ended.
9. Each of the steps 1 to 8 has a test in the pipeline tests. The tests for 1, 3, 4 and 8 fail when the behaviour they prove is switched off. None of them depends on how fast the machine is.
10. `orchestrator/README.md` says how to stop a run, what happens to its agents and tickets, and what the next run does.

## Proof wanted
- The names of the tests for steps 1 to 8 and their output, and for 1, 3, 4 and 8 the output of the same test with the behaviour switched off.
- For one stand-in run stopped with SIGTERM: the processes before and after, the saved record of its ticket, and the log lines of the next run that continues it.

## Known
- `run()` in `orchestrator/lib/proc.mjs` starts every command with `detached: true`, in a process group of its own, and ends that group only when its time limit passes or when the caller's abort signal fires. Nothing in `orchestrator/orchestrator.mjs` or `orchestrator/lib/` listens for SIGINT or SIGTERM, so a stopped run dies and its agents live on.
- `taken()` in `orchestrator/lib/pipeline.mjs` blocks a ticket with "Branch already exists" when its branch is there and the record holds no earlier try. A ticket in its first round has no record until it is paused, blocked or judged.
- A pause for the usage limit already keeps unfinished work as a commit and saves the ticket as `resume`. A stop should end the same way, not in a second way of its own.
- `pidsUnder` and `reapByCwd` in `proc.mjs` find and end processes by their working folder. They are used after a role's run.
- Seen in use: putting new orchestrator code to work has meant stopping the run, then finding and ending its builders by hand and removing their checkouts.
- The keeper script starts a new run a minute after one has ended. That does not change: whoever wants the work to stop, stops the keeper first.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-56`. Do not push.
