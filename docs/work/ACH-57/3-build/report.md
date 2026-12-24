# ACH-57 report

## What changed and why
- `state.log` no longer throws when the log file cannot be written. That throw skipped `halt()`.
- `halt()` also ends what each running command left behind, found without the state folder.
- The main thread ends what the run started however the worker ended, then releases. It had no `error`
  listener, so an uncaught worker error crashed the process with the agents alive.
- The worker tells the main thread what each command left and what it has signalled, so neither is lost
  when it dies or blocks. Gates and check record leftovers too, ended at a stop or at the run's end.
- Every agent's try ends its leftovers (temporary folder; new orphans in its checkout) before the next step.
- The keeper starts a run while a ticket is merging, sleeps 300 s between such looks, never counts them as quick.
- Logged once, when gone. Folder orphans: only a ticket's try claims them. Closed output is harmless.
## Removed or simplified
`endNow`, `killDescendants`, `send`, the worker's own release: gone. One end-of-run path, one orphan filter.
## Proof (macOS)
- Tests: `left 1` to `left 4` in `stop.test.mjs`; steps 6, 7: the "merging" tests of the keeper.
- Switched off alone, in a copy: log throws again: 3 of 3 `left 1` fail ("never happened: nothing the run
  started is alive"). No end after a try: `left 3` fails ("a later step still saw them alive"). Keeper not
  counting merging tickets: 3 of 3 fail.
- Review 1's three tests and review 2's (`left 4` merge and pull-request checks, `left 1` output unread)
  failed before their fix and pass with it.
- State folder gone: alive 1523 1529 1510 1530, after none; `ended pid 1510 (node), the run was stopped`.
  12 agent leftovers, none seen by the next step: `ended pid 2485 (node), left behind by an agent ...`.
- `sh scripts/gates.sh` exit 0, 680 tests; `drive.mjs all` outside the sandbox: 54 flows passed.
## Failures on the way
- `left 2` first used `parentPort.prependOnceListener`, which does not exist; now `once`. Throwing mid-stop
  then showed a process could be logged twice, hence logging on disappearance.
- Review 1 failed steps 2 and 5: leftovers were ended unlogged on a worker crash, and the main thread
  did not know them. Both were claimed as done here without a test that had leftovers.
- Review 2 failed steps 1 and 4: the run killed an owner's program during its own merge checks, and
  crashed on a closed error output. Step 4 was claimed for every side-by-side case with one tested.
## Not verified / limits
- Linux (including the ` (deleted)` suffix), a real full disk, a real Claude agent or its sandbox, a real merge.
- One ticket at a time: the checkout is the project's folder, so a program the owner detaches there during an
  agent's try (`nohup`, a daemon) is ended too, as ACH-56 did at a ticket's end. Programs with a living
  parent are safe, and with tickets in their own checkouts it also spares the project folder.
- A process a merge check detaches into the project's folder is left: nothing tells it from the owner's.
- A leftover that moved its working folder elsewhere and lost its parent is not found.
- No gate failed. No subagent was used, and tests share a commit with their fix (gates must pass).
