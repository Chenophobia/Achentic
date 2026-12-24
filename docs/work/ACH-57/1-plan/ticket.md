# A run that has stopped or ended leaves no process and no waiting ticket behind

Short name: Nothing left behind
In one sentence: After a run has stopped or ended, nothing of it keeps running or spending, and a ticket that waits for a merge is still picked up.
Version: fix

## Goal
ACH-56 made a stop clean: the agents of a run end with it and the next run carries each ticket on. Three cases seen in use are not covered yet. In each of them something of a run stays behind after the run is gone, and somebody has to find it by hand.

1. A stop ends the agents only while the run can still write its log. When the write fails, the run ends and its agents live on.
2. A process that an agent started and left behind stays alive after the agent has ended. Reviewers of ACH-56 left stand-in runs and stand-in agents alive three times, and each time they had to be ended by hand.
3. The keeper gives up while a ticket still waits for its pull request to merge. No run is left to notice the merge, and a ticket that depends on it never starts.

After this ticket none of the three happens.

## Done-check (must be able to pass or fail)
1. A run that receives SIGTERM or SIGINT while it cannot write its log or its state (the state folder is gone, or it cannot be written to) still ends every agent and command it started, together with everything those started, within the same limit as any other stop. The test uses a stand-in run with a stand-in agent whose child ignores SIGTERM, makes the state folder unusable, sends one signal and shows that none of these processes is alive afterwards.
2. The same holds when the worker thread of a run ends by an error of its own while a stop is being handled: the agents are ended before the process exits.
3. When an agent's try has ended (builder, reviewer, documentation writer), a process that the agent started and that outlived it is ended before the next step of the ticket starts, and at the latest when the run ends. This holds for a process that works in the ticket's checkout, for one that works in the agent's temporary folder, also when that folder has been deleted in the meantime, and for the children of such a process. The test uses a stand-in agent that starts a detached process with a child that ignores SIGTERM and then ends normally.
4. Step 3 never ends a process that was there before the try, a process of another ticket that is built side by side, a process of another project's run, or a program of the owner that works in the project's folder. Each of the four has a test.
5. The log has one line for each process ended in steps 1 to 3 that says what it was and why it was ended.
6. The keeper (`setup/bin/keep-tickets-running.sh`) does not end with "nothing is left to build" while a ticket is merging. It keeps going, so that the merge is noticed and a ticket that depends on it starts. It still ends when its time limit is reached. The test gives the keeper a status with one merging ticket and one ticket that waits for it.
7. While only merging tickets are left, the keeper does not start one run after another: between two looks it waits at least as long as it does for a paused ticket, and these looks never make it end with "five runs in a row ended at once".
8. The tests for steps 1, 3 and 6 fail when the behaviour they prove is switched off. None of the tests depends on how fast the machine is.
9. `orchestrator/README.md` says, where it describes stopping a run and unattended runs, what happens to processes an agent leaves behind and that the keeper waits for merging tickets.

## Proof wanted
- The names of the tests for steps 1 to 7 and their output, and for 1, 3 and 6 the output of the same test with the behaviour switched off.
- For one stand-in run whose state folder was made unusable and that was stopped with SIGTERM: the processes before and after.
- For one stand-in agent that left a detached process behind: the processes before the agent ended and after the try, and the log line.

## Known
- `stop()` in `orchestrator/orchestrator.mjs` writes a log line before it calls `halt()`. When that write throws, the `catch` in `stopWhenTold` writes a log line again before it calls `killDescendants()`, and that throws again. The worker thread ends, the main thread takes over its exit code, and the timer that would call `endNow` is unref'd, so the process exits with the agents alive. This is read from the code and was not reproduced in a test.
- Seen twice in use, both times with a reviewer's stand-in run whose project folder and state folder had already been deleted: one SIGTERM from outside ended the run within 16 seconds, and its agents and their children were all still alive. The second time was on the code of ACH-56 as it was merged.
- A full disk gives the same failed write, and the disk of the build machine has run full once.
- The three sets of leftovers were seven, three and six processes. The six were two stand-in runs with parent 1, each with a stand-in agent and the agent's child, so only the first of each three had parent 1. The reviewers said their sandbox refuses signals to processes that an earlier command started, so they could not end them themselves.
- Those reviews ran under the code before ACH-56. Since ACH-56, `endAttempt` in `orchestrator/lib/pipeline.mjs` calls `reapByCwd` with `orphansOnly` for the ticket's checkout, once, when the ticket's work in this run ends. Not known: whether that finds a process whose working folder is the agent's temporary folder or a folder that no longer exists. Nothing ends leftovers between two tries of a ticket.
- `endAgentsOfDeadRuns` in `orchestrator/lib/scratch.mjs` already finds processes by a scratch folder's `owners` file and by working folder. It runs only at the start of a run, for runs that are dead.
- The keeper reads the `ready:` line of `status` and counts the lines with `: resume on `. With `ready: none`, an empty inbox and nothing paused it ends. A merging ticket is not counted.
- A run already waits for its own merging pull requests: it looks again until they merge and ends with "left waiting without change" after an hour without change (`prWaitMs`). The keeper's gap shows when the run is gone for another reason while a ticket is merging: it was stopped, it crashed, or the hour passed. Seen once in use: no run was going while one ticket was merging and another one waited for it with `Depends on:`. The keeper ended, and the second ticket would not have started.
- `orchestrator/test/keep-tickets-running.test.mjs` tests the keeper with stand-in status output. `orchestrator/test/stop.test.mjs` and `orchestrator/test/hang.mjs` hold the stop tests.
- What ACH-56 guards stays: processes of another project's run, of a run that is still alive, and the owner's own programs are never ended.

## Constraints
- Do not edit gate or CI configuration.
- Commit locally on the branch `agent/ACH-57`. Do not push.
