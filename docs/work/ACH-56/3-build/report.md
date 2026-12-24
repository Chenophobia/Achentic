# ACH-56 report: a stop is a clean stop

## Changed
- SIGINT or SIGTERM on `run` and `decide`: every command and its descendants get SIGTERM, then SIGKILL after 2 s;
  each ticket in work is saved as `resume` with its unfinished changes committed (`keepWork`, as at a pause).
- The next run does the same clean-up for a dead run, from `working` marks in `state.json` and the scratch `owners` files.
- A local merge still being checked is undone, and the merge decision is filed again. `lsof` by its full path.

After the verifier's FAIL:
- `git push`, `fetch` and `ls-remote` run beside the run, so a stop ends them; `isFree` is asked again after a fetch.
- The run works in a worker thread and the main thread listens: a second signal or 13 s ends it even inside a local git command.
- A stopping run's scratch folders count as a dead run's, so left-behind processes in them end.
- After a crash, parentless processes in the main checkout are left alone; only the run that started them ends them.
- `close()` no longer fails when a repeated review leaves nothing to commit.

## Removed or simplified
Four process-lookup functions became one `processes()` table; `removeOwnScratch` and its list of open folders are gone;
stop and crash share one recovery path; `close()` uses the existing `commitStaged`; `halted()` is gone.

## Proof
`sh scripts/gates.sh`: 647 pass, 0 fail. `drive.mjs all` (check request 1 of this try): 54 flows pass.
Tests `stop 1:` to `stop 8:` in `orchestrator/test/stop.test.mjs`. Failing before the fix (commit 45ac46b, on 43f2c04):
- hanging push, one signal and two: "never happened: the run ended"
- left-behind process: "never happened: nothing the run started is alive"
- process started after a crash: "a process started in the folder after the crash was ended"
Also failing with their fix off: hanging commit hook (2), second signal after the parent died, two fetch races, empty commit.
With `recover()` or the signal handler off, `stop 1`, `3`, `4` and `8` failed (first try; the verifier repeated it).
One stand-in run, SIGTERM (first try): exit 0 after 2.36 s, none of its three processes left, the next run finished it.

## Gate failures
None in the final run.

## Not verified
- A real Claude builder, a real GitHub pull request, a real hanging network connection, the `/proc` reading on Linux.
- A stop during an arena and crash recovery through `decide` have no test here (the verifier tried arena stops by hand).
- Detached git has no terminal: a hand-started run cannot be asked for an SSH passphrase or a signing PIN.
- A server a dead agent left in the main checkout now has to be ended by hand after a crash.
- A process that left its process group, lost its parent and works outside both the checkout and scratch folder survives.
- `mission-control/server.mjs` also calls `lsof` by name; not changed.
