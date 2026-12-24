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
- A process is logged once, when it is gone, not when it is signalled.
## Removed or simplified
`endNow`, `killDescendants`, `send`, the worker's own release: gone. One end-of-run path, one orphan filter.
## Proof (macOS)
- Tests: `left 1` to `left 4` in `stop.test.mjs`; steps 6, 7: the "merging" tests of the keeper.
- Switched off alone, in a copy: log throws again: 3 of 3 `left 1` fail ("never happened: nothing the run
  started is alive"). No end after a try: `left 3` fails ("a later step still saw them alive"). Keeper not
  counting merging tickets: 3 of 3 fail.
- New: `left 1` for gates already ended, `left 2` with agent leftovers (one deaf), `left 2` for a blocked
  worker. All three failed before the fix, and fail again with their piece switched off.
- State folder gone, SIGTERM: alive 1523 1529 1510 1530; after: none; `ended pid 1510 (node), the run was stopped`.
- Agents leaving processes: 2485 to 2488, 2735 to 2738, 2827 to 2830 started; none seen by the next step;
  `ended pid 2485 (node), left behind by an agent that has ended`.
- `sh scripts/gates.sh` exit 0, 676 tests; `drive.mjs all` outside the sandbox: 54 flows passed.
## Failures on the way
- `left 2` first used `parentPort.prependOnceListener`, which does not exist; now `once`. Throwing mid-stop
  then showed a process could be logged twice, hence logging on disappearance.
- Review 1 failed steps 2 and 5: leftovers were ended unlogged on a worker crash, and the main thread
  did not know them. Both were claimed as done here without a test that had leftovers.
- No gate failed.
## Not verified / limits
- Linux (including the ` (deleted)` suffix), a real full disk, a real Claude agent or its sandbox, a real merge.
- One ticket at a time: the checkout is the project's folder, so a program the owner detaches there during an
  agent's try (`nohup`, a daemon) is ended too. Step 4 holds for programs with a living parent, and for any
  program when tickets build in their own checkouts. ACH-56 applied the same rule only at a ticket's end.
- A leftover that moved its working folder elsewhere and lost its parent is not found.
- The work was done in the lead session; the playbook's delegation to a subagent was not used. No failing-test
  commit comes first, because tests must pass before a commit here.
