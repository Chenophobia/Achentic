# ACH-56 report: a stop is a clean stop

## Changed
- SIGINT or SIGTERM on `run` and `decide`: every command and its descendants get SIGTERM, then SIGKILL after 2 s;
  each ticket in work is saved as `resume` with its unfinished changes committed (`keepWork`, as at a pause).
- The next run does the same for a dead run, from `working` marks in `state.json` and the scratch `owners` files.
- A local merge still being checked is undone and the decision filed again. `lsof` by its full path.
- After FAIL 1: remote git runs beside the run; a worker thread does the work so the main thread always hears a signal;
  left-behind processes in the run's scratch folders end; after a crash other processes in the main checkout are left alone.
- After FAIL 2: the hard end comes after 8 s, not 13, so a blocked run ends everything inside the ticket's ten seconds.
- Kept, and now documented and tested: a run that dies on its own error drops its mark, so its ticket is not retried
  by itself. Without that it was retried with a paid agent each time.

## Removed or simplified
Four process-lookup functions became one `processes()` table; `removeOwnScratch`, `halted()` and two twice-defined
constants are gone; stop and crash share one recovery path; `close()` uses the existing `commitStaged`.

## Proof
`sh scripts/gates.sh`: 649 pass, 0 fail. `drive.mjs all` (check request 1 of this try): 54 flows pass.
Tests `stop 1:` to `stop 8:` are in `orchestrator/test/stop.test.mjs`. Each was seen failing without its fix:
- ten seconds with a hanging commit hook beside another ticket: failed with the 13 s limit (commit a5d3c8e)
- own-error test: without the `catch`, 3 agent calls where 2 are expected
- hanging push, left-behind process, process started after a crash: failed on 43f2c04 (commit 45ac46b)
- `stop 1`, `3`, `4`, `8` with `recover()` or the signal handler off (first try; the verifier repeated it)
One stand-in run, SIGTERM (first try): exit 0 after 2.36 s, none of its three processes left, the next run finished it.
The ten-seconds test allows 10 s against an 8 s limit, so unlike the others a very slow machine could fail it.

## Gate failures
None in the final run.

## Not verified
- A real Claude builder, a real GitHub pull request, a real hanging network connection, `/proc` on Linux.
- A stop during an arena and crash recovery through `decide` have no test (the verifier tried both by hand).
- A hand-started run cannot be asked for an SSH passphrase or signing PIN: its git has no terminal.
- After a killed run, a hanging `git push` or a server a dead agent left in the main checkout stays alive.
- A process that left its group, lost its parent and works outside checkout and scratch folder survives.
- `mission-control/server.mjs` also calls `lsof` by name; not changed.
