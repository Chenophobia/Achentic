# ACH-56 report: a stop is a clean stop

## Changed
- SIGINT or SIGTERM on `run` and `decide`: every command and its descendants get SIGTERM, then SIGKILL after 2 s;
  each ticket in work is saved as `resume` with its unfinished changes committed (`keepWork`, as at a pause).
- The next run does the same clean-up for a dead run, from `working` marks in `state.json` and the scratch `owners` files.
- A local merge still being checked is undone, and the merge decision is filed again.
- Git runs detached, so Ctrl-C no longer breaks the orchestrator's own git command and blocks the ticket.
- `lsof` is called as `/usr/sbin/lsof`: the services' `PATH` lacks `/usr/sbin`, and a stop there ended nothing.

## Removed or simplified
Four process-lookup functions became one `processes()` table; `runOnce`'s own scratch sweep moved into `recover()`;
stop and crash share one recovery path and the pause's record.

## Proof
`sh scripts/gates.sh`: 639 pass, 0 fail. `drive.mjs all` (check request 1): 54 flows pass.
Tests in `orchestrator/test/stop.test.mjs`, named `stop 1:` to `stop 8:`, one or more per done-check point 1-8.
Switched off:
- signal handler removed: the five `stop 1` command tests fail, "never happened: nothing the run started is alive".
- `return` first in `recover()` (rerun on the final code): `stop 3` "Cannot destructure property 'attempts'",
  `stop 4` (2) "blocked: Branch already exists", `stop 8` (2) "agents of the dead run are still alive".
- `lsof` by name: the service-`PATH` test fails.

One stand-in run, SIGTERM, exit 0 after 2.36 s:
    before: run 20113, agent 20174, its detached child 20180   after: none of the three
    record: {status: resume, branch: agent/T-1, reason: "The run was stopped", attempts: 0, kept: c410879b}
    23:47:59 T-1: stopped, its work is on branch agent/T-1 at c410879 ..., it continues at the next run
    23:48:00 T-1 Demo: continued ... attempt 1 · building ... gates passed, verdict PASS, run: review

## Gate failures
None in the final runs.

## Not verified
- A real Claude builder, a real pull request on GitHub, the `/proc` reading on Linux.
- A stop during an arena, and crash recovery through `decide`: no test.
- A signal waits while a synchronous git command runs; a hanging `git push` or `fetch` can exceed 15 s.
- Detached git has no terminal: a hand-started run cannot be asked for an SSH passphrase or a signing PIN.
- A first-try builder cut off after committing, with nothing uncommitted, gets the plain ticket prompt.
- `mission-control/server.mjs` also calls `lsof` by name (preview port check); not changed.
